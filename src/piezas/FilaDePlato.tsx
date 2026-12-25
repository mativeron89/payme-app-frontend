import type { KeyboardEvent, ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { formatMXN } from '../utils/format';
import './fila-de-plato.css';

/** Lo que comparten las tres formas de la fila. La pieza no trae textos: los pone quien la usa, ya traducidos. */
interface PartesDelPlato {
  /** El nombre del consumo, como quedó en el ticket. */
  readonly nombre: string;
  /** Las unidades de la línea. Con más de una se ve «2 ×» delante del nombre. */
  readonly cantidad?: number;
  /** El nombre completo para el lector de pantalla: plato, precio y lo que haga falta. */
  readonly nombreAccesible: string;
  /** El segundo renglón: «Lo eligió otro», «Te lo asignó AM». */
  readonly detalle?: string;
  /** Las iniciales de quienes lo eligieron, delante del detalle. Nunca un nombre completo ni un monto (D628). */
  readonly quienes?: ReactNode;
  /** El circulito que muestra el renglón del ticket (D947). Va como hermano de la fila. */
  readonly informacion?: { readonly nombre: string; readonly alTocar: () => void };
}

interface PlatoLibre extends PartesDelPlato {
  readonly estado: 'libre';
  /** El precio entero de la línea. */
  readonly centavos: number;
  /** Lo que queda cuando otro ya tomó una porción: «Queda ½». */
  readonly queda?: string;
  readonly apagada?: boolean;
  readonly alElegir: () => void;
}

interface PlatoMio extends PartesDelPlato {
  readonly estado: 'mio';
  /** Lo que dice el lector después del nombre: «Elegido». */
  readonly descripcion?: string;
  /** La porción elegida: «Entero», «½». */
  readonly porcion: string;
  /** La parte de quien mira. Sin ella no se dibuja: en partes iguales no hay pesos por plato. */
  readonly parteCentavos?: number | null;
  /** Con esto el círculo marcado suelta el plato. Sin esto es sólo dibujo. */
  readonly soltar?: { readonly nombre: string; readonly alTocar: () => void; readonly ocupado?: boolean };
  /** Con esto la píldora abre y cierra la tira de porciones. Sin esto es fija. */
  readonly porciones?: { readonly nombre: string; readonly abiertas: boolean; readonly controla?: string; readonly alAlternar: () => void };
}

interface PlatoDeOtro extends PartesDelPlato {
  readonly estado: 'otro';
  readonly centavos: number;
}

export type PropsDeFilaDePlato = PlatoLibre | PlatoMio | PlatoDeOtro;

/**
 * Fila de plato (dish row): un consumo de la mesa, para elegir lo que comió cada
 * quien.
 *
 * Tres formas, las de la app: libre (un botón con el círculo vacío), elegida por
 * quien mira (borde verde, círculo marcado, la porción y su parte) y tomada por
 * otro (candado, atenuada). Debajo de la elegida va `PorcionesDelPlato`.
 */
export function FilaDePlato(props: PropsDeFilaDePlato) {
  const { nombre, cantidad = 1, nombreAccesible, detalle, quienes, informacion } = props;
  const titulo = (clase: string) => (
    <span className="pz-plato-titulo">
      {cantidad > 1 && <span className="pz-plato-cantidad">{cantidad} ×</span>}
      <span className={clase}>{nombre}</span>
    </span>
  );
  const segundo = quienes
    ? <span className="pz-plato-quien">{quienes}{detalle && <span className="pz-plato-detalle">{detalle}</span>}</span>
    : detalle && <span className="pz-plato-detalle">{detalle}</span>;
  const cuerpo = (clase: string) => (segundo ? <span className="pz-plato-cuerpo">{titulo(clase)}{segundo}</span> : titulo(clase));

  let fila: ReactNode;
  if (props.estado === 'libre') {
    fila = (
      <button type="button" className="pz-plato pz-plato--libre" aria-pressed={false} aria-label={nombreAccesible}
        disabled={props.apagada} onClick={props.alElegir}>
        <span className="pz-plato-circulo" aria-hidden="true" />
        {cuerpo('pz-plato-nombre')}
        {props.queda && <span className="pz-plato-pildora pz-plato-pildora--fija">{props.queda}</span>}
        <span className="pz-plato-precio">{formatMXN(props.centavos)}</span>
      </button>
    );
  } else if (props.estado === 'mio') {
    const { soltar, porciones, porcion, parteCentavos } = props;
    fila = (
      <div className="pz-plato pz-plato--mio" role="group" aria-label={nombreAccesible} aria-description={props.descripcion}>
        {soltar ? (
          <button type="button" className="pz-plato-circulo pz-plato-circulo--marcado" aria-label={soltar.nombre}
            aria-pressed={true} aria-busy={soltar.ocupado || undefined} disabled={soltar.ocupado} onClick={soltar.alTocar}>
            <Icon name={soltar.ocupado ? 'clock' : 'check'} size={14} />
          </button>
        ) : (
          <span className="pz-plato-circulo pz-plato-circulo--marcado" aria-hidden="true"><Icon name="check" size={14} /></span>
        )}
        {cuerpo('pz-plato-nombre pz-plato-nombre--mio')}
        {porciones ? (
          <button type="button" className={`pz-plato-pildora${porciones.abiertas ? ' pz-plato-pildora--abierta' : ''}`}
            aria-label={porciones.nombre} aria-expanded={porciones.abiertas}
            aria-controls={porciones.abiertas ? porciones.controla : undefined} onClick={porciones.alAlternar}>
            {porcion}
            <Icon name="chevron-down" size={12} />
          </button>
        ) : (
          <span className="pz-plato-pildora pz-plato-pildora--fija">{porcion}</span>
        )}
        {parteCentavos != null && <span className="pz-plato-parte">{formatMXN(parteCentavos)}</span>}
      </div>
    );
  } else {
    fila = (
      <div className="pz-plato pz-plato--otro" role="group" aria-label={nombreAccesible}>
        <span className="pz-plato-candado" aria-hidden="true"><Icon name="lock" size={12} /></span>
        {cuerpo('pz-plato-nombre pz-plato-nombre--otro')}
        <span className="pz-plato-precio pz-plato-precio--otro">{formatMXN(props.centavos)}</span>
      </div>
    );
  }

  if (!informacion) return fila;
  return (
    <div className="pz-plato-con-informacion">
      {fila}
      <button type="button" className="pz-plato-informacion" aria-haspopup="dialog" aria-label={informacion.nombre}
        onClick={informacion.alTocar}>
        <Icon name="info" size={18} />
      </button>
    </div>
  );
}

export interface OpcionDePorcion {
  readonly valor: string;
  /** «Entero», «½», «⅓». */
  readonly etiqueta: string;
}

/**
 * La tira que se abre debajo del plato elegido: las porciones, «Dividir con…» en
 * su fila propia (D1075, D1086) y «Soltar». Empuja lo de abajo: nada flota
 * encima de otros platos.
 */
export function PorcionesDelPlato({
  id,
  nombre,
  opciones,
  elegida,
  alElegir,
  dividir,
  soltar,
}: {
  readonly id?: string;
  /** El nombre del grupo: «Porción de Pizza». */
  readonly nombre: string;
  readonly opciones: readonly OpcionDePorcion[];
  readonly elegida: string;
  readonly alElegir: (valor: string) => void;
  /** Sólo cuando el plato se puede repartir. */
  readonly dividir?: { readonly etiqueta: string; readonly alTocar: () => void };
  readonly soltar: { readonly etiqueta: string; readonly alTocar: () => void };
}) {
  const hayElegida = opciones.some((o) => o.valor === elegida);
  // Las flechas mueven la elección, como en un grupo de opciones.
  const conFlechas = (evento: KeyboardEvent<HTMLButtonElement>, indice: number) => {
    const paso = evento.key === 'ArrowRight' || evento.key === 'ArrowDown' ? 1
      : evento.key === 'ArrowLeft' || evento.key === 'ArrowUp' ? -1 : 0;
    if (paso === 0) return;
    evento.preventDefault();
    const siguiente = (indice + paso + opciones.length) % opciones.length;
    alElegir(opciones[siguiente]!.valor);
    evento.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[siguiente]?.focus({ preventScroll: true });
  };
  return (
    <div id={id} className="pz-plato-porciones">
      <div className="pz-plato-selector" role="radiogroup" aria-label={nombre}>
        {opciones.map((o, indice) => {
          const marcada = o.valor === elegida;
          return (
            <button key={o.valor} type="button" role="radio" aria-checked={marcada}
              tabIndex={marcada || (!hayElegida && indice === 0) ? 0 : -1}
              className={`pz-plato-opcion${marcada ? ' pz-plato-opcion--elegida' : ''}`}
              onClick={() => alElegir(o.valor)} onKeyDown={(evento) => conFlechas(evento, indice)}>
              {o.etiqueta}
            </button>
          );
        })}
      </div>
      {dividir && (
        <button type="button" className="pz-plato-dividir" onClick={dividir.alTocar}>
          <Icon name="users" size={16} /> {dividir.etiqueta}
        </button>
      )}
      <button type="button" className="pz-plato-soltar" onClick={soltar.alTocar}>{soltar.etiqueta}</button>
    </div>
  );
}

/**
 * El más y menos de la cantidad. En la app vive en la edición del ticket, no en
 * la fila de la mesa.
 */
export function CantidadDePlato({
  nombre,
  cantidad,
  minimo = 1,
  nombreDeMenos,
  nombreDeMas,
  alCambiar,
}: {
  /** El nombre del grupo: «Cantidad de Pizza». */
  readonly nombre: string;
  readonly cantidad: number;
  readonly minimo?: number;
  readonly nombreDeMenos: string;
  readonly nombreDeMas: string;
  readonly alCambiar: (cantidad: number) => void;
}) {
  return (
    <div className="pz-plato-cantidades" role="group" aria-label={nombre}>
      <button type="button" aria-label={nombreDeMenos} disabled={cantidad <= minimo} onClick={() => alCambiar(Math.max(minimo, cantidad - 1))}>
        <Icon name="minus" size={20} />
      </button>
      <span className="pz-plato-valor" aria-live="polite">{cantidad}</span>
      <button type="button" aria-label={nombreDeMas} onClick={() => alCambiar(cantidad + 1)}>
        <Icon name="plus" size={20} />
      </button>
    </div>
  );
}
