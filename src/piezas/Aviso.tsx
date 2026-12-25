import type { ReactNode } from 'react';
import { Icon } from '../components/Icon';
import './aviso.css';

/**
 * Aviso (Alert / Toast). Propuesta: ninguna pantalla lo usa todavía.
 *
 * Dos piezas:
 *   `Aviso`   en línea, dentro de la pantalla. Sale de la caja con título de
 *             «No pudimos cargar tu mesa» (inventario 13.1) y de su par crema
 *             (13.8). Los tonos de información y éxito toman el celeste de
 *             «No se pagan con PayMe» (13.10) y el verde de «El ticket cuadra»
 *             (13.12).
 *   `Cartel`  flotante, abajo de la pantalla. Sale del cartel negro (13.13,
 *             D1152 a D1156). En la app es uno solo para todo, sin dibujo ni
 *             botón: el dibujo por tono, la acción y el rojo del cartel de
 *             error son un agregado.
 *
 * Un error o un aviso interrumpen al lector de pantalla; una información o un
 * éxito esperan su turno. `Cartel` sólo se dibuja: quién lo muestra decide
 * cuándo se va.
 */
export type TonoDeAviso = 'error' | 'aviso' | 'informacion' | 'exito';

export type AccionDeAviso = { texto: string; alTocar: () => void };

/** La cruz: el nombre con el que se lee, ya traducido, y qué hace al tocarla. */
export type CierreDeAviso = { nombre: string; alTocar: () => void };

const DIBUJO = { error: 'x-circle', aviso: 'warning', informacion: 'info', exito: 'check-circle' } as const;
const interrumpe = (tono: TonoDeAviso) => tono === 'error' || tono === 'aviso';

type PropsDeAviso = {
  tono: TonoDeAviso;
  titulo: string;
  /** El detalle, debajo del título. */
  children?: ReactNode;
  accion?: AccionDeAviso;
  /** Suma una cruz para cerrarlo. Quien lo muestra decide qué pasa después. */
  cerrar?: CierreDeAviso;
};

export function Aviso({ tono, titulo, children, accion, cerrar }: PropsDeAviso) {
  return (
    <div className={`pz-aviso pz-aviso--${tono}`} role={interrumpe(tono) ? 'alert' : 'status'}>
      <div className="pz-aviso__fila">
        <Icon name={DIBUJO[tono]} size={22} className="pz-aviso__dibujo" />
        <div className="pz-aviso__texto">
          <div className="pz-aviso__titulo">{titulo}</div>
          {children && <p className="pz-aviso__detalle">{children}</p>}
        </div>
        {cerrar && (
          <button type="button" className="pz-aviso__cerrar" aria-label={cerrar.nombre} onClick={cerrar.alTocar}>
            <Icon name="x" size={18} />
          </button>
        )}
      </div>
      {accion && (
        <button type="button" className="pz-aviso__accion" onClick={accion.alTocar}>{accion.texto}</button>
      )}
    </div>
  );
}

type PropsDeCartel = {
  children: ReactNode;
  /** Sin tono es el cartel negro de hoy, sin dibujo. */
  tono?: TonoDeAviso;
  /** En pantallas con la barra de abajo, para no taparla. */
  sobreLaBarra?: boolean;
  accion?: AccionDeAviso;
};

export function Cartel({ children, tono, sobreLaBarra = false, accion }: PropsDeCartel) {
  const anuncio = tono === 'error' ? { role: 'alert' as const } : { role: 'status' as const, 'aria-live': 'polite' as const };
  const clases = ['pz-cartel'];
  if (sobreLaBarra) clases.push('pz-cartel--sobre-barra');
  if (tono === 'error') clases.push('pz-cartel--error');
  return (
    <div className={clases.join(' ')} {...anuncio}>
      {tono && <Icon name={DIBUJO[tono]} size={18} className="pz-cartel__dibujo" />}
      <span className="pz-cartel__texto">{children}</span>
      {accion && (
        <button type="button" className="pz-cartel__accion" onClick={accion.alTocar}>{accion.texto}</button>
      )}
    </div>
  );
}
