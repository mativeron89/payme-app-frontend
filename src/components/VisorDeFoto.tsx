import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useIdioma } from '../i18n/idioma';
import { Icon } from './Icon';
import { useHojaModal } from './useHojaModal';

/** D1169 · sólo el blob que ya muestra la portada. El escenario completo admite el gesto. */
export function VisorDeFoto({ nombre, foto, onCerrar, returnFocusRef }: {
  nombre: string;
  foto: string;
  onCerrar: () => void;
  returnFocusRef: RefObject<HTMLButtonElement>;
}) {
  const { t } = useIdioma();
  const hoja = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  useHojaModal(hoja, cerrar, onCerrar);
  useEffect(() => {
    const boton = returnFocusRef.current;
    return () => {
      if (boton?.isConnected) boton.focus({ preventScroll: true });
    };
  }, [returnFocusRef]);

  const inicio = useRef<{ id: number; x: number; y: number; tiempo: number } | null>(null);
  const [distancia, mover] = useState<number | null>(null);
  function soltar(e: PointerEvent, cancelar = false) {
    const desde = inicio.current;
    if (!desde || desde.id !== e.pointerId) return;
    inicio.current = null;
    mover(null);
    const dy = e.clientY - desde.y;
    if (cancelar || dy <= Math.abs(e.clientX - desde.x)) return;
    if (dy >= 96 || (dy >= 36 && dy > 0.6 * (e.timeStamp - desde.tiempo))) onCerrar();
  }

  return createPortal(
    <div ref={hoja} className="visor-ticket visor-foto-viaje" role="dialog" aria-modal="true" aria-labelledby="foto-viaje-titulo">
      <div className="visor-ticket-columna">
        <div className="visor-ticket-cabecera">
          <button ref={cerrar} type="button" className="visor-ticket-x" aria-label={t('Cerrar')} onClick={onCerrar}>
            <Icon name="x-circle" size={24} />
          </button>
          <h2 className="visor-ticket-titulo" id="foto-viaje-titulo">{t('Foto de {0}', nombre)}</h2>
        </div>
        <div className="visor-ticket-escenario"
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0 || inicio.current) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            inicio.current = { id: e.pointerId, x: e.clientX, y: e.clientY, tiempo: e.timeStamp };
            mover(0);
          }}
          onPointerMove={e => {
            const desde = inicio.current;
            if (desde?.id === e.pointerId) mover(Math.max(0, e.clientY - desde.y));
          }}
          onPointerUp={e => soltar(e)}
          onPointerCancel={e => soltar(e, true)}
          onLostPointerCapture={e => soltar(e, true)}
        >
          <img className="visor-ticket-foto" src={foto} alt={t('Foto del viaje {0}', nombre)} draggable={false}
            style={distancia === null ? undefined : { transform: 'translateY(' + distancia + 'px)', transition: 'none' }} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
