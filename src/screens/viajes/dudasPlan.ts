import type { Duda, Resolucion, Seleccion } from '../../api/viajesItinerario';
import type { T } from './viajesView';

export function opcionesDeDuda(d: Duda): Resolucion['accion'][] {
  switch (d.motivo) {
    case 'fecha_invalida':
    case 'fecha_sin_anio':
    case 'fecha_heredada': return ['usar_fecha', 'dejar_fuera'];
    case 'hora_o_monto': return ['usar_como', 'sin_valor'];
    case 'sin_actividad': return ['dejar_fuera'];
    default: return ['sin_valor', 'dejar_fuera'];
  }
}

// Omitir una columna cambia el mapeo, nunca es una acción sobre la fila.
export function omitirColumna(s: Seleccion, columna: number): Seleccion {
  return {
    mapeo: { ...s.mapeo, [columna]: 'no_usar' },
    resoluciones: s.resoluciones.filter(r => r.accion === 'dejar_fuera' || r.columna !== columna),
  };
}

export function corregir(dudas: Duda[], anteriores: Resolucion[], r: Resolucion): Resolucion[] {
  const d = dudas.find(d => d.fila === r.fila && (r.accion === 'dejar_fuera' || r.columna === d.columna)
    && opcionesDeDuda(d).includes(r.accion));
  const excluida = (fila: number) => anteriores.some(a => a.fila === fila && a.accion === 'dejar_fuera');
  if (!d || excluida(r.fila)) return anteriores;
  // Una fecha heredada apunta al origen. Si se excluyó, corregir la primera heredada.
  if (r.accion === 'usar_fecha' && d.fila_fecha !== undefined) {
    const origen = d.fila_fecha;
    const destino = excluida(origen) ? dudas.find(x => x.fila_fecha === origen && !excluida(x.fila))?.fila : origen;
    if (destino === undefined) return anteriores;
    r = { ...r, fila: destino };
  }
  return [...anteriores.filter(a => a.fila !== r.fila
    || (r.accion !== 'dejar_fuera' && a.accion !== 'dejar_fuera' && a.columna !== r.columna)), r];
}

export function explicar(d: Duda, t: T) {
  switch (d.motivo) {
    case 'fecha_invalida': return d.valor ? t('“{0}” no es una fecha', d.valor) : t('Elige una fecha válida.');
    case 'fecha_heredada': return d.fila_fecha === undefined ? t('Elige una fecha válida.') : t('Revisa la fecha de la fila {0}.', d.fila_fecha);
    case 'fecha_sin_anio': return t('Falta el año de la fecha.');
    case 'hora_o_monto': return d.valor ? t('“{0}” puede ser hora o monto', d.valor) : t('¿Es hora o monto?');
    case 'hora_invalida': return t('La hora no es válida.');
    case 'monto_invalido': return t('El monto no es válido.');
    case 'moneda_no_admitida': return t('Usa pesos mexicanos, dólares o euros.');
    case 'link_invalido': return t('El link no es válido.');
    case 'lugar_invalido': return t('El lugar es demasiado largo.');
    case 'notas_largas': return t('Las notas son demasiado largas.');
    case 'titulo_largo': return t('El título es demasiado largo.');
    case 'valor_repetido': return t('Este valor se repite.');
    case 'sin_actividad': return t('Falta la actividad de este día.');
  }
}
