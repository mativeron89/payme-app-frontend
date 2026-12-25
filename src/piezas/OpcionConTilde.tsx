import type { ReactNode } from 'react';
import { Icon } from '../components/Icon';
import './opcion-con-tilde.css';

/**
 * Opción con tilde (Toggle chip). Propuesta: ninguna pantalla la usa todavía.
 *
 * Sale de los botones con tilde de «Qué visitar» (inventario 11.9): se pueden
 * elegir varios a la vez y el elegido muestra una tilde y cambia de fondo.
 * Es un botón que dice si está apretado, como en la app.
 *
 * `GrupoDeOpciones` las reparte en una grilla de tres o de dos columnas y le
 * da al conjunto el nombre con el que se lee.
 */
type Props = {
  elegida: boolean;
  /** Recibe el estado nuevo: `true` si pasa a estar elegida. */
  alCambiar: (elegida: boolean) => void;
  children: ReactNode;
  apagada?: boolean;
};

export function OpcionConTilde({ elegida, alCambiar, children, apagada = false }: Props) {
  return (
    <button type="button" className="pz-opcion" aria-pressed={elegida} disabled={apagada || undefined} onClick={() => alCambiar(!elegida)}>
      {elegida && <Icon name="check" size={16} />}
      <span className="pz-opcion__texto">{children}</span>
    </button>
  );
}

type PropsDeGrupo = {
  /** Cómo se llama el grupo para el lector de pantalla. */
  nombre: string;
  columnas?: 2 | 3;
  children: ReactNode;
};

export function GrupoDeOpciones({ nombre, columnas = 3, children }: PropsDeGrupo) {
  return <div className={`pz-opciones pz-opciones--${columnas}`} role="group" aria-label={nombre}>{children}</div>;
}
