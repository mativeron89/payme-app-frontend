import { afterEach, expect, it, vi } from 'vitest';
import { decodeDudas, decodeVista, decodePrevio, decodeResumen, decodeItinerario } from './viajesItinerario';
import { httpRequest } from './http';
import { saveSession } from './storage';
import { api } from './index';
import { aplicarConfigViajes, reiniciarViajesParaTests } from './viajes';

const id = '1c000000-0000-4000-8000-000000000001';
const viaje = '1c000000-0000-4000-8000-000000000002';
const columna = { indice: 0, nombre: 'Día', ejemplo: 'Hoy', tipo_propuesto: 'fecha', confianza: 'alta' };
const rango = { desde: '2027-01-03', hasta: '2027-01-03' };
const vista = { id, expira_en: '2027-01-01T00:00:00.000Z', columnas: [columna], filas_total: 1,
  filas_con_dudas: [], rango, nombre_sugerido: 'Plan', sin_fechas: false, sin_encabezados: false, hojas: ['Uno'], hoja: 0 };
const item = { fecha: rango.desde, hora: '08:40', tipo: 'actividad', titulo: 'Paseo', lugar: null, notas: null, link: null,
  moneda: 'USD', monto_cents: 0, origen: 'excel', fila_origen: 2 };
const previo = { items: [item], items_total: 1, filas_con_dudas: [], rango, sin_fechas: false };
const resumen = { viaje_id: viaje, importacion_id: id, modo: 'sumar', filas_importadas: 1, items_importados: 1 };
const lista = { en_inicio: true, items: [{ ...item, id, realizado: false, puedo_editar: true }] };

function exacto(original: object, leer: (v: unknown) => unknown) {
  expect(leer(original)).toBeDefined();
  expect(() => leer({ ...original, extra: true })).toThrow(/viajes_response_invalid/);
  for (const k of Object.keys(original)) {
    expect(() => leer(Object.fromEntries(Object.entries(original).filter(([a]) => a !== k))), k).toThrow(/viajes_response_invalid/);
  }
}

it('exige cada clave y rechaza extras en vistas, columnas, resumen, rangos e ítems', () => {
  exacto(vista, decodeVista);
  exacto(columna, c => decodeVista({ ...vista, columnas: [c] }));
  exacto(previo, decodePrevio);
  exacto(rango, r => decodePrevio({ ...previo, rango: r }));
  exacto(item, i => decodePrevio({ ...previo, items: [i] }));
  exacto(resumen, decodeResumen);
  exacto(lista, decodeItinerario);
  exacto(lista.items[0]!, i => decodeItinerario({ ...lista, items: [i] }));
  expect(decodePrevio({ ...previo, items: [{ ...item, moneda: null }] }).items[0]?.moneda).toBeNull();
  for (const cambio of [{ fecha: '2027-02-29' }, { hora: '24:00' }, { monto_cents: 1.5 }, { moneda: null },
    { link: 'javascript:alert(1)' }, { link: 'https://x@y.example' }, { origen: 'sheets' }]) {
    expect(() => decodeItinerario({ ...lista, items: [{ ...lista.items[0], ...cambio }] })).toThrow();
  }
});

function sesion() {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v), removeItem: (k: string) => values.delete(k) });
  saveSession({ access_token: 'a', refresh_token: 'r', family_id: 'familia', principal_id: 'prueba',
    user: { id: 'prueba', payme_id: 'prueba', email: 'plan@example.com', first_name: 'Plan', last_name: 'Prueba' } });
  aplicarConfigViajes({ features: { viajes: { supported: true, enabled: true } } });
}
afterEach(() => { reiniciarViajesParaTests(); vi.unstubAllGlobals(); });

it('seis rutas exactas con no-store, sólo archivo, cancelación y transporte habitual intacto', async () => {
  sesion();
  const respuestas = [vista, vista, previo, resumen, lista, null, { ok: true }];
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => {
    const valor = respuestas.shift();
    return valor === null ? new Response(null, { status: 204 }) : Response.json(valor);
  });
  vi.stubGlobal('fetch', fetcher);
  const archivo = new File(['a'], 'ejemplo.xlsx');
  const datos = { mapeo: { 0: 'fecha' as const }, resoluciones: [] };
  await api.subirPlanilla(archivo, 0);
  await api.getImportacion(id);
  await api.previsualizarItinerario(id, { ...datos, moneda: 'MXN' });
  await api.confirmarItinerario(viaje, id, { ...datos, modo: 'sumar' });
  await api.getItinerario(viaje);
  await api.cancelarImportacion(id);
  const ruta = '/api/viajes/itinerario/importaciones';
  expect(fetcher.mock.calls.map(([url, init]) => [init.method, new URL(url).pathname + new URL(url).search, init.cache])).toEqual([
    ['POST', ruta + '?interpretacion=2&hoja=0', 'no-store'], ['GET', ruta + '/' + id + '?interpretacion=2', 'no-store'],
    ['POST', ruta + '/' + id + '/previsualizar', 'no-store'],
    ['POST', '/api/viajes/' + viaje + '/itinerario/importaciones/' + id + '/confirmar', 'no-store'],
    ['GET', '/api/viajes/' + viaje + '/itinerario?viaje_version=17', 'no-store'], ['DELETE', ruta + '/' + id, 'no-store'],
  ]);
  for (const [, init] of fetcher.mock.calls) expect(init.redirect).toBe('error');
  const subida = fetcher.mock.calls[0]![1];
  expect(subida.headers).toEqual({ Authorization: 'Bearer a' });
  expect([...(subida.body as FormData).entries()]).toEqual([['archivo', archivo]]);
  expect(fetcher.mock.calls[2]![1].body).toBe(JSON.stringify({ ...datos, moneda: 'MXN' }));
  expect(fetcher.mock.calls[3]![1].body).toBe(JSON.stringify({ ...datos, modo: 'sumar' }));
  await httpRequest('GET', '/account/me');
  expect(fetcher.mock.calls[6]![1]).toEqual({ method: 'GET', headers: { Authorization: 'Bearer a' }, body: undefined, signal: expect.any(AbortSignal) });
  const control = new AbortController();
  const enCurso = api.subirPlanilla(archivo, undefined, control.signal);
  control.abort();
  await enCurso.catch(() => undefined);
  expect(fetcher.mock.calls.at(-1)![1].signal?.aborted).toBe(true);
});

it.each([401, 429])('no repite el archivo tras %i y conserva la espera legible', async status => {
  sesion();
  vi.stubGlobal('navigator', { locks: { request: (_k: string, _opt: unknown, fn: () => unknown) => fn() } });
  const fetcher = vi.fn(async (url: string) => url.endsWith('/auth/refresh')
    ? Response.json({ access_token: 'b', refresh_token: 's' })
    : Response.json({ error: 'itinerario_cupo' }, { status, headers: { 'Retry-After': '61' } }));
  vi.stubGlobal('fetch', fetcher);
  await expect(api.subirPlanilla(new File(['a'], 'a.csv'))).rejects.toMatchObject(status === 429 ? { status, retryAfter: '61' } : { status });
  expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
    '/api/viajes/itinerario/importaciones', ...(status === 401 ? ['/api/auth/refresh'] : []),
  ]);
});

it('rechaza valor en cualquier error y conserva la duda sin valor', () => {
  const d = { fila: 3, columna: 0, motivo: 'fecha_invalida' };
  expect(decodeDudas([d], true)).toEqual([d]);
  for (const valor of ['x', '', 'x'.repeat(61)]) {
    expect(() => decodeDudas([{ ...d, valor }], true)).toThrow(/viajes_response_invalid/);
  }
});

const leerDudas = [
  (d: object) => decodeVista({ ...vista, filas_total: 3, filas_con_dudas: [d] }).filas_con_dudas,
  (d: object) => decodePrevio({ ...previo, filas_con_dudas: [d] }).filas_con_dudas,
];

it('una duda heredada exige una fila anterior válida y nunca admite valor', () => {
  const d = { fila: 4, columna: 0, motivo: 'fecha_heredada' };
  const correcta = { ...d, fila_fecha: 2 };
  for (const leer of [...leerDudas, (d: object) => decodeDudas([d], true)]) {
    expect(leer(correcta)).toEqual([correcta]);
    expect(() => leer(d)).toThrow(/viajes_response_invalid/);
    expect(() => leer({ ...correcta, valor: 'x' })).toThrow(/viajes_response_invalid/);
    for (const fila_fecha of [null, 0, -1, 4, 5, 1.5, '2']) {
      expect(() => leer({ ...d, fila_fecha })).toThrow(/viajes_response_invalid/);
    }
  }
});

it('limita el valor a sesenta caracteres en las dos vistas del titular', () => {
  const d = { fila: 3, columna: 0, motivo: 'fecha_invalida', valor: 'ñ'.repeat(60) };
  for (const leer of leerDudas) {
    expect(leer(d)).toEqual([d]);
    expect(() => leer({ ...d, valor: d.valor + 'x' })).toThrow(/viajes_response_invalid/);
  }
});

it('acepta fecha heredada de la fila inmediatamente anterior', () => {
  const d = { fila: 3, columna: 0, motivo: 'fecha_heredada', fila_fecha: 2 };
  for (const leer of [...leerDudas, (d: object) => decodeDudas([d], true)]) expect(leer(d)).toEqual([d]);
});

it('el lugar admite 120 puntos de código y rechaza 121 en vista y lectura', () => {
  const limite = '🌊'.repeat(120);
  for (const leer of [
    (lugar: string) => decodePrevio({ ...previo, items: [{ ...item, lugar }] }).items,
    (lugar: string) => decodeItinerario({ ...lista, items: [{ ...lista.items[0], lugar }] }).items,
  ]) {
    expect(leer(limite)[0]?.lugar).toBe(limite);
    expect(() => leer(limite + 'x')).toThrow(/viajes_response_invalid/);
  }
});

const dudaFecha = { titulo: null, fila: 4, columna: 0, motivo: 'fecha_invalida' };
const armado = { origen: 'reglas', items: [{ ...item, moneda: null }], filas_con_dudas: [dudaFecha], rango };
it('la interpretación sólo admite las claves del contrato en cada nivel y fechas pendientes por fila', () => {
  const leer = (interpretacion: unknown) => decodeVista({ ...vista, filas_total: 3, interpretacion }).interpretacion;
  exacto(armado, leer);
  exacto(dudaFecha, d => leer({ ...armado, filas_con_dudas: [d] }));
  exacto(item, a => leer({ ...armado, items: [a] }));
  exacto(rango, r => leer({ ...armado, rango: r }));
  expect(leer({ ...armado, origen: 'ia', items: [], rango: null })).toMatchObject({ origen: 'ia' });
  expect(leer({ ...armado, filas_con_dudas: [{ ...dudaFecha, valor: '?' }] })).toEqual(expect.objectContaining({ items: armado.items }));
  for (const cambio of [{ origen: 'otro' }, { items: [{ ...item, id }] }, { items: Array(300).fill(item) },
    { rango: { desde: '2027-01-04', hasta: '2027-01-03' } }, { filas_con_dudas: [dudaFecha, dudaFecha] }]) {
    expect(() => leer({ ...armado, ...cambio })).toThrow(/viajes_response_invalid/);
  }
  for (const cambio of [{ motivo: 'otro' }, { motivo: 'hora_o_monto' }, { valor: null }, { valor: 'x'.repeat(61) },
    { columna: 1 }, { fila: 0 }, { fila_fecha: 2 }]) {
    expect(() => leer({ ...armado, filas_con_dudas: [{ ...dudaFecha, ...cambio }] })).toThrow(/viajes_response_invalid/);
  }
  expect(() => leer(null)).toThrow(/viajes_response_invalid/);
  expect(decodeVista(vista).interpretacion).toBeUndefined();
});

it('negocia sin hoja y confirma sólo el modo y las resoluciones de fecha', async () => {
  sesion();
  const valor = { ...vista, filas_total: 3, interpretacion: armado };
  const fetcher = vi.fn(async (url: string, _init: RequestInit) => Response.json(url.endsWith('/confirmar') ? resumen : valor));
  vi.stubGlobal('fetch', fetcher);
  expect(await api.subirPlanilla(new File(['x'], 'ejemplo.csv'))).toEqual(valor);
  expect(await api.getImportacion(id)).toEqual(valor);
  const pedido = { interpretacion: true, modo: 'sumar', resoluciones: [{ fila: 4, accion: 'usar_fecha', fecha: rango.desde }] } as const;
  await api.confirmarItinerario(viaje, id, { ...pedido, resoluciones: [...pedido.resoluciones] });
  expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname + new URL(url).search)).toEqual([
    '/api/viajes/itinerario/importaciones?interpretacion=2',
    '/api/viajes/itinerario/importaciones/' + id + '?interpretacion=2',
    '/api/viajes/' + viaje + '/itinerario/importaciones/' + id + '/confirmar',
  ]);
  expect(JSON.parse(String(fetcher.mock.calls[2]![1].body))).toEqual(pedido);
});

it('da tiempo a interpretar la subida sin ampliar el plazo de lectura', async () => {
  sesion();
  vi.useFakeTimers();
  try {
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
    }));
    vi.stubGlobal('fetch', fetcher);
    const subir = api.subirPlanilla(new File(['x'], 'plan.csv')).catch(e => e);
    const leer = api.getImportacion(id).catch(e => e);
    await vi.advanceTimersByTimeAsync(30_001);
    expect(fetcher.mock.calls.map(([, init]) => init.signal?.aborted)).toEqual([false, true]);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetcher.mock.calls[0]![1].signal?.aborted).toBe(true);
    await Promise.all([subir, leer]);
  } finally { vi.useRealTimers(); }
});

it('una decisión de fecha no filtra columna, mapeo ni datos de la actividad', async () => {
  sesion();
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json(resumen));
  vi.stubGlobal('fetch', fetcher);
  const omitir = { fila: 8, accion: 'dejar_fuera' as const, columna: 0 };
  const usar = { fila: 9, accion: 'usar_fecha' as const, fecha: rango.desde, columna: 1 };
  const pedido = { interpretacion: true as const, modo: 'sumar' as const, resoluciones: [omitir, usar], mapeo: {}, items: [item] };
  await api.confirmarItinerario(viaje, id, pedido);
  expect(JSON.parse(String(fetcher.mock.calls[0]![1].body))).toEqual({ interpretacion: true, modo: 'sumar',
    resoluciones: [{ fila: 8, accion: 'dejar_fuera' }, { fila: 9, accion: 'usar_fecha', fecha: rango.desde }] });
  await expect(api.confirmarItinerario(viaje, id, { ...pedido, resoluciones: [{ ...usar, fecha: '2026-02-29' }] })).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('v17 sólo acepta booleanos y nunca datos de autoría', () => {
  for (const b of [true, false, null, 'true', 1, undefined]) {
    for (const campo of ['en_inicio', 'realizado', 'puedo_editar']) {
      const dato = campo === 'en_inicio' ? { ...lista, en_inicio: b } : { ...lista, items: [{ ...lista.items[0], [campo]: b }] };
      if (typeof b === 'boolean') expect(decodeItinerario(dato)).toEqual(dato);
      else expect(() => decodeItinerario(dato)).toThrow();
    }
  }
  expect(() => decodeItinerario({ ...lista, items: [{ ...lista.items[0], autor: 'x' }] })).toThrow();
});
it('dos PUT exactos sin repetir la negociación ni enviar otras claves', async () => {
  sesion();
  const fetcher = vi.fn(async (url: string, _init: RequestInit) =>
    Response.json(url.endsWith('/en-inicio') ? { en_inicio: false } : lista));
  vi.stubGlobal('fetch', fetcher);
  expect(await api.planEnInicio(viaje, false)).toBe(false);
  const reloj = { fecha_local: '2026-10-05', hora_local: '09:03', extra: 1 };
  expect(await api.marcarActividad(viaje, id, true, reloj)).toEqual(lista);
  const base = '/api/viajes/' + viaje + '/itinerario/';
  expect(fetcher.mock.calls.map(([url, init]) => [init.method, new URL(url).pathname + new URL(url).search, JSON.parse(String(init.body))]))
    .toEqual([['PUT', base + 'en-inicio', { en_inicio: false }], ['PUT', base + id + '/realizado?viaje_version=17',
      { realizado: true, fecha_local: '2026-10-05', hora_local: '09:03' }]]);
});

it('alta, edición y borrado sólo envían los campos de la actividad', async () => {
  sesion();
  const campos = { fecha: item.fecha, hora: null, titulo: 'Paseo', lugar: null, notas: null };
  const actividad = { ...item, ...campos, id, moneda: null, monto_cents: null, origen: 'manual', fila_origen: null };
  const fetcher = vi.fn(async (_url: string, init: RequestInit) => init.method === 'DELETE'
    ? new Response(null, { status: 204 }) : Response.json({ item: actividad }, { status: init.method === 'POST' ? 201 : 200 }));
  vi.stubGlobal('fetch', fetcher);
  const conExtras = { ...campos, puedo_editar: true, realizado: true, moneda: 'USD', monto_cents: 500 };
  expect(await api.guardarActividad(viaje, null, conExtras)).toEqual(actividad);
  expect(await api.guardarActividad(viaje, id, conExtras)).toEqual(actividad);
  await api.borrarActividad(viaje, id);
  const ruta = '/api/viajes/' + viaje + '/itinerario';
  expect(fetcher.mock.calls.map(([url, init]) => [init.method, new URL(url).pathname, init.body ? JSON.parse(String(init.body)) : null]))
    .toEqual([['POST', ruta, { ...campos, tipo: 'actividad' }], ['PATCH', ruta + '/' + id, campos], ['DELETE', ruta + '/' + id, null]]);
});
