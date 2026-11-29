import { expect, test, type Locator } from '@playwright/test';
import type { Api } from '../src/api';
import { hastaCompartir } from './fixtures/mi-parte-d344';
import * as guia from './_guia';

test.use({ viewport: { width: 320, height: 740 } });

async function medirTabulares(importe: Locator) {
  const medidas = await importe.evaluate(async el => {
    await document.fonts.ready;
    const copia = el.cloneNode(false) as HTMLElement;
    el.after(copia);
    const rango = document.createRange();
    const ancho = (texto: string) => {
      copia.textContent = texto;
      rango.selectNodeContents(copia);
      return rango.getBoundingClientRect().width;
    };
    const par = () => [ancho('$111.11'), ancho('$888.88')];
    const familia = getComputedStyle(copia).fontFamily;
    const variante = getComputedStyle(copia).fontVariantNumeric;
    const tabulares = par();
    copia.style.fontVariantNumeric = 'proportional-nums';
    const proporcionales = par();
    copia.remove();
    return { familia, variante, tabulares, proporcionales };
  });
  expect(medidas.familia).toMatch(/^"Plus Jakarta Sans"/);
  expect(medidas.variante).toBe('tabular-nums');
  expect(medidas.tabulares[0]).toBeGreaterThan(0);
  expect(medidas.tabulares[0]).toBe(medidas.tabulares[1]);
  expect(medidas.proporcionales[0]).not.toBe(medidas.proporcionales[1]);
  await test.info().attach('anchos', { body: JSON.stringify(medidas), contentType: 'application/json' });
}

test('cada importe de la cabecera conserva su ancho y el porcentaje su letra', async ({ page }) => {
  await hastaCompartir(page, { ocr: 'descuento', modo: 'igual' });
  // Respuesta legacy sin restante informativo: se muestra el progreso pagado.
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Api };
    const leer = api.getMesa.bind(api);
    api.getMesa = async (...args) => {
      const respuesta = await leer(...args);
      return { mesa: { ...respuesta.mesa, items: respuesta.mesa.items.map(
        item => ({ ...item, informative_remaining_bps: undefined })) } };
    };
  });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  const resto = page.locator('.mi-meta-resto');
  await expect(resto).toHaveText(/\$[\d.,]+ \(\d+%\)/);
  await expect(resto).toHaveCSS('font-family', /^"DM Sans"/);
  const importes = page.locator('.mi-meta-amt .consumo-importe');
  await expect(importes).toHaveCount(2);
  for (const importe of await importes.all()) {
    await expect(importe).toHaveText(/^\$[\d.,]+$/);
    await medirTabulares(importe);
  }
});

test('dos toques eligen la mitad propia y guardar conserva el pedido y sus centavos', async ({ page }) => {
  const codigo = await hastaCompartir(page, { ocr: 'descuento', modo: 'consumo' });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  const progreso = page.locator('.consumos-progreso');
  await expect(progreso.locator('p')).toHaveText(['0 de 7 platillos elegidos']);
  const verConsumos = progreso.getByRole('button', { name: 'Ver consumos' });
  await expect(verConsumos).toBeVisible();
  expect((await verConsumos.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const anuncio = page.locator('[data-guia="mi-parte"][aria-live="polite"]');
  await expect(anuncio).toBeAttached();
  await expect(anuncio).toBeEmpty();
  const plato = page.getByRole('button', { name: 'Tagliatelle Bolognese, $195', exact: true });
  const id = await page.evaluate(async code => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Api };
    const { mesa } = await api.getMesa(code);
    const lock = api.lockItems.bind(api);
    api.lockItems = (...args) => {
      document.body.dataset.pedidoPropio = JSON.stringify(args);
      return lock(...args);
    };
    return mesa.items.find(i => i.name === 'Tagliatelle Bolognese')!.id;
  }, codigo);
  await plato.click();
  const elegido = page.locator('.qc-mia').first();
  await expect(elegido).toHaveAccessibleDescription('Elegido');
  await expect(elegido).toHaveCSS('animation-duration', '0.15s');
  await expect(elegido).toHaveCSS('border-top-width', '2px');
  await page.getByRole('radio', { name: '½' }).click();
  await expect(progreso.locator('p')).toHaveText(['0 de 7 platillos elegidos']);
  await expect(elegido.locator('.qc-parte')).toHaveText('$97.50');
  await expect(anuncio).toContainText('$91.70');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(elegido).toHaveCSS('animation-name', 'none');
  if (process.env.PAYME_E2E_CAPTURAS) {
    await elegido.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.PAYME_E2E_CAPTURAS}/seleccion-320.png` });
  }
  await page.getByRole('button', { name: 'Soltar Tagliatelle Bolognese' }).click();
  await expect(plato).toHaveAttribute('aria-pressed', 'false');
  await expect(progreso).toContainText('0 de 7 platillos elegidos');
  await plato.click();
  await page.getByRole('radio', { name: '½' }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByText('Listo, quedó guardado')).toBeVisible();
  const pedido = await page.locator('body').getAttribute('data-pedido-propio');
  expect(JSON.parse(pedido!)).toEqual([codigo, [{ item_id: id, fraction_denominator: 2 }], null, null]);
});

test('siete platos a medias dan cero elegidos y un dato ausente oculta la cuenta', async ({ page }) => {
  await hastaCompartir(page, { ocr: 'descuento', modo: 'consumo' });
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Api };
    const leer = api.getMesa.bind(api);
    api.getMesa = async (...args) => {
      const { mesa } = await leer(...args);
      const faltaDato = document.body.dataset.sinRestante === 'si';
      return { mesa: { ...mesa, items: mesa.items.map(item =>
        ({ ...item, remaining_bps: faltaDato ? Number.NaN : 5000 })) } };
    };
  });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.locator('.consumos-progreso p')).toHaveText(['0 de 7 platillos elegidos']);
  await expect(page.locator('.estado-mesa')).toContainText('Quedan 7 platos a medias.');
  await page.evaluate(() => {
    document.body.dataset.sinRestante = 'si';
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.getByText('No pudimos calcular el reparto confirmado')).toBeVisible();
  await expect(page.locator('.consumos-progreso')).toHaveCount(0);
});

test('un plato a medias deja seis enteros y los importes de miles se muestran completos', async ({ page }) => {
  await hastaCompartir(page, { ocr: 'descuento', modo: 'consumo' });
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Api };
    const leer = api.getMesa.bind(api);
    api.getMesa = async (...args) => {
      const { mesa } = await leer(...args);
      const items = mesa.items.map((item, i) => ({
        ...item, quantity: 1, price_cents: i === 0 ? 10100 : 20000, remaining_bps: i === 0 ? 5000 : 0,
      }));
      return { mesa: { ...mesa, items, total_cents: 130100 } };
    };
  });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.locator('.consumos-progreso p')).toHaveText(['6 de 7 platillos elegidos']);
  await expect(page.locator('.estado-mesa')).toContainText('Queda 1 plato a medias.');
  await expect(page.locator('.mi-meta-amt .consumo-importe')).toHaveText(['$1,250.50', '$1,301']);
});

test('la mesa de ejemplo muestra sus platos sin la línea de progreso', async ({ page }) => {
  await guia.entrar(page);
  await guia.abrirDesdeLaTarjeta(page);
  await guia.hastaLaCamara(page);
  await guia.hastaElTicket(page);
  await guia.hastaDividir(page);
  await guia.hastaCompartir(page);
  await guia.hastaTuMesa(page);
  await expect(page.locator('.consumos-progreso')).toHaveCount(0);
});
