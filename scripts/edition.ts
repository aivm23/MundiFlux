import { hash } from 'node:crypto';

export function jointEdition(fx: string, markets: Uint8Array): string {
  return hash('sha256', fx + '\n' + hash('sha256', markets));
}

export function hasEdition(html: string, edition: string) {
  const document = html.replace(/<!--[\s\S]*?-->/g, ' ');
  const markers = document.match(/<meta\b[^>]*\sname\s*=\s*(?:"mundiflux-edition"|'mundiflux-edition'|mundiflux-edition(?=[\s>]))[^>]*>/gi);
  return markers?.length === 1 && markers[0].replace(/\/>$/, '>') === `<meta name="mundiflux-edition" content="${edition}">`;
}
