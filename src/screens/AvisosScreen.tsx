import { ManijaDeLaHoja } from '../components/ManijaDeLaHoja';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useIdioma } from '../i18n/idioma';
import { api } from '../api';
import type { AppNotification } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { primerNombre } from '../utils/identity';
import { AppBottomBar } from '../components/AppBottomBar';
import { AppHeaderBack } from '../components/AppHeader';
import { Icon, type IconName } from '../components/Icon';
import { useHojaModal } from '../components/useHojaModal';
import { useToast } from '../components/ui';
import { FotoDeQuienInvita } from '../components/FotoDeQuienInvita';
import {
  PREFIJO_INVITADOR,
  PREFIJO_INVITADOR_DE_INVITACION,
  claveInvitador,
  claveInvitadorDeInvitacion,
  fotosEnMemoria,
} from '../api/fotosEnMemoria';
import { loadSession } from '../api/storage';
import {
  idDelTituloDeAviso,
  idsConFotoDelInvitador,
  pideFotoDelInvitador,
  sinLaNotificacion,
} from '../api/borrarNotificaciones';
import { extractApiError } from '../api/errors';
import {
  copyAdmision,
  invitacionesMostrables,
  idsConFotoDeInvitacion,
  metaInvitacion,
  type InvitacionMostrable,
} from './invitacionAdmision';
import { useAceptarInvitacion } from './InvitacionEnInicio';
import { goBack, navigate } from '../router';
import { relTime } from '../utils/format';
import {
  claveDeDestino,
  destinoDeMesa,
  iconoDeCategoriaRestaurante,
  mesaDelAviso,
  type DestinoDeAviso,
} from '../utils/labels';
import { errorDeViaje, useViajesHabilitado, type InvitacionAViaje } from '../api/viajes';
import {
  destinoDeAvisoDeViaje,
  esAvisoDeViaje,
  estadoDeInvitacionAViaje,
  hayInvitacionAViaje,
  invitacionesPorViaje,
  lineaDeInvitacionAViaje,
  llevaRevisar,
  negritaDeInvitacionAViaje,
  viajeDelAviso,
  type EstadoInvitacionAViaje,
  type RespuestaAViaje,
} from './viajes/avisosDeViaje';
import { ResponderInvitacionAViaje, RevisarPagoDeViaje } from './viajes/avisosDeViajeVista';
import { useShortfallDetailCapability } from '../api/privateFeatures';
import { readShortfallNotificationDisclosure } from '../api/shortfallDetail';
import { ShortfallDisclosure } from '../components/ShortfallDisclosure';
import { inerteSi, olvidarLoDeAvisos, olvidarLoDeViajes, ultimoVisto, useEsperaVisible } from '../api/ultimoVisto';
import { FilaDeTitulo } from '../components/TarjetaDeTitulo';
import { AVISO_ES_TU_HORA, PARAM_TARJETA_CERCA } from '../api/agente';

/**
 * Avisos: invitaciones in-app pendientes (GET /invitations + accept) arriba,
 * y el inbox de notificaciones (GET /notifications) abajo.
 *
 * SPEC_APP.md §1.8, aplicado. Lo que cambia respecto de lo construido y por qué:
 *
 *  - **Cabecera de dos filas con Volver.** Logo + nombre completo + campana en la
 *    primera fila y la navegación explícita en la segunda. La campana queda
 *    presente pero no es interactiva dentro de su propio destino (`bellHere`).
 *  - **"Marcar leídos" baja del encabezado**: es una acción sobre la lista, no
 *    parte de la identidad de la pantalla. E174-1 · decisión 174 de Mati
 *    («tiene que estar arriba de todo, no abajo»): es la PRIMERA fila del
 *    contenido, antes de las invitaciones; hasta 0.210.4 iba al final de la
 *    lista. E174-2 suma ahí «Borrar todas», con confirmación.
 *  - **E174-2 · cada notificación se borra con su ícono de papelera**, sin
 *    confirmación: es una fila. «Borrar todas» sí confirma, en una hoja.
 *  - **E174-3 · la foto de quien invita** en `invitation_received`, sólo con
 *    `payload.has_inviter_avatar === true`. Mientras carga, o con 404, las
 *    iniciales. Vive en el caché en memoria de la sesión (decisión 175).
 *  - **Tarjeta de título `Notificaciones`**, separada de la sección homónima
 *    que agrupa el inbox debajo de las invitaciones.
 *  - **La tarjeta de invitación deja de ser `card` blanca**: fondo `--teal-l` y
 *    borde `--action-2`, que es lo que la separa del resto de la lista. El
 *    texto va en **dos líneas** —"{Nombre} te invitó a" / "{Restaurante}"— y
 *    nunca en una sola línea larga, que era lo que se partía feo con nombres
 *    reales.
 *  - **El botón dice "Sumarme"**, el mismo verbo que "Sumate a la mesa" de la
 *    entrada por link (§1.2). Sigue en `--action` navy: el naranja se evaluó
 *    como quinta excepción y se rechazó, porque esta pantalla muestra la barra
 *    con su propio círculo naranja.
 *  - **No leído = punto `--action` navy de 8px a la izquierda Y peso 700.** Dos
 *    señales, no una. El punto era `--action-2` teal; el spec dice navy.
 *  - **El leído ya no se atenúa con `opacity` sobre la fila entera.** Bajar la
 *    opacidad del contenedor arrastra el texto por debajo del mínimo de
 *    contraste. La diferencia la marcan el peso y el punto.
 *  - **Vacío real sin borde**, con la copy del spec.
 *  - Barra de cinco posiciones **sin ítem activo**: ninguna de las cinco
 *    representa "estoy en Avisos".
 *
 * **El ícono de la invitación es el de la categoría del restaurante (G-31,
 * cerrado por el dueño v2.93.0 con `restaurant_category`).** Hasta 2.92.0
 * `GET /invitations` proyectaba sólo `r.name AS restaurant_name`, y la tarjeta
 * usaba `store` —un local—, que no afirma ninguna cocina. Sigue siendo el
 * ícono cuando el campo falta o no es del enum. Antes de eso había un `sushi`
 * hardcodeado: decir que el restaurante es japonés sin saberlo.
 */

/**
 * AF-18 · G-31 · el ícono de la tarjeta de invitación, calculado UNA vez: el
 * mismo valor dibuja el `Icon` y queda en `data-icono`. Si se calcularan por
 * separado, el e2e podría afirmar el atributo mientras se dibuja otro ícono.
 * `display: contents`: el span no dibuja caja, así que el layout de
 * `.inv-head` es el mismo de antes.
 */
function IconoDeInvitacion({ categoria }: { readonly categoria: string | null }) {
  const icono = iconoDeCategoriaRestaurante(categoria);
  return (
    <span data-icono={icono} style={{ display: 'contents' }}>
      <Icon name={icono} size={26} />
    </span>
  );
}

const NOTIF_ICON: Record<string, IconName> = {
  invitation_received: 'dining',
  // OLA 3C: aviso nuevo del backend v2.29 (la plantilla existía y ninguna ruta
  // la usaba). Sin ícono propio caía en la campana genérica.
  friend_request_received: 'users',
  friend_added: 'users',
  transfer_received: 'arrow-down-left',
  transfer_sent: 'arrow-up-right',
  topup_succeeded: 'check-circle',
  topup_pending: 'store',
  mesa_shortfall_charged: 'lock',
  mesa_garantia_impagos: 'warning',
  payment_failed: 'x-circle',
  // AF-34 · v2.112.0 · la mesa sin garantía se cerró (por tiempo, por selección
  // completa o por el organizador). Sin ícono propio caía en la campana.
  mesa_expired: 'clock',
  // D219 · v2.166.0 · unirse con el código: alguien pide unirse a tu mesa, y
  // te aceptaron en la que pediste.
  join_request_received: 'users',
  join_request_accepted: 'check-circle',
  // AF-VIAJES · D242 · v2.171.0 · los siete avisos de un viaje.
  viaje_invitation_received: 'users',
  viaje_invitation_rejected: 'x-circle',
  viaje_member_removed: 'x-circle',
  viaje_ticket_added: 'receipt',
  // D256 · v2.175.0 · se eliminó un ticket o un gasto del viaje. No la papelera: ésa es «borrar el aviso», en la misma fila.
  viaje_ticket_removed: 'receipt',
  // D278-3 · v2.182.0 · alguien corrigió un ticket o un gasto del viaje.
  viaje_ticket_corregido: 'receipt',
  viaje_closed: 'archive',
  viaje_transfer_marked: 'cash',
  viaje_transfer_not_received: 'warning',
  viaje_finished: 'check-circle',
  // D554 · v2.208.0 · «Es tu hora»: lleva a la tarjeta «Lo de siempre, cerca» de Inicio.
  [AVISO_ES_TU_HORA]: 'pin',
};

/** La fila principal de un aviso: un botón cuando permite actuar, incluso si sólo marca la lectura. */
function AvisoPrincipal({
  onOpen,
  disabled = false,
  children,
}: {
  onOpen?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  if (!onOpen) return <div className="aviso-row-main">{children}</div>;
  return (
    <button type="button" className="aviso-row-main aviso-row-link" onClick={onOpen} disabled={disabled}>
      {children}
    </button>
  );
}

/**
 * E174-2 · la confirmación de «Borrar todas». Misma hoja que «¿Cerrar la
 * mesa?»: dice qué pasa antes de pasar, y el botón se apaga mientras viaja.
 * Escape o tocar afuera vuelven sin borrar.
 */
function HojaBorrarTodas({
  onConfirmar,
  onVolver,
  borrando,
  hayInvitaciones,
}: {
  onConfirmar: () => void;
  onVolver: () => void;
  borrando: boolean;
  hayInvitaciones: boolean;
}) {
  const { t } = useIdioma();
  const hoja = useRef<HTMLDivElement | null>(null);
  const volver = useRef<HTMLButtonElement | null>(null);
  // D202 · H-04: el foco entra en «Volver», Tab no sale de la hoja y el fondo queda inerte.
  useHojaModal(hoja, volver, onVolver);
  return createPortal(
    <div className="sheet-overlay" onClick={onVolver}>
      <div
        ref={hoja}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t('¿Borrar todas las notificaciones?')}
        onClick={(e) => e.stopPropagation()}
      >
        <ManijaDeLaHoja />
        <div className="sheet-head">
          <span className="sheet-title">{t('¿Borrar todas las notificaciones?')}</span>
          <button type="button" className="sheet-close" aria-label={t('Cerrar')} onClick={onVolver}>✕</button>
        </div>
        <ul className="cerrar-mesa-lista">
          <li>{t('Se borran todas, también las que ya leíste.')}</li>
          <li>{t('No se pueden recuperar.')}</li>
          {hayInvitaciones && <li>{t('Las invitaciones de arriba no se borran.')}</li>}
        </ul>
        <div className="cerrar-mesa-acciones">
          <button ref={volver} type="button" className="btn btn-ghost" onClick={onVolver}>{t('Volver')}</button>
          <button type="button" className="btn btn-navy" onClick={onConfirmar} disabled={borrando}>
            {borrando ? t('Borrando…') : t('Sí, borrar todas')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Una carrera 404 no es éxito. Sólo autoriza continuar si un GET propio
 * posterior confirma que ESA fila ya está leída y conserva el mismo destino.
 *
 * AF-VIAJES · `destinationOf` dice cómo se calcula el destino de la fila
 * refrescada; por defecto, la mesa, como siempre. La pantalla pasa la clave
 * `página/parámetro` (`claveDeDestino`), que cubre mesas y viajes.
 */
export function reconciledReadDestination(
  notifications: readonly AppNotification[],
  notificationId: string,
  expectedDestination: string,
  destinationOf: (notification: AppNotification) => string | null = mesaDelAviso,
): string | null {
  const current = notifications.find((notification) => notification.id === notificationId);
  return current?.read_at && destinationOf(current) === expectedDestination
    ? expectedDestination
    : null;
}

export function AvisosScreen() {
  const { t, idioma } = useIdioma();
  const toast = useToast();
  const { session } = useAuth();
  const shortfallCapability = useShortfallDetailCapability();
  // D1055 · la segunda visita se dibuja con la lista de la última vez, mientras se pide de nuevo por detrás.
  const [guardada] = useState(() => ultimoVisto.leer<AppNotification[]>('avisos.lista'));
  const [notifs, setNotifs] = useState<AppNotification[] | null>(() => guardada ?? null);
  /**
   * D1055 · «nunca para botones que hacen algo»: mientras lo que se ve es de la memoria y la respuesta no llegó
   * (100–200 ms), la lista, las acciones de arriba y las invitaciones quedan inertes.
   */
  const [deMemoria, setDeMemoria] = useState(() => guardada !== undefined);
  /** D1055 · D.4 · «Cargando avisos…» es una línea neutra, y sólo si la primera carga pasa de 300 ms. */
  const esperaVisible = useEsperaVisible(notifs === null);
  // C-01: la lista se guarda YA DECODIFICADA. El tipo del contrato promete
  // campos que la red puede no traer, y confiar en esa promesa era lo que
  // dejaba entrar a mesas muertas (y reventaba la pantalla con una fila mala).
  const [invitations, setInvitations] = useState<InvitacionMostrable[]>([]);
  const [openingNotificationId, setOpeningNotificationId] = useState<string | null>(null);
  const [borrandoId, setBorrandoId] = useState<string | null>(null);
  const [confirmarBorrarTodas, setConfirmarBorrarTodas] = useState(false);
  const [borrandoTodas, setBorrandoTodas] = useState(false);
  const botonBorrarTodas = useRef<HTMLButtonElement | null>(null);
  // AF-VIAJES · 1f · las invitaciones a viajes pendientes, por viaje: se piden
  // UNA vez y sólo si la bandeja trae alguna y Viajes está encendido. `null`
  // mientras no se sabe (sin pedir, cargando o error): sin botones ni destino.
  const viajesHabilitado = useViajesHabilitado();
  const [invitacionesAViajes, setInvitacionesAViajes] = useState<ReadonlyMap<string, InvitacionAViaje> | null>(null);
  const [respuestasAViajes, setRespuestasAViajes] = useState<ReadonlyMap<string, RespuestaAViaje>>(() => new Map());
  const [respondiendoViaje, setRespondiendoViaje] = useState<string | null>(null);
  const pidioInvitacionesAViajes = useRef(false);
  const hayInvitacionesAViajes = hayInvitacionAViaje(notifs);

  /**
   * E174-3 · al traer la lista, salen de memoria las fotos de invitadores de
   * notificaciones que ya no están o que no traen la pista.
   */
  function podarFotosDeInvitadores(lista: readonly AppNotification[]) {
    const actual = loadSession();
    if (!actual) return;
    fotosEnMemoria.podar(actual, PREFIJO_INVITADOR, idsConFotoDelInvitador(lista));
  }

  const [cargaInvitaciones, setCargaInvitaciones] = useState<'pendiente' | 'lista' | 'fallo'>('pendiente');
  const [falloLista, setFalloLista] = useState(false);
  const cargaLista = useRef(0);
  // Un borrado invalida las lecturas anteriores de avisos, pero la carga
  // de invitaciones del mismo turno todavía puede llegar.
  const revisionBorrado = useRef(0);

  function load() {
    const carga = ++cargaLista.current;
    const revision = revisionBorrado.current;
    setFalloLista(false);
    // Una lista vacía anterior no confirma que esta carga ya llegó.
    setNotifs(actual => actual?.length ? actual : null);
    setCargaInvitaciones('pendiente');
    // T-01 · la cuenta se toma AL PEDIR.
    const turno = ultimoVisto.turno();
    api.getNotifications()
      .then((r) => {
        if (carga !== cargaLista.current || revision !== revisionBorrado.current) return;
        const g = ultimoVisto.guardar(turno, 'avisos.lista', r.notifications);
        // `null`: ya no es de quien lo pidió (otra cuenta, o la memoria se vació): ni se muestra ni poda las fotos de la
        // de ahora. C334D · e14:H1 · lo de antes se saca, la lista deja de estar inerte y se pide con el turno de ahora.
        if (!g) {
          setNotifs(null);
          setInvitations([]);
          setDeMemoria(false);
          if (ultimoVisto.hayCuenta()) load();
          return;
        }
        podarFotosDeInvitadores(g.valor);
        setNotifs(g.valor);
        setDeMemoria(false);
      })
      .catch(() => {
        if (!ultimoVisto.esDeAhora(turno)) return;
        if (carga !== cargaLista.current || revision !== revisionBorrado.current) return;
        // D1055: olvidar para la próxima visita. Una copia visible sigue inerte hasta revalidarla.
        ultimoVisto.olvidar('avisos.lista');
        setFalloLista(true);
      });
    api
      .getPendingInvitations()
      .then((r) => {
        if (!ultimoVisto.esDeAhora(turno)) return;
        if (carga !== cargaLista.current) return;
        const mostrables = invitacionesMostrables(r.invitations);
        // E174-3B · salen de memoria las fotos de invitaciones que ya no están
        // o que no traen la pista.
        const actual = loadSession();
        if (actual) fotosEnMemoria.podar(actual, PREFIJO_INVITADOR_DE_INVITACION, idsConFotoDeInvitacion(mostrables));
        setInvitations(mostrables);
        setCargaInvitaciones('lista');
      })
      .catch(() => {
        if (carga === cargaLista.current && ultimoVisto.esDeAhora(turno)) setCargaInvitaciones('fallo');
      });
  }
  useEffect(load, []);

  function cargarInvitacionesAViajes() {
    api.getInvitacionesAViajes()
      .then((lista) => setInvitacionesAViajes(invitacionesPorViaje(lista)))
      .catch(() => undefined);
  }

  useEffect(() => {
    if (!viajesHabilitado || !hayInvitacionesAViajes || pidioInvitacionesAViajes.current) return;
    pidioInvitacionesAViajes.current = true;
    cargarInvitacionesAViajes();
  }, [viajesHabilitado, hayInvitacionesAViajes]);

  // AF-INVITACION-INICIO · decisión 109 · aceptar es la MISMA función que usa la
  // burbuja de Inicio (`aceptarInvitacion`): acepta, avisa y entra a la mesa; sin
  // código recarga; un error avisa (el 410 con su copy) y recarga.
  const { ocupada: busyId, aceptar: accept } = useAceptarInvitacion(load);

  /** D1055 · aceptar una invitación también cambia la bandeja: la próxima visita la pide de cero. */
  function aceptarInvitacion(inv: InvitacionMostrable) {
    olvidarLoDeAvisos();
    return accept(inv);
  }

  async function markAll() {
    try {
      await api.markAllNotificationsRead();
      olvidarLoDeAvisos();
      load();
    } catch {
      toast(t('No se pudo marcar como leído'), { sobreLaBarra: true });
    }
  }

  /**
   * E174-2 · borrar una, sin confirmación. Un 404 dice que ya no estaba (otra
   * sesión la borró): se recarga la lista en vez de avisar un error.
   */
  async function borrarUna(notification: AppNotification) {
    if (borrandoId !== null || borrandoTodas) return;
    setBorrandoId(notification.id);
    try {
      await api.deleteNotification(notification.id);
      revisionBorrado.current++;
      // D1055 · criterio 6 · lo de la memoria ya no es cierto: la próxima visita pide de cero.
      olvidarLoDeAvisos();
      setNotifs((current) => (current ? sinLaNotificacion(current, notification.id) : current));
      const actual = loadSession();
      if (actual) fotosEnMemoria.retirar(actual, claveInvitador(notification.id));
    } catch (err) {
      if (extractApiError(err).status === 404) {
        revisionBorrado.current++;
        olvidarLoDeAvisos();
        setNotifs(actual => actual ? sinLaNotificacion(actual, notification.id) : actual);
        load();
      } else toast(t('No se pudo borrar la notificación'), { sobreLaBarra: true });
    } finally {
      setBorrandoId(null);
    }
  }

  /** E174-2 · «Borrar todas», ya confirmado en la hoja. */
  async function borrarTodas() {
    if (borrandoTodas) return;
    setBorrandoTodas(true);
    try {
      await api.deleteAllNotifications();
      revisionBorrado.current++;
      olvidarLoDeAvisos();
      setConfirmarBorrarTodas(false);
      setNotifs([]);
      podarFotosDeInvitadores([]);
      load();
    } catch {
      toast(t('No se pudieron borrar las notificaciones'), { sobreLaBarra: true });
    } finally {
      setBorrandoTodas(false);
    }
  }

  /**
   * AF-VIAJES · 1f · aceptar o rechazar una invitación a un viaje desde su
   * aviso. Bien ⇒ la fila dice «Aceptaste» / «Rechazaste» (y, aceptada, lleva
   * al viaje). Un 404 dice que el viaje ya no está; un 409, que ya no estaba
   * pendiente: en los dos casos se vuelve a pedir la lista, para que la fila
   * no ofrezca lo que ya no se puede.
   */
  async function responderInvitacionAViaje(viajeId: string, respuesta: RespuestaAViaje) {
    if (respondiendoViaje !== null) return;
    setRespondiendoViaje(viajeId);
    try {
      if (respuesta === 'aceptada') {
        await api.aceptarViaje(viajeId);
        // D265 · un viaje abierto más: Inicio no muestra lo guardado sin él.
        olvidarLoDeViajes();
      } else await api.rechazarViaje(viajeId);
      olvidarLoDeAvisos();
      setRespuestasAViajes((actual) => new Map(actual).set(viajeId, respuesta));
    } catch (err) {
      const { tipo } = errorDeViaje(err);
      if (tipo === 'no_disponible') toast(t('Este viaje ya no está disponible.'), { sobreLaBarra: true });
      else toast(t('No pudimos guardarlo. Prueba de nuevo.'), { sobreLaBarra: true });
      if (tipo === 'no_disponible' || tipo === 'no_abierto') cargarInvitacionesAViajes();
    } finally {
      setRespondiendoViaje(null);
    }
  }

  function estadoDeInvitacion(n: AppNotification): EstadoInvitacionAViaje {
    return estadoDeInvitacionAViaje(viajeDelAviso(n), invitacionesAViajes, respuestasAViajes);
  }

  /**
   * Adónde lleva tocar un aviso. Los de un viaje van primero y por su cuenta
   * (`avisosDeViaje.ts`); para cualquier otro tipo, la mesa de siempre.
   */
  function destinoDelAviso(n: AppNotification): DestinoDeAviso | null {
    if (esAvisoDeViaje(n.type)) return destinoDeAvisoDeViaje(n, viajesHabilitado, estadoDeInvitacion(n));
    // D554 · sin ubicación ni mesa: Inicio con la tarjeta a la vista. Si la tarjeta no aparece (permiso revocado,
    // función apagada), Inicio se ve como siempre.
    if (n.type === AVISO_ES_TU_HORA) return { page: 'home', param: PARAM_TARJETA_CERCA };
    return destinoDeMesa(n);
  }

  async function openNotification(notification: AppNotification, destino: DestinoDeAviso | null) {
    if (notification.read_at) {
      if (destino) navigate(destino.page, destino.param);
      return;
    }
    if (openingNotificationId !== null) return;
    const revision = revisionBorrado.current;
    setOpeningNotificationId(notification.id);
    try {
      // El punto y el peso cambian sólo después del 2xx del dueño. El 404
      // (ajena, ausente o ya leída en una carrera) conserva la pantalla y
      // muestra el error; nunca se sustituye por read-all.
      await api.markNotificationRead(notification.id);
      olvidarLoDeAvisos();
      const readAt = new Date().toISOString();
      setNotifs((current) => current?.map((item) => (
        item.id === notification.id ? { ...item, read_at: readAt } : item
      )) ?? current);
      if (destino) navigate(destino.page, destino.param);
    } catch (err) {
      const { status } = extractApiError(err);
      if (status === 404) {
        try {
          const refreshed = await api.getNotifications();
          if (revision !== revisionBorrado.current) return;
          olvidarLoDeAvisos();
          setNotifs(refreshed.notifications);
          if (!destino && refreshed.notifications.some(fila => fila.id === notification.id && fila.read_at)) return;
          const reconciled = reconciledReadDestination(
            refreshed.notifications,
            notification.id,
            claveDeDestino(destino) ?? '',
            (fila) => claveDeDestino(destinoDelAviso(fila)),
          );
          if (destino && reconciled !== null) {
            navigate(destino.page, destino.param);
            return;
          }
        } catch {
          // El error visible de abajo cubre también una reconciliación fallida.
        }
      }
      toast(t('No se pudo marcar como leído'), { sobreLaBarra: true });
    } finally {
      setOpeningNotificationId(null);
    }
  }

  const hasUnread = notifs?.some((n) => !n.read_at) ?? false;
  const cuantasSinLeer = notifs?.reduce((cuenta, n) => cuenta + (n.read_at ? 0 : 1), 0) ?? 0;
  const falloCarga = falloLista || (cargaInvitaciones === 'fallo' && notifs?.length === 0);
  const hayNotificaciones = (notifs?.length ?? 0) > 0;

  return (
    <div className="screen has-appbar">
      <AppHeaderBack nombreDePila={primerNombre(session) ?? undefined} onBack={() => goBack('home')} bellHere />
      {/* D285-2 · Mati: «La campana pasa a «Avisos»»; las preferencias (Configuración › Notificaciones) siguen igual. */}
      <div className="title-card avisos-title-card">
        <FilaDeTitulo icono="campana">
          <h1 className="title-card-title">{t('Avisos')}</h1>
        </FilaDeTitulo>
      </div>
      <div className="scroll flow-scroll avisos-scroll">
        {/* D178 · la fila de acciones, arriba de todo (D174): a la izquierda cuántas
            faltan leer, que le da ancla a la fila; a la derecha «Marcar leídos»
            como acción principal (teal) y «Borrar todas» como secundaria (gris).
            Sin naranja: la barra de abajo ya tiene el suyo. */}
        {(hasUnread || hayNotificaciones) && (
          <div className="avisos-actions" ref={inerteSi(deMemoria)}>
            <span className="avisos-resumen">
              {hasUnread ? t('{0} sin leer', cuantasSinLeer) : t('Todo leído')}
            </span>
            <span className="avisos-acciones-botones">
              {hasUnread && (
                <button type="button" className="avisos-accion avisos-accion--principal" onClick={markAll}>
                  <Icon name="check" size={16} />
                  {t('Marcar leídos')}
                </button>
              )}
              {hayNotificaciones && (
                <button
                  ref={botonBorrarTodas}
                  type="button"
                  className="avisos-accion avisos-accion--secundaria"
                  onClick={() => setConfirmarBorrarTodas(true)}
                  disabled={borrandoTodas}
                >
                  {t('Borrar todas')}
                </button>
              )}
            </span>
          </div>
        )}
        {invitations.length > 0 && (
          <>
            <h2 className="sectlabel">{t('Te invitaron')}</h2>
            {invitations.map((inv) => (
              /**
               * v2.45.0 · el listado MARCA, no filtra: `mesa_joinable` lo
               * computa el emisor con el mismo predicado que gatea el accept.
               * La tarjeta de mesa muerta se muestra APAGADA en vez de
               * desaparecer (una invitación que se esfuma parece bug) y en
               * vez de invitar a un camino muerto.
               *
               * C-01 · el estado lo decide el decoder, no una comparación
               * suelta: **sólo `admite` deja el botón**. Ausente, null,
               * string o forma rara caen en `desconocida`, que apaga la
               * tarjeta igual pero con copy distinta — no sabemos que cerró.
               */
              <div
                key={inv.id}
                className={`inv-card${inv.admision !== 'admite' ? ' inv-card--cerrada' : ''}`}
                ref={inerteSi(deMemoria && !falloLista)}
              >
                <div className="inv-head">
                  {/* G-31 · CERRADO por el dueño v2.93.0: el ícono sale de
                      `restaurant_category`. Sin el campo, o con un valor que no
                      es del enum, queda `store` —un local—, que no afirma
                      ninguna cocina; nunca se infiere del nombre. `store` y no
                      `dining`: a 26px los dos círculos de `dining` se leen como
                      una diana. El ícono de la fila de notificación sigue
                      siendo `dining` porque ahí habla del EVENTO. */}
                  {/* E174-3B · con la pista del dueño, la foto de quien invita
                      (iniciales mientras carga o con 404) en el lugar del
                      ícono del restaurante. Sin la pista, el ícono de siempre. */}
                  {inv.fotoDelInvitador ? (
                    <FotoDeQuienInvita
                      clave={claveInvitadorDeInvitacion(inv.id)}
                            revision={inv}
                      pedir={async (s) => (await api.getInvitationInviterAvatar(inv.id, s)).blob}
                      nombre={inv.invitadorCompleto ?? inv.invitador ?? ''}
                      size={40}
                    />
                  ) : <IconoDeInvitacion categoria={inv.categoria} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {/* DOS líneas, nunca una sola larga: con nombres reales,
                        "Sofía te invitó a Hanzo Sushi" se parte donde cae.
                        C-01: cada dato puede faltar sin llevarse la fila —
                        una invitación a medias se muestra genérica, no se
                        pinta "undefined te invitó a undefined". */}
                    <div className="inv-l1">
                      {inv.invitador ? t('{0} te invitó a', inv.invitador) : t('Te invitaron a una mesa')}
                    </div>
                    {inv.restaurante && (
                      <div className="inv-l2">
                        {inv.restaurante}
                        {inv.mesaCode && <span className="inv-mesa-code"> / {inv.mesaCode}</span>}
                      </div>
                    )}
                    {metaInvitacion(inv, (iso) => relTime(iso, undefined, t), t) && (
                      <div className="inv-meta">{metaInvitacion(inv, (iso) => relTime(iso, undefined, t), t)}</div>
                    )}
                  </div>
                </div>
                {/* Navy y no naranja: el naranja se evaluó como quinta excepción
                    de la lista cerrada y se RECHAZÓ, porque esta pantalla
                    muestra la barra con su círculo naranja y serían dos
                    naranjas compitiendo. Navy da 16.36:1.
                    A la derecha y del ancho de su texto, como el esquema del
                    spec: a ancho completo pesaba más que el nombre del
                    restaurante, que es el dato que la persona vino a leer. */}
                <div className="inv-cta">
                  {inv.admision !== 'admite' ? (
                    /* Sin botón: no se ofrece entrar a donde ya no se puede —
                       ni a donde no sabemos si se puede. La copy distingue
                       las dos cosas (`copyAdmision`): "ya cerró" sólo cuando
                       el emisor lo dijo; si el dato no vino, lo honesto es
                       decir que no pudimos verificar. */
                    <span className="inv-cerrada-copy">{copyAdmision(inv.admision)}</span>
                  ) : (
                    <button
                      className="btn btn-navy btn-fit"
                      onClick={() => aceptarInvitacion(inv)}
                      disabled={busyId === inv.id}
                    >
                      {busyId === inv.id ? t('Sumándote…') : t('Sumarme')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </>
        )}

        {/* D1055 · D.4 · una línea neutra (no promete una forma), sólo si la primera carga pasa de 300 ms. */}
        {falloCarga && (
          <div className="state-error" role="alert">
            <div className="state-error-title">{t('No pudimos cargar tus avisos.')}</div>
            <button type="button" className="btn btn-ghost" onClick={load}>{t('Reintentar')}</button>
          </div>
        )}
        {!falloCarga && esperaVisible && (
          <div className="sk-neutro" aria-busy="true" aria-label={t('Cargando avisos…')}><span className="sk-line w55" /></div>
        )}
        {!falloLista && cargaInvitaciones === 'lista' && notifs?.length === 0 && invitations.length === 0 && (
          <div className="aviso-empty">
            <span className="aviso-empty-icono"><Icon name="bell" size={28} /></span>
            <div className="aviso-empty-titulo">{t('No tienes avisos.')}</div>
          </div>
        )}
        {/* D178 · con invitaciones arriba, los avisos llevan su rótulo: son otra cosa. D293 · Mati: «Otros avisos», para
            no repetir el título «Avisos» de la pantalla. */}
        {invitations.length > 0 && hayNotificaciones && <h2 className="sectlabel">{t('Otros avisos')}</h2>}
        {/* D178 · una sola tarjeta con separadores, no una tarjeta por aviso. */}
        {hayNotificaciones && (
        <div className="avisos-lista" ref={inerteSi(deMemoria)} aria-busy={(deMemoria && !falloLista) || undefined}>
          {notifs?.map((n) => {
            const sinLeer = !n.read_at;
            const destino = destinoDelAviso(n);
            // AF-VIAJES · sólo con Viajes encendido una fila de viaje agrega algo; si no, es una fila quieta más.
            const deViaje = viajesHabilitado && esAvisoDeViaje(n.type);
            const viajeId = deViaje ? viajeDelAviso(n) : null;
            const invitacionAViaje = deViaje && n.type === 'viaje_invitation_received' ? estadoDeInvitacion(n) : null;
            const lineaDeViaje = invitacionAViaje && lineaDeInvitacionAViaje(invitacionAViaje, n.created_at, idioma, t);
            const negritaDeViaje = invitacionAViaje && negritaDeInvitacionAViaje(n.body, invitacionAViaje, t);
            const shortfallDisclosure = readShortfallNotificationDisclosure(n);
            const inviterName = n.type === 'invitation_received' && typeof n.payload?.inviter_name === 'string'
              ? n.payload.inviter_name.trim()
              : '';
            const invitationSuffix = inviterName && n.body.startsWith(`${inviterName} `)
              ? n.body.slice(inviterName.length)
              : null;
            const tituloId = idDelTituloDeAviso(n.id);
            return (
              <div
                key={n.id}
                className={`aviso-row${sinLeer ? ' aviso-row--sin-leer' : ''}${n.type === 'mesa_shortfall_charged' || n.type === 'mesa_garantia_impagos' ? ' aviso-row--guarantee' : ''}`}
              >
                <div className="aviso-row-top">
                  {/* AF-34 · `mesa_expired` con código: tocarlo lleva a esa mesa, que
                      muestra su cierre. Sin código, la fila queda quieta. El texto
                      es el `body` del dueño tal cual, como el resto de los avisos. */}
                  <AvisoPrincipal
                    onOpen={destino || (sinLeer && n.type === 'viaje_member_removed')
                      ? () => openNotification(n, destino) : undefined}
                    disabled={openingNotificationId !== null}
                  >
                    {/* D178 · el ícono (o la foto de quien invita) en un círculo de
                        40 px, con el punto de no leído encima. */}
                    <span className="aviso-icono">
                      {pideFotoDelInvitador(n) && inviterName
                        ? (
                          <FotoDeQuienInvita
                            clave={claveInvitador(n.id)}
                            revision={n}
                            pedir={async (s) => (await api.getInviterAvatar(n.id, s)).blob}
                            nombre={inviterName}
                            size={40}
                            className="aviso-invitador-foto"
                          />
                        )
                        : <Icon name={NOTIF_ICON[n.type] ?? 'bell'} size={20} />}
                      <span
                        className={`aviso-dot ${sinLeer ? '' : 'off'}`}
                        aria-hidden={sinLeer ? undefined : 'true'}
                        aria-label={sinLeer ? t('Sin leer') : undefined}
                        role={sinLeer ? 'img' : undefined}
                      />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div id={tituloId} className={`aviso-title ${sinLeer ? 'unread' : ''}`}>
                        {negritaDeViaje ? (
                          // AF-VIAJES · 1f · como la invitación a una mesa: el nombre de quien invita en negrita.
                          <><strong>{negritaDeViaje.nombre}</strong>{negritaDeViaje.resto}</>
                        ) : invitationSuffix !== null ? (
                          <><strong>{inviterName}</strong>{invitationSuffix}</>
                        ) : n.type === AVISO_ES_TU_HORA ? (
                          // D554 · el texto propio del front, traducido: el cuerpo del dueño viene en voseo y en español.
                          <><strong>{t('Es tu hora')}</strong><br />{t('Mira lugares cerca para lo de siempre.')}</>
                        ) : n.type === 'join_request_accepted' && n.title ? (
                          // D219 · X08 · título y cuerpo del dueño, tal cual: «Te
                          // aceptaron en la mesa» y «Ya estás en la mesa PA-…».
                          <><strong>{n.title}</strong><br />{n.body}</>
                        ) : n.body}
                      </div>
                      <div className="aviso-time">{lineaDeViaje || relTime(n.created_at, undefined, t)}</div>
                    </div>
                  </AvisoPrincipal>
                  <button
                    type="button"
                    className="aviso-borrar"
                    aria-label={t('Borrar notificación')}
                    aria-describedby={tituloId}
                    onClick={() => borrarUna(n)}
                    disabled={borrandoId !== null || borrandoTodas}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </div>
                {invitacionAViaje?.tipo === 'pendiente' && viajeId !== null && (
                  <ResponderInvitacionAViaje
                    tituloId={tituloId}
                    ocupada={respondiendoViaje !== null}
                    onAceptar={() => responderInvitacionAViaje(viajeId, 'aceptada')}
                    onRechazar={() => responderInvitacionAViaje(viajeId, 'rechazada')}
                  />
                )}
                {deViaje && destino !== null && llevaRevisar(n.type, destino) && (
                  <RevisarPagoDeViaje
                    tituloId={tituloId}
                    deshabilitado={openingNotificationId !== null}
                    onRevisar={() => openNotification(n, destino)}
                  />
                )}
                {shortfallCapability.enabled && session && shortfallDisclosure && (
                  <ShortfallDisclosure session={session} disclosure={shortfallDisclosure} />
                )}
              </div>
            );
          })}
        </div>
        )}
      </div>
      {confirmarBorrarTodas && (
        <HojaBorrarTodas
          onConfirmar={borrarTodas}
          onVolver={() => {
            if (borrandoTodas) return;
            setConfirmarBorrarTodas(false);
            // El foco vuelve a donde estaba: el lector no queda en el vacío.
            requestAnimationFrame(() => botonBorrarTodas.current?.focus());
          }}
          borrando={borrandoTodas}
          hayInvitaciones={invitations.length > 0}
        />
      )}
      {/* Ningún ítem activo: ninguna de las cinco posiciones es "Avisos". */}
      <AppBottomBar active={null} />
    </div>
  );
}
