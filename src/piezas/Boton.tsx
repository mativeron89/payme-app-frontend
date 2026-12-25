import type { ButtonHTMLAttributes } from 'react';
import './boton.css';

/**
 * Los tres botones que Mati eligió el 25/12/2026, mirando las opciones sobre
 * la app real:
 *
 * - `principal` · «Naranja».
 * - `secundario` · «Relieve en todos.»
 * - `peligro` (cerrar, salir, borrar) · «B, con relieve».
 *
 * Viven en `src/piezas/` y hoy sólo los muestra el catálogo: ninguna pantalla
 * los usa todavía, así que la app no cambia. Las medidas están en `boton.css`
 * y las fija `Boton.test.tsx`.
 *
 * Presionado, apagado, foco y ocupado son una propuesta: no están ratificados.
 */
export type VarianteDeBoton = 'principal' | 'secundario' | 'peligro';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & {
  variante: VarianteDeBoton;
  /** Mientras la acción está en curso: se anuncia y no admite otro toque. */
  ocupado?: boolean;
};

export function Boton({ variante, ocupado = false, type = 'button', disabled, children, ...resto }: Props) {
  return (
    <button
      {...resto}
      type={type}
      className={`pz-boton pz-boton--${variante}`}
      disabled={disabled || ocupado || undefined}
      aria-busy={ocupado || undefined}
    >
      {children}
    </button>
  );
}
