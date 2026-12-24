import { extractApiError } from './errors';
import { httpItinerario, HttpNetworkError } from './http';
import { valida, type Posicion, type Punto } from './ubicacionExacta';
import { assertViajesHabilitado, ViajesResponseError } from './viajes';

export const momentos = ['manana', 'tarde', 'todo_el_dia'] as const;
export const modos = ['a_pie', 'transporte', 'auto'] as const;
export const temas = ['comida', 'museos', 'naturaleza', 'playa', 'historia', 'compras', 'vida_nocturna', 'para_ninos'] as const;
export type Tema = typeof temas[number];
export interface Busqueda {
  ciudad: string;
  momento: typeof momentos[number];
  como: typeof modos[number];
  intereses: readonly Tema[];
  idioma: 'es' | 'en';
}
export type Pedido = Omit<Busqueda, 'ciudad'> & (
  { ciudad: string; ubicacion?: never } | { ubicacion: Punto; ciudad?: never }
);
export interface Parada { nombre: string; porque: string; minutos: number }
export interface Recorrido { ciudad?: string; paradas: Parada[]; restantes_hoy: number; renueva_en: string }

function exigir(ok: unknown): asserts ok {
  if (!ok) throw new ViajesResponseError('que-visitar');
}
function objeto(v: unknown, claves: string[]): asserts v is Record<string, unknown> {
  exigir(v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype
    && Object.keys(v).length === claves.length && claves.every(k => Object.hasOwn(v, k)));
}
function instante(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?Z$/.test(v)
    && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v.slice(0, 10);
}
function texto(s: unknown, n: number): s is string {
  return typeof s === 'string' && !!s.trim() && !/\p{Surrogate}/u.test(s) && !s.includes('\0') && Array.from(s).length <= n;
}
export function decodeRecorrido(v: unknown, sinCiudad = false): Recorrido {
  const claves = ['paradas', 'restantes_hoy', 'renueva_en'];
  objeto(v, sinCiudad ? [...claves, 'ciudad'] : claves);
  let ciudad: string | undefined;
  if (sinCiudad) {
    exigir(texto(v.ciudad, 80));
    ciudad = v.ciudad.trim();
  }
  exigir(Array.isArray(v.paradas) && v.paradas.length >= 1 && v.paradas.length <= 5 && instante(v.renueva_en)
    && typeof v.restantes_hoy === 'number' && Number.isInteger(v.restantes_hoy) && v.restantes_hoy >= 0 && v.restantes_hoy <= 4);
  for (const p of v.paradas) {
    objeto(p, ['nombre', 'porque', 'minutos']);
    exigir(texto(p.nombre, 80) && texto(p.porque, 90) && typeof p.minutos === 'number'
      && Number.isInteger(p.minutos) && p.minutos >= 5 && p.minutos <= 240);
  }
  return { ...(ciudad && { ciudad }), paradas: v.paradas, restantes_hoy: v.restantes_hoy, renueva_en: v.renueva_en };
}

export function pedidoRecorrido(b: Busqueda | Pedido, adulto: unknown, marcada: boolean, p: Posicion): Pedido {
  const { momento, como, idioma, intereses } = b;
  exigir(momentos.includes(momento) && modos.includes(como) && (idioma === 'es' || idioma === 'en')
    && Array.isArray(intereses) && intereses.length <= 8 && new Set(intereses).size === intereses.length
    && intereses.every(i => temas.includes(i)));
  const opciones = { momento, como, idioma, intereses: [...intereses] };
  if (adulto === true && marcada && valida(p)) return { ...opciones, ubicacion: { lat: p.lat, lon: p.lon } };
  const ciudad = b.ciudad?.trim();
  exigir(texto(ciudad, 80));
  return { ...opciones, ciudad };
}

export async function queVisitar(id: string, pedido: Pedido, signal?: AbortSignal, adulto?: boolean | null) {
  assertViajesHabilitado();
  const cuerpo = pedidoRecorrido(pedido, adulto, !!pedido.ubicacion, pedido.ubicacion ?? null);
  return decodeRecorrido(await httpItinerario('POST', '/viajes/' + encodeURIComponent(id) + '/que-visitar', cuerpo, signal), cuerpo.ciudad === undefined);
}

export type Fallo = { tipo: 'cupo'; renueva: string } |
  { tipo: 'sesion' | 'viaje' | 'sinLugares' | 'limite' | 'invalida' | 'apagado' | 'tiempo' | 'generico' | 'red' };
export function falloRecorrido(err: unknown): Fallo {
  const { code, status, extra } = extractApiError(err);
  if (status === 401) return { tipo: 'sesion' };
  if (status === 404 && code === 'viaje_not_found') return { tipo: 'viaje' };
  if (status === 422 && code === 'que_visitar_sin_lugares_cerca') return { tipo: 'sinLugares' };
  if (status === 429) {
    if (code !== 'que_visitar_cupo_diario') return { tipo: 'limite' };
    if (extra.restantes_hoy === 0 && instante(extra.renueva_en)) return { tipo: 'cupo', renueva: extra.renueva_en };
  }
  if (status === 502 && code === 'que_visitar_respuesta_invalida') return { tipo: 'invalida' };
  if (status === 503 && code === 'que_visitar_no_disponible') return { tipo: 'apagado' };
  if ((status === 504 && code === 'que_visitar_tiempo_agotado') || (err instanceof DOMException && err.name === 'AbortError')) return { tipo: 'tiempo' };
  if (err instanceof HttpNetworkError) return { tipo: 'red' };
  return { tipo: 'generico' };
}
