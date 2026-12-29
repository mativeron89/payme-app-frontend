import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import './pestanas.css';

/**
 * Pestañas (Tabs). Propuesta: ninguna pantalla las usa todavía.
 *
 * Salen de la solapa pegada a la tarjeta (inventario 8.1, D283 y D299): la
 * más usada de la app, sobre el azul del encabezado. La app tiene además tres
 * barras de segmentos (8.2, 8.3 con D449, 8.5), que son otra pieza: Segmentos.
 *
 * Una pestaña puede llevar un número (inventario 12.11, el azul de Amigos). En
 * la app cuelga 7 px por encima de la solapa; aquí va dentro, junto al texto.
 *
 * Con teclado: el tabulador entra a la pestaña elegida; las flechas pasan a la
 * de al lado y la eligen; Inicio y Fin van a la primera y a la última.
 */
export type Pestana = {
  id: string;
  etiqueta: ReactNode;
  /** Un número junto al texto, como las solicitudes pendientes. En cero no se dibuja. */
  cantidad?: number;
  /** Cómo se lee el número completo, por ejemplo «2 pendientes». */
  nombreDeLaCantidad?: string;
};

/**
 * A qué pestaña lleva una tecla. `null` si la tecla no mueve nada.
 * Las flechas dan la vuelta en los bordes.
 */
export function pestanaConTecla(tecla: string, actual: number, total: number): number | null {
  if (total <= 0) return null;
  if (tecla === 'ArrowRight') return (actual + 1) % total;
  if (tecla === 'ArrowLeft') return (actual - 1 + total) % total;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return total - 1;
  return null;
}

type Props = {
  /** Cómo se llama el grupo para el lector de pantalla. */
  nombre: string;
  pestanas: readonly Pestana[];
  /** El id de la pestaña elegida. */
  elegida: string;
  alElegir: (id: string) => void;
  /** Para armar los ids cuando hay más de un grupo en la pantalla. */
  prefijo?: string;
  /** Une cada pestaña con su `PanelDePestana` del mismo prefijo. */
  conPaneles?: boolean;
};

export function Pestanas({ nombre, pestanas, elegida, alElegir, prefijo = 'pz', conPaneles = false }: Props) {
  const botones = useRef<(HTMLButtonElement | null)[]>([]);

  function alTeclear(e: KeyboardEvent<HTMLButtonElement>, indice: number) {
    const destino = pestanaConTecla(e.key, indice, pestanas.length);
    if (destino === null) return;
    e.preventDefault();
    alElegir(pestanas[destino]!.id);
    botones.current[destino]?.focus();
  }

  return (
    <div className="pz-pestanas" role="tablist" aria-label={nombre}>
      {pestanas.map((pestana, indice) => {
        const esLaElegida = pestana.id === elegida;
        return (
          <button
            key={pestana.id}
            ref={(boton) => { botones.current[indice] = boton; }}
            type="button"
            role="tab"
            id={`${prefijo}-pestana-${pestana.id}`}
            aria-selected={esLaElegida}
            aria-controls={conPaneles ? `${prefijo}-panel-${pestana.id}` : undefined}
            tabIndex={esLaElegida ? 0 : -1}
            className={esLaElegida ? 'pz-pestana pz-pestana--elegida' : 'pz-pestana'}
            onClick={() => alElegir(pestana.id)}
            onKeyDown={(e) => alTeclear(e, indice)}
          >
            {pestana.etiqueta}
            {pestana.cantidad !== undefined && pestana.cantidad > 0 && (
              <span className="pz-pestana__numero" aria-label={pestana.nombreDeLaCantidad}>{pestana.cantidad}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

type PropsDePanel = {
  /** El id de la pestaña a la que pertenece. */
  id: string;
  /** El id de la pestaña elegida: el panel de otra queda oculto. */
  elegida: string;
  prefijo?: string;
  /**
   * La tarjeta pierde la esquina de arriba que queda debajo de la solapa
   * elegida cuando ésa es la primera (izquierda) o la última (derecha).
   */
  costura?: 'izquierda' | 'derecha';
  children: ReactNode;
};

export function PanelDePestana({ id, elegida, prefijo = 'pz', costura, children }: PropsDePanel) {
  return (
    <div
      className={costura ? `pz-pestanas__panel pz-pestanas__panel--costura-${costura}` : 'pz-pestanas__panel'}
      role="tabpanel"
      id={`${prefijo}-panel-${id}`}
      aria-labelledby={`${prefijo}-pestana-${id}`}
      tabIndex={0}
      hidden={id !== elegida}
    >
      {children}
    </div>
  );
}
