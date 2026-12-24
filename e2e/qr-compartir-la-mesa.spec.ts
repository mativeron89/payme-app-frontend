import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirMesaConLink, ingresar } from './_app';
import { sacarFoto } from './_camara';
import { contarLaRed, SONDAS_DE_RED, sondearLaRed } from './_guia';
import { abrirConfiguracionDeLaMesa } from './_mesa';

/**
 * D622 · AF-3 · mejora 6 (§7) · el QR de «Compartir la mesa» y de la hoja del
 * engranaje. D630: generador propio. D631: abre el link directo, el MISMO de
 * «Copiar link».
 *
 * Se mide en el mock con los pagos apagados: el QR está donde va (entre el
 * código y los botones), dibuja exactamente la matriz del link copiado con su
 * zona de silencio, no pide nada a la red, y no aparece sin link.
 *
 * 🔴 Esto prueba que el SVG es la matriz del link, no que la cámara lo lea: eso
 * lo cierra la prueba de Mati con el iPhone (D63).
 *
 * Capturas a 390×844 (proyecto `movil`) sólo con `PAYME_E2E_CAPTURAS`.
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

async function capturar(page: Page, nombre: string, mostrar?: Locator): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (!dir) return;
  if (mostrar) await mostrar.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${dir}/${nombre}.png`, animations: 'disabled' });
}

const qrDe = (raiz: Locator, code: string) => raiz.getByRole('img', { name: `QR para unirse a la mesa ${code}`, exact: true });

/**
 * Lee el SVG y lo compara con la matriz del `link` (calculada en la página con el
 * mismo generador): los módulos oscuros del `path`, uno por uno, y que ninguno
 * caiga en la zona de silencio.
 */
async function medirElQr(qr: Locator, link: string) {
  return qr.evaluate(async (svg, texto) => {
    const ruta = '/src/qr/codificarQr.ts';
    const { codificarQr } = await import(/* @vite-ignore */ ruta) as {
      codificarQr: (t: string) => { tamano: number; modulos: boolean[][] } | null;
    };
    const m = codificarQr(texto);
    if (!m) return { error: 'el link no entra' };
    const lado = m.tamano + 8;
    const vb = svg.getAttribute('viewBox');
    const rect = svg.querySelector('rect');
    const paths = svg.querySelectorAll('path');
    const d = paths[0]?.getAttribute('d') ?? '';
    const dibujados = new Set<string>();
    for (const x of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      for (let i = 0; i < Number(x[3]); i++) dibujados.add(`${Number(x[2])},${Number(x[1]) + i}`);
    }
    const esperados = new Set<string>();
    m.modulos.forEach((fila, r) => fila.forEach((v, c) => { if (v) esperados.add(`${r + 4},${c + 4}`); }));
    const enLaZona = [...dibujados].filter((k) => {
      const [r, c] = k.split(',').map(Number);
      return r < 4 || c < 4 || r >= lado - 4 || c >= lado - 4;
    });
    const caja = svg.getBoundingClientRect();
    return {
      error: null,
      viewBoxOk: vb === `0 0 ${lado} ${lado}`,
      fondo: rect ? `${rect.getAttribute('width')}x${rect.getAttribute('height')} ${rect.getAttribute('fill')}` : null,
      fondoEsperado: `${lado}x${lado} #fff`,
      paths: paths.length,
      iguales: dibujados.size === esperados.size && [...esperados].every((k) => dibujados.has(k)),
      oscuros: dibujados.size,
      enLaZona: enLaZona.length,
      externos: svg.querySelectorAll('image, img, foreignObject, use, [href]').length,
      ancho: Math.round(caja.width),
    };
  }, link);
}

/**
 * El tamaño depende del lugar: ~150–170 px en «Compartir la mesa» (§7) y, desde C318 (D1018, recomendación 6),
 * más grande en la hoja del engranaje (`min(232px, 100%)` en `ux-miparte.css`). A 390 px de ancho.
 */
function esElQrDelLink(r: Awaited<ReturnType<typeof medirElQr>>, lugar: 'compartir' | 'hoja' = 'hoja'): void {
  expect(r.error).toBeNull();
  expect(r).toMatchObject({ viewBoxOk: true, paths: 1, iguales: true, enLaZona: 0, externos: 0 });
  expect(r.fondo).toBe(r.fondoEsperado);
  expect(r.oscuros).toBeGreaterThan(100);
  if (lugar === 'compartir') {
    expect(r.ancho).toBeGreaterThanOrEqual(150);
    expect(r.ancho).toBeLessThanOrEqual(180);
  } else {
    expect(r.ancho).toBeGreaterThanOrEqual(200);
    expect(r.ancho).toBeLessThanOrEqual(232);
  }
}

/** `a` va antes que `b` en el documento. */
async function vaAntes(a: Locator, b: Locator): Promise<boolean> {
  const hb = await b.elementHandle();
  return a.evaluate((x, y) => !!y && (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0, hb);
}

/**
 * D622 · AF-4 · M1 de E06 sobre AF-3 · un espía sobre la FACHADA (`api.createInvitation`), no un contador de red: en
 * mock no hay HTTP, y lo que importa es cuántas veces la app le pide el link al dueño. `modo` cambia la respuesta:
 * - `sinLink`: la invitación sin `link` (el dueño no lo mandó), así la app no lo guarda y cada pedido llega a la
 *   fachada: mide cuántas veces la HOJA lo pide;
 * - `vence`: el primero vence a los `venceEnMs` y cada link lleva su número (`&n=1`, `&n=2`…), para distinguirlos.
 */
async function espiarCrearInvitacion(page: Page, modo: 'igual' | 'sinLink' | 'vence', venceEnMs = 0): Promise<void> {
  await page.evaluate(async ({ modo, venceEnMs }) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, unknown> };
    const w = window as unknown as { __pedidosDeLink: number; __crearOriginal?: unknown };
    w.__crearOriginal ??= api.createInvitation;
    const original = w.__crearOriginal as (...a: unknown[]) => Promise<{ invitation: Record<string, unknown>; link?: string }>;
    w.__pedidosDeLink = 0;
    api.createInvitation = async (...a: unknown[]) => {
      w.__pedidosDeLink += 1;
      const n = w.__pedidosDeLink;
      const r = await original(...a);
      if (modo === 'sinLink') return { ...r, link: undefined };
      if (modo === 'vence') {
        const expires_at = new Date(Date.now() + (n === 1 ? venceEnMs : 3_600_000)).toISOString();
        return { ...r, link: `${r.link}&n=${n}`, invitation: { ...r.invitation, expires_at } };
      }
      return r;
    };
  }, { modo, venceEnMs });
}

const pedidosDeLink = (page: Page) => page.evaluate(() => (window as unknown as { __pedidosDeLink: number }).__pedidosDeLink);

async function aTuMesaConLink(page: Page) {
  await prepararPortapapeles(page);
  await ingresar(page);
  const mesa = await abrirMesaConLink(page, { sinGarantia: true });
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
  return mesa;
}

test.describe('D622 · AF-4 · M1 y m2 de E06 · cuántas veces la hoja pide el link y su vencimiento', () => {
  test('🔴 M1 · la hoja pide el link UNA vez por apertura: ni al releer la mesa (10 s, D79) ni en otro render', async ({ page }) => {
    await aTuMesaConLink(page);
    await espiarCrearInvitacion(page, 'sinLink');
    await abrirConfiguracionDeLaMesa(page);
    await expect.poll(() => pedidosDeLink(page)).toBe(1);
    // Más que una relectura completa con la hoja abierta: cada relectura vuelve a dibujar la hoja.
    await page.waitForTimeout(12_000);
    expect(await pedidosDeLink(page)).toBe(1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Configuración de la mesa' })).toHaveCount(0);
    expect(await pedidosDeLink(page)).toBe(1);
    // Otra apertura, otro pedido (sin link guardado).
    await abrirConfiguracionDeLaMesa(page);
    await expect.poll(() => pedidosDeLink(page)).toBe(2);
    await page.waitForTimeout(1_000);
    expect(await pedidosDeLink(page)).toBe(2);
  });

  test('🔴 M1 · con el link vigente guardado, reabrir la hoja no lo vuelve a pedir', async ({ page }) => {
    const mesa = await aTuMesaConLink(page);
    await espiarCrearInvitacion(page, 'igual');
    await abrirConfiguracionDeLaMesa(page);
    const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
    await expect(qrDe(hoja, mesa.code)).toBeVisible();
    expect(await pedidosDeLink(page)).toBe(1);
    await page.keyboard.press('Escape');
    await abrirConfiguracionDeLaMesa(page);
    await expect(qrDe(hoja, mesa.code)).toBeVisible();
    await page.waitForTimeout(1_000);
    expect(await pedidosDeLink(page)).toBe(1);
  });

  test('🔴 m2 · el QR vencido se va, y el de «Copiar link» es el que queda: el mismo link en los dos', async ({ page }) => {
    const mesa = await aTuMesaConLink(page);
    await espiarCrearInvitacion(page, 'vence', 4_000);
    await abrirConfiguracionDeLaMesa(page);
    const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
    const qr = qrDe(hoja, mesa.code);
    await expect(qr).toBeVisible();
    esElQrDelLink(await medirElQr(qr, `${mesa.link}&n=1`));
    // Al vencer, sin QR (con la hoja abierta): no se muestra un link que ya no sirve.
    await expect(qr).toHaveCount(0, { timeout: 8_000 });
    await expect(hoja.locator('.codigo-qr')).toHaveCount(0);
    // «Copiar link» genera el nuevo, y el QR vuelve con ESE link (D631: el mismo que se copia).
    await hoja.getByRole('button', { name: 'Copiar link de invitación', exact: true }).click();
    await expect(page.getByText('Link de invitación copiado ✓', { exact: true })).toBeVisible();
    const copiado = (await copias(page)).at(-1)!;
    expect(copiado).toBe(`${mesa.link}&n=2`);
    await expect(qr).toBeVisible();
    esElQrDelLink(await medirElQr(qr, copiado));
    // Vigente: reabrir no lo pide otra vez.
    await page.keyboard.press('Escape');
    await abrirConfiguracionDeLaMesa(page);
    await expect(qr).toBeVisible();
    esElQrDelLink(await medirElQr(qr, copiado));
    expect(await pedidosDeLink(page)).toBe(2);
  });

  /**
   * D622 · AF-6 · i2 de E06 sobre AF-4 · el QR vencido se va por DOS mecanismos: el temporizador que descarta el link
   * al vencer (`MesaScreen`, el efecto de `linkDelQr`) y el chequeo de `linkDelQrVigente` al dibujar. Con los dos
   * juntos, sacar uno solo no rompía nada (MU3 y MU5 sobrevivían por separado). Cada test de abajo deja vivo uno solo:
   * - corriendo `Date.now` hacia adelante, el temporizador (de 60 s) todavía no salta: lo saca el chequeo al dibujar,
   *   que es el que sostiene el caso del iPhone, donde una pestaña en segundo plano no corre temporizadores;
   * - corriéndolo hacia atrás después del vencimiento, el chequeo vuelve a dar «vigente»: si el QR no reaparece es
   *   porque el temporizador ya descartó el link.
   */
  async function desfasarElReloj(page: Page, ms: number): Promise<void> {
    await page.evaluate((desfase) => {
      const w = window as unknown as { __dateNowReal?: () => number };
      w.__dateNowReal ??= Date.now.bind(Date);
      const real = w.__dateNowReal;
      Date.now = () => real() + desfase;
    }, ms);
  }

  test('🔴 i2 · sólo el chequeo al dibujar: con el reloj pasado el vencimiento y sin que salte el temporizador, el QR se va', async ({ page }) => {
    const mesa = await aTuMesaConLink(page);
    await espiarCrearInvitacion(page, 'vence', 60_000);
    await abrirConfiguracionDeLaMesa(page);
    const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
    const qr = qrDe(hoja, mesa.code);
    await expect(qr).toBeVisible();
    await desfasarElReloj(page, 61_000);
    // Mucho antes de los 60 s del temporizador: lo saca el chequeo, en el próximo dibujo.
    await expect(qr).toHaveCount(0, { timeout: 5_000 });
    await expect(hoja).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Copiar link de invitación', exact: true })).toBeVisible();
  });

  test('🔴 i2 · sólo el temporizador: vencido y con el reloj vuelto atrás, el QR no reaparece porque el link ya se descartó', async ({ page }) => {
    const mesa = await aTuMesaConLink(page);
    await espiarCrearInvitacion(page, 'vence', 3_000);
    await abrirConfiguracionDeLaMesa(page);
    const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
    const qr = qrDe(hoja, mesa.code);
    await expect(qr).toBeVisible();
    await expect(qr).toHaveCount(0, { timeout: 8_000 });
    // Con el reloj un minuto atrás, `linkDelQrVigente` diría «vigente» otra vez: sólo un link ya descartado lo impide.
    await desfasarElReloj(page, -60_000);
    await page.waitForTimeout(3_000);
    await expect(qr).toHaveCount(0);
    await expect(hoja).toBeVisible();
    expect(await pedidosDeLink(page)).toBe(1);
  });

  test('m2 · vencido con la hoja cerrada: la próxima apertura lo pide otra vez', async ({ page }) => {
    const mesa = await aTuMesaConLink(page);
    await espiarCrearInvitacion(page, 'vence', 2_000);
    await abrirConfiguracionDeLaMesa(page);
    const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
    await expect(qrDe(hoja, mesa.code)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(3_000);
    await abrirConfiguracionDeLaMesa(page);
    await expect.poll(() => pedidosDeLink(page)).toBe(2);
    esElQrDelLink(await medirElQr(qrDe(hoja, mesa.code), `${mesa.link}&n=2`));
  });
});

test.describe('D622 · AF-3 · el QR de la mesa', () => {
  test('🔴 «Compartir la mesa»: entre el código y los botones, es el link copiado, con su zona de silencio y sin red', async ({ page }) => {
    await prepararPortapapeles(page);
    await ingresar(page);
    const mesa = await abrirMesaConLink(page, { sinGarantia: true });
    const tarjeta = page.locator('.share-card');
    const qr = qrDe(tarjeta, mesa.code);
    await expect(qr).toBeVisible();
    await expect(tarjeta.getByText('Que lo escaneen con la cámara.', { exact: true })).toHaveCount(0);
    await capturar(page, 'movil-qr-compartir-la-mesa', qr);
    // El nombre accesible no lleva el link ni su credencial.
    expect(await qr.getAttribute('aria-label')).not.toContain('?t=');
    expect(await vaAntes(tarjeta.locator('.share-code'), qr)).toBe(true);
    expect(await vaAntes(qr, tarjeta.locator('.share-actions'))).toBe(true);

    // Dibujar el QR no pide nada a la red: se cuenta desde que ya está en pantalla, releyéndolo entero.
    const red = await contarLaRed(page);
    await page.getByRole('button', { name: 'Copiar link', exact: true }).click();
    await expect(page.getByText('Link de invitación copiado ✓', { exact: true })).toBeVisible();
    const [copiado] = await copias(page);
    expect(copiado).toBe(mesa.link);
    esElQrDelLink(await medirElQr(qr, copiado!), 'compartir');
    await sondearLaRed(page);
    const r = await red.cerrar();
    expect(r.contados.sort(), JSON.stringify(r)).toEqual([...SONDAS_DE_RED].sort());
  });

  test('🔴 la hoja del engranaje: el mismo QR, entre el código y los botones, sin red y con «Copiar link» del mismo link', async ({ page }) => {
    await prepararPortapapeles(page);
    await ingresar(page);
    const mesa = await abrirMesaConLink(page, { sinGarantia: true });
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
    // El mock no hace HTTP: abrir la hoja y pedir el link no sale a la red.
    const red = await contarLaRed(page);
    await abrirConfiguracionDeLaMesa(page);
    const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
    const qr = qrDe(hoja, mesa.code);
    await expect(qr).toBeVisible();
    await expect(hoja.getByText('Que lo escaneen con la cámara.', { exact: true })).toHaveCount(0);
    await capturar(page, 'movil-qr-hoja-del-engranaje');
    expect(await vaAntes(hoja.locator('.mesa-codigo-para-unirse'), qr)).toBe(true);
    expect(await vaAntes(qr, hoja.getByRole('button', { name: 'Copiar link de invitación', exact: true }))).toBe(true);
    await hoja.getByRole('button', { name: 'Copiar link de invitación', exact: true }).click();
    await expect(page.getByText('Link de invitación copiado ✓', { exact: true })).toBeVisible();
    const lista = await copias(page);
    // D631 · el QR codifica lo que copia «Copiar link», que es el link del paso «Compartir la mesa».
    expect(lista.at(-1)).toBe(mesa.link);
    esElQrDelLink(await medirElQr(qr, lista.at(-1)!));
    await sondearLaRed(page);
    const r = await red.cerrar();
    expect(r.contados.sort(), JSON.stringify(r)).toEqual([...SONDAS_DE_RED].sort());
  });

  test('🔴 sin link no hay QR: mientras se genera, con error, y en la hoja si el link no llega', async ({ page }) => {
    await prepararPortapapeles(page);
    await ingresar(page);
    // El link no llega nunca (en vuelo), como la fachada de verdad con la red colgada.
    const colgar = () => page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, unknown> };
      const w = window as unknown as { __crearInvitacion?: unknown };
      w.__crearInvitacion ??= api.createInvitation;
      api.createInvitation = () => new Promise(() => undefined);
    });
    const fallar = () => page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, unknown> };
      api.createInvitation = () => Promise.reject(Object.assign(new Error('mock'), { status: 500, code: 'internal' }));
    });
    const restaurar = () => page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, unknown> };
      api.createInvitation = (window as unknown as { __crearInvitacion: unknown }).__crearInvitacion;
    });
    await colgar();
    await page.getByRole('button', { name: 'Escanear', exact: true }).click();
    // El mismo recorrido de `abrirMesaConLink`, hasta «Compartir la mesa», sin leer el link (no llega).
    await sacarFoto(page);
    await expect(page.getByRole('radio', { name: /Pagar el total/ })).toBeVisible();
    await page.getByRole('radio', { name: /En partes iguales/ }).click();
    const masUno = page.getByRole('button', { name: 'Un comensal más' });
    await masUno.click();
    await masUno.click();
    await masUno.click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('heading', { name: 'Compartir la mesa' })).toBeVisible();
    await expect(page.getByText('Generando el link…', { exact: true })).toBeVisible();
    const code = (await page.locator('.share-code-txt').textContent())!.trim();
    await expect(page.getByRole('img', { name: /^QR para unirse/ })).toHaveCount(0);
    await expect(page.locator('.codigo-qr')).toHaveCount(0);

    // Con error: tampoco. Se sigue dentro de la app (sin recargar: la fachada cambiada vive en esta página).
    await fallar();
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
    await abrirConfiguracionDeLaMesa(page);
    const hoja = page.getByRole('dialog', { name: 'Configuración de la mesa' });
    await expect(hoja.locator('.mesa-codigo-para-unirse')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Copiar link de invitación', exact: true })).toBeVisible();
    await expect(page.locator('.codigo-qr')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // Control positivo en el mismo caso: con la fachada de siempre, la hoja sí lo muestra.
    await restaurar();
    await abrirConfiguracionDeLaMesa(page);
    await expect(qrDe(page.getByRole('dialog', { name: 'Configuración de la mesa' }), code)).toBeVisible();
  });
});
