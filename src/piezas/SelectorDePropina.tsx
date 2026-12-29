import { useId, type KeyboardEvent } from 'react';
import { Campo } from './Campo';
import './selector-de-propina.css';

/** Los porcentajes que ofrece la app. El 0 % es una opción como las demás. */
export const PORCENTAJES_DE_PROPINA = [0, 5, 10, 15, 20] as const;

/** Lo que viene marcado de entrada (D1015). */
export const PROPINA_INICIAL = 10;

/** Un porcentaje, «monto» cuando la persona escribe los pesos, o `null` sin elegir. */
export type ValorDePropina = number | 'monto' | null;

/**
 * Selector de propina (tip selector): 0, 5, 10, 15 y 20 % y «Monto en pesos».
 *
 * Es el selector de «Propina de la mesa» de la app. Arranca en 10 % (D1015), la
 * sexta opción dice «Monto en pesos» (D905) y el 0 % se elige igual que
 * cualquier otra: elegir es obligatorio, dejar propina no. Con las flechas del
 * teclado se pasa de una opción a la otra.
 *
 * No guarda nada: avisa lo elegido con `alCambiar` y lo escrito con
 * `alCambiarMonto`. Quien lo usa pasa `PROPINA_INICIAL` como primer valor.
 */
export function SelectorDePropina({
  valor,
  alCambiar,
  monto = '',
  alCambiarMonto,
  textos,
}: {
  readonly valor: ValorDePropina;
  readonly alCambiar: (valor: number | 'monto') => void;
  /** Lo escrito en «Monto en pesos». */
  readonly monto?: string;
  readonly alCambiarMonto?: (monto: string) => void;
  /** Los textos, ya traducidos: la pieza no trae ninguno. */
  readonly textos: {
    /** «Propina de la mesa». */
    readonly titulo: string;
    /** La sexta opción: «Monto en pesos» (D905). */
    readonly monto: string;
    /** El nombre del campo para el lector de pantalla. */
    readonly nombreDelMonto: string;
  };
}) {
  const idDelTitulo = useId();

  const conFlechas = (evento: KeyboardEvent<HTMLDivElement>) => {
    const avance = ['ArrowRight', 'ArrowDown'].includes(evento.key) ? 1
      : ['ArrowLeft', 'ArrowUp'].includes(evento.key) ? -1 : 0;
    if (!avance) return;
    const opciones = [...evento.currentTarget.querySelectorAll('button')];
    const actual = opciones.findIndex((opcion) => opcion === evento.target);
    if (actual < 0) return;
    evento.preventDefault();
    opciones[(actual + avance + opciones.length) % opciones.length]?.focus();
  };

  const opcion = (clave: number | 'monto', texto: string) => {
    const elegida = valor === clave;
    return (
      <button
        key={clave}
        type="button"
        className={`pz-propina-opcion${clave === 'monto' ? ' pz-propina-opcion--monto' : ''}${elegida ? ' pz-propina-opcion--elegida' : ''}`}
        aria-pressed={elegida}
        onClick={() => alCambiar(clave)}
      >
        {texto}
      </button>
    );
  };

  return (
    <div className="pz-propina">
      <div className="pz-propina-titulo" id={idDelTitulo}>{textos.titulo}</div>
      <div className="pz-propina-opciones" role="group" aria-labelledby={idDelTitulo} onKeyDown={conFlechas}>
        {PORCENTAJES_DE_PROPINA.map((porcentaje) => opcion(porcentaje, `${porcentaje}%`))}
        {opcion('monto', textos.monto)}
      </div>
      {valor === 'monto' && (
        <div className="pz-propina-monto">
          <Campo tipo="importe" etiqueta={textos.nombreDelMonto} etiquetaOculta placeholder="0.00"
            value={monto} onChange={(evento) => alCambiarMonto?.(evento.currentTarget.value)} />
        </div>
      )}
    </div>
  );
}
