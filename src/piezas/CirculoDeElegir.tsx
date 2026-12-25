import { Icon } from '../components/Icon';
import './circulo-de-elegir.css';

/**
 * Círculo de elegir (Selection circle). Propuesta: ninguna pantalla lo usa
 * todavía.
 *
 * Sale del círculo de cada plato de la mesa (inventario 11.4, D240): vacío
 * mientras el plato está libre y turquesa con la tilde cuando es tuyo. Tocarlo
 * marcado suelta el plato.
 *
 * Con `alTocar` es un botón que dice si está apretado y necesita su `nombre`.
 * Sin `alTocar` es sólo el dibujo, para una fila que ya se toca entera.
 */
type Props = {
  marcado: boolean;
  /** Lo que lee el lector de pantalla, por ejemplo «Soltar Tacos al pastor». */
  nombre?: string;
  alTocar?: () => void;
  /** Mientras se guarda: muestra el reloj y no admite otro toque. */
  ocupado?: boolean;
  apagado?: boolean;
};

export function CirculoDeElegir({ marcado, nombre, alTocar, ocupado = false, apagado = false }: Props) {
  const clases = marcado ? 'pz-circulo pz-circulo--marcado' : 'pz-circulo';
  const dibujo = marcado ? <Icon name={ocupado ? 'clock' : 'check'} size={14} /> : null;
  if (!alTocar) return <span className={clases} aria-hidden="true">{dibujo}</span>;
  return (
    <button
      type="button"
      className={clases}
      aria-label={nombre}
      aria-pressed={marcado}
      disabled={apagado || ocupado || undefined}
      aria-busy={ocupado || undefined}
      onClick={alTocar}
    >
      {dibujo}
    </button>
  );
}
