import { expect, it } from 'vitest';
import { traducir } from '../i18n/idioma';
import css from './escanearQrDeMesa.css?raw';
import global from '../styles/global.css?raw';
import inicio from '../screens/HomeScreen.tsx?raw';

it('D1172 · Pago usa lanzadores sin relieve propio ni desplazamiento al pulsar', () => {
  expect(inicio).toContain('className="launch-pair home-tab-panel home-accesos-mesa"');
  expect(css).not.toMatch(/box-shadow|linear-gradient|translateY|burbuja-labio/);
  expect(css + global).not.toContain('.unirse-burbuja');
  expect(css).not.toMatch(/(?:^|[{},])\s*\.launch\s*\{/m);
  expect(traducir('Unirme con QR', 'en')).toBe('Join with QR');
});
