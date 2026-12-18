import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { VisorDeFoto } from './VisorDeFoto';
import { CuadroDelViaje } from '../screens/viajes/InsigniaDelViaje';
import css from '../styles/global.css?raw';

vi.mock('react-dom', async importar => ({
  ...await importar<typeof import('react-dom')>(),
  createPortal: (contenido: React.ReactNode) => contenido,
}));

it('D1169 · una imagen completa, con nombre y una sola acción de cierre', () => {
  vi.stubGlobal('document', { body: {} });
  try {
    const html = renderToStaticMarkup(<VisorDeFoto nombre="Lago" foto="blob:ejemplo"
      onCerrar={() => undefined} returnFocusRef={{ current: null }} />);
    expect(html).toContain('role="dialog" aria-modal="true" aria-labelledby="foto-viaje-titulo"');
    expect(html).toContain('id="foto-viaje-titulo">Foto de Lago</h2>');
    expect(html).toContain('aria-label="Cerrar"');
    expect(html.match(/<button /g)).toHaveLength(1);
    expect(html.match(/<img /g)).toHaveLength(1);
    expect(html).toContain('src="blob:ejemplo" alt="Foto del viaje Lago"');
    expect(html).toContain('draggable="false"');
    expect(html).not.toMatch(/<a |download|Compartir|Descargar/);
    expect(css).toMatch(/\.visor-ticket-foto\s*\{[^}]*object-fit: contain;/);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('D1169 · sin imagen cargada sólo queda la inicial', () => {
  const html = renderToStaticMarkup(<CuadroDelViaje nombre="Lago" foto={null} onAbrir={() => undefined} />);
  expect(html).not.toContain('<button');
  expect(html).toContain('aria-hidden="true">L</span>');
});
