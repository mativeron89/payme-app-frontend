import { apilarCentinela } from '../utils/centinelaDeAtras';
import { useDeslizarParaCerrar } from './useDeslizarParaCerrar';
import { useEffect, useRef, type RefObject } from 'react';

/**
 * D202 · H-04 (auditoría Codex): las hojas modales hechas a mano declaraban
 * `aria-modal`, enfocaban un botón y cerraban con Escape, pero Tab salía de la
 * hoja y llegaba al fondo («Borrar todas»: el tercer Tab enfocaba Volver de la
 * pantalla de atrás con la hoja abierta).
 *
 * Mientras la hoja está montada:
 * - el foco entra en `inicial`;
 * - Tab y Shift+Tab ciclan dentro de la hoja;
 * - el armazón de la app (`.app`) queda `inert`: ni foco ni toques. La hoja va
 *   por portal a `body`, afuera; el toast es hermano de `.app` y sigue
 *   anunciándose;
 * - Escape cierra.
 * Al desmontarse, `.app` deja de ser inerte si ya no queda ninguna hoja abierta.
 * D256 · antes cada hoja guardaba el `inert` que veía al abrir y lo restauraba al
 * cerrarse: con dos hojas cerradas fuera de orden, la última devolvía el `true`
 * que había visto y `.app` quedaba inerte para siempre, sin toques ni scroll.
 * Ahora manda el registro de hojas abiertas (`hojasAbiertas`), y `.app` se busca
 * de nuevo en cada cambio (si la app se volvió a montar, se libera la de ahora).
 * El foco al disparador lo devuelve
 * quien abre la hoja, en el cuadro siguiente: «Borrar todas» (AvisosScreen) y la
 * fila «Agregar a inicio» (MasScreen); un clic en Safari no enfoca el botón, así
 * que «lo que tenía el foco al abrir» no alcanza. El panel de diagnóstico se
 * abre con 5 toques en el logo, que no recibe foco.
 */

/** D256 · las hojas abiertas ahora: `.app` es inerte mientras haya alguna. */
const abiertas = new Set<symbol>();

/**
 * D481 · la pila de capas modales, de abajo hacia arriba: la hoja del detalle
 * digital se abre ENCIMA del visor de la foto del ticket. Escape y Tab los
 * atiende sólo la capa de arriba; sin esto, un Escape cerraba las dos.
 */
const pila: symbol[] = [];

/**
 * Suma una capa arriba de la pila; devuelve cómo sacarla (en cualquier orden).
 *
 * D1053 · con `alAtras`, el «atrás» del sistema (gesto de borde de iOS, botón Atrás) cierra esta capa en lugar de
 * cambiar de pantalla: se apila un centinela de historial junto con la capa y se suelta con ella
 * (`utils/centinelaDeAtras.ts`). Lo usan `useHojaModal` y los diálogos que no usan el hook (el detalle digital y las
 * capas de «Fotos al volver»), cada uno con su mismo cierre de Escape.
 */
export function apilarCapa(capa: symbol, alAtras?: () => void): () => void {
  pila.push(capa);
  const soltarCentinela = alAtras ? apilarCentinela(alAtras) : null;
  return () => {
    soltarCentinela?.();
    const i = pila.lastIndexOf(capa);
    if (i >= 0) pila.splice(i, 1);
  };
}

/** ¿Es esta la capa de arriba? Una capa que no está en la pila no atiende el teclado. */
export function esLaCapaDeArriba(capa: symbol): boolean {
  return pila.length > 0 && pila[pila.length - 1] === capa;
}

/** Cuántas hojas hay abiertas (lo muestra el panel de diagnóstico). */
export function hojasAbiertas(): number {
  return abiertas.size;
}

function aplicarInerte(): void {
  const app = document.querySelector<HTMLElement>('.app');
  if (app) app.inert = abiertas.size > 0;
}

/** Lo que el teclado recorre dentro de la hoja. */
const ENFOCABLES = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Mantiene el recorrido de Tab en los controles de la capa visible. */
export function contenerTab(event: KeyboardEvent, capa: HTMLElement): void {
  if (event.key !== 'Tab') return;
  const enfocables = [...capa.querySelectorAll<HTMLElement>(ENFOCABLES)];
  const primero = enfocables[0];
  const ultimo = enfocables[enfocables.length - 1];
  if (!primero || !ultimo) return;
  const activo = document.activeElement;
  if (!capa.contains(activo) || (event.shiftKey ? activo === primero : activo === ultimo)) {
    event.preventDefault();
    (event.shiftKey ? ultimo : primero).focus();
  }
}

export function useHojaModal(
  hoja: RefObject<HTMLElement | null>,
  inicial: RefObject<HTMLElement | null>,
  alCerrar: () => void,
): void {
  const cerrar = useRef(alCerrar);
  cerrar.current = alCerrar;

  const capa = useRef(Symbol('hoja'));
  useDeslizarParaCerrar(hoja, () => esLaCapaDeArriba(capa.current), alCerrar);

  useEffect(() => {
    const esta = capa.current;
    abiertas.add(esta);
    // D1053 · el «atrás» del sistema cierra la hoja como Escape (el mismo `alCerrar`).
    const desapilar = apilarCapa(esta, () => cerrar.current());
    aplicarInerte();
    inicial.current?.focus();

    const alTeclado = (event: KeyboardEvent) => {
      // D481 · con otra capa encima (el detalle digital sobre el visor), el teclado es de esa.
      if (!esLaCapaDeArriba(esta)) return;
      if (event.key === 'Escape') {
        cerrar.current();
        return;
      }
      if (hoja.current) contenerTab(event, hoja.current);
    };
    document.addEventListener('keydown', alTeclado);
    return () => {
      document.removeEventListener('keydown', alTeclado);
      desapilar();
      abiertas.delete(esta);
      aplicarInerte();
    };
  }, [hoja, inicial]);
}
