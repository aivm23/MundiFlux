import { locales } from '../../../params.ts';

export const entries = () => locales.map(lang => ({ lang }));
