// Offline pilot. Each history contains comparable monthly levels of ONE series.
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
