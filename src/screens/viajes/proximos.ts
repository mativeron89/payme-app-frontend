import { useEffect, useState } from 'react';
import type { EstadoViaje } from '../../api/viajes';

/** México es UTC−6 fijo, como el contrato (`viajes-v1.json`, `cierre_automatico.momento`): sin horario de verano. */
const MEXICO_MS = 6 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

/** El día de hoy en México, `YYYY-MM-DD` (el formato de `fecha_desde`). */
export function hoyEnMexico(ahoraMs: number = Date.now()): string {
  return new Date(ahoraMs - MEXICO_MS).toISOString().slice(0, 10);
}

/** Cuánto falta para la próxima medianoche de México. Nunca 0: a la medianoche en punto, falta un día entero. */
export function msHastaLaMedianocheDeMexico(ahoraMs: number): number {
  const delDia = (((ahoraMs - MEXICO_MS) % DIA_MS) + DIA_MS) % DIA_MS;
  return DIA_MS - delDia;
}

type ConFechaDeInicio = { readonly estado: EstadoViaje; readonly fecha_desde: string | null; readonly dias_antes_en_inicio: number };

/** Un viaje abierto cuyo «desde» es posterior a hoy en México. */
export function esProximo(v: ConFechaDeInicio, hoy: string): boolean {
  return v.estado === 'abierto' && v.fecha_desde !== null && v.fecha_desde > hoy;
}

/** Un viaje futuro también está en Inicio dentro de la anticipación personal. */
export function viajesDeInicio<V extends ConFechaDeInicio>(viajes: readonly V[], hoy: string): readonly V[] {
  const hoyMs = Date.parse(hoy);
  return viajes.filter((v) => !esProximo(v, hoy)
    || Date.parse(v.fecha_desde!) - hoyMs <= v.dias_antes_en_inicio * DIA_MS);
}

// D1168 · el detalle puede omitir la preferencia. Inicio y Configuración comparten el límite.
export function elViajeYaApareceEnInicio(
  v: Pick<ConFechaDeInicio, 'estado' | 'fecha_desde'> & { readonly dias_antes_en_inicio?: number },
  hoy: string,
): boolean {
  return viajesDeInicio([{ estado: v.estado, fecha_desde: v.fecha_desde,
    dias_antes_en_inicio: v.dias_antes_en_inicio ?? 30 }], hoy).length === 1;
}

/** Los próximos, del más cercano al más lejano; con el mismo «desde», en el orden de la lista. */
export function viajesProximos<V extends ConFechaDeInicio>(viajes: readonly V[], hoy: string): readonly V[] {
  return viajes.filter((v) => esProximo(v, hoy)).sort((a, b) => (a.fecha_desde! < b.fecha_desde! ? -1 : a.fecha_desde! > b.fecha_desde! ? 1 : 0));
}

/** El reloj y el temporizador, inyectables: la unidad no tiene navegador (jsdom está prohibido por ratificación). */
export interface Reloj {
  ahora(): number;
  esperar(hacer: () => void, ms: number): number;
  cancelar(id: number): void;
}

const RELOJ_DEL_NAVEGADOR: Reloj = {
  ahora: () => Date.now(),
  esperar: (hacer, ms) => window.setTimeout(hacer, ms),
  cancelar: (id) => window.clearTimeout(id),
};

/**
 * Avisa el día de México a cada medianoche de México, una tras otra, hasta que se cancela. Devuelve la cancelación. Si
 * el temporizador llega tarde (el teléfono dormía), avisa el día de ese momento y se vuelve a armar desde ahí.
 */
export function alCambiarElDiaEnMexico(avisar: (hoy: string) => void, reloj: Reloj = RELOJ_DEL_NAVEGADOR): () => void {
  let temporizador = 0;
  const armar = () => {
    temporizador = reloj.esperar(() => {
      avisar(hoyEnMexico(reloj.ahora()));
      armar();
    }, msHastaLaMedianocheDeMexico(reloj.ahora()));
  };
  armar();
  return () => reloj.cancelar(temporizador);
}

/**
 * El día de hoy en México, que cambia solo a la medianoche de México: con la app abierta, un viaje que empieza hoy
 * pasa a Inicio sin recargar.
 */
export function useHoyEnMexico(): string {
  const [hoy, setHoy] = useState(() => hoyEnMexico());
  useEffect(() => {
    // Lo que pasó entre el primer render y el efecto (un cruce de medianoche justo ahí).
    setHoy(hoyEnMexico());
    return alCambiarElDiaEnMexico(setHoy);
  }, []);
  return hoy;
}
