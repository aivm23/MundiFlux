import edition from './markets/treasury.json';
import { maturityMonths, readTreasuryRealCurves as readAlignedRealCurves, type TreasuryData } from './treasuryData.ts';

export { maturityMonths } from './treasuryData.ts';

const { curves, realCurves: alignedRealBp }: TreasuryData = JSON.parse(edition.data);
export { curves };
export const { through: treasuryThrough, accessed: treasuryAccessed } = edition;

type TreasuryCurve = (typeof curves)[number];
// Aligned to maturityMonths; null means the tenor has no real equivalent.
type MaturityBp = readonly (number | null)[];
const tenYearIndex = maturityMonths.indexOf(120);

export function readTreasuryRealCurves(csv: string): Map<string, MaturityBp> {
  return readAlignedRealCurves(csv, new Set(curves.map(row => row.date)));
}

const realCurves = new Map<string, MaturityBp>(curves.map(({ date }, i) => [date, alignedRealBp[i]]));
const yieldValues = [
  ...curves.flatMap(row => row.bp),
  ...[...realCurves.values()].flat().filter(bp => bp !== null)
];
export const treasuryYieldDomainBp: [number, number] = [Math.min(...yieldValues), Math.max(...yieldValues)];

function subtractBp(minuend: MaturityBp, subtrahend: MaturityBp): MaturityBp {
  return subtrahend.map((bp, i) => {
    const from = minuend[i];
    return bp === null || from === null ? null : from - bp;
  });
}

function readRealCurve(row: TreasuryCurve) {
  const bp = realCurves.get(row.date);
  return bp && { bp, compensationBp: subtractBp(row.bp, bp) };
}

export function analyzeTreasuryCurve(primary: TreasuryCurve, comparison?: TreasuryCurve) {
  const [earlier, later]: [TreasuryCurve | undefined, TreasuryCurve] = comparison && comparison.date > primary.date
    ? [primary, comparison] : [comparison, primary];
  const changesBp = earlier?.bp.map((bp, i) => later.bp[i] - bp);
  const spreads = [24, 3].map(shortMonths => {
    const shortIndex = maturityMonths.indexOf(shortMonths);
    const spread = (row: TreasuryCurve) => row.bp[tenYearIndex] - row.bp[shortIndex];
    const bp = spread(later);
    const earlierBp = earlier && spread(earlier);
    return { shortMonths, bp, earlierBp, changeBp: earlierBp === undefined ? undefined : bp - earlierBp };
  });
  const primaryReal = readRealCurve(primary);
  const comparisonReal = comparison && readRealCurve(comparison);
  const [earlierReal, laterReal] = later === primary ? [comparisonReal, primaryReal] : [primaryReal, comparisonReal];
  const real = {
    primary: primaryReal,
    comparison: comparisonReal,
    changesBp: earlierReal && laterReal && subtractBp(laterReal.bp, earlierReal.bp),
    compensationChangesBp: earlierReal && laterReal && subtractBp(laterReal.compensationBp, earlierReal.compensationBp)
  };
  return { earlier, later, changesBp, spreads, real };
}
