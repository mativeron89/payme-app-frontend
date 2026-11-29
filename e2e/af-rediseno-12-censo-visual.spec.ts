import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ingresar } from './_app';
import { sacarFoto } from './_camara';
import { enTuMesaConLaLista } from './_mesa';

const CAPTURES_DIR = process.env.AF_CAPTURES_DIR;

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

/**
 * D177 · la cámara: llena la app, sin cabecera ni barra, con toques de tamaño
 * táctil. D212 · la cámara es la nativa; «Escanea el ticket» queda debajo, a
 * pantalla completa, con «Sacar foto» en lugar del disparador.
 */
async function acreditarCamara(page: Page): Promise<void> {
  const disparador = page.getByRole('button', { name: 'Sacar foto', exact: true });
  await expect(disparador).toBeEnabled();
  const [app, pantalla, tiro, galeria] = await Promise.all([
    page.locator('.app').boundingBox(),
    page.locator('.screen.camara').boundingBox(),
    disparador.boundingBox(),
    page.getByRole('button', { name: 'Elegir de la galería o Drive', exact: true }).boundingBox(),
  ]);
  expect(app?.width).toBe(390);
  expect(app?.height).toBe(844);
  expect(pantalla).toEqual(app);
  await expect(page.locator('.screen > .hdr')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toHaveCount(0);
  expect(tiro?.width).toBeGreaterThanOrEqual(64);
  expect(galeria?.width).toBeGreaterThanOrEqual(44);
  expect((tiro?.y ?? 0) + (tiro?.height ?? 0)).toBeLessThanOrEqual(844);
  if (process.env.PAYME_E2E_CAPTURAS) {
    await page.screenshot({ path: `${process.env.PAYME_E2E_CAPTURAS}/censo-03-scan-camara.png` });
  }
}

async function acreditar(
  page: Page,
  nombre: string,
  titleCard = true,
  titlePadding = { top: '16px', right: '18px', bottom: '16px', left: '18px' },
  titleJustify: 'center' | 'flex-start' = 'center',
  /**
   * C318 · D1034 · el Inicio lleva el saludo «Hola, {nombre} 👋» en lugar del logo y del nombre: ahí se mide el
   * saludo (mismo arranque a 16 px, centrado en la fila, antes de la campana). Las demás superficies siguen midiendo
   * el lockup marca/nombre como siempre.
   */
  identidadDeLaBanda: 'logo' | 'saludo' = 'logo',
): Promise<void> {
  const app = page.locator('.app');
  await expect(app).toBeVisible();
  const header = page.locator('.screen > .hdr').first();
  const nav = page.getByRole('navigation', { name: 'Navegación principal' });
  const fab = nav.locator('.appbar-fab');
  const mark = header.locator('.hdr-mark');
  const identity = header.locator('.hdr-user').first();
  const bell = header.locator('.hdr-bell');
  const conSaludo = identidadDeLaBanda === 'saludo';
  const saludo = header.locator('.hdr-saludo');
  const fila = header.locator('.hdr-row').first();
  const [box, headerBox, navBox, fabBox, markBox, identityBox, bellBox] = await Promise.all([
    app.boundingBox(), header.boundingBox(), nav.boundingBox(), (await fab.count()) ? fab.boundingBox() : Promise.resolve(null),
    conSaludo ? Promise.resolve(null) : mark.boundingBox(), conSaludo ? Promise.resolve(null) : identity.boundingBox(),
    bell.boundingBox(),
  ]);
  expect(box?.width).toBe(390);
  expect(box?.height).toBe(844);
  expect(headerBox?.height).toBe(154);
  expect(navBox?.height).toBe(64);
  if (fabBox) {
    const camara = await nav.locator('[data-guia=camara]').count();
    expect(fabBox.width).toBe(camara ? 64 : 56);
    expect(fabBox.height).toBe(camara ? 64 : 56);
    expect((navBox?.y ?? 0) - fabBox.y).toBe(camara ? 32 : 26);
  } else {
    expect((await page.locator('.appbar-continuar').boundingBox())!.width).toBeGreaterThan(340);
  }
  if (conSaludo) {
    await expect(mark).toHaveCount(0);
    await expect(identity).toHaveCount(0);
    const [saludoBox, filaBox] = await Promise.all([saludo.boundingBox(), fila.boundingBox()]);
    expect(saludoBox?.x).toBe(16);
    expect(filaBox?.height).toBe(34);
    expect(Math.abs(((saludoBox?.y ?? 0) + (saludoBox?.height ?? 0) / 2) - ((filaBox?.y ?? 0) + (filaBox?.height ?? 0) / 2)))
      .toBeLessThanOrEqual(1);
    expect((saludoBox?.x ?? 0) + (saludoBox?.width ?? 0)).toBeLessThanOrEqual(bellBox?.x ?? 0);
  } else {
    expect(markBox?.x).toBe(16);
    expect(markBox?.height).toBe(34);
    // M04 (`AF-M01-M03-M04-20260921`, v0.184.0, `9c78a7b`; recepción del Coordinador
    // APP en `ops/coordinacion-app-20260919/RECEPCION_AF_VISUAL_Y_ORDEN_LISTO_20260921.md`):
    // el nombre pertenece al mismo lockup visual que la marca y el `gap` de
    // `.hdr-user-group` pasó de `var(--sp-3)` (12 px) a 10 px. La guarda de CSS vive
    // en `AppHeader.identity.test.tsx`; acá se mide el resultado en píxeles.
    expect((identityBox?.x ?? 0) - ((markBox?.x ?? 0) + (markBox?.width ?? 0))).toBe(10);
    // Decisión de Mati 2026-09-22 («Centrado verticalmente con el logo», orden
    // AF-LISTO-CONFIRMACION-FRACCIONES-HEADER-CLAUDE-20260922): el centro de la
    // TINTA del nombre a la altura del centro del cuadrado azul y de la banda de
    // mayúsculas de «PayMe» (el descendente de la «y» queda fuera, regla del
    // lockup 283d88d). Se mide la tinta con canvas, no la caja: las cajas ya
    // coincidían cuando Mati lo veía desalineado. Medido: 36.0 vs 36.5 y 36.2.
    const tinta = await page.evaluate(() => {
      const baselineOf = (el: HTMLElement) => {
        const probe = document.createElement('span');
        probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline;';
        el.appendChild(probe);
        const y = probe.getBoundingClientRect().y;
        probe.remove();
        return y;
      };
      const ink = (el: HTMLElement, text: string) => {
        const cs = getComputedStyle(el);
        const ctx = document.createElement('canvas').getContext('2d')!;
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const m = ctx.measureText(text);
        return { asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent };
      };
      const user = document.querySelector('.screen > .hdr .hdr-user') as HTMLElement | null;
      const logo = document.querySelector('.screen > .hdr .hdr-logo') as HTMLElement | null;
      const square = document.querySelector('.screen > .hdr .hdr-mark svg rect');
      if (!user || !logo || !square) return null;
      const sq = square.getBoundingClientRect();
      const ub = baselineOf(user);
      const lb = baselineOf(logo);
      const ui = ink(user, user.innerText);
      const caps = ink(logo, 'PM');
      return {
        squareCy: (sq.top + sq.bottom) / 2,
        userInkCy: ((ub - ui.asc) + (ub + ui.desc)) / 2,
        logoCapCy: lb - caps.asc / 2,
      };
    });
    expect(tinta, 'la cabecera tiene nombre, wordmark y cuadrado').not.toBeNull();
    // Revisiones de Mati del 22/09 en su iPhone: 1px (v0.187.2) → 3px (v0.188.1)
    // → iteración 3 (AF-HEADER-ITER3, v0.188.2): igualar LÍNEAS BASE con
    // «PayMe», que es lo que su ojo compara en la foto. `--hdr-user-nudge:
    // 5.5px`, medido en Chromium y WebKit (comentario de `.hdr-user`). Este
    // censo corre en Chromium, donde la tinta del nombre queda 5.01 px por
    // debajo del cuadrado y 5.32 por debajo de las mayúsculas (en WebKit 4.77
    // y 4.40, con las líneas base a 0.08 px). Se acota en Chromium a
    // [4.75, 5.25] respecto del cuadrado: exactamente esta constante.
    const bajada = tinta!.userInkCy - tinta!.squareCy;
    expect(bajada).toBeGreaterThanOrEqual(4.75);
    expect(bajada).toBeLessThanOrEqual(5.25);
    expect(Math.abs(tinta!.userInkCy - tinta!.logoCapCy)).toBeLessThanOrEqual(5.5);
  }
  expect(bellBox?.width).toBeGreaterThanOrEqual(44);
  expect(bellBox?.height).toBeGreaterThanOrEqual(44);
  await expect(header).toHaveCSS('padding-top', '14px');
  await expect(header).toHaveCSS('padding-right', '16px');
  await expect(header).toHaveCSS('padding-bottom', '56px');
  await expect(header).toHaveCSS('padding-left', '16px');
  const row2 = header.locator('.hdr-row-2');
  if (await row2.count()) {
    await expect(row2).toHaveCSS('margin-top', '10px');
    await expect(row2).toHaveCSS('height', '40px');
    const back = row2.locator('.hdr-back');
    await expect(back).toHaveCSS('font-weight', '700');
    const backBox = await back.boundingBox();
    expect(backBox?.width).toBeGreaterThanOrEqual(44);
    expect(backBox?.height).toBeGreaterThanOrEqual(44);
  }
  if (titleCard) {
    const title = page.locator('.screen > .title-card').first();
    const titleBox = await title.boundingBox();
    expect(titleBox?.y).toBe(112);
    expect(titleBox?.height).toBeGreaterThanOrEqual(83);
    await expect(title).toHaveCSS('box-sizing', 'border-box');
    await expect(title).toHaveCSS('padding-top', titlePadding.top);
    await expect(title).toHaveCSS('padding-right', titlePadding.right);
    await expect(title).toHaveCSS('padding-bottom', titlePadding.bottom);
    await expect(title).toHaveCSS('padding-left', titlePadding.left);
    await expect(title).toHaveCSS('justify-content', titleJustify);
  }
  await expect(page.locator('.screen > .scroll, .screen > .ticket-flow-body > .scroll')).toHaveCount(1);
  await expect(page.locator('.screen > .appbar-block')).toHaveCount(1);
  const appbarBlock = nav.locator('..');
  await expect(appbarBlock).toHaveCSS('position', 'absolute');
  await expect(appbarBlock).toHaveCSS('border-top-left-radius', '24px');
  await expect(appbarBlock).toHaveCSS('border-top-right-radius', '24px');
  expect(await page.locator('.screen').evaluate((screen) => {
    const scroll = screen.querySelector(':scope > .scroll, :scope > .ticket-flow-body > .scroll');
    const bar = screen.querySelector(':scope > .appbar-block');
    const padre = scroll?.parentElement;
    // A tamaño normal, la envoltura de División no agrega una caja al layout.
    return Boolean(bar && padre && (padre === screen
      || (padre.parentElement === screen && getComputedStyle(padre).display === 'contents')));
  })).toBe(true);
  const shell = await app.evaluate((node) => ({
    clientHeight: node.clientHeight,
    scrollHeight: node.scrollHeight,
  }));
  expect(shell.scrollHeight).toBe(shell.clientHeight);
  if (!CAPTURES_DIR) return;
  mkdirSync(CAPTURES_DIR, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await app.screenshot({ path: join(CAPTURES_DIR, `${nombre}.png`), animations: 'disabled' });
}

/**
 * F2-03 (R105) · **el corte se declara ANTES del tramo que lo prueba.**
 *
 * Este censo necesita las dos mitades: el riel VIVO para capturar la pantalla de
 * garantía, y el riel CERRADO para el tramo que afirma que el checkout no está.
 * Desde F2 las dos salen de la misma capability, así que no coexisten en un
 * render y el modo se declara en el medio, con recarga.
 *
 * ⚠️ **Se hace así para NO recortar el censo.** Declarar `disabled` desde el
 * arranque habría borrado `05-garantia` —el dueño no admite garantía con el
 * dinero apagado— y las diez superficies aprobadas habrían pasado a nueve. La
 * adenda autoriza declarar el modo; cambiar la población del censo sería cambiar
 * la intención del spec.
 */
async function declararCorteYRecargar(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    localStorage.setItem('payme.app.mock.money_rail.v1', 'disabled');
  });
  await page.reload();
}

test('las diez superficies aprobadas quedan medidas a 390 × 844 (el corte deja fuera pago y comprobante)', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.8088; });
  await ingresar(page);
  await acreditar(page, '01-inicio', false, undefined, undefined, 'saludo');
  const cuentaTab = page.getByRole('tab', { name: 'Cuenta', exact: true });
  await expect(cuentaTab).toHaveCSS('height', '40px');
  await expect(cuentaTab).toHaveCSS('padding-left', '8px');
  await expect(cuentaTab).toHaveCSS('border-top-left-radius', '12px');
  await expect(page.locator('.btabs')).toHaveCSS('display', 'grid');
  const tabWidths = await page.getByRole('tab').evaluateAll((tabs) => (
    tabs.map((tab) => tab.getBoundingClientRect().width)
  ));
  expect(Math.max(...tabWidths) - Math.min(...tabWidths)).toBeLessThanOrEqual(1);
  await expect(page.locator('.mounted-card')).toHaveCSS('border-top-left-radius', '0px');

  await page.getByRole('button', { name: 'Avisos', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Avisos', exact: true })).toBeVisible();
  const garantiaAgregada = page.locator('.aviso-row--guarantee');
  await expect(garantiaAgregada).toHaveCount(1);
  await expect(garantiaAgregada).toHaveCSS('background-color', 'rgb(251, 231, 227)');
  // v0.142.0 · el CTA privado ya está ratificado, pero el censo captura la
  // pantalla ANTES del toque: lazy significa que ningún nombre ni residual se
  // materializa por renderizar el aviso agregado.
  await expect(garantiaAgregada.getByRole('button', { name: 'Quién no pagó' })).toBeVisible();
  await expect(garantiaAgregada).not.toContainText(/Luis|Valeria|Sin asignar/);
  await acreditar(page, '02-notificaciones');
  await page.getByRole('button', { name: 'Volver', exact: true }).click();

  await page.getByRole('button', { name: 'Escanear', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Escanea el ticket', exact: true })).toBeVisible();
  // D177 · el paso 1 es la cámara a pantalla completa, sin el chrome compartido
  // que mide `acreditar`: se mide lo suyo.
  await acreditarCamara(page);
  await sacarFoto(page);
  await expect(page.getByRole('radiogroup', { name: '¿Cómo dividen?' })).toBeVisible();
  // D285 (0.242.0): la tarjeta del ticket lleva el padding 16 / 18 de todas las tarjetas.
  await acreditar(page, '04-division');
  const divisionScroll = await page.locator('.ticket-flow-scroll').evaluate((node) => ({
    clientHeight: node.clientHeight,
    scrollHeight: node.scrollHeight,
  }));
  expect(divisionScroll.scrollHeight).toBe(divisionScroll.clientHeight);

  await page.getByRole('radio', { name: /Cada uno lo suyo/ }).click();
  const sumar = page.getByRole('button', { name: 'Un comensal más' });
  for (let i = 0; i < 4; i += 1) await sumar.click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Garantiza la mesa', exact: true })).toBeVisible();
  await acreditar(page, '05-garantia');
  const [noteBox, guaranteeFabBox] = await Promise.all([
    page.locator('.gar-note-fixed').boundingBox(),
    page.locator('.appbar-fab').boundingBox(),
  ]);
  expect((noteBox?.y ?? Infinity) + (noteBox?.height ?? 0)).toBeLessThan(guaranteeFabBox?.y ?? 0);
  await expect(page.locator('.gar-flow-scroll')).toHaveCSS('padding-bottom', '120px');
  await page.getByRole('radio', { name: /Santander.*4532/ }).click();
  await page.getByRole('button', { name: 'Garantizar', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Compartir la mesa', exact: true })).toBeVisible();
  await acreditar(page, '06-compartir');

  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await enTuMesaConLaLista(page);
  await expect(page.getByText('Elige lo que consumiste', { exact: true })).toHaveCount(0);

  // F2-03 · de acá en adelante el recorrido prueba el CORTE, así que el modo
  // se declara y se recarga. Las seis superficies ya capturadas quedaron con el
  // riel vivo —incluida la garantía, que con el dinero apagado no existe—; la
  // divergencia se declara en la entrega, no se tapa cambiando el censo.
  await declararCorteYRecargar(page);
  await enTuMesaConLaLista(page);
  await expect(page.getByText('Elige lo que consumiste', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/queda reservado/)).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => undefined },
    });
  });
  // D379 · «Copiar link» vive en la hoja del engranaje de «Tu mesa».
  await page.getByRole('button', { name: 'Configuración de la mesa', exact: true }).click();
  await page.getByRole('button', { name: 'Copiar link de invitación', exact: true }).click();
  await expect(page.locator('.toast')).toHaveText('Link de invitación copiado ✓');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Configuración de la mesa' })).toHaveCount(0);
  // M04 (`9c78a7b`, v0.184.0) dejó `.mesa-selection-title` en 12px 16px; D285 (0.242.0) la lleva al padding
  // 16 / 18 de todas las tarjetas, con el cuadro del ícono a la izquierda.
  await acreditar(page, '07-mis-items');
  await page.getByRole('button', { name: 'Tagliatelle Bolognese, $195', exact: true }).click();
  await page.getByRole('button', { name: 'Vino tinto (copa), $60', exact: true }).click();
  // CORTE DEL VIERNES (APP-FE-FRIDAY-NO-PAY-GUARD-02) · el censo se detiene en
  // Mis ítems: 08-pago y 09-comprobante quedan fuera mientras el checkout esté
  // cerrado. El círculo dice «Listo» (desde la decisión 90, con o sin pagos) y
  // no hay pantalla de pago que alcanzar.
  await expect(page.getByRole('button', { name: /^(Listo|Continuar)$/, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pagar mi parte', exact: true })).toHaveCount(0);

  await page.goto('/#/mas');
  await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible();
  const filaConfiguracion = page.locator('.config-card .list-row').first();
  await expect(filaConfiguracion).toHaveCSS('font-size', '16px');
  const altoNormal = await filaConfiguracion.evaluate(el => el.getBoundingClientRect().height);
  expect(altoNormal).toBeGreaterThanOrEqual(60);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await expect(filaConfiguracion).toHaveCSS('font-size', '32px');
  await expect.poll(() => filaConfiguracion.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThan(altoNormal);
  await expect.poll(() => filaConfiguracion.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.evaluate(() => { document.documentElement.style.removeProperty('font-size'); });
  await expect(page.locator('.config-card').getByText('Idioma', { exact: true }).locator('..').locator('svg')).toHaveCount(1);
  await acreditar(page, '10-configuracion');
  await page.goto('/#/mesas');
  await expect(page.getByRole('heading', { name: 'Mesas', exact: true })).toBeVisible();
  await acreditar(page, '11-historial');
  await page.goto('/#/estadisticas');
  await expect(page.getByRole('heading', { name: 'Mis estadísticas', exact: true })).toBeVisible();
  // D479/D482 · Claude Design 0.261: la misma tarjeta de título en cargando y con datos (el título y,
  // debajo, el período). Se mide el estado FINAL; que el paso de uno a otro no mueve nada lo prueba n226.
  await expect(page.locator('.est-resumen .est-total')).toHaveText(/^\$[\d,]+(?:\.\d{2})?$/);
  await acreditar(page, '12-estadisticas');
});

/**
 * n226 · se retiene la respuesta de `getStats` para ver el estado de carga, se
 * mide, se suelta y se vuelve a medir. D479/D482 · la tarjeta es la misma en los
 * dos estados (título y período): la caja y el arranque del contenido de abajo
 * son IGUALES. Nada salta.
 */
test('n226 · «Mis estadísticas»: la tarjeta de título no cambia de tamaño al llegar los datos', async ({ page }) => {
  await ingresar(page);
  await page.evaluate(async () => {
    const apiPath = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ apiPath) as { api: Record<string, unknown> };
    const w = window as unknown as { __n226Soltar?: () => void };
    const original = api.getStats as (...a: unknown[]) => Promise<unknown>;
    api.getStats = (...a: unknown[]) => new Promise((resolve, reject) => {
      w.__n226Soltar = () => { original(...a).then(resolve, reject); };
    });
  });
  await page.goto('/#/estadisticas');
  const tarjeta = page.locator('.screen > .title-card').first();
  const medir = () => tarjeta.evaluate((n) => {
    const r = n.getBoundingClientRect();
    const abajo = document.querySelector('.screen > .scroll')!.getBoundingClientRect();
    return { caja: { x: r.x, y: r.y, w: r.width, h: r.height }, abajo: abajo.y };
  });
  await page.waitForFunction(() => typeof (window as unknown as { __n226Soltar?: unknown }).__n226Soltar === 'function');
  await expect(page.locator('.est-esqueleto')).toBeVisible();
  const cargando = await medir();
  await page.evaluate(() => (window as unknown as { __n226Soltar: () => void }).__n226Soltar());
  await expect(page.locator('.est-resumen .est-total')).toBeVisible();
  await expect(tarjeta.locator('.est-periodo-estado')).toBeVisible();
  const listo = await medir();
  expect(listo.caja).toEqual(cargando.caja);
  expect(listo.abajo).toBe(cargando.abajo);
  expect([cargando.caja.x, cargando.caja.y, cargando.caja.w]).toEqual([16, 112, 358]);
});
