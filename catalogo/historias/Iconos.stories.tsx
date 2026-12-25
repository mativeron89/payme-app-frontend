import { Icon, type IconName } from '../../src/components/Icon';
import { CuadroDeTarjeta, ICONOS_DE_LA_INVITACION, ICONOS_DE_TARJETA, type IconoDeLaInvitacion, type IconoDeTarjeta } from '../../src/components/TarjetaDeTitulo';

export default {
  title: 'Fundamentos/Íconos',
  parameters: {
    descripcion: 'Los dibujos de la app: el juego de íconos, sus tamaños y los que van en el cuadro de la tarjeta de título. Los nombres van en inglés porque son los que usa el código.',
  },
};

// Los nombres del juego de íconos, en el orden en que están escritos en la app.
const JUEGO: IconName[] = ['qr', 'hash', 'home', 'users', 'users-group', 'settings', 'globe', 'bell', 'plus', 'card', 'wallet', 'receipt', 'camera', 'image', 'chart', 'pin', 'lock', 'link', 'copy', 'message', 'search', 'trash', 'eye', 'eye-off', 'share', 'download', 'menu', 'plus-circle', 'mail', 'refresh', 'store', 'bank', 'check-circle', 'check', 'warning', 'x-circle', 'party', 'dining', 'tools-kitchen-2', 'pasta', 'sushi', 'taco', 'coffee', 'briefcase', 'archive', 'cart', 'glass', 'scan', 'apple', 'clock', 'sun-rise', 'sun-high', 'sun-low', 'moon', 'help', 'map', 'arrow-up-right', 'arrow-down-left', 'minus', 'cash', 'arrow-right', 'arrow-left', 'chevron-down', 'chevron-right', 'notas', 'chevron-left', 'x', 'tres-puntos', 'star', 'star-fill', 'cubiertos', 'pencil', 'info', 'grid-dots'];
const DE_TITULO = Object.keys(ICONOS_DE_TARJETA) as IconoDeTarjeta[];
const DE_INVITACION = Object.keys(ICONOS_DE_LA_INVITACION) as IconoDeLaInvitacion[];
const TAMANOS = [24, 22, 20, 18, 16];

const grilla = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 12 } as const;
const celda = {
  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '12px 4px', border: '1px solid #cbd5e1',
  borderRadius: 12, background: '#fff', color: 'var(--text)', textAlign: 'center',
} as const;
const rotulo = { fontFamily: 'var(--font-body)', fontSize: 12, lineHeight: 1.2, color: '#334155', overflowWrap: 'anywhere' } as const;

export const JuegoDeIconos = {
  name: 'Juego de íconos',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 18: el juego de íconos propio de la app, de trazo fino sobre una grilla de 24, con 313 usos. Cada dibujo va con su nombre.',
    nota: 'El inventario cuenta 75 dibujos y la app tiene hoy ' + JUEGO.length + ' nombres.',
  },
  render: () => (
    <div style={grilla}>
      {JUEGO.map(nombre => (
        <div key={nombre} style={celda}>
          <Icon name={nombre} size={24} />
          <span style={rotulo}>{nombre}</span>
        </div>
      ))}
    </div>
  ),
};

export const Tamanos = {
  name: 'Tamaños',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 18: la app muestra los íconos en 17 tamaños. Estos son los cinco más usados.',
  },
  render: () => (
    <div style={grilla}>
      {TAMANOS.map(tamano => (
        <div key={tamano} style={celda}>
          <Icon name="receipt" size={tamano} />
          <span style={rotulo}>{tamano}</span>
        </div>
      ))}
    </div>
  ),
};

export const DeLaTarjetaDeTitulo = {
  name: 'De la tarjeta de título',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 18 y D285 (la tarjeta de título): dibujos aparte, que sólo van dentro del cuadro azul de esa tarjeta. El último es el de cierre, el único naranja.',
    nota: 'El inventario cuenta 26 y la app tiene hoy ' + (DE_TITULO.length + DE_INVITACION.length) + ' nombres. El que se llama «engranaje» se ve como un sol.',
  },
  render: () => (
    <div style={grilla}>
      {[...DE_TITULO, ...DE_INVITACION].map(nombre => (
        <div key={nombre} style={celda}>
          <CuadroDeTarjeta icono={nombre} />
          <span style={rotulo}>{nombre}</span>
        </div>
      ))}
      <div style={celda}>
        <CuadroDeTarjeta icono="check" cierre />
        <span style={rotulo}>check, de cierre</span>
      </div>
    </div>
  ),
};
