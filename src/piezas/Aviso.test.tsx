import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Aviso, Cartel } from './Aviso';
import CSS from './aviso.css?raw';

/**
 * Aviso (Alert / Toast). En línea sale de la caja con título de «No pudimos
 * cargar tu mesa» (inventario 13.1) y de su par crema (13.8); el cartel
 * flotante, del cartel negro (13.13, D1152 a D1156).
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en aviso.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}
function elementos(nodo: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(nodo)) return nodo.flatMap(elementos);
  if (!isValidElement<Record<string, unknown>>(nodo)) return [];
  return [nodo, ...elementos(nodo.props.children as ReactNode)];
}

describe('Aviso · en línea', () => {
  it.each([['error', 'alert'], ['aviso', 'alert'], ['informacion', 'status'], ['exito', 'status']] as const)(
    '%s se anuncia como %s y lleva su dibujo',
    (tono, rol) => {
      const html = renderToStaticMarkup(<Aviso tono={tono} titulo="No pudimos cargar tu mesa" />);
      expect(html).toMatch(new RegExp(`^<div class="pz-aviso pz-aviso--${tono}" role="${rol}"><div class="pz-aviso__fila"><svg`));
      expect(html).toContain('<div class="pz-aviso__titulo">No pudimos cargar tu mesa</div>');
    },
  );

  it('el detalle va debajo del título; sin detalle no deja un renglón vacío', () => {
    expect(renderToStaticMarkup(<Aviso tono="error" titulo="No pudimos cargar tu mesa">Revisa la conexión.</Aviso>))
      .toContain('<p class="pz-aviso__detalle">Revisa la conexión.</p>');
    expect(renderToStaticMarkup(<Aviso tono="error" titulo="No pudimos cargar tu mesa" />)).not.toContain('pz-aviso__detalle');
  });

  it('con acción: un botón que avisa; sin acción, ninguno', () => {
    let veces = 0;
    const con = Aviso({ tono: 'error', titulo: 'No pudimos cargar tu mesa', accion: { texto: 'Reintentar', alTocar: () => { veces += 1; } } });
    const boton = elementos(con).find((e) => e.type === 'button')!;
    expect(boton.props.children).toBe('Reintentar');
    expect(boton.props.type).toBe('button');
    (boton.props.onClick as () => void)();
    expect(veces).toBe(1);
    expect(renderToStaticMarkup(<Aviso tono="error" titulo="No pudimos cargar tu mesa" />)).not.toContain('<button');
  });

  it('medidas del 13.1: caja con borde de 1 px, esquina 22 y 16 de aire', () => {
    const caja = regla('.pz-aviso');
    expect(caja.padding).toBe('var(--sp-4)');
    expect(caja.border).toBe('1px solid var(--pz-aviso-tinta)');
    expect(caja['border-radius']).toBe('var(--r-lg)');
    expect(caja.background).toBe('var(--pz-aviso-fondo)');
    expect(caja.color).toBe('var(--pz-aviso-tinta)');
    const titulo = regla('.pz-aviso__titulo');
    expect(titulo['font-size']).toBe('var(--fs-body)');
    expect(titulo['font-weight']).toBe('600');
    expect(titulo.color).toBe('var(--text)');
  });

  it.each([
    ['error', 'var(--danger-tint)', 'var(--danger)'],
    ['aviso', 'var(--warning-tint)', 'var(--warning)'],
    ['informacion', 'var(--info-tint)', 'var(--info)'],
    ['exito', 'var(--success-tint)', 'var(--success)'],
  ])('%s: fondo y tinta de la paleta de estados', (tono, fondo, tinta) => {
    expect(regla(`.pz-aviso--${tono}`)).toEqual({ '--pz-aviso-fondo': fondo, '--pz-aviso-tinta': tinta });
  });
});

describe('Aviso · cartel flotante', () => {
  it('se anuncia sin interrumpir y dice su texto', () => {
    expect(renderToStaticMarkup(<Cartel>Te sumaste a la mesa</Cartel>))
      .toBe('<div class="pz-cartel" role="status" aria-live="polite"><span class="pz-cartel__texto">Te sumaste a la mesa</span></div>');
  });

  it('un error interrumpe: se anuncia como alerta y lleva su dibujo', () => {
    const html = renderToStaticMarkup(<Cartel tono="error">No se pudo quitar a Luis del viaje.</Cartel>);
    expect(html).toMatch(/^<div class="pz-cartel pz-cartel--error" role="alert"><svg/);
  });

  it('arriba de la barra de abajo cuando la pantalla la tiene', () => {
    expect(renderToStaticMarkup(<Cartel sobreLaBarra>Quitaste a Luis del viaje.</Cartel>)).toContain('class="pz-cartel pz-cartel--sobre-barra"');
    expect(regla('.pz-cartel--sobre-barra').bottom).toBe('calc(104px + env(safe-area-inset-bottom))');
  });

  it('con acción: un botón dentro del cartel', () => {
    let veces = 0;
    const boton = elementos(Cartel({ children: 'Borraste el aviso.', accion: { texto: 'Deshacer', alTocar: () => { veces += 1; } } }))
      .find((e) => e.type === 'button')!;
    (boton.props.onClick as () => void)();
    expect(veces).toBe(1);
    expect(boton.props.children).toBe('Deshacer');
  });

  it('medidas del 13.13: negro, letra blanca de 13, esquina 12, abajo y al centro', () => {
    const cartel = regla('.pz-cartel');
    expect(cartel.background).toBe('var(--slate)');
    expect(cartel.color).toBe('#fff');
    expect(cartel.padding).toBe('12px 20px');
    expect(cartel['border-radius']).toBe('12px');
    expect(cartel['font-size']).toBe('13px');
    expect(cartel.position).toBe('fixed');
    expect(cartel.bottom).toBe('24px');
  });
});

describe('Aviso · con cruz para cerrar', () => {
  it('la cruz es un botón con el nombre que recibe, al final de la fila', () => {
    let veces = 0;
    const arbol = Aviso({ tono: 'informacion', titulo: 'Tu foto entre amigos', cerrar: { nombre: 'Cerrar aviso', alTocar: () => { veces += 1; } } });
    const boton = elementos(arbol).find((e) => e.props.className === 'pz-aviso__cerrar')!;
    expect(boton.type).toBe('button');
    expect(boton.props.type).toBe('button');
    expect(boton.props['aria-label']).toBe('Cerrar aviso');
    (boton.props.onClick as () => void)();
    expect(veces).toBe(1);
    expect(renderToStaticMarkup(arbol)).toMatch(/<\/div><button type="button" class="pz-aviso__cerrar" aria-label="Cerrar aviso"><svg [^>]*width="18"/);
  });

  it('sin `cerrar` no hay cruz', () => {
    expect(renderToStaticMarkup(<Aviso tono="informacion" titulo="Tu foto entre amigos" />)).not.toContain('pz-aviso__cerrar');
  });

  it('44 px para el dedo sin agrandar la caja, y el anillo del foco de la app', () => {
    expect(regla('.pz-aviso__cerrar')).toMatchObject({
      flex: 'none', width: 'var(--tap-min)', height: 'var(--tap-min)', margin: '-11px -11px -11px 0', border: '0', background: 'none',
      color: 'var(--text-muted)', cursor: 'pointer',
    });
    expect(regla('.pz-aviso__cerrar:focus-visible')).toEqual({ outline: '2px solid var(--action)', 'outline-offset': '-4px' });
  });
});

describe('Cartel · de error', () => {
  it('el de error cambia el negro por el rojo de los errores e interrumpe', () => {
    const html = renderToStaticMarkup(<Cartel tono="error">No se pudo quitar a Luis del viaje.</Cartel>);
    expect(html).toMatch(/^<div class="pz-cartel pz-cartel--error" role="alert">/);
    expect(regla('.pz-cartel--error')).toEqual({ background: 'var(--danger)' });
  });

  it('los demás tonos siguen en negro', () => {
    for (const tono of ['aviso', 'informacion', 'exito'] as const) {
      expect(renderToStaticMarkup(<Cartel tono={tono}>Listo.</Cartel>)).toMatch(/^<div class="pz-cartel" role="status"/);
    }
    expect(renderToStaticMarkup(<Cartel tono="error" sobreLaBarra>No se pudo.</Cartel>)).toContain('class="pz-cartel pz-cartel--sobre-barra pz-cartel--error"');
  });
});
