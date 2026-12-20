// Each history contains comparable monthly levels of ONE series.
export type MonthlyLevel = {
  month: string;
  level: number;
  publishedAt?: Date;
  firstSeenAt: Date;
  releasedAt?: Date;
};

type Perspective = 'producer' | 'mundiflux';

export function knownLevel(history: readonly MonthlyLevel[], month: string, cutoff: Date, perspective: Perspective) {
  let latest: { level: number; availableAt: Date } | null = null;
  let latestTime = -Infinity;
  for (const row of history) {
    if (row.month !== month) continue;
    const source = row.publishedAt ?? row.firstSeenAt;
    const availableAt = perspective === 'producer' ? source : row.releasedAt;
    if (!availableAt || !(source <= availableAt && availableAt <= cutoff)) continue;

    // A later download of an older observation is not a newer revision.
    if (source.getTime() > latestTime) {
      latest = { level: row.level, availableAt };
      latestTime = source.getTime();
    }
  }
  return latest;
}

type MonthlyPair = {
  fx: readonly MonthlyLevel[]; // partner currency per domestic unit
  domesticCpi: readonly MonthlyLevel[];
  partnerCpi: readonly MonthlyLevel[];
};

const month = /^\d{4}-(0[1-9]|1[0-2])$/;

export function realChange(data: MonthlyPair, base: string, end: string, cutoff: Date, perspective: Perspective) {
  if (!month.test(base) || !month.test(end) || base >= end || !Number.isFinite(cutoff.getTime())) return null;
  if (end >= cutoff.toISOString().slice(0, 7)) return null;

  function growth(history: readonly MonthlyLevel[]) {
    const a = knownLevel(history, base, cutoff, perspective);
    const b = knownLevel(history, end, cutoff, perspective);
    if (!a || !b || !(a.level > 0 && b.level > 0)) return null;
    return {
      factor: b.level / a.level,
      availableAt: Math.max(a.availableAt.getTime(), b.availableAt.getTime())
    };
  }

  const fx = growth(data.fx);
  const domestic = growth(data.domesticCpi);
  const partner = growth(data.partnerCpi);
  if (!fx || !domestic || !partner) return null;
  const real = fx.factor * (domestic.factor / partner.factor);
  if (!Number.isFinite(real) || real <= 0) return null;
  return {
    nominal: fx.factor - 1,
    domesticInflation: domestic.factor - 1,
    partnerInflation: partner.factor - 1,
    real: real - 1,
    availableAt: new Date(Math.max(fx.availableAt, domestic.availableAt, partner.availableAt))
  };
}
