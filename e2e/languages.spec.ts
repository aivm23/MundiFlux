import { expect, test } from '@playwright/test';
import manifest from '../package.json' with { type: 'json' };

const { version } = manifest;

test('switching languages preserves the comparison, controls, theme and share link', async ({ page, context }) => {
  await page.goto('/es/fx/');
  const english = page.getByRole('link', { name: 'English' });
  await expect(english).toBeVisible();
  await page.getByRole('button', { name: 'Explorar', exact: true }).click();
  await page.getByRole('button', { name: 'Cruces', exact: true }).click();
  await page.getByRole('button', { name: 'Tabla', exact: true }).click();
  const versionButton = page.locator('footer button');
  await expect(versionButton).toHaveText(`MundiFlux v${version} · MF11`);
  await versionButton.click();
  await expect(page.locator('dialog small')).toHaveText('SHA-256: ' + new URLSearchParams(new URL(page.url()).hash.slice(1)).get('edition'));
  await page.keyboard.press('Escape');
  const signature = page.getByRole('link', { name: 'Diseñado por aivm23' }).locator('img');
  await expect(signature).toHaveAttribute('src', '/aivm23-logo-fondo-claro.svg');
  await page.getByRole('button', { name: 'Cambiar tema' }).click();
  await expect(signature).toHaveAttribute('src', '/aivm23-logo.svg');
  const spanish = page.url();
  await english.click();
  await expect(page).toHaveURL(spanish.replace('/es/', '/en/'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Currency strength' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Change theme' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('table', { name: /CHF and EUR/ })).toContainText('114.00');
  await expect(page.getByTestId('change')).toHaveText('+16.83%');
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', '15 Jan 2015');
  await expect(page.getByRole('button', { name: /CHF against EUR:/ })).toHaveText('+16.83');
  await expect(page.getByRole('button', { name: /Announcement/ })).toHaveAttribute('aria-pressed', 'true');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Share' }).click();
  await expect(page.getByRole('status')).toHaveText('Comparison link copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(page.url());
  const other = await context.newPage();
  await other.goto(link);
  await expect(other.getByRole('button', { name: 'Crosses', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(other.getByTestId('change')).toHaveText('+16.83%');
  await page.getByRole('link', { name: 'Español' }).click();
  await expect(page).toHaveURL(spanish);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByTestId('change')).toHaveText('+16,83 %');
  await page.goBack();
  await expect(page).toHaveURL(link);
  await expect(page.getByRole('heading', { name: 'Currency strength' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(spanish);
  await expect(page.getByRole('heading', { name: 'Fortaleza de las divisas' })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(link);
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', '15 Jan 2015');
});

test('English on a phone uses the same dates, periods, methodology and rejection rules', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/en/fx/');
  await expect(page.getByRole('heading', { name: 'Currency strength' })).toBeVisible();
  await page.getByRole('button', { name: 'Max', exact: true }).click();
  await page.getByRole('button', { name: 'Choose dates' }).click();
  await page.getByRole('button', { name: '2022', exact: true }).click();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('2022-04-01');
  await page.getByRole('button', { name: 'Apply dates' }).click();
  await expect(page).toHaveURL(/base=2022-04-01/);
  await page.getByRole('button', { name: '1Y', exact: true }).click();
  await expect(page.getByRole('button', { name: '1Y', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Methodology' }).click();
  await expect(page.getByRole('dialog')).toContainText('geometric mean');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const bad = page.url().replace(/edition=.+$/, 'edition=other');
  await page.goto(bad);
  await expect(page.getByRole('alert')).toContainText('edition');
  await page.getByRole('link', { name: 'Español' }).click();
  await expect(page).toHaveURL(bad.replace('/en/', '/es/'));
  await expect(page.getByRole('alert')).toContainText('edición');
});

test('both static pages declare their own language, original source and method without scripts', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  for (const lang of ['es', 'en']) {
    const response = await page.goto('/' + lang + '/fx/');
    expect(response?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page).toHaveTitle(lang === 'en' ? 'Currency strength | MundiFlux' : 'Fortaleza de las divisas | MundiFlux');
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', '/' + lang + '/fx/');
    for (const code of ['es', 'en']) {
      await expect(page.locator('link[hreflang=' + code + ']')).toHaveAttribute('href', '/' + code + '/fx/');
    }
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(12);
    await expect(page.getByRole('link', { name: /Banco Central Europeo|European Central Bank/ })).toBeVisible();
    await expect(page.locator('header button:visible, footer button:visible')).toHaveCount(0);
    await expect(page.locator('footer a[download]')).toHaveAttribute('download', 'eurofxref-hist.zip');
    await page.locator('.snapshot summary').click();
    await expect(page.locator('.snapshot details')).toContainText(lang === 'en' ? 'geometric mean' : 'media geométrica');
    const other = lang === 'en' ? 'es' : 'en';
    const link = page.getByRole('link', { name: other === 'es' ? 'Español' : 'English' });
    await expect(page.locator('header .language:visible')).toHaveCount(1);
    await expect(link).toHaveAttribute('href', '/' + other + '/fx/');
    await link.click();
    await expect(page).toHaveURL('/' + other + '/fx/');
    await expect(page.locator('html')).toHaveAttribute('lang', other);
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(12);
  }
  await context.close();
});

for (const lang of ['es', 'en']) {
  test(`the ${lang} release identifies its cutoff, publisher, data and privacy without scripts`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 640 } });
    await page.goto('/' + lang + '/fx/');
    const en = lang === 'en';
    await expect(page.locator('.asof')).not.toContainText(/beta/i);
    await expect(page.locator('.asof')).toContainText(en ? 'ECB data as of' : 'Datos del BCE al');
    await expect(page.locator('.asof time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
    await expect(page.locator('.asof time')).toHaveText(/\d{1,2} \S+ \d{4}/);
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    await expect(page.locator('footer a[download]')).toContainText(`MundiFlux v${version}`);
    await expect(page.locator('.snapshot details small')).toHaveText(/^SHA-256: [a-f0-9]{64}$/);
    const credit = page.getByRole('link', { name: en ? 'Designed by aivm23' : 'Diseñado por aivm23' });
    await expect(credit).toHaveAttribute('href', 'https://aivm23.com/');
    await expect(credit.locator('img')).toHaveAttribute('src', '/aivm23-logo-fondo-claro.svg');
    expect(await credit.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    const notice = page.locator('footer details');
    await notice.locator('summary').click();
    await expect(notice).toContainText(en ? 'weekends or TARGET closing days' : 'fines de semana ni los días de cierre de TARGET');
    await expect(notice).toContainText(en ? 'not official ECB statistics' : 'no son estadísticas oficiales del BCE');
    await expect(notice.getByRole('link', { name: 'aivm23' })).toHaveAttribute('href', 'https://github.com/aivm23');
    await expect(notice).toContainText(en ? 'IP address' : 'dirección IP');
    await expect(notice.locator('a[href="https://www.cloudflare.com/privacypolicy/"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.close();
  });
}

test('a shared comparison cannot lose its fragment before hydration', async ({ page }) => {
  await page.goto('/es/fx/');
  await page.getByRole('button', { name: 'Explorar', exact: true }).click();
  await expect(page).toHaveURL(/at=2015-01-15/);
  const target = new URL(page.url());
  target.pathname = '/en/fx/';

  let release!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/*.js', async route => {
    await paused;
    await route.continue();
  });
  try {
    await page.reload({ waitUntil: 'commit' });
    const control = page.locator('header .language');
    await expect(control).toBeVisible();
    await expect(control).not.toHaveAttribute('href');
    await expect(page.locator('.snapshot summary')).toHaveCount(0);
  } finally {
    release();
  }

  const english = page.getByRole('link', { name: 'English' });
  await expect(english).toHaveAttribute('href', target.pathname + target.hash);
  await english.click();
  await expect(page).toHaveURL(target.href);
  await expect(page.getByTestId('change')).toHaveText('+16.83%');
});
