import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CODIGOS_DE_ERROR_DEL_REPARTO,
  TOPE_DEL_PADRON,
  leerAcuseDeReparto,
  leerReparto,
} from './reparto';

/**
 * D1031 · C353 · P1 · los decodificadores del reparto por iniciales
 * (`contract-mirror/contract/mesa-reparto-v1.json`). Fallan CERRADO y nunca lanzan:
 * cualquier forma que el contrato no declare da `null`, y la pantalla vuelve a lo de hoy.
 */

const REV = 'a'.repeat(64);
const ITEM = '0b8f2a4e-6c1d-4e2a-9b7c-1d2e3f4a5b6c';

function valido(): Record<string, unknown> {
  return {
    roster_revision: REV,
    members: [
      { ordinal: 0, initials: 'AM', mine: false },
      { ordinal: 1, initials: 'LP', mine: true },
      { ordinal: 3, initials: '?', mine: false },
    ],
    assignments: [{ item_id: ITEM, assigned_by_initials: 'AM' }],
  };
}

const conMiembros = (members: unknown[]) => ({ ...valido(), members });

describe('C353 · leerReparto · la forma exacta del GET items/share', () => {
  it('acepta la forma del contrato, con saltos de ordinal, y devuelve sólo iniciales, ordinal y marca propia', () => {
    const r = leerReparto(valido());
    expect(r).toEqual({
      rosterRevision: REV,
      members: [
        { ordinal: 0, initials: 'AM', mine: false },
        { ordinal: 1, initials: 'LP', mine: true },
        { ordinal: 3, initials: '?', mine: false },
      ],
      assignments: [{ itemId: ITEM, assignedByInitials: 'AM' }],
    });
    expect(Object.isFrozen(r)).toBe(true);
    expect(Object.isFrozen(r!.members)).toBe(true);
    expect(Object.isFrozen(r!.members[0])).toBe(true);
    expect(Object.isFrozen(r!.assignments)).toBe(true);
  });

  it('sin asignaciones también es una lectura válida', () => {
    expect(leerReparto({ ...valido(), assignments: [] })?.assignments).toEqual([]);
  });

  it('el padrón completo: 50 personas, incluidos los ordinales posteriores al 11', () => {
    const cincuenta = Array.from({ length: TOPE_DEL_PADRON }, (_, i) => ({ ordinal: i, initials: 'AB', mine: i === 37 }));
    const r = leerReparto(conMiembros(cincuenta));
    expect(r?.members).toHaveLength(50);
    expect(r?.members[49]?.ordinal).toBe(49);
  });

  it.each<[string, unknown]>([
    ['no es un objeto', null],
    ['es un arreglo', [valido()]],
    ['un string', 'x'],
    ['clave de más en el sobre (name)', { ...valido(), name: 'Ana' }],
    ['clave de más en el sobre (amount_cents)', { ...valido(), amount_cents: 100 }],
    ['falta assignments', { roster_revision: REV, members: valido().members }],
    ['revisión en mayúsculas', { ...valido(), roster_revision: 'A'.repeat(64) }],
    ['revisión corta', { ...valido(), roster_revision: 'a'.repeat(63) }],
    ['revisión no string', { ...valido(), roster_revision: 7 }],
    ['miembro con user_id', conMiembros([{ ordinal: 0, initials: 'AM', mine: true, user_id: 'u1' }])],
    ['miembro con nombre', conMiembros([{ ordinal: 0, initials: 'AM', mine: true, name: 'Ana Mora' }])],
    ['miembro con amount_cents', conMiembros([{ ordinal: 0, initials: 'AM', mine: true, amount_cents: 5 }])],
    ['miembro sin mine', conMiembros([{ ordinal: 0, initials: 'AM' }])],
    ['ordinales repetidos', conMiembros([{ ordinal: 0, initials: 'AM', mine: true }, { ordinal: 0, initials: 'LP', mine: false }])],
    ['ordinales decrecientes', conMiembros([{ ordinal: 2, initials: 'AM', mine: true }, { ordinal: 1, initials: 'LP', mine: false }])],
    ['ordinal negativo', conMiembros([{ ordinal: -1, initials: 'AM', mine: true }])],
    ['ordinal no entero', conMiembros([{ ordinal: 0.5, initials: 'AM', mine: true }])],
    ['iniciales de tres letras', conMiembros([{ ordinal: 0, initials: 'AMR', mine: true }])],
    ['iniciales con número', conMiembros([{ ordinal: 0, initials: 'A1', mine: true }])],
    ['iniciales vacías', conMiembros([{ ordinal: 0, initials: '', mine: true }])],
    ['iniciales sin componer (no NFC)', conMiembros([{ ordinal: 0, initials: 'Á', mine: true }])],
    ['nadie es quien mira', conMiembros([{ ordinal: 0, initials: 'AM', mine: false }])],
    ['dos son quien mira', conMiembros([{ ordinal: 0, initials: 'AM', mine: true }, { ordinal: 1, initials: 'LP', mine: true }])],
    ['padrón vacío', conMiembros([])],
    ['más de 50 miembros', conMiembros(Array.from({ length: 51 }, (_, i) => ({ ordinal: i, initials: 'AB', mine: i === 0 })))],
    ['members no es arreglo', { ...valido(), members: {} }],
    ['item_id repetido en assignments', { ...valido(), assignments: [
      { item_id: ITEM, assigned_by_initials: 'AM' }, { item_id: ITEM, assigned_by_initials: 'LP' },
    ] }],
    ['asignación con monto', { ...valido(), assignments: [{ item_id: ITEM, assigned_by_initials: 'AM', amount_cents: 1 }] }],
    ['asignación con nombre de quien asignó', { ...valido(), assignments: [{ item_id: ITEM, assigned_by_initials: 'AM', assigned_by_name: 'Ana' }] }],
    ['asignación con iniciales inválidas', { ...valido(), assignments: [{ item_id: ITEM, assigned_by_initials: 'Ana' }] }],
    ['asignación con item_id vacío', { ...valido(), assignments: [{ item_id: '', assigned_by_initials: 'AM' }] }],
    ['asignación con item_id no string', { ...valido(), assignments: [{ item_id: 3, assigned_by_initials: 'AM' }] }],
    ['assignments no es arreglo', { ...valido(), assignments: null }],
  ])('devuelve null sin lanzar: %s', (_caso, raw) => {
    expect(() => leerReparto(raw)).not.toThrow();
    expect(leerReparto(raw)).toBeNull();
  });

  it('una clave heredada (prototipo) no cuenta como clave del contrato', () => {
    const sobre = Object.create({ roster_revision: REV }) as Record<string, unknown>;
    sobre.members = valido().members;
    sobre.assignments = [];
    expect(leerReparto(sobre)).toBeNull();
  });
});

describe('C353 · leerAcuseDeReparto · exactamente {item_id, shared: true}', () => {
  it('acepta el acuse del contrato', () => {
    expect(leerAcuseDeReparto({ item_id: ITEM, shared: true })).toEqual({ itemId: ITEM, shared: true });
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['shared false', { item_id: ITEM, shared: false }],
    ['shared como texto', { item_id: ITEM, shared: 'true' }],
    ['sin item_id', { shared: true }],
    ['item_id vacío', { item_id: '', shared: true }],
    ['clave de más', { item_id: ITEM, shared: true, claims: [] }],
    ['arreglo', [{ item_id: ITEM, shared: true }]],
  ])('no afirma «listo» sin acuse válido: %s', (_caso, raw) => {
    expect(() => leerAcuseDeReparto(raw)).not.toThrow();
    expect(leerAcuseDeReparto(raw)).toBeNull();
  });
});

describe('C353 · los códigos de error son los del contrato, sin inventar ninguno', () => {
  const contrato = JSON.parse(readFileSync(new URL('../../contract-mirror/contract/mesa-reparto-v1.json', import.meta.url), 'utf8')) as {
    read: { errors: Record<string, string[]> };
    write: { errors: Record<string, string[]> };
  };
  const delContrato = new Set([
    ...Object.values(contrato.read.errors).flat(),
    ...Object.values(contrato.write.errors).flat(),
  ]);

  it('cada constante es un código que el dueño declara, y todos los del dueño tienen su constante', () => {
    const propios = new Set(Object.values(CODIGOS_DE_ERROR_DEL_REPARTO));
    expect([...propios].sort()).toEqual([...delContrato].sort());
  });
});

it('rechaza una letra no NFC aunque siga siendo una sola letra Unicode', () => {
  const raw = { roster_revision: 'a'.repeat(64), members: [{ ordinal: 0, initials: 'K', mine: true }], assignments: [] };
  expect(leerReparto(raw)).toBeNull();
  expect(leerReparto({ ...raw, members: [{ ...raw.members[0], initials: 'K' }] })).not.toBeNull();
});
