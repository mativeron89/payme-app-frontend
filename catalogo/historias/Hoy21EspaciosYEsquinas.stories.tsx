import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CuadroDeTarjeta } from '../../src/components/TarjetaDeTitulo';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/21 · Espacios y esquinas' };

// Mide la esquina de la pieza marcada tal como la deja el CSS de la app y la escribe debajo.
const Esquina = ({ veces, children }: { veces?: string; children: ReactNode }) => {
  const caja = useRef<HTMLDivElement>(null);
  const [medido, anotar] = useState('');
  useEffect(() => {
    const pieza = caja.current?.querySelector('[data-medir], [data-medir-dentro] > *');
    if (!pieza) return;
    const radio = getComputedStyle(pieza).borderTopLeftRadius;
    anotar(parseFloat(radio) > 900 ? 'píldora' : radio.replace('px', ''));
  }, []);
  return (
    <div ref={caja}>
      <div style={{ padding: 16, background: 'var(--bg)' }}>{children}</div>
      <p className="caption" style={{ marginTop: 8 }}>Esquina medida: {medido}{veces ? `. Según el inventario: ${veces}` : ''}.</p>
    </div>
  );
};
const leer = (nombre: string) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
const titulo = (texto: string) => <p style={{ margin: '12px 0 0', fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--text)' }}>{texto}</p>;
const dato = { fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--text)' } as const;
const ESPACIOS = ['--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-6', '--sp-8', '--sp-12'];
const SOMBRAS = ['--sh-1', '--sh-2', '--sh-3', '--sh-mounted', '--sh-fab', '--shadow-sm'];

export const Hoy = () => (
  <Familia titulo="21 · Espacios y esquinas" nota="20 medidas de esquina, 22 sombras y 36 medidas de espacio hoy. El sistema de diseño dice 10, 16, 22 y píldora, y 3 sombras (pendiente del OK). Las esquinas van en una pieza real, con el número de la lámina; lo medido sale del CSS de la app.">
    {titulo('Espacios con nombre: 7. Los más usados de los 36 son 12, 8, 16, 2 y 4')}
    <div style={{ display: 'grid', gap: 8 }}>
      {ESPACIOS.map(nombre => (
        <div key={nombre} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span aria-hidden="true" style={{ flex: 'none', width: `var(${nombre})`, height: 20, background: 'var(--navy)' }} />
          <span style={dato}>{leer(nombre).replace('px', '')} · {nombre}</span>
        </div>
      ))}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span aria-hidden="true" style={{ flex: 'none', width: 2, height: 20, background: 'var(--navy)' }} />
        <span style={dato}>2 · sin nombre, y es de los más usados</span>
      </div>
    </div>

    {titulo('Sombras con nombre: 6, de las 22 que se ven')}
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20, padding: 12 }}>
      {SOMBRAS.map(nombre => (
        <div key={nombre} style={{ padding: 14, background: 'var(--surface)', borderRadius: 16, boxShadow: `var(${nombre})` }}>
          <span style={dato}><b>{nombre}</b><br />{leer(nombre)}</span>
        </div>
      ))}
    </div>

    <Muestra n={1} nombre="Chica (10)" donde="Configuración · botones" decision="del sistema de diseño">
      <Esquina veces="296 veces"><button type="button" className="btn btn-ghost" data-medir>Cerrar sesión</button></Esquina>
    </Muestra>
    <Muestra n={2} nombre="12" donde="Entrar · campo" decision="Sin decisión encontrada">
      <Esquina veces="211 veces"><input className="input ingreso-input" placeholder="Nombre" readOnly data-medir /></Esquina>
    </Muestra>
    <Muestra n={3} nombre="14" donde="Mesas · cuadro del título" decision="D285">
      <Esquina veces="178 veces"><span data-medir-dentro><CuadroDeTarjeta icono="mesa" /></span></Esquina>
    </Muestra>
    <Muestra n={4} nombre="Media (16)" donde="Amigos · Invitar" decision="del sistema de diseño">
      <Esquina veces="144 veces"><div className="card" data-medir style={{ padding: 16 }}>Invitar amigos</div></Esquina>
    </Muestra>
    <Muestra n={5} nombre="18" donde="Inicio · Plan de hoy" decision="Sin decisión encontrada">
      <Esquina><section className="plan-hoy" data-medir><h3>Plan de hoy</h3></section></Esquina>
    </Muestra>
    <Muestra n={6} nombre="20" donde="Elige tu usuario" decision="Sin decisión encontrada">
      <Esquina><div className="login-card" data-medir>Elige tu usuario</div></Esquina>
    </Muestra>
    <Muestra n={7} nombre="Grande (22)" donde="Tu mesa · tarjetas" decision="D310">
      <Esquina veces="561 veces"><div className="title-card" style={{ margin: 0 }} data-medir><h1 className="title-card-title">Tu mesa</h1></div></Esquina>
    </Muestra>
    <Muestra n={8} nombre="24" donde="Hojas y barras de abajo" decision="Sin decisión encontrada">
      <Esquina><div className="vj-pie" data-medir><button type="button" className="btn btn-navy">Crear viaje</button></div></Esquina>
    </Muestra>
    <Muestra n={9} nombre="Píldora" donde="Solicitudes, etiquetas, propina" decision="del sistema de diseño">
      <Esquina veces="540 veces"><span className="vjv-chip vjv-chip-ok" data-medir>Hoy</span></Esquina>
    </Muestra>
    <Muestra n={10} nombre="8" donde="Mesa · porción" decision="Sin decisión encontrada">
      <Esquina><button type="button" className="qc-opcion on" aria-pressed="true" data-medir>Entero</button></Esquina>
    </Muestra>
    <Muestra n={11} nombre="9" donde="Configuración · idioma" decision="Sin decisión encontrada">
      <Esquina><button type="button" className="seg-btn on" data-medir>ES</button></Esquina>
    </Muestra>
    <Muestra n={12} nombre="5" donde="Viaje · casilla" decision="Sin decisión encontrada">
      <Esquina><span className="vjt-casilla" data-medir aria-hidden="true" /></Esquina>
    </Muestra>
  </Familia>
);
