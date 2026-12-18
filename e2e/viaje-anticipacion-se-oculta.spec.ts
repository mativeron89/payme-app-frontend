import { expect, test } from '@playwright/test';
import { ingresar, irEnLaApp } from './_app';

for (const en of [false, true]) {
  test('D1168 · el viaje aparece y el aviso queda sobre la barra · ' + (en ? 'EN' : 'ES'), async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.clock.setFixedTime(new Date('2026-09-04T12:00:00-06:00'));
    await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
    await ingresar(page);
    if (en) {
      await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
      await page.reload();
    }
    const burbuja = page.locator('button.viaje-burbuja').filter({ hasText: 'Cancún 2026' });
    await expect(page.locator('button.viaje-burbuja').filter({ hasText: 'Monterrey' })).toBeVisible();
    await expect(burbuja).toHaveCount(0);
    await irEnLaApp(page, '/viaje/d1000000-0000-4000-8000-000000000001');
    await page.locator('.vjv-titulo-engranaje').click();
    const opcion = page.getByRole('combobox', { name: en ? 'Shows on Home' : 'Aparece en Inicio' });
    await expect(opcion).toHaveValue('30');
    await opcion.scrollIntoViewIfNeeded();
    const medidas = await opcion.evaluate(el => {
      const fila = el.closest('label')!;
      const rango = document.createRange();
      rango.selectNodeContents(fila.querySelector('span')!);
      const caja = el.getBoundingClientRect();
      return { lineas: rango.getClientRects().length, debajo: caja.top >= rango.getBoundingClientRect().bottom,
        ancho: caja.width, fila: fila.getBoundingClientRect().width, alto: caja.height, cabe: el.scrollWidth <= el.clientWidth };
    });
    expect(medidas.lineas).toBe(1);
    expect(medidas.debajo && medidas.cabe).toBe(true);
    expect(medidas.ancho).toBe(medidas.fila);
    expect(medidas.alto).toBeGreaterThanOrEqual(44);
    await opcion.selectOption('60');
    const aviso = page.getByRole('status').filter({ hasText: en ? 'It now shows on your Home.' : 'Ya aparece en tu Inicio.' });
    await expect(aviso).toBeVisible();
    await expect(page.locator('.vjcfg-anticipacion')).toHaveCount(0);
    await expect(page.locator('h1.title-card-title')).toBeFocused();
    await aviso.evaluate(async el => { await Promise.all(el.getAnimations().map(a => a.finished)); });
    const caja = (await aviso.boundingBox())!;
    expect(caja.y).toBeGreaterThanOrEqual(0);
    expect(caja.x).toBeGreaterThanOrEqual(0);
    expect(caja.x + caja.width).toBeLessThanOrEqual(320);
    for (const selector of ['.appbar-block', '.appbar-fab']) {
      expect(caja.y + caja.height).toBeLessThanOrEqual((await page.locator(selector).boundingBox())!.y);
    }
    await irEnLaApp(page, '/home');
    await expect(burbuja).toBeVisible();
  });
}
