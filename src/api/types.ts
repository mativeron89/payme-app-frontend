import type { CajaDelTicket } from './recortePorConsumo';
/**
 * api/types.ts — Tipos del contrato REAL del app backend (v2.13).
 * Fuente de verdad: contract-mirror/ (schemas/index.js + routes/*.js).
 * Regla: NO inventar campos. Cada tipo cita la ruta de la que sale.
 */
import type { FotoDelEscaneo } from './fotoDelTicket';

// ─── Auth (routes/auth.js) ─────────────────────────────────

/** Shape de `user` en register/login (v2.20) y GET /account/me. */
export interface User {
  id: string;
  payme_id: string;
  email: string;
  first_name: string;
  last_name: string;
  /** Solo en GET /account/me (G-02, v2.20). Nullable en el backend. */
  phone?: string | null;
  /** Solo en GET /account/me (G-02, v2.20). */
  created_at?: string;
  /** Fecha propia; `null` cuando todavía no fue declarada. */
  birth_date?: string | null;
  /** Veredicto autoritativo del servidor; `null` significa desconocido. */
  is_adult?: boolean | null;
  birth_date_set?: boolean;
  /** Metadata privada. Los bytes se leen autenticados y nunca por URL. */
  avatar?: ProfileAvatarMetadata | null;
}

export interface ProfileAvatarMetadata {
  revision: string;
  width: number;
  height: number;
  updated_at: string;
}

/** Shape exacto de GET /account/me y PATCH /account/me/profile. */
export interface ProfileIdentityUser extends User {
  phone: string | null;
  created_at: string;
  birth_date: string | null;
  is_adult: boolean | null;
  birth_date_set: boolean;
  avatar: ProfileAvatarMetadata | null;
}

export interface ProfileIdentityResponse {
  user: ProfileIdentityUser;
}

export interface ProfileAvatarResponse {
  avatar: ProfileAvatarMetadata;
}

/** Tokens comunes de auth. El refresh devuelve SOLO esto (sin `user`). */
export interface TokenPair {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

/** POST /api/auth/login → 200 (G-02, v2.20: incluye `user`, mismo shape que register). */
export interface LoginResponse extends TokenPair {
  user: User;
}

/** POST /api/auth/register → 201 (mismo shape que login desde v2.20). */
export type RegisterResponse = LoginResponse;

/** GET /api/account/me → 200 (G-02, v2.20). */
export interface MeResponse {
  user: User;
}

export interface RegisterRequest {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  /** AF2 · aceptación del paquete legal 3.0.0; opcional en AB1, obligatoria en AB2. */
  legal_acceptance?: LegalAcceptanceRequest;
  /**
   * D-FF-1 · autoridad one-use, ligada por el owner al email normalizado.
   *
   * 🔴 **C2b: pasa a OPCIONAL, y el motivo no es que el alta se abrió.** En el
   * alta directa el DTO del dueño **ya la tenía opcional en los dos modos** —
   * `registerBase` la declara `z.unknown().optional()` (`contract-mirror/schemas/index.js`)—
   * y su comentario explica por qué: así ausente, inválida, usada, vencida y
   * «email distinto» llegan todas a **la misma respuesta opaca** de la autoridad;
   * exigirla como campo requerido revelaría otra forma de error antes de
   * consultar la compuerta. La obligación la aplica la ruta, no el DTO.
   *
   * Lo que cambia acá es sólo que el tipo deja de mentir: este front la mandaba
   * siempre porque sin invitación no ofrecía alta, no porque el contrato la
   * exigiera. **El alta directa NO tiene body condicional a la capability**: se
   * manda lo mismo en los dos modos, con o sin token.
   */
  invitation_token?: string;
}

// ─── Identidad social v1 (routes/social-auth.js) ───────────

/** Shape estricto que comparten las cuatro respuestas sociales exitosas. */
export interface SocialSessionResponse extends TokenPair {
  user: Pick<User, 'id' | 'payme_id' | 'email' | 'first_name' | 'last_name'>;
}

export interface GoogleLoginRequest {
  id_token: string;
}

export interface GoogleRegisterRequest extends GoogleLoginRequest {
  /** Opcional desde C2b: con el alta abierta puede no haberla. */
  invitation_token?: string;
  /** AF2 · aceptación del paquete legal 3.0.0; opcional en AB1, obligatoria en AB2. */
  legal_acceptance?: LegalAcceptanceRequest;
  /**
   * 🔴 **El ÚNICO body condicional a la capability de todo el alta.**
   *
   * `email` lo escribe la persona y **el dueño sólo lo acepta con el alta
   * abierta**: con el alta cerrada su DTO social es `strict` y lo rechaza con
   * `validation_error` (`contract-mirror/contract/social-auth-v1.json` →
   * `endpoints.google_register.request_notes.email`). Por eso este campo se
   * manda **sólo** cuando la capability leída es `true` y no hay invitación; con
   * invitación manda la invitación y un email distinto es
   * `registration_not_available`.
   *
   * ⚠️ **Declarado, NO verificado y NO autoridad**: no enlaza, no fusiona ni
   * recupera una cuenta existente. Y **nunca sale de la credencial de Google**:
   * `provider_email` está en `forbidden_client_fields` del contrato, y este
   * front no decodifica el `id_token` en ningún punto. Prellenarlo desde el
   * proveedor sería un cambio de contrato posterior (D-R16, opción 2).
   */
  email?: string;
  first_name: string;
  last_name: string;
}

export type FacebookPurpose = 'login' | 'register';

export interface FacebookRegisterStartRequest {
  invitation_token: string;
  first_name: string;
  last_name: string;
}

export interface FacebookStartResponse {
  authorization_url: string;
  expires_at: string;
}

export interface FacebookCompleteRequest {
  state: string;
  code: string;
}

export interface RecoveryRequestResponse {
  accepted: true;
}

export interface RecoveryCompleteResponse {
  completed: true;
}

/**
 * Tipos de texto legal que el dueño sirve en `GET /api/legal/:kind`.
 * LEGAL-3.0.0 (AF1): `terminos_uso` y `aviso_privacidad_simplificado` entran
 * ANTES de que el dueño los publique, para que el front servido no los rechace.
 */
export type LegalTextKind = 'aviso_privacidad' | 'aviso_privacidad_simplificado' | 'terminos_uso';

/** Un par exacto {versión, huella} de un texto legal, como lo publica el dueño. */
export interface LegalTextPair {
  version: string;
  hash: string;
}

/**
 * GET/POST /api/legal/acceptance (AB1, DISENO_AB1.md §3): exactamente tres
 * claves. Con el paquete 3.0.0 apagado: `{required:false, aviso:null, terminos:null}`.
 */
export interface LegalAcceptanceResponse {
  required: boolean;
  aviso: LegalTextPair | null;
  terminos: LegalTextPair | null;
}

/**
 * Cuerpo estricto del POST de aceptación y del campo opcional `legal_acceptance`
 * de las tres altas (`/auth/register`, `/auth/google/register`,
 * `/auth/google/continue`, AB1): el par vigente de cada documento y la
 * declaración 18+.
 */
export interface LegalAcceptanceRequest {
  aviso_version: string;
  aviso_hash: string;
  terminos_version: string;
  terminos_hash: string;
  adult_declaration: true;
}

/** GET /api/legal/:kind → texto vigente verificado por el owner. */
export interface LegalTextResponse {
  legal_text: {
    kind: LegalTextKind;
    version: string;
    hash: string;
    effective_from: string;
    body: string;
  };
}

// ─── Config (routes/config.js) ─────────────────────────────

/** GET /api/config. */
export interface AppConfig {
  version: string;
  currency: string;
  stripe_publishable_key: string | undefined;
  mesa_hold_seconds: number;
  payment_hold_seconds: number;
  invitation_expiry_seconds: number;
  /**
   * C3 · **`null` es la ausencia EXPLÍCITA de vencimiento**, no un dato que
   * falta: con el dinero apagado la selección de consumos no vence y el dueño lo
   * declara así (`contract-mirror/routes/config.js:79-81`). Un número grande
   * sería una mentira redonda —el front mostraría una cuenta regresiva que no
   * existe— y ésa es la diferencia que la decisión de Mati pide declarar en el
   * contrato.
   */
  item_lock_seconds: number | null;
  features: {
    /** Runtime-only: el decoder fail-closed vive en `nativeWallets.ts`. */
    apple_pay?: unknown;
    /** Runtime-only: el decoder fail-closed vive en `nativeWallets.ts`. */
    google_pay?: unknown;
    stp_dispersal: boolean;
    ocr_real: boolean;
    /** Runtime-only: el decoder cerrado vive en `socialAuth.ts`. */
    social_auth?: unknown;
    account_email_change?: unknown;
    /** Runtime-only: sólo `registration_required:false` habilita alta social. */
    account_birth_date?: unknown;
    /**
     * C2b · `{ supported, public_registration }`. **`unknown` por el mismo
     * motivo que sus vecinos:** el espejo declara lo que la FUENTE tiene, no lo
     * que el DESPLEGADO devuelve, y este bloque puede faltar entero (backend
     * anterior a C2b). Se lee con `decodeSignup` en `./socialAuth.ts`, que exige
     * las dos claves exactas y falla a **alta cerrada**.
     *
     * Opcional porque su ausencia ES contrato: `signup_gate.capability_publicada.absent_means`
     * dice «backend anterior a C2b: se asume alta CERRADA».
     */
    signup?: unknown;
    /** AF-17 · v2.92.0 · «Continuar con Google»; se decodifica en `socialAuth.ts`. */
    google_continue?: unknown;
    /** AF-GOOGLE-REDIRECT · v2.136.0 · «Entrar» con Google en la misma pestaña. */
    google_redirect?: unknown;
    /** AF-GOOGLE-ALTA-REDIRECT · v2.138.0 · «Crea tu cuenta» con Google en la misma pestaña. */
    google_redirect_signup?: unknown;
    /** AF-VINCULAR-GOOGLE · App Backend v2.141.0 · `{ supported, enabled }`, igual que la fase 1. */
    google_redirect_link?: unknown;
    /** D268 · S-02 · App Backend v2.178.0 · `{ supported: true }`: el canje del redirect atado al navegador. */
    google_redirect_binding?: unknown;
    /** AF-USUARIO-ARROBA · v2.137.0 · el @usuario; se decodifica en `username.ts`. */
    username?: unknown;
    /** D457 · ausencia/malformación cierra grants; revocar es independiente. */
    foto_perfil_no_amigos?: unknown;
    /**
     * AF-BORRAR-MESAS · D238/D239 · v2.169.0 · «borrar de la app» (ocultar por
     * persona). Se decodifica cerrado en `ocultar.ts`; ausente = sin gesto.
     */
    hide_from_app?: unknown;
    /** AF-VIAJES · D242 · v2.171.0 · `{ supported, enabled }`; se decodifica cerrado en `viajes.ts`. */
    viajes?: unknown;
    /** D464 · D466 · v2.193.0 · la foto del ticket; se decodifica cerrada en `fotoDelTicket.ts`. Hoy, ausente. */
    ticket_image?: unknown;
    /**
     * OLA 5 (v2.31.0) · capability del riel saldo. **Sin tipar a propósito.**
     *
     * Tiparla como `{ enabled: boolean; account_activity: boolean }` haría que
     * el compilador afirme una forma que sólo se puede verificar en runtime: la
     * respuesta viene de un backend que puede ser de otra versión. `unknown`
     * obliga a pasar por `readWalletRail` (`walletRail.ts`), que valida el
     * conjunto CERRADO de claves y falla cerrado.
     *
     * Opcional porque su ausencia es contrato: backend previo a OLA 5 → riel
     * APAGADO.
     */
    wallet_rail?: unknown;
    /**
     * 🔴 `D-FF-2-BIS` · modo monetario global. **`unknown` A PROPÓSITO, Y ES
     * PERMANENTE — no un placeholder hasta espejar.**
     *
     * El espejo YA trajo la forma (`contract-mirror/services/moneyRail.js`,
     * commit `0ce21f4`): `{ mode, payments_enabled, real_money }`. **Y aun así
     * no se tipa.**
     *
     * ⚠️ **Porque el espejo declara lo que la FUENTE tiene, no lo que el
     * DESPLEGADO devuelve.** Tiparlo haría que el compilador avale una forma que
     * sólo el runtime puede confirmar, y después `readMoneyRail` estaría
     * validando algo que el tipo ya dio por cierto — o sea una validación que
     * nadie va a mantener.
     *
     * 🔴 **No es una precaución teórica: pasó el 2026-08-10.** El backend
     * desplegó `money_rail` en producción **tres días antes** de que su contrato
     * lo declarara. En esa ventana un tipo optimista habría afirmado una forma
     * que el espejo no tenía, y uno pesimista habría negado una que ya estaba
     * viva. `unknown` no afirma ninguna de las dos.
     *
     * Es exactamente el tratamiento de `wallet_rail`, y por el mismo motivo.
     *
     * **Se lee con `readMoneyRail` (`./moneyRail.ts`), que valida el conjunto
     * CERRADO de claves y falla cerrado sobre la SUPERFICIE DE TARJETA: si no se
     * determina `real_money`, no se ofrece escribir un número.**
     */
    money_rail?: unknown;
    /**
     * `ocr` · capability del lector de tickets (`services/ocrRail.js`, espejado
     * en `a8611ec`). **`unknown` por el mismo motivo que sus dos vecinos:** el
     * espejo declara lo que la FUENTE tiene, no lo que el DESPLEGADO devuelve.
     *
     * Publica `mode`, `credentials_present`, `accepted_mime_types` y
     * `provider_mime_types`. **Se lee con `readOcrRail` (`./ocrRail.ts`)**, que
     * construye el `accept` del selector de archivos desde el dueño del
     * contrato en vez de una lista escrita a mano — que ya se desincronizó una
     * vez y por eso el emisor publicó esto.
     */
    ocr?: unknown;
    /** Identidad propia editable; siempre se valida en runtime y falla cerrada. */
    profile_identity?: unknown;
    /** Detalle privado de faltante; siempre se valida en runtime y falla cerrado. */
    settlement_shortfall_detail?: unknown;
  };
}

/**
 * `POST /api/invitations/accept-link` (v2.32.0). Requiere sesión.
 *
 * `joined` viene siempre `true` en el 200 — el rechazo es un status, no un
 * booleano—, pero se decodifica igual: un 2xx malformado no acredita que la
 * inscripción haya ocurrido, y de eso depende que la persona pueda pagar.
 */
export interface AcceptInvitationLinkResponse {
  joined: true;
  mesa_code: string;
}

// ─── Cuenta (routes/account.js) ────────────────────────────

/** GET /api/account/balance (G-03: no expone held_balance_cents). */
/** GET /api/account/balance (v2.21 suma retenido + disponible — G-03). */
export interface BalanceResponse {
  balance_cents: number;
  balance_display: string;
  /** Retenido en garantías wallet activas (G-03, v2.21). */
  held_balance_cents: number;
  held_balance_display: string;
  /** balance − held, computado server-side (misma resta que el 402). */
  available_cents: number;
  available_display: string;
  clabe: string | null;
  currency: string;
}

// ─── Restaurantes (routes/restaurants.js — G-01, v2.21) ────

/** Público de cara al comensal; espeja el shape de GET /mesas/:code → restaurant. */
export interface Restaurant {
  id: string;
  name: string;
  category: string;
  /** Nullable en la DB (verificado en vivo: el restaurante demo lo tiene NULL). */
  address: string | null;
}

/** GET /api/restaurants/:id → 200. 404 `restaurant_not_found` (también para no-active y uuid malformado). */
export interface RestaurantResponse {
  restaurant: Restaurant;
}

/** POST /api/restaurants/resolve · identidad privada derivada del ticket. */
export interface RestaurantResolutionRequest {
  name?: string;
  rfc?: string;
  fallback_key?: string;
  /** D504 · D511 · la dirección que publicó la lectura, tal cual. El dueño la guarda sólo en el privado y no la devuelve. */
  address?: OcrLocalAddress;
}

export interface RestaurantResolutionResponse {
  restaurant: Restaurant;
  /** true: registro privado del usuario, sin pagos ni garantía. */
  record_only: boolean;
}

/** Tipos de wallet_transactions (schemas walletTxQuery). */
export type WalletTxType =
  | 'topup_oxxo'
  | 'topup_card'
  | 'topup_spei'
  | 'transfer_in'
  | 'transfer_out'
  | 'payment_mesa'
  | 'refund_mesa'
  | 'tip_received'
  | 'tip_payout'
  | 'adjustment_credit'
  | 'adjustment_debit';

/** Elemento de GET /api/account/wallet-transactions. */
export interface WalletTransaction {
  id: string;
  type: WalletTxType;
  amount_cents: number;
  amount_display: string;
  sign: 'credit' | 'debit';
  balance_after_cents: number;
  balance_after_display: string;
  related: { type: string; id: string } | null;
  description: string | null;
  metadata: unknown;
  date: string;
}

export interface WalletTransactionsResponse {
  transactions: WalletTransaction[];
  limit: number;
  offset: number;
}

/**
 * Elemento de GET /api/account/history — **un pago propio**, no una mesa.
 *
 * 🔴 La granularidad es UN RENGLÓN POR PAGO y el emisor la fijó con test
 * (backend v2.42.0): esta misma respuesta alimenta `PagosScreen`, que es
 * superficie card-only ratificada. Dos pagos a la misma mesa son dos renglones,
 * y agruparlos es trabajo del front — `groupByMesa()` ya lo hace. No pedir que
 * el contrato agrupe.
 */
export interface HistoryEntry {
  id: string;
  amount_cents: number;
  date: string;
  mesa_code: string;
  /**
   * Aditivo en v2.42.0. Sin esto el front no podía saber si la mesa de un pago
   * sigue viva, y pintaba mesas abiertas bajo un encabezado de mes como si ya
   * hubieran terminado.
   */
  mesa_status: MesaStatus;
  restaurant: string;
  category: string;
}

export interface HistoryResponse {
  history: HistoryEntry[];
  limit: number;
  offset: number;
}

/** Detalle owner-only de un pago propio (`GET /account/movements/:id`). */
export interface MovementDetailItem {
  ticket_crop?: CajaDelTicket;
  name: string;
  price_cents: number;
  quantity: number;
  category: string;
  /** En consumo: importe/fracción realmente cobrados. En igual: null. */
  amount_cents: number | null;
  fraction_bps: number | null;
  /**
   * v2.68: porción que la persona DECLARÓ en partes iguales. Es informativa,
   * nunca un importe ni una tenencia; consumo e históricos anteriores usan null.
   */
  declared_fraction_bps: 2500 | 3333 | 5000 | 6667 | 7500 | 10000 | null;
}

export interface MovementDetailResponse {
  id: string;
  restaurant: { name: string; category: string };
  mesa: { code: string };
  date: string;
  payment_type: PaymentType;
  method: { brand: string; bank: string | null; last_four: string } | null;
  items: MovementDetailItem[];
  items_amount_cents: number;
  tip_amount_cents: number;
  gross_amount_cents: number;
  fee_amount_cents: number;
  status: string;
}

// ─── Mesas (routes/mesas.js) ───────────────────────────────

/**
 * Estados reales de mesa (`utils/stateMachine.js` — `TRANSITIONS.mesa`).
 *
 * 🔴 **`dispersed` FALTABA, y faltaba desde siempre** (encontrado en la ORDEN
 * 2-A, 2026-08-07). Es el terminal del flujo legacy sin garantía y está en la
 * FSM del dueño desde antes de este espejo; acá el union tenía once estados y
 * la máquina tiene doce. Nadie lo notó porque **ningún gate comparaba las dos
 * listas**: TypeScript no valida contra el backend, y un `status` que el tipo
 * no declara igual llega en runtime. El MVP card-only no crea mesas que lo
 * alcancen, pero una mesa histórica sí puede estar ahí — y desde v2.48.0 el
 * emisor lo clasifica explícitamente en `replayable`.
 *
 * Ahora hay gate: `mesaStatus.mirror.test.ts` compara este union contra las
 * claves de `TRANSITIONS.mesa` del espejo, en las dos direcciones.
 */
export type MesaStatus =
  | 'pending_auth'
  | 'open'
  | 'partially_paid'
  | 'fully_paid'
  | 'expired'
  | 'settling'
  | 'settled'
  | 'dispersing'
  | 'completed'
  | 'auth_failed'
  | 'cancelled'
  /** Legacy: flujo viejo sin garantía. Terminal. */
  | 'dispersed';

/** El union de arriba, como valor — para verificarlo y para iterarlo. */
export const MESA_STATUSES: readonly MesaStatus[] = [
  'pending_auth', 'open', 'partially_paid', 'fully_paid', 'expired',
  'settling', 'settled', 'dispersing', 'completed', 'auth_failed',
  'cancelled', 'dispersed',
];

export type ItemStatus = 'available' | 'locked' | 'paid' | 'released';

// ─── Reconciliación de una creación (v2.47.0 · orden 1B del dueño) ─────────
//
// `GET /api/mesas/creations/:idempotency_key` — la evidencia EXACTA de una
// apertura ambigua, resuelta por `(opener_user_id, idempotency_key)`. Es la
// respuesta del dueño al P0 que este front contuvo: acreditar una creación
// por el NOMBRE del restaurante, y —peor— leer la ausencia en `/mesas/open`
// como prueba de que no existía, cuando una mesa en `pending_auth` no se
// lista ahí.
//
// 🔴 De SOLO LECTURA. El dueño NO reusó `mesaReplayResponse` porque ésa
// reconduce holds contra Stripe: *"consultar no puede mover un centavo"*.
// Diagnóstico y acción, separados.

/** Los `outcome` del contrato. Cualquier otro valor NO se interpreta. */
export type MesaCreationOutcome =
  /** No hay creación con esa clave para este opener. */
  | 'not_found'
  /** La mesa quedó en `pending_auth`: existe, con su hold sin autorizar. */
  | 'requires_action'
  | 'open'
  | 'partially_paid'
  /** `auth_failed | cancelled | expired`: la creación terminó y está muerta. */
  | 'terminal'
  /**
   * `fully_paid | settling | settled | dispersing | completed | dispersed`:
   * la mesa avanzó más allá de la apertura. Desde v2.48.0 el grupo es
   * EXHAUSTIVO y declarado — `dispersed` caía acá por descarte y sin test.
   */
  | 'replayable'
  /** La misma clave con OTRA intención económica. Llega SIN datos de mesa. */
  | 'payload_hash_conflict'
  /**
   * v2.48.0 · un estado de mesa que la matriz del emisor NO clasifica. **No
   * es un error: es el emisor negándose a inventar una etiqueta.** Nunca
   * libera el journal ni habilita acción — no saber no es saber que no.
   */
  | 'unknown';

/**
 * La matriz `status → outcome` del emisor (`routes/mesas.js`,
 * `CREACION_OUTCOMES`), replicada para **verificar coherencia**, no para
 * decidir: si el emisor dice `open` sobre una mesa `pending_auth`, la
 * respuesta se contradice y no acredita nada. Donde esta réplica no conoce el
 * estado, manda el emisor: es la autoridad sobre su propia máquina.
 */
export const MESA_CREATION_OUTCOME_BY_STATUS: Readonly<Record<MesaStatus, MesaCreationOutcome>> = {
  pending_auth: 'requires_action',
  open: 'open',
  partially_paid: 'partially_paid',
  auth_failed: 'terminal',
  cancelled: 'terminal',
  expired: 'terminal',
  fully_paid: 'replayable',
  settling: 'replayable',
  settled: 'replayable',
  dispersing: 'replayable',
  completed: 'replayable',
  dispersed: 'replayable',
};

/** Resultado ya decodificado. `mesa` es `null` en las ramas sin datos. */
export interface MesaCreationLookup {
  readonly found: boolean;
  readonly outcome: MesaCreationOutcome;
  /**
   * Lo dice el CONTRATO, no se deduce. `true` en `requires_action` (repetir el
   * POST reconduce el hold y devuelve `client_secret`) y también en el 404
   * `not_found` (si no hay nada creado, repetir con la misma clave crea por
   * primera vez, y si el 404 mintió, B-06 devuelve la mesa existente en vez de
   * abrir una segunda).
   */
  readonly retryWithSameKey: boolean;
  readonly mesa: {
    readonly code: string;
    readonly status: MesaStatus;
    /** ⚠️ El contrato lo manda como STRING (bigint del driver). Acá, entero. */
    readonly totalCents: number;
  } | null;
  readonly guarantee: {
    readonly method: string | null;
    readonly authorized: boolean;
    /** UUID interno owner-only; nunca el `pm_` de Stripe. */
    readonly savedPaymentMethodId: string | null;
  } | null;
}

/** Elemento de GET /api/mesas/open. */
export interface OpenMesa {
  id: string;
  code: string;
  full_name: string;
  restaurant: { name: string; category: string };
  total_cents: number;
  paid_amount_cents: number;
  pct_paid: number;
  status: MesaStatus;
  expires_at: string;
  /**
   * AF-18 · aditivos del dueño v2.93.0. `unknown` A PROPÓSITO: contra un
   * backend 2.92.0 no vienen, y cualquier forma rara se descarta en
   * `utils/labels.ts` campo por campo. Nunca se leen directo.
   */
  participants_count?: unknown;
  my_status?: unknown;
  my_paid_cents?: unknown;
  /**
   * Decisión 76 · aditivos del dueño v2.134.0 (wire §5): lo ELEGIDO de la mesa
   * sobre el total, la misma cifra que adentro. Contra un dueño anterior no
   * vienen; se leen campo por campo en `asignadoDeMesaAbierta`.
   */
  division_mode?: unknown;
  assigned_cents?: unknown;
  assignment_complete?: unknown;
}

export interface OpenMesasResponse {
  mesas: OpenMesa[];
}

/** Ítem dentro de GET /api/mesas/:code. */
export interface MesaItem {
  ticket_crop?: CajaDelTicket;
  id: string;
  name: string;
  category: string;
  price_cents: number;
  quantity: number;
  /** v2.18: 'paid' SOLO cuando el ítem está 100% pagado (fracciones). */
  status: ItemStatus;
  /** v2.18 (fracciones): bps disponibles del ítem (0..10000). */
  remaining_bps: number;
  /** v2.18 (fracciones): MI tenencia en bps (locked+paid). */
  my_bps: number;
  locked_by_me: boolean;
  lock_expires_at: string | null;
  /**
   * AF-29 · v2.103.0 (G-40) · aditivos y OPCIONALES: el backend servido hoy no
   * los manda. `my_paid_bps` = lo mío ya pagado; `my_releasable_bps` = lo que
   * `items/release` soltaría ahora. Se leen sólo con `bpsValido`: un valor raro
   * cuenta como ausente y rige la regla anterior (cero pagos en la mesa).
   */
  my_paid_bps?: unknown;
  my_releasable_bps?: unknown;
  /**
   * Decisión 79 · dueño v2.134.0 (`docs/MESA_COMPARTIDA_D79_WIRE.md` §1):
   * cuánto queda por elegir del plato en «igual» sumando lo que declararon
   * TODOS (incluido lo propio), sin identidades. Entero 0..10000 sólo si la
   * mesa admite selección informativa; `null` en cualquier otra. `unknown`
   * A PROPÓSITO: se lee sólo con `restanteInformativo`.
   */
  informative_remaining_bps?: unknown;
  /**
   * D622 · D628 · App Backend 2.218.5, con `members_version=2`
   * (`contract/mesa-miembros-v1.json`): las iniciales de quienes tienen una
   * parte del plato y cuántos más. `unknown` A PROPÓSITO: se leen sólo con
   * `leerEligieron` (`miembros.ts`).
   */
  picked_by?: unknown;
  picked_by_more?: unknown;
}

/** v2.68: pedido de fracción natural (2500|3333|5000|6667|7500|10000). */
export interface FractionRequest {
  item_id: string;
  fraction_bps: number;
}

/** V04 · lock por fracción natural 1/n. Exclusivo con `fraction_bps`. */
export type LockFractionRequest = FractionRequest | {
  item_id: string;
  fraction_denominator: number;
};

/** Slot de división igualitaria (GET /api/mesas/:code, division_slots). */
export interface DivisionSlot {
  slot_index: number;
  amount_cents: number;
  amount_display: string;
  status: 'available' | 'claimed' | 'paid';
  /**
   * v2.25 (B-06 §4.3): ¿este casillero es MÍO? Sin esto nadie podía detectar
   * el doble cobro. El backend solo lo marca sobre casilleros TOMADOS
   * (`claimed`/`paid`) y jamás expone de quién es el ajeno.
   */
  claimed_by_me?: boolean;
}

/** Staff activo (GET /api/mesas/:code → active_staff). */
export interface ActiveStaff {
  id: string;
  display_name: string;
  role: string;
}

/** GET /api/mesas/:code → mesa. */
export interface MesaDetail {
  /** Datos opcionales del dueño, validados antes de mostrar la foto. */
  ticket_image?: unknown;
  id: string;
  code: string;
  full_name: string;
  restaurant: { id: string; name: string; category: string; address: string | null };
  total_cents: number;
  total_display: string;
  paid_amount_cents: number;
  tip_amount_cents: number;
  /** D7 (v2.17): base partes-iguales de la propina — round(total ÷ N). */
  tip_base_cents: number;
  division_mode: 'consumo' | 'igual';
  expected_participants: number;
  /** V04 · N explícito de creación; `null` en mesas históricas sin proveniencia. */
  original_participants: number | null;
  status: MesaStatus;
  expires_at: string;
  /**
   * C3 · ¿esta mesa tiene garantía? El dueño lo publica junto a `status`
   * (`contract-mirror/routes/mesas.js:193-216`).
   *
   * ⚠️ **NO es el discriminador del cierre sin cobros.** Existen mesas legacy
   * con `guarantee_mode:false` que vencieron por el camino monetario de siempre;
   * el propio dueño exige tres condiciones para derivar el motivo, y una de
   * ellas —su marca interna— no se publica. Para saber si una mesa cerró sin
   * cobros se lee `closure_reason`, nunca esto. Ver `mesaCierreView`.
   *
   * Opcional porque un backend anterior a C3 no lo manda.
   */
  guarantee_mode?: boolean;
  /**
   * C3 · **el discriminador**: por qué cerró una mesa sin cobros.
   *
   * `'all_items_selected'` (se seleccionaron todos los consumos) o `'time'` (las
   * cinco horas), y desde v2.113.0 `'closed_by_organizer'` (AF-34, n98). Ausente
   * o `null` ⇒ cierre monetario de siempre. Conjunto cerrado declarado por el
   * dueño: cualquier otro valor se trata como cierre monetario.
   */
  closure_reason?: string | null;
  /** v2.123.0 · capability runtime de la persistencia informativa. */
  informative_selection_capability?: unknown;
  items: MesaItem[];
  division_slots?: DivisionSlot[];
  active_staff: ActiveStaff[];
  my_role: 'opener' | 'participant' | 'guest' | null;
  /**
   * D209 · App Backend 2.156.0 (`mesa_detail` de `ocr-merchant-v2.json`): el
   * subtotal y el IVA del ticket, sólo cuando la fila guardada es válida y
   * `total_cents` es el total impreso. Si no, la clave no viene.
   * L1 · con `totals_version=2` (App Backend 2.165.0): también cuando
   * `total_cents` es el subtotal (IVA agregado, D215).
   */
  ticket_totals?: TicketTotals;
  /**
   * D218 · D224 · con `adjustments_version=2`: los descuentos y los cargos por
   * servicio impresos, sólo si la mesa no se editó (`total_cents` es la suma de
   * los ítems del recibo). Una fila v2 trae además `ticket_totals`.
   */
  ticket_adjustments?: TicketAdjustment[];
  /**
   * D344 · App Backend 2.186.0, con `share_version=1` (`contract/mesa-mi-parte-v1.json`):
   * la propina que fijó el organizador, los totales de la mesa y la parte de
   * quien mira. Vienen las tres juntas (en null con la garantía) o ninguna.
   * `unknown` A PROPÓSITO: se leen sólo con `leerParteDelDetalle` (`miParte.ts`),
   * que valida cada una y, si algo no cierra, la cuenta como ausente.
   */
  tip_setting?: unknown;
  share_totals?: unknown;
  my_share?: unknown;
  /**
   * D622 · D628 · App Backend 2.218.5, con `members_version=2`: cuántos se
   * sumaron, sus iniciales y el estado de selección disponible. `unknown` A PROPÓSITO: se lee sólo con
   * `leerMiembros` (`miembros.ts`).
   */
  members?: unknown;
}

export interface MesaDetailResponse {
  mesa: MesaDetail;
}

// ─── Selección informativa v2 (routes/mesas.js) ───────────

export const INFORMATIVE_SELECTION_CONTRACT = 'payme.app.informative-selections/v2' as const;
/**
 * Dominio cerrado del dueño (v2.124.0, AB-FRACCIONES-IGUAL, Decisión de Mati
 * e9aa0450…): 1/k para k = 1..20 en bps truncados —el tope de la porción;
 * desde App Backend 2.187.0 (D375) una mesa admite 50 personas y esto sigue en
 * 20— más 6667 y 7500 históricos. Es el enum de
 * `contract/informative-selections-v2.schema.json` espejado; cuáles valen para
 * ESTA mesa lo decide N (`original_participants`), no este set.
 */
export const INFORMATIVE_FRACTION_BPS = [
  500, 526, 555, 588, 625, 666, 714, 769, 833, 909, 1000, 1111, 1250, 1428, 1666, 2000,
  2500, 3333, 5000, 6667, 7500, 10000,
] as const;
export type InformativeFractionBps = typeof INFORMATIVE_FRACTION_BPS[number];
/** Las seis de antes: lo único que el dueño admite cuando la mesa no registró N. */
export const INFORMATIVE_LEGACY_BPS = [2500, 3333, 5000, 6667, 7500, 10000] as const;

export interface InformativeSelectionItem {
  item_id: string;
  declared_fraction_bps: InformativeFractionBps;
}

export interface InformativeSelectionCapability {
  contract: typeof INFORMATIVE_SELECTION_CONTRACT;
  supported: boolean;
  mutable: boolean;
}

export interface InformativeSelectionResponse {
  contract: typeof INFORMATIVE_SELECTION_CONTRACT;
  mesa: {
    code: string;
    division_mode: 'igual';
    status: string;
    mutable: boolean;
    closure_reason: string | null;
  };
  selection: {
    source: 'informative';
    items: InformativeSelectionItem[];
    updated_at: string | null;
  };
  coverage: { all_items_selected: boolean };
}

export const SELECTION_CLOSURE_CONTRACT = 'payme.app.selection-closure/v1' as const;
export interface SelectionClosureConfirmation {
  readonly contract: typeof SELECTION_CLOSURE_CONTRACT;
  readonly revision: string;
  readonly confirmed: true;
}
export interface SelectionClosureChallenge {
  readonly contract: typeof SELECTION_CLOSURE_CONTRACT;
  readonly revision: string;
  readonly mesa_code: string;
  readonly division_mode: 'consumo' | 'igual';
  readonly would_close: true;
  readonly valid_until: string;
}

export interface ReplaceInformativeSelectionRequest {
  items: InformativeSelectionItem[];
  confirm_closure: true;
  closure_confirmation?: SelectionClosureConfirmation;
}

/** POST /api/mesas — request (schemas.createMesa, A-1 + D4 v2.16). */
export interface CreateMesaRequest {
  restaurant_id: string;
  total_cents: number;
  division_mode: 'consumo' | 'igual';
  expected_participants: number;
  /** V07 · etiqueta privada de esta mesa; nunca renombra el restaurante. */
  restaurant_label?: string;
  /**
   * C3 · `'none'` es la mesa sin garantía, y **sólo existe con el dinero
   * apagado**: con el riel vivo el dueño la rechaza con `409 guarantee_required`
   * (`contract-mirror/routes/mesas.js:243-250`). Su refine exige además CERO
   * fuentes de pago y no pide `idempotency_key`.
   */
  guarantee_method: 'card' | 'wallet' | 'none';
  /** Tarjeta NUEVA: pm_… creado por Stripe Elements. */
  stripe_payment_method_id?: string;
  /** D4 (v2.16): tarjeta GUARDADA — uuid de payment_methods. */
  payment_method_id?: string;
  /** D4 (v2.16): guardar la tarjeta nueva tipeada (default false). */
  save_payment_method?: boolean;
  items: Array<{ name: string; category?: string; price_cents: number; quantity: number }>;
  /**
   * B-06 (v2.25, aditivo): sin esto, perder la respuesta de una mesa YA
   * creada y reintentar generaba una SEGUNDA mesa con una segunda garantía
   * — que se liquida sola a los 30 min y captura el total (doble cobro real),
   * además de emitir eventos de facturación inexistente al dashboard.
   */
  idempotency_key: string;
  /**
   * AF-ORIGEN-POR-PLATO · decisión 141 · el `receipt` del último escaneo, tal
   * cual lo mandó el OCR (`z.string().max(16384).nullish()` en el dueño). Con
   * él el servidor decide el origen de cada plato; no entra en la identidad
   * económica (`PAYLOAD_KEYS.create_mesa`). Sin escaneo no viaja.
   */
  ocr_receipt?: string;
}

/** POST /api/mesas → 201 (garantía A-1). */
export interface CreateMesaResponse {
  mesa: {
    id: string;
    code: string;
    total_cents: number;
    division_mode: 'consumo' | 'igual';
    expected_participants: number;
    original_participants: number | null;
    status: MesaStatus;
    expires_at: string;
    created_at: string;
  };
  guarantee: {
    /**
     * C3 · `'none'` acompaña a la mesa sin garantía y **siempre viene con
     * `status:'none'`**: el dueño responde ese par junto (`contract-mirror/routes/mesas.js:663-671`),
     * antes de tocar Stripe. No es una garantía a medio autorizar: es la
     * ausencia declarada de garantía.
     */
    method: 'card' | 'wallet' | 'none';
    status: 'open' | 'requires_action' | 'none';
    client_secret?: string;
    /**
     * v2.24 (Stripe Connect): si el hold vive en la cuenta del restaurante,
     * el 3DS SOLO se confirma inicializando Stripe.js con `{ stripeAccount }`.
     * Ausente = hold de plataforma, como siempre.
     */
    connected_account_id?: string;
  };
}

/** POST /api/mesas/:code/items/lock → 200. */
export interface LockItemsResponse {
  locked: string[];
  /** v2.18: lo efectivamente reclamado (la tolerancia puede ajustar bps). */
  claims: FractionRequest[];
  lock_token: string;
  /**
   * `null` = la selección NO vence: mesa sin garantía o dinero apagado
   * (`contract-mirror/routes/mesas.js:1414-1421`, desde C3). Decía `string` y
   * era falso contra el dueño; nadie lo notó porque ninguna pantalla lee este
   * campo (sólo `lock_token`). AF-21 lo corrige al alinear el mock.
   */
  lock_expires_at: string | null;
  /**
   * C3 · sólo cuando ESTA selección cerró la mesa sin cobros
   * (`contract-mirror/routes/mesas.js`, `cerradaPorSeleccion`): `'expired'` y
   * `'all_items_selected'`. F-2 los lee con `cerroPorSeleccion`.
   */
  mesa_status?: unknown;
  closure_reason?: unknown;
}

export type PaymentType = 'card' | 'apple_pay' | 'google_pay' | 'wallet';

/** POST /api/mesas/:code/pay — request (schemas.payMesa + D4 v2.16). */
export interface PayMesaRequest {
  /** Tarjeta GUARDADA: uuid de payment_methods. */
  payment_method_id?: string;
  /** Tarjeta NUEVA (pm_… de Elements) o wallets (apple/google). */
  stripe_payment_method_id?: string;
  /** D4 (v2.16): guardar la tarjeta nueva tipeada (default false). */
  save_payment_method?: boolean;
  payment_type: PaymentType;
  /** Legacy (enteros). En igualdad nueva se prefiere `items` para conservar la declaración. */
  item_ids?: string[];
  /** v2.18/v2.68: fracción cobrada en consumo o declarada en igualdad. EXCLUYENTE con item_ids. */
  items?: FractionRequest[];
  lock_tokens?: string[];
  /** D7 (v2.17): monto a mano. EXCLUYENTE con tip_bps (ambos → 400). */
  tip_cents?: number;
  /** D7 (v2.17): 0–10000 = 0–100% de tu parte (total ÷ N); computa el server. */
  tip_bps?: number;
  tip_to_staff_id?: string;
  idempotency_key: string;
}

/** POST /api/mesas/:code/pay → 201 (rama wallet o rama tarjeta). */
export interface PayMesaResponse {
  /**
   * v2.25 (B-06): `true` cuando la respuesta es un REPLAY de la misma clave
   * de idempotencia — el cobro ya había ocurrido y NO se cobró de nuevo.
   */
  idempotent?: boolean;
  attempt: {
    id: string;
    gross_amount_cents: number;
    /** D7 (v2.17): la propina EXACTA computada por el server. */
    tip_cents?: number;
    /** v2.18: recibo de fracciones cobradas (solo consumo). */
    items?: Array<{ item_id: string; fraction_bps: number; amount_cents: number }>;
    gross_display?: string;
    /** El replay unificado puede serializar `null`; el guard lo elimina. */
    client_secret?: string | null;
    /**
     * Solo en el REPLAY idempotente: ahí el backend devuelve la fila cruda del
     * attempt, donde el secreto se llama así y no viene `requires_action`
     * (se deriva de `status`). Ver `findExistingAttempt` en el espejo.
     */
    stripe_client_secret?: string | null;
    status: string;
    stripe_status?: string;
    requires_action?: boolean;
    payment_type?: PaymentType;
    /**
     * v2.24 (Stripe Connect · direct charge): el PaymentIntent vive en la
     * cuenta del restaurante, así que el 3DS se confirma con Stripe.js
     * inicializado con `{ stripeAccount: connected_account_id }`. Viene
     * también en el replay idempotente. Ausente es contrato incompleto: el
     * owner card-only actual falla cerrado y no degrada a plataforma.
     *
     * OJO (contrato v2.24): en este riel el backend IGNORA
     * `save_payment_method` — guardar la tarjeta ahí la dejaría en la bóveda
     * del restaurante. El cobro es normal; la tarjeta no queda guardada.
     */
    connected_account_id?: string;
    /**
     * G-10 (pivote a Stripe Connect, 2026-07-24): en pagos con TARJETA el
     * merchant of record es el RESTAURANTE. Este es el descriptor que el
     * comensal ve en el resumen de su tarjeta — lo define la cuenta Connect
     * del restaurante, así que solo el backend lo conoce.
     *
     * TODAVÍA NO ESTÁ EN EL CONTRATO (backend v2.21.0 no lo expone): forma
     * acordada con Mati, hoy solo la sirve el mock. En real llega
     * `undefined` y la UI degrada sin el sub-texto — el "Cobrado por" sale
     * igual del `restaurant.name`, que sí es contrato.
     */
    statement_descriptor?: string | null;
  };
}

/** POST /api/mesas/:code/invitations (type 'link') → 201. */
export interface CreateInvitationResponse {
  /** `true` cuando el backend replaya la invitación creada con la misma key. */
  idempotent?: boolean;
  invitation: {
    id: string;
    invitation_type: 'link' | 'in_app';
    /** El replay de la misma key puede devolver la autoridad ya vencida. */
    status: 'pending' | 'expired';
    expires_at: string;
    created_at: string;
  };
  link?: string;
}

// ─── OCR (routes/ocr.js) ───────────────────────────────────

export type OcrCategory = 'italian' | 'japanese' | 'mexican' | 'cafe' | 'other';
export type OcrWarning =
  | 'no_items_found'
  | 'low_confidence_items'
  | 'total_mismatch'
  | 'provider_error'
  /**
   * AF-NOCHE-COMANDA · App Backend 2.161.0 (`warnings_v2` de
   * `ocr-merchant-v2.json`): la foto tiene renglones y ningún precio, una
   * comanda de cocina. Sólo con `contract_version=2` y `warnings_version=2`
   * negociados; siempre junto a `no_items_found` y con cero ítems.
   */
  | 'no_prices_found'
  /**
   * D484 · D486 · App Backend 2.196.0 (`contract/ocr-pages-v1.json`), sólo con
   * `pages_version=1` negociado: no se pudo saber con el TOTAL cuántos renglones
   * se repetían entre dos fotos seguidas, o las fotos llegaron de abajo hacia
   * arriba y se leyeron al revés.
   */
  | 'pages_overlap_uncertain'
  | 'pages_reordered';

/**
 * D484 · D486 · `pages` de `POST /api/ocr` con `pages_version=1`: cuántas fotos
 * se leyeron, cuántos renglones repetidos entre ellas se quitaron y si se leyeron
 * al revés. Ausente sin la negociación.
 */
export interface OcrPaginas {
  count: number;
  overlap_removed: number;
  reordered: boolean;
}

export interface OcrMerchant {
  name?: string;
  rfc?: string;
  /**
   * D504 · D507 · D511 · la dirección del local que leyó el ticket (App Backend 2.201.0,
   * `contract-mirror/contract/ocr-merchant-v2.json` → `local_address_v1`). Sólo llega si la lectura negoció
   * `local_address_version=1`, y sólo sirve para reenviarla, sin cambios, a `POST /api/restaurants/resolve`.
   * 🔴 Nunca se muestra: Aviso 3.1.0 §6, identificación interna del establecimiento.
   */
  address?: OcrLocalAddress;
}

/** D504 · las seis claves fijas de `merchant.address` del dueño; las cuatro últimas pueden ser `null`. */
export interface OcrLocalAddress {
  street: string;
  number: string;
  neighborhood: string | null;
  postal_code: string | null;
  city: string | null;
  state: string | null;
}

/**
 * D209 · el subtotal y el IVA impresos (App Backend 2.156.0,
 * `contract-mirror/contract/ocr-merchant-v2.json` → `ticket_totals`). Sólo la
 * pareja única que cierra exacto con el total impreso:
 * `subtotal_cents + tax_cents === total_detected_cents`. Importes, no datos
 * personales. El IVA NO se reparte entre las personas (D215).
 */
export interface TicketTotals {
  subtotal_cents: number;
  /**
   * AF-NOCHE-DESCUENTO · App Backend 2.164.0 (`with_adjustments`): con un
   * descuento negociado, el ticket puede imprimir SUBTOTAL y ningún IVA. Fuera
   * de ese caso viene siempre.
   */
  tax_cents?: number;
}

/**
 * D218 · App Backend 2.164.0 (`ticket_adjustments` de `ocr-merchant-v2.json`):
 * un descuento impreso, aparte. El importe es positivo y el signo lo da `kind`
 * (un descuento resta). La etiqueta impresa nunca se publica. No se reparte.
 * D224 · App Backend 2.168.0 (`ticket_adjustments_v2`, con
 * `adjustments_version=2`): también el cargo por servicio impreso, que SUMA.
 * Tampoco se reparte ni es un plato.
 */
export interface TicketAdjustment {
  kind: 'discount' | 'service_charge';
  amount_cents: number;
}

/** POST /api/ocr → 200; shape autoritativo de ocrResponseContract.js. */
export interface OcrResponse {
  /** Ausente en el contrato v1; exactamente 2 cuando se pidió v2. */
  contract_version?: 2;
  /**
   * Sólo identidad del proveedor. Nunca el domicilio del receptor, el RFC receptor ni el pago. La dirección del local
   * (D504) sólo con `local_address_version=1`, y nunca a la vista.
   */
  merchant?: OcrMerchant;
  items: Array<{
    name: string;
    category: OcrCategory;
    price_cents: number;
    quantity: number;
    confidence?: number;
    low_confidence?: true;
    /**
     * AF-NOMBRES-CORREGIDOS · D240 punto 15 · sólo con `names_version=1`: lo
     * que decía el ticket. `name` es el corregido; si no se corrigió nada, son
     * iguales.
     */
    original_name?: string;
  }>;
  total_cents: number;
  /** Total IMPRESO detectado; `total_cents` es la suma de las filas. */
  total_detected_cents?: number;
  /**
   * D209 · sólo con `contract_version=2` y `totals_version=1` negociados; el
   * mock del dueño nunca lo emite. Presente ⇒ `total_detected_cents` presente
   * y `subtotal_cents + tax_cents === total_detected_cents`.
   */
  ticket_totals?: TicketTotals;
  /**
   * D218 · D224 · sólo con `contract_version=2` y `adjustments_version=2`
   * negociados. Presente ⇒ `total_cents + Σservicio − Σdescuento (+ IVA
   * agregado)` es el impreso.
   */
  ticket_adjustments?: TicketAdjustment[];
  /**
   * AF-VIAJES · D242 · sólo con `trip_version=1` (dentro de un viaje): la fecha
   * impresa del ticket y, si se leyó, la hora. Sin fecha leída, ausente.
   */
  ticket_datetime?: { date: string; time: string | null };
  /**
   * D464 · sólo con `ticket_image_version=1` (la capacidad de la foto del
   * ticket encendida): si la foto quedó guardada, pendiente de la mesa, o por
   * qué no. Ausente con la capacidad apagada.
   */
  ticket_image?: FotoDelEscaneo;
  /** D484 · D486 · sólo con `pages_version=1` (dos o más fotos): las partes leídas. */
  pages?: OcrPaginas;
  warnings: OcrWarning[];
  mock: boolean;
  /**
   * AF-ORIGEN-POR-PLATO · decisión 141 · el recibo firmado de esta lectura (App
   * Backend 2.145.0). Opaco: el AF no lo interpreta, sólo lo devuelve como
   * `ocr_receipt` en el alta. Ausente si el dueño no lo emitió.
   */
  receipt?: string;
}

// ─── Payment methods (routes/payment-methods.js) ───────────

/**
 * Elemento de GET /api/payment-methods — contrato D4 PUBLICADO (backend
 * v2.16.0, routes/payment-methods.js del mirror). `id` es el uuid interno
 * (lo aceptan la garantía y el pago como `payment_method_id`, y sigue siendo
 * el id de topup/default/delete); `stripe_payment_method_id` es el `pm_…`
 * (NOT NULL en la tabla). Cierra G-04/G-05.
 */
export interface PaymentMethod {
  id: string;
  stripe_payment_method_id: string;
  brand: string;
  bank_name: string | null;
  type: 'credit' | 'debit';
  last_four: string;
  exp_month: number;
  exp_year: number;
  is_default: boolean;
  display: string;
}

export interface PaymentMethodsResponse {
  payment_methods: PaymentMethod[];
}

/** POST /api/payment-methods/setup-intent → 200. */
export interface CreateSetupIntentResponse {
  setup_intent_id: string;
  client_secret: string;
}

/** POST /api/payment-methods → 201 fresh / 200 replay en e8a3faf. */
export type AttachedPaymentMethod = PaymentMethod;

export interface AttachPaymentMethodResponse {
  payment_method: AttachedPaymentMethod;
  /** El `pm_` ya estaba adjunto; no se creó una segunda tarjeta local. */
  idempotent?: boolean;
}

// ─── Topup (routes/topup.js + spei-funding.js) ─────────────

/** POST /api/topup/oxxo → 201. */
export interface TopupOxxoResponse {
  idempotent?: boolean;
  topup: {
    id: string;
    /** Se normaliza desde el BIGINT/shape real del endpoint. */
    method: 'oxxo';
    status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'expired' | 'cancelled';
    amount_cents: number;
    amount_display: string;
    /** Sólo un replay terminal puede omitirlo; uno activo falla en el guard. */
    voucher_reference?: string;
    stripe_voucher_url?: string | null;
    voucher_expires_at?: string;
  };
}

/** POST /api/topup/card → 201. */
export interface TopupCardResponse {
  idempotent?: boolean;
  topup: {
    id: string;
    method: 'card';
    status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'expired' | 'cancelled';
    amount_cents: number;
    amount_display: string;
  };
  /** Ausente en replay: no se inventa false ni se promete un 3DS. */
  requires_action?: boolean;
  client_secret?: string;
}
/** GET /api/topup/:id → estado de reconciliación de la carga. */
export interface TopupStatusResponse { topup: { id: string; method: 'oxxo' | 'card' | 'spei'; status: 'pending' | 'processing' | 'succeeded' | 'failed' | 'expired' | 'cancelled'; amount_cents: number; amount_display: string }; }

/** GET /api/wallet/clabe (A-3, abono SPEI). */
export interface ClabeResponse {
  clabe: string;
  banco: string;
  beneficiario: string;
  instrucciones: string;
}

// ─── Transfers (routes/transfers.js) ───────────────────────

export interface CreateTransferRequest {
  amount_cents: number;
  to_payme_id?: string;
  to_email?: string;
  to_user_id?: string;
  concept?: string;
  idempotency_key: string;
}

interface TransferResponseBase {
  id: string;
  amount_cents: number;
  concept: string | null;
  completed_at: string;
  amount_display: string;
}

/** POST /api/transfers: fresh liga por `to`; replay liga por `to_user_id`. */
export type CreateTransferResponse =
  | {
      idempotent?: false;
      transfer: TransferResponseBase & {
        to: { payme_id: string; full_name: string };
        status?: 'completed';
      };
    }
  | {
      /** El backend devolvió el envío YA hecho; no ejecutó otro movimiento. */
      idempotent: true;
      transfer: TransferResponseBase & {
        to_user_id: string;
        status: 'completed';
      };
    };

/** Elemento de GET /api/transfers. */
export interface TransferListItem {
  id: string;
  amount_cents: number;
  amount_display: string;
  concept: string | null;
  status: string;
  completed_at: string | null;
  created_at: string;
  direction: 'sent' | 'received';
  counterparty_payme_id: string;
  counterparty_name: string;
}

export interface TransfersResponse {
  transfers: TransferListItem[];
}

// ─── Friends / Groups (routes/friends.js, groups.js) ───────

/** Elemento de GET /api/friends. */
/**
 * Persona en el dominio social (OLA 3C · backend v2.29.0, `persona()` de
 * routes/friends.js).
 *
 * **C3/C4: `email` SALIÓ del contrato**, tanto de la proyección como del
 * criterio de búsqueda. Buscar por substring de correo era una forma barata de
 * confirmarlo carácter a carácter. No se repone del lado del front.
 */
export interface Friend {
  id: string;
  payme_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  /**
   * AF-USERNAME-D104 · App Backend v2.139.0, con `features.username`
   * encendida: el @ sin «@», o `null` si no eligió uno. Ausente con un dueño
   * anterior o con la bandera apagada. Se muestra SÓLO vía `arrobaVisible`.
   */
  username?: string | null;
  /** Solo en GET /friends: `responded_at` de la amistad, o `created_at`. */
  added_at?: string;
  /**
   * E173-3 · App Backend v2.148.0, sólo en `GET /friends`: `true` si y sólo si
   * `GET /friends/{id}/avatar` respondería 200 a quien pide la lista. Con
   * `false` la foto no se pide. Ausente con un dueño anterior: se pide, como
   * antes. Igual se tolera el 404: el estado puede cambiar entre la lista y la
   * foto.
   */
  has_avatar?: boolean;
}

export interface FriendsResponse {
  friends: Friend[];
}

/** GET /api/friends/search → 200. Busca SOLO entre amigos propios. */
export interface FriendSearchResponse {
  results: Friend[];
}

/**
 * C1/C2 · `POST /api/friends` ya no crea una amistad: crea una INTENCIÓN.
 *
 * Desde App Backend v2.71 responde **202 `{ requested: true, request_id }`**
 * SIEMPRE con un recibo UUID opaco — la persona no existe,
 * existe, ya es amiga, ya tiene tu solicitud, o te bloqueó. El emisor no puede
 * distinguir ninguno de esos casos. Esa ceguera es el punto: antes un 404
 * `user_not_found` convertía al endpoint en un oráculo para descubrir quién
 * tiene cuenta probando correos.
 *
 * 🔴 **G-25 · retiro de compatibilidad legacy (2026-09-18, E0 PASS).** El
 * backend en producción desciende de v2.71 (owner-first cumplido, `9c5a7b14`,
 * 46/46 migraciones); `request_id` deja de ser opcional. El shape viejo
 * `{ requested: true }` sin id es ahora un error de contrato.
 *
 * Consecuencia para la UI: **no se puede decir "no encontramos a esa
 * persona"**, porque el front no lo sabe. El estado real de las solicitudes
 * propias se ve en `GET /friends/requests?direction=outgoing`.
 */
export interface FriendRequestCreatedResponse {
  requested: true;
  request_id: string;
}

export type FriendRequestDirection = 'incoming' | 'outgoing';

/**
 * Elemento ENTRANTE de `GET /api/friends/requests`.
 *
 * ⚠️ `id` es el de la SOLICITUD y la persona va anidada en `user`. Están
 * separados a propósito: en el backend, seleccionar `f.id` junto a `u.id`
 * devolvía dos columnas `id` y el driver conservaba la última, así que aceptar
 * fallaba con 404 siempre. No volver a mezclarlos de este lado.
 */
export interface IncomingFriendRequest {
  id: string;
  user: Friend;
  requested_at: string;
}

/** Recibo opaco de salida: deliberadamente no puede transportar identidad. */
export interface OutgoingFriendRequest {
  id: string;
  requested_at: string;
}

export interface IncomingFriendRequestsResponse {
  direction: 'incoming';
  requests: IncomingFriendRequest[];
}

export interface OutgoingFriendRequestsResponse {
  direction: 'outgoing';
  requests: OutgoingFriendRequest[];
}

export type FriendRequestsResponse =
  | IncomingFriendRequestsResponse
  | OutgoingFriendRequestsResponse;

export interface FriendRequestAcceptedResponse { accepted: true }
export interface FriendRequestRejectedResponse { rejected: true }
export interface FriendRequestCancelledResponse { cancelled: true }
export interface FriendBlockedResponse { blocked: true }
export interface FriendUnblockedResponse { unblocked: true }
/** C5: `DELETE /friends/:id` ahora da 404 `friendship_not_found` si no había. */
export interface FriendRemovedResponse { removed: true }

/** Elemento de GET /api/groups. */
export interface Group {
  id: string;
  name: string;
  icon: string;
  created_at: string;
  member_count: number;
}

export interface GroupsResponse {
  groups: Group[];
}

/** GET /api/groups/:id. */
export interface GroupDetailResponse {
  group: { id: string; name: string; icon: string };
  /**
   * Las cuatro claves del dueño (`contract-mirror/routes/groups.js`), más
   * `username` con la bandera encendida. Sin `email`: el dueño dejó de mandarlo
   * el 10/08 (`c66443b`) y hasta 0.198.1 este tipo lo seguía declarando.
   */
  members: Array<{
    id: string;
    payme_id: string;
    first_name: string;
    last_name: string;
    /** AF-USERNAME-D104 · igual que `Friend.username`. */
    username?: string | null;
  }>;
}

// ─── Notifications (routes/notifications.js) ───────────────

/** Elemento de GET /api/notifications. */
export interface AppNotification {
  id: string;
  type: string;
  title: string | null;
  body: string;
  payload: Record<string, unknown> | null;
  related_entity_type: string | null;
  related_entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface NotificationsResponse {
  notifications: AppNotification[];
  unread_count: number;
  limit: number;
  offset: number;
}

// ─── Invitations in-app (routes/invitations.js) ────────────

/** Elemento de GET /api/invitations (pendientes para mí). */
export interface PendingInvitation {
  id: string;
  mesa_id: string;
  invitation_type: 'in_app' | 'link';
  status: string;
  expires_at: string;
  created_at: string;
  mesa_code: string;
  restaurant_name: string;
  inviter_first_name: string;
  inviter_last_name: string;
  inviter_payme_id: string;
  /** AF-18 · v2.93.0 · enum del dueño; se lee en `invitacionesMostrables`. */
  restaurant_category?: unknown;
  /**
   * v2.45.0 (gate de admisión) · el listado MARCA, no filtra: una invitación
   * cuya mesa murió sigue viniendo, con esto en false, para mostrarla apagada
   * ("Esta mesa ya cerró") en vez de desaparecerla. Se lee DIRECTO — el
   * emisor lo computa con el MISMO `mesaViva()` que gatea las dos puertas de
   * entrar; inferirlo acá sería una segunda expresión de la regla
   * desincronizándose sola.
   */
  mesa_joinable: boolean;
  /** v2.45.0 · estado VIVO de la mesa, para el copy. */
  mesa_status: MesaStatus;
  /**
   * E174-3B · App Backend v2.149.0, siempre presente: `true` si y sólo si
   * `GET /invitations/{id}/inviter-avatar` respondería 200 (regla n164). Se
   * lee sólo como `=== true`; ausente (dueño anterior) es sin foto.
   */
  has_inviter_avatar?: boolean;
}

export interface PendingInvitationsResponse {
  invitations: PendingInvitation[];
}

// ─── Stats (routes/account.js → GET /stats) ────────────────

export interface StatsResponse {
  month: {
    spent_cents: number;
    spent_display: string;
    visits: number;
    avg_per_visit_cents: number;
    avg_per_visit_display: string;
  };
  top_restaurants: Array<{ name: string; visits: number }>;
  top_dish: { name: string; times: number } | null;
  favorite_category: string | null;
  /**
   * AF-26 · v2.102.0 · aditivo y OPCIONAL: el backend servido hoy no lo manda.
   * Se tipa `unknown` a propósito: sólo se lee a través de
   * `decodeConsumoDelMes`, que falla cerrado a la pantalla de siempre.
   */
  consumption_month?: unknown;
  /**
   * AF-31 · v2.106.0 · aditivo: el período que el dueño usó para
   * `consumption_month`. Sólo se lee con `confirmaPeriodo`: si falta, el backend
   * no conoce `?period=` y lo que llegó es el mes en curso.
   */
  period?: unknown;
}

// ─── Errores (shape del error handler de server.js y rutas) ─

export interface ApiError {
  error: string;
  message?: string;
  [key: string]: unknown;
}

// ─── Notificaciones · preferencias (E1, `payme.app.notification-preferences/v1`) ───

export const NOTIFICATION_PREFERENCE_TYPES = [
  'account_recovery', 'account_deleted',
  'invitation_received', 'mesa_expired',
  'friend_request_received', 'friend_added',
  'mesa_paid_by_friend', 'mesa_fully_paid', 'payment_failed',
  'mesa_shortfall_charged', 'mesa_garantia_impagos', 'tip_received',
] as const;
export type NotificationPreferenceType = typeof NOTIFICATION_PREFERENCE_TYPES[number];

export const NOTIFICATION_PREFERENCE_GROUPS = ['seguridad', 'mesas', 'amigos', 'pagos'] as const;
export type NotificationPreferenceGroup = typeof NOTIFICATION_PREFERENCE_GROUPS[number];

export type NotificationEmailPreference =
  | { readonly mode: 'editable'; readonly value: boolean; readonly default: boolean }
  | { readonly mode: 'fixed_on' }
  | { readonly mode: 'unavailable'; readonly reason: 'payments_disabled' | 'notice_pending' };

export interface NotificationPreferenceItem {
  readonly type: NotificationPreferenceType;
  readonly group: NotificationPreferenceGroup;
  readonly email: NotificationEmailPreference;
}

/** GET/PUT /api/notifications/preferences → DTO cerrado del dueño (sólo correo). */
export interface NotificationPreferencesResponse {
  readonly notice_version: string;
  readonly channels: readonly ['email'];
  readonly items: readonly NotificationPreferenceItem[];
}

/** PUT: sólo tipos editables HOY y el booleano de correo; cuerpo estricto. */
export interface NotificationPreferencesPut {
  readonly items: readonly { readonly type: NotificationPreferenceType; readonly email: boolean }[];
}
