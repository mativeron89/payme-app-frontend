import type { Actividad } from '../../api/viajesItinerario';

const MAPS = 'https://www.google.com/maps/dir/?api=1';
const MAX_INTERMEDIAS = 3;
const MAX_URL = 2048;

function enlace(paradas: string[]) {
  const origen = paradas.length > 1 ? '&origin=' + paradas[0] : '';
  const intermedias = paradas.length > 2 ? '&waypoints=' + paradas.slice(1, -1).join('%7C') : '';
  return MAPS + origen + '&destination=' + paradas[paradas.length - 1] + intermedias;
}

/** Maps URLs admite tres paradas intermedias en navegadores móviles. */
export function recorridosDelDia(actividades: readonly Pick<Actividad, 'lugar'>[]): string[] {
  const paradas: string[] = [];
  for (const actividad of actividades) {
    const lugar = actividad.lugar?.replaceAll('|', ' ').trim();
    if (!lugar) continue;
    // Un sustituto UTF-16 aislado no debe impedir que se vea el día entero.
    const valor = encodeURIComponent(lugar.replace(/\p{Surrogate}/gu, '\uFFFD'));
    if (valor !== paradas.at(-1)) paradas.push(valor);
  }

  const tramos: string[] = [];
  let inicio = 0;
  let ultimoIncluido = -1;
  while (inicio < paradas.length) {
    let fin = Math.min(inicio + MAX_INTERMEDIAS + 1, paradas.length - 1);
    while (fin > inicio && enlace(paradas.slice(inicio, fin + 1)).length > MAX_URL) fin--;
    // Dos lugares válidos de 120 caracteres pueden superar juntos los 2048
    // al codificarse. En ese caso se conserva cada destino por separado.
    if (fin > ultimoIncluido) tramos.push(enlace(paradas.slice(inicio, fin + 1)));
    ultimoIncluido = fin;
    if (fin === paradas.length - 1) break;
    inicio = fin === inicio ? inicio + 1 : fin;
  }
  return tramos;
}
