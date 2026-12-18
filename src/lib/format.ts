const calendar = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const number = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('es-ES', {
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero'
});

export const date = (iso: string) => calendar.format(new Date(iso));
export const index = (n: number) => number.format(n);
export const change = (factor: number) => signed.format(factor - 1).replace('-', '−');
export const price = (n: number) => n.toLocaleString('es-ES', { minimumSignificantDigits: 5, maximumSignificantDigits: 5 });
