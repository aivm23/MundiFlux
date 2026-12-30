import { expect, test } from '@playwright/test';

const copy = {
  es: {
    jump: 'Preguntas', heading: '¿Qué quieres explorar?', events: 'Eventos destacados', explore: 'Explorar',
    capital: [
      ['Cartera de la eurozona', /¿.*\?.*BCE vía Eurostat/, 'BCE vía Eurostat (bop_eu6_m)'],
      ['Futuros de divisas', /¿.*\?.*CFTC/, 'CFTC TFF – Futures Only'],
      ['Septiembre de 2026', /¿.*\?.*Divisas, Capital y Liquidez/, 'BCE vía Eurostat (bop_eu6_m)']
    ],
    liquidity: [
      ['Liquidez bancaria', /¿.*\?.*BCE.*€STR/, 'Banco Central Europeo'],
      ['Crédito en dólares', /¿.*\?.*BIS/, 'Banco de Pagos Internacionales (BIS) · GLI E2.1']
    ]
  },
  en: {
    jump: 'Questions', heading: 'What would you like to explore?', events: 'Featured events', explore: 'Explore',
    capital: [
      ['Euro area portfolio flows', /\?.*ECB via Eurostat/, 'ECB via Eurostat (bop_eu6_m)'],
      ['Currency futures', /\?.*CFTC/, 'CFTC TFF – Futures Only'],
      ['September 2026', /\?.*Currencies, Capital and Liquidity/, 'ECB via Eurostat (bop_eu6_m)']
    ],
    liquidity: [
      ['Bank liquidity', /\?.*ECB.*€STR/, 'European Central Bank'],
      ['Dollar credit', /\?.*BIS/, 'Bank for International Settlements (BIS) · GLI E2.1']
    ]
  }
} as const;

for (const lang of ['es', 'en'] as const) {
  const labels = copy[lang];
  for (const section of ['capital', 'liquidity'] as const) {
    for (const [from, to] of [[0, 1], [1, 0], [0, 0], [1, 1]] as const) {
      const [first, , firstSource] = labels[section][from];
      const [second, , source] = labels[section][to];
      test(`${lang}/${section}: ${first} → ${second} survives the queued close`, async ({ page }) => {
        await page.goto(`/${lang}/${section}/`);
        const url = page.url();
        await page.getByRole('button', { name: first, exact: true }).press('Enter');
        const previous = page.getByRole('dialog', { name: first, exact: true });
        await expect(previous.getByRole('link', { name: firstSource, exact: true })).toBeVisible();
        const card = page.getByRole('button', { name: second, exact: true });
        // Switch before the native close event fires, then check the surviving dialog.
        await card.evaluate(button => {
          const old = document.querySelector<HTMLDialogElement>('dialog[open]');
          if (!(button instanceof HTMLButtonElement) || !old) throw Error('Expected a question button and dialog');
          const closed = new Promise<void>(resolve => old.addEventListener('close', () => resolve(), { once: true }));
          old.close();
          button.focus();
          button.click();
          return closed;
        });
        await expect(page.getByRole('dialog')).toHaveCount(1);
        const dialog = page.getByRole('dialog', { name: second, exact: true });
        await expect(dialog.getByRole('link', { name: source, exact: true })).toBeVisible();
        await expect(dialog.getByRole('table').first()).toBeVisible();
        await expect(dialog.getByRole('heading', { name: second, exact: true })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(card).toBeFocused();
        await expect(page).toHaveURL(url);
      });
    }

    test(`${section} jumps to its real questions in ${lang}`, async ({ page }) => {
      await page.goto(`/${lang}/${section}/`);
      const url = page.url();
      const questions = page.getByRole('region', { name: labels.heading, exact: true });
      await expect(questions).toBeVisible();
      await expect(page.locator('.board + .questions + .help')).toBeVisible();
      const header = page.locator('.heading .references');
      const jump = header.getByRole('button', { name: labels.jump, exact: true });
      await expect(header.getByRole('button')).toHaveCount(1);
      await jump.press('Enter');
      const heading = questions.getByRole('heading', { name: labels.heading, exact: true });
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport();
      await expect(questions.getByRole('button')).toHaveCount(labels[section].length);
      const options = questions.locator('.options');
      const cards = await options.locator(':scope > *').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width));
      expect(cards).toHaveLength(labels[section].length);
      expect(cards.reduce((sum, width) => sum + width, 0)).toBeCloseTo((await options.boundingBox())!.width);

      for (const [name, description, source] of labels[section]) {
        const card = questions.getByRole('button', { name, exact: true });
        await expect(card).toHaveAccessibleDescription(description);
        await expect(card).toHaveAttribute('aria-haspopup', 'dialog');
        await page.keyboard.press('Tab');
        await expect(card).toBeFocused();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name, exact: true });
        await expect(dialog.getByRole('heading', { name, exact: true })).toBeFocused();
        await expect(dialog.getByRole('link', { name: source, exact: true })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(card).toBeFocused();
        await expect(page).toHaveURL(url);
      }
    });
  }

  test(`the FX questions still lead with featured events in ${lang}`, async ({ page }) => {
    await page.goto(`/${lang}/fx/`);
    const url = page.url();
    await page.getByRole('button', { name: labels.jump, exact: true }).press('Enter');
    const questions = page.getByRole('region', { name: labels.heading, exact: true });
    const heading = questions.getByRole('heading', { name: labels.heading, exact: true });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    await expect(questions.getByRole('button')).toHaveCount(6);
    const events = questions.getByRole('region', { name: labels.events, exact: true });
    await expect(events).toContainText('JPY/USD · GBP/EUR · CHF/EUR');
    const explore = events.getByRole('button', { name: labels.explore, exact: true });
    await page.keyboard.press('Tab');
    await expect(explore).toBeFocused();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: labels.events, exact: true });
    await expect(dialog.getByRole('tab')).toHaveCount(3);
    await page.keyboard.press('Escape');
    await expect(explore).toBeFocused();
    await expect(page).toHaveURL(url);
  });
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('Capital and Liquidity keep their static tables and sources without dead question controls', async ({ page }) => {
    for (const section of ['capital', 'liquidity']) {
      await page.goto(`/es/${section}/`);
      await expect(page.locator('.board').getByRole('table').first()).toBeVisible();
      const sources = page.locator('.board + .help');
      if (section === 'liquidity') {
        await expect(sources.getByRole('link')).toHaveCount(2);
        await expect(sources.getByRole('link', { name: 'Tesoro de EE. UU. · CMT', exact: true })).toBeVisible();
        await expect(sources.getByRole('link', { name: 'Rendimientos reales (TIPS)', exact: true })).toBeVisible();
      } else {
        await expect(sources.getByRole('link')).toBeVisible();
      }
      await expect(page.getByRole('button', { name: 'Preguntas', exact: true })).toHaveCount(0);
      await expect(page.getByRole('region', { name: copy.es.heading, exact: true })).toHaveCount(0);
    }
  });
});
