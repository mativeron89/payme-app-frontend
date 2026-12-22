import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  HttpError, HttpNetworkError, httpItinerario, httpLogout, httpNoContentRequest,
  httpOcrUploadRequest, httpPrivateAvatarRequest, httpPrivateJsonMutationRequest,
  httpPrivateJsonRequest, httpPrivateTicketImageRequest, httpRequest, httpRequestWithHeaders,
  setOnSessionExpired,
} from './http';
import { CLAVE_SOLICITUD_PENDIENTE, guardarSolicitud } from './joinRequests';
import { isCurrentSession, loadSession, saveSession, type StoredSession } from './storage';

const aviso = vi.fn();
const par = { access_token: 'b', refresh_token: 's' };
const original = (): StoredSession => ({
  access_token: 'a', refresh_token: 'r', principal_id: 'prueba', family_id: crypto.randomUUID(),
});
let sesion: StoredSession;
const datos = new Map<string, string>();
const pendiente = () => datos.has(CLAVE_SOLICITUD_PENDIENTE);
function guardar() {
  guardarSolicitud({ cuenta: sesion.principal_id, id: 'ejemplo', codigo: 'PA-12345' });
}
const acceso = () => Response.json({ error: 'auth_required' }, { status: 401 });
const pedir = () => httpRequest('GET', '/account/me');
function simular(renovar: () => Response | Promise<Response>) {
  const veces = vi.fn(renovar);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/auth/refresh') ? veces() : acceso()));
  return veces;
}
beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => datos.set(k, v),
    removeItem: (k: string) => datos.delete(k),
  });
  vi.stubGlobal('navigator', { locks: { request: (_: string, _opts: LockOptions, run: () => unknown) => run() } });
  sesion = original();
  saveSession(sesion);
  guardar();
  expect(isCurrentSession(sesion) && pendiente()).toBe(true);
  setOnSessionExpired(aviso);
});
afterEach(() => {
  vi.useRealTimers();
  setOnSessionExpired(null);
  aviso.mockClear();
  datos.clear();
  vi.unstubAllGlobals();
});

function intacta() {
  expect(isCurrentSession(sesion)).toBe(true);
  expect(pendiente()).toBe(true);
  expect(aviso).not.toHaveBeenCalled();
}

it.each([400, 401, 403])('rechazo %i al renovar cierra y avisa', async status => {
  simular(() => new Response(null, { status }));
  await expect(pedir()).rejects.toMatchObject({ status: 401 });
  expect(loadSession() === null).toBe(true);
  expect(datos.has('payme_app_session')).toBe(false);
  expect(pendiente()).toBe(false);
  expect(aviso).toHaveBeenCalledTimes(1);
});

it('sin Web Locks cierra sin renovar', async () => {
  vi.stubGlobal('navigator', {});
  const veces = simular(() => Response.json(par));
  await expect(pedir()).rejects.toBeInstanceOf(HttpError);
  expect(veces).not.toHaveBeenCalled();
  expect(loadSession() === null).toBe(true);
  expect(pendiente()).toBe(false);
  expect(aviso).toHaveBeenCalledTimes(1);
});

it('salir olvida la espera de la mesa', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ revoked: true }));
  await httpLogout();
  expect(pendiente()).toBe(false);
  expect(loadSession() === null).toBe(true);
  expect(aviso).not.toHaveBeenCalled();
});

it.each([201, 204, 302, 404, 408, 409, 429, 500, 503])('fallo %i al renovar conserva sesión y oculta el error HTTP', async status => {
  const veces = simular(() => status === 204 ? new Response(null, { status }) : Response.json(par, { status }));
  const fallo: unknown = await pedir().catch((e: unknown) => e);
  expect(fallo).toBeInstanceOf(HttpNetworkError);
  expect((fallo as Error).cause).toBeInstanceOf(HttpError);
  expect(((fallo as Error).cause as HttpError).status).toBe(status);
  expect(veces).toHaveBeenCalledTimes(1);
  intacta();
});

it.each(['{', 'null', '{}', '{"access_token":"b"}', '{"refresh_token":"s"}',
  '{"access_token":1,"refresh_token":"s"}', '{"access_token":"b","refresh_token":" "}'])
('respuesta 200 incompleta o ilegible, caso %#', async body => {
  simular(() => new Response(body));
  await expect(pedir()).rejects.toBeInstanceOf(HttpNetworkError);
  intacta();
});

it('sin conexión conserva la sesión', async () => {
  simular(() => { throw new TypeError('offline'); });
  await expect(pedir()).rejects.toBeInstanceOf(HttpNetworkError);
  intacta();
});

it('el tiempo agotado al renovar conserva la sesión', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => url.endsWith('/auth/refresh')
    ? new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))))
    : acceso());
  const resultado = expect(pedir()).rejects.toBeInstanceOf(HttpNetworkError);
  await vi.advanceTimersByTimeAsync(30_001);
  await resultado;
  intacta();
});

it('dos pedidos comparten un 503 y el siguiente renueva con la misma clave', async () => {
  const cuerpo = { idempotency_key: crypto.randomUUID() };
  const enviar = () => httpRequest('POST', '/invitations', cuerpo);
  let renovaciones = 0;
  const iguales: boolean[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/auth/refresh')) return ++renovaciones === 1 ? new Response(null, { status: 503 }) : Response.json(par);
    iguales.push(init.body === JSON.stringify(cuerpo));
    return new Headers(init.headers).get('Authorization') === 'Bearer b' ? Response.json(true) : acceso();
  });
  const resultados = await Promise.allSettled([enviar(), enviar()]);
  expect(resultados.every(r => r.status === 'rejected' && r.reason instanceof HttpNetworkError)).toBe(true);
  expect(renovaciones).toBe(1);
  expect(iguales).toEqual([true, true]);
  intacta();
  await expect(enviar()).resolves.toBe(true);
  expect(renovaciones).toBe(2);
  expect(iguales).toEqual([true, true, true, true]);
  expect(isCurrentSession({ ...sesion, ...par }) && pendiente()).toBe(true);
  expect(aviso).not.toHaveBeenCalled();
});

it('un 429 tardío usa el par que ya renovó otra pestaña de la misma familia', async () => {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/auth/refresh')) {
      saveSession({ ...sesion, ...par });
      return new Response(null, { status: 429 });
    }
    return new Headers(init.headers).get('Authorization') === 'Bearer b' ? Response.json(true) : acceso();
  });
  await expect(pedir()).resolves.toBe(true);
  expect(isCurrentSession({ ...sesion, ...par }) && pendiente()).toBe(true);
  expect(aviso).not.toHaveBeenCalled();
});

for (const otraCuenta of [true, false]) {
  it.each([200, 401, 429])('otra familia durante la renovación, respuesta %i, cambio de cuenta ' + otraCuenta, async status => {
    const nueva = { ...original(), principal_id: otraCuenta ? 'otra' : sesion.principal_id };
    const renovar = simular(() => {
      saveSession(nueva);
      guardarSolicitud({ cuenta: nueva.principal_id, id: 'otra', codigo: 'PA-12346' });
      return Response.json(par, { status });
    });
    await expect(pedir()).rejects.toBeInstanceOf(status === 429 ? HttpNetworkError : HttpError);
    expect(renovar).toHaveBeenCalledTimes(1);
    expect(isCurrentSession(nueva) && pendiente()).toBe(true);
    expect(aviso).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
}

it('el segundo 401 no repite el pedido otra vez', async () => {
  simular(() => Response.json(par));
  await expect(pedir()).rejects.toMatchObject({ status: 401 });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(isCurrentSession({ ...sesion, ...par })).toBe(true);
});

it('el plan conserva el error original al renovar bien', async () => {
  simular(() => Response.json(par));
  await expect(httpItinerario('GET', '/plan')).rejects.toMatchObject({ status: 401, message: 'auth_required' });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(isCurrentSession({ ...sesion, ...par })).toBe(true);
});

it('los demás transportes autenticados comparten el fallo pasajero', async () => {
  vi.stubGlobal('XMLHttpRequest', class {
    status = 401;
    response = null;
    upload = {};
    onload?: () => void;
    open() {}
    setRequestHeader() {}
    send() { this.onload?.(); }
  });
  const veces = simular(() => new Response(null, { status: 409 }));
  for (const ejecutar of [
    () => httpOcrUploadRequest(new FormData()),
    () => httpRequestWithHeaders('PUT', '/perfil', {}, {}, sesion),
    () => httpNoContentRequest('DELETE', '/perfil', {}, sesion),
    () => httpPrivateAvatarRequest('/foto', sesion),
    () => httpPrivateTicketImageRequest('/ticket', 'full', sesion),
    () => httpPrivateJsonRequest('/perfil', sesion),
    () => httpPrivateJsonMutationRequest('/perfil', {}, sesion),
    () => httpItinerario('POST', '/plan'),
  ]) {
    await expect(ejecutar()).rejects.toBeInstanceOf(HttpNetworkError);
    intacta();
  }
  expect(veces).toHaveBeenCalledTimes(8);
});
