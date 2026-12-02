import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * D1031 · C353 · P1 · la fachada REAL del reparto: `GET` y `POST /api/mesas/:code/items/share` con sesión
 * (un invitado por link no reparte), el cuerpo tal cual lo arma `cuerpoDeReparto` y el acuse decodificado.
 * Valores cortos en la sesión a propósito: la auditoría de secretos marca cualquier `*_token` largo.
 */
class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const storage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });

const { saveSession } = await import('./storage');
const { api, IS_MOCK } = await import('./index');

const REV = 'e'.repeat(64);
const ITEM = '0b8f2a4e-6c1d-4e2a-9b7c-1d2e3f4a5b6c';

interface Pedido { url: string; method: string; body: unknown }

function responder(status: number, cuerpo: unknown): Pedido[] {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    pedidos.push({ url: String(input), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
  }));
  return pedidos;
}

beforeEach(() => {
  expect(IS_MOCK).toBe(false);
  saveSession({
    access_token: 'a',
    refresh_token: 'r',
    family_id: 'family-rep',
    principal_id: 'user-rep',
    user: { id: 'user-rep', payme_id: 'payme_mx_rep', email: 'rep@example.com', first_name: 'Re', last_name: 'Pa' },
  });
});

afterEach(() => {
  storage.values.clear();
  vi.unstubAllGlobals();
});

describe('C353 · api.getReparto', () => {
  it('🔴 GET /mesas/:code/items/share y devuelve la lectura decodificada', async () => {
    const pedidos = responder(200, {
      roster_revision: REV,
      members: [{ ordinal: 0, initials: 'AM', mine: false }, { ordinal: 1, initials: 'RP', mine: true }],
      assignments: [{ item_id: ITEM, assigned_by_initials: 'AM' }],
    });
    const r = await api.getReparto('PA-1234');
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]!.method).toBe('GET');
    expect(new URL(pedidos[0]!.url, 'https://payme.test').pathname).toMatch(/\/mesas\/PA-1234\/items\/share$/);
    expect(r).toEqual({
      rosterRevision: REV,
      members: [{ ordinal: 0, initials: 'AM', mine: false }, { ordinal: 1, initials: 'RP', mine: true }],
      assignments: [{ itemId: ITEM, assignedByInitials: 'AM' }],
    });
  });

  it('🔴 una forma fuera del contrato (un nombre de más) se rechaza: reparto_response_malformed', async () => {
    responder(200, { roster_revision: REV, members: [{ ordinal: 0, initials: 'RP', mine: true, name: 'Re Pa' }], assignments: [] });
    await expect(api.getReparto('PA-1234')).rejects.toThrow('reparto_response_malformed');
  });

  it('un 409 llega como error con su código y su status, sin decodificar nada', async () => {
    responder(409, { error: 'item_share_not_applicable' });
    await expect(api.getReparto('PA-1234')).rejects.toMatchObject({ status: 409, message: 'item_share_not_applicable' });
  });
});

describe('C353 · api.repartirPlato', () => {
  const cuerpo = {
    item_id: ITEM,
    roster_revision: REV,
    idempotency_key: 'clave-0001',
    portions: [{ ordinal: 0, fraction_denominator: 2 }, { ordinal: 1, fraction_denominator: 2 }],
  } as const;

  it('🔴 POST con el cuerpo exacto, sin closure_confirmation en el primer envío, y el acuse decodificado', async () => {
    const pedidos = responder(200, { item_id: ITEM, shared: true });
    expect(await api.repartirPlato('PA-1234', cuerpo)).toEqual({ itemId: ITEM, shared: true });
    expect(pedidos[0]!.method).toBe('POST');
    expect(new URL(pedidos[0]!.url, 'https://payme.test').pathname).toMatch(/\/mesas\/PA-1234\/items\/share$/);
    expect(pedidos[0]!.body).toEqual(cuerpo);
    expect(Object.keys(pedidos[0]!.body as object)).not.toContain('closure_confirmation');
  });

  it('🔴 con la confirmación de cierre: el MISMO cuerpo y la MISMA clave, más closure_confirmation', async () => {
    const pedidos = responder(200, { item_id: ITEM, shared: true });
    const confirmacion = { contract: 'payme.app.selection-closure/v1' as const, revision: 'f'.repeat(64), confirmed: true as const };
    await api.repartirPlato('PA-1234', cuerpo);
    await api.repartirPlato('PA-1234', cuerpo, confirmacion);
    expect(pedidos[1]!.body).toEqual({ ...cuerpo, closure_confirmation: confirmacion });
    const { closure_confirmation: _, ...sinConfirmacion } = pedidos[1]!.body as Record<string, unknown>;
    expect(sinConfirmacion).toEqual(pedidos[0]!.body);
  });

  it('🔴 sin acuse válido no hay «listo»: shared false o el acuse de otro plato → reparto_response_malformed', async () => {
    responder(200, { item_id: ITEM, shared: false });
    await expect(api.repartirPlato('PA-1234', cuerpo)).rejects.toThrow('reparto_response_malformed');
    responder(200, { item_id: 'otro-plato', shared: true });
    await expect(api.repartirPlato('PA-1234', cuerpo)).rejects.toThrow('reparto_response_malformed');
  });

  it('el 409 neutro (D1070) llega con su código, sin campos de más', async () => {
    responder(409, { error: 'item_share_member_unavailable' });
    await expect(api.repartirPlato('PA-1234', cuerpo)).rejects.toMatchObject({ status: 409, message: 'item_share_member_unavailable' });
  });
});
