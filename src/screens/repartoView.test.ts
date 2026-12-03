import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RepartoLeido } from '../api/reparto';
import type { ItemStatus } from '../api/types';
import { PALETA_DE_FICHAS } from './quienEligioView';
import {
  claveDeAsignaciones,
  cuerpoDeReparto,
  estadoTrasFallaDeLectura,
  mapaDeErrores,
  ordenDeLaHoja,
  platoRepartible,
  repartoAplica,
  repartoAplicaSinLectura,
  textoDeLaParte,
  topeDePersonas,
  type ContextoDelReparto,
  type EstadoDelReparto,
} from './repartoView';

/** D1031 · C353 · P1 · las reglas puras del reparto por iniciales (sin pantalla). */

const REV = 'b'.repeat(64);
const lectura = (n: number): RepartoLeido => ({
  rosterRevision: REV,
  members: Array.from({ length: n }, (_, i) => ({ ordinal: i, initials: 'AB', mine: i === 0 })),
  assignments: [],
});
const LISTO: EstadoDelReparto = { estado: 'listo', lectura: lectura(3) };

function ctx(cambios: Partial<ContextoDelReparto> = {}, mesa: Partial<ContextoDelReparto['mesa']> = {}): ContextoDelReparto {
  return {
    mesa: {
      division_mode: 'consumo', guarantee_mode: false, status: 'open', my_role: 'participant', original_participants: 4,
      ...mesa,
    },
    pagosCortados: true,
    isGuest: false,
    ejemplo: false,
    invitacionPendiente: false,
    ...cambios,
  };
}

describe('C353 · criterio 5 · repartoAplica: la entrada sólo existe si se cumplen TODAS', () => {
  it('control positivo: el caso feliz, titular o participante, abierta o parcialmente pagada', () => {
    expect(repartoAplicaSinLectura(ctx())).toBe(true);
    expect(repartoAplica(ctx(), LISTO)).toBe(true);
    expect(repartoAplica(ctx({}, { my_role: 'opener' }), LISTO)).toBe(true);
    expect(repartoAplica(ctx({}, { status: 'partially_paid' }), LISTO)).toBe(true);
    expect(repartoAplica(ctx({}, { original_participants: null }), LISTO)).toBe(true);
  });

  it.each<[string, ContextoDelReparto]>([
    ['partes iguales', ctx({}, { division_mode: 'igual' })],
    ['con garantía', ctx({}, { guarantee_mode: true })],
    ['garantía no declarada', ctx({}, { guarantee_mode: undefined })],
    ['pagos encendidos (fuera del corte)', ctx({ pagosCortados: false })],
    ['mesa cerrada', ctx({}, { status: 'expired' })],
    ['mesa pagada', ctx({}, { status: 'fully_paid' })],
    ['invitado por link', ctx({ isGuest: true })],
    ['invitación pendiente', ctx({ invitacionPendiente: true })],
    ['la guía (mesa de ejemplo)', ctx({ ejemplo: true })],
    ['rol de invitado', ctx({}, { my_role: 'guest' })],
    ['sin rol', ctx({}, { my_role: null })],
  ])('ausente: %s', (_caso, c) => {
    expect(repartoAplicaSinLectura(c)).toBe(false);
    expect(repartoAplica(c, LISTO)).toBe(false);
  });

  it.each<[string, EstadoDelReparto]>([
    ['sin leer todavía', { estado: 'inactivo', lectura: null }],
    ['leyendo', { estado: 'cargando', lectura: null }],
    ['la lectura falló', { estado: 'error', lectura: null }],
    ['la ruta no aplica', { estado: 'no_aplica', lectura: null }],
    ['«listo» sin lectura', { estado: 'listo', lectura: null }],
    ['padrón de una persona', { estado: 'listo', lectura: lectura(1) }],
    ['«error» aunque haya quedado una lectura', { estado: 'error', lectura: lectura(3) }],
    ['«cargando» aunque haya una lectura', { estado: 'cargando', lectura: lectura(3) }],
    ['«no aplica» aunque haya una lectura', { estado: 'no_aplica', lectura: lectura(3) }],
  ])('ausente aunque el contexto sirva: %s', (_caso, estado) => {
    expect(repartoAplica(ctx(), estado)).toBe(false);
  });

  it('ausente con N = 1 (una sola persona en la mesa)', () => {
    expect(repartoAplica(ctx({}, { original_participants: 1 }), LISTO)).toBe(false);
  });
});

describe('C353 · criterio 5 · platoRepartible: el plato es de quien mira o está libre', () => {
  const plato = (p: Partial<{ remaining_bps: number; my_bps: number; status: ItemStatus; my_paid_bps: unknown }>) => ({
    remaining_bps: 10000, my_bps: 0, status: 'available' as ItemStatus, ...p,
  });

  it('control positivo: libre, mío entero y mío en parte con el resto libre', () => {
    expect(platoRepartible(plato({}))).toBe(true);
    expect(platoRepartible(plato({ remaining_bps: 0, my_bps: 10000, status: 'locked' }))).toBe(true);
    expect(platoRepartible(plato({ remaining_bps: 5000, my_bps: 5000, status: 'locked', my_paid_bps: 0 }))).toBe(true);
  });

  it.each([
    ['pagado', plato({ remaining_bps: 0, my_bps: 0, status: 'paid' })],
    ['con una parte de otra persona', plato({ remaining_bps: 5000, my_bps: 0, status: 'locked' })],
    ['con una parte mía y otra ajena', plato({ remaining_bps: 0, my_bps: 5000, status: 'locked' })],
    ['con una parte mía ya pagada', plato({ remaining_bps: 5000, my_bps: 5000, my_paid_bps: 5000 })],
    ['restante fuera de dominio', plato({ remaining_bps: 10001 })],
    ['restante no entero', plato({ remaining_bps: 5000.5, my_bps: 4999.5 })],
  ])('no repartible: %s', (_caso, item) => {
    expect(platoRepartible(item)).toBe(false);
  });
});

describe('C353 · topeDePersonas', () => {
  it('min(N, 20) con N conocido; 4 con N desconocido; nunca menos de 2', () => {
    expect(topeDePersonas(3)).toBe(3);
    expect(topeDePersonas(20)).toBe(20);
    expect(topeDePersonas(50)).toBe(20);
    expect(topeDePersonas(null)).toBe(4);
    expect(topeDePersonas(1)).toBe(2);
  });
});

describe('C353 · criterio 9 · cuerpoDeReparto', () => {
  const base = { itemId: 'item-1', revision: REV, clave: 'clave-0001' };

  it('con N = 1 rechaza incluso una selección de dos ordinales distintos', () => {
    expect(cuerpoDeReparto({ ...base, ordinales: [0, 1], original: 1 })).toBeNull();
  });

  it('con N conocido: {ordinal, fraction_denominator: k}, ordinales ordenados y sin closure_confirmation', () => {
    const c = cuerpoDeReparto({ ...base, ordinales: [5, 0, 2], original: 6 });
    expect(c).toEqual({
      item_id: 'item-1', roster_revision: REV, idempotency_key: 'clave-0001',
      portions: [{ ordinal: 0, fraction_denominator: 3 }, { ordinal: 2, fraction_denominator: 3 }, { ordinal: 5, fraction_denominator: 3 }],
    });
    expect(Object.keys(c!)).not.toContain('closure_confirmation');
  });

  it('con N desconocido: {ordinal, fraction_bps: floor(10000/k)}, nunca denominador', () => {
    expect(cuerpoDeReparto({ ...base, ordinales: [1, 0], original: null })?.portions)
      .toEqual([{ ordinal: 0, fraction_bps: 5000 }, { ordinal: 1, fraction_bps: 5000 }]);
    expect(cuerpoDeReparto({ ...base, ordinales: [0, 1, 2], original: null })?.portions.map((p) => ('fraction_bps' in p ? p.fraction_bps : null)))
      .toEqual([3333, 3333, 3333]);
    const cuatro = cuerpoDeReparto({ ...base, ordinales: [0, 1, 2, 3], original: null });
    expect(cuatro?.portions.every((p) => 'fraction_bps' in p && p.fraction_bps === 2500 && !('fraction_denominator' in p))).toBe(true);
  });

  it('20 personas con N = 20: denominador 20 para cada una', () => {
    const c = cuerpoDeReparto({ ...base, ordinales: Array.from({ length: 20 }, (_, i) => i), original: 20 });
    expect(c?.portions).toHaveLength(20);
    expect(c?.portions.every((p) => 'fraction_denominator' in p && p.fraction_denominator === 20)).toBe(true);
  });

  it.each([
    ['menos de 2', { ordinales: [0], original: 4 }],
    ['ordinales repetidos', { ordinales: [0, 0], original: 4 }],
    ['más que el tope con N conocido', { ordinales: [0, 1, 2, 3], original: 3 }],
    ['más que el tope con N desconocido (5 > 4)', { ordinales: [0, 1, 2, 3, 4], original: null }],
    ['ordinal negativo', { ordinales: [-1, 0], original: 4 }],
    ['ordinal no entero', { ordinales: [0, 1.5], original: 4 }],
  ])('null: %s', (_caso, p) => {
    expect(cuerpoDeReparto({ ...base, ...p })).toBeNull();
  });

  it.each([
    ['clave corta', { clave: 'corta12' }],
    ['clave larga', { clave: 'x'.repeat(101) }],
    ['revisión inválida', { revision: 'B'.repeat(64) }],
    ['plato vacío', { itemId: '' }],
  ])('null: %s', (_caso, p) => {
    expect(cuerpoDeReparto({ ...base, ordinales: [0, 1], original: 4, ...p })).toBeNull();
  });

  it('la clave de 8 y la de 100 caracteres sí entran', () => {
    expect(cuerpoDeReparto({ ...base, clave: '12345678', ordinales: [0, 1], original: 4 })).not.toBeNull();
    expect(cuerpoDeReparto({ ...base, clave: 'y'.repeat(100), ordinales: [0, 1], original: 4 })).not.toBeNull();
  });
});

describe('C353 · textoDeLaParte · sólo fracciones, jamás un importe', () => {
  it('½, ⅓ y ¼ para 2 a 4; null desde 5 (el texto lo decide Mati, Q7)', () => {
    expect([2, 3, 4].map(textoDeLaParte)).toEqual(['½', '⅓', '¼']);
    expect(textoDeLaParte(5)).toBeNull();
    expect(textoDeLaParte(20)).toBeNull();
    expect(textoDeLaParte(1)).toBeNull();
  });
});

describe('C353 · ordenDeLaHoja · el orden y el color del padrón', () => {
  it('ordena por ordinal y usa el mismo color que la tarjeta de la mesa', () => {
    const hoja = ordenDeLaHoja([
      { ordinal: 9, initials: 'LP', mine: false },
      { ordinal: 0, initials: 'AM', mine: true },
    ]);
    expect(hoja.map((h) => h.ordinal)).toEqual([0, 9]);
    expect(hoja[1]!.color).toBe(PALETA_DE_FICHAS[9 % PALETA_DE_FICHAS.length]);
    expect(hoja[0]!.mine).toBe(true);
  });

  it('no recorta: las 50 personas, también las posteriores a la 12', () => {
    const cincuenta = Array.from({ length: 50 }, (_, i) => ({ ordinal: i, initials: 'AB', mine: i === 0 }));
    expect(ordenDeLaHoja(cincuenta)).toHaveLength(50);
  });
});

describe('C353 · mapaDeErrores · una tabla única de código a destino', () => {
  it.each<[string, number | null, string]>([
    ['item_share_member_unavailable', 409, 'miembro_no_disponible'],
    ['item_share_roster_changed', 409, 'padron_cambio'],
    ['item_share_recipient_corrected', 409, 'corregido'],
    ['item_share_already_selected', 409, 'ya_tomado'],
    ['fraction_not_available', 409, 'ya_tomado'],
    ['codigo_desconocido', 404, 'no_aplica'],
    ['mesa_not_active', 409, 'mesa_no_activa'],
    ['item_share_rounding_unavailable', 409, 'redondeo'],
    ['item_share_not_applicable', 409, 'no_aplica'],
    ['not_found', 404, 'no_aplica'],
    ['invitation_not_accepted', 403, 'invitacion_pendiente'],
    ['mesa_not_found', 404, 'recargar'],
    ['item_not_found', 404, 'recargar'],
    ['selection_closure_confirmation_required', 409, 'cierre_requerido'],
    ['selection_closure_state_changed', 409, 'cierre_cambio'],
    ['validation_error', 400, 'generico'],
    ['item_share_incomplete', 400, 'generico'],
    ['fraction_not_allowed_for_original_participants', 400, 'generico'],
    ['fraction_denominator_exceeds_original', 400, 'generico'],
    ['original_participants_unknown', 409, 'generico'],
    ['idempotency_key_conflict', 409, 'generico'],
    ['session_expired', 401, 'generico'],
    ['legal_acceptance_required', 428, 'generico'],
    ['user_suspended', 403, 'generico'],
    ['unknown', null, 'sin_respuesta'],
    ['internal_error', 500, 'sin_respuesta'],
    ['http_error', 503, 'sin_respuesta'],
    ['http_error', 429, 'sin_respuesta'],
    ['algo_nuevo', 409, 'generico'],
    ['item_share_member_unavailable', 400, 'generico'],
  ])('%s con %s → %s', (codigo, status, destino) => {
    expect(mapaDeErrores(codigo, status)).toBe(destino);
  });

  it('el bloqueo (D1070) y el miembro indisponible son el MISMO destino: no hay forma de distinguirlos', () => {
    expect(mapaDeErrores('item_share_member_unavailable', 409)).toBe('miembro_no_disponible');
    // Fuera de los comentarios, el módulo no nombra un bloqueo: ni un destino, ni una clave, ni un texto.
    const fuente = readFileSync(new URL('./repartoView.ts', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(fuente).toContain('miembro_no_disponible');
    expect(fuente).not.toMatch(/bloque|block/i);
  });
});

describe('C353 · §6.5 · estadoTrasFallaDeLectura', () => {
  it('404 y 409 item_share_not_applicable: no aplica (no se vuelve a pedir); lo demás: error (fail-closed)', () => {
    expect(estadoTrasFallaDeLectura('item_share_not_applicable', 409)).toBe('no_aplica');
    expect(estadoTrasFallaDeLectura('mesa_not_found', 404)).toBe('no_aplica');
    expect(estadoTrasFallaDeLectura('not_found', 404)).toBe('no_aplica');
    expect(estadoTrasFallaDeLectura('unknown', null)).toBe('error');
    expect(estadoTrasFallaDeLectura('internal_error', 500)).toBe('error');
    expect(estadoTrasFallaDeLectura('http_error', 429)).toBe('error');
    expect(estadoTrasFallaDeLectura('invitation_not_accepted', 403)).toBe('error');
    expect(estadoTrasFallaDeLectura('otro_409', 409)).toBe('error');
  });
});

describe('C353 · criterio 4 · claveDeAsignaciones: cuándo se vuelve a leer', () => {
  const it1 = { id: 'a', my_bps: 5000, my_paid_bps: 0 };
  const it2 = { id: 'b', my_bps: 10000 };
  const libre = { id: 'c', my_bps: 0 };
  const pagado = { id: 'd', my_bps: 10000, my_paid_bps: 10000 };

  it('sólo los platos con una parte mía sin pagar, ordenados: el orden de llegada no cambia la clave', () => {
    expect(claveDeAsignaciones([it2, libre, it1, pagado])).toBe(claveDeAsignaciones([pagado, it1, libre, it2]));
    expect(claveDeAsignaciones([libre, pagado])).toBe(claveDeAsignaciones([]));
  });

  it('cambia cuando aparece un plato con my_bps > 0 nuevo o cambia mi parte; no cambia con un sondeo igual', () => {
    const antes = claveDeAsignaciones([it1, libre]);
    expect(claveDeAsignaciones([{ ...it1 }, { ...libre }])).toBe(antes);
    expect(claveDeAsignaciones([it1, { ...libre, my_bps: 3333 }])).not.toBe(antes);
    expect(claveDeAsignaciones([{ ...it1, my_bps: 10000 }, libre])).not.toBe(antes);
  });

  it('con un id que contiene el separador no colisiona con dos ids', () => {
    expect(claveDeAsignaciones([{ id: 'a:1', my_bps: 2 }])).not.toBe(claveDeAsignaciones([{ id: 'a', my_bps: 1 }, { id: '2', my_bps: 0 }]));
  });
});
