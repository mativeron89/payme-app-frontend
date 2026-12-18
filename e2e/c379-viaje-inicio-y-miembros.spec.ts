import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { ingresar, irEnLaApp } from './_app';
import type { EstadoViajesMock } from '../src/api/mock/viajes';

const CANCUN = 'd1000000-0000-4000-8000-000000000001';
const MONTERREY = 'd1000000-0000-4000-8000-000000000002';
const OAXACA = 'd1000000-0000-4000-8000-000000000003';
const MEMBRESIA_LUNA = 'd4000000-0000-4000-8000-000000000901';
const ESTADO = 'payme.app.mock.viajes.estado.v1';
const nombreLuna = 'Luna Prado';

type Llamada = readonly [string, ...Array<string | number>];
declare global {
  interface Window { llamadasC379?: Llamada[] }
}

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Mexico_City' });

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    return u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname)
      ? route.fallback() : route.abort('blockedbyclient');
  });
  // Ocho días hasta el inicio de Cancún, fuera de las fechas que cambian el destino de Escanear.
  await page.clock.setFixedTime(new Date('2026-09-27T12:00:00-06:00'));
  await page.addInitScript(() => { localStorage.setItem('payme.app.mock.viajes.v1', 'encendido'); });
  await ingresar(page);
  await expect(page.locator('button.viaje-burbuja').filter({ hasText: 'Cancún 2026' })).toBeVisible();
});

async function captura(page: Page, info: TestInfo, nombre: string): Promise<void> {
  const path = info.outputPath(nombre + '.png');
  await page.screenshot({ path, animations: 'disabled' });
  await info.attach(nombre, { path, contentType: 'image/png' });
}

async function medirAvisoSobreLaBarra(page: Page, info: TestInfo, texto: string): Promise<void> {
  const aviso = page.getByRole('status').filter({ hasText: texto });
  const barra = page.locator('.appbar-block:visible');
  await expect(aviso).toHaveText(texto);
  await expect(aviso).toBeVisible();
  await expect(barra).toBeVisible();
  const circulo = barra.locator('.appbar-fab');
  await expect(circulo).toBeVisible();
  // La entrada desplaza el aviso 16 px. Esperar su animación da la posición en reposo.
  await aviso.evaluate(async el => { await Promise.all(el.getAnimations().map(a => a.finished)); });
  const [rectAviso, rectBarra, rectCirculo] = await Promise.all([
    aviso.boundingBox(), barra.boundingBox(), circulo.boundingBox(),
  ]);
  const pantalla = page.viewportSize();
  if (!rectAviso || !rectBarra || !rectCirculo || !pantalla) throw new Error('Faltan rectángulos para medir el aviso');
  await info.attach('posicion-del-aviso', {
    body: JSON.stringify({ texto, pantalla, aviso: rectAviso, barra: rectBarra, circulo: rectCirculo }), contentType: 'application/json',
  });
  expect(rectAviso.x).toBeGreaterThanOrEqual(0);
  expect(rectAviso.y).toBeGreaterThanOrEqual(0);
  expect(rectAviso.x + rectAviso.width).toBeLessThanOrEqual(pantalla.width);
  const pie = rectAviso.y + rectAviso.height;
  expect(pie).toBeLessThanOrEqual(pantalla.height);
  expect(pie, 'el aviso queda sobre la barra').toBeLessThanOrEqual(rectBarra.y);
  expect(pie, 'el aviso queda sobre el círculo central').toBeLessThanOrEqual(rectCirculo.y);
}

/** Sólo registra las llamadas. Los tres métodos ejecutan siempre el adaptador original. */
async function observar(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
    const llamadas: Llamada[] = [];
    window.llamadasC379 = llamadas;
    const leer = api.getViaje;
    const actualizar = api.actualizarAnticipacion;
    const quitar = api.quitarMiembro;
    api.getViaje = id => { llamadas.push(['detalle', id]); return leer(id); };
    api.actualizarAnticipacion = (id, dias) => { llamadas.push(['anticipacion', id, dias]); return actualizar(id, dias); };
    api.quitarMiembro = (id, miembro) => { llamadas.push(['quitar', id, miembro]); return quitar(id, miembro); };
  });
}

async function agregarMiembroDeEjemplo(page: Page, viajeId = CANCUN, conPersonal = false, titular = false): Promise<void> {
  // El mock persiste al resolver cada pedido. La página pública permite editar la fixture sin una petición en vuelo.
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Aviso de privacidad' })).toBeVisible();
  await page.evaluate(({ key, viajeId, miembroId, conPersonal, titular }) => {
    const estado: EstadoViajesMock = JSON.parse(localStorage.getItem(key)!);
    const viaje = estado.viajes.find(v => v.id === viajeId)!;
    viaje.miembros.push({
      id: miembroId, user_id: 'c1000000-0000-4000-8000-000000000901',
      estado: 'activo', first_name: 'Luna', last_name: 'Prado', username: 'luna.prado',
      created_at: '2026-09-01T12:00:00.000Z', invitado_por: null, invitado_en: null,
      eliminada: false, dias_antes_en_inicio: 90,
    });
    if (conPersonal) {
      // El login del mock tiene una sola identidad semilla. Cada fixture le asigna su rol
      // antes de abrir la pantalla: titular miembro, o creador con Luna como titular.
      const user = titular ? viaje.creado_por : viaje.miembros.at(-1)!.user_id;
      if (titular) viaje.creado_por = viaje.miembros.at(-1)!.user_id;
      viaje.tickets.push({ ...viaje.tickets[0]!, id: 'f2000000-0000-4000-8000-000000000301',
        pagado_por: user, cargado_por: user, pagadores: undefined, forma: 'total', lugar: 'Gasto individual de Luna',
        personas: [{ user_id: user, presente: true, listo_en: null, consumo_final_cents: null, asignado_cierre_cents: null }],
        selecciones: [] });
    }
    localStorage.setItem(key, JSON.stringify(estado));
  }, { key: ESTADO, viajeId, miembroId: MEMBRESIA_LUNA, conPersonal, titular });
  await page.goto('/home');
  await expect(page.locator('button.viaje-burbuja').filter({ hasText: 'Cancún 2026' })).toBeVisible();
}

async function miembros(page: Page, ruta: string): Promise<void> {
  await irEnLaApp(page, ruta);
  const boton = page.getByRole('button', { name: /^Miembros/ });
  await boton.click();
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
}

const fila = (page: Page, nombre: string) => page.locator('li.vjv-miembro')
  .filter({ has: page.getByText(nombre, { exact: true }) });

async function deslizar(page: Page, f: Locator): Promise<void> {
  const frente = f.locator('.deslizable-frente');
  await frente.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const box = await frente.boundingBox();
  if (!box) throw new Error('La fila de ejemplo debe estar visible para deslizarla');
  const x = box.x + box.width - 30;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const distancia of [16, 32, 64, 96, 120]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - distancia, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await cdp.detach();
  }
  await expect(f.locator('.deslizable--abierta')).toHaveCount(1);
}

async function confirmar(page: Page, nombre: string, info?: TestInfo): Promise<void> {
  const f = fila(page, nombre);
  await deslizar(page, f);
  const accion = f.getByRole('button', { name: /Quitar/ });
  await expect(accion).toBeInViewport({ ratio: 1 });
  if (info) await captura(page, info, '02-deslizar-quitar');
  await accion.click();
  const hoja = page.getByRole('dialog', { name: '¿Quitar a ' + nombre + ' del viaje?' });
  await expect(hoja).toContainText('Ya no verá el viaje. Puedes volver a invitar a ' + nombre + ' cuando quieras.');
  await expect(hoja.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  if (info) await captura(page, info, '03-confirmacion');
  await hoja.getByRole('button', { name: 'Quitar', exact: true }).click();
}

test('Aparece en Inicio guarda sólo la anticipación de la sesión y actualiza su burbuja', async ({ page }, info) => {
  await agregarMiembroDeEjemplo(page);
  await observar(page);
  const burbuja = page.locator('button.viaje-burbuja').filter({ hasText: 'Cancún 2026' });
  // D1168 · a 31 días la opción de 30 sigue disponible. El día 7 vuelve a aparecer.
  await page.clock.setFixedTime(new Date('2026-09-04T12:00:00-06:00'));
  await irEnLaApp(page, '/viaje/' + CANCUN);
  await page.getByRole('button', { name: 'Configuración del viaje', exact: true }).click();
  const opcion = page.getByRole('combobox', { name: 'Aparece en Inicio' });
  await expect(opcion).toHaveValue('30');
  expect(await opcion.locator('option').evaluateAll(els => els.map(el => (el as HTMLOptionElement).value)))
    .toEqual(['7', '15', '30', '60', '90']);
  await opcion.scrollIntoViewIfNeeded();
  await captura(page, info, '01-mostrar-en-inicio');
  await opcion.selectOption('7');
  await expect.poll(() => page.evaluate(key => {
    const e: EstadoViajesMock = JSON.parse(localStorage.getItem(key)!);
    const v = e.viajes.find(x => x.nombre === 'Cancún 2026')!;
    return [v.miembros.find(m => m.user_id === v.creado_por)?.dias_antes_en_inicio,
      v.miembros.find(m => m.username === 'luna.prado')?.dias_antes_en_inicio];
  }, ESTADO)).toEqual([7, 90]);
  expect(await page.evaluate(() => window.llamadasC379)).toContainEqual(['anticipacion', CANCUN, 7]);
  await irEnLaApp(page, '/home');
  await expect(page.locator('button.viaje-burbuja').filter({ hasText: 'Monterrey' })).toBeVisible();
  await expect(burbuja).toHaveCount(0);
  await page.getByRole('tab', { name: 'Viajes', exact: true }).click();
  await page.getByRole('button', { name: 'Próximos', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Viajes próximos' }).getByText('Cancún 2026')).toBeVisible();
  // La misma preferencia vuelve a incluirlo en el límite, cuando faltan exactamente siete días.
  await page.clock.setFixedTime(new Date('2026-09-28T12:00:00-06:00'));
  await page.reload();
  await expect(burbuja).toBeVisible();
  await miembros(page, '/viaje/' + CANCUN);
  const html = await page.locator('.vjv-miembros-lista').innerHTML();
  expect(html).not.toMatch(/dias_antes_en_inicio|90 días|90 days|data-[\w-]+="90"/);
});

test('quitar en abierto respeta la fila propia y refresca la lista tras confirmar', async ({ page }, info) => {
  await agregarMiembroDeEjemplo(page);
  await observar(page);
  await miembros(page, '/viaje/' + CANCUN);
  const propia = fila(page, 'Tú');
  await expect(propia).toBeVisible();
  await expect(propia.locator('.deslizable')).toHaveCount(0);
  await expect(propia.getByRole('button', { name: /Quitar/ })).toHaveCount(0);
  await confirmar(page, nombreLuna, info);
  await expect(fila(page, nombreLuna)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.llamadasC379?.slice(-2)))
    .toEqual([['quitar', CANCUN, MEMBRESIA_LUNA], ['detalle', CANCUN]]);
});

for (const [id, ruta] of [[CANCUN, '/viaje/'], [MONTERREY, '/viaje/'], [OAXACA, '/viaje-cerrado/']] as const) {
  for (const conPersonal of [false, true]) {
    test(`quitar a Luna en ${id} con ticket personal ${conPersonal}`, async ({ page }) => {
      await agregarMiembroDeEjemplo(page, id, conPersonal);
      await miembros(page, ruta + id);
      if (id === OAXACA) await expect(page.getByRole('combobox', { name: 'Aparece en Inicio' })).toHaveCount(0);
      const conConsumos = fila(page, 'Luis Pérez');
      await expect(conConsumos).toBeVisible();
      await expect(conConsumos.locator('.deslizable')).toHaveCount(0);
      await confirmar(page, nombreLuna);
      await expect(page.getByText('Quitaste a Luna Prado del viaje.', { exact: true })).toBeVisible();
      await expect(fila(page, nombreLuna)).toHaveCount(0);
    });
  }
}

for (const caso of ['titular', 'creador antes de quitar', 'creador después de quitar'] as const) {
  test('Balance muestra el gasto personal sólo a su titular · ' + caso, async ({ page }) => {
    const titular = caso === 'titular';
    await agregarMiembroDeEjemplo(page, CANCUN, true, titular);
    if (caso === 'creador antes de quitar') {
      await miembros(page, '/viaje/' + CANCUN);
      await expect(fila(page, nombreLuna)).toBeVisible();
    }
    if (caso === 'creador después de quitar') {
      await miembros(page, '/viaje/' + CANCUN);
      await confirmar(page, nombreLuna);
      await expect(page.getByText('Quitaste a Luna Prado del viaje.', { exact: true })).toBeVisible();
      await expect(fila(page, nombreLuna)).toHaveCount(0);
    }
    await irEnLaApp(page, '/viaje-balance/' + CANCUN);
    const consumos = page.locator('.vjb-consumo');
    await expect(consumos.first()).toBeVisible();
    const personal = consumos.filter({ hasText: 'Gasto individual de Luna' });
    if (titular) await expect(personal.locator('.vjv-chip-personal')).toHaveText('Personal');
    else await expect(personal).toHaveCount(0);
  });
}

for (const [viaje, codigo, detalle, nombreCaptura, ancho, alto] of [
  [CANCUN, 'viaje_member_cannot_be_removed', 'porque ya tiene consumos o pagos en este viaje.', '04-error-consumos', 390, 844],
  [CANCUN, 'viaje_member_cannot_be_removed', 'porque ya tiene consumos o pagos en este viaje.', '04-error-consumos', 320, 568],
  [MONTERREY, 'viaje_member_transfers_pending', 'hasta que se resuelvan sus transferencias.', '05-error-transferencias', 390, 844],
] as const) {
  test('el viaje relee el detalle y conserva el error ' + nombreCaptura + ' · es ' + ancho, async ({ page }, info) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await agregarMiembroDeEjemplo(page, viaje);
    await page.evaluate(async ({ id, miembroId, codigo }) => {
      const rutaApi = '/src/api/index.ts';
      const rutaMock = '/src/api/mock/mockApi.ts';
      const { api } = await import(/* @vite-ignore */ rutaApi) as typeof import('../src/api');
      const { MockApiError } = await import(/* @vite-ignore */ rutaMock) as typeof import('../src/api/mock/mockApi');
      const leer = api.getViaje;
      let conflicto = false;
      api.quitarMiembro = async (v, m) => {
        if (v !== id || m !== miembroId) throw Error('La respuesta corresponde sólo a la fila de ejemplo');
        conflicto = true;
        throw new MockApiError(409, codigo, codigo === 'viaje_member_transfers_pending' ? { pendientes: 1 } : { reason: 'selection' });
      };
      api.getViaje = async v => {
        const d = await leer(v);
        if (v !== id || !conflicto) return d;
        return { ...d, miembros: d.miembros.map(m => m.id === miembroId ? { ...m, puedo_quitar: false } : m) };
      };
    }, { id: viaje, miembroId: MEMBRESIA_LUNA, codigo });
    await miembros(page, '/viaje/' + viaje);
    await confirmar(page, nombreLuna);
    await medirAvisoSobreLaBarra(page, info, 'No puedes quitar a ' + nombreLuna + ' ' + detalle);
    await captura(page, info, nombreCaptura + '-' + ancho + 'x' + alto + '-es');
    await expect(fila(page, nombreLuna)).toBeVisible();
    await expect(fila(page, nombreLuna).locator('.deslizable')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('viaje_member_');
  });
}

test('tocar el aviso de baja marca sólo ese aviso y conserva la bandeja', async ({ page }) => {
  const cuerpo = 'Luna Prado te quitó del viaje de ejemplo';
  await page.evaluate(body => {
    const ruta = '/src/api/mock/store.ts';
    return import(/* @vite-ignore */ ruta).then(({ state }: typeof import('../src/api/mock/store')) => {
      const aviso = {
        id: 'd5000000-0000-4000-8000-000000000901', type: 'viaje_member_removed', title: 'Te quitaron del viaje',
        body, payload: { viaje_id: 'd1000000-0000-4000-8000-000000000001' }, related_entity_type: 'viaje',
        related_entity_id: 'd1000000-0000-4000-8000-000000000001', read_at: null, created_at: new Date().toISOString(),
      };
      state.notifications.unshift(aviso);
      (state.destinatarioDeAviso ??= {})[aviso.id] = state.user.id;
    });
  }, cuerpo);
  await irEnLaApp(page, '/avisos');
  const filaAviso = page.locator('.aviso-row').filter({ hasText: cuerpo });
  await expect(filaAviso.getByRole('img', { name: 'Sin leer' })).toBeVisible();
  await filaAviso.getByRole('button', { name: new RegExp(cuerpo) }).click();
  await expect(filaAviso.locator('.aviso-dot.off')).toHaveCount(1);
  await expect(filaAviso.getByText(cuerpo)).toBeVisible();
  await expect(page).toHaveURL(/\/avisos$/);
});

for (const [ancho, alto, idioma] of [[390, 844, 'es'], [390, 844, 'en'], [320, 568, 'es']] as const) {
  test('confirmación, aviso y viaje sin fechas · ' + idioma + ' ' + ancho, async ({ page }, info) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await agregarMiembroDeEjemplo(page);
    await page.goto('/privacy');
    await page.evaluate(({ key, id, idioma }) => {
      const estado: EstadoViajesMock = JSON.parse(localStorage.getItem(key)!);
      const viaje = estado.viajes.find(v => v.id === id)!;
      viaje.fecha_desde = null;
      viaje.fecha_hasta = null;
      localStorage.setItem(key, JSON.stringify(estado));
      localStorage.setItem('payme.app.idioma.v1', idioma);
    }, { key: ESTADO, id: CANCUN, idioma });
    await page.goto('/viaje/' + CANCUN);
    const en = idioma === 'en';
    const sufijo = '-' + ancho + 'x' + alto + '-' + idioma;
    await page.getByRole('button', { name: en ? /^Members/ : /^Miembros/ }).click();
    const luna = fila(page, nombreLuna);
    await deslizar(page, luna);
    await luna.getByRole('button', { name: en ? 'Remove Luna Prado' : 'Quitar Luna Prado' }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja).toContainText(en ? 'They will no longer see the trip. You can invite Luna Prado again anytime.'
      : 'Ya no verá el viaje. Puedes volver a invitar a Luna Prado cuando quieras.');
    await captura(page, info, 'confirmacion' + sufijo);
    await hoja.getByRole('button', { name: en ? 'Remove' : 'Quitar', exact: true }).click();
    await medirAvisoSobreLaBarra(page, info, en ? 'You removed Luna Prado from the trip.' : 'Quitaste a Luna Prado del viaje.');
    await captura(page, info, 'aviso' + sufijo);
    const ajustes = en ? 'Trip settings' : 'Configuración del viaje';
    await page.getByRole('button', { name: ajustes, exact: true }).click();
    await expect(page.getByRole('heading', { name: en ? 'Settings' : 'Configuración', exact: true })).toBeVisible();
    await page.getByRole('button', { name: en ? 'Leave trip' : 'Salir del viaje', exact: true }).scrollIntoViewIfNeeded();
    await expect(page.getByText(en ? 'You removed Luna Prado from the trip.' : 'Quitaste a Luna Prado del viaje.', { exact: true })).toBeHidden();
    await expect(page.getByRole('combobox', { name: en ? 'Shows on Home' : 'Aparece en Inicio' })).toHaveCount(0);
    await captura(page, info, 'sin-fechas' + sufijo);
  });
}

for (const estado of ['abierto', 'cerrado'] as const) {
  test('D1152 · aviso al salir en ' + estado + ' · es 320', async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 568 });
    if (estado === 'abierto') {
      // El viaje recién aceptado permite salir porque todavía no hay consumos propios.
      await irEnLaApp(page, '/avisos');
      await page.getByRole('button', { name: 'Aceptar', exact: true }).click();
      await expect(page.getByText(/· Aceptaste$/)).toBeVisible();
      await irEnLaApp(page, '/viaje/d1000000-0000-4000-8000-000000000005');
      await page.getByRole('button', { name: 'Configuración del viaje', exact: true }).click();
    } else {
      await irEnLaApp(page, '/viaje-cerrado/' + OAXACA);
      await page.evaluate(async () => {
        const ruta = '/src/api/index.ts';
        const { api } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api');
        api.salirDeViaje = async () => { throw new Error('Fallo de ejemplo'); };
      });
    }
    const salir = { name: 'Salir del viaje', exact: true };
    await page.getByRole('button', salir).click();
    const confirmarSalida = page.getByRole('dialog').getByRole('button', salir);
    await expect(confirmarSalida).toBeVisible();
    await page.waitForTimeout(400); // La confirmación descarta los toques durante los primeros 350 ms.
    await confirmarSalida.click();
    const mensaje = estado === 'abierto' ? 'Saliste de Mazatlán diciembre.' : 'No pudimos guardarlo. Prueba de nuevo.';
    await medirAvisoSobreLaBarra(page, info, mensaje);
    await captura(page, info, 'd1152-' + estado + '-320x568-es');
  });
}
