import { lugarParada } from './planVisita';
import type { Actividad } from '../../api/viajesItinerario';
import type { Busqueda, Parada } from '../../api/viajesQueVisitar';

const MAPS = 'https://www.google.com/maps/dir/?api=1';
const MAX_INTERMEDIAS = 3;
const MAX_URL = 2048;

function codificar(lugar: string) {
  // Un sustituto UTF-16 aislado no debe impedir que se vea el día entero.
  return encodeURIComponent(lugar.replaceAll('|', ' ').trim().replace(/\p{Surrogate}/gu, '\uFFFD'));
}

type Modo = 'walking' | 'driving' | 'transit';

function enlace(paradas: string[], modo?: Modo) {
  const origen = paradas.length > 1 ? '&origin=' + paradas[0] : '';
  const intermedias = paradas.length > 2 ? '&waypoints=' + paradas.slice(1, -1).join('%7C') : '';
  return MAPS + origen + '&destination=' + paradas[paradas.length - 1] + intermedias + (modo ? '&travelmode=' + modo : '');
}

export function recorridosDelDia(actividades: readonly Pick<Actividad, 'lugar'>[]): string[] {
  const paradas: string[] = [];
  for (const actividad of actividades) {
    const valor = codificar(actividad.lugar ?? '');
    if (valor && valor !== paradas.at(-1)) paradas.push(valor);
  }
  return dividir(paradas);
}

export function mapaVisita(paradas: Parada[], ciudad: string, como: Busqueda['como']) {
  const modo = ({ a_pie: 'walking', auto: 'driving', transporte: 'transit' } as const)[como];
  const lugares = paradas.map(p => codificar(lugarParada(p, ciudad)));
  const rutas = dividir(lugares, modo, paradas);
  return como === 'transporte' && paradas.length > 2 ? { pie: [], tramos: rutas } : { pie: rutas, tramos: [] };
}

/** Maps admite tres intermedias en navegadores móviles y ninguna en transporte. */
function dividir(paradas: string[], modo?: Modo, visitas?: Parada[]): string[] {
  const salto = modo === 'transit' ? 1 : MAX_INTERMEDIAS + 1;
  const tramos: string[] = [];
  let inicio = 0;
  let ultimoIncluido = -1;
  while (inicio < paradas.length) {
    let fin = Math.min(inicio + salto, paradas.length - 1);
    while (fin > inicio && enlace(paradas.slice(inicio, fin + 1), modo).length > MAX_URL) fin--;
    // Si ni dos lugares caben, en una visita conservamos ambos nombres (hasta
    // 80 caracteres cada uno) sin la ciudad. El día mantiene destinos separados.
    if (visitas && fin === inicio && inicio + 1 < paradas.length) {
      fin++;
      tramos.push(enlace(visitas.slice(inicio, fin + 1).map(p => codificar(p.nombre)), modo));
    } else if (fin > ultimoIncluido) tramos.push(enlace(paradas.slice(inicio, fin + 1), modo));
    ultimoIncluido = fin;
    if (fin === paradas.length - 1) break;
    inicio = fin === inicio ? inicio + 1 : fin;
  }
  return tramos;
}
