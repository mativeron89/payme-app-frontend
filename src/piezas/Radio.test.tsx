import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Radio } from './Radio';
import CSS from './radio.css?raw';

/**
 * Radio (Radio button). Sale del punto turquesa de «¿Cómo dividen?» (inventario
 * 11.5): círculo de 22 px con borde de 2 px y, elegido, punto de 11 px en
 * turquesa oscuro; en tarjeta, borde de 2 px y esquina 22.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en radio.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}

/** Todos los elementos del árbol que devuelve la pieza, sin montarla. */
function elementos(nodo: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(nodo)) return nodo.flatMap(elementos);
  if (!isValidElement<Record<string, unknown>>(nodo)) return [];
  return [nodo, ...elementos(nodo.props.children as ReactNode)];
}

const OPCIONES = [
  { valor: 'consumo', etiqueta: 'Cada uno lo suyo' },
  { valor: 'iguales', etiqueta: 'En partes iguales', descripcion: 'El total se reparte entre todos.' },
];
const nada = () => undefined;

describe('Radio · el marcado', () => {
  it('es un grupo con su pregunta y una opción elegida', () => {
    const html = renderToStaticMarkup(<Radio nombre="division" leyenda="¿Cómo dividen?" opciones={OPCIONES} valor="consumo" alCambiar={nada} />);
    expect(html).toMatch(/^<fieldset class="pz-radio"><legend class="pz-radio__leyenda">¿Cómo dividen\?<\/legend>/);
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html.match(/name="division"/g)).toHaveLength(2);
    const radios = html.match(/<input [^>]*>/g)!;
    expect(radios[0]).toContain('value="consumo"');
    expect(radios[0]).toContain('checked=""');
    expect(radios[1]).toContain('value="iguales"');
    expect(radios[1]).not.toContain('checked');
    expect(html).toContain('<span class="pz-radio__etiqueta">En partes iguales</span><span class="pz-radio__descripcion">El total se reparte entre todos.</span>');
  });

  it('sin opción elegida ninguna queda marcada', () => {
    expect(renderToStaticMarkup(<Radio nombre="d" leyenda="¿Cómo dividen?" opciones={OPCIONES} valor={null} alCambiar={nada} />)).not.toContain('checked');
  });

  it('avisa el valor de la opción que se toca', () => {
    const tocadas: string[] = [];
    const arbol = Radio({ nombre: 'd', leyenda: '¿Cómo dividen?', opciones: OPCIONES, valor: 'consumo', alCambiar: (v) => tocadas.push(v) });
    const radios = elementos(arbol).filter((e) => e.type === 'input');
    expect(radios).toHaveLength(2);
    (radios[1]!.props.onChange as () => void)();
    expect(tocadas).toEqual(['iguales']);
  });

  it('apagado: todo el grupo, o una sola opción', () => {
    const grupo = renderToStaticMarkup(<Radio nombre="d" leyenda="¿Cómo dividen?" opciones={OPCIONES} valor="consumo" alCambiar={nada} apagado />);
    expect(grupo).toContain('<fieldset class="pz-radio" disabled="">');
    const una = renderToStaticMarkup(
      <Radio nombre="d" leyenda="¿Cómo dividen?" opciones={[OPCIONES[0]!, { ...OPCIONES[1]!, apagada: true }]} valor="consumo" alCambiar={nada} />,
    );
    expect(una.match(/disabled=""/g)).toHaveLength(1);
    expect(una.match(/<input [^>]*>/g)![1]).toMatch(/disabled="".*value="iguales"|value="iguales".*disabled=""/);
  });

  it('en tarjeta: cada opción es una tarjeta y puede llevar un dibujo', () => {
    const html = renderToStaticMarkup(
      <Radio nombre="d" leyenda="¿Cómo dividen?" opciones={[{ ...OPCIONES[0]!, icono: <i>÷</i> }]} valor="consumo" alCambiar={nada} enTarjeta />,
    );
    expect(html).toContain('<fieldset class="pz-radio pz-radio--tarjeta">');
    expect(html).toContain('<span class="pz-radio__icono" aria-hidden="true"><i>÷</i></span>');
  });
});

describe('Radio · las medidas del formato 11.5', () => {
  it('el círculo: 22 px, borde de 2 px; elegido, punto de 11 px turquesa oscuro', () => {
    const punto = regla('.pz-radio__punto');
    expect(punto.width).toBe('22px');
    expect(punto.height).toBe('22px');
    expect(punto.border).toBe('2px solid var(--border-control)');
    expect(regla('.pz-radio__control:checked + .pz-radio__punto')['border-color']).toBe('var(--link)');
    const relleno = regla('.pz-radio__control:checked + .pz-radio__punto::after');
    expect(relleno.width).toBe('11px');
    expect(relleno.height).toBe('11px');
    expect(relleno.background).toBe('var(--link)');
  });

  it('en tarjeta: borde de 2 px, esquina 22 y, elegida, borde turquesa', () => {
    const tarjeta = regla('.pz-radio--tarjeta .pz-radio__opcion');
    expect(tarjeta.border).toBe('2px solid var(--border)');
    expect(tarjeta['border-radius']).toBe('var(--r-lg)');
    expect(tarjeta.padding).toBe('9px 14px');
    expect(tarjeta['box-shadow']).toBe('var(--sh-1)');
    expect(regla('.pz-radio--tarjeta .pz-radio__opcion:has(:checked)')['border-color']).toBe('var(--action-2)');
  });

  it('cada opción mide 44 px de alto y tiene foco del teclado y apagado', () => {
    expect(regla('.pz-radio__opcion')['min-height']).toBe('var(--tap-min)');
    expect(CSS).toMatch(/\.pz-radio__control:focus-visible \+ \.pz-radio__punto \{\n  outline: 2px solid var\(--action\);/);
    expect(CSS).toMatch(/\.pz-radio__control:disabled ~ \.pz-radio__texto \{/);
  });
});

describe('Radio · con error', () => {
  it('el mensaje va debajo de las opciones y se lee junto con el grupo', () => {
    const html = renderToStaticMarkup(<Radio nombre="d" leyenda="¿Cómo dividen?" opciones={OPCIONES} valor={null} alCambiar={nada} error="Elige cómo dividen." />);
    expect(html).toMatch(/^<fieldset class="pz-radio pz-radio--error" aria-describedby="pz-radio-d-error">/);
    expect(html).toContain('<p class="pz-radio__error" id="pz-radio-d-error">Elige cómo dividen.</p></fieldset>');
  });

  it('en tarjeta suma su clase a la del error', () => {
    expect(renderToStaticMarkup(<Radio nombre="d" leyenda="¿Cómo dividen?" opciones={OPCIONES} valor={null} alCambiar={nada} enTarjeta error="Elige." />))
      .toContain('<fieldset class="pz-radio pz-radio--tarjeta pz-radio--error" aria-describedby="pz-radio-d-error">');
  });

  it('sin error el marcado es el de siempre', () => {
    const html = renderToStaticMarkup(<Radio nombre="d" leyenda="¿Cómo dividen?" opciones={OPCIONES} valor={null} alCambiar={nada} />);
    expect(html).toMatch(/^<fieldset class="pz-radio"><legend/);
    expect(html).not.toContain('pz-radio__error');
  });

  it('el punto y el mensaje llevan el marrón de los campos de Entrar', () => {
    expect(regla('.pz-radio--error .pz-radio__punto')).toEqual({ 'border-color': 'var(--warning)' });
    expect(regla('.pz-radio__error')).toEqual({ margin: 'var(--sp-1) 0 0', font: '13px/1.45 var(--font-body)', color: 'var(--warning)' });
  });
});
