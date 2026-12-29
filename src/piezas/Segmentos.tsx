import type { ReactNode } from 'react';
import './segmentos.css';

/**
 * Segmentos (Segmented control). Propuesta: ninguna pantalla los usa todavía.
 *
 * Una barra para elegir una sola de pocas opciones que cambia lo que se ve
 * abajo. La app tiene cuatro (inventario 8.2 a 8.5) y aquí quedan como
 * formatos de una misma pieza:
 *   `barra`     la de Estadísticas (8.3, D449): el elegido, en azul marino.
 *   `chica`     la de ES y EN (8.4).
 *   `turquesa`  la de las porciones de un plato (8.5).
 *   `burbujas`  las dos tarjetas de «Elegir a quién invitar» (8.2).
 *
 * Por dentro son radios reales con un mismo nombre: las flechas del teclado
 * pasan de un segmento a otro y el grupo se lee con su pregunta. En la app
 * cada barra se anuncia distinto (pestañas, botones apretados o radios).
 */
export type FormatoDeSegmentos = 'barra' | 'chica' | 'turquesa' | 'burbujas';

export type Segmento = {
  valor: string;
  etiqueta: ReactNode;
  /** Dibujo antes del texto. Es adorno: el lector de pantalla lee el texto. */
  icono?: ReactNode;
  apagado?: boolean;
};

type Props = {
  /** El nombre que comparten los radios del grupo en el formulario. */
  nombre: string;
  /** La pregunta del grupo. Se lee pero no se ve. */
  leyenda: string;
  segmentos: readonly Segmento[];
  valor: string | null;
  alCambiar: (valor: string) => void;
  formato?: FormatoDeSegmentos;
  apagado?: boolean;
};

export function Segmentos({ nombre, leyenda, segmentos, valor, alCambiar, formato = 'barra', apagado = false }: Props) {
  return (
    <fieldset className={`pz-segmentos pz-segmentos--${formato}`} disabled={apagado || undefined}>
      <legend className="pz-segmentos__leyenda">{leyenda}</legend>
      <div className="pz-segmentos__barra">
        {segmentos.map((segmento) => (
          <label key={segmento.valor} className="pz-segmento">
            <input
              type="radio"
              className="pz-segmento__control"
              name={nombre}
              value={segmento.valor}
              checked={segmento.valor === valor}
              disabled={segmento.apagado || undefined}
              onChange={() => alCambiar(segmento.valor)}
            />
            <span className="pz-segmento__cara">
              {segmento.icono && <span className="pz-segmento__icono" aria-hidden="true">{segmento.icono}</span>}
              <span className="pz-segmento__texto">{segmento.etiqueta}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
