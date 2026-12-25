import type { ReactNode } from 'react';
import './radio.css';

/**
 * Radio (Radio button). Propuesta: ninguna pantalla lo usa todavía.
 *
 * Sale del punto turquesa de «¿Cómo dividen?» (inventario 11.5), que la app
 * muestra en tarjeta. La app tiene además el punto azul del navegador en
 * «¿Dónde?» (11.6).
 *
 * Por dentro son radios reales con un mismo nombre: las flechas del teclado
 * pasan de una opción a otra y el grupo se lee con su pregunta.
 */
export type OpcionDeRadio = {
  valor: string;
  etiqueta: ReactNode;
  /** Renglón gris debajo de la etiqueta. */
  descripcion?: ReactNode;
  /** Dibujo de la tarjeta. Sólo se muestra con `enTarjeta`. */
  icono?: ReactNode;
  apagada?: boolean;
};

type Props = {
  /** El nombre que comparten los radios del grupo en el formulario. */
  nombre: string;
  /** La pregunta del grupo. */
  leyenda: string;
  /** La pregunta se lee pero no se ve (cuando ya está escrita arriba). */
  leyendaOculta?: boolean;
  opciones: readonly OpcionDeRadio[];
  valor: string | null;
  alCambiar: (valor: string) => void;
  /** Cada opción como tarjeta, igual que en «¿Cómo dividen?». */
  enTarjeta?: boolean;
  apagado?: boolean;
};

export function Radio({ nombre, leyenda, leyendaOculta = false, opciones, valor, alCambiar, enTarjeta = false, apagado = false }: Props) {
  return (
    <fieldset className={enTarjeta ? 'pz-radio pz-radio--tarjeta' : 'pz-radio'} disabled={apagado || undefined}>
      <legend className={leyendaOculta ? 'pz-radio__leyenda pz-radio__leyenda--oculta' : 'pz-radio__leyenda'}>{leyenda}</legend>
      {opciones.map((opcion) => (
        <label key={opcion.valor} className="pz-radio__opcion">
          <input
            type="radio"
            className="pz-radio__control"
            name={nombre}
            value={opcion.valor}
            checked={opcion.valor === valor}
            disabled={opcion.apagada || undefined}
            onChange={() => alCambiar(opcion.valor)}
          />
          <span className="pz-radio__punto" aria-hidden="true" />
          {enTarjeta && opcion.icono && <span className="pz-radio__icono" aria-hidden="true">{opcion.icono}</span>}
          <span className="pz-radio__texto">
            <span className="pz-radio__etiqueta">{opcion.etiqueta}</span>
            {opcion.descripcion && <span className="pz-radio__descripcion">{opcion.descripcion}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
