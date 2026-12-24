import { expect, test, type Page } from '@playwright/test';
import { ingresar, irEnLaApp } from './_app';

/**
 * C334D · D1055 · «lo último visto» también en Estadísticas, Avisos, Pagos y Tarjetas, y los esqueletos de «Cargando
 * mesa…» y «Cargando avisos…». Mati, literal: «Sólo en la memoria del teléfono mientras usás la app, igual que en
 * Inicio y Mesas; nunca para botones que hacen algo.» (extiende D237).
 *
 * Lo que se afirma (la tabla de la especificación, §3.4):
 * - la SEGUNDA visita se dibuja en los primeros cuadros, sin esqueleto, y se reemplaza cuando llega lo nuevo (1, 4);
 * - otro período de Estadísticas no muestra el resumen de este (2);
 * - con lo de la memoria a la vista, Avisos y Tarjetas quedan INERTES hasta la respuesta: tocar «Borrar» o «Hacer
 *   principal» no pide nada (3, 4);
 * - lo de una cuenta no se ve ni un cuadro con la siguiente (5), y después de una acción la lista se pide de cero (6);
 * - los esqueletos de la mesa y de Avisos son una línea neutra y nunca antes de 300 ms (9);
 * - si el pedido falla con la memoria a la vista, queda el error de la pantalla y la memoria se olvida (10).
 *
 * Pagos y Tarjetas no son alcanzables por la interfaz hoy (especificación §6): se prueban por URL en mock, con los
 * pagos encendidos (el `sandbox` por defecto del mock).
 *
 * Las ausencias se afirman con un espía (MutationObserver desde el primer cuadro), nunca esperando a que algo
 * desaparezca: un estado de carga dura unos cientos de milisegundos y un sondeo de Playwright puede no caer en él.
 */

const LATENCIA = 'payme.app.mock.latencia.v1';
const STATS = 'payme.app.mock.stats.v1';

/** Lo que el espía anota: el selector que apareció, con el instante (ms desde que cargó la página). */
interface Visto { readonly s: string; readonly t: number }
type VentanaEspiada = Window & { __vistos?: Visto[]; __selectores?: string[]; __textos?: Array<[string, string]> };

/**
 * Anota cada vez que hay algo que cumple uno de los selectores, y el texto de cada `[selector, texto]` buscado
 * (`texto:<selector>:<texto>`). Va antes de `ingresar`.
 */
async function espiar(page: Page, selectores: readonly string[]): Promise<void> {
  await page.addInitScript((sels: string[]) => {
    const w = window as VentanaEspiada;
    w.__vistos = [];
    w.__selectores = sels;
    w.__textos = [];
    const anotar = () => {
      const t = Math.round(performance.now());
      for (const s of w.__selectores ?? []) if (document.querySelector(s)) w.__vistos!.push({ s, t });
      for (const [s, texto] of w.__textos ?? []) {
        if ([...document.querySelectorAll(s)].some((el) => (el.textContent ?? '').includes(texto))) {
          w.__vistos!.push({ s: `texto:${s}:${texto}`, t });
        }
      }
    };
    const empezar = () => new MutationObserver(anotar).observe(document.body, {
      subtree: true, childList: true, characterData: true, attributes: true,
    });
    if (document.body) empezar(); else document.addEventListener('DOMContentLoaded', empezar);
  }, [...selectores]);
}

const marca = (page: Page) => page.evaluate(() => (window as VentanaEspiada).__vistos?.length ?? 0);
const vistosDesde = (page: Page, m: number) => page.evaluate((desde) => ((window as VentanaEspiada).__vistos ?? []).slice(desde), m);
const selectoresDesde = async (page: Page, m: number) => [...new Set((await vistosDesde(page, m)).map((v) => v.s))];
const buscar = (page: Page, selector: string, texto: string) => page.evaluate(([s, t]) => {
  (window as VentanaEspiada).__textos?.push([s!, t!]);
}, [selector, texto]);

/**
 * Navega dentro de la app (sin recargar: la memoria vive en el módulo) y cuenta los cuadros hasta que `listo` existe.
 * Devuelve también el texto de `listo` en ese cuadro: lo que se vio primero.
 */
async function irYMedir(page: Page, ruta: string, listo: string): Promise<{ cuadros: number; ms: number; texto: string }> {
  return page.evaluate(({ r, sel }) => {
    const t0 = performance.now();
    window.history.pushState(null, '', r);
    window.dispatchEvent(new PopStateEvent('popstate'));
    let cuadros = 0;
    return new Promise<{ cuadros: number; ms: number; texto: string }>((resolve) => {
      const tick = () => {
        const el = document.querySelector(sel);
        if (el) resolve({ cuadros, ms: Math.round(performance.now() - t0), texto: (el.textContent ?? '').trim() });
        else { cuadros += 1; requestAnimationFrame(tick); }
      };
      requestAnimationFrame(tick);
    });
  }, { r: ruta, sel: listo });
}

async function aInicio(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Inicio', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Escanear', exact: true })).toBeVisible();
}

const latencia = (page: Page, ms: number) => page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [LATENCIA, String(ms)]);

/** Reemplaza un método de la fachada `api` (el mismo objeto que usan las pantallas). */
async function hacerFallar(page: Page, metodo: string): Promise<void> {
  await page.evaluate(async (m) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, unknown> };
    const w = window as unknown as { __originales?: Record<string, unknown> };
    w.__originales ??= {};
    w.__originales[m] ??= api[m];
    api[m] = () => Promise.reject(new Error(`falla e2e ${m}`));
  }, metodo);
}

async function restaurar(page: Page, metodo: string): Promise<void> {
  await page.evaluate(async (m) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, unknown> };
    const w = window as unknown as { __originales?: Record<string, unknown> };
    api[m] = w.__originales![m];
  }, metodo);
}

/** Cuenta las llamadas a un método de acción de la fachada, sin cambiar lo que hace. */
async function contarLlamadas(page: Page, metodo: string): Promise<void> {
  await page.evaluate(async (m) => {
    const ruta = '/src/api/index.ts';
    const { api } = await import(/* @vite-ignore */ ruta) as { api: Record<string, (...a: unknown[]) => unknown> };
    const w = window as unknown as { __llamadas?: Record<string, number> };
    w.__llamadas ??= {};
    w.__llamadas[m] = 0;
    const original = api[m]!;
    api[m] = (...a: unknown[]) => { w.__llamadas![m]! += 1; return original(...a); };
  }, metodo);
}

const llamadas = (page: Page, metodo: string) =>
  page.evaluate((m) => (window as unknown as { __llamadas?: Record<string, number> }).__llamadas?.[m] ?? -1, metodo);

async function captura(page: Page, nombre: string): Promise<void> {
  const dir = process.env.PAYME_E2E_CAPTURAS;
  if (dir) await page.screenshot({ path: `${dir}/${nombre}.png` });
}

/** El resumen del período: con datos lleva el total; vacío, su frase (nunca un $0 grande). */
const RESUMEN = '.est-resumen';
const ESQUELETO_STATS = '.est-esqueleto';
const AVISO = '.avisos-lista .aviso-row';
const PAGO = '.pago-row:not(.sk)';
const PAGO_SK = '.pago-row.sk';
const TARJETA = '.pm-row';
const CARGANDO = '.loading';
const SK_AVISOS = '.sk-neutro[aria-label="Cargando avisos…"]';
const SK_MESA = '.sk-neutro[aria-label="Cargando mesa…"]';

/** Cambia el estado del mock desde la página (el mismo `state` que usa la fachada). */
type EstadoMock = {
  notifications: Array<Record<string, unknown>>;
  pendingInvitations: unknown[];
  history: Array<Record<string, unknown>>;
  paymentMethods: Array<Record<string, unknown>>;
};

/**
 * C334D · e14:H1 · la memoria se vacía con la pantalla MONTADA y su pedido en vuelo (como un cambio de cuenta que no
 * desmonta, o un `vaciar` en el medio): la respuesta pedida antes ya no es de ahora. No se muestra, la pantalla no
 * queda inerte y vuelve a pedir con el turno de ahora.
 */
interface CasoEnVuelo {
  readonly nombre: string;
  readonly ruta: string;
  readonly listo: string;
  /** Lo que cambia entre la primera visita y el pedido en vuelo (la respuesta tardía de la cuenta A). */
  readonly tardia: (page: Page) => Promise<void>;
  /** El selector y el texto que sólo tiene la respuesta tardía. */
  readonly marca: readonly [string, string];
  /** Lo que devuelve el dueño después de vaciar (la cuenta de ahora) y cómo se ve. */
  readonly ahora: (page: Page) => Promise<void>;
  readonly final: string;
  readonly conStats?: boolean;
}

const enElMock = (page: Page, fn: string, arg: unknown = null) => page.evaluate(async ([cuerpo, a]) => {
  const ruta = '/src/api/mock/store.ts';
  const { state, persist } = await import(/* @vite-ignore */ ruta) as { state: EstadoMock; persist: () => void };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  new Function('state', 'a', cuerpo as string)(state, a);
  persist();
}, [fn, arg] as const);

const CASOS_EN_VUELO: readonly CasoEnVuelo[] = [
  {
    nombre: 'Estadísticas',
    ruta: '/estadisticas',
    listo: RESUMEN,
    conStats: true,
    tardia: (page) => page.evaluate(([k]) => localStorage.setItem(k!, 'cuatro'), [STATS]),
    marca: [RESUMEN, '$770'],
    ahora: (page) => page.evaluate(([k]) => localStorage.setItem(k!, 'vacio'), [STATS]),
    final: 'Todavía no registramos',
  },
  {
    nombre: 'Avisos',
    ruta: '/avisos',
    listo: AVISO,
    tardia: (page) => enElMock(page, "state.notifications = [...state.notifications, { ...state.notifications[0], id: 'aviso-tardio-a', body: 'Respuesta tardía de A' }];"),
    marca: ['.aviso-title', 'Respuesta tardía de A'],
    ahora: (page) => enElMock(page, 'state.notifications = []; state.pendingInvitations = [];'),
    final: 'No tienes avisos.',
  },
  {
    nombre: 'Pagos',
    ruta: '/pagos',
    listo: PAGO,
    tardia: (page) => enElMock(page, "state.history = [{ ...state.history[0], id: 'pago-tardio-a', restaurant: 'Restaurante tardío A', date: new Date().toISOString() }, ...state.history];"),
    marca: ['.pago-row', 'Restaurante tardío A'],
    ahora: (page) => enElMock(page, 'state.history = [];'),
    final: 'Todavía no pagaste ninguna mesa.',
  },
  {
    nombre: 'Tarjetas',
    ruta: '/tarjetas',
    listo: TARJETA,
    tardia: (page) => enElMock(page, "state.paymentMethods = [...state.paymentMethods, { ...state.paymentMethods[0], id: 'pm_tardio_a', bank_name: 'Banco tardío A', last_four: '0007', is_default: false }];"),
    marca: [TARJETA, 'Banco tardío A'],
    ahora: (page) => enElMock(page, 'state.paymentMethods = [];'),
    final: 'Todavía no guardaste ninguna tarjeta.',
  },
];

test.describe('C334D · D1055 · lo último visto en Estadísticas, Avisos, Pagos y Tarjetas', () => {
  test('🔴 1 · Estadísticas: la segunda visita en ≤ 2 cuadros, sin esqueleto, y lo nuevo la reemplaza', async ({ page }) => {
    await espiar(page, [ESQUELETO_STATS]);
    // El mes con datos (una cocina) en la primera visita; después, vacío.
    await page.addInitScript(([k]) => { if (!localStorage.getItem(k!)) localStorage.setItem(k!, 'una'); }, [STATS]);
    await ingresar(page);
    const primera = await irYMedir(page, '/estadisticas', RESUMEN);
    expect(primera.texto).toContain('$');
    await aInicio(page);
    // Cambia lo que va a devolver el dueño: la segunda visita muestra lo de antes y después lo reemplaza.
    await page.evaluate(([k]) => localStorage.setItem(k!, 'vacio'), [STATS]);
    const m = await marca(page);
    const segunda = await irYMedir(page, '/estadisticas', RESUMEN);
    console.log('ESTADISTICAS', JSON.stringify({ primera, segunda }));
    expect(segunda.cuadros, JSON.stringify(segunda)).toBeLessThanOrEqual(2);
    expect(segunda.texto).toBe(primera.texto);
    await captura(page, 'c334d-estadisticas-segunda-visita-390');
    await expect(page.locator(RESUMEN)).not.toHaveText(primera.texto);
    expect(await selectoresDesde(page, m)).toEqual([]);
  });

  test('🔴 2 · otro período no muestra el resumen de este: pasa por el esqueleto hasta que llega el suyo', async ({ page }) => {
    await espiar(page, [ESQUELETO_STATS]);
    await ingresar(page);
    await irYMedir(page, '/estadisticas', RESUMEN);
    await aInicio(page);
    await irYMedir(page, '/estadisticas', RESUMEN);
    await latencia(page, 800);
    const m = await marca(page);
    await page.getByRole('button', { name: /^Período: / }).click();
    await page.getByRole('radio', { name: /^Últimos 3 meses/ }).click();
    // e08:S2 · el espía se lee con `poll`: las dos esperas de abajo se cumplían enseguida con el estado anterior y la
    // lectura llegaba antes de que el período nuevo dibujara su esqueleto (8 de 10 rojas en una máquina rápida). Si se
    // mostrara el resumen de otro período, el esqueleto no aparece nunca y esto sigue fallando.
    await expect.poll(() => selectoresDesde(page, m), { timeout: 10_000 }).toContain(ESQUELETO_STATS);
    await expect(page.locator(RESUMEN)).toBeVisible({ timeout: 10_000 });
    await expect(page.locator(ESQUELETO_STATS)).toHaveCount(0);
  });

  test('🔴 3 · Avisos: sin «Cargando avisos…» en la segunda visita, y la lista inerte hasta la respuesta', async ({ page }) => {
    await espiar(page, [SK_AVISOS, CARGANDO]);
    await ingresar(page);
    await irYMedir(page, '/avisos', AVISO);
    const filas = await page.locator(AVISO).count();
    expect(filas).toBeGreaterThan(0);
    await aInicio(page);
    await latencia(page, 2000);
    await contarLlamadas(page, 'deleteNotification');
    const m = await marca(page);
    const segunda = await irYMedir(page, '/avisos', AVISO);
    expect(segunda.cuadros, JSON.stringify(segunda)).toBeLessThanOrEqual(2);
    // Mientras lo que se ve es de la memoria: inerte y ocupado, y las acciones de arriba también.
    await expect(page.locator('.avisos-lista')).toHaveAttribute('inert', '');
    await expect(page.locator('.avisos-lista')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('.avisos-actions')).toHaveAttribute('inert', '');
    await captura(page, 'c334d-avisos-segunda-visita-390');
    // Un toque real (con el mouse, en su lugar) sobre «Borrar» no hace nada.
    await page.locator('.aviso-borrar').first().click({ force: true });
    await page.waitForTimeout(150);
    expect(await llamadas(page, 'deleteNotification')).toBe(0);
    // Llega la respuesta: ya no es inerte, y la lista sigue entera.
    await expect(page.locator('.avisos-lista')).not.toHaveAttribute('inert', /.*/, { timeout: 10_000 });
    await expect(page.locator('.avisos-lista')).not.toHaveAttribute('aria-busy', /.*/);
    await expect(page.locator(AVISO)).toHaveCount(filas);
    expect(await llamadas(page, 'deleteNotification')).toBe(0);
    expect(await selectoresDesde(page, m)).toEqual([]);
  });

  test('4 · Pagos por URL: la segunda visita sin filas esqueleto', async ({ page }) => {
    await espiar(page, [PAGO_SK]);
    await ingresar(page);
    await irYMedir(page, '/pagos', PAGO);
    await aInicio(page);
    const m = await marca(page);
    const segunda = await irYMedir(page, '/pagos', PAGO);
    expect(segunda.cuadros, JSON.stringify(segunda)).toBeLessThanOrEqual(2);
    await expect(page.locator(PAGO).first()).toBeVisible();
    expect(await selectoresDesde(page, m)).toEqual([]);
  });

  test('🔴 4 · Tarjetas por URL: la segunda visita sin «Cargando tarjetas…», y «Hacer principal» inerte hasta la respuesta', async ({ page }) => {
    await espiar(page, [CARGANDO]);
    await ingresar(page);
    await irYMedir(page, '/tarjetas', TARJETA);
    await aInicio(page);
    await latencia(page, 2000);
    await contarLlamadas(page, 'setDefaultPaymentMethod');
    const m = await marca(page);
    const segunda = await irYMedir(page, '/tarjetas', TARJETA);
    expect(segunda.cuadros, JSON.stringify(segunda)).toBeLessThanOrEqual(2);
    await expect(page.locator(TARJETA).first()).toHaveAttribute('inert', '');
    await expect(page.locator('.pm-add')).toHaveAttribute('inert', '');
    await page.getByRole('button', { name: 'Hacer principal', exact: true }).click({ force: true });
    await page.waitForTimeout(150);
    expect(await llamadas(page, 'setDefaultPaymentMethod')).toBe(0);
    await expect(page.locator(TARJETA).first()).not.toHaveAttribute('inert', /.*/, { timeout: 10_000 });
    await expect(page.locator('.pm-add')).not.toHaveAttribute('inert', /.*/);
    expect(await llamadas(page, 'setDefaultPaymentMethod')).toBe(0);
    expect(await selectoresDesde(page, m)).toEqual([]);
  });

  test('🔴 5 · cambio de cuenta: lo de la cuenta anterior no se ve ni un cuadro en las cuatro', async ({ page }) => {
    await espiar(page, [AVISO, PAGO, TARJETA]);
    await page.addInitScript(([k]) => { if (!localStorage.getItem(k!)) localStorage.setItem(k!, 'una'); }, [STATS]);
    await ingresar(page);
    const stats = await irYMedir(page, '/estadisticas', RESUMEN);
    expect(stats.texto).toContain('$');
    await irYMedir(page, '/avisos', AVISO);
    await irYMedir(page, '/pagos', PAGO);
    await irYMedir(page, '/tarjetas', TARJETA);
    await aInicio(page);

    // Cerrar sesión SIN recargar (si se recargara, la memoria se iría sola y la prueba no probaría nada).
    await page.getByRole('button', { name: 'Más', exact: true }).click();
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
    // La cuenta siguiente no tiene avisos, pagos ni tarjetas, y su mes está vacío.
    await page.evaluate(async ([k]) => {
      localStorage.setItem(k!, 'vacio');
      const ruta = '/src/api/mock/store.ts';
      const { state, persist } = await import(/* @vite-ignore */ ruta) as {
        state: { notifications: unknown[]; pendingInvitations: unknown[]; history: unknown[]; paymentMethods: unknown[] };
        persist: () => void;
      };
      state.notifications = [];
      state.pendingInvitations = [];
      state.history = [];
      state.paymentMethods = [];
      persist();
    }, [STATS]);
    await latencia(page, 800);

    const m = await marca(page);
    await buscar(page, RESUMEN, stats.texto);
    await page.getByLabel('Email', { exact: true }).fill('otra@payme.mx');
    await page.getByLabel('Contraseña', { exact: true }).fill('demo-e2e');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Escanear', exact: true })).toBeVisible();
    await irEnLaApp(page, '/estadisticas');
    await expect(page.locator(RESUMEN)).toBeVisible({ timeout: 10_000 });
    await irEnLaApp(page, '/avisos');
    await expect(page.getByText('No tienes avisos.')).toBeVisible({ timeout: 10_000 });
    await irEnLaApp(page, '/pagos');
    await expect(page.getByText('Todavía no pagaste ninguna mesa.')).toBeVisible({ timeout: 10_000 });
    await irEnLaApp(page, '/tarjetas');
    await expect(page.getByText('Todavía no guardaste ninguna tarjeta.')).toBeVisible({ timeout: 10_000 });
    // Ni un aviso, ni un pago, ni una tarjeta, ni el total del mes de la cuenta anterior.
    expect(await selectoresDesde(page, m)).toEqual([]);
  });

  test('🔴 6 · después de borrar un aviso, la próxima visita pide de cero: lo borrado no se ve ni un cuadro', async ({ page }) => {
    await espiar(page, [SK_AVISOS]);
    await ingresar(page);
    // Un segundo aviso, para que después de borrar uno la lista no quede vacía.
    await page.evaluate(async () => {
      const ruta = '/src/api/mock/store.ts';
      const { state, persist } = await import(/* @vite-ignore */ ruta) as {
        state: { notifications: Array<Record<string, unknown>> }; persist: () => void;
      };
      const base = state.notifications[0]!;
      state.notifications = [...state.notifications, { ...base, id: 'aviso-e2e-segundo', body: 'Aviso de prueba que queda.' }];
      persist();
    });
    await irYMedir(page, '/avisos', AVISO);
    await expect(page.locator(AVISO)).toHaveCount(2);
    const primera = page.locator(AVISO).first();
    const texto = ((await primera.locator('.aviso-title').textContent()) ?? '').trim();
    expect(texto.length).toBeGreaterThan(0);
    await primera.getByRole('button', { name: 'Borrar notificación' }).click();
    await expect(page.locator('.avisos-lista .aviso-title').filter({ hasText: texto })).toHaveCount(0);
    await aInicio(page);
    await latencia(page, 800);
    const m = await marca(page);
    await buscar(page, '.aviso-title', texto);
    await irEnLaApp(page, '/avisos');
    await expect(page.locator(AVISO).first()).toBeVisible({ timeout: 10_000 });
    const vistos = await selectoresDesde(page, m);
    // Sin memoria: la primera carga, con su línea neutra (800 ms > 300), y nunca el aviso borrado.
    expect(vistos).toContain(SK_AVISOS);
    expect(vistos.filter((v) => v.startsWith('texto:'))).toEqual([]);
  });

  test('🔴 9 · Avisos lento: una línea neutra, no antes de 300 ms; rápido: nada', async ({ page }) => {
    await espiar(page, [SK_AVISOS, CARGANDO]);
    await ingresar(page);
    await latencia(page, 100);
    let m = await marca(page);
    await irYMedir(page, '/avisos', AVISO);
    expect(await selectoresDesde(page, m)).toEqual([]);

    // Se recarga en Inicio (la memoria se va con la recarga) y lento: la primera visita pasa el umbral.
    await aInicio(page);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Escanear', exact: true })).toBeVisible();
    await latencia(page, 800);
    m = await marca(page);
    const t0 = await page.evaluate(() => Math.round(performance.now()));
    await irEnLaApp(page, '/avisos');
    await page.locator(SK_AVISOS).waitFor({ state: 'visible', timeout: 3000 })
      .then(() => captura(page, 'c334d-avisos-primera-lenta-390'), () => undefined);
    await expect(page.locator(AVISO).first()).toBeVisible({ timeout: 10_000 });
    const vistos = await vistosDesde(page, m);
    const neutra = vistos.find((v) => v.s === SK_AVISOS);
    expect(neutra, JSON.stringify(vistos)).toBeDefined();
    expect(neutra!.t - t0).toBeGreaterThanOrEqual(290);
    expect(vistos.filter((v) => v.s === CARGANDO)).toEqual([]);
  });

  test('🔴 9 · la mesa lenta: una línea neutra con «Volver» a la vista, no antes de 300 ms; rápida: nada', async ({ page }) => {
    await espiar(page, [SK_MESA, CARGANDO]);
    await ingresar(page);
    await latencia(page, 100);
    let m = await marca(page);
    await irEnLaApp(page, '/mesa/PA-1099');
    await expect(page.getByText('PA-1099').first()).toBeVisible({ timeout: 10_000 });
    expect(await selectoresDesde(page, m)).toEqual([]);

    await aInicio(page);
    await latencia(page, 1500);
    m = await marca(page);
    const t0 = await page.evaluate(() => Math.round(performance.now()));
    await irEnLaApp(page, '/mesa/PA-1099');
    await expect(page.locator(SK_MESA)).toBeVisible({ timeout: 3000 });
    await expect(page.getByRole('button', { name: 'Volver', exact: true })).toBeVisible();
    await expect(page.getByLabel('Cargando mesa…')).toHaveAttribute('aria-busy', 'true');
    await captura(page, 'c334d-mesa-esqueleto-390');
    await expect(page.locator(SK_MESA)).toHaveCount(0, { timeout: 10_000 });
    const vistos = await vistosDesde(page, m);
    const neutra = vistos.find((v) => v.s === SK_MESA);
    expect(neutra, JSON.stringify(vistos)).toBeDefined();
    expect(neutra!.t - t0).toBeGreaterThanOrEqual(290);
    expect(vistos.filter((v) => v.s === CARGANDO)).toEqual([]);
  });

  test('🔴 10 · si el pedido falla con la memoria a la vista, queda el error y la memoria se olvida', async ({ page }) => {
    await espiar(page, [ESQUELETO_STATS, PAGO_SK, SK_AVISOS]);
    await ingresar(page);
    await irYMedir(page, '/estadisticas', RESUMEN);
    await irYMedir(page, '/avisos', AVISO);
    await irYMedir(page, '/pagos', PAGO);
    await irYMedir(page, '/tarjetas', TARJETA);
    await aInicio(page);
    for (const m of ['getStats', 'getNotifications', 'getHistory', 'getPaymentMethods']) await hacerFallar(page, m);

    await irEnLaApp(page, '/estadisticas');
    await expect(page.getByText('No pudimos cargar tus estadísticas')).toBeVisible();
    await expect(page.locator(RESUMEN)).toHaveCount(0);
    await irEnLaApp(page, '/avisos');
    await expect(page.getByText('No pudimos cargar tus avisos.')).toBeVisible();
    await expect(page.locator(AVISO).first()).toBeVisible();
    await expect(page.locator('.avisos-lista')).toHaveAttribute('inert', '');
    await expect(page.getByText('No tienes avisos.')).toHaveCount(0);
    await irEnLaApp(page, '/pagos');
    await expect(page.getByText('No pudimos cargar tus pagos')).toBeVisible();
    await expect(page.locator(PAGO)).toHaveCount(0);
    await irEnLaApp(page, '/tarjetas');
    await expect(page.getByText('No pudimos cargar tus tarjetas.')).toBeVisible();
    await expect(page.locator(TARJETA).first()).toBeVisible();
    await expect(page.locator(TARJETA).first()).toHaveAttribute('inert', '');
    await expect(page.getByText('Todavía no guardaste ninguna tarjeta.')).toHaveCount(0);
    await aInicio(page);

    // Vuelve la red, lenta: la memoria se olvidó, así que cada pantalla pasa por su carga de cero.
    for (const m of ['getStats', 'getNotifications', 'getHistory', 'getPaymentMethods']) await restaurar(page, m);
    await latencia(page, 800);
    const m = await marca(page);
    await irEnLaApp(page, '/estadisticas');
    await expect(page.locator(RESUMEN)).toBeVisible({ timeout: 10_000 });
    await irEnLaApp(page, '/avisos');
    await expect(page.locator(AVISO).first()).toBeVisible({ timeout: 10_000 });
    await irEnLaApp(page, '/pagos');
    await expect(page.locator(PAGO).first()).toBeVisible({ timeout: 10_000 });
    const vistos = await selectoresDesde(page, m);
    expect(vistos).toContain(ESQUELETO_STATS);
    expect(vistos).toContain(SK_AVISOS);
    expect(vistos).toContain(PAGO_SK);
  });

  for (const caso of CASOS_EN_VUELO) {
    test(`🔴 H1 · ${caso.nombre}: con la memoria vaciada en vuelo, la respuesta de antes no se ve, sale de inerte y pide de nuevo`, async ({ page }) => {
      await espiar(page, []);
      if (caso.conStats) {
        await page.addInitScript(([k]) => { if (!localStorage.getItem(k!)) localStorage.setItem(k!, 'una'); }, [STATS]);
      }
      await ingresar(page);
      await irYMedir(page, caso.ruta, caso.listo);
      await aInicio(page);
      // El dueño cambia: el pedido que sale ahora trae lo que sólo tiene la respuesta tardía.
      await caso.tardia(page);
      await latencia(page, 1500);
      const m = await marca(page);
      await buscar(page, caso.marca[0], caso.marca[1]);
      await irEnLaApp(page, caso.ruta);
      await expect(page.locator(caso.listo).first()).toBeVisible();
      // Con el pedido en vuelo: lo de ahora es otro y la memoria se vacía (la generación sube; la pantalla sigue montada).
      await caso.ahora(page);
      await page.evaluate(async () => {
        const ruta = '/src/api/ultimoVisto.ts';
        const { ultimoVisto } = await import(/* @vite-ignore */ ruta) as { ultimoVisto: { vaciar: () => void } };
        ultimoVisto.vaciar();
      });
      // `soft`: si no llega a lo de ahora, igual se mira abajo si se dibujó la respuesta de antes.
      await expect.soft(page.getByText(caso.final).first()).toBeVisible({ timeout: 10_000 });
      // Nada queda inerte por el `null` de `guardar` (Avisos y Tarjetas lo ponen con la memoria a la vista).
      await expect(page.locator('.screen [inert]')).toHaveCount(0);
      await expect(page.locator('.screen [aria-busy="true"]')).toHaveCount(0);
      // Y la respuesta pedida antes del `vaciar` no se dibujó ni un cuadro.
      expect((await selectoresDesde(page, m)).filter((v) => v.startsWith('texto:'))).toEqual([]);
    });
  }

  test('🔴 N1 · borrar una mesa de la app olvida la lista de Avisos: el aviso de esa mesa no vuelve ni un cuadro', async ({ page }) => {
    // Sonda PAR-R5 del par: el sujeto y la siembra de `borrar-de-la-app.spec.ts` (mesa propia terminada con un aviso
    // ligado a ella) más un aviso que queda.
    await espiar(page, []);
    await ingresar(page);
    await page.evaluate(async () => {
      const ruta = '/src/api/mock/store.ts';
      const { state, persist } = await import(/* @vite-ignore */ ruta) as {
        state: {
          mesas: Array<{ id: string; status: string; openedByUser?: boolean }>;
          notifications: unknown[];
        };
        persist: () => void;
      };
      const terminadas = ['fully_paid', 'expired', 'completed', 'settled', 'cancelled'];
      const mesa = state.mesas.find((m) => m.openedByUser && terminadas.includes(m.status));
      if (!mesa) throw new Error('sin mesa terminada propia en el seed');
      const ahora = new Date().toISOString();
      state.notifications = [
        { id: 'aviso-de-la-mesa', type: 'generic', title: null, body: 'Aviso de la mesa', payload: null,
          related_entity_type: 'mesa', related_entity_id: mesa.id, read_at: null, created_at: ahora },
        { id: 'aviso-que-queda', type: 'generic', title: null, body: 'Otro aviso que queda', payload: null,
          related_entity_type: null, related_entity_id: null, read_at: null, created_at: ahora },
      ];
      persist();
    });
    await irYMedir(page, '/avisos', AVISO);
    await expect(page.locator(AVISO)).toHaveCount(2);

    // A Mesas por la app (sin recargar): se borra la mesa de «Tus mesas», sólo la mesa.
    await irEnLaApp(page, '/mesas');
    const tarjeta = page.getByRole('region', { name: 'Tus mesas' }).locator('.tu-mesa').first();
    await expect(tarjeta).toBeVisible();
    const caja = (await tarjeta.boundingBox())!;
    const y = caja.y + Math.min(30, caja.height / 2);
    const x = caja.x + caja.width - 40;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let k = 1; k <= 8; k += 1) await page.mouse.move(x - (120 * k) / 8, y);
    await page.mouse.up();
    await tarjeta.locator('.deslizable-eliminar').click();
    await page.getByRole('dialog', { name: '¿Borrar también su historial?' })
      .getByRole('button', { name: 'No, sólo la mesa', exact: true }).click();
    await expect(page.getByText('Borraste la mesa de tu app.')).toBeVisible();

    // Vuelta a Avisos, lenta: lo que se dibuje mientras llega la respuesta no puede traer el aviso de la mesa borrada.
    await latencia(page, 1500);
    const m = await marca(page);
    await buscar(page, '.aviso-title', 'Aviso de la mesa');
    await irEnLaApp(page, '/avisos');
    await expect(page.locator('.aviso-title').filter({ hasText: 'Otro aviso que queda' })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator(AVISO)).toHaveCount(1);
    expect((await selectoresDesde(page, m)).filter((v) => v.startsWith('texto:'))).toEqual([]);
  });
});

for (const [ruta, metodo, filas, zona, mensaje] of [
  ['/avisos', 'getNotifications', AVISO, '.avisos-lista', 'No pudimos cargar tus avisos.'],
  ['/tarjetas', 'getPaymentMethods', TARJETA, TARJETA, 'No pudimos cargar tus tarjetas.'],
] as const) {
  test(`D1273 · ${ruta} conserva la copia inerte tras dos fallas y la libera al reintentar`, async ({ page }) => {
    await ingresar(page);
    await irEnLaApp(page, ruta);
    const fila = page.locator(filas).first();
    await expect(fila).toBeVisible();
    const anterior = await fila.textContent() ?? '';
    await aInicio(page);
    await hacerFallar(page, metodo);
    await irEnLaApp(page, ruta);
    const reintentar = page.getByRole('button', { name: 'Reintentar', exact: true });
    const lista = page.locator(zona).first();
    for (let intento = 0; intento < 2; intento++) {
      await expect(page.getByText(mensaje, { exact: true })).toBeVisible();
      await expect(fila).toHaveText(anterior);
      await expect(lista).toHaveAttribute('inert', '');
      await expect(lista).not.toHaveAttribute('aria-busy', 'true');
      await expect(reintentar).toBeEnabled();
      expect(await reintentar.evaluate(b => b.closest('[inert]') === null)).toBe(true);
      if (intento === 1) await restaurar(page, metodo);
      await reintentar.click();
    }
    await expect(lista).not.toHaveAttribute('inert', /.*/);
    await expect(fila).toBeVisible();
    await expect(reintentar).toHaveCount(0);
  });
}

test('D1273 · si sólo fallan invitaciones, los avisos recibidos quedan disponibles', async ({ page }) => {
  await ingresar(page);
  await hacerFallar(page, 'getPendingInvitations');
  await irEnLaApp(page, '/avisos');
  await expect(page.locator(AVISO).first()).toBeVisible();
  await expect(page.locator('.avisos-lista')).not.toHaveAttribute('inert', /.*/);
  await expect(page.getByText('No pudimos cargar tus avisos.')).toHaveCount(0);
});
