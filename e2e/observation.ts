import { expect, type Locator } from '@playwright/test';

export async function chooseObservation(trigger: Locator, value: string) {
  await trigger.click();
  const editor = trigger.page().getByRole('dialog', { name: /^(Elegir (fecha|mes)|Choose (date|month))$/ });
  await editor.locator('input').fill(value);
  await editor.getByRole('button', { name: /^(Aplicar fecha|Apply date)$/ }).click();
  await expect(trigger).toBeFocused();
}
