import { unzipSync } from 'fflate';
import { currencies, quoteDecimals, type Quotes } from './fx.ts';

export const source = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip';
export type Session = { date: string; quotes: Quotes };

export async function digest(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

export const archiveLimit = 2_000_000;
const quotePattern = new RegExp(String.raw`^\d{1,8}(\.\d{1,${quoteDecimals}})?$`);

// Intake establishes an identity. Replay must instead check an independent reference.
export async function identifyHistory(input: Uint8Array) {
  if (input.length > archiveLimit) throw new Error('No coincide la huella de la edición del BCE.');
  const bytes = new Uint8Array(input);
  return { id: await digest(bytes), bytes, sessions: parseHistory(bytes) };
}

export async function readHistory(bytes: Uint8Array, expected: string) {
  if (bytes.length > archiveLimit || await digest(bytes) !== expected) {
    throw new Error('No coincide la huella de la edición del BCE.');
  }
  return parseHistory(bytes);
}

function parseHistory(bytes: Uint8Array) {
  const filename = 'eurofxref-hist.csv';
  let entries = 0;
  const files = unzipSync(bytes, {
    filter: file => ++entries === 1 && file.name === filename && file.originalSize <= 10_000_000
  });
  if (entries !== 1 || !files[filename]) throw new Error('Archivo del BCE no reconocido.');

  const [header, ...rows] = new TextDecoder('utf-8', { fatal: true }).decode(files[filename]).trim().split(/\r?\n/);
  const columns = header.split(',');
  const codes = currencies.filter(c => c !== 'EUR');
  if (columns[0] !== 'Date' || codes.some(c => !columns.includes(c)) || new Set(columns).size !== columns.length) {
    throw new Error('Columnas del BCE incompletas o duplicadas.');
  }
  const offsets = codes.map(c => columns.indexOf(c));
  const sessions: Session[] = [];
  let previous = '';
  for (const line of rows.reverse()) {
    const fields = line.split(',');
    const date = fields[0];
    if (fields.length !== columns.length || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || date <= previous) {
      throw new Error('Fecha, orden o fila del BCE no válidos.');
    }
    previous = date;
    const quotes = { EUR: '1' } as Quotes;
    let complete = true;
    for (const [i, code] of codes.entries()) {
      const value = fields[offsets[i]];
      if (!value || value === 'N/A') {
        complete = false;
      } else if (!quotePattern.test(value) || Number(value) <= 0) {
        throw new Error(`Cotización del BCE no válida: ${code}, ${date}.`);
      } else {
        quotes[code] = value;
      }
    }
    if (complete) sessions.push({ date, quotes });
  }
  if (sessions.length < 2) throw new Error('Sin suficientes sesiones comunes del BCE.');
  return sessions;
}
