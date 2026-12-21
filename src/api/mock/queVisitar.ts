import { HttpNetworkError } from '../http';
import { assertViajesHabilitado } from '../viajes';
import { decodeRecorrido, type queVisitar } from '../viajesQueVisitar';
import { MockApiError } from './mockApi';
import { viajeDelPlan } from './viajes';
import { state } from './store';

type Caso = '400' | 'cinco' | 'una' | 'largas' | 'cupo' | 'no_disponible' | '502' | '504' | '404' | 'lento' | 'red';
let caso: Caso = 'cinco';
export function simularRecorrido(valor: Caso) { caso = valor; }
const usos = new Map<string, number>();
const ejemplos = [
  ['Parque Francisco Cantón Rosado', 'La plaza principal del pueblo, buena para empezar con un café.', 'Start with coffee in the main square.'],
  ['Calzada de los Frailes', 'Calle tranquila con casas de colores y tiendas pequeñas.', 'A quiet street with colorful houses and small shops.'],
  ['Convento de San Bernardino de Siena', 'Un patio amplio y un museo junto al convento.', 'A spacious courtyard and a museum by the convent.'],
  ['Cenote de la plaza', 'Un cenote en el centro de la ciudad.', 'A cenote in the city center.'],
  ['Mercado municipal', 'Antojitos locales para cerrar el recorrido.', 'Local snacks to finish the route.'],
] as const;

export const queVisitarMock: typeof queVisitar = async (id, { idioma, ciudad }, signal, adulto) => {
  assertViajesHabilitado();
  viajeDelPlan(id);
  const modo = caso;
  if (modo === '400' || (ciudad === undefined && adulto !== true)) throw new MockApiError(400, 'validation_error');
  const cuenta = state.user.id;
  const dia = Math.floor((Date.now() - 6 * 3600000) / 86400000);
  const renueva_en = new Date((dia + 1) * 86400000 + 6 * 3600000).toISOString();
  const clave = cuenta + '/' + dia;
  await new Promise<void>((resolve, reject) => {
    const reloj = setTimeout(resolve, modo === 'lento' ? 12000 : 450);
    signal?.addEventListener('abort', () => { clearTimeout(reloj); reject(new DOMException('', 'AbortError')); }, { once: true });
  });
  signal?.throwIfAborted();
  if (modo === '404' || cuenta !== state.user.id) throw new MockApiError(404, 'viaje_not_found');
  if (modo === 'red') throw new HttpNetworkError(null);
  if (modo === 'no_disponible') throw new MockApiError(503, 'que_visitar_no_disponible');
  const usados = usos.get(clave) ?? 0;
  if (modo === 'cupo' || usados >= 5) throw new MockApiError(429, 'que_visitar_cupo_diario', { restantes_hoy: 0, renueva_en });
  if (modo === '504') throw new MockApiError(504, 'que_visitar_tiempo_agotado');
  // El proveedor respondió 2xx, incluso si luego falla la validación.
  usos.set(clave, usados + 1);
  if (modo === '502') throw new MockApiError(502, 'que_visitar_respuesta_invalida');
  const paradas = ejemplos.slice(0, modo === 'una' ? 1 : 5).map(([nombre, es, en], i) => ({
    nombre: modo === 'largas' ? '東'.repeat(75) + (i + 1) : nombre,
    porque: idioma === 'es' ? es : en, minutos: [45, 60, 60, 75, 60][i]!,
  }));
  return decodeRecorrido({ paradas, restantes_hoy: 4 - usados, renueva_en,
    ...(ciudad === undefined && { ciudad: 'Valladolid' }) }, ciudad === undefined);
};
