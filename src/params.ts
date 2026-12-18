import { defineParams } from '@sveltejs/kit/params';

export const locales = ['es', 'en'] as const;

export const params = defineParams({
  locale: value => locales.find(lang => lang === value)
});
