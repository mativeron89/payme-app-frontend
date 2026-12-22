import { assertViajesHabilitado } from '../viajes';
import { decodeManual, decodeItinerario, decodePrevio, decodeResumen, decodeVista, type Actividad, type ItemPlan, type Columna, type Duda,
  type FechaPlan, type itinerarioReal, type PedidoPrevio, type ResumenPlan, type Tipo, type VistaPlan } from '../viajesItinerario';
import { MockApiError } from './mockApi';
import { state } from './store';
import { guardarPlan, viajeDelPlan } from './viajes';

interface Borrador {
  cuenta: string;
  vence: number;
  vista?: VistaPlan;
  recibo?: ResumenPlan;
  caso: string;
}
// Sólo ejemplos sintéticos. El mock no interpreta ni guarda el contenido del archivo.
const borradores = new Map<string, Borrador>();
function programarPurga(id: string) { setTimeout(() => borradores.delete(id), 1800000); }
function buscar(id: string) {
  assertViajesHabilitado();
  const b = borradores.get(id);
  if (!b || b.cuenta !== state.user.id) throw new MockApiError(404, 'importacion_no_encontrada');
  if (b.vence <= Date.now()) {
    borradores.delete(id);
    throw new MockApiError(410, 'importacion_vencida');
  }
  return b;
}
function vista(id: string) {
  const v = buscar(id).vista;
  if (!v) throw new MockApiError(404, 'importacion_no_encontrada');
  return v;
}

const destinos = ['Brisalta', 'Valdenube', 'Luzmar', 'Rocavela', 'Pinarisco', 'Villaluna', 'Puertosol'];
const paradas = ['Mirador', 'Mercado', 'Paseo', 'Museo', 'Jardín', 'Plaza', 'Galería', 'Faro', 'Teatro'];
const horas = ['08:40', '09:30', '11:00', '12:30', '14:00', '16:00', '16:30', '17:00', '19:30'];

function semana(conDudas: boolean, resoluciones: (FechaPlan | PedidoPrevio['resoluciones'][number])[], tipos: Tipo[]) {
  const items: Actividad[] = [];
  const filas_con_dudas: Duda[] = [];
  destinos.forEach((lugar, dia) => paradas.forEach((parada, indice) => {
    const fila = 4 + dia * paradas.length + indice;
    const r = resoluciones.find(r => r.fila === fila && (r.accion === 'usar_fecha' || r.accion === 'dejar_fuera'));
    if (r?.accion === 'dejar_fuera') return;
    if (conDudas && (fila === 13 || fila === 14) && !r) {
      filas_con_dudas.push({ fila, columna: 0, motivo: 'fecha_invalida', ...(fila === 13 ? { valor: '?' } : {}) });
      return;
    }
    const tipo = tipos[3];
    const usaTitulo = tipo === 'actividad' || tipo === 'transporte' || tipo === 'alojamiento';
    if (!tipos.includes('fecha') || (!usaTitulo && tipos[1] !== 'lugar')) return;
    items.push({ fecha: r?.accion === 'usar_fecha' ? r.fecha : '2026-10-' + String(5 + dia).padStart(2, '0'),
      hora: tipos[2] === 'hora' ? horas[indice]! : null, tipo: usaTitulo ? tipo : 'otro',
      titulo: usaTitulo ? parada + ' de ' + lugar : lugar, lugar: tipos[1] === 'lugar' ? lugar : null,
      notas: tipos[4] === 'notas' && indice % 2 ? '15 min' : null,
      monto_cents: null, moneda: null, link: null, origen: 'excel', fila_origen: fila });
  }));
  const fechas = items.map(a => a.fecha).sort();
  return { items, filas_con_dudas, rango: fechas.length ? { desde: fechas[0]!, hasta: fechas.at(-1)! } : null };
}

function ejemplo(hoja: number | null, caso: string, vence: number): VistaPlan {
  const sin = caso === 'sin-fechas';
  const columnas: Columna[] = [];
  function agregar(nombre: string, ejemplo: string, tipo_propuesto: Tipo) {
    columnas.push({ indice: columnas.length, nombre, ejemplo, tipo_propuesto, confianza: tipo_propuesto === 'no_usar' ? 'baja' : 'alta' });
  }
  if (caso === 'semana' || caso === 'fechas') {
    if (hoja !== null && hoja !== 0) throw new MockApiError(400, 'planilla_hoja');
    agregar('FECHA', '05/10/2026', 'fecha');
    agregar('CIUDAD', 'Brisalta', 'lugar');
    agregar('HORA', '16:30 pm', 'hora');
    agregar('LUGAR', 'Mirador de Brisalta', 'actividad');
    agregar('ACTIVIDAD', '15 min', 'notas');
    const plan = semana(caso === 'fechas', [], columnas.map(c => c.tipo_propuesto));
    return { id: crypto.randomUUID(), expira_en: new Date(vence).toISOString(), columnas, filas_total: 63,
      sin_fechas: false, nombre_sugerido: 'Siete ciudades', sin_encabezados: false, hojas: hoja === null ? [] : ['Plan'],
      hoja, rango: plan.rango, filas_con_dudas: plan.filas_con_dudas,
      interpretacion: { origen: caso === 'fechas' ? 'ia' : 'reglas', ...plan, filas_con_dudas: plan.filas_con_dudas.map(d => ({
        ...d, titulo: d.fila === 13 ? 'Mirador de Valdenube' : null,
      })) } };
  }
  agregar(sin ? 'Cuándo' : 'Día', '5/10/2026', sin ? 'no_usar' : 'fecha');
  agregar('Ciudad', 'Cancún', 'lugar');
  agregar('Qué hacemos', 'Cenote Ik Kil', 'actividad');
  agregar('Cómo llegamos', 'Vuelo MEX–CUN', 'transporte');
  agregar('Hotel', 'Hotel Playa Azul', 'alojamiento');
  agregar('Reserva', 'localhost', 'link');
  agregar('Observaciones', '17.30', 'notas');
  agregar('Referencia privada', 'Ejemplo descartado', 'no_usar');
  const hojas = hoja === null ? [] : caso === 'dos-hojas' ? ['Primera hoja', 'Segunda hoja'] : ['Plan'];
  if (hoja !== null && !hojas[hoja]) throw new MockApiError(400, 'planilla_hoja');
  return { id: crypto.randomUUID(), expira_en: new Date(vence).toISOString(), columnas, filas_total: 4, sin_fechas: sin,
    nombre_sugerido: hoja === 1 ? 'Islas' : 'Cancún 2026', sin_encabezados: false, hojas, hoja,
    rango: sin ? null : { desde: '2026-10-05', hasta: '2026-10-07' },
    filas_con_dudas: dudas(caso, sin, true) };
}

function dudas(caso: string, sin: boolean, ambigua: boolean): Duda[] {
  const filas: Duda[] = [];
  if (caso === 'dudas') {
    if (!sin) filas.push({ fila: 3, columna: 0, valor: 'fin de semana', motivo: 'fecha_invalida' });
    if (ambigua) filas.push({ fila: 4, columna: 6, valor: '17.30', motivo: 'hora_o_monto' });
  }
  return filas;
}
function evaluar(id: string, { mapeo, resoluciones, moneda }: PedidoPrevio) {
  const v = vista(id);
  const tipos = v.columnas.map(c => mapeo[c.indice] ?? c.tipo_propuesto);
  const columnas = tipos.flatMap((t, i) => ['fecha', 'hora', 'lugar', 'link', 'monto'].includes(t)
    && tipos.indexOf(t) !== tipos.lastIndexOf(t) ? [i] : []);
  if (columnas.length) throw new MockApiError(400, 'columnas_repetidas', { columnas });
  const sin = !tipos.includes('fecha');
  if (v.interpretacion) {
    const plan = semana(buscar(id).caso === 'fechas', resoluciones, tipos);
    return decodePrevio({ ...plan, items_total: plan.items.length, sin_fechas: sin });
  }
  const pendientes = dudas(buscar(id).caso, sin, !['hora', 'monto', 'no_usar'].includes(tipos[6]!))
    .filter(d => !resoluciones.some(r => r.fila === d.fila && (r.accion === 'dejar_fuera' || r.columna === d.columna)));
  const items: Actividad[] = [];
  const filas = [
    ['2026-10-05', 'Cancún', 'Vuelo MEX–CUN', 3, '08:40'],
    ['2026-10-05', 'Cancún', 'Hotel Playa Azul', 4, null],
    ['2026-10-06', 'Isla Mujeres', 'Playa Norte', 2, null],
    ['2026-10-07', 'Valladolid', v.hoja === 1 ? 'Paseo por la isla' : 'Cenote Ik Kil', 2, '10:00'],
  ] as const;
  if (!sin) filas.forEach(([fecha, lugar, titulo, col, hora], i) => {
    const fila = i + 2;
    if (pendientes.some(d => d.fila === fila) || resoluciones.some(r => r.fila === fila && r.accion === 'dejar_fuera')) return;
    const dia = resoluciones.find(r => r.fila === fila && r.accion === 'usar_fecha');
    const valor = resoluciones.find(r => r.fila === fila && r.accion === 'usar_como');
    const importe = valor?.accion === 'usar_como' && valor.tipo === 'monto';
    const tipo = tipos[col];
    const usaTitulo = tipo === 'actividad' || tipo === 'alojamiento' || tipo === 'transporte';
    if (!usaTitulo && tipos[1] !== 'lugar') return;
    items.push({ fecha: dia?.accion === 'usar_fecha' ? dia.fecha : fecha, titulo: usaTitulo ? titulo : lugar,
      lugar: tipos[1] === 'lugar' ? lugar : null, tipo: usaTitulo ? tipo : 'otro', fila_origen: fila, origen: 'excel',
      hora: valor?.accion === 'usar_como' && valor.tipo === 'hora' ? '17:30' : hora,
      monto_cents: importe ? 1730 : null, moneda: importe ? moneda ?? null : null, notas: i === 1 && tipos[7] === 'notas' ? 'Ejemplo de referencia' : null,
      link: i === 3 && tipos[5] === 'link' ? 'https://localhost/plan' : null });
  });
  const fechas = items.map(a => a.fecha).sort();
  return decodePrevio({ items, items_total: items.length, filas_con_dudas: pendientes, sin_fechas: sin,
    rango: fechas.length ? { desde: fechas[0], hasta: fechas.at(-1) } : null });
}

let alta: 'normal' | '403' | 'cerrado' | 'lleno' | 'mitad' = 'normal';
let contador = 0;
export function simularAlta(caso: typeof alta) { alta = caso; contador = 0; }

export const itinerarioMock: typeof itinerarioReal = {
  async agregarActividad(id, pedido, signal) {
    assertViajesHabilitado();
    await new Promise(resolve => setTimeout(resolve, 100));
    signal?.throwIfAborted();
    const v = viajeDelPlan(id, true);
    if (alta === '403') throw new MockApiError(403, 'viaje_not_creator');
    if (alta === 'cerrado') throw new MockApiError(409, 'viaje_closed');
    if (alta === 'lleno') throw new MockApiError(409, 'itinerario_lleno');
    const item = decodeManual({ item: { ...pedido, id: crypto.randomUUID(), hora: null, link: null,
      moneda: null, monto_cents: null, origen: 'manual', fila_origen: null } });
    guardarPlan(id, [...v.itinerario ?? [], item]);
    // Respuesta perdida tras escribir: la relectura debe encontrar también esta parada.
    if (alta === 'mitad' && ++contador === 3) throw new MockApiError(500, 'itinerario_error');
    return item;
  },
  async subirPlanilla(archivo, hoja, signal) {
    assertViajesHabilitado();
    const cuenta = state.user.id;
    const nombre = archivo.name.split('.')[0]!;
    // Los nombres de las pruebas anteriores reproducen una respuesta sin interpretación.
    const caso = ['plan', 'fechas', 'lleno', 'sin-fechas', 'dos-hojas', 'dudas', 'ilegible', 'cupo', 'lenta', 'vencida', 'revisar'].includes(nombre) ? nombre : 'semana';
    await new Promise(resolve => setTimeout(resolve, 450));
    signal?.throwIfAborted();
    if (cuenta !== state.user.id) throw new MockApiError(403, 'user_suspended');
    if (archivo.size > 2097152) throw new MockApiError(413, 'planilla_muy_grande');
    if (!archivo.size || !/\.(xlsx|csv)$/i.test(archivo.name) || caso === 'ilegible') throw new MockApiError(400, 'planilla_ilegible');
    if (caso === 'lleno') throw new MockApiError(409, 'itinerario_lleno');
    if (caso === 'cupo') throw new MockApiError(429, 'itinerario_cupo');
    if (caso === 'lenta') throw new MockApiError(408, 'itinerario_subida_lenta');
    const csv = /\.csv$/i.test(archivo.name);
    if (csv && hoja !== undefined) throw new MockApiError(400, 'planilla_hoja');
    const vence = Date.now() + 1800000;
    const v = ejemplo(csv ? null : hoja ?? 0, caso, vence);
    borradores.set(v.id, { cuenta, vence, vista: v, caso });
    programarPurga(v.id);
    return decodeVista(structuredClone(v));
  },
  async getImportacion(id, signal) {
    signal?.throwIfAborted();
    return decodeVista(structuredClone(vista(id)));
  },
  async cancelarImportacion(id) { buscar(id); borradores.delete(id); },
  async previsualizarItinerario(id, pedido, signal) {
    signal?.throwIfAborted();
    if (buscar(id).caso === 'vencida') throw new MockApiError(410, 'importacion_vencida');
    return evaluar(id, pedido);
  },
  async confirmarItinerario(id, imp, pedido, signal) {
    signal?.throwIfAborted();
    const b = buscar(imp);
    const v = viajeDelPlan(id, true);
    if (pedido.modo === 'reemplazar' && v.creado_por !== state.user.id) throw new MockApiError(403, 'viaje_not_creator');
    if (b.recibo) {
      if (b.recibo.viaje_id !== id) throw new MockApiError(404, 'importacion_no_encontrada');
      return decodeResumen(b.recibo);
    }
    if ('interpretacion' in pedido) {
      const pendientes = new Set(b.vista?.interpretacion?.filas_con_dudas.map(d => d.fila));
      if (!b.vista?.interpretacion || 'mapeo' in pedido || pedido.resoluciones.some(r => !pendientes.delete(r.fila))) {
        throw new MockApiError(400, 'validation_error');
      }
    }
    const { items, filas_con_dudas } = 'interpretacion' in pedido
      ? semana(b.caso === 'fechas', pedido.resoluciones, vista(imp).columnas.map(c => c.tipo_propuesto))
      : evaluar(imp, { ...pedido, moneda: v.moneda ?? 'MXN' });
    if (b.caso === 'revisar' && !pedido.resoluciones.length) throw new MockApiError(422, 'itinerario_filas_con_dudas', {
      filas_con_dudas: [{ fila: 3, columna: 0, motivo: 'fecha_invalida' }],
    });
    if (filas_con_dudas.length) throw new MockApiError(422, 'itinerario_filas_con_dudas', {
      filas_con_dudas: filas_con_dudas.map(({ valor: _, ...d }) => d),
    });
    if (!items.length) throw new MockApiError(422, 'itinerario_sin_fechas');
    const anteriores = pedido.modo === 'sumar' ? v.itinerario ?? [] : [];
    guardarPlan(id, [...anteriores, ...items.map(a => ({ ...a, id: crypto.randomUUID() }))]);
    b.vista = undefined;
    b.caso = 'confirmado';
    b.recibo = { viaje_id: id, importacion_id: imp, modo: pedido.modo, filas_importadas: items.length, items_importados: items.length };
    return decodeResumen(b.recibo);
  },
  async guardarActividad(id, item, campos, signal) {
    assertViajesHabilitado();
    signal?.throwIfAborted();
    const v = viajeDelPlan(id, true);
    const items = v.itinerario ?? [];
    const anterior = item === null ? null : buscarItem(v, item, true);
    const nuevo: ItemPlan = { ...(anterior ?? { id: crypto.randomUUID(), origen: 'manual', fila_origen: null,
      tipo: 'actividad', link: null, moneda: null, monto_cents: null }), ...campos };
    guardarPlan(id, anterior ? items.map(a => a === anterior ? nuevo : a) : [...items, nuevo]);
    return structuredClone(nuevo);
  },
  async borrarActividad(id, item, signal) {
    assertViajesHabilitado();
    signal?.throwIfAborted();
    const v = viajeDelPlan(id, true);
    buscarItem(v, item, true);
    guardarPlan(id, (v.itinerario ?? []).filter(a => a.id !== item));
  },
  async planEnInicio(id, visible, signal) {
    assertViajesHabilitado();
    signal?.throwIfAborted();
    const v = viajeDelPlan(id, true);
    const oculto = new Set(v.planOculto);
    if (visible) oculto.delete(state.user.id);
    else oculto.add(state.user.id);
    v.planOculto = [...oculto];
    guardarPlan(id, v.itinerario ?? []);
    return visible;
  },
  async marcarActividad(id, item, realizado, reloj, signal) {
    assertViajesHabilitado();
    signal?.throwIfAborted();
    const v = viajeDelPlan(id, true);
    const a = buscarItem(v, item, false);
    const hechos = new Set(v.hechosPlan);
    const items = v.itinerario ?? [];
    const hora = a.hora;
    if (realizado && hora && a.fecha === reloj.fecha_local && !v.corridosPlan?.includes(item)) {
      const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
      const delta = minutos(reloj.hora_local) - minutos(hora);
      const posteriores = items.filter(b => b.fecha === a.fecha && b.hora && b.hora > hora);
      if (delta > 0 && delta <= 180 && !posteriores.some(b => hechos.has(b.id))) {
        (v.corridosPlan ??= []).push(item);
        for (const b of posteriores) {
          const m = Math.min(1439, minutos(b.hora!) + delta);
          b.hora = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
        }
      }
    }
    if (realizado) hechos.add(item);
    else hechos.delete(item);
    v.hechosPlan = [...hechos];
    guardarPlan(id, items);
    return itinerarioMock.getItinerario(id, signal);
  },
  async getItinerario(id, signal) {
    assertViajesHabilitado();
    signal?.throwIfAborted();
    const v = viajeDelPlan(id);
    const items = (v.itinerario ?? []).map(a => ({ ...a, realizado: v.hechosPlan?.includes(a.id) ?? false,
      puedo_editar: editable(v, a.id) }));
    return decodeItinerario({ en_inicio: !v.planOculto?.includes(state.user.id),
      items: items.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora ?? '99').localeCompare(b.hora ?? '99')) });
  },
};

type Viaje = ReturnType<typeof viajeDelPlan>;
function editable(v: Viaje, id: string) {
  return v.creado_por === state.user.id || v.autoresPlan?.[id] === state.user.id;
}
function buscarItem(v: Viaje, id: string, editar: boolean) {
  const item = v.itinerario?.find(a => a.id === id);
  if (!item) throw new MockApiError(404, 'itinerario_item_no_encontrado');
  if (editar && !editable(v, id)) throw new MockApiError(403, 'itinerario_item_ajeno');
  return item;
}
