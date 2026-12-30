export function isReferenceDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}

// Both ECB CSV downloads use one physical line per record.
export function csvFields(line: string) {
  const row = `${line},`;
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*)),/gy;
  const cells: string[] = [];
  while (field.lastIndex < row.length) {
    const match = field.exec(row);
    if (!match) return null;
    cells.push(match[1]?.replaceAll('""', '"') ?? match[2]);
  }
  return cells;
}

const balanceFields = ['Reference date', 'Current accounts', 'Reserve requirements',
  'Deposit facility', 'Marginal lending facility', 'Excess liquidity'];

export function readBalances(csv: string, year: string) {
  const [, header = '', ...rows] = csv.replace(/(?:\r?\n)+$/, '').split(/\r?\n/);
  const columns = csvFields(header);
  if (!columns || columns.includes('') || new Set(columns).size !== columns.length) {
    throw Error('Invalid ECB balances header');
  }
  const indices = balanceFields.map(field => {
    const index = columns.indexOf(field);
    if (index < 0) throw Error(`Missing ECB column: ${field}`);
    return index;
  });

  let previousDate = '';
  return rows.map(row => {
    const cells = csvFields(row);
    const [referenceDate, ...amounts] = indices.map(index => cells?.[index] ?? '');
    const match = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(referenceDate);
    const date = match && match[3] === year.slice(-2) ? `${year}-${match[2]}-${match[1]}` : '';
    if (cells?.length !== columns.length || !isReferenceDate(date) ||
        amounts.some(value => !/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value)))) {
      throw Error(`Invalid ECB observation for ${referenceDate}`);
    }
    if (date <= previousDate) throw Error(`Non-increasing ECB reference date: ${referenceDate}`);
    previousDate = date;
    const [currentAccounts, reserveRequirements, depositFacility, marginalLendingFacility, excessLiquidity] = amounts.map(Number);
    return { date, currentAccounts, reserveRequirements, depositFacility, marginalLendingFacility, excessLiquidity };
  });
}

export type RatePair = readonly [date: string, rate: string];
export type RateSnapshot = Record<'depositFacility' | 'estr', readonly (readonly string[])[]>;

export function validateRateDate(series: keyof RateSnapshot, date: string, previous: string) {
  if (!isReferenceDate(date)) throw Error(`Invalid ${series} date: ${date}`);
  if (date <= previous) throw Error(`Non-increasing ${series} date: ${date}`);
}

export function rateThousandths(series: keyof RateSnapshot, date: string, value: string) {
  const decimals = series === 'depositFacility' ? 2 : 3;
  const match = /^(-?\d+)\.(\d+)$/.exec(value);
  if (!match || match[2].length !== decimals) throw Error(`Invalid ${series} rate for ${date}`);
  const thousandths = Number(match[1] + match[2].padEnd(3, '0'));
  if (!Number.isSafeInteger(thousandths)) throw Error(`Invalid ${series} rate for ${date}`);
  return thousandths;
}

function readRates(snapshot: RateSnapshot, series: keyof RateSnapshot) {
  let previousDate = '';
  return snapshot[series].map(([date, value]) => {
    validateRateDate(series, date, previousDate);
    previousDate = date;
    return [date, rateThousandths(series, date, value)] as const;
  });
}

export function joinEuroRates(balances: readonly { date: string }[], snapshot: RateSnapshot, through: string) {
  const deposit = readRates(snapshot, 'depositFacility');
  const estr = new Map(readRates(snapshot, 'estr'));
  const observations = new Map(balances.filter(({ date }) => date <= through).map(({ date }) => {
    const effective = deposit.findLast(([from]) => from <= date);
    if (!effective) throw Error(`No deposit facility rate in force on ${date}`);
    const depositThousandths = effective[1];
    const estrThousandths = estr.get(date) ?? null;
    // One thousandth of a percentage point equals one tenth of a basis point.
    const spreadTenthsBp = estrThousandths === null ? null : estrThousandths - depositThousandths;
    return [date, { estrThousandths, depositThousandths, spreadTenthsBp }] as const;
  }));
  for (const date of estr.keys()) {
    if (!observations.has(date)) throw Error(`No balance session for estr date: ${date}`);
  }
  return observations;
}
