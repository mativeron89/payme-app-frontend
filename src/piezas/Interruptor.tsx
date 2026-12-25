import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import './interruptor.css';

/**
 * Interruptor (Switch). Propuesta: ninguna pantalla lo usa todavía.
 *
 * Sale del interruptor de «Mostrar en Inicio» (inventario 11.7, D1230): riel
 * de 48 × 28 dentro de un área de 48 × 44. La app tiene otro más chico y
 * turquesa en Notificaciones (11.8, 40 × 22).
 *
 * Por dentro es una casilla con rol de interruptor: se enciende con la barra
 * espaciadora y se lee «encendido» o «apagado» junto con su etiqueta.
 */
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role' | 'className' | 'children'> & {
  etiqueta: ReactNode;
  /** Renglón gris debajo de la etiqueta; se lee junto con el interruptor. */
  descripcion?: ReactNode;
};

export function Interruptor({ etiqueta, descripcion, ...resto }: Props) {
  const idDeLaDescripcion = useId();
  return (
    <label className="pz-interruptor">
      <span className="pz-interruptor__texto">
        <span className="pz-interruptor__etiqueta">{etiqueta}</span>
        {descripcion && <span className="pz-interruptor__descripcion" id={idDeLaDescripcion}>{descripcion}</span>}
      </span>
      <input
        {...resto}
        type="checkbox"
        role="switch"
        className="pz-interruptor__control"
        aria-describedby={descripcion ? idDeLaDescripcion : undefined}
      />
    </label>
  );
}
