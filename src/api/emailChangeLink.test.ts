import { afterEach, expect, it, vi } from 'vitest';
import {
  capturarEnlaceDeCorreo, descartarConfirmacionCorreo, HASH_CONFIRMACION_CORREO, RUTA_CONFIRMACION_CORREO,
} from './emailChangeLink';

afterEach(() => {
  descartarConfirmacionCorreo();
  vi.unstubAllGlobals();
});

it('limpia el enlace reemplazando la entrada actual del historial una sola vez', () => {
  let url = new URL('https://example.invalid/' + HASH_CONFIRMACION_CORREO);
  url.hash += '?token=' + 'c'.repeat(43);
  const escribirHash = vi.fn();
  const location = {
    get pathname() { return url.pathname; },
    get search() { return url.search; },
    get hash() { return url.hash; },
    set hash(valor: string) { escribirHash(valor); url.hash = valor; },
  };
  const navegar = (_state: unknown, _title: string, ruta: string) => { url = new URL(ruta, url); };
  const history = { replaceState: vi.fn(navegar), pushState: vi.fn(navegar) };
  vi.stubGlobal('window', { location, history });

  expect(capturarEnlaceDeCorreo(true)).toBe(true);
  expect(history.replaceState).toHaveBeenCalledTimes(1);
  expect(history.replaceState).toHaveBeenCalledWith(null, '', RUTA_CONFIRMACION_CORREO);
  expect(history.pushState).not.toHaveBeenCalled();
  expect(escribirHash).not.toHaveBeenCalled();
});
