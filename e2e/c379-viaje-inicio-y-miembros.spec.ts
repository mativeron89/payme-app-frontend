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

async function agregarMiembroDeEjemplo(page: Page, viajeId = CANCUN, conPersonal = false): Promise<void> {
  // El mock persiste al resolver cada pedido. La página pública permite editar la fixture sin una petición en vuelo.
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Aviso de privacidad' })).toBeVisible();
  await page.evaluate(({ key, viajeId, miembroId, conPersonal }) => {
    const estado: EstadoViajesMock = JSON.parse(localStorage.getItem(key)!);
    const viaje = estado.viajes.find(v => v.id === viajeId)!;
    viaje.miembros.push({
      id: miembroId, user_id: 'c1000000-0000-4000-8000-000000000901',
      estado: 'activo', first_name: 'Luna', last_name: 'Prado', username: 'luna.prado',
      created_at: '2026-09-01T12:00:00.000Z', invitado_por: null, invitado_en: null,
      eliminada: false, dias_antes_en_inicio: 90,
    });
    if (conPersonal) {
      const user = viaje.miembros.at(-1)!.user_id;
      viaje.tickets.push({ ...viaje.tickets[0]!, id: 'f2000000-0000-4000-8000-000000000301',
        pagado_por: user, cargado_por: user, pagadores: undefined, forma: 'total', lugar: 'Gasto individual de Luna',
        personas: [{ user_id: user, presente: true, listo_en: null, consumo_final_cents: null, asignado_cierre_cents: null }],
        selecciones: [] });
    }
    localStorage.setItem(key, JSON.stringify(estado));
  }, { key: ESTADO, viajeId, miembroId: MEMBRESIA_LUNA, conPersonal });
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
  await expect(hoja).toContainText('Ya no verá el viaje. Puedes volver a invitarlo cuando quieras.');
  await expect(hoja.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  if (info) await captura(page, info, '03-confirmacion');
  await hoja.getByRole('button', { name: 'Quitar', exact: true }).click();
}

test('Mostrar en Inicio guarda sólo la anticipación de la sesión y actualiza su burbuja', async ({ page }, info) => {
  await agregarMiembroDeEjemplo(page);
  await observar(page);
  const burbuja = page.locator('button.viaje-burbuja').filter({ hasText: 'Cancún 2026' });
  await burbuja.click();
  await page.getByRole('button', { name: 'Configuración del viaje', exact: true }).click();
  const opcion = page.getByRole('combobox', { name: 'Mostrar en Inicio' });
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
  // La misma preferencia vuelve a incluirlo al día siguiente, cuando faltan exactamente siete días.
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
      if (id === OAXACA) await expect(page.getByRole('combobox', { name: 'Mostrar en Inicio' })).toHaveCount(0);
      const conConsumos = fila(page, 'Luis Pérez');
      await expect(conConsumos).toBeVisible();
      await expect(conConsumos.locator('.deslizable')).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText('Gasto individual de Luna');
      await confirmar(page, nombreLuna);
      await expect(fila(page, nombreLuna)).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText('Gasto individual de Luna');
    });
  }
}

for (const [viaje, codigo, detalle, nombreCaptura] of [
  [CANCUN, 'viaje_member_cannot_be_removed', 'porque ya tiene consumos o pagos en este viaje.', '04-error-consumos'],
  [MONTERREY, 'viaje_member_transfers_pending', 'hasta que se resuelvan sus transferencias.', '05-error-transferencias'],
] as const) {
  test('el viaje relee el detalle y conserva el error ' + nombreCaptura, async ({ page }, info) => {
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
    const aviso = page.getByRole('alert').filter({ hasText: 'No puedes quitar a ' + nombreLuna + ' ' + detalle });
    await expect(aviso).toBeVisible();
    await aviso.scrollIntoViewIfNeeded();
    await captura(page, info, nombreCaptura);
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
