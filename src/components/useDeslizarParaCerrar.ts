import { flushSync } from 'react-dom';
import { useEffect, useRef, type RefObject } from 'react';

type Muestra = { y: number; t: number };

function velocidadReciente(muestras: Muestra[]): number {
  const fin = muestras[muestras.length - 1];
  const inicio = fin.t - 80;
  while (muestras.length > 1 && muestras[1].t <= inicio) muestras.shift();
  const primera = muestras[0];
  const segunda = muestras[1];
  if (!segunda || fin.t === primera.t) return 0;
  if (primera.t >= inicio) return (fin.y - primera.y) / (fin.t - primera.t);
  const fraccion = (inicio - primera.t) / (segunda.t - primera.t);
  const yInicial = primera.y + fraccion * (segunda.y - primera.y);
  return (fin.y - yInicial) / 80;
}

export function useDeslizarParaCerrar(
  ref: RefObject<HTMLElement | null>, esSuperior: () => boolean, alCerrar: () => void,
): void {
  const acciones = useRef({ esSuperior, alCerrar });
  acciones.current = { esSuperior, alCerrar };

  useEffect(() => {
    const nodo = ref.current;
    if (!nodo || !nodo.parentElement?.classList.contains('sheet-overlay')) return;
    const hoja = nodo;
    const velo = nodo.parentElement;

    let puntero: number | null = null;
    let inicioY = 0;
    let origen = 0;
    let arrastro = false;
    let posicion = 0;
    let muestras: Muestra[] = [];
    let respaldo: number | undefined;
    let cuadro: number | undefined;
    let finalDeBajada: (() => void) | undefined;
    let fondo = '';

    function interrumpir() {
      window.clearTimeout(respaldo);
      if (cuadro !== undefined) cancelAnimationFrame(cuadro);
      finalDeBajada = undefined;
    }

    function colocar(y: number) {
      posicion = Math.min(hoja.offsetHeight, Math.max(0, y));
      hoja.style.transform = `translateY(${posicion}px)`;
      const porcentaje = 100 * (1 - posicion / hoja.offsetHeight);
      velo.style.backgroundColor = `color-mix(in srgb, ${fondo} ${porcentaje}%, transparent)`;
    }

    function animar(cierra: boolean) {
      const duracion = parseFloat(getComputedStyle(hoja).getPropertyValue('--mov-hoja'));
      const restante = 1 - posicion / hoja.offsetHeight;
      const ms = cierra ? Math.min(duracion, Math.max(120, duracion * restante)) : duracion;
      const tiempo = `${ms}ms var(--curva-hoja)`;
      hoja.style.transition = `transform ${tiempo}`;
      velo.style.transition = `background-color ${tiempo}`;
      colocar(cierra ? hoja.offsetHeight : 0);
      if (!cierra) return;
      finalDeBajada = () => {
        interrumpir();
        // El dueño devuelve el foco en el próximo cuadro: antes debe haberse liberado inert.
        if (acciones.current.esSuperior()) flushSync(acciones.current.alCerrar);
        if (!hoja.isConnected) return;
        // El dueño puede rechazar Cancelar mientras envía. Si sigue montada, vuelve.
        cuadro = requestAnimationFrame(() => { if (hoja.isConnected) animar(false); });
      };
      respaldo = window.setTimeout(() => finalDeBajada?.(), duracion + 50);
    }

    const comenzar = (e: PointerEvent) => {
      if (puntero !== null || !e.isPrimary || e.button !== 0 || !acciones.current.esSuperior()) return;
      const objetivo = e.target;
      if (!(objetivo instanceof Element) || !objetivo.closest('[data-manija], .sheet-head, [data-cabecera-hoja]') ||
          objetivo.closest('button, a, input, textarea, select, [contenteditable=true]')) return;
      interrumpir();
      const matriz = getComputedStyle(hoja).transform;
      origen = matriz === 'none' ? 0 : new DOMMatrixReadOnly(matriz).m42;
      hoja.style.animation = 'none';
      velo.style.animation = 'none';
      if (!fondo) fondo = getComputedStyle(velo).backgroundColor;
      hoja.style.transition = 'none';
      velo.style.transition = 'none';
      colocar(origen);
      arrastro = false;
      puntero = e.pointerId;
      inicioY = e.clientY;
      muestras = [{ y: inicioY, t: e.timeStamp }];
      hoja.setPointerCapture(e.pointerId);
      e.preventDefault(); // Conserva el foco que eligió la hoja.
    };
    const mover = (e: PointerEvent) => {
      if (e.pointerId !== puntero) return;
      const dy = e.clientY - inicioY;
      muestras.push({ y: e.clientY, t: e.timeStamp });
      velocidadReciente(muestras);
      if (dy >= 8 || (origen > 0 && dy <= -8)) arrastro = true;
      if (arrastro) colocar(origen + dy);
    };
    const soltar = (e: PointerEvent) => {
      if (e.pointerId !== puntero) return;
      puntero = null;
      if (hoja.hasPointerCapture(e.pointerId)) hoja.releasePointerCapture(e.pointerId);
      muestras.push({ y: e.clientY, t: e.timeStamp });
      const velocidad = velocidadReciente(muestras);
      const supera = posicion >= hoja.offsetHeight * 0.3 || (posicion >= 24 && velocidad >= 0.6);
      animar(e.type === 'pointerup' && arrastro && supera && acciones.current.esSuperior());
    };
    const alTerminar = (e: TransitionEvent) => {
      if (e.target === hoja && e.propertyName === 'transform') finalDeBajada?.();
    };
    hoja.addEventListener('pointerdown', comenzar);
    hoja.addEventListener('pointermove', mover);
    hoja.addEventListener('pointerup', soltar);
    hoja.addEventListener('pointercancel', soltar);
    hoja.addEventListener('lostpointercapture', soltar);
    hoja.addEventListener('transitionend', alTerminar);
    return () => {
      interrumpir();
      hoja.removeEventListener('pointerdown', comenzar);
      hoja.removeEventListener('pointermove', mover);
      hoja.removeEventListener('pointerup', soltar);
      hoja.removeEventListener('pointercancel', soltar);
      hoja.removeEventListener('lostpointercapture', soltar);
      hoja.removeEventListener('transitionend', alTerminar);
    };
  }, [ref]);
}
