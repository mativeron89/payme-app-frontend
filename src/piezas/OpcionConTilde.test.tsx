import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GrupoDeOpciones, OpcionConTilde } from './OpcionConTilde';
import CSS from './opcion-con-tilde.css?raw';

/**
 * Opción con tilde (Toggle chip). Los botones con tilde de «Qué visitar»
 * (inventario 11.9): se eligen varios a la vez y el elegido muestra una tilde.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en opcion-con-tilde.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}
const nada = () => undefined;

describe('Opción con tilde · qué es', () => {
  it('sin elegir es un botón que dice que no está apretado, sin tilde', () => {
    expect(renderToStaticMarkup(<OpcionConTilde elegida={false} alCambiar={nada}>Museos</OpcionConTilde>))
      .toBe('<button type="button" class="pz-opcion" aria-pressed="false"><span class="pz-opcion__texto">Museos</span></button>');
  });

  it('elegida lo dice y muestra la tilde de 16 px, que no se lee', () => {
    const html = renderToStaticMarkup(<OpcionConTilde elegida alCambiar={nada}>Museos</OpcionConTilde>);
    expect(html).toMatch(/^<button type="button" class="pz-opcion" aria-pressed="true"><svg [^>]*width="16"[^>]*height="16"[^>]*aria-hidden="true"/);
    expect(html).toContain('<span class="pz-opcion__texto">Museos</span></button>');
  });

  it('al tocarla avisa el estado contrario', () => {
    const avisos: boolean[] = [];
    OpcionConTilde({ elegida: false, alCambiar: (v) => avisos.push(v), children: 'Museos' }).props.onClick();
    OpcionConTilde({ elegida: true, alCambiar: (v) => avisos.push(v), children: 'Museos' }).props.onClick();
    expect(avisos).toEqual([true, false]);
  });

  it('apagada no admite toques', () => {
    expect(renderToStaticMarkup(<OpcionConTilde elegida={false} alCambiar={nada} apagada>Museos</OpcionConTilde>)).toContain(' disabled=""');
  });

  it('el grupo se lee con su pregunta y reparte las opciones en columnas', () => {
    expect(renderToStaticMarkup(<GrupoDeOpciones nombre="Qué les gusta" columnas={2}><i>a</i></GrupoDeOpciones>))
      .toBe('<div class="pz-opciones pz-opciones--2" role="group" aria-label="Qué les gusta"><i>a</i></div>');
    expect(renderToStaticMarkup(<GrupoDeOpciones nombre="Momento"><i>a</i></GrupoDeOpciones>)).toContain('class="pz-opciones pz-opciones--3"');
  });
});

describe('Opción con tilde · medidas del 11.9', () => {
  it('48 px de alto, esquina de 16, borde gris de 1 px y letra de 14 seminegrita', () => {
    expect(regla('.pz-opcion')).toMatchObject({
      width: '100%', 'min-height': '48px', display: 'flex', 'justify-content': 'center', 'align-items': 'center', gap: 'var(--sp-1)',
      padding: 'var(--sp-2) var(--sp-1)', 'border-radius': 'var(--r-md)', border: '1px solid var(--border)', background: 'var(--surface)',
      color: 'var(--text)', font: '600 var(--fs-sm)/1.35 var(--font-body)', cursor: 'pointer',
    });
  });

  it('elegida: fondo celeste y borde turquesa doble', () => {
    expect(regla(".pz-opcion[aria-pressed='true']")).toEqual({
      background: 'var(--teal-l)', 'border-color': 'var(--action-2)', 'box-shadow': 'inset 0 0 0 1px var(--action-2)',
    });
  });

  it('el grupo: grilla de tres o de dos columnas con 8 px entre opciones', () => {
    expect(regla('.pz-opciones')).toEqual({ display: 'grid', gap: 'var(--sp-2)' });
    expect(regla('.pz-opciones--3')).toEqual({ 'grid-template-columns': 'repeat(3, minmax(0, 1fr))' });
    expect(regla('.pz-opciones--2')).toEqual({ 'grid-template-columns': 'repeat(2, minmax(0, 1fr))' });
  });

  it('estados propuestos: anillo azul del foco, 60 % apagada y el texto que no entra pasa de renglón', () => {
    expect(regla('.pz-opcion:focus-visible')).toEqual({ outline: '2px solid var(--action)', 'outline-offset': '2px' });
    expect(regla('.pz-opcion:disabled')).toEqual({ opacity: '0.6', cursor: 'default' });
    expect(regla('.pz-opcion__texto')).toMatchObject({ 'min-width': '0', 'overflow-wrap': 'anywhere' });
    expect(regla('.pz-opcion svg')).toEqual({ flex: 'none' });
  });
});
