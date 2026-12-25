import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Carga, EsqueletoDeFila, EsqueletoDeTarjeta } from './Carga';
import CSS from './carga.css?raw';

/**
 * Carga (Spinner / Skeleton). El indicador sale del círculo que gira de la
 * lectura del ticket (`.spinner`); los esqueletos, de las líneas de Inicio y
 * Mesas (inventario 14.8), con el color y el pulso del esqueleto del ticket
 * porque D1100 pide que se vean.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en carga.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}

describe('Carga · indicador', () => {
  it('dice qué está cargando aunque no se vea el texto', () => {
    expect(renderToStaticMarkup(<Carga nombre="Leyendo el ticket" />)).toBe(
      '<span class="pz-carga" role="status"><span class="pz-carga__giro pz-carga__giro--grande" aria-hidden="true"></span>'
      + '<span class="pz-carga__nombre">Leyendo el ticket</span></span>',
    );
  });

  it('chico, para adentro de una fila', () => {
    expect(renderToStaticMarkup(<Carga nombre="Guardando" tamano="chico" />)).toContain('pz-carga__giro--chico');
  });

  it('con el texto a la vista', () => {
    const html = renderToStaticMarkup(<Carga nombre="Armando tu recorrido…" conTexto />);
    expect(html).toContain('<span class="pz-carga__nombre pz-carga__nombre--visible">Armando tu recorrido…</span>');
  });

  it('medidas: 64 px con borde de 5, turquesa arriba, una vuelta en 0,9 s; chico, 44 con borde de 3', () => {
    const giro = regla('.pz-carga__giro');
    expect(giro['border-radius']).toBe('50%');
    expect(giro['border-style']).toBe('solid');
    expect(giro['border-color']).toBe('var(--teal) var(--gray-l) var(--gray-l)');
    expect(giro.animation).toBe('pz-carga-gira 0.9s linear infinite');
    expect(regla('.pz-carga__giro--grande')).toEqual({ width: '64px', height: '64px', 'border-width': '5px' });
    expect(regla('.pz-carga__giro--chico')).toEqual({ width: '44px', height: '44px', 'border-width': '3px' });
  });
});

describe('Carga · esqueletos', () => {
  it('de fila: avisa que está ocupado y qué carga; las líneas son decorativas', () => {
    const html = renderToStaticMarkup(<EsqueletoDeFila nombre="Cargando tus mesas" />);
    expect(html).toMatch(/^<div class="pz-esqueleto pz-esqueleto--fila" role="status" aria-busy="true" aria-label="Cargando tus mesas">/);
    expect(html.match(/class="pz-esqueleto__linea[^"]*" aria-hidden="true"/g)).toHaveLength(2);
  });

  it('de fila con círculo, para listas de personas', () => {
    expect(renderToStaticMarkup(<EsqueletoDeFila nombre="Cargando tus amigos" conCirculo />))
      .toContain('<span class="pz-esqueleto__circulo" aria-hidden="true"></span>');
  });

  it('de tarjeta: una línea alta de título y tres renglones', () => {
    const html = renderToStaticMarkup(<EsqueletoDeTarjeta nombre="Cargando el viaje" />);
    expect(html).toMatch(/^<div class="pz-esqueleto pz-esqueleto--tarjeta" role="status" aria-busy="true" aria-label="Cargando el viaje">/);
    expect(html.match(/pz-esqueleto__linea--alta/g)).toHaveLength(1);
    expect(html.match(/class="pz-esqueleto__linea[^"]*" aria-hidden="true"/g)).toHaveLength(4);
  });

  it('medidas del 14.8: líneas de 12 px con esquina 10; la alta, de 20', () => {
    const linea = regla('.pz-esqueleto__linea');
    expect(linea.height).toBe('12px');
    expect(linea['border-radius']).toBe('var(--r-sm)');
    expect(regla('.pz-esqueleto__linea--alta').height).toBe('20px');
  });

  it('D1100: la línea se ve, con el gris y el pulso del esqueleto del ticket', () => {
    const linea = regla('.pz-esqueleto__linea');
    expect(linea.background).toBe('var(--border)');
    expect(linea.animation).toBe('pz-esqueleto-pulso 1.4s ease-in-out infinite alternate');
  });

  it('la fila y la tarjeta son las de la app: blancas, esquina 22 y sombra', () => {
    for (const forma of ['fila', 'tarjeta']) {
      const r = regla(`.pz-esqueleto--${forma}`);
      expect(r.background, forma).toBe('var(--surface)');
      expect(r['border-radius'], forma).toBe('var(--r-lg)');
    }
  });

  it('nada gira ni late si la persona pidió menos movimiento', () => {
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n  \.pz-carga__giro,\n  \.pz-esqueleto__linea,\n  \.pz-esqueleto__circulo \{\n    animation: none;/);
  });
});
