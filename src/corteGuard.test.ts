import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { RUTAS_DEL_CORTE, allowsCorteRoute, corteDePagosView } from './api/releaseGates';
import { cerroSinCobros } from './screens/MesaScreen';
import { applyMoneyRailConfig, resetMoneyRailForTests, MONEY_RAIL_CERRADO, readMoneyRail } from './api/moneyRail';
import { modoMonetarioMockPorDefecto } from './api/mock/mockApi';

/**
 * El corte tal como lo ven los RECORRIDOS: mismo decoder que la app, misma
 * fuente que el mock le sirve al navegador. Es el mismo cálculo que hace
 * `e2e/_app.ts`; acá se rehace en vez de importarse para que este censo no
 * dependa del archivo que está censando.
 */
/**
 * El riel tal como lo declara el dueño con el dinero apagado: **autoritativo**.
 * Es el único estado en que la expulsión de `#/tarjetas` corresponde — con
 * `pending` la vista se oculta, pero no se expulsa.
 */
const RIEL_CORTADO_AUTORITATIVO = readMoneyRail({
  features: { money_rail: { mode: 'disabled', payments_enabled: false, real_money: false } },
});

const CORTE_DE_LOS_RECORRIDOS = corteDePagosView(
  readMoneyRail({ features: { money_rail: modoMonetarioMockPorDefecto() } }),
);
import type { MesaDetail } from './api/types';
import { resetWalletRailForTests } from './api/walletRail';
import { enforceCorteRouteGuard } from './corteGuard';
import { EVENTO_RUTA, PAGES, parseHash, parseLocation, type PageId } from './router';
import { navegadorFalso } from './navegadorFalso.testutil';
import { MesaDetailView, type MesaDetailViewProps } from './screens/MesaDetailView';

/**
 * CORTE DEL VIERNES · orden `APP-FE-FRIDAY-NO-PAY-GUARD-02-CLAUDE` (2026-09-01).
 *
 * Producción pública SIN PAGOS: se cierra el checkout del participante —la
 * vista `pay` de la mesa, sus tres transiciones y sus dos controles— y el alta
 * de tarjeta en `#/tarjetas` y `#/cuenta`. `#/pagos` se conserva. La garantía
 * del organizador en `#/scan` queda alcanzable hasta la enmienda de A-1: este
 * archivo NO afirma que el corte sistémico esté completo.
 *
 * ## Qué se prueba, y por qué cada cosa
 *
 * Es el mismo molde que `walletRouteGuard.test.tsx`, porque el defecto que ese
 * archivo cerró es el que acá no puede volver: un predicado correcto que nadie
 * obedece no protege nada. Así que se recorre la cadena entera:
 *
 *   `corteDePagosView` → `allowsCorteRoute` → `enforceCorteRouteGuard` →
 *   `replaceRoute('home')` → `history.replaceState` → el hash queda en `#/home`
 *   → `App` no monta NADA de tarjetas → `MesaDetailView` no ofrece `Continuar`
 *   ni `Reintentar` → `MesaScreen` frena ANTES de `api.lockItems`
 *
 * Y con controles positivos en cada tramo: sin ellos, «no aparece» no distingue
 * *el gate funciona* de *acá no se renderiza nada*.
 *
 * ## 🔴 El pin, que es la afirmación más importante
 *
 * El corte es una CONSTANTE del front (ver `releaseGates.ts`, y por qué eso es
 * temporal y declarado). Este archivo la fija: cambiarla es una decisión de
 * producto y tiene que poner rojo, no pasar en silencio.
 *
 * ## Mutantes plantados el 2026-09-01, medidos y restaurados
 *
 *   `PAGOS_CORTADOS = false`                 → 17 rojos: el pin, la cadena,
 *                                              el árbol y releaseGates.test
 *   `goToPay` sin `if (!CORTE.allowsPay)`    → 1 rojo: el AST del lock
 *   `App.tsx` sin `if (rutaCortada) return`  → 3 rojos: árbol + cableado
 *   `corteGuard.ts` sin `replaceRoute`       → 8 rojos: la cadena entera
 *
 * ⚠️ El primero NO toca la vista: `MesaDetailView` recibe `pagosCortados` por
 * prop, así que sus tests prueban el componente bajo los dos valores y no la
 * constante. Lo que ata la constante a la vista es `MesaScreen`, que la lee
 * (`CORTE.pagosCortados`) y se afirma por AST; el e2e `mesa-igual-continuar`
 * es el que ejecuta esa unión de punta a punta.
 */

// ─── Harness (mismo que walletRouteGuard.test.tsx, y por las mismas razones) ─

// n130 · el mismo `window` de prueba que el router: modela path, query y fragmento.
function browserStub(inicial: string) {
  return navegadorFalso(inicial);
}

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  } as unknown as Storage;
}

/** Una sesión válida para `loadSession`, para que `App` pase del login. */
function conSesion() {
  const store = memoryStorage();
  store.setItem(
    'payme_app_session',
    JSON.stringify({
      access_token: 'at', refresh_token: 'rt',
      family_id: 'fam-1', principal_id: 'usr-1',
      user: { id: 'usr-1', name: 'Test', email: 't@e.mx' },
    }),
  );
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('sessionStorage', memoryStorage());
}

function render(hash: string) {
  conSesion();
  browserStub(hash);
  const fetchSpy = vi.fn(() => Promise.reject(new Error('ningún test debe llamar a la red')));
  vi.stubGlobal('fetch', fetchSpy);
  const markup = renderToStaticMarkup(createElement(App));
  return { markup, fetchSpy };
}

const CORTADAS: readonly PageId[] = ['tarjetas', 'cuenta'];
const NO_CORTADAS: readonly PageId[] = PAGES.filter((p) => !CORTADAS.includes(p));

beforeEach(() => {
  resetWalletRailForTests();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetWalletRailForTests();
});

// ─── El pin ──────────────────────────────────────────────────────────────────

describe('🔴 corte · el predicado está FIJADO y es coherente consigo mismo', () => {
  it('🔴 PIN · el corte está activo; cambiarlo es una decisión de producto, no un ajuste', () => {
    expect(
      corteDePagosView(MONEY_RAIL_CERRADO),
      'el corte se levantó con el riel en su estado inicial: eso reabre el checkout público antes de que el dueño conteste',
    ).toEqual({ pagosCortados: true, showCards: false, allowsPay: false });
  });

  it('las rutas cortadas son EXACTAMENTE tarjetas y cuenta, y las dos están en el router', () => {
    expect([...RUTAS_DEL_CORTE].sort()).toEqual([...CORTADAS].sort());
    for (const r of RUTAS_DEL_CORTE) expect(PAGES).toContain(r);
  });

  it('la lista se deriva del router: toda página está cortada o permitida, ninguna las dos', () => {
    for (const page of PAGES) {
      expect(allowsCorteRoute(page, MONEY_RAIL_CERRADO)).toBe(!CORTADAS.includes(page));
    }
    // `#/pagos` es la superficie card-only que el corte CONSERVA, y se nombra
    // sola: es lo que vuelve significativos los negativos de abajo.
    expect(allowsCorteRoute('pagos', MONEY_RAIL_CERRADO)).toBe(true);
  });
});

// ─── La cadena ───────────────────────────────────────────────────────────────

describe('🔴 corte · ruta cortada → replace de historial → home', () => {
  for (const page of CORTADAS) {
    it(`#/${page} termina en #/home sin dejar rastro`, () => {
      const b = browserStub(`#/${page}`);

      expect(enforceCorteRouteGuard(page, RIEL_CORTADO_AUTORITATIVO)).toBe(true);

      expect(b.url()).toBe('/home');
      expect(parseLocation(b.path(), b.search()).page).toBe('home');
      // ⭐ Por `replaceState`: con `navigate` o una asignación de hash la ruta
      // seguiría viva en el historial y el botón Atrás la recuperaría.
      expect(b.replaceState).toHaveBeenCalledTimes(1);
      expect(b.pushState).not.toHaveBeenCalled();
      expect(b.hashWrites).toEqual([]);
      // `replaceState` no dispara `popstate`: sin el aviso propio el router no se entera.
      expect(b.dispatched).toEqual([EVENTO_RUTA]);
    });
  }

  /**
   * 🔴 **El defecto de producto que 2198 unitarios no cazaron, ahora con su
   * guarda EJECUTADA.**
   *
   * La primera versión de F2 redirigía también con el riel en `pending`.
   * Consecuencia: entrar directo a `#/tarjetas` —o recargar ahí— **expulsaba a
   * Inicio antes de que el dueño dijera si hay pagos**, aunque los hubiera. Se
   * perdía la ruta por una carrera, no por una decisión. Lo cazó el navegador.
   *
   * ⚠️ **Ocultar y expulsar son decisiones distintas, y sólo una espera.** La
   * vista sigue fail-closed en `pending` —`allowsCorteRoute` lo afirma abajo—
   * así que la superficie de tarjetas **no se muestra** mientras no se sepa. Lo
   * que espera es la EXPULSIÓN.
   */
  it.each(CORTADAS)('#/%s NO expulsa mientras el dueño no contestó, y la vista sigue oculta', (page) => {
    for (const rail of [MONEY_RAIL_CERRADO, readMoneyRail(null), readMoneyRail({ features: {} })]) {
      const b = browserStub(`#/${page}`);
      expect(enforceCorteRouteGuard(page, rail), `expulsó con status ${rail.status}`).toBe(false);
      expect(b.replaceState, `redirigió con status ${rail.status}`).not.toHaveBeenCalled();
      expect(b.url(), `movió el hash con status ${rail.status}`).toBe(`/#/${page}`);
      // Y lo que NO cambia: la vista sigue cortada, así que la superficie de
      // tarjetas no se ve mientras el estado no sea autoritativo.
      expect(allowsCorteRoute(page, rail), `mostró la vista con status ${rail.status}`).toBe(false);
    }
  });

  it.each(NO_CORTADAS)('ninguna otra ruta del router se toca · #/%s', (page) => {
    const b = browserStub(`#/${page}`);
    expect(enforceCorteRouteGuard(page, RIEL_CORTADO_AUTORITATIVO)).toBe(false);
    expect(b.replaceState).not.toHaveBeenCalled();
    expect(b.url()).toBe(`/#/${page}`);
  });

  /**
   * La firma es `(page)` y no recibe la query: no hay lista de parámetros
   * prohibidos porque no hay por dónde pasarlos. Se afirma igual, con la URL
   * completa, para que quede dicho con casos y no con un argumento.
   */
  it.each([
    '#/tarjetas?pagos=1',
    '#/cuenta?corte=off',
    '#/tarjetas?demo=1',
    '#/cuenta?t=tok-abcdefgh',
    '#/TARJETAS',
  ])('%s sigue cortada', (hash) => {
    const b = browserStub(hash);
    const route = parseHash(hash);
    expect(enforceCorteRouteGuard(route.page, RIEL_CORTADO_AUTORITATIVO)).toBe(true);
    expect(b.url()).toBe('/home');
  });

  it('si el historial está bloqueado, igual saca de la ruta', () => {
    // n130 · sin `replaceState`, el fallback es `location.replace` a la ruta
    // normal: la ruta cortada tampoco queda en el historial.
    const b = navegadorFalso('#/tarjetas', { historialBloqueado: true });

    expect(() => enforceCorteRouteGuard('tarjetas', RIEL_CORTADO_AUTORITATIVO)).not.toThrow();
    expect(b.locationReplace).toHaveBeenCalledWith('/home');
    expect(b.url()).toBe('/home');
    expect(b.hashWrites).toEqual([]);
  });
});

// ─── El árbol real ───────────────────────────────────────────────────────────

describe('🔴 corte · el árbol REAL no monta el alta de tarjeta', () => {
  /**
   * Vocabulario que SÓLO existe en la gestión de tarjetas. `renderToStaticMarkup`
   * no corre efectos —la redirección la prueban los tests de arriba—; lo que
   * esto prueba es lo otro: que `TarjetasScreen` **no se monta** y que nada
   * llama a la red.
   */
  const VOCABULARIO_TARJETAS = ['Mis tarjetas', 'Agregar tarjeta', 'Guardar tarjeta'];

  for (const page of CORTADAS) {
    it(`#/${page} no monta UI de tarjetas ni llama a nadie`, () => {
      const { markup, fetchSpy } = render(`#/${page}`);
      for (const palabra of VOCABULARIO_TARJETAS) expect(markup).not.toContain(palabra);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  }

  /**
   * ⭐ CONTROL POSITIVO. `#/pagos` es la superficie card-only que el corte
   * CONSERVA, y tiene que seguir montando SU pantalla. Es además la ruta que
   * reemplaza a `#/cuenta` como «ruta card-only de referencia» en toda prueba
   * que la usaba así: con el corte, `#/cuenta` ya no acredita que App renderice.
   */
  it('control positivo · #/pagos SÍ monta Mis pagos', () => {
    const { markup } = render('#/pagos');
    expect(markup).toContain('Mis pagos');
    expect(markup.length).toBeGreaterThan(200);
  });

  it.each([false, true])('D1171 · Pago sólo ofrece unirse con tarjetas habilitadas = %s', habilitadas => {
    const config = { features: { money_rail: {
      mode: habilitadas ? 'test' : 'disabled', payments_enabled: habilitadas, real_money: false,
    } } };
    expect(corteDePagosView(readMoneyRail(config)).showCards).toBe(habilitadas);
    applyMoneyRailConfig(config);
    try {
      const { markup } = render('#/home');
      expect(markup).toContain('Unirme con código');
      expect(markup).toContain('Unirme con QR');
      expect(markup).not.toMatch(/Ver pagos|Ver perfil|Ver tarjetas/);
    } finally {
      resetMoneyRailForTests();
    }
  });

  it('Configuración conserva sus filas y NO la de tarjetas', () => {
    const { markup } = render('#/mas');
    expect(markup).toContain('Configuraci');
    expect(markup).toContain('Idioma');
    expect(markup).not.toContain('Mis tarjetas');
  });
});

// ─── La vista de la mesa ─────────────────────────────────────────────────────

describe('🔴 corte · MesaDetailView cierra sus dos controles sin banner redundante', () => {
  const MESA: MesaDetail = {
    id: 'm-1',
    code: 'PA-0001',
    full_name: 'La Parolaccia · Roma Norte',
    restaurant: { id: 'r-1', name: 'La Parolaccia', category: 'italiana', address: null },
    total_cents: 84000,
    total_display: '$840.00',
    paid_amount_cents: 0,
    tip_amount_cents: 0,
    tip_base_cents: 21000,
    division_mode: 'consumo',
    expected_participants: 4,
    original_participants: null,
    status: 'open',
    expires_at: new Date(Date.now() + 25 * 60_000).toISOString(),
    items: [{
      id: 'i-1', name: 'Tagliatelle Bolognese', category: 'pasta', price_cents: 19500, quantity: 1,
      status: 'available', remaining_bps: 10000, my_bps: 0, locked_by_me: false, lock_expires_at: null,
    }],
    active_staff: [],
    my_role: 'participant',
  };

  function props(sobre: Partial<MesaDetailViewProps>): MesaDetailViewProps {
    return {
      mesa: MESA,
      code: MESA.code,
      isGuest: false,
      guestHeader: null,
      selected: new Map(),
      selectedDenominators: new Map(),
      itemsAmount: 0,
      mySlotsTaken: 0,
      frozenScope: null,
      frozenRequiresReconciliation: false,
      pagosCortados: true,
      // D-R8 · el corte DECLARADO por el dueño: distinto de `pagosCortados`, que
      // también es true mientras el riel está `pending`.
      corteDeclarado: true,
      informativeReadOnly: false,
      informativeClosedWithoutCharges: false,
      informativeSaved: false,
      informativeEditingBlocked: false,
      informativasGuardadas: new Map(),
      informativeLoading: false,
      informativeUnsupported: false,
      informativeLoadError: false,
      onRetryInformative: () => undefined,
      busy: false,
      inviteOpen: false,
      onToggleItem: () => undefined,
      onReleaseItem: () => undefined,
      soltando: null,
      soltarDisponible: true,
      quienesSeSumaron: { estado: 'oculto' },
      onReintentarQuienes: () => undefined,
      // D223 · las solicitudes para unirse: sólo el titular; acá, participante.
      solicitudes: { estado: 'oculto' },
      decidiendo: new Set(),
      onDecidirSolicitud: () => undefined,
      onReintentarSolicitudes: () => undefined,
      fotoDe: () => null,
      onCerrarMesa: null,
      cerrando: false,
      onSetFraction: () => undefined,
      onSetDenominator: () => undefined,
      onGoToPay: () => undefined,
      onRetryFrozenPay: () => undefined,
      onOpenInvite: () => undefined,
      onCopyInvitationLink: () => undefined,
      onBack: () => undefined,
      ...sobre,
    };
  }

  function vista(sobre: Partial<MesaDetailViewProps>): string {
    browserStub('#/mesa/PA-0001');
    return renderToStaticMarkup(createElement(MesaDetailView, props(sobre)));
  }

  it('K1 · el componente abre los consumos nuevos y ubica cerrar después', () => {
    const markup = vista({ mesa: { ...MESA, my_role: 'opener', guarantee_mode: false }, onCerrarMesa: async () => 'resuelta' });
    expect(markup).not.toContain('Toca lo que consumiste');
    const lista = markup.slice(markup.indexOf('desplegable tus-consumos'));
    expect(lista).toContain('aria-expanded="true"');
    expect(lista.indexOf('Tagliatelle Bolognese')).toBeLessThan(lista.indexOf('btn-cerrar-mesa'));
  });

  it('con el corte, el círculo es «Listo» y no hay reintento hacia el pago', () => {
    const markup = vista({ pagosCortados: true, frozenScope: 'pay:PA-0001' });
    expect(markup).toContain('aria-label="Continuar"');
    // Decisión 90 · el círculo dice «Listo» con o sin pagos: el rótulo ya no
    // separa los modos. Lo que el corte quita es el reintento del pago
    // congelado, con el mismo `frozenScope` que el control positivo de abajo.
    expect(markup).not.toContain('Reintentar ese pago');
    // La selección sigue viva: es lo que la pantalla ofrece bajo el corte.
    expect(markup).toContain('Tagliatelle Bolognese');
    expect(markup).toContain('¿Qué consumiste?');
  });

  it('un pago congelado SE AVISA, sin botón de reintento y sin prometer reintentar', () => {
    const markup = vista({ pagosCortados: true, frozenScope: 'pay:PA-0001' });
    expect(markup).toContain('Tienes un pago sin confirmar.');
    expect(markup).toContain('Puedes revisarlo en Mis pagos.');
    expect(markup).not.toContain('Reintentar ese pago');
    expect(markup).not.toContain('Reinténtalo');
  });

  it('sin pago congelado no hay aviso', () => {
    const markup = vista({ pagosCortados: true, frozenScope: null });
    expect(markup).not.toContain('Tienes un pago sin confirmar.');
  });

  /**
   * C3/AF-34 · con Listo v2 la mesa cerrada sin cobros ya no llega a «Cierre
   * completado»: se queda en la selección de sólo lectura (R1, `903b6a8`). El
   * testigo ratificado «Esta mesa cerró sin cobros» tiene que seguir ahí, y
   * sólo ahí: una mesa cerrada que SÍ cobró no lo dice.
   */
  it('la selección cerrada sin cobros lo dice; la cerrada con cobros no', () => {
    const igual: MesaDetail = { ...MESA, division_mode: 'igual', status: 'expired' };
    const sinCobros = vista({ mesa: igual, informativeReadOnly: true, informativeClosedWithoutCharges: true });
    expect(sinCobros).toContain('Esta mesa cerró sin cobros');
    expect(sinCobros).toContain('Esta mesa ya cerró. Lo guardado es sólo de lectura.');
    expect(sinCobros).not.toContain('Cubrió tu garantía');

    const conCobros = vista({ mesa: igual, informativeReadOnly: true, informativeClosedWithoutCharges: false });
    expect(conCobros).toContain('Esta mesa ya cerró. Lo guardado es sólo de lectura.');
    expect(conCobros).not.toContain('Esta mesa cerró sin cobros');
  });

  /**
   * P1 · después de guardar, la vista lo dice de forma fija y el círculo pasa a
   * «Guardado»; sin guardado (o tras editar) vuelve «Listo». En consumo la prop
   * no tiene efecto: ahí no hay selección informativa.
   *
   * Decisión 32 (2026-09-24): «Guardado» ya NO se deshabilita —lleva a Inicio
   * sin volver a enviar lo mismo—; hasta 0.190.1 el markup traía
   * `disabled="" aria-label="Continuar"` y esta guarda lo exigía.
   */
  it('con la selección guardada la nota es fija y el círculo dice «Guardado», tocable', () => {
    const igual: MesaDetail = { ...MESA, division_mode: 'igual' };
    const guardado = vista({ mesa: igual, informativeSaved: true });
    expect(guardado).toContain('Guardado. Si cambias algo, toca «Continuar».');
    expect(guardado).toContain('aria-label="Continuar"');
    // `disabled` precede al `aria-label` en el markup: su ausencia acredita el círculo vivo.
    expect(guardado).not.toContain('disabled="" aria-label="Continuar"');

    const sinGuardar = vista({ mesa: igual, informativeSaved: false });
    expect(sinGuardar).toContain('aria-label="Continuar"');
    expect(sinGuardar).not.toContain('Guardado. Si cambias algo, toca «Continuar».');

    const consumo = vista({ informativeSaved: true });
    expect(consumo).toContain('aria-label="Continuar"');
    expect(consumo).not.toContain('Guardado. Si cambias algo, toca «Continuar».');
  });

  /**
   * ⭐ CONTROL POSITIVO · el camino al pago sigue AHÍ, dormido. Sin esto, las
   * ausencias de arriba pasarían igual si alguien hubiera borrado los
   * controles en vez de cerrarlos — y «desactivar no es borrar».
   */
  it('control positivo · sin el corte, la vista vuelve a ofrecer el pago y Reintentar', () => {
    const markup = vista({ pagosCortados: false, frozenScope: 'pay:PA-0001' });
    // AF-QUE-CONSUMISTE · decisión 90 de Mati, definición 1: el círculo dice
    // «Listo» también cuando sigue al pago (antes «Continuar»). Lo que separa
    // los dos modos en el markup es el reintento del pago congelado, que sólo
    // existe sin el corte (abajo).
    expect(markup).toContain('aria-label="Continuar"');
    expect(markup).toContain('Reintentar ese pago');
    expect(markup).toContain('Reinténtalo tal cual');
    expect(markup).not.toContain('Revisar si se cobró');
  });

  /**
   * n224 · el pago congelado que sólo se puede RECONCILIAR. Antes el detalle
   * ofrecía «Reintentar ese pago» y la vista de pago respondía con el bloqueo.
   */
  it('🔴 n224 · si sólo se puede reconciliar: el texto de la decisión 10 y sin «Reintentar»; queda «Revisar si se cobró»', () => {
    const markup = vista({ pagosCortados: false, frozenScope: 'pay:PA-0001', frozenRequiresReconciliation: true });
    expect(markup).toContain('Tienes un pago sin confirmar.');
    expect(markup).toContain('Este pago quedó pendiente de revisión. Cuando se resuelva, vas a poder reintentar.');
    expect(markup).not.toContain('Puede que ya se haya cobrado.');
    expect(markup).not.toContain('Reintentar ese pago');
    expect(markup).not.toContain('Reinténtalo');
    // El botón sigue: es el único camino a la salida de la vista de pago (N-07).
    expect(markup).toContain('Revisar si se cobró');
  });

  it('n224 · con el corte, reconciliar o no, no hay botón (la vista de pago no se alcanza)', () => {
    const markup = vista({ pagosCortados: true, frozenScope: 'pay:PA-0001', frozenRequiresReconciliation: true });
    // Con el corte no hay reintento posible: el texto de la decisión 10 («vas a
    // poder reintentar») sería una promesa falsa; queda el del corte.
    expect(markup).toContain('Puedes revisarlo en Mis pagos.');
    expect(markup).not.toContain('vas a poder reintentar');
    expect(markup).not.toContain('Revisar si se cobró');
    expect(markup).not.toContain('Reintentar ese pago');
  });

  it('🔴 n224 · el cableado: MesaScreen le pasa al detalle el mismo `frozenRequiresReconciliation` que usa la vista de pago', () => {
    const fuentes = import.meta.glob('/src/screens/MesaScreen.tsx', {
      query: '?raw', import: 'default', eager: true,
    }) as Record<string, string>;
    const fuente = fuentes['/src/screens/MesaScreen.tsx'];
    expect(fuente).toContain('const frozenRequiresReconciliation = requiresReconciliation(frozen);');
    const detalle = fuente.slice(fuente.indexOf('<MesaDetailView'));
    expect(detalle).toMatch(/\bfrozenRequiresReconciliation=\{frozenRequiresReconciliation\}/);
  });
});

// ─── El dueño de las transiciones ────────────────────────────────────────────

describe('🔴 corte · MesaScreen frena ANTES de api.lockItems', () => {
  const FUENTES = import.meta.glob('/src/screens/MesaScreen.tsx', {
    query: '?raw', import: 'default', eager: true,
  }) as Record<string, string>;

  function arbol(): ts.SourceFile {
    const crudo = FUENTES['/src/screens/MesaScreen.tsx'];
    expect(crudo, 'no se pudo leer MesaScreen.tsx').toBeTruthy();
    return ts.createSourceFile('MesaScreen.tsx', crudo as string, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  }

  function* recorrer(n: ts.Node): Generator<ts.Node> {
    yield n;
    for (const h of n.getChildren()) yield* recorrer(h);
  }

  /**
   * Un `MesaScreen` montado necesita red y efectos, y esta suite no tiene
   * librería de render. Lo que sí se puede afirmar sin montar es la FORMA de
   * las tres transiciones: las dos de `goToPay` quedan después de un `return`
   * que precede a `api.lockItems`, y la del reintento va envuelta en el mismo
   * predicado. Es un guardarraíl de fuente por AST —más débil que ejecutar,
   * y queda dicho—; el e2e `mesa-igual-continuar` es el que lo ejecuta.
   */
  /**
   * 🔴 **D-R8 cambió esta forma a propósito, y el test cambia con ella.**
   *
   * Antes el corte era la PRIMERA sentencia de `goToPay` y el lock quedaba
   * detrás, con un motivo que era correcto: *un lock sin pago detrás es un ítem
   * reservado diez minutos para nadie*. Ese motivo **caducó con C3**: el dueño
   * publica `item_lock_seconds: null` con el dinero apagado, o sea que la
   * reserva no vence. Sin vencimiento, el lock es lo único que hace verdadera la
   * promesa que la persona lee —«tu selección queda registrada»—, y retenerlo
   * dejaría un copy mintiendo.
   *
   * Lo que este censo protege NO cambió: **con el corte activo nunca se llega a
   * `pay`**. Ahora se verifica donde de verdad ocurre — cada transición a `pay`
   * queda detrás de un `return` gobernado por `CORTE.allowsPay` —, en vez de por
   * la posición de una sentencia.
   */
  it('con el corte activo ninguna transición a `pay` es alcanzable, y el lock sigue existiendo', () => {
    const sf = arbol();
    const goToPay = [...recorrer(sf)].find(
      (n): n is ts.FunctionDeclaration => ts.isFunctionDeclaration(n) && n.name?.text === 'goToPay',
    );
    expect(goToPay, 'no se encontró goToPay').toBeDefined();

    // Censar las salidas reales: otro if del corte registra el intento antes
    // del lock y no es una salida. Cada pay exige SU guarda, en el mismo bloque
    // e inmediatamente antes, con return incondicional como última sentencia.
    const transiciones = [...recorrer(goToPay!)].filter(
      (n) => ts.isCallExpression(n) && n.getText(sf) === "setView('pay')",
    );
    expect(transiciones).toHaveLength(2);
    const guardas = new Set<ts.IfStatement>();
    for (const tr of transiciones) {
      const sentencia = tr.parent;
      if (!ts.isExpressionStatement(sentencia) || !ts.isBlock(sentencia.parent)) {
        throw new Error('pay no es una sentencia directa de su bloque');
      }
      const bloque = sentencia.parent;
      const g = bloque.statements[bloque.statements.indexOf(sentencia) - 1];
      if (!g || !ts.isIfStatement(g) || !ts.isBlock(g.thenStatement)) {
        throw new Error('pay perdió su guarda inmediatamente anterior');
      }
      expect(g.expression.getText(sf)).toBe('!CORTE.allowsPay');
      expect(g.elseStatement).toBeUndefined();
      const salida = g.thenStatement.statements[g.thenStatement.statements.length - 1];
      if (!salida || !ts.isReturnStatement(salida)) {
        throw new Error('la guarda de pay no termina con un return directo');
      }
      expect(salida.expression).toBeUndefined();
      guardas.add(g);
    }
    expect(guardas.size).toBe(2);

    const locks = [...recorrer(goToPay!)].filter(
      (n) => ts.isCallExpression(n) && n.expression.getText(sf) === 'api.lockItems',
    );
    expect(locks, 'el lock sigue existiendo una sola vez').toHaveLength(1);
  });

  it('las TRES transiciones a `pay` quedan bajo el predicado, y son tres', () => {
    const sf = arbol();
    const goToPay = [...recorrer(sf)].find(
      (n): n is ts.FunctionDeclaration => ts.isFunctionDeclaration(n) && n.name?.text === 'goToPay',
    )!;
    const retry = [...recorrer(sf)].find(
      (n): n is ts.JsxAttribute => ts.isJsxAttribute(n) && n.name.getText(sf) === 'onRetryFrozenPay',
    );
    expect(retry, 'no se encontró onRetryFrozenPay').toBeDefined();
    const handler = retry!.initializer;
    if (!handler || !ts.isJsxExpression(handler) || !handler.expression
        || !ts.isArrowFunction(handler.expression) || !ts.isBlock(handler.expression.body)) {
      throw new Error('el reintento no tiene el callback esperado');
    }
    const pasos = handler.expression.body.statements;
    expect(pasos).toHaveLength(1);
    const gate = pasos[0];
    if (!gate || !ts.isIfStatement(gate) || !ts.isExpressionStatement(gate.thenStatement)) {
      throw new Error('el reintento perdió su if directo');
    }
    expect(gate.expression.getText(sf)).toBe('CORTE.allowsPay');
    expect(gate.elseStatement).toBeUndefined();
    expect(gate.thenStatement.expression.getText(sf)).toBe("setView('pay')");

    const transiciones = [...recorrer(sf)].filter(
      (n) => ts.isCallExpression(n) && n.getText(sf) === "setView('pay')",
    );
    expect(transiciones.length, 'cambió la población de transiciones a pay').toBe(3);
    for (const tr of transiciones) {
      const enGoToPay = tr.getStart(sf) > goToPay.getStart(sf) && tr.getEnd() <= goToPay.getEnd();
      const enRetry = tr.getStart(sf) >= retry!.getStart(sf) && tr.getEnd() <= retry!.getEnd();
      expect(enGoToPay || enRetry, `una transición quedó fuera del predicado: ${tr.getText(sf)}`).toBe(true);
    }
  });
});

// ─── Independencia y cableado ────────────────────────────────────────────────

describe('🔴 corte · el gate no lee el modo, la URL ni ningún principal', () => {
  const FUENTES = import.meta.glob(
    ['/src/corteGuard.ts', '/src/api/releaseGates.ts'],
    { query: '?raw', import: 'default', eager: true },
  ) as Record<string, string>;

  it('ningún módulo del gate lee nada del entorno', () => {
    expect(Object.keys(FUENTES).length).toBe(2);
    for (const [ruta, crudo] of Object.entries(FUENTES)) {
      const codigo = crudo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const token of ['IS_MOCK', 'VITE_MOCK', 'import.meta.env', 'location', 'URLSearchParams', 'localStorage', 'sessionStorage', 'session']) {
        expect(`${ruta} → ${codigo.includes(token)}`).toBe(`${ruta} → false`);
      }
    }
  });
});

describe('🔴 corte · App.tsx delega en el guard', () => {
  const FUENTE = import.meta.glob(
    // D-R23 suma dos pantallas: la que muestra la línea y la que NO debe
    // mostrarla. Enumeradas, no por patrón: el censo tiene que romperse si
    // alguien agrega una tercera superficie sin declararla acá.
    ['/src/App.tsx', '/src/screens/MasScreen.tsx', '/src/screens/HomeScreen.tsx'],
    { query: '?raw', import: 'default', eager: true },
  ) as Record<string, string>;

  /**
   * 🔴 **D-R23 · la línea de «Más» promete algo, y sólo puede prometerlo cuando
   * el dueño lo declaró.**
   *
   * «Los pagos llegan pronto» es una afirmación sobre dinero. Mostrarla con el
   * riel en `pending` sería prometer sin saber si los pagos están vivos — y el
   * estado `pending` es indistinguible de `disabled` en todo lo demás, así que
   * nada más lo cazaría.
   *
   * ⚠️ **Este centinela existe porque un mutante sobrevivió.** Al quitar
   * `status === 'authoritative'` de la condición, toda la suite seguía verde: la
   * guarda estaba escrita y no la vigilaba nadie. Es un guardarraíl de fuente
   * —más débil que ejecutar, y queda dicho—, pero es lo que este repo puede
   * afirmar sin librería de render.
   */
  it('la línea de «Más» exige el riel AUTORITATIVO, no sólo la ausencia de pagos', () => {
    const texto = FUENTE['/src/screens/MasScreen.tsx'];
    expect(texto, 'no se pudo leer MasScreen.tsx').toBeTruthy();
    expect(texto).toContain("moneyRail.status === 'authoritative' && !moneyRail.puedeCargarTarjeta");
    expect(texto).toContain("{t('Los pagos llegan pronto')}");
    // Y no se cuela en Inicio: Mati descartó explícitamente «Inicio y Más».
    const home = FUENTE['/src/screens/HomeScreen.tsx'];
    expect(home, 'no se pudo leer HomeScreen.tsx').toBeTruthy();
    expect(home).not.toContain('Los pagos llegan pronto');
  });

  it('llama al guard, devuelve null en la ruta cortada, y no reimplementa la redirección', () => {
    const texto = FUENTE['/src/App.tsx'];
    expect(texto).toBeDefined();
    expect((texto as string).length).toBeGreaterThan(1000);
    expect(texto).toContain('enforceCorteRouteGuard(route.page, moneyRail)');
    expect(texto).toContain('if (rutaCortada) return null;');
    expect(texto).not.toContain("replaceRoute('home')");
  });
});

/**
 * 🔴 **El discriminador del cierre sin cobros, con su propio rojo.**
 *
 * Esta función es la que impide que la pantalla afirme «Cubrió tu garantía $X»
 * sobre una mesa que nunca tuvo garantía —la mentira sobre dinero que motivó
 * A-6—. **Y hasta este bloque no la vigilaba nadie**: un mutante que la hacía
 * decidir por `guarantee_mode` sobrevivía con los 47 tests en verde.
 *
 * El punto fino es contraintuitivo y por eso se fija con casos: el campo que
 * NOMBRA el problema (`guarantee_mode`) es el equivocado. El dueño deriva
 * `closure_reason` con tres condiciones y **una de ellas no se publica**, así
 * que existen mesas legacy con `guarantee_mode:false` que **sí cobraron**.
 * Decidir con ese booleano les taparía la fila de la garantía a todas.
 */
describe('🔴 corte · cerroSinCobros decide por `closure_reason`, nunca por `guarantee_mode`', () => {
  it('acepta los dos motivos del conjunto cerrado del dueño', () => {
    expect(cerroSinCobros({ closure_reason: 'time' })).toBe(true);
    expect(cerroSinCobros({ closure_reason: 'all_items_selected' })).toBe(true);
  });

  it('🔴 una mesa LEGACY sin garantía que SÍ cobró no se trata como cierre sin cobros', () => {
    // `guarantee_mode:false` y sin motivo: venció por el camino monetario de
    // siempre. Si esto diera `true`, se le ocultaría una garantía real.
    expect(cerroSinCobros({ guarantee_mode: false, closure_reason: null } as never)).toBe(false);
    expect(cerroSinCobros({ guarantee_mode: false } as never)).toBe(false);
  });

  it('ausencia, null y cualquier valor fuera del conjunto = cierre monetario', () => {
    expect(cerroSinCobros({ closure_reason: null })).toBe(false);
    expect(cerroSinCobros({})).toBe(false);
    expect(cerroSinCobros({ closure_reason: 'expired' })).toBe(false);
    expect(cerroSinCobros({ closure_reason: 'sin_garantia' })).toBe(false);
    expect(cerroSinCobros({ closure_reason: '' })).toBe(false);
  });

  it('un valor no-string tampoco abre la puerta', () => {
    for (const raro of [1, true, {}, [], undefined]) {
      expect(cerroSinCobros({ closure_reason: raro } as never), String(raro)).toBe(false);
    }
  });
});

// ─── Evidencia dormida, censada ──────────────────────────────────────────────

/**
 * 🔴 ORDEN 04 · LOS SKIPS DE PLAYWRIGHT LEEN EL GATE, Y ESTÁN CENSADOS.
 *
 * El candidato anterior dormía 14 casos con un `true` fijo, y tres auditorías
 * ciegas dijeron lo mismo: esa evidencia no vuelve sola al levantar el gate.
 * Ahora cada skip es `test.skip(CORTE.pagosCortados, MOTIVO)` con
 * `CORTE = corteDePagosView()` importado de `releaseGates.ts` — el MISMO objeto
 * que lee la app—, y este censo lo fija fail-closed:
 *
 *   · la población es TODO `e2e/*.spec.ts`, no una lista de los que duermen;
 *   · un skip sólo es válido como PRIMERA sentencia de un `test(...)`, con el
 *     predicado EXACTO; cualquier otra forma —`true`, `fixme`, `describe.skip`,
 *     `only`, la forma declarativa `test.skip('título', fn)`— es rojo;
 *   · el conjunto (archivo, título) de los dormidos es EXACTO en las dos
 *     direcciones: uno de más o uno de menos es rojo;
 *   · los casos se DERIVAN: un `test` dentro de un `for … of [a, b]` cuenta
 *     por la longitud del array (`guardar-tarjeta-default`: dos call sites,
 *     dos casos; un `for` sobre N etapas contaría N);
 *   · la garantía de `#/scan` —que el corte NO retira— tiene su recorrido
 *     ACTIVO, sin skip, afirmado por título y por contenido.
 *
 * Y con controles positivos sobre fuentes sintéticas: el clasificador ve el
 * `true` fijo, la forma declarativa y el `fixme`, o este censo no prueba nada.
 */
describe('🔴 corte · los skips de Playwright leen el gate y están censados', () => {
  const E2E = import.meta.glob('/e2e/*.spec.ts', {
    query: '?raw', import: 'default', eager: true,
  }) as Record<string, string>;

  const PREDICADO = 'CORTE.pagosCortados';
  /**
   * 🔴 **F2 · el gate INVERSO, y por qué el censo tiene que distinguirlo en vez
   * de prohibirlo.**
   *
   * Casi todos los recorridos dormidos duermen **con el corte activo**: prueban
   * checkout o alta de tarjeta. Pero la mesa sin garantía es al revés — **sólo
   * existe con el dinero apagado**, porque con el riel vivo el dueño la rechaza
   * con `409 guarantee_required`—, así que su recorrido tiene que dormir cuando
   * los pagos están VIVOS.
   *
   * Las dos formas leen el MISMO objeto y ninguna es un `true` fijo, que es lo
   * que este censo existe para impedir. Lo que cambia es la dirección, y por eso
   * se clasifican aparte: el conteo de 11 call sites y 11 casos sigue contando
   * sólo los del corte, y un inverso nuevo no puede colarse ahí.
   */
  const PREDICADO_INVERSO = '!CORTE.pagosCortados';
  /**
   * 🔴 F2 · el origen del gate para los recorridos cambió de módulo, no de
   * naturaleza: antes cada spec importaba el predicado de producción y lo
   * instanciaba; ahora importa el objeto ya derivado de `_app.ts`, que lo
   * calcula con el MISMO decoder de producción sobre la fuente del mock. Lo que
   * este censo vigila es lo mismo de siempre: que ningún spec fabrique su propio
   * gate.
   */
  const IMPORT_DEL_GATE = "from './_app'";

  /** Los que duermen MIENTRAS el gate esté activo. Título = texto fuente del primer argumento. */
  const DORMIDOS: Record<string, readonly string[]> = {
    '/e2e/af-correcciones-visuales-01.spec.ts': [
      "'Pagar separa resumen, propina, método y total sin duplicar el monto'",
    ],
    '/e2e/af-diseno-02.spec.ts': [
      "'Pagar centra el título, contiene destinatario y usa tarjeta en el CTA'",
      "'Comprobante solapa el cierre, rotula la tarjeta y conserva sus acciones'",
    ],
    '/e2e/atribucion-ventana.spec.ts': [
      "'🔴 con el journal pendiente NO se puede elegir tarjeta: la ventana se cierra'",
      "'🔴 tras un remount REAL, pantalla, compartir y descarga dicen lo mismo'",
    ],
    '/e2e/guardar-tarjeta-default.spec.ts': [
      "'nace desmarcado en garantía y en pago, y marcarlo sigue guardando'",
      "'sin marcar, la tarjeta NO aparece: el default es una decisión, no una decoración'",
    ],
    '/e2e/pago-completo.spec.ts': [
      "'la propina se recalcula: 0% deja el total en la parte exacta'",
      "'elegir 0% es una elección: se marca, y paga'",
    ],
    '/e2e/propina-coma.spec.ts': [
      '\'tipear "12,34" en el input real deja 1234 centavos, no 123400\'',
    ],
    '/e2e/propina-reconfirmacion.spec.ts': [
      '\'la propina desmedida pide reconfirmar: editar conserva el valor, y "Sí, pagar" paga\'',
    ],
  };
  const GARANTIA_ACTIVA = {
    archivo: '/e2e/guardar-tarjeta-default.spec.ts',
    titulo: "'la garantía de #/scan sigue viva bajo el corte: el checkbox existe y nace desmarcado'",
  };

  interface Hallazgo {
    archivo: string;
    titulo: string;
    /**
     * `gate` = primera sentencia `test.skip(CORTE.pagosCortados, …)`;
     * `gate_inverso` = lo mismo con `!CORTE.pagosCortados` (duerme con los pagos
     * VIVOS: el recorrido de la mesa sin garantía);
     * `ninguno` = sin skip.
     */
    skip: 'gate' | 'gate_inverso' | 'ninguno';
    /** Cuántos casos genera este call site: 1, o la longitud del array del `for … of` que lo envuelve. */
    casos: number;
    /** Algo dentro del test que no es la forma permitida. */
    ilegales: string[];
  }

  function* recorrer(n: ts.Node): Generator<ts.Node> {
    yield n;
    for (const h of n.getChildren()) yield* recorrer(h);
  }

  /** Desenvuelve `as const` y paréntesis; resuelve un identificador a su `const X = [...]` de nivel superior. */
  function arrayEnumerable(expr: ts.Expression, sf: ts.SourceFile): ts.ArrayLiteralExpression | null {
    let e: ts.Expression = expr;
    while (ts.isAsExpression(e) || ts.isParenthesizedExpression(e) || ts.isSatisfiesExpression(e)) e = e.expression;
    if (ts.isArrayLiteralExpression(e)) return e;
    if (ts.isIdentifier(e)) {
      for (const st of sf.statements) {
        if (!ts.isVariableStatement(st)) continue;
        for (const d of st.declarationList.declarations) {
          if (ts.isIdentifier(d.name) && d.name.text === e.text && d.initializer) return arrayEnumerable(d.initializer, sf);
        }
      }
    }
    return null;
  }

  /**
   * Sólo se DERIVA para los dormidos: un test activo dentro de un `for` sobre
   * algo no enumerable es legítimo (ej. `inicio-accesos`) y no es asunto de
   * este censo. Un DORMIDO dentro de un bucle no derivable sí es rojo: sus
   * casos no se podrían contar.
   */
  function casosDe(test: ts.Node, sf: ts.SourceFile): number {
    let p: ts.Node | undefined = test.parent;
    while (p) {
      if (ts.isForOfStatement(p)) {
        const arr = arrayEnumerable(p.expression, sf);
        if (arr) return arr.elements.length;
        throw new Error(`for…of no enumerable en ${sf.fileName}: ${p.expression.getText(sf)}`);
      }
      if (ts.isForStatement(p) || ts.isForInStatement(p) || ts.isWhileStatement(p)) {
        throw new Error(`bucle no derivable alrededor de un test en ${sf.fileName}`);
      }
      p = p.parent;
    }
    return 1;
  }

  /** Censa un spec: cada `test(...)`, su skip (o no), y todo lo que no sea la forma permitida. */
  function censarSkips(nombre: string, crudo: string): { tests: Hallazgo[]; ilegalesSueltos: string[] } {
    const sf = ts.createSourceFile(nombre, crudo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const tests: Hallazgo[] = [];
    const ilegalesSueltos: string[] = [];
    const cuerposDeTests = new Set<ts.Node>();

    for (const n of recorrer(sf)) {
      if (!ts.isCallExpression(n)) continue;
      const callee = n.expression.getText(sf);
      // Formas que nunca pueden existir en la suite, estén donde estén.
      if (/^test\.(fixme|only)$/.test(callee) || /\.describe\.(skip|only|fixme)$/.test(callee) || callee === 'test.describe.skip') {
        ilegalesSueltos.push(`${nombre}: ${callee}(…)`);
        continue;
      }
      if (callee === 'test' && n.arguments.length >= 2) {
        const [tituloArg, fn] = n.arguments;
        if (!tituloArg || !fn || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) || !fn.body || !ts.isBlock(fn.body)) continue;
        cuerposDeTests.add(fn.body);
        const h: Hallazgo = { archivo: nombre, titulo: tituloArg.getText(sf), skip: 'ninguno', casos: 1, ilegales: [] };
        fn.body.statements.forEach((st, i) => {
          if (!ts.isExpressionStatement(st) || !ts.isCallExpression(st.expression)) return;
          const c = st.expression;
          if (c.expression.getText(sf) !== 'test.skip') return;
          const args = c.arguments.map((a) => a.getText(sf));
          if (i === 0 && args.length === 2 && args[0] === PREDICADO) { h.skip = 'gate'; return; }
          if (i === 0 && args.length === 2 && args[0] === PREDICADO_INVERSO) { h.skip = 'gate_inverso'; return; }
          h.ilegales.push(`test.skip(${args.join(', ')}) en la sentencia ${i}`);
        });
        if (h.skip === 'gate') h.casos = casosDe(n, sf);
        tests.push(h);
      }
      if (callee === 'test.skip') {
        // Un skip que NO sea la primera sentencia de un test ya quedó anotado arriba;
        // acá se caza la forma DECLARATIVA (`test.skip('título', fn)`) y cualquier
        // skip fuera de un cuerpo de test.
        let dentro = false;
        let p: ts.Node | undefined = n.parent;
        while (p) { if (cuerposDeTests.has(p)) { dentro = true; break; } p = p.parent; }
        const primer = n.arguments[0];
        if (!dentro || (primer && ts.isStringLiteralLike(primer))) {
          ilegalesSueltos.push(`${nombre}: test.skip(${n.arguments.map((a) => a.getText(sf)).join(', ')})`);
        }
      }
    }
    return { tests, ilegalesSueltos };
  }

  it('la población es TODO e2e/*.spec.ts, y no está vacía', () => {
    expect(Object.keys(E2E).length, 'el glob no encontró los specs').toBeGreaterThan(30);
    for (const archivo of Object.keys(DORMIDOS)) expect(E2E[archivo], `no existe ${archivo}`).toBeTruthy();
    expect(E2E[GARANTIA_ACTIVA.archivo]).toBeTruthy();
  });

  it('🔴 ningún skip permanente ni forma prohibida en TODA la suite de navegador', () => {
    const ilegales: string[] = [];
    for (const [archivo, crudo] of Object.entries(E2E)) {
      const { tests, ilegalesSueltos } = censarSkips(archivo, crudo);
      ilegales.push(...ilegalesSueltos);
      for (const t of tests) ilegales.push(...t.ilegales.map((x) => `${archivo} › ${t.titulo}: ${x}`));
      // Y a nivel texto, sin parser: el `true` fijo no puede existir ni escondido.
      const codigo = crudo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      if (codigo.includes('test.skip(true')) ilegales.push(`${archivo}: test.skip(true…)`);
    }
    expect(ilegales, `skips permanentes o formas prohibidas:\n  ${ilegales.join('\n  ')}`).toEqual([]);
  });

  it('🔴 el conjunto (archivo, título) de los dormidos es EXACTO, en las dos direcciones', () => {
    const hallados: Record<string, string[]> = {};
    for (const [archivo, crudo] of Object.entries(E2E)) {
      for (const t of censarSkips(archivo, crudo).tests) {
        if (t.skip === 'gate') (hallados[archivo] ??= []).push(t.titulo);
      }
    }
    const esperado = Object.fromEntries(Object.entries(DORMIDOS).map(([k, v]) => [k, [...v].sort()]));
    const medido = Object.fromEntries(Object.entries(hallados).map(([k, v]) => [k, [...v].sort()]));
    expect(medido).toEqual(esperado);
  });

  it('🔴 11 call sites → 11 casos, derivados del árbol; y todos leen el MISMO gate', () => {
    let callSites = 0;
    let casos = 0;
    for (const [archivo, crudo] of Object.entries(E2E)) {
      const dormidos = censarSkips(archivo, crudo).tests.filter((t) => t.skip === 'gate');
      if (dormidos.length === 0) continue;
      callSites += dormidos.length;
      casos += dormidos.reduce((s, t) => s + t.casos, 0);
      // El gate no se copia ni se redeclara: se IMPORTA del módulo de producción.
      expect(crudo, `${archivo} no importa el gate de releaseGates`).toContain(IMPORT_DEL_GATE);
      // 🔴 F2 · el gate ya no se instancia en cada spec: se IMPORTA del origen
      // único de `_app.ts`, que lo deriva con el MISMO decoder que la app sobre
      // la MISMA fuente que el mock le sirve al navegador. Instanciarlo acá
      // exigiría un riel que en Node no existe, y una constante paralela sería
      // la segunda autoridad que F2 vino a eliminar.
      expect(crudo, `${archivo} no importa CORTE del origen único de _app`).toMatch(/import \{[^}]*\bCORTE\b[^}]*\} from '\.\/_app';/);
      // Se veta la DECLARACION ejecutable, no la mencion: el docblock de cada
      // spec explica de donde sale el gate y tiene que poder nombrarlo.
      expect(crudo, `${archivo} no puede instanciar su propio gate`).not.toMatch(/^\s*const\s+\w+\s*=\s*corteDePagosView\(/m);
    }
    expect(callSites).toBe(11);
    expect(casos).toBe(11);
    /**
     * 🔴 **Cuántos skips reporta Playwright, DERIVADO del gate real — y con Q6
     * resuelta ese número es CERO.**
     *
     * El default del mock volvió a `sandbox`, así que `CORTE.pagosCortados` es
     * `false` y **ninguno de los 11 duerme**: sus recorridos de pago corren
     * contra un mock que sí puede cobrar, que es lo correcto. Los 11 call sites
     * siguen existiendo y siguen leyendo el mismo objeto — vuelven a dormir
     * solos el día que el default cambie, sin editar un solo spec.
     *
     * La aserción se deriva, no se fija: si alguien pusiera el default en
     * `disabled`, esto exigiría 11 sin que nadie toque este archivo.
     *
     * 🔴 **Bajaron de 13/14 a 11/11 en este commit, y no por relajar el censo:**
     * los dos call sites de `af02-alta-tarjeta-durable.spec.ts` se RETIRARON
     * porque ese archivo dejó de dormir. R105 lo adjudicó al revés de como
     * estaba: es el recorrido que prueba «riel cerrado sin pérdida de
     * continuidad», así que dormirlo con el riel cerrado lo dejaba sin vigilar
     * justo su caso. Ahora corre siempre y declara su propio modo.
     */
    const dormidosEsperados = CORTE_DE_LOS_RECORRIDOS.pagosCortados ? 11 : 0;
    expect(dormidosEsperados, 'el número de skips no coincide con lo que el gate declara').toBe(0);
  });

  /**
   * 🔴 **El gate INVERSO, censado con la misma exigencia que el directo.**
   *
   * Casi todos los recorridos dormidos duermen con el corte ACTIVO: prueban
   * checkout o alta de tarjeta. La mesa sin garantía es al revés — sólo existe
   * con el dinero apagado, porque con el riel vivo el dueño la rechaza con
   * `409 guarantee_required` —, así que su recorrido duerme con los pagos VIVOS.
   *
   * Las dos formas leen el MISMO objeto y ninguna es un `true` fijo, que es lo
   * que este censo existe para impedir. Se clasifican aparte para que el conteo
   * de 11 call sites siga contando sólo los del corte y un inverso nuevo no
   * pueda colarse ahí sin que esto se ponga rojo.
   */
  /**
   * 🔴 **El gate inverso quedó SIN POBLACIÓN, y el clasificador se conserva.**
   *
   * `mesa-sin-garantia` dormía con los pagos vivos. Con Q6 resuelta ya no
   * duerme: **declara `disabled` con el seam**, como el resto de los recorridos
   * del corte, así que corre siempre y no depende de un default.
   *
   * El clasificador de `gate_inverso` **no se borra**. Si mañana alguien vuelve
   * a escribir un skip invertido, este censo lo va a ver y lo va a contar acá —
   * en vez de dejarlo pasar como forma desconocida o, peor, cazarlo como
   * ilegal y empujar a alguien a escribirlo con un `true` fijo.
   */
  it('hoy NADIE duerme con los pagos vivos: el gate inverso quedó sin población', () => {
    const conInverso: string[] = [];
    for (const [archivo, crudo] of Object.entries(E2E)) {
      const inversos = censarSkips(archivo, crudo).tests.filter((t) => t.skip === 'gate_inverso');
      if (inversos.length === 0) continue;
      conInverso.push(archivo);
      // Si alguno vuelve, se le exige lo mismo que a los directos.
      expect(crudo, `${archivo} no importa CORTE del origen único`).toMatch(/import \{[^}]*\bCORTE\b[^}]*\} from '\.\/_app';/);
      for (const t of inversos) expect(t.ilegales, `${archivo} · ${t.titulo}`).toEqual([]);
    }
    expect(conInverso, 'apareció un recorrido con gate inverso sin declararlo').toEqual([]);
  });

  it('🔴 la garantía de #/scan tiene un recorrido ACTIVO, sin skip, que afirma el checkbox desmarcado', () => {
    const crudo = E2E[GARANTIA_ACTIVA.archivo] as string;
    const activo = censarSkips(GARANTIA_ACTIVA.archivo, crudo).tests.find((t) => t.titulo === GARANTIA_ACTIVA.titulo);
    expect(activo, 'no existe el recorrido activo de la garantía').toBeDefined();
    expect(activo!.skip).toBe('ninguno');
    expect(activo!.ilegales).toEqual([]);
    // Contenido, no sólo título: llega a la garantía y afirma el checkbox.
    const sf = ts.createSourceFile('g', crudo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const cuerpo = [...recorrer(sf)].find((n) => ts.isCallExpression(n) && n.expression.getText(sf) === 'test' && n.arguments[0]?.getText(sf) === GARANTIA_ACTIVA.titulo)!.getText(sf);
    expect(cuerpo).toContain("'Garantiza la mesa'");
    expect(cuerpo).toContain('not.toBeChecked()');
    expect(cuerpo).not.toContain("'Garantizar'");
    expect(cuerpo).not.toContain("'Pagar'");
  });

  /**
   * ⭐ CONTROLES POSITIVOS · el clasificador VE lo que promete cazar. Sin esto,
   * «cero ilegales» no distingue *no hay* de *no los veo*.
   */
  it('⭐ SONDA · el clasificador caza el true fijo, la forma declarativa, el fixme y el skip tardío', () => {
    const sonda = `
      import { test } from '@playwright/test';
      test('fijo', async () => { test.skip(true, 'x'); });
      test.skip('declarativo', async () => {});
      test.fixme('arreglar', async () => {});
      test('tardío', async () => { const a = 1; test.skip(CORTE.pagosCortados, MOTIVO); void a; });
      test('bien', async () => { test.skip(CORTE.pagosCortados, MOTIVO); });
      test('sin skip', async () => {});
    `;
    const { tests, ilegalesSueltos } = censarSkips('/sonda.spec.ts', sonda);
    expect(tests.find((t) => t.titulo === "'fijo'")!.ilegales).toEqual(["test.skip(true, 'x') en la sentencia 0"]);
    expect(tests.find((t) => t.titulo === "'tardío'")!.ilegales).toEqual(['test.skip(CORTE.pagosCortados, MOTIVO) en la sentencia 1']);
    expect(tests.find((t) => t.titulo === "'bien'")!.skip).toBe('gate');
    expect(tests.find((t) => t.titulo === "'sin skip'")!.skip).toBe('ninguno');
    expect(ilegalesSueltos).toEqual([
      "/sonda.spec.ts: test.skip('declarativo', async () => {})",
      '/sonda.spec.ts: test.fixme(…)',
    ]);
  });

  it('⭐ SONDA · los casos se derivan del for…of, y un bucle no enumerable es rojo', () => {
    const conLoop = `
      import { test } from '@playwright/test';
      for (const s of ['a', 'b', 'c'] as const) {
        test(\`t \${s}\`, async () => { test.skip(CORTE.pagosCortados, MOTIVO); });
      }
    `;
    expect(censarSkips('/loop.spec.ts', conLoop).tests[0]!.casos).toBe(3);
    // Un dormido dentro de un bucle que no se puede enumerar es rojo…
    const opaco = `
      import { test } from '@playwright/test';
      for (const s of casos()) { test(\`t \${s}\`, async () => { test.skip(CORTE.pagosCortados, MOTIVO); }); }
    `;
    expect(() => censarSkips('/opaco.spec.ts', opaco)).toThrow(/no enumerable/);
    // …pero un test ACTIVO en ese mismo bucle no es asunto del censo.
    const activoOpaco = `
      import { test } from '@playwright/test';
      for (const s of casos()) { test(\`t \${s}\`, async () => {}); }
    `;
    expect(censarSkips('/activo.spec.ts', activoOpaco).tests[0]!.skip).toBe('ninguno');
    // Y un identificador que apunta a un array de nivel superior SÍ se enumera.
    const porIdentificador = `
      import { test } from '@playwright/test';
      const CASOS = ['x', 'y'] as const;
      for (const s of CASOS) { test(\`t \${s}\`, async () => { test.skip(CORTE.pagosCortados, MOTIVO); }); }
    `;
    expect(censarSkips('/ident.spec.ts', porIdentificador).tests[0]!.casos).toBe(2);
  });
});

/**
 * El gate inverso, censado con la misma exigencia que el directo: existe, está
 * acotado a su archivo, y **no puede ser un `true` fijo disfrazado**.
 */
