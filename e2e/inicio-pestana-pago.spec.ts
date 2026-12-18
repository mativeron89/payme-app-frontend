import { expect, test } from '@playwright/test';
import { ingresar } from './_app';

for (const idioma of ['es', 'en']) {
  test('D1171 · Pago es la pestaña inicial y contiene sólo las dos opciones · ' + idioma, async ({ page }) => {
    await ingresar(page);
    if (idioma === 'en') {
      await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
      await page.reload();
    }
    const pago = page.getByRole('tab', { name: idioma === 'es' ? 'Pago' : 'Pay', exact: true });
    await expect(pago).toHaveAttribute('aria-selected', 'true');
    const botones = page.locator('.mounted-card .home-accesos-mesa > .unirse-burbuja');
    await expect(botones).toHaveCount(2);
    await expect(page.locator('.mounted-card .home-tab-panel').getByRole('button')).toHaveCount(2);
    await expect(page.locator('.unirse-burbuja')).toHaveCount(2);
    await expect(botones.locator('.launch-label')).toHaveText(idioma === 'es'
      ? ['Unirme con código', 'Unirme con QR'] : ['Join with a code', 'Join with QR']);
    for (const opcion of await botones.all()) await expect(opcion).toHaveCSS('box-shadow', /0px 3px 0px 0px/);
    await page.getByRole('tab').nth(1).click();
    await expect(page.locator('.unirse-burbuja')).toHaveCount(0);
  });
}
