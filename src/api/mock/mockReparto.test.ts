import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockClaim, MockMesa } from './store';

/**
 * D1031 · C353 · P1 · criterio 19 · el mock del reparto por iniciales (`GET` y `POST items/share`).
 * El mock tiene dos actores en la mesa: quien mira ('user') y «los demás» ('other', «AM»). Para k ≥ 3 la
 * costura `payme.app.mock.reparto.v1 = varios` suma tres miembros fijos al padrón; sus porciones quedan como
 * de «los demás» (el mock no distingue a cada otro). No pretende reproducir al dueño: la prueba contra lo
 * servido es de Mati (D63).
 */

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.stubEnv('VITE_MOCK', '1');
  const values = new Map<string, string>([
    ['payme.app.mock.latencia.v1', '0'],
    ['payme.app.mock.money_rail.v1', 'disabled'],
  ]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
    clear: () => values.clear(),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  });
});

type Plato = MockMesa['items'][number];
const plato = (id: string, name = id, claims: MockClaim[] = [], price_cents = 10000): Plato => ({
  id, name, category: 'comida', price_cents, quantity: 1, status: claims.length ? 'locked' : 'available',
  lockedBy: null, lock_expires_at: null, claims,
});
const reclamo = (who: MockClaim['who'], fraction_bps: number, status: MockClaim['status'] = 'locked'): MockClaim =>
  ({ who, fraction_bps, amount_cents: null, status });

async function cargar(extra: Partial<MockMesa> = {}) {
  const mock = await import('./mockApi');
  const store = await import('./store');
  const { leerReparto, leerAcuseDeReparto } = await import('../reparto');
  store.state.user = { ...store.state.user, first_name: 'Matías', last_name: 'Verón' };
  const mesa: MockMesa = {
    id: 'mesa-RP-1', code: 'RP-0001',
    restaurant: { id: 'r', name: 'Fonda', category: 'restaurant', address: null },
    total_cents: 30000, paid_amount_cents: 0, tip_amount_cents: 0, division_mode: 'consumo', expected_participants: 4,
    original_participants: 4, status: 'open', expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    items: [plato('i-libre', 'Tacos'), plato('i-otro', 'Agua', [reclamo('other', 5000)]), plato('i-pagado', 'Sopa', [reclamo('other', 10000, 'paid')])],
    slots: null, active_staff: [], openedByUser: false, captured_shortfall_cents: 0, guarantee_method: 'none', guarantee_mode: false,
    ...extra,
  };
  store.state.mesas.push(mesa);
  return { mock, store, mesa, leerReparto, leerAcuseDeReparto };
}

async function error(p: Promise<unknown>): Promise<{ status: number; code: string; extra: Record<string, unknown> }> {
  try {
    await p;
  } catch (e) {
    const err = e as { status: number; message: string; extra: Record<string, unknown> };
    return { status: err.status, code: err.message, extra: err.extra };
  }
  throw new Error('se esperaba un rechazo');
}

const CLAVE = 'clave-reparto-1';

describe('C353 · mock · GET items/share', () => {
  it('🔴 el padrón con la forma del contrato: los demás («AM») y quien mira, en orden de llegada, sin tope de 12', async () => {
    const { mock, leerReparto } = await cargar();
    const r = leerReparto(await mock.mockGetReparto('RP-0001', 'user'));
    expect(r).not.toBeNull();
    expect(r!.members).toEqual([{ ordinal: 0, initials: 'AM', mine: false }, { ordinal: 1, initials: 'MV', mine: true }]);
    expect(r!.assignments).toEqual([]);
  });

  it('la revisión cambia si cambia el padrón (costura «varios») y no cambia entre dos lecturas iguales', async () => {
    const { mock, leerReparto } = await cargar();
    const a = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    const b = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    expect(b.rosterRevision).toBe(a.rosterRevision);
    localStorage.setItem('payme.app.mock.reparto.v1', 'varios');
    const c = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    expect(c.rosterRevision).not.toBe(a.rosterRevision);
    expect(c.members.map((m) => m.initials)).toEqual(['AM', 'MV', 'LP', 'JR', 'CS']);
    expect(c.members.map((m) => m.ordinal)).toEqual([0, 1, 2, 3, 4]);
  });

  it.each<[string, Partial<MockMesa>, number, string]>([
    ['partes iguales', { division_mode: 'igual' }, 409, 'item_share_not_applicable'],
    ['modo de garantía', { guarantee_mode: true, guarantee_method: 'none' }, 409, 'item_share_not_applicable'],
    ['método de garantía', { guarantee_mode: false, guarantee_method: 'card' }, 409, 'item_share_not_applicable'],
  ])('%s: %s %s', async (_caso, extra, status, code) => {
    const { mock } = await cargar(extra);
    expect(await error(mock.mockGetReparto('RP-0001', 'user'))).toMatchObject({ status, code });
  });

  it('con pagos encendidos: 409 item_share_not_applicable', async () => {
    const { mock } = await cargar();
    localStorage.setItem('payme.app.mock.money_rail.v1', 'sandbox');
    expect(await error(mock.mockGetReparto('RP-0001', 'user'))).toMatchObject({ status: 409, code: 'item_share_not_applicable' });
  });

  it('mesa que no existe: 404 mesa_not_found', async () => {
    const { mock } = await cargar();
    expect(await error(mock.mockGetReparto('ZZ-9999', 'user'))).toMatchObject({ status: 404, code: 'mesa_not_found' });
  });

  it('sólo publica la asignación vigente de quien consulta', async () => {
    const { mock, store, mesa, leerReparto } = await cargar();
    mesa.items[0]!.claims = [
      { ...reclamo('other', 5000), assignedBy: 'LP', assignedFor: store.state.user.id },
      { ...reclamo('user', 5000), assignedBy: 'AM', assignedFor: store.state.user.id },
    ];
    expect(leerReparto(await mock.mockGetReparto(mesa.code, 'user'))?.assignments)
      .toEqual([{ itemId: 'i-libre', assignedByInitials: 'AM' }]);
    store.state.user = { ...store.state.user, id: 'otra-cuenta-de-prueba' };
    expect(leerReparto(await mock.mockGetReparto(mesa.code, 'user'))?.assignments).toEqual([]);
  });

  it('con la mesa cerrada se sigue leyendo (el contrato: iniciales y asignaciones también tras el cierre)', async () => {
    const { mock, leerReparto } = await cargar({ status: 'expired' });
    expect(leerReparto(await mock.mockGetReparto('RP-0001', 'user'))).not.toBeNull();
  });

  it('🔴 costura «asignado»: «Pizza» llega asignada por «AM» a quien mira, con su parte en el detalle', async () => {
    const { mock, store, mesa, leerReparto } = await cargar();
    mesa.items.push(plato('i-pizza', 'Pizza'));
    localStorage.setItem('payme.app.mock.reparto.v1', 'asignado');
    const r = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    expect(r.assignments).toEqual([{ itemId: 'i-pizza', assignedByInitials: 'AM' }]);
    const detalle = store.toMesaDetail(mesa, 'user');
    expect(detalle.items.find((i) => i.id === 'i-pizza')?.my_bps).toBe(10000);
    // Lo propio elegido por quien mira no es una asignación.
    expect(r.assignments.some((a) => a.itemId === 'i-libre')).toBe(false);
  });
});

describe('C353 · mock · POST items/share', () => {
  async function leido() {
    const ctx = await cargar();
    const r = ctx.leerReparto(await ctx.mock.mockGetReparto('RP-0001', 'user'))!;
    return { ...ctx, r };
  }

  it('🔴 k = 2 contra «los demás»: reemplaza lo propio del plato y crea la parte de cada quien', async () => {
    const { mock, mesa, r, leerAcuseDeReparto } = await leido();
    mesa.items[0]!.claims = [reclamo('user', 5000)];
    const acuse = await mock.mockRepartirPlato('RP-0001', {
      item_id: 'i-libre', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }],
    }, 'user');
    expect(leerAcuseDeReparto(acuse)).toEqual({ itemId: 'i-libre', shared: true });
    const claims = mesa.items[0]!.claims;
    expect(claims.map((c) => [c.who, c.fraction_bps, c.status])).toEqual([['other', 5000, 'locked'], ['user', 5000, 'locked']]);
    expect(claims.filter((c) => c.who === 'user')).toHaveLength(1);
  });

  it('quien reparte puede excluirse: los tres de la costura «varios» y «los demás», sin quien mira (k = 4, ¼)', async () => {
    const { mock, mesa, leerReparto } = await cargar();
    localStorage.setItem('payme.app.mock.reparto.v1', 'varios');
    const r = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    await mock.mockRepartirPlato('RP-0001', {
      item_id: 'i-libre', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [0, 2, 3, 4].map((ordinal) => ({ ordinal, fraction_denominator: 4 })),
    }, 'user');
    expect(mesa.items[0]!.claims.every((c) => c.who === 'other')).toBe(true);
    expect(mesa.items[0]!.claims.reduce((s, c) => s + c.fraction_bps, 0)).toBe(10000);
  });

  it('k > 4 con N conocido (costura «varios», N = 6): cinco personas, la última absorbe el resto', async () => {
    const { mock, mesa, leerReparto } = await cargar({ original_participants: 6 });
    localStorage.setItem('payme.app.mock.reparto.v1', 'varios');
    const r = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    await mock.mockRepartirPlato('RP-0001', {
      item_id: 'i-libre', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [0, 1, 2, 3, 4].map((ordinal) => ({ ordinal, fraction_denominator: 5 })),
    }, 'user');
    expect(mesa.items[0]!.claims.map((c) => c.fraction_bps)).toEqual([2000, 2000, 2000, 2000, 2000]);
  });

  it('N desconocido: bps legacy; ⅓ × 3 completa el plato (9999 → 10000)', async () => {
    const { mock, mesa, leerReparto } = await cargar({ original_participants: undefined });
    localStorage.setItem('payme.app.mock.reparto.v1', 'varios');
    const r = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    await mock.mockRepartirPlato('RP-0001', {
      item_id: 'i-libre', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [0, 1, 2].map((ordinal) => ({ ordinal, fraction_bps: 3333 })),
    }, 'user');
    expect(mesa.items[0]!.claims.reduce((s, c) => s + c.fraction_bps, 0)).toBe(10000);
  });

  it('🔴 el mismo cuerpo con la misma clave: el mismo acuse, sin escribir dos veces; otra intención con esa clave: conflicto', async () => {
    const { mock, mesa, r } = await leido();
    const cuerpo = {
      item_id: 'i-libre', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [{ ordinal: 1, fraction_denominator: 2 }, { ordinal: 0, fraction_denominator: 2 }],
    };
    await mock.mockRepartirPlato('RP-0001', cuerpo, 'user');
    const antes = JSON.stringify(mesa.items[0]!.claims);
    // El orden de portions es irrelevante para el dueño.
    expect(await mock.mockRepartirPlato('RP-0001', { ...cuerpo, portions: [...cuerpo.portions].reverse() }, 'user'))
      .toEqual({ item_id: 'i-libre', shared: true });
    expect(JSON.stringify(mesa.items[0]!.claims)).toBe(antes);
    expect(await error(mock.mockRepartirPlato('RP-0001', { ...cuerpo, item_id: 'i-pagado' }, 'user')))
      .toMatchObject({ status: 409, code: 'idempotency_key_conflict' });
  });

  it.each<[string, (rev: string) => unknown, number, string]>([
    ['revisión vieja', () => ({ item_id: 'i-libre', roster_revision: 'c'.repeat(64), idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }] }), 409, 'item_share_roster_changed'],
    ['ordinal fuera del padrón', (rev) => ({ item_id: 'i-libre', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 7, fraction_denominator: 2 }] }), 409, 'item_share_member_unavailable'],
    ['plato con una parte ajena', (rev) => ({ item_id: 'i-otro', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }] }), 409, 'item_share_already_selected'],
    ['plato pagado', (rev) => ({ item_id: 'i-pagado', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }] }), 409, 'item_share_already_selected'],
    ['plato que no existe', (rev) => ({ item_id: 'i-nada', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }] }), 404, 'item_not_found'],
    ['una sola porción', (rev) => ({ item_id: 'i-libre', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 1 }] }), 400, 'validation_error'],
    ['ordinales repetidos', (rev) => ({ item_id: 'i-libre', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 0, fraction_denominator: 2 }] }), 400, 'validation_error'],
    ['clave corta', (rev) => ({ item_id: 'i-libre', roster_revision: rev, idempotency_key: 'corta', portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }] }), 400, 'validation_error'],
    ['clave de más en el cuerpo', (rev) => ({ item_id: 'i-libre', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }], amount_cents: 1 }), 400, 'validation_error'],
    ['las dos formas en una porción', (rev) => ({ item_id: 'i-libre', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 2, fraction_bps: 5000 }, { ordinal: 1, fraction_denominator: 2 }] }), 400, 'validation_error'],
    ['denominador mayor que N', (rev) => ({ item_id: 'i-libre', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 5 }, { ordinal: 1, fraction_denominator: 5 }] }), 400, 'fraction_denominator_exceeds_original'],
    ['no completa el plato', (rev) => ({ item_id: 'i-libre', roster_revision: rev, idempotency_key: CLAVE, portions: [{ ordinal: 0, fraction_denominator: 4 }, { ordinal: 1, fraction_denominator: 4 }] }), 400, 'item_share_incomplete'],
  ])('%s: %s %s, sin escribir', async (_caso, cuerpo, status, code) => {
    const { mock, mesa, r } = await leido();
    const antes = JSON.stringify(mesa.items);
    expect(await error(mock.mockRepartirPlato('RP-0001', cuerpo(r.rosterRevision) as never, 'user'))).toMatchObject({ status, code });
    expect(JSON.stringify(mesa.items)).toBe(antes);
  });

  it('mesa cerrada: 409 mesa_not_active', async () => {
    const { mock, mesa, r } = await leido();
    mesa.status = 'expired';
    expect(await error(mock.mockRepartirPlato('RP-0001', {
      item_id: 'i-libre', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }],
    }, 'user'))).toMatchObject({ status: 409, code: 'mesa_not_active' });
  });

  it.each([
    ['bloqueo', 'item_share_member_unavailable'],
    ['corregido', 'item_share_recipient_corrected'],
  ])('🔴 costura «%s»: 409 %s con el único campo error, sin escribir', async (costura, code) => {
    const { mock, mesa, r } = await leido();
    localStorage.setItem('payme.app.mock.reparto.v1', costura);
    const antes = JSON.stringify(mesa.items);
    const e = await error(mock.mockRepartirPlato('RP-0001', {
      item_id: 'i-libre', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }],
    }, 'user'));
    expect(e).toEqual({ status: 409, code, extra: {} });
    expect(JSON.stringify(mesa.items)).toBe(antes);
  });

  it('🔴 cierre D450: si completa la mesa pide confirmación y NO escribe; con la confirmación, mismo cuerpo y misma clave, cierra', async () => {
    const { mock, mesa, leerReparto } = await cargar({
      items: [plato('i-ultimo', 'Postre'), plato('i-otro', 'Agua', [reclamo('other', 10000)])],
    });
    const r = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    const cuerpo = {
      item_id: 'i-ultimo', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }],
    };
    const e = await error(mock.mockRepartirPlato('RP-0001', cuerpo, 'user'));
    expect(e.status).toBe(409);
    expect(e.code).toBe('selection_closure_confirmation_required');
    const challenge = e.extra.closure_confirmation as { revision: string; would_close: boolean; division_mode: string; mesa_code: string };
    expect(challenge).toMatchObject({ would_close: true, division_mode: 'consumo', mesa_code: 'RP-0001' });
    expect(mesa.items[0]!.claims).toEqual([]);
    expect(mesa.status).toBe('open');

    const { decodeSelectionClosureRejection, selectionClosureConfirmation } = await import('../selectionClosure');
    const decodificado = decodeSelectionClosureRejection(e.code, e.status, e.extra, { mesaCode: 'RP-0001', mode: 'consumo' });
    expect(decodificado?.challenge).not.toBeNull();
    const acuse = await mock.mockRepartirPlato('RP-0001', cuerpo, 'user', selectionClosureConfirmation(decodificado!.challenge!));
    expect(acuse).toEqual({ item_id: 'i-ultimo', shared: true });
    expect(mesa.status).toBe('expired');
    expect(mesa.closure_reason).toBe('all_items_selected');
  });

  it('una confirmación con otra revisión no escribe: 409 selection_closure_state_changed', async () => {
    const { mock, mesa, leerReparto } = await cargar({
      items: [plato('i-ultimo', 'Postre'), plato('i-otro', 'Agua', [reclamo('other', 10000)])],
    });
    const r = leerReparto(await mock.mockGetReparto('RP-0001', 'user'))!;
    const e = await error(mock.mockRepartirPlato('RP-0001', {
      item_id: 'i-ultimo', roster_revision: r.rosterRevision, idempotency_key: CLAVE,
      portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }],
    }, 'user', { contract: 'payme.app.selection-closure/v1', revision: 'd'.repeat(64), confirmed: true }));
    expect(e).toMatchObject({ status: 409, code: 'selection_closure_state_changed' });
    expect(mesa.items[0]!.claims).toEqual([]);
  });
});
