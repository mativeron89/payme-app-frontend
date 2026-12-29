import type { ReactNode } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Interruptor } from './Interruptor';
import './fila-de-lista.css';

/**
 * Fila de lista: un renglón con su nombre y, a los lados, lo que haga falta.
 *
 * Sale de `.list-row`, la fila más usada de la app (inventario 9 n.º 1). Según
 * lo que hace cambia lo que es: con `onClick` es un botón, con `interruptor`
 * lleva el `Interruptor` de la librería, con el título y el detalle como su
 * etiqueta (se enciende tocando el texto o el interruptor), y sin ninguno de
 * los dos es un renglón quieto.
 *
 * Las filas van una debajo de otra dentro de una `Tarjeta` sin relleno; la
 * línea que las separa la pone la fila, salvo en la última.
 */
export function FilaDeLista({
  titulo,
  detalle,
  icono,
  avatar,
  importe,
  flecha = false,
  interruptor,
  derecha,
  apagada = false,
  onClick,
}: {
  readonly titulo: string;
  /** Segundo renglón, en gris. */
  readonly detalle?: string;
  /** Ícono a la izquierda. */
  readonly icono?: IconName;
  /** El avatar de una persona a la izquierda. Con avatar no se dibuja el ícono. */
  readonly avatar?: ReactNode;
  /** Importe a la derecha, ya con su signo de pesos. */
  readonly importe?: string;
  /** Flecha a la derecha: la fila lleva a otra pantalla. */
  readonly flecha?: boolean;
  /** Interruptor a la derecha. El título y el detalle pasan a ser su etiqueta. */
  readonly interruptor?: { readonly activo: boolean; readonly alCambiar: (activo: boolean) => void };
  /** Cualquier otra cosa a la derecha. */
  readonly derecha?: ReactNode;
  /** No disponible por ahora: se ve más clara y no responde. */
  readonly apagada?: boolean;
  /** Con acción, la fila es un botón. */
  readonly onClick?: () => void;
}) {
  const dibujo = avatar
    ? <span className="pz-fila-avatar">{avatar}</span>
    : icono && <span className="pz-fila-icono"><Icon name={icono} size={16} /></span>;
  const clase = (base: string) => (apagada ? `${base} pz-fila--apagada` : base);
  if (interruptor) {
    return (
      <div className={clase('pz-fila pz-fila--interruptor')}>
        {dibujo}
        <div className="pz-fila-ocupa">
          <Interruptor etiqueta={titulo} descripcion={detalle} checked={interruptor.activo} disabled={apagada}
            onChange={(evento) => interruptor.alCambiar(evento.currentTarget.checked)} />
        </div>
      </div>
    );
  }
  const contenido = (
    <>
      {dibujo}
      <span className="pz-fila-texto">
        <span className="pz-fila-titulo">{titulo}</span>
        {detalle && <span className="pz-fila-detalle">{detalle}</span>}
      </span>
      {importe && <span className="pz-fila-importe">{importe}</span>}
      {derecha}
      {flecha && <Icon name="arrow-right" size={16} className="pz-fila-flecha" />}
    </>
  );
  if (onClick) return <button type="button" className={clase('pz-fila pz-fila--boton')} disabled={apagada} onClick={onClick}>{contenido}</button>;
  return <div className={clase('pz-fila')} aria-disabled={apagada || undefined}>{contenido}</div>;
}
