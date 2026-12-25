import type { ReactNode } from 'react';
import './punto-de-novedad.css';

/**
 * Punto de novedad (Notification dot). Propuesta: ninguna pantalla lo usa
 * todavía.
 *
 * Sale del punto naranja de «Hay notas nuevas» en la fila de Notas de un viaje
 * (inventario 12.13, D290): avisa que hay algo nuevo sin decir cuánto.
 *
 * Con `nombre` se lee como una imagen; sin él es adorno. Con `sobre` se cuelga
 * de la esquina de lo que envuelve, por ejemplo un ícono.
 */
type Props = {
  /** Lo que lee el lector de pantalla, por ejemplo «Hay notas nuevas». */
  nombre?: string;
  /** Lo cuelga de la esquina de arriba a la derecha de `children`. */
  sobre?: boolean;
  children?: ReactNode;
};

export function PuntoDeNovedad({ nombre, sobre = false, children }: Props) {
  const lectura = nombre ? { role: 'img' as const, 'aria-label': nombre } : { 'aria-hidden': true as const };
  if (!sobre) return <span className="pz-punto" {...lectura} />;
  return (
    <span className="pz-punto-sobre">
      {children}
      <span className="pz-punto pz-punto--esquina" {...lectura} />
    </span>
  );
}
