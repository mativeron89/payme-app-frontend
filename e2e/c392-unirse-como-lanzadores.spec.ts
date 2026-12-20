import { expect, test, type Locator } from '@playwright/test';
import { ingresar } from './_app';

function estilo(boton: Locator) {
  return boton.evaluate(el => {
    const css = getComputedStyle(el);
    const texto = getComputedStyle(el.querySelector('.launch-label')!);
    const icono = el.querySelector('.launch-ico svg')!;
    const rect = icono.getBoundingClientRect();
    return {
      gap: css.gap, alineacion: css.justifyContent, colorIcono: getComputedStyle(icono).color,
      anchoIcono: rect.width, altoIcono: rect.height, y: rect.y - el.getBoundingClientRect().y,
      fondo: css.background, borde: css.border, radio: css.borderRadius, sombra: css.boxShadow,
      relleno: css.padding, alto: css.height, fuente: texto.fontFamily, peso: texto.fontWeight,
      tamano: texto.fontSize, linea: texto.lineHeight, color: texto.color,
    };
  });
}

for (const width of [320, 390]) {
  test('D1172 · mismo formato que Estadísticas y campo a lo ancho a ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await ingresar(page);
    await page.evaluate(() => document.fonts.ready);
    const codigo = page.getByRole('button', { name: 'Unirme con código', exact: true });
    const qr = page.getByRole('button', { name: 'Unirme con QR', exact: true });
    const opciones = await Promise.all([estilo(codigo), estilo(qr)]);
    await page.getByRole('tab', { name: 'Estadísticas' }).click();
    const referencia = await estilo(page.getByRole('button', { name: 'Ver mis estadísticas' }));
    console.log(JSON.stringify({ width, opciones, referencia }));
    for (const opcion of opciones) {
      // A 320 el rótulo reserva dos líneas y el conjunto centrado sube media línea.
      const y = referencia.y - (width === 320 ? parseFloat(referencia.linea) / 2 : 0);
      expect(opcion.y).toBeCloseTo(y, 1);
      expect(opcion).toEqual({ ...referencia, y: opcion.y });
    }
    await page.getByRole('tab', { name: 'Pago' }).click();
    const panel = page.locator('.launch-pair.home-tab-panel:visible');
    await expect(panel.locator('button.launch')).toHaveCount(2);
    const antes = await page.getByRole('banner').boundingBox();
    const fila = await Promise.all([codigo.boundingBox(), qr.boundingBox()]);
    expect(fila[0]!.y).toBe(fila[1]!.y);
    expect(fila[0]!.x + fila[0]!.width).toBeLessThanOrEqual(fila[1]!.x);
    await codigo.click();
    await expect(panel.locator('.unirse-input')).toBeVisible();
    expect(await page.getByRole('banner').boundingBox()).toEqual(antes);
    expect(await Promise.all([codigo.boundingBox(), qr.boundingBox()])).toEqual(fila);
    const cuerpo = (await panel.locator('.unirse-cuerpo').boundingBox())!;
    const caja = (await panel.boundingBox())!;
    const ultima = (await panel.locator('.unirse-celda').last().boundingBox())!;
    const borde = ultima.x + ultima.width;
    console.log(JSON.stringify({ width, ultima, caja, desborde: borde - (caja.x + caja.width) }));
    const capturas = process.env.PAYME_E2E_CAPTURAS;
    if (capturas) await page.screenshot({ path: `${capturas}/codigo-${width}.png`, animations: 'disabled' });
    expect(borde).toBeLessThanOrEqual(caja.x + caja.width);
    expect(cuerpo.width).toBe(caja.width);
    expect(cuerpo.x).toBe(caja.x);
    expect(cuerpo.y).toBe(fila[0]!.y + fila[0]!.height);
    expect(cuerpo.y + cuerpo.height).toBe(caja.y + caja.height);
  });
}

test('al volver de Viajes se conservan las tres cifras', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await ingresar(page);
  await page.getByRole('button', { name: 'Unirme con código' }).click();
  const campo = page.getByLabel('Escribe el código de la mesa');
  await campo.fill('012');
  await page.getByRole('tab', { name: 'Viajes' }).click();
  await expect(campo).toBeHidden();
  await page.getByRole('tab', { name: 'Pago' }).click();
  await expect(campo).toBeVisible();
  await expect(campo).toHaveValue('012');
});

test('la segunda consulta entra a la mesa desde Estadísticas', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.unirse.v1',
    JSON.stringify({ estado: 'accepted', tras: 2, mesa: 'PA-4520' })));
  await ingresar(page);
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta);
    const consultar = api.getJoinRequest.bind(api);
    const marcas: number[] = [];
    Object.assign(window, { marcas });
    api.getJoinRequest = (...args: unknown[]) => {
      marcas.push(Date.now());
      return consultar(...args);
    };
  });
  await page.getByRole('button', { name: 'Unirme con código' }).click();
  await page.getByLabel('Escribe el código de la mesa').fill('12345');
  await page.getByRole('button', { name: 'Solicitar unirme' }).click();
  await expect(page.locator('.unirse-espera')).toBeVisible();
  await page.getByRole('tab', { name: 'Estadísticas' }).click();
  await expect(page.locator('.unirse-espera')).toBeHidden();
  const consultas = () => page.evaluate(() => (window as unknown as { marcas: number[] }).marcas);
  const cuentas = [(await consultas()).length];
  for (const ms of [10_500, 10_000]) {
    await page.clock.runFor(ms);
    cuentas.push((await consultas()).length);
  }
  const marcas = await consultas();
  const intervalo = marcas[1] - marcas[0];
  console.log(JSON.stringify({ cuentas, intervalo, entro: page.url().endsWith('/mesa/PA-4520') }));
  expect(cuentas).toEqual([0, 1, 2]);
  expect(intervalo).toBe(10_000);
  await expect(page).toHaveURL(/\/mesa\/PA-4520$/);
  await expect(page.getByRole('heading', { name: '¿Qué consumiste?' })).toBeVisible();
});
