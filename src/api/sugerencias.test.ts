import { mockGetConsentimientos, mockRevokeConsentimiento, reiniciarMockSugerencias } from './mock/mockSugerencias';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { traducir } from '../i18n/idioma';
import {
  aplicarConfigSugerencias, capacidadOpcional, confirmarConsentimiento, decodeCapacidadOpcional, decodeConsentimiento,
  decodeConsentimientosOpcionales, decodeSugerenciaDeDividir, leerUnaVez, permisoDeSugerencias, recordarPermisoDeSugerencias,
  reiniciarSugerenciasParaTests,
  rutaDeSugerencia, textoDeSugerencia,
} from './sugerencias';

/** n420 · contra `contract-mirror/contract/account-consents-v1.schema.json` y `sugerencias-dividir-v1.schema.json`. */
const HASH = 'a'.repeat(64);
const nunca = (f: string) => ({ consent: { purpose_key: f, granted: false, state: 'never', since: null, notice_version: null, notice_hash: null } });
const otorgado = (f: string) => ({ consent: { purpose_key: f, granted: true, state: 'granted', since: '2026-10-27T03:00:00Z', notice_version: '3.2.0', notice_hash: HASH } });
const es = (s: string, ...a: unknown[]) => traducir(s, 'es', ...a);
const en = (s: string, ...a: unknown[]) => traducir(s, 'en', ...a);

afterEach(() => reiniciarSugerenciasParaTests());

describe('n420 · las capacidades de `features` (apagadas hoy)', () => {
  it('🔴 exactamente `supported: true` y `enabled` booleano; cualquier otra cosa apaga', () => {
    expect(decodeCapacidadOpcional({ features: { sugerencias: { supported: true, enabled: true } } }, 'sugerencias')).toEqual({ supported: true, enabled: true });
    expect(decodeCapacidadOpcional({ features: { sugerencias: { supported: true, enabled: false } } }, 'sugerencias')).toEqual({ supported: true, enabled: false });
    for (const c of [undefined, null, {}, { supported: false, enabled: true }, { supported: true }, { supported: true, enabled: 'si' },
      { supported: true, enabled: true, extra: 1 }]) {
      expect(decodeCapacidadOpcional({ features: { sugerencias: c } }, 'sugerencias'), JSON.stringify(c)).toBeNull();
    }
    expect(decodeCapacidadOpcional(null, 'sugerencias')).toBeNull();
    expect(decodeCapacidadOpcional({ features: { analisis_interno: { supported: true, enabled: true } } }, 'sugerencias')).toBeNull();
  });

  it('🔴 `aplicarConfigSugerencias` guarda las dos, y un `/config` sin ellas las apaga y olvida el permiso', () => {
    expect(capacidadOpcional('sugerencias')).toBeNull();
    aplicarConfigSugerencias({ features: { sugerencias: { supported: true, enabled: true }, analisis_interno: { supported: true, enabled: false } } });
    expect(capacidadOpcional('sugerencias')?.enabled).toBe(true);
    expect(capacidadOpcional('analisis_interno')?.enabled).toBe(false);
    recordarPermisoDeSugerencias(true);
    aplicarConfigSugerencias({ features: {} });
    expect(capacidadOpcional('sugerencias')).toBeNull();
    expect(permisoDeSugerencias.vacia()).toBe(true);
  });
});

describe('n420 · consentimientos', () => {
  it('never, granted y revoked de la finalidad pedida; otra finalidad o una clave de más es error', () => {
    expect(decodeConsentimiento(nunca('sugerencias'), 'sugerencias')).toEqual({ purpose_key: 'sugerencias', granted: false, state: 'never' });
    expect(decodeConsentimiento(otorgado('analisis_interno'), 'analisis_interno').granted).toBe(true);
    expect(() => decodeConsentimiento(nunca('analisis_interno'), 'sugerencias')).toThrow();
    expect(() => decodeConsentimiento({ consent: { ...otorgado('sugerencias').consent, extra: 1 } }, 'sugerencias')).toThrow();
    expect(() => decodeConsentimiento({ consent: { ...nunca('sugerencias').consent, granted: true } }, 'sugerencias')).toThrow();
    expect(() => decodeConsentimiento({ consent: { ...otorgado('sugerencias').consent, notice_hash: 'x' } }, 'sugerencias')).toThrow();
  });

  it('🔴 un grant que el servidor no confirma no se muestra otorgado', () => {
    expect(() => confirmarConsentimiento(nunca('sugerencias'), 'sugerencias', true)).toThrow('consent_change_unconfirmed');
    expect(confirmarConsentimiento(otorgado('sugerencias'), 'sugerencias', true).granted).toBe(true);
  });
});

describe('n420 · la sugerencia (`GET /api/sugerencias/dividir`)', () => {
  it('null, consumo e igual con N de 2 a 50; nunca «total»', () => {
    expect(decodeSugerenciaDeDividir({ sugerencia: null })).toBeNull();
    expect(decodeSugerenciaDeDividir({ sugerencia: { division_mode: 'consumo', personas_esperadas: null } })).toEqual({ modo: 'consumo' });
    expect(decodeSugerenciaDeDividir({ sugerencia: { division_mode: 'igual', personas_esperadas: 4 } })).toEqual({ modo: 'igual', personas: 4 });
    for (const malo of [
      {}, { sugerencia: null, extra: 1 }, { sugerencia: { division_mode: 'total', personas_esperadas: null } },
      { sugerencia: { division_mode: 'igual', personas_esperadas: 1 } }, { sugerencia: { division_mode: 'igual', personas_esperadas: 51 } },
      { sugerencia: { division_mode: 'igual', personas_esperadas: 2.5 } }, { sugerencia: { division_mode: 'igual', personas_esperadas: null } },
      { sugerencia: { division_mode: 'consumo', personas_esperadas: 3 } }, { sugerencia: { division_mode: 'consumo' } },
    ]) expect(() => decodeSugerenciaDeDividir(malo), JSON.stringify(malo)).toThrow();
  });

  it('la query lleva el restaurante sólo si es un UUID', () => {
    expect(rutaDeSugerencia('0f8b1a2c-1234-4abc-9def-0123456789ab')).toBe('/sugerencias/dividir?restaurant_id=0f8b1a2c-1234-4abc-9def-0123456789ab');
    expect(rutaDeSugerencia(null)).toBe('/sugerencias/dividir');
    expect(rutaDeSugerencia('la-parolaccia')).toBe('/sugerencias/dividir');
    expect(rutaDeSugerencia('0f8b1a2c-1234-4abc-9def-0123456789ab&x=1')).toBe('/sugerencias/dividir');
  });

  it('🔴 D411/D413 · «Como siempre», y «entre N» en partes iguales; sólo en la opción sugerida; ES y EN', () => {
    expect(textoDeSugerencia({ modo: 'consumo' }, 'consumo', es)).toBe('Como siempre');
    expect(textoDeSugerencia({ modo: 'igual', personas: 4 }, 'igual', es)).toBe('Como siempre · entre 4');
    expect(textoDeSugerencia({ modo: 'consumo' }, 'consumo', en)).toBe('As usual');
    expect(textoDeSugerencia({ modo: 'igual', personas: 4 }, 'igual', en)).toBe('As usual · between 4');
    expect(textoDeSugerencia({ modo: 'igual', personas: 4 }, 'consumo', es)).toBeNull();
    expect(textoDeSugerencia({ modo: 'consumo' }, 'total', es)).toBeNull();
    expect(textoDeSugerencia(null, 'consumo', es)).toBeNull();
  });
});

describe('O1 · la lista `GET /api/account/consents` (auditoría de PR103, punto 4 b)', () => {
  describe('K4 · conjunto exacto de finalidades del mock', () => {
    let valores: Map<string, string>;

    beforeEach(() => {
      valores = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (clave: string) => valores.get(clave) ?? null,
        setItem: (clave: string, valor: string) => { valores.set(clave, valor); },
        removeItem: (clave: string) => { valores.delete(clave); },
        clear: () => valores.clear(),
        key: (indice: number) => [...valores.keys()][indice] ?? null,
        get length() { return valores.size; },
      });
      reiniciarMockSugerencias();
    });

    afterEach(() => {
      reiniciarMockSugerencias();
      vi.unstubAllGlobals();
    });

    it.each([
      { escenario: 'E1 · sin costuras', sugerencias: null, otorgados: null, agente: null, esperadas: [] },
      { escenario: 'E2 · sugerencias y tres permisos otorgados', sugerencias: 'encendido', otorgados: 'sugerencias,analisis_interno,recomendaciones', agente: null, esperadas: ['analisis_interno', 'recomendaciones', 'sugerencias'] },
      { escenario: 'E3 · también agente encendido', sugerencias: 'encendido', otorgados: 'sugerencias,analisis_interno,recomendaciones', agente: 'encendido', esperadas: ['analisis_interno', 'recomendaciones', 'sugerencias'] },
      { escenario: 'E4 · sugerencias apagadas', sugerencias: 'apagado', otorgados: null, agente: null, esperadas: [] },
      { escenario: 'E5 · apagado conserva otorgadas', sugerencias: 'apagado', otorgados: 'sugerencias,analisis_interno', agente: null, esperadas: ['analisis_interno', 'sugerencias'] },
      { escenario: 'E6 · apagado y revocada', sugerencias: 'apagado', otorgados: 'sugerencias,analisis_interno', agente: null, revocar: true, esperadas: ['analisis_interno'] },
      { escenario: 'E7 · encendido sin otorgadas ni agente', sugerencias: 'encendido', otorgados: null, agente: 'ausente', esperadas: ['analisis_interno', 'sugerencias'] },
      { escenario: 'E8 · agente encendido solo', sugerencias: null, otorgados: null, agente: 'encendido', esperadas: ['recomendaciones'] },
      { escenario: 'E9 · agente recomendaciones solo', sugerencias: null, otorgados: null, agente: 'recomendaciones', esperadas: ['recomendaciones'] },
      { escenario: 'E10 · encendido después de revocar', sugerencias: 'encendido', otorgados: 'sugerencias', agente: null, revocar: true, esperadas: ['analisis_interno', 'sugerencias'] },
    ])('$escenario', async ({ sugerencias, otorgados, agente, esperadas, revocar }) => {
      if (sugerencias !== null) localStorage.setItem('payme.app.mock.sugerencias.v1', sugerencias);
      if (otorgados !== null) localStorage.setItem('payme.app.mock.consentimientos_otorgados.v1', otorgados);
      if (agente !== null) localStorage.setItem('payme.app.mock.agente.v1', agente);
      if (revocar) await mockRevokeConsentimiento('sugerencias');
      const lista = await mockGetConsentimientos() as { consents: Record<string, { purpose_key: string }> };
      const claves = Object.values(lista.consents).map((consentimiento) => consentimiento.purpose_key).sort();
      expect(claves).toEqual(esperadas);
      expect(Object.keys(lista.consents).sort()).toEqual(claves);
      expect(() => decodeConsentimientosOpcionales(lista)).not.toThrow();
    });
  });

  const campanas = { purpose_key: 'perfilado_campanas', granted: false, state: 'never', since: null, notice_version: null, notice_hash: null };

  it('🔴 descarta las finalidades que no usa ANTES de validar, y valida las suyas estrictas', () => {
    expect(decodeConsentimientosOpcionales({ consents: { perfilado_campanas: campanas, sugerencias: otorgado('sugerencias').consent } }))
      .toEqual({ sugerencias: { purpose_key: 'sugerencias', granted: true, state: 'granted' } });
    // Una finalidad que el front no conoce, aunque venga rara, no rompe.
    expect(decodeConsentimientosOpcionales({ consents: { perfilado_campanas: campanas, otra_futura: { x: 1 } } })).toEqual({});
    // Con la capacidad apagada y sin el permiso, no vienen: lista sin las dos.
    expect(decodeConsentimientosOpcionales({ consents: { perfilado_campanas: campanas } })).toEqual({});
  });

  it('una suya mal formada, o con una clave que no es su `purpose_key`, es error; y la forma de afuera, exacta', () => {
    expect(() => decodeConsentimientosOpcionales({ consents: { sugerencias: { ...otorgado('sugerencias').consent, extra: 1 } } })).toThrow();
    expect(() => decodeConsentimientosOpcionales({ consents: { sugerencias: otorgado('analisis_interno').consent } })).toThrow();
    expect(() => decodeConsentimientosOpcionales({ consents: {}, extra: 1 })).toThrow();
    expect(() => decodeConsentimientosOpcionales({})).toThrow();
  });

  it('🔴 single-flight: dos lecturas de la misma cuenta en vuelo son UN pedido; terminada, la siguiente vuelve a leer', async () => {
    let pedidos = 0;
    let soltar: (v: object) => void = () => undefined;
    const leer = () => { pedidos += 1; return new Promise<object>((r) => { soltar = r; }); };
    const a = leerUnaVez('f:p', leer);
    const b = leerUnaVez('f:p', leer);
    expect(pedidos).toBe(1);
    soltar({});
    await Promise.all([a, b]);
    void leerUnaVez('f:p', leer);
    expect(pedidos).toBe(2);
    // Otra cuenta no comparte la lectura.
    void leerUnaVez('otra:cuenta', leer);
    expect(pedidos).toBe(3);
  });

  it('un error también se olvida: la siguiente lectura vuelve a pedir', async () => {
    let pedidos = 0;
    await leerUnaVez('f:p', async () => { pedidos += 1; throw new Error('red'); }).catch(() => undefined);
    await leerUnaVez('f:p', async () => { pedidos += 1; return {}; });
    expect(pedidos).toBe(2);
  });
});

/**
 * 🔴 Guardarraíl de fuente: con la capacidad apagada nadie pide nada. Sólo el hook de «¿Cómo dividen?» pide la
 * sugerencia, y sólo él y la sección de Privacidad leen o cambian los permisos opcionales.
 */
describe('n420 · quién llama', () => {
  const RAIZ = new URL('..', import.meta.url).pathname;
  const fuentes = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return fuentes(p);
    return /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  });
  const llamadores = (metodo: string) => fuentes(RAIZ)
    .filter((p) => new RegExp(`api\\.${metodo}\\(`).test(readFileSync(p, 'utf8')))
    .map((p) => p.slice(RAIZ.length));

  it('getSugerenciaDividir, sólo desde useSugerenciaDeDividir', () => {
    expect(llamadores('getSugerenciaDividir')).toEqual(['screens/useSugerenciaDeDividir.ts']);
  });
  it('las lecturas y escrituras de permisos sólo existen en las superficies previstas', () => {
    expect(llamadores('getConsentimiento').sort()).toEqual(['components/SeccionPrivacidad.tsx', 'components/permisosDeTerminos.ts', 'screens/MisPermisos.tsx', 'screens/useSugerenciaDeDividir.ts']);
    expect(llamadores('getConsentimientosOpcionales')).toEqual(['components/SeccionPrivacidad.tsx']);
    expect(llamadores('grantConsentimiento').sort()).toEqual(['components/SeccionPrivacidad.tsx', 'components/permisosDeTerminos.ts', 'screens/MisPermisos.tsx']);
    expect(llamadores('revokeConsentimiento').sort()).toEqual(['components/SeccionPrivacidad.tsx', 'components/permisosDeTerminos.ts', 'screens/MisPermisos.tsx']);
  });
  it('🔴 el hook no pide nada sin la capacidad encendida, ni en Viajes ni en el ejemplo', () => {
    const hook = readFileSync(join(RAIZ, 'screens/useSugerenciaDeDividir.ts'), 'utf8');
    expect(hook).toMatch(/if \(!activo \|\| !listo \|\| !session \|\| !encendida\) return;/);
    const flujo = readFileSync(join(RAIZ, 'screens/CreateMesaFlow.tsx'), 'utf8');
    expect(flujo).toMatch(/activo: step === 'ticket' && !enViaje && !ejemplo,/);
  });
});
