import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type { Api } from '../src/api';
import type { CuerpoDeReparto } from '../src/api/reparto';
import type { SelectionClosureConfirmation } from '../src/api/types';
import { ingresar } from './_app';

interface Escenario {
  personas?: number;
  platos?: number;
  recibidos?: number;
  cerrada?: boolean;
  pagos?: boolean;
  ingles?: boolean;
  nDesconocido?: boolean;
  fallaInicial?: number;
  fallaApertura?: boolean;
  respuestas?: string[];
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
    state.mesas.push(mesa);
    const datos = document.body.dataset;
    datos.lecturas = '0';
    datos.pedidos = '[]';
    datos.detalles = '0';
    const detalle = api.getMesa.bind(api);
    api.getMesa = async (...args) => {
      if (args[0] === codigo) datos.detalles = String(Number(datos.detalles) + 1);
      return detalle(...args);
    };
    const leer = api.getReparto.bind(api);
    let revisionNueva = false;
    api.getReparto = async (...args) => {
      datos.lecturas = String(Number(datos.lecturas) + 1);
      if (opciones.fallaInicial === -1) throw new Error('sin respuesta');
      if (opciones.fallaApertura && Number(datos.lecturas) === 2) throw new MockApiError(503, 'service_unavailable');
      if (opciones.fallaInicial) throw new MockApiError(opciones.fallaInicial, 'item_share_not_applicable');
      const r = await leer(...args);
      const members = Array.from({ length: n }, (_, i) =>
        r.members[i] ?? { ordinal: i, initials: 'AM', mine: false });
      return { ...r, members, rosterRevision: revisionNueva ? 'b'.repeat(64) : r.rosterRevision };
    };
    const enviar = api.repartirPlato.bind(api);
    const respuestas = [...opciones.respuestas ?? []];
    api.repartirPlato = async (code, cuerpo, cierre) => {
      const pedidos = JSON.parse(datos.pedidos!);
      pedidos.push([cuerpo, cierre ?? null]);
      datos.pedidos = JSON.stringify(pedidos);
      const respuesta = respuestas.shift();
      switch (respuesta) {
        case 'padron':
          revisionNueva = true;
          throw new MockApiError(409, 'item_share_roster_changed');
        case 'acuse': return { itemId: cuerpo.item_id, shared: true };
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
  await expect(hoja(page).getByRole('alert')).toContainText('No pudimos verificar la confirmación de cierre.');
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
    await entrada.scrollIntoViewIfNeeded(); await foto(page, info, width + '-tira');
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
    await foto(page, info, width + '-cierre');
  });
  test('atribución y resumen sólo en las filas recibidas a ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await preparar(page, { recibidos: 1 });
    const fila = page.getByRole('group', { name: /Pizza de la casa.*Te lo asignó AM/ });
    await expect(fila).toBeVisible();
    await expect(fila).not.toContainText(/\$|Matías/i);
    await fila.scrollIntoViewIfNeeded(); await foto(page, info, width + '-asignacion');
    const resumen = page.getByText('Te asignaron 1 plato. Puedes soltarlo si no lo pediste.');
    await resumen.scrollIntoViewIfNeeded(); await foto(page, info, width + '-resumen');
    await expect(page.locator('.qc-renglon').nth(1)).not.toContainText('Te lo asignó');
    await fila.getByRole('button', { name: 'Soltar Pizza de la casa' }).click();
    await expect(resumen).toHaveCount(0);
  });
}

test('al cerrarse se releen sólo una vez las atribuciones y se quitan las acciones', async ({ page }) => {
  await preparar(page, { recibidos: 2 });
  await expect(page.getByText('Te asignaron 2 platos. Puedes soltar los que no pediste.')).toBeVisible();
  await page.evaluate(async code => {
    const path = '/src/api/mock/store.ts';
    const { state } = await import(/* @vite-ignore */ path) as typeof import('../src/api/mock/store');
    const mesa = state.mesas.find(m => m.code === code)!;
    mesa.status = 'expired';
    mesa.closure_reason = 'all_items_selected';
    window.dispatchEvent(new Event('focus'));
  }, codigo);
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
  await expect(hoja(page).getByRole('alert')).toContainText('La confirmación venció.');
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
