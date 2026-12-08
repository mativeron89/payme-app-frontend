import { expect, test, type Locator, type Page } from '@playwright/test';
import { ingresar, relojFueraDeLasFechasDeLosViajes } from './_app';

const reposo = 'rgb(203, 213, 225) 0px 3px 0px 0px, rgba(16, 30, 59, 0.1) 0px 4px 16px 0px';
const presion = 'rgb(203, 213, 225) 0px 1px 0px 0px, rgba(16, 30, 59, 0.06) 0px 1px 2px 0px';
const hundido = 'matrix(1, 0, 0, 1, 0, 2)';
const accesos = (page: Page) => page.locator('.home-accesos-mesa > .unirse-burbuja');

async function mantenerPulsado(page: Page, boton: Locator, comprobar: () => Promise<void>) {
  await boton.hover();
  await page.mouse.down();
  try {
    expect(await boton.evaluate(el => el.matches(':active'))).toBe(true);
    // Esperar la transición antes de afirmar que un panel abierto sigue inmóvil.
    await boton.evaluate(async el => {
      void getComputedStyle(el.parentElement!).transform;
      await Promise.all(el.parentElement!.getAnimations().map(animacion => animacion.finished));
    });
    await comprobar();
  } finally {
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
}

test('las dos burbujas tienen el labio de tres píxeles y la sombra difusa', async ({ page }) => {
  await ingresar(page);
  const burbujas = accesos(page);
  await expect(burbujas).toHaveCount(2);
  for (const burbuja of await burbujas.all()) {
    await expect(burbuja).toHaveCSS('box-shadow', reposo);
    await expect(burbuja).toHaveCSS('border-top-width', '1px');
    await expect(burbuja).toHaveCSS('background-image', /linear-gradient/);
  }
});

test('los lanzadores de Cuenta y Viajes y las tarjetas quedan fuera del relieve', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  async function verificarPlano(boton: Locator) {
    await mantenerPulsado(page, boton, async () => {
      await expect(boton).toHaveCSS('box-shadow', 'none');
      await expect(boton).toHaveCSS('transform', 'none');
    });
  }
  // La configuración agrega «Ver tarjetas» y desplaza «Ver pagos» en la fila.
  await expect(page.getByRole('button', { name: 'Ver tarjetas', exact: true })).toBeVisible();
  await verificarPlano(page.getByRole('button', { name: 'Ver pagos', exact: true }));
  await page.getByRole('tab', { name: 'Viajes', exact: true }).click();
  await verificarPlano(page.locator('.vj-lanzador').filter({ hasText: 'Crear viaje' }));
  await expect(page.locator('.mounted-card').first()).not.toHaveCSS('box-shadow', /0px 3px 0px 0px/);
  // Hoy no se monta una tercera burbuja. Comprobar también el límite del selector
  // si el mismo componente se usa mañana fuera del contenedor de Inicio.
  await accesos(page).first().evaluate(el => document.body.appendChild(el.cloneNode(true)));
  await expect(page.locator('body > .unirse-burbuja')).toHaveCSS('background-image', 'none');
});

test('al pulsar se reduce el labio y se respeta el movimiento reducido', async ({ page }) => {
  await ingresar(page);
  await expect(accesos(page)).toHaveCount(2);
  for (const movimiento of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion: movimiento });
    for (const burbuja of await accesos(page).all()) {
      await mantenerPulsado(page, burbuja.getByRole('button'), async () => {
        await expect(burbuja).toHaveCSS('box-shadow', presion);
        await expect(burbuja).toHaveCSS('transform', movimiento === 'reduce' ? 'none' : hundido);
      });
    }
  }
});

test('mientras lee el QR el botón queda hundido y el texto sigue legible', async ({ page }) => {
  await ingresar(page);
  const qr = page.locator('.escanear-qr');
  await expect(qr).toHaveCSS('box-shadow', reposo);
  const imagen = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  let continuar!: () => void;
  const pausa = new Promise<void>(resolve => { continuar = resolve; });
  await page.route('**/decodificarQr.worker.ts*', async ruta => { await pausa; await ruta.continue(); }, { times: 1 });
  try {
    await qr.getByRole('button').click();
    await page.locator('input[data-camara]').setInputFiles({
      name: 'sin-qr.png', mimeType: 'image/png', buffer: Buffer.from(imagen, 'base64'),
    });
    await expect(qr.getByRole('button', { name: 'Leyendo el QR…' })).toBeDisabled();
    await expect(qr).toHaveCSS('box-shadow', presion);
    await expect(qr).toHaveCSS('transform', hundido);
    await expect(qr.locator('.launch-label')).toHaveCSS('color', 'rgb(16, 30, 59)');
  } finally { continuar(); }
  await expect(qr.getByRole('alert')).toBeVisible();
});

test('los paneles de código abierto y error de QR siguen quietos al pulsar', async ({ page }) => {
  await ingresar(page);
  const codigo = accesos(page).first();
  const qr = accesos(page).last();
  async function verificarPanel(panel: Locator) {
    const boton = panel.locator('.unirse-cabecera');
    await mantenerPulsado(page, boton, async () => {
      await expect(panel).toHaveCSS('transform', 'none');
      await expect(panel).toHaveCSS('box-shadow', reposo);
      await expect(boton).toHaveCSS('background-color', 'rgb(248, 250, 252)');
      const a = (await codigo.boundingBox())!, b = (await qr.boundingBox())!;
      expect(b.y).toBeGreaterThan(a.y + a.height);
    });
  }
  await codigo.getByRole('button').click();
  await expect(codigo.locator('.unirse-input')).toBeVisible();
  await verificarPanel(codigo);
  await codigo.locator('.unirse-cabecera').click();
  await qr.getByRole('button').click();
  await page.locator('input[data-camara]').setInputFiles({
    name: 'ilegible.png', mimeType: 'image/png', buffer: Buffer.from('ilegible'),
  });
  await expect(qr.getByRole('alert')).toBeVisible();
  await verificarPanel(qr);
});

test('el teclado llega a cada botón con el anillo visible y el centro accesible', async ({ page }) => {
  await ingresar(page);
  await expect(accesos(page)).toHaveCount(2);
  for (const boton of await accesos(page).getByRole('button').all()) {
    for (let i = 0; i < 40 && !await boton.evaluate(el => el.matches(':focus-visible')); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(boton).toBeFocused();
    await expect(boton).toHaveCSS('outline-style', 'solid');
    await expect(boton).toHaveCSS('outline-width', '2px');
    await expect(boton).toHaveCSS('outline-offset', '-2px');
    await expect(boton).toHaveCSS('outline-color', 'rgb(16, 30, 59)');
    expect(await boton.evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button') === el;
    })).toBe(true);
  }
});

for (const idioma of ['es', 'en'] as const) {
  test.describe('Inicio en ' + idioma, () => {
    test.beforeEach(async ({ page }) => {
      await ingresar(page);
      await page.evaluate(lang => localStorage.setItem('payme.app.idioma.v1', lang), idioma);
      await page.reload();
      await expect(accesos(page)).toHaveCount(2);
      await page.evaluate(() => document.fonts.ready);
    });

    test('los accesos conservan el alto, los márgenes y la alineación', async ({ page }) => {
      for (const [width, height] of [[320, 568], [375, 812], [390, 844]]) {
        await page.setViewportSize({ width, height });
        const [a, b] = await Promise.all((await accesos(page).all()).map(el => el.boundingBox()));
        const tarjeta = (await page.locator('.mounted-card').first().boundingBox())!;
        expect(a!.height).toBe(b!.height);
        expect(a!.x).toBeCloseTo(tarjeta.x, 0);
        expect(b!.x + b!.width).toBeCloseTo(tarjeta.x + tarjeta.width, 0);
        const ys = await accesos(page).locator('.launch-ico').evaluateAll(els => els.map(el => el.getBoundingClientRect().y));
        expect(Math.abs(ys[0] - ys[1])).toBeLessThanOrEqual(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      }
    });

    test('el acceso QR muestra su nuevo nombre', async ({ page }) => {
      const nombre = idioma === 'es' ? 'Unirme con QR' : 'Join with QR';
      await expect(page.getByRole('button', { name: nombre, exact: true })).toBeVisible();
    });
  });
}
