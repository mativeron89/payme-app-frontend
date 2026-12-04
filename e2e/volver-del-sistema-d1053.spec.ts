import { expect, test, type Page } from '@playwright/test';
import { ingresar, irEnLaApp, relojFueraDeLasFechasDeLosViajes } from './_app';
import { FOTO_DE_CAMARA, sacarFoto } from './_camara';
import { abrirConfiguracionDeLaMesa, abrirTusConsumos } from './_mesa';

/**
 * D1053 · el «atrás» del sistema (el gesto de borde de iOS, el botón Atrás) hace lo mismo que el botón de la app:
 * con una hoja abierta la cierra primero, y con platos marcados sin guardar abre «Tienes cambios sin guardar».
 *
 * Todo con `page.goBack()` REAL (un traslado del historial del navegador), nunca con un `popstate` sintético: el
 * sintético no se atiende a propósito (I7, probado en `src/utils/centinelaDeAtras.test.ts`). Chromium con viewport de
 * iPhone: el gesto de borde de Safari y de la PWA instalada dispara el mismo `popstate`, pero eso es inferido hasta la
 * prueba de Mati en el teléfono (D63).
 *
 * Se navega DENTRO de la app (el `navigate` del router, como la barra) para que haya una pantalla de antes de la mesa:
 * así «un solo atrás después lleva a la pantalla anterior» se puede medir de verdad.
 */

const MESA = /\/mesa\/PA-2847$/;
const configuracion = (page: Page) => page.getByRole('dialog', { name: 'Configuración de la mesa' });
const aviso = (page: Page) => page.getByRole('dialog', { name: 'Tienes cambios sin guardar' });
const fila = (page: Page) => page.locator('.qc-renglon').first();

async function irConLaApp(page: Page, pagina: string, param?: string): Promise<void> {
  await page.evaluate(async ([p, q]) => {
    const ruta = '/src/router.ts';
    const { navigate } = await import(/* @vite-ignore */ ruta) as { navigate: (page: string, param?: string) => void };
    navigate(p!, q ?? undefined);
  }, [pagina, param ?? null] as const);
}

/** Cuántas entradas propias hay en el historial: las del módulo, no las de la URL. */
async function centinelas(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const ruta = '/src/utils/centinelaDeAtras.ts';
    const m = await import(/* @vite-ignore */ ruta) as { centinelasEnElHistorial: () => number };
    return m.centinelasEnElHistorial();
  });
}

/** Inicio → Mesas → la mesa, con la app (dos navegaciones internas). */
async function aLaMesa(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled'));
  await ingresar(page, { sinInvitaciones: true });
  await irConLaApp(page, 'mesas');
  await expect(page).toHaveURL(/\/mesas$/);
  await irConLaApp(page, 'mesa', 'PA-2847');
  await expect(page).toHaveURL(MESA);
  await abrirTusConsumos(page);
}

async function marcarUnPlato(page: Page): Promise<void> {
  await fila(page).locator('.qc-libre').click();
  await expect(fila(page).locator('.qc-circulo--marcado')).toBeVisible();
}

async function captura(page: Page, nombre: string): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (!dir) return;
  const banda = page.locator('header.hdr:not(.hdr-compact), header.hdr-compact:has(.hdr-inicio)');
  if (await banda.count()) {
    const saludo = banda.locator('.hdr-saludo');
    await expect(saludo).toHaveCount(1);
    await saludo.evaluate(el => { el.textContent = 'Demo'; });
  }
  // La hoja entra con una animación de 250 ms (D1052): la captura espera a que termine.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  await page.screenshot({ path: `${dir}/${nombre}-${page.viewportSize()!.width}.png` });
}

test.describe('D1053 · el «atrás» del sistema', () => {
  test('1 · I1/I2 · con «Configuración de la mesa» abierta, atrás cierra sólo la hoja: misma URL, mismo foco que Escape', async ({ page }) => {
    await aLaMesa(page);
    // Escape devuelve el foco al engranaje (en el cuadro siguiente): es la referencia del «atrás».
    const engranaje = page.getByRole('button', { name: 'Configuración de la mesa', exact: true });
    await abrirConfiguracionDeLaMesa(page);
    await page.keyboard.press('Escape');
    await expect(configuracion(page)).toHaveCount(0);
    await expect(engranaje).toBeFocused();
    await expect.poll(() => centinelas(page)).toBe(0);

    await abrirConfiguracionDeLaMesa(page);
    await captura(page, 'atras-hoja-abierta');
    await page.goBack();
    await expect(configuracion(page)).toHaveCount(0);
    await expect(page).toHaveURL(MESA);
    await expect(page.locator('.app')).not.toHaveAttribute('inert');
    await expect(engranaje).toBeFocused();
    await captura(page, 'atras-hoja-cerrada');

    // I1 · cerrar por el ✕ deja el historial como estaba: un solo atrás real vuelve a Mesas.
    await abrirConfiguracionDeLaMesa(page);
    await configuracion(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(configuracion(page)).toHaveCount(0);
    await expect.poll(() => centinelas(page)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/mesas$/);
  });

  test('2 · I3 · con un plato marcado, atrás abre «Tienes cambios sin guardar»; «Seguir editando» y otro atrás vuelve a avisar', async ({ page }) => {
    await aLaMesa(page);
    await marcarUnPlato(page);
    await page.goBack();
    await expect(aviso(page)).toBeVisible();
    await expect(page).toHaveURL(MESA);
    await captura(page, 'atras-cambios-sin-guardar');
    await aviso(page).getByRole('button', { name: 'Seguir editando', exact: true }).click();
    await expect(aviso(page)).toHaveCount(0);
    await expect(fila(page).locator('.qc-circulo--marcado')).toBeVisible();
    await expect.poll(() => centinelas(page)).toBe(1);
    await page.goBack();
    await expect(aviso(page)).toBeVisible();
    await expect(page).toHaveURL(MESA);
  });

  test('3 · I4/I5 · «Salir sin guardar» desde el aviso del atrás vuelve a Mesas, y un atrás más va a Inicio', async ({ page }) => {
    await aLaMesa(page);
    await marcarUnPlato(page);
    await page.goBack();
    await aviso(page).getByRole('button', { name: 'Salir sin guardar', exact: true }).click();
    await expect(page).toHaveURL(/\/mesas$/);
    await expect(aviso(page)).toHaveCount(0);
    await expect.poll(() => centinelas(page)).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/(home)?$/);
    await expect(page.getByRole('button', { name: 'Escanear', exact: true })).toBeVisible();
  });

  test('4 · I5 · abrir y cerrar la hoja tres veces no acumula entradas: el largo del historial y el atrás real lo prueban', async ({ page }) => {
    await aLaMesa(page);
    const largo = await page.evaluate(() => history.length);
    for (let vez = 0; vez < 3; vez += 1) {
      await abrirConfiguracionDeLaMesa(page);
      await configuracion(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
      await expect(configuracion(page)).toHaveCount(0);
      await expect.poll(() => centinelas(page)).toBe(0);
    }
    // La entrada del último centinela queda ADELANTE (como cualquier atrás); no se suma ninguna.
    expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(largo + 1);
    await page.goBack();
    await expect(page).toHaveURL(/\/mesas$/);
  });

  test('5 · I6 · con borrador y una hoja: el primer atrás cierra la hoja; el segundo muestra el aviso', async ({ page }) => {
    await aLaMesa(page);
    await marcarUnPlato(page);
    await abrirConfiguracionDeLaMesa(page);
    await page.goBack();
    await expect(configuracion(page)).toHaveCount(0);
    await expect(aviso(page)).toHaveCount(0);
    await expect(page).toHaveURL(MESA);
    await expect.poll(() => centinelas(page)).toBe(1);
    await page.goBack();
    await expect(aviso(page)).toBeVisible();
    await expect(page).toHaveURL(MESA);
  });

  test('7 · StrictMode · abrir la hoja en desarrollo empuja UNA entrada y no baja ninguna (la suelta está diferida)', async ({ page }) => {
    await aLaMesa(page);
    await page.evaluate(() => {
      const w = window as unknown as { __hist: { push: number; go: number } };
      w.__hist = { push: 0, go: 0 };
      const push = history.pushState.bind(history);
      const go = history.go.bind(history);
      history.pushState = (...a: Parameters<History['pushState']>) => { w.__hist.push += 1; push(...a); };
      history.go = (...a: Parameters<History['go']>) => { w.__hist.go += 1; go(...a); };
    });
    const largo = await page.evaluate(() => history.length);
    await abrirConfiguracionDeLaMesa(page);
    await expect.poll(() => centinelas(page)).toBe(1);
    await page.evaluate(() => new Promise((r) => { setTimeout(r, 50); }));
    expect(await page.evaluate(() => (window as unknown as { __hist: { push: number; go: number } }).__hist))
      .toEqual({ push: 1, go: 0 });
    expect(await page.evaluate(() => history.length)).toBe(largo + 1);
  });

  test('9 · «¿Para qué viaje?»: atrás cierra la hoja y NO cambia de pantalla (era el defecto D1053-b)', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
    await page.clock.setFixedTime(new Date('2026-10-13T18:00:00Z'));
    await ingresar(page);
    await expect(page.locator('button.viaje-burbuja').first()).toBeVisible();
    await page.goto('/privacy');
    await page.evaluate(() => {
      const clave = 'payme.app.mock.viajes.estado.v1';
      const datos = JSON.parse(localStorage.getItem(clave)!);
      const viaje = datos.viajes.find((v: { nombre: string }) => v.nombre === 'Cancún 2026');
      datos.viajes.push({ ...viaje, id: 'd1000000-0000-4000-8000-000000000099', nombre: 'Tulum' });
      localStorage.setItem(clave, JSON.stringify(datos));
    });
    await page.clock.setFixedTime(new Date('2026-10-10T18:00:00Z'));
    await page.goto('/home');
    const nueva = page.getByRole('button', { name: 'Escanear ticket para un viaje', exact: true });
    await nueva.click();
    const hoja = page.getByRole('dialog', { name: '¿Para qué viaje?', exact: true });
    await expect(hoja).toBeVisible();
    await page.goBack();
    await expect(hoja).toHaveCount(0);
    await expect(page).toHaveURL(/\/home$/);
    await expect(nueva).toBeVisible();
    await expect(nueva).toBeFocused();
  });
});

/** Cuenta los `history.go` que pide la app desde ahora (para ver que un traslado no se pida dos veces). */
async function contarGo(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const w = window as unknown as { __go: number };
    w.__go = 0;
    const go = history.go.bind(history);
    history.go = (...a: Parameters<History['go']>) => { w.__go += 1; go(...a); };
  });
  return () => page.evaluate(() => (window as unknown as { __go: number }).__go);
}

/** «¿Para qué viaje?» abierta en Inicio (dos viajes que cubren hoy), como en la prueba 9. */
async function hojaDeViajesEnInicio(page: Page) {
  await page.addInitScript(() => localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'));
  await page.clock.setFixedTime(new Date('2026-10-13T18:00:00Z'));
  await ingresar(page);
  await expect(page.locator('button.viaje-burbuja').first()).toBeVisible();
  await page.goto('/privacy');
  await page.evaluate(() => {
    const clave = 'payme.app.mock.viajes.estado.v1';
    const datos = JSON.parse(localStorage.getItem(clave)!);
    const viaje = datos.viajes.find((v: { nombre: string }) => v.nombre === 'Cancún 2026');
    datos.viajes.push({ ...viaje, id: 'd1000000-0000-4000-8000-000000000099', nombre: 'Tulum' });
    localStorage.setItem(clave, JSON.stringify(datos));
  });
  await page.clock.setFixedTime(new Date('2026-10-10T18:00:00Z'));
  await page.goto('/home');
  const nueva = page.getByRole('button', { name: 'Escanear ticket para un viaje', exact: true });
  const hoja = page.getByRole('dialog', { name: '¿Para qué viaje?', exact: true });
  return { nueva, hoja };
}

/**
 * e06:H1 / E14:H1 · «adelante» después de cerrar una hoja. Cerrar deja la entrada del centinela ADELANTE; el router
 * escucha `popstate` una vez por `useRoute()` montado (2 en la mesa, 3 en Inicio), y el centinela tiene que atender
 * ese `popstate` una sola vez: un solo `history.go(-1)`, la misma pantalla y ningún aviso.
 */
test.describe('e06:H1 · «adelante» después de cerrar una hoja se queda en la pantalla', () => {
  test('mesa · hoja, ✕ y adelante: se queda en la mesa con un solo go', async ({ page }) => {
    await aLaMesa(page);
    const gos = await contarGo(page);
    await abrirConfiguracionDeLaMesa(page);
    await configuracion(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect.poll(() => centinelas(page)).toBe(0);
    await page.goForward();
    await expect.poll(() => gos()).toBe(2);
    await page.evaluate(() => new Promise((r) => { setTimeout(r, 150); }));
    expect(await gos()).toBe(2);
    await expect(page).toHaveURL(MESA);
    await expect(aviso(page)).toHaveCount(0);
  });

  test('mesa · hoja cerrada con atrás y adelante: se queda en la mesa', async ({ page }) => {
    await aLaMesa(page);
    await abrirConfiguracionDeLaMesa(page);
    await page.goBack();
    await expect(configuracion(page)).toHaveCount(0);
    const gos = await contarGo(page);
    await page.goForward();
    await expect.poll(() => gos()).toBe(1);
    await page.evaluate(() => new Promise((r) => { setTimeout(r, 150); }));
    expect(await gos()).toBe(1);
    await expect(page).toHaveURL(MESA);
    await expect(page.getByRole('heading', { name: 'Tu mesa', exact: true })).toBeVisible();
  });

  test('mesa · plato marcado + hoja, ✕ y adelante: sin «Tienes cambios sin guardar» espurio', async ({ page }) => {
    await aLaMesa(page);
    await marcarUnPlato(page);
    await abrirConfiguracionDeLaMesa(page);
    await configuracion(page).getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect.poll(() => centinelas(page)).toBe(1);
    await page.goForward();
    await page.evaluate(() => new Promise((r) => { setTimeout(r, 150); }));
    await expect(aviso(page)).toHaveCount(0);
    await expect(page).toHaveURL(MESA);
    await expect(fila(page).locator('.qc-circulo--marcado')).toBeVisible();
    await expect.poll(() => centinelas(page)).toBe(1);
  });

  test('Inicio · «¿Para qué viaje?», ✕ y adelante: se queda en Inicio con un solo go', async ({ page }) => {
    const { nueva, hoja } = await hojaDeViajesEnInicio(page);
    const gos = await contarGo(page);
    await nueva.click();
    await expect(hoja).toBeVisible();
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(hoja).toHaveCount(0);
    await expect.poll(() => centinelas(page)).toBe(0);
    await page.goForward();
    await expect.poll(() => gos()).toBe(2);
    await page.evaluate(() => new Promise((r) => { setTimeout(r, 150); }));
    expect(await gos()).toBe(2);
    await expect(page).toHaveURL(/\/home$/);
    await expect(nueva).toBeVisible();
  });
});

/** e06:H2 · los diálogos que no usan `useHojaModal` (el detalle digital, las capas de «Fotos al volver») y el visor. */
test.describe('e06:H2 · el atrás cierra el visor del ticket, el detalle digital y la foto grande', () => {
  async function visorDeMesas(page: Page) {
    await page.addInitScript(() => {
      if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
      localStorage.setItem('payme.app.mock.mis_mesas.v1', 'sin_cobro');
      localStorage.setItem('payme.app.mock.ticket_image.v1', 'encendido');
    });
    await relojFueraDeLasFechasDeLosViajes(page);
    await ingresar(page);
    await irEnLaApp(page, '/mesas');
    await expect(page.locator('.tu-mesa').first()).toBeVisible();
    await page.getByRole('button', { name: 'Ver la foto del ticket de Café Tacuba', exact: true }).click();
    await expect(page.locator('.visor-ticket')).toBeVisible();
  }

  test('visor del ticket abierto: atrás lo cierra y sigue en Mesas', async ({ page }) => {
    await visorDeMesas(page);
    await page.goBack();
    await expect(page.locator('.visor-ticket')).toHaveCount(0);
    await expect(page).toHaveURL(/\/mesas$/);
    await expect(page.locator('.tu-mesa').first()).toBeVisible();
  });

  test('detalle digital encima del visor: atrás vuelve al visor; otro atrás cierra el visor', async ({ page }) => {
    await visorDeMesas(page);
    const ver = page.getByRole('dialog').getByRole('button', { name: 'Ver consumos', exact: true });
    await ver.click();
    const detalle = page.getByRole('dialog', { name: 'Detalle digital del ticket' });
    await expect(detalle).toBeVisible();
    await page.goBack();
    await expect(detalle).toHaveCount(0);
    await expect(page.locator('.visor-ticket')).toBeVisible();
    await expect(ver).toBeFocused();
    await expect(page).toHaveURL(/\/mesas$/);
    await expect.poll(() => centinelas(page)).toBe(1);
    await page.goBack();
    await expect(page.locator('.visor-ticket')).toHaveCount(0);
    await expect(page).toHaveURL(/\/mesas$/);
  });

  test('«Fotos al volver»: atrás con la foto grande la cierra y sigue en el escaneo con la foto', async ({ page }) => {
    await page.addInitScript(() => {
      if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
      localStorage.setItem('payme.app.mock.ocr_pages.v1', 'encendido');
    });
    await relojFueraDeLasFechasDeLosViajes(page);
    await ingresar(page);
    await page.getByRole('button', { name: 'Escanear', exact: true }).click();
    await expect(page).toHaveURL(/\/scan$/);
    await expect.poll(() => page.evaluate(async () => {
      const ruta = '/src/api/ocrPaginas.ts';
      const m = await import(/* @vite-ignore */ ruta) as { capacidadOcrPaginas: () => unknown };
      return m.capacidadOcrPaginas() !== null;
    })).toBe(true);
    await sacarFoto(page, FOTO_DE_CAMARA, { usar: false });
    const filaDeFotos = page.locator('.fotos-al-volver').getByRole('list', { name: 'Fotos del ticket' });
    await expect(filaDeFotos.getByRole('listitem')).toHaveCount(1);
    await filaDeFotos.getByRole('button', { name: 'Ver la foto 1', exact: true }).click();
    const vista = page.getByRole('dialog', { name: 'Foto 1', exact: true });
    await expect(vista).toBeVisible();
    await page.goBack();
    await expect(vista).toHaveCount(0);
    await expect(page).toHaveURL(/\/scan$/);
    await expect(filaDeFotos.getByRole('listitem')).toHaveCount(1);
  });
});

test('E14:H3 · cerrar con «Seguir editando» el aviso que abrió el atrás devuelve el foco a Volver', async ({ page }) => {
  await aLaMesa(page);
  await marcarUnPlato(page);
  await page.goBack();
  await expect(aviso(page)).toBeVisible();
  await aviso(page).getByRole('button', { name: 'Seguir editando', exact: true }).click();
  await expect(aviso(page)).toHaveCount(0);
  await expect(page.locator('.app').getByRole('button', { name: 'Volver', exact: true }).first()).toBeFocused();
});
