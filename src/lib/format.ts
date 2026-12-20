export function formats(locale: string) {
  const calendar = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const period = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat(locale, {
    style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero'
  });
  const rate = new Intl.NumberFormat(locale, { minimumSignificantDigits: 5, maximumSignificantDigits: 5 });

  return {
    locale,
    date: (iso: string) => calendar.format(new Date(iso)),
    month: (iso: string) => period.format(new Date(iso)),
    index: (n: number) => number.format(n),
    change: (factor: number) => signed.format(factor - 1).replace('-', '−'),
    price: (n: number) => rate.format(n),
    names: new Intl.DisplayNames(locale, { type: 'currency' })
  };
}
