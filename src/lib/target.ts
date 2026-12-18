// TARGET has observed the same six closing days since 2002. Dates are UTC.
const fixed = new Set(['01-01', '05-01', '12-25', '12-26']);
const goodFridays = [
  '2005-03-25', '2006-04-14', '2007-04-06', '2008-03-21', '2009-04-10', '2010-04-02',
  '2011-04-22', '2012-04-06', '2013-03-29', '2014-04-18', '2015-04-03', '2016-03-25',
  '2017-04-14', '2018-03-30', '2019-04-19', '2020-04-10', '2021-04-02', '2022-04-15',
  '2023-04-07', '2024-03-29', '2025-04-18', '2026-04-03', '2027-03-26'
];
const easter = new Set(goodFridays);
for (const friday of goodFridays) {
  const monday = new Date(friday);
  monday.setUTCDate(monday.getUTCDate() + 3);
  easter.add(monday.toISOString().slice(0, 10));
}

// Only false means a known closure; undefined means the year has not been reviewed.
export function isTargetSession(date: Date): boolean | undefined {
  const day = date.toISOString().slice(0, 10);
  if (day < '2005-01-01' || day > '2027-12-31') return undefined;
  return date.getUTCDay() % 6 !== 0
    && !fixed.has(day.slice(5)) && !easter.has(day);
}
