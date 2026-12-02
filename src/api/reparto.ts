/**
 * D1031 · D1066 · D1070 · D1071 · C353 · repartir un plato entre personas de la mesa, por sus iniciales.
 * Contrato del dueño: `contract-mirror/contract/mesa-reparto-v1.json` (`payme.app.mesa_reparto/v1`,
 * App Backend 2.220.0 en adelante). AF espeja y no inventa.
 *
 *   · `GET  /api/mesas/:code/items/share` → `{roster_revision, members, assignments}`.
 *   · `POST /api/mesas/:code/items/share` → `{item_id, shared: true}`.
 *
 * Los decodificadores fallan CERRADO y nunca lanzan, como `miembros.ts`: devuelven `null` ante cualquier
 * forma que el contrato no declare, y la pantalla vuelve a lo de hoy. Aceptan exactamente las claves del
 * contrato y ninguna más, así que un cambio futuro del dueño no puede colar un nombre, un monto ni un
 * identificador sin pasar por acá (D628: dentro de la mesa sólo iniciales, nunca nombre ni montos por persona).
 */

/** Tope de la mesa (D375): el padrón del reparto no se recorta a 12 como `mesa.members`. */
export const TOPE_DEL_PADRON = 50;

/** Los códigos de error que el contrato declara para el GET y el POST, sin agregar ninguno. */
export const CODIGOS_DE_ERROR_DEL_REPARTO = Object.freeze({
  validacion: 'validation_error',
  incompleto: 'item_share_incomplete',
  fraccionNoPermitida: 'fraction_not_allowed_for_original_participants',
  denominadorExcede: 'fraction_denominator_exceeds_original',
  invitacionNoAceptada: 'invitation_not_accepted',
  mesaNoEncontrada: 'mesa_not_found',
  platoNoEncontrado: 'item_not_found',
  mesaNoActiva: 'mesa_not_active',
  noAplica: 'item_share_not_applicable',
  padronCambio: 'item_share_roster_changed',
  miembroNoDisponible: 'item_share_member_unavailable',
  yaElegido: 'item_share_already_selected',
  destinatarioCorrigio: 'item_share_recipient_corrected',
  fraccionNoDisponible: 'fraction_not_available',
  redondeoNoDisponible: 'item_share_rounding_unavailable',
  cierreRequerido: 'selection_closure_confirmation_required',
  cierreCambio: 'selection_closure_state_changed',
  originalDesconocido: 'original_participants_unknown',
  claveEnConflicto: 'idempotency_key_conflict',
} as const);

/** Una persona del padrón. `ordinal` no es un id: puede correrse si alguien sale (por eso la revisión). */
export interface MiembroDelReparto {
  readonly ordinal: number;
  readonly initials: string;
  readonly mine: boolean;
}

/** Una porción vigente que otra cuenta le asignó a quien mira. Sólo las iniciales de quien asignó. */
export interface AsignacionRecibida {
  readonly itemId: string;
  readonly assignedByInitials: string;
}

export interface RepartoLeido {
  readonly rosterRevision: string;
  readonly members: readonly MiembroDelReparto[];
  readonly assignments: readonly AsignacionRecibida[];
}

/** Una porción del cuerpo: con N conocido, el denominador; con N desconocido, los bps (dominio de `items/lock`). */
export type PorcionDeReparto =
  | { readonly ordinal: number; readonly fraction_denominator: number }
  | { readonly ordinal: number; readonly fraction_bps: number };

/** El cuerpo del POST sin `closure_confirmation`: se reenvía idéntico, con la misma clave, en el reintento. */
export interface CuerpoDeReparto {
  readonly item_id: string;
  readonly roster_revision: string;
  readonly idempotency_key: string;
  readonly portions: readonly PorcionDeReparto[];
}

export interface AcuseDeReparto {
  readonly itemId: string;
  readonly shared: true;
}

function registro(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : null;
}

/** Exactamente esas claves PROPIAS y enumerables, ninguna más. */
function clavesExactas(r: Record<string, unknown>, claves: readonly string[]): boolean {
  const propias = Object.keys(r);
  return propias.length === claves.length && claves.every((k) => Object.prototype.hasOwnProperty.call(r, k));
}

/**
 * La misma regla que `miembros.ts`: «?», o de 1 a 2 letras Unicode ya en NFC. Se duplica a propósito para no
 * tocar ese módulo; si una cambia, la prueba de esta tabla y la de `miembros.test.ts` lo dicen.
 */
function inicialesValidas(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  if (v === '?') return true;
  return v.normalize('NFC') === v && /^\p{L}{1,2}$/u.test(v);
}

function textoNoVacio(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

function leerMiembro(v: unknown): MiembroDelReparto | null {
  const r = registro(v);
  if (!r || !clavesExactas(r, ['ordinal', 'initials', 'mine'])) return null;
  const { ordinal, initials, mine } = r;
  if (typeof ordinal !== 'number' || !Number.isSafeInteger(ordinal) || ordinal < 0) return null;
  if (!inicialesValidas(initials) || typeof mine !== 'boolean') return null;
  return Object.freeze({ ordinal, initials, mine });
}

function leerAsignacion(v: unknown): AsignacionRecibida | null {
  const r = registro(v);
  if (!r || !clavesExactas(r, ['item_id', 'assigned_by_initials'])) return null;
  if (!textoNoVacio(r.item_id) || !inicialesValidas(r.assigned_by_initials)) return null;
  return Object.freeze({ itemId: r.item_id, assignedByInitials: r.assigned_by_initials });
}

/** `GET items/share`. `null` = no se puede afirmar nada (ni el padrón ni quién asignó). */
export function leerReparto(raw: unknown): RepartoLeido | null {
  const r = registro(raw);
  if (!r || !clavesExactas(r, ['roster_revision', 'members', 'assignments'])) return null;
  if (typeof r.roster_revision !== 'string' || !/^[0-9a-f]{64}$/.test(r.roster_revision)) return null;
  if (!Array.isArray(r.members) || r.members.length < 1 || r.members.length > TOPE_DEL_PADRON) return null;
  if (!Array.isArray(r.assignments)) return null;

  const members: MiembroDelReparto[] = [];
  for (const x of r.members) {
    const m = leerMiembro(x);
    if (!m) return null;
    const anterior = members[members.length - 1];
    if (anterior && m.ordinal <= anterior.ordinal) return null;
    members.push(m);
  }
  // Quien mira siempre está en el padrón: ni cero ni dos marcas propias.
  if (members.filter((m) => m.mine).length !== 1) return null;

  const assignments: AsignacionRecibida[] = [];
  const vistos = new Set<string>();
  for (const x of r.assignments) {
    const a = leerAsignacion(x);
    if (!a || vistos.has(a.itemId)) return null;
    vistos.add(a.itemId);
    assignments.push(a);
  }

  return Object.freeze({
    rosterRevision: r.roster_revision,
    members: Object.freeze(members),
    assignments: Object.freeze(assignments),
  });
}

/** `POST items/share`: exactamente `{item_id, shared: true}`. Sin acuse válido no se dice «listo». */
export function leerAcuseDeReparto(raw: unknown): AcuseDeReparto | null {
  const r = registro(raw);
  if (!r || !clavesExactas(r, ['item_id', 'shared'])) return null;
  if (!textoNoVacio(r.item_id) || r.shared !== true) return null;
  return Object.freeze({ itemId: r.item_id, shared: true as const });
}
