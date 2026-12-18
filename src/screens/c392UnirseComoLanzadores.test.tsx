import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { EscanearQrDeMesa } from '../components/EscanearQrDeMesa';
import { UnirmeConCodigo } from '../components/UnirmeConCodigo';
import css from '../components/escanearQrDeMesa.css?raw';
import viaje from './viajes/viaje.css?raw';

it('los dos botones tienen ícono y etiqueta y sólo el código controla un campo', () => {
  const html = renderToStaticMarkup(<><UnirmeConCodigo /><EscanearQrDeMesa /></>);
  const botones = [...html.matchAll(/<button type="button" class="launch ([^"]+)"([^>]*)>(.*?)<\/button>/g)];
  expect(botones).toHaveLength(2);
  for (const [, , , cuerpo] of botones) {
    expect(cuerpo).toMatch(/^<span class="launch-ico" aria-hidden="true"><svg.*<\/svg><\/span><span class="launch-label"/);
  }
  expect(botones[0]![3]).toContain('Unirme con código');
  expect(botones[1]![3]).toContain('Unirme con QR');
  expect(botones[0]![2]).toContain('aria-expanded="false"');
  const id = /aria-controls="([^"]+)"/.exec(botones[0]![2]!)![1];
  expect(html).toContain(`id="${id}" class="unirse-cuerpo" hidden=""`);
  expect(botones[1]![2]).not.toContain('aria-expanded');
});

it('las dos acciones comparten la primera fila y el detalle cubre las dos columnas', () => {
  expect(css).toMatch(/\.home-accesos-mesa > \.launch\s*\{\s*grid-row: 1;/);
  expect(css).toMatch(/\.home-accesos-mesa > \.unirse-cuerpo\s*\{\s*grid-column: 1 \/ -1;/);
});

it('Cerrar viaje sólo recibe relieve y pulsación en el pie abierto', () => {
  expect(viaje).not.toMatch(/^\.vjv-cerrar(?::active)?\s*\{/m);
  expect(viaje).toMatch(/^\.vjv-pie-abierto \.vjv-cerrar\s*\{[^}]*box-shadow:/m);
  expect(viaje).toMatch(/^\.vjv-pie-abierto \.vjv-cerrar:active\s*\{[^}]*transform: translateY\(2px\)/m);
});
