import { extractApiError } from './errors';
import { httpItinerario } from './http';
import { assertViajesHabilitado, ViajesResponseError } from './viajes';

export const TIPOS = ['fecha', 'hora', 'lugar', 'alojamiento', 'actividad', 'transporte', 'link', 'notas', 'monto', 'no_usar'] as const;
export type Tipo = typeof TIPOS[number];
const motivos = ['fecha_invalida', 'fecha_heredada', 'fecha_sin_anio', 'hora_o_monto', 'hora_invalida',
  'monto_invalido', 'moneda_no_admitida', 'link_invalido', 'lugar_invalido', 'notas_largas', 'titulo_largo',
  'valor_repetido', 'sin_actividad'] as const;
export interface Duda {
  fila: number; columna: number; valor?: string; motivo: typeof motivos[number]; fila_fecha?: number; titulo?: string | null;
}
export interface Columna {
  indice: number; nombre: string | null; letra?: string; ejemplo: string; tipo_propuesto: Tipo; confianza: 'alta' | 'media' | 'baja';
}
interface Resultado {
  filas_con_dudas: Duda[]; rango: { desde: string; hasta: string } | null; sin_fechas: boolean;
}
export interface Interpretacion {
  origen: 'ia' | 'reglas';
  items: Actividad[];
  filas_con_dudas: Duda[];
  rango: Resultado['rango'];
}
export interface VistaPlan extends Resultado {
  interpretacion?: Interpretacion;
  id: string; expira_en: string; columnas: Columna[]; filas_total: number; nombre_sugerido: string;
  sin_encabezados: boolean; hojas: string[]; hoja: number | null;
}
export interface Actividad {
  fecha: string; hora: string | null; tipo: 'alojamiento' | 'actividad' | 'transporte' | 'otro';
  titulo: string; lugar: string | null; link: string | null; notas: string | null; monto_cents: number | null;
  moneda: string | null; origen: 'manual' | 'excel'; fila_origen: number | null;
}
export interface ItemPlan extends Actividad { id: string }
export interface Renglon extends ItemPlan { realizado: boolean; puedo_editar: boolean }
export interface Plan { items: Renglon[]; en_inicio: boolean }
export interface Reloj { fecha_local: string; hora_local: string }
export type Edicion = Pick<Actividad, 'fecha' | 'hora' | 'titulo' | 'lugar' | 'notas'>;
export interface Previo extends Resultado { items: Actividad[]; items_total: number }
export type Resolucion = { fila: number; accion: 'dejar_fuera' } | { fila: number; columna: number } & (
  { accion: 'usar_como'; tipo: 'hora' | 'monto' } | { accion: 'usar_fecha'; fecha: string } | { accion: 'sin_valor' }
);
export interface Seleccion { mapeo: Record<number, Tipo>; resoluciones: Resolucion[] }
export interface PedidoPrevio extends Seleccion { moneda?: string }
export type FechaPlan = { fila: number; accion: 'dejar_fuera' } | { fila: number; accion: 'usar_fecha'; fecha: string };
export type Confirmacion = { modo: 'sumar' | 'reemplazar' } & (
  Seleccion | { interpretacion: true; resoluciones: FechaPlan[] }
);
export interface ResumenPlan {
  viaje_id: string; importacion_id: string; modo: Confirmacion['modo']; filas_importadas: number; items_importados: number;
}

function exigir(ok: unknown): asserts ok {
  if (!ok) throw new ViajesResponseError('itinerario');
}
function objeto(v: unknown, claves: string): asserts v is Record<string, unknown> {
  const campos = claves.split(' ');
  exigir(v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype
    && Object.keys(v).length === campos.length && campos.every(k => Object.hasOwn(v, k)));
}
const texto = (s: unknown, max: number): s is string => typeof s === 'string' && !s.includes('\0') && Array.from(s).length <= max;
const numero = (n: unknown, max: number, min = 0): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const uuid = (s: unknown) => typeof s === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(s);
const fecha = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s))
  && new Date(s).toISOString().slice(0, 10) === s;
function enlace(s: unknown) {
  if (!texto(s, 500) || !/^https:\/\/[^/?#]/.test(s) || /[\s\\\p{Cc}]/u.test(s)) return false;
  try {
    const u = new URL(s);
    return !!u.hostname && !u.username && !u.password;
  } catch { return false; }
}

export function decodeDudas(v: unknown, error = false): Duda[] {
  exigir(Array.isArray(v) && v.length <= 100000);
  for (const d of v) {
    const heredada = d?.motivo === 'fecha_heredada';
    const valor = !error && !heredada && d && Object.hasOwn(d, 'valor');
    objeto(d, 'fila columna motivo' + (heredada ? ' fila_fecha' : valor ? ' valor' : ''));
    exigir(numero(d.fila, 2000, 1) && numero(d.columna, 49) && motivos.some(m => m === d.motivo)
      && (!heredada || numero(d.fila_fecha, d.fila - 1, 1)) && (!valor || texto(d.valor, 60)));
  }
  return v as Duda[];
}

function rango(v: unknown) {
  if (v === null) return;
  objeto(v, 'desde hasta');
  exigir(fecha(v.desde) && fecha(v.hasta) && v.desde <= v.hasta);
}

export function dudasDeFecha(v: unknown, columnas: number, error = false, primera = 1): Duda[] {
  exigir(Array.isArray(v) && v.length <= 300);
  const filas = new Set<number>();
  for (const d of v) {
    const valor = !error && d && Object.hasOwn(d, 'valor');
    objeto(d, 'fila columna motivo' + (valor ? ' valor' : '') + (error ? '' : ' titulo'));
    exigir(error || d.titulo === null || texto(d.titulo, 120));
    exigir(numero(d.fila, 2000, primera) && !filas.has(d.fila) && numero(d.columna, columnas - 1)
      && (d.motivo === 'fecha_invalida' || d.motivo === 'fecha_sin_anio' || d.motivo === 'fecha_heredada')
      && (!valor || texto(d.valor, 60)));
    filas.add(d.fila);
  }
  return v as Duda[];
}

function validarInterpretacion(v: unknown, columnas: number, primera: number) {
  objeto(v, 'origen items filas_con_dudas rango');
  exigir(v.origen === 'ia' || v.origen === 'reglas');
  actividades(v.items, false);
  const dudas = dudasDeFecha(v.filas_con_dudas, columnas, false, primera);
  exigir(Array.isArray(v.items) && v.items.length + dudas.length <= 300);
  rango(v.rango);
}

function resultado(o: Record<string, unknown>) {
  exigir(typeof o.sin_fechas === 'boolean');
  rango(o.rango);
  exigir(o.rango === null || !o.sin_fechas);
  decodeDudas(o.filas_con_dudas);
}

export function decodeVista(v: unknown): VistaPlan {
  const armado = v != null && Object.hasOwn(v, 'interpretacion');
  objeto(v, 'id expira_en columnas filas_total filas_con_dudas rango nombre_sugerido sin_fechas sin_encabezados hojas hoja'
    + (armado ? ' interpretacion' : ''));
  resultado(v);
  exigir(uuid(v.id) && typeof v.expira_en === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v.expira_en)
    && fecha(v.expira_en.slice(0, 10)) && Number.isFinite(Date.parse(v.expira_en)) && texto(v.nombre_sugerido, 80)
    && typeof v.sin_encabezados === 'boolean' && numero(v.filas_total, 2000, 1)
    && Array.isArray(v.hojas) && v.hojas.every(h => texto(h, 60))
    && (v.hojas.length ? numero(v.hoja, v.hojas.length - 1) : v.hoja === null)
    && Array.isArray(v.columnas) && numero(v.columnas.length, 50, 1));
  for (const [i, c] of v.columnas.entries()) {
    objeto(c, 'indice nombre ejemplo tipo_propuesto confianza' + (v.sin_encabezados ? ' letra' : ''));
    exigir(c.indice === i && texto(c.ejemplo, 60) && TIPOS.some(t => t === c.tipo_propuesto)
      && ['alta', 'media', 'baja'].some(t => t === c.confianza)
      && (v.sin_encabezados ? c.nombre === null && c.letra === (i < 26 ? '' : 'A') + String.fromCharCode(65 + i % 26)
        : texto(c.nombre, 1000)));
  }
  if (armado) validarInterpretacion(v.interpretacion, v.columnas.length, v.sin_encabezados ? 1 : 2);
  exigir(decodeDudas(v.filas_con_dudas).every(d => d.columna < (v.columnas as Columna[]).length
    && d.fila >= (v.sin_encabezados ? 1 : 2) && d.fila <= Number(v.filas_total) + (v.sin_encabezados ? 0 : 1)));
  return v as unknown as VistaPlan;
}

function actividades(items: unknown, confirmado: boolean, compartido = false) {
  exigir(Array.isArray(items) && items.length <= 300);
  for (const a of items) {
    objeto(a, 'fecha hora tipo titulo lugar link notas monto_cents moneda origen fila_origen' + (confirmado ? ' id' : '')
      + (compartido ? ' realizado puedo_editar' : ''));
    exigir(!compartido || (typeof a.realizado === 'boolean' && typeof a.puedo_editar === 'boolean'));
    exigir((!confirmado || uuid(a.id)) && fecha(a.fecha) && (a.hora === null || (typeof a.hora === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.hora)))
      && ['alojamiento', 'actividad', 'transporte', 'otro'].some(t => t === a.tipo) && texto(a.titulo, 120) && a.titulo.trim()
      && (a.lugar === null || texto(a.lugar, 120)) && (a.notas === null || texto(a.notas, 500)) && (a.link === null || enlace(a.link))
      && (a.moneda === null || ['MXN', 'USD', 'EUR'].some(m => m === a.moneda))
      && (a.monto_cents === null || (numero(a.monto_cents, Number.MAX_SAFE_INTEGER) && (!confirmado || a.moneda !== null)))
      && (a.origen === 'excel' ? numero(a.fila_origen, 2001, 2) : confirmado && a.origen === 'manual' && a.fila_origen === null));
  }
}
export function decodePrevio(v: unknown): Previo {
  objeto(v, 'items items_total filas_con_dudas rango sin_fechas');
  resultado(v);
  actividades(v.items, false);
  exigir(Array.isArray(v.items) && v.items_total === v.items.length);
  return v as unknown as Previo;
}
export function decodeResumen(v: unknown): ResumenPlan {
  objeto(v, 'viaje_id importacion_id modo filas_importadas items_importados');
  exigir(uuid(v.viaje_id) && uuid(v.importacion_id) && (v.modo === 'sumar' || v.modo === 'reemplazar')
    && numero(v.items_importados, 300, 1) && numero(v.filas_importadas, v.items_importados, 1));
  return v as unknown as ResumenPlan;
}
export function decodeItinerario(v: unknown): Plan {
  objeto(v, 'items en_inicio');
  exigir(typeof v.en_inicio === 'boolean');
  actividades(v.items, true, true);
  const items = v.items as Renglon[];
  exigir(new Set(items.map(a => a.id)).size === items.length);
  return { items, en_inicio: v.en_inicio };
}

const impRuta = (imp: string) => '/viajes/itinerario/importaciones/' + encodeURIComponent(imp);
const viajeRuta = (id: string) => '/viajes/' + encodeURIComponent(id) + '/itinerario';
export type AltaManual = { fecha: string; tipo: 'actividad'; titulo: string; lugar: string; notas: string };
export function decodeManual(v: unknown) {
  objeto(v, 'item');
  actividades([v.item], true);
  const item = v.item as ItemPlan;
  exigir(item.origen === 'manual' && item.tipo === 'actividad' && item.hora === null && item.link === null
    && item.moneda === null && item.monto_cents === null);
  return item;
}

export function falloManual(err: unknown) {
  const { code, status } = extractApiError(err);
  if (status === 403 && code === 'viaje_not_creator') return code;
  if (status === 409 && (code === 'viaje_closed' || code === 'itinerario_lleno')) return code;
  return 'parcial';
}

function resolucionDeFecha(r: FechaPlan): FechaPlan {
  exigir(numero(r.fila, 2000, 1));
  if (r.accion === 'dejar_fuera') return { fila: r.fila, accion: r.accion };
  exigir(r.accion === 'usar_fecha' && fecha(r.fecha));
  return { fila: r.fila, accion: r.accion, fecha: r.fecha };
}

export const itinerarioReal = {
  async agregarActividad(id: string, { fecha, titulo, lugar, notas }: AltaManual, signal?: AbortSignal) {
    assertViajesHabilitado();
    const cuerpo = { fecha, titulo, lugar, notas, tipo: 'actividad' };
    return decodeManual(await httpItinerario('POST', viajeRuta(id), cuerpo, signal));
  },
  async subirPlanilla(archivo: File, hoja?: number, signal?: AbortSignal) {
    assertViajesHabilitado();
    const form = new FormData();
    form.append('archivo', archivo);
    const ruta = '/viajes/itinerario/importaciones?interpretacion=2' + (hoja === undefined ? '' : '&hoja=' + encodeURIComponent(hoja));
    return decodeVista(await httpItinerario('POST', ruta, form, signal));
  },
  async getImportacion(imp: string, signal?: AbortSignal) {
    assertViajesHabilitado();
    const vista = decodeVista(await httpItinerario('GET', impRuta(imp) + '?interpretacion=2', undefined, signal));
    exigir(vista.id === imp);
    return vista;
  },
  async cancelarImportacion(imp: string) {
    assertViajesHabilitado();
    exigir(await httpItinerario('DELETE', impRuta(imp)) === undefined);
  },
  async previsualizarItinerario(imp: string, pedido: PedidoPrevio, signal?: AbortSignal) {
    assertViajesHabilitado();
    return decodePrevio(await httpItinerario('POST', impRuta(imp) + '/previsualizar', pedido, signal));
  },
  async confirmarItinerario(id: string, imp: string, pedido: Confirmacion, signal?: AbortSignal) {
    assertViajesHabilitado();
    const cuerpo = 'interpretacion' in pedido ? {
      interpretacion: true, modo: pedido.modo,
      resoluciones: pedido.resoluciones.map(resolucionDeFecha),
    } : { mapeo: pedido.mapeo, resoluciones: pedido.resoluciones, modo: pedido.modo };
    const respuesta = decodeResumen(await httpItinerario('POST', viajeRuta(id) + '/importaciones/' + encodeURIComponent(imp) + '/confirmar', cuerpo, signal));
    exigir(respuesta.viaje_id === id && respuesta.importacion_id === imp);
    return respuesta;
  },
  async guardarActividad(id: string, item: string | null, { fecha, hora, titulo, lugar, notas }: Edicion, signal?: AbortSignal) {
    assertViajesHabilitado();
    const ruta = viajeRuta(id);
    const campos = { fecha, hora, titulo, lugar, notas };
    const v = item === null
      ? await httpItinerario('POST', ruta, { ...campos, tipo: 'actividad' }, signal)
      : await httpItinerario('PATCH', ruta + '/' + encodeURIComponent(item), campos, signal);
    objeto(v, 'item');
    actividades([v.item], true);
    const recibido = v.item as ItemPlan;
    exigir(item === null ? recibido.origen === 'manual' : recibido.id === item);
    return recibido;
  },
  async borrarActividad(id: string, item: string, signal?: AbortSignal) {
    assertViajesHabilitado();
    exigir(await httpItinerario('DELETE', viajeRuta(id) + '/' + encodeURIComponent(item), undefined, signal) === undefined);
  },
  async planEnInicio(id: string, en_inicio: boolean, signal?: AbortSignal) {
    assertViajesHabilitado();
    const v = await httpItinerario('PUT', viajeRuta(id) + '/en-inicio', { en_inicio }, signal);
    objeto(v, 'en_inicio');
    exigir(typeof v.en_inicio === 'boolean' && v.en_inicio === en_inicio);
    return v.en_inicio;
  },
  async marcarActividad(id: string, item: string, realizado: boolean, { fecha_local, hora_local }: Reloj, signal?: AbortSignal) {
    assertViajesHabilitado();
    const ruta = viajeRuta(id) + '/' + encodeURIComponent(item) + '/realizado?viaje_version=17';
    return decodeItinerario(await httpItinerario('PUT', ruta, { realizado, fecha_local, hora_local }, signal));
  },
  async getItinerario(id: string, signal?: AbortSignal) {
    assertViajesHabilitado();
    return decodeItinerario(await httpItinerario('GET', viajeRuta(id) + '?viaje_version=17', undefined, signal));
  },
};
