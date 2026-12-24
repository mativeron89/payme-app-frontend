import { afterEach, expect, it, vi } from 'vitest';
import { api } from './index';
import { aplicarConfigViajes, reiniciarViajesParaTests } from './viajes';
import { saveSession } from './storage';
import { HttpError, HttpNetworkError } from './http';
import { decodeRecorrido, falloRecorrido, pedidoRecorrido } from './viajesQueVisitar';
import { decodeManual, falloManual } from './viajesItinerario';
import { pedirExacta } from './ubicacionExacta';

const parada = { nombre: 'Parque', porque: 'Sus senderos', minutos: 45 };
const renueva_en = '2026-10-06T06:00:00.000Z';
const valido = { paradas: [parada], restantes_hoy: 3, renueva_en };
const ampliado = { ...valido, paradas: [{ ...parada, ciudad: null }], traslados: null };
const busqueda = { traslados: true, ciudad: 'Mérida', momento: 'tarde', como: 'auto', idioma: 'es', intereses: ['playa'] } as const;
const punto = { lat: 18.12345671, lon: -91.12345679 };
const { ciudad, ...opciones } = busqueda;
const soloPunto = { ...opciones, ubicacion: punto };
const id = '1c000000-0000-4000-8000-000000000001';
const manual = { fecha: '2026-10-05', titulo: 'Parque', tipo: 'actividad', notas: 'Sus senderos', lugar: 'Parque, Mérida' } as const;
const item = { ...manual, id, hora: null, link: null, monto_cents: null, moneda: null, origen: 'manual', fila_origen: null };

afterEach(() => { reiniciarViajesParaTests(); vi.unstubAllGlobals(); });
function sesion() {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v), removeItem: (k: string) => values.delete(k) });
  saveSession({ access_token: 'a', refresh_token: 'r', family_id: 'familia', principal_id: 'prueba',
    user: { id: 'prueba', payme_id: 'prueba', email: 'plan@example.com', first_name: 'Plan', last_name: 'Prueba' } });
  aplicarConfigViajes({ features: { viajes: { supported: true, enabled: true } } });
  return values;
}

it('valida todas las claves y los límites del recorrido', () => {
  expect(decodeRecorrido(valido)).toEqual(valido);
  expect(decodeRecorrido({ ...valido, paradas: Array(5).fill(parada) }).paradas).toHaveLength(5);
  for (const o of [valido, parada]) {
    const leer = (v: unknown) => decodeRecorrido(o === valido ? v : { ...valido, paradas: [v] });
    expect(() => leer({ ...o, extra: true })).toThrow();
    for (const k of Object.keys(o)) expect(() => leer(Object.fromEntries(Object.entries(o).filter(([a]) => a !== k)))).toThrow();
  }
  for (const p of [{ minutos: 4 }, { minutos: 241 }, { minutos: 6.1 }, { nombre: ' ' }, { nombre: 'a'.repeat(81) },
    { porque: '' }, { porque: 'a'.repeat(91) }]) expect(() => decodeRecorrido({ ...valido, paradas: [{ ...parada, ...p }] })).toThrow();
  for (const v of [{ paradas: [] }, { paradas: Array(6).fill(parada) }, { restantes_hoy: 5 }, { restantes_hoy: -1 },
    { restantes_hoy: 2.5 }, { renueva_en: '2026-02-30T06:00:00Z' }, { renueva_en: 'ayer' }]) {
    expect(() => decodeRecorrido({ ...valido, ...v })).toThrow();
  }
});

it('sólo el 422 con el código de cercanía indica que no hay lugares', () => {
  const error = 'que_visitar_sin_lugares_cerca';
  expect(falloRecorrido(new HttpError(422, { error }))).toEqual({ tipo: 'sinLugares' });
  expect(falloRecorrido(new HttpError(422, { error: 'otro' }))).toEqual({ tipo: 'generico' });
  expect(falloRecorrido(new HttpError(500, { error }))).toEqual({ tipo: 'generico' });
});

it('códigos de sugerencia y de alta, sin confundir los dos límites', () => {
  for (const [status, error, tipo] of [[400, 'validation_error', 'generico'], [401, 'auth_required', 'sesion'],
    [404, 'viaje_not_found', 'viaje'], [429, 'que_visitar_cupo_diario', 'cupo'], [429, 'otro', 'limite'],
    [502, 'que_visitar_respuesta_invalida', 'invalida'], [503, 'que_visitar_no_disponible', 'apagado'],
    [504, 'que_visitar_tiempo_agotado', 'tiempo'], [503, 'otro', 'generico']] as const) {
    expect(falloRecorrido(new HttpError(status, { error, restantes_hoy: 0, renueva_en })).tipo).toBe(tipo);
  }
  expect(falloRecorrido(new HttpNetworkError(null)).tipo).toBe('red');
  for (const [status, error] of [[403, 'viaje_not_creator'], [409, 'viaje_closed'], [409, 'itinerario_lleno']] as const) {
    expect(falloManual(new HttpError(status, { error }))).toBe(error);
  }
});

it('sólo ofrece alta precisión al adulto y descarta posiciones fuera de rango', async () => {
  const geo = vi.fn((ok: PositionCallback) => ok({ coords: { latitude: punto.lat, longitude: punto.lon } } as GeolocationPosition));
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: geo } });
  for (const v of [false, null, 'true', 1, undefined]) await pedirExacta(v);
  expect(geo).not.toHaveBeenCalled();
  expect(await pedirExacta(true)).toEqual(punto);
  expect(geo).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
  for (const pos of [null, { lat: 91, lon: 1 }, { lat: 0, lon: -181 }, { lat: NaN, lon: 0 }]) {
    expect(pedidoRecorrido(busqueda, true, true, pos)).not.toHaveProperty('ubicacion');
  }
});

it('sólo el cuerpo del POST recibe el punto exacto con las cuatro condiciones', async () => {
  for (const edad of [true, false, null, 'true', 1, undefined]) for (const marcada of [true, false]) {
    const datos = sesion();
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json(JSON.parse(String(_init.body)).ubicacion ? { ...ampliado, ciudad } : ampliado));
    vi.stubGlobal('fetch', fetcher);
    const entrada = { ...busqueda, extra: true, ubicacion: punto };
    const pedido = pedidoRecorrido(entrada, edad, marcada, punto);
    expect(pedido).toEqual(edad === true && marcada ? soloPunto : busqueda);
    await api.queVisitar(id, pedido, undefined, edad === true);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(new URL(url).pathname + new URL(url).search).toBe('/api/viajes/' + id + '/que-visitar');
    expect(init).toMatchObject({ method: 'POST', cache: 'no-store', redirect: 'error' });
    expect(JSON.parse(String(init.body))).toEqual(edad === true && marcada ? soloPunto : busqueda);
    expect(JSON.stringify([...datos])).not.toContain(String(punto.lat));
  }
});

it('el transporte descarta incluso un punto ya incluido sin confirmación adulta', async () => {
  const datos = sesion();
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json(JSON.parse(String(_init.body)).ubicacion ? { ...ampliado, ciudad } : ampliado));
  vi.stubGlobal('fetch', fetcher);
  const completo: typeof busqueda = Object.assign({}, busqueda, { ubicacion: punto });
  for (const edad of [false, null, undefined, 'true', 1, true]) {
    await api.queVisitar(id, completo, undefined, edad as boolean | null | undefined);
    const [url, init] = fetcher.mock.calls.at(-1)!;
    expect(JSON.parse(String(init.body))).toEqual(edad === true ? soloPunto : busqueda);
    expect(JSON.stringify([url, init.headers, ...datos])).not.toContain(String(punto.lat));
  }
});

it('no repite el recorrido al renovar la sesión', async () => {
  sesion();
  vi.stubGlobal('navigator', { locks: { request: (_k: string, _opt: unknown, fn: () => unknown) => fn() } });
  const fetcher = vi.fn(async (url: string) => url.endsWith('/auth/refresh')
    ? Response.json({ access_token: 'b', refresh_token: 's' }) : Response.json({ error: 'auth_required' }, { status: 401 }));
  vi.stubGlobal('fetch', fetcher);
  await expect(api.queVisitar(id, busqueda)).rejects.toMatchObject({ status: 401 });
  expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/api/viajes/' + id + '/que-visitar', '/api/auth/refresh']);
});

it('alta manual sin hora, importe ni enlace y respuesta estricta', async () => {
  sesion();
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ item }, { status: 201 }));
  vi.stubGlobal('fetch', fetcher);
  expect(await api.agregarActividad(id, manual)).toEqual(item);
  const [url, init] = fetcher.mock.calls[0]!;
  expect(new URL(url).pathname).toBe('/api/viajes/' + id + '/itinerario');
  expect(JSON.parse(String(init.body))).toEqual(manual);
  for (const v of [{ item, extra: 1 }, {}, { item: { ...item, extra: 1 } }, { item: { ...item, origen: 'excel' } }]) {
    expect(() => decodeManual(v)).toThrow();
  }
});

it('la ciudad reconocida es obligatoria sólo al pedir por ubicación', () => {
  const reconocido = { ...valido, ciudad: '🌳'.repeat(80) };
  expect(decodeRecorrido(reconocido, true)).toEqual(reconocido);
  expect(() => decodeRecorrido(reconocido, false)).toThrow();
  expect(() => decodeRecorrido(valido, true)).toThrow();
  for (const ciudad of ['', ' ', null, undefined, 1, '🌳'.repeat(81), '\0', '\ud800']) {
    expect(() => decodeRecorrido({ ...valido, ciudad }, true)).toThrow();
  }
  expect(() => decodeRecorrido({ ...reconocido, extra: 1 }, true)).toThrow();
});

it('la ubicación sola sin adulto confirmado nunca llega a la red', async () => {
  sesion();
  const enviar = vi.fn();
  vi.stubGlobal('fetch', enviar);
  for (const edad of [false, null, undefined, 'true', 1]) {
    await expect(api.queVisitar(id, soloPunto, undefined, edad as boolean)).rejects.toThrow();
  }
  expect(enviar).not.toHaveBeenCalled();
});

it('C417 distingue la respuesta previa y la ampliada, incluida la ciudad por parada', () => {
  expect(decodeRecorrido(ampliado, false, 'auto')).toEqual(ampliado);
  expect(() => decodeRecorrido(ampliado)).toThrow();
  expect(() => decodeRecorrido(valido, false, 'auto')).toThrow();
  const conCiudad = { ...ampliado, ciudad };
  expect(decodeRecorrido(conCiudad, true, 'a_pie')).toEqual(conCiudad);
  for (const cambios of [
    { traslados: [[0]] }, { traslados: undefined }, { paradas: [parada] }, { extra: 'x' },
    { paradas: [{ ...parada, ciudad, extra: true }] },
    ...['', '  ', 'a'.repeat(81), '\0', '\ud800', 1, false].map(c => ({ paradas: [{ ...parada, ciudad: c }] })),
  ]) expect(() => decodeRecorrido({ ...conCiudad, ...cambios }, true, 'auto')).toThrow();
  expect(() => decodeRecorrido({ ...ampliado, paradas: [{ ...parada, ciudad }] }, false, 'auto')).toThrow();
});

it('C417 comprueba tamaño, diagonal, enteros, dirección y ausencia de ruta', () => {
  const paradas = [{ ...parada, ciudad: 'Norte' }, { ...parada, ciudad: null }];
  const respuesta = { ...valido, ciudad, paradas, traslados: [[0, 12], [null, 0]] };
  expect(decodeRecorrido(respuesta, true, 'auto')).toEqual(respuesta);
  expect(() => decodeRecorrido(respuesta, true, 'transporte')).toThrow();
  expect(() => decodeRecorrido({ ...valido, paradas: [ampliado.paradas[0], ampliado.paradas[0]],
    traslados: respuesta.traslados }, false, 'auto')).toThrow();
  for (const traslados of [[], 'x', [[0, 1]], [[0, 1], null], [[0, 1], [1]], [[1, 2], [3, 0]], [[0, null], [2, null]],
    ...[0, -1, 1.5, '2', true, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1].map(n => [[0, n], [2, 0]])]) {
    expect(() => decodeRecorrido({ ...respuesta, traslados }, true, 'a_pie')).toThrow();
  }
});

it('la API siempre solicita la matriz y rechaza el formato anterior si se pidió', async () => {
  sesion();
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json(valido));
  vi.stubGlobal('fetch', fetcher);
  await expect(api.queVisitar(id, { ...opciones, ciudad, traslados: undefined })).rejects.toThrow();
  expect(JSON.parse(String(fetcher.mock.calls[0]![1].body))).toEqual(busqueda);
});
