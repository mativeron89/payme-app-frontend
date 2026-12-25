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
 * Se apoya en el borde de abajo de la caja que la contiene: esa caja necesita
 * `position: relative`.
 */
export function BarraDeAbajo({
  activo,
  pendientes = 0,
  textos,
  alElegir,
  alEscanear,
}: {
  /** El lugar en el que está la persona. `null` en un paso de flujo: ninguno se marca. */
  readonly activo: LugarDeLaBarra | null;
  /** Solicitudes de amistad sin contestar: el número rojo de Amigos. */
  readonly pendientes?: number;
  readonly textos: TextosDeLaBarra;
  readonly alElegir: (lugar: LugarDeLaBarra) => void;
  readonly alEscanear: () => void;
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

  return (
    <div className="pz-barra">
      <nav className="pz-barra-fila" aria-label={textos.navegacion}>
        {IZQUIERDA.map(lugar)}
        <button type="button" className="pz-barra-escanear" onClick={alEscanear}>
          <span className="pz-barra-circulo" aria-hidden="true"><Icon name="camera" size={24} /></span>
          <span className="pz-barra-etiqueta">{textos.escanear}</span>
        </button>
        {DERECHA.map(lugar)}
      </nav>
    </div>
  );
}
