import { expect, type Page } from '@playwright/test';

/** Expone las filas que el caso va a comparar, incluso si la fecha del seed las reparte entre meses. */
export async function abrirMesesDelHistorial(page: Page): Promise<void> {
  const meses = page.locator('.mes-sticky button');
  await expect(meses.first()).toBeVisible();
  for (const mes of await meses.all()) {
    if (await mes.getAttribute('aria-expanded') === 'false') await mes.click();
  }
}
