import { expect, test, type Page, type Locator, type TestInfo } from '@playwright/test';
import type { Api } from '../src/api';
import type { CuerpoDeReparto } from '../src/api/reparto';
import type { SelectionClosureConfirmation } from '../src/api/types';
import { ingresar } from './_app';

interface Escenario {
  personas?: number;
  llegada?: boolean;
  platos?: number;
  recibidos?: number;
  cerrada?: boolean;
  pagos?: boolean;
  ingles?: boolean;
  nDesconocido?: boolean;
  fallaInicial?: number;
  fallaApertura?: boolean;
  respuestas?: string[];
  fallasDeLectura?: Record<number, number>;
  demorarLectura?: number;
  demorarEnvio?: boolean;
  demorarDetalleTrasAcuse?: boolean;
  atribucionSinParte?: boolean;
  compartidoConOtro?: boolean;
}

const codigo = 'PA-0356';
const plato = 'Pizza de la casa';
const abrir = (p: Page) => p.getByRole('button', { name: /^(Dividir con…|Split with…)$/ });
const hoja = (p: Page) => p.getByRole('dialog', { name: /^(Dividir |Split )/ });
const asignar = (p: Page) => hoja(p).getByRole('button', { name: /^(Asignar|Assign)$/ });
const intentos = (p: Page): Promise<[CuerpoDeReparto, SelectionClosureConfirmation | null][]> =>
  p.locator('body').evaluate(b => JSON.parse(b.dataset.pedidos ?? '[]'));
const lecturas = (p: Page) => p.locator('body').evaluate(b => Number(b.dataset.lecturas));
const foto = (p: Page, info: TestInfo, etiqueta: string) => p.screenshot({ path: info.outputPath(etiqueta + '.png'), animations: 'disabled' });

// Alinea lo que se fotografía con la ventana de la lista entre la cabecera y el panel fijo.
async function encuadrar(objetivo: Locator) {
  await objetivo.evaluate(el => {
    const lista = el.closest('.mesa-selection-scroll')!;
    const panel = document.querySelector('.appbar-block')!;
    lista.scrollTop += el.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + 3;
  });
}

async function visibleEnCaptura(objetivo: Locator) {
  await expect.poll(() => objetivo.evaluate(el => {
    const r = el.getBoundingClientRect();
    return [r.top + 2, r.top + r.height / 2, r.bottom - 2].every(y =>
      el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
  })).toBe(true);
}

async function preparar(page: Page, opciones: Escenario = {}) {
  await page.addInitScript((pagos) => {
    localStorage.setItem('payme.app.mock.latencia.v1', '0');
    localStorage.setItem('payme.app.mock.money_rail.v1', pagos ? 'sandbox' : 'disabled');
    localStorage.setItem('payme.app.mock.reparto.v1', 'varios');
  }, !!opciones.pagos);
  await ingresar(page);
  if (opciones.ingles) {
    await page.evaluate(() => localStorage.setItem('payme.app.idioma.v1', 'en'));
    await page.reload();
  }
  await page.evaluate(async ({ opciones, codigo, plato }) => {
    const rutaApi = '/src/api/index.ts';
    const rutaMock = '/src/api/mock/mockApi.ts';
    const rutaStore = '/src/api/mock/store.ts';
    const rutaNav = '/src/router.ts';
    const { api } = await import(/* @vite-ignore */ rutaApi) as { api: Api };
    const { MockApiError } = await import(/* @vite-ignore */ rutaMock) as typeof import('../src/api/mock/mockApi');
    const { state } = await import(/* @vite-ignore */ rutaStore) as typeof import('../src/api/mock/store');
    const { navigate } = await import(/* @vite-ignore */ rutaNav) as typeof import('../src/router');
    const mesa = structuredClone(state.mesas[0]!);
    const n = opciones.personas ?? 5;
    Object.assign(mesa, { id: crypto.randomUUID(), code: codigo, openedByUser: false, status: opciones.cerrada ? 'expired' : 'open',
      closure_reason: opciones.cerrada ? 'all_items_selected' : undefined, seedRelanzable: undefined,
      restaurant: { id: 'prueba', name: 'Casa del maíz', category: 'restaurant', address: null },
      total_cents: (opciones.platos ?? 2) * 12000, paid_amount_cents: 0, tip_amount_cents: 0,
      original_participants: opciones.nDesconocido ? null : n, expected_participants: n,
      guarantee_method: 'none', guarantee_mode: false, division_mode: 'consumo', slots: null,
      expires_at: new Date(Date.now() + 3_600_000).toISOString() });
    mesa.items = Array.from({ length: opciones.platos ?? 2 }, (_, i) => {
      const recibido = i < (opciones.recibidos ?? 0);
      return { id: crypto.randomUUID(), name: i === 0 ? plato : 'Taco ' + i, category: 'comida', price_cents: 12000,
        quantity: 1, status: recibido ? 'locked' : 'available', lockedBy: null, lock_expires_at: null,
        claims: recibido ? [{ who: 'user', fraction_bps: 5000, amount_cents: null, status: 'locked', assignedBy: 'AM', assignedFor: state.user.id }] : [] };
    });
    if (opciones.compartidoConOtro) {
      mesa.items[0]!.claims.push({ who: 'other', fraction_bps: 2500, amount_cents: null, status: 'locked' });
    }
    state.mesas.push(mesa);
    const datos = document.body.dataset;
    datos.lecturas = '0';
    datos.pedidos = '[]';
    datos.detalles = '0';
    const detalle = api.getMesa.bind(api);
    api.getMesa = async (...args) => {
      if (args[0] === codigo) {
        datos.detalles = String(Number(datos.detalles) + 1);
        if (opciones.demorarDetalleTrasAcuse && datos.conAcuse === 'si') {
          datos.detallePendiente = 'si';
          await new Promise<void>(r => document.addEventListener('seguir-detalle', () => r(), { once: true }));
        }
      }
      const resultado = await detalle(...args);
      if (opciones.llegada) {
        const cantidad = datos.llego ? 2 : 1;
        resultado.mesa.members = { joined_count: cantidad, expected_count: n, list_more: 0,
          list: Array.from({ length: cantidad }, (_, ordinal) => ({
            ordinal, mine: ordinal === 0, initials: ordinal ? 'BB' : 'AA', selection_status: null,
          })) };
      }
      return resultado;
    };
    const leer = api.getReparto.bind(api);
    let revisionNueva = false;
    api.getReparto = async (...args) => {
      datos.lecturas = String(Number(datos.lecturas) + 1);
      const numero = Number(datos.lecturas);
      const falla = opciones.fallasDeLectura?.[numero];
      if (numero === opciones.demorarLectura) await new Promise<void>(r => document.addEventListener('seguir-lectura', () => r(), { once: true }));
      if (falla) throw new MockApiError(falla, falla === 404 ? 'item_share_not_applicable' : 'service_unavailable');
      if (opciones.fallaInicial === -1) throw new Error('sin respuesta');
      if (opciones.fallaApertura && Number(datos.lecturas) === 2) throw new MockApiError(503, 'service_unavailable');
      if (opciones.fallaInicial) throw new MockApiError(opciones.fallaInicial, 'item_share_not_applicable');
      const r = await leer(...args);
      const members = Array.from({ length: opciones.llegada && !datos.llego ? 1 : revisionNueva ? n - 1 : n }, (_, i) =>
        r.members[i] ?? { ordinal: i, initials: 'AM', mine: false });
      const assignments = opciones.atribucionSinParte
        ? [...r.assignments, { itemId: mesa.items.at(-1)!.id, assignedByInitials: 'ZZ' }]
        : r.assignments;
      return { ...r, members, assignments, rosterRevision: revisionNueva ? 'b'.repeat(64) : r.rosterRevision };
    };
    const enviar = api.repartirPlato.bind(api);
    const respuestas = [...opciones.respuestas ?? []];
    api.repartirPlato = async (code, cuerpo, cierre) => {
      const pedidos = JSON.parse(datos.pedidos!);
      pedidos.push([cuerpo, cierre ?? null]);
      datos.pedidos = JSON.stringify(pedidos);
      if (opciones.demorarEnvio) await new Promise<void>(r => document.addEventListener('seguir-envio', () => r(), { once: true }));
      const respuesta = respuestas.shift();
      switch (respuesta) {
        case 'padron':
          revisionNueva = true;
          throw new MockApiError(409, 'item_share_roster_changed');
        case 'incierto-padron-nuevo':
          revisionNueva = true;
          throw new MockApiError(503, 'service_unavailable');
        case 'acuse':
          datos.conAcuse = 'si';
          return { itemId: cuerpo.item_id, shared: true };
        case 'incierto': throw new MockApiError(503, 'service_unavailable');
        case 'demorado':
          await new Promise<void>(resolve => document.addEventListener('terminar-reparto', () => resolve(), { once: true }));
          break;
        case 'neutro': throw new MockApiError(409, 'item_share_member_unavailable');
        case 'corregido': throw new MockApiError(409, 'item_share_recipient_corrected');
        case 'cambio-cierre': throw new MockApiError(409, 'selection_closure_state_changed');
        case 'vence':
        case 'desafio-invalido':
          try { return await enviar(code, cuerpo, cierre); }
          catch (err) {
            if (!(err instanceof MockApiError)) throw err;
            const c = err.extra.closure_confirmation;
            if (!c || typeof c !== 'object') throw err;
            throw new MockApiError(409, err.message, { closure_confirmation: respuesta === 'vence' ? { ...c, valid_until: new Date(Date.now() + 5000).toISOString() } : { ...c, would_close: false } });
          }
      }
      return enviar(code, cuerpo, cierre);
    };
    navigate('mesa', codigo);
  }, { opciones, codigo, plato });
}

async function marcar(page: Page, indice = 0) {
  await page.locator('.qc-renglon').nth(indice).locator('.qc-libre').click();
}
async function elegirDos(page: Page) {
  await marcar(page);
  await abrir(page).click();
  await hoja(page).getByRole('button', { name: 'AM', exact: true }).first().click();
}

for (const status of [404, 409, 429, 503, -1]) {
  test('lectura inicial silenciosa ' + status, async ({ page }) => {
    await preparar(page, { fallaInicial: status });
    await marcar(page);
    await expect.poll(() => lecturas(page)).toBe(1);
    await expect(abrir(page)).toHaveCount(0);
    await expect(page.getByText('No pudimos cargar a las personas de la mesa. Intenta de nuevo.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(page.locator('[data-estado="registrado"]')).toHaveCount(1);
    await expect.poll(() => lecturas(page)).toBe(status === 404 || status === 409 ? 1 : 2);
  });
}

test('cuenta las lecturas al abrir la mesa, sondear, guardar y abrir el selector', async ({ page }) => {
  await page.clock.install();
  await preparar(page);
  await expect.poll(() => lecturas(page)).toBe(1);
  const detalles = await page.locator('body').evaluate(b => Number(b.dataset.detalles));
  for (let i = 1; i <= 3; i++) {
    await page.clock.fastForward(10100);
    await expect.poll(() => page.locator('body').evaluate(b => Number(b.dataset.detalles))).toBeGreaterThanOrEqual(detalles + i);
  }
  expect(await lecturas(page)).toBe(1);
  await marcar(page);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect.poll(() => lecturas(page)).toBe(2);
  await marcar(page, 1);
  await abrir(page).click();
  await expect(hoja(page).getByRole('button', { name: 'Tú' })).toBeVisible();
  expect(await lecturas(page)).toBe(3);
});

test('con pagos encendidos no se lee ni se ofrece la entrada', async ({ page }) => {
  await preparar(page, { pagos: true });
  await marcar(page);
  await expect(abrir(page)).toHaveCount(0);
  expect(await lecturas(page)).toBe(0);
});

test('revisión nueva limpia la selección y la intención siguiente lleva otra clave', async ({ page }) => {
  await preparar(page, { respuestas: ['padron', 'acuse'] });
  await elegirDos(page);
  await asignar(page).click();
  await expect(hoja(page).getByRole('alert')).toHaveText('La lista de la mesa cambió. Elige de nuevo.');
  await expect(hoja(page).getByRole('button', { name: 'Tú' })).toHaveAttribute('aria-pressed', 'false');
  await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(asignar(page)).toBeDisabled();
  await hoja(page).getByRole('button', { name: 'AM', exact: true }).click();
  await hoja(page).getByRole('button', { name: 'LP', exact: true }).click();
  await asignar(page).click();
  await expect(hoja(page)).toHaveCount(0);
  const [[anterior], [nuevo]] = await intentos(page);
  expect(nuevo.roster_revision).not.toBe(anterior.roster_revision);
  expect(nuevo.idempotency_key).not.toBe(anterior.idempotency_key);
});

test('sin acuse mantiene partes y clave hasta confirmar y conserva el resto del borrador', async ({ page }) => {
  await preparar(page, { respuestas: ['incierto'], nDesconocido: true });
  await marcar(page, 1);
  await elegirDos(page);
  await asignar(page).click();
  const reintentar = hoja(page).getByRole('button', { name: 'Reintentar' });
  await expect(reintentar).toBeVisible();
  await expect(hoja(page).getByRole('button', { name: 'Tú' })).toBeDisabled();
  await reintentar.click();
  await expect(hoja(page)).toHaveCount(0);
  const pedidos = await intentos(page);
  expect(pedidos).toHaveLength(2);
  expect(pedidos[1]).toEqual(pedidos[0]);
  expect(pedidos[0]![0].portions).toEqual([{ ordinal: 0, fraction_bps: 5000 }, { ordinal: 1, fraction_bps: 5000 }]);
  await expect(page.locator('.qc-renglon').nth(0).locator('[data-estado="mio"]')).toHaveCount(0);
  await expect(page.locator('.qc-renglon').nth(1).locator('[data-estado="mio"]')).toBeVisible();
  await expect(page.getByText('Listo, dividiste Pizza de la casa. Cada persona ya ve su parte.')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
});

test('dos toques en vuelo producen un único pedido y Escape conserva la hoja', async ({ page }) => {
  await preparar(page, { respuestas: ['demorado'] });
  await elegirDos(page);
  await asignar(page).dblclick();
  await page.keyboard.press('Escape');
  await expect(hoja(page)).toBeVisible();
  expect(await intentos(page)).toHaveLength(1);
  await page.evaluate(() => document.dispatchEvent(new Event('terminar-reparto')));
  await expect(hoja(page)).toHaveCount(0);
});

test('una parte corregida conserva la selección y la mesa abierta', async ({ page }) => {
  await preparar(page, { respuestas: ['corregido'] });
  await elegirDos(page);
  await asignar(page).click();
  await expect(hoja(page).getByRole('alert')).toHaveText('Alguien ya corrigió este plato. Elige a otras personas.');
  await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(2);
});

test('desafío válido sólo confirma por gesto y el inválido vuelve con el aviso', async ({ page }) => {
  await preparar(page, { platos: 1, respuestas: ['desafio-invalido'] });
  await elegirDos(page);
  await asignar(page).click();
  await expect(hoja(page).getByRole('alert')).toHaveText('No pudimos verificar la confirmación de cierre. Revisa tu selección y toca «Asignar» de nuevo.');
  const cierre = page.getByRole('dialog', { name: 'Con esto se cierra la mesa' });
  await expect(cierre).toHaveCount(0);
  expect(await intentos(page)).toHaveLength(1);
  for (const gesto of ['Escape', 'Cerrar', 'atrás', 'Revisar']) {
    await asignar(page).click();
    await expect(cierre).toBeVisible();
    const previos = await intentos(page);
    if (gesto === 'Escape') await page.keyboard.press('Escape');
    else if (gesto === 'atrás') await page.goBack();
    else await cierre.getByRole('button', { name: gesto, exact: true }).click();
    await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(2);
    expect(await intentos(page)).toEqual(previos);
  }
  await asignar(page).click();
  await expect(cierre.getByText('Quienes reciben una parte ya no podrán corregirla.')).toBeVisible();
  await expect(cierre).not.toContainText(/\$/);
  const antes = await intentos(page);
  expect(antes.every(([, c]) => c === null)).toBe(true);
  await cierre.getByRole('button', { name: 'Asignar y cerrar' }).click();
  await expect(cierre).toHaveCount(0);
  const despues = await intentos(page);
  expect(despues).toHaveLength(antes.length + 1);
  expect(despues.at(-1)?.[0]).toEqual(antes.at(-1)?.[0]);
  expect(despues.at(-1)?.[1]).toMatchObject({ confirmed: true });
});

for (const width of [320, 390]) {
  test('capturas y recorrido de mesa a ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await preparar(page, { platos: 1, respuestas: ['neutro'] });
    await marcar(page);
    const entrada = abrir(page);
    await encuadrar(entrada); await visibleEnCaptura(entrada); await foto(page, info, width + '-tira');
    await entrada.click();
    await expect(hoja(page).getByRole('button', { name: 'Tú' })).toHaveAttribute('aria-pressed', 'true');
    await foto(page, info, width + '-tu');
    await hoja(page).getByRole('button', { name: 'AM' }).click();
    await hoja(page).getByRole('button', { name: 'LP' }).click();
    await expect(hoja(page)).toContainText('3 personas · ⅓ cada una');
    await expect(hoja(page)).not.toContainText(/\$|Matías/i);
    await foto(page, info, width + '-tres');
    await asignar(page).click();
    await expect(hoja(page).getByRole('alert')).toHaveText('No pudimos asignarle el plato a alguien de la lista. Elige a otras personas.');
    await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(3);
    expect(await hoja(page).evaluate(e => e.outerHTML)).not.toMatch(/bloque|block/i);
    await foto(page, info, width + '-error');
    await asignar(page).click();
    await expect(page.getByRole('button', { name: 'Asignar y cerrar' })).toBeVisible();
    const cierre = page.getByRole('dialog', { name: 'Con esto se cierra la mesa' });
    await expect(cierre.getByRole('button', { name: 'Revisar' })).toBeFocused();
    await visibleEnCaptura(cierre.locator('.sheet-manija'));
    await visibleEnCaptura(cierre.locator('.sheet-title'));
    await foto(page, info, width + '-cierre');
  });
  test('atribución y resumen sólo en las filas recibidas a ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await preparar(page, { recibidos: 1, platos: 4 });
    await marcar(page, 1);
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    const propia = page.locator('.qc-renglon').nth(1).locator('[data-estado="registrado"]');
    await expect(propia).toBeVisible();
    await expect(propia).not.toContainText('Te lo asignó');
    await expect(propia).not.toHaveAccessibleName(/Te lo asignó/);
    const fila = page.getByRole('group', { name: /Pizza de la casa.*Te lo asignó AM/ });
    const importe = fila.locator('.qc-parte');
    await expect(importe).toHaveText('$60');
    await expect(fila).toHaveAccessibleName(/\$60.*Te lo asignó AM/);
    await expect(fila).not.toContainText(/\$120|Matías/i);
    await encuadrar(fila);
    await visibleEnCaptura(fila.getByText('Te lo asignó AM'));
    await visibleEnCaptura(importe);
    await foto(page, info, width + '-asignacion');
    const resumen = page.getByText('Te asignaron 1 plato. Puedes soltarlo si no lo pediste.');
    await encuadrar(resumen); await visibleEnCaptura(resumen);
    await foto(page, info, width + '-resumen');
    await fila.getByRole('button', { name: 'Soltar Pizza de la casa' }).click();
    await expect(resumen).toHaveCount(0);
  });
}

async function cerrarDesdeOtraCuenta(page: Page) {
  await page.evaluate(async code => {
    const path = '/src/api/mock/store.ts';
    const { state } = await import(/* @vite-ignore */ path) as typeof import('../src/api/mock/store');
    const mesa = state.mesas.find(m => m.code === code)!;
    mesa.status = 'expired';
    mesa.closure_reason = 'all_items_selected';
    window.dispatchEvent(new Event('focus'));
  }, codigo);
}

test('al cerrarse se releen sólo una vez las atribuciones y se quitan las acciones', async ({ page }) => {
  await preparar(page, { recibidos: 2 });
  await expect(page.getByText('Te asignaron 2 platos. Puedes soltar los que no pediste.')).toBeVisible();
  await cerrarDesdeOtraCuenta(page);
  await expect(page.getByText(/Pizza de la casa · Te lo asignó AM/)).toBeVisible();
  await expect(page.getByText(/Te asignaron/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Soltar|Dividir con/ })).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  expect(await lecturas(page)).toBe(2);
});

for (const ingles of [false, true]) {
  for (const personas of [3, 50]) {
    test('selector medido en ' + (ingles ? 'EN' : 'ES') + ' con ' + personas + ' personas', async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await preparar(page, { ingles, personas });
      await marcar(page);
      const entrada = abrir(page);
      for (const width of [320, 375, 390]) {
        await page.setViewportSize({ width, height: width === 320 ? 568 : 812 });
        const caja = await entrada.boundingBox();
        expect(Math.min(caja!.width, caja!.height)).toBeGreaterThanOrEqual(44);
      }
      await entrada.focus(); await page.keyboard.press('Enter');
      const dialogo = hoja(page);
      await expect(dialogo.getByText(ingles
        ? "Each person will see their share and can release it while the table is open; you won't be able to undo it."
        : 'Cada persona verá su parte y podrá soltarla mientras la mesa esté abierta; tú no podrás deshacerlo.', { exact: true })).toBeVisible();
      const fichas = dialogo.locator('.reparto-persona');
      await expect(fichas).toHaveCount(personas);
      await expect(dialogo.getByRole('button', { name: ingles ? 'Cancel' : 'Cancelar' })).toBeFocused();
      await fichas.nth(0).focus(); await page.keyboard.press('Space');
      await expect(fichas.nth(0)).toHaveAttribute('aria-pressed', 'true');
      for (const width of [320, 375, 390]) {
        await page.setViewportSize({ width, height: width === 320 ? 568 : 812 });
        await fichas.last().scrollIntoViewIfNeeded();
        const medidas = await dialogo.evaluate(el => {
          const lum = (color: string) => {
            const rgb = color.match(/\d+/g)!.slice(0, 3).map(x => Number(x) / 255)
              .map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
            return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
          };
          const contraste = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
          const grupo = [...el.querySelectorAll<HTMLElement>('.reparto-persona')];
          const superficie = getComputedStyle(el).backgroundColor;
          const elegida = getComputedStyle(el.querySelector('[aria-pressed="true"]')!);
          const interior = elegida.boxShadow.match(/rgb\([^)]+\)/)?.[0] ?? elegida.outlineColor;
          const marca = getComputedStyle(el.querySelector('.reparto-marca')!);
          return {
            animacion: getComputedStyle(el).animationName,
            desborde: document.documentElement.scrollWidth - innerWidth,
            objetivos: [...el.querySelectorAll('button')].map(b => Math.min(b.offsetWidth, b.offsetHeight)),
            pie: el.querySelector('.reparto-asignar')!.getBoundingClientRect().bottom,
            alto: innerHeight,
            iniciales: Math.min(...grupo.map(f => contraste(getComputedStyle(f).color, getComputedStyle(f).backgroundColor))),
            anilloExterior: contraste(elegida.outlineColor, superficie),
            anilloInterior: Math.min(...grupo.map(f => contraste(interior, getComputedStyle(f).backgroundColor))),
            marca: contraste(marca.color, marca.backgroundColor),
          };
        });
        await info.attach('medidas-' + width, { body: JSON.stringify(medidas), contentType: 'application/json' });
        expect(medidas.animacion).not.toContain('hoja-sube');
        expect(medidas.desborde).toBeLessThanOrEqual(0);
        expect(Math.min(...medidas.objetivos)).toBeGreaterThanOrEqual(44);
        expect(medidas.pie).toBeLessThanOrEqual(medidas.alto);
        expect(medidas.iniciales).toBeGreaterThanOrEqual(4.5);
        for (const ratio of [medidas.anilloInterior, medidas.anilloExterior, medidas.marca]) expect(ratio).toBeGreaterThanOrEqual(3);
      }
      if (personas === 50) {
        for (let i = 2; i < 20; i++) await fichas.nth(i).click();
        await expect(fichas.nth(49)).toHaveAttribute('aria-disabled', 'true');
      }
      await page.keyboard.press('Escape'); await expect(entrada).toBeFocused();
    });
  }
}

test('sesión nueva en el mismo código descarta la atribución anterior y vuelve a ofrecer la entrada', async ({ page }) => {
  await preparar(page, { recibidos: 1 });
  await expect(page.getByText('Te lo asignó AM', { exact: true })).toBeVisible();
  await page.evaluate(async code => {
    const rutaStore = '/src/api/mock/store.ts';
    const rutaSesion = '/src/api/storage.ts';
    const { state } = await import(/* @vite-ignore */ rutaStore) as typeof import('../src/api/mock/store');
    const { loadSession, saveSession } = await import(/* @vite-ignore */ rutaSesion) as typeof import('../src/api/storage');
    const mesa = state.mesas.find(m => m.code === code)!;
    // El mock mantiene la misma clave de lo propio en ambas cuentas.
    if (!mesa.items[0]!.claims[0]!.assignedBy) throw new Error('fixture sin atribución');
    const primera = loadSession()!;
    const segunda = { ...primera, principal_id: crypto.randomUUID(), family_id: crypto.randomUUID() };
    if (!primera.user) throw new Error('fixture sin usuario');
    segunda.user = { ...primera.user, id: segunda.principal_id };
    localStorage.setItem('payme.app.mock.username_propio.v1', JSON.stringify({ [segunda.principal_id]: { username: 'cuenta_dos', changed_at: null } }));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('auth:' + segunda.principal_id));
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('payme.app.guia.optout.v2.mock.' + hash, '1');
    state.user = { ...state.user, id: segunda.principal_id };
    saveSession(segunda);
  }, codigo);
  await expect.poll(() => lecturas(page)).toBe(2);
  await expect(page.getByText('Te lo asignó AM', { exact: true })).toHaveCount(0);
  await marcar(page, 1);
  await expect(abrir(page)).toBeVisible();
});

test('selección y envío mantienen la intención en memoria', async ({ page }) => {
  await preparar(page, { respuestas: ['incierto'] });
  await elegirDos(page);
  await page.evaluate(() => {
    const originales = { set: Storage.prototype.setItem, put: IDBObjectStore.prototype.put, add: IDBObjectStore.prototype.add };
    const valores: string[] = [];
    const observar = (valor: unknown) => {
      valores.push(JSON.stringify(valor));
      document.body.dataset.escriturasLocales = JSON.stringify(valores);
    };
    Storage.prototype.setItem = function(key, value) { observar([key, value]); originales.set.call(this, key, value); };
    for (const op of ['put', 'add'] as const) {
      IDBObjectStore.prototype[op] = function(value, key) { observar(value); return originales[op].call(this, value, key); };
    }
  });
  await asignar(page).click();
  await expect(hoja(page).getByRole('button', { name: 'Reintentar' })).toBeVisible();
  const [[cuerpo]] = await intentos(page);
  const valores = await page.locator('body').evaluate(b => b.dataset.escriturasLocales ?? '');
  for (const marca of [cuerpo.idempotency_key, cuerpo.roster_revision, 'assignedBy', 'rosterRevision', 'assigned_by_initials']) {
    expect(valores).not.toContain(marca);
  }
});

test('dos activaciones en el mismo turno conservan la primera intención', async ({ page }) => {
  await preparar(page, { respuestas: ['demorado', 'demorado'] });
  await elegirDos(page);
  await asignar(page).evaluate((b: HTMLButtonElement) => { b.click(); b.click(); });
  await expect.poll(async () => (await intentos(page)).length).toBe(1);
  await page.evaluate(() => document.dispatchEvent(new Event('terminar-reparto')));
  await expect(hoja(page)).toHaveCount(0);
});

for (const ingles of [false, true]) {
  for (const personas of [3, 50]) {
    test('la relectura fallida enfoca y mide Reintentar con ' + personas + (ingles ? ' EN' : ' ES'), async ({ page }) => {
      await preparar(page, { fallaApertura: true, ingles, personas });
      await marcar(page); await abrir(page).click();
      const reintentar = hoja(page).getByRole('button', { name: ingles ? 'Retry' : 'Reintentar' });
      await expect(reintentar).toBeFocused();
      for (const width of [320, 375, 390]) {
        await page.setViewportSize({ width, height: width === 320 ? 568 : 812 });
        const box = await reintentar.boundingBox();
        expect(Math.min(box!.height, box!.width)).toBeGreaterThanOrEqual(44);
      }
      await reintentar.click();
      await expect(hoja(page).getByRole('button', { name: ingles ? 'You' : 'Tú' })).toHaveAttribute('aria-pressed', 'true');
      expect(await lecturas(page)).toBe(3);
    });
  }
}

test('la confirmación vencida evita el segundo pedido', async ({ page }) => {
  await page.clock.install();
  await preparar(page, { platos: 1, respuestas: ['vence'] });
  await elegirDos(page); await asignar(page).click();
  const cerrar = page.getByRole('button', { name: 'Asignar y cerrar' });
  await expect(cerrar).toBeVisible();
  await page.clock.fastForward(6000);
  await cerrar.click();
  await expect(hoja(page).getByRole('alert')).toHaveText('La confirmación venció. Revisa tu selección y toca «Asignar» de nuevo.');
  expect(await intentos(page)).toHaveLength(1);
});

test('un cambio al confirmar exige releer la mesa y elegir de nuevo', async ({ page }) => {
  await preparar(page, { platos: 1, respuestas: ['', 'cambio-cierre'] });
  await elegirDos(page); await asignar(page).click();
  await page.getByRole('button', { name: 'Asignar y cerrar' }).click();
  await expect(hoja(page).getByRole('alert')).toContainText('La mesa cambió.');
  await expect(hoja(page).getByRole('button', { name: 'Tú' })).toHaveAttribute('aria-pressed', 'false');
  await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(asignar(page)).toBeDisabled();
  expect(await intentos(page)).toHaveLength(2);
  await expect.poll(() => lecturas(page)).toBe(3);
});

test('si otro comensal toma el resto mientras hay borrador, el cierre advierte lo que queda sin guardar', async ({ page }) => {
  await preparar(page);
  await marcar(page, 1);
  await elegirDos(page);
  await page.evaluate(async code => {
    const path = '/src/api/mock/store.ts';
    const { state } = await import(/* @vite-ignore */ path) as typeof import('../src/api/mock/store');
    const otroPlato = state.mesas.find(m => m.code === code)!.items[1]!;
    otroPlato.claims = [{ who: 'other', fraction_bps: 10000, amount_cents: null, status: 'locked' }];
    otroPlato.status = 'locked';
  }, codigo);
  await asignar(page).click();
  const cierre = page.getByRole('dialog', { name: 'Con esto se cierra la mesa' });
  await expect(cierre.getByText('Marcaste consumos sin tocar «Continuar»: si cierras ahora, no quedan registrados.')).toBeVisible();
  await cierre.getByRole('button', { name: 'Asignar y cerrar' }).click();
  await expect(cierre).toHaveCount(0);
  const resultado = await page.evaluate(async code => {
    const path = '/src/api/mock/store.ts';
    const { state } = await import(/* @vite-ignore */ path) as typeof import('../src/api/mock/store');
    const mesa = state.mesas.find(m => m.code === code)!;
    return { estado: mesa.status, dueños: mesa.items[1]!.claims.map(c => c.who) };
  }, codigo);
  expect(resultado).toEqual({ estado: 'expired', dueños: ['other'] });
});

async function cambiarParteDeFondo(page: Page, bps: number) {
  await page.evaluate(async ({ code, bps }) => {
    const path = '/src/api/mock/store.ts';
    const { state } = await import(/* @vite-ignore */ path) as typeof import('../src/api/mock/store');
    const otro = state.mesas.find(m => m.code === code)!.items[1]!;
    otro.claims = [{ who: 'user', fraction_bps: bps, amount_cents: null, status: 'locked' }];
    window.dispatchEvent(new Event('focus'));
  }, { code: codigo, bps });
}

for (const falla of [false, true]) for (const enVuelo of [false, true]) {
  test('la hoja conserva la selección durante la relectura ' + (falla ? 'fallida' : 'correcta') + (enVuelo ? ' en vuelo' : ' en reposo'), async ({ page }) => {
    await preparar(page, { fallasDeLectura: falla ? { 3: 503 } : {}, respuestas: ['demorado'] });
    await elegirDos(page);
    if (enVuelo) await asignar(page).click();
    await cambiarParteDeFondo(page, 2500);
    await expect.poll(() => lecturas(page)).toBe(3);
    await expect(hoja(page)).toBeVisible();
    await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(2);
    await cambiarParteDeFondo(page, 5000);
    await expect.poll(() => lecturas(page)).toBe(4);
    if (enVuelo) {
      await page.evaluate(() => document.dispatchEvent(new Event('terminar-reparto')));
      await expect(page.getByText(/Listo, dividiste Pizza/)).toBeVisible();
    } else await page.keyboard.press('Escape');
    await expect(hoja(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
    await expect.poll(() => lecturas(page)).toBe(4 + (enVuelo ? 1 : 0));
  });
}

test('el 404 de la apertura cierra de forma definitiva y devuelve el foco a la lista', async ({ page }) => {
  await preparar(page, { fallasDeLectura: { 2: 404 } });
  await marcar(page); await abrir(page).click();
  await expect.poll(() => lecturas(page)).toBe(2);
  await expect(abrir(page)).toHaveCount(0);
  await expect(hoja(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('.qc-lista') !== null && document.activeElement?.tagName === 'BUTTON')).toBe(true);
});

for (const respuesta of ['neutro', 'corregido', 'incierto']) {
  test('teclado conserva el foco durante el envío y tras ' + respuesta, async ({ page }) => {
    await preparar(page, { respuestas: [respuesta], demorarEnvio: true, demorarLectura: 3,
      fallasDeLectura: respuesta === 'neutro' ? { 3: 503 } : undefined });
    await elegirDos(page); await asignar(page).focus(); await page.keyboard.press('Enter');
    const accion = hoja(page).locator('.reparto-asignar');
    await expect(accion).toHaveAttribute('aria-disabled', 'true');
    await expect(accion).toBeFocused();
    await page.evaluate(() => document.dispatchEvent(new Event('seguir-envio')));
    await expect(hoja(page).getByRole('alert')).toBeVisible();
    if (respuesta === 'neutro') {
      await expect.poll(() => lecturas(page)).toBe(3);
      await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(2);
      await expect(accion).toBeFocused();
      await page.evaluate(() => document.dispatchEvent(new Event('seguir-lectura')));
      const reintentar = hoja(page).getByRole('button', { name: 'Reintentar', exact: true });
      await expect(reintentar).toBeFocused();
      await reintentar.press('Enter');
      await expect(hoja(page).getByRole('button', { name: 'Tú', exact: true })).toBeEnabled();
      await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(2);
      const personas = hoja(page).getByRole('group', { name: 'Personas de la mesa' });
      expect(await personas.evaluate(lista => lista.contains(document.activeElement)
        || document.activeElement === lista.closest('[role="dialog"]')?.querySelector('[role="alert"]'))).toBe(true);
      expect(await lecturas(page)).toBe(4);
    } else await expect(accion).toBeFocused();
  });
}

test('al vencer un cierre incierto con otro padrón relee las personas, refresca la mesa y vacía las fichas', async ({ page }) => {
  await preparar(page, { platos: 1, respuestas: ['vence', 'incierto-padron-nuevo'] });
  await elegirDos(page);
  await asignar(page).click();
  await page.getByRole('button', { name: 'Asignar y cerrar' }).click();
  const reintentar = hoja(page).getByRole('button', { name: 'Reintentar' });
  await expect(reintentar).toBeVisible();
  await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(2);
  const fichas = hoja(page).getByRole('group', { name: 'Personas de la mesa' }).getByRole('button');
  await expect(fichas).toHaveCount(5);
  expect(await lecturas(page)).toBe(2);
  const detalles = () => page.locator('body').evaluate(b => Number(b.dataset.detalles));
  const antes = await detalles();
  await page.clock.setFixedTime(new Date(await page.evaluate(() => Date.now() + 10000)));
  await reintentar.click();
  // El sondeo periódico de la mesa tarda 10 s y no cuenta como refresco de la hoja.
  await expect.poll(detalles, { timeout: 2500 }).toBeGreaterThan(antes);
  await expect.poll(() => lecturas(page), { timeout: 2500 }).toBe(3);
  await expect(hoja(page).getByRole('button', { name: 'Tú' })).toBeEnabled();
  await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(fichas).toHaveCount(4);
  await expect(asignar(page)).toBeDisabled();
  expect(await intentos(page)).toHaveLength(2);
});

for (const gesto of ['Cancelar', 'Escape']) {
  test('después del acuse permite ' + gesto + ' durante la relectura de la mesa', async ({ page }) => {
    await preparar(page, { respuestas: ['acuse'], demorarDetalleTrasAcuse: true });
    await elegirDos(page);
    await asignar(page).click();
    await expect(page.getByText(/Listo, dividiste Pizza/)).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute('data-detalle-pendiente', 'si');
    await expect(hoja(page).getByRole('button', { name: 'Asignando…' })).toHaveCount(0);
    await expect(asignar(page)).toBeDisabled();
    if (gesto === 'Escape') await page.keyboard.press('Escape');
    else await hoja(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(hoja(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
    await page.evaluate(() => document.dispatchEvent(new Event('seguir-detalle')));
    expect(await intentos(page)).toHaveLength(1);
  });
}

test('Escape cierra la hoja después del acuse de asignar y cerrar, con la relectura retenida', async ({ page }) => {
  await preparar(page, { platos: 1, respuestas: ['', 'acuse'], demorarDetalleTrasAcuse: true });
  await elegirDos(page);
  await asignar(page).click();
  const cierre = page.getByRole('dialog', { name: 'Con esto se cierra la mesa' });
  await cierre.getByRole('button', { name: 'Asignar y cerrar' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-detalle-pendiente', 'si');
  await expect(page.getByText(/Listo, dividiste Pizza/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await intentos(page)).toHaveLength(2);
  await page.evaluate(() => document.dispatchEvent(new Event('seguir-detalle')));
});

test('la relectura de un reparto cancelado después del acuse conserva la hoja del segundo plato', async ({ page }) => {
  await preparar(page, { respuestas: ['acuse'], demorarDetalleTrasAcuse: true });
  await elegirDos(page);
  await asignar(page).click();
  await expect(page.locator('body')).toHaveAttribute('data-detalle-pendiente', 'si');
  await hoja(page).getByRole('button', { name: 'Cancelar' }).click();
  await marcar(page, 1);
  await abrir(page).click();
  const segunda = page.getByRole('dialog', { name: 'Dividir Taco 1', exact: true });
  await expect(segunda.getByRole('button', { name: 'Tú' })).toBeEnabled();

  // El cambio en la fila acredita que la respuesta retenida llegó a la pantalla.
  await page.evaluate(async code => {
    const ruta = '/src/api/mock/store.ts';
    const { state } = await import(/* @vite-ignore */ ruta) as typeof import('../src/api/mock/store');
    state.mesas.find(m => m.code === code)!.items[0]!.name = 'Pizza actualizada';
    document.dispatchEvent(new Event('seguir-detalle'));
  }, codigo);
  await expect(page.locator('.qc-renglon').first()).toContainText('Pizza actualizada');
  await expect(segunda).toBeVisible();
  await segunda.getByRole('button', { name: 'AM', exact: true }).click();
  await expect(segunda.getByRole('button', { pressed: true })).toHaveCount(2);
  expect(await intentos(page)).toHaveLength(1);
});

for (const vence of [false, true]) {
  test('reintentar un cierre sin acuse requiere reconocer el desafío ' + (vence ? 'vencido' : 'vigente'), async ({ page }) => {
    await preparar(page, { platos: 1, respuestas: [vence ? 'vence' : '', 'incierto', 'acuse'] });
    await elegirDos(page); await asignar(page).click();
    const confirmar = page.getByRole('button', { name: 'Asignar y cerrar' });
    await confirmar.click();
    const reintentar = hoja(page).getByRole('button', { name: 'Reintentar' });
    await expect(reintentar).toBeVisible();
    await expect(hoja(page).getByRole('alert')).toBeFocused();
    if (vence) await page.clock.setFixedTime(new Date(await page.evaluate(() => Date.now() + 10000)));
    await reintentar.click();
    if (vence) {
      await expect(hoja(page).getByRole('alert')).toHaveText('La confirmación venció. Revisa tu selección y toca «Asignar» de nuevo.');
      expect(await intentos(page)).toHaveLength(2);
      await expect(hoja(page).getByRole('button', { pressed: true })).toHaveCount(2);
      await expect(asignar(page)).toBeEnabled();
      await hoja(page).getByRole('button', { name: 'AM', exact: true }).click();
      await hoja(page).getByRole('button', { name: 'LP', exact: true }).click();
      await asignar(page).click();
      await expect(hoja(page)).toHaveCount(0);
    } else {
      await expect(confirmar).toBeVisible();
      expect(await intentos(page)).toHaveLength(2);
      await confirmar.click();
      await expect(confirmar).toHaveCount(0);
    }
    const pedidos = await intentos(page);
    expect(pedidos).toHaveLength(3);
    if (vence) {
      const [nuevo, confirmacion] = pedidos[2]!;
      expect(nuevo.idempotency_key).toBeTruthy();
      expect(nuevo.idempotency_key).not.toBe(pedidos[1]![0].idempotency_key);
      expect(nuevo.portions.map(p => p.ordinal)).toEqual([1, 2]);
      expect(nuevo).not.toHaveProperty('closure_confirmation');
      expect(confirmacion).toBeNull();
    } else expect(pedidos[2]).toEqual(pedidos[1]);
  });
}

test('una atribución sin parte propia no cuenta en el resumen ni aparece al cerrar', async ({ page }) => {
  await preparar(page, { recibidos: 1, atribucionSinParte: true });
  await expect(page.getByText('Te asignaron 1 plato. Puedes soltarlo si no lo pediste.')).toBeVisible();
  await cerrarDesdeOtraCuenta(page);
  await expect(page.getByText('Pizza de la casa · Te lo asignó AM')).toBeVisible();
  await expect(page.getByText(/Te lo asignó ZZ/)).toHaveCount(0);
});

test('el nombre accesible de lo asignado conserva quién eligió y anuncia sólo mi importe', async ({ page }) => {
  await preparar(page, { recibidos: 1, compartidoConOtro: true });
  const fila = page.locator('.qc-renglon').first().getByRole('group');
  const quienes = fila.locator('.qc-quien .qc-etiqueta');
  await expect(quienes).toContainText('Lo eligieron');
  const texto = await quienes.innerText();
  const nombre = await fila.getAttribute('aria-label');
  expect(nombre).toContain(texto);
  expect(nombre).toContain('Te lo asignó AM');
  expect(nombre?.match(/\$\d+(?:[,.]\d+)*/g)).toEqual(['$60']);
  await expect(fila.locator('.qc-parte')).toHaveText('$60');
});

test('el cierre de la mesa desde otra cuenta devuelve el foco al comprobante', async ({ page }) => {
  await preparar(page); await elegirDos(page);
  await cerrarDesdeOtraCuenta(page);
  await expect(hoja(page)).toHaveCount(0);
  await expect.poll(() => lecturas(page)).toBe(3);
  await expect.poll(() => page.evaluate(() => document.activeElement?.matches('.screen button'))).toBe(true);
});

test('C426 · una sola lectura al sumarse otra persona', async ({ page }, info) => {
  await page.clock.install();
  await preparar(page, { personas: 2, llegada: true });
  await marcar(page);
  await expect.poll(() => lecturas(page)).toBe(1);
  await expect(abrir(page)).toHaveCount(0);
  await page.evaluate(() => { document.body.dataset.llego = 'si'; });
  await page.clock.fastForward(10100);
  await expect(abrir(page)).toBeVisible();
  await page.clock.fastForward(10100);
  expect(await lecturas(page)).toBe(2);
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await encuadrar(abrir(page));
    await visibleEnCaptura(abrir(page));
    await foto(page, info, 'reparto-' + width);
  }
  expect(await lecturas(page)).toBe(2);
});

for (const falla of [false, true]) {
  test('C426 · aviso al soltar, falla ' + falla, async ({ page }) => {
    await preparar(page);
    await marcar(page);
    await page.getByRole('button', { name: 'Continuar', exact: true }).click();
    const aviso = page.locator('.mesa-guardado');
    await expect(aviso).toBeVisible();
    if (falla) await page.evaluate(async () => {
      const ruta = '/src/api/index.ts';
      const { api } = await import(/* @vite-ignore */ ruta) as { api: Api };
      api.releaseItems = async () => { throw new Error('sin respuesta'); };
    });
    await page.getByRole('button', { name: 'Soltar Pizza de la casa' }).click();
    await expect(page.getByText(falla ? /No pudimos soltarlo/ : /Listo, lo soltaste/)).toBeVisible();
    await expect(aviso).toHaveCount(falla ? 1 : 0);
  });
}
