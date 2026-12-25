import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './boton-de-icono.css';

/**
 * Botón de ícono (Icon button) de la librería: un dibujo sin texto.
 *
 * - `nombre` · lo que lee el lector de pantalla. Es obligatorio: sin texto a la
 *   vista, es lo único que dice qué hace el botón.
 * - `icono` · el dibujo. Es adorno: hereda el color del botón.
 * - `tono` · `neutro` (el color del texto), `tenue` (el gris de apoyo), de
 *   `peligro` (quitar o borrar) o `sobreOscuro` (blanco, para el encabezado).
 *
 * Siempre mide 44 por 44, el mínimo para tocar de la app, aunque el dibujo sea
 * más chico.
 *
 * Mati todavía no eligió ninguno: todo sale de los botones de ícono que la app
 * ya tiene, y `BotonDeIcono.test.tsx` fija de cuál sale cada valor. Ninguna
 * pantalla lo usa todavía: lo muestra el catálogo.
 */
export type TonoDeBotonDeIcono = 'neutro' | 'tenue' | 'peligro' | 'sobreOscuro';

export type PropsDeBotonDeIcono = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children' | 'aria-label'> & {
  nombre: string;
  icono: ReactNode;
  tono?: TonoDeBotonDeIcono;
};

export function BotonDeIcono({ nombre, icono, tono = 'neutro', type = 'button', ...resto }: PropsDeBotonDeIcono) {
  return (
    <button {...resto} type={type} className={`pz-boton-icono pz-boton-icono--${tono}`} aria-label={nombre}>
      {icono}
    </button>
  );
}
