import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
  locale: value => value === 'es' || value === 'en' ? value : undefined
});
