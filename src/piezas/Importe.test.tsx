import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Importe, textoDeImporte } from './Importe';
import CSS from './importe.css?raw';

/**
 * Importe (Amount). Siempre desde centavos enteros. Los tres tamaños salen de
 * la familia 17 del inventario: 16 / 700 (el más usado), 28 / 800 («Mi parte»,
 * D845) y 40 / 800 (el total grande, D449). Rojo y verde, de D245.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en importe.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}

describe('Importe · el texto, desde centavos enteros', () => {
  it('pesos sin decimales cuando no los hay (D181)', () => {
    expect(textoDeImporte(84000)).toBe('$840');
    expect(textoDeImporte(269500)).toBe('$2,695');
    expect(textoDeImporte(0)).toBe('$0');
  });

  it('con decimales sólo si los hay', () => {
    expect(textoDeImporte(18339)).toBe('$183.39');
    expect(textoDeImporte(5)).toBe('$0.05');
  });

  it('negativo: el signo menos va adelante del símbolo', () => {
    expect(textoDeImporte(-54200)).toBe('−$542');
    expect(textoDeImporte(-18339)).toBe('−$183.39');
  });

  it('otra moneda: su símbolo o su código, para no confundirla con pesos', () => {
    expect(textoDeImporte(125000, 'EUR')).toBe('€1,250');
    expect(textoDeImporte(125050, 'USD')).toBe('USD\u00a01,250.50');
    expect(textoDeImporte(-125000, 'USD')).toBe('−USD\u00a01,250');
  });

  it('rechaza lo que no son centavos enteros', () => {
    expect(() => textoDeImporte(10.5)).toThrow('centavos enteros');
    expect(() => textoDeImporte(Number.NaN)).toThrow('centavos enteros');
    expect(() => textoDeImporte(Number.MAX_SAFE_INTEGER + 2)).toThrow('centavos enteros');
  });
});

describe('Importe · el marcado', () => {
  it('por defecto: tamaño chico, en pesos, sin color', () => {
    expect(renderToStaticMarkup(<Importe centavos={19500} />)).toBe('<span class="pz-importe pz-importe--chico">$195</span>');
  });

  it('los tres tamaños', () => {
    expect(renderToStaticMarkup(<Importe centavos={18339} tamano="mediano" />)).toBe('<span class="pz-importe pz-importe--mediano">$183.39</span>');
    expect(renderToStaticMarkup(<Importe centavos={269500} tamano="grande" />)).toBe('<span class="pz-importe pz-importe--grande">$2,695</span>');
  });

  it('como balance: lo que debes en rojo con su signo, lo que te deben en verde', () => {
    expect(renderToStaticMarkup(<Importe centavos={-54200} balance />)).toBe('<span class="pz-importe pz-importe--chico pz-importe--deuda">−$542</span>');
    expect(renderToStaticMarkup(<Importe centavos={31800} balance />)).toBe('<span class="pz-importe pz-importe--chico pz-importe--a-favor">$318</span>');
    expect(renderToStaticMarkup(<Importe centavos={0} balance />)).toBe('<span class="pz-importe pz-importe--chico">$0</span>');
  });

  it('un negativo que no es balance no cambia de color', () => {
    expect(renderToStaticMarkup(<Importe centavos={-54200} />)).toBe('<span class="pz-importe pz-importe--chico">−$542</span>');
  });

  it('tachado: es un texto tachado de verdad, no sólo una raya', () => {
    expect(renderToStaticMarkup(<Importe centavos={84000} tachado />)).toBe('<s class="pz-importe pz-importe--chico pz-importe--tachado">$840</s>');
  });

  it('con moneda', () => {
    expect(renderToStaticMarkup(<Importe centavos={220000} moneda="USD" />)).toBe('<span class="pz-importe pz-importe--chico">USD\u00a02,200</span>');
  });
});

describe('Importe · las medidas de la familia 17', () => {
  it('letra de títulos y números de ancho parejo, sin partirse', () => {
    const base = regla('.pz-importe');
    expect(base['font-family']).toBe('var(--font-display)');
    expect(base['font-variant-numeric']).toBe('tabular-nums');
    expect(base['white-space']).toBe('nowrap');
    expect(base.color).toBe('var(--text)');
  });

  it.each([['chico', 'var(--fs-body)', '700'], ['mediano', 'var(--fs-h1)', '800'], ['grande', 'var(--fs-display)', '800']])(
    '%s: letra %s y grosor %s',
    (tamano, letra, grosor) => {
      const r = regla(`.pz-importe--${tamano}`);
      expect(r['font-size']).toBe(letra);
      expect(r['font-weight']).toBe(grosor);
    },
  );

  it('deuda en rojo, a favor en verde, tachado en gris', () => {
    expect(regla('.pz-importe--deuda').color).toBe('var(--danger)');
    expect(regla('.pz-importe--a-favor').color).toBe('var(--success)');
    expect(regla('.pz-importe--tachado')).toEqual({ color: 'var(--text-muted)', 'font-weight': '400', 'text-decoration': 'line-through' });
  });
});
