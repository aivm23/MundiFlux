import { expect, test, type Locator } from '@playwright/test';

const consultations = [
  { section: 'fx', rows: 11, values: 2,
    es: ['Tipos efectivos', 'Tipos de cambio efectivos del BIS', 'Divisa', 'Nominal (NEER)', 'Real (REER)'],
    en: ['Effective exchange rates', 'BIS effective exchange rates', 'Currency', 'Nominal (NEER)', 'Real (REER)'] },
  { section: 'capital', rows: 3, values: 3,
    es: ['Cartera de la eurozona', 'Cartera de la eurozona', 'Instrumento', 'Activos', 'Pasivos', 'Saldo neto'],
    en: ['Euro area portfolio flows', 'Euro area portfolio flows', 'Instrument', 'Assets', 'Liabilities', 'Net balance'] },
  { section: 'capital', rows: 5, values: 2,
    es: ['Futuros de divisas', 'Futuros de divisas', 'Grupo', 'Neto (contratos)', '% del interés abierto'],
    en: ['Currency futures', 'Currency futures', 'Group', 'Net (contracts)', '% of open interest'] },
  { section: 'liquidity', rows: 6, values: 1,
    es: ['Liquidez bancaria', 'Liquidez bancaria', 'Saldos de la sesión', 'Millones de euros'],
    en: ['Bank liquidity', 'Bank liquidity', 'Session balances', 'Millions of euros'] }
];

async function measureAmounts(cells: Locator) {
  return cells.evaluateAll(elements => elements.map(cell => {
    const bounds = cell.getBoundingClientRect();
    const text = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    const fragments: DOMRect[] = [];
    let fontSize = Infinity;
    for (let node = text.nextNode(); node; node = text.nextNode()) {
      if (!/\d/u.test(node.textContent ?? '')) continue;
      fontSize = Math.min(fontSize, parseFloat(getComputedStyle(node.parentElement!).fontSize));
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.width > 0) fragments.push(rect);
      }
    }
    return {
      amount: cell.textContent?.trim(),
      fits: fragments.length > 0 && fragments.every(rect =>
        rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 &&
        rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1),
      fontSize
    };
  }));
}

for (const lang of ['es', 'en'] as const) {
  for (const consultation of consultations) {
    const [button, title, ...headers] = consultation[lang];
    test(`${lang}: ${button} keeps its amounts readable with 200% text`, async ({ page }) => {
      for (const width of [320, 1280]) {
        await test.step(`${width}px`, async () => {
          await page.setViewportSize({ width, height: 840 });
          await page.goto(`/${lang}/${consultation.section}/`);
          const trigger = page.getByRole('button', { name: button, exact: true });
          await trigger.click();
          const dialog = page.getByRole('dialog', { name: title, exact: true });
          const table = dialog.getByRole('table');
          const cells = table.getByRole('cell');
          await expect(table.getByRole('columnheader')).toHaveText(headers);
          await expect(table.getByRole('rowheader')).toHaveCount(consultation.rows);
          await expect(cells).toHaveCount(consultation.rows * consultation.values);
          await page.evaluate(async () => { await document.fonts.ready; });
          const initial = await measureAmounts(cells);
          expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth), '100% dialog overflow').toBe(0);
          expect(initial.filter(amount => !amount.fits), '100% amounts outside their cells').toEqual([]);

          await page.evaluate(async () => {
            document.documentElement.style.fontSize = '200%';
            await document.fonts.ready;
          });
          expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth), '200% dialog overflow').toBe(0);
          const enlarged = await measureAmounts(cells);
          expect(enlarged.filter(amount => !amount.fits), '200% amounts outside their cells').toEqual([]);
          expect(enlarged.map(amount => amount.amount)).toEqual(initial.map(amount => amount.amount));
          for (const [i, amount] of enlarged.entries()) {
            expect(amount.fontSize).toBeGreaterThanOrEqual(initial[i].fontSize * 2);
          }
          await page.keyboard.press('Escape');
          await expect(trigger).toBeFocused();
        });
      }
    });
  }
}
