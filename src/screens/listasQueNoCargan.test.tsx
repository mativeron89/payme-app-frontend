import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../api/http';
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
  sesion: { family_id: 'familia', principal_id: 'cuenta' },
  api: {
    getFriends: vi.fn(), getGroups: vi.fn(), getNotifications: vi.fn(), getPaymentMethods: vi.fn(),
    getPendingInvitations: vi.fn(), getIncomingFriendRequests: vi.fn(), getOutgoingFriendRequests: vi.fn(),
    removePaymentMethod: vi.fn(), blockUser: vi.fn(), removeFriend: vi.fn(), deleteGroup: vi.fn(),
    getGroup: vi.fn(), deleteNotification: vi.fn(), markAllNotificationsRead: vi.fn(),
  },
}));
vi.mock('../api', () => ({ api: datos.api, IS_MOCK: true }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ session: datos.sesion }) }));
vi.mock('../api/storage', () => ({ isCurrentSession: (s: unknown) => s === datos.sesion, loadSession: () => datos.sesion }));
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
  ...await original<typeof import('../components/ui')>(), useToast: () => vi.fn(),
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
  cargar();
  if (nombre === 'grupos') primera.buscar(n => !!n.props.onSelect).props.onSelect!('grupos');
  return { vista, cargar };
}

beforeEach(() => {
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

it.each(['bloquear', 'quitar', 'grupo', 'tarjeta', 'aviso'])('tras confirmar %s y fallar la recarga sólo queda la otra fila', async accion => {
  const caso = accion === 'tarjeta' ? casos[3] : accion === 'aviso' ? casos[2] : accion === 'grupo' ? casos[1] : casos[0];
  const [nombre, , metodo, campo] = caso;
  const quitar = fila('A-quitar');
  api[metodo].mockResolvedValueOnce({ [campo]: [quitar, fila('B-conservar')] }).mockRejectedValueOnce(falla);
  const { vista } = montar(caso);
  await esperar();
  expect(vista().textos).toContain(quitar.id);
  if (accion === 'tarjeta') {
    await vista().clase('back-btn').props.onClick!();
    expect(api.removePaymentMethod).toHaveBeenCalledWith(quitar.id);
  } else if (accion === 'aviso') {
    api.deleteNotification.mockRejectedValueOnce(new HttpError(404, null));
    await vista().clase('aviso-borrar').props.onClick!();
    expect(api.deleteNotification).toHaveBeenCalledWith(quitar.id);
  } else {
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
    const confirmar = accion === 'grupo' ? api.deleteGroup : accion === 'quitar' ? api.removeFriend : api.blockUser;
    expect(confirmar).not.toHaveBeenCalled();
    await vista().buscar(n => !!n.props.onConfirmar).props.onConfirmar!();
    expect(confirmar).toHaveBeenCalledWith(quitar.id);
  }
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
