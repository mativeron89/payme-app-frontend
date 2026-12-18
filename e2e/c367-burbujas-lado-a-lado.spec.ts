import { expect, test, type Page } from '@playwright/test';
import { ingresar } from './_app';

const etiquetas = {
  es: ['Unirme con código', 'Unirme con QR'],
  en: ['Join with a code', 'Join with QR'],
} as const;

async function medir(page: Page) {
  return page.evaluate(() => {
    const caja = (el: Element) => {
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const tarjeta = caja(document.querySelector('.mounted-card')!);
    const burbujas = Array.from(document.querySelectorAll('.home-accesos-mesa > .launch'), caja);
    const doc = document.documentElement;
    return { tarjeta, burbujas, ancho: doc.clientWidth, contenido: doc.scrollWidth };
  });
}

async function verificarFormato(page: Page, desplegado: boolean) {
  const { tarjeta, burbujas, ancho, contenido } = await medir(page);
  expect(burbujas).toHaveLength(2);
  const [codigo, qr] = burbujas;
  expect(contenido).toBeLessThanOrEqual(ancho);
  for (const caja of burbujas) {
    expect(caja.left).toBeGreaterThanOrEqual(0);
    expect(caja.right).toBeLessThanOrEqual(ancho);
  }
  // Ambos extremos deben llegar al margen de la tarjeta. Detecta el margen
  // individual aun cuando las dos burbujas se achiquen por igual.
  expect(Math.abs(codigo.left - tarjeta.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(qr.right - tarjeta.right)).toBeLessThanOrEqual(1);
  expect(qr.left - codigo.right).toBe(1);
  expect(qr.top).toBe(codigo.top);
  expect(qr.width).toBe(codigo.width);
  expect(qr.height).toBe(codigo.height);
  const cuerpo = page.locator('.home-accesos-mesa > .unirse-cuerpo:visible');
  await expect(cuerpo).toHaveCount(desplegado ? 1 : 0);
  if (desplegado) {
    const rect = (await cuerpo.boundingBox())!;
    expect(rect.y).toBe(codigo.bottom);
    expect(rect.x).toBe(tarjeta.left);
    expect(rect.width).toBe(tarjeta.width);
  }
}

for (const [width, height] of [[320, 568], [360, 800], [375, 812], [390, 844]]) {
  for (const idioma of ['es', 'en'] as const) {
    test(`Accesos de mesa a ${width} × ${height} en ${idioma}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await ingresar(page);
      if (idioma === 'en') {
        await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
        await page.reload();
      }
      const [codigo, qr] = etiquetas[idioma].map(name => page.getByRole('button', { name, exact: true }));
      await expect(qr).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const capturar = async (estado: string) => {
        const dir = process.env.PAYME_E2E_CAPTURAS;
        if (!dir) return;
        if (estado !== 'cerrada') {
          await page.locator('.home-accesos-mesa').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        }
        await page.screenshot({ path: `${dir}/fila-${width}-${idioma}-${estado}.png`, animations: 'disabled' });
      };

      await test.step('fila cerrada, texto completo y zona táctil', async () => {
        await verificarFormato(page, false);
        for (const [i, boton] of [codigo, qr].entries()) {
          const etiqueta = boton.locator('.launch-label');
          await expect(etiqueta).toBeVisible();
          await expect(etiqueta).toHaveText(etiquetas[idioma][i]);
          const m = await etiqueta.evaluate(el => {
            const rango = document.createRange();
            rango.selectNodeContents(el);
            const caja = el.parentElement!.getBoundingClientRect();
            const lineas = Array.from(rango.getClientRects());
            return {
              filas: lineas.length, alto: caja.height, ancho: caja.width,
              enteras: lineas.every(r => r.left >= caja.left - 1 && r.right <= caja.right + 1 &&
                r.top >= caja.top - 1 && r.bottom <= caja.bottom + 1),
              desborde: el.scrollWidth - el.clientWidth,
              elipsis: getComputedStyle(el).textOverflow === 'ellipsis',
            };
          });
          expect(m.alto).toBeGreaterThanOrEqual(44);
          expect(m.ancho).toBeGreaterThanOrEqual(44);
          expect(m.filas).toBeGreaterThan(0);
          expect(m.filas).toBeLessThanOrEqual(idioma === 'es' && width >= 360 ? 1 : 2);
          expect(m.enteras).toBe(true);
          expect(m.desborde).toBeLessThanOrEqual(1);
          expect(m.elipsis).toBe(false);
        }
        await capturar('cerrada');
      });
      await test.step('abrir y cerrar Unirme con código', async () => {
        await codigo.click();
        await expect(page.locator('.unirse-input')).toBeVisible();
        await verificarFormato(page, true);
        await capturar('abierta');
        await codigo.click();
        await expect(page.locator('.unirse-input')).toBeHidden();
        await verificarFormato(page, false);
      });
      await test.step('el error del QR ocupa la fila inferior hasta la próxima lectura', async () => {
        await qr.click();
        const camara = page.locator('input[data-camara]');
        await camara.setInputFiles({ name: 'ilegible.png', mimeType: 'image/png', buffer: Buffer.from('ilegible') });
        const error = page.locator('.escanear-qr').getByRole('alert');
        await expect(error).toBeVisible();
        await verificarFormato(page, true);
        await capturar('error');
        // Pausar la lectura de una imagen sin QR para observar la vuelta a la fila.
        const sinQr = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]);
        let liberar!: () => void;
        const pausa = new Promise<void>(resolve => { liberar = resolve; });
        await page.route('**/decodificarQr.worker.ts*', async route => { await pausa; await route.continue(); }, { times: 1 });
        try {
          await page.locator('.escanear-qr .btn-secondary').click();
          await camara.setInputFiles({ name: 'sin-qr.png', mimeType: 'image/png', buffer: Buffer.from(sinQr, 'base64') });
          await expect(page.locator('.unirse-qr')).toBeDisabled();
          await expect(error).toBeHidden();
          await verificarFormato(page, false);
        } finally { liberar(); }
        await expect(error).toBeVisible();
      });
    });
  }
}
