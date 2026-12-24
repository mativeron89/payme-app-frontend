import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../api/http';
import { publicarSolicitudesPendientes } from '../amigos/solicitudesPendientes';
import { ultimoVisto } from '../api/ultimoVisto';
import { CardsPanel } from '../components/CardsPanel';
import { HojaDeDecision } from '../components/HojaDeDecision';
import { SocialScreen } from './SocialScreen';
import { AvisosScreen } from './AvisosScreen';

// Sin navegador. Ejecutamos la pantalla y sus propios callbacks. Al volver a
// dibujar se mantienen los estados y las referencias de esa instancia.
const hooks = vi.hoisted(() => ({
  indice: 0, celdas: [] as unknown[], efectos: [] as Array<() => void>,
}));
vi.mock('react', async original => {
  function estado<T>(inicial: T | (() => T)) {
    const i = hooks.indice++;
    if (i === hooks.celdas.length) hooks.celdas.push(typeof inicial === 'function' ? (inicial as () => T)() : inicial);
    return [hooks.celdas[i], (valor: T | ((antes: unknown) => T)) => {
      hooks.celdas[i] = typeof valor === 'function' ? (valor as (antes: unknown) => T)(hooks.celdas[i]) : valor;
    }] as const;
  }
  return {
    ...await original<typeof import('react')>(), useState: estado,
    useRef: (current: unknown) => estado({ current })[0],
    useEffect: (efecto: () => void) => hooks.efectos.push(efecto),
    useCallback: (fn: unknown) => fn, useId: () => 'titulo',
  };
});
vi.mock('react-dom', async original => ({
  ...await original<typeof import('react-dom')>(), createPortal: (elemento: ReactNode) => elemento,
}));
vi.mock('../components/useHojaModal', () => ({ useHojaModal: vi.fn() }));
const datos = vi.hoisted(() => ({
  sesion: { family_id: 'familia', principal_id: 'cuenta', access_token: 1, refresh_token: 1 },
  toast: vi.fn(),
  api: {
    getFriends: vi.fn(), getGroups: vi.fn(), getNotifications: vi.fn(), getPaymentMethods: vi.fn(),
    getPendingInvitations: vi.fn(), getIncomingFriendRequests: vi.fn(), getOutgoingFriendRequests: vi.fn(),
    removePaymentMethod: vi.fn(), blockUser: vi.fn(), removeFriend: vi.fn(), deleteGroup: vi.fn(),
    markNotificationRead: vi.fn(), getGroup: vi.fn(), deleteNotification: vi.fn(), markAllNotificationsRead: vi.fn(),
  },
}));
vi.mock('../api', () => ({ api: datos.api, IS_MOCK: true }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ session: datos.sesion }) }));
vi.mock('../api/storage', () => ({
  loadSession: () => datos.sesion,
  isCurrentSession: (s: typeof datos.sesion) => s.family_id === datos.sesion.family_id
    && s.principal_id === datos.sesion.principal_id && s.access_token === datos.sesion.access_token
    && s.refresh_token === datos.sesion.refresh_token,
}));
vi.mock('../api/ultimoVisto', async original => ({
  ...await original<typeof import('../api/ultimoVisto')>(), useEsperaVisible: () => false,
}));
vi.mock('../api/cardSetupAttempt', () => ({ readCardSetupAttempt: () => null }));
vi.mock('../api/moneyRail', () => ({ useMoneyRail: () => ({}), canUseCardRail: () => true }));
vi.mock('../api/walletRail', () => ({ useWalletRail: () => ({ walletRailEnabled: false }) }));
vi.mock('../api/username', () => ({ useUsernameCapability: () => ({ enabled: false }) }));
vi.mock('../api/privateFeatures', () => ({ useShortfallDetailCapability: () => ({ enabled: false }) }));
vi.mock('../api/viajes', () => ({ useViajesHabilitado: () => false }));
vi.mock('../amigos/solicitudesPendientes', () => ({ publicarSolicitudesPendientes: vi.fn() }));
vi.mock('./InvitacionEnInicio', () => ({ useAceptarInvitacion: () => ({ ocupada: null, aceptar: vi.fn() }) }));
vi.mock('../components/ui', async original => ({
  ...await original<typeof import('../components/ui')>(), useToast: () => datos.toast,
}));
vi.mock('../i18n/idioma', async original => {
  const real = await original<typeof import('../i18n/idioma')>();
  return { ...real, useIdioma: () => ({ idioma: 'es', t: (s: string, ...args: unknown[]) => real.traducir(s, 'es', ...args) }) };
});

const { api } = datos;
const casos = [
  ['amigos', SocialScreen, 'getFriends', 'friends', 'amigos.amigos', 'Todavía no agregaste amigos.'],
  ['grupos', SocialScreen, 'getGroups', 'groups', 'amigos.grupos', 'Todavía no tienes grupos.'],
  ['avisos', AvisosScreen, 'getNotifications', 'notifications', 'avisos.lista', 'No tienes avisos.'],
  ['tarjetas', CardsPanel, 'getPaymentMethods', 'payment_methods', 'tarjetas.metodos', 'Todavía no guardaste ninguna tarjeta.'],
] as const;
type Caso = typeof casos[number];
type Nodo = ReactElement<{
  className?: string; children?: ReactNode; tabs?: ReactNode; disabled?: boolean;
  onClick?: () => unknown; onSelect?: (tab: string) => void; onInformacion?: () => void;
  onOpen?: () => Promise<void>; onBlock?: (id: string, quien: string) => void;
  incoming?: Array<{ userId: string }>;
  onEliminar?: () => void; onBloquear?: () => void; onConfirmar?: () => Promise<void>;
  'aria-busy'?: boolean; 'aria-describedby'?: string; 'aria-labelledby'?: string; role?: string; id?: string;
}> & { ref?: (el: { inert: boolean }) => void };

function inspeccionar(raiz: ReactNode) {
  const nodos: Nodo[] = [];
  const textos: string[] = [];
  function visitar(n: ReactNode) {
    if (Array.isArray(n)) return n.forEach(visitar);
    if (typeof n === 'string') textos.push(n.trim());
    if (!isValidElement(n)) return;
    const nodo = n as Nodo;
    nodos.push(nodo);
    visitar(nodo.props.children);
    if (isValidElement(nodo.props.tabs)) visitar(nodo.props.tabs);
  }
  visitar(raiz);
  function buscar(predicado: (n: Nodo) => boolean) {
    const n = nodos.find(predicado);
    if (!n) throw new Error('Falta el control en la vista: ' + textos.join(' '));
    return n;
  }
  const clase = (nombre: string) => buscar(n => !!n.props.className?.split(' ').includes(nombre));
  function boton(texto: string) {
    const b = buscar(n => n.type === 'button' && inspeccionar(n.props.children).textos.includes(texto));
    expect(b.props.disabled).not.toBe(true);
    return b.props.onClick!;
  }
  return { nodos, textos, buscar, clase, boton };
}
function inerte(nodo: Nodo) {
  const el = { inert: false };
  nodo.ref?.(el);
  return el.inert;
}
function fila(id: string) {
  return { id, name: id, full_name: id, bank_name: id, body: id, created_at: '2026-01-01T00:00:00Z', type: 'mesa_expired' };
}
const falla = new Error('sin conexión');
const esperar = () => new Promise<void>(resolve => setImmediate(resolve));
function pendiente() {
  let responder!: (respuesta: unknown) => void;
  let fallar!: (error: Error) => void;
  const pedido = new Promise((ok, error) => { responder = ok; fallar = error; });
  return { pedido, responder, fallar };
}
function montar([nombre, pantalla]: Caso) {
  function vista() {
    hooks.indice = 0;
    hooks.efectos = [];
    return inspeccionar(pantalla());
  }
  const primera = vista();
  const cargar = hooks.efectos[0]!;
  const limpiar: unknown = cargar();
  if (nombre === 'grupos') primera.buscar(n => !!n.props.onSelect).props.onSelect!('grupos');
  return { vista, cargar, desmontar() {
    if (typeof limpiar === 'function') limpiar();
    hooks.celdas = [];
  } };
}

beforeEach(() => {
  datos.sesion = { family_id: 'familia', principal_id: 'cuenta', access_token: 1, refresh_token: 1 };
  hooks.celdas = [];
  ultimoVisto.vaciar();
  vi.resetAllMocks();
  vi.stubGlobal('document', { body: {}, activeElement: null });
  vi.stubGlobal('HTMLElement', class {});
  vi.stubGlobal('window', { confirm: () => true });
  for (const [, , metodo, campo] of casos) api[metodo].mockResolvedValue({ [campo]: [] });
  api.getPendingInvitations.mockResolvedValue({ invitations: [] });
  api.getIncomingFriendRequests.mockResolvedValue({ requests: [] });
  api.getOutgoingFriendRequests.mockResolvedValue({ requests: [] });
});
afterEach(() => { vi.unstubAllGlobals(); ultimoVisto.vaciar(); });

for (const caso of casos) {
  const [nombre, , metodo, campo, clave, vacio] = caso;
  const error = 'No pudimos cargar tus ' + nombre + '.';
  const zona = nombre === 'avisos' ? 'avisos-lista' : nombre === 'tarjetas' ? 'pm-row' : null;
  describe('D1273 · ' + nombre, () => {
    it('sólo una respuesta vacía da vacío, incluso con dos fallas', async () => {
      api[metodo].mockRejectedValueOnce(falla).mockRejectedValueOnce(falla);
      const { vista } = montar(caso);
      for (let i = 0; i < 2; i++) {
        await esperar();
        const v = vista();
        expect(v.textos).toContain(error);
        expect(v.textos).not.toContain(vacio);
        v.boton('Reintentar')();
      }
      await esperar();
      expect(vista().textos).toContain(vacio);
      expect(vista().textos).not.toContain(error);
    });

    it('retiene la copia con reintento disponible hasta que llega la lista vigente', async () => {
      ultimoVisto.guardar(ultimoVisto.turno(), clave, [fila('anterior')]);
      api[metodo].mockRejectedValueOnce(falla).mockRejectedValueOnce(falla)
        .mockResolvedValueOnce({ [campo]: [fila('vigente')] });
      const { vista } = montar(caso);
      expect(vista().textos).toContain('anterior');
      for (let i = 0; i < 2; i++) {
        await esperar();
        const v = vista();
        expect(v.textos).toContain('anterior');
        expect(v.textos).toContain(error);
        expect(v.textos).not.toContain(vacio);
        if (zona) {
          expect(inerte(v.clase(zona))).toBe(true);
          expect(v.clase(zona).props['aria-busy']).not.toBe(true);
          expect(inspeccionar(v.clase(zona)).textos).not.toContain('Reintentar');
        }
        v.boton('Reintentar')();
        if (zona) expect(vista().clase(zona).props['aria-busy']).toBe(true);
      }
      await esperar();
      const v = vista();
      expect(v.textos).toContain('vigente');
      expect(v.textos).not.toContain('anterior');
      expect(v.textos).not.toContain(error);
      if (zona) expect(inerte(v.clase(zona))).toBe(false);
    });

    it.each(['éxito', 'falla'])('descarta el resultado anterior de la misma cuenta: %s', async final => {
      const viejo = pendiente();
      api[metodo].mockReturnValueOnce(viejo.pedido).mockResolvedValueOnce({ [campo]: [fila('vigente')] });
      const { cargar, vista } = montar(caso);
      cargar();
      await esperar();
      expect(vista().textos).toContain('vigente');
      if (final === 'éxito') viejo.responder({ [campo]: [fila('tardía')] });
      else viejo.fallar(falla);
      await esperar();
      expect(vista().textos).toContain('vigente');
      expect(vista().textos).not.toContain('tardía');
      expect(vista().textos).not.toContain(error);
      expect(ultimoVisto.leer(clave)).toEqual([fila('vigente')]);
    });
  });
}

async function prepararAccion(accion: string, vista: ReturnType<typeof montar>['vista'], quitar: ReturnType<typeof fila>) {
  if (accion === 'tarjeta') return vista().clase('back-btn').props.onClick!;
  if (accion === 'aviso') return vista().clase('aviso-borrar').props.onClick!;
  if (accion === 'grupo') {
    api.getGroup.mockResolvedValueOnce({ group: quitar, members: [] });
    await vista().clase('list-row').props.onClick!();
    vista().boton('Eliminar grupo')();
  } else {
    const amigo = vista().clase('amigo-deslizable');
    if (accion === 'quitar') amigo.props.onEliminar!();
    else {
      amigo.props.onInformacion!();
      vista().buscar(n => !!n.props.onBloquear).props.onBloquear!();
    }
  }
  return vista().buscar(n => !!n.props.onConfirmar).props.onConfirmar!;
}

it.each(['bloquear', 'quitar', 'grupo', 'tarjeta', 'aviso'])('tras confirmar %s y fallar la recarga sólo queda la otra fila', async accion => {
  const caso = accion === 'tarjeta' ? casos[3] : accion === 'aviso' ? casos[2] : accion === 'grupo' ? casos[1] : casos[0];
  const [nombre, , metodo, campo] = caso;
  const quitar = fila('A-quitar');
  api[metodo].mockResolvedValueOnce({ [campo]: [quitar, fila('B-conservar')] }).mockRejectedValueOnce(falla);
  const { vista } = montar(caso);
  await esperar();
  expect(vista().textos).toContain(quitar.id);
  if (accion === 'aviso') api.deleteNotification.mockRejectedValueOnce(new HttpError(404, null));
  const confirmar = accion === 'tarjeta' ? api.removePaymentMethod : accion === 'aviso' ? api.deleteNotification
    : accion === 'grupo' ? api.deleteGroup : accion === 'quitar' ? api.removeFriend : api.blockUser;
  const ejecutar = await prepararAccion(accion, vista, quitar);
  expect(confirmar).not.toHaveBeenCalled();
  await ejecutar();
  expect(confirmar).toHaveBeenCalledWith(quitar.id);
  await esperar();
  const v = vista();
  expect(v.textos).toContain('No pudimos cargar tus ' + nombre + '.');
  expect(v.textos).not.toContain(quitar.id);
  expect(v.textos).toContain('B-conservar');
  v.boton('Reintentar')();
  await esperar();
  expect(vista().textos).toContain(caso[5]);
});

it.each([true, false])('una invitación recién recibida sigue activa si fallan los avisos, con copia %s', async copia => {
  if (copia) ultimoVisto.guardar(ultimoVisto.turno(), 'avisos.lista', [fila('anterior')]);
  api.getNotifications.mockRejectedValueOnce(falla);
  api.getPendingInvitations.mockResolvedValueOnce({ invitations: [{ id: 'nueva', mesa_joinable: true }] });
  const { vista } = montar(casos[2]);
  await esperar();
  const v = vista();
  expect(v.textos).toContain('No pudimos cargar tus avisos.');
  expect(inerte(v.clase('inv-card'))).toBe(false);
  expect(v.boton('Sumarme')).toBeTypeOf('function');
  if (copia) {
    expect(inerte(v.clase('avisos-lista'))).toBe(true);
    expect(inerte(v.clase('avisos-actions'))).toBe(true);
  }
});

it.each([true, false])('fallan sólo las invitaciones, se espera la lista antes de mostrar el error, vacía %s', async vacia => {
  const carga = pendiente();
  ultimoVisto.guardar(ultimoVisto.turno(), 'avisos.lista', []);
  api.getNotifications.mockReturnValueOnce(carga.pedido);
  api.getPendingInvitations.mockRejectedValueOnce(falla);
  const { vista } = montar(casos[2]);
  await esperar();
  const mensaje = 'No pudimos cargar tus avisos.';
  expect(vista().textos).not.toContain(mensaje);
  carga.responder({ notifications: vacia ? [] : [fila('actual')] });
  await esperar();
  expect(vista().textos.includes(mensaje)).toBe(vacia);
  expect(vista().textos).not.toContain('No tienes avisos.');
  if (!vacia) {
    expect(vista().textos).toContain('actual');
    expect(inerte(vista().clase('avisos-lista'))).toBe(false);
  }
});

it.each([undefined, 'Detalle'])('HojaDeDecision vincula sólo descripciones presentes: %s', detalle => {
  const v = inspeccionar(HojaDeDecision({ titulo: 'Título', detalle, cancelar: 'Cancelar', onCancelar: vi.fn(), children: null }));
  const dialogo = v.buscar(n => n.props.role === 'dialog');
  expect(dialogo.props['aria-labelledby']).toBe(v.buscar(n => n.type === 'h2').props.id);
  if (detalle) {
    const p = v.buscar(n => n.type === 'p');
    expect(p.props.children).toBe(detalle);
    expect(dialogo.props['aria-describedby']).toBe(p.props.id);
  } else {
    expect(dialogo.props['aria-describedby']).toBeUndefined();
    expect(v.nodos.some(n => n.type === 'p')).toBe(false);
  }
});

for (const [accion, caso, mutacion, mensaje] of [
  ['bloquear', casos[0], api.blockUser, 'Bloqueaste a A-quitar'],
  ['quitar', casos[0], api.removeFriend, 'Amigo quitado'],
  ['grupo', casos[1], api.deleteGroup, 'Grupo eliminado'],
  ['tarjeta', casos[3], api.removePaymentMethod, 'Tarjeta eliminada'],
] as const) {
  it.each(['renovación', 'otra cuenta', 'otra familia'])('D1 y D3 · ' + accion + ' con %s durante la acción', async cambio => {
    const [, , metodo, campo] = caso;
    const quitar = fila('A-quitar');
    const filas = [quitar, fila('B-conservar')];
    const confirmacion = pendiente();
    mutacion.mockReturnValueOnce(confirmacion.pedido);
    api[metodo].mockResolvedValueOnce({ [campo]: filas });
    const { vista } = montar(caso);
    await esperar();
    const ejecutar = await prepararAccion(accion, vista, quitar);
    const fin = ejecutar();
    expect(mutacion).toHaveBeenCalledWith(quitar.id);
    datos.sesion = {
      ...datos.sesion, access_token: 2, refresh_token: 2,
      principal_id: cambio === 'otra cuenta' ? 'segunda' : 'cuenta',
      family_id: cambio === 'otra familia' ? 'nueva' : 'familia',
    };
    // La renovación puede disparar una lectura antes de que se confirme la baja.
    const vieja = pendiente();
    if (cambio === 'renovación') {
      api[metodo].mockReturnValueOnce(vieja.pedido).mockRejectedValueOnce(falla);
      vista();
      hooks.efectos[0]!();
    }
    confirmacion.responder({});
    await fin;
    await esperar();
    if (cambio !== 'renovación') {
      expect(datos.toast).not.toHaveBeenCalled();
      expect(api[metodo]).toHaveBeenCalledTimes(1);
      if (accion === 'grupo') expect(vista().textos).toContain('Eliminar grupo');
      else expect(vista().textos).toContain(quitar.id);
      return;
    }
    expect(datos.toast.mock.calls.map(llamada => llamada[0])).toEqual([mensaje]);
    expect(api[metodo]).toHaveBeenCalledTimes(3);
    vieja.responder({ [campo]: filas });
    await esperar();
    const actual = vista();
    expect(actual.textos).not.toContain(quitar.id);
    expect(actual.textos).toContain('B-conservar');
    expect(actual.textos).toContain('Reintentar');
  });
}

it('D3 · bloquear retira sólo la solicitud entrante de esa persona si la recarga falla', async () => {
  const requests = ['una', 'otra'].map(id => ({ id: 'pedido-' + id, user: { id, full_name: id, first_name: id } }));
  api.getIncomingFriendRequests.mockResolvedValueOnce({ requests }).mockRejectedValueOnce(falla);
  const { vista } = montar(casos[0]);
  await esperar();
  vista().buscar(n => !!n.props.onSelect).props.onSelect!('solicitudes');
  const panel = () => vista().buscar(n => !!n.props.onBlock).props;
  expect(panel().incoming?.map(r => r.userId)).toEqual(['una', 'otra']);
  panel().onBlock!('una', 'Una');
  await vista().buscar(n => !!n.props.onConfirmar).props.onConfirmar!();
  await esperar();
  expect(api.blockUser).toHaveBeenCalledWith('una');
  expect(panel().incoming?.map(r => r.userId)).toEqual(['otra']);
});

it.each(['éxito', 'falla'])('D2 · borrar invalida la carga anterior de avisos (%s) pero conserva las invitaciones', async fin => {
  const anterior = { notifications: [fila('borrada'), fila('conservada')] };
  const enVuelo = pendiente();
  const invitaciones = pendiente();
  api.getNotifications.mockResolvedValueOnce(anterior).mockReturnValueOnce(enVuelo.pedido);
  api.getPendingInvitations.mockResolvedValueOnce({ invitations: [] }).mockReturnValueOnce(invitaciones.pedido);
  const { vista, cargar } = montar(casos[2]);
  await esperar();
  await vista().boton('Marcar leídos')();
  expect(api.getNotifications).toHaveBeenCalledTimes(2);
  await vista().clase('aviso-borrar').props.onClick!();
  expect(vista().textos).not.toContain('borrada');
  if (fin === 'éxito') enVuelo.responder(anterior);
  else enVuelo.fallar(falla);
  invitaciones.responder({ invitations: [{ id: 'nueva', mesa_joinable: true }] });
  await esperar();
  expect(vista().textos).not.toContain('borrada');
  expect(vista().textos).toContain('conservada');
  expect(vista().textos).toContain('Sumarme');
  expect(vista().textos).not.toContain('Reintentar');
  expect(ultimoVisto.leer('avisos.lista')).toBeUndefined();
  api.getNotifications.mockResolvedValueOnce({ notifications: [fila('posterior')] });
  cargar();
  await esperar();
  expect(vista().textos).toContain('posterior');
});

it('D2 · una reconciliación de lectura pendiente tampoco repone el aviso borrado', async () => {
  const anterior = { notifications: [{ ...fila('borrada'), type: 'viaje_member_removed' }, fila('conservada')] };
  const enVuelo = pendiente();
  api.markNotificationRead.mockRejectedValueOnce(new HttpError(404, null));
  api.getNotifications.mockResolvedValueOnce(anterior).mockReturnValueOnce(enVuelo.pedido);
  const { vista } = montar(casos[2]);
  await esperar();
  const leer = vista().buscar(n => !!n.props.onOpen).props.onOpen!();
  await esperar();
  expect(api.getNotifications).toHaveBeenCalledTimes(2);
  await vista().clase('aviso-borrar').props.onClick!();
  enVuelo.responder(anterior);
  await leer;
  expect(vista().textos).not.toContain('borrada');
  expect(vista().textos).toContain('conservada');
});

it('D2 · un borrado sin confirmar no invalida la recarga en curso', async () => {
  const enVuelo = pendiente();
  api.getNotifications.mockResolvedValueOnce({ notifications: [fila('original')] }).mockReturnValueOnce(enVuelo.pedido);
  api.deleteNotification.mockRejectedValueOnce(falla);
  const { vista, cargar } = montar(casos[2]);
  await esperar();
  cargar();
  await vista().clase('aviso-borrar').props.onClick!();
  expect(vista().textos).toContain('original');
  enVuelo.responder({ notifications: [fila('original'), fila('nueva')] });
  await esperar();
  expect(vista().textos).toContain('nueva');
});

describe('D1273 · solicitudes de amistad', () => {
  const error = 'No pudimos cargar las solicitudes.';
  const requests = [{ id: 'pedido', user: { id: 'una', full_name: 'Una', first_name: 'Una' } }];
  function abrir() {
    const { vista, cargar, desmontar } = montar(casos[0]);
    vista().buscar(n => !!n.props.onSelect).props.onSelect!('solicitudes');
    const panel = () => vista().nodos.find(n => !!n.props.onBlock);
    const textos = () => {
      const lista = panel()!;
      expect(lista).toBeDefined();
      return inspeccionar((lista.type as (props: Nodo['props']) => ReactNode)(lista.props)).textos;
    };
    return { vista, cargar, panel, textos, desmontar };
  }

  it.each(['éxito', 'falla'])('mantiene el vacío confirmado mientras se actualiza y sólo lo quita ante una falla · %s', async desenlace => {
    const { cargar, vista, panel, textos } = abrir();
    await esperar();
    expect(textos()).toContain('No tienes solicitudes pendientes.');
    const segunda = pendiente();
    api.getIncomingFriendRequests.mockReturnValueOnce(segunda.pedido);
    cargar();
    await esperar();
    expect(api.getIncomingFriendRequests).toHaveBeenCalledTimes(2);
    expect(textos()).toContain('No tienes solicitudes pendientes.');
    expect(vista().textos).not.toContain(error);
    if (desenlace === 'falla') segunda.fallar(falla);
    else segunda.responder({ requests: [] });
    await esperar();
    if (desenlace === 'falla') {
      expect(panel()).toBeUndefined();
      expect(vista().textos).toContain(error);
      expect(vista().boton('Reintentar')).toBeDefined();
    } else {
      expect(textos()).toContain('No tienes solicitudes pendientes.');
      expect(vista().textos).not.toContain(error);
    }
  });

  it('al volver a Amigos muestra el vacío ya leído mientras llega la nueva lectura', async () => {
    const primera = abrir();
    await esperar();
    expect(primera.textos()).toContain('No tienes solicitudes pendientes.');
    primera.desmontar();
    const segunda = pendiente();
    api.getOutgoingFriendRequests.mockReturnValueOnce(segunda.pedido);
    const { vista, textos, panel } = abrir();
    expect(textos()).toContain('No tienes solicitudes pendientes.');
    await esperar();
    expect(api.getOutgoingFriendRequests).toHaveBeenCalledTimes(2);
    expect(textos()).toContain('No tienes solicitudes pendientes.');
    segunda.fallar(falla);
    await esperar();
    expect(vista().textos).toContain(error);
    expect(panel()).toBeUndefined();
  });

  for (const metodo of ['getIncomingFriendRequests', 'getOutgoingFriendRequests'] as const) {
    it(metodo + ' distingue la falla del vacío y recupera las dos lecturas', async () => {
      api[metodo].mockRejectedValueOnce(falla);
      const { vista, panel, textos } = abrir();
      expect(panel()).toBeUndefined();
      await esperar();
      expect(vista().clase('state-error').props.role).toBe('alert');
      expect(vista().textos).toContain(error);
      expect(panel()).toBeUndefined();
      expect(publicarSolicitudesPendientes).not.toHaveBeenCalled();
      vista().boton('Reintentar')();
      expect(panel()).toBeUndefined();
      await esperar();
      expect(api.getIncomingFriendRequests).toHaveBeenCalledTimes(2);
      expect(api.getOutgoingFriendRequests).toHaveBeenCalledTimes(2);
      expect(vista().textos).not.toContain(error);
      expect(textos()).toContain('No tienes solicitudes pendientes.');
      expect(publicarSolicitudesPendientes).toHaveBeenCalledWith(expect.anything(), 0);
    });

    it(metodo + ' conserva los datos y la burbuja si falla la actualización', async () => {
      api.getIncomingFriendRequests.mockResolvedValueOnce({ requests });
      api.getOutgoingFriendRequests.mockResolvedValueOnce({ requests: [{ id: 'recibo', requested_at: '2026-01-01' }] });
      const { vista, cargar, panel } = abrir();
      await esperar();
      api[metodo].mockRejectedValueOnce(falla);
      cargar();
      await esperar();
      expect(vista().textos).toContain(error);
      expect(panel()?.props).toMatchObject({
        incoming: [{ userId: 'una' }], outgoing: [{ requestId: 'recibo' }],
      });
      expect(publicarSolicitudesPendientes).toHaveBeenCalledTimes(1);
      expect(publicarSolicitudesPendientes).toHaveBeenCalledWith(expect.anything(), 1);
      vista().boton('Reintentar')();
      await esperar();
      expect(vista().textos).not.toContain(error);
      expect(panel()?.props).toMatchObject({ incoming: [], outgoing: [] });
    });
  }

  it.each(['cuenta', 'turno', 'época'])('descarta el fallo tardío si cambia la %s', async cambio => {
    const anterior = pendiente();
    api.getIncomingFriendRequests.mockReturnValueOnce(anterior.pedido).mockResolvedValueOnce({ requests });
    const { vista, cargar, panel } = abrir();
    if (cambio === 'cuenta') datos.sesion = { ...datos.sesion, principal_id: 'otra' };
    if (cambio === 'turno') ultimoVisto.vaciar();
    if (cambio === 'época') cargar();
    await esperar();
    anterior.fallar(falla);
    await esperar();
    expect(vista().textos).not.toContain(error);
    if (cambio === 'época') {
      expect(panel()?.props.incoming?.[0]?.userId).toBe('una');
      expect(ultimoVisto.leer('amigos.solicitudes')).toBeDefined();
    } else expect(panel()).toBeUndefined();
  });
});
