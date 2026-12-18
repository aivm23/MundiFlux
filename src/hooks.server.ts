import type { Handle } from '@sveltejs/kit/hooks';

// Set the document language in the static HTML, before any JavaScript runs.
export const handle: Handle = ({ event, resolve }) => {
  if (event.params.lang !== 'en') return resolve(event);
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace('<html lang="es">', '<html lang="en">')
  });
};
