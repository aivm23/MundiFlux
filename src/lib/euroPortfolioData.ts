const fixed = { freq: 'M', currency: 'MIO_EUR', sector10: 'S1', s_adj: 'NSA',
  sectpart: 'S1', partner: 'EXT_EA21', geo: 'EA21' } as const;
const axes = ['freq', 'currency', 'bop_item', 'sector10', 's_adj', 'sectpart', 'stk_flow', 'partner', 'geo', 'time'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function categoryIndex(axis: unknown) {
  if (!isRecord(axis) || !isRecord(axis.category) || !isRecord(axis.category.index)) {
    throw new Error('Unexpected EA21 portfolio snapshot dimensions');
  }
  return axis.category.index;
}

function isPosition(value: unknown, size: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < size;
}

function readCategories(axis: unknown, codes: readonly string[]) {
  const index = categoryIndex(axis);
  const positions = codes.map(code => index[code]);
  if (Object.keys(index).length !== codes.length || new Set(positions).size !== codes.length ||
      !positions.every(position => isPosition(position, codes.length))) {
    throw new Error('Unexpected EA21 portfolio snapshot dimensions');
  }
  return index as Record<string, number>;
}

type Directions = { assetsTenths: number; liabilitiesTenths: number };

export function readEuroPortfolio(snapshot: unknown) {
  if (!isRecord(snapshot)) throw new Error('Unexpected EA21 portfolio snapshot dimensions');
  const { dimension, id, size, value } = snapshot;
  if (!isRecord(dimension) || !Array.isArray(id) || id.length !== axes.length ||
      axes.some((axis, i) => id[i] !== axis)) {
    throw new Error('Unexpected EA21 portfolio snapshot dimensions');
  }
  const months = Object.entries(categoryIndex(dimension.time)).sort(([a], [b]) => a.localeCompare(b));
  const sizes = [1, 1, 3, 1, 1, 1, 2, 1, 1, months.length];
  if (!Array.isArray(size) || size.length !== sizes.length || sizes.some((count, i) => size[i] !== count)) {
    throw new Error('Unexpected EA21 portfolio snapshot dimensions');
  }
  for (const [axis, code] of Object.entries(fixed)) readCategories(dimension[axis], [code]);
  const items = readCategories(dimension.bop_item, ['FA__P__F', 'FA__P__F5', 'FA__P__F3']);
  const flows = readCategories(dimension.stk_flow, ['ASS', 'LIAB']);

  const usedPositions = new Set<number>();
  const columns = months.map(([month, column]) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !isPosition(column, months.length) || usedPositions.has(column)) {
      throw new Error(`Invalid EA21 portfolio time index for ${month}: ${column}`);
    }
    usedPositions.add(column);
    return { month, column };
  });

  if (!isRecord(value)) throw new Error('Invalid EA21 portfolio values');
  const tenthsByIndex = new Map<number, number>();
  for (const [key, amount] of Object.entries(value)) {
    const index = Number(key);
    const tenths = typeof amount === 'number' ? Math.round(amount * 10) : NaN;
    if (String(index) !== key || !isPosition(index, 6 * months.length) ||
        !Number.isSafeInteger(tenths) || tenths / 10 !== amount) {
      throw new Error(`Invalid EA21 portfolio value at observation ${key}`);
    }
    tenthsByIndex.set(index, tenths);
  }

  function readDirections(item: string, column: number): Directions | null {
    // JSON-stat flattens dimensions in `id` order, with time varying fastest.
    const base = items[item] * 2;
    const assetsTenths = tenthsByIndex.get((base + flows.ASS) * months.length + column);
    const liabilitiesTenths = tenthsByIndex.get((base + flows.LIAB) * months.length + column);
    if (assetsTenths === undefined && liabilitiesTenths === undefined) return null;
    if (assetsTenths === undefined || liabilitiesTenths === undefined) {
      throw new Error(`Incomplete EA21 portfolio directions at month index ${column}`);
    }
    return { assetsTenths, liabilitiesTenths };
  }

  const observations = columns.flatMap(({ month, column }) => {
    const total = readDirections('FA__P__F', column);
    const equity = readDirections('FA__P__F5', column);
    const debt = readDirections('FA__P__F3', column);
    if (!total && !equity && !debt) return [];
    if (!total || !equity || !debt) throw new Error(`Incomplete EA21 portfolio breakdown for ${month}`);
    return [{ month, total, equity, debt }];
  });
  return { observations, latestMonth: columns.at(-1)?.month };
}
