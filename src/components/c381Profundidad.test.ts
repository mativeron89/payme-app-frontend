import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { traducir } from '../i18n/idioma';

it('limita el relieve a los accesos directos de mesa de Inicio', () => {
  const css = readFileSync(new URL('./escanearQrDeMesa.css', import.meta.url), 'utf8');
  expect(css).toContain('0 3px 0 var(--burbuja-labio)');
  expect(css).toContain('translateY(2px)');
  expect(css).not.toMatch(/(?:^|[{},])\s*\.(?:launch|unirse-burbuja)\s*\{/m);
  expect(traducir('Unirme con QR', 'en')).toBe('Join with QR');
});
