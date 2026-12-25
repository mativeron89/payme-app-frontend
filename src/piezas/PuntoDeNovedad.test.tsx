import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PuntoDeNovedad } from './PuntoDeNovedad';
import CSS from './punto-de-novedad.css?raw';

/**
 * Punto de novedad (Notification dot). El punto naranja de «Hay notas nuevas»
 * en la fila de Notas de un viaje (inventario 12.13, D290).
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en punto-de-novedad.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}

describe('Punto de novedad', () => {
  it('se lee con el nombre que recibe, como una imagen', () => {
    expect(renderToStaticMarkup(<PuntoDeNovedad nombre="Hay notas nuevas" />))
      .toBe('<span class="pz-punto" role="img" aria-label="Hay notas nuevas"></span>');
  });

  it('sin nombre es adorno: lo de al lado ya dice que hay algo nuevo', () => {
    expect(renderToStaticMarkup(<PuntoDeNovedad />)).toBe('<span class="pz-punto" aria-hidden="true"></span>');
  });

  it('medidas del 12.13: 8 px, redondo, del naranja de la marca', () => {
    expect(regla('.pz-punto')).toEqual({
      display: 'inline-block', flex: 'none', width: '8px', height: '8px', 'border-radius': 'var(--r-full)', background: 'var(--brand)',
    });
  });

  it('sobre otra cosa se cuelga de su esquina con un aro del fondo', () => {
    expect(renderToStaticMarkup(<PuntoDeNovedad nombre="Hay avisos nuevos" sobre><i>c</i></PuntoDeNovedad>))
      .toBe('<span class="pz-punto-sobre"><i>c</i><span class="pz-punto pz-punto--esquina" role="img" aria-label="Hay avisos nuevos"></span></span>');
    expect(regla('.pz-punto-sobre')).toEqual({ position: 'relative', display: 'inline-flex' });
    expect(regla('.pz-punto--esquina')).toEqual({ position: 'absolute', top: '-2px', right: '-2px', 'box-shadow': '0 0 0 2px var(--surface)' });
  });
});
