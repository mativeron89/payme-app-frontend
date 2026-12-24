import { ManijaDeLaHoja } from '../components/ManijaDeLaHoja';
import { createPortal } from 'react-dom';
import { useHojaModal } from '../components/useHojaModal';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useIdioma } from '../i18n/idioma';
import { api } from '../api';
import type { Friend, Group, GroupDetailResponse } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Avatar, useToast } from '../components/ui';
import { AppBottomBar } from '../components/AppBottomBar';
import {
  AppHeader, AppHeaderBack, BubbleTabs, Launcher, MountedCard, type BubbleTab,
} from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { InformacionDeAmigo } from '../components/InformacionDeAmigo';
import { FilaDeslizable } from '../components/FilaDeslizable';
import { navigate } from '../router';
import { useWalletRail } from '../api/walletRail';
import { fold, relTime } from '../utils/format';
import { fullName, primerNombre } from '../utils/identity';
import { isCurrentSession, loadSession, type StoredSession } from '../api/storage';
import { publicarSolicitudesPendientes } from '../amigos/solicitudesPendientes';
import { olvidarLoDeAmigos, ultimoVisto, useEsperaVisible } from '../api/ultimoVisto';
import { RequestEpoch } from '../utils/requestEpoch';
import {
  cancelOutgoingReceipt, incomingRowView, outgoingRowView,
  type IncomingRowView, type OutgoingRowView,
} from './friendRequestsView';
import { FriendAvatarNotice } from '../components/FriendAvatarNotice';
import { FriendAvatar } from '../components/FriendAvatar';
import { podarFotosDeAmigos } from '../api/fotosEnMemoria';
import { BuscarPorArroba } from '../components/BuscarPorArroba';
import { arrobaCoincide, useUsernameCapability } from '../api/username';
import { ArrobaDebajo } from '../components/ArrobaDebajo';
import { TarjetaInvitarConLink } from './InvitarConLink';

/**
 * §1.9 · La sección social — **UNA pantalla con tres pestañas**: Amigos, Grupos
 * y Solicitudes. Reemplaza a `FriendsScreen` y `GroupsScreen`, que eran dos
 * rutas con pestañas que navegaban entre sí.
 *
 * **Por qué una sola pantalla y no tres rutas**, que es la pregunta obvia
 * viniendo de §1.11: **el badge de Solicitudes tiene que verse desde Amigos y
 * desde Grupos.** Con una ruta por pestaña, las tres pantallas tendrían que
 * pedir las solicitudes sólo para pintar un número en una pestaña que no es la
 * suya. Con una pantalla se piden una vez. La razón es medible, no de gusto.
 *
 * Que se pudiera fue medido antes de decidirlo: `grupos` tenía **un solo call
 * site** —las pestañas viejas— y **cero `navigate('grupos')` durmientes**, así
 * que su ruta se retira limpia. Es el mismo caso que `perfil` en 0.46.0, y lo
 * contrario de `cuenta`, que conserva su `case` porque sí los tiene.
 *
 * Es de PRIMER NIVEL —una de las cinco posiciones de la barra—, así que lleva
 * el logo arriba y no tiene flecha de volver (§5 bis · A). El detalle de un
 * grupo sí la tiene, y por eso mismo va sin logo.
 */

type SocialTabId = 'amigos' | 'grupos' | 'solicitudes';

/**
 * Orden alfabético del listado (§1.9). `localeCompare` con `es` ordena bien los
 * acentos —"Álvarez" antes que "Bianchi"—, que es justo lo que un `sort()`
 * pelado hace mal.
 */
function alfabetico(a: string, b: string): number {
  return a.localeCompare(b, 'es', { sensitivity: 'base' });
}

/**
 * Paleta de íconos para grupos nuevos. **§1.9 pide que cada fila lleve ícono
 * propio, "no uno repetido"** — y hasta hoy la app no ofrecía elegirlo, así que
 * el backend le ponía su default `👥` a todos y la lista entera se veía igual.
 *
 * El contrato ya lo aceptaba: `createGroup` valida `icon` opcional de hasta 10
 * caracteres (`schemas/index.js:146`) y la fachada ya lo pasaba. Faltaba
 * únicamente la superficie.
 */
const ICONOS_GRUPO = ['👨‍👩‍👧', '💼', '🎉', '⚽', '🎓', '🏠', '✈️', '🍕'];

/** D237 · lo que se guarda de Solicitudes: las filas de vista, entrantes y salientes. */
interface SolicitudesGuardadas {
  readonly incoming: IncomingRowView[];
  readonly outgoing: OutgoingRowView[];
}

// Una renovación durante una acción conserva la cuenta. Las recargas toman
// la sesión vigente y su propia época para descartar respuestas anteriores.
function sesionDeLaCuenta(origen: StoredSession | null): StoredSession | null {
  const actual = loadSession();
  return actual && origen && actual.principal_id === origen.principal_id && actual.family_id === origen.family_id
    ? actual : null;
}

export function SocialScreen() {
  const { t } = useIdioma();
  const { session } = useAuth();
  // OLA 5D · el atajo "transferir" es riel saldo: lo habilita el BACKEND.
  const { walletRailEnabled } = useWalletRail();
  const toast = useToast();
  const [tab, setTab] = useState<SocialTabId>('amigos');
  const [confirmacion, setConfirmacion] = useState<{ texto: string; accion: () => Promise<void>; etiqueta: string } | null>(null);
  const disparadorConfirmacion = useRef<HTMLElement | null>(null);
  const pestanasRef = useRef<HTMLDivElement>(null);
  const [infoAmigo, setInfoAmigo] = useState<Pick<Friend, 'id' | 'payme_id' | 'full_name' | 'username'> | null>(null);
  const botonInfo = useRef<HTMLButtonElement | null>(null);
  const cerrarInfo = () => {
    setInfoAmigo(null);
    requestAnimationFrame(() => botonInfo.current?.focus());
  };
  const cerrarConfirmacion = () => {
    setConfirmacion(null);
    const disparador = disparadorConfirmacion.current;
    requestAnimationFrame(() => {
      if (disparador?.isConnected) disparador.focus({ preventScroll: true });
    });
  };
  const confirmar = (
    texto: string,
    accion: () => Promise<void>,
    etiqueta = t('Confirmar'),
    disparador = document.activeElement,
  ) => {
    disparadorConfirmacion.current = disparador instanceof HTMLElement ? disparador : null;
    setConfirmacion({ texto, accion, etiqueta });
  };
  const hojaConfirmacion = confirmacion && <ConfirmacionSocial texto={confirmacion.texto} etiqueta={confirmacion.etiqueta}
    onCerrar={cerrarConfirmacion} onConfirmar={confirmacion.accion} />;

  // ─── Amigos ───
  // D237 · lo último visto de esta cuenta: al volver a Amigos la lista está
  // desde el primer cuadro y se actualiza por detrás.
  const [friends, setFriends] = useState<Friend[] | null>(() => ultimoVisto.leer<Friend[]>('amigos.amigos') ?? null);
  const [friendsRevision, setFriendsRevision] = useState(0);
  const [falloAmigos, setFalloAmigos] = useState(false);
  const [filtroAmigos, setFiltroAmigos] = useState('');
  /**
   * D295 · Mati: «Cambia el formato de eliminar amigos por el de desplazar a la izquierda y que aparezca el botón de
   * eliminar». El amigo con «Eliminar» a la vista (una sola fila a la vez), como en Mesas.
   */
  const [amigoDeslizado, setAmigoDeslizado] = useState<string | null>(null);
  /**
   * AF-USERNAME-D104 · decisión 104: debajo del nombre va el @ (`ArrobaDebajo`),
   * nunca el `payme_id`, y el filtro busca por lo que se ve.
   */
  const { enabled: arrobaHabilitada } = useUsernameCapability();
  const [adding, setAdding] = useState(false);
  const [newQuery, setNewQuery] = useState('');
  const [busy, setBusy] = useState(false);

  // ─── Grupos ───
  const [groups, setGroups] = useState<Group[] | null>(() => ultimoVisto.leer<Group[]>('amigos.grupos') ?? null);
  const [falloGrupos, setFalloGrupos] = useState(false);
  const [filtroGrupos, setFiltroGrupos] = useState('');
  const [detail, setDetail] = useState<GroupDetailResponse | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState(ICONOS_GRUPO[0]!);
  const [groupBusy, setGroupBusy] = useState(false);

  // ─── Solicitudes ───
  const [incoming, setIncoming] = useState<IncomingRowView[]>(
    () => ultimoVisto.leer<SolicitudesGuardadas>('amigos.solicitudes')?.incoming ?? [],
  );
  /**
   * ⚠️ `OutgoingRowView`, nunca el DTO legacy crudo: la identidad del
   * destinatario se descarta en el borde de red y nunca entra al componente.
   * Guardar la respuesta anterior y "acordarse de no pintarla" es lo que
   * falló en su momento (`fabddfe`).
   */
  const [outgoing, setOutgoing] = useState<OutgoingRowView[]>(
    () => ultimoVisto.leer<SolicitudesGuardadas>('amigos.solicitudes')?.outgoing ?? [],
  );
  const [estadoSolicitudes, setEstadoSolicitudes] = useState<'cargando' | 'listas' | 'error'>(
    () => ultimoVisto.leer('amigos.solicitudes') ? 'listas' : 'cargando',
  );
  const [reqBusy, setReqBusy] = useState<string | null>(null);
  // D237 · la primera carga dice «Cargando…» sólo si tarda más de 300 ms.
  const esperaAmigosVisible = useEsperaVisible(friends === null);
  const esperaGruposVisible = useEsperaVisible(groups === null);
  const friendsEpoch = useRef(new RequestEpoch());
  const groupsEpoch = useRef(new RequestEpoch());
  const requestsEpoch = useRef(new RequestEpoch());

  const loadRequests = useCallback(() => {
    const expected = sesionDeLaCuenta(session);
    if (!expected) return;
    setEstadoSolicitudes(actual => actual === 'listas' ? actual : 'cargando');
    const epoch = requestsEpoch.current.next();
    // T-01 · la cuenta del caché se toma AL PEDIR.
    const turno = ultimoVisto.turno();
    void Promise.all([api.getIncomingFriendRequests(), api.getOutgoingFriendRequests()])
      .then(([entrantes, salientes]) => {
        if (!requestsEpoch.current.isCurrent(epoch) || !isCurrentSession(expected)) return;
        // Se guardan las FILAS de vista, no los DTO: la saliente ya viene sin la
        // identidad del destinatario, y así queda también en memoria.
        const g = ultimoVisto.guardar<SolicitudesGuardadas>(turno, 'amigos.solicitudes', {
          incoming: entrantes.requests.map(incomingRowView),
          outgoing: salientes.requests.map(outgoingRowView),
        });
        if (!g) return;
        setIncoming(g.valor.incoming);
        setOutgoing(g.valor.outgoing);
        setEstadoSolicitudes('listas');
        // D230 · la burbuja de «Amigos» sigue a esta misma carga: al entrar, al
        // volver y después de aceptar o rechazar.
        publicarSolicitudesPendientes(expected, entrantes.requests.length);
      })
      .catch(() => {
        if (!ultimoVisto.esDeAhora(turno)) return;
        if (!requestsEpoch.current.isCurrent(epoch) || !isCurrentSession(expected)) return;
        ultimoVisto.olvidar('amigos.solicitudes');
        setEstadoSolicitudes('error');
      });
  }, [session]);

  const loadFriends = useCallback(() => {
    const expected = sesionDeLaCuenta(session);
    if (!expected) return;
    // E173-3 · decisión 175: cada carga de la lista revalida las fotos en
    // segundo plano. Las guardadas en memoria se siguen viendo mientras tanto;
    // un 404 las retira. Al llegar la lista, salen las de quienes ya no están
    // o tienen `has_avatar: false`.
    setFriendsRevision((value) => value + 1);
    setFalloAmigos(false);
    const epoch = friendsEpoch.current.next();
    const turno = ultimoVisto.turno();
    api.getFriends()
      .then((r) => {
        if (!friendsEpoch.current.isCurrent(epoch) || !isCurrentSession(expected)) return;
        podarFotosDeAmigos(expected, r.friends);
        const g = ultimoVisto.guardar(turno, 'amigos.amigos', r.friends);
        if (g) setFriends(g.valor);
      })
      .catch(() => {
        if (!ultimoVisto.esDeAhora(turno)) return;
        if (!friendsEpoch.current.isCurrent(epoch) || !isCurrentSession(expected)) return;
        ultimoVisto.olvidar('amigos.amigos');
        setFriends(actual => actual?.length ? actual : null);
        setFalloAmigos(true);
      });
  }, [session]);

  const loadGroups = useCallback(() => {
    const expected = sesionDeLaCuenta(session);
    if (!expected) return;
    setFalloGrupos(false);
    const epoch = groupsEpoch.current.next();
    const turno = ultimoVisto.turno();
    api.getGroups()
      .then((r) => {
        if (groupsEpoch.current.isCurrent(epoch) && isCurrentSession(expected)) {
          const g = ultimoVisto.guardar(turno, 'amigos.grupos', r.groups);
          if (g) setGroups(g.valor);
        }
      })
      .catch(() => {
        if (!ultimoVisto.esDeAhora(turno)) return;
        if (!groupsEpoch.current.isCurrent(epoch) || !isCurrentSession(expected)) return;
        ultimoVisto.olvidar('amigos.grupos');
        setGroups(actual => actual?.length ? actual : null);
        setFalloGrupos(true);
      });
  }, [session]);

  useEffect(() => {
    loadFriends();
    loadGroups();
    loadRequests();
    return () => {
      friendsEpoch.current.next();
      groupsEpoch.current.next();
      requestsEpoch.current.next();
    };
  }, [loadFriends, loadGroups, loadRequests]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      loadFriends();
      loadRequests();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadFriends, loadRequests]);

  /** Entrante: solicitud. Saliente: receipt. Nunca viaja el id de persona. */
  async function resolveRequest(
    requestId: string,
    action: 'accept' | 'reject' | 'cancel',
    /** Sólo para las ENTRANTES: de una saliente no sabemos —ni mostramos— quién es. */
    quien?: string,
  ) {
    setReqBusy(requestId);
    // D237 · responder cambia amigos y solicitudes: lo guardado ya no vale.
    olvidarLoDeAmigos();
    try {
      if (action === 'accept') await api.acceptFriendRequest(requestId);
      else if (action === 'reject') await api.rejectFriendRequest(requestId);
      else setOutgoing(await cancelOutgoingReceipt(outgoing, requestId, api.cancelFriendRequest));
      toast(
        action === 'accept' ? t('Ahora son amigos con {0} ✓', quien)
          : action === 'reject' ? t('Solicitud rechazada')
            : t('Solicitud cancelada'),
      );
      loadFriends();
      loadRequests();
    } catch {
      // 404 = la solicitud ya no está (la resolvieron del otro lado o venció).
      toast(t('Esa solicitud ya no está disponible'));
      loadRequests();
    } finally {
      setReqBusy(null);
    }
  }

  async function block(userId: string, quien: string) {
    olvidarLoDeAmigos();
    try {
      await api.blockUser(userId);
      if (!sesionDeLaCuenta(session)) return;
      olvidarLoDeAmigos();
      setFriends(actual => actual?.filter(f => f.id !== userId) ?? null);
      setIncoming(actual => actual.filter(r => r.userId !== userId));
      disparadorConfirmacion.current =
        pestanasRef.current?.querySelector<HTMLElement>('button[aria-selected="true"]') ?? null;
      toast(t('Bloqueaste a {0}', quien), { sobreLaBarra: true });
      loadFriends();
      loadRequests();
    } catch {
      toast(t('No pudimos bloquear a esa persona'));
    }
  }

  function pedirBloqueo(userId: string, quien: string) {
    confirmar(t('¿Bloquear a {0}? Se rompe la amistad y no van a poder mandarse solicitudes.', quien), () => block(userId, quien), t('Bloquear'));
  }
  function pedirQuitar(f: Friend, disparador: HTMLButtonElement) {
    setAmigoDeslizado(null);
    confirmar(t('¿Quitar a {0} de tus amigos?', f.full_name), async () => {
      olvidarLoDeAmigos();
      try {
        await api.removeFriend(f.id);
        if (!sesionDeLaCuenta(session)) return;
        olvidarLoDeAmigos();
        setFriends(actual => actual?.filter(item => item.id !== f.id) ?? null);
        toast(t('Amigo quitado'));
        loadFriends();
        loadRequests();
      } catch { toast(t('No se pudo quitar de tus amigos')); }
    }, t('Quitar'), disparador);
  }

  async function addFriend() {
    const q = newQuery.trim();
    if (!q) return;
    setBusy(true);
    olvidarLoDeAmigos();
    try {
      await api.addFriend(q.includes('@') ? { email: q } : { payme_id: q });
      // C1/C2: el backend responde 202 igual exista o no la persona. La app NO
      // puede decir "no encontramos a nadie": esa respuesta era un oráculo para
      // descubrir cuentas probando correos. El copy no afirma nada del otro.
      toast(t('Si tiene PayMe, le va a llegar tu solicitud'));
      setNewQuery('');
      setAdding(false);
      loadRequests();
    } catch {
      toast(t('No pudimos enviar la solicitud. Prueba de nuevo.'));
    } finally {
      setBusy(false);
    }
  }

  async function createGroup() {
    if (!newName.trim()) return;
    setGroupBusy(true);
    olvidarLoDeAmigos();
    try {
      await api.createGroup(newName.trim(), newIcon);
      toast(t('Grupo creado ✓'));
      setNewName('');
      setNewIcon(ICONOS_GRUPO[0]!);
      setCreating(false);
      loadGroups();
    } catch {
      toast(t('No pudimos crear el grupo'));
    } finally {
      setGroupBusy(false);
    }
  }

  // fold: "sofia" encuentra a "Sofía" (búsqueda insensible a acentos).
  const amigosVisibles = friends
    ?.filter(
      (f) =>
        !filtroAmigos ||
        fold(f.full_name).includes(fold(filtroAmigos)) ||
        // C4 (v2.29): `email` salió del contrato, del resultado y del criterio.
        // Buscar por substring de correo confirmaba su existencia carácter a
        // carácter. No se repone del lado del front.
        // AF-USERNAME-D104: se filtra por el @ que se VE, no por el `payme_id`,
        // que dejó de verse (encontraba amigos sin explicar por qué).
        arrobaCoincide(f.username, arrobaHabilitada, fold(filtroAmigos)),
    )
    .sort((a, b) => alfabetico(a.full_name, b.full_name)) ?? null;

  const gruposVisibles = groups
    ?.filter((g) => !filtroGrupos || fold(g.name).includes(fold(filtroGrupos)))
    .sort((a, b) => alfabetico(a.name, b.name)) ?? null;

  /**
   * El badge cuenta **sólo las entrantes**: es un aviso de acción pendiente, y
   * una solicitud que mandaste vos no espera nada tuyo. Contar las dos inflaría
   * el número con cosas que no podés resolver.
   */
  const pendientes = incoming.length;

  const TABS: BubbleTab[] = [
    { id: 'amigos', label: t('Amigos') },
    { id: 'grupos', label: t('Grupos') },
    { id: 'solicitudes', label: t('Solicitudes'), badge: pendientes },
  ];

  // ─── Detalle de un grupo ───
  // Es SUBpantalla: lleva flecha de volver y por eso va sin logo (§5 bis · A).
  if (detail) {
    const memberIds = new Set(detail.members.map((m) => m.id));
    const addable = friends?.filter((f) => !memberIds.has(f.id)) ?? [];
    const groupId = detail.group.id;
    type Persona = NonNullable<typeof infoAmigo>;

    async function actualizarMiembro(id: string, sumar: boolean) {
      try {
        olvidarLoDeAmigos();
        if (sumar) await api.addGroupMember(groupId, id);
        else await api.removeGroupMember(groupId, id);
        setAmigoDeslizado(null);
        setDetail(await api.getGroup(groupId));
        loadGroups();
      } catch {
        toast(sumar ? t('No se pudo agregar') : t('No se pudo quitar del grupo'));
      }
    }

    function filaDeGrupo(persona: Persona, esMiembro: boolean) {
      const { id, full_name: nombre } = persona;
      const identidad = <><Avatar name={nombre} /><span className="fr-name"><span className="n">{nombre}</span></span></>;
      return (
        <FilaDeslizable key={id} className="amigo-deslizable grupo-deslizable" nombre={nombre}
          abierta={amigoDeslizado === id} onAbrir={() => setAmigoDeslizado(id)}
          onCerrar={() => setAmigoDeslizado(actual => actual === id ? null : actual)}
          etiquetaEliminar={t('Quitar')} nombreEliminar={t('Quitar a {0} del grupo', nombre)}
          onEliminar={esMiembro ? boton => confirmar(t('¿Quitar a {0} del grupo?', nombre),
            () => actualizarMiembro(id, false), t('Quitar'), boton) : undefined}
          onInformacion={boton => { botonInfo.current = boton; setInfoAmigo(persona); }}>
          {esMiembro
            ? <div className="friend-row">{identidad}</div>
            : <button type="button" className="friend-row" aria-label={t('Sumar a {0} al grupo', nombre)}
                onClick={() => actualizarMiembro(id, true)}>{identidad}</button>}
        </FilaDeslizable>
      );
    }
    return (
      <div className="screen has-appbar">
        <AppHeaderBack
          nombreDePila={primerNombre(session) ?? undefined}
          title={t('{0} {1}', detail.group.icon, detail.group.name)}
          onBack={() => setDetail(null)}
        />
        {/* Longhands: el shorthand inline pisa el `padding-bottom` de
            `.has-appbar .scroll` y "Eliminar grupo" queda abajo de la barra. */}
        <div className="scroll" style={{ paddingTop: 14, paddingLeft: 16, paddingRight: 16 }}>
          <div className="sectlabel">{t('Miembros (')}{detail.members.length})</div>
          <div className="card" style={{ marginBottom: 16 }}>
            {detail.members.length === 0 && (
              <div className="empty" style={{ padding: 18 }}>{t('Sin miembros todavía.')}</div>
            )}
            {detail.members.map(m => filaDeGrupo({ ...m, full_name: `${m.first_name} ${m.last_name}`.trim() }, true))}
          </div>
          {addable.length > 0 && (
            <>
              <div className="sectlabel">{t('Agregar del listado de amigos')}</div>
              <div className="card" style={{ marginBottom: 16 }}>
                {addable.map(f => filaDeGrupo(f, false))}
              </div>
            </>
          )}
          <button
            className="btn btn-ghost"
            onClick={() => confirmar(t('¿Eliminar el grupo "{0}"?', detail.group.name), async () => {
              try {
                olvidarLoDeAmigos();
                await api.deleteGroup(detail.group.id);
                if (!sesionDeLaCuenta(session)) return;
                olvidarLoDeAmigos();
                setGroups(actual => actual?.filter(g => g.id !== detail.group.id) ?? null);
                toast(t('Grupo eliminado'));
                setDetail(null);
                loadGroups();
              } catch {
                toast(t('No se pudo eliminar el grupo'));
              }
            })}
          >
            <Icon name="trash" size={16} className="ico-inline" /> {t('Eliminar grupo')}
          </button>
        </div>
        {/* El detalle TAMBIÉN la lleva: que tenga flecha de volver no alcanza,
            esa vuelve a la lista y no sale de la sección. */}
        {infoAmigo && <InformacionDeAmigo amigo={infoAmigo} onCerrar={cerrarInfo} />}
        {hojaConfirmacion}
        <AppBottomBar active="amigos" />
      </div>
    );
  }

  return (
    <div className="screen has-appbar">
      <AppHeader
        userName={fullName(session) ?? undefined}
        nombreDePila={primerNombre(session) ?? undefined}
        alignChrome
        tabs={
          <div ref={pestanasRef} className="social-pestanas">
            <BubbleTabs tabs={TABS} active={tab} onSelect={(id) => setTab(id as SocialTabId)} />
          </div>
        }
      />

      <div className="scroll">
        {/* La tarjeta cuadra la esquina que coincide con una pestaña extrema,
            para que burbuja y tarjeta lean como una sola pieza. */}
        <MountedCard seam={tab === TABS[0]!.id ? 'left' : tab === TABS.at(-1)!.id ? 'right' : undefined}>
          {tab === 'amigos' && (
            /* Tile ÚNICO y sin dividir (§1.9). Se probó con un segundo tile
               "Buscar amigo" al lado y se sacó: la búsqueda vive siempre
               visible en su propia burbuja, acá abajo. */
            <div className="launch-stack">
              <Launcher icon="users" label={t('Nuevo amigo')} onClick={() => setAdding(true)} />
            </div>
          )}

          {tab === 'grupos' && (
            <div className="launch-stack">
              <Launcher icon="users-group" label={t('Nuevo grupo')} onClick={() => setCreating(true)} />
            </div>
          )}

          {/* Solicitudes NO es lanzador: necesita los botones de acción ahí
              mismo, así que muestra directo dentro de la tarjeta montada. */}
          {tab === 'solicitudes' && estadoSolicitudes === 'error' && (
            <div className="state-error" role="alert">
              <div className="state-error-title">{t('No pudimos cargar las solicitudes.')}</div>
              <button type="button" className="btn btn-ghost" onClick={loadRequests}>{t('Reintentar')}</button>
            </div>
          )}
          {tab === 'solicitudes' && (estadoSolicitudes === 'listas' || incoming.length > 0 || outgoing.length > 0) && (
            <SolicitudesPanel
              incoming={incoming}
              outgoing={outgoing}
              reqBusy={reqBusy}
              onResolve={resolveRequest}
              onBlock={pedirBloqueo}
            />
          )}
        </MountedCard>
        {/* AF-LINK-DE-INVITACION · D252 · invitar a quien no tiene PayMe (sin la capacidad, nada). */}
        {tab === 'amigos' && <TarjetaInvitarConLink />}
        <FriendAvatarNotice />

        {/* ─── Burbuja aparte: buscador arriba, listado alfabético debajo ─── */}
        {tab === 'amigos' && (
          <div className="social-list">
            {adding && (
              <div className="card card-p" style={{ marginBottom: 12 }}>
                <div className="sectlabel">{t('Agregar amigo')}</div>
                {/* AF-USUARIO-ARROBA · decisión 93 · buscar por @ con sugerencias.
                    Apagado no renderiza nada: queda sólo el campo de siempre. */}
                {session && <BuscarPorArroba session={session} onEnviada={loadRequests} />}
                {/* AF-USERNAME-D104: el ejemplo `payme_mx_xxxx` era el único
                    código que quedaba a la vista. El campo sigue aceptando un
                    ID si alguien lo tiene; el @ se busca en el campo de arriba. */}
                <input
                  className="input"
                  placeholder={t('Email')}
                  value={newQuery}
                  onChange={(e) => setNewQuery(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 12, fontSize: 'var(--fs-legacy-sm)' }}
                    onClick={() => setAdding(false)}
                  >
                    {t('Cancelar')}
                  </button>
                  <button
                    className="btn btn-primary"
                    style={{ padding: 12, fontSize: 'var(--fs-legacy-sm)' }}
                    onClick={addFriend}
                    disabled={busy || !newQuery.trim()}
                  >
                    {busy ? t('Buscando…') : t('Agregar')}
                  </button>
                </div>
              </div>
            )}
            <div className="card">
              <div className="social-search">
                <Icon name="search" size={18} aria-hidden="true" />
                <input
                  className="social-search-input"
                  placeholder={t('Buscar entre tus amigos')}
                  aria-label={t('Buscar entre tus amigos')}
                  value={filtroAmigos}
                  onChange={(e) => setFiltroAmigos(e.target.value)}
                />
              </div>
              {/* D237 · «Cargando…» sólo si la primera carga tarda más de 300 ms. */}
              {falloAmigos && (
                <div className="state-error" role="alert">
                  <div className="state-error-title">{t('No pudimos cargar tus amigos.')}</div>
                  <button type="button" className="btn btn-ghost" onClick={loadFriends}>{t('Reintentar')}</button>
                </div>
              )}
              {!falloAmigos && amigosVisibles === null && esperaAmigosVisible && <div className="loading">{t('Cargando amigos…')}</div>}
              {amigosVisibles?.length === 0 && (!falloAmigos || !!friends?.length) && (
                <div className="empty">
                  <div className="emoji"><Icon name="users" size={40} /></div>
                  {friends?.length === 0
                    ? t('Todavía no agregaste amigos.')
                    : t('Sin resultados para esa búsqueda.')}
                </div>
              )}
              {/* D295 · cada amigo en su `FilaDeslizable` (el de Mesas): deslizar a la izquierda deja ver «Eliminar»,
                  que hace lo que hacía la ✕. Sin gesto, «Eliminar {nombre}» está en el orden de tabulación y con el
                  foco la fila se abre. */}
              {amigosVisibles?.map((f) => (
                <FilaDeslizable
                  key={f.id}
                  className="amigo-deslizable"
                  abierta={amigoDeslizado === f.id}
                  onAbrir={() => setAmigoDeslizado(f.id)}
                  onCerrar={() => setAmigoDeslizado((actual) => (actual === f.id ? null : actual))}
                  nombre={f.full_name}
                  onEliminar={(boton) => pedirQuitar(f, boton)}
                  onInformacion={(boton) => { botonInfo.current = boton; setInfoAmigo(f); }}
                >
                  <div className="friend-row" style={{ cursor: 'default' }}>
                    <FriendAvatar friendId={f.id} name={f.full_name} refreshToken={friendsRevision} hasAvatar={f.has_avatar} />
                    <div className="fr-name">
                      <div className="n">{f.full_name}</div>
                    </div>
                  </div>
                </FilaDeslizable>
              ))}
            </div>
          </div>
        )}

        {tab === 'grupos' && (
          <div className="social-list">
            {creating && (
              <div className="card card-p" style={{ marginBottom: 12 }}>
                <div className="sectlabel">{t('Nuevo grupo')}</div>
                <input
                  className="input"
                  placeholder={t('Nombre (Familia, Trabajo…)')}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={100}
                />
                {/* §1.9 pide ícono propio por fila. Sin esto el backend le pone
                    su default a todos y la lista entera se ve igual. */}
                <div className="sectlabel">{t('Ícono')}</div>
                <div className="icon-pick" role="radiogroup" aria-label={t('Ícono del grupo')}>
                  {ICONOS_GRUPO.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      role="radio"
                      aria-checked={ic === newIcon}
                      aria-label={t('Ícono {0}', ic)}
                      className={`icon-pick-opt ${ic === newIcon ? 'on' : ''}`}
                      onClick={() => setNewIcon(ic)}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 12, fontSize: 'var(--fs-legacy-sm)' }}
                    onClick={() => setCreating(false)}
                  >
                    {t('Cancelar')}
                  </button>
                  <button
                    className="btn btn-primary"
                    style={{ padding: 12, fontSize: 'var(--fs-legacy-sm)' }}
                    onClick={createGroup}
                    disabled={groupBusy || !newName.trim()}
                  >
                    {groupBusy ? t('Creando…') : t('Crear')}
                  </button>
                </div>
              </div>
            )}
            <div className="card">
              <div className="social-search">
                <Icon name="search" size={18} aria-hidden="true" />
                <input
                  className="social-search-input"
                  placeholder={t('Buscar entre tus grupos')}
                  aria-label={t('Buscar entre tus grupos')}
                  value={filtroGrupos}
                  onChange={(e) => setFiltroGrupos(e.target.value)}
                />
              </div>
              {falloGrupos && (
                <div className="state-error" role="alert">
                  <div className="state-error-title">{t('No pudimos cargar tus grupos.')}</div>
                  <button type="button" className="btn btn-ghost" onClick={loadGroups}>{t('Reintentar')}</button>
                </div>
              )}
              {!falloGrupos && gruposVisibles === null && esperaGruposVisible && <div className="loading">{t('Cargando grupos…')}</div>}
              {gruposVisibles?.length === 0 && (!falloGrupos || !!groups?.length) && (
                <div className="empty">
                  <div className="emoji"><Icon name="users-group" size={40} /></div>
                  {groups?.length === 0
                    ? t('Todavía no tienes grupos.')
                    : t('Sin resultados para esa búsqueda.')}
                </div>
              )}
              {gruposVisibles?.map((g) => (
                <button key={g.id} className="list-row" onClick={async () => {
                  try {
                    setDetail(await api.getGroup(g.id));
                  } catch {
                    toast(t('No pudimos abrir el grupo'));
                  }
                }}>
                  <div className="group-ico" aria-hidden="true">{g.icon}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 'var(--fs-legacy-base)', fontWeight: 600 }}>{g.name}</div>
                    <div className="caption">
                      {g.member_count} {g.member_count === 1 ? t('miembro') : t('miembros')}
                    </div>
                  </div>
                  <span style={{ color: 'var(--gray-b)' }}>→</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {infoAmigo && <InformacionDeAmigo amigo={infoAmigo} onCerrar={cerrarInfo}
        onBloquear={() => {
          setInfoAmigo(null);
          confirmar(t('¿Bloquear a {0}? Se rompe la amistad y no van a poder mandarse solicitudes.', infoAmigo.full_name),
            () => block(infoAmigo.id, infoAmigo.full_name), t('Bloquear'), botonInfo.current);
        }}
        onTransferir={walletRailEnabled ? () => navigate('transferir', infoAmigo.payme_id) : undefined} />}
      {hojaConfirmacion}
      <AppBottomBar active="amigos" />
    </div>
  );
}

/**
 * §1.9 · Solicitudes.
 *
 * 🔴 **Sale con UNA lista, y la ausencia es deliberada.** El spec pide acá un
 * selector de pastilla Amigos / Grupos con filas *"Te invitó a {grupo}"*. **Eso
 * no existe en el contrato, y no es un endpoint que falte: es otro modelo de
 * producto.** Medido en el espejo (backend v2.31.0):
 *
 * - `friend_groups` tiene `user_id` y `UNIQUE (user_id, name)` — un grupo es de
 *   UNA persona (`db/schema.sql:683`).
 * - `GET /groups` filtra `WHERE g.user_id = $1`: a quien agregás **nunca se le
 *   avisa**, y el grupo **no le aparece** (`routes/groups.js:15`).
 * - `POST /groups/:id/members` inserta directo y contesta `201 {added:true}`.
 *   No crea ningún estado pendiente que alguien pueda aceptar.
 * - Cero coincidencias de invitación a grupo en todo el espejo.
 *
 * O sea que un grupo es **una carpeta de contactos tuya**. Un selector cuyo
 * segundo lado no puede tener nada nunca es exactamente la promesa vacía que el
 * spec ya le negó al QR de §1.7, a Cuentas Asociadas de §1.11 y a
 * "Configuración" en `Más`. Anotado como **G-32**; entra cuando exista.
 */
function SolicitudesPanel({
  incoming,
  outgoing,
  reqBusy,
  onResolve,
  onBlock,
}: {
  incoming: IncomingRowView[];
  outgoing: OutgoingRowView[];
  reqBusy: string | null;
  onResolve: (id: string, action: 'accept' | 'reject' | 'cancel', quien?: string) => void;
  onBlock: (userId: string, quien: string) => void;
}) {
  const { t } = useIdioma();
  if (incoming.length === 0 && outgoing.length === 0) {
    return (
      <div className="empty" style={{ padding: '28px 18px' }}>
        <div className="emoji"><Icon name="users" size={40} /></div>
        {t('No tienes solicitudes pendientes.')}
      </div>
    );
  }

  return (
    <div className="solicitudes">
      {incoming.length > 0 && (
        <>
          <div className="sectlabel">{t('Te quieren agregar (')}{incoming.length})</div>
          {incoming.map((r) => (
            <div key={r.requestId} className="friend-row with-actions" style={{ cursor: 'default' }}>
              <Avatar name={r.fullName} />
              <div className="fr-name">
                <div className="n">{r.fullName}</div>
                <ArrobaDebajo username={r.username} />
              </div>
              <div className="fr-actions">
                <button
                  className="btn btn-teal btn-sm btn-fit"
                  disabled={reqBusy === r.requestId}
                  onClick={() => onResolve(r.requestId, 'accept', r.firstName)}
                >
                  {t('Aceptar')}
                </button>
                <button
                  className="btn btn-ghost btn-sm btn-fit"
                  disabled={reqBusy === r.requestId}
                  onClick={() => onResolve(r.requestId, 'reject', r.firstName)}
                >
                  {t('Rechazar')}
                </button>
                <MenuSocial nombre={r.fullName} disabled={reqBusy === r.requestId} onBloquear={() => onBlock(r.userId, r.firstName)} />
              </div>
            </div>
          ))}
        </>
      )}

      {outgoing.length > 0 && (
        <>
          <div className="sectlabel">{t('Enviadas (')}{outgoing.length})</div>
          {/* Sin nombre ni avatar: ver friendRequestsView.ts. Quien todavía no
              aceptó no eligió darse a conocer, y pintarlo acá le entregaba
              nombre y apellido a cualquiera que tipeara su correo. */}
          <div className="caption" style={{ margin: '0 16px 6px' }}>
            {t('Por privacidad no mostramos a quién hasta que acepte.')}
          </div>
          {outgoing.map((r) => (
            <div key={r.requestId} className="friend-row" style={{ cursor: 'default' }}>
              <div
                className="avatar"
                style={{ background: 'var(--gray-l, #eceff3)', color: 'var(--muted)', width: 42, height: 42 }}
                aria-hidden="true"
              >
                <Icon name="clock" size={18} />
              </div>
              <div className="fr-name">
                <div className="n">{t('Envío registrado')}</div>
                <div className="id">{relTime(r.requestedAt, undefined, t)}</div>
              </div>
              <button
                className="btn btn-ghost btn-sm btn-fit"
                disabled={reqBusy === r.requestId}
                onClick={() => onResolve(r.requestId, 'cancel')}
              >
                {t('Cancelar')}
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

/** D854: explicit text actions; one local menu per row. */
function MenuSocial({ nombre, disabled = false, onBloquear }: {
  nombre: string; disabled?: boolean; onBloquear: () => void;
}) {
  const { t } = useIdioma();
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState({ top: 0, left: 0, width: 240 });
  const boton = useRef<HTMLButtonElement | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const afuera = (e: PointerEvent) => {
      if (e.target instanceof Node && !boton.current?.contains(e.target) && !menu.current?.contains(e.target)) setAbierto(false);
    };
    const cerrar = () => setAbierto(false);
    document.addEventListener('pointerdown', afuera);
    window.addEventListener('resize', cerrar);
    document.addEventListener('scroll', cerrar, true);
    return () => {
      document.removeEventListener('pointerdown', afuera);
      window.removeEventListener('resize', cerrar);
      document.removeEventListener('scroll', cerrar, true);
    };
  }, [abierto]);
  const elegir = (accion: () => void) => { setAbierto(false); boton.current?.focus(); accion(); };
  const teclado = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { setAbierto(false); boton.current?.focus(); } };
  return <div className="social-menu" onKeyDown={teclado}>
    <button ref={boton}
      type="button" className="btn btn-ghost btn-sm btn-fit" aria-label={t('Más acciones de {0}', nombre)}
      aria-expanded={abierto} disabled={disabled} onClick={() => {
        const r = boton.current?.getBoundingClientRect();
        if (r) {
          const width = Math.min(240, innerWidth - 24);
          setPosicion({ top: Math.max(12, Math.min(r.bottom + 4, innerHeight - 76)),
            left: Math.max(12, Math.min(r.right - width, innerWidth - width - 12)), width });
        }
        setAbierto(v => !v);
      }}>⋯</button>
    {abierto && createPortal(<div ref={menu} className="social-menu-actions" style={{ position: 'fixed', right: 'auto', ...posicion }}
      onKeyDown={teclado} onPointerDown={e => e.stopPropagation()}>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => elegir(onBloquear)}>{t('Bloquear a {0}', nombre)}</button>
    </div>, document.body)}
  </div>;
}

function ConfirmacionSocial({ texto, etiqueta, onCerrar, onConfirmar }: { texto: string; etiqueta: string; onCerrar: () => void; onConfirmar: () => Promise<void> }) {
  const { t } = useIdioma();
  const hoja = useRef<HTMLDivElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const enviando = useRef(false);
  useHojaModal(hoja, cancelar, () => { if (!enviando.current) onCerrar(); });
  return createPortal(<div className="sheet-overlay" onClick={() => { if (!enviando.current) onCerrar(); }}>
    <div ref={hoja} className="sheet social-confirmacion" role="dialog" aria-modal="true" aria-label={texto} onClick={e => e.stopPropagation()}>
      <ManijaDeLaHoja />
      <p>{texto}</p>
      <div className="social-confirmacion-actions">
        <button ref={cancelar} type="button" className="btn btn-ghost" disabled={busy} onClick={onCerrar}>{t('Cancelar')}</button>
        <button type="button" className="btn btn-navy" disabled={busy} onClick={() => {
          if (enviando.current) return;
          enviando.current = true; setBusy(true);
          void onConfirmar().finally(onCerrar);
        }}>{busy ? t('Un segundo…') : etiqueta}</button>
      </div>
    </div>
  </div>, document.body);
}
