import type { BlockedUser, BlockedUsersResponse } from '../index';
import { SELECTION_CLOSURE_CONTRACT, type SelectionClosureConfirmation } from '../types';
import { fotoDelTicketMockEncendida, capacidadFotoDelTicketMock, type NegociacionDeFoto } from '../fotoDelTicket';
import { capacidadOcrPaginasMock } from '../ocrPaginas';
import { direccionDelLocal } from '../direccionDelLocal';
import { CLOSURE_CHANGED, CLOSURE_REQUIRED } from '../selectionClosure';
import type {
  GoogleContinueLinkRequest,
  GoogleContinueRequest,
  GoogleRedirectSignupRequest,
  GoogleLinkRedirectCompleteRequest,
  GoogleLinkRequest,
} from '../socialAuth';
import { CLAIMS_GOOGLE_MOCK } from '../googleIdentity';
import { ORIGEN_APP } from '../../config/urlApp';
import { centsToDisplay, fractionAmount, splitEqual, sumCents, tipFromBps } from '../../utils/money';
import { payloadCanonical, sha256Hex } from '../../utils/payloadIdentity';
import {
  createSession,
  isCurrentSession,
  loadSession,
  saveSession,
  type SessionStateWitness,
  type StoredSession,
} from '../storage';
import { persistGoogleContinueResponse, persistSocialSessionResponse } from '../http';
import { CODIGO_EJEMPLO } from '../../ayuda/ejemplo/fixtureEjemplo';
import type {
  AcceptInvitationLinkResponse,
  AppConfig,
  AttachPaymentMethodResponse,
  MeResponse,
  RestaurantResponse,
  RestaurantResolutionRequest,
  RestaurantResolutionResponse,
  BalanceResponse,
  ClabeResponse,
  CreateInvitationResponse,
  CreateMesaRequest,
  CreateMesaResponse,
  CreateSetupIntentResponse,
  CreateTransferRequest,
  CreateTransferResponse,
  FriendRequestCreatedResponse,
  FriendRequestCancelledResponse,
  FriendRequestDirection,
  FriendRequestsResponse,
  FriendsResponse,
  GroupDetailResponse,
  GroupsResponse,
  IncomingFriendRequestsResponse,
  LockItemsResponse,
  LegalAcceptanceRequest,
  LegalTextKind,
  LegalTextResponse,
  NotificationPreferencesPut,
  MesaCreationOutcome,
  MesaDetailResponse,
  MesaStatus,
  NotificationsResponse,
  OcrLocalAddress,
  OcrResponse,
  OpenMesa,
  OpenMesasResponse,
  OutgoingFriendRequestsResponse,
  PayMesaRequest,
  PayMesaResponse,
  PaymentMethod,
  PaymentMethodsResponse,
  PendingInvitationsResponse,
  ProfileAvatarResponse,
  ProfileIdentityResponse,
  StatsResponse,
  TransfersResponse,
  WalletTransactionsResponse,
  HistoryResponse,
  InformativeSelectionResponse,
  ReplaceInformativeSelectionRequest,
  MovementDetailResponse,
  FractionRequest,
  LockFractionRequest,
  FacebookCompleteRequest,
  FacebookRegisterStartRequest,
  FacebookStartResponse,
  GoogleRegisterRequest,
  RecoveryCompleteResponse,
  RecoveryRequestResponse,
  RegisterRequest,
} from '../types';
import { MAX_PERSONAS, denominatorBps, originalParticipants, topePorcion, validateRestaurantLabel } from '../mesaPresentation';
import type { PrivateAvatarBlob } from '../profileIdentity';
import { profileNameInput, validateAvatarInput } from '../profileIdentity';
import {
  FRIEND_AVATAR_NOTICE_HASH,
  FRIEND_AVATAR_NOTICE_VERSION,
  type FriendAvatarNoticeAcknowledgement,
} from '../friendAvatarNotice';
import type { ShortfallDetail } from '../shortfallDetail';
import { INFORMATIVE_FRACTION_BPS, INFORMATIVE_LEGACY_BPS, MESA_CREATION_OUTCOME_BY_STATUS } from '../types';
import {
  MOCK_CONNECTED_ACCOUNTS,
  MOCK_RECOVERY_TOKEN,
  MOCK_RESTAURANTS,
  MOCK_USER,
} from './seedData';
import { MODO_MONETARIO_MOCK_POR_DEFECTO } from './store';
import { fechaDelTicketMock, huellaDelTicketMock, viajesMockEncendido } from './viajesSeam';
import { linkDeInvitacionMockEncendido } from '../linkDeInvitacion';
import { capacidadVistaPreviaMock, vistaPreviaMockSinNombre } from '../vistaPreviaDelLink';
import {
  admiteSeleccionInformativa,
  availableBalance,
  costuraDelRepartoMock,
  findMesa,
  padronDelRepartoMock,
  repartoMockAplica,
  markMesaPaid,
  materializeDemoMesa,
  mesaPayable,
  mockId,
  persist,
  pushWalletTx,
  restanteDeDeclarado,
  restanteInformativoPorPlato,
  settleIfExpired,
  state,
  toMesaDetail,
  toOpenMesa,
  takenBps,
  type MockClaim,
  type MockIdemEntry,
  type MockIdentity,
  type MockMesa,
  type MockSlot,
} from './store';

/**
 * Adaptador mock (VITE_MOCK=1): replica shapes Y reglas del contrato
 * (garantía A-1, saldo retenido, locks, slots, expiración A-2, errores 4xx
 * como MockApiError con el mismo `error` que devolvería el backend).
 */

const LATENCY_MS = 350;

/**
 * D237 · costura de latencia: `payme.app.mock.latencia.v1` = milisegundos
 * (0–5000). Las e2e de «pestañas sin parpadeo» la fijan a un lado y al otro del
 * umbral de 300 ms del esqueleto. Sin costura, los 350 ms de siempre.
 */
export function latencia(): number {
  try {
    const valor = localStorage.getItem('payme.app.mock.latencia.v1');
    if (valor !== null && /^\d{1,4}$/.test(valor) && Number(valor) <= 5000) return Number(valor);
  } catch {
    // sin almacenamiento: la de siempre
  }
  return LATENCY_MS;
}

/** El número de la mesa de ejemplo del tutorial (`PA-1224`). */
const NUMERO_DEL_EJEMPLO = Number(/^PA-(\d{4})$/.exec(CODIGO_EJEMPLO)?.[1]);

/**
 * D363 · enmienda 6 de `d363_front` · el código de una mesa del mock: PA-1000…PA-9999 menos el de la mesa de ejemplo
 * del tutorial. La fachada envuelta y `App.tsx` rechazan `PA-1224` sin salir a la red, así que una mesa del mock con
 * ese código quedaba inalcanzable (1 en 9000 por mesa: un e2e o una demo intermitente). Uniforme sobre los 8999 que
 * quedan. `azar` es `Math.random`; el test lo inyecta.
 */
export function codigoDeMesaDelMock(azar: () => number = Math.random): string {
  const n = Math.floor(azar() * 8999) + 1000;
  return `PA-${n >= NUMERO_DEL_EJEMPLO ? n + 1 : n}`;
}

function validNonNegativeCents(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validPositiveCents(value: unknown): value is number {
  return validNonNegativeCents(value) && value > 0;
}

function validIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 100;
}

/**
 * B-06: réplica de la idempotencia del backend. El ledger vive dentro del
 * estado persistido del mock: una recarga restaura mutación y clave juntas.
 *
 * Guarda el HASH del payload junto a la respuesta, como el backend: misma
 * clave + mismo contenido = replay; misma clave + otro contenido =
 * `409 idempotency_conflict`. Sin comparar el contenido, el mock replayaba
 * pagos distintos con la misma clave y tapaba en la demo justo los bugs que
 * el fix tiene que evitar.
 */
function readMockIdempotency(key: string): MockIdemEntry | undefined {
  return state.idempotency[key];
}

function writeMockIdempotency(key: string, entry: MockIdemEntry): void {
  state.idempotency[key] = entry;
}

/** El backend actualiza la fila canónica antes de resolver un replay. */
function invitationReplay(entry: MockIdemEntry): CreateInvitationResponse {
  const response = entry.response as CreateInvitationResponse;
  const expiry = Date.parse(response.invitation?.expires_at ?? '');
  if (response.invitation?.status === 'pending' && Number.isFinite(expiry) && expiry <= Date.now()) {
    return {
      ...response,
      invitation: { ...response.invitation, status: 'expired' },
    };
  }
  return response;
}

function readPendingInvitationAuthority(key: string): MockIdemEntry | undefined {
  const entry = readMockIdempotency(key);
  if (!entry) return undefined;
  const response = entry.response as CreateInvitationResponse;
  const expiry = Date.parse(response.invitation?.expires_at ?? '');
  if (response.invitation?.status !== 'pending' || !Number.isFinite(expiry) || expiry <= Date.now()) {
    delete state.idempotency[key];
    return undefined;
  }
  return entry;
}

/**
 * Mismos subconjuntos de campos que `PAYLOAD_KEYS` del backend. `lock_tokens`
 * queda afuera (estado temporal del lock) y las listas se ordenan, para no
 * inventar conflictos que el backend real no daría.
 */
const MOCK_PAYLOAD_KEYS = {
  mesa_pay: [
    'payment_type',
    'item_ids',
    'items',
    'tip_cents',
    'tip_bps',
    'tip_to_staff_id',
  ],
  create_mesa: [
    'restaurant_id',
    'total_cents',
    'division_mode',
    'expected_participants',
    'restaurant_label',
    'guarantee_method',
    'items',
  ],
  transfer: ['amount_cents', 'to_payme_id', 'to_email', 'to_user_id', 'concept'],
  topup_oxxo: ['amount_cents'],
  topup_card: ['amount_cents', 'payment_method_id'],
  invitation: ['type', 'invited_user_id'],
} as const;

/**
 * ORDEN 2-A · UNA SOLA COPIA DEL ALGORITMO, no dos.
 *
 * Acá vivía una réplica propia de la canonicalización del backend
 * (`canonicalizeMockPayload` + `sortUnorderedMockArray` + `mockPayloadHash`),
 * paralela a la que ahora usa el journal. Dos copias del mismo algoritmo es
 * la forma más silenciosa de que se separen: se corrige una y la otra sigue
 * viva. Se unifican en `src/utils/payloadIdentity.ts`, que además está
 * acreditado byte a byte contra el JS espejado del dueño.
 *
 * Se conserva la decisión de guardar la forma CANÓNICA y no el sha256: para
 * detectar conflicto alcanza, es sincrónico, y el hash del dueño es
 * exactamente `sha256(esta cadena)` — así que cuando el front manda su
 * `payload_hash`, `mockGetMesaCreation` lo compara hasheando lo guardado.
 */
function mockPayloadHash(payload: unknown, keep: readonly string[]): string {
  return payloadCanonical(payload, keep);
}

export class MockApiError extends Error {
  readonly status: number;
  readonly extra: Record<string, unknown>;

  constructor(status: number, error: string, extra: Record<string, unknown> = {}) {
    super(error);
    this.status = status;
    this.extra = extra;
  }
}

/**
 * Toda respuesta OK del mock pasa por acá, así que es el punto natural para
 * persistir: cualquier mutación queda guardada sin tener que acordarse en
 * cada handler.
 */
function delay<T>(value: T): Promise<T> {
  persist();
  return respuestaEnMemoria(value);
}

function respuestaEnMemoria<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), latencia()));
}

function fail(status: number, error: string, extra: Record<string, unknown> = {}): Promise<never> {
  return new Promise((_, reject) =>
    setTimeout(() => reject(new MockApiError(status, error, extra)), latencia()),
  );
}

// ─── Config ────────────────────────────────────────────────

/**
 * `GET /api/config` — OLA 5D.
 *
 * El mock **también respeta la capability**, y eso es una decisión, no un
 * detalle: si el mock se saltara `wallet_rail` y el riel quedara apagado por
 * otro camino, el mock estaría *ignorando* la capability en vez de respetarla,
 * y el artefacto de desarrollo enseñaría un producto donde el apagado del riel
 * no depende del backend. Ya pasó en este repo que un mock permisivo le ocultó
 * un defecto vivo a quien verificaba a mano.
 *
 * Los valores replican **exactos** los del emisor
 * (`contract-mirror/routes/config.js:43-46`), y hay un test que lee el espejo
 * como texto y falla si se separan.
 *
 * `stripe_publishable_key: undefined` es fiel: el mock no carga Stripe.js ni
 * depende de credenciales.
 */
/**
 * MODO MONETARIO DEL MOCK · `D-FF-2-BIS`.
 *
 * ⚠️ **FORMA LEÍDA DE LA FUENTE, NO ESPEJADA.** Los tres modos y sus tres
 * campos salen de `../payme-app-backend/services/moneyRail.js:138`, leído
 * directo. **Eso no es el contrato:** el contrato es lo que declara el
 * inventario del dueño, y su inventario está en `df32a6b` (2026-08-07), tres
 * días antes de que `money_rail` naciera en `5e19ec5`.
 *
 * 🔴 **Si el espejo llega con una forma distinta de la que asumí acá, este
 * comentario es lo único que evita que alguien crea que el mock estaba
 * verificado contra el contrato. No lo borres al espejar: corregilo.**
 *
 * ── Por qué el mock tiene que modelar los TRES ──
 *
 * El cartel de «tarjeta de prueba» tiene que aparecer con `real_money: false`
 * **y NO aparecer con `real_money: true`**. Sin los dos estados alcanzables se
 * puede probar que aparece; **no se puede probar que desaparece**, que es la
 * mitad que importa: mostrarlo de más le dice a alguien con dinero real que use
 * una tarjeta falsa.
 *
 * ── Por qué `localStorage` y no una variable de entorno ──
 *
 * Se cambia en caliente desde un test o desde la consola, sin rebuild. La clave
 * va namespaceada por lo de `storage.ts:10-13`: mock y build real compartieron
 * origen una vez y una sesión se habría filtrado.
 */
const CLAVE_MODO = 'payme.app.mock.money_rail.v1';

export type ModoMonetarioMock = 'disabled' | 'sandbox' | 'live';

/** Igual que el emisor: `payments_enabled` y `real_money` son INDEPENDIENTES. */
const MODOS: Record<ModoMonetarioMock, { mode: string; payments_enabled: boolean; real_money: boolean }> = {
  disabled: { mode: 'disabled', payments_enabled: false, real_money: false },
  sandbox: { mode: 'sandbox', payments_enabled: true, real_money: false },
  live: { mode: 'live', payments_enabled: true, real_money: true },
};

/**
 * 🔴 **F2 · el default se queda en `sandbox`, y el corte se declara donde se
 * prueba.**
 *
 * Lo intenté en `disabled` —es lo desplegado durante el corte— y la medición lo
 * refutó: ese default decide qué flujo ejercita la suite entera, y sin pagos el
 * organizador nunca pasa por la garantía. `disabled` y `live` siguen alcanzables
 * por la clave de `localStorage`, sin rebuild, y es por ahí que cada recorrido
 * del corte declara su modo. El porqué completo, en `./store.ts`.
 */
const MODO_POR_DEFECTO: ModoMonetarioMock = MODO_MONETARIO_MOCK_POR_DEFECTO.mode as ModoMonetarioMock;

/**
 * El modo que el mock sirve cuando nadie tocó la clave. **Sin `localStorage`, a
 * propósito**: los recorridos de Playwright necesitan derivar el corte desde
 * Node, antes de que exista un navegador, y una lectura de storage ahí sólo
 * podría caer en su `catch`. Que sea una función y no la constante suelta evita
 * que alguien exporte el objeto mutable de `MODOS`.
 */
export function modoMonetarioMockPorDefecto(): unknown {
  return MODOS[MODO_POR_DEFECTO];
}

export function modoMonetarioMock(): unknown {
  try {
    const v = localStorage.getItem(CLAVE_MODO);
    return MODOS[(v as ModoMonetarioMock) in MODOS ? (v as ModoMonetarioMock) : MODO_POR_DEFECTO];
  } catch {
    return MODOS[MODO_POR_DEFECTO];
  }
}

/**
 * C2b · seam del alta pública **del mock**, con el mismo molde que el modo
 * monetario y por los mismos motivos.
 *
 * 🔴 **Default CERRADA, y no es una preferencia: es el contrato.** El dueño abre
 * el alta sólo con `PUBLIC_SIGNUP_ENABLED === 'true'`; ausente o cualquier otro
 * valor mantiene la invitación obligatoria. El mock reproduce ese default, no el
 * estado que se quiere el viernes — si reprodujera el estado deseado, la demo
 * dejaría de mostrar lo que un backend recién levantado devuelve.
 *
 * ⚠️ **Esta clave la lee SÓLO el mock.** El camino real de la capability
 * (`socialAuth.ts`) sale de `GET /api/config` del backend y no consulta
 * `localStorage` en ningún punto: `mockApi` viaja en el bundle real porque el
 * import es estático, así que la garantía es de CAMINO, no de bundle, y hay un
 * test que la fija con `IS_MOCK=false`.
 *
 * Va namespaceada como manda `storage.ts:10-28`: mock y real compartieron origen
 * una vez y el namespacing es lo único que impidió que se cruzaran.
 */
const CLAVE_ALTA_PUBLICA = 'payme.app.mock.public_signup.v1';

export function altaPublicaMock(): boolean {
  try {
    // Sólo el `true` exacto abre, igual que la bandera del dueño. Un valor
    // inválido, ausente o un storage que tira excepción dejan la invitación
    // obligatoria, que es el lado seguro.
    return localStorage.getItem(CLAVE_ALTA_PUBLICA) === 'true';
  } catch {
    return false;
  }
}

/** Para tests y consola. No hay UI: esto no es una preferencia del usuario. */
export function setAltaPublicaMock(abierta: boolean): void {
  try { localStorage.setItem(CLAVE_ALTA_PUBLICA, abierta ? 'true' : 'false'); } catch { /* ver altaPublicaMock */ }
}

/**
 * AF-16 · la identidad de Google del riel mock NO tiene cuenta PayMe.
 *
 * El dueño contesta `google/login` con un `401 social_auth_failed` opaco cuando
 * no hay vínculo activo. El mock entraba siempre con `MOCK_USER`, así que ese
 * camino —el de una persona nueva que toca Google en el ingreso— era
 * inalcanzable en el riel donde corren los e2e. Mismo seam que el alta
 * pública: `localStorage`, sólo el `true` exacto, fail-closed a «tiene cuenta»,
 * que es la conducta de siempre.
 */
const CLAVE_GOOGLE_SIN_CUENTA = 'payme.app.mock.google_sin_cuenta.v1';

export function googleSinCuentaMock(): boolean {
  try {
    return localStorage.getItem(CLAVE_GOOGLE_SIN_CUENTA) === 'true';
  } catch {
    return false;
  }
}

/** Para tests y consola. No hay UI: esto no es una preferencia del usuario. */
export function setGoogleSinCuentaMock(sinCuenta: boolean): void {
  try { localStorage.setItem(CLAVE_GOOGLE_SIN_CUENTA, sinCuenta ? 'true' : 'false'); } catch { /* ver googleSinCuentaMock */ }
}

/**
 * `id_token` de Google ya presentados a `google/login` o `google/register`.
 * El dueño los consume en los dos, también en un ingreso FALLIDO
 * (`consumeCredential` escribe el digest aunque no haya vínculo) y con
 * `UNIQUE (provider, credential_hash)` para cualquier propósito: reusar en el
 * alta el token de un ingreso fallido es `registration_not_available`. El mock
 * lo reproduce para que un consumidor que lo reutilizara se ponga rojo acá.
 */
const mockGoogleCredencialesConsumidas = new Set<string>();

/**
 * AF-17 · los seams del riel mock para «Continuar con Google». Mismo patrón que
 * los de arriba: `localStorage`, sólo el valor exacto, sin UI.
 *
 * - `google_continue`: la capability se publica salvo con `'false'` exacto, que
 *   simula un backend 2.91.0 (sin `features.google_continue`).
 * - `google_correo_con_cuenta`: la identidad de Google no tiene vínculo, pero su
 *   correo verificado ya es de una cuenta PayMe con contraseña ⇒ `409
 *   link_required`. Sólo pesa con `google_sin_cuenta`.
 * - `google_sin_nombre`: Google no trajo un nombre utilizable ⇒ `422
 *   profile_required` hasta que el reintento traiga nombre y apellido.
 */
const CLAVE_GOOGLE_CONTINUE = 'payme.app.mock.google_continue.v1';
const CLAVE_GOOGLE_CORREO_CON_CUENTA = 'payme.app.mock.google_correo_con_cuenta.v1';
const CLAVE_GOOGLE_SIN_NOMBRE = 'payme.app.mock.google_sin_nombre.v1';

function leerSeam(clave: string): string | null {
  try { return localStorage.getItem(clave); } catch { return null; }
}

export function googleContinueMock(): boolean {
  return leerSeam(CLAVE_GOOGLE_CONTINUE) !== 'false';
}
function googleCorreoConCuentaMock(): boolean {
  return leerSeam(CLAVE_GOOGLE_CORREO_CON_CUENTA) === 'true';
}
function googleSinNombreMock(): boolean {
  return leerSeam(CLAVE_GOOGLE_SIN_NOMBRE) === 'true';
}

/**
 * AF-GOOGLE-REDIRECT · seam de `features.google_redirect`. El bloque se publica
 * siempre, como lo sirve el dueño hoy (`supported: true`), y `enabled` es
 * `true` sólo con el `'true'` exacto: fail-closed al popup de siempre.
 */
const CLAVE_GOOGLE_REDIRECT = 'payme.app.mock.google_redirect.v1';

export function googleRedirectMock(): boolean {
  return leerSeam(CLAVE_GOOGLE_REDIRECT) === 'true';
}

/**
 * D268 · S-02 · seam de `features.google_redirect_binding` (App Backend 2.178.0,
 * servido): se publica por defecto, como el dueño; con `'apagado'`, no (un
 * dueño anterior). El canje se ata al challenge del `state` (`entrar:`/`crear:`).
 */
export const CLAVE_GOOGLE_BINDING_MOCK = 'payme.app.mock.google_redirect_binding.v1';

export function googleBindingMock(): boolean {
  return leerSeam(CLAVE_GOOGLE_BINDING_MOCK) !== 'apagado';
}

/**
 * D268 · S-05 · costura: el código de una mesa a la que ESTE usuario entra sólo
 * con la invitación pendiente. Como el dueño 2.178.0 (`requireMesaParticipant`,
 * `contract/mesa-acceso-v1.json#/invitacion_pendiente`): ve la mesa, pero tomar,
 * soltar, guardar la selección o pagar responde `403 invitation_not_accepted`,
 * antes de mirar el pedido.
 */
export const CLAVE_INVITACION_PENDIENTE_MOCK = 'payme.app.mock.invitacion_pendiente.v1';

function invitacionPendienteMock(code: string): boolean {
  const valor = leerSeam(CLAVE_INVITACION_PENDIENTE_MOCK);
  return valor !== null && valor.toUpperCase() === code.toUpperCase();
}

const CHALLENGE_MOCK = '[A-Za-z0-9_-]{43}';
const VERIFIER_MOCK = /^[A-Za-z0-9_-]{43,128}$/;

/** El challenge del `state` (`entrar:` o `crear:`), o `null`: el código queda suelto. */
function challengeDelEstado(state: string | undefined, prefijo: 'entrar' | 'crear'): string | null {
  const m = typeof state === 'string' ? new RegExp(`^${prefijo}:(${CHALLENGE_MOCK})$`).exec(state) : null;
  return m ? m[1]! : null;
}

/** base64url, sin relleno, de SHA-256(verifier), como `services/googleRedirect.js`. */
async function challengeMock(verifier: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  let binario = '';
  for (const b of digest) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * D268 · ¿el canje encuentra este código? Con verifier, sólo los atados a su
 * challenge; sin él, sólo los sueltos. Un verifier que no es texto o pasa de 256
 * ⇒ 400; con mala forma ⇒ el 401 opaco.
 */
async function canjeAtado(ligado: string | null | undefined, verifier: unknown): Promise<boolean> {
  if (verifier === undefined) return !ligado;
  if (typeof verifier !== 'string' || verifier.length > 256) throw new MockApiError(400, 'validation_error');
  if (!VERIFIER_MOCK.test(verifier)) return false;
  return !!ligado && ligado === await challengeMock(verifier);
}

/** AF-GOOGLE-ALTA-REDIRECT · seam de `features.google_redirect_signup`: sólo con el `'true'` exacto. */
export const CLAVE_GOOGLE_ALTA_REDIRECT = 'payme.app.mock.google_redirect_signup.v1';

export function googleAltaRedirectMock(): boolean {
  return leerSeam(CLAVE_GOOGLE_ALTA_REDIRECT) === 'true';
}

/**
 * AF-USUARIO-ARROBA · seam de `features.username`. **Encendido por defecto**,
 * como lo sirve el dueño desde la decisión 103 (27/09: «No lo dejes apagado»,
 * `USERNAME_ENABLED=true`). Se apaga sólo con el `'false'` exacto.
 */
export const CLAVE_USERNAME_MOCK = 'payme.app.mock.username.v1';

export function usernameMock(): boolean {
  return leerSeam(CLAVE_USERNAME_MOCK) !== 'false';
}

/**
 * AF-USERNAME-D104 · seam del dueño ANTERIOR a v2.139.0 (el servido hoy,
 * `96634167`): con el @ encendido, las listas llegan SIN la clave `username`.
 * Sólo con el `'true'` exacto; por defecto, la forma de v2.139.0.
 */
export const CLAVE_LISTAS_SIN_ARROBA_MOCK = 'payme.app.mock.listas_sin_arroba.v1';

/**
 * Lo que el dueño v2.139.0 agrega a cada persona de amigos, solicitudes
 * entrantes, grupos y participantes: `{ username }` (el @, o `null`) sólo con
 * `USERNAME_ENABLED`; apagado —o con el seam del dueño anterior— nada.
 */
function arrobaEnListaMock(payme: string | null): { username: string | null } | Record<string, never> {
  if (!usernameMock() || leerSeam(CLAVE_LISTAS_SIN_ARROBA_MOCK) === 'true') return {};
  return { username: arrobaPorPaymeMock(payme) };
}

/**
 * El dueño guarda sólo el sha256 del código, con vencimiento a 60 s y
 * `consumed_at` (decisión 94, `google_redirect_codes`). El mock hace lo mismo,
 * y lo guarda en `localStorage` porque la vuelta es un documento NUEVO (el 303
 * recarga): es la «base» del mock, no un storage de la app.
 */
const CLAVE_CODIGOS_GOOGLE_REDIRECT = 'payme.app.mock.google_redirect_codes.v1';
const TTL_CODIGO_GOOGLE_REDIRECT_MS = 60_000;

interface CodigoGoogleRedirectMock {
  readonly expira: number;
  readonly consumido: boolean;
  /** D268 · el challenge al que quedó atado (`entrar:<challenge>`), o `null`: suelto. */
  readonly ligado?: string | null;
}

function leerCodigosGoogleRedirect(): Record<string, CodigoGoogleRedirectMock> {
  try {
    const raw = JSON.parse(localStorage.getItem(CLAVE_CODIGOS_GOOGLE_REDIRECT) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? raw as Record<string, CodigoGoogleRedirectMock> : {};
  } catch {
    return {};
  }
}

function guardarCodigosGoogleRedirect(codigos: Record<string, CodigoGoogleRedirectMock>): void {
  try { localStorage.setItem(CLAVE_CODIGOS_GOOGLE_REDIRECT, JSON.stringify(codigos)); } catch { /* demo en memoria */ }
}

/**
 * Lo que hace el dueño con el POST de Google al `login_uri`, en el riel mock:
 * consume el `id_token` como `google/login` y devuelve el FRAGMENTO del 303
 * (`services/googleRedirect.js`): el código, o el error opaco sin vínculo.
 */
export async function mockGoogleRedirectLoginUri(idToken: string, state?: string): Promise<string> {
  await waitSocialLatency();
  if (!validSocialCredential(idToken) || mockGoogleCredencialesConsumidas.has(idToken)
      || googleSinCuentaMock()) {
    mockGoogleCredencialesConsumidas.add(idToken);
    return 'google_redirect_error=social_auth_failed';
  }
  mockGoogleCredencialesConsumidas.add(idToken);
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const codigo = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const codigos = leerCodigosGoogleRedirect();
  codigos[await sha256Hex(codigo)] = {
    expira: Date.now() + TTL_CODIGO_GOOGLE_REDIRECT_MS,
    consumido: false,
    ligado: challengeDelEstado(state, 'entrar'),
  };
  guardarCodigosGoogleRedirect(codigos);
  return `google_redirect=${codigo}`;
}

/**
 * `POST /api/auth/google/redirect/redeem`: la misma respuesta que
 * `google/login`. Reusado, vencido o inexistente ⇒ `401 social_auth_failed`;
 * capability apagada ⇒ `404`.
 */
export async function mockGoogleRedirectRedeem(code: string, verifier?: string): Promise<StoredSession> {
  if (typeof code !== 'string') throw new MockApiError(400, 'validation_error');
  const origin = loadSession();
  await waitSocialLatency();
  if (!googleRedirectMock()) throw new MockApiError(404, 'not_found');
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(code)) throw new MockApiError(401, 'social_auth_failed');
  const codigos = leerCodigosGoogleRedirect();
  const clave = await sha256Hex(code);
  const fila = codigos[clave];
  if (!fila || fila.consumido || fila.expira <= Date.now() || !(await canjeAtado(fila.ligado, verifier))) {
    throw new MockApiError(401, 'social_auth_failed');
  }
  codigos[clave] = { ...fila, consumido: true };
  guardarCodigosGoogleRedirect(codigos);
  return persistMockSocialUser(MOCK_USER, 'google-redirect', origin, () => {
    state.user = { ...MOCK_USER };
    marcarProveedorVinculado(MOCK_USER.id, 'google');
    persist();
  });
}

// ─── «Crea tu cuenta» con Google en la misma pestaña · AF-GOOGLE-ALTA-REDIRECT ──

/**
 * `google_signup_pending` del dueño (decisión 102): sólo el sha256 del código,
 * 10 minutos, intentos que lo dejan vivo con tope de 5. En `localStorage`
 * porque la vuelta es un documento nuevo (la «base» del mock).
 */
export const CLAVE_ALTAS_PENDIENTES_MOCK = 'payme.app.mock.google_signup_pending.v1';
const TTL_ALTA_PENDIENTE_MS = 10 * 60_000;
const TOPE_INTENTOS_ALTA = 5;

interface AltaPendienteMock {
  readonly expira: number;
  intentos: number;
  readonly sinNombre: boolean;
  /** D268 · el challenge al que quedó atado (`crear:<challenge>`), o `null`: suelto (`alta:<id>`). */
  readonly ligado?: string | null;
}

function leerAltasPendientes(): Record<string, AltaPendienteMock> {
  try {
    const raw = JSON.parse(localStorage.getItem(CLAVE_ALTAS_PENDIENTES_MOCK) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? raw as Record<string, AltaPendienteMock> : {};
  } catch {
    return {};
  }
}

function guardarAltasPendientes(altas: Record<string, AltaPendienteMock>): void {
  try { localStorage.setItem(CLAVE_ALTAS_PENDIENTES_MOCK, JSON.stringify(altas)); } catch { /* demo en memoria */ }
}

/**
 * El POST de Google al `login_uri` CON `state` de alta, en el riel mock: el
 * dueño verifica y guarda la identidad hasta 10 min, SIN crear nada ni mirar si
 * existe una cuenta, y devuelve el mismo fragmento para todos.
 */
export async function mockGoogleRedirectSignupLoginUri(idToken: string, state?: string): Promise<string> {
  await waitSocialLatency();
  if (!validSocialCredential(idToken) || mockGoogleCredencialesConsumidas.has(idToken)) {
    mockGoogleCredencialesConsumidas.add(idToken);
    return 'google_redirect_error=social_auth_failed';
  }
  mockGoogleCredencialesConsumidas.add(idToken);
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const codigo = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const altas = leerAltasPendientes();
  altas[await sha256Hex(codigo)] = {
    expira: Date.now() + TTL_ALTA_PENDIENTE_MS,
    intentos: 0,
    sinNombre: googleSinNombreMock(),
    ligado: challengeDelEstado(state, 'crear'),
  };
  guardarAltasPendientes(altas);
  return `google_signup=${codigo}`;
}

// v2.173.0 · D252 · `referral_code` opcional (el link de invitación).
const CLAVES_CANJE_ALTA = new Set(['code', 'verifier', 'accepted_notice_version', 'legal_acceptance', 'invitation_token', 'first_name', 'last_name', 'referral_code']);

/**
 * `POST /api/auth/google/redirect/signup` · la lógica de `continue` sin el
 * `id_token` (wire §5). Terminal ⇒ la fila se borra; 422, 409 de versión legal,
 * 429 y 503 la dejan viva hasta 5 intentos, y después se quema (401).
 */
export async function mockGoogleRedirectSignup(data: GoogleRedirectSignupRequest): Promise<{ readonly created: boolean; readonly sesionNueva?: StoredSession }> {
  if (!data || typeof data !== 'object' || Object.keys(data).some((k) => !CLAVES_CANJE_ALTA.has(k))
      || typeof data.code !== 'string' || data.code.length < 20 || data.code.length > 200
      || typeof data.accepted_notice_version !== 'string'
      || !/^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$/.test(data.accepted_notice_version)) {
    throw new MockApiError(400, 'validation_error');
  }
  const origin = loadSession();
  await waitSocialLatency();
  if (!googleRedirectMock() || !googleAltaRedirectMock()) throw new MockApiError(404, 'not_found');
  const altas = leerAltasPendientes();
  const clave = await sha256Hex(data.code);
  const fila = altas[clave];
  // D268 · con el verifier equivocado, o sin él para un código atado, el dueño no encuentra la fila: 401 y nada se crea.
  if (fila && !(await canjeAtado(fila.ligado, data.verifier))) throw new MockApiError(401, 'social_auth_failed');
  if (!fila || fila.expira <= Date.now() || fila.intentos >= TOPE_INTENTOS_ALTA) {
    delete altas[clave];
    guardarAltasPendientes(altas);
    throw new MockApiError(401, 'social_auth_failed');
  }
  const terminal = () => { delete altas[clave]; guardarAltasPendientes(altas); };
  const vivo = (status: number, error: string): never => {
    fila.intentos += 1;
    if (fila.intentos >= TOPE_INTENTOS_ALTA) delete altas[clave];
    else altas[clave] = fila;
    guardarAltasPendientes(altas);
    throw new MockApiError(status, error);
  };

  if (!googleSinCuentaMock()) {
    terminal();
    return persistGoogleContinueResponse(
      cuerpoDeSesionMock(MOCK_USER, 'google-alta-redirect', { created: false }),
      'continue',
      origin,
      () => {
        state.user = { ...MOCK_USER };
        marcarProveedorVinculado(MOCK_USER.id, 'google');
        persist();
      },
    );
  }
  if (googleCorreoConCuentaMock()) {
    terminal();
    const linkIntent = `mock-link-intent-${crypto.randomUUID()}`;
    mockIntentosDeVinculo.set(linkIntent, { vence: Date.now() + VIDA_DEL_INTENTO_MS, errores: 0 });
    throw new MockApiError(409, 'link_required', { link_intent: linkIntent });
  }
  const traeInvitacion = typeof data.invitation_token === 'string'
    && data.invitation_token.length >= 20 && data.invitation_token.length <= 200;
  if (!traeInvitacion && !altaPublicaMock()) {
    terminal();
    throw new MockApiError(401, 'social_auth_failed');
  }
  if (data.accepted_notice_version !== MOCK_AVISO_VERSION) {
    terminal();
    throw new MockApiError(403, 'registration_not_available');
  }
  const nombreDeclarado = typeof data.first_name === 'string' && data.first_name.trim().length > 0
    && typeof data.last_name === 'string' && data.last_name.trim().length > 0;
  if (fila.sinNombre && !nombreDeclarado) vivo(422, 'profile_required');
  // Con el paquete 3.0.0 vigente, la aceptación tiene que ser la del par vigente.
  if (paqueteLegalMockEncendido()) {
    const a = data.legal_acceptance;
    if (!a || a.aviso_version !== MOCK_AVISO_VERSION || a.aviso_hash !== FRIEND_AVATAR_NOTICE_HASH
        || a.terminos_version !== MOCK_TERMINOS_PAR.version || a.terminos_hash !== MOCK_TERMINOS_PAR.hash
        || a.adult_declaration !== true) {
      // AB revierte la transacción completa. El 409 no consume intentos.
      throw new MockApiError(409, 'legal_version_mismatch');
    }
  }
  terminal();
  const nombre = fila.sinNombre
    ? { first_name: data.first_name!, last_name: data.last_name! }
    : { first_name: CLAIMS_GOOGLE_MOCK.given_name, last_name: CLAIMS_GOOGLE_MOCK.family_name };
  const user = { ...socialRegistrationUser(nombre), email: CLAIMS_GOOGLE_MOCK.email };
  return persistGoogleContinueResponse(
    cuerpoDeSesionMock(user, 'google-alta-redirect-alta', { created: true }),
    'continue',
    origin,
    () => {
      state.user = user;
      state.paymentMethods = [];
      marcarProveedorVinculado(user.id, 'google');
      setGoogleSinCuentaMock(false);
      // Como el dueño: el alta con `legal_acceptance` del par vigente deja la
      // constancia, así que la cuenta nueva no vuelve a ver la puerta legal.
      if (paqueteLegalMockEncendido() && data.legal_acceptance) {
        const aceptados = legalAceptadoMock();
        aceptados.add(user.id);
        guardarLegalAceptadoMock(aceptados);
      }
      persist();
    },
  );
}

/** La versión del aviso que publica el mock; `continue` exige ésta. */
export const MOCK_AVISO_VERSION = FRIEND_AVATAR_NOTICE_VERSION;

/**
 * La contraseña de la cuenta demo que «ya existe» en la rama `link_required`.
 * El mock no guarda contraseñas: ésta existe sólo para que el paso de conectar
 * tenga un caso correcto y uno incorrecto, que es lo que el dueño distingue.
 */
export const MOCK_CLAVE_DEMO_VINCULAR = 'demo'.repeat(3);

/**
 * `link_intent` vivos. Reglas del dueño (`social-auth-v1.json` ·
 * `google_continue_link`): un solo uso, 10 minutos, y al quinto error se quema.
 */
interface IntentoDeVinculo { readonly vence: number; errores: number }
const mockIntentosDeVinculo = new Map<string, IntentoDeVinculo>();
const VIDA_DEL_INTENTO_MS = 10 * 60 * 1000;
const ERRORES_HASTA_QUEMAR = 5;

/** Para tests y consola. No hay UI: esto no es una preferencia del usuario. */
export function setModoMonetarioMock(m: ModoMonetarioMock): void {
  try { localStorage.setItem(CLAVE_MODO, m); } catch { /* ver modoMonetarioMock */ }
}

interface PrivateFeatureMockFixture {
  profile: ProfileIdentityResponse;
  avatar: Blob | null;
  shortfallByMesa: Readonly<Record<string, ShortfallDetail>>;
}

let privateFeatureFixture: PrivateFeatureMockFixture | null = null;
let mockAvatar: Blob | null = null;

const MOCK_PROFILE_CREATED_AT = '2026-08-25T00:00:00.000Z';
const MOCK_SHORTFALL_CLOSED_AT = '2026-08-25T00:00:00.000Z';
const MOCK_SHORTFALL_CODE = 'PA-1099';

function defaultPrivateFeatureFixture(): PrivateFeatureMockFixture {
  const user = state.user;
  return {
    profile: {
      user: {
        ...user,
        phone: user.phone ?? null,
        birth_date: user.birth_date ?? null,
        created_at: user.created_at ?? MOCK_PROFILE_CREATED_AT,
        birth_date_set: user.birth_date_set ?? user.birth_date != null,
        is_adult: user.is_adult ?? null,
        avatar: user.avatar ?? null,
      },
    },
    avatar: mockAvatar,
    shortfallByMesa: {
      [MOCK_SHORTFALL_CODE]: {
        version: 1,
        detail_available: true,
        closed_at: MOCK_SHORTFALL_CLOSED_AT,
        shortfall_cents: 21000,
        unassigned_cents: 8000,
        rows: [{ display_name: 'Luis Cárdenas', due_cents: 13000 }],
      },
    },
  };
}

function activePrivateFeatureFixture(): PrivateFeatureMockFixture {
  return privateFeatureFixture ?? defaultPrivateFeatureFixture();
}

/** Seam exclusivo de Vitest para sustituir datos, no para habilitar el gate. */
export function installPrivateFeatureMockFixtureForTests(
  fixture: PrivateFeatureMockFixture,
): () => void {
  if (import.meta.env.MODE !== 'test') throw new Error('private_feature_mock_seam_forbidden');
  const previous = privateFeatureFixture;
  privateFeatureFixture = fixture;
  return () => { privateFeatureFixture = previous; };
}

/**
 * D293 · `error` exacto: `GET /api/config` contesta 500 (sin la config no se sabe si Viajes está encendido, y Mesas no
 * se queda esperando). No se consume.
 */
const CLAVE_CONFIG_MOCK = 'payme.app.mock.config.v1';

const CORREO_MOCK = 'payme.app.mock.email_change.v1';
function cambioCorreoMockActivo(): boolean { return leerSeam(CORREO_MOCK) === 'encendido'; }

// Sólo el estado de la confirmación ficticia sobrevive a una recarga.
const CONFIRMADA_MOCK = 'payme.app.mock.email_change_confirmed.v1';

export async function mockRequestEmailChange(newEmail: string, currentPassword: string, session: StoredSession): Promise<void> {
  if (!cambioCorreoMockActivo()) throw new MockApiError(404, 'not_found');
  if (session.user?.id !== state.user.id) throw new MockApiError(401, 'auth_required');
  if (state.linkedProvidersByUser[state.user.id]?.length) throw new MockApiError(403, 'email_change_external_identity');
  if (!newEmail || !currentPassword) throw new MockApiError(400, 'validation_error');
  if (newEmail.toLowerCase() === state.user.email.toLowerCase()) throw new MockApiError(400, 'email_unchanged');
}

export async function mockConfirmEmailChange(value: string): Promise<void> {
  if (!cambioCorreoMockActivo()) throw new MockApiError(404, 'not_found');
  if (value !== 'c'.repeat(43) || leerSeam(CONFIRMADA_MOCK) === 'true') {
    throw new MockApiError(403, 'email_change_invalid');
  }
  localStorage.setItem(CONFIRMADA_MOCK, 'true');
}

export async function mockGetConfig(): Promise<AppConfig> {
  if (leerSeam(CLAVE_CONFIG_MOCK) === 'error') return fail(500, 'internal_error');
  return delay({
    version: 'mock',
    currency: 'mxn',
    stripe_publishable_key: undefined,
    mesa_hold_seconds: 1800,
    payment_hold_seconds: 420,
    invitation_expiry_seconds: 86400,
    // C3 · con el dinero apagado la selección NO vence: el dueño publica `null`,
    // que es la ausencia explícita. Un número grande sería una mentira redonda.
    item_lock_seconds: (modoMonetarioMock() as { payments_enabled?: unknown })?.payments_enabled === true ? 600 : null,
    features: {
      ...(leerSeam(CORREO_MOCK) === 'ausente' ? {} : { account_email_change: cambioCorreoMockActivo() }),
      apple_pay: false,
      google_pay: false,
      stp_dispersal: false,
      ocr_real: false,
      social_auth: {
        google_sign_in: {
          enabled: true,
          registration: true,
          login: true,
          linking: true,
          web_client_id: 'mock-google-client-id',
        },
        facebook_sign_in: {
          enabled: true,
          registration: true,
          login: true,
          app_id: '1234567890',
          redirect_uri: `${ORIGEN_APP}/`,
        },
        recovery_email: { enabled: true, completion_route: '#/recovery' },
        password_login: { enabled: true },
      },
      account_birth_date: {
        supported: true,
        registration_required: false,
        write_once: true,
        adulthood_server_authoritative: true,
      },
      // C2b · forma exacta del dueño (`contract-mirror/routes/config.js:142-149`):
      // dos claves y nada más. `supported` es constante; el booleano vivo sale
      // del seam de arriba, que nace cerrado.
      signup: {
        supported: true,
        public_registration: altaPublicaMock(),
      },
      // AF-17 · forma exacta del dueño v2.92.0 (`contract-mirror/routes/config.js`):
      // clave de PRIMER NIVEL, dos claves. `one_tap_signup` sigue la regla del
      // dueño en lo que el mock modela: login y alta Google activos (fijos acá),
      // alta pública abierta y fecha de nacimiento no obligatoria (fija acá).
      // Con el seam en `false` la clave NO se publica: backend 2.91.0.
      ...(googleContinueMock()
        ? { google_continue: { supported: true, one_tap_signup: altaPublicaMock() } }
        : {}),
      // AF-GOOGLE-REDIRECT · forma exacta del dueño v2.136.0 (`contract-mirror/routes/config.js`).
      google_redirect: { supported: true, enabled: googleRedirectMock() },
      // AF-GOOGLE-ALTA-REDIRECT · v2.138.0: `enabled` exige también la fase 1,
      // como el dueño (wire §1). El bloque se sirve siempre.
      google_redirect_signup: { supported: true, enabled: googleRedirectMock() && googleAltaRedirectMock() },
      // AF-VINCULAR-GOOGLE · v2.141.0 · vincular en la misma pestaña (seam `…google_redirect_link.v1`).
      google_redirect_link: { supported: true, enabled: googleRedirectMock() && googleLinkRedirectMock() },
      // D268 · S-02 · v2.178.0 · bloque hermano, una clave (seam `…google_redirect_binding.v1` en `'apagado'`: ausente).
      ...(googleBindingMock() ? { google_redirect_binding: { supported: true } } : {}),
      // AF-USUARIO-ARROBA · forma exacta del dueño v2.137.0: el bloque se sirve
      // siempre, y `enabled` es `true` sólo con el seam en `'true'` exacto.
      username: { supported: true, enabled: usernameMock() },
      // AF-BORRAR-MESAS · v2.169.0 · seam `payme.app.mock.ocultar.v1` (`apagado`, `ausente`).
      ...(capacidadOcultarMock() === undefined ? {} : { hide_from_app: capacidadOcultarMock() }),
      // AF-VIAJES · v2.171.0 · el bloque se sirve siempre, como el dueño; `enabled` sólo con el seam (`viajesSeam.ts`).
      viajes: { supported: true, enabled: viajesMockEncendido() },
      // AF-LINK-DE-INVITACION · v2.173.0 · el bloque se sirve siempre, como el dueño; `enabled` sólo con el seam.
      invite_link: { supported: true, enabled: linkDeInvitacionMockEncendido() },
      // AF-5 · v2.211.0 · seam `payme.app.mock.link_preview.v1` (`encendido`, `sin_nombre`): sin él, el bloque no
      // existe (el dueño de antes), y la vista previa no se pide.
      ...(capacidadVistaPreviaMock() === undefined ? {} : { link_preview: capacidadVistaPreviaMock() }),
      // D464 · D466 · v2.193.0 (PR72) · seam `payme.app.mock.ticket_image.v1`: sin él, el bloque no existe (el
      // backend de hoy); `apagado`, el del dueño con su constante en `false`; `encendido`, 90 días + miniatura (D465).
      ...(capacidadFotoDelTicketMock() === undefined ? {} : { ticket_image: capacidadFotoDelTicketMock() }),
      // D484 · D486 · v2.196.0 (PR77) · seam `payme.app.mock.ocr_pages.v1 = encendido`: sin él, el bloque no existe
      // (el backend de antes). No dice nada de la foto del ticket (O3).
      ...(capacidadOcrPaginasMock() === undefined ? {} : { ocr_pages: capacidadOcrPaginasMock() }),
      wallet_rail: { enabled: false, account_activity: true },
      money_rail: modoMonetarioMock(),
      /**
       * ⚠️ FORMA ESPEJADA (`contract-mirror/services/ocrRail.js`, `a8611ec`),
       * a diferencia de `money_rail`, que se leyó de la fuente sin contrato.
       *
       * El mock es `mode: 'mock'` y ahí el emisor acepta los CUATRO a propósito
       * —nada llega a Textract—, así que el `accept` del selector se ensancha.
       * Es lo que hace que la demo no le angoste el picker a los iPhone.
       */
      ocr: {
        mode: 'mock',
        credentials_present: false,
        accepted_mime_types: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic'],
        provider_mime_types: ['image/jpeg', 'image/png'],
        // n81 · App Backend v2.133.0 (`services/ocrRail.js`): el piso que el
        // dueño publica para que el front avise antes de subir.
        min_image_bytes: 10240,
      },
      profile_identity: {
        supported: true,
        enabled: true,
        // U05 · 2.5.5 acá y 2.3.0 en `settlement_shortfall_detail`, abajo: la
        // asimetría es DATO del dueño, no un descuido. Este campo no acredita
        // por sí solo el acuse: la autoridad es /friends/avatar-notice.
        notice_version: FRIEND_AVATAR_NOTICE_VERSION,
        notice_required: true,
        activation_blocker: null,
        payme_id_mutable: false,
        avatar_public_url: false,
      },
      settlement_shortfall_detail: {
        supported: true,
        enabled: true,
        version: 1,
        owner_only: true,
        includes_tip: false,
        notice_version: '2.3.0',
        notice_required: true,
        activation_blocker: null,
      },
    },
  });
}

export async function mockProfileIdentity(): Promise<ProfileIdentityResponse> {
  return delay(activePrivateFeatureFixture().profile);
}

export async function mockUpdateProfileIdentity(
  name: { first_name: string; last_name: string },
): Promise<ProfileIdentityResponse> {
  const fixture = activePrivateFeatureFixture();
  const profile = {
    ...fixture.profile,
    user: {
      ...fixture.profile.user,
      first_name: profileNameInput(name.first_name),
      last_name: profileNameInput(name.last_name),
    },
  };
  if (privateFeatureFixture) {
    privateFeatureFixture = { ...fixture, profile };
  } else {
    state.user = {
      ...state.user,
      first_name: profile.user.first_name,
      last_name: profile.user.last_name,
    };
    persist();
  }
  return delay(profile);
}

export async function mockProfileAvatar(): Promise<PrivateAvatarBlob> {
  const avatar = activePrivateFeatureFixture().avatar;
  if (!avatar) throw new MockApiError(404, 'avatar_not_found');
  // El artefacto mock no tiene Sharp: conserva los bytes privados que el
  // navegador ya validó como JPG/PNG/WebP de hasta 5 MB. Aplicar acá el
  // límite de SALIDA del backend (JPEG normalizado <= 256 KiB) rechazaba una
  // foto normal de teléfono antes de que pudiera mostrarse.
  return delay({ blob: avatar });
}

export async function mockPutProfileAvatar(
  image: Blob,
  expectedRevision: string | null,
): Promise<ProfileAvatarResponse> {
  validateAvatarInput(image);
  const fixture = activePrivateFeatureFixture();
  if ((fixture.profile.user.avatar?.revision ?? null) !== expectedRevision) {
    throw new MockApiError(409, 'avatar_revision_conflict');
  }
  // No declarar JPEG sin transcodificar: cambiar sólo el MIME dejaba bytes
  // PNG/WebP etiquetados incorrectamente. El backend real sí normaliza con
  // Sharp; el mock guarda una copia fiel y privada durante esta sesión.
  const avatar = new Blob([await image.arrayBuffer()], { type: image.type });
  const metadata = {
    revision: crypto.randomUUID(),
    width: 128,
    height: 128,
    updated_at: new Date().toISOString(),
  };
  if (privateFeatureFixture) {
    privateFeatureFixture = {
      ...fixture,
      avatar,
      profile: { user: { ...fixture.profile.user, avatar: metadata } },
    };
  } else {
    mockAvatar = avatar;
    state.user = { ...state.user, avatar: metadata };
    persist();
  }
  return delay({ avatar: metadata });
}

export async function mockDeleteProfileAvatar(expectedRevision: string): Promise<void> {
  const fixture = activePrivateFeatureFixture();
  if (fixture.profile.user.avatar?.revision !== expectedRevision) {
    throw new MockApiError(409, 'avatar_revision_conflict');
  }
  if (privateFeatureFixture) {
    privateFeatureFixture = {
      ...fixture,
      avatar: null,
      profile: { user: { ...fixture.profile.user, avatar: null } },
    };
  } else {
    mockAvatar = null;
    state.user = { ...state.user, avatar: null };
    persist();
  }
  return delay(undefined);
}

export async function mockShortfallDetail(mesaCode: string): Promise<ShortfallDetail> {
  const detail = activePrivateFeatureFixture().shortfallByMesa[mesaCode];
  if (!detail) throw new MockApiError(404, 'shortfall_detail_not_found');
  return delay(detail);
}

// ─── Auth ──────────────────────────────────────────────────

/** "sofi.lopez@mail.com" → "Sofi": el que prueba la demo se ve saludado por su
 *  propio nombre en vez del de la persona de ejemplo. */
function nameFromEmail(email: string): string | null {
  const local = email.split('@')[0]?.replace(/[._-]+/g, ' ').trim();
  if (!local) return null;
  const first = local.split(' ')[0];
  if (!first || first.length < 2 || /^\d+$/.test(first)) return null;
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

export async function mockLogin(email: string, _password: string): Promise<StoredSession> {
  const derived = nameFromEmail(email);
  const user = {
    ...MOCK_USER,
    email: email || MOCK_USER.email,
    /**
     * 🔴 El `payme_id` SIGUE AL NOMBRE, y esto es un arreglo.
     *
     * Antes se derivaba `first_name` del email y se heredaba el `payme_id` del
     * usuario sembrado. Resultado: alguien entraba como `juan@ejemplo.mx`, la
     * app lo saludaba «Juan» y le mostraba **`payme_mx_mati`** en Más y en el
     * encabezado de Avisos.
     *
     * Por qué importa más de lo que parece:
     *  · el `payme_id` es **la identidad con la que te encuentran tus amigos**.
     *    Que sea la de otra persona contradice el modelo que la demo enseña;
     *  · en un link público, cada desconocido veía el nombre propio del dueño
     *    de la demo como si fuera su identificador;
     *  · históricamente también aparecía en cabeceras; hoy permanece sólo en
     *    superficies propias de sólo lectura, como Configuración.
     *
     * El comentario de `paymeIdFromName` ya prometía esta conducta —"sale de SU
     * nombre, no del usuario de ejemplo"— y `mockRegister` la cumplía. El que
     * no la cumplía era este camino. **Un comentario correcto al lado de un
     * código que hace otra cosa es peor que no tener comentario.**
     *
     * Quien entre con el email del usuario sembrado obtiene `payme_mx_mati`
     * igual, porque el nombre deriva a lo mismo: no es un caso especial.
     */
    ...(derived && { first_name: derived, last_name: '', payme_id: paymeIdFromName(derived) }),
  };
  state.user = user;
  const session = createSession({
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    user,
  });
  saveSession(session);
  return delay(session);
}

/** GET /account/me (G-02, v2.20): el user vigente de la demo. */
export async function mockGetMe(): Promise<MeResponse> {
  return delay({ user: state.user });
}

/** "Sofía" → "payme_mx_sofia": el payme_id de una cuenta nueva sale de SU
 *  nombre, como en el backend real — no del usuario de ejemplo. */
function paymeIdFromName(firstName: string): string {
  const plano = firstName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return `payme_mx_${plano || 'nueva'}`;
}

/**
 * D252 · el último `referral_code` que llegó a un alta del mock, para que las
 * pruebas vean que el código del link llegó al alta (el dueño lo aplica en la
 * transacción de la cuenta; el mock sólo lo anota).
 */
export const CLAVE_ULTIMO_REFERIDO_MOCK = 'payme.app.mock.ultimo_referral_code.v1';

function anotarReferido(data: { readonly referral_code?: unknown }): void {
  if (data.referral_code === undefined) return;
  try { localStorage.setItem(CLAVE_ULTIMO_REFERIDO_MOCK, String(data.referral_code)); } catch { /* sin almacenamiento */ }
}

export async function mockRegister(data: RegisterRequest & { readonly referral_code?: string }): Promise<StoredSession> {
  anotarReferido(data);
  // El mock recorre la misma compuerta de superficie: sin una autoridad con
  // forma válida no hay alta. No pretende validar email/TTL/one-use —eso sólo
  // lo acredita el owner y PostgreSQL—, pero tampoco enseña un registro abierto.
  // C2b · con el alta abierta la invitación deja de ser obligatoria; si llega,
  // se sigue exigiendo que tenga forma de autoridad. Con el alta cerrada, todo
  // igual que antes. El 403 es el MISMO en los dos casos: el mock no puede
  // enseñar a distinguir motivos que el dueño publica como opacos.
  const tokenPresente = data.invitation_token !== undefined;
  const tokenValido = typeof data.invitation_token === 'string'
    && data.invitation_token.length >= 20
    && data.invitation_token.length <= 200;
  if (tokenPresente ? !tokenValido : !altaPublicaMock()) {
    throw new MockApiError(403, 'registration_not_available');
  }
  // Una cuenta NUEVA nace como en el backend real: sin métodos de pago y con
  // payme_id propio. Heredar los del seed hacía INEJERCITABLE el camino del
  // pagador primerizo —el primero que recorre un usuario real, porque la
  // garantía exige tarjeta guardada y Apple/Google están apagados— y servía
  // el payme_id de la persona de ejemplo a cualquier registro. El usuario del
  // SEED conserva sus dos tarjetas: entra por mockLogin, que no toca esto.
  const { invitation_token: _authority, password: _password, ...profile } = data;
  state.user = { ...MOCK_USER, ...profile, payme_id: paymeIdFromName(data.first_name) };
  state.paymentMethods = [];
  const session = createSession({
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    user: state.user,
  });
  saveSession(session);
  return delay(session);
}

interface MockFacebookIntent {
  readonly purpose: 'login' | 'register';
  readonly expiresAt: number;
  readonly registration: FacebookRegisterStartRequest | null;
}

const mockFacebookIntents = new Map<string, MockFacebookIntent>();
let mockRecoveryIssued = false;

function validSocialCredential(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 20 && value.length <= 8192;
}

function waitSocialLatency(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, latencia()));
}

async function persistMockSocialUser(
  user: typeof MOCK_USER,
  suffix: string,
  origin: StoredSession | null,
  onAccepted: () => void,
  expectedStateWitness?: SessionStateWitness,
): Promise<StoredSession> {
  return persistSocialSessionResponse({
    user: {
      id: user.id,
      payme_id: user.payme_id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
    },
    access_token: `mock-social-access-${suffix}-${crypto.randomUUID()}`,
    refresh_token: `mock-social-refresh-${suffix}-${crypto.randomUUID()}`,
    expires_in: 900,
  }, origin, onAccepted, expectedStateWitness);
}

function socialRegistrationUser(data: Pick<GoogleRegisterRequest, 'first_name' | 'last_name'>) {
  return {
    ...MOCK_USER,
    email: 'registro.social@payme.local',
    first_name: data.first_name.trim(),
    last_name: data.last_name.trim(),
    payme_id: paymeIdFromName(data.first_name),
  };
}

export async function mockGoogleLogin(idToken: string): Promise<StoredSession> {
  if (!validSocialCredential(idToken)) throw new MockApiError(400, 'validation_error');
  const origin = loadSession();
  await waitSocialLatency();
  if (mockGoogleCredencialesConsumidas.has(idToken)) throw new MockApiError(401, 'social_auth_failed');
  mockGoogleCredencialesConsumidas.add(idToken);
  if (googleSinCuentaMock()) throw new MockApiError(401, 'social_auth_failed');
  return persistMockSocialUser(MOCK_USER, 'google-login', origin, () => {
    state.user = { ...MOCK_USER };
    // AF-09 · en el dueño, `google/login` resuelve SÓLO por binding activo: nadie
    // entra con Google sin tenerlo vinculado. Sin esta línea el mock mostraría
    // «No vinculada» a quien acaba de entrar con Google, que es un estado que el
    // backend real no puede producir. No cambia qué devuelve este login.
    marcarProveedorVinculado(MOCK_USER.id, 'google');
    persist();
  });
}

export async function mockGoogleRegister(data: GoogleRegisterRequest): Promise<StoredSession> {
  // C2b · el DTO social del dueño es strict POR MODO: `email` sólo se acepta
  // con el alta abierta, y con el alta cerrada lo rechaza con `validation_error`.
  // D268 · S-01 · y con el alta abierta se ACEPTA y se IGNORA: la cuenta toma el
  // correo verificado de Google (el del mock es fijo).
  const traeToken = data.invitation_token !== undefined;
  const tokenSocialValido = typeof data.invitation_token === 'string'
    && data.invitation_token.length >= 20 && data.invitation_token.length <= 200;
  if (data.email !== undefined && !altaPublicaMock()) {
    throw new MockApiError(400, 'validation_error');
  }
  if (!validSocialCredential(data.id_token)
      || (traeToken ? !tokenSocialValido : !altaPublicaMock())
      || !data.first_name.trim() || data.first_name.length > 100
      || !data.last_name.trim() || data.last_name.length > 100) {
    throw new MockApiError(403, 'registration_not_available');
  }
  if (mockGoogleCredencialesConsumidas.has(data.id_token)) {
    throw new MockApiError(403, 'registration_not_available');
  }
  mockGoogleCredencialesConsumidas.add(data.id_token);
  const origin = loadSession();
  await waitSocialLatency();
  const user = socialRegistrationUser(data);
  return persistMockSocialUser(user, 'google-register', origin, () => {
    state.user = user;
    state.paymentMethods = [];
    // AF-16 · la identidad ahora tiene cuenta: el próximo ingreso con Google
    // entra directo, como en el dueño después del alta.
    setGoogleSinCuentaMock(false);
    // AF-09 · el alta social del dueño deja el binding creado. Mismo motivo que
    // en `mockGoogleLogin`: que el mock no invente una cuenta desvinculada.
    marcarProveedorVinculado(user.id, 'google');
    persist();
  });
}

/**
 * AF-17 · `POST /api/auth/google/continue` · réplica del contrato v2.92.0 en lo
 * que el mock puede modelar. El orden de las ramas sigue al dueño: la
 * credencial se consume ANTES de cualquier rechazo posterior a la verificación.
 */
export async function mockGoogleContinue(data: GoogleContinueRequest): Promise<{ readonly created: boolean; readonly sesionNueva?: StoredSession }> {
  if (!validSocialCredential(data.id_token)
      || !/^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$/.test(data.accepted_notice_version)) {
    throw new MockApiError(400, 'validation_error');
  }
  const origin = loadSession();
  await waitSocialLatency();
  if (mockGoogleCredencialesConsumidas.has(data.id_token)) throw new MockApiError(401, 'social_auth_failed');
  mockGoogleCredencialesConsumidas.add(data.id_token);

  if (!googleSinCuentaMock()) {
    return persistGoogleContinueResponse(
      cuerpoDeSesionMock(MOCK_USER, 'google-continue', { created: false }),
      'continue',
      origin,
      () => {
        state.user = { ...MOCK_USER };
        marcarProveedorVinculado(MOCK_USER.id, 'google');
        persist();
      },
    );
  }

  // Sin vínculo. El correo verificado ya es de una cuenta con contraseña: se
  // pide conectarla; no se crea ni se vincula nada todavía.
  if (googleCorreoConCuentaMock()) {
    const linkIntent = `mock-link-intent-${crypto.randomUUID()}`;
    mockIntentosDeVinculo.set(linkIntent, { vence: Date.now() + VIDA_DEL_INTENTO_MS, errores: 0 });
    throw new MockApiError(409, 'link_required', { link_intent: linkIntent });
  }

  const traeInvitacion = typeof data.invitation_token === 'string'
    && data.invitation_token.length >= 20 && data.invitation_token.length <= 200;
  // Sin autoridad de alta: la misma respuesta opaca que `/google/login`.
  if (!traeInvitacion && !altaPublicaMock()) throw new MockApiError(401, 'social_auth_failed');
  if (data.accepted_notice_version !== MOCK_AVISO_VERSION) {
    throw new MockApiError(403, 'registration_not_available');
  }
  const nombreDeclarado = typeof data.first_name === 'string' && data.first_name.trim().length > 0
    && typeof data.last_name === 'string' && data.last_name.trim().length > 0;
  if (googleSinNombreMock() && !nombreDeclarado) throw new MockApiError(422, 'profile_required');
  const nombre = googleSinNombreMock()
    ? { first_name: data.first_name!, last_name: data.last_name! }
    : { first_name: CLAIMS_GOOGLE_MOCK.given_name, last_name: CLAIMS_GOOGLE_MOCK.family_name };
  const user = { ...socialRegistrationUser(nombre), email: CLAIMS_GOOGLE_MOCK.email };
  return persistGoogleContinueResponse(
    cuerpoDeSesionMock(user, 'google-continue-alta', { created: true }),
    'continue',
    origin,
    () => {
      state.user = user;
      state.paymentMethods = [];
      marcarProveedorVinculado(user.id, 'google');
      setGoogleSinCuentaMock(false);
      persist();
    },
  );
}

/** AF-17 · `POST /api/auth/google/continue/link` · réplica del contrato v2.92.0. */
export async function mockGoogleContinueLink(data: GoogleContinueLinkRequest): Promise<{ readonly created: boolean }> {
  if (typeof data.link_intent !== 'string' || data.link_intent.length < 20 || data.link_intent.length > 200
      || typeof data.password !== 'string' || data.password.length < 8 || data.password.length > 128) {
    throw new MockApiError(400, 'validation_error');
  }
  const origin = loadSession();
  await waitSocialLatency();
  const intento = mockIntentosDeVinculo.get(data.link_intent);
  if (!intento || intento.vence <= Date.now()) {
    mockIntentosDeVinculo.delete(data.link_intent);
    throw new MockApiError(401, 'social_auth_failed');
  }
  if (data.password !== MOCK_CLAVE_DEMO_VINCULAR) {
    intento.errores += 1;
    if (intento.errores >= ERRORES_HASTA_QUEMAR) mockIntentosDeVinculo.delete(data.link_intent);
    throw new MockApiError(403, 'reauthentication_failed');
  }
  mockIntentosDeVinculo.delete(data.link_intent);
  return persistGoogleContinueResponse(
    cuerpoDeSesionMock(MOCK_USER, 'google-continue-link', { created: false, linked: true }),
    'link',
    origin,
    () => {
      state.user = { ...MOCK_USER };
      marcarProveedorVinculado(MOCK_USER.id, 'google');
      setGoogleSinCuentaMock(false);
      persist();
    },
  );
}

/** El cuerpo con la forma del dueño: sesión + las claves de `continue`. */
function cuerpoDeSesionMock(
  user: typeof MOCK_USER,
  suffix: string,
  extra: { readonly created: boolean; readonly linked?: true },
): Record<string, unknown> {
  return {
    user: {
      id: user.id,
      payme_id: user.payme_id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
    },
    access_token: `mock-social-access-${suffix}-${crypto.randomUUID()}`,
    refresh_token: `mock-social-refresh-${suffix}-${crypto.randomUUID()}`,
    expires_in: 900,
    ...extra,
  };
}

function marcarProveedorVinculado(userId: string, provider: 'google'): void {
  const lista = state.linkedProvidersByUser[userId] ?? [];
  if (!lista.includes(provider)) state.linkedProvidersByUser[userId] = [...lista, provider].sort();
}

/** `GET /api/account/me/linked-providers` · la forma cruda; decodifica la fachada. */
export async function mockGetLinkedProviders(): Promise<unknown> {
  return delay({ linked_providers: [...(state.linkedProvidersByUser[state.user.id] ?? [])].sort() });
}

/**
 * `id_token` ya presentados a `google/link`. El dueño los consume también en el
 * camino idempotente: reenviar el MISMO es `social_auth_failed` 401.
 */
const mockLinkCredentialsUsed = new Set<string>();

/**
 * `POST /api/auth/google/link` · réplica del contrato v2.91.0.
 *
 * Valida el DTO con los límites del dueño (`schemas/index.js:210-213`:
 * `id_token` 20–8192, `current_password` 8–128, `.strict()`), y es idempotente
 * SÓLO para la misma cuenta: `already_linked: true` si ya estaba.
 *
 * ⚠️ **Lo que el mock NO reproduce, dicho:** la contraseña incorrecta (403). El
 * mock no guarda contraseñas —su login acepta cualquiera—, así que acá no existe
 * un camino natural a `reauthentication_failed`. Inventar una «contraseña mala»
 * de mentira le enseñaría a la demo una regla que el producto no tiene. La vista
 * previa llega a ese estado reemplazando la fachada, no desde acá.
 */
export async function mockGoogleLink(data: GoogleLinkRequest): Promise<unknown> {
  const keys = Object.keys(data).sort();
  if (keys.length !== 2 || keys[0] !== 'current_password' || keys[1] !== 'id_token'
      || !validSocialCredential(data.id_token)
      || typeof data.current_password !== 'string'
      || data.current_password.length < 8 || data.current_password.length > 128) {
    throw new MockApiError(400, 'validation_error');
  }
  await waitSocialLatency();
  if (mockLinkCredentialsUsed.has(data.id_token)) throw new MockApiError(401, 'social_auth_failed');
  mockLinkCredentialsUsed.add(data.id_token);
  const alreadyLinked = (state.linkedProvidersByUser[state.user.id] ?? []).includes('google');
  if (!alreadyLinked) {
    marcarProveedorVinculado(state.user.id, 'google');
    persist();
  }
  return { linked: true, provider: 'google', already_linked: alreadyLinked };
}

// ─── AF-VINCULAR-GOOGLE · decisión 107, punto 1 · vincular en la misma pestaña ───
//
// Réplica del dueño v2.141.0 (`services/googleLinkRedirect.js`, wire
// `GOOGLE_VINCULAR_REDIRECT_D107_WIRE.md`). La ida a Google es un documento
// nuevo, así que los intentos y los fallos viven en `localStorage` del mock (la
// «base» del dueño), no en memoria, igual que los códigos de la fase 1.

/** Seam de `features.google_redirect_link`: encendido sólo con el `'true'` exacto. */
export const CLAVE_GOOGLE_LINK_REDIRECT = 'payme.app.mock.google_redirect_link.v1';

export function googleLinkRedirectMock(): boolean {
  return leerSeam(CLAVE_GOOGLE_LINK_REDIRECT) === 'true';
}

/**
 * Seam de e2e: la vuelta de Google con un error del wire (`csrf_failed`,
 * `social_auth_failed` o `temporarily_unavailable`). Otro valor, sin efecto.
 */
export const CLAVE_GOOGLE_LINK_VUELTA = 'payme.app.mock.google_link_vuelta.v1';

/** Intentos por cuenta: uno vivo a la vez (un `start` nuevo reemplaza el anterior). */
export const CLAVE_INTENTOS_VINCULAR = 'payme.app.mock.google_link_intents.v1';
const CLAVE_FALLOS_VINCULAR = 'payme.app.mock.google_link_fallos.v1';
const VIDA_INTENTO_VINCULAR_MS = 9 * 60 * 1000;
const TOPE_FALLOS_VINCULAR_POR_HORA = 5;
const UNA_HORA_MS = 60 * 60 * 1000;

interface IntentoVincularMock {
  readonly idHash: string;
  readonly vence: number;
  readonly anotado: boolean;
  readonly errores: number;
}

function leerJsonMock<T>(clave: string): Record<string, T> {
  try {
    const raw = JSON.parse(localStorage.getItem(clave) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? raw as Record<string, T> : {};
  } catch {
    return {};
  }
}

function guardarJsonMock(clave: string, valor: unknown): void {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* demo en memoria */ }
}

/** Los fallos de contraseña de la cuenta en la última hora (el tope del dueño, §3). */
function fallosRecientesDe(usuario: string): number[] {
  const todos = leerJsonMock<number[]>(CLAVE_FALLOS_VINCULAR);
  return (todos[usuario] ?? []).filter((t) => t > Date.now() - UNA_HORA_MS);
}

function anotarFalloDe(usuario: string): void {
  const todos = leerJsonMock<number[]>(CLAVE_FALLOS_VINCULAR);
  todos[usuario] = [...fallosRecientesDe(usuario), Date.now()];
  guardarJsonMock(CLAVE_FALLOS_VINCULAR, todos);
}

/** `POST /api/auth/google/link/redirect/start` → `{ state: "vincular:<id>" }`. */
export async function mockGoogleLinkRedirectStart(): Promise<unknown> {
  await waitSocialLatency();
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const id = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const intentos = leerJsonMock<IntentoVincularMock>(CLAVE_INTENTOS_VINCULAR);
  intentos[state.user.id] = { idHash: await sha256Hex(id), vence: Date.now() + VIDA_INTENTO_VINCULAR_MS, anotado: false, errores: 0 };
  guardarJsonMock(CLAVE_INTENTOS_VINCULAR, intentos);
  return { state: `vincular:${id}` };
}

/**
 * El POST de Google al `login_uri` con `state` de vínculo, en el riel mock:
 * anota la cuenta de Google en el intento vivo y vuelve con `google_link=listo`
 * (no vincula ni mira si es de otra cuenta). Intento inexistente, vencido o ya
 * anotado ⇒ el mismo `social_auth_failed` opaco.
 */
export async function mockGoogleRedirectLinkLoginUri(idToken: string, stateValue: string): Promise<string> {
  await waitSocialLatency();
  const forzado = leerSeam(CLAVE_GOOGLE_LINK_VUELTA);
  if (forzado === 'csrf_failed' || forzado === 'social_auth_failed' || forzado === 'temporarily_unavailable') {
    return `google_redirect_error=${forzado}`;
  }
  const m = /^vincular:([A-Za-z0-9_-]{20,200})$/.exec(stateValue);
  if (!m || !validSocialCredential(idToken) || mockGoogleCredencialesConsumidas.has(idToken)) {
    return 'google_redirect_error=social_auth_failed';
  }
  mockGoogleCredencialesConsumidas.add(idToken);
  const hash = await sha256Hex(m[1]!);
  const intentos = leerJsonMock<IntentoVincularMock>(CLAVE_INTENTOS_VINCULAR);
  const usuario = Object.keys(intentos).find((u) => intentos[u]!.idHash === hash);
  const intento = usuario === undefined ? undefined : intentos[usuario];
  if (usuario === undefined || !intento || intento.vence <= Date.now() || intento.anotado) {
    return 'google_redirect_error=social_auth_failed';
  }
  intentos[usuario] = { ...intento, anotado: true };
  guardarJsonMock(CLAVE_INTENTOS_VINCULAR, intentos);
  return 'google_link=listo';
}

/**
 * `POST /api/auth/google/link/redirect/complete`. La contraseña «buena» es la
 * misma de la demo de `continue/link` (`MOCK_CLAVE_DEMO_VINCULAR`): el mock no
 * guarda contraseñas, y ése ya es su camino a `reauthentication_failed`.
 * - tope: 5 contraseñas equivocadas por cuenta y por hora ⇒ `429`, sin probarla;
 * - sin intento vivo y anotado ⇒ `401 social_auth_failed`;
 * - equivocada ⇒ `403` y el intento sigue; al quinto error del intento, se quema.
 */
export async function mockGoogleLinkRedirectComplete(data: GoogleLinkRedirectCompleteRequest): Promise<unknown> {
  const keys = Object.keys(data);
  if (keys.length !== 1 || keys[0] !== 'current_password' || typeof data.current_password !== 'string'
      || data.current_password.length < 8 || data.current_password.length > 128) {
    throw new MockApiError(400, 'validation_error');
  }
  await waitSocialLatency();
  const usuario = state.user.id;
  if (fallosRecientesDe(usuario).length >= TOPE_FALLOS_VINCULAR_POR_HORA) {
    throw new MockApiError(429, 'too_many_link_attempts');
  }
  const intentos = leerJsonMock<IntentoVincularMock>(CLAVE_INTENTOS_VINCULAR);
  const intento = intentos[usuario];
  if (!intento || intento.vence <= Date.now() || !intento.anotado) {
    delete intentos[usuario];
    guardarJsonMock(CLAVE_INTENTOS_VINCULAR, intentos);
    throw new MockApiError(401, 'social_auth_failed');
  }
  if (data.current_password !== MOCK_CLAVE_DEMO_VINCULAR) {
    anotarFalloDe(usuario);
    if (intento.errores + 1 >= ERRORES_HASTA_QUEMAR) delete intentos[usuario];
    else intentos[usuario] = { ...intento, errores: intento.errores + 1 };
    guardarJsonMock(CLAVE_INTENTOS_VINCULAR, intentos);
    throw new MockApiError(403, 'reauthentication_failed');
  }
  delete intentos[usuario];
  guardarJsonMock(CLAVE_INTENTOS_VINCULAR, intentos);
  const alreadyLinked = (state.linkedProvidersByUser[usuario] ?? []).includes('google');
  if (!alreadyLinked) {
    marcarProveedorVinculado(usuario, 'google');
    persist();
  }
  return { linked: true, provider: 'google', already_linked: alreadyLinked };
}

async function mockFacebookStart(
  purpose: 'login' | 'register',
  registration: FacebookRegisterStartRequest | null,
): Promise<FacebookStartResponse> {
  const stateValue = `mock-facebook-state-${crypto.randomUUID()}`;
  const expiresAt = Date.now() + 10 * 60 * 1000;
  mockFacebookIntents.set(stateValue, { purpose, registration, expiresAt });
  const authorization = new URL('https://www.facebook.com/v99.0/dialog/oauth');
  authorization.searchParams.set('client_id', '1234567890');
  authorization.searchParams.set('redirect_uri', `${ORIGEN_APP}/`);
  authorization.searchParams.set('response_type', 'code');
  authorization.searchParams.set('state', stateValue);
  return delay({
    authorization_url: authorization.toString(),
    expires_at: new Date(expiresAt).toISOString(),
  });
}

export function mockFacebookLoginStart(): Promise<FacebookStartResponse> {
  return mockFacebookStart('login', null);
}

export function mockFacebookRegisterStart(
  data: FacebookRegisterStartRequest,
): Promise<FacebookStartResponse> {
  if (typeof data.invitation_token !== 'string'
      || data.invitation_token.length < 20 || data.invitation_token.length > 200
      || !data.first_name.trim() || data.first_name.length > 100
      || !data.last_name.trim() || data.last_name.length > 100) {
    throw new MockApiError(403, 'registration_not_available');
  }
  return mockFacebookStart('register', { ...data });
}

async function mockFacebookComplete(
  purpose: 'login' | 'register',
  data: FacebookCompleteRequest,
  expectedStateWitness: SessionStateWitness,
): Promise<StoredSession> {
  const origin = loadSession();
  if (typeof data.state !== 'string' || data.state.length < 20 || data.state.length > 200
      || typeof data.code !== 'string' || data.code.length < 1 || data.code.length > 4096) {
    throw new MockApiError(400, 'validation_error');
  }
  const intent = mockFacebookIntents.get(data.state);
  // One-use incluso ante un purpose cruzado o expirado.
  mockFacebookIntents.delete(data.state);
  if (!intent || intent.purpose !== purpose || intent.expiresAt <= Date.now()) {
    throw new MockApiError(401, 'social_auth_failed');
  }
  await waitSocialLatency();
  if (purpose === 'register') {
    if (!intent.registration) throw new MockApiError(403, 'registration_not_available');
    const user = socialRegistrationUser(intent.registration);
    return persistMockSocialUser(user, 'facebook-register', origin, () => {
      state.user = user;
      state.paymentMethods = [];
      persist();
    }, expectedStateWitness);
  }
  return persistMockSocialUser(MOCK_USER, 'facebook-login', origin, () => {
    state.user = { ...MOCK_USER };
    persist();
  }, expectedStateWitness);
}

export function mockFacebookLoginComplete(
  data: FacebookCompleteRequest,
  expectedStateWitness: SessionStateWitness,
): Promise<StoredSession> {
  return mockFacebookComplete('login', data, expectedStateWitness);
}

export function mockFacebookRegisterComplete(
  data: FacebookCompleteRequest,
  expectedStateWitness: SessionStateWitness,
): Promise<StoredSession> {
  return mockFacebookComplete('register', data, expectedStateWitness);
}

export async function mockRequestRecovery(email: string): Promise<RecoveryRequestResponse> {
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new MockApiError(400, 'validation_error');
  }
  mockRecoveryIssued = true;
  return delay({ accepted: true });
}

export async function mockCompleteRecovery(
  token: string,
  newPassword: string,
): Promise<RecoveryCompleteResponse> {
  const passwordBytes = new TextEncoder().encode(newPassword).byteLength;
  if (!mockRecoveryIssued || token !== MOCK_RECOVERY_TOKEN
      || typeof newPassword !== 'string' || newPassword.length < 8
      || newPassword.length > 128 || passwordBytes > 72) {
    throw new MockApiError(403, 'recovery_not_available');
  }
  mockRecoveryIssued = false;
  return delay({ completed: true });
}

/** Fixture de UI, no copia del aviso legal productivo ni aprobación jurídica. */
/**
 * LEGAL-3.0.0 (AF1) · los textos nuevos del riel mock. Como el aviso, son
 * DEMOSTRACIÓN: no se copia texto legal al repo; la huella es de demo y no
 * acredita ningún texto productivo.
 */
/**
 * AF2 · el riel mock replica al dueño CON EL PAQUETE 3.0.0 APAGADO (estado de
 * AB1 recién desplegado): los tipos nuevos dan 404 `legal_text_not_found` y la
 * aceptación no se exige. `payme.app.mock.legal_3_0_0.v1 = 'on'` en
 * `localStorage` lo enciende, sólo para ejercitar casillas y puerta.
 */
export const MOCK_LEGAL_FLAG_KEY = 'payme.app.mock.legal_3_0_0.v1';
function paqueteLegalMockEncendido(): boolean {
  try { return localStorage.getItem(MOCK_LEGAL_FLAG_KEY) === 'on'; } catch { return false; }
}
const MOCK_TERMINOS_PAR = { version: '1.0.0', hash: 'd'.repeat(64) } as const;
const CLAVE_LEGAL_ACEPTADO = 'payme.app.mock.legal_aceptado.v1';
function legalAceptadoMock(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(CLAVE_LEGAL_ACEPTADO) ?? '[]') as string[]); } catch { return new Set(); }
}
function guardarLegalAceptadoMock(principales: Set<string>): void {
  try { localStorage.setItem(CLAVE_LEGAL_ACEPTADO, JSON.stringify([...principales])); } catch { /* demo */ }
}

export async function mockGetLegalText(kind: LegalTextKind): Promise<LegalTextResponse> {
  if (kind === 'aviso_privacidad') return mockGetPrivacyNotice();
  if (!paqueteLegalMockEncendido()) throw new MockApiError(404, 'legal_text_not_found');
  const demo = kind === 'terminos_uso'
    ? { ...MOCK_TERMINOS_PAR, body: 'TÉRMINOS DE DEMOSTRACIÓN. Este texto sólo ejercita la puesta a disposición en el modo demo; no son los Términos productivos de PayMe.' }
    : { version: '3.0.0', hash: 'e'.repeat(64), body: 'AVISO SIMPLIFICADO DE DEMOSTRACIÓN. Este texto sólo ejercita la puesta a disposición en el modo demo; no es el aviso productivo de PayMe.' };
  return delay({
    legal_text: { kind, ...demo, effective_from: '2026-09-25T00:00:00.000Z' },
  });
}

/**
 * LEGAL-3.0.0 (AF1) · el riel mock replica el dueño CON EL PAQUETE APAGADO
 * (estado de AB1 recién desplegado): nada que aceptar, y el POST contesta el
 * 409 del dueño. El estado encendido lo ejercitan los tests parchando la fachada.
 */
export async function mockGetLegalAcceptance(expectedSession: StoredSession): Promise<Record<string, unknown>> {
  requireCurrentMockSession(expectedSession);
  if (!paqueteLegalMockEncendido()) return delay({ required: false, aviso: null, terminos: null });
  return delay({
    required: !legalAceptadoMock().has(expectedSession.principal_id),
    aviso: { version: MOCK_AVISO_VERSION, hash: FRIEND_AVATAR_NOTICE_HASH },
    terminos: { ...MOCK_TERMINOS_PAR },
  });
}

export async function mockAcceptLegal(acceptance: LegalAcceptanceRequest, expectedSession: StoredSession): Promise<Record<string, unknown>> {
  requireCurrentMockSession(expectedSession);
  if (!paqueteLegalMockEncendido()) throw new MockApiError(409, 'legal_package_not_active');
  const claves = Object.keys(acceptance).sort().join(',');
  if (claves !== 'adult_declaration,aviso_hash,aviso_version,terminos_hash,terminos_version' || acceptance.adult_declaration !== true) {
    throw new MockApiError(400, 'validation_error');
  }
  if (acceptance.aviso_version !== MOCK_AVISO_VERSION || acceptance.aviso_hash !== FRIEND_AVATAR_NOTICE_HASH
      || acceptance.terminos_version !== MOCK_TERMINOS_PAR.version || acceptance.terminos_hash !== MOCK_TERMINOS_PAR.hash) {
    throw new MockApiError(409, 'legal_version_mismatch');
  }
  const aceptados = legalAceptadoMock();
  aceptados.add(expectedSession.principal_id);
  guardarLegalAceptadoMock(aceptados);
  // Decisión 45: aceptar el paquete registra también el «Entendido» de fotos.
  if (!mockFriendNoticeAcknowledgements.has(expectedSession.principal_id)) {
    mockFriendNoticeAcknowledgements.set(expectedSession.principal_id, new Date().toISOString());
  }
  return mockGetLegalAcceptance(expectedSession);
}

/**
 * AF2 · preferencias de notificaciones (E1) en el riel mock: el catálogo de
 * decisiones 33-37 con el dinero apagado —pagos `unavailable/payments_disabled`,
 * «amigo agregado» `unavailable/notice_pending`, seguridad `fixed_on` y tres
 * editables encendidas por default—, guardado por titular en memoria.
 */
const MOCK_NOTIF_EDITABLES = ['invitation_received', 'mesa_expired', 'friend_request_received'] as const;
const CLAVE_NOTIF_PREFS = 'payme.app.mock.notification_preferences.v1';
function notifPrefsMock(): Map<string, Map<string, boolean>> {
  try {
    const raw = JSON.parse(localStorage.getItem(CLAVE_NOTIF_PREFS) ?? '{}') as Record<string, Record<string, boolean>>;
    return new Map(Object.entries(raw).map(([p, v]) => [p, new Map(Object.entries(v))]));
  } catch { return new Map(); }
}
function guardarNotifPrefsMock(todas: Map<string, Map<string, boolean>>): void {
  try {
    localStorage.setItem(CLAVE_NOTIF_PREFS, JSON.stringify(Object.fromEntries([...todas].map(([p, v]) => [p, Object.fromEntries(v)]))));
  } catch { /* demo */ }
}

function mockNotifCatalogo(principalId: string): Record<string, unknown> {
  const propias = notifPrefsMock().get(principalId) ?? new Map<string, boolean>();
  const editable = (type: string) => ({ mode: 'editable', value: propias.get(type) ?? true, default: true });
  const pagos = (type: string) => ({ type, group: 'pagos', email: { mode: 'unavailable', reason: 'payments_disabled' } });
  return {
    notice_version: MOCK_AVISO_VERSION,
    channels: ['email'],
    items: [
      { type: 'account_recovery', group: 'seguridad', email: { mode: 'fixed_on' } },
      { type: 'account_deleted', group: 'seguridad', email: { mode: 'fixed_on' } },
      { type: 'invitation_received', group: 'mesas', email: editable('invitation_received') },
      { type: 'mesa_expired', group: 'mesas', email: editable('mesa_expired') },
      { type: 'friend_request_received', group: 'amigos', email: editable('friend_request_received') },
      { type: 'friend_added', group: 'amigos', email: { mode: 'unavailable', reason: 'notice_pending' } },
      pagos('mesa_paid_by_friend'), pagos('mesa_fully_paid'), pagos('payment_failed'),
      pagos('mesa_shortfall_charged'), pagos('mesa_garantia_impagos'), pagos('tip_received'),
    ],
  };
}

export async function mockGetNotificationPreferences(expectedSession: StoredSession): Promise<Record<string, unknown>> {
  requireCurrentMockSession(expectedSession);
  return delay(mockNotifCatalogo(expectedSession.principal_id));
}

export async function mockPutNotificationPreferences(
  body: NotificationPreferencesPut,
  expectedSession: StoredSession,
): Promise<Record<string, unknown>> {
  requireCurrentMockSession(expectedSession);
  // Cuerpo estricto del dueño: sólo editables y booleanos; lo demás es 400.
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MOCK_NOTIF_EDITABLES.length
      || body.items.some((item) => typeof item.email !== 'boolean' || Object.keys(item).length !== 2)) {
    throw new MockApiError(400, 'validation_error');
  }
  if (body.items.some((item) => !(MOCK_NOTIF_EDITABLES as readonly string[]).includes(item.type))) {
    throw new MockApiError(400, 'notification_preference_not_editable');
  }
  const todas = notifPrefsMock();
  const propias = todas.get(expectedSession.principal_id) ?? new Map<string, boolean>();
  for (const item of body.items) propias.set(item.type, item.email);
  todas.set(expectedSession.principal_id, propias);
  guardarNotifPrefsMock(todas);
  return delay(mockNotifCatalogo(expectedSession.principal_id));
}

/**
 * Seam de e2e: la latencia del aviso, en ms (0 a 10 000). Abre la ventana en la
 * que la pantalla todavía no tiene el aviso cargado, que es cuando el alta en
 * un toque aún no existe (AF-GOOGLE-ALTA-REDIRECT).
 */
export const CLAVE_LATENCIA_AVISO_MOCK = 'payme.app.mock.latencia_aviso_ms.v1';

function latenciaAvisoMock(): number {
  const n = Number(leerSeam(CLAVE_LATENCIA_AVISO_MOCK) ?? '0');
  return Number.isInteger(n) && n > 0 && n <= 10_000 ? n : 0;
}

/**
 * AF-ALTA-POPUP-D106 · seam de e2e: la versión del aviso. Sólo se usa con un
 * sufijo de prerelease (`2.3.0-rc.1`): la forma que el aviso admite y
 * `continue` no, que es el caso raro sin alta en un toque. Cualquier otro valor
 * se ignora y queda la versión de siempre.
 */
export const CLAVE_AVISO_VERSION_MOCK = 'payme.app.mock.aviso_version.v1';

function versionAvisoMock(): string {
  const v = leerSeam(CLAVE_AVISO_VERSION_MOCK);
  return v !== null && /^\d{1,4}\.\d{1,4}\.\d{1,4}-[0-9A-Za-z.]{1,10}$/.test(v) ? v : MOCK_AVISO_VERSION;
}

export async function mockGetPrivacyNotice(): Promise<LegalTextResponse> {
  const extra = latenciaAvisoMock();
  if (extra > 0) await new Promise((resolve) => setTimeout(resolve, extra));
  return delay({
    legal_text: {
      kind: 'aviso_privacidad',
      // AF-17 · era `0.0.0-demo-local`, una forma que el dueño NO acepta en
      // `accepted_notice_version` (`^\d{1,4}\.\d{1,4}\.\d{1,4}$`): con ella el
      // riel mock nunca podía ofrecer «Continuar con Google» en un toque. Que es
      // una demo lo sigue diciendo el cuerpo del aviso.
      version: versionAvisoMock(),
      hash: FRIEND_AVATAR_NOTICE_HASH,
      effective_from: '2026-08-12T00:00:00.000Z',
      body: 'AVISO DE DEMOSTRACIÓN. Este texto sólo ejercita la puesta a disposición en el modo demo; no es el aviso productivo de PayMe.',
    },
  });
}

export async function mockLogout(): Promise<void> {
  return delay(undefined);
}

// ─── Cuenta ────────────────────────────────────────────────

export async function mockBalance(): Promise<BalanceResponse> {
  // G-03 (v2.21): retenido + disponible, misma resta que el backend.
  const held = state.held_balance_cents;
  const available = state.balance_cents - held;
  return delay({
    balance_cents: state.balance_cents,
    balance_display: centsToDisplay(state.balance_cents),
    held_balance_cents: held,
    held_balance_display: centsToDisplay(held),
    available_cents: available,
    available_display: centsToDisplay(available),
    clabe: state.clabe,
    currency: 'mxn',
  });
}

/** GET /restaurants/:id (G-01, v2.21): resuelve el uuid del QR de la mesa. */
export async function mockGetRestaurant(id: string): Promise<RestaurantResponse> {
  const r = MOCK_RESTAURANTS.find((x) => x.id === id);
  if (!r) return fail(404, 'restaurant_not_found');
  return delay({ restaurant: { ...r } });
}

function normalizedMerchantName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  return name && name.length <= 200 ? name : null;
}

function normalizedMerchantRfc(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const rfc = value.normalize('NFC').toUpperCase().replace(/[\s-]/gu, '');
  return /^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/u.test(rfc) ? rfc : null;
}

/** POST /restaurants/resolve · owner-scoped, privado y record-only. */
export async function mockResolveRestaurant(
  input: RestaurantResolutionRequest,
): Promise<RestaurantResolutionResponse> {
  const session = loadSession();
  if (!session) return fail(401, 'unauthorized');
  const name = normalizedMerchantName(input.name);
  const rfc = normalizedMerchantRfc(input.rfc);
  const usefulRfc = rfc && !['XAXX010101000', 'XEXX010101000'].includes(rfc) ? rfc : null;
  const fallback = typeof input.fallback_key === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.fallback_key)
    ? input.fallback_key.toLowerCase()
    : null;
  const identity = usefulRfc
    ? `rfc:${usefulRfc}`
    : name
      ? `name:${name.toLowerCase()}`
      : fallback
        ? `unknown:${fallback}`
        : null;
  if (!identity) return fail(400, 'restaurant_identity_required');

  // D504 · D511 · la dirección, como el esquema del dueño: estricta. Una forma inválida es un 400, no se ignora.
  const address = input.address === undefined ? undefined : direccionDelLocal(input.address);
  if (address === null) return fail(400, 'validation_error');

  const byUser = state.restaurantResolutions[session.principal_id] ?? {};
  state.restaurantResolutions[session.principal_id] = byUser;
  const existing = byUser[identity];
  const restaurant = existing ?? {
    id: mockId('e'),
    name: name ?? 'Restaurante sin identificar',
    category: 'other',
    address: null,
  };
  byUser[identity] = restaurant;
  // Sólo en el privado, la primera que llega, y nunca con un RFC con forma de persona física (13 caracteres,
  // incluidos los genéricos). La respuesta no cambia: `restaurant.address` sigue siendo el de siempre.
  if (address && !rfcDePersonaFisica(rfc) && !state.restaurantLocalAddresses[restaurant.id]) {
    state.restaurantLocalAddresses[restaurant.id] = { ...address };
  }
  persist();
  return delay({ restaurant: { ...restaurant }, record_only: true });
}

/** D504 · un RFC de persona física tiene 13 caracteres (cuatro letras); el de una persona moral, 12. */
function rfcDePersonaFisica(rfc: string | null): boolean {
  return rfc !== null && rfc.length === 13;
}

export async function mockWalletTransactions(): Promise<WalletTransactionsResponse> {
  return delay({ transactions: [...state.walletTx], limit: 30, offset: 0 });
}

/** GET /account/history: pagos propios, más reciente primero. Replica la
 *  paginación real (limit default 20, máx 100) y los filtros from/to. */
export async function mockHistory(params?: {
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}): Promise<HistoryResponse> {
  const limit = Math.min(params?.limit ?? 20, 100);
  // `offset` espeja `historyQuery` del emisor: entero, mínimo 0, default 0.
  const offset = Math.max(0, Math.trunc(params?.offset ?? 0));
  // AF-BORRAR-MESAS · ni el pago suelto oculto ni los de una mesa oculta con su historial.
  let sorted = [...state.history].filter((h) => pagoEnHistorialMock(h.id, h.mesa_code))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (params?.from) sorted = sorted.filter((h) => h.date >= params.from!);
  if (params?.to) sorted = sorted.filter((h) => h.date <= params.to!);
  /**
   * `mesa_status` es VIVO, no foto: el emisor lo proyecta con `JOIN mesas` al
   * momento de la consulta (`routes/account.js`). `mockPayMesa` guarda el
   * estado del momento del pago, así que servirlo tal cual mentiría en el caso
   * corriente: pagás tu parte (la entrada nace `partially_paid`), la mesa
   * termina después, y el historial la seguiría mostrando viva — Historial
   * (§1.10) la excluiría para siempre. Se re-lee la mesa al servir; las del
   * seed sin mesa viva conservan su estado guardado.
   */
  const vivas = new Map(state.mesas.map((m) => [m.code, m.status]));
  const proyectado = sorted
    .slice(offset, offset + limit)
    .map((h) => (vivas.has(h.mesa_code) ? { ...h, mesa_status: vivas.get(h.mesa_code)! } : h));
  return delay({ history: proyectado, limit, offset });
}

export async function mockMovement(id: string): Promise<MovementDetailResponse> {
  const detail = state.movementDetails[id];
  if (!detail) return fail(404, 'movement_not_found');
  // AF-BORRAR-MESAS · el pago oculto da el mismo 404 (matriz del contrato).
  const pago = state.history.find((h) => h.id === id);
  if (pago && !pagoEnHistorialMock(id, pago.mesa_code)) return fail(404, 'movement_not_found');
  return delay(structuredClone(detail));
}

// ─── v2.18 · Fracciones (réplica de services/itemClaims.js del espejo) ─────

const FRACTION_VALUES = [2500, 3333, 5000, 6667, 7500, 10000];
const COMPLETING_TOLERANCE_BPS = 100;

/** bps efectivos contra lo que queda; 409 si no entra; absorbe restos <100. */
function effectiveBps(requestedBps: number, remainingBps: number): number {
  if (remainingBps <= 0 || requestedBps > remainingBps) {
    throw new MockApiError(409, 'fraction_not_available', {
      remaining_bps: Math.max(0, remainingBps),
    });
  }
  return remainingBps - requestedBps < COMPLETING_TOLERANCE_BPS ? remainingBps : requestedBps;
}

/** Precio de la fracción; la que COMPLETA ajusta para que el ítem cierre exacto. */
function priceFraction(priceCents: number, effBps: number, otherLive: MockClaim[]): number {
  const otherBps = otherLive.reduce((s, c) => s + c.fraction_bps, 0);
  if (otherBps + effBps >= 10000) {
    const others = otherLive.reduce(
      (s, c) => s + (c.amount_cents != null ? c.amount_cents : fractionAmount(priceCents, c.fraction_bps)),
      0,
    );
    return Math.max(0, priceCents - others);
  }
  return fractionAmount(priceCents, effBps);
}

// ─── Mesas ─────────────────────────────────────────────────

/**
 * AF-18 · los campos aditivos del dueño v2.93.0 en el riel mock, con seams
 * de `localStorage` (sin UI; el build real no los consulta):
 *
 * - `mesas_sin_campos_aditivos` = `'true'` ⇒ no se publica ninguno: backend
 *   2.92.0, conducta 0.168.0.
 * - `mesa_mi_estado` ⇒ el `my_status` que se publica, TAL CUAL (incluido un
 *   valor desconocido, para probar que no se personaliza). Por defecto
 *   `not_applicable`: la etiqueta genérica de siempre.
 *
 * ⚠️ Simplificaciones declaradas del mock: `participants_count` es
 * `expected_participants` (el mock no modela quién se sumó; el dueño cuenta
 * las filas activas de `mesa_participants`), y `my_paid_cents` es una parte
 * igual de lo pagado con `paid` y 0 en otro caso. Son valores de demo.
 */
const CLAVE_SIN_CAMPOS_ADITIVOS = 'payme.app.mock.mesas_sin_campos_aditivos.v1';
const CLAVE_MI_ESTADO = 'payme.app.mock.mesa_mi_estado.v1';

function camposAditivosMock(): boolean {
  return leerSeam(CLAVE_SIN_CAMPOS_ADITIVOS) !== 'true';
}

function conCamposAditivos(m: MockMesa): OpenMesa {
  const base = toOpenMesa(m);
  if (!camposAditivosMock()) return base;
  const estado = leerSeam(CLAVE_MI_ESTADO) ?? 'not_applicable';
  const parteIgual = m.expected_participants > 0
    ? Math.floor(m.total_cents / m.expected_participants)
    : 0;
  return {
    ...base,
    participants_count: m.expected_participants,
    my_status: estado,
    my_paid_cents: estado === 'paid' ? Math.min(m.paid_amount_cents, parteIgual) : 0,
    ...avanceAsignadoMock(m),
  };
}

/**
 * D389 · réplica del dueño 2.188.0: en una mesa SIN garantía, un plato de
 * importe 0 cuenta como cubierto aunque nadie lo haya elegido (enmienda a
 * D76/D81 sólo para el $0). Va en los tres lugares del dueño: el cierre por
 * selección completa (`items/lock`), la cobertura informativa (`complete()`) y
 * `assignment_complete` de `/mesas/open`. La mesa sin garantía del mock se
 * reconoce por `guarantee_mode === false` (el dueño exige además su marca
 * interna `sin_garantia`, que el mock no necesita: no tiene mesas legacy).
 * Y, como el dueño, una mesa sin ningún plato con importe no se da por
 * cubierta (`con_importe > 0`): el cierre por selección y la cobertura
 * informativa lo piden aparte; `assignment_complete` ya lo exige con
 * `total_cents > 0` y «líneas = total».
 */
function ceroCubierto(m: MockMesa, item: MockMesa['items'][number]): boolean {
  return m.guarantee_mode === false && item.price_cents * item.quantity === 0;
}

/**
 * Decisión 76 · réplica de `avanceAsignadoPorMesa` del dueño v2.134.0 (wire §5):
 * Σ por plato de `fractionAmount(línea, 10000 − restante)`, con el MISMO
 * restante que publica el detalle de la mesa — consumo: `remaining_bps`;
 * «igual» sin garantía: `informative_remaining_bps`; «igual» con garantía: null.
 */
function avanceAsignadoMock(m: MockMesa): {
  division_mode: 'consumo' | 'igual';
  assigned_cents: number | null;
  assignment_complete: boolean;
} {
  const sinDato = { division_mode: m.division_mode, assigned_cents: null, assignment_complete: false };
  let restanteDe: (item: MockMesa['items'][number]) => number;
  if (m.division_mode === 'consumo') {
    restanteDe = (item) => Math.max(0, 10000 - takenBps(item));
  } else if (admiteSeleccionInformativa(m)) {
    const mapa = restanteInformativoPorPlato(m);
    restanteDe = (item) => mapa.get(item.id) ?? 10000;
  } else {
    return sinDato;
  }
  let asignado = 0;
  let totalLineas = 0;
  let todo = m.items.length > 0;
  for (const item of m.items) {
    const linea = item.price_cents * item.quantity;
    const restante = restanteDe(item);
    todo = todo && (restante === 0 || ceroCubierto(m, item));
    totalLineas += linea;
    asignado += fractionAmount(linea, 10000 - restante);
  }
  if (!Number.isSafeInteger(asignado) || !Number.isSafeInteger(totalLineas)) return sinDato;
  return {
    division_mode: m.division_mode,
    assigned_cents: asignado,
    assignment_complete: m.total_cents > 0 && todo && totalLineas === m.total_cents && asignado === m.total_cents,
  };
}

/**
 * AF-24 · «Tus mesas» · `GET /api/mesas/mine` en el riel mock. Replica la forma
 * del dueño (`contract-mirror/routes/mesas.js:1064-1082`): SÓLO mesas propias
 * (abiertas por la cuenta o donde tiene una selección) y `mine` con lo que
 * eligió ESA cuenta. En `igual` se cuenta por casilleros propios, como el
 * dueño (`:995-1012`).
 *
 * Seam `payme.app.mock.mis_mesas.v1` (sin UI; el build real no lo consulta):
 * - `sin_cobro`: agrega dos mesas cerradas SIN cobro, el caso del corte con los
 *   pagos apagados, que es para lo que existe «Tus mesas». Son fixtures de
 *   demo, declarados.
 * - `vacio`: ninguna mesa. `error`: el dueño responde 500.
 * - `muchas`: 23 mesas cerradas sin cobro, para ejercitar la paginación (el
 *   límite por defecto del dueño es 20).
 */
const CLAVE_MIS_MESAS = 'payme.app.mock.mis_mesas.v1';

/** `informative_selection` de `/mesas/mine` (dueño `ownSelectionsForMesas`). */
function informativaPropiaDeMine(m: MockMesa): { informative_selection?: {
  source: 'informative';
  items: Array<{ item_id: string; declared_fraction_bps: number }>;
  updated_at: string | null;
} } {
  if (!admiteSeleccionInformativa(m)) return {};
  const propia = state.informativeSelections[informativeKey(m)];
  if (!propia?.items.length) return {};
  return { informative_selection: { source: 'informative', items: [...propia.items], updated_at: propia.updated_at } };
}

function mineDeMockMesa(m: MockMesa, withItems: boolean): {
  items_count: number;
  amount_cents: number;
  items?: Array<{ item_id: string; quantity: number; name: string; fraction_bps: number; amount_cents: number }>;
} {
  if (m.division_mode === 'igual') {
    const mios = (m.slots ?? []).filter((sl) => sl.claimedBy === 'user' && (sl.status === 'claimed' || sl.status === 'paid'));
    return {
      items_count: mios.length,
      amount_cents: mios.reduce((acc, sl) => acc + sl.amount_cents, 0),
      ...(withItems ? { items: [] } : {}),
    };
  }
  let items = 0;
  let monto = 0;
  const detail: Array<{ item_id: string; quantity: number; name: string; fraction_bps: number; amount_cents: number }> = [];
  for (const it of m.items) {
    const mios = it.claims.filter((c) => c.who === 'user');
    if (mios.length === 0) continue;
    items += 1;
    const fractionBps = mios.reduce((sum, claim) => sum + claim.fraction_bps, 0);
    const anteriores: MockClaim[] = [];
    let amountCents = 0;
    for (const claim of it.claims) {
      const cents = claim.amount_cents ?? priceFraction(it.price_cents * it.quantity, claim.fraction_bps, anteriores);
      anteriores.push({ ...claim, amount_cents: cents });
      if (claim.who === 'user') amountCents += cents;
    }
    monto += amountCents;
    detail.push({ item_id: it.id, quantity: it.quantity, name: it.name, fraction_bps: fractionBps, amount_cents: amountCents });
  }
  return { items_count: items, amount_cents: monto, ...(withItems ? { items: detail } : {}) };
}

export async function mockMisMesas(
  params?: { cursor?: string; limit?: number; detail?: 'items'; ticketImage?: boolean | 2 },
): Promise<unknown> {
  const seam = leerSeam(CLAVE_MIS_MESAS);
  if (seam === 'error') return fail(500, 'internal_error');
  // AF-BORRAR-MESAS · la mesa borrada de la app (M o MH) no se lista.
  const ocultas = ocultasDelUsuario();
  const todas = todasMisMesasMock(params?.detail === 'items').filter((m) => !(m.code in ocultas.mesas));
  const limit = Math.min(Math.max(params?.limit ?? 20, 1), 50);
  const desde = params?.cursor ? Number(atob(params.cursor)) || 0 : 0;
  // D464 · como el dueño 2.193.0: `ticket_image` sólo con la negociación y el modo encendido.
  // D484 · con `ticket_image_version=2`, además `pages` (cuántas fotos tiene el ticket; 0 sin foto).
  const conFoto = (params?.ticketImage === true || params?.ticketImage === 2) && fotoDelTicketMockEncendida();
  const v2 = params?.ticketImage === 2;
  const pagina = todas.slice(desde, desde + limit)
    .map((m) => (conFoto ? { ...m, ticket_image: v2 ? fotoDeMesaMockV2(m.code) : fotoDeMesaMock(m.code) } : m));
  const siguiente = desde + limit < todas.length ? btoa(String(desde + limit)) : null;
  return delay({ mesas: pagina, page: { limit, next_cursor: siguiente } });
}

/**
 * D464 · D466 · las fotos de los tickets del mock, para ver los tres estados con
 * el seam `mis_mesas = sin_cobro`: Café Tacuba con la foto completa, Tacos El
 * Güero sólo con la miniatura (la completa «se borró a los 90 días») y las
 * mesas del seed sin foto (cargadas a mano: el ícono de siempre).
 */
export const MESA_CON_FOTO_EN_ESTADISTICAS = 'PA-7500';
const FOTOS_DE_MESAS_MOCK: Readonly<Record<string, { thumb: boolean; full: boolean }>> = {
  [MESA_CON_FOTO_EN_ESTADISTICAS]: { thumb: true, full: true },
  'PA-6604': { thumb: true, full: true },
  'PA-7310': { thumb: true, full: false },
};

export function fotoDeMesaMock(code: string): { thumb: boolean; full: boolean } {
  // Ticket dibujado de la mesa abierta de la cuenta de prueba.
  if (code === 'PA-3121' && findMesa(code)?.openedByUser) return { thumb: true, full: true };
  return FOTOS_DE_MESAS_MOCK[code] ?? { thumb: false, full: false };
}

/**
 * D484 · D486 · cuántas fotos tiene el ticket de cada mesa del mock, con las
 * varias fotos encendidas: Café Tacuba se sacó en tres partes y Tacos El Güero
 * en dos (así hay un ticket con partes que NO es el último del visor); las
 * demás, en una.
 */
export const PARTES_DE_MESAS_MOCK: Readonly<Record<string, number>> = { 'PA-6604': 3, 'PA-7310': 2 };

export function partesDeMesaMock(code: string): number {
  const foto = fotoDeMesaMock(code);
  return foto.thumb ? PARTES_DE_MESAS_MOCK[code] ?? 1 : 0;
}

/** `ticket_image` con `ticket_image_version=2`: `{ thumb, full, pages }`, como el dueño 2.196.0. */
export function fotoDeMesaMockV2(code: string): { thumb: boolean; full: boolean; pages: number } {
  return { ...fotoDeMesaMock(code), pages: partesDeMesaMock(code) };
}

/** Todas las mesas de `/mesas/mine` (con los fixtures del seam), sin filtrar lo oculto ni paginar. */
function todasMisMesasMock(withItems: boolean) {
  const seam = leerSeam(CLAVE_MIS_MESAS);
  const params = withItems ? { detail: 'items' as const } : undefined;
  state.mesas.forEach(settleIfExpired);
  const propias = seam === 'vacio' ? [] : state.mesas
    .filter((m) => m.openedByUser || state.joinedMesaCodes.includes(m.code))
    .map((m) => ({
      id: m.id,
      code: m.code,
      restaurant: { name: m.restaurant.name, category: m.restaurant.category },
      status: m.status,
      division_mode: m.division_mode,
      guarantee_mode: m.guarantee_mode ?? true,
      closure_reason: m.closure_reason ?? null,
      // El mock no guarda la creación: se aproxima desde el vencimiento.
      created_at: new Date(Date.parse(m.expires_at) - 30 * 60_000).toISOString(),
      // Como el dueño: sólo si la cuenta declaró algo en esa mesa «igual».
      ...informativaPropiaDeMine(m),
      mine: mineDeMockMesa(m, params?.detail === 'items'),
    }));
  const fixtures = seam === 'sin_cobro' ? [
    {
      id: 'aaaaaaaa-0000-4000-8000-000000000001', code: 'PA-7310',
      restaurant: { name: 'Tacos El Güero', category: 'mexican' }, status: 'expired',
      division_mode: 'consumo', guarantee_mode: false, closure_reason: 'all_items_selected',
      created_at: new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString(),
      mine: {
        items_count: 3,
        amount_cents: 45000,
        ...(params?.detail === 'items' ? { items: [
          { item_id: 'item-7310-1', quantity: 2, name: 'Tacos al pastor', fraction_bps: 10000, amount_cents: 20000 },
          { item_id: 'item-7310-2', quantity: 1, name: 'Agua de jamaica', fraction_bps: 10000, amount_cents: 15000 },
          { item_id: 'item-7310-3', quantity: 1, name: 'Quesadilla', fraction_bps: 5000, amount_cents: 10000 },
        ] } : {}),
      },
    },
    {
      id: 'aaaaaaaa-0000-4000-8000-000000000002', code: 'PA-6604',
      restaurant: { name: 'Café Tacuba', category: 'cafe' }, status: 'expired',
      division_mode: 'igual', guarantee_mode: false, closure_reason: 'time',
      created_at: new Date(Date.now() - 6 * 24 * 60 * 60_000).toISOString(),
      mine: { items_count: 1, amount_cents: 18000, ...(params?.detail === 'items' ? { items: [] } : {}) },
    },
  ] : seam === 'muchas' ? Array.from({ length: 23 }, (_, i) => ({
    id: `bbbbbbbb-0000-4000-8000-${String(i).padStart(12, '0')}`, code: `PA-${String(5000 + i)}`,
    restaurant: { name: `Mesa de prueba ${i + 1}`, category: 'other' }, status: 'expired',
    division_mode: 'consumo', guarantee_mode: false, closure_reason: 'time',
    created_at: new Date(Date.now() - (i + 1) * 60 * 60_000).toISOString(),
    mine: {
      items_count: 1,
      amount_cents: 10000,
      ...(params?.detail === 'items' ? { items: [
        { item_id: `item-${i}`, quantity: 1, name: `Consumo ${i + 1}`, fraction_bps: 10000, amount_cents: 10000 },
      ] } : {}),
    },
  })) : [];
  return [...(seam === 'muchas' ? [] : propias), ...fixtures]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

// ─── AF-BORRAR-MESAS · D238/D239 · réplica de App Backend v2.169.0 ─────────
// `contract-mirror/contract/ocultamientos-v1.json` y `services/ocultamientos.js`.
// Ocultar por persona, nunca borrar. Seam `payme.app.mock.ocultar.v1`:
// `apagado` (la capacidad con `enabled: false`) o `ausente` (sin el bloque).

const CLAVE_OCULTAR_MOCK = 'payme.app.mock.ocultar.v1';
const MESA_ESTADOS_OCULTABLES = ['fully_paid', 'expired', 'settling', 'settled', 'dispersing', 'completed', 'auth_failed', 'cancelled', 'dispersed'] as const;

export function capacidadOcultarMock(): unknown {
  const seam = leerSeam(CLAVE_OCULTAR_MOCK);
  if (seam === 'ausente') return undefined;
  return { supported: true, enabled: seam !== 'apagado', hideable_mesa_statuses: [...MESA_ESTADOS_OCULTABLES] };
}

function ocultasDelUsuario(): { mesas: Record<string, boolean>; pagos: string[] } {
  const uid = state.user?.id ?? 'anon';
  if (!state.ocultamientos) state.ocultamientos = {};
  if (!state.ocultamientos[uid]) state.ocultamientos[uid] = { mesas: {}, pagos: [] };
  return state.ocultamientos[uid];
}

/** El pago sigue en el historial: ni suelto oculto (P) ni de una mesa oculta con su historial (MH). */
function pagoEnHistorialMock(pagoId: string, mesaCode: string): boolean {
  const o = ocultasDelUsuario();
  return !o.pagos.includes(pagoId) && o.mesas[mesaCode] !== true;
}

/** La mesa que el usuario ve en alguna superficie propia (la «huella»), con su estado; si no, `null` (404). */
function mesaConHuellaMock(code: string): { code: string; status: string } | null {
  const lista = todasMisMesasMock(false).find((m) => m.code === code);
  if (lista) return { code: lista.code, status: lista.status };
  const pago = state.history.find((h) => h.mesa_code === code);
  if (pago) {
    const viva = state.mesas.find((m) => m.code === code);
    return { code, status: viva ? viva.status : pago.mesa_status };
  }
  return null;
}

export async function mockOcultarMesa(code: string, body: { include_history: boolean }): Promise<unknown> {
  if (typeof body?.include_history !== 'boolean') return fail(400, 'validation_error', { issues: [] });
  const mesa = mesaConHuellaMock(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (!(MESA_ESTADOS_OCULTABLES as readonly string[]).includes(mesa.status)) {
    return fail(409, 'mesa_not_finished', { mesa_status: mesa.status });
  }
  const o = ocultasDelUsuario();
  // El alcance sólo se amplía: include_history = anterior OR pedido.
  o.mesas[code] = o.mesas[code] === true || body.include_history;
  persist();
  return delay({ mesa_code: code, hidden: true, include_history: o.mesas[code] });
}

export async function mockMostrarMesa(code: string): Promise<unknown> {
  if (!mesaConHuellaMock(code)) return fail(404, 'mesa_not_found');
  delete ocultasDelUsuario().mesas[code];
  persist();
  return delay({ mesa_code: code, hidden: false, include_history: false });
}

export async function mockOcultarPago(id: string): Promise<unknown> {
  const pago = state.history.find((h) => h.id === id);
  if (!pago) return fail(404, 'movement_not_found');
  const viva = state.mesas.find((m) => m.code === pago.mesa_code);
  const status = viva ? viva.status : pago.mesa_status;
  if (!(MESA_ESTADOS_OCULTABLES as readonly string[]).includes(status)) {
    return fail(409, 'movement_not_hideable', { mesa_status: status });
  }
  const o = ocultasDelUsuario();
  if (!o.pagos.includes(id)) o.pagos.push(id);
  persist();
  return delay({ id, hidden: true });
}

export async function mockMostrarPago(id: string): Promise<unknown> {
  if (!state.history.some((h) => h.id === id)) return fail(404, 'movement_not_found');
  const o = ocultasDelUsuario();
  o.pagos = o.pagos.filter((p) => p !== id);
  persist();
  return delay({ id, hidden: false });
}

function avisoPropioMock(n: { id: string; type: string }): boolean {
  const destinatario = state.destinatarioDeAviso?.[n.id];
  return destinatario === undefined ? n.type !== 'viaje_member_removed' : destinatario === state.user.id;
}

/** El aviso sigue a la vista: su mesa no está oculta (M o MH). Réplica de `avisoVisibleSql`. */
function avisoVisibleMock(n: NotificationsResponse['notifications'][number]): boolean {
  if (!avisoPropioMock(n)) return false;
  const o = ocultasDelUsuario();
  if (Object.keys(o.mesas).length === 0) return true;
  let code: string | undefined;
  if (n.related_entity_type === 'mesa') code = state.mesas.find((m) => m.id === n.related_entity_id || m.code === n.related_entity_id)?.code;
  if (n.related_entity_type === 'payment_attempt') code = state.history.find((h) => h.id === n.related_entity_id)?.mesa_code;
  return code === undefined || !(code in o.mesas);
}

export async function mockOpenMesas(): Promise<OpenMesasResponse> {
  state.mesas.forEach(settleIfExpired);
  return delay({
    mesas: state.mesas
      // G-28, cerrado en el backend v2.42.0: la mesa abierta es de **todos sus
      // participantes**, no sólo de quien la abrió. Filtrar por `openedByUser`
      // era acá el mismo defecto que `opener_user_id` allá — quien se sumaba
      // por un link leía "No tenés mesas abiertas" mientras debía plata, y sin
      // error que lo delatara.
      //
      // `joinedMesaCodes` es en el mock lo que `mesa_participants` con
      // `status = 'active'` es en el contrato: se escribe al canjear el link.
      .filter(
        (m) =>
          (m.openedByUser || state.joinedMesaCodes.includes(m.code)) &&
          (m.status === 'open' || m.status === 'partially_paid'),
      )
      .map(conCamposAditivos),
  });
}

/**
 * D360 · P09 · las mesas que el seam de «Tus mesas» (`sin_cobro`) agrega a
 * `/mesas/mine` no viven en el estado del mock. `GET /mesas/:code` las resuelve
 * acá, armadas en el momento y SIN guardarlas: sin esto, «Ver ticket completo»
 * materializaba la mesa de ejemplo (La Parolaccia) y la agregaba al estado, y
 * aparecía repetida en las listas. Los platos y lo propio coinciden con el
 * fixture de `todasMisMesasMock`.
 */
function mesaDeLosFixturesDeMisMesas(code: string): MockMesa | null {
  if (leerSeam(CLAVE_MIS_MESAS) !== 'sin_cobro') return null;
  type Item = MockMesa['items'][number];
  const plato = (id: string, name: string, price: number, quantity: number, mio: number | null): Item => ({
    id, name, category: 'other', price_cents: price, quantity, status: 'available', lockedBy: null, lock_expires_at: null,
    claims: mio === null ? [] : [{ who: 'user', fraction_bps: mio, amount_cents: Math.floor((price * quantity * mio) / 10000), status: 'locked' }],
  });
  const base = (id: string, nombre: string, division: 'consumo' | 'igual', items: Item[], cierre: MockMesa['closure_reason']): MockMesa => ({
    id, code, restaurant: { id: `rest-${code}`, name: nombre, category: 'other', address: null },
    total_cents: items.reduce((s, i) => s + i.price_cents * i.quantity, 0), paid_amount_cents: 0, tip_amount_cents: 0,
    division_mode: division, expected_participants: 4, status: 'expired', expires_at: new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString(),
    items, slots: null, active_staff: [], openedByUser: true, captured_shortfall_cents: 0, guarantee_method: 'none',
    guarantee_mode: false, closure_reason: cierre,
  });
  if (code === 'PA-7310') {
    return base('aaaaaaaa-0000-4000-8000-000000000001', 'Tacos El Güero', 'consumo', [
      plato('item-7310-1', 'Tacos al pastor', 10000, 2, 10000),
      plato('item-7310-2', 'Agua de jamaica', 15000, 1, 10000),
      plato('item-7310-3', 'Quesadilla', 20000, 1, 5000),
    ], 'all_items_selected');
  }
  if (code === 'PA-6604') {
    return base('aaaaaaaa-0000-4000-8000-000000000002', 'Café Tacuba', 'igual', [
      plato('item-6604-1', 'Chilaquiles', 12000, 2, null),
      plato('item-6604-2', 'Café de olla', 6000, 4, null),
      plato('item-6604-3', 'Pan dulce', 6000, 4, null),
    ], 'time');
  }
  return null;
}

export async function mockGetMesa(code: string, identity: MockIdentity): Promise<MesaDetailResponse> {
  // Si el link viene de otro dispositivo, la mesa no existe en ESTE navegador:
  // se materializa con el ticket de ejemplo para que la demo no se corte.
  const fixture = findMesa(code) ? null : mesaDeLosFixturesDeMisMesas(code);
  if (fixture) return delay({ mesa: toMesaDetail(fixture, identity, invitacionPendienteMock(code)) });
  const mesa = findMesa(code) ?? materializeDemoMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  settleIfExpired(mesa);
  return delay({ mesa: toMesaDetail(mesa, identity, invitacionPendienteMock(code)) });
}

const INFORMATIVE_CONTRACT = 'payme.app.informative-selections/v2' as const;

function informativeKey(mesa: MockMesa): string {
  return `${mesa.id}:${state.user.id}`;
}

function informativePaymentsDisabled(): boolean {
  return (modoMonetarioMock() as { payments_enabled?: unknown }).payments_enabled === false;
}

/**
 * Decisión 81 · réplica del dueño v2.134.0: cubierto cuando lo declarado por
 * todos suma el entero en CADA plato (antes bastaba cualquier porción).
 */
function informativeCoverage(mesa: MockMesa): boolean {
  const restantes = restanteInformativoPorPlato(mesa);
  return mesa.items.some((item) => !ceroCubierto(mesa, item))
    && mesa.items.every((item) => restantes.get(item.id) === 0 || ceroCubierto(mesa, item));
}

/**
 * Decisión 81 · réplica de `assertWithinWhole` del dueño: sólo se mira lo que
 * esta cuenta SUBE (plato nuevo o porción mayor que la guardada); bajar,
 * soltar o reenviar lo mismo nunca se rechaza. Se informa el primer plato que
 * no entra, en orden de `item_id`, con lo que queda SIN contar lo propio.
 */
function excesoInformativo(
  mesa: MockMesa,
  deseados: ReplaceInformativeSelectionRequest['items'],
  guardadas: ReadonlyMap<string, number>,
): { item_id: string; remaining_bps: number } | null {
  const propia = informativeKey(mesa);
  const prefijo = `${mesa.id}:`;
  for (const item of deseados) {
    if (item.declared_fraction_bps <= (guardadas.get(item.item_id) ?? 0)) continue;
    let ajeno = 0;
    for (const [clave, seleccion] of Object.entries(state.informativeSelections)) {
      if (!clave.startsWith(prefijo) || clave === propia) continue;
      ajeno += seleccion.items
        .filter((otro) => otro.item_id === item.item_id)
        .reduce((suma, otro) => suma + otro.declared_fraction_bps, 0);
    }
    if (ajeno + item.declared_fraction_bps > 10000) {
      return { item_id: item.item_id, remaining_bps: restanteDeDeclarado(ajeno) };
    }
  }
  return null;
}

function informativeResponse(mesa: MockMesa): InformativeSelectionResponse {
  const own = state.informativeSelections[informativeKey(mesa)];
  const saved = own?.items.length ? own : { items: [], updated_at: null };
  return {
    contract: INFORMATIVE_CONTRACT,
    mesa: {
      code: mesa.code,
      division_mode: 'igual',
      status: mesa.status,
      mutable: mesa.status === 'open' && informativePaymentsDisabled(),
      closure_reason: mesa.closure_reason ?? null,
    },
    selection: { source: 'informative', items: [...saved.items], updated_at: saved.updated_at },
    coverage: { all_items_selected: informativeCoverage(mesa) },
  };
}

export async function mockGetInformativeSelection(code: string): Promise<InformativeSelectionResponse> {
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  settleIfExpired(mesa);
  if (mesa.division_mode !== 'igual') return fail(409, 'informative_selection_not_available_for_division_mode');
  if ((mesa.guarantee_mode ?? true) !== false) return fail(409, 'informative_selection_requires_no_guarantee');
  return delay(informativeResponse(mesa));
}

// Versión sólo en memoria del mock: release/reacquire no recicla un desafío.
const mockSelectionVersions = new WeakMap<MockMesa, number>();
const advanceMockSelection = (mesa: MockMesa): void => { mockSelectionVersions.set(mesa, (mockSelectionVersions.get(mesa) ?? 0) + 1); };
/** D450: sólo estado sintético. No simula candados ni acredita atomicidad SQL. */
function mockClosureSnapshot(mesa: MockMesa, requests: unknown, identity: MockIdentity): string {
  const selections = Object.entries(state.informativeSelections)
    .filter(([key]) => key.startsWith(`${mesa.id}:`)).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify({ actor: [state.user.id, identity], mesa, selections, requests, version: mockSelectionVersions.get(mesa) ?? 0 });
}
function validMockClosureConfirmation(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).sort().join(',') === 'confirmed,contract,revision'
    && v.contract === SELECTION_CLOSURE_CONTRACT && v.confirmed === true
    && typeof v.revision === 'string' && /^[0-9a-f]{64}$/.test(v.revision);
}
async function requireMockClosure(
  mesa: MockMesa, requests: unknown, identity: MockIdentity, wouldClose: boolean,
  confirmation?: SelectionClosureConfirmation,
): Promise<string> {
  const snapshot = mockClosureSnapshot(mesa, requests, identity);
  if (!validMockClosureConfirmation(confirmation)) return fail(400, 'validation_error');
  if (!confirmation && !wouldClose) return snapshot;
  const revision = await sha256Hex(snapshot);
  if (snapshot !== mockClosureSnapshot(mesa, requests, identity)) return fail(409, CLOSURE_CHANGED);
  const limits = [mesa.expires_at, ...mesa.items
    .filter((i) => i.lock_expires_at && Date.parse(i.lock_expires_at) > Date.now())
    .map((i) => i.lock_expires_at!)].sort();
  const validUntil = limits[0]; const valid = Date.parse(validUntil) > Date.now();
  const extra = valid && wouldClose ? { closure_confirmation: {
    contract: SELECTION_CLOSURE_CONTRACT, revision, mesa_code: mesa.code,
    division_mode: mesa.division_mode, would_close: true, valid_until: validUntil,
  } } : {};
  if (confirmation && (confirmation.revision !== revision || !valid || !wouldClose)) return fail(409, CLOSURE_CHANGED, extra);
  if (!confirmation) return fail(409, valid ? CLOSURE_REQUIRED : CLOSURE_CHANGED, extra);
  return snapshot;
}

export async function mockReplaceInformativeSelection(
  code: string,
  req: ReplaceInformativeSelectionRequest,
): Promise<InformativeSelectionResponse> {
  if (invitacionPendienteMock(code)) return fail(403, 'invitation_not_accepted');
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  settleIfExpired(mesa);
  if (!req || typeof req !== 'object' || Array.isArray(req)
      || Object.keys(req).some((key) => !['items', 'confirm_closure', 'closure_confirmation'].includes(key))
      || !Object.hasOwn(req, 'items') || !Object.hasOwn(req, 'confirm_closure')
      || !validMockClosureConfirmation(req.closure_confirmation)
      || req.confirm_closure !== true || !Array.isArray(req.items) || req.items.length > 100) {
    return fail(400, 'validation_error');
  }
  if (mesa.division_mode !== 'igual') return fail(409, 'informative_selection_not_available_for_division_mode');
  if ((mesa.guarantee_mode ?? true) !== false) return fail(409, 'informative_selection_requires_no_guarantee');
  // Paridad con el dueño v2.124.0: dominio cerrado de 22 en la entrada…
  const allowed = new Set<number>(INFORMATIVE_FRACTION_BPS);
  const ids = new Set<string>();
  const items: ReplaceInformativeSelectionRequest['items'] = [];
  for (const item of req.items) {
    const itemId = typeof item?.item_id === 'string' ? item.item_id.toLowerCase() : '';
    if (!item || typeof item !== 'object' || Array.isArray(item)
        || Object.keys(item).length !== 2 || !Object.hasOwn(item, 'item_id')
        || !Object.hasOwn(item, 'declared_fraction_bps')
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(itemId)
        || ids.has(itemId) || !allowed.has(item.declared_fraction_bps)) return fail(400, 'validation_error');
    if (!mesa.items.some((candidate) => candidate.id === itemId)) return fail(404, 'item_not_found');
    ids.add(itemId);
    items.push({ item_id: itemId, declared_fraction_bps: item.declared_fraction_bps });
  }
  items.sort((a, b) => a.item_id.localeCompare(b.item_id));
  const current = state.informativeSelections[informativeKey(mesa)] ?? { items: [], updated_at: null };
  const exactReplay = current.items.length === items.length
    && current.items.every((item, index) => item.item_id === items[index]?.item_id
      && item.declared_fraction_bps === items[index]?.declared_fraction_bps);
  if (!informativePaymentsDisabled() && !exactReplay) {
    return fail(409, 'informative_selection_requires_payments_disabled');
  }
  if (mesa.status !== 'open' && !exactReplay) return fail(409, 'informative_selection_read_only');
  // …y por N, después de cerrada/dinero (esos errores ganan), como
  // `validateInformativeFractions` del dueño: con N conocido sólo 1/k con
  // k ≤ min(N, 20) (400; D375: la porción no sube con las personas); sin N
  // sólo las seis legacy (409) y nunca se inventa N. Lo ya
  // guardado para ese ítem no se invalida al reenviarlo igual.
  const original = originalParticipants(mesa.original_participants);
  const guardadas = new Map(current.items.map((item) => [item.item_id, item.declared_fraction_bps]));
  const permitidas = original === null
    ? null
    : new Set(Array.from({ length: topePorcion(original) }, (_, index) => denominatorBps(index + 1)));
  for (const item of items) {
    if (guardadas.get(item.item_id) === item.declared_fraction_bps) continue;
    if (permitidas === null) {
      if (!(INFORMATIVE_LEGACY_BPS as readonly number[]).includes(item.declared_fraction_bps)) {
        return fail(409, 'original_participants_unknown');
      }
    } else if (!permitidas.has(item.declared_fraction_bps)) {
      return fail(400, 'fraction_not_allowed_for_original_participants');
    }
  }
  const exceso = excesoInformativo(mesa, items, guardadas);
  if (exceso) return fail(409, 'informative_fraction_exceeds_item', exceso);
  if (!exactReplay) {
    const desired = new Map(items.map((item) => [item.item_id, item.declared_fraction_bps]));
    const others = Object.entries(state.informativeSelections)
      .filter(([key]) => key.startsWith(`${mesa.id}:`) && key !== informativeKey(mesa));
    const wouldClose = mesa.items.some((item) => !ceroCubierto(mesa, item)) && mesa.items.every((item) => {
      if (ceroCubierto(mesa, item)) return true;
      const declared = (desired.get(item.id) ?? 0) + others.reduce((sum, [, selection]) =>
        sum + selection.items.filter((i) => i.item_id === item.id).reduce((n, i) => n + i.declared_fraction_bps, 0), 0);
      // Misma tolerancia que la cobertura posterior: tres tercios también requieren revisión antes de escribir.
      return restanteDeDeclarado(declared) === 0;
    });
    const snapshot = await requireMockClosure(mesa, items, 'user', wouldClose, req.closure_confirmation);
    if (snapshot !== mockClosureSnapshot(mesa, items, 'user')) return fail(409, CLOSURE_CHANGED);
    if (items.length === 0) delete state.informativeSelections[informativeKey(mesa)];
    else {
      state.informativeSelections[informativeKey(mesa)] = {
        items,
        updated_at: new Date().toISOString(),
      };
    }
    advanceMockSelection(mesa);
    if (informativeCoverage(mesa)) {
      mesa.status = 'expired';
      mesa.closure_reason = 'all_items_selected';
    }
    persist();
  }
  return delay(informativeResponse(mesa));
}

/**
 * AF-ORIGEN-POR-PLATO · decisión 141 · un recibo con la FORMA del dueño
 * (`services/origenItems.js`@2.145.0): `or1.<cuerpo base64url>.<firma de 43>`,
 * con el mismo tope de 1..100 ítems. El cuerpo firma cada ítem como el dueño,
 * `[huella del nombre, precio UNITARIO, cantidad]`, con la huella calculada
 * igual (NFC, espacios colapsados, minúsculas, sha256 en base64url). No lleva
 * `sub` ni una firma verdadera: los dos salen de la clave del dueño, que el
 * mock no tiene; la firma son bytes al azar y el mock del alta no la verifica.
 * Cada lectura trae uno nuevo (`jti`).
 */
async function mockOcrReceipt(
  items: ReadonlyArray<{ name: string; price_cents: number; quantity: number }>,
  totales?: { subtotal_cents: number; tax_cents?: number },
  descuentos?: readonly number[],
  servicios?: readonly number[],
  /** AF-VIAJES · `{ h }`: la huella del ticket que el dueño firma con `trip_version=1`. */
  extra?: Readonly<Record<string, unknown>>,
): Promise<string | undefined> {
  if (items.length < 1 || items.length > 100) return undefined;
  const b64url = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const huella = async (name: string) => b64url(new Uint8Array(await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(name.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase()),
  )));
  const iat = Math.floor(Date.now() / 1000);
  const payload = {
    // D209 · con totales válidos el dueño firma un recibo v2 con
    // `t = [subtotal, IVA]` (`receipt` de `ocr-merchant-v2.json`).
    // D218 · si la lectura cierra con descuento, v3 con `d` y `t` (o `null`).
    // D224 · si cierra con un cargo por servicio, v4 con `d` (puede ir vacío),
    // `s` y `t` (o `null`).
    v: servicios ? 4 : descuentos ? 3 : totales ? 2 : 1,
    jti: b64url(crypto.getRandomValues(new Uint8Array(16))),
    mode: 'mock',
    iat,
    exp: iat + 2 * 60 * 60,
    items: await Promise.all(items.map(async (i) => [await huella(i.name), i.price_cents, i.quantity])),
    ...(servicios
      ? { d: [...(descuentos ?? [])], s: [...servicios], t: totales ? [totales.subtotal_cents, totales.tax_cents ?? null] : null }
      : descuentos
        ? { d: [...descuentos], t: totales ? [totales.subtotal_cents, totales.tax_cents ?? null] : null }
        : totales ? { t: [totales.subtotal_cents, totales.tax_cents] } : {}),
    ...(extra ?? {}),
  };
  const cuerpo = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  return `or1.${cuerpo}.${b64url(crypto.getRandomValues(new Uint8Array(32)))}`;
}

/**
 * AF-VIAJES · `viaje`: el escaneo pide `trip_version=1`. Como el dueño, cuenta
 * sólo con Viajes encendido y sólo en la lectura de siempre (los seams de
 * prueba de otros modos no lo miran). El mock del dueño no trae fecha ni
 * huella: acá salen de sus seams (`viajesSeam.ts`).
 */
/** Lo que «decía el ticket» con el seam de nombres corregidos. */
const ORIGINALES_MOCK: Readonly<Record<string, string>> = {
  'Tagliatelle Bolognese': 'TAGLIATELLE BOLOGNESE',
  'Pizza Margherita': 'Piza Margherita',
  Tiramisú: 'TIRAMISU',
  'Agua mineral': 'Agua minral',
};

function nombresCorregidosMock(): boolean {
  return leerSeam('payme.app.mock.ocr.nombres.v1') === 'corregidos';
}

/**
 * D464 · D466 · con `fotoDelTicket` (la capacidad encendida, seam
 * `payme.app.mock.ticket_image.v1 = encendido`) la respuesta suma
 * `ticket_image`, como el dueño 2.193.0: guardada si hubo recibo; sin recibo,
 * `no_receipt` (la foto se ata al recibo). La lectura nunca falla por la foto.
 */
export async function mockScanTicket(
  opciones: {
    readonly viaje?: boolean;
    readonly nombres?: boolean;
    readonly fotoDelTicket?: boolean | 2;
    /** D484 · `pages_version=1`: cuántas fotos se mandaron (2 o más). */
    readonly paginas?: number;
    /** D504 · `local_address_version=1`: la lectura puede publicar la dirección del local. */
    readonly direccion?: boolean;
  } = {},
): Promise<OcrResponse> {
  const lectura = conDireccionDelLocalMock(opciones.paginas !== undefined
    ? await mockScanTicketEnPartes(opciones, opciones.paginas)
    : await mockScanTicketSinFoto(opciones), opciones.direccion === true);
  if ((opciones.fotoDelTicket !== true && opciones.fotoDelTicket !== 2) || lectura.contract_version !== 2) return lectura;
  return {
    ...lectura,
    ticket_image: lectura.receipt !== undefined
      ? {
        stored: true, thumb: true, full: true,
        // D484 · con la v2, cuántas partes se guardaron: todas las que se mandaron.
        ...(opciones.fotoDelTicket === 2 ? { pages: opciones.paginas ?? 1 } : {}),
      }
      : { stored: false, reason: 'no_receipt' },
  };
}

/**
 * D504 · D507 · el seam `payme.app.mock.ocr.direccion.v1` (sin UI). El mock del dueño nunca publica la dirección del
 * local; con el seam, la lectura la suma SÓLO si se negoció `local_address_version=1` y es v2, como 2.201.0:
 * - `con_direccion`: el comercio de siempre, con su dirección;
 * - `solo_direccion`: un ticket sin nombre ni RFC legibles, sólo con la dirección.
 * La dirección es ficticia a propósito, para buscarla en pantalla y comprobar que nunca aparece.
 */
export const CLAVE_DIRECCION_DEL_LOCAL_MOCK = 'payme.app.mock.ocr.direccion.v1';
export const DIRECCION_DEL_LOCAL_MOCK: OcrLocalAddress = Object.freeze({
  street: 'Calle de Ejemplo',
  number: '123-B',
  neighborhood: 'Colonia Prueba',
  postal_code: '01234',
  city: 'Ciudad Ficticia',
  state: 'Estado de Muestra',
});

function conDireccionDelLocalMock(lectura: OcrResponse, negociada: boolean): OcrResponse {
  const modo = leerSeam(CLAVE_DIRECCION_DEL_LOCAL_MOCK);
  if (!negociada || lectura.contract_version !== 2 || (modo !== 'con_direccion' && modo !== 'solo_direccion')) {
    return lectura;
  }
  const address = { ...DIRECCION_DEL_LOCAL_MOCK };
  return {
    ...lectura,
    merchant: modo === 'solo_direccion' ? { address } : { ...lectura.merchant, address },
  };
}

/**
 * D484 · D486 · el seam `payme.app.mock.ocr_pages.lectura.v1` (sin UI): cómo
 * sale la lectura de un ticket en varias fotos.
 * - sin el seam: la lectura de siempre, con un renglón repetido entre dos fotos
 *   que el dueño quitó (`overlap_removed: 1`);
 * - `solape_incierto`: el dueño no pudo saber cuántos se repetían y dejó uno de
 *   más («Vino tinto (copa)» dos veces): no cuadra con el total y avisa
 *   `pages_overlap_uncertain`;
 * - `invertidas`: las fotos llegaron de abajo hacia arriba (`pages_reordered`);
 * - `parte_invalida`: la segunda foto es demasiado chica (el 422 del dueño con
 *   `page_index: 1`), sin gastar ninguna lectura.
 */
export const CLAVE_LECTURA_EN_PARTES_MOCK = 'payme.app.mock.ocr_pages.lectura.v1';

async function mockScanTicketEnPartes(
  opciones: { readonly viaje?: boolean; readonly nombres?: boolean },
  paginas: number,
): Promise<OcrResponse> {
  const modo = leerSeam(CLAVE_LECTURA_EN_PARTES_MOCK);
  if (modo === 'parte_invalida') {
    return fail(422, 'ticket_image_too_small', { page_index: 1, min_image_bytes: 10240 });
  }
  const lectura = await mockScanTicketSinFoto(opciones);
  if (lectura.contract_version !== 2) return lectura;
  if (modo === 'solape_incierto') {
    const repetido = lectura.items.find((i) => i.name === 'Vino tinto (copa)') ?? lectura.items[lectura.items.length - 1];
    const items = repetido ? [...lectura.items, { ...repetido }] : [...lectura.items];
    const receipt = await mockOcrReceipt(items);
    return {
      ...lectura,
      items,
      total_cents: items.reduce((s, i) => s + i.price_cents * i.quantity, 0),
      total_detected_cents: lectura.total_cents,
      warnings: ['total_mismatch', 'pages_overlap_uncertain'],
      ...(receipt ? { receipt } : {}),
      pages: { count: paginas, overlap_removed: 0, reordered: false },
    };
  }
  if (modo === 'invertidas') {
    return {
      ...lectura,
      warnings: [...lectura.warnings, 'pages_reordered'],
      pages: { count: paginas, overlap_removed: 1, reordered: true },
    };
  }
  return { ...lectura, pages: { count: paginas, overlap_removed: 1, reordered: false } };
}

async function mockScanTicketSinFoto(
  opciones: { readonly viaje?: boolean; readonly nombres?: boolean } = {},
): Promise<OcrResponse> {
  // El ticket de LA PAROLACCIA del mock del backend (`routes/ocr.js`), con UNA
  // diferencia a propósito: acá «Tiramisú» es un ítem de $70.00 con cantidad 2.
  // El mock del backend imprime «Tiramisú x2 140.00» y su `parseTicket` no
  // reconoce ese `x2` al final de la línea (su `QTY_REGEX` pide un espacio
  // después del número): lo lee como UN ítem «Tiramisú x2» de $140.00 con
  // cantidad 1 (medido en App Backend a1c9c657). Se conserva el ×2 porque es
  // el caso real de Textract, que sí trae cantidad y precio unitario: ejercita
  // la expansión en unidades del alta y el recibo que firma `[huella, 7000, 2]`.
  // El total es $840.00 en los dos.
  const leidos = [
    { name: 'Tagliatelle Bolognese', category: 'italian' as const, price_cents: 19500, quantity: 1 },
    { name: 'Risotto ai Funghi', category: 'italian' as const, price_cents: 22000, quantity: 1 },
    { name: 'Pizza Margherita', category: 'italian' as const, price_cents: 18500, quantity: 1 },
    { name: 'Tiramisú', category: 'italian' as const, price_cents: 7000, quantity: 2 },
    { name: 'Agua mineral', category: 'other' as const, price_cents: 4000, quantity: 1 },
    { name: 'Vino tinto (copa)', category: 'other' as const, price_cents: 6000, quantity: 1 },
  ];
  /**
   * AF-NOMBRES-CORREGIDOS · `names_version=1` (D240 punto 15). Como el mock del
   * dueño, no corrige: el original es el mismo nombre. Con el seam
   * `payme.app.mock.ocr.nombres.v1 = corregidos`, el ticket «decía» otra cosa
   * (mayúsculas, una letra de menos, sin acento) y `name` es el corregido.
   */
  const items = opciones.nombres === true
    ? leidos.map((i) => ({ ...i, original_name: nombresCorregidosMock() ? ORIGINALES_MOCK[i.name] ?? i.name : i.name }))
    : leidos;
  const total = items.reduce((s, i) => s + i.price_cents * i.quantity, 0);
  const mode = localStorage.getItem('payme.app.mock.n179.ocr.v1');
  const attemptsKey = 'payme.app.mock.n179.ocr_attempts.v1';
  localStorage.setItem(attemptsKey, String(Number(localStorage.getItem(attemptsKey) ?? '0') + 1));
  if (mode === 'budget_exhausted') return fail(429, 'ocr_monthly_budget_exhausted');
  if (mode === 'budget_unavailable') return fail(503, 'ocr_budget_unavailable');
  // n81 · el 422 del dueño (v2.133.0, `routes/ocr.js`) para una foto de menos de
  // 10 KB. El mock no recibe imagen, así que se ejercita con este seam.
  if (mode === 'too_small') return fail(422, 'ticket_image_too_small', { min_image_bytes: 10240 });
  if (mode === 'malformed') {
    return delay({
      contract_version: 2,
      merchant: { name: 'Tacos El Güero', address: 'dato prohibido' },
      items,
      total_cents: total,
      warnings: [],
      mock: true,
    } as unknown as OcrResponse);
  }
  // AF-NOCHE-COMANDA · seam de prueba: el mock del dueño nunca emite
  // `no_prices_found`; acá se ejercita la forma de 2.161.0 (siempre junto a
  // `no_items_found` y con cero ítems).
  if (mode === 'no_prices') {
    return delay({
      contract_version: 2,
      items: [],
      total_cents: 0,
      warnings: ['no_items_found', 'no_prices_found'],
      mock: true,
    });
  }
  if (mode === 'no_items') {
    return delay({
      contract_version: 2,
      merchant: { name: 'Tacos El Güero', rfc: 'TEG010101AB1' },
      items: [],
      total_cents: 0,
      total_detected_cents: total,
      warnings: ['no_items_found', 'total_mismatch'],
      mock: true,
    });
  }
  /**
   * D209 · el mock del dueño NUNCA emite `ticket_totals`; estos dos modos son
   * seams de prueba para ejercitar el cliente con las dos formas que publica
   * 2.157.0:
   * - `iva_incluido`: los ítems suman el total impreso y el ticket lo desglosa;
   * - `iva_agregado`: los ítems suman el SUBTOTAL y el IVA se agrega al final
   *   (sigue saliendo `total_mismatch`, literal, como en el dueño).
   */
  if (mode === 'iva_incluido' || mode === 'iva_agregado') {
    const agregado = mode === 'iva_agregado';
    const subtotal = agregado ? total : Math.round(total / 1.16);
    const iva = agregado ? Math.round(total * 0.16) : total - subtotal;
    const totales = { subtotal_cents: subtotal, tax_cents: iva };
    const conTotales = await mockOcrReceipt(items, totales);
    return delay({
      contract_version: 2,
      merchant: { name: 'Tacos El Güero', rfc: 'TEG010101AB1' },
      items,
      total_cents: total,
      total_detected_cents: subtotal + iva,
      ticket_totals: totales,
      warnings: agregado ? ['total_mismatch'] : [],
      mock: true,
      ...(conTotales ? { receipt: conTotales } : {}),
    });
  }
  /**
   * D218 · seams de prueba del descuento aparte (el mock del dueño nunca emite
   * `ticket_adjustments`), con las dos formas de 2.164.0:
   * - `descuento`: subtotal impreso sin IVA ($840), descuento $50, impreso $790;
   * - `descuento_iva`: IVA agregado sobre el subtotal ($840 + $134.40) menos el
   *   descuento ($50): impreso $924.40.
   * Los ítems no cambian y `total_mismatch` sigue saliendo, literal.
   */
  if (mode === 'descuento' || mode === 'descuento_iva') {
    const conIva = mode === 'descuento_iva';
    const descuento = 5000;
    const iva = conIva ? Math.round(total * 0.16) : undefined;
    const totales = conIva ? { subtotal_cents: total, tax_cents: iva! } : { subtotal_cents: total };
    const conDescuento = await mockOcrReceipt(items, totales, [descuento]);
    return delay({
      contract_version: 2,
      merchant: { name: 'Tacos El Güero', rfc: 'TEG010101AB1' },
      items,
      total_cents: total,
      total_detected_cents: total - descuento + (iva ?? 0),
      ticket_totals: totales,
      ticket_adjustments: [{ kind: 'discount' as const, amount_cents: descuento }],
      warnings: ['total_mismatch'],
      mock: true,
      ...(conDescuento ? { receipt: conDescuento } : {}),
    });
  }
  /**
   * D224 · seams del cargo por servicio aparte (App Backend 2.168.0, lectura
   * nueva con `adjustments_version=2`; el mock del dueño nunca lo emite):
   * - `servicio`: los $840 de platos + $85 de servicio, impreso $925;
   * - `servicio_descuento`: menos $50 de descuento, impreso $875;
   * - `servicio_iva`: IVA agregado ($840 + $134.40) + $85, impreso $1,059.40;
   * - `servicio_dudoso`: el dueño no reconoce el cargo: `total_mismatch`, sin
   *   ajustes, y la fila no es un plato. El impreso sigue en $925.
   * Los ítems no cambian: el cargo nunca es un plato.
   */
  if (mode === 'servicio' || mode === 'servicio_descuento' || mode === 'servicio_iva' || mode === 'servicio_dudoso') {
    const servicio = 8500;
    if (mode === 'servicio_dudoso') {
      return delay({
        contract_version: 2,
        merchant: { name: 'Tacos El Güero', rfc: 'TEG010101AB1' },
        items,
        total_cents: total,
        total_detected_cents: total + servicio,
        warnings: ['total_mismatch'],
        mock: true,
        ...(await mockOcrReceipt(items).then((r) => (r ? { receipt: r } : {}))),
      });
    }
    const descuento = mode === 'servicio_descuento' ? 5000 : 0;
    const iva = mode === 'servicio_iva' ? Math.round(total * 0.16) : undefined;
    const totales = iva !== undefined ? { subtotal_cents: total, tax_cents: iva } : undefined;
    const conServicio = await mockOcrReceipt(items, totales, descuento ? [descuento] : [], [servicio]);
    return delay({
      contract_version: 2,
      merchant: { name: 'Tacos El Güero', rfc: 'TEG010101AB1' },
      items,
      total_cents: total,
      total_detected_cents: total + servicio - descuento + (iva ?? 0),
      ...(totales ? { ticket_totals: totales } : {}),
      // Los descuentos primero, como los publica el dueño.
      ticket_adjustments: [
        ...(descuento ? [{ kind: 'discount' as const, amount_cents: descuento }] : []),
        { kind: 'service_charge' as const, amount_cents: servicio },
      ],
      warnings: ['total_mismatch'],
      mock: true,
      ...(conServicio ? { receipt: conServicio } : {}),
    });
  }
  const conViaje = opciones.viaje === true && viajesMockEncendido();
  const huellaViaje = conViaje ? huellaDelTicketMock() : null;
  const receipt = await mockOcrReceipt(items, undefined, undefined, undefined, huellaViaje ? { h: huellaViaje } : undefined);
  const fechaViaje = conViaje ? fechaDelTicketMock() : undefined;
  if (mode === 'no_merchant') {
    return delay({
      contract_version: 2,
      items,
      total_cents: total,
      warnings: [],
      mock: true,
      ...(receipt ? { receipt } : {}),
    });
  }
  return new Promise((resolve) =>
    setTimeout(() => resolve({
      contract_version: 2,
      merchant: { name: 'Tacos El Güero', rfc: 'TEG010101AB1' },
      items,
      total_cents: total,
      ...(fechaViaje ? { ticket_datetime: fechaViaje } : {}),
      warnings: [],
      mock: true,
      ...(receipt ? { receipt } : {}),
    }), 1200),
  );
}

/**
 * D209 · lo que el alta guarda del recibo: `{version:1, subtotal, IVA, total}`
 * sólo si es un recibo v2 con `t` válido. El mock no verifica la firma (no tiene
 * la clave del dueño), pero NUNCA toma los totales del cuerpo del pedido.
 */
function cuerpoDelRecibo(recibo: unknown): { v?: unknown; t?: unknown; d?: unknown; s?: unknown; items?: unknown } | null {
  if (typeof recibo !== 'string') return null;
  const partes = recibo.split('.');
  if (partes.length !== 3 || partes[0] !== 'or1') return null;
  try {
    const b64 = partes[1]!.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

const enteroPositivo = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x > 0;

/** La suma de los platos firmados en el recibo (Σ precio × cantidad): el ancla del dueño. */
function itemsDelRecibo(items: unknown): number | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  let suma = 0;
  for (const i of items) {
    if (!Array.isArray(i) || !enteroPositivo(i[1]) || !enteroPositivo(i[2])) return null;
    suma += i[1] * i[2];
  }
  return suma;
}

/**
 * D209 · L1 · `stored` del dueño (2.165.0): `{version: 2, subtotal, IVA, total,
 * items_total_cents}`, sólo desde un recibo v2 aceptado.
 */
function totalesDelRecibo(recibo: unknown): MockMesa['ticket_totals'] {
  const json = cuerpoDelRecibo(recibo);
  if (!json || json.v !== 2 || !Array.isArray(json.t) || json.t.length !== 2) return undefined;
  const [subtotal, iva] = json.t as unknown[];
  const itemsTotal = itemsDelRecibo(json.items);
  if (!enteroPositivo(subtotal) || typeof iva !== 'number' || !Number.isSafeInteger(iva) || iva < 0
      || itemsTotal === null) return undefined;
  return { version: 2, subtotal_cents: subtotal, tax_cents: iva, total_cents: subtotal + iva, items_total_cents: itemsTotal };
}

/**
 * D218 · `stored` del dueño (2.164.0): `{version: 1, discounts_cents,
 * items_total_cents}`, sólo desde un recibo v3 aceptado. Con descuento el alta
 * no guarda `ticket_totals`.
 */
function ajustesDelRecibo(recibo: unknown): MockMesa['ticket_adjustments'] {
  const json = cuerpoDelRecibo(recibo);
  if (!json || json.v !== 3 || !Array.isArray(json.d) || json.d.length === 0 || json.d.length > 10
      || !json.d.every(enteroPositivo)) return undefined;
  const itemsTotal = itemsDelRecibo(json.items);
  if (itemsTotal === null) return undefined;
  return { version: 1, discounts_cents: [...json.d], items_total_cents: itemsTotal };
}

/**
 * D224 · `stored` del dueño (2.168.0): `{version: 2, discounts_cents,
 * service_charges_cents, subtotal_cents | null, tax_cents | null,
 * items_total_cents}`, sólo desde un recibo v4 aceptado. Tampoco guarda
 * `ticket_totals`: el total de la mesa es la suma de los platos.
 */
function ajustesV2DelRecibo(recibo: unknown): MockMesa['ticket_adjustments'] {
  const json = cuerpoDelRecibo(recibo);
  if (!json || json.v !== 4 || !Array.isArray(json.d) || json.d.length > 10 || !json.d.every(enteroPositivo)
      || !Array.isArray(json.s) || json.s.length === 0 || json.s.length > 10 || !json.s.every(enteroPositivo)) return undefined;
  const itemsTotal = itemsDelRecibo(json.items);
  if (itemsTotal === null) return undefined;
  const t = Array.isArray(json.t) && json.t.length === 2 ? json.t as unknown[] : null;
  const subtotal = t && enteroPositivo(t[0]) ? t[0] : null;
  const iva = t && typeof t[1] === 'number' && Number.isSafeInteger(t[1]) && t[1] >= 0 ? t[1] : null;
  return {
    version: 2,
    discounts_cents: [...json.d],
    service_charges_cents: [...json.s],
    subtotal_cents: subtotal,
    tax_cents: iva,
    items_total_cents: itemsTotal,
  };
}

/** Garantía 3DS pendiente del mock (mesa creada con card, aún pending_auth). */
let pending3ds: MockMesa | null = null;
/**
 * D4: pm_ de la tarjeta nueva a guardar RECIÉN cuando el 3DS confirme.
 *
 * 🔴 QUÉ CUBRIÓ N-16 Y QUÉ NO — con precisión, porque la mitad se arregló y la
 * otra mitad no, y decir "arreglado" a secas sería falso.
 *
 * · **CUBIERTO:** la FINALIZACIÓN del 3DS ya no depende de memoria de módulo.
 *   `mockConfirmGuarantee3ds` gateaba con `mesa !== pending3ds` y eso volvía
 *   imposible confirmar tras una recarga; ahora el gate es
 *   `status === 'pending_auth'`, que es durable. Ése era el defecto que
 *   bloqueaba el camino.
 *
 * · **NO CUBIERTO:** esta variable. La INTENCIÓN de guardar la tarjeta sigue
 *   viviendo sólo en memoria del módulo, así que tras una recarga se pierde y
 *   el mock no guarda la tarjeta aunque la persona hubiera marcado el
 *   checkbox. **El backend real NO tiene ese agujero**: sella
 *   `auth_save_payment_method` en la fila de la mesa ANTES de Stripe y el
 *   webhook de éxito la guarda igual.
 *
 * · **Alcance de la divergencia:** sólo el efecto "la tarjeta aparece después
 *   en Mis tarjetas", y sólo en el mock, y sólo si hubo recarga entre la
 *   garantía y el 3DS. No toca dinero, no toca el reenvío, no toca la
 *   identidad económica. Y el checkbox nace DESMARCADO (`saveCardView.ts`),
 *   así que el camino por defecto ni siquiera lo activa.
 *
 * · **Por qué no se amplía acá:** persistir la intención exige tocar la forma
 *   del estado guardado del mock por un observable de demo. Queda declarado en
 *   vez de arreglado a medias — y declarado con su alcance, no con un "ojo,
 *   puede fallar".
 */
let pending3dsSave: string | null = null;

export async function mockCreateMesa(req: CreateMesaRequest): Promise<CreateMesaResponse> {
  if (!validIdempotencyKey(req.idempotency_key) || !validPositiveCents(req.total_cents) || !Array.isArray(req.items) || req.items.length === 0 ||
      req.items.some((item) => !validNonNegativeCents(item.price_cents) || !Number.isSafeInteger(item.quantity) || item.quantity < 1)) {
    return fail(400, 'validation_error');
  }
  // D375 · el rango del dueño (`expected_participants: safeInt.min(1).max(MAX_PERSONAS)`): 1..50. El dueño además
  // acepta omitirlo en consumo (lo completa en 1); el front siempre lo manda (`CreateMesaRequest`), así que acá se exige.
  if (!Number.isSafeInteger(req.expected_participants) || req.expected_participants < 1
      || req.expected_participants > MAX_PERSONAS) {
    return fail(400, 'validation_error');
  }
  let sum: number;
  try {
    sum = sumCents(...req.items.map((item) => {
      const line = BigInt(item.price_cents) * BigInt(item.quantity);
      if (line > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('line_overflow');
      return Number(line);
    }));
  } catch {
    return fail(400, 'validation_error');
  }
  if (sum !== req.total_cents) {
    return fail(400, 'total_mismatch', { expected: sum, received: req.total_cents });
  }
  // AF-ORIGEN-POR-PLATO · la puerta del dueño: `ocr_receipt:
  // z.string().max(16384).nullish()`. El origen de cada plato lo decide el
  // servidor y no se publica: el mock sólo acepta la forma, no la firma.
  const ocrReceipt: unknown = (req as { ocr_receipt?: unknown }).ocr_receipt;
  if (ocrReceipt !== undefined && ocrReceipt !== null
      && (typeof ocrReceipt !== 'string' || ocrReceipt.length > 16384)) {
    return fail(400, 'validation_error');
  }
  const label = validateRestaurantLabel(req.restaurant_label ?? '');
  if (!label.ok) return fail(400, 'validation_error', { field: 'restaurant_label', reason: label.reason });
  const { restaurant_label: _rawLabel, ...requestWithoutLabel } = req;
  const canonicalRequest = label.normalized
    ? { ...requestWithoutLabel, restaurant_label: label.normalized }
    : requestWithoutLabel;
  // B-06 (v2.25): misma clave → misma mesa, sin abrir una segunda con otra
  // garantía por el total.
  const idemKey = `mesa:${req.idempotency_key}`;
  const idemHash = mockPayloadHash(canonicalRequest, MOCK_PAYLOAD_KEYS.create_mesa);
  const previoMesa = readMockIdempotency(idemKey);
  if (previoMesa) {
    if (previoMesa.hash !== idemHash) return fail(409, 'idempotency_conflict');
    return delay({ ...(previoMesa.response as CreateMesaResponse), idempotent: true });
  }
  const session = loadSession();
  const privateRestaurantEntry = session
    ? Object.entries(state.restaurantResolutions[session.principal_id] ?? {})
      .find(([, candidate]) => candidate.id === req.restaurant_id)
    : undefined;
  const privateRestaurant = privateRestaurantEntry?.[1];
  const restaurant = MOCK_RESTAURANTS.find((r) => r.id === req.restaurant_id) ?? privateRestaurant;
  if (!restaurant) return fail(404, 'restaurant_not_found');
  if (label.normalized && (!privateRestaurantEntry?.[0].startsWith('unknown:')
      || privateRestaurant?.name !== 'Restaurante sin identificar')) {
    return fail(409, 'restaurant_label_not_allowed');
  }

  /**
   * C3 · la mesa SIN garantía, con la puerta exacta del dueño
   * (`contract-mirror/routes/mesas.js:243-250`): `none` sólo existe con el
   * dinero apagado. Con el riel vivo se rechaza **antes** de tocar nada, con el
   * mismo `409 guarantee_required` — «la garantía es lo que hace que el
   * restaurante cobre», y eso no se negocia porque el front pida otra cosa.
   */
  const modo = modoMonetarioMock() as { payments_enabled?: unknown };
  const dineroVivo = modo?.payments_enabled === true;
  if (req.guarantee_method === 'none' && dineroVivo) {
    return fail(409, 'guarantee_required');
  }
  if (privateRestaurant && req.guarantee_method !== 'none') {
    return fail(409, 'restaurant_record_only');
  }
  /**
   * ⚠️ **Límite declarado del mock, y por qué no se cierra acá.** El dueño
   * también rechaza `card` y `wallet` con el dinero apagado
   * (`rechazaPorDineroApagado`). El mock **no** modela esa mitad: hacerlo
   * obligaría a que cada test que abre una mesa con tarjeta declarara primero el
   * modo, y esos tests están fuera de esta orden.
   *
   * No abre un hueco de producto: el front nunca manda `card` con el riel
   * apagado —`sinGarantia` en `CreateMesaFlow` lo desvía antes—, y quien lo
   * mandara igual chocaría con el gate del dueño, que sí existe. Lo que falta es
   * la simulación, no la defensa.
   */

  // A-1: hold de garantía. Wallet = congelar saldo (D2); card = hold con 3DS.
  if (req.guarantee_method === 'wallet') {
    const available = availableBalance();
    if (available < req.total_cents) {
      return fail(402, 'guarantee_failed', {
        reason: 'insufficient_balance_for_guarantee',
        available,
        required: req.total_cents,
      });
    }
  }

  const code = codigoDeMesaDelMock();
  const now = new Date().toISOString();
  const mesa: MockMesa = {
    id: mockId('c'),
    code,
    restaurant: { ...restaurant, ...(label.normalized ? { name: label.normalized } : {}) },
    total_cents: req.total_cents,
    paid_amount_cents: 0,
    tip_amount_cents: 0,
    division_mode: req.division_mode,
    expected_participants: req.expected_participants,
    original_participants: req.expected_participants,
    status: req.guarantee_method === 'card' ? 'pending_auth' : 'open',
    // C3 · la mesa sin garantía vive CINCO HORAS (decisión de Mati); con
    // garantía conserva su ventana de siempre.
    expires_at: new Date(Date.now() + (req.guarantee_method === 'none' ? 5 * 60 * 60_000 : 30 * 60_000)).toISOString(),
    guarantee_mode: req.guarantee_method !== 'none',
    closure_reason: null,
    items: req.items.map((i) => ({
      id: mockId('d'),
      name: i.name,
      category: i.category ?? 'other',
      price_cents: i.price_cents,
      quantity: i.quantity,
      status: 'available',
      lockedBy: null,
      claims: [],
      lock_expires_at: null,
    })),
    slots:
      req.division_mode === 'igual'
        ? // splitEqual (igual que el backend): el primer comensal absorbe los
          // centavos sobrantes, así la suma de las partes da SIEMPRE el total.
          splitEqual(req.total_cents, req.expected_participants).map((amount, idx) => ({
            slot_index: idx,
            amount_cents: amount,
            status: 'available' as const,
            claimedBy: null,
          }))
        : null,
    active_staff: state.mesas[0]?.active_staff ?? [],
    openedByUser: true,
    captured_shortfall_cents: 0,
    guarantee_method: req.guarantee_method,
    guarantee_saved_payment_method_id:
      req.guarantee_method === 'card' && typeof req.payment_method_id === 'string'
        ? req.payment_method_id
        : null,
  };
  // D209 · D218 · `stored` del dueño: sólo desde el recibo aceptado, nunca del
  // cuerpo. Con descuento (recibo v3) se guarda el ajuste y no los totales.
  const ajustesGuardados = ajustesV2DelRecibo(ocrReceipt) ?? ajustesDelRecibo(ocrReceipt);
  const totalesGuardados = ajustesGuardados ? undefined : totalesDelRecibo(ocrReceipt);
  if (ajustesGuardados) mesa.ticket_adjustments = ajustesGuardados;
  if (totalesGuardados) mesa.ticket_totals = totalesGuardados;
  state.mesas.unshift(mesa);

  /**
   * C3 · la mesa SIN garantía responde acá, **antes** de tocar cualquier riel:
   * nace `open`, sin hold, sin 3DS y sin Stripe. El par `{method:'none',
   * status:'none'}` es el del dueño (`contract-mirror/routes/mesas.js:663-671`).
   */
  if (req.guarantee_method === 'none') {
    const respuestaSinGarantia: CreateMesaResponse = {
      mesa: {
        id: mesa.id,
        code: mesa.code,
        total_cents: mesa.total_cents,
        division_mode: mesa.division_mode,
        expected_participants: mesa.expected_participants,
        original_participants: mesa.original_participants ?? null,
        status: 'open',
        expires_at: mesa.expires_at,
        created_at: now,
      },
      guarantee: { method: 'none', status: 'none' },
    };
    writeMockIdempotency(idemKey, { hash: idemHash, response: respuestaSinGarantia });
    persist();
    // Sonda n179: la mutación quedó durable y recién DESPUÉS se pierde la
    // respuesta. El retry debe caer en el ledger, no crear otra mesa.
    if (localStorage.getItem('payme.app.mock.n179.lost_response.v1') === 'armed') {
      localStorage.setItem('payme.app.mock.n179.lost_response.v1', 'consumed');
      throw new TypeError('network_error');
    }
    return delay(respuestaSinGarantia);
  }

  if (req.guarantee_method === 'wallet') {
    state.held_balance_cents += req.total_cents;
    const respuestaWallet: CreateMesaResponse = {
      mesa: {
        id: mesa.id,
        code: mesa.code,
        total_cents: mesa.total_cents,
        division_mode: mesa.division_mode,
        expected_participants: mesa.expected_participants,
        original_participants: mesa.original_participants ?? null,
        status: 'open',
        expires_at: mesa.expires_at,
        created_at: now,
      },
      guarantee: { method: 'wallet', status: 'open' },
    };
    // B-06: esta rama volvía ANTES de guardar la idempotencia, así que en la
    // demo el reintento de una garantía WALLET retenía el total otra vez.
    writeMockIdempotency(idemKey, { hash: idemHash, response: respuestaWallet });
    return delay(respuestaWallet);
  }

  // card: el mock siempre pide 3DS para que la demo muestre requires_action.
  // D4: el "guardar tarjeta" queda PENDIENTE hasta que el 3DS confirme — si
  // guardáramos acá, cada reintento cancelado acumularía tarjetas fantasma
  // (el backend real también guarda recién en el webhook del hold).
  pending3ds = mesa;
  // El riel del restaurante sigue informándose en la respuesta (Connect).
  const connectedAccountId = MOCK_CONNECTED_ACCOUNTS[req.restaurant_id];
  // G-11 CERRADO (backend v2.46.0): el guardado de la garantía es real
  // TAMBIÉN con hold directo — la condición `!connectedAccountId` que vivía
  // acá modelaba el v2.24 que lo ignoraba. Sigue PENDIENTE hasta el 3DS
  // (comentario de arriba): el camino post-3DS del backend lo cubre el
  // webhook de éxito, y acá lo cubre la confirmación.
  pending3dsSave =
    req.save_payment_method && req.stripe_payment_method_id
      ? req.stripe_payment_method_id
      : null;
  const respuestaMesa: CreateMesaResponse = {
    mesa: {
      id: mesa.id,
      code: mesa.code,
      total_cents: mesa.total_cents,
      division_mode: mesa.division_mode,
      expected_participants: mesa.expected_participants,
      original_participants: mesa.original_participants ?? null,
      status: 'pending_auth',
      expires_at: mesa.expires_at,
      created_at: now,
    },
    guarantee: {
      method: 'card',
      status: 'requires_action' as const,
      client_secret: 'mock_3ds_secret',
      ...(connectedAccountId && { connected_account_id: connectedAccountId }),
    },
  };
  writeMockIdempotency(idemKey, { hash: idemHash, response: respuestaMesa });
  return delay(respuestaMesa);
}

/**
 * `routes/mesas.js` · `outcomeDeCreacion(status)`, espejado exacto (v2.48.0).
 *
 * 🔴 **Ya no cae en `replayable` por descarte.** La matriz del dueño pasó a
 * ser exhaustiva y bidireccional sobre la FSM, con `dispersed` declarado, y lo
 * que no está en ningún grupo devuelve **`unknown`** — *"inventarle una
 * etiqueta a un estado que nadie declaró es mentirle al consumidor"*. El mock
 * usa la MISMA tabla que el decoder (`MESA_CREATION_OUTCOME_BY_STATUS`), así
 * que no puede desincronizarse de él.
 */
function outcomeDeCreacion(status: MesaStatus | string): MesaCreationOutcome {
  return MESA_CREATION_OUTCOME_BY_STATUS[status as MesaStatus] ?? 'unknown';
}

/**
 * `GET /mesas/creations/:idempotency_key` — ORDEN 2A · backend v2.47.0.
 *
 * Espejo del riel real, con sus dos rarezas conservadas porque el mock no
 * puede ser más lindo que el contrato:
 *
 * 1. **`total_cents` sale como STRING.** El real lo manda así (bigint del
 *    driver, mismo helper que el 201 de `POST /mesas`). Un mock que mandara el
 *    entero taparía el día que el decoder deje de aceptar la forma real.
 * 2. **El estado se lee de la mesa VIVA, no de la respuesta guardada.** La
 *    respuesta del idempotency store congeló el estado del momento de crear
 *    (`pending_auth`); el sentido del endpoint es decir en qué quedó, así que
 *    consultarla después del 3DS tiene que dar `open`.
 *
 * La autoridad es la clave, igual que allá: no hay búsqueda por nombre, por
 * restaurante ni por "la más reciente".
 *
 * `payloadHash` es opcional y **desde la ORDEN 2-A el front SÍ lo manda**: el
 * sello v2 del journal es el `payloadHash` del contrato. (Este comentario decía
 * lo contrario y quedó vencido el mismo día.) El mock compara hasheando su
 * forma canónica guardada, que es exactamente lo que el dueño hashea.
 */
export async function mockGetMesaCreation(
  idempotencyKey: string,
  payloadHash?: string,
): Promise<unknown> {
  if (typeof idempotencyKey !== 'string' || idempotencyKey.length < 1 || idempotencyKey.length > 200) {
    return fail(400, 'idempotency_key_invalid');
  }
  const previo = readMockIdempotency(`mesa:${idempotencyKey}`);
  if (!previo) {
    // El 404 del contrato TRAE cuerpo: no es una falla, es una respuesta.
    return fail(404, 'creation_not_found', {
      found: false,
      outcome: 'not_found',
      retry_with_same_idempotency_key: true,
    });
  }
  if (typeof payloadHash === 'string' && payloadHash.length > 0) {
    // ORDEN 2-A · el front manda el sha256 del dueño; el store guarda la forma
    // CANÓNICA. El hash del dueño es exactamente `sha256(canónica)`, así que
    // se compara hasheando lo guardado — sin una segunda definición de "el
    // mismo request", que es cómo se separan dos implementaciones.
    if (payloadHash !== await sha256Hex(previo.hash)) {
      // Sin datos de la mesa, a propósito: la misma clave con otra intención
      // económica es un error del cliente, no un estado de la creación.
      return fail(409, 'payload_hash_conflict', {
        found: true,
        outcome: 'payload_hash_conflict',
        retry_with_same_idempotency_key: false,
      });
    }
  }
  const code = (previo.response as CreateMesaResponse)?.mesa?.code;
  const mesa = state.mesas.find((m) => m.code === code);
  // Una fila que se evaporó es una inconsistencia del propio mock, no un
  // estado del contrato. Se contesta error genérico —el front conserva el
  // freeze— en vez de inventar un `not_found` que diría lo que no sabemos.
  if (!mesa) return fail(500, 'internal_error');

  const outcome = outcomeDeCreacion(mesa.status);
  return delay({
    found: true,
    outcome,
    // El decoder exige la coherencia declarada: sólo estos dos habilitan
    // repetir el POST. `not_found` sale por el 404 de más arriba.
    retry_with_same_idempotency_key: outcome === 'requires_action',
    ...(payloadHash ? { payload_hash_matches: true } : {}),
    mesa: {
      id: mesa.id,
      code: mesa.code,
      total_cents: String(mesa.total_cents),
      division_mode: mesa.division_mode,
      expected_participants: mesa.expected_participants,
      status: mesa.status,
      expires_at: mesa.expires_at,
    },
    guarantee: {
      method: mesa.guarantee_method,
      authorized: mesa.guarantee_method !== null && mesa.status !== 'pending_auth',
      saved_payment_method_id: mesa.guarantee_saved_payment_method_id ?? null,
    },
  });
}

/**
 * Confirmación 3DS simulada. En T7 (backend real) esto es
 * stripe.confirmCardPayment(client_secret) + esperar que el webhook abra la
 * mesa (poll de GET /mesas/:code). El mock la abre directo.
 */
export async function mockConfirmGuarantee3ds(code: string): Promise<{ status: 'open' }> {
  const mesa = findMesa(code);
  // 🔴 ORDEN 2-A · EL GATE ES EL ESTADO DE LA MESA, no una variable de módulo.
  //
  // Acá decía `mesa !== pending3ds`, y `pending3ds` es memoria del módulo: se
  // pierde con cualquier recarga. O sea que **el mock volvía IMPOSIBLE de
  // completar el escenario de la respuesta perdida** —garantizar, recargar,
  // reenviar, confirmar— cuando el backend real lo permite sin problema: allá
  // el 3DS se confirma contra Stripe con el `client_secret` y el webhook abre
  // la mesa; no hay ninguna variable en memoria que lo gatee.
  //
  // Un mock MÁS DURO que el real es tan mentiroso como uno más blando: hace
  // fallar en la demo algo que en producción funciona, y —peor— vuelve
  // inalcanzable el camino que hay que probar. La verdad durable es
  // `status === 'pending_auth'`, que sobrevive al reload igual que la mesa.
  if (!mesa || mesa.status !== 'pending_auth') return fail(404, 'mesa_not_found');
  mesa.status = 'open';
  if (pending3ds === mesa) pending3ds = null;
  // D4: el hold quedó autorizado → recién ahora se guarda la tarjeta nueva.
  // ⚠️ Tras un reload esta intención se perdió con el módulo: el backend real
  // la sella en la mesa ANTES de Stripe y no depende de la sesión del
  // navegador. Diferencia declarada, no simulada — el mock no inventa un
  // guardado que no puede acreditar.
  if (pending3dsSave) {
    saveMockCard(pending3dsSave);
    pending3dsSave = null;
  }
  // No pasa por `delay()`, así que persiste explícito: sin esto la mesa queda
  // abierta sólo en memoria y la siguiente recarga la muestra en pending_auth.
  persist();
  return new Promise((resolve) => setTimeout(() => resolve({ status: 'open' }), 1500));
}

export async function mockLockItems(
  code: string,
  requests: LockFractionRequest[],
  identity: MockIdentity,
  closureConfirmation?: SelectionClosureConfirmation,
): Promise<LockItemsResponse> {
  if (invitacionPendienteMock(code)) return fail(403, 'invitation_not_accepted');
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (!mesaPayable(mesa)) return fail(409, 'mesa_not_active');
  if (!validMockClosureConfirmation(closureConfirmation)) return fail(400, 'validation_error');
  const original = originalParticipants(mesa.original_participants);
  // Validar y calcular efectivos ANTES de mutar (como la tx del backend).
  const claims: Array<{ item_id: string; fraction_bps: number }> = [];
  try {
    for (const rq of requests) {
      const item = mesa.items.find((i) => i.id === rq.item_id);
      if (!item) return fail(404, 'item_not_found', { item_id: rq.item_id });
      let requestedBps: number;
      if ('fraction_denominator' in rq) {
        if (mesa.division_mode !== 'consumo') return fail(400, 'fraction_denominator_consumo_only');
        if (original === null) return fail(409, 'original_participants_unknown');
        if (!Number.isSafeInteger(rq.fraction_denominator) || rq.fraction_denominator < 1 || rq.fraction_denominator > 20) {
          return fail(400, 'validation_error', { field: 'fraction_denominator' });
        }
        if (rq.fraction_denominator > original) return fail(400, 'fraction_denominator_exceeds_original');
        requestedBps = denominatorBps(rq.fraction_denominator);
      } else {
        if (!FRACTION_VALUES.includes(rq.fraction_bps)) {
          return fail(400, 'validation_error', { message: 'fraction_bps inválido' });
        }
        if (original !== null) {
          // D375 · hasta min(N, 20), como `validateItemFractions` del dueño.
          const allowed = Array.from({ length: topePorcion(original) }, (_, index) => denominatorBps(index + 1));
          if (!allowed.includes(rq.fraction_bps)) return fail(400, 'fraction_not_allowed_for_original_participants');
        }
        requestedBps = rq.fraction_bps;
      }
      // Re-reclamo: mis locked del ítem se reemplazan (como el backend).
      const others = item.claims.filter((c) => !(c.who === identity && c.status === 'locked'));
      const remaining = 10000 - others.reduce((s, c) => s + c.fraction_bps, 0);
      const eff = effectiveBps(requestedBps, remaining);
      claims.push({ item_id: rq.item_id, fraction_bps: eff });
    }
  } catch (e) {
    if (e instanceof MockApiError) return fail(e.status, e.message, e.extra);
    throw e;
  }
  /**
   * AF-21 · n90 · espejo de `contract-mirror/routes/mesas.js:1414-1421`. La
   * selección NO vence en una mesa sin garantía, ni en ninguna mesa con el
   * dinero apagado: `lock_expires_at` es `null`, la ausencia explícita de
   * vencimiento, igual que el `item_lock_seconds: null` que este mismo mock
   * publica en `/api/config`. Antes vencía a los 10 minutos SIEMPRE, y el mock
   * se contradecía a sí mismo en modo sin dinero.
   *
   * La mesa sin garantía del mock se reconoce por `guarantee_mode === false`:
   * el dueño exige además `metadata.sin_garantia` porque tiene mesas legacy con
   * `false`, y el mock no las tiene.
   */
  if (mesa.guarantee_mode === false && mesa.division_mode === 'consumo') {
    const projected = mesa.items.map((item) => {
      const claim = claims.find((c) => c.item_id === item.id);
      return claim ? { ...item, claims: [...item.claims.filter((c) => !(c.who === identity && c.status === 'locked')),
        { who: identity, fraction_bps: claim.fraction_bps, amount_cents: null, status: 'locked' as const }] } : item;
    });
    const wouldClose = projected.some((i) => !ceroCubierto(mesa, i)) && projected.every((i) =>
      ceroCubierto(mesa, i) || i.claims.filter((c) => c.status === 'locked' || c.status === 'paid')
        .reduce((sum, c) => sum + c.fraction_bps, 0) >= 10000);
    const snapshot = await requireMockClosure(mesa, requests, identity, wouldClose, closureConfirmation);
    if (snapshot !== mockClosureSnapshot(mesa, requests, identity)) return fail(409, CLOSURE_CHANGED);
  }
  const dineroVivo = (modoMonetarioMock() as { payments_enabled?: unknown })?.payments_enabled === true;
  const sinVencimiento = mesa.guarantee_mode === false || !dineroVivo;
  const expires = sinVencimiento ? null : new Date(Date.now() + 10 * 60_000).toISOString();
  for (const c of claims) {
    const item = mesa.items.find((i) => i.id === c.item_id);
    if (!item) continue;
    item.claims = item.claims.filter((cl) => !(cl.who === identity && cl.status === 'locked'));
    item.claims.push({ who: identity, fraction_bps: c.fraction_bps, amount_cents: null, status: 'locked' });
    item.lock_expires_at = expires;
  }
  /**
   * D240 punto 8 · C3 · espejo de `contract-mirror/routes/mesas.js:1762` y
   * `:1819-1866`: en una mesa SIN garantía y en consumo, el pedido que deja todos
   * los platos elegidos cierra la mesa en el mismo pedido, sin cobros, y la
   * respuesta lo dice. Antes el mock no cerraba nunca por selección, y el «Listo»
   * que completaba la mesa volvía a Inicio en vez de mostrar «La mesa se cerró».
   */
  const cerradaPorSeleccion = mesa.guarantee_mode === false
    && mesa.division_mode === 'consumo'
    && (mesa.status === 'open' || mesa.status === 'partially_paid')
    && mesa.items.some((i) => !ceroCubierto(mesa, i))
    && mesa.items.every((i) => ceroCubierto(mesa, i) || i.claims
      .filter((cl) => cl.status === 'locked' || cl.status === 'paid')
      .reduce((suma, cl) => suma + cl.fraction_bps, 0) >= 10000);
  if (cerradaPorSeleccion) {
    mesa.status = 'expired';
    mesa.closure_reason = 'all_items_selected';
  }
  if (claims.length > 0) advanceMockSelection(mesa);
  return delay({
    locked: claims.map((c) => c.item_id),
    claims,
    lock_token: `mock-lock-${Date.now()}`,
    lock_expires_at: expires,
    ...(cerradaPorSeleccion && {
      mesa_status: 'expired' as const,
      closure_reason: 'all_items_selected' as const,
      guarantee_mode: false as const,
    }),
  });
}

/**
 * AF-25 · n80 · espejo de `POST /:code/items/release` (`contract-mirror/routes/mesas.js:1603-1666`).
 *
 * Mismo orden de rechazos que el dueño: cuerpo, modo «igual» (409
 * `release_not_applicable`, antes que el estado), mesa no activa (409
 * `mesa_not_active`) e ítem ajeno a la mesa (404 `item_not_found`). Suelta
 * SÓLO los claims `locked` de quien llama: nunca lo pagado ni lo de otro, y
 * eso NO es error — el ítem simplemente no aparece en `released`.
 */
export async function mockReleaseItems(
  code: string,
  itemIds: readonly string[],
  identity: MockIdentity,
): Promise<{ released: Array<{ item_id: string; fraction_bps: number }> }> {
  // Costura: `antiguo` = backend anterior a v2.100.0, sin la ruta (404 sin item_id).
  const antiguo = (() => {
    try { return localStorage.getItem('payme.app.mock.soltar.v1') === 'antiguo'; } catch { return false; }
  })();
  if (antiguo) return fail(404, 'not_found');
  if (invitacionPendienteMock(code)) return fail(403, 'invitation_not_accepted');
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  const ids = [...itemIds];
  if (ids.length < 1 || ids.length > 100 || new Set(ids).size !== ids.length) {
    return fail(400, 'validation_error');
  }
  if (mesa.division_mode !== 'consumo') return fail(409, 'release_not_applicable');
  if (!mesaPayable(mesa)) return fail(409, 'mesa_not_active');
  for (const id of ids) {
    if (!mesa.items.some((i) => i.id === id)) return fail(404, 'item_not_found', { item_id: id });
  }
  const released: Array<{ item_id: string; fraction_bps: number }> = [];
  for (const id of ids) {
    const item = mesa.items.find((i) => i.id === id);
    if (!item) continue;
    const mios = item.claims.filter((c) => c.who === identity && c.status === 'locked');
    if (mios.length === 0) continue;
    item.claims = item.claims.filter((c) => !(c.who === identity && c.status === 'locked'));
    released.push({ item_id: id, fraction_bps: mios.reduce((sum, c) => sum + c.fraction_bps, 0) });
    if (item.claims.length === 0) {
      if (item.status === 'locked') item.status = 'released';
      item.lock_expires_at = null;
    }
  }
  if (released.length > 0) advanceMockSelection(mesa);
  return delay({ released });
}

/**
 * D1031 · C353 · espejo de `GET /api/mesas/:code/items/share` (`contract/mesa-reparto-v1.json`). El padrón
 * completo por iniciales (sin el tope de 12) y lo que otra cuenta le asignó a quien mira. También tras el cierre.
 * Con la costura `asignado`, un plato libre que empieza con «Pizza» llega asignado por «AM» a quien mira.
 */
const asignacionDeEjemploCreada = new WeakSet<MockMesa>();

export async function mockGetReparto(
  code: string,
  identity: MockIdentity,
): Promise<{ roster_revision: string; members: Array<{ ordinal: number; initials: string; mine: boolean }>; assignments: Array<{ item_id: string; assigned_by_initials: string }> }> {
  if (invitacionPendienteMock(code)) return fail(403, 'invitation_not_accepted');
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (!repartoMockAplica(mesa)) return fail(409, 'item_share_not_applicable');
  const padron = padronDelRepartoMock(mesa, identity);
  if (!padron) return fail(404, 'mesa_not_found');
  if (costuraDelRepartoMock() === 'asignado' && mesaPayable(mesa) && !asignacionDeEjemploCreada.has(mesa)) {
    const pizza = mesa.items.find((i) => i.name.startsWith('Pizza') && i.claims.length === 0 && i.status !== 'paid');
    if (pizza) {
      asignacionDeEjemploCreada.add(mesa);
      pizza.claims = [{ who: identity, fraction_bps: 10000, amount_cents: null, status: 'locked', assignedBy: 'AM', assignedFor: state.user.id }];
      pizza.status = 'locked';
      pizza.lock_expires_at = null;
      advanceMockSelection(mesa);
    }
  }
  const assignments = mesa.items.flatMap((i) => {
    const asignada = i.claims.find((c) => c.who === identity && c.status === 'locked' && typeof c.assignedBy === 'string' && c.assignedFor === state.user.id);
    return asignada ? [{ item_id: i.id, assigned_by_initials: asignada.assignedBy! }] : [];
  });
  return respuestaEnMemoria({
    roster_revision: await revisionDelPadronMock(mesa, padron),
    members: padron.map((p) => ({ ordinal: p.ordinal, initials: p.initials, mine: p.mine })),
    assignments,
  });
}

/** La revisión cambia si cambia el padrón (quiénes y en qué orden), como la del dueño. */
async function revisionDelPadronMock(mesa: MockMesa, padron: ReadonlyArray<{ ordinal: number; initials: string; who: string }>): Promise<string> {
  return sha256Hex(JSON.stringify(['mesa-reparto/v1', mesa.id, padron.map((p) => [p.ordinal, p.initials, p.who])]));
}

/** Las intenciones ya escritas, sólo en memoria: misma cuenta, mesa y clave con el mismo cuerpo canónico → mismo acuse. */
const repartosMock = new Map<string, string>();

type PorcionMock = { ordinal: number; fraction_denominator?: number; fraction_bps?: number };

function cuerpoDeRepartoMockValido(body: unknown): body is { item_id: string; roster_revision: string; idempotency_key: string; portions: PorcionMock[] } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const b = body as Record<string, unknown>;
  if (Object.keys(b).sort().join(',') !== 'idempotency_key,item_id,portions,roster_revision') return false;
  if (typeof b.item_id !== 'string' || b.item_id.length === 0) return false;
  if (typeof b.roster_revision !== 'string' || !/^[0-9a-f]{64}$/.test(b.roster_revision)) return false;
  if (typeof b.idempotency_key !== 'string' || b.idempotency_key.length < 8 || b.idempotency_key.length > 100) return false;
  if (!Array.isArray(b.portions) || b.portions.length < 2 || b.portions.length > 20) return false;
  const ordinales = new Set<number>();
  for (const p of b.portions as unknown[]) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
    const r = p as Record<string, unknown>;
    const claves = Object.keys(r);
    if (!claves.includes('ordinal') || claves.some((k) => !['ordinal', 'fraction_denominator', 'fraction_bps'].includes(k))) return false;
    if (claves.includes('fraction_denominator') && claves.includes('fraction_bps')) return false;
    if (typeof r.ordinal !== 'number' || !Number.isSafeInteger(r.ordinal) || r.ordinal < 0 || ordinales.has(r.ordinal)) return false;
    if ('fraction_denominator' in r && (typeof r.fraction_denominator !== 'number' || !Number.isSafeInteger(r.fraction_denominator)
        || r.fraction_denominator < 1 || r.fraction_denominator > 20)) return false;
    if ('fraction_bps' in r && (typeof r.fraction_bps !== 'number' || !FRACTION_VALUES.includes(r.fraction_bps))) return false;
    ordinales.add(r.ordinal);
  }
  return true;
}

/**
 * D1031 · D1066 · C353 · espejo de `POST /api/mesas/:code/items/share`. Valida lo barato como el dueño
 * (`services/mesaReparto.js`): padrón vigente, ordinales del padrón, plato sin partes ajenas ni pagadas,
 * fracciones del dominio de N y que entre todas completen el plato. Reemplaza lo propio del plato y crea la
 * parte de cada quien; cuenta enseguida. Si completa la mesa, pide la confirmación D450 y no escribe hasta
 * recibirla con el mismo cuerpo. Costuras `bloqueo` y `corregido`: los 409 neutros, sólo `{error}`.
 */
export async function mockRepartirPlato(
  code: string,
  body: unknown,
  identity: MockIdentity,
  closureConfirmation?: SelectionClosureConfirmation,
): Promise<{ item_id: string; shared: true }> {
  if (invitacionPendienteMock(code)) return fail(403, 'invitation_not_accepted');
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (!cuerpoDeRepartoMockValido(body) || !validMockClosureConfirmation(closureConfirmation)) return fail(400, 'validation_error');
  if (!repartoMockAplica(mesa)) return fail(409, 'item_share_not_applicable');
  const portions = [...body.portions].sort((a, b) => a.ordinal - b.ordinal);
  const recibo = { item_id: body.item_id, shared: true as const };
  const claveDeLaIntencion = `${mesa.id}:${state.user.id}:${identity}:${body.idempotency_key}`;
  const canonico = JSON.stringify([body.item_id, body.roster_revision, portions.map((p) => [p.ordinal, p.fraction_denominator ?? null, p.fraction_bps ?? null])]);
  const previo = repartosMock.get(claveDeLaIntencion);
  if (previo !== undefined) return previo === canonico ? respuestaEnMemoria(recibo) : fail(409, 'idempotency_key_conflict');
  if (!mesaPayable(mesa)) return fail(409, 'mesa_not_active');
  const padron = padronDelRepartoMock(mesa, identity);
  if (!padron) return fail(404, 'mesa_not_found');
  if (await revisionDelPadronMock(mesa, padron) !== body.roster_revision) return fail(409, 'item_share_roster_changed');
  const destinatarios = portions.map((p) => padron.find((x) => x.ordinal === p.ordinal));
  if (destinatarios.some((d) => !d)) return fail(409, 'item_share_member_unavailable');
  if (costuraDelRepartoMock() === 'bloqueo') return fail(409, 'item_share_member_unavailable');

  // validateItemFractions del dueño, con el mismo dominio que mockLockItems.
  const original = originalParticipants(mesa.original_participants);
  const pedidos: number[] = [];
  for (const p of portions) {
    if (p.fraction_denominator !== undefined) {
      if (original === null) return fail(409, 'original_participants_unknown');
      if (p.fraction_denominator > original) return fail(400, 'fraction_denominator_exceeds_original');
      pedidos.push(denominatorBps(p.fraction_denominator));
    } else if (p.fraction_bps !== undefined) {
      if (original !== null) {
        const allowed = Array.from({ length: topePorcion(original) }, (_, index) => denominatorBps(index + 1));
        if (!allowed.includes(p.fraction_bps)) return fail(400, 'fraction_not_allowed_for_original_participants');
      }
      pedidos.push(p.fraction_bps);
    } else {
      pedidos.push(10000);
    }
  }
  const item = mesa.items.find((i) => i.id === body.item_id);
  if (!item) return fail(404, 'item_not_found');
  if (item.status === 'paid' || item.claims.some((c) => c.status === 'paid' || c.who !== identity)) {
    return fail(409, 'item_share_already_selected');
  }
  if (costuraDelRepartoMock() === 'corregido') return fail(409, 'item_share_recipient_corrected');
  let restante = 10000;
  const efectivos: number[] = [];
  try {
    for (const bps of pedidos) {
      const eff = effectiveBps(bps, restante);
      restante -= eff;
      efectivos.push(eff);
    }
  } catch (e) {
    if (e instanceof MockApiError) return fail(e.status, e.message, e.extra);
    throw e;
  }
  if (restante !== 0) return fail(400, 'item_share_incomplete');

  const iniciales = padron.find((x) => x.who === 'user')?.initials ?? '?';
  const nuevos: MockClaim[] = destinatarios.map((d, i) => d!.who === 'user'
    ? { who: identity, fraction_bps: efectivos[i]!, amount_cents: null, status: 'locked' }
    : { who: 'other', fraction_bps: efectivos[i]!, amount_cents: null, status: 'locked', assignedBy: iniciales, assignedFor: state.user.id });
  const proyectados = mesa.items.map((i) => (i.id === item.id ? { ...i, claims: nuevos } : i));
  const wouldClose = proyectados.some((i) => !ceroCubierto(mesa, i)) && proyectados.every((i) =>
    ceroCubierto(mesa, i) || i.claims.filter((c) => c.status === 'locked' || c.status === 'paid')
      .reduce((sum, c) => sum + c.fraction_bps, 0) >= 10000);
  const requests = { operation: 'consumo-repartir', item_id: body.item_id, roster_revision: body.roster_revision, idempotency_key: body.idempotency_key, portions };
  const snapshot = await requireMockClosure(mesa, requests, identity, wouldClose, closureConfirmation);
  if (snapshot !== mockClosureSnapshot(mesa, requests, identity)) return fail(409, CLOSURE_CHANGED);

  item.claims = nuevos;
  item.status = 'locked';
  item.lock_expires_at = null;
  const completa = mesa.items.some((i) => !ceroCubierto(mesa, i)) && mesa.items.every((i) => ceroCubierto(mesa, i)
    || i.claims.filter((c) => c.status === 'locked' || c.status === 'paid').reduce((suma, c) => suma + c.fraction_bps, 0) >= 10000);
  if (completa) {
    mesa.status = 'expired';
    mesa.closure_reason = 'all_items_selected';
  }
  advanceMockSelection(mesa);
  repartosMock.set(claveDeLaIntencion, canonico);
  return respuestaEnMemoria(recibo);
}

/**
 * AF-25 · n72 · espejo de `GET /:code/participants` (`contract-mirror/routes/mesas.js:1409-1431`).
 *
 * Sólo el organizador (403 `not_mesa_organizer` al resto). El mock no guarda
 * quién se sumó a cada mesa, así que las mesas del seed traen dos personas
 * fijas y las creadas en la sesión vuelven vacías, que es lo cierto: nadie se
 * sumó todavía. Costura `payme.app.mock.participantes.v1`:
 * `error` (500), `antiguo` (404: backend anterior a v2.101.0), `vacio` y
 * `variedad` (suma un invitado sin cuenta y una cuenta eliminada, con la forma
 * EXACTA que deja la anonimización del dueño) y `sin_nombre` (AF-USERNAME-D104:
 * dos cuentas vivas sin nombre, una sin @ y otra con @).
 */
const CLAVE_PARTICIPANTES = 'payme.app.mock.participantes.v1';
const PARTICIPANTES_SEED: Record<string, Array<{ first_name: string | null; last_name: string | null; payme_id: string | null }>> = {
  'PA-2847': [
    { first_name: 'Luis', last_name: 'Cárdenas', payme_id: 'payme_mx_luis' },
    { first_name: 'Renata', last_name: 'Ortiz', payme_id: 'payme_mx_renata' },
  ],
  'PA-3121': [
    { first_name: 'Sofía', last_name: 'Lozano', payme_id: 'payme_mx_sofia' },
  ],
};

/**
 * Cuántas veces se pidió la lista. Existe para el e2e de «a un no-organizador
 * no se le pide»: el dueño le contestaría 403 y la sección quedaría oculta igual,
 * así que la pantalla sola no distingue «no se pidió» de «se pidió y falló».
 */
let pedidosDeParticipantes = 0;
export function contarPedidosDeParticipantes(): number {
  return pedidosDeParticipantes;
}

export async function mockMesaParticipants(
  code: string,
  identity: MockIdentity,
): Promise<{ participants: Array<Record<string, unknown>> }> {
  pedidosDeParticipantes += 1;
  const costura = (() => {
    try { return localStorage.getItem(CLAVE_PARTICIPANTES); } catch { return null; }
  })();
  if (costura === 'antiguo') return fail(404, 'not_found');
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (identity === 'guest' || !mesa.openedByUser) return fail(403, 'not_mesa_organizer');
  if (costura === 'error') return fail(500, 'internal_error');
  if (costura === 'vacio') return delay({ participants: [] });
  // D219 · quienes el titular aceptó con «Unirme con código» se suman al final.
  const base = [...(PARTICIPANTES_SEED[code] ?? []), ...(aceptadosPorMesaMock.get(code) ?? [])];
  const participants = costura === 'variedad'
    ? [
        ...base,
        { first_name: null, last_name: null, payme_id: null },
        { first_name: 'Cuenta', last_name: 'eliminada', payme_id: null },
      ]
    // AF-USERNAME-D104 · cuentas vivas SIN nombre: una sin @ (hasta 0.198.1 se
    // la mostraba por su código) y otra con @ (se la muestra por su @).
    : costura === 'sin_nombre'
      ? [
          ...base,
          { first_name: '', last_name: '', payme_id: 'payme_mx_sinnom' },
          { first_name: '', last_name: '', payme_id: 'payme_mx_solo' },
        ]
      : base;
  // AF-32 · v2.110.0 · la forma NUEVA (participant_id + has_avatar), salvo con
  // la costura `forma_vieja` (backend v2.101.0–v2.109.0). Con foto sólo quienes
  // estén en FOTOS_MOCK: el resto (menor, sin fecha, sin foto, invitado o cuenta
  // eliminada) va con has_avatar:false, como el dueño.
  return delay({
    participants: participants.map((p, i) => (costura === 'forma_vieja'
      ? { ...p }
      : {
          participant_id: idDeParticipanteMock(code, i),
          ...p,
          has_avatar: p.payme_id !== null && FOTOS_MOCK.has(p.payme_id),
          // AF-USERNAME-D104 · v2.139.0: invitado y cuenta eliminada, `null`.
          ...arrobaEnListaMock(p.payme_id),
        })),
  });
}

// ─── D219 · D223 · unirse con el código (contrato `mesa-join-requests/v1`) ───

/**
 * La costura del mock para «Unirme con código», en JSON. Sin costura: pedir
 * deja la solicitud pendiente para siempre y el titular no tiene solicitudes,
 * así ninguna pantalla existente cambia por el mock.
 *
 * - `pedir`: `pending` (por defecto), `not_found`, `invalid`, `rate_limited`,
 *   `full`, `not_allowed`, `suspended`, `error`, `already` (ya adentro,
 *   `mesa`), `malformed` (falta `expires_at`) o `decoy` (claves de la mesa de
 *   señuelo: el decoder tiene que rechazarla).
 * - `estado` y `tras`: en qué termina el GET y después de cuántas consultas
 *   (`accepted` lleva `mesa`, por defecto PA-4520); `error`, `decoy` (clave de
 *   más) y `otro_id` (la respuesta trae otro id).
 * - `cancelar`: `ok` (por defecto), `not_pending` (ganó la aceptación: el GET
 *   dice `accepted`), `expired` o `error`.
 * - `vence_en_s`: los segundos hasta `expires_at` (por defecto 900).
 * - Del titular: `solicitudes` (cuántas, de 0 a 10; por defecto 0),
 *   `listar` (`error`, `forbidden` o `decoy`: una clave de más en `requester`) y
 *   `decidir` (`not_pending`, `expired`, `not_joinable`, `not_found` o `error`).
 */
const CLAVE_UNIRSE = 'payme.app.mock.unirse.v1';

interface CosturaUnirse {
  pedir?: string;
  estado?: string;
  tras?: number;
  mesa?: string;
  cancelar?: string;
  vence_en_s?: number;
  solicitudes?: number;
  listar?: string;
  decidir?: string;
}

function costuraUnirse(): CosturaUnirse {
  try {
    const raw = localStorage.getItem(CLAVE_UNIRSE);
    const v: unknown = raw ? JSON.parse(raw) : {};
    return typeof v === 'object' && v !== null ? v as CosturaUnirse : {};
  } catch {
    return {};
  }
}

interface SolicitudMock {
  id: string;
  code: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired';
  expires_at: string;
  consultas: number;
  mesa_code: string | null;
}

/**
 * Los pedidos propios sobreviven a recargar, como en el dueño (que los tiene en
 * la base): la app retoma la espera desde lo guardado (X06) y consulta este id.
 */
const CLAVE_PEDIDOS_UNIRSE = 'payme.app.mock.unirse.pedidos.v1';
const solicitudesPropiasMock = new Map<string, SolicitudMock>((() => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLAVE_PEDIDOS_UNIRSE) ?? '[]');
    return Array.isArray(v) ? v.map((s: SolicitudMock) => [s.id, s] as [string, SolicitudMock]) : [];
  } catch {
    return [];
  }
})());
let numeroDeSolicitudMock = solicitudesPropiasMock.size;

function guardarPedidosUnirse(): void {
  try {
    localStorage.setItem(CLAVE_PEDIDOS_UNIRSE, JSON.stringify([...solicitudesPropiasMock.values()]));
  } catch {
    // Sin almacenamiento, los pedidos viven sólo en memoria.
  }
}

function nuevaSolicitudId(): string {
  numeroDeSolicitudMock += 1;
  return `a1000000-0000-4000-8000-${String(numeroDeSolicitudMock).padStart(12, '0')}`;
}

/** POST /join-requests. */
export async function mockRequestJoin(code: string): Promise<Record<string, unknown>> {
  const c = costuraUnirse();
  const normalizado = code.trim().toUpperCase();
  switch (c.pedir) {
    case 'invalid': return fail(400, 'join_code_invalid');
    case 'not_found': return fail(404, 'join_code_not_found');
    case 'rate_limited': return fail(429, 'join_requests_rate_limited');
    case 'full': return fail(409, 'join_requests_full');
    case 'not_allowed': return fail(409, 'join_request_not_allowed');
    case 'suspended': return fail(403, 'user_suspended');
    case 'error': return fail(500, 'internal_error');
    case 'already': return delay({ status: 'already_participant', mesa_code: c.mesa ?? 'PA-2847' });
    default: break;
  }
  const yaPendiente = [...solicitudesPropiasMock.values()].find((s) => s.code === normalizado && s.status === 'pending');
  const s = yaPendiente ?? {
    id: nuevaSolicitudId(),
    code: normalizado,
    status: 'pending' as const,
    expires_at: new Date(Date.now() + (c.vence_en_s ?? 900) * 1000).toISOString(),
    consultas: 0,
    mesa_code: null,
  };
  solicitudesPropiasMock.set(s.id, s);
  guardarPedidosUnirse();
  if (c.pedir === 'malformed') return delay({ id: s.id, status: 'pending' });
  if (c.pedir === 'decoy') {
    return delay({ id: s.id, status: 'pending', expires_at: s.expires_at, restaurant: 'Señuelo del Mock', total_cents: 424242 });
  }
  return delay({ id: s.id, status: 'pending', expires_at: s.expires_at });
}

/** GET /join-requests/:id. */
export async function mockGetJoinRequest(id: string): Promise<Record<string, unknown>> {
  const c = costuraUnirse();
  const s = solicitudesPropiasMock.get(id);
  if (!s) return fail(404, 'join_request_not_found');
  if (c.estado === 'error') return fail(500, 'internal_error');
  s.consultas += 1;
  if (s.status === 'pending') {
    const destino = c.estado;
    if (destino && destino !== 'pending' && destino !== 'decoy' && destino !== 'otro_id' && s.consultas >= (c.tras ?? 1)) {
      s.status = destino as SolicitudMock['status'];
      if (destino === 'accepted') s.mesa_code = c.mesa ?? 'PA-4520';
    } else if (Date.parse(s.expires_at) <= Date.now()) {
      s.status = 'expired';
    }
  }
  guardarPedidosUnirse();
  const cuerpo: Record<string, unknown> = { id: s.id, status: s.status, expires_at: s.expires_at };
  if (s.status === 'accepted') cuerpo.mesa_code = s.mesa_code;
  if (c.estado === 'decoy') cuerpo.restaurant = 'Señuelo del Mock';
  if (c.estado === 'otro_id') cuerpo.id = nuevaSolicitudId();
  return delay(cuerpo);
}

/** POST /join-requests/:id/cancel. */
export async function mockCancelJoinRequest(id: string): Promise<Record<string, unknown>> {
  const c = costuraUnirse();
  const s = solicitudesPropiasMock.get(id);
  if (!s) return fail(404, 'join_request_not_found');
  if (c.cancelar === 'error') return fail(500, 'internal_error');
  if (c.cancelar === 'not_pending') {
    s.status = 'accepted';
    s.mesa_code = c.mesa ?? 'PA-4520';
    guardarPedidosUnirse();
    return fail(409, 'join_request_not_pending');
  }
  if (c.cancelar === 'expired') {
    s.status = 'expired';
    guardarPedidosUnirse();
    return fail(410, 'join_request_expired');
  }
  if (s.status !== 'pending') return fail(409, 'join_request_not_pending');
  s.status = 'cancelled';
  guardarPedidosUnirse();
  return delay({ id: s.id, status: 'cancelled' });
}

/** Quienes piden en el mock: los del diseño, más relleno hasta diez. */
const QUIENES_PIDEN_MOCK: Array<{ first_name: string | null; last_name: string | null; username: string | null }> = [
  { first_name: 'Ana', last_name: 'López', username: 'ana.lopez' },
  { first_name: 'Diego', last_name: 'Ramírez', username: 'diego.rmz' },
  { first_name: 'Sofía', last_name: 'Torres', username: null },
  ...Array.from({ length: 7 }, (_, i) => ({ first_name: `Persona ${i + 4}`, last_name: 'Prueba', username: `persona${i + 4}` })),
];

/** Las solicitudes pendientes de cada mesa del titular, sembradas al primer pedido. */
const solicitudesDelTitularMock = new Map<string, Array<{ id: string; requester: typeof QUIENES_PIDEN_MOCK[number]; created_at: string; expires_at: string }>>();

/** Quienes el titular aceptó: se suman a «Quiénes están en la mesa». */
const aceptadosPorMesaMock = new Map<string, Array<{ first_name: string | null; last_name: string | null; payme_id: string | null }>>();

function solicitudesDe(code: string): NonNullable<ReturnType<typeof solicitudesDelTitularMock.get>> {
  let lista = solicitudesDelTitularMock.get(code);
  if (!lista) {
    const n = Math.max(0, Math.min(10, Math.floor(costuraUnirse().solicitudes ?? 0)));
    const ahora = Date.now();
    lista = QUIENES_PIDEN_MOCK.slice(0, n).map((requester, i) => ({
      id: `b2000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      requester,
      created_at: new Date(ahora - (n - i) * 60_000).toISOString(),
      expires_at: new Date(ahora + (15 - (n - i)) * 60_000).toISOString(),
    }));
    solicitudesDelTitularMock.set(code, lista);
  }
  return lista;
}

/** GET /mesas/:code/join-requests (sólo el titular). */
export async function mockMesaJoinRequests(code: string): Promise<Record<string, unknown>> {
  const c = costuraUnirse();
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (!mesa.openedByUser || c.listar === 'forbidden') return fail(403, 'not_mesa_organizer');
  if (c.listar === 'error') return fail(500, 'internal_error');
  return delay({
    join_requests: solicitudesDe(code).map((s) => ({
      id: s.id,
      requester: c.listar === 'decoy'
        ? { ...s.requester, avatar_url: 'SENUELO_FOTO', email: 'SENUELO_CORREO' }
        : { ...s.requester },
      created_at: s.created_at,
      expires_at: s.expires_at,
    })),
  });
}

/** POST /mesas/:code/join-requests/:id/accept|reject (sólo el titular). */
export async function mockDecideJoinRequest(code: string, id: string, accion: 'accept' | 'reject'): Promise<Record<string, unknown>> {
  const c = costuraUnirse();
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (!mesa.openedByUser) return fail(403, 'not_mesa_organizer');
  const lista = solicitudesDe(code);
  const i = lista.findIndex((s) => s.id === id);
  if (c.decidir === 'error') return fail(500, 'internal_error');
  if (c.decidir === 'not_found' || i < 0) return fail(404, 'join_request_not_found');
  // Los conflictos sacan la solicitud de la lista, como el dueño: ya no está pendiente.
  if (c.decidir === 'not_pending') { lista.splice(i, 1); return fail(409, 'join_request_not_pending'); }
  if (c.decidir === 'expired') { lista.splice(i, 1); return fail(410, 'join_request_expired'); }
  if (c.decidir === 'not_joinable' && accion === 'accept') return fail(410, 'mesa_not_joinable');
  const [s] = lista.splice(i, 1);
  if (accion === 'accept' && s) {
    const unidos = aceptadosPorMesaMock.get(code) ?? [];
    unidos.push({ first_name: s.requester.first_name, last_name: s.requester.last_name, payme_id: `payme_mx_${s.id.slice(-4)}` });
    aceptadosPorMesaMock.set(code, unidos);
  }
  return delay({ id, status: accion === 'accept' ? 'accepted' : 'rejected' });
}

/** AF-32 · quién tiene foto en el mock (Luis sí, Renata no: iniciales). */
const FOTOS_MOCK = new Set<string>(['payme_mx_luis', 'payme_mx_sofia']);

function idDeParticipanteMock(code: string, i: number): string {
  const n = [...code].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1_000_000, 0);
  return `f0000000-0000-4000-8000-${String(n * 100 + i).padStart(12, '0')}`;
}

let pedidosDeFotos = 0;
/**
 * Cuántas fotos de participantes se pidieron. Existe para el e2e de «a quien no
 * organiza no se le pide ninguna foto»: en pantalla, no pedir y pedir-y-fallar
 * se ven igual (iniciales).
 */
export function contarPedidosDeFotos(): number {
  return pedidosDeFotos;
}

/**
 * AF-32 · `GET /mesas/:code/participants/:participant_id/avatar`. El dueño
 * responde SIEMPRE el mismo 404 `avatar_not_found` para todo lo que no es «la
 * foto de alguien de tu mesa, que la tiene, siendo vos el organizador». La foto
 * del mock se dibuja en el navegador (un JPEG de 96×96 con la inicial): el mock
 * no tiene bytes reales.
 */
export async function mockParticipantAvatar(
  code: string,
  participantId: string,
  identity: MockIdentity,
): Promise<PrivateAvatarBlob> {
  pedidosDeFotos += 1;
  if (leerCosturaFoto() === 'error') return fail(500, 'internal_error');
  const mesa = findMesa(code);
  if (!mesa || identity === 'guest' || !mesa.openedByUser) return fail(404, 'avatar_not_found');
  const fila = (PARTICIPANTES_SEED[code] ?? []).find((_, i) => idDeParticipanteMock(code, i) === participantId);
  if (!fila || fila.payme_id === null || !FOTOS_MOCK.has(fila.payme_id)) return fail(404, 'avatar_not_found');
  const blob = await jpegDeIniciales((fila.first_name ?? '?').charAt(0));
  return delay({ blob });
}

function leerCosturaFoto(): string | null {
  try { return localStorage.getItem('payme.app.mock.fotos.v1'); } catch { return null; }
}

export function jpegDeIniciales(letra: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (!ctx) { reject(new Error('sin_canvas')); return; }
    ctx.fillStyle = '#0a7b80';
    ctx.fillRect(0, 0, 96, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letra.toUpperCase(), 48, 52);
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('sin_blob'))), 'image/jpeg', 0.9);
  });
}

/**
 * AF-34 · v2.113.0 · espejo de `POST /:code/close`. Sólo el organizador de una
 * mesa SIN garantía con el dinero apagado; si no, lo que responde el dueño:
 * 403 `not_mesa_organizer`, 409 `close_not_applicable`, o 409 `mesa_not_active`
 * con su estado y motivo si ya estaba cerrada por otra cosa. Idempotente para
 * quien ya la cerró. Costura `payme.app.mock.cerrar.v1`: `antiguo` (404) y
 * `error` (500).
 */
let pedidosDeCierre = 0;
/** Cuántos `POST /close` llegaron: el dueño es idempotente, así que un doble envío no se ve en pantalla. */
export function contarPedidosDeCierre(): number {
  return pedidosDeCierre;
}

export async function mockCloseMesa(
  code: string,
  identity: MockIdentity,
): Promise<{ mesa_status: string; closure_reason: string }> {
  pedidosDeCierre += 1;
  const costura = (() => {
    try { return localStorage.getItem('payme.app.mock.cerrar.v1'); } catch { return null; }
  })();
  if (costura === 'antiguo') return fail(404, 'not_found');
  if (costura === 'error') return fail(500, 'internal_error');
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (identity === 'guest' || !mesa.openedByUser) return fail(403, 'not_mesa_organizer');
  const dineroVivo = (modoMonetarioMock() as { payments_enabled?: unknown })?.payments_enabled === true;
  if (mesa.guarantee_mode !== false || dineroVivo) return fail(409, 'close_not_applicable');
  if (mesa.status === 'expired' && mesa.closure_reason === 'closed_by_organizer') {
    return delay({ mesa_status: 'expired', closure_reason: 'closed_by_organizer' });
  }
  // Sólo `open`, como el dueño (`routes/mesas.js:1715`): cualquier otro estado
  // es 409 `mesa_not_active` con su estado y motivo.
  if (mesa.status !== 'open') {
    return fail(409, 'mesa_not_active', { mesa_status: mesa.status, closure_reason: mesa.closure_reason ?? null });
  }
  // `expired`, como el dueño: NO `completed` como hace el vencimiento del mock.
  mesa.status = 'expired';
  mesa.closure_reason = 'closed_by_organizer';
  return delay({ mesa_status: 'expired', closure_reason: 'closed_by_organizer' });
}

/**
 * D344 · v2.186.0 · espejo de `PUT /:code/tip` (`contract/mesa-mi-parte-v1.json`,
 * `escritura`). En el orden del dueño: quien no participa, 404; quien participa
 * sin ser el organizador, 403 `not_mesa_organizer`; un cuerpo que no es
 * exactamente `{tip_setting: X}`, 400 `validation_error`; una mesa con garantía
 * o con el dinero encendido, 409 `tip_setting_not_applicable`; una mesa que no
 * está abierta, 409 `mesa_not_active` con su estado y motivo. Repetir el mismo
 * valor da lo mismo. Costura `payme.app.mock.propina_mesa.v1`: `error` (500,
 * transitorio, para ver el reintento y su tope).
 */
let pedidosDePropina = 0;
/** Cuántos `PUT /tip` llegaron: el reintento y el «gana la última» se miden con esto. */
export function contarPedidosDePropina(): number {
  return pedidosDePropina;
}

function tipSettingDelCuerpo(body: unknown): { ok: true; setting: MockTipSetting } | { ok: false } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false };
  const claves = Object.keys(body);
  if (claves.length !== 1 || claves[0] !== 'tip_setting') return { ok: false };
  const x = (body as { tip_setting: unknown }).tip_setting;
  if (x === null) return { ok: true, setting: null };
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { ok: false };
  const k = Object.keys(x);
  if (k.length !== 1) return { ok: false };
  const v = (x as Record<string, unknown>)[k[0]!];
  if (k[0] === 'tip_bps' && Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= 10_000) {
    return { ok: true, setting: { tip_bps: v as number } };
  }
  if (k[0] === 'tip_cents' && Number.isSafeInteger(v) && (v as number) >= 0) {
    return { ok: true, setting: { tip_cents: v as number } };
  }
  return { ok: false };
}

type MockTipSetting = { tip_bps: number } | { tip_cents: number } | null;

export async function mockFijarPropinaDeLaMesa(
  code: string,
  body: unknown,
  identity: MockIdentity,
): Promise<{ tip_setting: MockTipSetting }> {
  pedidosDePropina += 1;
  const costura = (() => {
    try { return localStorage.getItem('payme.app.mock.propina_mesa.v1'); } catch { return null; }
  })();
  if (costura === 'error') return fail(500, 'internal_error');
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (identity === 'guest' || !mesa.openedByUser) return fail(403, 'not_mesa_organizer');
  const leido = tipSettingDelCuerpo(body);
  if (!leido.ok) return fail(400, 'validation_error');
  const dineroVivo = (modoMonetarioMock() as { payments_enabled?: unknown })?.payments_enabled === true;
  if (mesa.guarantee_mode !== false || dineroVivo) return fail(409, 'tip_setting_not_applicable');
  settleIfExpired(mesa);
  if (mesa.status !== 'open') {
    return fail(409, 'mesa_not_active', { mesa_status: mesa.status, closure_reason: mesa.closure_reason ?? null });
  }
  mesa.tip_setting = leido.setting;
  return delay({ tip_setting: leido.setting });
}

export async function mockPayMesa(
  code: string,
  req: PayMesaRequest,
  identity: MockIdentity,
): Promise<PayMesaResponse> {
  if (invitacionPendienteMock(code)) return fail(403, 'invitation_not_accepted');
  if (!validIdempotencyKey(req.idempotency_key) ||
      (req.tip_cents !== undefined && !validNonNegativeCents(req.tip_cents)) ||
      (req.tip_bps !== undefined && (!Number.isSafeInteger(req.tip_bps) || req.tip_bps < 0 || req.tip_bps > 10_000)) ||
      (req.items !== undefined && (!Array.isArray(req.items) || req.items.length === 0 || req.items.some((item) => !FRACTION_VALUES.includes(item.fraction_bps)))) ||
      (req.items !== undefined && (req.item_ids?.length ?? 0) > 0)) {
    return fail(400, 'validation_error');
  }
  // B-06: misma clave → replay, sin volver a cobrar (igual que el backend).
  const idemKey = `pay:${code}:${req.idempotency_key}`;
  const idemHash = mockPayloadHash(req, MOCK_PAYLOAD_KEYS.mesa_pay);
  const previoPago = readMockIdempotency(idemKey);
  if (previoPago) {
    if (previoPago.hash !== idemHash) return fail(409, 'idempotency_conflict');
    const previous = previoPago.response as PayMesaResponse;
    // Forma del replay unificado coordinado: tip/tipo, detalle de consumo y
    // neutros Stripe. En igualdad `items` permanece ausente por contrato.
    return delay({
      idempotent: true,
      attempt: {
        id: previous.attempt.id,
        status: previous.attempt.status,
        gross_amount_cents: previous.attempt.gross_amount_cents,
        tip_cents: previous.attempt.tip_cents,
        payment_type: previous.attempt.payment_type,
        ...(previous.attempt.items && { items: previous.attempt.items }),
        ...(previous.attempt.payment_type === 'wallet' && previous.attempt.gross_display && {
          gross_display: previous.attempt.gross_display,
        }),
        ...(previous.attempt.payment_type !== 'wallet' && {
          client_secret: previous.attempt.client_secret ?? null,
          requires_action: previous.attempt.status === 'requires_action',
        }),
        ...(previous.attempt.connected_account_id && { connected_account_id: previous.attempt.connected_account_id }),
      },
    });
  }
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  settleIfExpired(mesa);
  if (!mesaPayable(mesa)) return fail(409, 'mesa_not_payable', { status: mesa.status });
  if (req.payment_type === 'wallet' && identity === 'guest') {
    return fail(401, 'wallet_requires_auth');
  }
  const requestedItems: FractionRequest[] = req.items
    ?? (req.item_ids ?? []).map((item_id) => ({ item_id, fraction_bps: 10000 }));
  const requestedIds = requestedItems.map((item) => item.item_id);
  if (new Set(requestedIds).size !== requestedIds.length) return fail(400, 'duplicate_item');
  if (requestedItems.some((requested) => !mesa.items.some((item) => item.id === requested.item_id))) {
    return fail(400, 'invalid_item_ids');
  }
  // D7 (v2.17): tip_bps (el server hace la cuenta sobre total ÷ N) excluyente
  // con tip_cents (monto a mano). Misma regla y mismo redondeo que el backend.
  if (req.tip_bps !== undefined && req.tip_cents) {
    return fail(400, 'validation_error', {
      message: 'tip_bps and tip_cents are mutually exclusive',
    });
  }
  const tipCents =
    req.tip_bps !== undefined
      ? tipFromBps(mesa.total_cents, mesa.expected_participants || 1, req.tip_bps)
      : (req.tip_cents ?? 0);

  let itemsAmount = 0;
  let selectedEqualSlot: MockSlot | null = null;
  // v2.18: recibo de fracciones cobradas (solo consumo).
  const pricedItems: Array<{ item_id: string; fraction_bps: number; amount_cents: number }> = [];
  if (mesa.division_mode === 'consumo') {
    if (requestedItems.length === 0) return fail(400, 'no_items_selected');
    try {
      for (const rq of requestedItems) {
        const item = mesa.items.find((i) => i.id === rq.item_id);
        if (!item) return fail(400, 'invalid_item_ids');
        // Mi claim locked del ítem se consume/reemplaza; los demás quedan.
        const others = item.claims.filter((c) => !(c.who === identity && c.status === 'locked'));
        const remaining = 10000 - others.reduce((sum, c) => sum + c.fraction_bps, 0);
        const eff = effectiveBps(rq.fraction_bps, remaining);
        const amount = priceFraction(item.price_cents * item.quantity, eff, others);
        pricedItems.push({ item_id: rq.item_id, fraction_bps: eff, amount_cents: amount });
        itemsAmount = sumCents(itemsAmount, amount);
      }
    } catch (e) {
      if (e instanceof MockApiError) return fail(e.status, e.message, e.extra);
      throw e;
    }
  } else {
    const slot = mesa.slots?.find((s) => s.status === 'available');
    if (!slot) return fail(409, 'no_slots_available');
    // Seleccionar no es mutar: la parte se confirma recién después de validar
    // el saldo. Así un rechazo jamás necesita adivinar qué slot deshacer.
    selectedEqualSlot = slot;
    itemsAmount = slot.amount_cents;
  }

  let gross: number;
  try {
    gross = sumCents(itemsAmount, tipCents);
  } catch {
    return fail(400, 'validation_error');
  }

  if (req.payment_type === 'wallet') {
    const available = availableBalance();
    if (available < gross) {
      return fail(402, 'insufficient_funds', { available, required: gross });
    }
  }

  if (selectedEqualSlot) {
    selectedEqualSlot.status = 'paid';
    selectedEqualSlot.claimedBy = identity;
  }

  if (req.payment_type === 'wallet') {
    state.balance_cents -= gross;
    pushWalletTx('payment_mesa', -gross, `Pago mesa ${mesa.code}`);
  }

  if (mesa.division_mode === 'consumo') {
    for (const pi of pricedItems) {
      const item = mesa.items.find((i) => i.id === pi.item_id);
      if (!item) continue;
      item.claims = item.claims.filter((c) => !(c.who === identity && c.status === 'locked'));
      item.claims.push({
        who: identity,
        fraction_bps: pi.fraction_bps,
        amount_cents: pi.amount_cents,
        status: 'paid',
      } satisfies MockClaim);
      // v2.18: 'paid' SOLO al 100%.
      if (takenBps(item) >= 10000 && item.claims.every((c) => c.status === 'paid')) {
        item.status = 'paid';
      }
    }
  }
  mesa.tip_amount_cents += tipCents;
  markMesaPaid(mesa, itemsAmount);
  const attemptId = mockId('f');

  // Pantalla Mesas: cada pago propio suma una entrada al historial.
  if (identity !== 'guest') {
    const movementId = attemptId;
    const movementDate = new Date().toISOString();
    state.history.push({
      id: movementId,
      amount_cents: gross,
      date: movementDate,
      mesa_code: mesa.code,
      mesa_status: mesa.status,
      restaurant: mesa.restaurant.name,
      category: mesa.restaurant.category,
    });
    const detailItems = mesa.division_mode === 'consumo'
      ? pricedItems.flatMap((claim) => {
          const item = mesa.items.find((candidate) => candidate.id === claim.item_id);
          return item ? [{
            name: item.name,
            price_cents: item.price_cents,
            quantity: item.quantity,
            category: item.category,
            amount_cents: claim.amount_cents,
            fraction_bps: claim.fraction_bps,
            declared_fraction_bps: null,
          }] : [];
        })
      : requestedItems.flatMap((declared) => {
          const item = mesa.items.find((candidate) => candidate.id === declared.item_id);
          return item ? [{
            name: item.name,
            price_cents: item.price_cents,
            quantity: item.quantity,
            category: item.category,
            amount_cents: null,
            fraction_bps: null,
            declared_fraction_bps: declared.fraction_bps as 2500 | 3333 | 5000 | 6667 | 7500 | 10000,
          }] : [];
        });
    state.movementDetails[movementId] = {
      id: movementId,
      restaurant: { name: mesa.restaurant.name, category: mesa.restaurant.category },
      mesa: { code: mesa.code },
      date: movementDate,
      payment_type: req.payment_type,
      method: null,
      items: detailItems,
      items_amount_cents: itemsAmount,
      tip_amount_cents: tipCents,
      gross_amount_cents: gross,
      fee_amount_cents: 0,
      status: 'succeeded',
    };
  }

  // v2.24 (Connect): el riel es DIRECTO si el restaurante tiene cuenta
  // conectada Y el pago es con tarjeta (el saldo nunca sale de PayMe).
  const connectedAccountId =
    req.payment_type !== 'wallet' ? MOCK_CONNECTED_ACCOUNTS[mesa.restaurant.id] : undefined;

  // D4 + G-11 CERRADO (backend v2.46.0, 7e45db0): el guardado es REAL también
  // bajo direct charge — attach del pm_ FUENTE al Customer de PayMe tras el
  // éxito del cobro, misma semántica que el vault. La condición
  // `!connectedAccountId` que vivía acá modelaba el v2.24 que ignoraba el
  // guardado en el riel directo; conservarla habría sido el mock mintiendo
  // AL REVÉS que antes. Sigue el contrato: sólo tarjeta ('card' — las wallets
  // nativas son no-op, cardEligibility las rechaza), sólo con cuenta.
  if (
    req.payment_type === 'card' &&
    req.save_payment_method &&
    req.stripe_payment_method_id &&
    identity !== 'guest'
  ) {
    saveMockCard(req.stripe_payment_method_id);
  }

  const respuesta: PayMesaResponse = {
    attempt: {
      id: attemptId,
      gross_amount_cents: gross,
      tip_cents: tipCents,
      ...(pricedItems.length > 0 && { items: pricedItems }),
      gross_display: centsToDisplay(gross),
      status: req.payment_type === 'wallet' ? 'processed' : 'succeeded',
      payment_type: req.payment_type,
      ...(req.payment_type !== 'wallet' && {
        client_secret: 'mock_payment_secret',
        stripe_status: 'succeeded',
        requires_action: false,
      }),
      ...(connectedAccountId && { connected_account_id: connectedAccountId }),
      // G-10 (Connect, mock-first): con tarjeta el comercio es el RESTAURANTE.
      // Forma acordada; el contrato real todavía no expone el campo.
      ...(req.payment_type !== 'wallet' && {
        statement_descriptor: mesa.restaurant.name.toUpperCase().slice(0, 22),
      }),
    },
  };
  writeMockIdempotency(idemKey, { hash: idemHash, response: respuesta });
  return delay(respuesta);
}

/** POST /:code/invitations type in_app: invita a un amigo por payme_id. */
export async function mockInviteFriend(
  code: string,
  paymeId: string,
  idempotencyKey: string,
): Promise<CreateInvitationResponse> {
  if (!validIdempotencyKey(idempotencyKey)) {
    return fail(400, 'validation_error');
  }
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (!mesaPayable(mesa)) return fail(409, 'mesa_not_invitable', { status: mesa.status });
  const invited = state.friends.find((f) => f.payme_id === paymeId);
  if (!invited) {
    return fail(404, 'invited_user_not_found');
  }
  // La autoridad canónica es el uuid resuelto por el backend, no el alias
  // `payme_id` aportado por el cliente.
  const payload = { type: 'in_app', invited_user_id: invited.id };
  const ledgerKey = `invitation:${state.user.id}:${mesa.id}:${idempotencyKey}`;
  const naturalKey = `invitation-natural:${state.user.id}:${mesa.id}:in_app:${invited.id}`;
  const hash = mockPayloadHash(payload, MOCK_PAYLOAD_KEYS.invitation);
  const previous = readMockIdempotency(ledgerKey);
  if (previous) {
    if (previous.hash !== hash) return fail(409, 'idempotency_conflict');
    return delay({ ...invitationReplay(previous), idempotent: true });
  }
  // Igual que invitationAuthority: otra key para el mismo destinatario
  // converge a la única invitación pending natural y queda ligada a ella.
  const natural = readPendingInvitationAuthority(naturalKey);
  if (natural) {
    const response = { ...(natural.response as CreateInvitationResponse), idempotent: true };
    writeMockIdempotency(ledgerKey, { hash, response: natural.response });
    return delay(response);
  }
  const response: CreateInvitationResponse = {
    invitation: {
      id: mockId('f'),
      invitation_type: 'in_app' as const,
      status: 'pending',
      expires_at: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      created_at: new Date().toISOString(),
    },
  };
  writeMockIdempotency(naturalKey, { hash, response });
  writeMockIdempotency(ledgerKey, { hash, response });
  return delay(response);
}

export async function mockCreateInvitation(
  code: string,
  idempotencyKey: string,
): Promise<CreateInvitationResponse> {
  if (!validIdempotencyKey(idempotencyKey)) {
    return fail(400, 'validation_error');
  }
  const mesa = findMesa(code);
  if (!mesa) return fail(404, 'mesa_not_found');
  if (!mesaPayable(mesa)) return fail(409, 'mesa_not_invitable', { status: mesa.status });
  const base = `${window.location.origin}${window.location.pathname}`;
  const payload = { type: 'link' };
  const ledgerKey = `invitation:${state.user.id}:${mesa.id}:${idempotencyKey}`;
  const naturalKey = `invitation-natural:${state.user.id}:${mesa.id}:link`;
  const hash = mockPayloadHash(payload, MOCK_PAYLOAD_KEYS.invitation);
  const previous = readMockIdempotency(ledgerKey);
  if (previous) {
    if (previous.hash !== hash) return fail(409, 'idempotency_conflict');
    return delay({ ...invitationReplay(previous), idempotent: true });
  }
  const natural = readPendingInvitationAuthority(naturalKey);
  if (natural) {
    const response = { ...(natural.response as CreateInvitationResponse), idempotent: true };
    writeMockIdempotency(ledgerKey, { hash, response: natural.response });
    return delay(response);
  }
  const token = `mock-guest-${Date.now().toString(36)}`;
  const response: CreateInvitationResponse = {
    invitation: {
      id: mockId('f'),
      invitation_type: 'link',
      status: 'pending',
      expires_at: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      created_at: new Date().toISOString(),
    },
    // El mismo UUID canónico reconstruye el mismo link en cada replay.
    link: `${base}#/mesa/${code}?t=${token}`,
  };
  // El token nombra SU mesa, como en el backend. Sin esto `accept-link` tendría
  // que aceptar cualquier string y el mock enseñaría que todo link sirve.
  state.linkTokens[token] = code;
  writeMockIdempotency(naturalKey, { hash, response });
  writeMockIdempotency(ledgerKey, { hash, response });
  return delay(response);
}

// ─── Topup (A-3: tres vías) ────────────────────────────────

export async function mockTopupOxxo(amountCents: number, idempotencyKey: string): Promise<unknown> {
  if (!validPositiveCents(amountCents) || amountCents < 5000 || amountCents > 1_000_000) return fail(400, 'validation_error');
  const req = { amount_cents: amountCents };
  // App Backend comparte UNIQUE(user_id,idempotency_key) entre ambos rieles.
  const idemKey = `topup:${idempotencyKey}`;
  const idemHash = mockPayloadHash(req, MOCK_PAYLOAD_KEYS.topup_oxxo);
  const previous = readMockIdempotency(idemKey);
  if (previous) {
    if (previous.hash !== idemHash) return fail(409, 'idempotency_conflict');
    return delay(previous.response);
  }
  const ref = `93${String(Math.floor(Math.random() * 1e10)).padStart(10, '0')}`;
  const id = mockId('f');
  const voucherExpires = new Date(Date.now() + 48 * 60 * 60_000).toISOString();
  const voucherReference = ref.replace(/(\d{4})(?=\d)/g, '$1 ');
  const fresh = {
    topup: {
      id,
      status: 'processing',
      amount_cents: amountCents,
      amount_display: centsToDisplay(amountCents),
      voucher_reference: voucherReference,
      stripe_voucher_url: null,
      voucher_expires_at: voucherExpires,
    },
  };
  writeMockIdempotency(idemKey, {
    hash: idemHash,
    response: {
      idempotent: true,
      topup: {
        ...fresh.topup,
        method: 'oxxo',
      },
    },
  });
  return delay(fresh);
}

export async function mockTopupCard(
  amountCents: number,
  paymentMethodId: string,
  idempotencyKey: string,
): Promise<unknown> {
  if (!validPositiveCents(amountCents) || amountCents < 5000 || amountCents > 1_000_000) return fail(400, 'validation_error');
  const req = { amount_cents: amountCents, payment_method_id: paymentMethodId };
  // Mismo namespace que OXXO: cambiar de riel con la misma key es conflicto.
  const idemKey = `topup:${idempotencyKey}`;
  const idemHash = mockPayloadHash(req, MOCK_PAYLOAD_KEYS.topup_card);
  const previous = readMockIdempotency(idemKey);
  if (previous) {
    if (previous.hash !== idemHash) return fail(409, 'idempotency_conflict');
    return delay(previous.response);
  }
  if (!state.paymentMethods.some((pm) => pm.id === paymentMethodId)) {
    return fail(404, 'payment_method_not_found');
  }
  state.balance_cents += amountCents;
  pushWalletTx('topup_card', amountCents, 'Carga de saldo vía CARD');
  const id = mockId('f');
  const fresh = {
    topup: {
      id,
      status: 'succeeded',
      amount_cents: amountCents,
      amount_display: centsToDisplay(amountCents),
    },
    requires_action: false,
  };
  writeMockIdempotency(idemKey, {
    hash: idemHash,
    response: {
      idempotent: true,
      topup: {
        ...fresh.topup,
        method: 'card',
      },
    },
  });
  return delay(fresh);
}

/**
 * OLA 5C (b): el riel saldo está apagado y esta lectura queda DURMIENTE.
 *
 * Además se elimina un defecto propio, independiente del wallet: la versión
 * anterior **acuñaba y persistía** una CLABE dentro de un `GET`. Una lectura que
 * escribe es un defecto por sí mismo, y no vuelve así aunque el riel se
 * reactive dentro de dos años.
 *
 * Falla cerrada en vez de fabricar: si algo llegara acá con el riel apagado, es
 * un camino que no debería existir, y devolver una CLABE inventada sería
 * enseñar un riel inexistente a quien usa el mock para entender el producto.
 */
export async function mockGetClabe(): Promise<ClabeResponse> {
  return fail(404, 'wallet_rail_disabled');
}

// ─── Transfers ─────────────────────────────────────────────

export async function mockCreateTransfer(
  req: CreateTransferRequest,
): Promise<CreateTransferResponse> {
  if (!validPositiveCents(req.amount_cents)) return fail(400, 'validation_error');
  const idemKey = `transfer:${req.idempotency_key}`;
  const idemHash = mockPayloadHash(req, MOCK_PAYLOAD_KEYS.transfer);
  const previous = readMockIdempotency(idemKey);
  if (previous) {
    if (previous.hash !== idemHash) return fail(409, 'idempotency_conflict');
    return delay(previous.response as CreateTransferResponse);
  }
  // C3/C4: `email` ya no viaja en el shape de amigo. El destinatario por correo
  // sigue siendo válido en el contrato de transferencias, pero el mock no puede
  // resolverlo desde su lista: se busca por payme_id o id.
  const to = state.friends.find(
    (f) => f.payme_id === req.to_payme_id || f.id === req.to_user_id,
  );
  if (!to) return fail(404, 'recipient_not_found');
  const available = availableBalance();
  if (available < req.amount_cents) {
    return fail(402, 'insufficient_funds', { available, required: req.amount_cents });
  }
  state.balance_cents -= req.amount_cents;
  pushWalletTx('transfer_out', -req.amount_cents, req.concept ?? `Transferencia a ${to.first_name}`);
  const now = new Date().toISOString();
  state.transfers.unshift({
    id: mockId('f'),
    amount_cents: req.amount_cents,
    amount_display: centsToDisplay(req.amount_cents),
    concept: req.concept ?? null,
    status: 'completed',
    completed_at: now,
    created_at: now,
    direction: 'sent',
    counterparty_payme_id: to.payme_id,
    counterparty_name: to.full_name,
  });
  const fresh: CreateTransferResponse = {
    transfer: {
      id: state.transfers[0].id,
      amount_cents: req.amount_cents,
      concept: req.concept ?? null,
      completed_at: now,
      amount_display: centsToDisplay(req.amount_cents),
      to: { payme_id: to.payme_id, full_name: to.full_name },
    },
  };
  // Replay exacto del espejo: recipient se acredita por UUID estable.
  const replay: CreateTransferResponse = {
    idempotent: true,
    transfer: {
      id: state.transfers[0].id,
      amount_cents: req.amount_cents,
      concept: req.concept ?? null,
      completed_at: now,
      amount_display: centsToDisplay(req.amount_cents),
      status: 'completed',
      to_user_id: to.id,
    },
  };
  writeMockIdempotency(idemKey, { hash: idemHash, response: replay });
  return delay(fresh);
}

export async function mockListTransfers(): Promise<TransfersResponse> {
  return delay({ transfers: [...state.transfers] });
}

// ─── Payment methods ───────────────────────────────────────

export async function mockPaymentMethods(): Promise<PaymentMethodsResponse> {
  return delay({ payment_methods: [...state.paymentMethods] });
}

export async function mockSetDefaultPaymentMethod(id: string): Promise<void> {
  if (!state.paymentMethods.some((pm) => pm.id === id)) return fail(404, 'payment_method_not_found');
  state.paymentMethods = state.paymentMethods.map((pm) => ({ ...pm, is_default: pm.id === id }));
  return delay(undefined);
}

export async function mockRemovePaymentMethod(id: string): Promise<void> {
  if (!state.paymentMethods.some((pm) => pm.id === id)) return fail(404, 'payment_method_not_found');
  state.paymentMethods = state.paymentMethods.filter((pm) => pm.id !== id);
  return delay(undefined);
}

export async function mockCreateSetupIntent(
  idempotencyKey: string,
): Promise<CreateSetupIntentResponse> {
  if (!validIdempotencyKey(idempotencyKey)) {
    return fail(400, 'validation_error');
  }
  const ledgerKey = `setup-intent:${state.user.id}:${idempotencyKey}`;
  const previous = readMockIdempotency(ledgerKey);
  if (previous) return delay(previous.response as CreateSetupIntentResponse);
  const setupIntentId = `seti_mock_${mockId('f')}`;
  const response: CreateSetupIntentResponse = {
    setup_intent_id: setupIntentId,
    client_secret: `${setupIntentId}_secret_mock`,
  };
  writeMockIdempotency(ledgerKey, { hash: '{}', response });
  return delay(response);
}

/**
 * D4: en el mock no hay Stripe, así que "guardar una tarjeta" fabrica una
 * verosímil con la forma del contrato v2.16 (id uuid + pm_…). La usan el alta
 * de Cuenta (attach) y el save_payment_method de garantía/pago. Idempotente
 * por pm_ (el backend real también deduplica el attach), pero un dupe con
 * set_as_default SÍ actualiza la principal.
 */
export function saveMockCard(stripePaymentMethodId: string, setAsDefault?: boolean): PaymentMethod {
  const existing = state.paymentMethods.find(
    (pm) => pm.stripe_payment_method_id === stripePaymentMethodId,
  );
  if (existing) {
    if (setAsDefault) {
      state.paymentMethods = state.paymentMethods.map((pm) => ({
        ...pm,
        is_default: pm.stripe_payment_method_id === stripePaymentMethodId,
      }));
    }
    return state.paymentMethods.find((pm) => pm.id === existing.id)!;
  }
  if (setAsDefault) {
    state.paymentMethods = state.paymentMethods.map((pm) => ({ ...pm, is_default: false }));
  }
  const banks = ['BBVA', 'Banorte', 'HSBC', 'Citibanamex'];
  const bank = banks[state.paymentMethods.length % banks.length];
  const lastFour = String(Math.floor(1000 + Math.random() * 9000));
  const created: PaymentMethod = {
    id: mockId('b'),
    stripe_payment_method_id: stripePaymentMethodId,
    brand: 'visa',
    bank_name: bank,
    type: 'debit',
    last_four: lastFour,
    exp_month: 11,
    exp_year: 2030,
    is_default: !!setAsDefault || state.paymentMethods.length === 0,
    display: `${bank} · Débito · •••• ${lastFour}`,
  };
  state.paymentMethods.push(created);
  return created;
}

export async function mockAttachPaymentMethod(
  stripePaymentMethodId: string,
  setAsDefault?: boolean,
): Promise<AttachPaymentMethodResponse> {
  const existed = state.paymentMethods.some(
    (pm) => pm.stripe_payment_method_id === stripePaymentMethodId,
  );
  const paymentMethod = saveMockCard(stripePaymentMethodId, setAsDefault);
  return delay({ payment_method: paymentMethod, ...(existed && { idempotent: true }) });
}

// ─── Notifications / invitaciones in-app ───────────────────

export async function mockNotifications(): Promise<NotificationsResponse> {
  // AF-BORRAR-MESAS · lista y campana con el mismo filtro (los avisos de una mesa oculta salen).
  const visibles = state.notifications.filter(avisoVisibleMock);
  const unread = visibles.filter((n) => !n.read_at).length;
  return delay({ notifications: [...avisosDeMesaVencidaMock().filter(avisoVisibleMock), ...visibles], unread_count: unread, limit: 20, offset: 0 });
}

/* Estado efímero exclusivo de la costura e2e: permite que su aviso sintético
   recorra el mismo PATCH individual sin contaminar el seed persistido. */
const avisosDeCosturaLeidos = new Map<string, string>();

/**
 * AF-34 · v2.112.0 · el aviso `mesa_expired`, con la forma del dueño. El mock no
 * lo emite solo (el estado no guarda quién eligió en cada mesa cerrada): la
 * costura `payme.app.mock.avisos.v1 = mesa_vencida` suma dos al principio. Uno
 * apunta a PA-1099, una mesa del seed ya cerrada; el otro no trae código y tiene
 * un `closure_reason` desconocido, para ver que no rompe ni navega.
 */
function avisosDeMesaVencidaMock(): NotificationsResponse['notifications'] {
  const costura = (() => {
    try { return localStorage.getItem('payme.app.mock.avisos.v1'); } catch { return null; }
  })();
  // D219 · la costura `unirse` trae los dos avisos nuevos, con la forma del dueño.
  if (costura === 'unirse') return avisosDeUnirseMock();
  if (costura !== 'mesa_vencida') return [];
  const mesa = findMesa('PA-1099');
  return ([
    {
      id: 'aviso-mesa-vencida-1',
      type: 'mesa_expired',
      title: 'Mesa expirada',
      body: 'La mesa PA-1099 en La Parolaccia se cerró por tiempo. Lo que elegiste quedó como tu consumo.',
      payload: { mesa_code: 'PA-1099', closure_reason: 'time' },
      related_entity_type: 'mesa',
      related_entity_id: mesa?.id ?? null,
      read_at: avisosDeCosturaLeidos.get('aviso-mesa-vencida-1') ?? null,
      created_at: new Date(Date.now() - 20 * 60_000).toISOString(),
    },
    {
      id: 'aviso-mesa-vencida-2',
      type: 'mesa_expired',
      title: 'Mesa expirada',
      body: 'Una mesa en la que elegiste se cerró.',
      payload: { closure_reason: 'algo_nuevo' },
      related_entity_type: 'mesa',
      related_entity_id: null,
      read_at: '2026-09-18T10:00:00.000Z',
      created_at: new Date(Date.now() - 26 * 3_600_000).toISOString(),
    },
  ] satisfies NotificationsResponse['notifications']).filter((notification) => !avisosDeCosturaBorrados.has(notification.id));
}

/**
 * D219 · `join_request_received` (al titular) y `join_request_accepted` (a quien
 * pidió), con título, cuerpo y payload del dueño (`services/joinRequests.js`).
 * Uno con @ y otro sin @, y la aceptación apunta a PA-4520.
 */
function avisosDeUnirseMock(): NotificationsResponse['notifications'] {
  return ([
    {
      id: 'aviso-unirse-1',
      type: 'join_request_received',
      title: 'Quieren unirse a tu mesa',
      body: 'Ana López (@ana.lopez) quiere unirse a tu mesa PA-2847',
      payload: { mesa_code: 'PA-2847', join_request_id: 'b2000000-0000-4000-8000-000000000001' },
      related_entity_type: 'join_request',
      related_entity_id: 'b2000000-0000-4000-8000-000000000001',
      read_at: avisosDeCosturaLeidos.get('aviso-unirse-1') ?? null,
      created_at: new Date(Date.now() - 2 * 60_000).toISOString(),
    },
    {
      id: 'aviso-unirse-2',
      type: 'join_request_received',
      title: 'Quieren unirse a tu mesa',
      body: 'Sofía Torres quiere unirse a tu mesa PA-2847',
      payload: { mesa_code: 'PA-2847', join_request_id: 'b2000000-0000-4000-8000-000000000003' },
      related_entity_type: 'join_request',
      related_entity_id: 'b2000000-0000-4000-8000-000000000003',
      read_at: avisosDeCosturaLeidos.get('aviso-unirse-2') ?? null,
      created_at: new Date(Date.now() - 3 * 60_000).toISOString(),
    },
    {
      id: 'aviso-unirse-3',
      type: 'join_request_accepted',
      title: 'Te aceptaron en la mesa',
      body: 'Ya estás en la mesa PA-4520',
      payload: { mesa_code: 'PA-4520' },
      related_entity_type: 'join_request',
      related_entity_id: 'a1000000-0000-4000-8000-000000000099',
      read_at: avisosDeCosturaLeidos.get('aviso-unirse-3') ?? null,
      created_at: new Date(Date.now() - 4 * 60_000).toISOString(),
    },
  ] satisfies NotificationsResponse['notifications']).filter((notification) => !avisosDeCosturaBorrados.has(notification.id));
}

export async function mockUnreadCount(): Promise<{ unread_count: number }> {
  return delay({ unread_count: state.notifications.filter(avisoVisibleMock).filter((n) => !n.read_at).length });
}

/** PATCH /notifications/:id/read: una fila propia, sólo si seguía sin leer. */
export async function mockMarkNotificationRead(id: string): Promise<void> {
  const index = state.notifications.findIndex((notification) => (
    notification.id === id && avisoPropioMock(notification) && notification.read_at === null
  ));
  if (index >= 0) {
    const notification = state.notifications[index];
    state.notifications[index] = { ...notification, read_at: new Date().toISOString() };
    persist();
  } else {
    const synthetic = avisosDeMesaVencidaMock().find((notification) => (
      notification.id === id && notification.read_at === null
    ));
    if (!synthetic) return fail(404, 'notification_not_found_or_already_read');
    avisosDeCosturaLeidos.set(id, new Date().toISOString());
  }
  return delay(undefined);
}

export async function mockMarkAllNotificationsRead(): Promise<void> {
  const now = new Date().toISOString();
  state.notifications = state.notifications.map((n) => avisoPropioMock(n) ? { ...n, read_at: n.read_at ?? now } : n);
  persist();
  return delay(undefined);
}

/* E174-2 · los avisos sintéticos de la costura también se pueden borrar, sin
   tocar el seed persistido. */
const avisosDeCosturaBorrados = new Set<string>();

/** DELETE /notifications/:id (dueño v2.148.0): sólo una fila propia; si no, 404. */
export async function mockDeleteNotification(id: string): Promise<void> {
  const index = state.notifications.findIndex((notification) => notification.id === id && avisoPropioMock(notification));
  if (index >= 0) {
    state.notifications = state.notifications.filter((_, i) => i !== index);
    if (state.destinatarioDeAviso) delete state.destinatarioDeAviso[id];
    persist();
  } else if (avisosDeMesaVencidaMock().some((notification) => notification.id === id)) {
    avisosDeCosturaBorrados.add(id);
  } else {
    return fail(404, 'notification_not_found');
  }
  return delay(undefined);
}

/** DELETE /notifications (dueño v2.148.0): todas las propias, `{ deleted_count }`. */
export async function mockDeleteAllNotifications(): Promise<Record<string, unknown>> {
  const sinteticos = avisosDeMesaVencidaMock();
  const propias = state.notifications.filter(avisoPropioMock);
  const count = propias.length + sinteticos.length;
  for (const notification of sinteticos) avisosDeCosturaBorrados.add(notification.id);
  state.notifications = state.notifications.filter((n) => !avisoPropioMock(n));
  if (state.destinatarioDeAviso) {
    for (const n of propias) delete state.destinatarioDeAviso[n.id];
  }
  persist();
  return delay({ deleted_count: count });
}

/**
 * GET /invitations/:id/inviter-avatar (dueño v2.149.0). Decide como la de la
 * notificación: invitación pendiente PROPIA y quien invita con foto visible; si
 * no, el mismo 404.
 */
export async function mockInvitationInviterAvatar(
  invitationId: string,
  expectedSession: StoredSession,
): Promise<PrivateAvatarBlob> {
  requireCurrentMockSession(expectedSession);
  const invitacion = state.pendingInvitations.find((candidata) => candidata.id === invitationId);
  if (!invitacion || !MOCK_FRIENDS_WITH_VISIBLE_AVATAR.has(invitacion.inviter_payme_id)) {
    throw new MockApiError(404, 'avatar_not_found');
  }
  const bytes = Uint8Array.from(atob(MOCK_JPEG_BASE64), (char) => char.charCodeAt(0));
  return delay({ blob: new Blob([bytes], { type: 'image/jpeg' }) });
}

/**
 * GET /notifications/:id/inviter-avatar (dueño v2.148.0). La ruta decide por
 * sí misma —la pista del payload no autoriza—: foto sólo si la notificación es
 * propia, es `invitation_received` y quien invita está entre los del mock con
 * foto visible. Cualquier otra cosa, el mismo 404.
 */
export async function mockInviterAvatar(
  notificationId: string,
  expectedSession: StoredSession,
): Promise<PrivateAvatarBlob> {
  requireCurrentMockSession(expectedSession);
  const notification = state.notifications.find((candidate) => candidate.id === notificationId && avisoPropioMock(candidate));
  const inviter = notification?.type === 'invitation_received' ? notification.payload?.inviter_payme_id : null;
  if (typeof inviter !== 'string' || !MOCK_FRIENDS_WITH_VISIBLE_AVATAR.has(inviter)) {
    throw new MockApiError(404, 'avatar_not_found');
  }
  const bytes = Uint8Array.from(atob(MOCK_JPEG_BASE64), (char) => char.charCodeAt(0));
  return delay({ blob: new Blob([bytes], { type: 'image/jpeg' }) });
}

/**
 * Espejo de `utils/stateMachine.js · mesaViva()` (v2.45.0): UNA mesa está
 * viva cuando todavía se puede estar en ella. `fully_paid` está viva A
 * PROPÓSITO (decisión B ratificada 2026-08-06: pagada entera pero no cerrada
 * admite gente). Es EL MISMO predicado para las tres puertas — las dos de
 * entrar y el marcador del listado —, igual que en el emisor: una segunda
 * expresión de la regla se desincroniza sola.
 *
 * ⚠️ NO confundir con el filtro de `/mesas/open` (open|partially_paid): son
 * dos conjuntos distintos por contrato — una fully_paid admite gente pero no
 * se lista como "abierta".
 */
function mesaViva(status: MockMesa['status']): boolean {
  return status === 'open' || status === 'partially_paid' || status === 'fully_paid';
}

export async function mockPendingInvitations(): Promise<PendingInvitationsResponse> {
  // Espejo del WHERE del emisor (`routes/invitations.js`): pendiente Y NO
  // VENCIDA. Y desde v2.45.0 el listado MARCA, no filtra: la invitación de
  // mesa muerta sigue viniendo —desaparecerla parecería un bug— con
  // `mesa_joinable: false` computado en vivo con el MISMO `mesaViva()` de las
  // puertas, y el `mesa_status` actual para el copy.
  const ahora = new Date().toISOString();
  state.mesas.forEach(settleIfExpired);
  return delay({
    // AF-INVITACION-INICIO · el ORDEN del emisor: `ORDER BY i.created_at DESC`
    // (`routes/invitations.js`). Inicio muestra la primera que admite entrar
    // como «la más nueva»; sin este orden, el mock mostraría otra.
    invitations: [...state.pendingInvitations]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .filter((i) => i.expires_at > ahora)
      .map((i) => {
        const mesa = findMesa(i.mesa_code);
        const status = mesa ? mesa.status : i.mesa_status;
        // AF-18 · G-31 · v2.93.0: la categoría del restaurante de la mesa.
        const categoria = camposAditivosMock() && mesa ? { restaurant_category: mesa.restaurant.category } : {};
        // E174-3B · v2.149.0: con el mismo predicado que su ruta de foto. Con la
        // costura de un dueño anterior a los campos aditivos, tampoco viene.
        const pista = camposAditivosMock()
          ? { has_inviter_avatar: MOCK_FRIENDS_WITH_VISIBLE_AVATAR.has(i.inviter_payme_id) }
          : {};
        return { ...i, ...categoria, ...pista, mesa_status: status, mesa_joinable: mesaViva(status) };
      }),
  });
}

/**
 * `POST /invitations/accept-link` — CIERRE DEL PAGO SIN CUENTA (v2.32.0).
 *
 * Replica las propiedades del emisor que importan, no su implementación:
 *
 *  - **Ciego a propósito.** Token inexistente, de otra mesa que ya no está, o
 *    basura: todos el MISMO 403 `invitation_link_not_valid`. El emisor no
 *    distingue inválido de vencido de cancelado de supersedido porque hacerlo
 *    le diría a un desconocido si una mesa existe. Un mock que devolviera
 *    404 para "no existe" y 403 para "vencido" **enseñaría el oráculo que el
 *    contrato eliminó** — que es la lección 18 de este ciclo, ya pagada.
 *  - **Idempotente.** Canjear dos veces deja una sola inscripción.
 *  - **No consume el link.** Es MULTIUSO: canjearlo no lo invalida para el
 *    resto de la mesa.
 *  - **Requiere sesión.** Sin ella el adaptador real da 401 y acá también.
 */
export async function mockAcceptInvitationLink(
  token: string,
): Promise<AcceptInvitationLinkResponse> {
  if (typeof token !== 'string' || token.length < 8 || token.length > 200) {
    return fail(400, 'invitation_token_required');
  }
  if (!loadSession()) return fail(401, 'auth_required');
  const code = state.linkTokens[token];
  const mesa = code ? findMesa(code) : null;
  // Un solo 403 para los cuatro motivos. No agregar ramas que los separen.
  if (!code || !mesa) return fail(403, 'invitation_link_not_valid');
  // Gate de admisión (v2.45.0 · decisión C): el MISMO `mesaViva()` que la
  // puerta in-app, DESPUÉS del 403 opaco — el 410 revela el estado de la mesa
  // sólo a quien ya probó tener un token válido.
  settleIfExpired(mesa);
  if (!mesaViva(mesa.status)) {
    return fail(410, 'mesa_not_joinable', { mesa_status: mesa.status });
  }
  // La inscripción es por usuario y el link NO se marca consumido.
  if (!state.joinedMesaCodes.includes(code)) state.joinedMesaCodes.push(code);
  return delay({ joined: true as const, mesa_code: code });
}

/**
 * AF-5 · D629 · D676 · `POST /api/invitations/link-preview` del mock, con la forma del contrato
 * (`contract/invitacion-preview-v1.json`). No mira la sesión, no canjea ni inscribe.
 * - La misma validación de forma que `accept-link` (400).
 * - Sin el seam, el dueño de antes: `requireAuth` cubre `/api/invitations`, así que contesta 401 (el front no llega
 *   acá: sin la capacidad no pide).
 * - Un token que no es de una mesa del mock, o de una mesa que ya no está viva: el MISMO 403 (sin 410).
 * - Si no: el nombre de pila de la cuenta del mock (la que abrió las mesas del mock) y el restaurante de la mesa; con
 *   `sin_nombre`, el nombre en `null` (D676).
 */
export async function mockVistaPreviaDelLink(
  token: string,
): Promise<{ inviter_first_name: string | null; restaurant_name: string }> {
  if (typeof token !== 'string' || token.length < 8 || token.length > 200) {
    return fail(400, 'invitation_token_required');
  }
  if (capacidadVistaPreviaMock() === undefined) return fail(401, 'auth_required');
  const code = state.linkTokens[token];
  const mesa = code ? findMesa(code) : null;
  if (!code || !mesa) return fail(403, 'invitation_link_not_valid');
  settleIfExpired(mesa);
  if (!mesaViva(mesa.status)) return fail(403, 'invitation_link_not_valid');
  return delay({
    inviter_first_name: vistaPreviaMockSinNombre() ? null : state.user.first_name,
    restaurant_name: mesa.restaurant.name,
  });
}

export async function mockAcceptInvitation(id: string): Promise<{ accepted: boolean }> {
  const inv = state.pendingInvitations.find((i) => i.id === id);
  if (!inv) return fail(404, 'invitation_not_found');
  // El emisor valida el vencimiento AL ACEPTAR y contesta 410 marcándola
  // 'expired' (`routes/invitations.js:69-74`). El mock aceptaba incondicional:
  // "Te sumaste ✓" a una invitación muerta.
  if (inv.expires_at <= new Date().toISOString()) {
    state.pendingInvitations = state.pendingInvitations.filter((i) => i.id !== id);
    return fail(410, 'invitation_expired');
  }
  // Gate de admisión (v2.45.0): la invitación está viva; ahora la MESA tiene
  // que estarlo. Mismo orden que el emisor (vencimiento primero, mesa
  // después) y mismo detalle: la invitación QUEDA pendiente — la mesa no
  // revive, y consumirla acá sería inventar semántica.
  {
    const mesaInv = findMesa(inv.mesa_code);
    if (mesaInv) settleIfExpired(mesaInv);
    const st = mesaInv ? mesaInv.status : inv.mesa_status;
    if (!mesaViva(st)) {
      return fail(410, 'mesa_not_joinable', { mesa_status: st });
    }
  }
  state.pendingInvitations = state.pendingInvitations.filter((i) => i.id !== id);
  // El emisor INSERTA en mesa_participants al aceptar (routes/invitations.js:102)
  // y `joinedMesaCodes` es su espejo acá. Sin esta línea, aceptar era un no-op
  // de participación: la mesa aceptada JAMÁS aparecía en /mesas/open — el
  // síntoma de G-28, reproducido por el mock en el riel de invitaciones in-app.
  if (!state.joinedMesaCodes.includes(inv.mesa_code)) {
    state.joinedMesaCodes.push(inv.mesa_code);
  }
  state.notifications = state.notifications.map((n) =>
    n.type === 'invitation_received' ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n,
  );
  return delay({ accepted: true });
}

// ─── Stats (GET /account/stats y sus pantallas) ────────────

/**
 * 🔴 **AF-31 · un solo modelo para 2a, 2b, 2c y 2f.** El mock arma UNA lista de
 * visitas de los últimos seis meses (cada una con su cocina, su restaurante,
 * su fecha y sus platos) y de ahí salen `consumption_month`,
 * `/stats/restaurants`, `/stats/dishes` y `/stats/evolution`. Así las sumas
 * coinciden por construcción, como exige el dueño (`consumption_month` =
 * restaurantes = último mes de la evolución, en el mismo período), y no por
 * números copiados a mano en cuatro lugares.
 *
 * El mes en curso sale de `categoriasDelMesMock` y de sus costuras, igual que
 * antes: los e2e de AF-26 y AF-29 ven los mismos números. Los cinco meses
 * anteriores son fijos, con uno vacío a propósito para 2f. Los meses del mock
 * son UTC (el dueño corta a la medianoche de México; acá no hace falta).
 *
 * La base sigue al dinero del mock como el dueño sigue a `dineroHabilitado()`:
 * con los pagos apagados es `consumption` («consumo»); con pagos, `payments`
 * («gasto»), y ahí cada visita incluye una propina del 10 % que los platos no.
 *
 * Costuras:
 * - `payme.app.mock.stats.v1`: `una`, `cuatro`, `siete` (DOS cocinas que el
 *   contrato de hoy no manda, para ver el agrupado del anillo), `vacio` (el mes
 *   en curso sin nada), `ausente` (sin `consumption_month`, backend anterior a
 *   v2.102.0) y `raro` (las categorías no suman el total);
 * - `payme.app.mock.periodo.v1 = antiguo`: backend anterior a v2.106.0, que
 *   ignora `?period=` y no devuelve `period`;
 * - `payme.app.mock.restaurantes.v1`, `.platos.v1` y `.evolucion.v1`:
 *   `antiguo` (404), `error` (500) y `grande` (413).
 */
function costuraDeStats(): string | null {
  return leerCostura('payme.app.mock.stats.v1');
}

function leerCostura(clave: string): string | null {
  try { return localStorage.getItem(clave); } catch { return null; }
}

function baseDelMock(): 'payments' | 'consumption' {
  return (modoMonetarioMock() as { payments_enabled?: unknown })?.payments_enabled === true
    ? 'payments'
    : 'consumption';
}

/** Las cocinas del mes del mock, según la costura. Una sola fuente para 2a y 2b. */
function categoriasDelMesMock(costura: string | null): Array<{ category: string; amount_cents: number; visits: number }> {
  return costura === 'vacio' ? []
      : costura === 'una' ? [{ category: 'italian', amount_cents: 118000, visits: 3 }]
        : costura === 'cuatro' ? [
          { category: 'italian', amount_cents: 31000, visits: 3 },
          { category: 'japanese', amount_cents: 24550, visits: 2 },
          { category: 'cafe', amount_cents: 12800, visits: 4 },
          { category: 'mexican', amount_cents: 8650, visits: 1 },
        ]
          : costura === 'siete' ? [
            { category: 'italian', amount_cents: 31000, visits: 3 },
            { category: 'japanese', amount_cents: 24550, visits: 2 },
            { category: 'cafe', amount_cents: 12800, visits: 4 },
            { category: 'mexican', amount_cents: 8650, visits: 1 },
            { category: 'vegan', amount_cents: 6200, visits: 1 },
            { category: 'grill', amount_cents: 4400, visits: 1 },
            { category: 'other', amount_cents: 2100, visits: 1 },
          ]
            : [
              { category: 'italian', amount_cents: 118000, visits: 3 },
              { category: 'japanese', amount_cents: 83500, visits: 2 },
              { category: 'cafe', amount_cents: 15000, visits: 1 },
            ];
}

/** Los cinco meses anteriores al actual, del más viejo (0) al más nuevo (4). */
const MESES_PREVIOS_MOCK: ReadonlyArray<ReadonlyArray<{ category: string; amount_cents: number; visits: number }>> = [
  [{ category: 'mexican', amount_cents: 25000, visits: 1 }, { category: 'other', amount_cents: 5000, visits: 1 }],
  [{ category: 'italian', amount_cents: 45000, visits: 1 }],
  [],
  [{ category: 'japanese', amount_cents: 60000, visits: 1 }, { category: 'cafe', amount_cents: 8000, visits: 1 }],
  [
    { category: 'italian', amount_cents: 90000, visits: 2 },
    { category: 'mexican', amount_cents: 30000, visits: 1 },
    { category: 'cafe', amount_cents: 12000, visits: 2 },
  ],
];

const RESTAURANTE_POR_COCINA: Record<string, { name: string; platos: readonly string[] }> = {
  italian: { name: 'La Parolaccia', platos: ['Tagliatelle Bolognese', 'Tiramisú', 'Vino tinto (copa)'] },
  japanese: { name: 'Hanzo Sushi', platos: ['Ramen tonkotsu', 'Gyozas de cerdo'] },
  cafe: { name: 'Café Nube', platos: ['Flat white', 'Croissant'] },
  mexican: { name: 'Fonda Chapultepec', platos: ['Tacos al pastor', 'Agua de jamaica'] },
  vegan: { name: 'Verde Raíz', platos: ['Bowl de quinoa'] },
  grill: { name: 'Parrilla Norte', platos: ['Arrachera'] },
  other: { name: 'Bar Central', platos: ['Botana'] },
};

/** Parte `total` en `n` montos enteros: los primeros llevan el piso, el último el resto. */
function repartir(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - base * (n - 1) : base));
}

interface VisitaMock {
  readonly mes: number;
  readonly category: string;
  readonly restaurantId: string;
  readonly restaurant: string;
  readonly code: string;
  readonly created_at: string;
  readonly amount_cents: number;
  readonly items: ReadonlyArray<{ name: string; fraction_bps: number; amount_cents: number }>;
  /** D260 · el viaje, si la visita es un ticket de viaje (`code` es el id del ticket). */
  readonly viajeId?: string;
}

/**
 * D260 · App Backend 2.176.0: los tickets de viaje suman a las estadísticas, con lo que consumió cada uno. Con Viajes
 * encendido, «Mariscos El Faro» de Cancún 2026 es una visita de este mes en el modelo único (así las sumas de 2a, 2b y
 * 2c coinciden): lo que la semilla me asigna (Aguachile, ½ Guacamole y ¼ de las Margaritas, $530). Un restaurante
 * propio, «otra cocina», como el dueño cuando el nombre no coincide con el de una mesa.
 */
const VISITA_DE_VIAJE_MOCK = {
  viajeId: 'd1000000-0000-4000-8000-000000000001',
  code: 'd2000000-0000-4000-8000-000000000105',
  restaurantId: 'viaje:3b8f0c51d2a94e67',
  restaurant: 'Mariscos El Faro',
  category: 'other',
  items: [
    { name: 'Aguachile', fraction_bps: 10000, amount_cents: 31000 },
    { name: 'Guacamole', fraction_bps: 5000, amount_cents: 8000 },
    { name: 'Margarita', fraction_bps: 2500, amount_cents: 14000 },
  ],
} as const;

/**
 * Inicio del mes `mes` del modelo (5 = el actual, 0 = hace cinco) como lo publica
 * el dueño: la medianoche del día 1 en hora de México, que son las 06:00Z (México
 * no tiene horario de verano desde 2022). AF-36: hasta acá era las 00:00Z, que en
 * México es el mes ANTERIOR a las 18:00 — leído en hora de México, el mock habría
 * rotulado «Agosto» un período de septiembre.
 */
const MEXICO_UTC_OFFSET_MS = 6 * 3_600_000;
function inicioDeMes(mes: number, ahora: Date): Date {
  const mx = new Date(ahora.getTime() - MEXICO_UTC_OFFSET_MS);
  return new Date(Date.UTC(mx.getUTCFullYear(), mx.getUTCMonth() - (5 - mes), 1) + MEXICO_UTC_OFFSET_MS);
}

function idDeRestaurante(category: string): string {
  const orden = ['italian', 'japanese', 'cafe', 'mexican', 'vegan', 'grill', 'other'];
  const n = orden.indexOf(category) + 1 || 99;
  return `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

function visitasDelModelo(): VisitaMock[] {
  const ahora = new Date();
  const basis = baseDelMock();
  const visitas: VisitaMock[] = [];
  let dia = 0;
  /**
   * Las visitas del mes en curso van una hora atrás cada una desde ahora. En las primeras horas del día 1 no entran:
   * hasta 0.275.0 las que no entraban se pegaban al inicio del mes con un minuto de diferencia y en el orden contrario,
   * y la más nueva dejaba de ser la primera (los specs de «Tus restaurantes» salían rojos esas horas de cada mes). Ahora
   * el paso se achica para que todas entren en lo que va del mes, en el mismo orden; con tiempo de sobra, es una hora.
   */
  const delMes = categoriasDelMesMock(costuraDeStats()).reduce((s, c) => s + c.visits, 0);
  const transcurrido = Math.max(0, ahora.getTime() - inicioDeMes(5, ahora).getTime());
  const paso = Math.max(1, Math.min(3_600_000, Math.floor(transcurrido / (delMes + 1))));
  for (let mes = 0; mes <= 5; mes += 1) {
    const inicio = inicioDeMes(mes, ahora);
    const categorias = mes === 5 ? categoriasDelMesMock(costuraDeStats()) : MESES_PREVIOS_MOCK[mes];
    categorias.forEach((c, idx) => {
      const r = RESTAURANTE_POR_COCINA[c.category] ?? { name: `Restaurante ${idx + 1}`, platos: ['Plato'] };
      repartir(c.amount_cents, c.visits).forEach((monto, v) => {
        let creada: Date;
        if (mes === 5) {
          // Un paso atrás por visita desde ahora, sin salir del mes (ver `paso`).
          dia += 1;
          creada = new Date(Math.max(inicio.getTime(), ahora.getTime() - dia * paso));
        } else {
          creada = new Date(inicio.getTime() + ((4 + v * 3 + idx) * 24 + 20) * 3_600_000);
        }
        const propina = basis === 'payments' ? Math.floor(monto / 11) : 0;
        const items = repartir(monto - propina, r.platos.length).map((a, k) => ({
          name: r.platos[k],
          // El segundo plato de la primera visita va a medias: muestra la fracción.
          fraction_bps: v === 0 && k === 1 ? 5000 : 10000,
          amount_cents: a,
        }));
        visitas.push({
          mes,
          category: c.category,
          restaurantId: idDeRestaurante(c.category),
          restaurant: r.name,
          code: `PA-${7000 + mes * 100 + idx * 10 + v}`,
          created_at: creada.toISOString(),
          amount_cents: monto,
          items,
        });
      });
    });
  }
  if (viajesMockEncendido()) {
    const inicio = inicioDeMes(5, ahora);
    const { items, ...visita } = VISITA_DE_VIAJE_MOCK;
    /**
     * AF-7 · I2 · hace un día y medio (36 pasos de una hora), sin salir del mes. Hasta 0.275.0 era
     * `max(inicio + 1 min, ahora − 36 h)`: en el primer minuto del mes quedaba en el futuro y en las primeras 36 h se
     * pegaba al borde, empatada o por delante de las visitas del modelo. Ahora el paso se achica como en `paso` de
     * arriba, para que los 36 pasos entren en lo que va del mes: queda la más vieja del mes y se mueve con el reloj;
     * pasadas 37 h, es la de siempre.
     */
    const transcurridoViaje = Math.max(0, ahora.getTime() - inicio.getTime());
    const pasoViaje = Math.max(1, Math.min(3_600_000, Math.floor(transcurridoViaje / 37)));
    visitas.push({
      ...visita,
      mes: 5,
      created_at: new Date(Math.max(inicio.getTime(), ahora.getTime() - 36 * pasoViaje)).toISOString(),
      amount_cents: items.reduce((s, i) => s + i.amount_cents, 0),
      items: items.map((i) => ({ ...i })),
    });
  }
  return visitas;
}

/** Papel dibujado a partir de la misma visita ficticia que se ve en Estadísticas. */
export function papelDeEstadisticasMock() {
  const visita = visitasDelModelo().find(v => v.code === MESA_CON_FOTO_EN_ESTADISTICAS);
  if (!visita) return null;
  return {
    lugar: visita.restaurant.toUpperCase(),
    renglones: visita.items.map(it => ({
      nombre: it.name.toUpperCase(),
      // El modelo sólo siembra líneas enteras o mitades. El papel muestra el importe de la línea completa.
      cents: it.fraction_bps === 5000 ? it.amount_cents * 2 : it.amount_cents,
    })),
  };
}

type ClavePeriodoMock = 'this_month' | 'last_month' | 'last_3_months' | 'this_year';
const PERIODOS_MOCK: readonly string[] = ['this_month', 'last_month', 'last_3_months', 'this_year'];

/** Los meses del modelo que entran en el período, y su `period` como lo publica el dueño. */
function periodoDelMock(clave: ClavePeriodoMock): { meses: number[]; period: { key: string; start: string; end: string | null } } {
  const ahora = new Date();
  const actual = inicioDeMes(5, ahora);
  if (clave === 'last_month') {
    return { meses: [4], period: { key: clave, start: inicioDeMes(4, ahora).toISOString(), end: actual.toISOString() } };
  }
  if (clave === 'last_3_months') {
    return { meses: [3, 4, 5], period: { key: clave, start: inicioDeMes(3, ahora).toISOString(), end: null } };
  }
  if (clave === 'this_year') {
    const anio = new Date(ahora.getTime() - MEXICO_UTC_OFFSET_MS).getUTCFullYear();
    const meses = [0, 1, 2, 3, 4, 5].filter((m) => inicioDeMes(m, ahora).getUTCFullYear() === anio);
    return { meses, period: { key: clave, start: new Date(Date.UTC(anio, 0, 1) + MEXICO_UTC_OFFSET_MS).toISOString(), end: null } };
  }
  return { meses: [5], period: { key: 'this_month', start: actual.toISOString(), end: null } };
}

/**
 * Resuelve `?period=` como el dueño: sin parámetro, `this_month`; un valor fuera
 * de la lista, 400. Con la costura `antiguo` se ignora y no se publica `period`.
 */
function resolverPeriodo(pedido: string | undefined): { clave: ClavePeriodoMock; publicar: boolean } | 'invalido' {
  if (leerCostura('payme.app.mock.periodo.v1') === 'antiguo') return { clave: 'this_month', publicar: false };
  if (pedido === undefined) return { clave: 'this_month', publicar: true };
  if (!PERIODOS_MOCK.includes(pedido)) return 'invalido';
  return { clave: pedido as ClavePeriodoMock, publicar: true };
}

/** La regla de orden del dueño: monto desc, empate por nombre, `other` al final. */
function ordenarCategoriasMock<T extends { category: string; amount_cents: number }>(lista: T[]): T[] {
  return lista
    .filter((c) => c.amount_cents > 0)
    .sort((a, b) => {
      if ((a.category === 'other') !== (b.category === 'other')) return a.category === 'other' ? 1 : -1;
      return b.amount_cents - a.amount_cents || a.category.localeCompare(b.category);
    });
}

function categoriasDeVisitas(visitas: readonly VisitaMock[]): Array<{ category: string; amount_cents: number; visits: number }> {
  const m = new Map<string, { category: string; amount_cents: number; visits: number }>();
  for (const v of visitas) {
    const acc = m.get(v.category) ?? { category: v.category, amount_cents: 0, visits: 0 };
    acc.amount_cents += v.amount_cents;
    acc.visits += 1;
    m.set(v.category, acc);
  }
  return ordenarCategoriasMock([...m.values()]);
}

function consumoDelPeriodoMock(visitas: readonly VisitaMock[]): Record<string, unknown> | undefined {
  const costura = costuraDeStats();
  if (costura === 'ausente') return undefined;
  const categorias = categoriasDeVisitas(visitas);
  const total = categorias.reduce((a, c) => a + c.amount_cents, 0);
  const cantidad = visitas.length;
  return {
    basis: baseDelMock(),
    total_cents: costura === 'raro' ? total + 1 : total,
    visits: cantidad,
    avg_per_visit_cents: cantidad > 0 ? Math.floor(total / cantidad) : 0,
    categories: categorias,
  };
}

export async function mockStats(period?: string): Promise<StatsResponse> {
  const resuelto = resolverPeriodo(period);
  if (resuelto === 'invalido') return fail(400, 'validation_error');
  const { meses, period: periodo } = periodoDelMock(resuelto.clave);
  const consumo = consumoDelPeriodoMock(visitasDelModelo().filter((v) => meses.includes(v.mes)));
  const extra = {
    ...(consumo !== undefined && { consumption_month: consumo }),
    ...(resuelto.publicar && { period: periodo }),
  };
  // `vacio` vacía el mes ENTERO, como hoy con los pagos apagados y sin mesas:
  // si sólo vaciara `consumption_month`, la pantalla de siempre mostraría los
  // pagos del mock y el vacío real no se vería nunca.
  if (costuraDeStats() === 'vacio') {
    return delay({
      month: { spent_cents: 0, spent_display: centsToDisplay(0), visits: 0, avg_per_visit_cents: 0, avg_per_visit_display: centsToDisplay(0) },
      top_restaurants: [],
      top_dish: null,
      favorite_category: null,
      ...extra,
    });
  }
  const spent = 216500;
  const visits = 6;
  const avg = Math.floor(spent / visits);
  return delay({
    month: {
      spent_cents: spent,
      spent_display: centsToDisplay(spent),
      visits,
      avg_per_visit_cents: avg,
      avg_per_visit_display: centsToDisplay(avg),
    },
    top_restaurants: [
      { name: 'La Parolaccia', visits: 3 },
      { name: 'Hanzo Sushi', visits: 2 },
      { name: 'Café Nube', visits: 1 },
    ],
    top_dish: { name: 'Tagliatelle Bolognese', times: 3 },
    favorite_category: 'italian',
    ...extra,
  });
}

/** Las costuras de 404/500/413 de las tres rutas nuevas. */
function fallaDeRuta(clave: string, error413: string): Promise<never> | null {
  const c = leerCostura(clave);
  if (c === 'antiguo') return fail(404, 'not_found');
  if (c === 'error') return fail(500, 'internal_error');
  if (c === 'grande') return fail(413, error413);
  return null;
}

/** AF-29 · `GET /account/stats/restaurants` (v2.104.0), con `?period=` desde v2.106.0. */
/** D260 · `statsVersion: 2` (`stats_version=2`) suma `viaje_id` a cada visita: el viaje, o `null` en una mesa. */
export async function mockStatsRestaurants(period?: string, { statsVersion = 1, foto = false }: {
  readonly statsVersion?: 1 | 2; readonly foto?: NegociacionDeFoto;
} = {}): Promise<unknown> {
  const falla = fallaDeRuta('payme.app.mock.restaurantes.v1', 'stats_month_too_large');
  if (falla) return falla;
  const resuelto = resolverPeriodo(period);
  if (resuelto === 'invalido') return fail(400, 'validation_error');
  const { meses, period: periodo } = periodoDelMock(resuelto.clave);
  const visitas = visitasDelModelo().filter((v) => meses.includes(v.mes));
  const conFoto = foto && fotoDelTicketMockEncendida();
  const viajes = conFoto && visitas.some(v => v.viajeId) ? await import('./viajes') : null;
  function fotoDeVisita(v: VisitaMock) {
    if (v.viajeId) {
      return viajes?.ticketDeViajeTieneFotoMock(v.viajeId, v.code)
        ? { thumb: true, full: true, ...(foto === 2 && { pages: 1 }) }
        : null;
    }
    const estado = foto === 2 ? fotoDeMesaMockV2(v.code) : fotoDeMesaMock(v.code);
    return estado.thumb ? estado : null;
  }
  const porRestaurante = new Map<string, VisitaMock[]>();
  for (const v of visitas) porRestaurante.set(v.restaurantId, [...(porRestaurante.get(v.restaurantId) ?? []), v]);
  const restaurants = [...porRestaurante.values()]
    .map((vs) => {
      // Visitas de la más nueva a la más vieja, como el dueño.
      const ordenadas = [...vs].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      return {
        id: vs[0].restaurantId,
        name: vs[0].restaurant,
        category: vs[0].category,
        amount_cents: vs.reduce((a, v) => a + v.amount_cents, 0),
        visits_count: vs.length,
        visits: ordenadas.map((v) => ({
          code: v.code,
          created_at: v.created_at,
          division_mode: 'consumo',
          amount_cents: v.amount_cents,
          items: v.items.map((it) => ({ ...it })),
          ...(statsVersion === 2 && { viaje_id: v.viajeId ?? null }),
          ...(conFoto && { ticket_image: fotoDeVisita(v) }),
        })),
      };
    })
    // Restaurantes por monto de mayor a menor, empate por nombre.
    .sort((a, b) => b.amount_cents - a.amount_cents || a.name.localeCompare(b.name));
  return delay({
    basis: baseDelMock(),
    month_start: periodo.start,
    total_cents: restaurants.reduce((a, r) => a + r.amount_cents, 0),
    restaurants,
    ...(resuelto.publicar && { period: periodo }),
  });
}

/** El nombre normalizado del dueño: NFC, minúsculas, espacios colapsados; los acentos se conservan. */
function normalizarPlatoMock(nombre: string): string {
  return nombre.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
}

/** AF-31 · `GET /account/stats/dishes` (v2.107.0). */
export async function mockStatsDishes(period?: string): Promise<unknown> {
  const falla = fallaDeRuta('payme.app.mock.platos.v1', 'stats_range_too_large');
  if (falla) return falla;
  const resuelto = resolverPeriodo(period);
  if (resuelto === 'invalido') return fail(400, 'validation_error');
  const { meses, period: periodo } = periodoDelMock(resuelto.clave);
  const visitas = visitasDelModelo()
    .filter((v) => meses.includes(v.mes))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const platos = new Map<string, { name: string; restaurant: { id: string; name: string; category: string }; times: number; amount_cents: number }>();
  for (const v of visitas) {
    const vistos = new Set<string>();
    for (const it of v.items) {
      const clave = `${v.restaurantId}|${normalizarPlatoMock(it.name)}`;
      const acc = platos.get(clave) ?? {
        name: it.name,
        restaurant: { id: v.restaurantId, name: v.restaurant, category: v.category },
        times: 0,
        amount_cents: 0,
      };
      // `times` = VISITAS: el mismo plato dos veces en la misma mesa cuenta 1.
      if (!vistos.has(clave)) acc.times += 1;
      vistos.add(clave);
      acc.amount_cents += it.amount_cents;
      acc.name = it.name; // el de la visita más reciente (van en orden de fecha)
      platos.set(clave, acc);
    }
  }
  const dishes = [...platos.values()]
    .sort((a, b) => b.times - a.times || b.amount_cents - a.amount_cents || a.name.localeCompare(b.name))
    .slice(0, 5);
  return delay({
    basis: baseDelMock(),
    ...(resuelto.publicar && { period: periodo }),
    distinct_dishes: platos.size,
    dishes,
  });
}

/**
 * AF-32 · `GET /account/stats/dayparts` (v2.109.0), del mismo modelo de visitas:
 * cada visita cae en su momento por la hora de creación en hora de México
 * (UTC−6; el mock no maneja horario de verano, que México no usa desde 2022).
 * Los cuatro momentos van siempre, en orden, aunque estén en cero; los totales
 * son los de `consumption_month` del mismo período.
 */
export async function mockStatsDayparts(period?: string): Promise<unknown> {
  const falla = fallaDeRuta('payme.app.mock.momentos.v1', 'stats_range_too_large');
  if (falla) return falla;
  const resuelto = resolverPeriodo(period);
  if (resuelto === 'invalido') return fail(400, 'validation_error');
  const { meses, period: periodo } = periodoDelMock(resuelto.clave);
  const visitas = visitasDelModelo().filter((v) => meses.includes(v.mes));
  const claves = ['breakfast', 'lunch', 'afternoon', 'dinner'] as const;
  const momentoDe = (iso: string): (typeof claves)[number] => {
    const hora = (new Date(iso).getUTCHours() + 18) % 24;
    return hora < 12 ? 'breakfast' : hora < 17 ? 'lunch' : hora < 19 ? 'afternoon' : 'dinner';
  };
  const dayparts = claves.map((key) => {
    const vs = visitas.filter((v) => momentoDe(v.created_at) === key);
    return { key, visits: vs.length, amount_cents: vs.reduce((a, v) => a + v.amount_cents, 0) };
  });
  return delay({
    basis: baseDelMock(),
    ...(resuelto.publicar && { period: periodo }),
    dayparts,
    total_cents: dayparts.reduce((a, d) => a + d.amount_cents, 0),
    visits: dayparts.reduce((a, d) => a + d.visits, 0),
  });
}

/**
 * AF-38 · el grupo de cada plato del modelo, TAL CUAL lo devuelve el clasificador
 * del dueño v1 (`services/clasificadorPlatos.js`, medido sobre estos nombres el
 * 2026-09-19). El mock no reimplementa el clasificador: sólo sabe estos platos, y
 * uno que no esté acá cae en `other`, como en el dueño.
 */
const GRUPO_DEL_PLATO_MOCK: Record<string, string> = {
  'Tagliatelle Bolognese': 'meat',
  'Tiramisú': 'dessert',
  'Vino tinto (copa)': 'alcohol',
  'Ramen tonkotsu': 'pasta',
  'Gyozas de cerdo': 'meat',
  'Tacos al pastor': 'meat',
  'Agua de jamaica': 'drinks',
  'Bowl de quinoa': 'veggie',
  'Arrachera': 'meat',
};

/**
 * AF-38 · `GET /account/stats/ingredients` (v2.115.0), del MISMO modelo de visitas
 * que `dishes`: cada ítem de cada visita del período va a un grupo; `times` son
 * visitas con al menos un plato del grupo; `total_cents` es la suma de los ítems.
 *
 * Costura `payme.app.mock.ingredientes.v1`: `antiguo` (404) · `error` (500) ·
 * `grande` (413) · `otros` (lo que no es alcohol ni postre cae en «Otros», que
 * queda como el grupo MAYOR) · `desconocida` (el postre llega con una clave que el
 * front no conoce) · `sin_platos` (la forma v2.115.0–v2.124.0, sin `dish_count`).
 *
 * n178 · v2.125.0 suma `dish_count` por grupo: platos DISTINTOS del grupo, con la
 * misma clave que `dishes` (restaurante + nombre normalizado), así la suma de los
 * grupos es `distinct_dishes`.
 */
export async function mockStatsIngredients(period?: string): Promise<unknown> {
  const falla = fallaDeRuta('payme.app.mock.ingredientes.v1', 'stats_range_too_large');
  if (falla) return falla;
  const resuelto = resolverPeriodo(period);
  if (resuelto === 'invalido') return fail(400, 'validation_error');
  const costura = leerCostura('payme.app.mock.ingredientes.v1');
  const { meses, period: periodo } = periodoDelMock(resuelto.clave);
  const grupoDe = (nombre: string): string => {
    const g = GRUPO_DEL_PLATO_MOCK[nombre] ?? 'other';
    if (costura === 'otros' && g !== 'alcohol' && g !== 'dessert') return 'other';
    if (costura === 'desconocida' && g === 'dessert') return 'grains';
    return g;
  };
  const porGrupo = new Map<string, { key: string; times: number; amount_cents: number }>();
  const platosPorGrupo = new Map<string, Set<string>>();
  let total = 0;
  for (const v of visitasDelModelo().filter((x) => meses.includes(x.mes))) {
    const enEstaVisita = new Set<string>();
    for (const it of v.items) {
      const key = grupoDe(it.name);
      const g = porGrupo.get(key) ?? { key, times: 0, amount_cents: 0 };
      g.amount_cents += it.amount_cents;
      if (!enEstaVisita.has(key)) { g.times += 1; enEstaVisita.add(key); }
      porGrupo.set(key, g);
      const platos = platosPorGrupo.get(key) ?? new Set<string>();
      platos.add(`${v.restaurantId}|${normalizarPlatoMock(it.name)}`);
      platosPorGrupo.set(key, platos);
      total += it.amount_cents;
    }
  }
  const groups = [...porGrupo.values()]
    .map((g) => (costura === 'sin_platos' ? g : { ...g, dish_count: platosPorGrupo.get(g.key)?.size ?? 0 }))
    .filter((g) => g.amount_cents > 0)
    .sort((a, b) => {
      if ((a.key === 'other') !== (b.key === 'other')) return a.key === 'other' ? 1 : -1;
      return b.amount_cents - a.amount_cents || a.key.localeCompare(b.key);
    });
  return delay({
    basis: baseDelMock(),
    ...(resuelto.publicar && { period: periodo }),
    classifier_version: '1',
    estimated: true,
    groups,
    total_cents: total,
  });
}

/** AF-31 · `GET /account/stats/evolution` (v2.108.0): siempre los últimos 6 meses. */
export async function mockStatsEvolution(): Promise<unknown> {
  const falla = fallaDeRuta('payme.app.mock.evolucion.v1', 'stats_range_too_large');
  if (falla) return falla;
  const ahora = new Date();
  const todas = visitasDelModelo();
  const months = [0, 1, 2, 3, 4, 5].map((mes) => {
    const vs = todas.filter((v) => v.mes === mes);
    return {
      month_start: inicioDeMes(mes, ahora).toISOString(),
      total_cents: vs.reduce((a, v) => a + v.amount_cents, 0),
      visits: vs.length,
      categories: categoriasDeVisitas(vs),
    };
  });
  const total = months.reduce((a, m) => a + m.total_cents, 0);
  return delay({
    basis: baseDelMock(),
    months,
    total_cents: total,
    avg_per_month_cents: Math.floor(total / 6),
  });
}

// ─── Friends / Groups ──────────────────────────────────────

export async function mockFriends(): Promise<FriendsResponse> {
  // C3: el contrato de amigos ya no lleva `email`. Se proyecta explícitamente
  // para que el mock no pueda filtrarlo por descuido.
  // E173-3 · dueño v2.148.0: `has_avatar` es `true` si y sólo si la foto de
  // ese amigo respondería 200 (`mockFriendAvatar`), con el mismo predicado.
  return delay({
    friends: state.friends.map(({ email: _email, ...persona }) => ({
      ...persona,
      ...arrobaEnListaMock(persona.payme_id),
      has_avatar: MOCK_FRIENDS_WITH_VISIBLE_AVATAR.has(persona.payme_id),
    })),
  });
}

const MOCK_FRIEND_NOTICE_HASH = FRIEND_AVATAR_NOTICE_HASH;
const mockFriendNoticeAcknowledgements = new Map<string, string>();

function requireCurrentMockSession(expectedSession: StoredSession): void {
  if (!isCurrentSession(expectedSession)) throw new MockApiError(401, 'auth_required');
}

/** Estado privado, por titular; leerlo nunca crea el acuse. */
export async function mockFriendAvatarNotice(
  expectedSession: StoredSession,
): Promise<Record<string, unknown>> {
  requireCurrentMockSession(expectedSession);
  const acknowledgedAt = mockFriendNoticeAcknowledgements.get(expectedSession.principal_id) ?? null;
  return delay({
    notice_version: MOCK_AVISO_VERSION,
    notice_hash: MOCK_FRIEND_NOTICE_HASH,
    acknowledged: acknowledgedAt !== null,
    acknowledged_at: acknowledgedAt,
  });
}

/** Sólo el click explícito con el texto vigente crea el registro idempotente. */
export async function mockAcknowledgeFriendAvatarNotice(
  acknowledgement: FriendAvatarNoticeAcknowledgement,
  expectedSession: StoredSession,
): Promise<Record<string, unknown>> {
  requireCurrentMockSession(expectedSession);
  if (acknowledgement.notice_version !== MOCK_AVISO_VERSION
      || acknowledgement.notice_hash !== MOCK_FRIEND_NOTICE_HASH) {
    throw new MockApiError(409, 'notice_mismatch');
  }
  if (!mockFriendNoticeAcknowledgements.has(expectedSession.principal_id)) {
    mockFriendNoticeAcknowledgements.set(expectedSession.principal_id, new Date().toISOString());
  }
  return mockFriendAvatarNotice(expectedSession);
}

const MOCK_FRIENDS_WITH_VISIBLE_AVATAR = new Set(['payme_mx_sofi', 'payme_mx_juan']);
const MOCK_JPEG_BASE64 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABAf/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxB//9k=';

/** El mock conserva el mismo 404 uniforme y entrega bytes efímeros JPEG. */
export async function mockFriendAvatar(
  friendId: string,
  expectedSession: StoredSession,
): Promise<PrivateAvatarBlob> {
  requireCurrentMockSession(expectedSession);
  const friend = state.friends.find((candidate) => candidate.id === friendId);
  if (!friend || !MOCK_FRIENDS_WITH_VISIBLE_AVATAR.has(friend.payme_id)) {
    throw new MockApiError(404, 'avatar_not_found');
  }
  const bytes = Uint8Array.from(atob(MOCK_JPEG_BASE64), (char) => char.charCodeAt(0));
  return delay({ blob: new Blob([bytes], { type: 'image/jpeg' }) });
}

/**
 * C1/C2 · una solicitud es una INTENCIÓN, no un vínculo.
 *
 * Responde 202 `{ requested: true, request_id }` SIEMPRE: exista o no la
 * persona, sea o no ya tu amigo, te haya bloqueado o no. El receipt es nuevo y
 * opaco en todos los caminos. El mock replica esa ceguera a propósito: si acá
 * devolviera 404 o variara la cantidad, la demo reabriría el oráculo.
 */
export async function mockAddFriend(
  query: { email: string } | { payme_id: string } | { username: string },
): Promise<FriendRequestCreatedResponse> {
  const requestedAt = new Date().toISOString();
  const receiptId = mockId('f');
  // AF-USUARIO-ARROBA · `{ username }` exacto sólo con el @ encendido; apagado
  // es el 400 de siempre (wire §6). Un @ que no existe sigue el camino ciego.
  if ('username' in query) {
    if (!usernameMock() || Object.keys(query).length !== 1) throw new MockApiError(400, 'validation_error');
  }
  const email = 'email' in query ? query.email.trim().toLowerCase() : undefined;
  const paymeId = 'payme_id' in query
    ? query.payme_id
    : 'username' in query ? paymeIdPorArrobaMock(query.username) : undefined;
  const destino = [...state.friends, ...state.directory].find(
    (p) => (email !== undefined && p.email.toLowerCase() === email)
      || (paymeId !== undefined && p.payme_id === paymeId),
  );

  if (destino) {
    const bloqueado = state.blockedUserIds.includes(destino.id);
    const yaEsAmigo = state.friends.some((f) => f.id === destino.id);
    // Si el otro YA me pidió, pedirle yo equivale a aceptar: el contrato evita
    // así dos pendientes cruzadas que nadie resuelve.
    const reciproca = state.friendRequests.findIndex(
      (r) => r.direction === 'incoming' && r.person.id === destino.id,
    );
    if (!bloqueado && !yaEsAmigo && reciproca !== -1) {
      const [req] = state.friendRequests.splice(reciproca, 1);
      state.friends.push({ ...req.person, added_at: new Date().toISOString() });
    }
  }
  state.friendRequestReceipts.push({
    id: receiptId,
    requested_at: requestedAt,
  });
  // Misma forma y un recibo nuevo en TODOS los casos: no existe, existe, ya es
  // amigo, ya hay pendiente, o me bloqueó. Nunca incluye identidad.
  return delay({ requested: true as const, request_id: receiptId });
}

// ─── @usuario · AF-USUARIO-ARROBA · decisión 93 ─────────────────────────

/**
 * El mock replica el dueño v2.137.0 (`docs/USERNAME_D93_WIRE.md`): apagado,
 * las rutas del @ son el 404 de siempre; encendido, las formas exactas.
 */
function exigirUsernameMock(expectedSession: StoredSession): void {
  requireCurrentMockSession(expectedSession);
  if (!usernameMock()) throw new MockApiError(404, 'not_found');
  // Como el dueño: las rutas del @ NO están exceptuadas de la puerta legal
  // (`contract-mirror/middleware/auth.js`). Sin el Aviso aceptado, 428.
  if (paqueteLegalMockEncendido() && !legalAceptadoMock().has(expectedSession.principal_id)) {
    throw new MockApiError(428, 'legal_acceptance_required');
  }
}

/**
 * El @ propio, por titular. Persistido para que sobreviva la recarga del e2e.
 * La cuenta demo nace con el @ `mativeron` (como una cuenta que ya lo eligió,
 * con el @ encendido); `null` en el mapa declara «sin @» a propósito, que es
 * como se ejercita la pantalla de elegirlo.
 */
export const CLAVE_USERNAME_PROPIO_MOCK = 'payme.app.mock.username_propio.v1';
type UsernamePropioMock = { username: string; changed_at: string | null };
const USERNAME_DEMO_MOCK: UsernamePropioMock = { username: 'mativeron', changed_at: null };

function usernamesPropiosMock(): Record<string, UsernamePropioMock | null> {
  try {
    const raw = JSON.parse(localStorage.getItem(CLAVE_USERNAME_PROPIO_MOCK) ?? '{}') as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, UsernamePropioMock | null> : {};
  } catch {
    return {};
  }
}

/** El @ de un titular: lo guardado; si no hay nada guardado, la demo trae el suyo. */
function usernamePropioMock(principal: string): UsernamePropioMock | null {
  const todos = usernamesPropiosMock();
  if (principal in todos) return todos[principal] ?? null;
  return principal === MOCK_USER.id ? USERNAME_DEMO_MOCK : null;
}

function guardarUsernamesPropiosMock(todos: Record<string, UsernamePropioMock | null>): void {
  try { localStorage.setItem(CLAVE_USERNAME_PROPIO_MOCK, JSON.stringify(todos)); } catch { /* demo */ }
}

/**
 * Cuentas con @ para la búsqueda. Las que tienen `payme` son personas del store
 * (amigos y directorio): la solicitud por su @ sigue el mismo camino que por
 * correo. Las demás existen sólo para la búsqueda. `foto`: `visible` (la regla
 * de n164 la deja ver), `menor` (nunca se ve) o `sin_foto`. Con el prefijo
 * «mar» hay siete: alcanza para probar el tope de 5.
 */
const DIRECTORIO_ARROBA_MOCK: ReadonlyArray<{
  username: string; first_name: string; last_name: string;
  foto: 'visible' | 'menor' | 'sin_foto'; payme?: string;
}> = [
  { username: 'sofi.fernandez', first_name: 'Sofía', last_name: 'Fernández', foto: 'visible', payme: 'payme_mx_sofi' },
  { username: 'juan.lopez', first_name: 'Juan', last_name: 'López', foto: 'visible', payme: 'payme_mx_juan' },
  { username: 'maria.ruiz', first_name: 'María', last_name: 'Ruiz', foto: 'sin_foto', payme: 'payme_mx_maru' },
  { username: 'valentina.rios', first_name: 'Valentina', last_name: 'Ríos', foto: 'sin_foto', payme: 'payme_mx_vale' },
  { username: 'nicolas.salas', first_name: 'Nicolás', last_name: 'Salas', foto: 'sin_foto', payme: 'payme_mx_nico' },
  { username: 'mariana', first_name: 'Mariana', last_name: 'Gómez', foto: 'visible' },
  { username: 'marcos_d', first_name: 'Marcos', last_name: 'Díaz', foto: 'sin_foto' },
  { username: 'mario.g', first_name: 'Mario', last_name: 'Gil', foto: 'visible' },
  { username: 'marcelo', first_name: 'Marcelo', last_name: 'Ruiz', foto: 'sin_foto' },
  { username: 'marta.s', first_name: 'Marta', last_name: 'Sosa', foto: 'sin_foto' },
  { username: 'martina', first_name: 'Martina', last_name: 'Pérez', foto: 'menor' },
];

/**
 * AF-USERNAME-D104 · gente de las mesas del mock que no está en el store pero sí
 * eligió su @ (Luis). Leo Paz (amigo) y Renata (mesa) NO tienen @: son los que
 * ejercitan «sin @, no se ve nada».
 */
const ARROBAS_DE_MESA_MOCK: Readonly<Record<string, string>> = {
  payme_mx_luis: 'luis.cardenas',
  // Costura `sin_nombre` de participantes: la cuenta sin nombre que sí tiene @.
  payme_mx_solo: 'solo.arroba',
};

/** El @ de una persona del mock por su `payme_id`, o `null` si no eligió uno. */
function arrobaPorPaymeMock(payme: string | null): string | null {
  if (payme === null) return null;
  return DIRECTORIO_ARROBA_MOCK.find((d) => d.payme === payme)?.username ?? ARROBAS_DE_MESA_MOCK[payme] ?? null;
}

/** Reservados del mock: un subconjunto del dueño, más todo lo que empiece por «payme». */
const RESERVADOS_MOCK = new Set(['payme', 'admin', 'soporte', 'ayuda', 'api', 'www']);

function normalizarUsernameMock(raw: string): string {
  return raw.normalize('NFC').trim().replace(/^@/, '').toLowerCase();
}

function formatoUsernameMock(u: string): boolean {
  return /^[a-z0-9._]{3,20}$/.test(u) && !u.startsWith('.') && !u.endsWith('.');
}

function usernameTomadoMock(u: string, principal: string): boolean {
  if (DIRECTORIO_ARROBA_MOCK.some((d) => d.username === u)) return true;
  return Object.entries(usernamesPropiosMock()).some(([p, v]) => p !== principal && v?.username === u);
}

const CAMBIO_MS_MOCK = 30 * 24 * 60 * 60_000;

function estadoUsernameMock(principal: string): Record<string, unknown> {
  const propio = usernamePropioMock(principal);
  if (!propio) return { username: null, required: true, next_change_at: null };
  const libre = propio.changed_at ? Date.parse(propio.changed_at) + CAMBIO_MS_MOCK : 0;
  return {
    username: propio.username,
    required: false,
    next_change_at: libre > Date.now() ? new Date(libre).toISOString() : null,
  };
}

export async function mockGetUsername(expectedSession: StoredSession): Promise<Record<string, unknown>> {
  exigirUsernameMock(expectedSession);
  return delay(estadoUsernameMock(expectedSession.principal_id));
}

export async function mockGetUsernameSuggestion(expectedSession: StoredSession): Promise<Record<string, unknown>> {
  exigirUsernameMock(expectedSession);
  const limpio = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const base = `${limpio(MOCK_USER.first_name)}${limpio(MOCK_USER.last_name)}`.slice(0, 20);
  for (const candidato of [base, `${base.slice(0, 17)}123`]) {
    if (formatoUsernameMock(candidato) && !usernameTomadoMock(candidato, expectedSession.principal_id)) {
      return delay({ suggestion: candidato });
    }
  }
  return delay({ suggestion: null });
}

export async function mockPutUsername(raw: string, expectedSession: StoredSession): Promise<Record<string, unknown>> {
  exigirUsernameMock(expectedSession);
  const principal = expectedSession.principal_id;
  const nuevo = normalizarUsernameMock(raw);
  if (!formatoUsernameMock(nuevo)) throw new MockApiError(400, 'username_invalid');
  const todos = usernamesPropiosMock();
  const actual = usernamePropioMock(principal);
  if (actual?.username === nuevo) return delay(estadoUsernameMock(principal));
  if (RESERVADOS_MOCK.has(nuevo) || nuevo.startsWith('payme') || usernameTomadoMock(nuevo, principal)) {
    throw new MockApiError(409, 'username_not_available');
  }
  if (actual?.changed_at) {
    const libre = Date.parse(actual.changed_at) + CAMBIO_MS_MOCK;
    if (libre > Date.now()) {
      throw new MockApiError(409, 'username_change_too_soon', { next_change_at: new Date(libre).toISOString() });
    }
  }
  todos[principal] = { username: nuevo, changed_at: new Date().toISOString() };
  guardarUsernamesPropiosMock(todos);
  return delay(estadoUsernameMock(principal));
}

function bloqueadoPorArrobaMock(d: (typeof DIRECTORIO_ARROBA_MOCK)[number]): boolean {
  if (!d.payme) return false;
  const persona = [...state.friends, ...state.directory].find((p) => p.payme_id === d.payme);
  return persona !== undefined && state.blockedUserIds.includes(persona.id);
}

export async function mockSearchUsernames(rawQ: string, expectedSession: StoredSession): Promise<Record<string, unknown>> {
  exigirUsernameMock(expectedSession);
  const q = normalizarUsernameMock(rawQ);
  if (!/^[a-z0-9._]{3,20}$/.test(q)) throw new MockApiError(400, 'username_query_invalid');
  const propio = usernamePropioMock(expectedSession.principal_id)?.username;
  const results = DIRECTORIO_ARROBA_MOCK
    .filter((d) => d.username.startsWith(q) && d.username !== propio && !bloqueadoPorArrobaMock(d))
    .sort((a, b) => (a.username < b.username ? -1 : 1))
    .slice(0, 5)
    // Las cuatro claves exactas del dueño: nunca el mail, el id ni el payme_id.
    .map((d) => ({
      username: d.username,
      first_name: d.first_name,
      last_name: d.last_name,
      has_avatar: d.foto === 'visible',
    }));
  return delay({ results });
}

/** Regla de n164: la foto de un menor (o sin foto) es el mismo 404 que todo lo demás. */
export async function mockUsernameAvatar(raw: string, expectedSession: StoredSession): Promise<PrivateAvatarBlob> {
  exigirUsernameMock(expectedSession);
  const u = normalizarUsernameMock(raw);
  const d = DIRECTORIO_ARROBA_MOCK.find((x) => x.username === u);
  if (!d || d.foto !== 'visible' || bloqueadoPorArrobaMock(d)) throw new MockApiError(404, 'avatar_not_found');
  const bytes = Uint8Array.from(atob(MOCK_JPEG_BASE64), (char) => char.charCodeAt(0));
  return delay({ blob: new Blob([bytes], { type: 'image/jpeg' }) });
}

/** El `payme_id` de la persona del store con ese @, para que la solicitud siga su camino. */
function paymeIdPorArrobaMock(raw: string): string | undefined {
  const u = normalizarUsernameMock(raw);
  return DIRECTORIO_ARROBA_MOCK.find((d) => d.username === u)?.payme;
}

/**
 * D230 · costura para la burbuja de «Amigos»: `payme.app.mock.amigos.solicitudes.v1`.
 * - un número N: las solicitudes entrantes pasan a ser N personas de prueba,
 *   una sola vez por valor (`…sembradas.v1` lo recuerda: los tests la escriben
 *   en cada carga, y aceptar o rechazar tiene que seguir bajando el número);
 * - `falla`: la consulta de entrantes contesta 500.
 * Sin la costura, el seed de siempre (una entrante).
 */
const COSTURA_SOLICITUDES = 'payme.app.mock.amigos.solicitudes.v1';
const SOLICITUDES_SEMBRADAS = 'payme.app.mock.amigos.sembradas.v1';

function costuraDeSolicitudes(): 'falla' | number | null {
  let valor: string | null = null;
  try { valor = localStorage.getItem(COSTURA_SOLICITUDES); } catch { return null; }
  if (valor === 'falla') return 'falla';
  if (valor !== null && /^\d{1,3}$/.test(valor)) return Number(valor);
  return null;
}

function sembrarSolicitudesDePrueba(cantidad: number): void {
  try {
    if (localStorage.getItem(SOLICITUDES_SEMBRADAS) === String(cantidad)) return;
    localStorage.setItem(SOLICITUDES_SEMBRADAS, String(cantidad));
  } catch {
    return;
  }
  const ahora = Date.now();
  state.friendRequests = [
    ...state.friendRequests.filter((r) => r.direction !== 'incoming'),
    ...Array.from({ length: cantidad }, (_, i) => {
      const n = i + 1;
      return {
        id: mockId('f'),
        direction: 'incoming' as const,
        person: {
          id: mockId('a'),
          payme_id: `payme_mx_prueba${n}`,
          first_name: `Persona ${n}`,
          last_name: 'Prueba',
          full_name: `Persona ${n} Prueba`,
          email: `prueba${n}@mail.com`,
          added_at: '',
        },
        requested_at: new Date(ahora - n * 60_000).toISOString(),
      };
    }),
  ];
  persist();
}

export function mockFriendRequests(direction: 'incoming'): Promise<IncomingFriendRequestsResponse>;
export function mockFriendRequests(direction: 'outgoing'): Promise<OutgoingFriendRequestsResponse>;
export function mockFriendRequests(direction: FriendRequestDirection): Promise<FriendRequestsResponse> {
  if (direction === 'incoming') {
    const costura = costuraDeSolicitudes();
    if (costura === 'falla') return fail(500, 'internal_error');
    if (costura !== null) sembrarSolicitudesDePrueba(costura);
  }
  if (direction === 'outgoing') {
    return delay({
      direction,
      requests: state.friendRequestReceipts.map(({ id, requested_at }) => ({ id, requested_at })),
    });
  }
  return delay({
    direction,
    requests: state.friendRequests
      .filter((request) => request.direction === 'incoming')
      .map((request) => ({
        id: request.id,
        user: {
          id: request.person.id,
          payme_id: request.person.payme_id,
          first_name: request.person.first_name,
          last_name: request.person.last_name,
          full_name: request.person.full_name,
          ...arrobaEnListaMock(request.person.payme_id),
        },
        requested_at: request.requested_at,
      })),
  });
}

/** Aceptar: sólo una ENTRANTE. Una saliente no es mía para aceptar. */
export async function mockAcceptFriendRequest(requestId: string): Promise<void> {
  const i = state.friendRequests.findIndex((r) => r.id === requestId && r.direction === 'incoming');
  if (i === -1) return fail(404, 'request_not_found');
  const [req] = state.friendRequests.splice(i, 1);
  state.friends.push({ ...req.person, added_at: new Date().toISOString() });
  return delay(undefined);
}

export async function mockRejectFriendRequest(requestId: string): Promise<void> {
  const i = state.friendRequests.findIndex((r) => r.id === requestId && r.direction === 'incoming');
  if (i === -1) return fail(404, 'request_not_found');
  state.friendRequests.splice(i, 1);
  return delay(undefined);
}

/** Cancelar: sólo una PROPIA todavía pendiente. */
export async function mockCancelFriendRequest(requestId: string): Promise<FriendRequestCancelledResponse> {
  const i = state.friendRequestReceipts.findIndex((receipt) => receipt.id === requestId);
  if (i === -1) return fail(404, 'request_not_found');
  state.friendRequestReceipts.splice(i, 1);
  return delay({ cancelled: true as const });
}

/**
 * Bloquear rompe la amistad en ambos sentidos y borra cualquier solicitud viva
 * con esa persona, igual que el backend.
 */
// La proyección pertenece al backend simulado persistente, nunca a la pantalla.
function ownBlockedPeopleMock(): BlockedUser[] {
  const session = loadSession();
  if (!session) throw new MockApiError(401, 'unauthorized');
  const key = `${session.principal_id}:${session.family_id}`;
  return state.blockedPeopleBySession[key] ??= [];
}
export async function mockBlockedUsers(): Promise<BlockedUsersResponse> {
  return delay({ blocked: ownBlockedPeopleMock()
    .filter(p => state.blockedUserIds.includes(p.id))
    .sort((a, b) => b.blocked_at.localeCompare(a.blocked_at) || a.id.localeCompare(b.id))
    .map(({ username, ...p }) => ({ ...p, ...(usernameMock() && leerSeam(CLAVE_LISTAS_SIN_ARROBA_MOCK) !== 'true' ? { username } : {}) })) });
}

export async function mockBlockUser(userId: string): Promise<void> {
  if (userId === state.user.id) return fail(400, 'cannot_block_self');
  const conocido =
    state.friends.some((f) => f.id === userId) ||
    state.friendRequests.some((r) => r.person.id === userId);
  if (!conocido) return fail(404, 'user_not_found');
  const person = state.friends.find(f => f.id === userId)
    ?? state.friendRequests.find(r => r.person.id === userId)?.person;
  if (person) {
    const people = ownBlockedPeopleMock();
    const previous = people.findIndex(p => p.id === userId);
    if (previous !== -1) people.splice(previous, 1);
    people.push({
      id: person.id, payme_id: person.payme_id, first_name: person.first_name,
      last_name: person.last_name, full_name: person.full_name,
      username: arrobaPorPaymeMock(person.payme_id), blocked_at: new Date().toISOString(),
    });
  }
  state.friends = state.friends.filter((f) => f.id !== userId);
  state.friendRequests = state.friendRequests.filter((r) => r.person.id !== userId);
  if (!state.blockedUserIds.includes(userId)) state.blockedUserIds.push(userId);
  return delay(undefined);
}

export async function mockUnblockUser(userId: string): Promise<void> {
  if (!state.blockedUserIds.includes(userId)) return fail(404, 'block_not_found');
  state.blockedUserIds = state.blockedUserIds.filter((id) => id !== userId);
  const people = ownBlockedPeopleMock();
  const index = people.findIndex(p => p.id === userId);
  if (index !== -1) people.splice(index, 1);
  return delay(undefined);
}

export async function mockRemoveFriend(friendId: string): Promise<void> {
  state.friends = state.friends.filter((f) => f.id !== friendId);
  return delay(undefined);
}

export async function mockGroups(): Promise<GroupsResponse> {
  return delay({
    groups: state.groups.map(({ memberIds, ...g }) => ({ ...g, member_count: memberIds.length })),
  });
}

export async function mockGroupDetail(id: string): Promise<GroupDetailResponse> {
  const group = state.groups.find((g) => g.id === id);
  if (!group) return fail(404, 'group_not_found');
  const members = state.friends.filter((f) => group.memberIds.includes(f.id));
  return delay({
    group: { id: group.id, name: group.name, icon: group.icon },
    members: members.map((m) => ({
      id: m.id,
      payme_id: m.payme_id,
      first_name: m.first_name,
      last_name: m.last_name,
      // AF-USERNAME-D104 · como el dueño (`contract-mirror/routes/groups.js`,
      // desde `c66443b`, 10/08): el correo del integrante NO sale. Hasta
      // 0.198.1 el mock lo seguía mandando; la app nunca lo mostró.
      ...arrobaEnListaMock(m.payme_id),
    })),
  });
}

export async function mockCreateGroup(name: string, icon?: string): Promise<void> {
  state.groups.push({
    id: mockId('a'),
    name,
    icon: icon ?? '👥',
    created_at: new Date().toISOString(),
    member_count: 0,
    memberIds: [],
  });
  return delay(undefined);
}

export async function mockAddGroupMember(groupId: string, friendId: string): Promise<void> {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return fail(404, 'group_not_found');
  if (!group.memberIds.includes(friendId)) group.memberIds.push(friendId);
  return delay(undefined);
}

export async function mockRemoveGroupMember(groupId: string, friendId: string): Promise<void> {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return fail(404, 'group_not_found');
  group.memberIds = group.memberIds.filter((id) => id !== friendId);
  return delay(undefined);
}

export async function mockDeleteGroup(groupId: string): Promise<void> {
  if (!state.groups.some((g) => g.id === groupId)) return fail(404, 'group_not_found');
  state.groups = state.groups.filter((g) => g.id !== groupId);
  return delay(undefined);
}

// ─── AF-VIAJES · lo que el mock de Viajes toma del de siempre ─────────────

export interface PersonaViajeMock {
  readonly user_id: string;
  readonly first_name: string;
  readonly last_name: string;
  /** El @, con la función encendida; si no, `null` (como el dueño). */
  readonly username: string | null;
}

/** Quién soy yo en el mock, con mi @ (el que eligió la cuenta demo). */
export function yoParaViajesMock(): PersonaViajeMock {
  return {
    user_id: state.user.id,
    first_name: state.user.first_name,
    last_name: state.user.last_name,
    username: usernameMock() ? usernamePropioMock(state.user.id)?.username ?? null : null,
  };
}

/** Un amigo aceptado por su id, o `null` (el dueño: «sólo un amigo aceptado y activo»). */
export function amigoParaViajesMock(userId: string): PersonaViajeMock | null {
  const f = state.friends.find((x) => x.id === userId);
  if (!f || state.blockedUserIds.includes(f.id)) return null;
  return {
    user_id: f.id,
    first_name: f.first_name,
    last_name: f.last_name,
    username: usernameMock() ? arrobaPorPaymeMock(f.payme_id) : null,
  };
}

/**
 * Lo que mostraría la búsqueda por @ (D119): con la función encendida, alguien
 * del directorio, que no soy yo y sin bloqueo. Si es una persona del store, su
 * id es el de siempre; si no, uno fijo por su @.
 */
export function arrobaParaViajesMock(raw: string): PersonaViajeMock | null {
  if (!usernameMock()) return null;
  const u = normalizarUsernameMock(raw);
  const i = DIRECTORIO_ARROBA_MOCK.findIndex((d) => d.username === u);
  const d = DIRECTORIO_ARROBA_MOCK[i];
  if (!d || d.username === usernamePropioMock(state.user.id)?.username || bloqueadoPorArrobaMock(d)) return null;
  const delStore = d.payme ? [...state.friends, ...state.directory].find((p) => p.payme_id === d.payme) : undefined;
  return {
    user_id: delStore?.id ?? `e0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    first_name: d.first_name,
    last_name: d.last_name,
    username: d.username,
  };
}
