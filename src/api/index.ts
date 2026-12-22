import { queVisitar, type Pedido as PedidoVisita, type Recorrido } from './viajesQueVisitar';
import { queVisitarMock } from './mock/queVisitar';
import { itinerarioReal, type VistaPlan, type Previo, type Confirmacion, type ResumenPlan, type PedidoPrevio, type ItemPlan, type AltaManual, type Edicion, type Plan, type Reloj } from './viajesItinerario';
import { itinerarioMock } from './mock/itinerario';
import { negociarRecorte } from './recortePorConsumo';
import type { SelectionClosureConfirmation } from './types';
import { FOTO_PATH, capacidadFoto, decodePermisoFoto, confirmarMutacionFoto, verificarAvisoFoto, type PermisoFoto } from './fotoPerfilNoAmigos';
import {
  httpGoogleContinue,
  httpGuestRequest,
  httpLogin,
  httpLogout,
  httpNoContentRequest,
  httpOcrUploadRequest,
  httpPrivateAvatarRequest,
  httpPrivateJsonRequest,
  httpPrivateJsonMutationRequest,
  httpPublicRequest,
  httpRegister,
  httpRequest,
  httpRequestWithHeaders,
  httpSocialSession,
  invalidateSessionSerialized,
  runWithSessionStateLock,
  setOnLegalAcceptanceRequired,
  setOnSessionExpired,
  setOnUsernameRequired,
  type UploadProgress,
} from './http';
import * as mock from './mock/mockApi';
import { envolverApi } from '../ayuda/ejemplo/apiEjemplo';
import {
  acceptInvitationLinkResponse,
  acceptInvitationResponse,
  attachPaymentMethodResponse,
  friendRequestCancelledResponse,
  friendRequestCreatedResponse,
  friendRequestsResponse,
  invitationResponse,
  informativeSelectionResponse,
  legalAcceptanceResponse,
  legalTextResponse,
  mesaCreationResponse,
  ocrResponse,
  setupIntentResponse,
} from './contractResponses';
import { decodeMisMesas, type PaginaMisMesas } from './misMesas';
import { aplicarConfigVistaPreviaDelLink, PLAZO_VISTA_PREVIA_MS } from './vistaPreviaDelLink';
import { decodeSoltarConsumo, type ConsumoSoltado } from './soltarConsumo';
import {
  leerAcuseDeReparto, leerReparto, type AcuseDeReparto, type CuerpoDeReparto, type RepartoLeido,
} from './reparto';
import { decodeMesaCerrada, type MesaCerrada } from './cerrarMesa';
import { cuerpoDelPutDePropina, leerRespuestaDelPutDePropina, type TipSetting } from './miParte';
import { decodeParticipantes, type Participante } from './participantes';
import { decodeTusRestaurantes, rutaDeTusRestaurantes, type TusRestaurantes } from './tusRestaurantes';
import {
  decodeFriendAvatarNotice,
  type FriendAvatarNoticeAcknowledgement,
  type FriendAvatarNoticeState,
} from './friendAvatarNotice';
import { decodeNotificationPreferences } from './notificationPreferences';
import { decodeBorradoDeNotificaciones } from './borrarNotificaciones';
import { rutaConPeriodo, type ClavePeriodo } from './periodoEstadisticas';
import { decodePlatos, rutaDePlatos, type PlatosDelPeriodo } from './platos';
import { decodeEvolucion, type Evolucion } from './evolucion';
import {
  RUTA_CERCA, RUTA_ESTADO_AGENTE, RUTA_PARA_VOS, RUTA_PRESUPUESTO, confirmarCalificacion, decodeCalificacion,
  decodeCerca, decodeEstadoDelAgente, decodeParaVos, decodePresupuesto, montoDePresupuestoValido, rutaDeCalificacion,
  estrellasValidas, type CalificacionDeMesa, type Cerca, type EstadoDelAgente, type ParaVos, type PresupuestoDelMes,
  type Ubicacion,
} from './agente';
import * as mockAgente from './mock/mockAgente';
import { decodeMomentos, type MomentosDelPeriodo } from './momentos';
import { decodeIngredientes, rutaDeIngredientes, type IngredientesDelPeriodo } from './ingredientes';
import { extractApiError } from './errors';
import {
  assertProfileIdentityEnabled,
  assertShortfallDetailEnabled,
} from './privateFeatures';
import {
  decodeProfileAvatarResponse,
  decodeProfileIdentityResponse,
  validateAvatarInput,
  type PrivateAvatarBlob,
} from './profileIdentity';
import { decodeShortfallDetailResponse, type ShortfallDetail } from './shortfallDetail';
import { decodeMovementDetailResponse } from './movementDetail';
import { decodeRestaurantResolution } from './restaurantResolution';
import { withPreparedMonetaryRequest, type MonetaryIntentHandle } from './idempotency';
import { guaranteeOutcome } from './paymentStatus';
import { loadSession, type SessionStateWitness, type StoredSession } from './storage';
import { decodeFacebookStartResponse } from './facebookAuthFlow';
import {
  aplicarConfigOcultar,
  decodeMesaOcultada,
  decodePagoOcultado,
  type MesaOcultada,
} from './ocultar';
import {
  aplicarConfigViajes,
  assertViajesHabilitado,
  decodeDetalleViaje,
  decodeLecturaViaje,
  decodeAnticipacion,
  decodeMiembroQuitado,
  decodeFotoDeViaje,
  decodeGastoCargado,
  decodeInvitacionesAViajes,
  decodeListaDeViajes,
  decodeMarcaDeTransferencia,
  decodeRespuestaDeSalida,
  decodeResumenDeViaje,
  decodeRevisionDeTicket,
  decodeTicketCargado,
  decodeTicketCorregido,
  decodeTicketDelViaje,
  decodeVistaPreviaCierre,
  type AccionTransferencia,
  type CargarTicketPedido,
  type CorreccionDeTicket,
  type CrearViajePedido,
  type EditarViajePedido,
  type FotoDeViaje,
  type MiembroPedido,
  type DetalleViaje,
  type GastoManualPedido,
  type Duplicado,
  type InvitacionAViaje,
  type ListaDeViajes,
  type MarcaDeTransferencia,
  type ResumenDeViaje,
  type SeleccionPedido,
  type TicketCargado,
  type TicketDelViaje,
  type HojaDeCierre,
  type TipoEnviado,
} from './viajes';
import * as mockViajes from './mock/viajes';
import {
  decodeEscrituraDeNotas,
  decodePizarron,
  type Apartado,
  type EscrituraDeNotas,
  type PedidoDeEdicion,
  type PedidoDeNotaNueva,
  type Pizarron,
} from './viajesNotas';
import { decodeVisitasDeViajes, type PaginaDeVisitas } from './viajesVisitas';
import {
  aplicarConfigLinkDeInvitacion,
  assertLinkDeInvitacion,
  conReferido,
  decodeLinkDeInvitacion,
  type LinkDeInvitacion,
} from './linkDeInvitacion';
import * as mockLink from './mock/linkDeInvitacion';
import {
  aplicarConfigFotoDelTicket,
  negociacionDeFoto,
  PARAMETRO_FOTO_DEL_TICKET,
  valorDeLaNegociacion,
} from './fotoDelTicket';
import { aplicarConfigOcrPaginas, capacidadOcrPaginas, rechazoLocalDePartes } from './ocrPaginas';
import {
  RUTA_CONSENTIMIENTO, RUTA_CONSENTIMIENTOS, RUTA_GRANT, RUTA_REVOKE, aplicarConfigSugerencias, capacidadOpcional,
  confirmarConsentimiento, decodeConsentimiento, decodeConsentimientosOpcionales, decodeSugerenciaDeDividir, rutaDeSugerencia,
  type ConsentimientosOpcionales, type EstadoDeConsentimiento, type FinalidadOpcional, type SugerenciaDeDividir,
} from './sugerencias';
import * as mockSugerencias from './mock/mockSugerencias';
import { conFotoDelTicketDeViajeMock, conFotoEnLasVisitasMock, conFotoEnLosTicketsDelViajeMock } from './mock/fotoDelTicketMock';
import {
  applyUsernameConfig,
  decodeEstadoUsername,
  decodeResultadosArroba,
  decodeSugerencia,
  type EstadoUsername,
  type ResultadoArroba,
} from './username';
import {
  decodeGoogleLinkRedirectStart,
  decodeGoogleLinkResponse,
  decodeLinkedProvidersResponse,
  socialAuthSnapshot,
  type GoogleContinueLinkRequest,
  type GoogleContinueRequest,
  type GoogleRedirectSignupRequest,
  type GoogleLinkRedirectCompleteRequest,
  type GoogleLinkRequest,
  type GoogleLinkResult,
  type LinkedProvider,
} from './socialAuth';
import {
  decodeRecoveryCompleteResponse,
  decodeRecoveryRequestResponse,
} from './recoveryFlow';
import { confirmCardPayment } from './stripe';
import { ultimoVisto } from './ultimoVisto';
import { recordarViajesAbiertos } from './viajesDeHoy';
import {
  decodeCancelarSolicitud,
  decodeDecisionDelTitular,
  decodePedirUnirse,
  decodeSolicitudesDeLaMesa,
  decodeSolicitudPropia,
  type RespuestaAlPedir,
  type SolicitudParaElTitular,
  type SolicitudPropia,
} from './joinRequests';
import { createMesaResponse, payMesaResponse, topupCardResponse, topupOxxoResponse, topupStatusResponse, transferResponse, type PayMesaExpectation, type TransferExpectation } from './moneyGuards';
import type {
  AcceptInvitationLinkResponse,
  AppConfig,
  BalanceResponse,
  AttachPaymentMethodResponse,
  MeResponse,
  LegalAcceptanceRequest,
  LegalAcceptanceResponse,
  NotificationPreferencesPut,
  NotificationPreferencesResponse,
  LegalTextKind,
  LegalTextResponse,
  RestaurantResponse,
  RestaurantResolutionRequest,
  RestaurantResolutionResponse,
  LockFractionRequest,
  ClabeResponse,
  CreateInvitationResponse,
  CreateSetupIntentResponse,
  CreateMesaRequest,
  CreateMesaResponse,
  MesaCreationLookup,
  CreateTransferRequest,
  CreateTransferResponse,
  FriendRequestCreatedResponse,
  FacebookCompleteRequest,
  FacebookRegisterStartRequest,
  FacebookStartResponse,
  FriendsResponse,
  GroupDetailResponse,
  GoogleRegisterRequest,
  GroupsResponse,
  IncomingFriendRequestsResponse,
  LockItemsResponse,
  MesaDetailResponse,
  NotificationsResponse,
  OcrResponse,
  OpenMesasResponse,
  OutgoingFriendRequestsResponse,
  PayMesaRequest,
  PayMesaResponse,
  PaymentMethodsResponse,
  ProfileAvatarResponse,
  ProfileIdentityResponse,
  RecoveryCompleteResponse,
  RecoveryRequestResponse,
  PendingInvitationsResponse,
  RegisterRequest,
  StatsResponse,
  TopupCardResponse,
  TopupOxxoResponse,
  TopupStatusResponse,
  TransfersResponse,
  WalletTransactionsResponse,
  HistoryResponse,
  InformativeSelectionResponse,
  ReplaceInformativeSelectionRequest,
  MovementDetailResponse,
} from './types';

export type { UploadProgress } from './http';

/**
 * Fachada única de datos (mismo patrón que el dashboard frontend): las
 * pantallas importan SOLO de acá. VITE_MOCK=1 elige el adaptador mock con
 * los mismos shapes; pasar a backend real no toca ninguna vista.
 *
 * `guestToken`: si viene, la request va como invitado (sin sesión). En el
 * mock decide la identidad; en real usa X-Guest-Token.
 */

export const IS_MOCK: boolean = import.meta.env.VITE_MOCK === '1';

/**
 * Riel saldo PayMe: **APAGADO en real y mock**, y desde OLA 5D **el que lo
 * declara apagado es el BACKEND**.
 *
 * Acá había una constante `WALLET_RAIL_ENABLED = false`. Se eliminó a
 * propósito, y la eliminación es media corrección: mientras existiera, alguien
 * podía leerla en vez de leer la capability, y un deploy de este front con otro
 * valor reencendía el riel sin que el backend se enterara. Sacarla convierte
 * esa omisión silenciosa en un error de compilación en cada consumidor.
 *
 * El estado vive en `./walletRail`: `useWalletRail()` en pantallas,
 * `readWalletRail()` para la lógica pura. Lee `GET /api/config` →
 * `features.wallet_rail` y **falla cerrado**.
 *
 * **Nada se borra.** Pantallas, adaptadores, tipos, schema e historia siguen
 * DURMIENTES: `TopupScreen` y `TransferScreen` siguen en el árbol, los ocho
 * métodos del riel siguen en esta fachada, y `payment_type: 'wallet'` sigue
 * siendo legal en los decoders porque el contrato del backend lo conserva.
 */


/**
 * G-01 (v2.21): el restaurante llega por el QR de la mesa — `?r=<uuid>` en la
 * URL (query directa o dentro del hash, igual que el flag demo). Se evalúa UNA
 * vez al cargar; CreateMesaFlow lo resuelve contra GET /restaurants/:id.
 */
function readQrRestaurant(): string | null {
  if (typeof window === 'undefined') return null;
  const direct = new URLSearchParams(window.location.search).get('r');
  if (direct) return direct;
  const hash = window.location.hash;
  const q = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
  return new URLSearchParams(q).get('r');
}

export const QR_RESTAURANT_ID: string | null = readQrRestaurant();


/**
 * Techo del multipart del OCR, espejado de `routes/ocr.js:49`
 * (`limits: { fileSize: 8 * 1024 * 1024 }` → 413 `image_too_large`).
 *
 * Se exporta porque la pantalla de Escanear (§1.6) tiene que avisar del límite
 * ANTES de subir: con mala señal, mandar 12 MB para que el backend los rechace
 * es un minuto perdido en la mesa. La guarda de abajo se conserva igual — el
 * adaptador no confía en que la pantalla haya mirado.
 */
export const MAX_TICKET_IMAGE_BYTES = 8 * 1024 * 1024;

/**
 * D484 · D486 · las fotos de un escaneo, validadas como las validaría el dueño:
 * cada una de 1 byte a 8 MiB; con dos o más, la capacidad `ocr_pages` encendida
 * y dentro de sus topes (`max_pages`, `max_total_bytes`, del dueño). La pantalla
 * ya los mira antes; esta es la segunda capa.
 */
function partesDelEscaneo(image: Blob | readonly Blob[] | undefined): readonly Blob[] {
  // `Array.isArray` y no `instanceof Blob`: una foto que no es un Blob de este realm igual es UNA foto.
  const fotos: readonly Blob[] = image === undefined ? [] : Array.isArray(image) ? image as readonly Blob[] : [image as Blob];
  if (fotos.length === 0 || fotos.some((f) => f.size <= 0 || f.size > MAX_TICKET_IMAGE_BYTES)) {
    throw new Error('scanTicket requiere una imagen de hasta 8 MiB');
  }
  if (fotos.length > 1) {
    const capacidad = capacidadOcrPaginas();
    if (!capacidad) throw new Error('ocr_pages_not_available');
    const rechazo = rechazoLocalDePartes(fotos.map((f) => f.size), capacidad);
    if (rechazo) throw new Error(rechazo === 'muchas_partes' ? 'too_many_pages' : 'pages_too_large');
  }
  return fotos;
}

/**
 * La ESCRITURA de una vinculación no existe en la fachada con la capability
 * apagada, igual que las operaciones de `profile_identity`: la pantalla la
 * oculta, y esto es la segunda capa para que ningún otro camino la dispare.
 * La lectura de `linked-providers` no se gatea: el dueño la sirve sólo por
 * sesión y es un dato de la propia cuenta.
 */
function assertGoogleLinkingEnabled(): void {
  if (!socialAuthSnapshot().google.linking) throw new Error('google_linking_not_available');
}

/** AF-VINCULAR-GOOGLE · sin la capability, las dos rutas no existen en el dueño (404). */
function assertGoogleLinkRedirectEnabled(): void {
  if (!socialAuthSnapshot().googleRedirectLink.enabled) throw new Error('google_link_redirect_not_available');
}

/** D787 · dueño AB 2502fab9, routes/friends.js:142–157. Sólo memoria. */
export interface BlockedUser {
  readonly id: string;
  readonly payme_id: string | null;
  readonly first_name: string;
  readonly last_name: string;
  readonly full_name: string;
  readonly username?: string | null;
  readonly blocked_at: string;
}
export interface BlockedUsersResponse { readonly blocked: BlockedUser[] }

/** Proyección cerrada: campos ajenos al contrato nunca llegan a la pantalla. */
export function decodeBlockedUsers(value: unknown): BlockedUsersResponse {
  const invalid = (): never => { throw new Error('contract_response_invalid:friends/blocked'); };
  if (!value || typeof value !== 'object' || !('blocked' in value) || !Array.isArray(value.blocked)) return invalid();
  return { blocked: value.blocked.map((entry: unknown): BlockedUser => {
    if (!entry || typeof entry !== 'object') return invalid();
    const p = entry as Record<string, unknown>;
    if (typeof p.id !== 'string' || !p.id || (p.payme_id !== null && typeof p.payme_id !== 'string')
      || typeof p.first_name !== 'string' || typeof p.last_name !== 'string' || typeof p.full_name !== 'string'
      || typeof p.blocked_at !== 'string' || !Number.isFinite(Date.parse(p.blocked_at))
      || ('username' in p && p.username !== null && typeof p.username !== 'string')) return invalid();
    return {
      id: p.id, payme_id: p.payme_id, first_name: p.first_name, last_name: p.last_name,
      full_name: p.full_name, blocked_at: p.blocked_at,
      ...('username' in p ? { username: p.username as string | null } : {}),
    };
  }) };
}

export interface Api {
  /**
   * `GET /api/config`. Público (sin sesión) y de solo lectura. Lo consume
   * `walletRail.ts` para la capability del riel saldo.
   *
   * Pasa por la fachada —y no por un `fetch` suelto— para que el mock recorra
   * EL MISMO camino: un mock que se saltee la capability no la respetaría, la
   * ignoraría, y volvería a enseñar el comportamiento que se eliminó.
   */
  getConfig(): Promise<AppConfig>;
  getFotoPerfilNoAmigos(expectedSession: StoredSession): Promise<PermisoFoto>;
  grantFotoPerfilNoAmigos(aviso: LegalTextResponse['legal_text'], expectedSession: StoredSession): Promise<PermisoFoto>;
  revokeFotoPerfilNoAmigos(expectedSession: StoredSession): Promise<PermisoFoto>;
  /**
   * n420 · los permisos opcionales `sugerencias` y `analisis_interno` (D415, D417, D426). Sólo se piden con su
   * capacidad anunciada en `/config` (`./sugerencias.ts`); con ella apagada nadie los llama.
   */
  getConsentimiento(finalidad: FinalidadOpcional, expectedSession: StoredSession): Promise<EstadoDeConsentimiento>;
  /** O1 · la lista, para Configuración: un solo pedido para las dos finalidades, con la capacidad anunciada. */
  getConsentimientosOpcionales(expectedSession: StoredSession): Promise<ConsentimientosOpcionales>;
  grantConsentimiento(finalidad: FinalidadOpcional, aviso: LegalTextResponse['legal_text'], expectedSession: StoredSession): Promise<EstadoDeConsentimiento>;
  revokeConsentimiento(finalidad: FinalidadOpcional, expectedSession: StoredSession): Promise<EstadoDeConsentimiento>;
  /** n420 · `GET /api/sugerencias/dividir` (AB-2): sólo con la capacidad encendida y el permiso otorgado. */
  getSugerenciaDividir(restaurantId: string | null, expectedSession: StoredSession): Promise<SugerenciaDeDividir>;
  /** Aviso vigente que debe ponerse a disposición antes del alta. Público. */
  getPrivacyNotice(): Promise<LegalTextResponse>;
  /**
   * LEGAL-3.0.0 (AF1) · cualquier texto legal público por su `kind`. Los
   * Términos y el aviso simplificado se leen por acá cuando el dueño los sirva;
   * `getPrivacyNotice` conserva su camino literal.
   */
  getLegalText(kind: LegalTextKind): Promise<LegalTextResponse>;
  /**
   * LEGAL-3.0.0 (AF1) · estado de aceptación del paquete legal vigente
   * (`GET /api/legal/acceptance`, con sesión). Con el paquete apagado en el
   * dueño: `{required:false, aviso:null, terminos:null}`. La puerta llega en AF2.
   */
  getLegalAcceptance(expectedSession: StoredSession): Promise<LegalAcceptanceResponse>;
  /**
   * AF2 · Configuración › Notificaciones (E1 del dueño, v2.128.0): sólo correo.
   * Privado: `no-store`, `Vary: Authorization`, sin ETag, como el aviso de foto.
   */
  getNotificationPreferences(expectedSession: StoredSession): Promise<NotificationPreferencesResponse>;
  /** `PUT` de uno o más ítems editables; responde el DTO completo. */
  putNotificationPreferences(body: NotificationPreferencesPut, expectedSession: StoredSession): Promise<NotificationPreferencesResponse>;
  /** `POST /api/legal/acceptance`: acepta el par vigente con la declaración 18+. Idempotente. */
  acceptLegal(acceptance: LegalAcceptanceRequest, expectedSession: StoredSession): Promise<LegalAcceptanceResponse>;
  // auth
  login(email: string, password: string): Promise<StoredSession>;
  register(data: RegisterRequest): Promise<StoredSession>;
  googleLogin(idToken: string): Promise<StoredSession>;
  /**
   * AF-GOOGLE-REDIRECT · v2.136.0 · canje del código de un solo uso con el que
   * vuelve «Entrar» con Google en la misma pestaña. Misma respuesta que
   * `google/login`, y la sesión se guarda igual.
   */
  /** D268 · S-02 · con el `verifier` del par si el ingreso empezó con `entrar:<challenge>`. */
  googleRedirectRedeem(code: string, verifier?: string): Promise<StoredSession>;
  googleRegister(data: GoogleRegisterRequest): Promise<StoredSession>;
  /**
   * AF-17 · v2.92.0 · «Continuar con Google» entra o crea la cuenta en un toque.
   * Sólo con `features.google_continue.supported`; sin ella, `googleLogin` y
   * `googleRegister` como en 0.167.0.
   */
  googleContinue(data: GoogleContinueRequest): Promise<{ readonly created: boolean; readonly sesionNueva?: StoredSession }>;
  /** AF-GOOGLE-ALTA-REDIRECT · canje del alta en la misma pestaña (wire D102 §5). */
  googleRedirectSignup(data: GoogleRedirectSignupRequest): Promise<{ readonly created: boolean; readonly sesionNueva?: StoredSession }>;
  /** AF-17 · completa un `409 link_required` con la contraseña de la cuenta. */
  googleContinueLink(data: GoogleContinueLinkRequest): Promise<{ readonly created: boolean }>;
  /**
   * AF-09 · D-LOGIN-1 «Vincular desde la cuenta». Las dos exigen la sesión de
   * ESA cuenta: el dueño nunca responde por otra, ni por parámetro.
   */
  getLinkedProviders(expectedSession: StoredSession): Promise<readonly LinkedProvider[]>;
  googleLink(data: GoogleLinkRequest, expectedSession: StoredSession): Promise<GoogleLinkResult>;
  /**
   * AF-VINCULAR-GOOGLE · decisión 107 · vincular en la misma pestaña (v2.141.0):
   * `start` devuelve el `state` `vincular:` del botón; `complete` vincula con la
   * contraseña, con la MISMA respuesta que `googleLink`.
   */
  googleLinkRedirectStart(expectedSession: StoredSession): Promise<string>;
  googleLinkRedirectComplete(
    data: GoogleLinkRedirectCompleteRequest,
    expectedSession: StoredSession,
  ): Promise<GoogleLinkResult>;
  facebookLoginStart(): Promise<FacebookStartResponse>;
  facebookRegisterStart(data: FacebookRegisterStartRequest): Promise<FacebookStartResponse>;
  facebookLoginComplete(
    data: FacebookCompleteRequest,
    expectedStateWitness: SessionStateWitness,
  ): Promise<StoredSession>;
  facebookRegisterComplete(
    data: FacebookCompleteRequest,
    expectedStateWitness: SessionStateWitness,
  ): Promise<StoredSession>;
  requestEmailChange(newEmail: string, currentPassword: string, expectedSession: StoredSession): Promise<void>;
  confirmEmailChange(token: string): Promise<void>;
  requestRecovery(email: string): Promise<RecoveryRequestResponse>;
  completeRecovery(token: string, newPassword: string): Promise<RecoveryCompleteResponse>;
  logout(): Promise<void>;
  restoreSession(): StoredSession | null;
  onSessionExpired(cb: (() => void) | null): void;
  /** AF2 · LEGAL-3.0.0: el dueño contestó 428 `legal_acceptance_required` (AB2); la app abre la puerta. */
  onLegalAcceptanceRequired(cb: (() => void) | null): void;
  /** AF-USUARIO-ARROBA · el dueño contestó 428 `username_required`; la app abre la pantalla del @. */
  onUsernameRequired(cb: (() => void) | null): void;
  /**
   * AF-USUARIO-ARROBA · decisión 93 · el @ propio (`docs/USERNAME_D93_WIRE.md`
   * §4). Sólo se llaman con `features.username.enabled`; apagado, el dueño las
   * sirve como 404.
   */
  getUsername(expectedSession: StoredSession): Promise<EstadoUsername>;
  getUsernameSuggestion(expectedSession: StoredSession): Promise<string | null>;
  putUsername(username: string, expectedSession: StoredSession): Promise<EstadoUsername>;
  /** Búsqueda por prefijo del @ (§5): hasta 5 resultados, nunca el mail. */
  searchUsernames(q: string, expectedSession: StoredSession): Promise<ResultadoArroba[]>;
  /** Foto de un resultado, con la regla de n164 del dueño; toda denegación es el mismo 404. */
  getUsernameAvatar(username: string, expectedSession: StoredSession): Promise<PrivateAvatarBlob>;
  /** Perfil propio (G-02, v2.20) — hidrata sesiones persistidas sin `user`. */
  getMe(): Promise<MeResponse>;
  /** GET propio estricto, sólo detrás de `profile_identity`. */
  getProfileIdentity(expectedSession: StoredSession): Promise<ProfileIdentityResponse>;
  updateProfileIdentity(
    name: { first_name: string; last_name: string },
    expectedSession: StoredSession,
  ): Promise<ProfileIdentityResponse>;
  getProfileAvatar(expectedSession: StoredSession): Promise<PrivateAvatarBlob>;
  putProfileAvatar(
    image: Blob,
    expectedRevision: string | null,
    expectedSession: StoredSession,
  ): Promise<ProfileAvatarResponse>;
  deleteProfileAvatar(expectedRevision: string, expectedSession: StoredSession): Promise<void>;
  /** Resolver el uuid del QR de la mesa (G-01, v2.21). Público, 404 si no está activo. */
  getRestaurant(id: string): Promise<RestaurantResponse>;
  /** Identidad del ticket → restaurante público o registro privado record-only. */
  resolveRestaurant(req: RestaurantResolutionRequest): Promise<RestaurantResolutionResponse>;
  // cuenta
  getBalance(): Promise<BalanceResponse>;
  getWalletTransactions(): Promise<WalletTransactionsResponse>;
  /**
   * Pagos propios en mesas (GET /account/history). OJO: el backend pagina
   * con limit default 20 (máx 100) — para agregados (la torta de Cuenta)
   * pedir `from` + `limit`, no la primera página pelada.
   */
  getHistory(params?: { from?: string; to?: string; limit?: number; offset?: number }): Promise<HistoryResponse>;
  /**
   * AF-24 · «Tus mesas» · `GET /api/mesas/mine`. Sólo las mesas propias, de a
   * `limit` (dueño: 20 por defecto, 50 máximo) con el cursor opaco del dueño.
   */
  getMyMesas(params?: { cursor?: string; limit?: number; detail?: 'items' }): Promise<PaginaMisMesas>;
  /** Detalle de UN pago propio; el backend vuelve a validar `user_id`. */
  getMovement(id: string): Promise<MovementDetailResponse>;
  // mesas
  getOpenMesas(): Promise<OpenMesasResponse>;
  getMesa(code: string, guestToken?: string): Promise<MesaDetailResponse>;
  getInformativeSelection(code: string): Promise<InformativeSelectionResponse>;
  replaceInformativeSelection(code: string, req: ReplaceInformativeSelectionRequest): Promise<InformativeSelectionResponse>;
  /**
   * AF-VIAJES · `opciones.viaje`: el escaneo de un ticket dentro de un viaje
   * pide `trip_version=1` (la huella del duplicado y la fecha impresa).
   */
  /**
   * D484 · D486 · `image` puede ser la lista de las partes de un ticket largo,
   * en el orden del papel. Con una sola, o sin la capacidad `ocr_pages`, el
   * pedido de siempre (`image`); con dos o más y la capacidad encendida,
   * `pages_version=1` y el campo `images` repetido.
   */
  scanTicket(
    image?: Blob | readonly Blob[],
    onUploadProgress?: (progress: UploadProgress) => void,
    opciones?: { readonly viaje?: boolean },
  ): Promise<OcrResponse>;
  createMesa(req: CreateMesaRequest, intent: MonetaryIntentHandle): Promise<CreateMesaResponse>;
  /**
   * ORDEN 2A · `GET /mesas/creations/:idempotency_key` (backend v2.47.0).
   * La evidencia EXACTA de una apertura ambigua. **De solo lectura: no mueve
   * un centavo ni crea una segunda mesa.** Diagnóstico; la acción es aparte.
   */
  getMesaCreation(idempotencyKey: string, payloadHash?: string): Promise<MesaCreationLookup>;
  /** Mock: simula la confirmación 3DS de la garantía. En T7: Stripe.js. */
  /** @param connectedAccountId v2.24: si el hold vive en la cuenta del restaurante. */
  confirmGuarantee3ds(
    code: string,
    clientSecret: string,
    connectedAccountId?: string,
  ): Promise<{ status: string; outcome: 'success' | 'definitive' | 'ambiguous'; error?: string }>;
  lockItems(code: string, items: LockFractionRequest[], guestToken?: string, closureConfirmation?: SelectionClosureConfirmation): Promise<LockItemsResponse>;
  /** AF-25 · n80 · suelta lo propio no pagado; `[]` si no había nada que soltar. */
  releaseItems(code: string, itemIds: readonly string[]): Promise<readonly ConsumoSoltado[]>;
  /**
   * D1031 · C353 · `GET /api/mesas/:code/items/share` (`contract/mesa-reparto-v1.json`): el padrón completo por
   * iniciales (sin el tope de 12 de `mesa.members`) y lo que otra cuenta le asignó a quien mira. Con sesión: un
   * invitado por link no reparte. Una forma fuera del contrato rechaza con `reparto_response_malformed`.
   */
  getReparto(code: string): Promise<RepartoLeido>;
  /**
   * D1031 · C353 · `POST /api/mesas/:code/items/share`: reparte un plato en partes entre personas del padrón.
   * Se escribe enseguida (D1066). El reintento manda el MISMO cuerpo con la MISMA clave; la confirmación de
   * cierre (D450) también, más `closureConfirmation`. Sólo detrás de `CORTE.pagosCortados`.
   */
  repartirPlato(code: string, cuerpo: CuerpoDeReparto, closureConfirmation?: SelectionClosureConfirmation): Promise<AcuseDeReparto>;
  /** AF-34 · n98 · el organizador cierra la mesa sin garantía. La confirmación la pide la pantalla. */
  closeMesa(code: string): Promise<MesaCerrada>;
  /**
   * D344 · `PUT /api/mesas/:code/tip`: la propina de la mesa, sólo el
   * organizador, en la mesa sin garantía abierta y con el dinero apagado.
   * `null` vuelve a «sin fijar». Devuelve lo que quedó guardado. El reintento lo
   * maneja `propinaDeLaMesa.ts`; acá va un pedido por llamada.
   */
  fijarPropinaDeLaMesa(code: string, setting: TipSetting | null, timeoutMs?: number): Promise<TipSetting | null>;
  /**
   * AF-BORRAR-MESAS · D238/D239 · borrar de la app una mesa terminada
   * (`PUT /mesas/:code/hidden`, `{ include_history }`) y deshacerlo (`DELETE`).
   * Es ocultar por persona: el servidor conserva todo.
   */
  ocultarMesa(code: string, incluirHistorial: boolean): Promise<MesaOcultada>;
  mostrarMesa(code: string): Promise<MesaOcultada>;
  /** AF-BORRAR-MESAS · borrar de la app un pago del historial y deshacerlo. */
  ocultarPago(id: string): Promise<void>;
  mostrarPago(id: string): Promise<void>;
  /**
   * AF-25 · n72 · quiénes se sumaron. SÓLO el organizador: a un no-organizador
   * la pantalla ni lo pide (403 `not_mesa_organizer`).
   */
  getMesaParticipants(code: string): Promise<readonly Participante[]>;
  /**
   * AF-32 · v2.110.0 · la foto de alguien que se sumó, sólo para el organizador.
   * Con sesión, `private, no-store`, JPEG: el mismo canal validado que la foto
   * propia. 404 `avatar_not_found` para todo lo demás.
   */
  getParticipantAvatar(code: string, participantId: string, expectedSession: StoredSession): Promise<PrivateAvatarBlob>;
  /**
   * D219 · D223 · unirse con el código (contrato `mesa-join-requests/v1`).
   * Quien pide: pedir, consultar y cancelar. El titular: listar, aceptar y
   * rechazar. Claves exactas en cada respuesta (`joinRequests.ts`).
   */
  requestJoin(code: string): Promise<RespuestaAlPedir>;
  getJoinRequest(id: string): Promise<SolicitudPropia>;
  cancelJoinRequest(id: string): Promise<void>;
  getMesaJoinRequests(code: string): Promise<readonly SolicitudParaElTitular[]>;
  acceptJoinRequest(code: string, id: string): Promise<void>;
  rejectJoinRequest(code: string, id: string): Promise<void>;
  payMesa(code: string, req: PayMesaRequest, guestToken: string | undefined, expectation: PayMesaExpectation, intent: MonetaryIntentHandle): Promise<PayMesaResponse>;
  createInvitation(code: string, idempotencyKey: string): Promise<CreateInvitationResponse>;
  /** Invitación in-app a un amigo por payme_id (solo el organizador; el backend resuelve el uuid). */
  inviteFriend(code: string, paymeId: string, idempotencyKey: string): Promise<CreateInvitationResponse>;
  // topup (A-3)
  topupOxxo(amountCents: number, intent: MonetaryIntentHandle): Promise<TopupOxxoResponse>;
  topupCard(
    amountCents: number,
    paymentMethodId: string,
    intent: MonetaryIntentHandle,
  ): Promise<TopupCardResponse>;
  getTopup(id: string, expectedAmountCents: number, expectedMethod: 'oxxo' | 'card' | 'spei'): Promise<TopupStatusResponse>;
  getClabe(): Promise<ClabeResponse>;
  // transfers
  createTransfer(req: CreateTransferRequest, expectation: TransferExpectation, intent: MonetaryIntentHandle): Promise<CreateTransferResponse>;
  listTransfers(): Promise<TransfersResponse>;
  // payment methods
  getPaymentMethods(): Promise<PaymentMethodsResponse>;
  setDefaultPaymentMethod(id: string): Promise<void>;
  removePaymentMethod(id: string): Promise<void>;
  /** POST /payment-methods/setup-intent → client_secret para Stripe Elements. */
  createSetupIntent(idempotencyKey: string, expectedSession?: StoredSession): Promise<CreateSetupIntentResponse>;
  /** POST /payment-methods: registra el `pm_…` ya confirmado con Stripe. */
  attachPaymentMethod(stripePaymentMethodId: string, setAsDefault?: boolean, expectedSession?: StoredSession): Promise<AttachPaymentMethodResponse>;
  // notificaciones e invitaciones in-app
  getNotifications(): Promise<NotificationsResponse>;
  getShortfallDetail(
    mesaCode: string,
    expectedShortfallCents: number,
    expectedSession: StoredSession,
  ): Promise<ShortfallDetail>;
  getUnreadCount(): Promise<{ unread_count: number }>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
  /**
   * E174-2 · decisión 174 · `DELETE /notifications/{id}` → `{ deleted: true }`.
   * 404 `notification_not_found` si no existe o no es tuya.
   */
  deleteNotification(id: string): Promise<void>;
  /** E174-2 · App Backend v2.148.0 · `DELETE /notifications` → `{ deleted_count }`, también 0. */
  deleteAllNotifications(): Promise<{ deleted_count: number }>;
  /**
   * E174-3 · App Backend v2.148.0 · la foto de quien invita, por el id de TU
   * notificación `invitation_received`. Se pide sólo con
   * `payload.has_inviter_avatar === true`. Cualquier denegación es el mismo 404.
   */
  getInviterAvatar(notificationId: string, expectedSession: StoredSession): Promise<PrivateAvatarBlob>;
  /**
   * E174-3B · App Backend v2.149.0 · la misma foto, por el id de la INVITACIÓN
   * de `GET /invitations` (tarjeta «Te invitaron» y burbuja de Inicio). Se pide
   * sólo con `has_inviter_avatar === true`; toda denegación es el mismo 404.
   */
  getInvitationInviterAvatar(invitationId: string, expectedSession: StoredSession): Promise<PrivateAvatarBlob>;
  getPendingInvitations(): Promise<PendingInvitationsResponse>;
  acceptInvitation(id: string): Promise<{ accepted: boolean }>;
  /**
   * CIERRE DEL PAGO SIN CUENTA (v2.32.0) · canjea el token de un link por una
   * INSCRIPCIÓN. **Requiere sesión**: es el único camino nuevo para sumarse a
   * una mesa por link.
   *
   * El link es MULTIUSO, así que canjearlo no lo consume para los demás.
   * Canjear dos veces es idempotente: deja una sola inscripción activa.
   *
   * Errores del contrato: `400 invitation_token_required` · `401` sin sesión ·
   * `403 invitation_link_not_valid` · `503 invitation_link_unavailable`.
   * Los CUATRO motivos de rechazo —inválido, vencido, cancelado y
   * supersedido— comparten el 403 a propósito: distinguirlos le diría a un
   * desconocido si una mesa existe. El front no debe inventar copy que los
   * separe (misma doctrina que el 202 ciego de `addFriend`).
   */
  acceptInvitationLink(token: string): Promise<AcceptInvitationLinkResponse>;
  /**
   * AF-5 · D629 · D676 · `POST /api/invitations/link-preview`, sin enviar la sesión desde la app: el token va en el
   * cuerpo, nunca en la URL. Devuelve la respuesta CRUDA: la lee `vistaPreviaDelLink` (`./vistaPreviaDelLink.ts`), con
   * el decodificador estricto, la capacidad `features.link_preview` y el plazo de 1,5 s. No canjea nada (D583).
   */
  getVistaPreviaDelLink(token: string): Promise<unknown>;
  // stats
  /** AF-31 · con `period`, `?period=` (dueño v2.106.0); sin él, el mes en curso. */
  getStats(period?: ClavePeriodo): Promise<StatsResponse>;
  /** AF-29 · n165 · «Tus restaurantes» (2b). 404 = backend anterior. */
  getStatsRestaurants(period?: ClavePeriodo, conFoto?: boolean): Promise<TusRestaurantes>;
  /** AF-31 · n166 · «Qué comes» por platos (2c). 404 = backend anterior. */
  getStatsDishes(period?: ClavePeriodo): Promise<PlatosDelPeriodo>;
  /** AF-31 · n167 · «Evolución» (2f): los últimos 6 meses, sin parámetros. */
  getStatsEvolution(): Promise<Evolucion>;
  /** AF-32 · «por momento del día» (2e). 404 = backend anterior. */
  getStatsDayparts(period?: ClavePeriodo): Promise<MomentosDelPeriodo>;
  /** AF-38 · n168 · «por ingrediente» (2d). 404 = backend anterior. */
  getStatsIngredients(period?: ClavePeriodo): Promise<IngredientesDelPeriodo>;
  /**
   * D550/D553/D554 · el agente gastronómico, E1 (`./agente.ts`, contrato `agente-e1-v1`, App Backend 2.208.0).
   * Apagado en el dueño: 404 en todo menos `estado`. «Para vos» y «cerca» exigen además el permiso `recomendaciones`.
   */
  getEstadoDelAgente(expectedSession: StoredSession): Promise<EstadoDelAgente>;
  getParaVos(expectedSession: StoredSession): Promise<ParaVos>;
  /** La ubicación ya redondeada, en el CUERPO del POST. No se guarda. */
  postCerca(ubicacion: Ubicacion, expectedSession: StoredSession): Promise<Cerca>;
  getPresupuesto(expectedSession: StoredSession): Promise<PresupuestoDelMes>;
  putPresupuesto(montoCents: number, expectedSession: StoredSession): Promise<PresupuestoDelMes>;
  /** Vuelve al promedio automático. */
  deletePresupuesto(expectedSession: StoredSession): Promise<PresupuestoDelMes>;
  getCalificacionDeMesa(code: string, expectedSession: StoredSession): Promise<CalificacionDeMesa | null>;
  putCalificacionDeMesa(code: string, estrellas: number, expectedSession: StoredSession): Promise<CalificacionDeMesa>;
  // social
  getFriends(): Promise<FriendsResponse>;
  getBlockedUsers(): Promise<BlockedUsersResponse>;
  /** Estado privado del acuse específico de la audiencia de fotos entre amigos. */
  getFriendAvatarNotice(expectedSession: StoredSession): Promise<FriendAvatarNoticeState>;
  /** Único acto que registra el acuse: versión y hash efectivamente mostrados. */
  acknowledgeFriendAvatarNotice(
    acknowledgement: FriendAvatarNoticeAcknowledgement,
    expectedSession: StoredSession,
  ): Promise<FriendAvatarNoticeState>;
  /** JPEG privado; cualquier ausencia/denegación comparte el fallback 404 del dueño. */
  getFriendAvatar(friendId: string, expectedSession: StoredSession): Promise<PrivateAvatarBlob>;
  /**
   * C1/C2 (v2.29): ya NO crea amistad ni dice si la persona existe. Responde
   * 202 `{ requested: true }` en todos los casos. La UI no puede afirmar nada
   * sobre el destinatario.
   */
  addFriend(query: { email: string } | { payme_id: string } | { username: string }): Promise<FriendRequestCreatedResponse>;
  getIncomingFriendRequests(): Promise<IncomingFriendRequestsResponse>;
  getOutgoingFriendRequests(): Promise<OutgoingFriendRequestsResponse>;
  acceptFriendRequest(requestId: string): Promise<void>;
  rejectFriendRequest(requestId: string): Promise<void>;
  cancelFriendRequest(requestId: string): Promise<void>;
  blockUser(userId: string): Promise<void>;
  unblockUser(userId: string): Promise<void>;
  /** C5: puede dar 404 `friendship_not_found` si no había amistad. */
  removeFriend(friendId: string): Promise<void>;
  getGroups(): Promise<GroupsResponse>;
  getGroup(id: string): Promise<GroupDetailResponse>;
  createGroup(name: string, icon?: string): Promise<void>;
  addGroupMember(groupId: string, friendId: string): Promise<void>;
  removeGroupMember(groupId: string, friendId: string): Promise<void>;
  deleteGroup(groupId: string): Promise<void>;

  // ─── AF-VIAJES · D242 · App Backend 2.171.0 (`contract/viajes-v1.json`) ───
  // Sólo con `features.viajes` encendida: si no, no se pide nada.
  getViajes(estado: 'abiertos' | 'cerrados'): Promise<ListaDeViajes>;
  getInvitacionesAViajes(): Promise<InvitacionAViaje[]>;
  crearViaje(req: CrearViajePedido): Promise<DetalleViaje>;
  /**
   * D255-8 · «Agregar miembros» desde Configuración (`POST /api/viajes/:id/miembros`,
   * 1..19 como al crear). Quien ya es miembro o está invitado se ignora.
   */
  invitarAlViaje(id: string, miembros: readonly MiembroPedido[]): Promise<DetalleViaje>;
  /** D255 · `PATCH /api/viajes/:id`: nombre, fechas y color (cualquier miembro, con el viaje abierto). */
  editarViaje(id: string, cambios: EditarViajePedido): Promise<DetalleViaje>;
  /**
   * D256 · `DELETE /api/viajes/:id/tickets/:tid` (App Backend 2.175.0; hoy con `viaje_version=15`): elimina un ticket o un
   * gasto.
   * Pueden quien lo cargó o quien pagó, con el viaje abierto; devuelve el viaje con la cuenta recalculada.
   */
  eliminarTicketDeViaje(id: string, ticketId: string): Promise<DetalleViaje>;
  /**
   * D278-3 · D282-2 · `PATCH /api/viajes/:id/tickets/:tid` (App Backend 2.182.0; hoy con `viaje_version=15`): corrige un
   * ticket o un gasto ya cargado y devuelve el ticket corregido. Sin clave de idempotencia: el dueño es idempotente por contenido.
   */
  corregirTicketDeViaje(id: string, ticketId: string, pedido: CorreccionDeTicket): Promise<TicketDelViaje>;
  /** D255 · `PUT /api/viajes/:id/foto`: jpeg, png o webp, hasta 5 MiB; el dueño la re-codifica. */
  subirFotoDeViaje(id: string, foto: Blob): Promise<FotoDeViaje>;
  /** D255 · `DELETE /api/viajes/:id/foto`: 204, también si no había. */
  quitarFotoDeViaje(id: string, expectedSession: StoredSession): Promise<void>;
  /** D255 · `GET /api/viajes/:id/foto`, sólo con `has_photo`. Toda negativa es el mismo 404. */
  getFotoDeViaje(id: string, expectedSession: StoredSession): Promise<PrivateAvatarBlob>;
  getViaje(id: string): Promise<DetalleViaje>;
  subirPlanilla(archivo: File, hoja?: number, signal?: AbortSignal): Promise<VistaPlan>;
  getImportacion(imp: string, signal?: AbortSignal): Promise<VistaPlan>;
  cancelarImportacion(imp: string): Promise<void>;
  previsualizarItinerario(imp: string, pedido: PedidoPrevio, signal?: AbortSignal): Promise<Previo>;
  confirmarItinerario(id: string, imp: string, pedido: Confirmacion, signal?: AbortSignal): Promise<ResumenPlan>;
  queVisitar(id: string, pedido: PedidoVisita, signal?: AbortSignal, adulto?: boolean | null): Promise<Recorrido>;
  agregarActividad(id: string, pedido: AltaManual, signal?: AbortSignal): Promise<ItemPlan>;
  getItinerario(id: string, signal?: AbortSignal): Promise<Plan>;
  guardarActividad(id: string, item: string | null, campos: Edicion, signal?: AbortSignal): Promise<ItemPlan>;
  borrarActividad(id: string, item: string, signal?: AbortSignal): Promise<void>;
  planEnInicio(id: string, visible: boolean, signal?: AbortSignal): Promise<boolean>;
  marcarActividad(id: string, item: string, realizado: boolean, reloj: Reloj, signal?: AbortSignal): Promise<Plan>;
  aceptarViaje(id: string): Promise<DetalleViaje>;
  rechazarViaje(id: string): Promise<void>;
  actualizarAnticipacion(id: string, dias: number): Promise<number>;
  quitarMiembro(id: string, miembroId: string): Promise<void>;
  salirDeViaje(id: string): Promise<void>;
  /** ¿Este escaneo ya está en el viaje? (1k) `null` si no. */
  revisarTicketDeViaje(id: string, recibo: string): Promise<Duplicado | null>;
  cargarTicketDeViaje(id: string, req: CargarTicketPedido): Promise<TicketCargado>;
  /** D244 · App Backend 2.172.0 · un gasto a mano: lo pagó quien lo carga, en partes iguales entre `presentes`. */
  cargarGastoDeViaje(id: string, req: GastoManualPedido): Promise<TicketDelViaje>;
  /** D245 · la foto de un miembro, sólo con `has_avatar`. Toda negativa es el mismo 404. */
  getAvatarDeMiembroDeViaje(id: string, miembroId: string, expectedSession: StoredSession): Promise<PrivateAvatarBlob>;
  getTicketDeViaje(id: string, ticketId: string): Promise<TicketDelViaje>;
  elegirEnTicketDeViaje(id: string, ticketId: string, req: SeleccionPedido): Promise<TicketDelViaje>;
  marcarPresentesEnTicket(id: string, ticketId: string, presentes: readonly string[]): Promise<TicketDelViaje>;
  getCierreDeViaje(id: string): Promise<HojaDeCierre>;
  cerrarViaje(id: string, tipos?: readonly TipoEnviado[]): Promise<DetalleViaje>;
  marcarTransferenciaDeViaje(id: string, transferenciaId: string, accion: AccionTransferencia): Promise<MarcaDeTransferencia>;
  getResumenDeViaje(id: string): Promise<ResumenDeViaje>;
  /**
   * D290 · el pizarrón de notas (App Backend 2.183.0). `GET /api/viajes/:id/notas`: todos los apartados; marca mi visita
   * (apaga el punto de «nuevo»), también con el viaje cerrado. 🔴 Es texto de las personas: la fachada no lo guarda.
   */
  getNotasDeViaje(id: string): Promise<Pizarron>;
  /** D290 · `POST /api/viajes/:id/notas`: una nota o una lista mía, con su clave de idempotencia. Devuelve mi apartado. */
  crearNotaDeViaje(id: string, pedido: PedidoDeNotaNueva): Promise<EscrituraDeNotas>;
  /** D290 · `PATCH /api/viajes/:id/notas/:nid`: con la `version` que vi. Devuelve mi apartado. */
  editarNotaDeViaje(id: string, notaId: string, pedido: PedidoDeEdicion): Promise<Apartado>;
  /** D290 · `DELETE /api/viajes/:id/notas/:nid?version=N`. Devuelve mi apartado. */
  borrarNotaDeViaje(id: string, notaId: string, version: number): Promise<Apartado>;
  /** D290 · `PUT /api/viajes/:id/notas/:nid/items/:iid`: tildar es un estado (dos veces, un solo efecto). */
  tildarItemDeNota(id: string, notaId: string, itemId: string, tildado: boolean): Promise<Apartado>;
  /** D290 · `PUT /api/viajes/:id/notas/orden`: todas las mías, en el orden nuevo. La pantalla todavía no ordena. */
  ordenarNotasDeViaje(id: string, ids: readonly string[]): Promise<Apartado>;
  /**
   * D293 · `GET /api/viajes/visitas` (App Backend 2.184.0): mis tickets de restaurante, bar o café de mis viajes, para la
   * lista de Mesas. De a 20 (el default del dueño), con su cursor opaco.
   */
  getVisitasDeViajes(params?: { cursor?: string }): Promise<PaginaDeVisitas>;

  // ─── AF-LINK-DE-INVITACION · D252 · App Backend 2.173.0 (`contract/invitacion-personal-v1.json`) ───
  // Sólo con `features.invite_link` encendida: si no, no se pide nada.
  getLinkDeInvitacion(): Promise<LinkDeInvitacion>;
  /** «Cambiar mi link»: el anterior deja de valer. */
  cambiarLinkDeInvitacion(): Promise<LinkDeInvitacion>;
}

/** UUID v4 del navegador — para idempotency_key (8–100 chars por schema). */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

/** D1031 · C353 · la lectura del reparto, o el rechazo: nada fuera del contrato llega a la pantalla. */
function lecturaDeReparto(raw: unknown): RepartoLeido {
  const lectura = leerReparto(raw);
  if (!lectura) throw new Error('reparto_response_malformed');
  return lectura;
}

/** D1031 · C353 · el acuse tiene que ser el de ESTE plato: sin acuse válido no se dice «listo». */
function acuseDeReparto(raw: unknown, cuerpo: CuerpoDeReparto): AcuseDeReparto {
  const acuse = leerAcuseDeReparto(raw);
  if (!acuse || acuse.itemId !== cuerpo.item_id) throw new Error('reparto_response_malformed');
  return acuse;
}

/** D1031 · C353 · el cuerpo del POST: el mismo de la intención, más la confirmación de cierre sólo si la hay. */
function cuerpoDelReparto(cuerpo: CuerpoDeReparto, closureConfirmation?: SelectionClosureConfirmation): Record<string, unknown> {
  return {
    item_id: cuerpo.item_id,
    roster_revision: cuerpo.roster_revision,
    idempotency_key: cuerpo.idempotency_key,
    portions: cuerpo.portions.map((p) => ({ ...p })),
    ...(closureConfirmation && { closure_confirmation: closureConfirmation }),
  };
}

/**
 * ORDEN 2A · el 404 y el 409 de `GET /mesas/creations/:key` **son respuestas
 * del contrato, no fallas**: `not_found` y `payload_hash_conflict` traen su
 * cuerpo y su `outcome`. Sin esto, "no existe ninguna creación con tu clave"
 * llegaría a la pantalla como "no pudimos consultar", que es justo la
 * confusión que este endpoint viene a terminar.
 *
 * **Cualquier otro error se relanza**, y ahí sí el caller conserva el freeze:
 * un 401, un 500 o una red caída no dicen nada sobre la creación. Y un 404/409
 * cuyo cuerpo no decodifica tampoco se interpreta — se relanza el error
 * original, que es más honesto que fabricar un `not_found`.
 *
 * Vale para los dos rieles: `extractApiError` normaliza `HttpError` (real) y
 * `MockApiError` (mock) al mismo `{code, extra, status}`.
 */
function creacionDesdeError(err: unknown): MesaCreationLookup {
  const { extra, status } = extractApiError(err);
  if (status !== 404 && status !== 409) throw err;
  try {
    return mesaCreationResponse(extra);
  } catch {
    throw err;
  }
}

/** Una sola `GET /config` en vuelo: las capacidades que la piden a la vez comparten la respuesta. */
let configEnVuelo: Promise<AppConfig> | null = null;

const realApi: Api = {
  getFotoPerfilNoAmigos: async (s) => decodePermisoFoto(await httpPrivateJsonRequest<unknown>(
    FOTO_PATH, s, undefined, { requireAuthorizationVary: true },
  )),
  grantFotoPerfilNoAmigos: async (aviso, s) => {
    // Revalidar disponibilidad al gesto. El backend vuelve a validar edad, puertas y par bajo lock.
    if (!capacidadFoto(await realApi.getConfig()).enabled || !await verificarAvisoFoto(aviso)) {
      throw new Error('foto_consent_grant_unavailable');
    }
    return confirmarMutacionFoto(await httpPrivateJsonMutationRequest<unknown>(
      `${FOTO_PATH}/grant`, { notice_version: aviso.version, notice_hash: aviso.hash, channel: 'app' }, s,
      undefined, 'POST', { forbidEtag: false },
    ), true);
  },
  revokeFotoPerfilNoAmigos: async (s) => confirmarMutacionFoto(await httpPrivateJsonMutationRequest<unknown>(
    `${FOTO_PATH}/revoke`, {}, s, undefined, 'POST', { forbidEtag: false },
  ), false),
  getConsentimiento: async (f, s) => decodeConsentimiento(await httpPrivateJsonRequest<unknown>(
    RUTA_CONSENTIMIENTO[f], s, undefined, { requireAuthorizationVary: true },
  ), f),
  getConsentimientosOpcionales: async (s) => decodeConsentimientosOpcionales(await httpPrivateJsonRequest<unknown>(
    RUTA_CONSENTIMIENTOS, s, undefined, { requireAuthorizationVary: true },
  )),
  grantConsentimiento: async (f, aviso, s) => {
    // Revalidar la capacidad al gesto: apagada en el medio, no se otorga. El dueño vuelve a validar Aviso/mínimo y edad.
    if (!capacidadOpcional(f)?.enabled) throw new Error('consent_grant_unavailable');
    return confirmarConsentimiento(await httpPrivateJsonMutationRequest<unknown>(
      RUTA_GRANT[f], { notice_version: aviso.version, notice_hash: aviso.hash, channel: 'app' }, s,
      undefined, 'POST', { forbidEtag: false },
    ), f, true);
  },
  revokeConsentimiento: async (f, s) => confirmarConsentimiento(await httpPrivateJsonMutationRequest<unknown>(
    RUTA_REVOKE[f], {}, s, undefined, 'POST', { forbidEtag: false },
  ), f, false),
  getSugerenciaDividir: async (restaurantId, s) => decodeSugerenciaDeDividir(await httpPrivateJsonRequest<unknown>(
    rutaDeSugerencia(restaurantId), s,
  )),
  // AF-USUARIO-ARROBA · cada config que llega alimenta la capability del @:
  // así el @ no agrega una request propia (`./username.ts`).
  getConfig: () => {
    if (configEnVuelo) return configEnVuelo;
    configEnVuelo = (async () => {
      const config = await httpPublicRequest<AppConfig>('GET', '/config');
      applyUsernameConfig(config);
      // AF-BORRAR-MESAS · la capacidad de borrar de la app, sin request propia.
      aplicarConfigOcultar(config);
      // AF-VIAJES · la capacidad de Viajes, igual.
      aplicarConfigViajes(config);
      // AF-LINK-DE-INVITACION · la capacidad del link de invitación, igual.
      aplicarConfigLinkDeInvitacion(config);
      // AF-5 · la de la vista previa del link de la mesa, igual.
      aplicarConfigVistaPreviaDelLink(config);
      // D464 · D466 · la capacidad de la foto del ticket, igual (apagada hoy).
      aplicarConfigFotoDelTicket(config);
      // D484 · D486 · la de varias fotos por ticket, igual. No dice nada de la foto.
      aplicarConfigOcrPaginas(config);
      // n420 · las de sugerencias y análisis interno, igual (apagadas hoy).
      aplicarConfigSugerencias(config);
      return config;
    })().finally(() => { configEnVuelo = null; });
    return configEnVuelo;
  },
  getPrivacyNotice: async () => legalTextResponse(
    await httpPublicRequest<unknown>('GET', '/legal/aviso_privacidad'),
  ),
  getLegalText: async (kind) => legalTextResponse(
    await httpPublicRequest<unknown>('GET', `/legal/${encodeURIComponent(kind)}`), kind,
  ),
  // LEGAL-3.0.0 (AF1) · forma exacta publicada por App Backend - Opus para AB1
  // (DISENO_AB1.md §3): GET y POST comparten ruta y forma; con la bandera
  // apagada el GET responde `{required:false, aviso:null, terminos:null}`.
  getLegalAcceptance: async (expectedSession) => legalAcceptanceResponse(
    await httpRequest<unknown>('GET', '/legal/acceptance', undefined, expectedSession),
  ),
  getNotificationPreferences: async (expectedSession) => decodeNotificationPreferences(
    await httpPrivateJsonRequest<unknown>(
      '/notifications/preferences', expectedSession, 30_000,
      { requireAuthorizationVary: true, forbidEtag: true },
    ),
  ),
  putNotificationPreferences: async (body, expectedSession) => decodeNotificationPreferences(
    await httpPrivateJsonMutationRequest<unknown>(
      '/notifications/preferences', body, expectedSession, 30_000, 'PUT',
    ),
  ),
  acceptLegal: async (acceptance, expectedSession) => legalAcceptanceResponse(
    await httpRequest<unknown>('POST', '/legal/acceptance', acceptance, expectedSession),
  ),
  login: (email, password) => httpLogin(email, password),
  // D252 · `referral_code` (el link de invitación) va en las cuatro altas, sólo con la capacidad.
  register: (data) => httpRegister(conReferido(data)),
  googleLogin: (idToken) => httpSocialSession('/auth/google/login', { id_token: idToken }),
  googleRedirectRedeem: (code, verifier) =>
    httpSocialSession('/auth/google/redirect/redeem', verifier === undefined ? { code } : { code, verifier }),
  googleRegister: (data) => httpSocialSession('/auth/google/register', conReferido(data)),
  googleContinue: (data) => httpGoogleContinue('/auth/google/continue', conReferido(data)),
  googleRedirectSignup: (data) => httpGoogleContinue('/auth/google/redirect/signup', conReferido(data)),
  googleContinueLink: (data) => httpGoogleContinue('/auth/google/continue/link', data),
  // `private, no-store` es contrato del dueño para esta ruta: el lector
  // privado lo EXIGE, igual que para `/account/me`.
  getLinkedProviders: async (expectedSession) => decodeLinkedProvidersResponse(
    await httpPrivateJsonRequest<unknown>('/account/me/linked-providers', expectedSession),
  ),
  googleLink: async (data, expectedSession) => {
    assertGoogleLinkingEnabled();
    return decodeGoogleLinkResponse(
      await httpRequest<unknown>('POST', '/auth/google/link', data, expectedSession),
    );
  },
  googleLinkRedirectStart: async (expectedSession) => {
    assertGoogleLinkRedirectEnabled();
    return decodeGoogleLinkRedirectStart(
      await httpRequest<unknown>('POST', '/auth/google/link/redirect/start', {}, expectedSession),
    );
  },
  googleLinkRedirectComplete: async (data, expectedSession) => {
    assertGoogleLinkRedirectEnabled();
    return decodeGoogleLinkResponse(
      await httpRequest<unknown>('POST', '/auth/google/link/redirect/complete', data, expectedSession),
    );
  },
  facebookLoginStart: async () => decodeFacebookStartResponse(
    await httpPublicRequest<unknown>('POST', '/auth/facebook/login/start', {}),
  ),
  facebookRegisterStart: async (data) => decodeFacebookStartResponse(
    await httpPublicRequest<unknown>('POST', '/auth/facebook/register/start', data),
  ),
  facebookLoginComplete: (data, expectedStateWitness) => httpSocialSession(
    '/auth/facebook/login/complete',
    data,
    expectedStateWitness,
  ),
  facebookRegisterComplete: (data, expectedStateWitness) => httpSocialSession(
    '/auth/facebook/register/complete',
    data,
    expectedStateWitness,
  ),
  requestEmailChange: async (newEmail, currentPassword, expectedSession) => {
    const reply = await httpRequest<{ accepted?: unknown }>('POST', '/account/me/email-change', {
      new_email: newEmail, current_password: currentPassword,
    }, expectedSession);
    if (reply?.accepted !== true) throw new Error('email_change_response_malformed');
  },
  confirmEmailChange: async (token) => {
    const reply = await httpPublicRequest<{ confirmed?: unknown }>('POST', '/account/email-change/confirm', { token });
    if (reply?.confirmed !== true) throw new Error('email_change_response_malformed');
  },
  requestRecovery: async (email) => decodeRecoveryRequestResponse(
    await httpPublicRequest<unknown>('POST', '/auth/recovery/request', { email }),
  ),
  completeRecovery: async (token, newPassword) => {
    const origin = loadSession();
    const response = decodeRecoveryCompleteResponse(
      await httpPublicRequest<unknown>('POST', '/auth/recovery/complete', {
        token,
        new_password: newPassword,
      }),
    );
    if (origin) await invalidateSessionSerialized(origin);
    return response;
  },
  logout: () => httpLogout(),
  restoreSession: () => loadSession(),
  onSessionExpired: (cb) => setOnSessionExpired(cb),
  onLegalAcceptanceRequired: (cb) => setOnLegalAcceptanceRequired(cb),
  onUsernameRequired: (cb) => setOnUsernameRequired(cb),
  getUsername: async (expectedSession) => decodeEstadoUsername(
    await httpRequest<unknown>('GET', '/account/username', undefined, expectedSession),
  ),
  getUsernameSuggestion: async (expectedSession) => decodeSugerencia(
    await httpRequest<unknown>('GET', '/account/username/suggestion', undefined, expectedSession),
  ),
  putUsername: async (username, expectedSession) => decodeEstadoUsername(
    await httpRequest<unknown>('PUT', '/account/username', { username }, expectedSession),
  ),
  searchUsernames: async (q, expectedSession) => decodeResultadosArroba(
    await httpRequest<unknown>('GET', `/friends/by-username?q=${encodeURIComponent(q)}`, undefined, expectedSession),
  ),
  // Misma política que la foto de una amistad: `Vary: Authorization`, sin ETag.
  getUsernameAvatar: (username, expectedSession) => httpPrivateAvatarRequest(
    `/friends/by-username/${encodeURIComponent(username)}/avatar`, expectedSession, 15_000,
    { requireAuthorizationVary: true, forbidEtag: true },
  ),
  // Compatibilidad de rollout: sesiones históricas pueden hidratarse contra
  // un backend previo al header privado. El lector estricto vive únicamente
  // detrás de la capability nueva, en `getProfileIdentity`.
  getMe: () => httpRequest<MeResponse>('GET', '/account/me'),
  getProfileIdentity: async (expectedSession) => {
    assertProfileIdentityEnabled();
    return decodeProfileIdentityResponse(
      await httpPrivateJsonRequest<unknown>('/account/me', expectedSession),
    );
  },
  updateProfileIdentity: async (name, expectedSession) => {
    assertProfileIdentityEnabled();
    return decodeProfileIdentityResponse(
      await httpRequest<unknown>('PATCH', '/account/me/profile', name, expectedSession),
    );
  },
  getProfileAvatar: async (expectedSession) => {
    assertProfileIdentityEnabled();
    return httpPrivateAvatarRequest('/account/me/avatar', expectedSession);
  },
  putProfileAvatar: async (image, expectedRevision, expectedSession) => {
    assertProfileIdentityEnabled();
    validateAvatarInput(image);
    const body = new FormData();
    body.append('avatar', image, 'avatar');
    const headers: Record<string, string> = expectedRevision === null
      ? {}
      : { 'If-Match': `"${expectedRevision}"` };
    return decodeProfileAvatarResponse(await httpRequestWithHeaders<unknown>(
      'PUT', '/account/me/avatar', body, headers, expectedSession,
    ));
  },
  deleteProfileAvatar: async (expectedRevision, expectedSession) => {
    assertProfileIdentityEnabled();
    await httpNoContentRequest(
      'DELETE', '/account/me/avatar', { 'If-Match': `"${expectedRevision}"` }, expectedSession,
    );
  },
  getRestaurant: (id) =>
    httpPublicRequest<RestaurantResponse>('GET', `/restaurants/${encodeURIComponent(id)}`),
  resolveRestaurant: async (req) => decodeRestaurantResolution(
    await httpRequest<unknown>('POST', '/restaurants/resolve', req),
  ),

  getBalance: () => httpRequest<BalanceResponse>('GET', '/account/balance'),
  getHistory: (params) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.limit) qs.set('limit', String(params.limit));
    // `offset` con `!= null` y no truthy: `offset=0` es la primera página y con
    // un `if (params.offset)` no se mandaba nunca. El emisor lo defaultea a 0
    // igual, pero un parámetro que se pierde en el caso más común es el que
    // nadie mira cuando la paginación sale mal.
    if (params?.offset != null) qs.set('offset', String(params.offset));
    const s = qs.toString();
    return httpRequest<HistoryResponse>('GET', `/account/history${s ? `?${s}` : ''}`);
  },
  getMyMesas: async (params) => {
    const qs = new URLSearchParams();
    if (params?.limit != null) qs.set('limit', String(params.limit));
    if (params?.cursor) qs.set('cursor', params.cursor);
    if (params?.detail) qs.set('detail', params.detail);
    // D464 · D466 · la foto del ticket de cada mesa, sólo con la capacidad encendida.
    // D484 · con las varias fotos encendidas, la v2 (con `pages`).
    const foto = negociacionDeFoto();
    if (foto) qs.set(PARAMETRO_FOTO_DEL_TICKET, valorDeLaNegociacion(foto));
    const s = qs.toString();
    const ruta = `/mesas/mine${s ? `?${s}` : ''}`;
    return decodeMisMesas(await httpRequest<unknown>('GET', params?.detail ? negociarRecorte(ruta) : ruta), foto === 2 ? 2 : 1);
  },
  getMovement: async (id) => decodeMovementDetailResponse(
    await httpPrivateJsonRequest<unknown>(negociarRecorte(`/account/movements/${encodeURIComponent(id)}`)),
  ),
  getWalletTransactions: () =>
    httpRequest<WalletTransactionsResponse>('GET', '/account/wallet-transactions'),

  getOpenMesas: () => httpRequest<OpenMesasResponse>('GET', '/mesas/open'),
  // D218 · D224 · `adjustments_version=2` (el descuento y el cargo por servicio
  // aparte, App Backend 2.168.0; las filas v1 salen igual con 1 y con 2) y
  // L1 · `totals_version=2` (subtotal e IVA también con IVA agregado, 2.165.0;
  // uno anterior lo ignora). D344 · `share_version=1` (2.186.0): la propina de
  // la mesa y «Mi parte», que se leen con `leerParteDelDetalle`. Strings exactos
  // y fijos, escritos acá para que la guarda de interpolaciones no tenga nada
  // que eximir: sin ellos el dueño contesta byte por byte como antes.
  // D622 · D628 · AF-4 · `members_version=2` (2.218.5): «los de la mesa» y quién
  // eligió cada plato, que se leen con `leerMiembros` y `leerEligieron`.
  getMesa: (code, guestToken) => {
    const ruta = `/mesas/${encodeURIComponent(code)}?adjustments_version=2&totals_version=2&share_version=1&members_version=2`;
    if (guestToken) return httpGuestRequest<MesaDetailResponse>('GET', ruta, guestToken);
    const foto = negociacionDeFoto();
    return httpRequest<MesaDetailResponse>('GET', negociarRecorte(ruta
      + (foto === 2 ? '&ticket_image_version=2' : foto ? '&ticket_image_version=1' : '')));
  },
  getInformativeSelection: async (code) => informativeSelectionResponse(
    await httpRequest<unknown>('GET', `/mesas/${encodeURIComponent(code)}/informative-selection`),
  ),
  replaceInformativeSelection: async (code, req) => informativeSelectionResponse(
    await httpRequest<unknown>('PUT', `/mesas/${encodeURIComponent(code)}/informative-selection`, req),
  ),
  async scanTicket(image, onUploadProgress, opciones) {
    // POST /api/ocr es multipart (campo `image`). Usa XHR sólo acá para medir
    // el upload; auth/refresh/timeout/HttpError siguen compartiendo la misma
    // maquinaria que el resto, sin cambiar el fetch del riel monetario.
    const fotos = partesDelEscaneo(image);
    const form = new FormData();
    // D484 · D486 · con dos o más partes, `images` en el orden del papel; con una, `image`, como siempre.
    const paginas = fotos.length > 1;
    for (const foto of fotos) form.append(paginas ? 'images' : 'image', foto, 'ticket.jpg');
    // AF-VIAJES · el viaje sólo se pide con la capacidad encendida (el dueño lo ignora si no).
    const viaje = opciones?.viaje === true;
    if (viaje) assertViajesHabilitado();
    // D464 · D466 · la foto del ticket se negocia sólo con la capacidad encendida (D484: la v2 con varias fotos).
    const fotoDelTicket = negociacionDeFoto();
    // AF-NOMBRES-CORREGIDOS · el pedido siempre negocia `names_version=1`.
    // D504 · la dirección del local sólo en la lectura de una mesa (la reenvía al resolver); un viaje no la pide.
    const direccion = !viaje;
    return ocrResponse(
      await httpOcrUploadRequest<unknown>(form, onUploadProgress, { viaje, fotoDelTicket, paginas, direccion }),
      { viaje, nombres: true, fotoDelTicket, direccion, ...(paginas ? { paginas: fotos.length } : {}) },
    );
  },
  createMesa: async (req, intent) =>
    withPreparedMonetaryRequest(
      'create_mesa',
      intent,
      req,
      undefined,
      async (session) => createMesaResponse(await httpRequest<unknown>('POST', '/mesas', req, session), req),
    ),
  /**
   * 🔴 NO pasa por `withPreparedMonetaryRequest` **a propósito**: eso es para
   * MUTACIONES —marca `sending`, cuenta reintentos, y en caso de error deja el
   * journal `ambiguous`—. Esto es un GET que no mueve nada; hacerlo pasar por
   * ahí ensuciaría el journal del intento que estamos tratando de diagnosticar.
   *
   * **ORDEN 2-A · ahora SÍ se manda `payload_hash`**, y lo que cambió no es la
   * opinión sino la evidencia. Antes no se mandaba porque replicar el
   * `payloadHash` del dueño de memoria era peligroso en la dirección fea: un
   * hash mal calculado devuelve **409 `payload_hash_conflict`**, que este
   * front lee como "conservá el freeze" — el error de réplica habría vuelto a
   * trabar al organizador. Con el dueño publicando sus vectores y el
   * algoritmo espejado, la réplica se acredita **ejecutando su propio JS**
   * (`scripts/payloadIdentity.mirror.test.ts`), no citándolo.
   *
   * 🔴 **El hash lo entrega el JOURNAL, no se recalcula acá.** Es el sello
   * congelado antes del primer envío, y por eso sobrevive al reload: si se
   * recalculara desde un payload reconstruido, un `pm_` nuevo o un ítem
   * reordenado darían otro valor y la consulta mentiría sobre lo que se
   * mandó. Y `readEconomicFingerprint` devuelve `null` cuando el sello es de
   * la versión vieja: un digest del request entero no es reproducible por el
   * dueño y garantizaría un 409.
   */
  getMesaCreation: async (idempotencyKey, payloadHash) => {
    const query = payloadHash ? `?payload_hash=${encodeURIComponent(payloadHash)}` : '';
    try {
      return mesaCreationResponse(
        await httpRequest<unknown>('GET', `/mesas/creations/${encodeURIComponent(idempotencyKey)}${query}`),
      );
    } catch (err) {
      return creacionDesdeError(err);
    }
  },
  /**
   * 3DS de la garantía: se confirma con Stripe.js y después se espera a que la
   * mesa pase a 'open'. Ese cambio lo hace el WEBHOOK
   * (payment_intent.amount_capturable_updated), no la respuesta de Stripe, así
   * que hay que sondear la mesa: sin esto el organizador seguiría a compartir
   * el link con la mesa todavía en 'pending_auth'.
   */
  async confirmGuarantee3ds(code, clientSecret, connectedAccountId) {
    try {
      const r = await confirmCardPayment(clientSecret, connectedAccountId);
      if (!r.ok) return { status: 'requires_action', outcome: r.definitive ? 'definitive' : 'ambiguous', error: r.error };
    } catch {
      return { status: 'requires_action', outcome: 'ambiguous', error: 'No pudimos confirmar la respuesta de tu banco.' };
    }
    // Stripe ya pudo autorizar. Un fallo de polling NO es un rechazo y no
    // habilita una segunda garantía: se conserva el journal para reconciliar.
    for (let i = 0; i < 10; i++) {
      try {
        const { mesa } = await httpRequest<MesaDetailResponse>(
          'GET',
          `/mesas/${encodeURIComponent(code)}`,
        );
        const outcome = guaranteeOutcome(mesa.status);
        if (outcome === 'success') return { status: mesa.status, outcome };
        if (outcome === 'definitive') {
          return { status: mesa.status, outcome, error: 'La garantía ya no está vigente.' };
        }
      } catch {
        return { status: 'pending_auth', outcome: 'ambiguous', error: 'Tu banco pudo haber autorizado la garantía; todavía la estamos verificando.' };
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return { status: 'pending_auth', outcome: 'ambiguous', error: 'Tu banco pudo haber autorizado la garantía; todavía la estamos verificando.' };
  },
  lockItems: (code, items, guestToken, closureConfirmation) =>
    guestToken
      ? httpGuestRequest<LockItemsResponse>(
          'POST',
          `/mesas/${encodeURIComponent(code)}/items/lock`,
          guestToken,
          { items, ...(closureConfirmation && { closure_confirmation: closureConfirmation }) },
        )
      : httpRequest<LockItemsResponse>('POST', `/mesas/${encodeURIComponent(code)}/items/lock`, {
          items, ...(closureConfirmation && { closure_confirmation: closureConfirmation }),
        }),
  getMesaParticipants: async (code) =>
    decodeParticipantes(await httpRequest<unknown>('GET', `/mesas/${encodeURIComponent(code)}/participants`)),
  getParticipantAvatar: (code, participantId, expectedSession) =>
    httpPrivateAvatarRequest(
      `/mesas/${encodeURIComponent(code)}/participants/${encodeURIComponent(participantId)}/avatar`,
      expectedSession,
    ),
  closeMesa: async (code) =>
    decodeMesaCerrada(await httpRequest<unknown>('POST', `/mesas/${encodeURIComponent(code)}/close`)),
  fijarPropinaDeLaMesa: async (code, setting, timeoutMs) => leerRespuestaDelPutDePropina(
    await httpRequest<unknown>(
      'PUT', `/mesas/${encodeURIComponent(code)}/tip`, cuerpoDelPutDePropina(setting), undefined, timeoutMs,
    ),
  ),
  ocultarMesa: async (code, incluirHistorial) => decodeMesaOcultada(
    await httpRequest<unknown>('PUT', `/mesas/${encodeURIComponent(code)}/hidden`, { include_history: incluirHistorial }),
    { code, hidden: true },
  ),
  mostrarMesa: async (code) => decodeMesaOcultada(
    await httpRequest<unknown>('DELETE', `/mesas/${encodeURIComponent(code)}/hidden`),
    { code, hidden: false },
  ),
  ocultarPago: async (id) => {
    decodePagoOcultado(await httpRequest<unknown>('PUT', `/account/movements/${encodeURIComponent(id)}/hidden`), { id, hidden: true });
  },
  mostrarPago: async (id) => {
    decodePagoOcultado(await httpRequest<unknown>('DELETE', `/account/movements/${encodeURIComponent(id)}/hidden`), { id, hidden: false });
  },
  requestJoin: async (code) => decodePedirUnirse(await httpRequest<unknown>('POST', '/join-requests', { code })),
  getJoinRequest: async (id) =>
    decodeSolicitudPropia(await httpRequest<unknown>('GET', `/join-requests/${encodeURIComponent(id)}`), id),
  cancelJoinRequest: async (id) =>
    decodeCancelarSolicitud(await httpRequest<unknown>('POST', `/join-requests/${encodeURIComponent(id)}/cancel`), id),
  getMesaJoinRequests: async (code) =>
    decodeSolicitudesDeLaMesa(await httpRequest<unknown>('GET', `/mesas/${encodeURIComponent(code)}/join-requests`)),
  acceptJoinRequest: async (code, id) =>
    decodeDecisionDelTitular(await httpRequest<unknown>(
      'POST',
      `/mesas/${encodeURIComponent(code)}/join-requests/${encodeURIComponent(id)}/accept`,
    ), id, 'accepted'),
  rejectJoinRequest: async (code, id) =>
    decodeDecisionDelTitular(await httpRequest<unknown>(
      'POST',
      `/mesas/${encodeURIComponent(code)}/join-requests/${encodeURIComponent(id)}/reject`,
    ), id, 'rejected'),
  releaseItems: async (code, itemIds) =>
    decodeSoltarConsumo(await httpRequest<unknown>('POST', `/mesas/${encodeURIComponent(code)}/items/release`, {
      item_ids: [...itemIds],
    })),
  getReparto: async (code) =>
    lecturaDeReparto(await httpRequest<unknown>('GET', `/mesas/${encodeURIComponent(code)}/items/share`)),
  repartirPlato: async (code, cuerpo, closureConfirmation) => acuseDeReparto(
    await httpRequest<unknown>('POST', `/mesas/${encodeURIComponent(code)}/items/share`, cuerpoDelReparto(cuerpo, closureConfirmation)),
    cuerpo,
  ),
  payMesa: async (code, req, guestToken, expectation, intent) =>
    withPreparedMonetaryRequest(
      `mesa_pay:${code}`,
      intent,
      req,
      guestToken,
      async (session) =>
        guestToken
          ? payMesaResponse(await httpGuestRequest<unknown>(
              'POST',
              `/mesas/${encodeURIComponent(code)}/pay`,
              guestToken,
              req,
            ), req, expectation)
          : payMesaResponse(await httpRequest<unknown>('POST', `/mesas/${encodeURIComponent(code)}/pay`, req, session), req, expectation),
    ),
  createInvitation: async (code, idempotencyKey) =>
    invitationResponse(await httpRequest<unknown>('POST', `/mesas/${encodeURIComponent(code)}/invitations`, {
      type: 'link',
      idempotency_key: idempotencyKey,
    }), 'link', code),
  inviteFriend: async (code, paymeId, idempotencyKey) =>
    invitationResponse(await httpRequest<unknown>('POST', `/mesas/${encodeURIComponent(code)}/invitations`, {
      type: 'in_app',
      invited_payme_id: paymeId,
      idempotency_key: idempotencyKey,
    }), 'in_app', code),

  topupOxxo: async (amountCents, intent) => {
    const req = { amount_cents: amountCents, idempotency_key: intent.key };
    return withPreparedMonetaryRequest(
      'topup_oxxo',
      intent,
      req,
      undefined,
      async (session) => topupOxxoResponse(await httpRequest<unknown>('POST', '/topup/oxxo', req, session), amountCents),
    );
  },
  topupCard: async (amountCents, paymentMethodId, intent) => {
    const req = {
      amount_cents: amountCents,
      payment_method_id: paymentMethodId,
      idempotency_key: intent.key,
    };
    return withPreparedMonetaryRequest(
      'topup_card',
      intent,
      req,
      undefined,
      async (session) => topupCardResponse(await httpRequest<unknown>('POST', '/topup/card', req, session), amountCents),
    );
  },
  getTopup: async (id, expectedAmountCents, expectedMethod) => {
    if (typeof expectedAmountCents !== 'number' || !Number.isSafeInteger(expectedAmountCents) || expectedAmountCents < 0) throw new Error('topup_expectation_required');
    return topupStatusResponse(await httpRequest<unknown>('GET', `/topup/${encodeURIComponent(id)}`), { id, amountCents: expectedAmountCents, method: expectedMethod });
  },
  getClabe: () => httpRequest<ClabeResponse>('GET', '/wallet/clabe'),

  createTransfer: async (req, expectation, intent) =>
    withPreparedMonetaryRequest(
      'transfer',
      intent,
      req,
      undefined,
      async (session) => transferResponse(await httpRequest<unknown>('POST', '/transfers', req, session), req, expectation),
    ),
  listTransfers: () => httpRequest<TransfersResponse>('GET', '/transfers'),

  getPaymentMethods: () => httpRequest<PaymentMethodsResponse>('GET', '/payment-methods'),
  setDefaultPaymentMethod: async (id) => {
    await httpRequest('PATCH', `/payment-methods/${encodeURIComponent(id)}/default`);
  },
  removePaymentMethod: async (id) => {
    await httpRequest('DELETE', `/payment-methods/${encodeURIComponent(id)}`);
  },
  createSetupIntent: async (idempotencyKey, expectedSession) =>
    setupIntentResponse(await httpRequest<unknown>(
      'POST',
      '/payment-methods/setup-intent',
      { idempotency_key: idempotencyKey },
      expectedSession,
    )),
  attachPaymentMethod: async (stripePaymentMethodId, setAsDefault, expectedSession) =>
    attachPaymentMethodResponse(await httpRequest<unknown>('POST', '/payment-methods', {
      stripe_payment_method_id: stripePaymentMethodId,
      ...(setAsDefault !== undefined && { set_as_default: setAsDefault }),
    }, expectedSession), stripePaymentMethodId),

  getNotifications: () => httpRequest<NotificationsResponse>('GET', '/notifications'),
  getShortfallDetail: async (mesaCode, expectedShortfallCents, expectedSession) => {
    assertShortfallDetailEnabled();
    return decodeShortfallDetailResponse(
      await httpPrivateJsonRequest<unknown>(
        `/mesas/${encodeURIComponent(mesaCode)}/shortfall-detail`, expectedSession,
      ),
      expectedShortfallCents,
    );
  },
  getUnreadCount: () => httpRequest<{ unread_count: number }>('GET', '/notifications/unread-count'),
  markNotificationRead: async (id) => {
    const response = await httpRequest<unknown>('PATCH', `/notifications/${encodeURIComponent(id)}/read`);
    if (typeof response !== 'object' || response === null || Array.isArray(response)
        || Object.keys(response).length !== 1 || !('read' in response) || response.read !== true) {
      throw new Error('notification_read_response_malformed');
    }
  },
  markAllNotificationsRead: async () => {
    await httpRequest('PATCH', '/notifications/read-all');
  },
  deleteNotification: async (id) => {
    const response = await httpRequest<unknown>('DELETE', `/notifications/${encodeURIComponent(id)}`);
    if (typeof response !== 'object' || response === null || Array.isArray(response)
        || Object.keys(response).length !== 1 || !('deleted' in response) || response.deleted !== true) {
      throw new Error('notification_delete_response_malformed');
    }
  },
  deleteAllNotifications: async () => decodeBorradoDeNotificaciones(
    await httpRequest<unknown>('DELETE', '/notifications'),
  ),
  // Misma política que la foto de una amistad: `Vary: Authorization`, sin ETag.
  getInviterAvatar: (notificationId, expectedSession) => httpPrivateAvatarRequest(
    `/notifications/${encodeURIComponent(notificationId)}/inviter-avatar`, expectedSession, 15_000,
    { requireAuthorizationVary: true, forbidEtag: true },
  ),
  getInvitationInviterAvatar: (invitationId, expectedSession) => httpPrivateAvatarRequest(
    `/invitations/${encodeURIComponent(invitationId)}/inviter-avatar`, expectedSession, 15_000,
    { requireAuthorizationVary: true, forbidEtag: true },
  ),
  getPendingInvitations: () => httpRequest<PendingInvitationsResponse>('GET', '/invitations'),
  // Decodificado como su puerta hermana `accept-link`: un 2xx malformado no
  // acredita la inscripción (ver `acceptInvitationResponse`).
  acceptInvitation: async (id) =>
    acceptInvitationResponse(
      await httpRequest<unknown>('POST', `/invitations/${encodeURIComponent(id)}/accept`),
    ),
  acceptInvitationLink: async (token) =>
    acceptInvitationLinkResponse(
      await httpRequest<unknown>('POST', '/invitations/accept-link', { token }),
    ),
  // AF-5 · pública (sin Authorization aunque haya sesión) y con su propio plazo.
  getVistaPreviaDelLink: (token) =>
    httpPublicRequest<unknown>('POST', '/invitations/link-preview', { token }, PLAZO_VISTA_PREVIA_MS),

  getStats: (period) => httpRequest<StatsResponse>('GET', rutaConPeriodo('/account/stats', period)),
  // D479/D482 · AF-2 · `dishes_version=2` (platos agrupados) y `stats_version=3` (`quantity`): App Backend 2.195.0.
  getStatsDishes: async (period) =>
    decodePlatos(await httpRequest<unknown>('GET', rutaDePlatos(period)), { negociado: true }),
  getStatsEvolution: async () => decodeEvolucion(await httpRequest<unknown>('GET', '/account/stats/evolution')),
  // D554 · el router `/api/agente` manda `Cache-Control: private, no-store` pero no `Vary` (contrato agente-e1-v1).
  getEstadoDelAgente: async (s) => decodeEstadoDelAgente(await httpPrivateJsonRequest<unknown>(RUTA_ESTADO_AGENTE, s)),
  getParaVos: async (s) => decodeParaVos(await httpPrivateJsonRequest<unknown>(RUTA_PARA_VOS, s)),
  postCerca: async (u, s) => decodeCerca(await httpPrivateJsonMutationRequest<unknown>(
    RUTA_CERCA, { lat: u.lat, lon: u.lon }, s, undefined, 'POST', { forbidEtag: false, requireAuthorizationVary: false },
  )),
  getPresupuesto: async (s) => decodePresupuesto(await httpPrivateJsonRequest<unknown>(RUTA_PRESUPUESTO, s)),
  putPresupuesto: async (monto, s) => {
    if (!montoDePresupuestoValido(monto)) throw new Error('agente_presupuesto_invalido');
    return decodePresupuesto(await httpPrivateJsonMutationRequest<unknown>(
      RUTA_PRESUPUESTO, { monto_cents: monto }, s, undefined, 'PUT', { forbidEtag: false, requireAuthorizationVary: false },
    ));
  },
  deletePresupuesto: async (s) => decodePresupuesto(await httpPrivateJsonMutationRequest<unknown>(
    RUTA_PRESUPUESTO, undefined, s, undefined, 'DELETE', { forbidEtag: false, requireAuthorizationVary: false },
  )),
  getCalificacionDeMesa: async (code, s) => decodeCalificacion(await httpPrivateJsonRequest<unknown>(rutaDeCalificacion(code), s)),
  putCalificacionDeMesa: async (code, estrellas, s) => {
    if (!estrellasValidas(estrellas)) throw new Error('agente_estrellas_invalidas');
    return confirmarCalificacion(await httpPrivateJsonMutationRequest<unknown>(
      rutaDeCalificacion(code), { estrellas }, s, undefined, 'PUT', { forbidEtag: false, requireAuthorizationVary: false },
    ), estrellas);
  },
  getStatsDayparts: async (period) =>
    decodeMomentos(await httpRequest<unknown>('GET', rutaConPeriodo('/account/stats/dayparts', period))),
  getStatsIngredients: async (period) =>
    decodeIngredientes(await httpRequest<unknown>('GET', rutaDeIngredientes(period))),
  getStatsRestaurants: async (period, conFoto) => {
    const foto = conFoto ? negociacionDeFoto() : false;
    return decodeTusRestaurantes(await httpRequest<unknown>('GET', negociarRecorte(rutaDeTusRestaurantes(period, foto))), { negociado: true, foto });
  },

  getFriends: () => httpRequest<FriendsResponse>('GET', '/friends'),
  getBlockedUsers: async () => decodeBlockedUsers(await httpPrivateJsonRequest<unknown>('/friends/blocked')),
  getFriendAvatarNotice: async (expectedSession) => decodeFriendAvatarNotice(
    await httpPrivateJsonRequest<unknown>(
      '/friends/avatar-notice', expectedSession, 30_000,
      { requireAuthorizationVary: true, forbidEtag: true },
    ),
  ),
  acknowledgeFriendAvatarNotice: async (acknowledgement, expectedSession) => decodeFriendAvatarNotice(
    await httpPrivateJsonMutationRequest<unknown>(
      '/friends/avatar-notice', acknowledgement, expectedSession,
    ),
  ),
  getFriendAvatar: (friendId, expectedSession) => httpPrivateAvatarRequest(
    `/friends/${encodeURIComponent(friendId)}/avatar`, expectedSession, 15_000,
    { requireAuthorizationVary: true, forbidEtag: true },
  ),
  addFriend: async (query) => friendRequestCreatedResponse(
    await httpRequest<unknown>('POST', '/friends', query),
  ),
  getIncomingFriendRequests: async () => friendRequestsResponse(
    await httpRequest<unknown>('GET', '/friends/requests?direction=incoming'),
    'incoming',
  ),
  getOutgoingFriendRequests: async () => friendRequestsResponse(
    await httpRequest<unknown>('GET', '/friends/requests?direction=outgoing'),
    'outgoing',
  ),
  acceptFriendRequest: async (requestId) => {
    await httpRequest('POST', `/friends/requests/${encodeURIComponent(requestId)}/accept`);
  },
  rejectFriendRequest: async (requestId) => {
    await httpRequest('POST', `/friends/requests/${encodeURIComponent(requestId)}/reject`);
  },
  cancelFriendRequest: async (requestId) => {
    friendRequestCancelledResponse(
      await httpRequest<unknown>('DELETE', `/friends/requests/${encodeURIComponent(requestId)}`),
    );
  },
  blockUser: async (userId) => {
    await httpRequest('POST', `/friends/${encodeURIComponent(userId)}/block`);
  },
  unblockUser: async (userId) => {
    await httpRequest('DELETE', `/friends/${encodeURIComponent(userId)}/block`);
  },
  removeFriend: async (friendId) => {
    await httpRequest('DELETE', `/friends/${encodeURIComponent(friendId)}`);
  },
  getGroups: () => httpRequest<GroupsResponse>('GET', '/groups'),
  getGroup: (id) => httpRequest<GroupDetailResponse>('GET', `/groups/${encodeURIComponent(id)}`),
  createGroup: async (name, icon) => {
    await httpRequest('POST', '/groups', { name, icon });
  },
  addGroupMember: async (groupId, friendId) => {
    await httpRequest('POST', `/groups/${encodeURIComponent(groupId)}/members`, {
      friend_user_id: friendId,
    });
  },
  removeGroupMember: async (groupId, friendId) => {
    await httpRequest(
      'DELETE',
      `/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(friendId)}`,
    );
  },
  deleteGroup: async (groupId) => {
    await httpRequest('DELETE', `/groups/${encodeURIComponent(groupId)}`);
  },

  // ─── AF-VIAJES ───
  getViajes: async (estado) => {
    assertViajesHabilitado();
    // D276-1 · la cuenta se fija al pedir: lo que llega de otra no queda para la cámara de Nueva.
    const turno = ultimoVisto.turno();
    const l = decodeListaDeViajes(await httpRequest<unknown>('GET', `/viajes?estado=${encodeURIComponent(estado)}&viaje_version=15`), estado);
    if (estado === 'abiertos') recordarViajesAbiertos(turno, l.viajes);
    return l;
  },
  getInvitacionesAViajes: async () => {
    assertViajesHabilitado();
    return decodeInvitacionesAViajes(await httpRequest<unknown>('GET', '/viajes/invitaciones'));
  },
  crearViaje: async (req) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await httpRequest<unknown>('POST', '/viajes?viaje_version=15', req), 'viajes.crear');
  },
  invitarAlViaje: async (id, miembros) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await httpRequest<unknown>(
      'POST', `/viajes/${encodeURIComponent(id)}/miembros?viaje_version=15`, { miembros },
    ), 'viajes.invitar');
  },
  editarViaje: async (id, cambios) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await httpRequest<unknown>(
      'PATCH', `/viajes/${encodeURIComponent(id)}?viaje_version=15`, cambios,
    ), 'viajes.editar');
  },
  eliminarTicketDeViaje: async (id, ticketId) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await httpRequest<unknown>(
      'DELETE', `/viajes/${encodeURIComponent(id)}/tickets/${encodeURIComponent(ticketId)}?viaje_version=15`,
    ), 'viajes.eliminarTicket');
  },
  corregirTicketDeViaje: async (id, ticketId, pedido) => {
    assertViajesHabilitado();
    return decodeTicketCorregido(await httpRequest<unknown>(
      'PATCH', negociarRecorte(`/viajes/${encodeURIComponent(id)}/tickets/${encodeURIComponent(ticketId)}?viaje_version=15`), pedido,
    ));
  },
  subirFotoDeViaje: async (id, foto) => {
    assertViajesHabilitado();
    validateAvatarInput(foto);
    const body = new FormData();
    body.append('foto', foto, 'foto');
    return decodeFotoDeViaje(await httpRequest<unknown>('PUT', `/viajes/${encodeURIComponent(id)}/foto`, body));
  },
  quitarFotoDeViaje: async (id, expectedSession) => {
    assertViajesHabilitado();
    await httpNoContentRequest('DELETE', `/viajes/${encodeURIComponent(id)}/foto`, {}, expectedSession);
  },
  getFotoDeViaje: async (id, expectedSession) => {
    assertViajesHabilitado();
    return httpPrivateAvatarRequest(`/viajes/${encodeURIComponent(id)}/foto`, expectedSession);
  },
  ...itinerarioReal,
  queVisitar,
  getViaje: async (id) => {
    assertViajesHabilitado();
    // D481 · la foto de cada ticket (`viaje.tickets[].ticket_image`), sólo con la capacidad encendida (strings fijos,
    // sin interpolar, como el ticket del viaje).
    const foto = negociacionDeFoto();
    return decodeLecturaViaje(await httpRequest<unknown>(
      'GET', `/viajes/${encodeURIComponent(id)}?viaje_version=16`
        + (foto === 2 ? '&ticket_image_version=2' : foto ? '&ticket_image_version=1' : ''),
    ), foto);
  },
  aceptarViaje: async (id) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await httpRequest<unknown>(
      'POST', `/viajes/${encodeURIComponent(id)}/aceptar?viaje_version=15`,
    ), 'viajes.aceptar');
  },
  rechazarViaje: async (id) => {
    assertViajesHabilitado();
    decodeRespuestaDeSalida(await httpRequest<unknown>('POST', `/viajes/${encodeURIComponent(id)}/rechazar`), id, 'rechazado');
  },
  actualizarAnticipacion: async (id, dias) => {
    assertViajesHabilitado();
    return decodeAnticipacion(await httpRequest<unknown>('PUT', `/viajes/${encodeURIComponent(id)}/mi-anticipacion`,
      { dias_antes_en_inicio: dias }), dias);
  },
  quitarMiembro: async (id, miembroId) => {
    assertViajesHabilitado();
    decodeMiembroQuitado(await httpRequest<unknown>('POST',
      `/viajes/${encodeURIComponent(id)}/miembros/${encodeURIComponent(miembroId)}/quitar`), id, miembroId);
  },
  salirDeViaje: async (id) => {
    assertViajesHabilitado();
    decodeRespuestaDeSalida(await httpRequest<unknown>('POST', `/viajes/${encodeURIComponent(id)}/salir`), id, 'salio');
  },
  revisarTicketDeViaje: async (id, recibo) => {
    assertViajesHabilitado();
    return decodeRevisionDeTicket(await httpRequest<unknown>('POST', `/viajes/${encodeURIComponent(id)}/tickets/check`, { ocr_receipt: recibo }));
  },
  cargarTicketDeViaje: async (id, req) => {
    assertViajesHabilitado();
    return decodeTicketCargado(await httpRequest<unknown>('POST', negociarRecorte(`/viajes/${encodeURIComponent(id)}/tickets?viaje_version=15`), req));
  },
  cargarGastoDeViaje: async (id, req) => {
    assertViajesHabilitado();
    return decodeGastoCargado(await httpRequest<unknown>('POST', negociarRecorte(`/viajes/${encodeURIComponent(id)}/gastos?viaje_version=15`), req), req);
  },
  getAvatarDeMiembroDeViaje: async (id, miembroId, expectedSession) => {
    assertViajesHabilitado();
    return httpPrivateAvatarRequest(
      `/viajes/${encodeURIComponent(id)}/miembros/${encodeURIComponent(miembroId)}/avatar`,
      expectedSession,
    );
  },
  getTicketDeViaje: async (id, ticketId) => {
    assertViajesHabilitado();
    // D464 · D466 · la foto del ticket, sólo con la capacidad encendida (strings fijos, sin interpolar).
    const foto = negociacionDeFoto();
    return decodeTicketDelViaje(await httpRequest<unknown>(
      'GET', negociarRecorte(`/viajes/${encodeURIComponent(id)}/tickets/${encodeURIComponent(ticketId)}?viaje_version=15`
        + (foto === 2 ? '&ticket_image_version=2' : foto ? '&ticket_image_version=1' : '')),
    ), 'viajes.ticket', foto);
  },
  elegirEnTicketDeViaje: async (id, ticketId, req) => {
    assertViajesHabilitado();
    return decodeTicketDelViaje(await httpRequest<unknown>(
      'PUT', negociarRecorte(`/viajes/${encodeURIComponent(id)}/tickets/${encodeURIComponent(ticketId)}/seleccion?viaje_version=15`), req,
    ), 'viajes.seleccion');
  },
  marcarPresentesEnTicket: async (id, ticketId, presentes) => {
    assertViajesHabilitado();
    return decodeTicketDelViaje(await httpRequest<unknown>(
      'PUT', negociarRecorte(`/viajes/${encodeURIComponent(id)}/tickets/${encodeURIComponent(ticketId)}/presentes?viaje_version=15`), { presentes },
    ), 'viajes.presentes');
  },
  getCierreDeViaje: async (id) => {
    assertViajesHabilitado();
    return decodeVistaPreviaCierre(await httpRequest<unknown>('GET', `/viajes/${encodeURIComponent(id)}/cierre?viaje_version=15`));
  },
  cerrarViaje: async (id, tipos) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await httpRequest<unknown>(
      'POST', `/viajes/${encodeURIComponent(id)}/cerrar?viaje_version=15`, tipos?.length ? { tipos_de_cambio: tipos } : undefined,
    ), 'viajes.cerrar');
  },
  marcarTransferenciaDeViaje: async (id, transferenciaId, accion) => {
    assertViajesHabilitado();
    return decodeMarcaDeTransferencia(await httpRequest<unknown>(
      'POST', `/viajes/${encodeURIComponent(id)}/transferencias/${encodeURIComponent(transferenciaId)}/${encodeURIComponent(accion)}`,
    ), transferenciaId);
  },
  getResumenDeViaje: async (id) => {
    assertViajesHabilitado();
    return decodeResumenDeViaje(await httpRequest<unknown>('GET', negociarRecorte(`/viajes/${encodeURIComponent(id)}/resumen?viaje_version=15`)), id);
  },
  getNotasDeViaje: async (id) => {
    assertViajesHabilitado();
    return decodePizarron(await httpRequest<unknown>('GET', `/viajes/${encodeURIComponent(id)}/notas`), id);
  },
  getVisitasDeViajes: async (params) => {
    assertViajesHabilitado();
    const qs = new URLSearchParams();
    if (params?.cursor) qs.set('cursor', params.cursor);
    // D481 · la foto de cada visita (`visitas[].ticket_image`), sólo con la capacidad encendida.
    const foto = negociacionDeFoto();
    if (foto) qs.set(PARAMETRO_FOTO_DEL_TICKET, valorDeLaNegociacion(foto));
    const s = qs.toString();
    return decodeVisitasDeViajes(await httpRequest<unknown>('GET', `/viajes/visitas${s ? `?${s}` : ''}`), foto);
  },
  crearNotaDeViaje: async (id, pedido) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await httpRequest<unknown>('POST', `/viajes/${encodeURIComponent(id)}/notas`, pedido), true, 'viajes.notas.crear');
  },
  editarNotaDeViaje: async (id, notaId, pedido) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await httpRequest<unknown>(
      'PATCH', `/viajes/${encodeURIComponent(id)}/notas/${encodeURIComponent(notaId)}`, pedido,
    ), false, 'viajes.notas.editar').apartado;
  },
  borrarNotaDeViaje: async (id, notaId, version) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await httpRequest<unknown>(
      'DELETE', `/viajes/${encodeURIComponent(id)}/notas/${encodeURIComponent(notaId)}?version=${encodeURIComponent(String(version))}`,
    ), false, 'viajes.notas.borrar').apartado;
  },
  tildarItemDeNota: async (id, notaId, itemId, tildado) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await httpRequest<unknown>(
      'PUT', `/viajes/${encodeURIComponent(id)}/notas/${encodeURIComponent(notaId)}/items/${encodeURIComponent(itemId)}`, { tildado },
    ), false, 'viajes.notas.tildar').apartado;
  },
  ordenarNotasDeViaje: async (id, ids) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await httpRequest<unknown>(
      'PUT', `/viajes/${encodeURIComponent(id)}/notas/orden`, { ids: [...ids] },
    ), false, 'viajes.notas.ordenar').apartado;
  },
  getLinkDeInvitacion: async () => {
    assertLinkDeInvitacion();
    return decodeLinkDeInvitacion(await httpRequest<unknown>('GET', '/friends/invite-link'), 'invite_link');
  },
  cambiarLinkDeInvitacion: async () => {
    assertLinkDeInvitacion();
    return decodeLinkDeInvitacion(await httpRequest<unknown>('POST', '/friends/invite-link/revoke'), 'invite_link.revoke');
  },
};

const mockApi: Api = {
  // El mock base representa al backend anterior: no anuncia ni fabrica grants D457.
  // Las pruebas de la transición inyectan respuestas exactas en esta misma fachada.
  getFotoPerfilNoAmigos: async () => { throw new mock.MockApiError(404, 'unknown_purpose'); },
  grantFotoPerfilNoAmigos: async () => { throw new mock.MockApiError(409, 'purpose_not_available'); },
  revokeFotoPerfilNoAmigos: async () => { throw new mock.MockApiError(404, 'unknown_purpose'); },
  getConsentimiento: async (f) => decodeConsentimiento(await mockSugerencias.mockGetConsentimiento(f), f),
  getConsentimientosOpcionales: async () => decodeConsentimientosOpcionales(await mockSugerencias.mockGetConsentimientos()),
  grantConsentimiento: async (f, aviso) => {
    if (!capacidadOpcional(f)?.enabled) throw new Error('consent_grant_unavailable');
    return confirmarConsentimiento(await mockSugerencias.mockGrantConsentimiento(f, aviso), f, true);
  },
  revokeConsentimiento: async (f) => confirmarConsentimiento(await mockSugerencias.mockRevokeConsentimiento(f), f, false),
  getSugerenciaDividir: async (restaurantId) => decodeSugerenciaDeDividir(await mockSugerencias.mockGetSugerenciaDividir(restaurantId)),
  getConfig: async () => {
    // AF-VIAJES · con el seam de Viajes encendido, sus avisos (1t) se siembran
    // ANTES de cualquier lectura de la bandeja: si se sembraran al volver la
    // config, una visita rápida a Avisos leería la bandeja sin ellos (carrera
    // medida en e2e). Idempotente; sin el seam, no hace nada.
    mockViajes.sembrarViajesMock();
    const config = await mock.mockGetConfig();
    applyUsernameConfig(config);
    aplicarConfigOcultar(config);
    aplicarConfigViajes(config);
    aplicarConfigLinkDeInvitacion(config);
    aplicarConfigVistaPreviaDelLink(config);
    aplicarConfigFotoDelTicket(config);
    aplicarConfigOcrPaginas(config);
    aplicarConfigSugerencias(mockSugerencias.conCapacidadesDelMock(config));
    return config;
  },
  getPrivacyNotice: async () => legalTextResponse(await mock.mockGetPrivacyNotice()),
  getLegalText: async (kind) => legalTextResponse(await mock.mockGetLegalText(kind), kind),
  getLegalAcceptance: async (expectedSession) => legalAcceptanceResponse(
    await mock.mockGetLegalAcceptance(expectedSession),
  ),
  getNotificationPreferences: async (expectedSession) => decodeNotificationPreferences(
    await mock.mockGetNotificationPreferences(expectedSession),
  ),
  putNotificationPreferences: async (body, expectedSession) => decodeNotificationPreferences(
    await mock.mockPutNotificationPreferences(body, expectedSession),
  ),
  acceptLegal: async (acceptance, expectedSession) => legalAcceptanceResponse(
    await mock.mockAcceptLegal(acceptance, expectedSession),
  ),
  login: (email, password) => runWithSessionStateLock(() => mock.mockLogin(email, password)),
  register: (data) => runWithSessionStateLock(() => mock.mockRegister(conReferido(data))),
  googleLogin: (idToken) => mock.mockGoogleLogin(idToken),
  googleRedirectRedeem: (code, verifier) => mock.mockGoogleRedirectRedeem(code, verifier),
  googleRegister: (data) => mock.mockGoogleRegister(conReferido(data)),
  googleContinue: (data) => mock.mockGoogleContinue(conReferido(data)),
  googleRedirectSignup: (data) => mock.mockGoogleRedirectSignup(conReferido(data)),
  googleContinueLink: (data) => mock.mockGoogleContinueLink(data),
  getLinkedProviders: async () => decodeLinkedProvidersResponse(await mock.mockGetLinkedProviders()),
  googleLink: async (data) => {
    assertGoogleLinkingEnabled();
    return decodeGoogleLinkResponse(await mock.mockGoogleLink(data));
  },
  googleLinkRedirectStart: async () => {
    assertGoogleLinkRedirectEnabled();
    return decodeGoogleLinkRedirectStart(await mock.mockGoogleLinkRedirectStart());
  },
  googleLinkRedirectComplete: async (data) => {
    assertGoogleLinkRedirectEnabled();
    return decodeGoogleLinkResponse(await mock.mockGoogleLinkRedirectComplete(data));
  },
  facebookLoginStart: () => mock.mockFacebookLoginStart(),
  facebookRegisterStart: (data) => mock.mockFacebookRegisterStart(data),
  facebookLoginComplete: (data, expectedStateWitness) => mock.mockFacebookLoginComplete(
    data,
    expectedStateWitness,
  ),
  facebookRegisterComplete: (data, expectedStateWitness) => mock.mockFacebookRegisterComplete(
    data,
    expectedStateWitness,
  ),
  requestEmailChange: mock.mockRequestEmailChange,
  confirmEmailChange: mock.mockConfirmEmailChange,
  requestRecovery: (email) => mock.mockRequestRecovery(email),
  completeRecovery: async (token, newPassword) => {
    const origin = loadSession();
    const response = await mock.mockCompleteRecovery(token, newPassword);
    if (origin) await invalidateSessionSerialized(origin);
    return response;
  },
  async logout() {
    const origin = loadSession();
    await mock.mockLogout();
    if (origin) await invalidateSessionSerialized(origin);
  },
  restoreSession: () => loadSession(),
  onSessionExpired: () => undefined,
  // El mock nunca contesta 428: la puerta se ejercita parchando la fachada.
  onLegalAcceptanceRequired: () => undefined,
  onUsernameRequired: () => undefined,
  getUsername: async (expectedSession) => decodeEstadoUsername(await mock.mockGetUsername(expectedSession)),
  getUsernameSuggestion: async (expectedSession) => decodeSugerencia(
    await mock.mockGetUsernameSuggestion(expectedSession),
  ),
  putUsername: async (username, expectedSession) => decodeEstadoUsername(
    await mock.mockPutUsername(username, expectedSession),
  ),
  searchUsernames: async (q, expectedSession) => decodeResultadosArroba(
    await mock.mockSearchUsernames(q, expectedSession),
  ),
  getUsernameAvatar: (username, expectedSession) => mock.mockUsernameAvatar(username, expectedSession),
  getMe: () => mock.mockGetMe(),
  getProfileIdentity: async () => {
    assertProfileIdentityEnabled();
    return mock.mockProfileIdentity();
  },
  updateProfileIdentity: async (name) => {
    assertProfileIdentityEnabled();
    return mock.mockUpdateProfileIdentity(name);
  },
  getProfileAvatar: async () => {
    assertProfileIdentityEnabled();
    return mock.mockProfileAvatar();
  },
  putProfileAvatar: async (image, expectedRevision) => {
    assertProfileIdentityEnabled();
    return mock.mockPutProfileAvatar(image, expectedRevision);
  },
  deleteProfileAvatar: async (expectedRevision) => {
    assertProfileIdentityEnabled();
    await mock.mockDeleteProfileAvatar(expectedRevision);
  },
  getRestaurant: (id) => mock.mockGetRestaurant(id),
  resolveRestaurant: async (req) => decodeRestaurantResolution(await mock.mockResolveRestaurant(req)),

  getBalance: () => mock.mockBalance(),
  getWalletTransactions: () => mock.mockWalletTransactions(),
  getHistory: (params) => mock.mockHistory(params),
  getMyMesas: async (params) => {
    const foto = negociacionDeFoto();
    return decodeMisMesas(await mock.mockMisMesas(
      foto ? { ...params, ticketImage: foto === 2 ? 2 : true } : params,
    ), foto === 2 ? 2 : 1);
  },
  getMovement: async (id) => decodeMovementDetailResponse(await mock.mockMovement(id)),

  getOpenMesas: () => mock.mockOpenMesas(),
  getMesa: async (code, guestToken) => {
    const foto = !guestToken && negociacionDeFoto();
    const detalle = await mock.mockGetMesa(code, guestToken ? 'guest' : 'user');
    if (!foto) return detalle;
    return { mesa: { ...detalle.mesa, ticket_image: foto === 2 ? mock.fotoDeMesaMockV2(code) : mock.fotoDeMesaMock(code) } };
  },
  getInformativeSelection: async (code) => informativeSelectionResponse(await mock.mockGetInformativeSelection(code)),
  replaceInformativeSelection: async (code, req) => informativeSelectionResponse(
    await mock.mockReplaceInformativeSelection(code, req),
  ),
  scanTicket: async (image, _onUploadProgress, opciones) => {
    // D484 · con varias partes, las mismas guardas que el real: el mock tampoco acepta lo que el dueño
    // rechazaría. Con una, como antes (el mock no mira la foto).
    const varias = Array.isArray(image) && image.length > 1;
    const paginas = varias ? partesDelEscaneo(image).length : undefined;
    const viaje = opciones?.viaje === true;
    if (viaje) assertViajesHabilitado();
    const fotoDelTicket = negociacionDeFoto();
    // D504 · como el real: la dirección del local sólo en la lectura de una mesa.
    const direccion = !viaje;
    return ocrResponse(
      await mock.mockScanTicket({ viaje, nombres: true, fotoDelTicket, direccion, ...(paginas ? { paginas } : {}) }),
      { viaje, nombres: true, fotoDelTicket, direccion, ...(paginas ? { paginas } : {}) },
    );
  },
  createMesa: async (req, intent) =>
    withPreparedMonetaryRequest(
      'create_mesa',
      intent,
      req,
      undefined,
      async () => createMesaResponse(await mock.mockCreateMesa(req), req),
    ),
  getMesaCreation: async (idempotencyKey, payloadHash) => {
    try {
      return mesaCreationResponse(await mock.mockGetMesaCreation(idempotencyKey, payloadHash));
    } catch (err) {
      return creacionDesdeError(err);
    }
  },
  async confirmGuarantee3ds(code) {
    const result = await mock.mockConfirmGuarantee3ds(code);
    return { ...result, outcome: result.status === 'open' ? 'success' as const : 'ambiguous' as const };
  },
  lockItems: (code, items, guestToken, closureConfirmation) => mock.mockLockItems(code, items, guestToken ? 'guest' : 'user', closureConfirmation),
  releaseItems: async (code, itemIds) => decodeSoltarConsumo(await mock.mockReleaseItems(code, itemIds, 'user')),
  getReparto: async (code) => lecturaDeReparto(await mock.mockGetReparto(code, 'user')),
  repartirPlato: async (code, cuerpo, closureConfirmation) =>
    acuseDeReparto(await mock.mockRepartirPlato(code, cuerpoDelReparto(cuerpo), 'user', closureConfirmation), cuerpo),
  closeMesa: async (code) => decodeMesaCerrada(await mock.mockCloseMesa(code, 'user')),
  fijarPropinaDeLaMesa: async (code, setting) => leerRespuestaDelPutDePropina(
    await mock.mockFijarPropinaDeLaMesa(code, cuerpoDelPutDePropina(setting), 'user'),
  ),
  ocultarMesa: async (code, incluirHistorial) =>
    decodeMesaOcultada(await mock.mockOcultarMesa(code, { include_history: incluirHistorial }), { code, hidden: true }),
  mostrarMesa: async (code) => decodeMesaOcultada(await mock.mockMostrarMesa(code), { code, hidden: false }),
  ocultarPago: async (id) => { decodePagoOcultado(await mock.mockOcultarPago(id), { id, hidden: true }); },
  mostrarPago: async (id) => { decodePagoOcultado(await mock.mockMostrarPago(id), { id, hidden: false }); },
  requestJoin: async (code) => decodePedirUnirse(await mock.mockRequestJoin(code)),
  getJoinRequest: async (id) => decodeSolicitudPropia(await mock.mockGetJoinRequest(id), id),
  cancelJoinRequest: async (id) => decodeCancelarSolicitud(await mock.mockCancelJoinRequest(id), id),
  getMesaJoinRequests: async (code) => decodeSolicitudesDeLaMesa(await mock.mockMesaJoinRequests(code)),
  acceptJoinRequest: async (code, id) => decodeDecisionDelTitular(await mock.mockDecideJoinRequest(code, id, 'accept'), id, 'accepted'),
  rejectJoinRequest: async (code, id) => decodeDecisionDelTitular(await mock.mockDecideJoinRequest(code, id, 'reject'), id, 'rejected'),
  getMesaParticipants: async (code) => decodeParticipantes(await mock.mockMesaParticipants(code, 'user')),
  getParticipantAvatar: (code, participantId) => mock.mockParticipantAvatar(code, participantId, 'user'),
  payMesa: async (code, req, guestToken, expectation, intent) =>
    withPreparedMonetaryRequest(
      `mesa_pay:${code}`,
      intent,
      req,
      guestToken,
      async () => payMesaResponse(await mock.mockPayMesa(code, req, guestToken ? 'guest' : 'user'), req, expectation),
    ),
  createInvitation: async (code, idempotencyKey) => invitationResponse(await mock.mockCreateInvitation(code, idempotencyKey), 'link', code),
  inviteFriend: async (code, paymeId, idempotencyKey) => invitationResponse(await mock.mockInviteFriend(code, paymeId, idempotencyKey), 'in_app', code),

  topupOxxo: async (amountCents, intent) =>
    withPreparedMonetaryRequest(
      'topup_oxxo',
      intent,
      { amount_cents: amountCents, idempotency_key: intent.key },
      undefined,
      async () => topupOxxoResponse(await mock.mockTopupOxxo(amountCents, intent.key), amountCents),
    ),
  topupCard: async (amountCents, paymentMethodId, intent) =>
    withPreparedMonetaryRequest(
      'topup_card',
      intent,
      { amount_cents: amountCents, payment_method_id: paymentMethodId, idempotency_key: intent.key },
      undefined,
      async () => topupCardResponse(await mock.mockTopupCard(amountCents, paymentMethodId, intent.key), amountCents),
    ),
  getTopup: async () => { throw new Error('topup_reconciliation_unavailable_in_mock'); },
  getClabe: () => mock.mockGetClabe(),

  createTransfer: async (req, expectation, intent) =>
    withPreparedMonetaryRequest('transfer', intent, req, undefined, async () => transferResponse(await mock.mockCreateTransfer(req), req, expectation)),
  listTransfers: () => mock.mockListTransfers(),

  getPaymentMethods: () => mock.mockPaymentMethods(),
  setDefaultPaymentMethod: (id) => mock.mockSetDefaultPaymentMethod(id),
  removePaymentMethod: (id) => mock.mockRemovePaymentMethod(id),
  createSetupIntent: async (idempotencyKey) => setupIntentResponse(await mock.mockCreateSetupIntent(idempotencyKey)),
  attachPaymentMethod: async (pmId, setAsDefault) => attachPaymentMethodResponse(await mock.mockAttachPaymentMethod(pmId, setAsDefault), pmId),

  getNotifications: () => {
    mockViajes.sembrarViajesMock();
    // D554 · «Es tu hora», sólo con la costura del agente y el permiso.
    mockAgente.sembrarAvisoDelAgenteMock();
    return mock.mockNotifications();
  },
  getShortfallDetail: async (mesaCode, expectedShortfallCents) => {
    assertShortfallDetailEnabled();
    const detail = await mock.mockShortfallDetail(mesaCode);
    return decodeShortfallDetailResponse({ shortfall_detail: detail }, expectedShortfallCents);
  },
  getUnreadCount: () => {
    mockViajes.sembrarViajesMock();
    mockAgente.sembrarAvisoDelAgenteMock();
    return mock.mockUnreadCount();
  },
  markNotificationRead: (id) => mock.mockMarkNotificationRead(id),
  markAllNotificationsRead: () => mock.mockMarkAllNotificationsRead(),
  deleteNotification: (id) => mock.mockDeleteNotification(id),
  deleteAllNotifications: async () => decodeBorradoDeNotificaciones(await mock.mockDeleteAllNotifications()),
  getInviterAvatar: (notificationId, expectedSession) => mock.mockInviterAvatar(notificationId, expectedSession),
  getInvitationInviterAvatar: (invitationId, expectedSession) =>
    mock.mockInvitationInviterAvatar(invitationId, expectedSession),
  getPendingInvitations: () => mock.mockPendingInvitations(),
  acceptInvitation: async (id) => acceptInvitationResponse(await mock.mockAcceptInvitation(id)),
  acceptInvitationLink: async (token) =>
    acceptInvitationLinkResponse(await mock.mockAcceptInvitationLink(token)),
  getVistaPreviaDelLink: (token) => mock.mockVistaPreviaDelLink(token),

  getStats: (period) => mock.mockStats(period),
  getStatsDishes: async (period) => decodePlatos(await mock.mockStatsDishes(period)),
  getStatsEvolution: async () => decodeEvolucion(await mock.mockStatsEvolution()),
  getEstadoDelAgente: async () => decodeEstadoDelAgente(await mockAgente.mockEstado()),
  getParaVos: async () => decodeParaVos(await mockAgente.mockParaVos()),
  postCerca: async (u) => decodeCerca(await mockAgente.mockCerca(u)),
  getPresupuesto: async () => decodePresupuesto(await mockAgente.mockPresupuesto()),
  putPresupuesto: async (monto) => {
    if (!montoDePresupuestoValido(monto)) throw new Error('agente_presupuesto_invalido');
    return decodePresupuesto(await mockAgente.mockPutPresupuesto(monto));
  },
  deletePresupuesto: async () => decodePresupuesto(await mockAgente.mockDeletePresupuesto()),
  getCalificacionDeMesa: async (code) => decodeCalificacion(await mockAgente.mockCalificacion(code)),
  putCalificacionDeMesa: async (code, estrellas) => {
    if (!estrellasValidas(estrellas)) throw new Error('agente_estrellas_invalidas');
    return confirmarCalificacion(await mockAgente.mockPutCalificacion(code, estrellas), estrellas);
  },
  getStatsDayparts: async (period) => decodeMomentos(await mock.mockStatsDayparts(period)),
  getStatsIngredients: async (period) => decodeIngredientes(await mock.mockStatsIngredients(period)),
  getStatsRestaurants: async (period, conFoto) => {
    const foto = conFoto ? negociacionDeFoto() : false;
    return decodeTusRestaurantes(await mock.mockStatsRestaurants(period, { statsVersion: 2, foto }), { foto });
  },

  getFriends: () => mock.mockFriends(),
  getBlockedUsers: async () => decodeBlockedUsers(await mock.mockBlockedUsers()),
  getFriendAvatarNotice: async (expectedSession) => decodeFriendAvatarNotice(
    await mock.mockFriendAvatarNotice(expectedSession),
  ),
  acknowledgeFriendAvatarNotice: async (acknowledgement, expectedSession) => decodeFriendAvatarNotice(
    await mock.mockAcknowledgeFriendAvatarNotice(acknowledgement, expectedSession),
  ),
  getFriendAvatar: (friendId, expectedSession) => mock.mockFriendAvatar(friendId, expectedSession),
  addFriend: async (query) => friendRequestCreatedResponse(await mock.mockAddFriend(query)),
  getIncomingFriendRequests: async () => friendRequestsResponse(
    await mock.mockFriendRequests('incoming'),
    'incoming',
  ),
  getOutgoingFriendRequests: async () => friendRequestsResponse(
    await mock.mockFriendRequests('outgoing'),
    'outgoing',
  ),
  acceptFriendRequest: (requestId) => mock.mockAcceptFriendRequest(requestId),
  rejectFriendRequest: (requestId) => mock.mockRejectFriendRequest(requestId),
  cancelFriendRequest: async (requestId) => {
    friendRequestCancelledResponse(await mock.mockCancelFriendRequest(requestId));
  },
  blockUser: (userId) => mock.mockBlockUser(userId),
  unblockUser: (userId) => mock.mockUnblockUser(userId),
  removeFriend: (friendId) => mock.mockRemoveFriend(friendId),
  getGroups: () => mock.mockGroups(),
  getGroup: (id) => mock.mockGroupDetail(id),
  createGroup: (name, icon) => mock.mockCreateGroup(name, icon),
  addGroupMember: (groupId, friendId) => mock.mockAddGroupMember(groupId, friendId),
  removeGroupMember: (groupId, friendId) => mock.mockRemoveGroupMember(groupId, friendId),
  deleteGroup: (groupId) => mock.mockDeleteGroup(groupId),

  // ─── AF-VIAJES · el mock responde lo que el dueño; se decodifica igual ───
  getViajes: async (estado) => {
    assertViajesHabilitado();
    const turno = ultimoVisto.turno();
    const l = decodeListaDeViajes(await mockViajes.mockListarViajes(estado, { version: 15 }), estado);
    if (estado === 'abiertos') recordarViajesAbiertos(turno, l.viajes);
    return l;
  },
  getInvitacionesAViajes: async () => {
    assertViajesHabilitado();
    return decodeInvitacionesAViajes(await mockViajes.mockInvitacionesAViajes());
  },
  crearViaje: async (req) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await mockViajes.mockCrearViaje(req, { version: 15 }), 'viajes.crear');
  },
  invitarAlViaje: async (id, miembros) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await mockViajes.mockInvitarAlViaje(id, { miembros }, { version: 15 }), 'viajes.invitar');
  },
  editarViaje: async (id, cambios) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await mockViajes.mockEditarViaje(id, cambios, { version: 15 }), 'viajes.editar');
  },
  eliminarTicketDeViaje: async (id, ticketId) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await mockViajes.mockEliminarTicket(id, ticketId, { version: 15 }), 'viajes.eliminarTicket');
  },
  corregirTicketDeViaje: async (id, ticketId, pedido) => {
    assertViajesHabilitado();
    return decodeTicketCorregido(await mockViajes.mockCorregirTicket(id, ticketId, pedido, { version: 15 }));
  },
  subirFotoDeViaje: async (id, foto) => {
    assertViajesHabilitado();
    validateAvatarInput(foto);
    return decodeFotoDeViaje((await mockViajes.mockSubirFotoDeViaje(id, foto)).cuerpo);
  },
  quitarFotoDeViaje: async (id) => {
    assertViajesHabilitado();
    await mockViajes.mockQuitarFotoDeViaje(id);
  },
  getFotoDeViaje: async (id) => {
    assertViajesHabilitado();
    return mockViajes.mockFotoDeViaje(id);
  },
  ...itinerarioMock,
  queVisitar: queVisitarMock,
  getViaje: async (id) => {
    assertViajesHabilitado();
    const foto = negociacionDeFoto();
    const raw = await mockViajes.mockDetalleViaje(id, { version: 16 });
    return decodeLecturaViaje(foto ? conFotoEnLosTicketsDelViajeMock(raw, foto === 2) : raw, foto);
  },
  aceptarViaje: async (id) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await mockViajes.mockAceptarViaje(id, { version: 15 }), 'viajes.aceptar');
  },
  rechazarViaje: async (id) => {
    assertViajesHabilitado();
    decodeRespuestaDeSalida(await mockViajes.mockRechazarViaje(id), id, 'rechazado');
  },
  actualizarAnticipacion: async (id, dias) => {
    assertViajesHabilitado();
    return decodeAnticipacion(await mockViajes.mockActualizarAnticipacion(id, dias), dias);
  },
  quitarMiembro: async (id, miembroId) => {
    assertViajesHabilitado();
    decodeMiembroQuitado(await mockViajes.mockQuitarMiembro(id, miembroId), id, miembroId);
  },
  salirDeViaje: async (id) => {
    assertViajesHabilitado();
    decodeRespuestaDeSalida(await mockViajes.mockSalirDeViaje(id), id, 'salio');
  },
  revisarTicketDeViaje: async (id, recibo) => {
    assertViajesHabilitado();
    return decodeRevisionDeTicket(await mockViajes.mockRevisarTicket(id, { ocr_receipt: recibo }));
  },
  cargarTicketDeViaje: async (id, req) => {
    assertViajesHabilitado();
    return decodeTicketCargado(await mockViajes.mockCargarTicket(id, req, { version: 15 }));
  },
  cargarGastoDeViaje: async (id, req) => {
    assertViajesHabilitado();
    return decodeGastoCargado(await mockViajes.mockCargarGasto(id, req, { version: 15 }), req);
  },
  getAvatarDeMiembroDeViaje: async (id, miembroId) => {
    assertViajesHabilitado();
    return mockViajes.mockAvatarDeMiembro(id, miembroId);
  },
  getTicketDeViaje: async (id, ticketId) => {
    assertViajesHabilitado();
    const foto = negociacionDeFoto();
    const raw = await mockViajes.mockVerTicket(id, ticketId, { version: 15 });
    return decodeTicketDelViaje(foto ? conFotoDelTicketDeViajeMock(raw, foto === 2) : raw, 'viajes.ticket', foto);
  },
  elegirEnTicketDeViaje: async (id, ticketId, req) => {
    assertViajesHabilitado();
    return decodeTicketDelViaje(await mockViajes.mockElegirEnTicket(id, ticketId, req, { version: 15 }), 'viajes.seleccion');
  },
  marcarPresentesEnTicket: async (id, ticketId, presentes) => {
    assertViajesHabilitado();
    return decodeTicketDelViaje(await mockViajes.mockMarcarPresentes(id, ticketId, { presentes }, { version: 15 }), 'viajes.presentes');
  },
  getCierreDeViaje: async (id) => {
    assertViajesHabilitado();
    return decodeVistaPreviaCierre(await mockViajes.mockVistaPreviaCierre(id, { version: 15 }));
  },
  cerrarViaje: async (id, tipos) => {
    assertViajesHabilitado();
    return decodeDetalleViaje(await mockViajes.mockCerrarViaje(id, { version: 15, tipos }), 'viajes.cerrar');
  },
  marcarTransferenciaDeViaje: async (id, transferenciaId, accion) => {
    assertViajesHabilitado();
    return decodeMarcaDeTransferencia(await mockViajes.mockMarcarTransferencia(id, transferenciaId, accion), transferenciaId);
  },
  getResumenDeViaje: async (id) => {
    assertViajesHabilitado();
    return decodeResumenDeViaje(await mockViajes.mockResumenDeViaje(id), id);
  },
  getNotasDeViaje: async (id) => {
    assertViajesHabilitado();
    return decodePizarron(await mockViajes.mockNotasDeViaje(id), id);
  },
  getVisitasDeViajes: async (params) => {
    assertViajesHabilitado();
    const foto = negociacionDeFoto();
    const raw = await mockViajes.mockVisitasDeViajes(params?.cursor ? { cursor: params.cursor } : {});
    return decodeVisitasDeViajes(foto ? await conFotoEnLasVisitasMock(raw, foto === 2) : raw, foto);
  },
  crearNotaDeViaje: async (id, pedido) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await mockViajes.mockCrearNota(id, pedido), true, 'viajes.notas.crear');
  },
  editarNotaDeViaje: async (id, notaId, pedido) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await mockViajes.mockEditarNota(id, notaId, pedido), false, 'viajes.notas.editar').apartado;
  },
  borrarNotaDeViaje: async (id, notaId, version) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await mockViajes.mockBorrarNota(id, notaId, { version: String(version) }), false, 'viajes.notas.borrar').apartado;
  },
  tildarItemDeNota: async (id, notaId, itemId, tildado) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await mockViajes.mockTildarItemDeNota(id, notaId, itemId, { tildado }), false, 'viajes.notas.tildar').apartado;
  },
  ordenarNotasDeViaje: async (id, ids) => {
    assertViajesHabilitado();
    return decodeEscrituraDeNotas(await mockViajes.mockOrdenarNotas(id, { ids: [...ids] }), false, 'viajes.notas.ordenar').apartado;
  },
  getLinkDeInvitacion: async () => {
    assertLinkDeInvitacion();
    return decodeLinkDeInvitacion(await mockLink.mockLinkDeInvitacion(), 'invite_link');
  },
  cambiarLinkDeInvitacion: async () => {
    assertLinkDeInvitacion();
    return decodeLinkDeInvitacion(await mockLink.mockCambiarLinkDeInvitacion(), 'invite_link.revoke');
  },
};

// D363 · D367 · la envoltura del tutorial: con el ejemplo apagado, todo pasa tal cual.
export const api: Api = envolverApi(IS_MOCK ? mockApi : realApi);
