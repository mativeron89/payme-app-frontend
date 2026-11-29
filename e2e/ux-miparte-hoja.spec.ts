import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirMesaConLink, ingresar } from './_app';
import { abrirConfiguracionDeLaMesa } from './_mesa';

/**
 * C318 · D1018 (recomendación 6) · la hoja del engranaje de «Tu mesa»: el QR
 * más grande (con su zona de silencio de 4 módulos) y «Compartir por WhatsApp»,
 * que abre `wa.me` con el mensaje de «Compartir la mesa» y el MISMO link que
 * copia «Copiar link» y codifica el QR (D631). Mock, pagos apagados, 320 px.
 *
 * 🔴 Prueba que el SVG es la matriz del link y que el enlace lleva ese link; que
 * la cámara lo lea y que WhatsApp lo abra lo cierra la prueba de Mati (D63).
 */

async function prepararPortapapeles(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const copias: string[] = [];
    Object.defineProperty(window, '__copias', { value: copias });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (texto: string) => { copias.push(texto); } },
    });
    localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled');
  });
}

const copias = (page: Page) => page.evaluate(() => (window as unknown as { __copias: string[] }).__copias);

async function capturar(page: Page, nombre: string): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/${nombre}.png`, animations: 'disabled' });
}

/** ¿El SVG dibuja exactamente la matriz de `link`, con la zona de silencio vacía? */
async function esLaMatrizDe(qr: Locator, link: string): Promise<boolean> {
  return qr.evaluate(async (svg, texto) => {
    const ruta = '/src/qr/codificarQr.ts';
    const { codificarQr } = await import(/* @vite-ignore */ ruta) as {
      codificarQr: (t: string) => { tamano: number; modulos: boolean[][] } | null;
    };
    const m = codificarQr(texto);
    if (!m) return false;
    const lado = m.tamano + 8;
    if (svg.getAttribute('viewBox') !== `0 0 ${lado} ${lado}`) return false;
    const d = svg.querySelector('path')?.getAttribute('d') ?? '';
    const dibujados = new Set<string>();
    for (const x of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      for (let i = 0; i < Number(x[3]); i++) dibujados.add(`${Number(x[2])},${Number(x[1]) + i}`);
    }
    const esperados = new Set<string>();
    m.modulos.forEach((fila, r) => fila.forEach((v, c) => { if (v) esperados.add(`${r + 4},${c + 4}`); }));
    return dibujados.size === esperados.size && [...esperados].every((k) => dibujados.has(k));
  }, link);
}

async function vaAntes(a: Locator, b: Locator): Promise<boolean> {
  const hb = await b.elementHandle();
  return a.evaluate((x, y) => !!y && (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0, hb);
}

test.use({ viewport: { width: 320, height: 740 } });

test('🔴 la hoja: QR grande del link, «Compartir por WhatsApp» con ese mismo link y «Copiar link» igual', async ({ page }) => {
  await prepararPortapapeles(page);
  await ingresar(page);
  const mesa = await abrirMesaConLink(page, { sinGarantia: true });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
  await abrirConfiguracionDeLaMesa(page);
  const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
  const qr = hoja.getByRole('img', { name: `QR para unirse a la mesa ${mesa.code}`, exact: true });
  const wa = hoja.getByRole('link', { name: 'Compartir por WhatsApp', exact: true });
  const copiar = hoja.getByRole('button', { name: 'Copiar link de invitación', exact: true });
  await expect(qr).toBeVisible();
  await expect(wa).toBeVisible();

  // El enlace: wa.me con el mensaje de «Compartir la mesa» y el link exacto.
  const href = (await wa.getAttribute('href'))!;
  expect(href.startsWith('https://wa.me/?text=')).toBe(true);
  expect(decodeURIComponent(href.slice('https://wa.me/?text='.length)))
    .toBe(`Súmate a la mesa ${mesa.code} en PayMe: ${mesa.link}`);
  expect(await wa.getAttribute('target')).toBe('_blank');
  expect(await wa.getAttribute('rel')).toBe('noreferrer');

  await capturar(page, 'c318-02-hoja-qr-whatsapp-320');

  // El mismo link en «Copiar link» y en el QR (D631).
  await copiar.click();
  await expect(page.getByText('Link de invitación copiado ✓', { exact: true })).toBeVisible();
  expect((await copias(page)).at(-1)).toBe(mesa.link);
  expect(await esLaMatrizDe(qr, mesa.link)).toBe(true);

  // Orden: el QR, WhatsApp y después «Copiar link».
  expect(await vaAntes(qr, wa)).toBe(true);
  expect(await vaAntes(wa, copiar)).toBe(true);

  // Tamaños a 320 px: el QR más grande que los 160 de siempre, dentro de la hoja; 44 px para tocar.
  const cajaQr = (await qr.boundingBox())!;
  const cajaHoja = (await hoja.boundingBox())!;
  expect(cajaQr.width).toBeGreaterThanOrEqual(200);
  expect(Math.abs(cajaQr.width - cajaQr.height)).toBeLessThanOrEqual(1);
  expect(cajaQr.x).toBeGreaterThanOrEqual(cajaHoja.x);
  expect(cajaQr.x + cajaQr.width).toBeLessThanOrEqual(cajaHoja.x + cajaHoja.width);
  const cajaWa = (await wa.boundingBox())!;
  expect(cajaWa.height).toBeGreaterThanOrEqual(44);
  expect(await wa.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  const ayuda = hoja.getByText('Que lo escaneen con la cámara.', { exact: true });
  expect(await ayuda.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);

  // Nada de plata en la hoja fuera de la propina de la mesa: ningún importe.
  expect(await hoja.innerText()).not.toMatch(/\$\s?\d/);
});

test('🔴 sin link no hay QR ni WhatsApp en la hoja: «Copiar link» sigue', async ({ page }) => {
  await prepararPortapapeles(page);
  await ingresar(page);
  await abrirMesaConLink(page, { sinGarantia: true });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, unknown> };
    api.createInvitation = () => new Promise(() => undefined);
  });
  await abrirConfiguracionDeLaMesa(page);
  const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
  await expect(hoja.getByRole('button', { name: 'Copiar link de invitación', exact: true })).toBeVisible();
  await expect(hoja.locator('.codigo-qr')).toHaveCount(0);
  await expect(hoja.getByRole('link', { name: 'Compartir por WhatsApp' })).toHaveCount(0);
});
