import type { ReactNode } from 'react';
import { Icon } from '../../src/components/Icon';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/16 · Barra de abajo' };

// El pie de una pantalla: la barra de la app se apoya en el borde de abajo de este marco.
const Pie = ({ alto, children }: { alto: number; children: ReactNode }) => (
  <div style={{ position: 'relative', height: alto, overflow: 'hidden', background: 'var(--bg)', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
    {children}
  </div>
);
const boton = (rotulo: string, icono: 'home' | 'receipt' | 'users' | 'settings', activo: boolean, burbuja: boolean) => (
  <button type="button" className={activo ? 'appbar-item on' : 'appbar-item '} aria-current={activo ? 'page' : undefined}>
    {activo && <span className="appbar-tick" aria-hidden="true" />}
    <span className="appbar-icono">
      <Icon name={icono} size={24} />
      {burbuja && <span className="appbar-burbuja" aria-hidden="true">1</span>}
    </span>
    <span className="appbar-label">{rotulo}</span>
  </button>
);
const barra = (activo: boolean, centro: ReactNode) => (
  <nav className="appbar" aria-label="Navegación principal">
    {boton('Inicio', 'home', activo, false)}
    {boton('Mesas', 'receipt', false, false)}
    {centro}
    {boton('Amigos', 'users', false, true)}
    {boton('Más', 'settings', false, false)}
  </nav>
);
const circulo = (guia: 'camara' | 'continuar', rotulo: string, icono: 'camera' | 'arrow-right') => (
  <button type="button" className="appbar-center" data-guia={guia} aria-label={rotulo}>
    <span className="appbar-fab" aria-hidden="true">
      <Icon name={icono} size={24} />
    </span>
    <span className="appbar-label">{rotulo}</span>
  </button>
);
const botonAncho = (
  <div className="appbar-accion">
    <button type="button" className="btn btn-navy appbar-continuar" data-guia="continuar">Continuar</button>
  </div>
);

export const Hoy = () => (
  <Familia titulo="16 · Barra de abajo" nota="7 formatos hoy. Lo decidido: cuatro ítems y el círculo de Escanear de 64 (D846).">
    <Muestra n={1} nombre="Con el círculo Escanear" donde="Inicio y la mayoría de las pantallas" decision="D846, D694, D1023, D1129" fondo="var(--surface)">
      <Pie alto={150}>
        <div className="appbar-block">{barra(true, circulo('camara', 'Escanear', 'camera'))}</div>
      </Pie>
    </Muestra>

    <Muestra n={2} nombre="Con el círculo Continuar" donde="Crear mesa · Mesa, al entrar" decision="D687, D1135. Mide 56 y no 64, y usa el otro naranja" fondo="var(--surface)">
      <Pie alto={150}>
        <div className="appbar-block">{barra(false, circulo('continuar', 'Continuar', 'arrow-right'))}</div>
      </Pie>
    </Muestra>

    <Muestra n={3} nombre="Con botón ancho" donde="Mesa · Tu mesa" decision="D845" fondo="var(--surface)">
      <Pie alto={190}>
        <div className="appbar-block appbar-block--accion-ancha">
          {botonAncho}
          {barra(false, null)}
        </div>
      </Pie>
    </Muestra>

    <Muestra n={4} nombre="Con monto y botón ancho" donde="Mesa · Tu mesa, con platos elegidos" decision="D845" fondo="var(--surface)">
      <Pie alto={260}>
        <div className="appbar-block appbar-block--accion-ancha">
          <div className="appbar-above">
            <div className="mi-parte" aria-live="polite" aria-atomic="true">
              <span className="mi-parte-lbl">
                Mi parte
                <span className="mi-parte-platos"> · 1 plato</span>
              </span>
              <span className="mi-parte-amt">$183.39</span>
            </div>
          </div>
          {botonAncho}
          {barra(false, null)}
        </div>
      </Pie>
    </Muestra>

    <Muestra n={5} nombre="Sólo un botón" donde="Viajes · Crear viaje, Qué visitar, Agregar gasto" decision="Sin decisión encontrada" fondo="var(--surface)">
      <Pie alto={130}>
        <div className="vj-pie">
          <button type="button" className="btn btn-navy" disabled>Crear viaje</button>
        </div>
      </Pie>
    </Muestra>

    <Muestra n={6} nombre="Monto y botón" donde="Viaje · Ticket" decision="Sin decisión encontrada" fondo="var(--surface)">
      <Pie alto={190}>
        <div className="vj-pie">
          <div className="vjt-pie-fila">
            <span className="vjt-crece">
              <span className="vjt-pie-rotulo">Te toca</span>
              <span className="vjt-sub">Total del ticket $2,200</span>
            </span>
            <span className="vjt-monto vjt-monto--grande">$530</span>
          </div>
          <button type="button" className="btn btn-navy">Listo</button>
        </div>
      </Pie>
    </Muestra>

    <Muestra n={7} nombre="Vieja, con borde" donde="Mesa cerrada" decision="Sin decisión encontrada" fondo="var(--surface)">
      <Pie alto={110}>
        <div className="action-bar">
          <button type="button" className="btn btn-navy">
            <Icon name="home" size={16} className="ico-inline" /> Inicio
          </button>
        </div>
      </Pie>
    </Muestra>
  </Familia>
);
