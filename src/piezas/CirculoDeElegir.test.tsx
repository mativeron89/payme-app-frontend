import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CirculoDeElegir } from './CirculoDeElegir';
import CSS from './circulo-de-elegir.css?raw';

/**
 * Círculo de elegir (Selection circle). El círculo de cada plato de la mesa
 * (inventario 11.4, D240): vacío, o turquesa con la tilde azul cuando el plato
 * es tuyo. Tocarlo marcado lo suelta.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en circulo-de-elegir.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}
const nada = () => undefined;

describe('Círculo de elegir · qué es', () => {
  it('con nombre es un botón que dice si está marcado', () => {
    expect(renderToStaticMarkup(<CirculoDeElegir nombre="Elegir Tacos al pastor" marcado={false} alTocar={nada} />))
      .toBe('<button type="button" class="pz-circulo" aria-label="Elegir Tacos al pastor" aria-pressed="false"></button>');
  });

  it('marcado se llena y muestra la tilde de 14 px', () => {
    const html = renderToStaticMarkup(<CirculoDeElegir nombre="Soltar Tacos al pastor" marcado alTocar={nada} />);
    expect(html).toMatch(/^<button type="button" class="pz-circulo pz-circulo--marcado" aria-label="Soltar Tacos al pastor" aria-pressed="true"><svg [^>]*width="14"/);
  });

  it('ocupado cambia la tilde por el reloj, lo anuncia y no admite otro toque', () => {
    const html = renderToStaticMarkup(<CirculoDeElegir nombre="Soltando…" marcado ocupado alTocar={nada} />);
    expect(html).toContain(' disabled="" aria-busy="true"');
    expect(html).not.toBe(renderToStaticMarkup(<CirculoDeElegir nombre="Soltando…" marcado alTocar={nada} />));
  });

  it('sin `alTocar` es sólo el dibujo: lo dice la fila que lo contiene', () => {
    expect(renderToStaticMarkup(<CirculoDeElegir marcado={false} />)).toBe('<span class="pz-circulo" aria-hidden="true"></span>');
    expect(renderToStaticMarkup(<CirculoDeElegir marcado />)).toMatch(/^<span class="pz-circulo pz-circulo--marcado" aria-hidden="true"><svg /);
  });

  it('apagado no admite toques', () => {
    expect(renderToStaticMarkup(<CirculoDeElegir nombre="Elegir" marcado={false} alTocar={nada} apagado />)).toContain(' disabled=""');
  });

  it('al tocarlo avisa', () => {
    let toques = 0;
    CirculoDeElegir({ nombre: 'Elegir', marcado: false, alTocar: () => { toques += 1; } }).props.onClick();
    expect(toques).toBe(1);
  });
});

describe('Círculo de elegir · medidas del 11.4', () => {
  it('24 px, borde gris fuerte de 2 px y fondo blanco', () => {
    expect(regla('.pz-circulo')).toMatchObject({
      'box-sizing': 'border-box', position: 'relative', flex: 'none', display: 'inline-flex', 'align-items': 'center', 'justify-content': 'center',
      width: '24px', height: '24px', padding: '0', border: '2px solid var(--border-control)', 'border-radius': 'var(--r-full)', background: 'var(--surface)',
    });
  });

  it('marcado: turquesa sin borde, con la tilde en el azul que se lee sobre el turquesa', () => {
    expect(regla('.pz-circulo--marcado')).toEqual({ border: '0', background: 'var(--action-2)', color: 'var(--action-2-fg)' });
  });

  it('como botón deja 44 px para el dedo alrededor del círculo', () => {
    expect(regla('button.pz-circulo')).toEqual({ cursor: 'pointer' });
    expect(regla('button.pz-circulo::after')).toEqual({
      content: "''", position: 'absolute', left: '50%', top: '50%', width: 'var(--tap-min)', height: 'var(--tap-min)', transform: 'translate(-50%, -50%)',
    });
  });

  it('foco con el anillo azul de la app; apagado al 60 %', () => {
    expect(regla('.pz-circulo:focus-visible')).toEqual({ outline: '2px solid var(--action)', 'outline-offset': '2px' });
    expect(regla('button.pz-circulo:disabled')).toEqual({ cursor: 'default' });
    expect(regla("button.pz-circulo:disabled:not([aria-busy='true'])")).toEqual({ opacity: '0.6' });
  });
});
