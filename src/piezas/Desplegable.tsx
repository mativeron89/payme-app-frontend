import { useId, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import './desplegable.css';

/**
 * Desplegable (disclosure): un título que abre y cierra lo que tiene debajo.
 *
 * Dos formas, las de la app. `tarjeta` es la sección de la mesa (D469): una
 * tarjeta con el título, un resumen opcional y la flecha. `mes` es el título de
 * un mes del historial de Mesas (D1062): un encabezado en mayúsculas con la
 * flecha a la derecha.
 *
 * En las dos el título es un botón que dice si está abierto (`aria-expanded`) y
 * qué controla. Abrir y cerrar lo decide quien la usa.
 */
export function Desplegable({
  titulo,
  resumen,
  abierto,
  alAlternar,
  forma = 'tarjeta',
  children,
}: {
  readonly titulo: string;
  /** Sólo en `tarjeta`: el segundo renglón. Si se pasa, aunque vacío, guarda su lugar. */
  readonly resumen?: string;
  readonly abierto: boolean;
  readonly alAlternar: () => void;
  readonly forma?: 'tarjeta' | 'mes';
  readonly children: ReactNode;
}) {
  const cuerpo = useId();
  const nombre = useId();
  if (forma === 'mes') {
    return (
      <section className="pz-desplegable-mes" aria-label={titulo}>
        <h2 className="pz-desplegable-mes-titulo">
          <button type="button" className="pz-desplegable-mes-boton" aria-expanded={abierto} aria-controls={cuerpo} onClick={alAlternar}>
            {titulo}
            <Icon name="chevron-down" size={16} />
          </button>
        </h2>
        <div id={cuerpo} hidden={!abierto}>{children}</div>
      </section>
    );
  }
  return (
    <section className="pz-desplegable" aria-labelledby={nombre}>
      <button type="button" className={`pz-desplegable-cabecera${resumen === undefined ? ' pz-desplegable-cabecera--sola' : ''}`}
        aria-expanded={abierto} aria-controls={cuerpo} onClick={alAlternar}>
        <span id={nombre} className="pz-desplegable-titulo">{titulo}</span>
        {resumen !== undefined && <span className="pz-desplegable-resumen">{resumen || '\u00a0'}</span>}
        <Icon name="chevron-down" size={18} className={`pz-desplegable-flecha${abierto ? ' pz-desplegable-flecha--abierta' : ''}`} />
      </button>
      <div id={cuerpo} className="pz-desplegable-cuerpo" hidden={!abierto}>{children}</div>
    </section>
  );
}
