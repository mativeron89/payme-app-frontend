import { expect, test, type Locator } from '@playwright/test';
import { ingresar, irEnLaApp, relojFueraDeLasFechasDeLosViajes } from './_app';

async function cajaEnReposo(elemento: Locator) {
  await expect(elemento).toBeVisible();
  return elemento.evaluate(async el => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations()
      .filter(a => a.effect?.getComputedTiming().endTime !== Infinity)
      .map(a => a.finished.catch(() => undefined)));
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  });
}

for (const [width, height] of [[375, 812], [320, 568]] as const) {
  test(`D1154 · altura de los títulos y geometría de Inicio a ${width} × ${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await relojFueraDeLasFechasDeLosViajes(page);
    await page.addInitScript(() => {
      localStorage.setItem('payme.app.idioma.v1', 'es');
      localStorage.setItem('payme.app.mock.viajes.v1', 'encendido');
    });
    await ingresar(page);
    const banda = page.locator('.screen > .hdr');
    const activa = page.getByRole('tab', { selected: true, name: 'Pago', exact: true });
    const inicio = await Promise.all([banda, page.locator('.btabs'), activa, page.locator('.mounted-card').first()].map(cajaEnReposo));
    // Rectángulos de la base 52dab0db con la misma cuenta sintética y fecha.
    expect(inicio).toEqual([
      { x: 0, y: 0, width, height: 154 },
      { x: 0, y: 73, width, height: 40 },
      { x: 16, y: 73, width: width === 375 ? 114.328125 : 96, height: 40 },
      { x: 16, y: 112, width: width - 32, height: 116 },
    ]);
    const capturas = process.env.PAYME_E2E_CAPTURAS;
    if (capturas && width === 375) await page.screenshot({ path: `${capturas}/inicio-${width}.png` });
    const pantallas = [];
    for (const [ruta, titulo, nombre] of [
      ['/mesas', 'Mesas', 'mesas'],
      ['/mas', 'Configuración', 'configuracion'],
      ['/avisos', 'Avisos', 'avisos'],
      ['/viaje/d1000000-0000-4000-8000-000000000001', 'Cancún 2026', 'viaje'],
    ] as const) {
      await irEnLaApp(page, ruta);
      const tarjeta = page.locator('.screen > .title-card');
      await expect(tarjeta.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
      const caja = await cajaEnReposo(tarjeta);
      const cabecera = await cajaEnReposo(banda);
      expect(Math.abs(caja.y - inicio[2]!.y)).toBeLessThanOrEqual(2);
      expect(cabecera.y + cabecera.height - caja.y).toBe(42);
      expect(caja.height).toBe(nombre === 'viaje' && width === 320 ? 86.78125 : 83);
      const contenido = await cajaEnReposo(page.locator('.screen > .scroll').first());
      expect(contenido.y).toBeGreaterThanOrEqual(caja.y + caja.height);
      pantallas.push({ nombre, cabecera, titulo: caja, contenido });
      if (capturas && (nombre === 'mesas' || (width === 375 && nombre === 'configuracion'))) {
        await page.screenshot({ path: `${capturas}/${nombre}-${width}.png` });
      }
    }
    await testInfo.attach('geometría', {
      contentType: 'application/json',
      body: JSON.stringify({ width, height, inicio, pantallas }),
    });
  });
}

for (const top of [47, 59]) {
  test('la banda y el título respetan el área segura de ' + top + ' px', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top } });
    await ingresar(page);
    const activa = await cajaEnReposo(page.getByRole('tab', { selected: true, name: 'Pago' }));
    for (const ruta of ['/mesas', '/avisos']) {
      await irEnLaApp(page, ruta);
      const titulo = await cajaEnReposo(page.locator('.screen > .title-card'));
      const banda = await cajaEnReposo(page.locator('.screen > .hdr'));
      expect(banda.height).toBe(114 + top);
      expect(Math.abs(titulo.y - activa.y)).toBeLessThanOrEqual(2);
    }
  });
}
