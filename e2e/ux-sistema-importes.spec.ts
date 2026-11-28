import { expect, test, type Locator, type Page } from '@playwright/test';
import { ingresar } from './_app';
import { sacarFoto } from './_camara';
import { configurarTicketSinQr } from './fixtures/ticket-sin-qr';
import { abrirTusConsumos } from './_mesa';

async function captura(page: Page, nombre: string) {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (dir) await page.screenshot({ path: `${dir}/${nombre}.png` });
}

async function comprobarImporte(elemento: Locator) {
  await expect(elemento).toBeVisible();
  const medidas = await elemento.evaluate(async el => {
    await document.fonts.ready;
    const muestra = el.cloneNode(false) as HTMLElement;
    el.after(muestra);
    muestra.style.cssText += ';position:absolute;width:max-content;min-width:0;max-width:none';
    const ancho = (texto: string) => {
      muestra.textContent = texto;
      const rango = document.createRange();
      rango.selectNodeContents(muestra);
      return rango.getBoundingClientRect().width;
    };
    try {
      const unos = ancho('$111.11');
      const ochos = ancho('$888.88');
      muestra.style.fontFamily = '"DM Sans"';
      await document.fonts.load('16px "DM Sans"');
      return { familia: getComputedStyle(el).fontFamily, variante: getComputedStyle(el).fontVariantNumeric,
        unos, ochos, unosDM: ancho('$111.11'), ochosDM: ancho('$888.88') };
    } finally { muestra.remove(); }
  });
  expect(medidas.familia.split(',')[0]).toMatch(/Plus Jakarta Sans/);
  expect(medidas.variante).toContain('tabular-nums');
  expect(medidas.unos).toBeGreaterThan(0);
  expect(medidas.unos).toBe(medidas.ochos);
  expect(medidas.unosDM).not.toBe(medidas.ochosDM);
  if (process.env.PAYME_E2E_CAPTURAS) console.info('Anchos', elemento.toString(), medidas);
}

test('Inicio y pago conservan el importe separado de sus rótulos', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'sandbox'));
  await ingresar(page);
  await expect(page.locator('.mesa-paid').first()).toBeVisible();
  await captura(page, 'inicio');
  await comprobarImporte(page.locator('.mesa-paid').first());
  await page.goto('/#/mesa/PA-2847');
  await abrirTusConsumos(page);
  await page.getByRole('button', { name: 'Tagliatelle Bolognese, $195', exact: true }).click();
  await page.getByRole('button', { name: /^(Continuar|Listo)$/ }).click();
  await expect(page.getByRole('heading', { name: 'Pagar mi parte' })).toBeVisible();
  await page.getByRole('radio', { name: '10%', exact: true }).click();
  await captura(page, 'pagar-mi-parte');
  await comprobarImporte(page.locator('.pay-total-card > strong'));
  await comprobarImporte(page.locator('.pay-total-desglose dd').first());
});

test('Estadísticas presenta importes tabulares sin cambiar los porcentajes', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-21T18:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
  await ingresar(page);
  await page.goto('/#/estadisticas');
  await comprobarImporte(page.locator('.est-total'));
  await comprobarImporte(page.locator('.est-fila-monto').first());
  const porcentaje = page.locator('.est-fila-abajo > span:last-child').first();
  await expect(porcentaje).toHaveText(/%$/);
  await expect(porcentaje).toHaveCSS('font-variant-numeric', 'normal');
});

test('Los precios de la lista y el total tienen cifras de ancho fijo', async ({ page }) => {
  await configurarTicketSinQr(page);
  await ingresar(page);
  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await sacarFoto(page);
  await comprobarImporte(page.locator('.ticket-title-amount'));
  await page.getByRole('button', { name: 'Ver el ticket', exact: true }).click();
  await comprobarImporte(page.locator('.tk-price').first());
});

test('Escanear muestra un ícono blanco con contraste suficiente en el extremo claro', async ({ page }) => {
  await ingresar(page);
  const fab = page.locator('[data-guia="camara"] .appbar-fab');
  const degradado = await fab.evaluate(el => getComputedStyle(el).backgroundImage);
  const rgb = degradado.match(/rgb\((\d+), (\d+), (\d+)\)/);
  expect(rgb).not.toBeNull();
  const [r, g, b] = rgb!.slice(1).map(canal => {
    const s = Number(canal) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminancia = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  await expect(fab.locator('svg')).toHaveCSS('color', 'rgb(255, 255, 255)');
  expect(degradado).toContain('rgb(207, 79, 23)');
  expect(1.05 / (luminancia + 0.05)).toBeCloseTo(3.48, 2);
});
