import { expect, type Page } from '@playwright/test';

// A comparison link shared before 0.6.1, with the edition served by this build.
export async function compareFranc(page: Page) {
  await expect(page.getByRole('slider')).toBeVisible();
  const checksum = await page.locator('dialog[aria-labelledby="method-title"] small').textContent();
  const url = new URL(page.url());
  url.hash = 'v=1&set=MF11&method=1.0&view=strength&pair=CHF-EUR&base=2015-01-14' +
    '&from=2015-01-14&to=2015-01-16&at=2015-01-15&edition=' + checksum?.replace('SHA-256: ', '');
  await page.goto(url.href);
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', /15 (ene|Jan) 2015/);
}
