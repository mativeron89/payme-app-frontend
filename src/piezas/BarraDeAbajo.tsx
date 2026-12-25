import { textoDeLaBurbuja } from '../components/burbuja';
import { Icon, type IconName } from '../components/Icon';
import './barra-de-abajo.css';

export type LugarDeLaBarra = 'inicio' | 'mesas' | 'amigos' | 'mas';

const IZQUIERDA: readonly (readonly [LugarDeLaBarra, string, IconName])[] = [
  ['inicio', 'Inicio', 'home'],
  ['mesas', 'Mesas', 'receipt'],
];
const DERECHA: readonly (readonly [LugarDeLaBarra, string, IconName])[] = [
  ['amigos', 'Amigos', 'users'],
  ['mas', 'Más', 'settings'],
];

/**
 * Barra de abajo (bottom navigation): Inicio, Mesas, el círculo de Escanear,
 * Amigos y Más.
 *
 * Es la barra de la app (inventario 16 n.º 1): el círculo de 64 px medio apoyado
 * (D846) con su degradé (D694, D1023), la etiqueta «Escanear» igual a las demás
 * (D1129) y el número rojo de solicitudes en Amigos (D230), que muestra hasta 9
 * y después «9+».
 *
 * Se apoya en el borde de abajo de la caja que la contiene: esa caja necesita
 * `position: relative`.
 */
export function BarraDeAbajo({
  activo,
  pendientes = 0,
  alElegir,
  alEscanear,
}: {
  /** El lugar en el que está la persona. `null` en un paso de flujo: ninguno se marca. */
  readonly activo: LugarDeLaBarra | null;
  /** Solicitudes de amistad sin contestar: el número rojo de Amigos. */
  readonly pendientes?: number;
  readonly alElegir: (lugar: LugarDeLaBarra) => void;
  readonly alEscanear: () => void;
}) {
  const lugar = ([id, etiqueta, icono]: readonly [LugarDeLaBarra, string, IconName]) => {
    const esActivo = activo === id;
    const numero = id === 'amigos' && pendientes > 0 ? pendientes : 0;
    return (
      <button
        key={id}
        type="button"
        className={`pz-barra-lugar${esActivo ? ' pz-barra-lugar--activo' : ''}`}
        aria-current={esActivo ? 'page' : undefined}
        // El nombre dice la cantidad exacta aunque se vea «9+».
        aria-label={numero === 0 ? undefined
          : numero === 1 ? 'Amigos, 1 solicitud pendiente' : `Amigos, ${numero} solicitudes pendientes`}
        onClick={() => alElegir(id)}
      >
        {esActivo && <span className="pz-barra-raya" aria-hidden="true" />}
        <span className="pz-barra-icono">
          <Icon name={icono} size={24} />
          {numero > 0 && <span className="pz-barra-numero" aria-hidden="true">{textoDeLaBurbuja(numero)}</span>}
        </span>
        <span className="pz-barra-etiqueta">{etiqueta}</span>
      </button>
    );
  };

  return (
    <div className="pz-barra">
      <nav className="pz-barra-fila" aria-label="Navegación principal">
        {IZQUIERDA.map(lugar)}
        <button type="button" className="pz-barra-escanear" onClick={alEscanear}>
          <span className="pz-barra-circulo" aria-hidden="true"><Icon name="camera" size={24} /></span>
          <span className="pz-barra-etiqueta">Escanear</span>
        </button>
        {DERECHA.map(lugar)}
      </nav>
    </div>
  );
}
