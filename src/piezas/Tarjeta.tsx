import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { Icon } from '../components/Icon';
import './tarjeta.css';

/**
 * Tarjeta: la caja blanca donde vive el contenido de una pantalla.
 *
 * Sale de `.card`, el formato de tarjeta más usado de la app (inventario 7
 * n.º 1, D310). Con `relleno={false}` el contenido llega al borde, que es como
 * van las listas de filas.
 */
export function Tarjeta({
  relleno = true,
  children,
  ...resto
}: Omit<HTMLAttributes<HTMLDivElement>, 'className'> & {
  /** Deja 16 px entre el borde y el contenido. */
  readonly relleno?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div {...resto} className={`pz-tarjeta${relleno ? ' pz-tarjeta--con-relleno' : ''}`}>
      {children}
    </div>
  );
}

/**
 * Tarjeta de mesa abierta: restaurante, importe, avance y vencimiento.
 *
 * Junta dos formatos de la app que hoy van separados: la fila de la mesa en
 * tarjeta suelta de «Mesas» (inventario 9 n.º 5, D1062) y la barra de avance con
 * el vencimiento de la tarjeta de título de la mesa (6 n.º 3, D469). Es un solo
 * botón: la barra es un adorno, porque el avance ya está escrito al lado.
 */
export function TarjetaDeMesa({
  restaurante,
  importe,
  avance,
  detalleDelAvance,
  vencimiento,
  ...resto
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children' | 'type'> & {
  readonly restaurante: string;
  /** El total de la mesa, ya con su signo de pesos. */
  readonly importe: string;
  /** De 0 a 100: cuánto de la mesa ya se eligió. */
  readonly avance: number;
  /** El avance en palabras: «Elegido $320 de $840». */
  readonly detalleDelAvance: string;
  /** «Vence en 5 h». */
  readonly vencimiento: string;
}) {
  const ancho = Math.min(100, Math.max(0, Math.round(avance)));
  return (
    <button {...resto} type="button" className="pz-tarjeta pz-tarjeta-mesa">
      <span className="pz-tarjeta-mesa-cabeza">
        <span className="pz-tarjeta-mesa-restaurante">{restaurante}</span>
        <span className="pz-tarjeta-mesa-importe">{importe}</span>
        <Icon name="chevron-right" size={20} className="pz-tarjeta-mesa-flecha" />
      </span>
      <span className="pz-tarjeta-mesa-barra" aria-hidden="true"><span style={{ width: `${ancho}%` }} /></span>
      <span className="pz-tarjeta-mesa-pie">
        <span>{detalleDelAvance}</span>
        <span className="pz-tarjeta-mesa-vence"><Icon name="clock" size={14} />{vencimiento}</span>
      </span>
    </button>
  );
}

/**
 * Tarjeta de viaje: la insignia, el nombre, el balance de la persona y, si el
 * viaje está abierto, el botón para cargar un gasto.
 *
 * Sale de la tarjeta del viaje en Inicio (inventario 7 n.º 2, D275 y D291).
 * Son dos botones separados por una línea: abrir el viaje y cargar un gasto.
 */
export function TarjetaDeViaje({
  nombre,
  inicial,
  balance,
  tono,
  alAbrir,
  gasto,
}: {
  readonly nombre: string;
  /** La letra de la insignia. */
  readonly inicial: string;
  /** El balance ya escrito: «−$542», «+$120», «$0». */
  readonly balance: string;
  /** El signo del balance, que decide su color. */
  readonly tono: 'a-favor' | 'cero' | 'deuda';
  readonly alAbrir: () => void;
  /**
   * El botón «Gasto»: su texto, su nombre para el lector de pantalla (que nombra
   * al viaje) y lo que hace, ya traducidos. Sin él (viaje cerrado) no se dibuja.
   */
  readonly gasto?: { readonly etiqueta: string; readonly nombre: string; readonly alTocar: () => void };
}) {
  return (
    <div className="pz-tarjeta-viaje">
      <button type="button" className="pz-tarjeta-viaje-cuerpo" onClick={alAbrir}>
        <span className="pz-tarjeta-viaje-insignia" aria-hidden="true">{inicial}</span>
        <span className="pz-tarjeta-viaje-texto">
          <span className="pz-tarjeta-viaje-nombre">{nombre}</span>
          <span className={`pz-tarjeta-viaje-balance pz-tarjeta-viaje-balance--${tono}`}>{balance}</span>
        </span>
      </button>
      {gasto && (
        <>
          <span className="pz-tarjeta-viaje-divisor" aria-hidden="true" />
          <button type="button" className="pz-tarjeta-viaje-gasto" aria-label={gasto.nombre} onClick={gasto.alTocar}>
            <Icon name="plus" size={22} />
            <span>{gasto.etiqueta}</span>
          </button>
        </>
      )}
    </div>
  );
}
