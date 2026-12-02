/**
 * D1031 · D1066 · D1070 · D1071 · C353 · P1 · reglas puras del reparto de un plato por iniciales.
 * Sin pantalla: la usan `MesaScreen` (la lectura de §6.5) y, en la entrega siguiente, la hoja.
 * Contrato: `contract-mirror/contract/mesa-reparto-v1.json`. Ningún texto ni destino nombra un
 * bloqueo: el dueño no lo distingue de un miembro indisponible y la pantalla tampoco (D1070).
 */
import type { CuerpoDeReparto, MiembroDelReparto, PorcionDeReparto, RepartoLeido } from '../api/reparto';
import { CODIGOS_DE_ERROR_DEL_REPARTO as C } from '../api/reparto';
import { denominatorBps, originalParticipants, topePorcion } from '../api/mesaPresentation';
import type { MesaDetail, MesaItem } from '../api/types';
import { bpsLabel, bpsValido } from './mesaItemsView';
import { colorDeFicha } from './quienEligioView';

/** Cuántas personas comparten un plato como mínimo (contrato: `portions` 2..20). */
export const MINIMO_DE_PERSONAS = 2;
/** Con N desconocido sólo hay bps del dominio legacy de `items/lock`: ½, ⅓ y ¼. */
const TOPE_SIN_N = 4;

export type FaseDelReparto = 'inactivo' | 'cargando' | 'listo' | 'no_aplica' | 'error';

/** El estado de la lectura en la pantalla. Sólo en memoria: nunca en localStorage ni sessionStorage. */
export interface EstadoDelReparto {
  readonly estado: FaseDelReparto;
  readonly lectura: RepartoLeido | null;
  readonly cerrada?: boolean;
}

export const REPARTO_INACTIVO: EstadoDelReparto = Object.freeze({ estado: 'inactivo', lectura: null });

export interface ContextoDelReparto {
  readonly mesa: Pick<MesaDetail, 'division_mode' | 'guarantee_mode' | 'status' | 'my_role' | 'original_participants'>;
  /** `CORTE.pagosCortados`: con el riel monetario encendido el dueño responde `item_share_not_applicable`. */
  readonly pagosCortados: boolean;
  readonly isGuest: boolean;
  /** La mesa de ejemplo de la guía no ofrece repartir. */
  readonly ejemplo: boolean;
  readonly invitacionPendiente: boolean;
}

/** §6.3.1 menos la lectura: cuándo vale la pena leer el padrón. Cualquier duda, no. */
export function repartoAplicaSinLectura(ctx: ContextoDelReparto, cerrada = false): boolean {
  const { mesa } = ctx;
  return mesa.division_mode === 'consumo'
    && mesa.guarantee_mode === false
    && ctx.pagosCortados
    && (cerrada ? mesa.status === 'expired' || mesa.status === 'completed' : mesa.status === 'open' || mesa.status === 'partially_paid')
    && !ctx.isGuest
    && !ctx.ejemplo
    && !ctx.invitacionPendiente
    && (mesa.my_role === 'opener' || mesa.my_role === 'participant');
}

/** §6.3.1: la entrada al reparto existe sólo con todo lo anterior y una lectura buena con alguien con quien repartir. */
export function repartoAplica(ctx: ContextoDelReparto, reparto: EstadoDelReparto): boolean {
  const original = originalParticipants(ctx.mesa.original_participants);
  return repartoAplicaSinLectura(ctx)
    && reparto.estado === 'listo'
    && reparto.lectura !== null
    && reparto.lectura.members.length >= MINIMO_DE_PERSONAS
    && (original === null || original >= MINIMO_DE_PERSONAS);
}

/**
 * §6.3.2: el plato es de quien mira o está libre. Nadie más tiene una parte (`remaining + mío = 10000`) y
 * nada mío está pagado. Quien asigna no puede deshacer después: sólo cada destinatario suelta lo suyo.
 */
export function platoRepartible(item: Pick<MesaItem, 'remaining_bps' | 'my_bps' | 'status' | 'my_paid_bps'>): boolean {
  if (!bpsValido(item.remaining_bps) || !bpsValido(item.my_bps)) return false;
  if (item.status === 'paid') return false;
  if (item.my_paid_bps !== undefined && item.my_paid_bps !== 0) return false;
  return item.remaining_bps + item.my_bps === 10000;
}

/** §6.3.3: `min(N, 20)` con N conocido (el mismo `topePorcion` de la tira), 4 con N desconocido; nunca menos de 2. */
export function topeDePersonas(original: number | null): number {
  const n = originalParticipants(original);
  return Math.max(MINIMO_DE_PERSONAS, n === null ? TOPE_SIN_N : topePorcion(n));
}

/**
 * §6.3.4: el cuerpo del POST, partes iguales. Con N conocido, el denominador k; con N desconocido, los bps
 * `floor(10000/k)` (el dueño absorbe el resto en la última porción). Nunca mezcla las dos formas y nunca trae
 * `closure_confirmation`: la confirmación de cierre es un gesto aparte que reenvía este mismo cuerpo con la
 * misma clave. `null` si algo no cumple el contrato (no se manda nada).
 */
export function cuerpoDeReparto(p: {
  readonly itemId: string;
  readonly revision: string;
  readonly ordinales: readonly number[];
  readonly original: number | null;
  readonly clave: string;
}): CuerpoDeReparto | null {
  const k = p.ordinales.length;
  const original = originalParticipants(p.original);
  if (!p.itemId || !/^[0-9a-f]{64}$/.test(p.revision)) return null;
  if (p.clave.length < 8 || p.clave.length > 100) return null;
  if (original === 1) return null;
  if (k < MINIMO_DE_PERSONAS || k > topeDePersonas(original)) return null;
  if (p.ordinales.some((o) => !Number.isSafeInteger(o) || o < 0)) return null;
  if (new Set(p.ordinales).size !== k) return null;
  const ordenados = [...p.ordinales].sort((a, b) => a - b);
  const portions: PorcionDeReparto[] = ordenados.map((ordinal) => Object.freeze(original === null
    ? { ordinal, fraction_bps: denominatorBps(k) }
    : { ordinal, fraction_denominator: k }));
  return Object.freeze({
    item_id: p.itemId,
    roster_revision: p.revision,
    idempotency_key: p.clave,
    portions: Object.freeze(portions),
  });
}

/** §6.3.5: la parte de cada quien como fracción, sólo de 2 a 4. Desde 5 el texto lo decide Mati (Q7): `null`. */
export function textoDeLaParte(k: number): string | null {
  return Number.isSafeInteger(k) && k >= MINIMO_DE_PERSONAS && k <= TOPE_SIN_N ? bpsLabel(denominatorBps(k)) : null;
}

export interface PersonaDeLaHoja extends MiembroDelReparto {
  /** El mismo color que la tarjeta «Se sumaron N de M», para que cada quien sea reconocible. */
  readonly color: string;
}

/** §6.3.6: el orden del padrón (ordinal ascendente) y su color. Sin tope: la hoja lista a todos. */
export function ordenDeLaHoja(members: readonly MiembroDelReparto[]): readonly PersonaDeLaHoja[] {
  return [...members]
    .sort((a, b) => a.ordinal - b.ordinal)
    .map((m) => Object.freeze({ ordinal: m.ordinal, initials: m.initials, mine: m.mine, color: colorDeFicha(m.ordinal) }));
}

export type DestinoDelError =
  | 'miembro_no_disponible'
  | 'padron_cambio'
  | 'corregido'
  | 'ya_tomado'
  | 'mesa_no_activa'
  | 'redondeo'
  | 'no_aplica'
  | 'invitacion_pendiente'
  | 'recargar'
  | 'cierre_requerido'
  | 'cierre_cambio'
  | 'sin_respuesta'
  | 'generico';

const DESTINOS_409: Readonly<Record<string, DestinoDelError>> = Object.freeze({
  [C.miembroNoDisponible]: 'miembro_no_disponible',
  [C.padronCambio]: 'padron_cambio',
  [C.destinatarioCorrigio]: 'corregido',
  [C.yaElegido]: 'ya_tomado',
  [C.fraccionNoDisponible]: 'ya_tomado',
  [C.mesaNoActiva]: 'mesa_no_activa',
  [C.redondeoNoDisponible]: 'redondeo',
  [C.noAplica]: 'no_aplica',
  [C.cierreRequerido]: 'cierre_requerido',
  [C.cierreCambio]: 'cierre_cambio',
});

/**
 * §6.3.7 y §7.4: la tabla única de código a destino del POST. Sin respuesta (red, 5xx, 429 en text/html) se
 * reintenta con el mismo cuerpo y la misma clave; lo que no está en la tabla cae a «genérico» y recarga.
 */
export function mapaDeErrores(codigo: string, status: number | null): DestinoDelError {
  if (status === null || status === 429 || status >= 500) return 'sin_respuesta';
  if (status === 409) return DESTINOS_409[codigo] ?? 'generico';
  if (status === 404) return codigo === C.mesaNoEncontrada || codigo === C.platoNoEncontrado ? 'recargar' : 'no_aplica';
  if (status === 403 && codigo === C.invitacionNoAceptada) return 'invitacion_pendiente';
  return 'generico';
}

/** §6.5: una lectura fallida. 404 o 409 `item_share_not_applicable`: no se vuelve a pedir en esa mesa. Lo demás, error. */
export function estadoTrasFallaDeLectura(codigo: string, status: number | null): 'no_aplica' | 'error' {
  if (status === 404) return 'no_aplica';
  if (status === 409 && codigo === C.noAplica) return 'no_aplica';
  return 'error';
}

/**
 * §6.5 (b): la clave de «lo mío sin pagar» (`id:my_bps`, ordenada). Una asignación nueva cambia la clave y
 * dispara una relectura en el siguiente sondeo; tres sondeos sin cambios no piden nada.
 */
export function claveDeAsignaciones(items: readonly Pick<MesaItem, 'id' | 'my_bps' | 'my_paid_bps'>[]): string {
  const mios = items
    .filter((i) => bpsValido(i.my_bps) && i.my_bps > 0 && (i.my_paid_bps === undefined || i.my_paid_bps === 0))
    .map((i) => [i.id, i.my_bps] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify(mios);
}
