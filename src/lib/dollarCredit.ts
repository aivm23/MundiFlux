import credit from './markets/credit.json';
import { parseDollarCredit as parseDollarCreditData } from './dollarCreditData.ts';

export const dollarCreditSource = 'https://data.bis.org/topics/GLI/tables-and-dashboards/BIS,GLI_E2_1,1.0';
export const dollarCreditAccessed = credit.accessed;

export function parseDollarCredit(source: string) {
  return parseDollarCreditData(source, credit.through);
}

export const dollarCredit = parseDollarCredit(credit.data);
