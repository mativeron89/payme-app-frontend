import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './boton.css';

/**
 * Botón (Button) de la librería.
 *
 * - `jerarquia` · cuánto pesa en la pantalla: `principal`, `secundario`,
 *   `contorno` (outline) o `terciario` (sólo texto).
 * - `tono` · `primario` o de `peligro` (cerrar, salir, borrar).
 * - `tamano` · `grande` o `chico`, los dos que la app tiene hoy.
 *
 * Tres combinaciones son las que Mati eligió el 25/12/2026 mirando las
 * opciones sobre la app real, y conservan sus medidas:
 *
 * - principal y primario · «Naranja».
 * - secundario y primario · «Relieve en todos.»
 * - principal y de peligro · «B, con relieve», a todo el ancho (`anchoCompleto`).
 *
 * Lo demás (contorno, terciario, las otras de peligro, el tamaño chico y todos
 * los estados) es una propuesta armada con formatos que la app ya tiene.
 *
 * - `formato` · `marino` o `gris`: los dos botones más usados de la app hoy
 *   (`.btn-navy` y `.btn-ghost`), con sus medidas, que todavía no tienen lugar
 *   entre las jerarquías. Con `formato`, la jerarquía y el tono no cuentan.
 *
 * Vive en `src/piezas/` y hoy sólo la muestra el catálogo: ninguna pantalla la
 * usa todavía, así que la app no cambia. Las medidas están en `boton.css` y las
 * fija `Boton.test.tsx`.
 */
export type JerarquiaDeBoton = 'principal' | 'secundario' | 'contorno' | 'terciario';
export type TonoDeBoton = 'primario' | 'peligro';
export type TamanoDeBoton = 'grande' | 'chico';
export type FormatoDeLaApp = 'marino' | 'gris';

export type PropsDeBoton = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & {
  jerarquia?: JerarquiaDeBoton;
  tono?: TonoDeBoton;
  tamano?: TamanoDeBoton;
  /** Un formato de la app sin lugar todavía. Reemplaza a la jerarquía y al tono. */
  formato?: FormatoDeLaApp;
  /** Ocupa todo el ancho de su contenedor. */
  anchoCompleto?: boolean;
  /** Mientras la acción está en curso: se anuncia y no admite otro toque. */
  ocupado?: boolean;
  /** Un dibujo junto al texto. Es adorno: el lector de pantalla lee el texto. */
  icono?: ReactNode;
  ladoDelIcono?: 'izquierda' | 'derecha';
};

export function Boton({
  jerarquia = 'principal',
  tono = 'primario',
  tamano = 'grande',
  formato,
  anchoCompleto = false,
  ocupado = false,
  icono,
  ladoDelIcono = 'izquierda',
  type = 'button',
  disabled,
  children,
  ...resto
}: PropsDeBoton) {
  const clases = formato
    ? ['pz-boton', `pz-boton--${formato}`, `pz-boton--${tamano}`]
    : ['pz-boton', `pz-boton--${jerarquia}`, `pz-boton--${tono}`, `pz-boton--${tamano}`];
  if (anchoCompleto) clases.push('pz-boton--ancho');
  const dibujo = icono ? <span className="pz-boton__icono" aria-hidden="true">{icono}</span> : null;
  return (
    <button
      {...resto}
      type={type}
      className={clases.join(' ')}
      disabled={disabled || ocupado || undefined}
      aria-busy={ocupado || undefined}
    >
      {ladoDelIcono === 'izquierda' && dibujo}
      {children}
      {ladoDelIcono === 'derecha' && dibujo}
    </button>
  );
}
