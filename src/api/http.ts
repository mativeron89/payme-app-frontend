import { olvidarSolicitud } from './joinRequests';
import { assertSessionStateWitness, createSession, invalidateSession, isCurrentSession, loadSession, persistSessionTombstone, replaceCurrentSession, saveSession, SessionStorageInvalidationError, type SessionStateWitness, type StoredSession } from './storage';
import type { ApiError, LoginResponse, RegisterRequest, RegisterResponse, TokenPair } from './types';
import { MAX_AVATAR_OUTPUT_BYTES, validatePrivateAvatarBlob, type PrivateAvatarBlob } from './profileIdentity';
import { decodeGoogleContinueResponse, decodeSocialSessionResponse } from './socialAuth';

/**
 * Cliente HTTP real contra el app backend (contract-mirror/).
 * - Auth: `Authorization: Bearer <access_token>`.
 * - Refresh ROTATIVO (README_v2.5.2 §rotation): cada POST /auth/refresh
 *   devuelve un refresh_token NUEVO que reemplaza al anterior SIEMPRE.
 *   Reusar el viejo revoca la sesión (refresh_reuse_detected).
 * - Ante 401 en una request: un único intento de refresh + retry; un fallo pasajero
 *   conserva la sesión y se comunica como error de red.
 */

const BASE_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const SESSION_LOCK = 'payme-session-state';

let onSessionExpiredCb: (() => void) | null = null;
let onLegalAcceptanceRequiredCb: (() => void) | null = null;
let onUsernameRequiredCb: (() => void) | null = null;
const refreshInFlight = new Map<string, Promise<StoredSession | null>>();

export function setOnSessionExpired(cb: (() => void) | null): void {
  onSessionExpiredCb = cb;
}

/**
 * LEGAL-3.0.0 (AF1) · el dueño responderá `428 legal_acceptance_required` en
 * `requireAuth` cuando falte aceptar el paquete legal vigente (AB2). Este
 * gancho lo avisa una vez por request para que la app abra la puerta de
 * aceptación (AF2); el error se propaga igual, nunca se traga.
 */
export function setOnLegalAcceptanceRequired(cb: (() => void) | null): void {
  onLegalAcceptanceRequiredCb = cb;
}

export const LEGAL_ACCEPTANCE_REQUIRED = 'legal_acceptance_required';

function notifyLegalAcceptanceRequired(err: unknown): void {
  if (err instanceof HttpError && err.status === 428 && err.body?.error === LEGAL_ACCEPTANCE_REQUIRED) {
    onLegalAcceptanceRequiredCb?.();
  }
}

/**
 * AF-USUARIO-ARROBA · decisión 93 · con `USERNAME_ENABLED` encendido, el dueño
 * responde `428 username_required` en toda ruta autenticada a una cuenta sin @,
 * DESPUÉS de la puerta legal (`contract-mirror/middleware/auth.js`). Mismo
 * mecanismo que el 428 legal: se avisa una vez por request para que la app
 * abra la pantalla del @, y el error se propaga igual. Apagado, el dueño no lo
 * emite y este gancho nunca corre.
 */
export function setOnUsernameRequired(cb: (() => void) | null): void {
  onUsernameRequiredCb = cb;
}

export const USERNAME_REQUIRED = 'username_required';

function notifyUsernameRequired(err: unknown): void {
  if (err instanceof HttpError && err.status === 428 && err.body?.error === USERNAME_REQUIRED) {
    onUsernameRequiredCb?.();
  }
}

export class HttpError extends Error {
  readonly status: number;
  readonly body: ApiError | null;

  declare readonly retryAfter?: string;

  constructor(status: number, body: ApiError | null, retryAfter?: string) {
    super(body?.error ?? `http_${status}`);
    this.status = status;
    this.body = body;
    if (retryAfter !== undefined) this.retryAfter = retryAfter;
  }
}

/** Fallo de transporte o renovación sin respuesta concluyente. */
export class HttpNetworkError extends TypeError {
  constructor(cause: unknown, message = cause instanceof Error ? cause.message : 'network_error') {
    super(message, { cause });
    this.name = 'HttpNetworkError';
  }
}

/**
 * AF-20 · n89 · cierra la costura C-02 (Web Locks).
 *
 * «No hay Web Locks» se distingue de «la acción corrió» con un CENTINELA
 * propio, y no con `null`. Antes era `null`: una acción que resolviera `null`
 * legítimamente se leía como «no corrió», y los llamadores con fallback
 * (`invalidateSessionSerialized`, `persistNewSession`) la ejecutaban DOS veces,
 * una bajo el lock y otra fuera. Sobre la sesión, eso es una invalidación o un
 * guardado duplicado. Un `symbol` no puede salir de ninguna acción por
 * accidente.
 */
export const SIN_WEB_LOCKS: unique symbol = Symbol('sin-web-locks');

export async function withSessionLock<T>(action: () => Promise<T> | T): Promise<T | typeof SIN_WEB_LOCKS> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return SIN_WEB_LOCKS;
  return locks.request(SESSION_LOCK, { mode: 'exclusive' }, action);
}

/**
 * Participación pública en la misma exclusión de sesión. Se usa sólo para
 * productores mock que persisten dentro de su adapter; los productores reales
 * ya entran por `persistNewSession`.
 */
export async function runWithSessionStateLock<T>(action: () => Promise<T> | T): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return action();
  return locks.request(SESSION_LOCK, { mode: 'exclusive' }, action);
}

/**
 * Marca la familia antes de esperar el lock y después ejecuta el CAS físico.
 * Si el primer journal falla, `invalidateSession` conserva el marcador volátil,
 * intenta la limpieza física y recién entonces propaga el fallo de storage.
 */
export async function invalidateSessionSerialized(session: StoredSession): Promise<boolean> {
  // Antes de ceder el control: un cierre tardío de A no puede borrar la espera de B.
  if (isCurrentSession(session)) olvidarSolicitud();
  try {
    persistSessionTombstone(session);
  } catch {
    // No se abandona la limpieza física por un fallo del journal.
  }
  const locked = await withSessionLock(() => invalidateSession(session));
  return locked === SIN_WEB_LOCKS ? invalidateSession(session) : locked;
}

async function parseBody(res: Response): Promise<ApiError | null> {
  try {
    return (await res.json()) as ApiError;
  } catch {
    return null;
  }
}

/**
 * B-06: sin timeout, "se perdió la respuesta" es un fetch colgado minutos —
 * el usuario mira una pantalla muerta y termina recargando o reintentando a
 * ciegas. 30s es holgado para un pago con Stripe de por medio; lo que se gana
 * es convertir el cuelgue en un error manejable (y la clave de idempotencia
 * se conserva, así que el reintento cae en el replay del backend).
 */
const REQUEST_TIMEOUT_MS = 30_000;
export const OCR_TIMEOUT_MS = 60_000;

/** Bytes observados por el navegador durante el multipart exclusivo del OCR. */
export interface UploadProgress {
  loadedBytes: number;
  /** `null` significa que el navegador no pudo computar el largo total. */
  totalBytes: number | null;
}

export type UploadProgressListener = (progress: UploadProgress) => void;

type SuccessReader<T> = (response: Response) => Promise<T>;

async function rawRequestAs<T>(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
  readSuccess: SuccessReader<T> = async (response) => (await response.json()) as T,
  extraHeaders: Readonly<Record<string, string>> = {},
  cache?: RequestCache,
  itinerario?: { signal?: AbortSignal },
): Promise<T> {
  const headers: Record<string, string> = { ...extraHeaders };
  if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const ctrl = new AbortController();
  const cancelar = () => ctrl.abort();
  if (itinerario?.signal?.aborted) cancelar();
  else itinerario?.signal?.addEventListener('abort', cancelar, { once: true });
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      signal: ctrl.signal,
      ...(cache && { cache }),
      ...((itinerario || path === '/auth/refresh') && { redirect: 'error' as const }),
    }).catch((cause: unknown) => {
      if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
      throw new HttpNetworkError(cause);
    });
    // El body puede colgar después de recibir headers: conservar el timer
    // hasta json() evita dejar un journal monetario en sending eterno.
    // La renovación sólo admite 200. No se divulga el cuerpo del rechazo.
    if (path === '/auth/refresh' && res.status !== 200) throw new HttpError(res.status, null);
    if (itinerario && res.status === 429) {
      throw new HttpError(429, await parseBody(res), res.headers.get('Retry-After') ?? undefined);
    }
    if (!res.ok) throw new HttpError(res.status, await parseBody(res));
    return await readSuccess(res);
  } finally {
    itinerario?.signal?.removeEventListener('abort', cancelar);
    clearTimeout(timer);
  }
}

async function rawRequest<T>(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  return rawRequestAs<T>(method, path, body, token, timeoutMs);
}

/**
 * Transporte multipart exclusivo de `POST /api/ocr`.
 *
 * No amplía ni reemplaza `rawRequestAs`: creación de mesa, pagos, refunds y
 * toda otra mutación conservan `fetch`. XHR existe acá únicamente porque el
 * navegador no publica progreso de subida mediante fetch.
 */
function rawOcrUploadRequest<T>(
  body: FormData,
  token: string,
  onProgress?: UploadProgressListener,
  viaje = false,
  fotoDelTicket: boolean | 2 = false,
  paginas = false,
  direccion = false,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    // Extensión opt-in del owner: las pestañas anteriores siguen recibiendo v2 sin claves nuevas.
    // D209 · `totals_version=1` (string exacto) negocia `ticket_totals`.
    // AF-NOCHE-COMANDA · `warnings_version=2` negocia `no_prices_found`.
    // D218 · D224 · `adjustments_version=2` negocia `ticket_adjustments` con el
    // cargo por servicio, y elige la LECTURA NUEVA del ticket (App Backend
    // 2.168.0): sin ella, el cargo puede llegar como un plato (D212).
    // AF-NOMBRES-CORREGIDOS · D240 punto 15 · `names_version=1` (App Backend
    // 2.170.0): cada plato llega con el nombre corregido en `name` y lo que
    // decía el ticket en `original_name`, para poder volver a él.
    // AF-VIAJES · D242 · `trip_version=1` sólo dentro de un viaje: el dueño firma
    // en el recibo la huella del ticket (el duplicado, 1k) y publica la fecha
    // impresa. Sin el viaje, el pedido de siempre, byte a byte.
    // D464 · D466 · `ticket_image_version=1` SÓLO con la capacidad encendida: el
    // dueño guarda la foto únicamente si el cliente lo pide, porque esta pantalla
    // es la que avisa que se conserva. Sin la capacidad, el pedido de siempre.
    // D484 · D486 · `pages_version=1` SÓLO con dos o más fotos y la capacidad
    // encendida (el campo `images`); con una, el pedido de siempre, byte a byte.
    // `ticket_image_version=2` (la 1 más `pages`) sólo con la foto Y las varias
    // fotos encendidas.
    // D504 · D507 · `local_address_version=1` (App Backend 2.201.0) sólo en la
    // lectura de una mesa: el dueño publica la dirección del local para
    // reenviarla a `POST /api/restaurants/resolve`. Un viaje no resuelve
    // restaurante, así que no la pide. Nunca se muestra (Aviso 3.1.0 §6).
    xhr.open('POST', `${BASE_URL}/api/ocr?contract_version=2&receipt_version=1&totals_version=1&warnings_version=2&adjustments_version=2&names_version=1${viaje ? '&trip_version=1' : ''}${fotoDelTicket === 2 ? '&ticket_image_version=2' : fotoDelTicket ? '&ticket_image_version=1' : ''}${paginas ? '&pages_version=1' : ''}${direccion ? '&local_address_version=1' : ''}`);
    xhr.responseType = 'json';
    xhr.timeout = OCR_TIMEOUT_MS;
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    // Cada retry por refresh empieza sin total conocido. Así un 401 después de
    // haber subido parte del body no deja pintado el porcentaje del intento viejo.
    onProgress?.({ loadedBytes: 0, totalBytes: null });
    xhr.upload.onprogress = (event) => {
      const loaded = Number.isFinite(event.loaded) && event.loaded >= 0 ? event.loaded : 0;
      const total = event.lengthComputable && Number.isFinite(event.total) && event.total > 0
        ? event.total
        : null;
      onProgress?.({
        loadedBytes: total === null ? loaded : Math.min(loaded, total),
        totalBytes: total,
      });
    };

    xhr.onload = () => {
      const ok = xhr.status >= 200 && xhr.status < 300;
      if (!ok) {
        // Igual que `parseBody(fetch)`: JSON válido se conserva para que
        // HttpError/extractApiError vean el código; JSON inválido queda null.
        const bodyError = xhr.response === null ? null : xhr.response as ApiError;
        reject(new HttpError(xhr.status, bodyError));
        return;
      }
      resolve(xhr.response as T);
    };
    xhr.onerror = () => reject(new TypeError('network_error'));
    const abort = () => reject(new DOMException('aborted', 'AbortError'));
    xhr.onabort = abort;
    // Conserva la misma clase observable que el AbortController del riel fetch.
    xhr.ontimeout = abort;
    xhr.send(body);
  });
}

type ParRenovado = Pick<TokenPair, 'access_token' | 'refresh_token'>;

async function leerParRenovado(response: Response): Promise<ParRenovado> {
  // No propagar un SyntaxError que pueda incluir parte del cuerpo.
  const value: unknown = await response.json().catch(() => null);
  if (!value || typeof value !== 'object'
      || !('access_token' in value) || typeof value.access_token !== 'string' || !value.access_token.trim()
      || !('refresh_token' in value) || typeof value.refresh_token !== 'string' || !value.refresh_token.trim()) {
    throw new Error('invalid_refresh_response');
  }
  return { access_token: value.access_token, refresh_token: value.refresh_token };
}

/** Refresh con rotación: guarda el par nuevo de tokens antes de devolver. */
async function tryRefresh(session: StoredSession): Promise<StoredSession | null> {
  if (!isCurrentSession(session)) {
    const current = loadSession();
    // R1 pudo rotar antes de que R2 procese su 401: reutilizar SOLO la misma
    // familia/principal evita un refresh viejo y permite un único retry.
    return current && current.family_id === session.family_id && current.principal_id === session.principal_id
      ? current
      : null;
  }
  const existing = refreshInFlight.get(session.family_id);
  if (existing) return existing;
  const run = async () => {
    if (!isCurrentSession(session)) return null;
    const refrescada = await withSessionLock(async () => {
      const current = loadSession();
      if (!current || current.family_id !== session.family_id || current.principal_id !== session.principal_id) return null;
      if (current.refresh_token !== session.refresh_token) return current;
      // Si otra pestaña ya rotó, sólo sirve su par para esta misma familia.
      const renovada = () => {
        const otra = loadSession();
        return otra && otra.family_id === session.family_id && otra.principal_id === session.principal_id
          && otra.refresh_token !== session.refresh_token ? otra : null;
      };
      let par: ParRenovado;
      try {
        par = await rawRequestAs<ParRenovado>('POST', '/auth/refresh', {
          refresh_token: session.refresh_token,
        }, undefined, REQUEST_TIMEOUT_MS, leerParRenovado);
      } catch (cause) {
        const otra = renovada();
        if (otra) return otra;
        if (cause instanceof HttpError && [400, 401, 403].includes(cause.status)) return null;
        throw new HttpNetworkError(cause, 'network_error');
      }
      const updated: StoredSession = { ...session, ...par };
      try {
        return replaceCurrentSession(session, updated) ? updated : renovada();
      } catch {
        // Si el nuevo par no se pudo guardar, conservar el cierre seguro.
        return null;
      }
    });
    // Sin Web Locks no hay refresh, como antes: sin exclusión cross-tab no se
    // rota un refresh token a ciegas.
    return refrescada === SIN_WEB_LOCKS ? null : refrescada;
  };
  const pending = run().finally(() => refreshInFlight.delete(session.family_id));
  refreshInFlight.set(session.family_id, pending);
  return pending;
}

/**
 * Request PÚBLICA (sin sesión). Los POST sociales pasan el body sólo por acá.
 * AF-5 · `timeoutMs` opcional: la vista previa del link corta a 1,5 s (sin él, el de siempre).
 */
export async function httpPublicRequest<T>(method: string, path: string, body?: unknown, timeoutMs?: number): Promise<T> {
  return rawRequest<T>(method, path, body, undefined, timeoutMs);
}

async function authenticatedRequest<T>(
  expectedSession: StoredSession | undefined,
  run: (session: StoredSession) => Promise<T>,
  opcion?: 'itinerario',
): Promise<T> {
  const session = expectedSession ?? loadSession();
  if (!session || !isCurrentSession(session)) throw new HttpError(401, { error: 'auth_required' });
  try {
    return await run(session);
  } catch (err) {
    notifyLegalAcceptanceRequired(err);
    notifyUsernameRequired(err);
    if (err instanceof HttpError && err.status === 401) {
      const refreshed = await tryRefresh(session);
      if (refreshed && refreshed.family_id === session.family_id && refreshed.principal_id === session.principal_id && isCurrentSession(refreshed)) {
        if (opcion === 'itinerario') throw err;
        return run(refreshed);
      }
      // El tombstone se escribe antes de esperar el lock. Así un refresh de
      // otra pestaña que ya está en red no puede restaurar esta familia.
      let invalidatedCurrent = false;
      try {
        invalidatedCurrent = await invalidateSessionSerialized(session);
      } catch {
        // persistSessionTombstone conserva un marcador fail-closed en memoria.
      }
      if (invalidatedCurrent) onSessionExpiredCb?.();
    }
    throw err;
  }
}

/** Request autenticada con retry-tras-refresh (una sola vez). */
export async function httpRequest<T>(
  method: string,
  path: string,
  body?: unknown,
  expectedSession?: StoredSession,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  return authenticatedRequest(expectedSession, (session) => (
    rawRequest<T>(method, path, body, session.access_token, timeoutMs)
  ));
}

/**
 * Upload autenticado del ticket, con el mismo refresh rotativo y la misma
 * invalidación de sesión que `httpRequest`, pero sin tocar su transporte.
 */
export async function httpOcrUploadRequest<T>(
  body: FormData,
  onProgress?: UploadProgressListener,
  opciones: {
    readonly viaje?: boolean;
    readonly fotoDelTicket?: boolean | 2;
    readonly paginas?: boolean;
    readonly direccion?: boolean;
  } = {},
): Promise<T> {
  return authenticatedRequest(undefined, (session) => (
    rawOcrUploadRequest<T>(
      body, session.access_token, onProgress, opciones.viaje === true,
      opciones.fotoDelTicket === 2 ? 2 : opciones.fotoDelTicket === true, opciones.paginas === true,
      opciones.direccion === true,
    )
  ));
}

/** JSON autenticado con headers contractuales extra (p. ej. If-Match). */
export async function httpRequestWithHeaders<T>(
  method: string,
  path: string,
  body: unknown,
  headers: Readonly<Record<string, string>>,
  expectedSession: StoredSession,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  return authenticatedRequest(expectedSession, (session) => rawRequestAs<T>(
    method, path, body, session.access_token, timeoutMs,
    async (response) => (await response.json()) as T,
    headers,
  ));
}

/** DELETE privado cuyo contrato exitoso es exactamente 204 sin body. */
export async function httpNoContentRequest(
  method: 'DELETE',
  path: string,
  headers: Readonly<Record<string, string>>,
  expectedSession: StoredSession,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<void> {
  return authenticatedRequest(expectedSession, (session) => rawRequestAs<void>(
    method, path, undefined, session.access_token, timeoutMs,
    async (response) => {
      if (response.status !== 204) throw new Error('no_content_response_malformed');
    },
    headers,
  ));
}

/**
 * Bytes privados del avatar. El bearer viaja por el mismo transporte que el
 * JSON, con refresh único; `cache:no-store` se exige en request y response.
 */
export async function httpPrivateAvatarRequest(
  path: string,
  expectedSession: StoredSession,
  timeoutMs = 15_000,
  policy: { readonly requireAuthorizationVary?: boolean; readonly forbidEtag?: boolean } = {},
): Promise<PrivateAvatarBlob> {
  return authenticatedRequest(expectedSession, (session) => rawRequestAs<PrivateAvatarBlob>(
    'GET', path, undefined, session.access_token, timeoutMs,
    async (response) => {
      const cacheControl = response.headers.get('cache-control')?.toLowerCase() ?? '';
      if (!cacheControl.split(',').map((part) => part.trim()).includes('private')
          || !cacheControl.split(',').map((part) => part.trim()).includes('no-store')) {
        throw new Error('avatar_response_cache_policy_invalid');
      }
      if (policy.requireAuthorizationVary) {
        const vary = response.headers.get('vary')?.split(',').map((part) => part.trim().toLowerCase()) ?? [];
        if (!vary.includes('authorization')) throw new Error('avatar_response_vary_invalid');
      }
      if (policy.forbidEtag && response.headers.has('etag')) {
        throw new Error('avatar_response_etag_forbidden');
      }
      const contentLength = response.headers.get('content-length');
      if (contentLength === null || !/^\d+$/.test(contentLength)
          || Number(contentLength) < 1 || Number(contentLength) > MAX_AVATAR_OUTPUT_BYTES) {
        throw new Error('avatar_response_size_invalid');
      }
      const blob = response.headers.get('content-type')?.toLowerCase() === 'image/jpeg'
        ? await response.blob()
        : (() => { throw new Error('avatar_response_media_type_invalid'); })();
      if (blob.size !== Number(contentLength)) throw new Error('avatar_response_size_invalid');
      return validatePrivateAvatarBlob(blob);
    },
    { Accept: 'image/jpeg' },
    'no-store',
  ));
}

/**
 * D464 · D466 · el tope de bytes que se acepta de una foto del ticket. El dueño
 * publica hasta 40 KB la miniatura y 600 KB la completa
 * (`contract/ticket-image-v1.json`, `capacidad.modos`); se deja holgura, pero
 * no tanta como para que una respuesta rara llene la memoria.
 */
export const MAX_FOTO_DEL_TICKET_BYTES = { thumb: 64 * 1024, full: 1024 * 1024 } as const;

/**
 * D464 · D466 · `GET …/ticket-image/thumb|full` (App Backend 2.193.0, apagada):
 * los bytes WebP de la foto del ticket, con la sesión que la pidió.
 *
 * - El dueño responde `private, max-age=0, must-revalidate`, con ETag y
 *   `Vary: Authorization`. Se exige `private` y `Vary: Authorization`; sin
 *   `private` la respuesta podría guardarse en una caché compartida.
 * - El pedido va con `cache: 'no-store'`: la foto no queda en la caché HTTP del
 *   navegador, sólo en la memoria de la sesión (`fotosDeTicketsEnMemoria`). Por
 *   eso no se revalida con `If-None-Match`: cada entrada la vuelve a bajar.
 * - Sólo `image/webp`, con su firma (`RIFF····WEBP`) y dentro del tope.
 * - Un 404 (`ticket_image_not_found`, o el 404 propio de la mesa o el ticket)
 *   llega como `HttpError` 404: «sin foto».
 */
export async function httpPrivateTicketImageRequest(
  path: string,
  tamano: 'thumb' | 'full',
  expectedSession: StoredSession,
  timeoutMs = 20_000,
): Promise<Blob> {
  const maximo = MAX_FOTO_DEL_TICKET_BYTES[tamano];
  return authenticatedRequest(expectedSession, (session) => rawRequestAs<Blob>(
    'GET', path, undefined, session.access_token, timeoutMs,
    async (response) => {
      const cacheControl = (response.headers.get('cache-control')?.toLowerCase() ?? '').split(',').map((p) => p.trim());
      if (!cacheControl.includes('private')) throw new Error('ticket_image_cache_policy_invalid');
      const vary = response.headers.get('vary')?.split(',').map((part) => part.trim().toLowerCase()) ?? [];
      if (!vary.includes('authorization')) throw new Error('ticket_image_vary_invalid');
      if (response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'image/webp') {
        throw new Error('ticket_image_media_type_invalid');
      }
      const contentLength = response.headers.get('content-length');
      if (contentLength !== null && (!/^\d+$/.test(contentLength) || Number(contentLength) < 1 || Number(contentLength) > maximo)) {
        throw new Error('ticket_image_size_invalid');
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length < 12 || bytes.length > maximo
          || (contentLength !== null && bytes.length !== Number(contentLength))) {
        throw new Error('ticket_image_size_invalid');
      }
      const firma = String.fromCharCode(...bytes.subarray(0, 4)) + String.fromCharCode(...bytes.subarray(8, 12));
      if (firma !== 'RIFFWEBP') throw new Error('ticket_image_signature_invalid');
      return new Blob([bytes], { type: 'image/webp' });
    },
    { Accept: 'image/webp' },
    'no-store',
  ));
}

/** JSON privado: no se admite que navegador/CDN lo cachee como respuesta común. */
export async function httpPrivateJsonRequest<T>(
  path: string,
  expectedSession?: StoredSession,
  timeoutMs = REQUEST_TIMEOUT_MS,
  policy: { readonly requireAuthorizationVary?: boolean; readonly forbidEtag?: boolean } = {},
): Promise<T> {
  return authenticatedRequest(expectedSession, (session) => rawRequestAs<T>(
    'GET', path, undefined, session.access_token, timeoutMs,
    async (response) => {
      const cacheControl = response.headers.get('cache-control')?.toLowerCase() ?? '';
      const tokens = cacheControl.split(',').map((part) => part.trim());
      if (!tokens.includes('private') || !tokens.includes('no-store')) {
        throw new Error('private_json_cache_policy_invalid');
      }
      if (policy.requireAuthorizationVary) {
        const vary = response.headers.get('vary')?.split(',').map((part) => part.trim().toLowerCase()) ?? [];
        if (!vary.includes('authorization')) throw new Error('private_json_vary_invalid');
      }
      if (policy.forbidEtag && response.headers.has('etag')) {
        throw new Error('private_json_etag_forbidden');
      }
      if (response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
        throw new Error('private_json_media_type_invalid');
      }
      return (await response.json()) as T;
    },
    { Accept: 'application/json' },
    'no-store',
  ));
}

/** Mutación JSON privada cuya respuesta conserva el mismo contrato no-store. */
export async function httpPrivateJsonMutationRequest<T>(
  path: string,
  body: unknown,
  expectedSession: StoredSession,
  timeoutMs = REQUEST_TIMEOUT_MS,
  /**
   * AF2 · `PUT` para las preferencias de notificaciones (E1); `POST` sigue siendo el default. D554 · `DELETE` para el
   * presupuesto del agente (`DELETE /agente/presupuesto` vuelve al promedio y contesta el presupuesto).
   */
  method: 'POST' | 'PUT' | 'DELETE' = 'POST',
  /**
   * D554 · `requireAuthorizationVary: false` sólo para `/api/agente`: su router manda `Cache-Control: private,
   * no-store` en toda respuesta pero no `Vary` (contrato `agente-e1-v1`). El resto lo sigue exigiendo.
   */
  policy: { readonly forbidEtag?: boolean; readonly requireAuthorizationVary?: boolean } = {},
): Promise<T> {
  return authenticatedRequest(expectedSession, (session) => rawRequestAs<T>(
    method, path, body, session.access_token, timeoutMs,
    async (response) => {
      const cacheControl = response.headers.get('cache-control')?.toLowerCase() ?? '';
      const tokens = cacheControl.split(',').map((part) => part.trim());
      if (!tokens.includes('private') || !tokens.includes('no-store')) {
        throw new Error('private_json_cache_policy_invalid');
      }
      const vary = response.headers.get('vary')?.split(',').map((part) => part.trim().toLowerCase()) ?? [];
      if (policy.requireAuthorizationVary !== false && !vary.includes('authorization')) {
        throw new Error('private_json_vary_invalid');
      }
      if (policy.forbidEtag !== false && response.headers.has('etag')) throw new Error('private_json_etag_forbidden');
      if (response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
        throw new Error('private_json_media_type_invalid');
      }
      return (await response.json()) as T;
    },
    { Accept: 'application/json', 'Content-Type': 'application/json' },
    'no-store',
  ));
}

/**
 * Request de INVITADO (sin login): el guest token va en el header
 * X-Guest-Token (middleware/auth.js → guestOrAuth acepta ?t= o ese header).
 */
export async function httpGuestRequest<T>(
  method: string,
  path: string,
  guestToken: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { 'X-Guest-Token': guestToken };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  // B-06: el invitado también paga por acá. Sin timeout, un pago colgado deja
  // la pantalla muerta y empuja al reintento a ciegas — el mismo agujero.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    if (!res.ok) throw new HttpError(res.status, await parseBody(res));
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function sameSessionSnapshot(origin: StoredSession | null, current: StoredSession | null): boolean {
  if (origin === null || current === null) return origin === current;
  return origin.access_token === current.access_token
    && origin.refresh_token === current.refresh_token
    && origin.family_id === current.family_id
    && origin.principal_id === current.principal_id
    && JSON.stringify(origin.user ?? null) === JSON.stringify(current.user ?? null);
}

function assertSessionOrigin(origin: StoredSession | null): void {
  if (!sameSessionSnapshot(origin, loadSession())) throw new Error('session_state_changed');
}

async function persistNewSession(
  r: LoginResponse,
  origin: StoredSession | null,
  onAccepted?: () => void,
  requireWebLock = false,
  expectedStateWitness?: SessionStateWitness,
): Promise<StoredSession> {
  const session = createSession({
    access_token: r.access_token,
    refresh_token: r.refresh_token,
    user: r.user,
  });
  const commit = () => {
    // A y B pueden salir de la misma pantalla: sólo la respuesta cuyo origin
    // sigue exacto puede reemplazarlo. El check y el save comparten el lock.
    if (expectedStateWitness === undefined) assertSessionOrigin(origin);
    else assertSessionStateWitness(expectedStateWitness);
    saveSession(session);
    // El mock muta su store únicamente después de que la autoridad quedó
    // adjudicada; una respuesta stale nunca toca user/paymentMethods.
    onAccepted?.();
  };
  // La UI y httpRequest leen la misma fuente. No se publica una sesión que
  // localStorage no pudo confirmar con round-trip.
  const saved = await withSessionLock(commit);
  // El social auth puede responder desde otra pestaña: sin Web Locks no existe
  // un CAS cross-tab honesto y falla cerrado. Password conserva el fallback
  // histórico, acotado al tramo sincrónico de esta pestaña.
  if (saved === SIN_WEB_LOCKS) {
    if (requireWebLock) throw new Error('session_lock_unavailable');
    commit();
  }
  return session;
}

/** Frontera única social: decode estricto → sesión → lock/round-trip. */
export async function persistSocialSessionResponse(
  value: unknown,
  origin: StoredSession | null,
  onAccepted?: () => void,
  expectedStateWitness?: SessionStateWitness,
): Promise<StoredSession> {
  return persistNewSession(
    decodeSocialSessionResponse(value),
    origin,
    onAccepted,
    true,
    expectedStateWitness,
  );
}

/**
 * AF-17 · la frontera de `google/continue` y `continue/link`, para los DOS
 * rieles: el mock arma el cuerpo con la forma del dueño y pasa por acá, así el
 * decoder estricto también corre en los e2e.
 */
export async function persistGoogleContinueResponse(
  value: unknown,
  via: 'continue' | 'link',
  origin: StoredSession | null,
  onAccepted?: () => void,
): Promise<{ readonly created: boolean; readonly sesionNueva?: StoredSession }> {
  const { session, created } = decodeGoogleContinueResponse(value, via);
  const guardada = await persistSocialSessionResponse(session, origin, onAccepted);
  return created ? { created, sesionNueva: guardada } : { created };
}

export async function httpGoogleContinue(
  path: '/auth/google/continue' | '/auth/google/continue/link' | '/auth/google/redirect/signup',
  body: unknown,
): Promise<{ readonly created: boolean; readonly sesionNueva?: StoredSession }> {
  const origin = loadSession();
  const response = await rawRequest<unknown>('POST', path, body);
  // AF-GOOGLE-ALTA-REDIRECT · el canje del alta en la misma pestaña «corre
  // exactamente la lógica de /google/continue» (wire §5): misma respuesta.
  return persistGoogleContinueResponse(
    response,
    path === '/auth/google/continue/link' ? 'link' : 'continue',
    origin,
  );
}

export async function httpSocialSession(
  path: string,
  body: unknown,
  expectedStateWitness?: SessionStateWitness,
): Promise<StoredSession> {
  const origin = loadSession();
  const response = await rawRequest<unknown>('POST', path, body);
  return persistSocialSessionResponse(response, origin, undefined, expectedStateWitness);
}

export async function httpLogin(email: string, password: string): Promise<StoredSession> {
  const origin = loadSession();
  const r = await rawRequest<LoginResponse>('POST', '/auth/login', { email, password });
  return persistNewSession(r, origin);
}

export async function httpRegister(data: RegisterRequest): Promise<StoredSession> {
  const origin = loadSession();
  const r = await rawRequest<RegisterResponse>('POST', '/auth/register', data);
  return persistNewSession(r, origin);
}

export async function httpLogout(): Promise<void> {
  const session = loadSession();
  // Cerrar la UI no espera la red: un logout colgado no puede dejar a la
  // persona firmando operaciones 30s más. El bearer capturado se revoca en
  // background y nunca se lee una sesión nueva para esa llamada.
  if (!session) return;
  // El resultado se captura desde el inicio para que un rechazo temprano no
  // quede sin handler. Normalmente la limpieza local permite continuar sin
  // esperar la red; si storage falla por completo, esta revocación pasa a ser
  // la única invalidación durable disponible y deja de ser fire-and-forget.
  const remoteRevoked = rawRequest<{ revoked?: unknown }>('POST', '/auth/logout', undefined, session.access_token, 3_000).then(
    (result) => result?.revoked === true,
    () => false,
  );
  // Invalidación durable inmediata; la limpieza física se serializa con el
  // mismo lock que refresh/login. Si apareció otra familia, no se borra.
  try {
    await invalidateSessionSerialized(session);
  } catch (storageError) {
    // Si el bearer físico ya desapareció, se conserva el contrato previo: el
    // fallo del journal se informa de inmediato y la red sigue en background.
    if (storageError instanceof SessionStorageInvalidationError && storageError.physicalSessionRemoved) {
      throw storageError;
    }
    if (await remoteRevoked) return;
    throw storageError;
  }
}

/** El plan no se repite al rotar la sesión. La cabecera multipart la fija el navegador. */
export function httpItinerario(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, signal?: AbortSignal) {
  // Sólo la subida puede sumar los 30 s de interpretación a los 20 s de recepción.
  const espera = body instanceof FormData ? 60_000 : REQUEST_TIMEOUT_MS;
  return authenticatedRequest(undefined, session => rawRequestAs<unknown>(
    method, path, body, session.access_token, espera,
    async response => response.status === 204 ? undefined : response.json(),
    {}, 'no-store', { signal },
  ), 'itinerario');
}
