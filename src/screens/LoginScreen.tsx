import { CasillasDePermisos, useDisponibilidadPermisos } from '../components/CasillasDePermisos';
import { eleccionParaAviso, finalidades, type Eleccion, type EleccionDeAlta } from '../components/permisosDeTerminos';
import { AvisoSimplificado } from '../components/AvisoSimplificado';
import { TextoLegal } from '../components/TextoLegal';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { useIdioma } from '../i18n/idioma';
import { IS_MOCK } from '../api';
import { api } from '../api';
import { extractApiError } from '../api/errors';
import {
  prepareFacebookRedirect,
  simulateFacebookCallbackForMock,
} from '../api/facebookAuthFlow';
import {
  renderGoogleIdentityButton,
  type GoogleButtonHandle,
} from '../api/googleIdentity';
import { sugerenciaDesdeIdToken } from '../api/googleClaims';
import { GOOGLE_REDIRECT_LOGIN_URI, simularIdaYVueltaMock, vueltaGoogleRedirectSnapshot } from '../api/googleRedirect';
import {
  borrarInicioGoogle,
  iniciarIngresoGoogle,
  leerInicioGoogle,
  verifierDe,
  type FlujoGoogle,
} from '../api/googleRedirectInicio';
import {
  borrarContextoAlta,
  canjearAltaGoogle,
  codigoSigueVivo,
  guardarContextoAlta,
  hayCodigoAlta,
  leerContextoAlta,
  olvidarCodigoAlta,
  simularIdaYVueltaAltaMock,
  vueltaAltaSnapshot,
  type ContextoAlta,
} from '../api/googleAltaRedirect';
import { vigilarPopupGoogle, type VigiaPopupGoogle } from '../api/googlePopupDiagnostico';
import { hayVueltaDeGoogle, marcarSalidaAGoogle, olvidarSalidaAGoogle, revisarSalidaAGoogle } from '../api/salidaAGoogle';
import {
  linkIntentValido,
  socialAuthSnapshot,
  useConfirmacionCapacidadSocial,
  useSocialAuthCapability,
} from '../api/socialAuth';
import { captureSessionStateWitness } from '../api/storage';
import {
  clearSignupInvitation,
  signupInvitationSnapshot,
  subscribeSignupInvitation,
  type SignupInvitationCapture,
} from '../api/signupInvitation';
import { PATH_PRIVACIDAD, PATH_TERMINOS } from '../public/publicRoute';
import { useRecargaPorVersionNueva } from '../api/versionPublicada';
import type { LegalAcceptanceRequest, LegalTextResponse } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { FilaDeTitulo } from '../components/TarjetaDeTitulo';
import { LemaDelIngreso } from '../components/LemaDelIngreso';
import { useMoneyRail } from '../api/moneyRail';

/**
 * Login / registro según el contrato (routes/auth.js):
 * login {email, password} · register {email, password, first_name, last_name,
 * invitation_token} con password 8–128 chars. El mock conserva la misma
 * compuerta de superficie, aunque sólo PostgreSQL acredita one-use/email/TTL.
 */

/**
 * 🔴 **D-R15 · el copy del alta no puede afirmar que un email exista.**
 *
 * Con el alta abierta, un email ya registrado devuelve el MISMO
 * `registration_not_available` opaco que una invitación inválida —el dueño lo
 * declara en `signup_gate.anti_enumeration`—, así que el consumidor no tiene con
 * qué distinguirlos **y no debe intentarlo**.
 *
 * Dos cambios, los dos por ese motivo:
 * - `registration_not_available` deja de nombrar «esta invitación»: con alta
 *   pública la persona no usó ninguna, y el texto viejo describía un objeto
 *   inexistente.
 * - **`email_already_registered` se retira de este mapa.** El dueño no lo emite
 *   en el alta; mantenerlo era una entrada dormida que, el día que llegara,
 *   convertiría la pantalla en un oráculo de existencia de cuentas. Si algún
 *   backend lo mandara, cae en el genérico y no afirma nada.
 */
const ERROR_TEXT: Record<string, string> = {
  invalid_credentials: 'Email o contraseña incorrectos.',
  user_suspended: 'Tu cuenta está suspendida. Escríbenos.',
  too_many_auth_attempts: 'Demasiados intentos. Espera un minuto.',
  // Decisión 128 · freno por cuenta: 5 contraseñas equivocadas → 15 minutos.
  // App Backend 2.144.0 lo responde 429 sin cuerpo adicional. No es el tope por
  // conexión de arriba; «¿Olvidaste tu contraseña?» sigue funcionando.
  too_many_login_attempts: 'Demasiados intentos. Prueba de nuevo en unos minutos.',
  validation_error: 'Revisa los datos: email válido y contraseña de al menos 8 caracteres.',
  registration_not_available: 'No pudimos crear la cuenta. Si ya tienes una, inicia sesión o recupera tu contraseña.',
  registration_unavailable: 'Prueba de nuevo más tarde.',
  too_many_signup_attempts: 'Prueba de nuevo más tarde.',
  rate_limit_unavailable: 'Prueba de nuevo más tarde.',
};

/**
 * C2b · **hay dos autoridades para crear una cuenta, y son excluyentes.**
 *
 * - `invitacion`: el token one-use de D-FF-1, ligado por el dueño a un email.
 * - `publica`: el dueño abrió el alta (`features.signup.public_registration`).
 *
 * `null` = no se puede crear cuenta, que es el estado por defecto y el de
 * siempre hasta C2b.
 */
export type AutoridadDeAlta =
  | { readonly tipo: 'invitacion'; readonly token: string }
  | { readonly tipo: 'publica' }
  | null;

/**
 * 🔴 **La invitación GANA, y no por preferencia estética.** Si alguien llega con
 * un token, el dueño lo **valida y consume** —`signup_gate` del contrato: *«si
 * llega se valida y consume; inválido = registration_not_available»*—. Preferir
 * el alta pública desperdiciaría una autoridad de un solo uso y, peor, cambiaría
 * a qué email queda ligada la cuenta: con invitación el email lo pone la
 * invitación, sin ella lo escribe la persona.
 *
 * Una invitación `invalid` o `absent` no bloquea: cae al alta pública si está
 * abierta. Un token roto no puede dejar a alguien sin poder registrarse cuando
 * el dueño abrió la puerta.
 */
export function autoridadDeAlta(
  invitacion: SignupInvitationCapture,
  publicRegistration: boolean,
): AutoridadDeAlta {
  if (invitacion.status === 'available') return { tipo: 'invitacion', token: invitacion.token };
  return publicRegistration ? { tipo: 'publica' } : null;
}

/**
 * 🔴 **AF-16 · tocar «Google» en el ingreso sirve también para registrarse.**
 * Decisión de Mati, 2026-09-18: *«Yo quiero que se pueden registrar usando
 * Google, es FUNDAMENTAL que se registren usando Google»*.
 *
 * Cuando `google/login` falla, el dueño devuelve un `401 social_auth_failed`
 * **opaco**: es la misma respuesta si la persona no tiene cuenta, si su
 * vínculo está dado de baja o si el token no sirvió. El consumidor no puede
 * distinguirlos **y no debe intentarlo** (anti-enumeración). Por eso el alta se
 * ofrece ante TODO 401 opaco, nunca como «no tienes cuenta», y sólo si hay con
 * qué crearla: una autoridad de alta (invitación o alta pública) y la
 * capability `google_sign_in.registration` del dueño.
 *
 * Fuera de ese caso no se ofrece nada:
 * - un `503` es «no pudimos verificar ahora» y se reintenta, no se registra;
 * - cualquier otro error no es la respuesta opaca del ingreso;
 * - con el alta cerrada, ofrecerla sería prometer algo que el dueño rechaza.
 */
export function ofrecerAltaConGoogle(input: {
  readonly status: number | null;
  readonly code: string;
  readonly autoridad: AutoridadDeAlta;
  readonly googleRegistration: boolean;
}): boolean {
  return input.status === 401
    && input.code === 'social_auth_failed'
    && input.autoridad !== null
    && input.googleRegistration;
}

/**
 * AF-17 · la forma de versión que el dueño acepta en `accepted_notice_version`
 * (`schemas.socialContinue`). El decodificador del aviso admite además un
 * sufijo de prerelease; esa versión NO sirve para «Continuar con Google», y
 * con ella el botón vuelve al camino 0.167.0 (fail-closed).
 */
export const VERSION_AVISO_CONTINUE = /^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$/;

/**
 * La versión que puede viajar como `accepted_notice_version`, o `null`: sin
 * aviso cargado, o con una versión que el dueño no acepta, NO hay un-toque.
 */
export function versionAvisoParaContinue(version: string | null): string | null {
  return version !== null && VERSION_AVISO_CONTINUE.test(version) ? version : null;
}

/**
 * AF-HIGIENE-ALTA · punto 4 · decisiones 92 («Todo el ingreso pasa en la misma
 * pestaña»), 102 y 103. ¿El paso «Crea tu cuenta con Google» —al que lleva
 * «Entrar» con Google sin cuenta (`social_auth_failed`, decisión 73)— usa el
 * alta en un toque en REDIRECT? Hasta 0.199.0 creaba siempre con los datos del
 * formulario y el botón en popup, el que falla en iPhone. Ahora sí, cuando:
 * - es ese paso y todavía no hay un `id_token` retenido ni un `422` en curso;
 * - el dueño publica el alta en la misma pestaña y el alta en un toque;
 * - y el aviso no cargó todavía, o cargó con una versión que `continue` acepta.
 *   Con una versión que no acepta, hasta 0.200.1 el paso volvía al de siempre,
 *   con el botón en POPUP. AF-ALTA-POPUP-D106: con el alta en la misma pestaña
 *   encendida ese paso ya no se ofrece y queda el alta con correo (ver
 *   `pasoGoogle` y `abreGoogleEnPopup`); apagada, sigue el de siempre.
 */
export function pasoGoogleEnRedirect(i: {
  readonly pasoGoogle: boolean;
  readonly tieneCredencial: boolean;
  readonly perfilGoogle: boolean;
  readonly altaRedirect: boolean;
  readonly continueSupported: boolean;
  readonly oneTapSignup: boolean;
  readonly avisoListo: boolean;
  readonly versionContinue: string | null;
}): boolean {
  return i.pasoGoogle
    && !i.tieneCredencial
    && !i.perfilGoogle
    && i.altaRedirect
    && i.continueSupported
    && i.oneTapSignup
    && (!i.avisoListo || i.versionContinue !== null);
}

/** Los carteles posibles de un fallo de `continue`. Conjunto CERRADO. */
export type ClaveMensajeContinue =
  | 'neutro'
  | 'registration_not_available'
  | 'too_many_auth_attempts'
  | 'too_many_signup_attempts';

export type DesenlaceContinue =
  | { readonly tipo: 'vincular'; readonly linkIntent: string }
  | { readonly tipo: 'perfil' }
  | { readonly tipo: 'alta_formulario' }
  | { readonly tipo: 'mensaje'; readonly clave: ClaveMensajeContinue };

/**
 * El texto de cada cartel, con un `t('…')` LITERAL por caso: así el extractor
 * de traducciones los ve y no se suma un `t(variable)`. Ninguno afirma ni niega
 * que exista una cuenta; `registration_not_available` es el texto D-R15 vigente.
 */
export function mensajeContinue(
  clave: ClaveMensajeContinue,
  t: (s: string, ...a: unknown[]) => string,
): string {
  switch (clave) {
    case 'registration_not_available':
      return t('No pudimos crear la cuenta. Si ya tienes una, inicia sesión o recupera tu contraseña.');
    case 'too_many_auth_attempts':
      return t('Demasiados intentos. Espera un minuto.');
    case 'too_many_signup_attempts':
      return t('Prueba de nuevo más tarde.');
    case 'neutro':
      return t('No pudimos entrar con Google. Prueba de nuevo o entra con tu correo y contraseña.');
  }
}

/**
 * 🔴 AF-17 · qué hace la pantalla con un fallo de `google/continue`.
 *
 * Sólo DOS respuestas del dueño llevan a otra cosa que un cartel, y las dos
 * existen porque el dueño ya verificó a la persona con Google:
 * - `409 link_required` con un `link_intent` bien formado ⇒ paso de contraseña.
 * - `422 profile_required` ⇒ el paso «Crea tu cuenta con Google», sólo nombre.
 *
 * Todo lo demás es opaco y se queda opaco: ningún texto afirma ni niega que
 * exista una cuenta. `401 social_auth_failed` sólo abre el alta con formulario
 * (conducta 0.167.0) cuando el dueño NO ofrece alta en un toque —si la
 * ofreciera, `continue` ya la habría creado— y hay con qué crear la cuenta.
 */
export function desenlaceContinue(input: {
  readonly status: number | null;
  readonly code: string;
  readonly extra: Record<string, unknown>;
  readonly oneTapSignup: boolean;
  readonly autoridad: AutoridadDeAlta;
  readonly googleRegistration: boolean;
}): DesenlaceContinue {
  if (input.status === 409 && input.code === 'link_required'
      && linkIntentValido(input.extra.link_intent)) {
    return { tipo: 'vincular', linkIntent: input.extra.link_intent };
  }
  if (input.status === 422 && input.code === 'profile_required') return { tipo: 'perfil' };
  if (!input.oneTapSignup && ofrecerAltaConGoogle(input)) return { tipo: 'alta_formulario' };
  if (input.code === 'registration_not_available'
      || input.code === 'too_many_auth_attempts'
      || input.code === 'too_many_signup_attempts') {
    return { tipo: 'mensaje', clave: input.code };
  }
  return { tipo: 'mensaje', clave: 'neutro' };
}

export interface SocialActionEligibility {
  readonly mode: 'login' | 'register';
  readonly providerActionEnabled: boolean;
  readonly autoridad: AutoridadDeAlta;
  readonly legalReady: boolean;
  readonly firstName: string;
  readonly lastName: string;
  /** D-R16 · sin invitación es la única fuente del email de la cuenta (con Facebook). */
  readonly email: string;
  /**
   * D268 · S-01 · Google: el correo de la cuenta es el VERIFICADO de Google
   * (App Backend 2.178.0 ignora el `email` del cuerpo de `/google/register`). La
   * persona no escribe ninguno: «Alta con Google en un toque», del 18/09.
   */
  readonly correoVerificadoDelProveedor: boolean;
  /**
   * 🔴 El proveedor exige invitación por CONTRATO, no por configuración.
   * Facebook es el caso: su `register/start` conserva `invitation_token`
   * obligatorio (`endpoints.facebook_register_start.request` y
   * `signup_gate.facebook` del contrato espejado). Sin esto, abrir el alta
   * pública habilitaría un botón cuyo body el dueño rechaza.
   */
  readonly requiereInvitacion: boolean;
}

/** La alta social hereda autoridad, legal y nombres; nunca password. */
export function socialActionEligible(input: SocialActionEligibility): boolean {
  if (!input.providerActionEnabled) return false;
  if (input.mode === 'login') return true;
  if (!input.autoridad) return false;
  if (input.requiereInvitacion && input.autoridad.tipo !== 'invitacion') return false;
  if (!input.legalReady) return false;
  if (input.firstName.trim().length === 0 || input.lastName.trim().length === 0) return false;
  // Con alta pública y Facebook el email lo escribe la persona (D-R16); con
  // invitación lo aporta la autoridad; con Google (D268 · S-01), Google.
  if (input.autoridad.tipo === 'publica' && !input.correoVerificadoDelProveedor && input.email.trim().length === 0) return false;
  return true;
}

/**
 * AF-01 (auditoría Codex) · una casilla legal marcada vale sólo para el par
 * (versión y hash del aviso y de los términos) sobre el que se marcó. `null` es
 * sin marcar, y sin par vigente no hay nada que aceptar.
 */
export function casillaVigente(marcadaSobre: string | null, parVigente: string | null): boolean {
  return marcadaSobre !== null && marcadaSobre === parVigente;
}

function errorMessage(err: unknown, t: (s: string, ...a: unknown[]) => string): string {
  const { code } = extractApiError(err);
  // 🔴 `ERROR_TEXT` es constante de MÓDULO: sus valores están en español y
  // se traducen ACÁ, que es donde `t` existe. Envolverlos arriba no compila.
  const crudo = ERROR_TEXT[code];
  return crudo ? t(crudo) : t('No pudimos conectar. Prueba de nuevo.');
}

type LegalState =
  | { status: 'idle' | 'loading' | 'error' }
  | { status: 'ready'; value: LegalTextResponse['legal_text'] };

/**
 * AF2 · LEGAL-3.0.0 · el paquete que acompaña al aviso en el alta: Términos de
 * uso y aviso simplificado. `unavailable` = el dueño todavía no lo sirve (404,
 * paquete apagado): el alta sigue como hasta hoy, sin casillas. `ready` =
 * casillas obligatorias y `legal_acceptance` viaja en las tres altas.
 */
type PaqueteState =
  | { status: 'idle' | 'loading' | 'error' | 'unavailable' }
  | {
    status: 'ready';
    terminos: LegalTextResponse['legal_text'];
    simplificado: LegalTextResponse['legal_text'];
  };

export type GoogleActionAuthority =
  | {
      readonly purpose: 'login';
      readonly clientId: string;
      readonly locale: 'es' | 'en';
      /**
       * AF-GOOGLE-REDIRECT · decisiones 92 y 94: con `features.google_redirect.enabled`
       * del dueño, «Entrar» va en la MISMA pestaña. Sólo el login: el alta sigue
       * en popup (fase 1). Va en la autoridad para que un cambio de la capability
       * remonte el botón con el modo nuevo.
       */
      readonly redirect: boolean;
    }
  /**
   * AF-16 · addendum 1 · Google PRIMERO en «Crea tu cuenta». Este botón no
   * llama al dueño: sólo recibe el `id_token`, precarga los datos y lleva al
   * paso «Crea tu cuenta con Google». El alta sale recién con «Crear mi
   * cuenta», con los datos que la persona confirmó. Como el dueño todavía no
   * vio ese token, no está consumido y sirve para el alta sin un segundo toque.
   */
  | {
      readonly purpose: 'captura';
      readonly clientId: string;
      readonly locale: 'es' | 'en';
    }
  /**
   * AF-17 · «Continuar con Google» (dueño v2.92.0): entra o crea en un toque.
   * Todo lo que viaja se CAPTURA acá, en el render que montó el botón: la
   * versión del aviso que la pantalla enlaza, la invitación y —sólo en el
   * reintento de `422 profile_required`— el nombre declarado.
   */
  | {
      readonly purpose: 'continue';
      readonly clientId: string;
      readonly locale: 'es' | 'en';
      readonly noticeVersion: string;
      readonly invitationToken: string | null;
      readonly nombre: { readonly firstName: string; readonly lastName: string } | null;
      /**
       * AF-GOOGLE-ALTA-REDIRECT · decisión 102: con `features.google_redirect_signup`
       * el botón de «Crea tu cuenta» va en la MISMA pestaña, con `state`
       * `alta:<id>`. Va en la autoridad para que un cambio de la capability
       * remonte el botón con el modo nuevo.
       */
      readonly redirectAlta: boolean;
    }
  | {
      readonly purpose: 'register';
      readonly clientId: string;
      readonly locale: 'es' | 'en';
      /**
       * Con invitación, la invitación; con el alta pública, nada más: D268 ·
       * S-01 · el correo de la cuenta es el verificado de Google, y el front no
       * manda ninguno (el tipo hace imposible mandarlo).
       */
      readonly alta:
        | { readonly tipo: 'invitacion'; readonly invitationToken: string }
        | { readonly tipo: 'publica' };
      readonly firstName: string;
      readonly lastName: string;
    };

/**
 * AF-ALTA-POPUP-D106 · ¿este botón abre Google en una ventana aparte? El popup es
 * lo que falla en el iPhone («400 malformed»). Con `google_redirect_signup`
 * encendido la pantalla no dibuja NINGÚN botón que dé `true` acá: ni el ingreso
 * ni el alta. Un caso raro sin redirect posible se queda sin Google, con el alta
 * con correo a la vista.
 */
export function abreGoogleEnPopup(autoridad: GoogleActionAuthority): boolean {
  switch (autoridad.purpose) {
    case 'login':
      return !autoridad.redirect;
    case 'continue':
      return !autoridad.redirectAlta;
    case 'captura':
    case 'register':
      return true;
  }
}

export function modeAfterSignupSnapshot(
  current: 'login' | 'register',
  changed: boolean,
  signupAvailable: boolean,
): 'login' | 'register' {
  if (!changed) return current;
  return signupAvailable ? 'register' : 'login';
}

/**
 * `initialMode` existe para la entrada por link (SPEC_APP.md §1.2-A): esa
 * pantalla ofrece **dos** acciones —"Crear cuenta gratis" y "Ya tengo cuenta ·
 * Entrar"— y cada una tiene que abrir el formulario ya en su modo. Sin esto,
 * quien viene a registrarse aterriza en el login y tiene que buscar el toggle.
 * El alta en sí NO se rediseña acá: sigue siendo este formulario tal cual.
 */
export function LoginScreen({
  initialMode,
  recargaPorVersion = false,
  entradaDesdeMesa = false,
}: {
  initialMode?: 'login' | 'register';
  entradaDesdeMesa?: boolean;
  /**
   * AF-VERSION-NUEVA · sólo el ingreso que monta `App` puede recargar la
   * pestaña si hay una versión publicada más nueva. El de `JoinMesaScreen` no:
   * es el alta en medio de un link de mesa.
   */
  recargaPorVersion?: boolean;
} = {}) {
  const { t, idioma } = useIdioma();
  // D673 · el lema sigue al corte de pagos que declara el dueño (`features.money_rail`), el mismo de todas las pantallas.
  const moneyRail = useMoneyRail();
  const {
    login,
    register,
    googleLogin,
    googleRegister,
    googleContinue,
    googleRedirectSignup,
    googleContinueLink,
    facebookCallbackPhase,
    completeFacebookCallback,
    clearFacebookCallbackError,
    vueltaGoogle,
    descartarVueltaGoogle,
    anunciar,
  } = useAuth();
  const social = useSocialAuthCapability();
  // AF-ALTA-POPUP-D106 · Google se dibuja con una capability releída por ESTA
  // pantalla (al montar y al volver a la pestaña), no con la de la carga.
  const confirmacionSocial = useConfirmacionCapacidadSocial();
  const signup = useSyncExternalStore(
    subscribeSignupInvitation,
    signupInvitationSnapshot,
    signupInvitationSnapshot,
  );
  /**
   * 🔴 **El modo inicial distingue AUTORIDAD de INTENCIÓN, y no son lo mismo.**
   *
   * - Una **invitación** en la URL es intención explícita: esa persona vino a
   *   registrarse, y la pantalla abre en registro como hasta hoy.
   * - El **alta pública** es sólo una puerta abierta. Quien entra a la app
   *   puede tener cuenta desde hace meses; abrirle el formulario de registro
   *   sería adivinarle la intención y empeorar el caso más común. Arranca en
   *   `login`, con el toggle a la vista —que sí se habilita con la autoridad
   *   pública— y a un toque del registro.
   * - `initialMode` (la entrada por link, §1.2-A) sí es intención explícita, y
   *   por eso se respeta con CUALQUIERA de las dos autoridades: ahí alguien tocó
   *   «Crear cuenta gratis».
   *
   * ⚠️ El estado inicial se calcula una sola vez y `social` puede estar todavía
   * `pending`; por eso el default no puede depender de la capability, que llega
   * después. Ésa es la otra razón por la que la puerta abierta no mueve el modo.
   */
  const [mode, setMode] = useState<'login' | 'register'>(() =>
    initialMode === 'register' && !autoridadDeAlta(signup, social.publicRegistration)
      ? 'login'
      : initialMode ?? (signup.status === 'available' ? 'register' : 'login'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [busy, setBusy] = useState(false);
  const [socialBusy, setSocialBusy] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryAccepted, setRecoveryAccepted] = useState(false);
  const [googleGeneration, setGoogleGeneration] = useState(0);
  const [googleLoadFailed, setGoogleLoadFailed] = useState(false);
  /**
   * AF-16 · la persona tocó Google en el ingreso, no se resolvió una cuenta y
   * la app continuó hacia «Crea tu cuenta con Google». Sólo tiene sentido en
   * modo registro: al volver a `login` se apaga (efecto de abajo).
   */
  const [altaConGoogle, setAltaConGoogle] = useState(false);
  /**
   * AF-16 · addendum 1 · el `id_token` que Google entregó al botón de ARRIBA de
   * «Crea tu cuenta». 🔴 Vive SÓLO en este ref: nunca en estado serializable
   * ni en un almacenamiento. Se usa una vez («Crear mi cuenta») y se descarta
   * en cuanto se usa, falla o la persona sale del paso. `tieneCredencial` es
   * su sombra booleana, para que el render sepa qué botón mostrar sin tocar
   * el token.
   */
  const credencialAlta = useRef<string | null>(null);
  const [tieneCredencial, setTieneCredencial] = useState(false);
  /**
   * AF-17 · `422 profile_required`: Google no trajo un nombre utilizable. El
   * paso «Crea tu cuenta con Google» pide SÓLO nombre y apellido y reintenta
   * `continue` con una credencial nueva (la anterior quedó consumida).
   */
  const [perfilGoogle, setPerfilGoogle] = useState(false);
  /**
   * AF-17 · `409 link_required`: el correo verificado de Google ya es de una
   * cuenta PayMe con contraseña. 🔴 El `link_intent` vive SÓLO en este ref —un
   * uso, 10 minutos, nunca en un almacenamiento— y `pasoVincular` es su sombra
   * para el render.
   */
  const linkIntent = useRef<string | null>(null);
  const [pasoVincular, setPasoVincular] = useState(false);
  /**
   * AF-GOOGLE-ALTA-REDIRECT · la vuelta de «Crea tu cuenta» en la misma pestaña
   * (`#google_signup=<código>`, capturada en `main.tsx`):
   * - `canjeando`: el canje está en vuelo (o por salir);
   * - `completar`: el código sigue vivo pero falta volver a confirmar el aviso
   *   y las casillas (se perdió el `sessionStorage`, cambió el texto legal, o
   *   un 429/503 que se puede reintentar);
   * - `perfil`: `422 profile_required`: se piden nombre y apellido y se
   *   reintenta con el MISMO código, sin volver a Google.
   * El código nunca pasa por acá: vive en `googleAltaRedirect.ts`.
   */
  const [altaVuelta, setAltaVuelta] = useState<'nada' | 'canjeando' | 'completar' | 'perfil'>(
    () => (vueltaAltaSnapshot().estado === 'codigo' ? 'canjeando' : 'nada'),
  );
  const vueltaIniciada = useRef(false);
  const contextoAlta = useRef<ContextoAlta | null>(null);
  const [error, setError] = useState<string | null>(null);
  /**
   * P02-b · D372 · «Parece que Google no terminó». Va aparte de `error`, que se
   * limpia en muchos lugares: el aviso se borraría solo.
   */
  const [avisoGoogle, setAvisoGoogle] = useState(false);
  const [legal, setLegal] = useState<LegalState>({ status: 'idle' });
  const [legalAttempt, setLegalAttempt] = useState(0);
  const [paquete, setPaquete] = useState<PaqueteState>({ status: 'idle' });
  // AF-01 · cada casilla guarda el par sobre el que se marcó (`null`: sin marcar).
  const [aceptaMayor, setAceptaMayor] = useState<string | null>(null);
  const [aceptaTerminos, setAceptaTerminos] = useState<string | null>(null);
  const disponibles = useDisponibilidadPermisos(paquete.status === 'ready');
  const [eleccion, setEleccion] = useState<EleccionDeAlta | null>(null);
  const permisosRef = useRef<EleccionDeAlta | null>(null);
  const aceptacionRef = useRef<LegalAcceptanceRequest | null>(null);
  const previousSignup = useRef(signup);
  /**
   * AF-19 · el contenedor de GIS vive en ESTADO (callback ref), no en un ref:
   * en el ingreso está abajo y en «Crea tu cuenta» arriba, y son dos elementos
   * DISTINTOS. El efecto que dibuja el botón tiene que volver a correr cuando
   * cambia el elemento, no sólo cuando cambia la autoridad. Antes esto andaba
   * de casualidad: la autoridad cambiaba entre modos. Estabilizada su
   * identidad, un contenedor nuevo quedaba vacío.
   */
  const [googleContainer, setGoogleContainer] = useState<HTMLDivElement | null>(null);
  const googleHandle = useRef<GoogleButtonHandle | null>(null);
  const googleAuthorityRef = useRef<GoogleActionAuthority | null>(null);
  // React state no arbitra dos eventos en el mismo tick. Este lease sincrónico
  // cubre contraseña, Google y Facebook antes del primer await.
  const authActionActive = useRef(false);

  const autoridad = autoridadDeAlta(signup, social.publicRegistration);
  const signupAvailable = autoridad !== null;
  /**
   * El paso «Crea tu cuenta con Google» pide SÓLO lo que el dueño exige para
   * `google_register`: sin contraseña ni «Registrarme». Se deriva —no se
   * guarda— de la capability actual: si el dueño apaga el alta con Google
   * mientras la persona está acá, vuelve el formulario de alta completo en vez
   * de quedar una pantalla sin ningún botón.
   */
  /**
   * 🔴 AF-17 · «Continuar con Google» se ofrece sólo si el dueño lo publica
   * (`features.google_continue.supported`) Y la pantalla tiene cargado un aviso
   * con una versión que el dueño acepta: esa versión es la que viaja como
   * `accepted_notice_version` y la que enlaza la frase bajo el botón. Sin ella,
   * fail-closed al camino 0.167.0 (`/google/login` y `/google/register`).
   */
  const versionAvisoContinue = versionAvisoParaContinue(
    legal.status === 'ready' ? legal.value.version : null,
  );
  /**
   * AF-ALTA-POPUP-D106 · con el alta en la misma pestaña encendida, ningún botón
   * de ingreso o alta abre Google en popup (`abreGoogleEnPopup`). Los dos pasos
   * que sólo tenían popup como salida —el aviso con una versión que `continue` no
   * acepta, y el alta por invitación con el alta pública cerrada— dejan de
   * ofrecer Google: queda el alta con correo, sin callejón.
   */
  const sinPopupGoogle = social.googleRedirectSignup.enabled;
  const altaGoogleEnRedirectPosible = sinPopupGoogle
    && social.googleContinue.supported
    && social.googleContinue.oneTapSignup
    && (legal.status !== 'ready' || versionAvisoContinue !== null);
  const pasoGoogle = mode === 'register'
    && altaConGoogle
    && signupAvailable
    && social.google.enabled
    && social.google.registration
    && social.google.webClientId !== null
    // El `id_token` ya retenido no abre Google: «Crear mi cuenta» lo usa.
    && (!sinPopupGoogle || tieneCredencial || (altaGoogleEnRedirectPosible && !perfilGoogle));
  const legalReady = legal.status === 'ready';
  const continueOn = social.googleContinue.supported
    && versionAvisoContinue !== null
    && social.google.webClientId !== null;
  const perfilActivo = pasoGoogle && perfilGoogle && continueOn;
  /**
   * AF-HIGIENE-ALTA · punto 4: el paso usa el MISMO alta en un toque que el botón
   * de arriba de «Crea tu cuenta» (redirect, `state` `alta:`), sin datos del
   * formulario: los pone Google, y un `422` pide el nombre a la vuelta, con el
   * mismo código. Apagada, igual que antes. Ver `pasoGoogleEnRedirect`.
   */
  const pasoGoogleRedirect = pasoGoogleEnRedirect({
    pasoGoogle,
    tieneCredencial,
    perfilGoogle,
    altaRedirect: social.googleRedirectSignup.enabled,
    continueSupported: social.googleContinue.supported,
    oneTapSignup: social.googleContinue.oneTapSignup,
    avisoListo: legal.status === 'ready',
    versionContinue: versionAvisoContinue,
  });
  /**
   * 🔴 AF-16 · addendum 1 · en «Crea tu cuenta» Google va PRIMERO y no depende
   * de nada escrito: sólo de que el dueño publique el alta con Google y de que
   * haya con qué crear la cuenta. Antes el botón aparecía recién con nombre,
   * apellido, aviso y correo, debajo del formulario: para la persona, Google no
   * existía en esa pantalla (Mati, 2026-09-18: «no me permite crear la cuenta
   * con GMAIL»).
   */
  const capturaGoogle = mode === 'register'
    && !pasoGoogle
    && signupAvailable
    && social.google.enabled
    && social.google.registration
    && social.google.webClientId !== null
    && (!sinPopupGoogle || altaGoogleEnRedirectPosible);
  /** AF-17 · el botón de arriba de «Crea tu cuenta» crea en un toque. */
  const unToqueEnAlta = capturaGoogle && continueOn && social.googleContinue.oneTapSignup;
  // Con el token retenido el paso no muestra Google: el alta sale con «Crear mi
  // cuenta». Sin él (vino de un ingreso fallido, o el alta falló), el botón
  // registra con los datos del formulario, como siempre. En el reintento de
  // `profile_required` alcanza con nombre y apellido: el correo lo pone Google.
  const googleEligible = !pasoVincular && (capturaGoogle
    || pasoGoogleRedirect
    || (perfilActivo && legalReady && firstName.trim().length > 0 && lastName.trim().length > 0)
    || (!(pasoGoogle && tieneCredencial) && !perfilActivo
    && (mode === 'login' || pasoGoogle)
    && socialActionEligible({
      mode,
      providerActionEnabled: social.google.enabled
        && (mode === 'login' ? social.google.login : social.google.registration),
      autoridad,
      legalReady,
      firstName,
      lastName,
      email,
      correoVerificadoDelProveedor: true,
      requiereInvitacion: false,
    }) && social.google.webClientId !== null));
  const facebookEligible = !pasoGoogle && socialActionEligible({
    mode,
    providerActionEnabled: social.facebook.enabled
      && (mode === 'login' ? social.facebook.login : social.facebook.registration),
    autoridad,
    legalReady,
    firstName,
    lastName,
    email,
    correoVerificadoDelProveedor: false,
    // Facebook conserva `invitation_token` OBLIGATORIO en su register/start:
    // no entra al alta pública aunque el dueño la abra.
    requiereInvitacion: true,
  });

  // D268 · S-01 · Google ya no pide el correo: no hay aviso de correo que falte.

  const autoridadSinGuarda = useMemo<GoogleActionAuthority | null>(() => {
    const clientId = social.google.webClientId;
    if (!googleEligible || clientId === null) return null;
    const locale = idioma === 'en' ? 'en' : 'es';
    const continuar = (
      nombre: { firstName: string; lastName: string } | null,
    ): GoogleActionAuthority | null => (
      versionAvisoContinue === null ? null : {
        purpose: 'continue',
        clientId,
        locale,
        noticeVersion: versionAvisoContinue,
        invitationToken: autoridad?.tipo === 'invitacion' ? autoridad.token : null,
        nombre,
        // Sólo el botón de arriba de «Crea tu cuenta» (sin nombre declarado).
        // El reintento de `422` del alta en redirect no vuelve a Google: usa el
        // mismo código (ver `canjearAlta`).
        redirectAlta: nombre === null && social.googleRedirectSignup.enabled,
      });
    // AF-LOGIN-D73 · decisión 73 de Mati: en «Entrar», Google SÓLO hace entrar a
    // quien ya tiene cuenta (`/google/login`, que el dueño nunca usa para crear
    // una). Sin cuenta, el 401 opaco lleva a «Crea tu cuenta con Google», donde
    // están las casillas. El alta en un toque (`continue`) queda sólo en «Crea tu
    // cuenta»: enmienda parcial de la decisión del 18/09.
    if (mode === 'login') {
      return { purpose: 'login', clientId, locale, redirect: social.googleRedirect.enabled };
    }
    if (capturaGoogle) {
      if (unToqueEnAlta) return continuar(null);
      // AF-GOOGLE-ALTA-REDIRECT · con el alta en la misma pestaña encendida, el
      // botón de «Crea tu cuenta» va en redirect (wire D102 §1). Mientras el
      // aviso no cargó, el alta en un toque todavía no existe y el botón sería
      // la «captura» en POPUP: justo el que falla en iPhone. Se espera al aviso.
      if (social.googleRedirectSignup.enabled && social.googleContinue.supported
          && social.googleContinue.oneTapSignup) return null;
      return { purpose: 'captura', clientId, locale };
    }
    if (perfilActivo) {
      return continuar({ firstName: firstName.trim(), lastName: lastName.trim() });
    }
    // AF-HIGIENE-ALTA · punto 4 · el alta en un toque, en redirect. Sin el aviso
    // cargado `continuar` da `null`: no se cae al `register` en popup mientras.
    if (pasoGoogleRedirect) return continuar(null);
    if (!autoridad || legal.status !== 'ready') return null;
    const alta = autoridad.tipo === 'invitacion'
      ? { tipo: 'invitacion' as const, invitationToken: autoridad.token }
      : { tipo: 'publica' as const };
    return {
      purpose: 'register',
      clientId,
      locale,
      alta,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
    };
  }, [
    autoridad,
    capturaGoogle,
    continueOn,
    email,
    firstName,
    googleEligible,
    idioma,
    lastName,
    legal.status,
    mode,
    pasoGoogleRedirect,
    perfilActivo,
    social.google.webClientId,
    social.googleRedirect.enabled,
    social.googleRedirectSignup.enabled,
    social.googleContinue.supported,
    social.googleContinue.oneTapSignup,
    unToqueEnAlta,
    versionAvisoContinue,
  ]);
  // AF-ALTA-POPUP-D106 · hasta que vuelva la capability que pidió esta pantalla,
  // ningún botón (con la de la carga podría salir en popup); y con el alta en la
  // misma pestaña encendida, ninguno en popup.
  const autoridadCandidata = confirmacionSocial === 'confirmando'
    || (autoridadSinGuarda !== null && sinPopupGoogle && abreGoogleEnPopup(autoridadSinGuarda))
    ? null
    : autoridadSinGuarda;
  /**
   * 🔴 AF-19 · la autoridad cambia de IDENTIDAD sólo cuando cambia su CONTENIDO.
   *
   * El memo de arriba devolvía un objeto nuevo en renders que no cambiaban nada:
   * `autoridadDeAlta` crea un objeto por render, y además depende de nombre y
   * correo, que `login`, `captura` y `continue` no llevan. Cada identidad nueva
   * remontaba el botón de Google, y un re-render entre `mousedown` y `mouseup`
   * mandaba el `click` al contenedor: el toque se perdía sin error. Era la causa
   * del intermitente de `google-continuar` «Crea tu cuenta»
   * (`e2e/google-boton-estable.spec.ts` lo reproduce). Con GIS real, además,
   * cada remonte recarga su iframe.
   *
   * La autoridad es un objeto chico y serializable, así que su contenido es su
   * JSON. Un `useMemo` por esa clave devuelve el MISMO objeto mientras el
   * contenido no cambie, y es seguro con render concurrente (no escribe refs
   * durante el render).
   */
  const claveAutoridad = JSON.stringify(autoridadCandidata);
  const googleAuthority = useMemo(() => autoridadCandidata, [claveAutoridad]);
  // Sólo un render COMMITTEADO puede mover autoridad. `useLayoutEffect` corre
  // antes de que el navegador entregue otro evento; un render concurrente
  // abortado no envenena el ref ni mata el botón que sigue visible.
  useLayoutEffect(() => {
    googleAuthorityRef.current = googleAuthority;
    return () => {
      if (googleAuthorityRef.current === googleAuthority) googleAuthorityRef.current = null;
    };
  }, [googleAuthority]);

  const tryAcquireAuthAction = () => {
    if (authActionActive.current) return false;
    authActionActive.current = true;
    return true;
  };
  const releaseAuthAction = () => { authActionActive.current = false; };

  /**
   * AF-GOOGLE-REDIRECT · la vuelta de «Entrar» con Google que no terminó en
   * sesión. Los textos son los que ya existen para esos casos; ninguno dice si
   * la cuenta existe.
   *
   * Sin vínculo (`social_auth_failed`, opaco como `google/login`) se hace lo
   * mismo que con el popup: si hay con qué crear la cuenta, «Crea tu cuenta con
   * Google» (decisión 73). A diferencia del popup, no hay `id_token` en la
   * página para precargar datos: el paso los pide.
   */
  useEffect(() => {
    if (vueltaGoogle.fase !== 'error') return;
    // La vuelta llega con la página recién cargada: se espera a que el dueño
    // diga si hay alta, que es lo que decide «Crea tu cuenta» o el texto neutro.
    // El popup no tiene esta espera porque su botón sólo existe con la capability.
    if (social.status === 'pending') return;
    const motivo = vueltaGoogle.motivo;
    descartarVueltaGoogle();
    if (motivo === 'sin_vinculo') {
      const actual = socialAuthSnapshot();
      if (ofrecerAltaConGoogle({
        status: 401,
        code: 'social_auth_failed',
        autoridad: autoridadDeAlta(signupInvitationSnapshot(), actual.publicRegistration),
        googleRegistration: actual.google.enabled
          && actual.google.registration
          && actual.google.webClientId !== null,
      })) {
        setPassword('');
        setRecoveryAccepted(false);
        setAltaConGoogle(true);
        setMode('register');
        setGoogleGeneration((value) => value + 1);
        return;
      }
      setError(t('No pudimos entrar con Google. Prueba de nuevo o entra con tu correo y contraseña.'));
      return;
    }
    setError(
      motivo === 'codigo_invalido'
        ? t('No pudimos entrar con Google. Prueba de nuevo o entra con tu correo y contraseña.')
        : motivo === 'demasiados'
          ? t('Demasiados intentos. Espera un minuto.')
          : motivo === 'no_disponible'
            ? t('Prueba de nuevo más tarde.')
            : t('No pudimos completar el ingreso. Prueba de nuevo.'),
    );
  }, [vueltaGoogle, descartarVueltaGoogle, social.status, t]);

  /**
   * P02-b · D372 · si la persona salió a Google (la marca de `salidaAGoogle.ts`)
   * y la página vuelve a cargar SIN una vuelta de Google, se le avisa una vez,
   * junto al botón. Con una vuelta (en curso, con error o del alta) la marca se
   * borra sin avisar: Google terminó.
   *
   * Espera a que el botón exista (`googleAuthority`): el aviso dice «toca
   * Continuar con Google». Además, al cerrar sesión este efecto corre antes que
   * el del `AuthProvider` que borra la marca (`olvidarRetornoAMesa`), y la
   * autoridad nace después, en una promesa: así el cierre de sesión llega primero.
   * El ref hace que la revisión sea una sola (también con StrictMode).
   */
  const salidaRevisada = useRef(false);
  useEffect(() => {
    if (salidaRevisada.current) return;
    const vuelta = { fase: vueltaGoogle.fase, hayVueltaDeAlta: hayCodigoAlta() || vueltaAltaSnapshot().estado !== 'ausente' };
    if (hayVueltaDeGoogle(vuelta)) {
      salidaRevisada.current = true;
      olvidarSalidaAGoogle();
      return;
    }
    if (googleAuthority === null) return;
    salidaRevisada.current = true;
    if (revisarSalidaAGoogle(vuelta)) setAvisoGoogle(true);
  }, [vueltaGoogle.fase, googleAuthority]);
  // P02-b · la página que vuelve del bfcache no se remonta: la misma revisión en `pageshow` con `persisted`.
  useEffect(() => {
    const fase = vueltaGoogle.fase;
    const alMostrar = (evento: PageTransitionEvent) => {
      if (!evento.persisted) return;
      const vuelta = { fase, hayVueltaDeAlta: hayCodigoAlta() || vueltaAltaSnapshot().estado !== 'ausente' };
      if (revisarSalidaAGoogle(vuelta)) setAvisoGoogle(true);
    };
    window.addEventListener('pageshow', alMostrar);
    return () => window.removeEventListener('pageshow', alMostrar);
  }, [vueltaGoogle.fase]);

  /**
   * D268 · S-02 · el `state` del botón en redirect, fabricado ANTES de dibujarlo:
   * con el binding del dueño, el par PKCE (`entrar:`/`crear:` + challenge, y el
   * verifier en `sessionStorage`); sin él, el de antes. Cada remonte del botón
   * (`googleGeneration`) fabrica uno nuevo. Hasta tenerlo, el botón no se dibuja.
   */
  const flujoRedirect: FlujoGoogle | null = googleAuthority?.purpose === 'login' && googleAuthority.redirect ? 'entrar'
    : googleAuthority?.purpose === 'continue' && googleAuthority.redirectAlta ? 'crear' : null;
  const conBinding = social.googleRedirectBinding;
  const [estadoRedirect, setEstadoRedirect] = useState<{
    readonly flujo: FlujoGoogle;
    readonly binding: boolean;
    readonly generacion: number;
    readonly state: string | undefined;
  } | null>(null);
  useEffect(() => {
    if (!flujoRedirect) return undefined;
    // Con una vuelta de ese flujo todavía viva, NO se fabrica otro par: pisaría el
    // verifier del ingreso en curso (el alta reintenta con el MISMO código).
    if (flujoRedirect === 'crear' ? hayCodigoAlta() : vueltaGoogleRedirectSnapshot().estado === 'codigo') return undefined;
    let vivo = true;
    iniciarIngresoGoogle(flujoRedirect, conBinding).then(
      (state) => { if (vivo) setEstadoRedirect({ flujo: flujoRedirect, binding: conBinding, generacion: googleGeneration, state }); },
      () => {
        if (!vivo) return;
        setError(t('No pudimos completar el ingreso. Prueba de nuevo.'));
        setGoogleLoadFailed(true);
      },
    );
    return () => { vivo = false; };
  }, [flujoRedirect, conBinding, googleGeneration, t, vueltaGoogle.fase]);
  const estadoListo = estadoRedirect !== null && estadoRedirect.flujo === flujoRedirect
    && estadoRedirect.binding === conBinding && estadoRedirect.generacion === googleGeneration
    ? estadoRedirect
    : null;

  useEffect(() => {
    googleHandle.current?.dispose();
    googleHandle.current = null;
    const container = googleContainer;
    const authority = googleAuthority;
    if (!authority || !container || googleLoadFailed) return;
    // D268 · en redirect, el botón espera su `state` (el par del binding).
    if (flujoRedirect !== null && estadoListo === null) return;
    let active = true;
    let handle: GoogleButtonHandle;
    // RM-182 · 5a · diagnóstico sin PII del popup que no vuelve (Safari).
    let vigia: VigiaPopupGoogle | null = null;
    // AF-GOOGLE-REDIRECT · en la misma pestaña Google vuelve por el `login_uri`
    // y el canje ocurre al volver (AuthContext): acá no llega ninguna credencial.
    // D268 · S-02 · con el binding, `entrar:<challenge>`; sin él, sin `state` (el de siempre).
    // P02-b · al tocar el botón que sale a Google, la marca de salida (y el aviso, si estaba, se va).
    const alSalir = () => {
      marcarSalidaAGoogle();
      setAvisoGoogle(false);
    };
    const redirect = authority.purpose === 'login' && authority.redirect && estadoListo
      ? {
          loginUri: GOOGLE_REDIRECT_LOGIN_URI,
          ...(estadoListo.state !== undefined ? { state: estadoListo.state } : {}),
          simularEnMock: (credencial: string, state?: string) => { void simularIdaYVueltaMock(credencial, state); },
          alSalir,
        }
      // AF-GOOGLE-ALTA-REDIRECT · el mismo `login_uri`, con el `state` de alta
      // (wire D102 §2): D268 `crear:<challenge>` con el binding, `alta:<id>` sin él.
      // El canje ocurre al volver (`canjearAlta`).
      : authority.purpose === 'continue' && authority.redirectAlta && estadoListo?.state !== undefined
        ? {
            loginUri: GOOGLE_REDIRECT_LOGIN_URI,
            state: estadoListo.state,
            simularEnMock: (credencial: string, state?: string) => { void simularIdaYVueltaAltaMock(credencial, state); },
            alSalir,
          }
        : undefined;
    try {
      handle = renderGoogleIdentityButton({
        container,
        clientId: authority.clientId,
        locale: authority.locale,
        mockLabel: t('Continuar con Google'),
        ...(redirect ? { redirect } : {}),
        onCredential: (credential) => {
          vigia?.credencialRecibida();
          if (googleAuthorityRef.current !== authority) return;
          if (authority.purpose === 'captura') {
            // No viaja nada: el token queda retenido en memoria hasta «Crear mi
            // cuenta». Igual se exige que la autoridad siga viva AHORA —el alta
            // pudo cerrarse o la invitación retirarse entre el render y el
            // toque—: sin ella, no se retiene nada.
            const actual = socialAuthSnapshot();
            if (!autoridadDeAlta(signupInvitationSnapshot(), actual.publicRegistration)
                || !actual.google.enabled || !actual.google.registration) {
              setGoogleGeneration((value) => value + 1);
              return;
            }
            const sugerencia = sugerenciaDesdeIdToken(credential);
            setFirstName((value) => (value.trim() ? value : sugerencia.firstName));
            setLastName((value) => (value.trim() ? value : sugerencia.lastName));
            setEmail((value) => (value.trim() ? value : sugerencia.email));
            setPassword('');
            setError(null);
            credencialAlta.current = credential;
            setTieneCredencial(true);
            setAltaConGoogle(true);
            return;
          }
          if (authority.purpose === 'continue') {
            // Lo mismo que el alta: la capability y la invitación capturadas
            // tienen que seguir vivas AHORA. Si cambiaron, no viaja nada.
            if (!socialAuthSnapshot().googleContinue.supported) {
              setGoogleGeneration((value) => value + 1);
              return;
            }
            if (authority.invitationToken !== null) {
              const currentInvitation = signupInvitationSnapshot();
              if (currentInvitation.status !== 'available'
                  || currentInvitation.token !== authority.invitationToken) return;
            }
          }
          if (authority.purpose === 'register') {
            // La autoridad que se usa tiene que seguir siendo la del render que
            // montó este botón. Con invitación eso es el mismo token; con alta
            // pública, que el dueño la siga declarando abierta —su bandera se
            // lee por request, así que puede haberse cerrado entre el render y
            // el click—. Si cambió, no se manda nada.
            if (authority.alta.tipo === 'invitacion') {
              const currentInvitation = signupInvitationSnapshot();
              if (currentInvitation.status !== 'available'
                  || currentInvitation.token !== authority.alta.invitationToken) return;
            } else if (!socialAuthSnapshot().publicRegistration) {
              return;
            }
          }
          if (!tryAcquireAuthAction()) {
            // El router global ya consumió el state antes del callback. Montar
            // una generación nueva evita dejar un iframe visible pero muerto.
            setGoogleGeneration((value) => value + 1);
            return;
          }
          setSocialBusy(true);
          setError(null);
          void (async () => {
            if (authority.purpose === 'continue') {
              try {
                await continuarConGoogle(authority, credential);
              } finally {
                setSocialBusy(false);
                releaseAuthAction();
              }
              return;
            }
            try {
              if (authority.purpose === 'login') {
                await googleLogin(credential);
              } else {
                // D268 · S-01 · sin `email`: el dueño usa el verificado de Google.
                // Con invitación, la invitación.
                await googleRegister({
                  id_token: credential,
                  first_name: authority.firstName,
                  last_name: authority.lastName,
                  ...(authority.alta.tipo === 'invitacion'
                    ? { invitation_token: authority.alta.invitationToken }
                    : {}),
                  ...conAceptacion(),
                }, permisosRef.current);
                // Sólo hay algo que soltar si se usó una invitación.
                if (authority.alta.tipo === 'invitacion') clearSignupInvitation();
              }
            } catch (err) {
              const { status, code } = extractApiError(err);
              if (authority.purpose === 'login') {
                // AF-16 · la autoridad se lee AHORA, no la del render que montó
                // el botón: el alta pudo cerrarse o la invitación retirarse.
                const actual = socialAuthSnapshot();
                if (ofrecerAltaConGoogle({
                  status,
                  code,
                  autoridad: autoridadDeAlta(signupInvitationSnapshot(), actual.publicRegistration),
                  googleRegistration: actual.google.enabled
                    && actual.google.registration
                    && actual.google.webClientId !== null,
                })) {
                  // 🔴 El `id_token` NO se reutiliza: el dueño lo consume también
                  // en un ingreso fallido (`consumeCredential` escribe el digest
                  // anti-replay aunque no haya vínculo, con `UNIQUE (provider,
                  // credential_hash)` para cualquier propósito). Mandarlo al alta
                  // sería un `registration_not_available` seguro. Por eso el
                  // paso pide un toque más, y del token sólo quedan sugerencias
                  // editables, en memoria: nunca se persiste.
                  const sugerencia = sugerenciaDesdeIdToken(credential);
                  setFirstName((value) => (value.trim() ? value : sugerencia.firstName));
                  setLastName((value) => (value.trim() ? value : sugerencia.lastName));
                  setEmail((value) => (value.trim() ? value : sugerencia.email));
                  setPassword('');
                  setRecoveryAccepted(false);
                  setAltaConGoogle(true);
                  setMode('register');
                  setGoogleGeneration((value) => value + 1);
                  return;
                }
                // Alta cerrada o fallo que no es el 401 opaco: un texto neutro
                // que no promete un alta que no está disponible ni afirma nada
                // sobre si la cuenta existe.
                setError(t('No pudimos entrar con Google. Prueba de nuevo o entra con tu correo y contraseña.'));
              } else if (!textoLegalNuevo(code)) {
                // D-R15 · el texto vigente de `registration_not_available` ya
                // orienta a iniciar sesión o recuperar sin afirmar que exista.
                setError(code === 'registration_not_available'
                  ? errorMessage(err, t)
                  : t('No pudimos completar el ingreso. Prueba de nuevo.'));
              }
              // El handle es one-use: un fallo requiere una generación nueva.
              setGoogleGeneration((value) => value + 1);
            } finally {
              setSocialBusy(false);
              releaseAuthAction();
            }
          })();
        },
      });
    } catch {
      setError(t('No pudimos completar el ingreso. Prueba de nuevo.'));
      setGoogleLoadFailed(true);
      return;
    }
    googleHandle.current = handle;
    // El vigía de RM-182 mira el popup; en la misma pestaña no hay popup.
    if (!redirect) vigia = vigilarPopupGoogle(container);
    void handle.ready.catch(() => {
      if (!active) return;
      setError(t('No pudimos completar el ingreso. Prueba de nuevo.'));
      setGoogleLoadFailed(true);
    });
    return () => {
      active = false;
      vigia?.dispose();
      handle.dispose();
      if (googleHandle.current === handle) googleHandle.current = null;
    };
  }, [googleAuthority, googleContainer, googleGeneration, googleLoadFailed, googleLogin, googleRegister, t, flujoRedirect, estadoListo]);

  /**
   * 🔴 AF-17 · un toque en «Continuar con Google». El dueño decide si entra o
   * crea; la pantalla sólo resuelve qué sigue según `desenlaceContinue`.
   */
  async function continuarConGoogle(
    authority: Extract<GoogleActionAuthority, { purpose: 'continue' }>,
    credential: string,
  ) {
    try {
      const { created } = await googleContinue({
        id_token: credential,
        accepted_notice_version: authority.noticeVersion,
        ...conAceptacion(),
        ...(authority.invitationToken !== null ? { invitation_token: authority.invitationToken } : {}),
        ...(authority.nombre !== null
          ? { first_name: authority.nombre.firstName, last_name: authority.nombre.lastName }
          : {}),
      }, permisosRef.current);
      // La invitación se consume sólo si la cuenta NACIÓ con ella, y recién
      // con la sesión persistida.
      if (created && authority.invitationToken !== null) clearSignupInvitation();
      if (created) anunciar(t('¡Listo! Creamos tu cuenta de PayMe.'));
    } catch (err) {
      const { status, code, extra } = extractApiError(err);
      const actual = socialAuthSnapshot();
      const desenlace = desenlaceContinue({
        status,
        code,
        extra,
        oneTapSignup: actual.googleContinue.oneTapSignup,
        autoridad: autoridadDeAlta(signupInvitationSnapshot(), actual.publicRegistration),
        googleRegistration: actual.google.enabled
          && actual.google.registration
          && actual.google.webClientId !== null,
      });
      const sugerencia = () => {
        const s = sugerenciaDesdeIdToken(credential);
        setFirstName((value) => (value.trim() ? value : s.firstName));
        setLastName((value) => (value.trim() ? value : s.lastName));
        return s;
      };
      if (textoLegalNuevo(code)) {
        // AF-POPUP-GOOGLE-409 · el aviso y la relectura ya quedaron: nada más.
      } else if (desenlace.tipo === 'vincular') {
        linkIntent.current = desenlace.linkIntent;
        setPassword('');
        setPasoVincular(true);
      } else if (desenlace.tipo === 'perfil') {
        sugerencia();
        credencialAlta.current = null;
        setTieneCredencial(false);
        setPerfilGoogle(true);
        setAltaConGoogle(true);
        setMode('register');
      } else if (desenlace.tipo === 'alta_formulario') {
        // Conducta 0.167.0: el token ya se consumió, así que el paso pide un
        // toque más con los datos del formulario.
        const s = sugerencia();
        setEmail((value) => (value.trim() ? value : s.email));
        setPassword('');
        setAltaConGoogle(true);
        setMode('register');
      } else {
        setError(mensajeContinue(desenlace.clave, t));
      }
      // El handle es one-use: cualquier fallo requiere una generación nueva.
      setGoogleGeneration((value) => value + 1);
    }
  }

  /** AF-17 · volver del paso de contraseña: el intento se descarta. */
  function salirDeVincular() {
    linkIntent.current = null;
    setPasoVincular(false);
    setPassword('');
    setError(null);
    setGoogleGeneration((value) => value + 1);
  }

  /**
   * AF-17 · `POST /google/continue/link`: la contraseña de la cuenta es la
   * única autoridad para conectar Google. `403` = contraseña incorrecta, el
   * intento sigue vivo (el dueño lo quema al quinto error); `401` = el intento
   * venció, se usó o se quemó: se descarta y se vuelve a Google.
   */
  async function onVincular(e: FormEvent) {
    e.preventDefault();
    const intent = linkIntent.current;
    if (!intent || password.length < 8 || !tryAcquireAuthAction()) return;
    setBusy(true);
    setError(null);
    try {
      await googleContinueLink({ link_intent: intent, password });
      linkIntent.current = null;
      anunciar(t('Listo: conectamos tu cuenta con Google.'));
    } catch (err) {
      const { status, code } = extractApiError(err);
      if (status === 403 && code === 'reauthentication_failed') {
        setPassword('');
        setError(t('Contraseña incorrecta. Prueba de nuevo.'));
      } else if (status === 401) {
        linkIntent.current = null;
        setPasoVincular(false);
        setPassword('');
        setMode('login');
        setGoogleGeneration((value) => value + 1);
        setError(t('No pudimos conectar tu cuenta. Toca «Continuar con Google» otra vez.'));
      } else {
        setError(errorMessage(err, t));
      }
    } finally {
      setBusy(false);
      releaseAuthAction();
    }
  }

  async function onFacebook() {
    if (!facebookEligible || !tryAcquireAuthAction()) return;
    let redirecting = false;
    setSocialBusy(true);
    setError(null);
    clearFacebookCallbackError();
    try {
      const sessionStateWitness = captureSessionStateWitness();
      const response = mode === 'login'
        ? await api.facebookLoginStart()
        // Facebook conserva `invitation_token` obligatorio: el alta pública no
        // lo habilita, y `facebookEligible` ya lo cierra arriba. Acá se vuelve a
        // exigir el tipo exacto para que el body no pueda salir sin token.
        : autoridad?.tipo === 'invitacion' && legal.status === 'ready'
          ? await api.facebookRegisterStart({
              invitation_token: autoridad.token,
              first_name: firstName.trim(),
              last_name: lastName.trim(),
            })
          : (() => { throw new Error('social_registration_prerequisite_changed'); })();
      const authorizationUrl = prepareFacebookRedirect(
        response,
        mode,
        social.facebook,
        sessionStateWitness,
      );
      if (IS_MOCK) {
        simulateFacebookCallbackForMock(response);
        await completeFacebookCallback();
      } else {
        window.location.assign(authorizationUrl);
        // `assign` ya fue aceptado. El unload libera toda la página; hacerlo
        // acá reabriría una ventana para otra auth antes de abandonar PayMe.
        redirecting = true;
      }
    } catch {
      setError(t('No pudimos completar el ingreso. Prueba de nuevo.'));
    } finally {
      if (!redirecting) {
        setSocialBusy(false);
        releaseAuthAction();
      }
    }
  }

  async function onRecoveryRequest() {
    if (mode !== 'login' || !social.recovery.enabled || recoveryBusy) return;
    setRecoveryBusy(true);
    setRecoveryAccepted(false);
    setError(null);
    try {
      await api.requestRecovery(email.trim());
      setRecoveryAccepted(true);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setRecoveryBusy(false);
    }
  }

  // Un segundo link abierto en la misma pestaña cambia sólo el hash: React no
  // remonta el componente. La custodia debe reaccionar a esa navegación y no
  // seguir mandando la autoridad anterior.
  useEffect(() => {
    const previous = previousSignup.current;
    previousSignup.current = signup;
    // En el primer efecto ambos son el mismo snapshot: respetar initialMode y
    // el botón explícito “Ya tengo cuenta”. Sólo una NAVEGACIÓN posterior
    // cambia el modo por autoridad nueva/retirada.
    const next = modeAfterSignupSnapshot(mode, previous !== signup, signupAvailable);
    if (next !== mode) setMode(next);
    if (previous === signup) return;
    setError(null);
  }, [signup, mode]);

  /**
   * El aviso se pide para CUALQUIER autoridad de alta: el consentimiento no
   * depende de cómo se acredite el derecho a crear la cuenta. AF-17: con
   * «Continuar con Google» publicado se carga también en el ingreso, porque su
   * versión es la que viaja y la que enlaza la frase.
   *
   * 🔴 AF-19 · el efecto depende de SI HACE FALTA el aviso, no del modo. Antes
   * dependía de `mode`: con `continue` publicado, pasar del ingreso a «Crea tu
   * cuenta» recargaba un aviso ya cargado. Durante ~300 ms la frase
   * desaparecía y el botón de arriba era `captura`, y un toque en esa ventana
   * iba al camino 0.167.0. Era la segunda causa del intermitente de
   * `google-continuar` (medido en 36 de 40 corridas). Sin `continue`, el aviso
   * sigue haciendo falta sólo en el alta, y se pide al entrar a ella, como
   * antes.
   */
  const quiereAviso = (mode === 'register' && signupAvailable) || social.googleContinue.supported;
  useEffect(() => {
    if (!quiereAviso) {
      setLegal({ status: 'idle' });
      return;
    }
    let alive = true;
    setLegal({ status: 'loading' });
    api.getPrivacyNotice()
      .then((response) => {
        if (!alive) return;
        const aviso = response.legal_text;
        setEleccion(anterior => eleccionParaAviso(anterior, aviso));
        const ctx = contextoAlta.current;
        if (ctx?.permisos && !eleccionParaAviso(ctx.permisos, aviso)) {
          contextoAlta.current = { ...ctx, permisos: undefined };
        }
        setLegal({ status: 'ready', value: aviso });
      })
      .catch(() => {
        if (alive) setLegal({ status: 'error' });
      });
    return () => { alive = false; };
  }, [quiereAviso, signup, legalAttempt]);

  // AF2 · el paquete legal 3.0.0 se pide junto con el aviso. 404 = apagado en el
  // dueño (alta de siempre); otro error = como el del aviso, con reintento.
  useEffect(() => {
    if (!quiereAviso) {
      setPaquete({ status: 'idle' });
      return;
    }
    let alive = true;
    setPaquete({ status: 'loading' });
    Promise.all([api.getLegalText('terminos_uso'), api.getLegalText('aviso_privacidad_simplificado')])
      .then(([terminos, simplificado]) => {
        if (alive) setPaquete({ status: 'ready', terminos: terminos.legal_text, simplificado: simplificado.legal_text });
      })
      .catch((err) => {
        if (!alive) return;
        setPaquete({ status: extractApiError(err).status === 404 ? 'unavailable' : 'error' });
      });
    return () => { alive = false; };
  }, [quiereAviso, signup, legalAttempt]);

  // Cambiar de «Entrar» a «Crea tu cuenta» (o al revés) desmarca las casillas.
  useEffect(() => {
    setEleccion(null);
    setAceptaMayor(null);
    setAceptaTerminos(null);
  }, [mode]);

  const paqueteVigente = legal.status === 'ready' && paquete.status === 'ready';
  const paqueteIncierto = mode === 'register' && (paquete.status === 'loading' || paquete.status === 'error');
  aceptacionRef.current = paqueteVigente && legal.status === 'ready' && paquete.status === 'ready'
    ? {
      aviso_version: legal.value.version,
      aviso_hash: legal.value.hash,
      terminos_version: paquete.terminos.version,
      terminos_hash: paquete.terminos.hash,
      adult_declaration: true,
    }
    : null;
  /**
   * 🔴 AF-01 (auditoría Codex) · una casilla cuenta sólo si se marcó sobre el par
   * VIGENTE. Un `409 legal_version_mismatch` relee los textos; si el par cambió,
   * las casillas aparecen desmarcadas y el botón deshabilitado, sin esperar a un
   * efecto: se deriva en este render. Antes quedaban marcadas y un segundo toque
   * aceptaba el par nuevo sin que la persona lo viera. Vale para el alta por
   * correo, el paso de Google y el canje del alta en redirect: son las mismas
   * casillas. Un error que no cambia el par (503, red) las deja como estaban.
   */
  const parVigente = aceptacionRef.current ? JSON.stringify(aceptacionRef.current) : null;
  const mayorMarcada = casillaVigente(aceptaMayor, parVigente);
  const terminosMarcada = casillaVigente(aceptaTerminos, parVigente);
  const avisoActual = legal.status === 'ready' ? { version: legal.value.version, hash: legal.value.hash } : null;
  const elegidas = eleccionParaAviso(eleccion ?? contextoAlta.current?.permisos, avisoActual)?.elecciones;
  const elecciones: Eleccion = {};
  for (const f of finalidades) {
    if (disponibles[f]) elecciones[f] = elegidas?.[f] ?? false;
  }
  const pidePermisos = Object.keys(elecciones).length > 0;
  permisosRef.current = pidePermisos && paqueteVigente && avisoActual && mayorMarcada && terminosMarcada
    ? { elecciones, aviso: avisoActual } : null;
  const aceptacionLista = !paqueteVigente || (mayorMarcada && terminosMarcada);
  const conAceptacion = () => (aceptacionRef.current ? { legal_acceptance: aceptacionRef.current } : {});

  /**
   * 🔴 AF-POPUP-GOOGLE-409 · decisión 120 · la misma clase que AF-01. De los seis
   * envíos de `legal_acceptance`, el correo (`onSubmit`) y el canje redirect
   * (`canjearAlta`) ya trataban el `409 legal_version_mismatch`. Los tres del
   * alta con Google en ventana emergente no: «Crear mi cuenta»
   * (`onCrearConGoogle`), el botón de Google del paso (`purpose: 'register'`) y
   * el alta en un toque (`continuarConGoogle`). Mostraban el genérico y el
   * reintento mandaba el par viejo, así que el alta quedaba trabada.
   *
   * Ahora se releen los textos (`legalAttempt`). Con el par nuevo las casillas
   * aparecen desmarcadas (`casillaVigente`) y el aviso nombra el botón que queda
   * en pantalla. En los tres es Google, porque la credencial es de un uso.
   * Devuelve si lo atendió.
   */
  function textoLegalNuevo(code: string): boolean {
    if (code !== 'legal_version_mismatch') return false;
    setLegalAttempt((value) => value + 1);
    setError(t('Actualizamos los documentos. Vuelve a marcar las casillas y toca «Continuar con Google».'));
    return true;
  }

  /**
   * AF-GOOGLE-ALTA-REDIRECT · el canje del alta (wire D102 §5), con los mismos
   * desenlaces que `continue`. Los errores que dejan el código vivo (422, 429,
   * 503 y 409 `legal_version_mismatch`) no lo sueltan: la persona reintenta sin
   * volver a Google. Todo lo demás es terminal: se suelta el código y se borra
   * el contexto.
   */
  async function canjearAlta(ctx: ContextoAlta) {
    if (!tryAcquireAuthAction()) return;
    setSocialBusy(true);
    setError(null);
    setAltaVuelta('canjeando');
    try {
      // D268 · S-02 · sólo si este navegador empezó el alta: con su verifier, o «sin binding».
      const inicio = leerInicioGoogle('crear');
      if (!inicio) throw new Error('google_signup_no_iniciado');
      const { permisos, ...solicitud } = ctx;
      const { created } = await canjearAltaGoogle((code) => googleRedirectSignup({ code, ...solicitud, ...verifierDe(inicio) }, permisos));
      olvidarCodigoAlta();
      borrarContextoAlta();
      borrarInicioGoogle('crear');
      contextoAlta.current = null;
      setAltaVuelta('nada');
      // La invitación se consume sólo si la cuenta NACIÓ con ella.
      if (created && ctx.invitation_token !== undefined) clearSignupInvitation();
      if (created) anunciar(t('¡Listo! Creamos tu cuenta de PayMe.'));
    } catch (err) {
      const { status, code, extra } = extractApiError(err);
      if (codigoSigueVivo(status, code)) {
        contextoAlta.current = ctx;
        setMode('register');
        if (status === 422) {
          setAltaVuelta('perfil');
          return;
        }
        if (code === 'legal_version_mismatch') {
          // El par aceptado dejó de ser el vigente: se vuelven a leer los
          // textos y la persona vuelve a marcar sobre el texto nuevo.
          setLegalAttempt((value) => value + 1);
          setError(t('Actualizamos los documentos. Vuelve a marcar las casillas y toca «Crear mi cuenta».'));
        } else if (status === 429) {
          setError(mensajeContinue(code === 'too_many_auth_attempts' ? 'too_many_auth_attempts' : 'too_many_signup_attempts', t));
        } else {
          setError(t('Prueba de nuevo más tarde.'));
        }
        setAltaVuelta('completar');
        return;
      }
      olvidarCodigoAlta();
      borrarContextoAlta();
      borrarInicioGoogle('crear');
      contextoAlta.current = null;
      setAltaVuelta('nada');
      const actual = socialAuthSnapshot();
      const desenlace = desenlaceContinue({
        status,
        code,
        extra,
        oneTapSignup: actual.googleContinue.oneTapSignup,
        autoridad: autoridadDeAlta(signupInvitationSnapshot(), actual.publicRegistration),
        googleRegistration: actual.google.enabled
          && actual.google.registration
          && actual.google.webClientId !== null,
      });
      if (desenlace.tipo === 'vincular') {
        linkIntent.current = desenlace.linkIntent;
        setPassword('');
        setPasoVincular(true);
      } else if (desenlace.tipo === 'alta_formulario') {
        setPassword('');
        setAltaConGoogle(true);
        setMode('register');
      } else if (desenlace.tipo === 'mensaje') {
        setError(mensajeContinue(desenlace.clave, t));
      } else {
        // `perfil` deja el código vivo y ya se atendió arriba.
        setError(mensajeContinue('neutro', t));
      }
      setGoogleGeneration((value) => value + 1);
    } finally {
      setSocialBusy(false);
      releaseAuthAction();
    }
  }

  // AF-GOOGLE-ALTA-REDIRECT · al volver de Google con un código: con el
  // contexto guardado, se canjea; sin él (se perdió el `sessionStorage`), se
  // vuelven a pedir el aviso y las casillas, y se canjea con el mismo código.
  // Va ANTES del efecto que guarda el contexto: ése no borra nada mientras
  // haya un código en memoria.
  useEffect(() => {
    if (vueltaIniciada.current || altaVuelta !== 'canjeando' || !hayCodigoAlta()) return;
    vueltaIniciada.current = true;
    // D268 · S-02 · sin el registro de inicio, este navegador no empezó el alta: no se canjea.
    if (!leerInicioGoogle('crear')) {
      olvidarCodigoAlta();
      borrarContextoAlta();
      setAltaVuelta('nada');
      setError(t('No pudimos completar el ingreso. Prueba de nuevo.'));
      return;
    }
    const ctx = leerContextoAlta();
    borrarContextoAlta();
    if (ctx) {
      void canjearAlta(ctx);
      return;
    }
    setMode('register');
    setAltaVuelta('completar');
    // Sólo al montar: después, los reintentos los dispara la persona.
  }, []);

  // AF-GOOGLE-ALTA-REDIRECT · lo que viaja al canje se deja en `sessionStorage`
  // ANTES de salir a Google (wire D102 §3). El botón queda inerte hasta marcar
  // las casillas, así que el contexto existe sólo con ellas marcadas: el toque
  // que sale a Google siempre lo encuentra. Nunca el código.
  const claveEleccion = JSON.stringify(permisosRef.current);
  const claveAceptacion = JSON.stringify(aceptacionRef.current);
  useEffect(() => {
    if (hayCodigoAlta()) return;
    const a = googleAuthority;
    if (a?.purpose === 'continue' && a.redirectAlta && aceptacionLista && !paqueteIncierto) {
      guardarContextoAlta({
        accepted_notice_version: a.noticeVersion,
        ...(permisosRef.current ? { permisos: permisosRef.current } : {}),
        ...(aceptacionRef.current ? { legal_acceptance: aceptacionRef.current } : {}),
        ...(a.invitationToken !== null ? { invitation_token: a.invitationToken } : {}),
      });
    } else {
      borrarContextoAlta();
    }
  }, [googleAuthority, aceptacionLista, claveAceptacion, paqueteIncierto, claveEleccion]);

  /** «Crear mi cuenta» del paso de la vuelta: el mismo código, lo que hay en pantalla. */
  function onTerminarAlta(e: FormEvent) {
    e.preventDefault();
    const base = contextoAlta.current;
    const version = altaVuelta === 'perfil' && base ? base.accepted_notice_version : versionAvisoContinue;
    if (version === null || !hayCodigoAlta()) return;
    const invitacion = autoridad?.tipo === 'invitacion' ? autoridad.token : base?.invitation_token;
    const ctx: ContextoAlta = altaVuelta === 'perfil' && base
      ? { ...base, first_name: firstName.trim(), last_name: lastName.trim() }
      : {
          accepted_notice_version: version,
          ...(permisosRef.current ? { permisos: permisosRef.current } : {}),
          ...(aceptacionRef.current ? { legal_acceptance: aceptacionRef.current } : {}),
          ...(invitacion !== undefined ? { invitation_token: invitacion } : {}),
          ...(base?.first_name !== undefined && base.last_name !== undefined
            ? { first_name: base.first_name, last_name: base.last_name }
            : {}),
        };
    void canjearAlta(ctx);
  }

  /** La persona deja el alta a medias: el código se suelta y el contexto se borra. */
  function abandonarAlta() {
    olvidarCodigoAlta();
    borrarContextoAlta();
    borrarInicioGoogle('crear');
    contextoAlta.current = null;
    setAltaVuelta('nada');
    setError(null);
    setGoogleGeneration((value) => value + 1);
  }

  const errorLegal = (legal.status === 'error' || paquete.status === 'error') && (
    <div className="ingreso-error" role="alert">
      <div>{t('No pudimos conectar. Prueba de nuevo.')}</div>
      <button
        type="button"
        className="login-toggle"
        onClick={() => setLegalAttempt((value) => value + 1)}
      >
        {t('Reintentar')}
      </button>
    </div>
  );

  /**
   * AF2 · las dos casillas aprobadas (`registro_y_puerta.txt`): sin marcar, y
   * nada avanza hasta marcarlas. La misma pieza sirve al alta con correo, al
   * paso de Google y al un-toque.
   */
  const casillasLegales = paqueteVigente ? (
    <div className="casillas-legales">
      <label className="casilla-legal">
        <input type="checkbox" checked={mayorMarcada} disabled={busy || socialBusy} onChange={(e) => setAceptaMayor(e.target.checked ? parVigente : null)} />
        <span>{t('Declaro que tengo 18 años o más.')}</span>
      </label>
      <label className="casilla-legal">
        <input type="checkbox" checked={terminosMarcada} disabled={busy || socialBusy} onChange={(e) => setAceptaTerminos(e.target.checked ? parVigente : null)} />
        <span>
          {t('He leído y acepto los')}{' '}
          <a href={PATH_TERMINOS} target="_blank" rel="noreferrer">{t('Términos de Uso')}</a>.
        </span>
      </label>
      <CasillasDePermisos elecciones={elecciones} ocupado={busy || socialBusy}
        cambiar={nuevas => setEleccion(avisoActual ? { elecciones: nuevas, aviso: avisoActual } : null)} />
      <p className="ingreso-legal">
        {t('Aviso de Privacidad: Consulta cómo PayMe trata tus datos personales en nuestro')}{' '}
        <a href={PATH_PRIVACIDAD} target="_blank" rel="noreferrer">{t('Aviso de Privacidad')}</a>.
      </p>
      <p className="ingreso-legal" lang="es">Al registrarte, tu nombre de usuario (@), nombre y apellido podrán ser visibles para otros usuarios registrados mediante la función de búsqueda, aun cuando no formen parte de tus contactos.</p>
      {paquete.status === 'ready' && <AvisoSimplificado texto={paquete.simplificado} />}
    </div>
  ) : null;

  // AF-16 · el paso de Google existe sólo en registro.
  useEffect(() => {
    if (mode === 'login') {
      setAltaConGoogle(false);
      setPerfilGoogle(false);
      credencialAlta.current = null;
      setTieneCredencial(false);
    }
  }, [mode]);

  /**
   * AF-16 · addendum 1 · «Crear mi cuenta»: el alta con el token que Google
   * entregó al botón de arriba. Los datos son los CONFIRMADOS en el formulario
   * —la sugerencia de los claims es sólo el valor inicial— y la autoridad se lee
   * al momento del toque, igual que el alta con contraseña.
   */
  async function onCrearConGoogle() {
    const credential = credencialAlta.current;
    if (!credential || !pasoGoogle || !autoridad || legal.status !== 'ready') return;
    if (!socialActionEligible({
      mode: 'register',
      providerActionEnabled: true,
      autoridad,
      legalReady: true,
      firstName,
      lastName,
      email,
      correoVerificadoDelProveedor: true,
      requiereInvitacion: false,
    })) return;
    if (!tryAcquireAuthAction()) return;
    // One-use: se suelta ANTES del primer await, pase lo que pase después.
    credencialAlta.current = null;
    setBusy(true);
    setError(null);
    try {
      await googleRegister({
        id_token: credential,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        // D268 · S-01 · sin `email`: el dueño usa el verificado de Google.
        ...(autoridad.tipo === 'invitacion' ? { invitation_token: autoridad.token } : {}),
        ...conAceptacion(),
      }, permisosRef.current);
      if (autoridad.tipo === 'invitacion') clearSignupInvitation();
    } catch (err) {
      const { code } = extractApiError(err);
      // D-R15 · el texto vigente orienta a iniciar sesión o recuperar sin
      // afirmar que la cuenta exista. Sin token, el paso vuelve a ofrecer el
      // botón de Google, que registra con estos mismos datos.
      if (!textoLegalNuevo(code)) {
        setError(code === 'registration_not_available'
          ? errorMessage(err, t)
          : t('No pudimos completar el ingreso. Prueba de nuevo.'));
      }
      setTieneCredencial(false);
      setGoogleGeneration((value) => value + 1);
    } finally {
      setBusy(false);
      releaseAuthAction();
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    // En el paso de Google no hay contraseña: un Enter no puede disparar el
    // alta con contraseña vacía.
    if (pasoGoogle) return;
    if (!tryAcquireAuthAction()) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        if (!autoridad || legal.status !== 'ready') {
          setError(t('No pudimos crear la cuenta. Prueba de nuevo en un momento.'));
          return;
        }
        // 🔴 El alta directa NO tiene body condicional: el DTO del dueño ya
        // tenía `invitation_token` opcional en los DOS modos, para que ausente,
        // inválida, usada o vencida caigan en la MISMA respuesta opaca. Acá se
        // manda si existe y no se manda si no, sin mirar la capability.
        await register({
          email,
          password,
          first_name: firstName,
          last_name: lastName,
          ...(autoridad.tipo === 'invitacion' ? { invitation_token: autoridad.token } : {}),
          ...conAceptacion(),
        }, permisosRef.current);
        // `register` retorna sólo después de que la sesión quedó persistida.
        // Un 403 opaco conserva el token: puede ser sólo un email mal escrito.
        if (autoridad.tipo === 'invitacion') clearSignupInvitation();
      }
    } catch (err) {
      const { code } = extractApiError(err);
      // Carrera GET→POST: el owner perdió integridad legal. El aviso cacheado
      // deja de acreditar el alta y sólo un GET nuevo puede reabrirla.
      if (code === 'registration_unavailable') setLegal({ status: 'error' });
      // AF2 · el par aceptado dejó de ser el vigente (409): se vuelven a leer
      // aviso y paquete; la persona vuelve a marcar sobre el texto nuevo (con
      // el par nuevo las casillas aparecen desmarcadas: `casillaVigente`).
      // AF-01 · el aviso nombra el botón de ESTA pantalla; no va en
      // `ERROR_TEXT`, que también usan vincular y recuperar.
      if (code === 'legal_version_mismatch') {
        setLegalAttempt((value) => value + 1);
        setError(t('Actualizamos los documentos. Vuelve a marcar las casillas y toca «Registrarme».'));
      } else {
        setError(errorMessage(err, t));
      }
    } finally {
      setBusy(false);
      releaseAuthAction();
    }
  }

  /**
   * AF-16 · en el paso de Google no hay «Registrarme»: si el botón de Google
   * todavía no aparece —falta nombre o apellido; el correo tiene su propio
   * aviso—, la pantalla quedaría sin ninguna acción. Se dice qué falta.
   */
  // Con el token retenido no hay botón de Google que esperar: el que se
  // habilita con los datos es «Crear mi cuenta».
  const faltanDatosParaGoogle = pasoGoogle
    && !tieneCredencial
    && legal.status === 'ready'
    && !googleEligible;
  const googleDebajoDelFormulario = googleEligible && !capturaGoogle && !entradaDesdeMesa;
  const hayAlternativaSocial = googleDebajoDelFormulario || facebookEligible;

  /**
   * El contenedor de GIS existe UNA sola vez en la pantalla: arriba en «Crea tu
   * cuenta» (captura) y abajo en el ingreso o en el paso sin token. El efecto
   * que dibuja el botón depende de `googleContainer` (estado): cada elemento
   * nuevo lo vuelve a dibujar.
   */
  // AF2 · con el paquete vigente, el toque que puede CREAR una cuenta (un-toque
  // o alta con Google) exige las dos casillas ANTES: el botón de Google queda
  // inerte —sin puntero ni foco— hasta marcarlas (`registro_y_puerta.txt`).
  const googlePuedeCrear = googleAuthority?.purpose === 'continue' || googleAuthority?.purpose === 'register';
  // Igual que los otros tres botones de alta: mientras los textos legales
  // cargan o fallaron (`paqueteIncierto`) tampoco se puede crear con Google.
  const googleInerte = googlePuedeCrear && (paqueteIncierto || (paqueteVigente && !aceptacionLista));
  // AF-ALTA-POPUP-D106 · de vuelta en la pestaña, el botón no responde hasta
  // releer la capability; si el modo cambió, se vuelve a dibujar con el nuevo.
  // Sin atenuarlo: dura lo que tarda `/api/config` y no es un requisito que falte.
  const googleReleyendo = confirmacionSocial === 'releyendo';

  /**
   * AF-VERSION-NUEVA · la pestaña se recarga sola si hay una versión publicada
   * más nueva, SÓLO con la pantalla intacta: nada escrito ni marcado, ningún
   * cartel a la vista, ningún paso de Google, código o token en memoria, y
   * nada en vuelo. Recargar en cualquiera de esos casos perdería algo.
   */
  const pantallaIntacta = !busy && !socialBusy && !recoveryBusy && !recoveryAccepted
    && error === null && facebookCallbackPhase !== 'error'
    && altaVuelta === 'nada' && !altaConGoogle && !pasoVincular && !tieneCredencial && !perfilGoogle
    && email === '' && password === '' && firstName === '' && lastName === ''
    && aceptaMayor === null && aceptaTerminos === null
    // P02-b · recargar por versión nueva se llevaría el aviso, que ya se consumió.
    && !avisoGoogle;
  useRecargaPorVersionNueva(
    recargaPorVersion,
    () => pantallaIntacta && !hayCodigoAlta() && !authActionActive.current,
  );
  // Una sola vez en pantalla: si la ranura de Google ya las muestra (Google
  // PRIMERO en «Crea tu cuenta»), el formulario de abajo no las repite; las
  // mismas dos casillas gobiernan los dos caminos.
  const casillasEnRanura = paqueteVigente && googlePuedeCrear;
  const ranuraGoogle = (
    <div className="social-provider-slot">
      {paqueteVigente && googlePuedeCrear && casillasLegales}
      {/* P02-b · con las casillas del alta a la vista y sin marcar, Google no responde hasta marcarlas: el aviso lo dice
          (respuesta de V, punto 8). */}
      {avisoGoogle && (
        <p className="note note-teal ingreso-aviso-salida-google" role="status">
          {googleInerte
            ? t('Parece que Google no terminó. Marca las casillas y toca «Continuar con Google» de nuevo.')
            : t('Parece que Google no terminó. Toca «Continuar con Google» de nuevo.')}
        </p>
      )}
      <div
        className={[googleInerte && 'social-google-gated', googleReleyendo && 'social-google-releyendo']
          .filter(Boolean).join(' ') || undefined}
        aria-disabled={googleInerte || googleReleyendo || undefined}
        {...(googleInerte || googleReleyendo ? ({ inert: '' } as Record<string, string>) : {})}
      >
        <div
          ref={setGoogleContainer}
          className="social-google-container"
          role="group"
          aria-label={t('Continuar con Google')}
        />
      </div>
      {/* AF-17 · con «Continuar con Google» el toque puede CREAR la cuenta: la
          aceptación del aviso se dice junto al botón y enlaza el mismo aviso
          cuya versión viaja. Sin versión vigente no hay modo un-toque. AF2: con
          el paquete 3.0.0 vigente, las casillas de arriba reemplazan la frase. */}
      {googleAuthority?.purpose === 'continue' && !paqueteVigente && (
        <p className="ingreso-legal ingreso-aviso-google">
          {t('Al continuar aceptas el')}{' '}
          <a href={PATH_PRIVACIDAD}>{t('Aviso de privacidad')}</a>
        </p>
      )}
      {/* RM-182 · 5b · el aviso para cambiar de cuenta en Safari se retiró por la
          decisión 97 de Mati: con Google en la misma pestaña, cambiar de cuenta
          funciona. El vigía 5a sigue, sólo como log. */}
      {googleLoadFailed && (
        <button
          type="button"
          className="login-toggle social-provider-retry"
          onClick={() => {
            setGoogleLoadFailed(false);
            setGoogleGeneration((value) => value + 1);
          }}
        >
          {t('Reintentar')}
        </button>
      )}
    </div>
  );

  return (
    <div className="ingreso">
      {/* §1 · la banda vive SÓLO en el riel mock. En el build real este nodo
          no se renderiza: no es un aviso escondido con CSS. */}
      {IS_MOCK && (
        <div className="ingreso-demo">
          {t('Demo · datos de ejemplo, no se cobra dinero real')}
        </div>
      )}

      <header className="ingreso-hero">
        <div className="ingreso-lockup">
          <svg
            className="ingreso-simbolo"
            viewBox="0 0 76 76"
            width="38"
            height="38"
            role="img"
            aria-label={t('Símbolo PayMe')}
          >
            <rect className="s-fondo" width="76" height="76" rx="21" />
            <path className="s-navy" d="M18.5 21 L27.5 21 L36.5 38 L27.5 55 L18.5 55 L27.5 38 Z" />
            <path className="s-blanco" d="M39.5 21 L48.5 21 L57.5 38 L48.5 55 L39.5 55 L48.5 38 Z" />
          </svg>
          <div className="ingreso-marca">
            Pay<span className="t">Me</span>
          </div>
        </div>
        {/* D673 · sin «paga» mientras los pagos estén apagados (lo declara el dueño en `money_rail`). */}
        <LemaDelIngreso rail={moneyRail} />
      </header>

      {/* El subtítulo de la vuelta puede ocupar varias líneas. La pantalla ya tiene desplazamiento. */}
      <div style={altaVuelta === 'completar' ? { flexShrink: 0 } : undefined} className="ingreso-burbuja">
        {/* D285 · el mismo formato que la tarjeta de título: «Entrar» en «Log in»; «Persona con +» en el alta. */}
        <FilaDeTitulo icono={!pasoVincular && altaVuelta === 'nada' && mode === 'login' ? 'entrar' : 'persona-mas'}>
          <div className="ingreso-burbuja-titulo">
            {pasoVincular
              ? t('Conecta tu cuenta con Google')
              : altaVuelta !== 'nada'
                ? t('Crea tu cuenta con Google')
              : mode === 'login'
                // Decisión 74 de Mati, literal: «que diga solo Log in». Va igual en
                // los dos idiomas y sin `t()`: una clave «Log in → Log in» la
                // marcaría como copy sin traducir la guarda de `idioma.spec.ts`.
                ? 'Log in'
                : pasoGoogle ? t('Crea tu cuenta con Google') : t('Crea tu cuenta')}
          </div>
          {/* Decisión 74: la burbuja de «Entrar» lleva SÓLO el título; el
              subtítulo se quitó y la burbuja se ajusta sola (altura automática). */}
          {altaVuelta === 'completar' && !pasoVincular && (
            <div className="ingreso-burbuja-sub" role="status">
              {t('Para terminar de crear tu cuenta, confirma lo siguiente y toca «Crear mi cuenta».')}
            </div>
          )}
          {altaVuelta === 'perfil' && !pasoVincular && (
            <div className="ingreso-burbuja-sub" role="status">
              {t('Google no nos dio tu nombre. Escríbelo y toca «Crear mi cuenta».')}
            </div>
          )}
          {pasoGoogle && altaVuelta === 'nada' && !pasoVincular && (
            <div className="ingreso-burbuja-sub" role="status">
              {tieneCredencial
                ? t('Revisa tus datos y toca «Crear mi cuenta».')
                : perfilActivo
                  ? t('Google no nos dio tu nombre. Escríbelo y toca «Continuar con Google» otra vez.')
                  : pasoGoogleRedirect
                    ? t('Toca «Continuar con Google» otra vez para crear tu cuenta.')
                    : t('Revisa tus datos y toca «Continuar con Google» otra vez para crear tu cuenta.')}
            </div>
          )}
          {pasoVincular && (
            <div className="ingreso-burbuja-sub" role="status">
              {t('Ya tienes una cuenta con este correo. Escribe tu contraseña para conectarla con Google.')}
            </div>
          )}
        </FilaDeTitulo>
      </div>

      <div className="ingreso-cuerpo">
        {/* AF-GOOGLE-ALTA-REDIRECT · la vuelta de «Crea tu cuenta» en la misma
            pestaña: mientras se canjea, o el paso para terminar el alta con el
            MISMO código (sin volver a Google). */}
        {altaVuelta === 'canjeando' && !pasoVincular ? (
          <div className="ingreso-tarjeta" role="status" aria-live="polite">
            {t('Un segundo…')}
          </div>
        ) : (altaVuelta === 'completar' || altaVuelta === 'perfil') && !pasoVincular ? (
          <form className="ingreso-tarjeta ingreso-alta-vuelta" onSubmit={onTerminarAlta} aria-busy={socialBusy}>
            {altaVuelta === 'perfil' && (
              <>
                <label className="ingreso-campo">
                  <span className="ingreso-etiqueta">{t('Nombre')}</span>
                  <input
                    className="input ingreso-input"
                    placeholder={t('Nombre')}
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    disabled={socialBusy}
                    required
                  />
                </label>
                <label className="ingreso-campo">
                  <span className="ingreso-etiqueta">{t('Apellido')}</span>
                  <input
                    className="input ingreso-input"
                    placeholder={t('Apellido')}
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    disabled={socialBusy}
                    required
                  />
                </label>
              </>
            )}
            {altaVuelta === 'completar' && errorLegal}
            {altaVuelta === 'completar' && casillasLegales}
            {altaVuelta === 'completar' && !paqueteVigente && legal.status === 'ready' && (
              <p className="ingreso-legal">
                {t('Al continuar aceptas el')}{' '}
                <a href={PATH_PRIVACIDAD}>{t('Aviso de privacidad')}</a>
              </p>
            )}
            {error && (
              <div id="login-error" className="ingreso-error" role="alert">
                {error}
              </div>
            )}
            <button
              type="submit"
              className="ingreso-entrar"
              disabled={socialBusy || (altaVuelta === 'perfil'
                ? firstName.trim().length === 0 || lastName.trim().length === 0
                : versionAvisoContinue === null || paqueteIncierto || !aceptacionLista)}
            >
              {socialBusy ? t('Un segundo…') : t('Crear mi cuenta')}
            </button>
            <div className="ingreso-pie">
              <button type="button" className="login-toggle" onClick={abandonarAlta} disabled={socialBusy}>
                {t('Volver')}
              </button>
            </div>
          </form>
        ) : pasoVincular ? (
          <form className="ingreso-tarjeta" onSubmit={onVincular}>
            <label className="ingreso-campo">
              <span className="ingreso-etiqueta">{t('Contraseña')}</span>
              <input
                className="input ingreso-input"
                type="password"
                placeholder={t('Tu contraseña')}
                aria-invalid={!!error}
                aria-describedby={error ? 'login-error' : undefined}
                autoComplete="current-password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                required
              />
            </label>
            <button className="ingreso-entrar" type="submit" disabled={busy || password.length < 8}>
              {busy ? t('Un segundo…') : t('Conectar con Google')}
            </button>
            {error && (
              <div id="login-error" className="ingreso-error" role="alert">
                {error}
              </div>
            )}
            <div className="ingreso-pie">
              <button type="button" className="login-toggle" onClick={salirDeVincular} disabled={busy}>
                {t('Volver')}
              </button>
            </div>
          </form>
        ) : (
        <form className={`ingreso-tarjeta${entradaDesdeMesa && googleEligible ? ' ingreso-desde-mesa' : ''}`} onSubmit={onSubmit}>
          {/* 🔴 AF-16 · addendum 1 · en «Crea tu cuenta», Google PRIMERO, antes
              de cualquier campo y sin depender de nada escrito. El formulario
              con contraseña queda debajo, como alternativa. */}
          {(capturaGoogle || entradaDesdeMesa) && googleEligible && (
            <section className="social-auth-options ingreso-alta-google" aria-busy={socialBusy}>
              {ranuraGoogle}
              <div className="social-auth-divider ingreso-alta-google-divisor" aria-hidden="true">
                <span>{mode === 'login' ? t('O entra con tu correo') : t('O regístrate con tu correo')}</span>
              </div>
            </section>
          )}
          {/* AF-HIGIENE-ALTA · punto 4: en el alta en redirect los datos los pone
              Google; pedirlos acá sería prometer que viajan. */}
          {mode === 'register' && !pasoGoogleRedirect && (
            <>
              <label className="ingreso-campo">
                <span className="ingreso-etiqueta">{t('Nombre')}</span>
                <input
                  className="input ingreso-input"
                  placeholder={t('Nombre')}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'login-error' : undefined}
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  disabled={busy || socialBusy}
                  required
                />
              </label>
              <label className="ingreso-campo">
                <span className="ingreso-etiqueta">{t('Apellido')}</span>
                <input
                  className="input ingreso-input"
                  placeholder={t('Apellido')}
                  aria-invalid={!!error}
                  aria-describedby={error ? 'login-error' : undefined}
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  disabled={busy || socialBusy}
                  required
                />
              </label>
            </>
          )}

          {/* §2 · la etiqueta va arriba y FIJA, y el `placeholder` deja de
              repetirla: pasa a ser la pista del artefacto. Los dos rótulos que
              el paquete define son éstos; «Nombre» y «Apellido» conservan el
              suyo porque el artefacto NO diseña el alta y no hay pista que
              copiar — inventarla sería escribir copy de una pantalla que
              todavía no se diseñó. */}
          {/* Con invitación el email lo pone la invitación: en el paso de Google
              no se pide, porque no viaja. */}
          {/* AF-17 · en el reintento de `profile_required` tampoco: el correo
              es el verificado de Google, `continue` no acepta otro. */}
          {/* D268 · S-01 · en el paso de Google, nunca: el correo de la cuenta es
              el verificado de Google, y no se escribe a mano. */}
          {!pasoGoogle && (
          <label className="ingreso-campo">
            <span className="ingreso-etiqueta">{t('Email')}</span>
            <input
              className="input ingreso-input"
              type="email"
              placeholder={t('tu@email.com')}
              aria-invalid={!!error}
              aria-describedby={error ? 'login-error' : undefined}
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setRecoveryAccepted(false);
              }}
              disabled={busy || socialBusy || recoveryBusy}
              required
            />
          </label>
          )}

          {!pasoGoogle && (
          <label className="ingreso-campo">
            <span className="ingreso-etiqueta">{t('Contraseña')}</span>
            <input
              className="input ingreso-input"
              type="password"
              placeholder={t('Tu contraseña')}
              aria-invalid={!!error}
              aria-describedby={error ? 'login-error' : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy || socialBusy || recoveryBusy}
              required
            />
          </label>
          )}

          {mode === 'register' && legal.status === 'loading' && (
            <div className="legal-notice-state" role="status">{t('Cargando…')}</div>
          )}
          {mode === 'register' && errorLegal}
          {mode === 'register' && legal.status === 'ready' && paquete.status === 'ready' && (
            <>
              {!casillasEnRanura && casillasLegales}
            </>
          )}
          {mode === 'register' && legal.status === 'ready' && paquete.status !== 'ready' && (
            <section className="legal-notice" aria-label="Aviso de privacidad">
              {idioma === 'en' && (
                <p className="legal-notice-language" lang="en">
                  This document is only available in Spanish for now.
                </p>
              )}
              <pre lang="es"><TextoLegal texto={legal.value.body} /></pre>
              <div className="legal-notice-meta" lang="es">
                Versión {legal.value.version} · {legal.value.effective_from.slice(0, 10)}
              </div>
            </section>
          )}

          {pasoGoogle && tieneCredencial && (
            <button
              className="ingreso-entrar"
              type="button"
              onClick={() => { void onCrearConGoogle(); }}
              disabled={busy || socialBusy || legal.status !== 'ready' || paqueteIncierto || !aceptacionLista
                || !socialActionEligible({
                  mode: 'register',
                  providerActionEnabled: true,
                  autoridad,
                  legalReady: true,
                  firstName,
                  lastName,
                  email,
                  correoVerificadoDelProveedor: true,
                  requiereInvitacion: false,
                })}
            >
              {busy ? t('Un segundo…') : t('Crear mi cuenta')}
            </button>
          )}
          {!pasoGoogle && (
          <button
            className="ingreso-entrar"
            type="submit"
            disabled={busy || socialBusy || recoveryBusy
              || (mode === 'register' && legal.status !== 'ready')
              || paqueteIncierto
              || (mode === 'register' && !aceptacionLista)}
          >
            {busy ? t('Un segundo…') : mode === 'login' ? t('Entrar') : t('Registrarme')}
          </button>
          )}

          {/* §5 · el mensaje va DEBAJO de «Entrar» y es obligatorio: el borde
              ámbar de los campos nunca viaja solo. */}
          {error && (
            <div id="login-error" className="ingreso-error" role="alert">
              {error}
            </div>
          )}
          {!error && facebookCallbackPhase === 'error' && (
            <div id="login-error" className="ingreso-error social-callback-error" role="alert">
              <div>{t('No pudimos completar el ingreso. Prueba de nuevo.')}</div>
              <button
                type="button"
                className="login-toggle"
                onClick={clearFacebookCallbackError}
              >
                {t('Continuar')}
              </button>
            </div>
          )}

          {mode === 'login' && social.recovery.enabled && (
            <div className="ingreso-olvido">
              <button
                type="button"
                className="ingreso-olvido-boton"
                onClick={() => { void onRecoveryRequest(); }}
                disabled={busy || socialBusy || recoveryBusy || email.trim().length === 0}
              >
                {recoveryBusy ? t('Un segundo…') : t('¿Olvidaste tu contraseña?')}
              </button>
              {recoveryAccepted && (
                <div className="recovery-request-success" role="status">
                  {t('Si existe una cuenta con ese correo, te enviaremos instrucciones.')}
                </div>
              )}
            </div>
          )}

          {(hayAlternativaSocial || faltanDatosParaGoogle) && (
            <>
              {/* En el paso de Google no hay acción principal de la que Google
                  sea la alternativa: el «O» no tiene a qué oponerse. */}
              {!pasoGoogle && hayAlternativaSocial && (
                <div className="social-auth-divider" aria-hidden="true">
                  <span>{t('O continúa con')}</span>
                </div>
              )}
              <section className="social-auth-options ingreso-social" aria-busy={socialBusy}>
                {/* 🔴 D-R16 · el aviso sigue vivo y su motivo CAMBIÓ con el
                    rediseño, así que se reescribe en vez de arrastrarse: antes
                    el botón de Google vivía ARRIBA del campo de correo y la
                    persona no tenía dónde mirar. Ahora el correo está justo
                    encima, pero el botón sigue desapareciendo mientras el campo
                    esté vacío, y un control que se esfuma sin decir por qué
                    sigue siendo un callejón sin salida. El aviso ocupa el lugar
                    del botón ausente. */}
                {faltanDatosParaGoogle && (
                  <p className="note note-orange note-datos-google" role="status">
                    {t('Escribe tu nombre y apellido aquí arriba para continuar con Google.')}
                  </p>
                )}
                {googleDebajoDelFormulario && ranuraGoogle}
                {facebookEligible && (
                  <button
                    type="button"
                    className="social-provider-button social-provider-facebook"
                    onClick={() => { void onFacebook(); }}
                    disabled={socialBusy}
                  >
                    <span>{socialBusy ? t('Un segundo…') : t('Continuar con Facebook')}</span>
                  </button>
                )}
              </section>
            </>
          )}
        </form>
        )}

        {/* §4 · fuera de la tarjeta. La disponibilidad del alta NO cambia: es
            la misma `signupAvailable` de siempre —invitación o
            `public_registration` del dueño—, así que con el alta cerrada este
            enlace no existe, igual que hoy. */}
        {!pasoVincular && (mode === 'register' || signupAvailable) && (
          <div className="ingreso-pie">
            {mode === 'login' ? `${t('¿Primera vez?')} ` : ''}
            <button
              type="button"
              className="login-toggle"
              onClick={() => {
                // El cambio manual descarta la elección que volvió de Google.
                // El paso automático a registro durante un reintento sí la conserva.
                const ctx = contextoAlta.current;
                if (ctx?.permisos) contextoAlta.current = { ...ctx, permisos: undefined };
                setMode(mode === 'login' ? 'register' : 'login');
                setError(null);
                setRecoveryAccepted(false);
                clearFacebookCallbackError();
              }}
            >
              {mode === 'login' ? t('Crea tu cuenta') : t('Ya tengo cuenta → entrar')}
            </button>
          </div>
        )}

        {/* 🔴 EL AVISO LEGAL NOMBRA UN SOLO DOCUMENTO. Hasta AF2 era porque los
            Términos no existían y un link a un documento inexistente es un
            callejón sin salida. Desde LEGAL-3.0.0 (AF2) existen —el dueño los
            sirve en `terminos_uso` y este front en `/terminos`—, pero sólo con
            el paquete vigente, y ahí se aceptan con las casillas, no con esta
            nota: el copy de la nota no cambia (orden AF-NOTA-ALTA, sin texto
            nuevo).
            AF-NOTA-ALTA · en «Crea tu cuenta» con el paquete 3.0.0 vigente las
            casillas ya dicen qué se acepta; «Al entrar aceptas el Aviso» sobra
            y contradice que la aceptación sea por casilla. Se deja de dibujar
            SÓLO ahí: en «entrar», y con el paquete apagado, queda como antes. */}
        {!(mode === 'register' && paqueteVigente) && (
          <p className="ingreso-legal">
            {t('Al entrar aceptas el')}{' '}
            <a href={PATH_PRIVACIDAD}>{t('Aviso de privacidad')}</a>.
          </p>
        )}

        {IS_MOCK && (
          <div className="ingreso-mock">
            {t('Modo demo: entra con cualquier email y contraseña.')}
          </div>
        )}
      </div>
    </div>
  );
}
