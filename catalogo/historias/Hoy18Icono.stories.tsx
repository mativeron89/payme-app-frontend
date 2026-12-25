import type { ReactNode } from 'react';
import { Icon, type IconName } from '../../src/components/Icon';
import { CuadroDeTarjeta, ICONOS_DE_LA_INVITACION, ICONOS_DE_TARJETA, type IconoDeLaInvitacion, type IconoDeTarjeta } from '../../src/components/TarjetaDeTitulo';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/18 · Ícono' };

// Los nombres del juego de íconos, en el orden en que están escritos en la app.
const JUEGO: IconName[] = ['qr', 'hash', 'home', 'users', 'users-group', 'settings', 'globe', 'bell', 'plus', 'card', 'wallet', 'receipt', 'camera', 'image', 'chart', 'pin', 'lock', 'link', 'copy', 'message', 'search', 'trash', 'eye', 'eye-off', 'share', 'download', 'menu', 'plus-circle', 'mail', 'refresh', 'store', 'bank', 'check-circle', 'check', 'warning', 'x-circle', 'party', 'dining', 'tools-kitchen-2', 'pasta', 'sushi', 'taco', 'coffee', 'briefcase', 'archive', 'cart', 'glass', 'scan', 'apple', 'clock', 'sun-rise', 'sun-high', 'sun-low', 'moon', 'help', 'map', 'arrow-up-right', 'arrow-down-left', 'minus', 'cash', 'arrow-right', 'arrow-left', 'chevron-down', 'chevron-right', 'notas', 'chevron-left', 'x', 'tres-puntos', 'star', 'star-fill', 'cubiertos', 'pencil', 'info', 'grid-dots'];
const DE_TITULO = Object.keys(ICONOS_DE_TARJETA) as IconoDeTarjeta[];
const DE_INVITACION = Object.keys(ICONOS_DE_LA_INVITACION) as IconoDeLaInvitacion[];
const TAMANOS = [24, 18, 22, 20, 16];

const grilla = { display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 12, margin: '12px 0 28px' } as const;
const celda = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '10px 4px', background: 'var(--surface)', borderRadius: 10, color: 'var(--text)', textAlign: 'center' } as const;
const rotulo = { fontSize: 11, lineHeight: 1.2, color: 'var(--text-muted)', overflowWrap: 'anywhere' } as const;
const titulo = (texto: string) => <p style={{ margin: '20px 0 0', fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--text)' }}>{texto}</p>;
const cuenta = (texto: string) => <p className="caption" style={{ marginTop: 8 }}>{texto}</p>;
const Caja = ({ fondo, children }: { fondo?: string; children: ReactNode }) => (
  <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 72, padding: 8, background: fondo ?? 'var(--surface)' }}>{children}</div>
);

export const Hoy = () => (
  <Familia titulo="18 · Ícono" nota="101 dibujos hoy según el inventario: 75 en el juego de íconos, 26 aparte para los títulos y los sueltos. Primero van todos los que tienen nombre; después, los veinte que se cruzan, con el número de la lámina.">
    {titulo(`El juego de íconos: ${JUEGO.length} nombres en el código (el inventario cuenta 75), 313 usos`)}
    <div style={grilla}>
      {JUEGO.map(nombre => (
        <div key={nombre} style={celda}>
          <Icon name={nombre} size={24} />
          <span style={rotulo}>{nombre}</span>
        </div>
      ))}
    </div>

    {titulo(`Los de los títulos, con su cuadro: ${DE_TITULO.length + DE_INVITACION.length} nombres en el código (el inventario cuenta 26). El último es el de cierre, el único naranja`)}
    <div style={grilla}>
      {DE_TITULO.map(nombre => (
        <div key={nombre} style={celda}>
          <CuadroDeTarjeta icono={nombre} />
          <span style={rotulo}>{nombre}</span>
        </div>
      ))}
      {DE_INVITACION.map(nombre => (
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

    {titulo('El mismo dibujo en los cinco tamaños más usados, de 17')}
    <div style={{ ...grilla, gridTemplateColumns: 'repeat(5, 1fr)' }}>
      {TAMANOS.map(t => (
        <div key={t} style={celda}>
          <Icon name="receipt" size={t} />
          <span style={rotulo}>{t}</span>
        </div>
      ))}
    </div>

    <Muestra n={1} nombre="Cerrar: cruz chica gris" donde="Hojas: de la mesa, de monedas, de avisos" decision="Sin decisión encontrada">
      <Caja><button type="button" className="sheet-close" aria-label="Cerrar">✕</button></Caja>
      {cuenta('Es una letra, no un dibujo.')}
    </Muestra>

    <Muestra n={2} nombre="Cerrar: cruz grande" donde="Tu mesa · la guía" decision="Sin decisión encontrada">
      <Caja><button type="button" className="guia-cerrar" aria-label="Cerrar guía"><Icon name="x" size={20} /></button></Caja>
      {cuenta('Del juego, a 20.')}
    </Muestra>

    <Muestra n={3} nombre="Cerrar: cruz gruesa" donde="Ticket · la explicación de una opción" decision="Sin decisión encontrada">
      <Caja>
        <div style={{ position: 'relative', width: 52, height: 52 }}>
          <button type="button" className="ayuda-opcion-cerrar" aria-label="Cerrar la explicación"><Icon name="x" size={20} /></button>
        </div>
      </Caja>
      {cuenta('Del juego, a 20, con el trazo de siempre. No se ubicó en el código la cruz de trazo grueso que muestra la lámina.')}
    </Muestra>

    <Muestra n={4} nombre="Quitar: cruz roja" donde="Inicio · la tarjeta del tutorial" decision="Sin decisión encontrada">
      <Caja>
        <div style={{ position: 'relative', width: 48, height: 48 }}>
          <button type="button" className="tarjeta-tutorial-quitar" aria-label="Quitar el tutorial de Inicio"><Icon name="x" size={18} /></button>
        </div>
      </Caja>
      {cuenta('Del juego, a 18, con el trazo engrosado a 2,6.')}
    </Muestra>

    <Muestra n={5} nombre="Quitar: cruz azul" donde="Qué visitar · una parada" decision="Sin decisión encontrada">
      <Caja>
        <ol className="visita-lista" style={{ padding: 0 }}>
          <li style={{ display: 'block', padding: 0 }}><button type="button" aria-label="Quitar Museo de Arte"><Icon name="x" size={18} /></button></li>
        </ol>
      </Caja>
      {cuenta('Del juego, a 18.')}
    </Muestra>

    <Muestra n={6} nombre="Quitar: tacho" donde="Avisos" decision="D178">
      <Caja><button type="button" className="aviso-borrar" aria-label="Borrar notificación"><Icon name="trash" size={18} /></button></Caja>
      {cuenta('Del juego, a 18. En otras pantallas va a 16 y a 20.')}
    </Muestra>

    <Muestra n={7} nombre="Volver: flecha simple" donde="La mayoría de las pantallas" decision="D1094">
      <Caja fondo="var(--navy)"><button type="button" className="hdr-back" aria-label="Volver"><Icon name="chevron-left" size={20} /></button></Caja>
    </Muestra>

    <Muestra n={8} nombre="Volver: flecha en círculo" donde="Mesa cerrada y dos pantallas más" decision="Sin decisión encontrada (es el anterior)">
      <Caja>
        <button type="button" className="back-btn" aria-label="Volver"><span aria-hidden="true">←</span></button>
      </Caja>
      {cuenta('Es una letra, no un dibujo.')}
    </Muestra>

    <Muestra n={9} nombre="Volver: con la palabra" donde="Escanear · la cámara" decision="Sin decisión encontrada">
      <Caja fondo="#000">
        <button type="button" className="camara-volver"><Icon name="arrow-left" size={20} />Volver</button>
      </Caja>
    </Muestra>

    <Muestra n={10} nombre="Volver: casita" donde="Crear mesa · Perfil" decision="D1103">
      <Caja fondo="var(--navy)"><button type="button" className="hdr-back" aria-label="Inicio"><Icon name="home" size={20} /></button></Caja>
    </Muestra>

    <Muestra n={11} nombre="Seguir: flecha larga" donde="Más · Configuración" decision="Sin decisión encontrada">
      <Caja><span aria-hidden="true" style={{ color: 'var(--navy)', lineHeight: 0 }}><Icon name="arrow-right" size={16} /></span></Caja>
    </Muestra>

    <Muestra n={12} nombre="Seguir: flecha simple" donde="Viaje · filas de Notas e Itinerario" decision="D290">
      <Caja><Icon name="chevron-right" size={18} className="nts-fila-chev" /></Caja>
      {cuenta('Del juego, a 18, con el trazo engrosado a 2,2.')}
    </Muestra>

    <Muestra n={13} nombre="Seguir: flecha abajo" donde="Mesas · una mesa del historial" decision="D1062">
      <Caja><span className="hist-chevron" aria-hidden="true"><Icon name="chevron-down" size={20} /></span></Caja>
    </Muestra>

    <Muestra n={14} nombre="Seguir: flecha que no se ve" donde="Amigos · Grupos" decision="Sin decisión encontrada. Gris claro sobre blanco: 1,48 a 1">
      <Caja><span style={{ color: 'var(--gray-b)' }}>→</span></Caja>
      {cuenta('Es una letra, no un dibujo.')}
    </Muestra>

    <Muestra n={15} nombre="Seguir: flecha en diagonal" donde="Qué visitar · abrir el mapa" decision="Sin decisión encontrada">
      <Caja>
        <ol className="visita-lista" style={{ padding: 0 }}>
          <li style={{ display: 'block', padding: 0 }}><a>Museo de Arte <span aria-hidden="true">↗</span></a></li>
        </ol>
      </Caja>
      {cuenta('Es una letra, no un dibujo. El juego tiene otra flecha en diagonal, que hoy no se usa aquí.')}
    </Muestra>

    <Muestra n={16} nombre="Configuración: un sol" donde="Títulos de Configuración del viaje, Más y Configuración" decision="D285 (la tarjeta)">
      <Caja><CuadroDeTarjeta icono="engranaje" /></Caja>
      {cuenta('En el código se llama engranaje y se ve como un sol.')}
    </Muestra>

    <Muestra n={17} nombre="Configuración: engranaje" donde="Barra de abajo · Más" decision="D692, D846">
      <Caja>
        <button type="button" className="appbar-item ">
          <span className="appbar-icono"><Icon name="settings" size={24} /></span>
          <span className="appbar-label">Más</span>
        </button>
      </Caja>
    </Muestra>

    <Muestra n={18} nombre="Ayuda: signo en círculo" donde="Crear mesa · ¿Cómo dividen?" decision="D366">
      <Caja>
        <div style={{ position: 'relative', width: 52, height: 52 }}>
          <button type="button" className="ayuda-opcion-boton" style={{ top: 4, right: 4 }} aria-label="Qué es por consumo">
            <span className="ayuda-opcion-signo" aria-hidden="true">?</span>
          </button>
        </div>
      </Caja>
      {cuenta('Es una letra dentro de un círculo. El juego tiene un dibujo de ayuda que no se usa aquí.')}
    </Muestra>

    <Muestra n={19} nombre="Dibujo: emoji" donde="Amigos · Grupos" decision="Sin decisión encontrada">
      <Caja><div className="group-ico" aria-hidden="true">👥</div></Caja>
      {cuenta('Es un emoji que guarda cada grupo, no un dibujo de la app.')}
    </Muestra>

    <Muestra n={20} nombre="Dibujo: letra" donde="Viaje · el cuadro del título, sin foto" decision="D255 (foto del viaje)">
      <Caja><span className="title-card-cuadro vj-cuadro" style={{ background: '#0F766E' }} aria-hidden="true">C</span></Caja>
      {cuenta('La inicial del viaje sobre uno de los seis colores de viaje.')}
    </Muestra>
  </Familia>
);
