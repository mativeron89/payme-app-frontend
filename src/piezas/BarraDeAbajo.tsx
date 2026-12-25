import type { ReactNode } from 'react';
import { textoDeLaBurbuja } from '../components/burbuja';
import { Icon, type IconName } from '../components/Icon';
import './barra-de-abajo.css';

export type LugarDeLaBarra = 'inicio' | 'mesas' | 'amigos' | 'mas';

/** Los textos de la barra. La pieza no trae ninguno: los pone quien la usa, ya traducidos. */
export interface TextosDeLaBarra {
  /** El nombre de la barra para el lector de pantalla. */
  readonly navegacion: string;
  readonly inicio: string;
  readonly mesas: string;
  readonly escanear: string;
  readonly amigos: string;
  readonly mas: string;
  /** El nombre de Amigos cuando hay solicitudes: recibe la cantidad exacta. */
  readonly amigosConPendientes: (cantidad: number) => string;
}

/** El círculo del centro en un paso de flujo: otra acción en el lugar de Escanear. */
export interface CentroDeLaBarra {
  /** «Continuar», «Ir a Inicio». */
  readonly etiqueta: string;
  readonly icono: IconName;
  /** El nombre para el lector cuando la etiqueta no alcanza. */
  readonly nombre?: string;
  /** No se puede tocar todavía, pero sigue en la barra. */
  readonly apagado?: boolean;
  /** Está guardando: no se puede tocar y el lector lo sabe. */
  readonly ocupado?: boolean;
  readonly alTocar: () => void;
}

/** La acción ancha de la mesa: un botón sobre los cuatro lugares, en vez del círculo. */
export interface AccionDeLaBarra {
  readonly etiqueta: string;
  readonly apagada?: boolean;
  readonly alTocar: () => void;
}

const IZQUIERDA: readonly (readonly [LugarDeLaBarra, IconName])[] = [['inicio', 'home'], ['mesas', 'receipt']];
const DERECHA: readonly (readonly [LugarDeLaBarra, IconName])[] = [['amigos', 'users'], ['mas', 'settings']];

/**
 * Barra de abajo (bottom navigation): Inicio, Mesas, el círculo de Escanear,
 * Amigos y Más.
 *
 * Es la barra de la app (inventario 16 n.º 1): el círculo de 64 px medio apoyado
 * (D846) con su degradado (D694, D1023), la etiqueta «Escanear» igual a las demás
 * (D1129) y el número rojo de solicitudes en Amigos (D230), que muestra hasta 9
 * y después «9+».
 *
 * En un paso de flujo el círculo cambia de acción (`centro`: «Continuar», de
 * 56 px y con el naranja liso de la marca, como en la app). En la mesa, un botón
 * ancho reemplaza al círculo (`accion`) y puede llevar un renglón arriba
 * (`arriba`: «Mi parte» y su importe).
 *
 * Se apoya en el borde de abajo de la caja que la contiene: esa caja necesita
 * `position: relative`.
 */
export function BarraDeAbajo({
  activo,
  pendientes = 0,
  textos,
  alElegir,
  alEscanear,
  centro,
  accion,
  arriba,
}: {
  /** El lugar en el que está la persona. `null` en un paso de flujo: ninguno se marca. */
  readonly activo: LugarDeLaBarra | null;
  /** Solicitudes de amistad sin contestar: el número rojo de Amigos. */
  readonly pendientes?: number;
  readonly textos: TextosDeLaBarra;
  readonly alElegir: (lugar: LugarDeLaBarra) => void;
  readonly alEscanear: () => void;
  readonly centro?: CentroDeLaBarra;
  /** Con la acción ancha no hay círculo: gana sobre `centro`. */
  readonly accion?: AccionDeLaBarra;
  /** El renglón de arriba de la acción ancha. Se anuncia cuando cambia. */
  readonly arriba?: ReactNode;
}) {
  const lugar = ([id, icono]: readonly [LugarDeLaBarra, IconName]) => {
    const esActivo = activo === id;
    const numero = id === 'amigos' && pendientes > 0 ? pendientes : 0;
    return (
      <button
        key={id}
        type="button"
        className={`pz-barra-lugar${esActivo ? ' pz-barra-lugar--activo' : ''}`}
        aria-current={esActivo ? 'page' : undefined}
        // El nombre dice la cantidad exacta aunque se vea «9+».
        aria-label={numero === 0 ? undefined : textos.amigosConPendientes(numero)}
        onClick={() => alElegir(id)}
      >
        {esActivo && <span className="pz-barra-raya" aria-hidden="true" />}
        <span className="pz-barra-icono">
          <Icon name={icono} size={24} />
          {numero > 0 && <span className="pz-barra-numero" aria-hidden="true">{textoDeLaBurbuja(numero)}</span>}
        </span>
        <span className="pz-barra-etiqueta">{textos[id]}</span>
      </button>
    );
  };

  const circulo = centro ? (
    <button type="button" className="pz-barra-escanear pz-barra-escanear--flujo" aria-label={centro.nombre}
      aria-busy={centro.ocupado || undefined} disabled={centro.apagado || centro.ocupado} onClick={centro.alTocar}>
      <span className="pz-barra-circulo pz-barra-circulo--flujo" aria-hidden="true"><Icon name={centro.icono} size={24} /></span>
      <span className="pz-barra-etiqueta">{centro.etiqueta}</span>
    </button>
  ) : (
    <button type="button" className="pz-barra-escanear" onClick={alEscanear}>
      <span className="pz-barra-circulo" aria-hidden="true"><Icon name="camera" size={24} /></span>
      <span className="pz-barra-etiqueta">{textos.escanear}</span>
    </button>
  );

  return (
    <div className="pz-barra">
      {accion && arriba && <div className="pz-barra-arriba" aria-live="polite" aria-atomic="true">{arriba}</div>}
      {accion && (
        <div className="pz-barra-accion">
          <button type="button" className="pz-barra-boton" disabled={accion.apagada} onClick={accion.alTocar}>{accion.etiqueta}</button>
        </div>
      )}
      <nav className={`pz-barra-fila${accion ? ' pz-barra-fila--cuatro' : ''}`} aria-label={textos.navegacion}>
        {IZQUIERDA.map(lugar)}
        {!accion && circulo}
        {DERECHA.map(lugar)}
      </nav>
    </div>
  );
}
