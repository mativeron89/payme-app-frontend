import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Segmentos } from './Segmentos';
import CSS from './segmentos.css?raw';

/**
 * Segmentos (Segmented control). Las cuatro barras de la app (inventario 8.2 a
 * 8.5): la de Estadísticas (8.3, D449) es la base; las otras tres son formatos.
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en segmentos.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}
const VISTAS = [{ valor: 'platos', etiqueta: 'Platos' }, { valor: 'momentos', etiqueta: 'Momentos' }];
const nada = () => undefined;

describe('Segmentos · qué es', () => {
  it('es un grupo de radios reales con su pregunta, y marca el elegido', () => {
    const html = renderToStaticMarkup(<Segmentos nombre="vista" leyenda="Qué comes" segmentos={VISTAS} valor="momentos" alCambiar={nada} />);
    expect(html).toBe(
      '<fieldset class="pz-segmentos pz-segmentos--barra"><legend class="pz-segmentos__leyenda">Qué comes</legend>'
      + '<div class="pz-segmentos__barra">'
      + '<label class="pz-segmento"><input type="radio" class="pz-segmento__control" name="vista" value="platos"/><span class="pz-segmento__cara"><span class="pz-segmento__texto">Platos</span></span></label>'
      + '<label class="pz-segmento"><input type="radio" class="pz-segmento__control" name="vista" checked="" value="momentos"/><span class="pz-segmento__cara"><span class="pz-segmento__texto">Momentos</span></span></label>'
      + '</div></fieldset>',
    );
  });

  it.each(['barra', 'chica', 'turquesa', 'burbujas'] as const)('el formato %s lleva su clase', (formato) => {
    const html = renderToStaticMarkup(<Segmentos nombre="v" leyenda="Vista" segmentos={VISTAS} valor="platos" alCambiar={nada} formato={formato} />);
    expect(html).toContain(`<fieldset class="pz-segmentos pz-segmentos--${formato}">`);
  });

  it('un segmento puede llevar un dibujo, que no se lee', () => {
    const html = renderToStaticMarkup(
      <Segmentos nombre="v" leyenda="A quién invitar" segmentos={[{ valor: 'amigos', etiqueta: 'Amigos', icono: <i>a</i> }]} valor="amigos" alCambiar={nada} formato="burbujas" />,
    );
    expect(html).toContain('<span class="pz-segmento__cara"><span class="pz-segmento__icono" aria-hidden="true"><i>a</i></span><span class="pz-segmento__texto">Amigos</span></span>');
  });

  it('apagado apaga el grupo entero; un segmento se puede apagar solo', () => {
    expect(renderToStaticMarkup(<Segmentos nombre="v" leyenda="Vista" segmentos={VISTAS} valor="platos" alCambiar={nada} apagado />))
      .toContain('<fieldset class="pz-segmentos pz-segmentos--barra" disabled="">');
    const html = renderToStaticMarkup(
      <Segmentos nombre="v" leyenda="Vista" segmentos={[VISTAS[0]!, { ...VISTAS[1]!, apagado: true }]} valor="platos" alCambiar={nada} />,
    );
    expect(html.match(/disabled=""/g)).toHaveLength(1);
    expect(html).toContain('disabled="" value="momentos"');
  });

  it('avisa el valor del segmento que se toca', () => {
    const tocados: string[] = [];
    const arbol = Segmentos({ nombre: 'v', leyenda: 'Vista', segmentos: VISTAS, valor: 'platos', alCambiar: (v) => tocados.push(v) });
    const barra = arbol.props.children[1];
    barra.props.children[1].props.children[0].props.onChange();
    expect(tocados).toEqual(['momentos']);
  });
});

describe('Segmentos · medidas', () => {
  it('la pregunta se lee pero no se ve', () => {
    expect(regla('.pz-segmentos__leyenda')).toMatchObject({ position: 'absolute', width: '1px', height: '1px', 'clip-path': 'inset(50%)' });
    expect(regla('.pz-segmentos')).toMatchObject({ border: '0', margin: '0', padding: '0', 'min-width': '0' });
  });

  it('el radio real cubre su segmento, invisible: recibe el toque, el foco y las flechas', () => {
    expect(regla('.pz-segmento').position).toBe('relative');
    expect(regla('.pz-segmento__control')).toMatchObject({ position: 'absolute', inset: '0', opacity: '0', width: '100%', height: '100%' });
  });

  it('barra (8.3, D449): caja blanca con borde y esquina de 14; el elegido, azul marino', () => {
    expect(regla('.pz-segmentos--barra .pz-segmentos__barra')).toEqual({
      display: 'flex', gap: '4px', padding: '4px', border: '1px solid var(--border)', 'border-radius': '14px', background: 'var(--surface)',
    });
    expect(regla('.pz-segmentos--barra .pz-segmento')).toMatchObject({ flex: '1', 'min-width': '0' });
    expect(regla('.pz-segmentos--barra .pz-segmento__cara')).toMatchObject({
      'min-height': '44px', padding: '0 6px', 'border-radius': '10px', color: 'var(--navy)', 'font-weight': '700',
    });
    expect(regla('.pz-segmentos--barra .pz-segmento__control:checked + .pz-segmento__cara')).toEqual({ background: 'var(--navy)', color: 'var(--on-dark)' });
    expect(regla('.pz-segmentos--barra .pz-segmento__control:focus-visible + .pz-segmento__cara')).toEqual({ outline: '3px solid var(--action-2)', 'outline-offset': '2px' });
  });

  it('chica (8.4): la de ES y EN, 28 px de alto con 44 para el dedo', () => {
    expect(regla('.pz-segmentos--chica .pz-segmentos__barra')).toEqual({
      display: 'inline-flex', border: '1px solid var(--gray-l)', 'border-radius': 'var(--radius-sm)',
    });
    expect(regla('.pz-segmentos--chica .pz-segmento__cara')).toMatchObject({
      'min-height': '28px', padding: '4px 10px', 'font-size': 'var(--fs-legacy-sm)', 'font-weight': '600', color: 'var(--text-muted)',
    });
    expect(regla('.pz-segmentos--chica .pz-segmento__control')).toMatchObject({ top: '-8px', height: 'calc(100% + 16px)' });
    expect(regla('.pz-segmentos--chica .pz-segmento__control:checked + .pz-segmento__cara')).toEqual({ background: 'var(--action)', color: 'var(--brand-fg)' });
  });

  it('turquesa (8.5): la de las porciones, 28 px de alto con 44 para el dedo; el elegido, turquesa con letra azul', () => {
    expect(regla('.pz-segmentos--turquesa .pz-segmentos__barra')).toEqual({
      display: 'flex', gap: '2px', padding: '1px', border: '1px solid var(--border)', 'border-radius': '10px', background: 'var(--surface)',
    });
    expect(regla('.pz-segmentos--turquesa .pz-segmento')).toMatchObject({ flex: '1 1 0', 'min-width': '44px' });
    expect(regla('.pz-segmentos--turquesa .pz-segmento__cara')).toMatchObject({
      height: '28px', 'border-radius': '8px', 'font-size': '16px', 'font-weight': '600', color: 'var(--text)',
    });
    expect(regla('.pz-segmentos--turquesa .pz-segmento__control')).toMatchObject({ top: '-8px', height: 'calc(100% + 16px)' });
    expect(regla('.pz-segmentos--turquesa .pz-segmento__control:checked + .pz-segmento__cara')).toEqual({
      background: 'var(--action-2)', color: 'var(--action-2-fg)', 'font-weight': '800',
    });
  });

  it('burbujas (8.2): dos tarjetas sueltas; la elegida, con borde turquesa', () => {
    expect(regla('.pz-segmentos--burbujas .pz-segmentos__barra')).toEqual({
      display: 'grid', 'grid-auto-flow': 'column', 'grid-auto-columns': 'minmax(0, 1fr)', gap: 'var(--sp-3)',
    });
    expect(regla('.pz-segmentos--burbujas .pz-segmento__cara')).toMatchObject({
      'min-height': 'var(--tap-min)', padding: 'var(--sp-3) var(--sp-4)', border: '2px solid transparent', 'border-radius': 'var(--r-lg)',
      background: 'var(--surface)', 'box-shadow': 'var(--sh-1)', color: 'var(--text-muted)', 'font-weight': '700', gap: 'var(--sp-2)',
    });
    expect(regla('.pz-segmentos--burbujas .pz-segmento__control:checked + .pz-segmento__cara')).toEqual({ 'border-color': 'var(--action-2)', color: 'var(--text)' });
  });

  it('apagado: el 60 % de opacidad de los controles apagados de la app', () => {
    expect(regla('.pz-segmento__control:disabled + .pz-segmento__cara')).toEqual({ opacity: '0.6' });
    expect(regla('.pz-segmento__control:disabled')).toEqual({ cursor: 'default' });
  });

  it('el texto largo se corta con puntos suspensivos en vez de desbordar', () => {
    expect(regla('.pz-segmento__texto')).toMatchObject({ overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap', 'min-width': '0' });
  });
});
