import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as flow from '../api/recoveryFlow';
import * as idiomas from '../i18n/idioma';
import { RecoveryScreen, recoveryScreenState, validateRecoveryPassword } from './RecoveryScreen';

describe('RecoveryScreen · estado saneado', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it.each(['es', 'en'] as const)('distingue el link vencido de la falla de red en %s', idioma => {
    vi.spyOn(idiomas, 'useIdioma').mockReturnValue({
      idioma, locale: idioma === 'es' ? 'es-MX' : 'en-US', setIdioma: vi.fn(),
      t: texto => idiomas.traducir(texto, idioma),
    });
    const captura = vi.spyOn(flow, 'recoveryTokenSnapshot');
    captura.mockReturnValue({ status: 'expired' });
    const vencido = renderToStaticMarkup(<RecoveryScreen />);
    const aviso = idioma === 'es' ? 'Este link venció o ya se usó. Pide otro.' : 'This link expired or was already used. Request another one.';
    expect(vencido).toContain(aviso);
    expect(vencido).toContain(idioma === 'es' ? '>Entrar</button>' : '>Log in</button>');
    expect(vencido).not.toContain('<form');
    captura.mockReturnValue({ status: 'retryable' });
    const red = renderToStaticMarkup(<RecoveryScreen />).replaceAll('&#x27;', "'");
    expect(red).toContain(idioma === 'es' ? 'No pudimos conectar. Prueba de nuevo.' : "We couldn't connect. Try again.");
    expect(red).toContain('type="submit"');
    expect(red).not.toContain(aviso);
  });

  it('ready y retryable muestran formulario y consumed sobrevive al remount como éxito', () => {
    expect(recoveryScreenState({ status: 'ready' })).toBe('form');
    expect(recoveryScreenState({ status: 'retryable' })).toBe('form');
    expect(recoveryScreenState({ status: 'processing' })).toBe('processing');
    expect(recoveryScreenState({ status: 'consumed' })).toBe('completed');
    for (const status of ['absent', 'invalid', 'blocked'] as const) {
      expect(recoveryScreenState({ status })).toBe('invalid');
    }
  });

  it('reproduce largo, bytes UTF-8 y confirmación antes del owner', () => {
    expect(validateRecoveryPassword('12345678', '12345678')).toBe('valid');
    expect(validateRecoveryPassword('1234567', '1234567')).toBe('length');
    expect(validateRecoveryPassword('a'.repeat(129), 'a'.repeat(129))).toBe('length');
    expect(validateRecoveryPassword('é'.repeat(37), 'é'.repeat(37))).toBe('bytes');
    expect(validateRecoveryPassword('12345678', '87654321')).toBe('mismatch');
  });

  it('el componente no recibe token y completa por la frontera memory-only', () => {
    const source = readFileSync(new URL('./RecoveryScreen.tsx', import.meta.url), 'utf8');
    expect(source).toContain('completeRecoveryOnce(password, api.completeRecovery)');
    expect(source).not.toMatch(/function RecoveryScreen\([^)]*token/);
    expect(source).not.toContain('localStorage');
    expect(source).not.toContain('sessionStorage');
    expect(source).not.toContain('indexedDB');
  });
});
