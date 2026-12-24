import { api } from '../../api';
import type { Actividad, ItemPlan } from '../../api/viajesItinerario';
import type { Parada, Recorrido } from '../../api/viajesQueVisitar';
import type { Idioma } from '../../i18n/idioma';
import type { T } from './viajesView';

export function nombrePais(codigo: string | null, idioma: Idioma) {
  if (!codigo || !/^[a-z]{2}$/i.test(codigo)) return '';
  try { return new Intl.DisplayNames([idioma], { type: 'region' }).of(codigo.toUpperCase()) ?? ''; }
  catch { return ''; }
}

export function lugarVisible({ titulo, lugar }: Pick<Actividad, 'titulo' | 'lugar'>) {
  const prefijo = titulo + ', ';
  return lugar?.startsWith(prefijo) ? lugar.slice(prefijo.length) : lugar;
}

export function ciudadInicial(items: ItemPlan[], fecha: string | null, hoy: string) {
  const lugares = items.filter(a => a.lugar?.trim()).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const elegido = fecha ? lugares.find(a => a.fecha === fecha) : lugares.find(a => a.fecha >= hoy);
  const lugar = elegido ? lugarVisible(elegido)?.trim() ?? '' : '';
  return Array.from(lugar).length <= 80 ? lugar : '';
}

export function diasDelPlan(desde: string | null, hasta: string | null, items: ItemPlan[]) {
  const dias = new Set(items.map(a => a.fecha));
  if (desde) dias.add(desde);
  if (hasta) dias.add(hasta);
  if (desde && hasta) {
    for (let ms = Date.parse(desde); ms < Date.parse(hasta); ms += 86400000) {
      dias.add(new Date(ms).toISOString().slice(0, 10));
    }
  }
  return [...dias].sort();
}

export function horaCupo(fin: string, idioma: Idioma, t: T, zona = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const mexico = 'America/Mexico_City';
  const hora = (timeZone: string) => new Intl.DateTimeFormat(idioma === 'es' ? 'es-MX' : 'en-US',
    { timeZone, hour: idioma === 'es' ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: idioma === 'es' ? 'h23' : 'h12' })
    .format(new Date(fin));
  return zona === mexico ? t('Puedes pedir más a las {0}, hora de la Ciudad de México.', hora(mexico))
    : t('Puedes pedir más a las {0} de tu zona ({1} en la Ciudad de México).', hora(zona), hora(mexico));
}

export async function sumarEnOrden(id: string, fecha: string, paradas: Parada[], ciudad: string, reanudar: boolean,
  signal: AbortSignal, avance: (confirmadas: number) => void) {
  // Un POST puede haberse confirmado en el servidor pese a perderse la respuesta.
  const items = reanudar ? (await api.getItinerario(id, signal)).items : [];
  const guardadas = new Set(items.filter(a => a.fecha === fecha && a.origen === 'manual').map(a => a.titulo));
  for (const [i, p] of paradas.entries()) {
    signal.throwIfAborted();
    if (!guardadas.has(p.nombre)) {
      const lugar = lugarParada(p, ciudad);
      await api.agregarActividad(id, { fecha, tipo: 'actividad', titulo: p.nombre,
        lugar: Array.from(lugar).length > 120 ? p.nombre : lugar, notas: p.porque }, signal);
    }
    signal.throwIfAborted();
    avance(i + 1);
  }
}

export function lugarParada(p: Parada, ciudad: string) {
  return p.nombre + ', ' + (p.ciudad?.trim() ?? ciudad);
}

// La matriz siempre pertenece al recorrido original, incluso después de varios cambios.
export function planVisible(recorrido: Recorrido, quitadas: readonly number[]) {
  const indices = recorrido.paradas.map((_, i) => i).filter(i => !quitadas.includes(i));
  const paradas = indices.map(i => recorrido.paradas[i]!);
  const tramos = indices.slice(1).map((destino, i) => recorrido.traslados?.[indices[i]!]?.[destino] ?? null);
  return { indices, paradas, tramos };
}

export function duracionVisita(paradas: Parada[], tramos: readonly (number | null)[]) {
  const visita = paradas.reduce((suma, p) => suma + p.minutos, 0);
  const completos = tramos.length > 0 && tramos.length === paradas.length - 1 && tramos.every(m => m !== null);
  const traslado = completos ? tramos.reduce<number>((suma, m) => suma + (m ?? 0), 0) : null;
  return { visita, traslado, total: traslado === null ? null : visita + traslado };
}

// Los símbolos de hora y minuto son iguales en ES y EN.
export function duracionExacta(minutos: number, enHoras = false) {
  if (minutos < (enHoras ? 60 : 90)) return minutos + ' min';
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return horas + ' h' + (resto ? ' ' + resto + ' min' : '');
}
