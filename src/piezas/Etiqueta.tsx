import type { ReactNode } from 'react';
import { Icon } from '../components/Icon';
import './etiqueta.css';

/**
 * Etiqueta (Badge / Chip). Propuesta: ninguna pantalla la usa todavía.
 *
 * Tres piezas:
 *   `Etiqueta`  un estado en una píldora. Sale de los cartelitos de Viajes
 *               (inventario 12.8, 12.5, 12.3 y 12.2). La más usada hoy es otra,
 *               turquesa y de letra 11 (12.1), sin decisión. El tono `atraso`
 *               es el «+25 min» del plan de hoy (12.4, D1240), con sus medidas.
 *   `Contador`  un número en un círculo rojo. Sale del de la campana (12.10,
 *               D230 y D240), que escribe «9+» cuando pasa de nueve.
 *   `Chip`      un dato que se puede quitar con su cruz.
 */
export type TonoDeEtiqueta = 'neutra' | 'exito' | 'aviso' | 'error' | 'informacion' | 'atraso';

type PropsDeEtiqueta = {
  tono?: TonoDeEtiqueta;
  /** Dibujo antes del texto. Es decorativo: el estado lo dice el texto. */
  icono?: ReactNode;
  children: ReactNode;
};

export function Etiqueta({ tono = 'neutra', icono, children }: PropsDeEtiqueta) {
  return (
    <span className={`pz-etiqueta pz-etiqueta--${tono}`}>
      {icono && <span className="pz-etiqueta__icono" aria-hidden="true">{icono}</span>}
      {children}
    </span>
  );
}

type PropsDeContador = {
  cantidad: number;
  /** Cómo se lee completo, por ejemplo «5 sin leer». */
  nombre: string;
};

/** En cero no se dibuja. Más de nueve se escribe «9+», como en la campana. */
export function Contador({ cantidad, nombre }: PropsDeContador) {
  if (!(cantidad > 0)) return null;
  return (
    <span className="pz-contador" role="img" aria-label={nombre}>
      {cantidad > 9 ? '9+' : String(cantidad)}
    </span>
  );
}

type PropsDeChip = {
  children: ReactNode;
  /** El nombre del botón de la cruz, por ejemplo «Quitar a Luis». */
  nombreDeQuitar: string;
  alQuitar: () => void;
};

export function Chip({ children, nombreDeQuitar, alQuitar }: PropsDeChip) {
  return (
    <span className="pz-chip">
      <span className="pz-chip__texto">{children}</span>
      <button type="button" className="pz-chip__quitar" aria-label={nombreDeQuitar} onClick={alQuitar}>
        <Icon name="x" size={14} />
      </button>
    </span>
  );
}
