import { micros } from '../screens/viajes/tipoDeCambio';
import { separarRecorte, type CajaDelTicket } from './recortePorConsumo';
import { useSyncExternalStore } from 'react';
import { extractApiError } from './errors';
import { decodeFotoDelTicket, versionDeLaNegociacion, type FotoDelTicket, type NegociacionDeFoto } from './fotoDelTicket';

/**
 * AF-VIAJES · decisión 242 de Mati, D240 punto 17, Roadmap n338 · App Backend
 * 2.171.0, contrato `contract-mirror/contract/viajes-v1.json`.
 *
 * Los gastos compartidos de un viaje. **PayMe no mueve dinero acá:** el dueño
 * calcula quién le debe a quién y cada uno transfiere desde su banco y lo
 * marca. El front espeja: **no calcula balances ni transferencias**, los
 * muestra tal como llegan. Todo importe, en centavos enteros.
 *
 * Sin la capacidad (`features.viajes` ausente, mal formada o con `enabled` en
 * `false`) la app queda exactamente como antes: ni la pestaña ni las rutas. Es
 * la única puerta: las pantallas la leen, y la fachada la vuelve a mirar antes
 * de pedir (`assertViajesHabilitado`).
 */

// Sólo los dos campos de datos. La referencia bibliográfica de CLDR queda en el espejo.
export const paises = Object.values(import.meta.glob<Readonly<Record<string, string>>>(
  '/contract-mirror/contract/viajes-monedas-v1.json', { eager: true, import: 'paises' },
))[0]!;
export const monedasAdmitidas = Object.values(import.meta.glob<readonly string[]>(
  '/contract-mirror/contract/viajes-monedas-v1.json', { eager: true, import: 'monedas' },
))[0]!;

export function esMoneda(valor: unknown): valor is string {
  return typeof valor === 'string' && monedasAdmitidas.includes(valor);
}

export interface SaldoDelViaje {
  readonly moneda: string;
  readonly gasto_del_grupo_cents: number;
  readonly mi_balance_cents: number | null;
}

interface MonedasDelViaje {
  readonly destino_pais: string | null;
  readonly moneda: string;
  readonly monedas: readonly SaldoDelViaje[];
}

export const CONTRATO_VIAJES = 'payme.app.viajes/v1';

export const ESTADOS_VIAJE = ['abierto', 'esperando_pagos', 'cerrado'] as const;
export type EstadoViaje = (typeof ESTADOS_VIAJE)[number];

export const FORMAS_TICKET = ['consumo', 'iguales', 'total'] as const;
export type FormaTicket = (typeof FORMAS_TICKET)[number];

export const TIPOS_LUGAR = ['restaurante', 'bar', 'cafe', 'super', 'otro'] as const;
export type TipoLugar = (typeof TIPOS_LUGAR)[number];

/** D245 · de dónde salió un ticket del viaje (con `viaje_version=2`). */
export const ORIGENES_TICKET = ['escaneo', 'manual'] as const;
export type OrigenTicket = (typeof ORIGENES_TICKET)[number];

export const ESTADOS_TRANSFERENCIA = ['pendiente', 'marcada', 'pagada', 'anulada_por_baja'] as const;
export type EstadoTransferencia = (typeof ESTADOS_TRANSFERENCIA)[number];

export const ACCIONES_TRANSFERENCIA = ['pague', 'deshacer', 'recibi', 'no-llego'] as const;
export type AccionTransferencia = (typeof ACCIONES_TRANSFERENCIA)[number];

/** Los límites del dueño (`limites` del contrato). */
export const MAX_MIEMBROS_VIAJE = 20;
export const MAX_RENGLONES_TICKET = 100;
/** D244 · el tope del dueño para un gasto a mano (`gasto_manual.monto_maximo_cents`). */
export const MAX_GASTO_MANUAL_CENTS = 100_000_000;
export const MAX_DESCRIPCION_GASTO = 120;

/**
 * D255 · App Backend 2.174.0 · la paleta fija del color del viaje (`colores`
 * del contrato): todos con contraste ≥ 4.5:1 contra texto blanco. Se guarda la
 * clave; la app pinta con el hex. `null` es el color de la app.
 */
export const COLORES_VIAJE = {
  azul: '#1D4ED8',
  verde: '#15803D',
  violeta: '#6D28D9',
  rojo: '#B91C1C',
  naranja: '#C2410C',
  turquesa: '#0F766E',
} as const;
export type ColorViaje = keyof typeof COLORES_VIAJE;
export const CLAVES_COLOR_VIAJE = Object.keys(COLORES_VIAJE) as ColorViaje[];

// ─── La capacidad ─────────────────────────────────────────────────────────

function plainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function clavesExactas(value: Record<string, unknown>, esperadas: readonly string[]): boolean {
  const claves = Object.keys(value).sort();
  const quiero = [...esperadas].sort();
  return claves.length === quiero.length && claves.every((c, i) => c === quiero[i]);
}

/**
 * `features.viajes` → `{ supported, enabled }`, claves EXACTAS. Encendida sólo
 * con los dos en `true`; cualquier otra forma la apaga: puede ser otra semántica.
 */
export function decodeCapacidadViajes(config: unknown): boolean {
  if (!plainObject(config) || !plainObject(config.features)) return false;
  const raw = config.features.viajes;
  return plainObject(raw) && clavesExactas(raw, ['supported', 'enabled'])
    && raw.supported === true && raw.enabled === true;
}

/**
 * Sin request propia: lo alimenta `api.getConfig`, como `ocultar` y `username`.
 *
 * `pendiente` hasta la primera config: una ruta de Viajes no se monta ni se
 * redirige mientras no se sabe (entrar directo a `/viaje/…` no puede expulsar a
 * Inicio por llegar antes que la config). `apagada` cubre ausente, mal formada
 * y `enabled: false`.
 */
export type EstadoCapacidadViajes = 'pendiente' | 'encendida' | 'apagada';
let capacidad: EstadoCapacidadViajes = 'pendiente';
const oyentes = new Set<() => void>();

export function aplicarConfigViajes(config: unknown): boolean {
  const siguiente: EstadoCapacidadViajes = decodeCapacidadViajes(config) ? 'encendida' : 'apagada';
  if (siguiente !== capacidad) {
    capacidad = siguiente;
    for (const oyente of [...oyentes]) oyente();
  }
  return capacidad === 'encendida';
}

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => { oyentes.delete(oyente); };
}

const instantanea = (): EstadoCapacidadViajes => capacidad;

export function useCapacidadViajes(): EstadoCapacidadViajes {
  return useSyncExternalStore(suscribir, instantanea, instantanea);
}

export function useViajesHabilitado(): boolean {
  return useCapacidadViajes() === 'encendida';
}

export function viajesHabilitado(): boolean {
  return capacidad === 'encendida';
}

/** La segunda capa: con la capacidad apagada (o sin saber), la fachada no pide nada. */
export function assertViajesHabilitado(): void {
  if (capacidad !== 'encendida') throw new Error('viajes_not_available');
}

export function reiniciarViajesParaTests(): void {
  capacidad = 'pendiente';
  for (const oyente of [...oyentes]) oyente();
}

// ─── Las formas (claves exactas del contrato) ─────────────────────────────

export interface PersonaViaje {
  readonly first_name: string | null;
  readonly last_name: string | null;
  /** El @ sin «@». `null` sin @, con la función apagada o con la cuenta eliminada. */
  readonly username: string | null;
  readonly eliminada: boolean;
}

export const DIAS_DE_ANTICIPACION = [7, 15, 30, 60, 90] as const;

function anticipacionValida(valor: unknown): valor is number {
  return DIAS_DE_ANTICIPACION.some((dias) => dias === valor);
}

export interface ViajeEnLista extends MonedasDelViaje {
  readonly dias_antes_en_inicio: number;
  readonly id: string;
  readonly nombre: string;
  readonly fecha_desde: string | null;
  readonly fecha_hasta: string | null;
  readonly estado: EstadoViaje;
  readonly personas: number;
  /** Mientras no está cerrado (positivo = te deben). */
  readonly mi_balance_cents: number | null;
  /** Sólo esperando pagos. */
  readonly transferencias_pendientes: number | null;
  /** Sólo cerrado. */
  readonly consumiste_cents: number | null;
  readonly terminado_en: string | null;
  /** D255 · `viaje_version=3`: una clave de la paleta, o `null` (el color de la app). */
  readonly color: ColorViaje | null;
  /** D255 · `viaje_version=3`: la foto sale por `GET /api/viajes/:id/foto`. */
  readonly has_photo: boolean;
  /** D279 · `viaje_version=8` (App Backend 2.180.0): la hora de cierre, «HH:MM» (23:59 si no se eligió). */
  readonly hora_cierre: string;
}

export interface ListaDeViajes {
  readonly viajes: readonly ViajeEnLista[];
  readonly counts: { readonly abiertos: number; readonly cerrados: number };
}

export interface InvitacionAViaje {
  readonly viaje_id: string;
  readonly nombre: string;
  readonly fecha_desde: string | null;
  readonly fecha_hasta: string | null;
  readonly personas: number;
  readonly invitado_en: string | null;
  readonly invitado_por: PersonaViaje | null;
}

export interface MiembroViaje extends PersonaViaje {
  readonly puedo_quitar?: boolean;
  readonly monedas: readonly { moneda: string; balance_cents: number | null; pagado_cents: number | null }[];
  readonly id: string;
  readonly es_yo: boolean;
  /** `null` para los demás cuando el viaje está cerrado (D240-17). */
  readonly balance_cents: number | null;
  readonly falta_elegir: number;
  /** D245 · hay foto (la regla n164 del dueño: un menor nunca). Se pide aparte. */
  readonly has_avatar: boolean;
  /** D245 · «Lo que pagó»: lo que cargó de su bolsillo. `null` donde el balance es `null`. */
  readonly pagado_cents: number | null;
}

export interface InvitadoViaje extends PersonaViaje {
  readonly id: string;
}

export interface TicketEnViaje {
  readonly moneda: string;
  readonly id: string;
  readonly lugar: string | null;
  readonly tipo_lugar: TipoLugar;
  readonly fecha_ticket: string | null;
  readonly hora_ticket: string | null;
  readonly cargado_en: string | null;
  readonly forma: FormaTicket;
  /** Id de miembro. */
  readonly pagado_por: string | null;
  readonly pagaste_tu: boolean;
  readonly te_toca_cents: number;
  readonly falta_que_elija: number;
  readonly sin_repartir_cents: number;
  /** D245 · el total del ticket (o del gasto a mano). */
  readonly monto_cents: number;
  readonly origen: OrigenTicket;
  /**
   * D256 · `viaje_version=4` (App Backend 2.175.0): si quien mira puede eliminarlo. Con el viaje abierto, quien lo cargó
   * o quien lo pagó (Mati: «Quien lo cargó o quien pagó»). Es a quien se le muestra «Eliminar».
   */
  readonly puede_eliminar: boolean;
  /** D263 · `viaje_version=5` (App Backend 2.177.0): quiénes pagaron y cuánto. Con uno solo, uno con el total. */
  readonly pagadores: readonly PagadorDelTicket[];
  /** D276 · `viaje_version=6` (App Backend 2.179.0): quiénes estuvieron (ids de miembro, en el orden de los miembros). */
  readonly presentes: readonly string[];
  /** D276 · un gasto personal: sólo yo estuve y lo pagué yo. Sólo puede ser mío (el de otro no aparece). */
  readonly personal: boolean;
  /**
   * D278-2 · D284 · `viaje_version=9` (App Backend 2.181.0): lo que el recibo trae aparte de los renglones. Un ticket viejo,
   * uno de un cliente anterior o un gasto a mano, en 0.
   */
  readonly servicio_cents: number;
  readonly descuentos_cents: number;
  readonly iva_aparte_cents: number;
  /** El total impreso: `monto_cents` (los renglones) + servicio + IVA aparte − descuentos. Lo que se paga y se reparte. */
  readonly total_cents: number;
  /**
   * D481 · la foto del ticket (`ticket_image: { thumb, full }`), sólo si el GET del viaje negoció
   * `ticket_image_version=1` (la capacidad encendida). Sin negociar no existe; rara, `null`: la fila lleva el ícono.
   */
  readonly ticket_image?: FotoDelTicket | null;
}

/**
 * D263 · un pagador de un ticket, en el orden en que se cargaron. `pagado_por` es el primero. `miembro_id` es `null`
 * si su cuenta ya no está (como `pagado_por`). Los montos suman el total del ticket.
 */
export interface PagadorDelTicket {
  readonly miembro_id: string | null;
  readonly monto_cents: number;
}

export interface SinRepartir {
  readonly moneda: string;
  readonly ticket_id: string;
  readonly lugar: string | null;
  readonly fecha_ticket: string | null;
  readonly monto_cents: number;
  /** Ids de miembro. */
  readonly faltan: readonly string[];
}

export interface TransferenciaViaje {
  readonly id: string;
  /** Ids de miembro. */
  readonly de: string | null;
  readonly a: string | null;
  readonly monto_cents: number;
  readonly estado: EstadoTransferencia;
  readonly mia: 'debo' | 'me_deben' | null;
}

/** D290 · `viaje_version=11` · el resumen del pizarrón de notas en el detalle (el pizarrón vive en `viajesNotas.ts`). */
export interface ResumenDeNotas {
  readonly escribieron: number;
  readonly total: number;
  /** Otro autor creó o editó algo después de mi última visita: el punto naranja de la fila. Abrir el pizarrón lo apaga. */
  readonly nuevo: boolean;
}

export interface DetalleViaje extends MonedasDelViaje {
  /** Sólo la lectura v16. La escritura v15 no informa el permiso. */
  readonly itinerario?: { total: number } | null;
  readonly tipos_de_cambio?: readonly TipoAplicado[];
  readonly dias_antes_en_inicio?: number;
  readonly id: string;
  readonly nombre: string;
  readonly fecha_desde: string | null;
  readonly fecha_hasta: string | null;
  readonly estado: EstadoViaje;
  readonly creado_en: string | null;
  readonly mi_miembro_id: string;
  readonly miembros: readonly MiembroViaje[];
  readonly invitados: readonly InvitadoViaje[];
  readonly mi_balance_cents: number;
  readonly gasto_del_grupo_cents: number;
  /** El más reciente primero. */
  readonly tickets: readonly TicketEnViaje[];
  readonly sin_repartir: readonly SinRepartir[];
  readonly transferencias: readonly TransferenciaViaje[];
  readonly transferencias_pendientes: number;
  /** D255 · `viaje_version=3`. */
  readonly color: ColorViaje | null;
  readonly has_photo: boolean;
  /** D279 · `viaje_version=8` (App Backend 2.180.0): la hora de cierre, «HH:MM» (23:59 si no se eligió). */
  readonly hora_cierre: string;
  /** D279 · `viaje_version=8`: soy quien creó el viaje y está abierto. Es también quien elige la hora de cierre. */
  readonly puedo_cerrar: boolean;
  /**
   * D279 · `viaje_version=8`: el instante en que se cierra solo, o `null` si no se cierra solo (sin fecha hasta,
   * creado después, vencido antes de la publicación o ya no abierto).
   */
  readonly se_cierra_en: string | null;
  /** D290 · `viaje_version=11` (App Backend 2.183.0): «{escribieron} de {total} escribieron» y el punto de «nuevo». */
  readonly notas: ResumenDeNotas;
}

export interface ItemDelTicket {
  readonly ticket_crop?: CajaDelTicket;
  readonly id: string;
  readonly name: string;
  readonly price_cents: number;
  readonly quantity: number;
  readonly line_cents: number;
  /** Agregado por plato: nunca qué eligió otro. */
  readonly remaining_bps: number;
  readonly my_bps: number;
  readonly my_amount_cents: number;
}

export interface PersonaDelTicket {
  readonly miembro_id: string | null;
  readonly ya_eligio: boolean;
  readonly presente: boolean;
}

export interface TicketDelViaje {
  readonly moneda: string;
  readonly id: string;
  readonly lugar: string | null;
  readonly tipo_lugar: TipoLugar;
  readonly fecha_ticket: string | null;
  readonly hora_ticket: string | null;
  readonly cargado_en: string | null;
  readonly forma: FormaTicket;
  readonly monto_cents: number;
  readonly pagado_por: string | null;
  readonly pagaste_tu: boolean;
  readonly items: readonly ItemDelTicket[];
  readonly personas: readonly PersonaDelTicket[];
  readonly te_toca_cents: number;
  readonly sin_repartir_cents: number;
  readonly puedo_elegir: boolean;
  readonly puedo_marcar_presentes: boolean;
  /** D263 · `viaje_version=5`: también en el detalle de un ticket. */
  readonly pagadores: readonly PagadorDelTicket[];
  /** D276 · `viaje_version=6`: un gasto personal (todo de su dueño, sin elegir). Los presentes están en `personas`. */
  readonly personal: boolean;
  /** D278-2 · D284 · `viaje_version=9`: como en el ticket del detalle del viaje. */
  readonly servicio_cents: number;
  readonly descuentos_cents: number;
  readonly iva_aparte_cents: number;
  readonly total_cents: number;
  /** D278-2 · `viaje_version=9`: lo tuyo de los renglones, sin tu parte del ajuste. `te_toca_cents` es tu parte del total. */
  readonly te_toca_platos_cents: number;
  /**
   * D278-3 · `viaje_version=10`: lo cargaste o lo pagaste, y el viaje está abierto (un personal, sólo su dueño lo ve).
   * Es la misma condición que `puedo_marcar_presentes` desde la 6.
   */
  readonly puedo_corregir: boolean;
  /**
   * D464 · D466 · la foto del ticket, sólo en `GET …/tickets/:tid` y sólo si se
   * negoció `ticket_image_version=1` (la capacidad encendida). Sin negociar, o
   * con un dueño que no la publica, `null`.
   */
  readonly ticket_image?: FotoDelTicket | null;
}

/** Quién cargó (y pagó) un ticket que ya estaba en el viaje (diseño 1k). */
export interface YaCargado extends PersonaViaje {
  readonly por: string | null;
  readonly en: string | null;
}

export interface Duplicado extends YaCargado {
  readonly ticket_id: string;
}

export interface TicketCargado {
  readonly ticket: TicketDelViaje;
  /** `null` si se cargó ahora (o es el reintento del mismo pedido). */
  readonly ya_cargado: YaCargado | null;
}

export type TipoEnviado = { readonly moneda: string; readonly tasa: string };
type Referencia = TipoEnviado & { readonly fuente: 'bce'; readonly fecha: string };
export type TipoSugerido = Referencia | { readonly moneda: string; readonly tasa: null; readonly fecha: null; readonly fuente: null };
export type TipoAplicado = (Referencia & { readonly editado: false })
  | (TipoEnviado & { readonly fuente: 'manual'; readonly fecha: null; readonly editado: true });
export interface HojaDeCierre {
  readonly tipos_de_cambio: readonly TipoSugerido[];
  readonly vista_previa: VistaPreviaCierre | null;
}

export interface VistaPreviaCierre {
  readonly todos_eligieron: boolean;
  readonly tickets: number;
  readonly asignaciones: ReadonlyArray<{
    readonly ticket_id: string;
    readonly lugar: string | null;
    readonly fecha_ticket: string | null;
    readonly miembro_id: string | null;
    readonly monto_cents: number;
  }>;
  readonly balances: ReadonlyArray<{ readonly miembro_id: string; readonly balance_cents: number }>;
  readonly transferencias: ReadonlyArray<{ readonly de: string | null; readonly a: string | null; readonly monto_cents: number }>;
}

export interface MarcaDeTransferencia {
  readonly transferencia: TransferenciaViaje;
  readonly viaje_estado: EstadoViaje;
  readonly transferencias_pendientes: number;
}

export interface ResumenDeViaje {
  readonly viaje_id: string;
  readonly nombre: string;
  readonly fecha_desde: string | null;
  readonly fecha_hasta: string | null;
  readonly personas: number;
  readonly consumiste_cents: number;
  readonly pagaste_en_tickets_cents: number;
  readonly te_transfirieron_cents: number;
  readonly transferiste_cents: number;
  readonly por_tipo_de_lugar: ReadonlyArray<{ readonly tipo_lugar: TipoLugar; readonly monto_cents: number }>;
  readonly lugares: ReadonlyArray<{
    readonly moneda: string;
    readonly ticket_id: string;
    readonly lugar: string | null;
    readonly tipo_lugar: TipoLugar;
    readonly fecha_ticket: string | null;
    readonly forma: FormaTicket;
    readonly pagaste_tu: boolean;
    readonly mi_monto_cents: number;
    readonly asignado_al_cierre_cents: number;
    readonly items: ReadonlyArray<{ readonly ticket_crop?: CajaDelTicket; readonly name: string; readonly fraction_bps: number; readonly amount_cents: number }>;
  }>;
}

// ─── Los pedidos ──────────────────────────────────────────────────────────

/** Un amigo va por su id; cualquier otro, por el @ que mostró la búsqueda. */
export type MiembroPedido = { readonly user_id: string } | { readonly username: string };

export interface CrearViajePedido {
  readonly moneda?: string;
  readonly destino_pais?: string | null;
  readonly nombre: string;
  readonly fecha_desde: string | null;
  readonly fecha_hasta: string | null;
  readonly miembros: readonly MiembroPedido[];
  readonly idempotency_key: string;
  /** D279 · «HH:MM»; sin él, 23:59. La pantalla lo manda sólo con fecha hasta. */
  readonly hora_cierre?: string;
}

export interface ItemPedido {
  readonly name: string;
  /** Unitario. */
  readonly price_cents: number;
  readonly quantity: number;
}

export interface CargarTicketPedido {
  readonly moneda?: string;
  readonly ocr_receipt: string;
  readonly idempotency_key: string;
  readonly forma: FormaTicket;
  readonly tipo_lugar: TipoLugar;
  readonly lugar: string | null;
  readonly fecha_ticket: string | null;
  readonly hora_ticket: string | null;
  readonly items: readonly ItemPedido[];
  /** D255-6 · un id de miembro activo, sólo si pagó OTRO; sin él, quien carga. */
  readonly pagado_por?: string;
  /** D263 · o varios (nunca junto a `pagado_por`). */
  readonly pagadores?: readonly PagadorPedido[];
  /**
   * D276 · quiénes estuvieron (1..20 ids de miembro activo, sin repetir; quien carga puede no estar). La fachada lo
   * manda SIEMPRE: va lo que se ve en la pantalla (plan OK del Bibliotecario, 2026-10-11).
   */
  readonly presentes?: readonly string[];
}

/**
 * D263 · un pagador pedido: de 1 a 20, sin repetir, todos con monto o ninguno. Sin montos, el dueño reparte en partes
 * iguales (el centavo de más a los primeros); con montos, tienen que sumar el total.
 */
export interface PagadorPedido {
  readonly miembro_id: string;
  readonly monto_cents?: number;
}

/** D244 · `POST /api/viajes/:id/gastos`: quien lo carga pagó; se reparte en partes iguales entre `presentes`. */
export interface GastoManualPedido {
  readonly moneda?: string;
  readonly descripcion: string;
  readonly monto_cents: number;
  /** Ids de miembro (1..20, sin repetir). */
  readonly presentes: readonly string[];
  readonly idempotency_key: string;
  /** D255-6 · un id de miembro activo, sólo si pagó OTRO; sin él, quien carga. */
  readonly pagado_por?: string;
  /** D263 · o varios (nunca junto a `pagado_por`). */
  readonly pagadores?: readonly PagadorPedido[];
}

/**
 * D278-3 · D282-2 · `PATCH /api/viajes/:id/tickets/:tid` (App Backend 2.182.0): corregir un ticket ya cargado. Todo
 * opcional, al menos un campo, y sólo los de su tipo: una clave del otro da 400. `pagadores`, con las reglas de la carga
 * y sobre el total nuevo: obligatorio si cambia el total y hay dos o más pagadores.
 */
export interface RenglonCorregido {
  /** Uno que existe; sin id, uno nuevo. Uno que existe y no viene, se saca. */
  readonly id?: string;
  readonly name: string;
  readonly price_cents: number;
  readonly quantity: number;
}

export interface CorreccionDeEscaneado {
  readonly moneda?: string;
  readonly lugar?: string | null;
  readonly tipo_lugar?: TipoLugar;
  readonly fecha_ticket?: string | null;
  /** Requiere una fecha: la nueva o la guardada. */
  readonly hora_ticket?: string | null;
  /** La lista COMPLETA de 1 a 100 renglones. */
  readonly items?: readonly RenglonCorregido[];
  readonly servicio_cents?: number;
  readonly descuentos_cents?: number;
  readonly iva_aparte_cents?: number;
  readonly pagadores?: readonly PagadorPedido[];
}

export interface CorreccionDeGasto {
  readonly moneda?: string;
  readonly descripcion?: string;
  readonly monto_cents?: number;
  readonly pagadores?: readonly PagadorPedido[];
}

export type CorreccionDeTicket = CorreccionDeEscaneado | CorreccionDeGasto;

/** D255 · `PATCH /api/viajes/:id`: al menos uno; `null` borra una fecha o el color. */
export interface EditarViajePedido {
  readonly moneda?: string;
  readonly destino_pais?: string | null;
  readonly nombre?: string;
  readonly fecha_desde?: string | null;
  readonly fecha_hasta?: string | null;
  readonly color?: ColorViaje | null;
  /** D279 · «HH:MM», sólo quien creó el viaje (403 `viaje_not_creator` a los demás). No admite null. */
  readonly hora_cierre?: string;
}

/** D255 · `PUT /api/viajes/:id/foto` → `{ foto }`. */
export interface FotoDeViaje {
  readonly revision: string;
  readonly width: number;
  readonly height: number;
  readonly updated_at: string;
}

export interface SeleccionPedido {
  readonly items: ReadonlyArray<{ readonly item_id: string; readonly fraction_bps: number }>;
  readonly listo: boolean;
}

// ─── Decodificadores ──────────────────────────────────────────────────────

export class ViajesResponseError extends Error {
  constructor(endpoint: string) {
    super(`viajes_response_invalid:${endpoint}`);
    this.name = 'ViajesResponseError';
  }
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const entero = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const noNegativo = (v: unknown): v is number => entero(v) && v >= 0;
const texto = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const textoONull = (v: unknown): v is string | null => v === null || texto(v);
const fechaONull = (v: unknown): v is string | null => v === null || (typeof v === 'string' && FECHA.test(v));
const horaONull = (v: unknown): v is string | null => v === null || (typeof v === 'string' && HORA.test(v));
const esHora = (v: unknown): v is string => typeof v === 'string' && HORA.test(v);

/** D278-2 · D284 · la 9: los ajustes son enteros ≥ 0 y `total_cents` es la identidad del contrato, positiva. */
function ajustesValidos(t: Record<string, unknown>): boolean {
  return noNegativo(t.servicio_cents) && noNegativo(t.descuentos_cents) && noNegativo(t.iva_aparte_cents)
    && noNegativo(t.total_cents) && (t.total_cents as number) > 0
    && t.total_cents === (t.monto_cents as number) + (t.servicio_cents as number) + (t.iva_aparte_cents as number)
      - (t.descuentos_cents as number);
}
const instanteONull = (v: unknown): v is string | null => v === null || (typeof v === 'string' && !Number.isNaN(Date.parse(v)));
const enteroONull = (v: unknown): v is number | null => v === null || entero(v);
const noNegativoONull = (v: unknown): v is number | null => v === null || noNegativo(v);
const de = <T extends string>(lista: readonly T[]) => (v: unknown): v is T => typeof v === 'string' && (lista as readonly string[]).includes(v);
const esEstado = de(ESTADOS_VIAJE);
const esForma = de(FORMAS_TICKET);
const esTipo = de(TIPOS_LUGAR);
const esEstadoTr = de(ESTADOS_TRANSFERENCIA);
const esColor = de(CLAVES_COLOR_VIAJE);
const colorONull = (v: unknown): v is ColorViaje | null => v === null || esColor(v);

/** El cuerpo de una respuesta: objeto con `contract` exacto y las claves dadas. */
function cuerpo(raw: unknown, claves: readonly string[], endpoint: string): Record<string, unknown> {
  if (!plainObject(raw) || !clavesExactas(raw, ['contract', ...claves]) || raw.contract !== CONTRATO_VIAJES) {
    throw new ViajesResponseError(endpoint);
  }
  return raw;
}

function objeto(raw: unknown, claves: readonly string[], endpoint: string): Record<string, unknown> {
  if (!plainObject(raw) || !clavesExactas(raw, claves)) throw new ViajesResponseError(endpoint);
  return raw;
}

function lista<T>(raw: unknown, endpoint: string, uno: (x: unknown) => T, max = 1000): T[] {
  if (!Array.isArray(raw) || raw.length > max) throw new ViajesResponseError(endpoint);
  return raw.map(uno);
}

function exigir(ok: boolean, endpoint: string): void {
  if (!ok) throw new ViajesResponseError(endpoint);
}

const CLAVES_PERSONA = ['first_name', 'last_name', 'username', 'eliminada'] as const;

/**
 * El nombre y el apellido llegan tal como están en la cuenta (`persona()` del
 * dueño): una cuenta sin apellido lo tiene vacío. Vacío y `null` se leen igual,
 * «sin dato»; cualquier otro tipo rompe la respuesta.
 */
const nombreONull = (v: unknown): v is string | null => v === null || typeof v === 'string';
const vacioANull = (v: string | null): string | null => (v && v.trim() ? v : null);

/** D290 · también la usa el pizarrón de notas (`viajesNotas.ts`): un apartado lleva la persona como el detalle. */
export function persona(o: Record<string, unknown>, endpoint: string): PersonaViaje {
  exigir(nombreONull(o.first_name) && nombreONull(o.last_name) && textoONull(o.username)
    && typeof o.eliminada === 'boolean', endpoint);
  return {
    first_name: vacioANull(o.first_name as string | null),
    last_name: vacioANull(o.last_name as string | null),
    // Una cuenta eliminada nunca muestra un @ (contrato `persona`).
    username: o.eliminada ? null : o.username as string | null,
    eliminada: o.eliminada as boolean,
  };
}

const clavesMoneda = ['destino_pais', 'moneda', 'monedas'];

function monedasDelViaje(o: Record<string, unknown>, e: string, ocultar: boolean): MonedasDelViaje {
  exigir(esMoneda(o.moneda) && (o.destino_pais === null ||
    (texto(o.destino_pais) && Object.hasOwn(paises, o.destino_pais))), e);
  const monedas = lista(o.monedas, e, (raw) => {
    const fila = objeto(raw, ['moneda', 'gasto_del_grupo_cents', 'mi_balance_cents'], e);
    exigir(esMoneda(fila.moneda) && noNegativo(fila.gasto_del_grupo_cents)
      && (ocultar ? fila.mi_balance_cents === null : entero(fila.mi_balance_cents)), e);
    return fila as unknown as SaldoDelViaje;
  }, monedasAdmitidas.length);
  exigir(monedas.every(({ moneda }, i) => i === 0 || (moneda !== 'MXN'
    && (monedas[i - 1]!.moneda === 'MXN' || monedas[i - 1]!.moneda < moneda))), e);
  return { moneda: o.moneda as string, destino_pais: o.destino_pais as string | null, monedas };
}

function viajeEnLista(raw: unknown): ViajeEnLista {
  const e = 'viajes.lista';
  const o = objeto(raw, ['id', 'nombre', 'fecha_desde', 'fecha_hasta', 'estado', 'personas', 'mi_balance_cents',
    'transferencias_pendientes', 'consumiste_cents', 'terminado_en', 'color', 'has_photo', 'hora_cierre', 'dias_antes_en_inicio', ...clavesMoneda], e);
  exigir(anticipacionValida(o.dias_antes_en_inicio), e);
  exigir(texto(o.id) && texto(o.nombre) && fechaONull(o.fecha_desde) && fechaONull(o.fecha_hasta)
    && esEstado(o.estado) && noNegativo(o.personas) && enteroONull(o.mi_balance_cents)
    && noNegativoONull(o.transferencias_pendientes) && noNegativoONull(o.consumiste_cents)
    && instanteONull(o.terminado_en) && colorONull(o.color) && typeof o.has_photo === 'boolean'
    && esHora(o.hora_cierre), e);
  // Lo que no aplica a su estado llega en null (nota del contrato).
  const cerrado = o.estado === 'cerrado';
  exigir(cerrado === (o.mi_balance_cents === null) && cerrado === (o.consumiste_cents !== null)
    && (o.estado === 'esperando_pagos') === (o.transferencias_pendientes !== null), e);
  return { ...o as unknown as ViajeEnLista, ...monedasDelViaje(o, e, cerrado) };
}

/**
 * `GET /api/viajes?estado=…&viaje_version=15` → `{ contract, viajes, counts }`; cada viaje con `color` y `has_photo` (D255)
 * y `hora_cierre` (D279).
 */
export function decodeListaDeViajes(raw: unknown, estado: 'abiertos' | 'cerrados'): ListaDeViajes {
  const e = 'viajes.lista';
  const b = cuerpo(raw, ['viajes', 'counts'], e);
  const counts = objeto(b.counts, ['abiertos', 'cerrados'], e);
  exigir(noNegativo(counts.abiertos) && noNegativo(counts.cerrados), e);
  const viajes = lista(b.viajes, e, viajeEnLista, 100);
  // Abiertos trae los que no están cerrados; Cerrados, sólo los cerrados.
  exigir(viajes.every((v) => (v.estado === 'cerrado') === (estado === 'cerrados')), e);
  return { viajes, counts: { abiertos: counts.abiertos as number, cerrados: counts.cerrados as number } };
}

/** `GET /api/viajes/invitaciones` → `{ contract, invitaciones }`. */
export function decodeInvitacionesAViajes(raw: unknown): InvitacionAViaje[] {
  const e = 'viajes.invitaciones';
  const b = cuerpo(raw, ['invitaciones'], e);
  return lista(b.invitaciones, e, (x) => {
    const o = objeto(x, ['viaje_id', 'nombre', 'fecha_desde', 'fecha_hasta', 'personas', 'invitado_en', 'invitado_por'], e);
    exigir(texto(o.viaje_id) && texto(o.nombre) && fechaONull(o.fecha_desde) && fechaONull(o.fecha_hasta)
      && noNegativo(o.personas) && instanteONull(o.invitado_en), e);
    return {
      viaje_id: o.viaje_id as string,
      nombre: o.nombre as string,
      fecha_desde: o.fecha_desde as string | null,
      fecha_hasta: o.fecha_hasta as string | null,
      personas: o.personas as number,
      invitado_en: o.invitado_en as string | null,
      invitado_por: o.invitado_por === null ? null : persona(objeto(o.invitado_por, CLAVES_PERSONA, e), e),
    };
  }, 100);
}

function transferencia(raw: unknown, e: string): TransferenciaViaje {
  const o = objeto(raw, ['id', 'de', 'a', 'monto_cents', 'estado', 'mia'], e);
  exigir(texto(o.id) && textoONull(o.de) && textoONull(o.a) && noNegativo(o.monto_cents) && o.monto_cents > 0
    && esEstadoTr(o.estado) && (o.mia === null || o.mia === 'debo' || o.mia === 'me_deben'), e);
  return o as unknown as TransferenciaViaje;
}

function decodeResumenDeNotas(raw: unknown, e: string): ResumenDeNotas {
  const o = objeto(raw, ['escribieron', 'total', 'nuevo'], e);
  exigir(noNegativo(o.escribieron) && noNegativo(o.total) && o.escribieron <= o.total && typeof o.nuevo === 'boolean', e);
  return { escribieron: o.escribieron as number, total: o.total as number, nuevo: o.nuevo as boolean };
}

function viajeDetalle(raw: unknown, e: string, conFoto: NegociacionDeFoto = false): DetalleViaje {
  const versionFoto = versionDeLaNegociacion(conFoto);
  const conTipos = plainObject(raw) && (raw.estado === 'esperando_pagos' || raw.estado === 'cerrado');
  const o = objeto(raw, ['id', 'nombre', 'fecha_desde', 'fecha_hasta', 'estado', 'creado_en', 'mi_miembro_id',
    'miembros', 'invitados', 'mi_balance_cents', 'gasto_del_grupo_cents', 'tickets', 'sin_repartir',
    'transferencias', 'transferencias_pendientes', 'color', 'has_photo', 'hora_cierre', 'puedo_cerrar', 'se_cierra_en',
    'notas', 'dias_antes_en_inicio', ...clavesMoneda, ...(conTipos ? ['tipos_de_cambio'] : [])], e);
  const datos = monedasDelViaje(o, e, false);
  exigir(anticipacionValida(o.dias_antes_en_inicio), e);
  exigir(texto(o.id) && texto(o.nombre) && fechaONull(o.fecha_desde) && fechaONull(o.fecha_hasta)
    && esEstado(o.estado) && instanteONull(o.creado_en) && texto(o.mi_miembro_id) && entero(o.mi_balance_cents)
    && noNegativo(o.gasto_del_grupo_cents) && noNegativo(o.transferencias_pendientes)
    && colorONull(o.color) && typeof o.has_photo === 'boolean'
    && esHora(o.hora_cierre) && typeof o.puedo_cerrar === 'boolean' && instanteONull(o.se_cierra_en), e);
  // D279 · cierra quien lo creó, sólo abierto; y se cierra solo sólo abierto y con fecha hasta (contrato v8).
  exigir((!o.puedo_cerrar || o.estado === 'abierto')
    && (o.se_cierra_en === null || (o.estado === 'abierto' && o.fecha_hasta !== null)), e);
  const cerrado = o.estado === 'cerrado';
  const miembros = lista(o.miembros, e, (x): MiembroViaje => {
    const m = objeto(x, ['id', ...CLAVES_PERSONA, 'es_yo', 'balance_cents', 'falta_elegir', 'has_avatar', 'pagado_cents',
      'puedo_quitar', 'monedas'], e);
    exigir(typeof m.puedo_quitar === 'boolean', e);
    exigir(texto(m.id) && typeof m.es_yo === 'boolean' && enteroONull(m.balance_cents) && noNegativo(m.falta_elegir)
      && typeof m.has_avatar === 'boolean' && noNegativoONull(m.pagado_cents)
      // Cerrado, cada uno ve sólo lo suyo (D240-17); lo que pagó, igual que el balance.
      && (m.balance_cents === null) === (cerrado && !m.es_yo)
      && (m.pagado_cents === null) === (m.balance_cents === null), e);
    const ocultar = cerrado && !m.es_yo;
    const monedas = lista(m.monedas, e, (raw) => {
      const fila = objeto(raw, ['moneda', 'balance_cents', 'pagado_cents'], e);
      exigir(ocultar ? fila.balance_cents === null && fila.pagado_cents === null
        : entero(fila.balance_cents) && noNegativo(fila.pagado_cents), e);
      return fila as unknown as MiembroViaje['monedas'][number];
    });
    exigir(monedas.length === datos.monedas.length && monedas.every((f, i) => f.moneda === datos.monedas[i]!.moneda), e);
    return { monedas, puedo_quitar: m.puedo_quitar as boolean,
      id: m.id as string, ...persona(m, e), es_yo: m.es_yo as boolean,
      balance_cents: m.balance_cents as number | null, falta_elegir: m.falta_elegir as number,
      has_avatar: m.has_avatar as boolean, pagado_cents: m.pagado_cents as number | null };
  }, 40);
  exigir(miembros.filter((m) => m.es_yo).length === 1
    && miembros.find((m) => m.es_yo)?.id === o.mi_miembro_id, e);
  const invitados = lista(o.invitados, e, (x): InvitadoViaje => {
    const m = objeto(x, ['id', ...CLAVES_PERSONA], e);
    exigir(texto(m.id), e);
    return { id: m.id as string, ...persona(m, e) };
  }, 40);
  const tickets = lista(o.tickets, e, (x): TicketEnViaje => {
    // D481 · con la negociación, cada ticket PUEDE traer `ticket_image`; sin ella, esa clave de más rompe como cualquier otra.
    const conClave = versionFoto !== null && plainObject(x) && Object.prototype.hasOwnProperty.call(x, 'ticket_image');
    const claves = ['id', 'lugar', 'tipo_lugar', 'fecha_ticket', 'hora_ticket', 'cargado_en', 'forma',
      'pagado_por', 'pagaste_tu', 'te_toca_cents', 'falta_que_elija', 'sin_repartir_cents', 'monto_cents', 'origen',
      'puede_eliminar', 'pagadores', 'presentes', 'personal', 'servicio_cents', 'descuentos_cents', 'iva_aparte_cents',
      'total_cents', 'moneda'];
    const t = objeto(x, conClave ? [...claves, 'ticket_image'] : claves, e);
    exigir(esMoneda(t.moneda) && texto(t.id) && textoONull(t.lugar) && esTipo(t.tipo_lugar) && fechaONull(t.fecha_ticket)
      && horaONull(t.hora_ticket) && instanteONull(t.cargado_en) && esForma(t.forma) && textoONull(t.pagado_por)
      && typeof t.pagaste_tu === 'boolean' && noNegativo(t.te_toca_cents) && noNegativo(t.falta_que_elija)
      && noNegativo(t.sin_repartir_cents) && noNegativo(t.monto_cents)
      && (ORIGENES_TICKET as readonly unknown[]).includes(t.origen) && typeof t.puede_eliminar === 'boolean'
      && typeof t.personal === 'boolean' && ajustesValidos(t)
      // Un gasto a mano no tiene recibo: su monto es su total.
      && (t.origen !== 'manual' || t.total_cents === t.monto_cents), e);
    // D278-2 · con la 9, los pagadores suman el total impreso.
    const pagadores = pagadoresDe(t.pagadores, t.total_cents as number, t.pagado_por, e);
    const base = { ...(t as unknown as TicketEnViaje), pagadores, presentes: presentesDe(t.presentes, e) };
    return conClave ? { ...base, ticket_image: decodeFotoDelTicket(t.ticket_image, versionFoto ?? 1) } : base;
  }, 200);
  const sinRepartir = lista(o.sin_repartir, e, (x): SinRepartir => {
    const s = objeto(x, ['ticket_id', 'lugar', 'fecha_ticket', 'monto_cents', 'faltan', 'moneda'], e);
    exigir(esMoneda(s.moneda) && texto(s.ticket_id) && textoONull(s.lugar) && fechaONull(s.fecha_ticket) && noNegativo(s.monto_cents)
      && Array.isArray(s.faltan) && s.faltan.every((f) => f === null || texto(f)), e);
    return { moneda: s.moneda as string, ticket_id: s.ticket_id as string, lugar: s.lugar as string | null, fecha_ticket: s.fecha_ticket as string | null,
      monto_cents: s.monto_cents as number, faltan: (s.faltan as Array<string | null>).filter((f): f is string => f !== null) };
  }, 200);
  const transferencias = lista(o.transferencias, e, (x) => transferencia(x, e), 400);
  return {
    id: o.id as string,
    nombre: o.nombre as string,
    fecha_desde: o.fecha_desde as string | null,
    fecha_hasta: o.fecha_hasta as string | null,
    estado: o.estado as EstadoViaje,
    creado_en: o.creado_en as string | null,
    mi_miembro_id: o.mi_miembro_id as string,
    miembros,
    invitados,
    mi_balance_cents: o.mi_balance_cents as number,
    gasto_del_grupo_cents: o.gasto_del_grupo_cents as number,
    tickets,
    sin_repartir: sinRepartir,
    transferencias,
    transferencias_pendientes: o.transferencias_pendientes as number,
    color: o.color as ColorViaje | null,
    has_photo: o.has_photo as boolean,
    hora_cierre: o.hora_cierre as string,
    puedo_cerrar: o.puedo_cerrar as boolean,
    se_cierra_en: o.se_cierra_en as string | null,
    notas: decodeResumenDeNotas(o.notas, e),
    ...(conTipos && { tipos_de_cambio: tiposDeCambio(o.tipos_de_cambio, e, true) }),
    ...datos, dias_antes_en_inicio: o.dias_antes_en_inicio as number,
  };
}

/** Respuesta de escritura del viaje, negociada en la versión 15. */
export function decodeDetalleViaje(raw: unknown, endpoint = 'viajes.detalle', conFoto: NegociacionDeFoto = false): DetalleViaje {
  const b = cuerpo(raw, ['viaje'], endpoint);
  return viajeDetalle(b.viaje, endpoint, conFoto);
}

export function decodeLecturaViaje(raw: unknown, conFoto: NegociacionDeFoto = false): DetalleViaje {
  const e = 'viajes.detalle';
  const valor = cuerpo(raw, ['viaje'], e).viaje;
  if (!plainObject(valor) || !Object.hasOwn(valor, 'itinerario')) throw new ViajesResponseError(e);
  const { itinerario, ...anterior } = valor;
  const viaje = viajeDetalle(anterior, e, conFoto);
  if (itinerario === null) return { ...viaje, itinerario: null };
  const { total } = objeto(itinerario, ['total'], e);
  if (!noNegativo(total) || total > 300) throw new ViajesResponseError(e);
  return { ...viaje, itinerario: { total } };
}

export function decodeAnticipacion(raw: unknown, dias: number): number {
  const e = 'viajes.anticipacion';
  const b = cuerpo(raw, ['dias_antes_en_inicio'], e);
  exigir(anticipacionValida(b.dias_antes_en_inicio) && b.dias_antes_en_inicio === dias, e);
  return dias;
}

export function decodeMiembroQuitado(raw: unknown, id: string, miembro: string): void {
  const e = 'viajes.quitar';
  const b = cuerpo(raw, ['viaje_id', 'miembro_id', 'estado'], e);
  exigir(b.viaje_id === id && b.miembro_id === miembro && b.estado === 'salio', e);
}

/** `POST …/rechazar` y `…/salir` → `{ contract, viaje_id, estado }`. */
export function decodeRespuestaDeSalida(raw: unknown, viajeId: string, estado: 'rechazado' | 'salio'): void {
  const e = `viajes.${estado}`;
  const b = cuerpo(raw, ['viaje_id', 'estado'], e);
  exigir(b.viaje_id === viajeId && b.estado === estado, e);
}

function yaCargado(o: Record<string, unknown>, e: string): YaCargado {
  exigir(textoONull(o.por) && instanteONull(o.en), e);
  // Sin el miembro (un borde del dueño), sólo `por` y `en`.
  const p = 'eliminada' in o ? persona(o, e) : { first_name: null, last_name: null, username: null, eliminada: true };
  return { por: o.por as string | null, ...p, en: o.en as string | null };
}

/** `POST …/tickets/check` → `{ contract, duplicado }` (null si no está en el viaje). */
export function decodeRevisionDeTicket(raw: unknown): Duplicado | null {
  const e = 'viajes.check';
  const b = cuerpo(raw, ['duplicado'], e);
  if (b.duplicado === null) return null;
  if (!plainObject(b.duplicado)) throw new ViajesResponseError(e);
  const conPersona = clavesExactas(b.duplicado, ['ticket_id', 'por', ...CLAVES_PERSONA, 'en']);
  const sinPersona = clavesExactas(b.duplicado, ['ticket_id', 'por', 'en']);
  exigir((conPersona || sinPersona) && texto(b.duplicado.ticket_id), e);
  return { ticket_id: b.duplicado.ticket_id as string, ...yaCargado(b.duplicado, e) };
}

/**
 * D263 · `pagadores` de la 5: de 1 a 20, claves exactas, los montos suman el total y el primero es `pagado_por`.
 * D278-2 · con la 9, el total es el impreso (`total_cents`).
 */
function pagadoresDe(raw: unknown, montoCents: number, pagadoPor: unknown, e: string): readonly PagadorDelTicket[] {
  const xs = lista(raw, e, (x): PagadorDelTicket => {
    const p = objeto(x, ['miembro_id', 'monto_cents'], e);
    exigir(textoONull(p.miembro_id) && noNegativo(p.monto_cents), e);
    return p as unknown as PagadorDelTicket;
  }, 20);
  exigir(xs.length >= 1 && xs.reduce((s, p) => s + p.monto_cents, 0) === montoCents && xs[0]!.miembro_id === pagadoPor, e);
  return xs;
}

/**
 * D276 · `presentes` de la 6: ids de miembro (sin repetir, hasta 20). Uno en `null` es una cuenta que ya no está: no se
 * muestra, como en `faltan`.
 */
function presentesDe(raw: unknown, e: string): readonly string[] {
  exigir(Array.isArray(raw) && raw.length <= 40 && raw.every((x) => x === null || texto(x)), e);
  const ids = (raw as Array<string | null>).filter((x): x is string => x !== null);
  exigir(new Set(ids).size === ids.length, e);
  return ids;
}

const CLAVES_TICKET_DETALLE = ['id', 'lugar', 'tipo_lugar', 'fecha_ticket', 'hora_ticket', 'cargado_en', 'forma',
  'monto_cents', 'pagado_por', 'pagaste_tu', 'items', 'personas', 'te_toca_cents', 'sin_repartir_cents',
  'puedo_elegir', 'puedo_marcar_presentes', 'pagadores', 'personal', 'servicio_cents', 'descuentos_cents',
  'iva_aparte_cents', 'total_cents', 'te_toca_platos_cents', 'puedo_corregir', 'moneda'] as const;

/**
 * D464 · D466 · con `conFoto` (se negoció `ticket_image_version=1`) el ticket
 * PUEDE traer `ticket_image` con la forma exacta `{ thumb, full }`; sin
 * negociar, esa clave de más rompe como cualquier otra.
 */
function ticketDetalle(raw: unknown, e: string, conFoto: NegociacionDeFoto = false): TicketDelViaje {
  const versionFoto = versionDeLaNegociacion(conFoto);
  const conClave = versionFoto !== null && plainObject(raw) && Object.prototype.hasOwnProperty.call(raw, 'ticket_image');
  const t = objeto(raw, conClave ? [...CLAVES_TICKET_DETALLE, 'ticket_image'] : CLAVES_TICKET_DETALLE, e);
  const foto = conClave ? decodeFotoDelTicket(t.ticket_image, versionFoto ?? 1) : null;
  exigir(!conClave || foto !== null, e);
  exigir(esMoneda(t.moneda) && texto(t.id) && textoONull(t.lugar) && esTipo(t.tipo_lugar) && fechaONull(t.fecha_ticket)
    && horaONull(t.hora_ticket) && instanteONull(t.cargado_en) && esForma(t.forma) && noNegativo(t.monto_cents)
    && textoONull(t.pagado_por) && typeof t.pagaste_tu === 'boolean' && noNegativo(t.te_toca_cents)
    && noNegativo(t.sin_repartir_cents) && typeof t.puedo_elegir === 'boolean'
    && typeof t.puedo_marcar_presentes === 'boolean' && typeof t.personal === 'boolean'
    // Un personal es todo de su dueño: nunca se elige en él.
    && !(t.personal === true && t.puedo_elegir === true)
    && ajustesValidos(t) && noNegativo(t.te_toca_platos_cents)
    // D278-3 · el dueño los calcula igual desde la 6: abierto y (lo cargó o lo pagó).
    && typeof t.puedo_corregir === 'boolean' && t.puedo_corregir === t.puedo_marcar_presentes, e);
  const items = lista(t.items, e, (x): ItemDelTicket => {
    const { fila, campos } = separarRecorte(x);
    const i = objeto(fila, ['id', 'name', 'price_cents', 'quantity', 'line_cents', 'remaining_bps', 'my_bps', 'my_amount_cents'], e);
    exigir(texto(i.id) && texto(i.name) && noNegativo(i.price_cents) && noNegativo(i.quantity) && i.quantity >= 1
      && noNegativo(i.line_cents) && noNegativo(i.remaining_bps) && i.remaining_bps <= 10000
      && noNegativo(i.my_bps) && i.my_bps <= 10000 && noNegativo(i.my_amount_cents) && i.my_amount_cents <= i.line_cents, e);
    return { ...i, ...campos } as unknown as ItemDelTicket;
  }, MAX_RENGLONES_TICKET);
  const personas = lista(t.personas, e, (x): PersonaDelTicket => {
    const p = objeto(x, ['miembro_id', 'ya_eligio', 'presente'], e);
    exigir(textoONull(p.miembro_id) && typeof p.ya_eligio === 'boolean' && typeof p.presente === 'boolean', e);
    return p as unknown as PersonaDelTicket;
  }, 40);
  // D278-2 · con la 9, los pagadores suman el total impreso.
  const pagadores = pagadoresDe(t.pagadores, t.total_cents as number, t.pagado_por, e);
  const base = { ...(t as unknown as TicketDelViaje), items, personas, pagadores };
  if (!conClave) return base;
  return { ...base, ticket_image: foto };
}

/**
 * `GET …/tickets/:tid`, `PUT …/seleccion`, `PUT …/presentes` → `{ contract, ticket }`.
 * D464 · `conFoto` sólo en el GET que negoció `ticket_image_version=1`.
 */
export function decodeTicketDelViaje(raw: unknown, endpoint = 'viajes.ticket', conFoto: NegociacionDeFoto = false): TicketDelViaje {
  const b = cuerpo(raw, ['ticket'], endpoint);
  return ticketDetalle(b.ticket, endpoint, conFoto);
}

/** D278-3 · `PATCH …/tickets/:tid` → `{ contract, ticket }`, con la forma de `GET …/tickets/:tid`. */
export function decodeTicketCorregido(raw: unknown): TicketDelViaje {
  return decodeTicketDelViaje(raw, 'viajes.corregir');
}

/** `POST …/tickets` → `{ contract, ticket, ya_cargado }`. */
export function decodeTicketCargado(raw: unknown): TicketCargado {
  const e = 'viajes.cargar';
  const b = cuerpo(raw, ['ticket', 'ya_cargado'], e);
  let ya: YaCargado | null = null;
  if (b.ya_cargado !== null) {
    if (!plainObject(b.ya_cargado)) throw new ViajesResponseError(e);
    const conPersona = clavesExactas(b.ya_cargado, ['por', ...CLAVES_PERSONA, 'en']);
    exigir(conPersona || clavesExactas(b.ya_cargado, ['por', 'en']), e);
    ya = yaCargado(b.ya_cargado, e);
  }
  return { ticket: ticketDetalle(b.ticket, e), ya_cargado: ya };
}

/**
 * D244 · `POST …/gastos` → `{ contract, ticket, ya_cargado: null }`. Un gasto a
 * mano nunca es un duplicado; se guarda «En partes iguales», de tipo «Otro», y
 * lo pagó quien lo cargó (`gasto_manual.como_se_guarda` del contrato).
 */
/**
 * `POST …/gastos` → el gasto como ticket, contra lo que se pidió:
 * - D255-6 · sin `pagado_por`, lo pagó quien carga (`pagaste_tu`); con el id de otro, ese miembro y no yo;
 * - D263 · con `pagadores`, los mismos y en el mismo orden, con los montos pedidos si se pidieron.
 */
export function decodeGastoCargado(
  raw: unknown,
  pedido: Pick<GastoManualPedido, 'pagado_por' | 'pagadores'> = {},
): TicketDelViaje {
  const e = 'viajes.gasto';
  const b = cuerpo(raw, ['ticket', 'ya_cargado'], e);
  exigir(b.ya_cargado === null, e);
  const t = ticketDetalle(b.ticket, e);
  // Un gasto a mano no tiene recibo: ni servicio, ni descuentos, ni IVA aparte (D278-2).
  exigir(t.forma === 'iguales' && t.tipo_lugar === 'otro' && t.total_cents === t.monto_cents, e);
  if (pedido.pagadores) {
    const pedidos = pedido.pagadores;
    exigir(t.pagadores.length === pedidos.length && t.pagadores.every((p, i) => p.miembro_id === pedidos[i]!.miembro_id
      && (pedidos[i]!.monto_cents === undefined || p.monto_cents === pedidos[i]!.monto_cents)), e);
  } else {
    exigir(pedido.pagado_por === undefined ? t.pagaste_tu : !t.pagaste_tu && t.pagado_por === pedido.pagado_por, e);
  }
  return t;
}

function tiposDeCambio(raw: unknown, e: string, aplicado: true): TipoAplicado[];
function tiposDeCambio(raw: unknown, e: string, aplicado: false): TipoSugerido[];
function tiposDeCambio(raw: unknown, e: string, aplicado: boolean): (TipoAplicado | TipoSugerido)[] {
  let anterior = '';
  return lista(raw, e, x => {
    const f = objeto(x, ['moneda', 'tasa', 'fuente', 'fecha', ...(aplicado ? ['editado'] : [])], e);
    if (!esMoneda(f.moneda) || f.moneda === 'MXN' || !(anterior < f.moneda)) throw new ViajesResponseError(e);
    anterior = f.moneda;
    if (f.tasa === null) {
      exigir(!aplicado && f.fuente === null && f.fecha === null, e);
      return { moneda: f.moneda, tasa: null, fuente: null, fecha: null };
    }
    if (typeof f.tasa !== 'string' || micros(f.tasa) === null) throw new ViajesResponseError(e);
    const par = { moneda: f.moneda, tasa: f.tasa };
    if (aplicado && f.fuente === 'manual') {
      exigir(f.fecha === null && f.editado === true, e);
      return { ...par, fuente: 'manual', fecha: null, editado: true };
    }
    exigir((f.moneda === 'EUR' || f.moneda === 'USD') && f.fuente === 'bce'
      && typeof f.fecha === 'string' && FECHA.test(f.fecha) && Number.isFinite(Date.parse(f.fecha))
      && new Date(f.fecha).toISOString().slice(0, 10) === f.fecha && (!aplicado || f.editado === false), e);
    const referencia: Referencia = { ...par, fuente: 'bce', fecha: f.fecha as string };
    return aplicado ? { ...referencia, editado: false } : referencia;
  });
}

/** GET …/cierre, negociación 15. La ausencia de una tasa invalida toda la vista previa. */
export function decodeVistaPreviaCierre(raw: unknown): HojaDeCierre {
  const e = 'viajes.cierre';
  const hoja = cuerpo(raw, ['tipos_de_cambio', 'vista_previa'], e);
  const tipos_de_cambio = tiposDeCambio(hoja.tipos_de_cambio, e, false);
  exigir((hoja.vista_previa === null) === tipos_de_cambio.some(f => f.tasa === null), e);
  if (hoja.vista_previa === null) return { tipos_de_cambio, vista_previa: null };
  return { tipos_de_cambio, vista_previa: leerPrevia(hoja.vista_previa, e) };
}

function leerPrevia(raw: unknown, e: string): VistaPreviaCierre {
  const b = objeto(raw, ['todos_eligieron', 'tickets', 'asignaciones', 'balances', 'transferencias'], e);
  exigir(typeof b.todos_eligieron === 'boolean' && noNegativo(b.tickets), e);
  const asignaciones = lista(b.asignaciones, e, (x) => {
    const a = objeto(x, ['ticket_id', 'lugar', 'fecha_ticket', 'miembro_id', 'monto_cents'], e);
    exigir(texto(a.ticket_id) && textoONull(a.lugar) && fechaONull(a.fecha_ticket) && textoONull(a.miembro_id)
      && noNegativo(a.monto_cents), e);
    return a as unknown as VistaPreviaCierre['asignaciones'][number];
  }, 4000);
  exigir(b.todos_eligieron === (asignaciones.length === 0), e);
  const balances = lista(b.balances, e, (x) => {
    const m = objeto(x, ['miembro_id', 'balance_cents'], e);
    exigir(texto(m.miembro_id) && entero(m.balance_cents), e);
    return m as unknown as VistaPreviaCierre['balances'][number];
  }, 40);
  const transferencias = lista(b.transferencias, e, (x) => {
    const t = objeto(x, ['de', 'a', 'monto_cents'], e);
    exigir(textoONull(t.de) && textoONull(t.a) && noNegativo(t.monto_cents) && t.monto_cents > 0, e);
    return t as unknown as VistaPreviaCierre['transferencias'][number];
  }, 40);
  return { todos_eligieron: b.todos_eligieron as boolean, tickets: b.tickets as number, asignaciones, balances, transferencias };
}

/** `POST …/transferencias/:trid/{accion}` → `{ contract, transferencia, viaje_estado, transferencias_pendientes }`. */
export function decodeMarcaDeTransferencia(raw: unknown, trid: string): MarcaDeTransferencia {
  const e = 'viajes.transferencia';
  const b = cuerpo(raw, ['transferencia', 'viaje_estado', 'transferencias_pendientes'], e);
  const tr = transferencia(b.transferencia, e);
  exigir(tr.id === trid && esEstado(b.viaje_estado) && noNegativo(b.transferencias_pendientes), e);
  return { transferencia: tr, viaje_estado: b.viaje_estado as EstadoViaje, transferencias_pendientes: b.transferencias_pendientes as number };
}

/** `GET …/resumen` → Cerrados (1s): sólo lo propio. */
export function decodeResumenDeViaje(raw: unknown, viajeId: string): ResumenDeViaje {
  const e = 'viajes.resumen';
  const b = cuerpo(raw, ['resumen'], e);
  const r = objeto(b.resumen, ['viaje_id', 'nombre', 'fecha_desde', 'fecha_hasta', 'personas', 'consumiste_cents',
    'pagaste_en_tickets_cents', 'te_transfirieron_cents', 'transferiste_cents', 'por_tipo_de_lugar', 'lugares'], e);
  exigir(r.viaje_id === viajeId && texto(r.nombre) && fechaONull(r.fecha_desde) && fechaONull(r.fecha_hasta)
    && noNegativo(r.personas) && noNegativo(r.consumiste_cents) && noNegativo(r.pagaste_en_tickets_cents)
    && noNegativo(r.te_transfirieron_cents) && noNegativo(r.transferiste_cents), e);
  const porTipo = lista(r.por_tipo_de_lugar, e, (x) => {
    const p = objeto(x, ['tipo_lugar', 'monto_cents'], e);
    exigir(esTipo(p.tipo_lugar) && noNegativo(p.monto_cents), e);
    return p as unknown as ResumenDeViaje['por_tipo_de_lugar'][number];
  }, TIPOS_LUGAR.length);
  const lugares = lista(r.lugares, e, (x) => {
    const l = objeto(x, ['ticket_id', 'lugar', 'tipo_lugar', 'fecha_ticket', 'forma', 'pagaste_tu', 'mi_monto_cents',
      'asignado_al_cierre_cents', 'items', 'moneda'], e);
    exigir(esMoneda(l.moneda) && texto(l.ticket_id) && textoONull(l.lugar) && esTipo(l.tipo_lugar) && fechaONull(l.fecha_ticket)
      && esForma(l.forma) && typeof l.pagaste_tu === 'boolean' && noNegativo(l.mi_monto_cents)
      && noNegativo(l.asignado_al_cierre_cents), e);
    const items = lista(l.items, e, (y) => {
      const { fila, campos } = separarRecorte(y);
      const i = objeto(fila, ['name', 'fraction_bps', 'amount_cents'], e);
      exigir(texto(i.name) && noNegativo(i.fraction_bps) && i.fraction_bps > 0 && i.fraction_bps <= 10000
        && noNegativo(i.amount_cents), e);
      return { ...i, ...campos } as unknown as ResumenDeViaje['lugares'][number]['items'][number];
    }, MAX_RENGLONES_TICKET);
    return { ...(l as unknown as ResumenDeViaje['lugares'][number]), items };
  }, 200);
  return { ...(r as unknown as ResumenDeViaje), por_tipo_de_lugar: porTipo, lugares };
}

// ─── Lo que la pantalla hace con un error ─────────────────────────────────

/**
 * Qué dice la pantalla cuando el dueño no hace lo pedido. Puro: sale de
 * `extractApiError`. El 404 es uno solo (n325): «no existe» y «no sos
 * miembro» no se distinguen, y la pantalla tampoco los distingue.
 */
export type ErrorDeViaje =
  | { readonly tipo: 'tipos_invalidos' }
  | { readonly tipo: 'monedas_sin_cambio'; readonly monedas: string[] }
  | { readonly tipo: 'no_disponible' }
  | { readonly tipo: 'no_abierto' }
  /** D279 · 403 `viaje_not_creator`: cerrar, cambiar la hora de cierre o dejarlo vencido, sin haberlo creado. */
  | { readonly tipo: 'no_creador' }
  | { readonly tipo: 'recibo_usado' }
  | { readonly tipo: 'recibo_invalido' }
  | { readonly tipo: 'miembro_no_encontrado'; readonly username: string | null }
  | { readonly tipo: 'limite_miembros' }
  | { readonly tipo: 'demasiadas_invitaciones' }
  | { readonly tipo: 'no_puede_salir'; readonly motivo: (typeof MOTIVOS_SALIDA)[number] }
  /** H02 · App Backend 2.172.1: esperando pagos o cerrado, con transferencias propias sin confirmar. */
  | { readonly tipo: 'transferencias_pendientes'; readonly pendientes: number }
  | { readonly tipo: 'fraccion_excede'; readonly itemId: string | null }
  | { readonly tipo: 'limite_tickets' }
  /** D244 · alguien de los elegidos ya no está en el viaje. */
  | { readonly tipo: 'persona_desconocida' }
  /** D255-6 · quien pagó ya no es un miembro activo con cuenta. */
  | { readonly tipo: 'pagador_desconocido' }
  /** D263 · 422 `viaje_ticket_payers_total_mismatch`: los montos no suman el total (`monto_cents`). */
  | { readonly tipo: 'pagadores_no_suman'; readonly totalCents: number | null }
  /** D276 · 409 `viaje_ticket_persona_ya_eligio`: no se desmarca a quien ya eligió (`miembro_id`). */
  | { readonly tipo: 'persona_ya_eligio'; readonly miembroId: string | null }
  /** D276 · 409 `viaje_ticket_not_present`: no estuve en ese ticket; sólo eligen los presentes. */
  | { readonly tipo: 'no_presente' }
  /** D276 · 409 `viaje_ticket_personal`: un gasto personal es todo de su dueño, sin elegir. */
  | { readonly tipo: 'personal' }
  /** D255 · la foto: muchas seguidas, o el dueño la está procesando. */
  | { readonly tipo: 'foto_ocupada' }
  /** D255 · la foto: el tipo, el tamaño o la imagen no sirven (los `avatar_*` de la foto de perfil). */
  | { readonly tipo: 'foto_invalida' }
  | { readonly tipo: 'reintentar' };

const MOTIVOS_SALIDA = ['selection', 'paid_ticket', 'present_in_equal_split', 'only_present_in_ticket'] as const;

/** `PUT /api/viajes/:id/foto` → `{ foto: { revision, width, height, updated_at } }` (sin `contract`). */
export function decodeFotoDeViaje(raw: unknown): FotoDeViaje {
  const e = 'viajes.foto';
  if (!plainObject(raw) || !clavesExactas(raw, ['foto'])) throw new ViajesResponseError(e);
  const f = objeto(raw.foto, ['revision', 'width', 'height', 'updated_at'], e);
  exigir(typeof f.revision === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(f.revision) && noNegativo(f.width) && noNegativo(f.height)
    && typeof f.updated_at === 'string' && !Number.isNaN(Date.parse(f.updated_at)), e);
  return f as unknown as FotoDeViaje;
}

/**
 * D256 · lo que dice la pantalla al eliminar un ticket o un gasto
 * (`DELETE /api/viajes/:id/tickets/:tid`). Dos casos propios; el resto, como siempre:
 * - 403 `viaje_ticket_delete_forbidden`: no lo cargó ni lo pagó;
 * - 404 `viaje_ticket_not_found`: ya no estaba (otro lo eliminó). En las demás pantallas ese 404 es «no disponible»;
 *   acá el viaje sigue y se refresca.
 * El 404 del viaje (n325), el 409 `viaje_not_open` y lo demás siguen a `errorDeViaje`.
 */
export type ErrorAlEliminar =
  | { readonly tipo: 'eliminar_prohibido' }
  | { readonly tipo: 'ticket_no_encontrado' }
  | ErrorDeViaje;

export function errorAlEliminar(err: unknown): ErrorAlEliminar {
  const { status, code } = extractApiError(err);
  if (status === 403 && code === 'viaje_ticket_delete_forbidden') return { tipo: 'eliminar_prohibido' };
  if (status === 404 && code === 'viaje_ticket_not_found') return { tipo: 'ticket_no_encontrado' };
  return errorDeViaje(err);
}

/**
 * D278-3 · lo que dice la pantalla al corregir un ticket o un gasto (`PATCH /api/viajes/:id/tickets/:tid`). Los propios:
 * - 403 `viaje_ticket_edit_forbidden`: no lo cargó ni lo pagó (la pantalla quedó vieja);
 * - 404 `viaje_ticket_not_found`: ya no está (otro lo eliminó), o la corrección lo dejó como el personal de otro;
 * - 422 `viaje_ticket_amount_invalid`: el total fuera de los topes;
 * - 409 `viaje_total_limit`: el viaje pasaría su tope;
 * - 422 `viaje_ticket_item_unknown`: un renglón que ya no está.
 * El 404 del viaje, el 409 `viaje_not_open`, los pagadores y lo demás siguen a `errorDeViaje`.
 */
export type ErrorAlCorregir =
  | { readonly tipo: 'corregir_prohibido' }
  | { readonly tipo: 'ticket_no_encontrado' }
  | { readonly tipo: 'monto_invalido' }
  | { readonly tipo: 'tope_del_viaje' }
  | { readonly tipo: 'renglon_desconocido' }
  | ErrorDeViaje;

export function errorAlCorregir(err: unknown): ErrorAlCorregir {
  const { status, code } = extractApiError(err);
  if (status === 403 && code === 'viaje_ticket_edit_forbidden') return { tipo: 'corregir_prohibido' };
  if (status === 404 && code === 'viaje_ticket_not_found') return { tipo: 'ticket_no_encontrado' };
  if (status === 422 && code === 'viaje_ticket_amount_invalid') return { tipo: 'monto_invalido' };
  if (status === 409 && code === 'viaje_total_limit') return { tipo: 'tope_del_viaje' };
  if (status === 422 && code === 'viaje_ticket_item_unknown') return { tipo: 'renglon_desconocido' };
  return errorDeViaje(err);
}

export function errorDeViaje(err: unknown): ErrorDeViaje {
  const { code, extra, status } = extractApiError(err);
  if (status === 422 && code === 'viaje_currency_rates_invalid') return { tipo: 'tipos_invalidos' };
  if (status === 409 && code === 'viaje_currency_rates_required' && Array.isArray(extra.monedas)
    && extra.monedas.length > 0 && extra.monedas.every(esMoneda) && !extra.monedas.includes('MXN')) {
    return { tipo: 'monedas_sin_cambio', monedas: extra.monedas };
  }
  if (status === 404 && (code === 'viaje_not_found' || code === 'viaje_ticket_not_found'
      || code === 'viaje_transfer_not_found')) return { tipo: 'no_disponible' };
  if (status === 409 && (code === 'viaje_not_open' || code === 'viaje_closed'
      || code === 'viaje_not_waiting_payments' || code === 'viaje_invitation_not_pending')) return { tipo: 'no_abierto' };
  if (status === 403 && code === 'viaje_not_creator') return { tipo: 'no_creador' };
  if (status === 409 && code === 'viaje_ticket_receipt_used') return { tipo: 'recibo_usado' };
  if (status === 422 && code === 'viaje_ticket_receipt_invalid') return { tipo: 'recibo_invalido' };
  if (status === 422 && code === 'viaje_member_not_found') {
    const m = plainObject(extra.member) ? extra.member : null;
    return { tipo: 'miembro_no_encontrado', username: m && typeof m.username === 'string' ? m.username : null };
  }
  if (status === 409 && code === 'viaje_members_limit') return { tipo: 'limite_miembros' };
  if (status === 409 && code === 'viaje_tickets_limit') return { tipo: 'limite_tickets' };
  if (status === 422 && code === 'viaje_ticket_persona_unknown') return { tipo: 'persona_desconocida' };
  if (status === 422 && code === 'viaje_ticket_payer_unknown') return { tipo: 'pagador_desconocido' };
  if (status === 422 && code === 'viaje_ticket_payers_total_mismatch') {
    return { tipo: 'pagadores_no_suman', totalCents: noNegativo(extra.monto_cents) ? extra.monto_cents : null };
  }
  if (status === 429 && (code === 'viaje_photo_rate_limited' || code === 'avatar_processing_busy')) return { tipo: 'foto_ocupada' };
  if ((status === 400 || status === 413 || status === 415 || status === 422) && code.startsWith('avatar_')) return { tipo: 'foto_invalida' };
  if (status === 429 && code === 'viajes_rate_limited') return { tipo: 'demasiadas_invitaciones' };
  if (status === 409 && code === 'viaje_member_cannot_leave'
      && (MOTIVOS_SALIDA as readonly unknown[]).includes(extra.reason)) {
    return { tipo: 'no_puede_salir', motivo: extra.reason as (typeof MOTIVOS_SALIDA)[number] };
  }
  if (status === 409 && code === 'viaje_member_transfers_pending'
      && typeof extra.pendientes === 'number' && Number.isSafeInteger(extra.pendientes) && extra.pendientes > 0) {
    return { tipo: 'transferencias_pendientes', pendientes: extra.pendientes };
  }
  if (status === 409 && code === 'viaje_ticket_persona_ya_eligio') {
    return { tipo: 'persona_ya_eligio', miembroId: typeof extra.miembro_id === 'string' ? extra.miembro_id : null };
  }
  if (status === 409 && code === 'viaje_ticket_not_present') return { tipo: 'no_presente' };
  if (status === 409 && code === 'viaje_ticket_personal') return { tipo: 'personal' };
  if (status === 409 && code === 'viaje_fraction_exceeds_item') {
    return { tipo: 'fraccion_excede', itemId: typeof extra.item_id === 'string' ? extra.item_id : null };
  }
  return { tipo: 'reintentar' };
}
