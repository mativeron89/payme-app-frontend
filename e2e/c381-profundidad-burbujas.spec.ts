import { expect, test, type Locator, type Page } from '@playwright/test';
import { ingresar, relojFueraDeLasFechasDeLosViajes } from './_app';

const accesos = (page: Page) => page.locator('.launch-pair.home-accesos-mesa > button.launch');

async function mantenerPulsado(page: Page, boton: Locator, comprobar: () => Promise<void>) {
  await boton.hover();
  await page.mouse.down();
  try {
    expect(await boton.evaluate(el => el.matches(':active'))).toBe(true);
    // Esperar la transición antes de afirmar que un panel abierto sigue inmóvil.
    await boton.evaluate(async el => {
      void getComputedStyle(el).transform;
      await Promise.all(el.getAnimations().map(animacion => animacion.finished));
    });
    await comprobar();
  } finally {
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
}

test('los dos lanzadores son planos y el divisor es de un píxel', async ({ page }) => {
  await ingresar(page);
  const burbujas = accesos(page);
  await expect(burbujas).toHaveCount(2);
  const divisor = await burbujas.last().evaluate(el => getComputedStyle(el, '::before').borderLeft);
  expect(await burbujas.last().evaluate(el => getComputedStyle(el, '::before').content)).not.toBe('none');
  expect(divisor).toBe('1px solid rgb(227, 233, 240)');
  for (const burbuja of await burbujas.all()) {
    await expect(burbuja).toHaveCSS('box-shadow', 'none');
    await expect(burbuja).toHaveCSS('border-width', '0px');
    await expect(burbuja).toHaveCSS('background-image', 'none');
  }
});

test('los lanzadores de Estadísticas y Viajes y las tarjetas quedan fuera del relieve', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await relojFueraDeLasFechasDeLosViajes(page);
  await ingresar(page);
  async function verificarPlano(boton: Locator) {
    await mantenerPulsado(page, boton, async () => {
      await expect(boton).toHaveCSS('box-shadow', 'none');
      await expect(boton).toHaveCSS('transform', 'none');
    });
  }
  await page.getByRole('tab', { name: 'Estadísticas', exact: true }).click();
  await verificarPlano(page.getByRole('button', { name: 'Ver mis estadísticas', exact: true }));
  await page.getByRole('tab', { name: 'Viajes', exact: true }).click();
  await verificarPlano(page.locator('.vj-lanzador').filter({ hasText: 'Crear viaje' }));
  await expect(page.locator('.mounted-card').first()).not.toHaveCSS('box-shadow', /0px 3px 0px 0px/);
  // Hoy no se monta una tercera burbuja. Comprobar también el límite del selector
  // si el mismo componente se usa mañana fuera del contenedor de Inicio.
  await page.getByRole('tab', { name: 'Pago', exact: true }).click();
  await accesos(page).first().evaluate(el => document.body.appendChild(el.cloneNode(true)));
  await expect(page.locator('body > .unirse-cabecera')).toHaveCSS('background-image', 'none');
});

test('al pulsar no hay labio y se respeta el movimiento reducido', async ({ page }) => {
  await ingresar(page);
  await expect(accesos(page)).toHaveCount(2);
  for (const movimiento of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion: movimiento });
    for (const burbuja of await accesos(page).all()) {
      await mantenerPulsado(page, burbuja, async () => {
        await expect(burbuja).toHaveCSS('box-shadow', 'none');
        await expect(burbuja).toHaveCSS('transform', 'none');
      });
    }
  }
});

test('mientras lee el QR el botón queda plano y el texto sigue legible', async ({ page }) => {
  await ingresar(page);
  const qr = accesos(page).last();
  await expect(qr).toHaveCSS('box-shadow', 'none');
  const imagen = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
  let continuar!: () => void;
  const pausa = new Promise<void>(resolve => { continuar = resolve; });
  await page.route('**/decodificarQr.worker.ts*', async ruta => { await pausa; await ruta.continue(); }, { times: 1 });
  try {
    await qr.click();
    await page.locator('input[data-camara]').setInputFiles({
      name: 'sin-qr.png', mimeType: 'image/png', buffer: Buffer.from(imagen, 'base64'),
    });
    await expect(page.getByRole('button', { name: 'Leyendo el QR…' })).toBeDisabled();
    await expect(qr).toHaveCSS('box-shadow', 'none');
    await expect(qr).toHaveCSS('transform', 'none');
    await expect(qr.locator('.launch-label')).toHaveCSS('color', 'rgb(16, 30, 59)');
  } finally { continuar(); }
  await expect(page.locator('.escanear-qr').getByRole('alert')).toBeVisible();
});

test('los paneles de código abierto y error de QR siguen quietos al pulsar', async ({ page }) => {
  await ingresar(page);
  const codigo = accesos(page).first();
  const qr = accesos(page).last();
  async function verificarPanel(panel: Locator) {
    const boton = panel;
    await mantenerPulsado(page, boton, async () => {
      await expect(panel).toHaveCSS('transform', 'none');
      await expect(panel).toHaveCSS('box-shadow', 'none');
      await expect(boton).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      const a = (await codigo.boundingBox())!, b = (await qr.boundingBox())!;
      expect(b.y).toBe(a.y);
      expect(b.x - a.x - a.width).toBe(1);
      const cuerpo = (await page.locator('.unirse-cuerpo:visible').boundingBox())!;
      expect(cuerpo.y).toBe(a.y + a.height);
      expect(cuerpo.width).toBe(a.width + b.width + 1);
    });
  }
  await codigo.click();
  await expect(page.locator('.unirse-input')).toBeVisible();
  await verificarPanel(codigo);
  await codigo.click();
  await qr.click();
  await page.locator('input[data-camara]').setInputFiles({
    name: 'ilegible.png', mimeType: 'image/png', buffer: Buffer.from('ilegible'),
  });
  await expect(page.locator('.escanear-qr').getByRole('alert')).toBeVisible();
  await verificarPanel(qr);
});

test('el teclado llega a cada botón con el anillo visible y el centro accesible', async ({ page }) => {
  await ingresar(page);
  await expect(accesos(page)).toHaveCount(2);
  for (const boton of await accesos(page).all()) {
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
