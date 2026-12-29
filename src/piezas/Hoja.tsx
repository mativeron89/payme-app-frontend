import { useEffect, useId, useRef, type ReactNode, type Ref, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ManijaDeLaHoja } from '../components/ManijaDeLaHoja';
import { useDeslizarParaCerrar } from '../components/useDeslizarParaCerrar';
import { apilarCapa, contenerTab, esLaCapaDeArriba, useHojaModal } from '../components/useHojaModal';
import './hoja.css';

interface PartesDeLaHoja {
  readonly titulo: string;
  /** Una o dos líneas debajo del título. */
  readonly texto?: string;
  /** El contenido de la hoja de formulario: campos, opciones. */
  readonly children?: ReactNode;
  /** Los botones, apilados al pie. El primero es el que se espera que la persona toque. */
  readonly acciones?: ReactNode;
  /**
   * El nombre de la cruz para el lector de pantalla («Cerrar», ya traducido).
   * Con él se muestra la cruz arriba a la derecha. Para las hojas de formulario.
   */
  readonly nombreDeLaCruz?: string;
  readonly alCerrar: () => void;
}

/**
 * La lámina: lo que se ve de la hoja, sin el velo ni el comportamiento modal.
 * La usa `Hoja`; suelta sirve para mostrarla quieta.
 */
export function LaminaDeHoja({
  titulo, texto, children, acciones, nombreDeLaCruz, alCerrar, refDeLaHoja,
}: PartesDeLaHoja & {
  readonly refDeLaHoja?: Ref<HTMLDivElement>;
}) {
  const idDelTitulo = useId();
  return (
    <div ref={refDeLaHoja} className="sheet pz-hoja" role="dialog" aria-modal="true" aria-labelledby={idDelTitulo} tabIndex={-1}
      // Como en las hojas de la app: un toque adentro no llega al velo, que la cierra.
      onClick={(evento) => evento.stopPropagation()}>
      <ManijaDeLaHoja />
      <div className="pz-hoja-cabeza">
        <h2 id={idDelTitulo} className="pz-hoja-titulo" data-cabecera-hoja="true">{titulo}</h2>
        {nombreDeLaCruz && (
          <button type="button" className="pz-hoja-cruz" aria-label={nombreDeLaCruz} onClick={alCerrar}>
            <span aria-hidden="true">✕</span>
          </button>
        )}
      </div>
      {texto && <p className="pz-hoja-texto">{texto}</p>}
      {children && <div className="pz-hoja-cuerpo">{children}</div>}
      {acciones && <div className="pz-hoja-acciones">{acciones}</div>}
    </div>
  );
}

/**
 * Lo mismo que `useHojaModal` de la app menos el «atrás» del sistema: el foco
 * entra y queda adentro, Escape la cierra y se puede bajar deslizando. No toca
 * el historial del navegador.
 */
function useHojaSinAtras(hoja: RefObject<HTMLElement | null>, alCerrar: () => void): void {
  const cerrar = useRef(alCerrar);
  cerrar.current = alCerrar;
  const capa = useRef(Symbol('hoja'));
  useDeslizarParaCerrar(hoja, () => esLaCapaDeArriba(capa.current), alCerrar);

  useEffect(() => {
    const esta = capa.current;
    const desapilar = apilarCapa(esta);
    hoja.current?.focus();
    const alTeclado = (evento: KeyboardEvent) => {
      if (!esLaCapaDeArriba(esta)) return;
      if (evento.key === 'Escape') {
        cerrar.current();
        return;
      }
      if (hoja.current) contenerTab(evento, hoja.current);
    };
    document.addEventListener('keydown', alTeclado);
    return () => {
      document.removeEventListener('keydown', alTeclado);
      desapilar();
    };
  }, [hoja]);
}

/** Al cerrarse, el foco vuelve a donde estaba: al botón que la abrió. */
function useDevolverElFoco(): void {
  useEffect(() => {
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => previo?.focus();
  }, []);
}

type PropsAbierta = PartesDeLaHoja & { readonly destino?: HTMLElement | null };

function Colgada({ hoja, destino, ...partes }: PropsAbierta & { readonly hoja: RefObject<HTMLDivElement> }) {
  return createPortal(
    <div className="sheet-overlay" onClick={partes.alCerrar}>
      <LaminaDeHoja {...partes} refDeLaHoja={hoja} />
    </div>,
    destino ?? document.body,
  );
}

function HojaConAtras(props: PropsAbierta) {
  const hoja = useRef<HTMLDivElement>(null);
  useDevolverElFoco();
  // El foco entra a la hoja misma: quien usa lector oye el título antes que un botón.
  useHojaModal(hoja, hoja, props.alCerrar);
  return <Colgada {...props} hoja={hoja} />;
}

function HojaSinAtras(props: PropsAbierta) {
  const hoja = useRef<HTMLDivElement>(null);
  useDevolverElFoco();
  useHojaSinAtras(hoja, props.alCerrar);
  return <Colgada {...props} hoja={hoja} />;
}

/**
 * Hoja desde abajo (bottom sheet).
 *
 * Usa el sistema de hojas de la app: el velo, la lámina, la manija y
 * `useHojaModal`, que trae el foco adentro, lo encierra, cierra con Escape y con
 * «atrás», y deja cerrarla deslizando hacia abajo desde la manija o el título
 * (D1052, D1053). Tocar el velo también la cierra, y al cerrarse el foco vuelve
 * a donde estaba.
 *
 * Dos usos: de decisión (título, texto y dos botones) y de formulario (título,
 * cruz, contenido y un botón).
 *
 * `cierraConAtras={false}` la deja sin el «atrás» del sistema, para mostrarla
 * donde el historial del navegador es de otro (una página que la incrusta).
 */
export function Hoja({
  abierta = true,
  cierraConAtras = true,
  ...props
}: PropsAbierta & {
  readonly abierta?: boolean;
  /** El «atrás» del sistema cierra la hoja (D1053). */
  readonly cierraConAtras?: boolean;
}) {
  if (!abierta) return null;
  return cierraConAtras ? <HojaConAtras {...props} /> : <HojaSinAtras {...props} />;
}
