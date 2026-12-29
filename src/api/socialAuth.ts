import { useEffect, useState, useSyncExternalStore } from 'react';
import { ORIGEN_APP } from '../config/urlApp';
import type { AppConfig, SocialSessionResponse } from './types';
import type { LegalAcceptanceRequest } from './types';

export type SocialAuthStatus = 'pending' | 'authoritative' | 'absent' | 'malformed';

export interface GoogleSocialCapability {
  readonly enabled: boolean;
  readonly registration: boolean;
  readonly login: boolean;
  readonly linking: boolean;
  readonly webClientId: string | null;
}

export interface FacebookSocialCapability {
  readonly enabled: boolean;
  readonly registration: boolean;
  readonly login: boolean;
  readonly appId: string | null;
  readonly redirectUri: string | null;
}

export interface RecoverySocialCapability {
  readonly enabled: boolean;
  readonly completionRoute: '#/recovery' | null;
}

/**
 * AF-17 · `features.google_continue` (App Backend v2.92.0): «Continuar con
 * Google» entra o crea la cuenta en un toque.
 *
 * 🔴 **Vive FUERA de `social_auth.google_sign_in`, a propósito del dueño.** Este
 * front decodifica `google_sign_in` con claves exactas (`GOOGLE_KEYS`): una
 * clave nueva ahí lo declararía malformado y apagaría el login con Google
 * publicado. Por eso `GOOGLE_KEYS` no se toca.
 *
 * Fail-closed a `supported: false`, que NO apaga nada: es la conducta 0.167.0
 * (`/google/login` y `/google/register`) contra un backend 2.91.0. Ausente,
 * mal formada o con una clave de más ⇒ ese camino.
 */
export interface GoogleContinueCapability {
  readonly supported: boolean;
  /** `continue` puede CREAR la cuenta sin invitación: alta pública abierta. */
  readonly oneTapSignup: boolean;
}

/**
 * AF-GOOGLE-REDIRECT · `features.google_redirect` (App Backend v2.136.0,
 * decisiones 92 y 94): «Entrar» con Google en la MISMA pestaña (modo redirect
 * de GIS). Bloque hermano de primer nivel, por la misma razón que
 * `google_continue`.
 *
 * Fail-closed a `enabled: false`, que es el popup de hoy sin cambios:
 * ausente (backend anterior), mal formado, una clave de más o `enabled` que no
 * sea exactamente `true` ⇒ popup. `enabled` es el valor VIVO del dueño.
 */
export interface GoogleRedirectCapability {
  readonly enabled: boolean;
}

export interface SocialAuthState {
  readonly status: SocialAuthStatus;
  readonly google: GoogleSocialCapability;
  readonly facebook: FacebookSocialCapability;
  readonly recovery: RecoverySocialCapability;
  /** Nunca falla a false: un backend viejo debe conservar el ingreso existente. */
  readonly passwordLoginEnabled: true;
  /** El slice no captura birth_date; sólo false autoritativo permite alta social. */
  readonly socialRegistrationBirthDateReady: boolean;
  /**
   * C2b · ¿el dueño abrió el alta sin invitación? **Fail-closed a `false`.**
   *
   * Se decodifica del bloque HERMANO `features.signup`, no de `social_auth`, y
   * por eso su ausencia no degrada a Google ni al login: un backend anterior a
   * C2b simplemente no manda la clave. El contrato lo fija con esas palabras
   * (`contract-mirror/contract/social-auth-v1.json` → `signup_gate.capability_publicada`):
   * `absent_means` y `unknown_or_malformed_means` = **alta CERRADA**, o sea
   * «pedir invitación», nunca «apagar el resto».
   *
   * 🔴 **Y la dirección del fail-closed acá es una sola.** En este módulo hay
   * campos que fallan hacia «no ocultar» —`passwordLoginEnabled`, porque apagar
   * un ingreso que ya existe es una regresión—. Éste es al revés: abrir el alta
   * por un contrato que no se entendió crearía cuentas sin la autoridad que el
   * dueño exige. Ante cualquier duda, cerrada.
   *
   * ⚠️ **No se infiere probando el alta y leyendo el 403**, que es justo el
   * oráculo que la antienumeración evita; el contrato lo dice explícito en
   * `signup_gate.capability_publicada.por_que`.
   */
  readonly publicRegistration: boolean;
  /** AF-17 · decodificada del bloque hermano `features.google_continue`. */
  readonly googleContinue: GoogleContinueCapability;
  /** AF-GOOGLE-REDIRECT · decodificada del bloque hermano `features.google_redirect`. */
  readonly googleRedirect: GoogleRedirectCapability;
  /**
   * AF-GOOGLE-ALTA-REDIRECT · decisión 102 · `features.google_redirect_signup`
   * (App Backend v2.138.0): «Crea tu cuenta» con Google en la misma pestaña.
   * Misma forma y mismo criterio que `google_redirect`; exige además la fase 1
   * encendida, como el dueño (wire §1). Apagado ⇒ el alta en popup de hoy.
   */
  readonly googleRedirectSignup: GoogleRedirectCapability;
  /**
   * AF-VINCULAR-GOOGLE · decisión 107, punto 1 · `features.google_redirect_link`
   * (App Backend v2.141.0): «Vincular Google» en la misma pestaña. Misma forma y
   * criterio; exige además la fase 1 encendida y el vínculo con Google, como el
   * dueño (wire §1). Apagado ⇒ el vínculo en popup de hoy.
   */
  readonly googleRedirectLink: GoogleRedirectCapability;
  /**
   * D268 · S-02 · `features.google_redirect_binding` (App Backend 2.178.0): el
   * canje del redirect atado al navegador que lo empezó (`entrar:`/`crear:` +
   * challenge y `verifier` al canjear). Bloque hermano, claves exactas
   * `['supported']`, `supported === true`. Ausente o con otra forma ⇒ `false`:
   * el redirect de antes, con el registro «sin binding».
   */
  readonly googleRedirectBinding: boolean;
}

const GOOGLE_CONTINUE_OFF: GoogleContinueCapability = { supported: false, oneTapSignup: false };
const GOOGLE_REDIRECT_OFF: GoogleRedirectCapability = { enabled: false };

const GOOGLE_OFF: GoogleSocialCapability = {
  enabled: false,
  registration: false,
  login: false,
  linking: false,
  webClientId: null,
};

const FACEBOOK_OFF: FacebookSocialCapability = {
  enabled: false,
  registration: false,
  login: false,
  appId: null,
  redirectUri: null,
};

const RECOVERY_OFF: RecoverySocialCapability = { enabled: false, completionRoute: null };

function closed(status: SocialAuthStatus): SocialAuthState {
  return {
    status,
    google: GOOGLE_OFF,
    facebook: FACEBOOK_OFF,
    recovery: RECOVERY_OFF,
    passwordLoginEnabled: true,
    socialRegistrationBirthDateReady: false,
    publicRegistration: false,
    googleContinue: GOOGLE_CONTINUE_OFF,
    googleRedirect: GOOGLE_REDIRECT_OFF,
    googleRedirectSignup: GOOGLE_REDIRECT_OFF,
    googleRedirectLink: GOOGLE_REDIRECT_OFF,
    googleRedirectBinding: false,
  };
}

const PENDING = closed('pending');

function plainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function exactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const wanted = [...expected].sort();
  return actual.length === wanted.length && actual.every((key, index) => key === wanted[index]);
}

function boundedString(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum;
}

function validRedirectUri(value: unknown): value is string {
  if (!boundedString(value, 2048)) return false;
  try {
    const url = new URL(value);
    // Por `href` y no por `origin`: el origen de un `blob:` es el de la app.
    return url.href.startsWith(`${ORIGEN_APP}/`)
      && !url.username
      && !url.password
      && !url.search
      && !url.hash;
  } catch {
    return false;
  }
}

const GOOGLE_KEYS = ['enabled', 'registration', 'login', 'linking', 'web_client_id'] as const;
const FACEBOOK_KEYS = ['enabled', 'registration', 'login', 'app_id', 'redirect_uri'] as const;
const RECOVERY_KEYS = ['enabled', 'completion_route'] as const;
const PASSWORD_KEYS = ['enabled'] as const;
const SOCIAL_KEYS = ['facebook_sign_in', 'google_sign_in', 'password_login', 'recovery_email'] as const;
const BIRTH_KEYS = [
  'adulthood_server_authoritative',
  'registration_required',
  'supported',
  'write_once',
] as const;

function decodeGoogle(raw: unknown): Omit<GoogleSocialCapability, 'registration'> & { ownerRegistration: boolean } | null {
  if (!plainObject(raw) || !exactKeys(raw, GOOGLE_KEYS)
      || typeof raw.enabled !== 'boolean'
      || typeof raw.registration !== 'boolean'
      || typeof raw.login !== 'boolean'
      || typeof raw.linking !== 'boolean') return null;
  if (raw.enabled === false) {
    return raw.registration === false && raw.login === false && raw.linking === false
      && raw.web_client_id === null
      ? { ...GOOGLE_OFF, ownerRegistration: false }
      : null;
  }
  if (raw.login !== true || raw.linking !== true
      || typeof raw.web_client_id !== 'string'
      || !/^[A-Za-z0-9._:-]{3,200}$/.test(raw.web_client_id)) return null;
  return {
    enabled: true,
    login: true,
    linking: true,
    webClientId: raw.web_client_id,
    ownerRegistration: raw.registration,
  };
}

function decodeFacebook(raw: unknown): Omit<FacebookSocialCapability, 'registration'> & { ownerRegistration: boolean } | null {
  if (!plainObject(raw) || !exactKeys(raw, FACEBOOK_KEYS)
      || typeof raw.enabled !== 'boolean'
      || typeof raw.registration !== 'boolean'
      || typeof raw.login !== 'boolean') return null;
  if (raw.enabled === false) {
    return raw.registration === false && raw.login === false
      && raw.app_id === null && raw.redirect_uri === null
      ? { ...FACEBOOK_OFF, ownerRegistration: false }
      : null;
  }
  if (raw.registration !== true || raw.login !== true
      || typeof raw.app_id !== 'string' || !/^[0-9]{5,32}$/.test(raw.app_id)
      || !validRedirectUri(raw.redirect_uri)) return null;
  return {
    enabled: true,
    login: true,
    appId: raw.app_id,
    redirectUri: raw.redirect_uri,
    ownerRegistration: true,
  };
}

function decodeRecovery(raw: unknown): RecoverySocialCapability | null {
  if (!plainObject(raw) || !exactKeys(raw, RECOVERY_KEYS) || typeof raw.enabled !== 'boolean') return null;
  if (raw.enabled === false) return raw.completion_route === null ? RECOVERY_OFF : null;
  return raw.completion_route === '#/recovery'
    ? { enabled: true, completionRoute: '#/recovery' }
    : null;
}

/** Las DOS claves exactas que publica el dueño. Cerrado como sus vecinos. */
const SIGNUP_KEYS = ['public_registration', 'supported'] as const;

/**
 * `features.signup` → ¿alta sin invitación? Una clave de más, un tipo que no es
 * booleano o `supported !== true` dejan el alta CERRADA. `supported` se exige
 * explícito y no por presencia, igual que en `account_birth_date`.
 */
function decodeSignup(raw: unknown): boolean {
  if (!plainObject(raw) || !exactKeys(raw, SIGNUP_KEYS)) return false;
  return raw.supported === true && raw.public_registration === true;
}

function birthDateAllowsSocialRegistration(raw: unknown): boolean {
  // LEGAL-3.0.0 (AF1) · el bloque pasa a ser OPCIONAL: cuando el dueño retire
  // la fecha de nacimiento (AB2/AB3) dejará de publicarlo, y su ausencia no
  // debe apagar el alta social. Presente, se sigue exigiendo exacto y válido;
  // presente y malformado (incluido `null`) sigue cerrando, como hasta hoy.
  if (raw === undefined) return true;
  return plainObject(raw)
    && exactKeys(raw, BIRTH_KEYS)
    && raw.supported === true
    && raw.registration_required === false
    && raw.write_once === true
    && raw.adulthood_server_authoritative === true;
}

/** Las DOS claves exactas de `features.google_continue` (v2.92.0). */
const GOOGLE_CONTINUE_KEYS = ['one_tap_signup', 'supported'] as const;

function decodeGoogleContinue(raw: unknown): GoogleContinueCapability {
  if (!plainObject(raw) || !exactKeys(raw, GOOGLE_CONTINUE_KEYS)
      || raw.supported !== true || typeof raw.one_tap_signup !== 'boolean') {
    return GOOGLE_CONTINUE_OFF;
  }
  return { supported: true, oneTapSignup: raw.one_tap_signup };
}

/** Las DOS claves exactas de `features.google_redirect` (v2.136.0). */
const GOOGLE_REDIRECT_KEYS = ['enabled', 'supported'] as const;

function decodeGoogleRedirect(raw: unknown): GoogleRedirectCapability {
  if (!plainObject(raw) || !exactKeys(raw, GOOGLE_REDIRECT_KEYS)
      || raw.supported !== true || typeof raw.enabled !== 'boolean') {
    return GOOGLE_REDIRECT_OFF;
  }
  return { enabled: raw.enabled === true };
}

/** D268 · la clave exacta de `features.google_redirect_binding` (v2.178.0). */
const GOOGLE_REDIRECT_BINDING_KEYS = ['supported'] as const;

function decodeGoogleRedirectBinding(raw: unknown): boolean {
  return plainObject(raw) && exactKeys(raw, GOOGLE_REDIRECT_BINDING_KEYS) && raw.supported === true;
}

/** Decodifica toda la capability como conjunto cerrado y conserva password. */
export function readSocialAuthCapability(config: unknown): SocialAuthState {
  if (!plainObject(config)) return closed('malformed');
  const features = (config as Partial<AppConfig>).features;
  if (!plainObject(features)) return closed('malformed');
  const raw = features.social_auth;
  if (raw === undefined) return closed('absent');
  if (!plainObject(raw) || !exactKeys(raw, SOCIAL_KEYS)) return closed('malformed');

  const google = decodeGoogle(raw.google_sign_in);
  const facebook = decodeFacebook(raw.facebook_sign_in);
  const recovery = decodeRecovery(raw.recovery_email);
  const password = raw.password_login;
  if (!google || !facebook || !recovery
      || !plainObject(password) || !exactKeys(password, PASSWORD_KEYS)
      || password.enabled !== true) return closed('malformed');
  // El owner exige recovery operativo antes de emitir una alta social. Una
  // contradicción no se degrada a "sólo login": invalida el bloque completo.
  if ((google.ownerRegistration || facebook.ownerRegistration) && !recovery.enabled) {
    return closed('malformed');
  }

  const birthReady = birthDateAllowsSocialRegistration(features.account_birth_date);
  return {
    status: 'authoritative',
    google: {
      enabled: google.enabled,
      registration: google.ownerRegistration && birthReady,
      login: google.login,
      linking: google.linking,
      webClientId: google.webClientId,
    },
    facebook: {
      enabled: facebook.enabled,
      registration: facebook.ownerRegistration && birthReady,
      login: facebook.login,
      appId: facebook.appId,
      redirectUri: facebook.redirectUri,
    },
    recovery,
    passwordLoginEnabled: true,
    socialRegistrationBirthDateReady: birthReady,
    publicRegistration: decodeSignup(features.signup),
    // `continue` exige además el login con Google del dueño: sin él, el
    // endpoint está apagado (`googleDark('login')`) y no hay nada que llamar.
    googleContinue: google.login ? decodeGoogleContinue(features.google_continue) : GOOGLE_CONTINUE_OFF,
    // El redirect también exige el login con Google del dueño: su `enabled`
    // vivo ya lo incluye, y acá se vuelve a pedir para no depender de eso.
    googleRedirect: google.login ? decodeGoogleRedirect(features.google_redirect) : GOOGLE_REDIRECT_OFF,
    // El alta en redirect cuelga de la fase 1: el dueño ya la exige para su
    // `enabled`, y acá se vuelve a pedir para no depender de eso (wire §1).
    googleRedirectSignup: google.login && decodeGoogleRedirect(features.google_redirect).enabled
      ? decodeGoogleRedirect(features.google_redirect_signup)
      : GOOGLE_REDIRECT_OFF,
    // Vincular en la misma pestaña cuelga de la fase 1 y del vínculo con Google.
    googleRedirectLink: google.linking && decodeGoogleRedirect(features.google_redirect).enabled
      ? decodeGoogleRedirect(features.google_redirect_link)
      : GOOGLE_REDIRECT_OFF,
    googleRedirectBinding: decodeGoogleRedirectBinding(features.google_redirect_binding),
  };
}

/** Valida el 2xx social antes de crear cualquier sesión o tocar storage. */
export function decodeSocialSessionResponse(value: unknown): SocialSessionResponse {
  if (!plainObject(value)
      || !exactKeys(value, ['access_token', 'expires_in', 'refresh_token', 'user'])
      || !boundedString(value.access_token, 65_536)
      || !boundedString(value.refresh_token, 65_536)
      || !Number.isSafeInteger(value.expires_in)
      || (value.expires_in as number) <= 0
      || !plainObject(value.user)
      || !exactKeys(value.user, ['email', 'first_name', 'id', 'last_name', 'payme_id'])) {
    throw new Error('social_session_response_malformed');
  }
  const user = value.user;
  if (!boundedString(user.id, 200)
      || !boundedString(user.payme_id, 200)
      || !boundedString(user.email, 320)
      || !boundedString(user.first_name, 100)
      || typeof user.last_name !== 'string'
      || user.last_name.length > 100) throw new Error('social_session_response_malformed');
  return {
    access_token: value.access_token,
    refresh_token: value.refresh_token,
    expires_in: value.expires_in as number,
    user: {
      id: user.id,
      payme_id: user.payme_id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
    },
  };
}

/**
 * AF-17 · respuesta 2xx de `POST /api/auth/google/continue` (200 entra, 201
 * creó) y de `/google/continue/link` (200 conectó). Es la forma de sesión de
 * siempre MÁS `created` —y `linked: true` en el link—, con claves exactas: se
 * separan esas dos y el resto pasa por `decodeSocialSessionResponse`, el mismo
 * decoder estricto de toda sesión social. Nada más se acepta.
 */
export interface GoogleContinueResult {
  readonly session: SocialSessionResponse;
  readonly created: boolean;
}

export function decodeGoogleContinueResponse(
  value: unknown,
  via: 'continue' | 'link',
): GoogleContinueResult {
  if (!plainObject(value)) throw new Error('google_continue_response_malformed');
  const { created, linked, ...session } = value;
  if (typeof created !== 'boolean') throw new Error('google_continue_response_malformed');
  if (via === 'link' ? (linked !== true || created !== false) : 'linked' in value) {
    throw new Error('google_continue_response_malformed');
  }
  return { session: decodeSocialSessionResponse(session), created };
}

/**
 * AF-17 · el `link_intent` del `409 link_required`: opaco, de un solo uso, 10
 * minutos. El dueño lo publica con `z.string().min(20).max(200)`. Fuera de esa
 * forma no se acepta, y la pantalla lo trata como un rechazo opaco.
 */
export function linkIntentValido(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 20 && value.length <= 200;
}

/**
 * APP-LINK-ACCOUNT-AF-09 · D-LOGIN-1 «Vincular desde la cuenta» (Mati, 2026-09-18).
 *
 * Los dos decoders de abajo son el ÚNICO lugar donde el front interpreta las
 * respuestas nuevas del dueño (v2.91.0). Fallan cerrados: una forma que el
 * contrato no declara no se «arregla» acá, se rechaza.
 */

/** Vocabulario CERRADO del dueño (`social-auth-v1.json` · `linked_providers.vocabulary`). */
export const LINKED_PROVIDER_VOCABULARY = ['facebook', 'google'] as const;
export type LinkedProvider = (typeof LINKED_PROVIDER_VOCABULARY)[number];

function isLinkedProvider(value: unknown): value is LinkedProvider {
  return typeof value === 'string'
    && (LINKED_PROVIDER_VOCABULARY as readonly string[]).includes(value);
}

/**
 * `GET /api/account/me/linked-providers` → `{ linked_providers: [...] }`.
 *
 * El dueño promete un array ORDENADO alfabéticamente, SIN repetidos y dentro de
 * un vocabulario CERRADO. Se exigen las tres cosas, y no por desconfianza
 * gratuita: un proveedor desconocido o un repetido significan que el contrato
 * cambió sin que este front lo sepa, y ahí lo único honesto es no afirmar nada.
 * Quien llama trata ese throw como «estado desconocido» —igual que el 404 de un
 * backend anterior— y NO muestra la cuenta como desvinculada.
 */
export function decodeLinkedProvidersResponse(value: unknown): readonly LinkedProvider[] {
  if (!plainObject(value) || !exactKeys(value, ['linked_providers'])
      || !Array.isArray(value.linked_providers)) {
    throw new Error('linked_providers_response_malformed');
  }
  const list = value.linked_providers as unknown[];
  if (!list.every(isLinkedProvider)) throw new Error('linked_providers_response_malformed');
  for (let i = 1; i < list.length; i += 1) {
    // Estrictamente creciente ⇒ ordenado Y sin repetidos, en una sola regla.
    if (!((list[i - 1] as string) < (list[i] as string))) {
      throw new Error('linked_providers_response_malformed');
    }
  }
  return Object.freeze([...list]) as readonly LinkedProvider[];
}

/** Cuerpo exacto de `POST /api/auth/google/link` (`social-auth-v1.json`). */
/** AF-17 · body de `POST /api/auth/google/continue` (`schemas.socialContinue`, strict). */
export interface GoogleContinueRequest {
  /** AF2 · aceptación del paquete legal 3.0.0; opcional en AB1, obligatoria en AB2. */
  legal_acceptance?: LegalAcceptanceRequest;
  readonly id_token: string;
  /** La versión del aviso que la pantalla enlaza junto al botón. */
  readonly accepted_notice_version: string;
  readonly invitation_token?: string;
  /** Sólo en el reintento después de `422 profile_required`. */
  readonly first_name?: string;
  readonly last_name?: string;
}

/**
 * AF-GOOGLE-ALTA-REDIRECT · body de `POST /api/auth/google/redirect/signup`
 * (`schemas.socialRedirectSignup`, strict): lo de `continue` sin el `id_token`,
 * más el código del fragmento `#google_signup`.
 */
export interface GoogleRedirectSignupRequest {
  readonly code: string;
  /** D268 · S-02 · el verifier del par, si el alta empezó con `crear:<challenge>`. */
  readonly verifier?: string;
  readonly accepted_notice_version: string;
  readonly legal_acceptance?: LegalAcceptanceRequest;
  readonly invitation_token?: string;
  readonly first_name?: string;
  readonly last_name?: string;
}

/** AF-17 · body de `POST /api/auth/google/continue/link` (`schemas.socialContinueLink`). */
export interface GoogleContinueLinkRequest {
  readonly link_intent: string;
  readonly password: string;
}

export interface GoogleLinkRequest {
  readonly id_token: string;
  readonly current_password: string;
}

export interface GoogleLinkResult {
  /**
   * `true` = esta cuenta de Google YA estaba vinculada a ESTA misma cuenta y el
   * dueño no escribió nada (v2.91.0, idempotente). `false` = se vinculó ahora.
   */
  readonly alreadyLinked: boolean;
}

/**
 * AF-VINCULAR-GOOGLE · `POST /api/auth/google/link/redirect/start` → `{ state }`.
 * El dueño lo arma como `vincular:` + 20 a 200 de `[A-Za-z0-9_-]`
 * (`services/googleLinkRedirect.js`, `STATE_VINCULAR`). Cualquier otra forma se
 * rechaza: el `state` va tal cual al botón de Google y vuelve al dueño.
 */
export const STATE_VINCULAR = /^vincular:[A-Za-z0-9_-]{20,200}$/;

export function decodeGoogleLinkRedirectStart(value: unknown): string {
  if (!plainObject(value) || !exactKeys(value, ['state'])
      || typeof value.state !== 'string' || !STATE_VINCULAR.test(value.state)) {
    throw new Error('google_link_redirect_start_malformed');
  }
  return value.state;
}

/** AF-VINCULAR-GOOGLE · cuerpo exacto de `POST /api/auth/google/link/redirect/complete`. */
export interface GoogleLinkRedirectCompleteRequest {
  readonly current_password: string;
}

/**
 * `POST /api/auth/google/link` → `{ linked: true, provider: "google", already_linked }`.
 *
 * `linked` y `provider` son CONSTANTES en el contrato. Se verifican igual: un
 * 200 que dijera otro proveedor, o `linked:false`, no es una vinculación, y
 * mostrar «Vinculada» sobre eso sería afirmar algo que el dueño no dijo.
 */
export function decodeGoogleLinkResponse(value: unknown): GoogleLinkResult {
  if (!plainObject(value)
      || !exactKeys(value, ['already_linked', 'linked', 'provider'])
      || value.linked !== true
      || value.provider !== 'google'
      || typeof value.already_linked !== 'boolean') {
    throw new Error('google_link_response_malformed');
  }
  return { alreadyLinked: value.already_linked };
}

let state: SocialAuthState = PENDING;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function socialAuthSnapshot(): SocialAuthState {
  return state;
}

export function subscribeSocialAuth(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function applySocialAuthConfig(config: unknown): SocialAuthState {
  state = readSocialAuthCapability(config);
  for (const listener of [...listeners]) listener();
  return state;
}

export function resetSocialAuthForTests(): void {
  state = PENDING;
  inFlight = null;
  relecturaPedida = 0;
  relecturaAplicada = 0;
  for (const listener of [...listeners]) listener();
}

export function ensureSocialAuthCapability(): Promise<void> {
  if (state.status !== 'pending') return Promise.resolve();
  if (!inFlight) {
    inFlight = import('./index')
      .then(({ api }) => api.getConfig())
      .then((config) => { applySocialAuthConfig(config); })
      .catch(() => {
        // `pending` ya es fail-closed, pero sigue siendo reintentable. Marcar
        // `malformed` confundiría una caída de red con un contrato inválido y
        // envenenaría el store para toda la carga.
        state = PENDING;
        for (const listener of [...listeners]) listener();
      })
      .finally(() => { inFlight = null; });
  }
  return inFlight;
}

export function useSocialAuthCapability(): SocialAuthState {
  useEffect(() => { void ensureSocialAuthCapability(); }, []);
  return useSyncExternalStore(subscribeSocialAuth, socialAuthSnapshot, socialAuthSnapshot);
}

/**
 * AF-ALTA-POPUP-D106 · 🔴 la capability se leía UNA vez por página y nunca más.
 *
 * Cerrar sesión no recarga la página, y una pestaña del iPhone vive días. Una
 * página cargada antes de que el dueño encendiera `google_redirect_signup` (27/09,
 * ~04:27Z) seguía creyendo que el alta iba en popup: el `POST /google/continue`
 * de Mati de las 17:47:39Z sólo sale de un botón `continue` en popup, y con la
 * capability leída después de encenderla ese botón no existe.
 *
 * `releerSocialAuthCapability` vuelve a pedir `/api/config`:
 * - con la capability todavía `pending`, es la primera lectura y se comparte;
 * - si no, es una request nueva; una respuesta vieja que llega después de una
 *   más nueva no pisa el estado;
 * - con el mismo contenido conserva el MISMO objeto: la pantalla no se entera y
 *   el botón de Google no se vuelve a montar.
 * Si falla queda lo último leído, como con la primera lectura: sin `/api/config`
 * tampoco hay ida a Google que pueda salir bien.
 */
let relecturaPedida = 0;
let relecturaAplicada = 0;

export function releerSocialAuthCapability(): Promise<void> {
  if (state.status === 'pending') return ensureSocialAuthCapability();
  const propia = ++relecturaPedida;
  return import('./index')
    .then(({ api }) => api.getConfig())
    .then((config) => {
      if (propia > relecturaAplicada) {
        relecturaAplicada = propia;
        const nuevo = readSocialAuthCapability(config);
        if (JSON.stringify(nuevo) !== JSON.stringify(state)) {
          state = nuevo;
          for (const listener of [...listeners]) listener();
        }
      }
    })
    .catch(() => undefined);
}

/**
 * Qué tan confirmada está la capability para ESTA pantalla:
 * - `confirmando`: montó y todavía no volvió la lectura que pidió; Google no se
 *   dibuja (con la lectura vieja podría salir en popup);
 * - `lista`: volvió (o falló, y queda la anterior);
 * - `releyendo`: la pestaña volvió a verse y se está releyendo. El botón que ya
 *   estaba sigue a la vista pero inerte, para no parpadear; si el modo cambió, la
 *   pantalla lo vuelve a dibujar con el nuevo.
 */
export type ConfirmacionCapacidadSocial = 'confirmando' | 'lista' | 'releyendo';

export function useConfirmacionCapacidadSocial(): ConfirmacionCapacidadSocial {
  const [confirmacion, setConfirmacion] = useState<ConfirmacionCapacidadSocial>('confirmando');
  useEffect(() => {
    let vivo = true;
    let pedido = 0;
    const releer = (mientras: 'confirmando' | 'releyendo') => {
      const propio = ++pedido;
      // Una vuelta a la pestaña antes de la primera respuesta sigue confirmando.
      setConfirmacion((actual) => (actual === 'confirmando' ? 'confirmando' : mientras));
      void releerSocialAuthCapability().then(() => {
        if (vivo && propio === pedido) setConfirmacion('lista');
      });
    };
    releer('confirmando');
    const alVolver = () => { if (document.visibilityState === 'visible') releer('releyendo'); };
    // bfcache: la página vuelve entera, con su JS de antes, sin `visibilitychange`.
    const alMostrar = (evento: PageTransitionEvent) => { if (evento.persisted) releer('releyendo'); };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('pageshow', alMostrar);
    return () => {
      vivo = false;
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('pageshow', alMostrar);
    };
  }, []);
  return confirmacion;
}
