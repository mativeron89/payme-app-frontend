import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CantidadDePlato, FilaDePlato, PorcionesDelPlato } from './FilaDePlato';
import FUENTE from './FilaDePlato.tsx?raw';
import CSS from './fila-de-plato.css?raw';
import GLOBAL from '../styles/global.css?raw';

/**
 * La fila de un consumo de la mesa (las `.qc-fila` de la app): libre, elegida
 * por quien mira y tomada por otro, con la tira de porciones debajo («Dividir
 * con…» en su fila propia arriba de «Soltar», D1086) y el más y menos de la
 * cantidad, que en la app vive en la edición del ticket. Medidas tomadas de la
 * app; la pieza va como propuesta y no trae textos propios.
 */

/** Las declaraciones de una regla, buscada por su selector exacto. */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector}`);
  return Object.fromEntries(
    encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const corte = d.indexOf(':');
      return [d.slice(0, corte).trim(), d.slice(corte + 1).trim()];
    }),
  );
}

const nada = () => undefined;

describe('FilaDePlato · libre', () => {
  const html = renderToStaticMarkup(
    <FilaDePlato estado="libre" nombre="Tacos al pastor" centavos={18500} nombreAccesible="Tacos al pastor, $185" alElegir={nada} />,
  );
  it('es un botón sin apretar, con el nombre accesible que recibe', () => {
    expect(html).toMatch(/^<button type="button" class="pz-plato pz-plato--libre" aria-pressed="false" aria-label="Tacos al pastor, \$185">/);
  });
  it('muestra el círculo vacío, el nombre y el precio entero de la línea', () => {
    expect(html).toContain('<span class="pz-plato-circulo" aria-hidden="true"></span>');
    expect(html).toContain('<span class="pz-plato-nombre">Tacos al pastor</span>');
    expect(html).toContain('<span class="pz-plato-precio">$185</span>');
    expect(html).not.toContain('pz-plato-cantidad');
  });
  it('con más de una unidad la cantidad va en su propio elemento: la elipsis corta el nombre, nunca la cantidad', () => {
    const dos = renderToStaticMarkup(
      <FilaDePlato estado="libre" nombre="Agua mineral" cantidad={2} centavos={9000} nombreAccesible="2 Agua mineral, $90" alElegir={nada} />,
    );
    expect(dos).toContain('<span class="pz-plato-cantidad">2 ×</span><span class="pz-plato-nombre">Agua mineral</span>');
  });
  it('«Queda ½» va en una píldora y quién lo eligió, en el segundo renglón', () => {
    const parcial = renderToStaticMarkup(
      <FilaDePlato estado="libre" nombre="Pizza" centavos={24000} queda="Queda ½" detalle="Lo eligió AM" quienes={<i>AM</i>}
        nombreAccesible="Pizza, $240, Lo eligió AM, Queda ½" alElegir={nada} />,
    );
    expect(parcial).toContain('<span class="pz-plato-pildora pz-plato-pildora--fija">Queda ½</span>');
    expect(parcial).toContain('<span class="pz-plato-quien"><i>AM</i><span class="pz-plato-detalle">Lo eligió AM</span></span>');
  });
  it('un plato en $0 se ve y se elige igual: el precio dice $0', () => {
    const cero = renderToStaticMarkup(
      <FilaDePlato estado="libre" nombre="Cortesía" centavos={0} nombreAccesible="Cortesía, $0" alElegir={nada} />,
    );
    expect(cero).toContain('<span class="pz-plato-precio">$0</span>');
    expect(cero).not.toContain('disabled');
  });
  it('apagada no se puede tocar', () => {
    const apagada = renderToStaticMarkup(
      <FilaDePlato estado="libre" nombre="Pizza" centavos={24000} nombreAccesible="Pizza, $240" apagada alElegir={nada} />,
    );
    expect(apagada).toContain('disabled=""');
  });
});

describe('FilaDePlato · elegida por quien mira', () => {
  const html = renderToStaticMarkup(
    <FilaDePlato estado="mio" nombre="Tacos al pastor" nombreAccesible="Tacos al pastor" descripcion="Elegido" porcion="½" parteCentavos={9250}
      soltar={{ nombre: 'Soltar Tacos al pastor', alTocar: nada }}
      porciones={{ nombre: 'Cambiar la porción de Tacos al pastor: ½', abiertas: true, controla: 'tira-1', alAlternar: nada }} />,
  );
  it('es un grupo con su nombre y dice «Elegido» como descripción', () => {
    expect(html).toMatch(/^<div class="pz-plato pz-plato--mio" role="group" aria-label="Tacos al pastor" aria-description="Elegido">/);
  });
  it('el círculo marcado es el botón que suelta, apretado y con nombre', () => {
    expect(html).toContain('<button type="button" class="pz-plato-circulo pz-plato-circulo--marcado" aria-label="Soltar Tacos al pastor" aria-pressed="true">');
  });
  it('la píldora de la porción abre la tira y lo dice', () => {
    expect(html).toContain('class="pz-plato-pildora pz-plato-pildora--abierta" aria-label="Cambiar la porción de Tacos al pastor: ½" aria-expanded="true" aria-controls="tira-1"');
  });
  it('muestra la parte de quien mira, nunca la de otro', () => {
    expect(html).toContain('<span class="pz-plato-parte">$92.50</span>');
    expect(html).not.toContain('pz-plato-precio');
  });
  it('sin acciones, el círculo y la píldora son sólo dibujo', () => {
    const fija = renderToStaticMarkup(
      <FilaDePlato estado="mio" nombre="Pizza" nombreAccesible="Pizza, $120, Te lo asignó AM" porcion="½" parteCentavos={12000} detalle="Te lo asignó AM" />,
    );
    expect(fija).not.toContain('<button');
    expect(fija).toContain('<span class="pz-plato-circulo pz-plato-circulo--marcado" aria-hidden="true">');
    expect(fija).toContain('<span class="pz-plato-pildora pz-plato-pildora--fija">½</span>');
    expect(fija).toContain('<span class="pz-plato-detalle">Te lo asignó AM</span>');
  });
  it('en partes iguales no hay pesos por plato: sin parte, no se dibuja', () => {
    const igual = renderToStaticMarkup(<FilaDePlato estado="mio" nombre="Pizza" nombreAccesible="Pizza" porcion="Entero" />);
    expect(igual).not.toContain('pz-plato-parte');
  });
});

describe('FilaDePlato · tomada por otro', () => {
  const html = renderToStaticMarkup(
    <FilaDePlato estado="otro" nombre="Guacamole" centavos={12000} detalle="Lo eligió otro" nombreAccesible="Guacamole, Lo eligió otro" />,
  );
  it('es un grupo con candado, no un botón', () => {
    expect(html).toMatch(/^<div class="pz-plato pz-plato--otro" role="group" aria-label="Guacamole, Lo eligió otro">/);
    expect(html).toContain('<span class="pz-plato-candado" aria-hidden="true">');
    expect(html).not.toContain('<button');
  });
  it('el nombre y el precio van atenuados', () => {
    expect(html).toContain('<span class="pz-plato-nombre pz-plato-nombre--otro">Guacamole</span>');
    expect(html).toContain('<span class="pz-plato-precio pz-plato-precio--otro">$120</span>');
  });
});

describe('FilaDePlato · la «i» del consumo (D947)', () => {
  it('va como hermana de la fila, con su nombre, y avisa que abre un diálogo', () => {
    const html = renderToStaticMarkup(
      <FilaDePlato estado="libre" nombre="Pizza" centavos={24000} nombreAccesible="Pizza, $240" alElegir={nada}
        informacion={{ nombre: 'Ver renglón de Pizza en el ticket', alTocar: nada }} />,
    );
    expect(html).toMatch(/^<div class="pz-plato-con-informacion"><button type="button" class="pz-plato pz-plato--libre"/);
    expect(html).toContain('</button><button type="button" class="pz-plato-informacion" aria-haspopup="dialog" aria-label="Ver renglón de Pizza en el ticket">');
  });
});

describe('PorcionesDelPlato', () => {
  const html = renderToStaticMarkup(
    <PorcionesDelPlato id="tira-1" nombre="Porción de Tacos al pastor" elegida="2" alElegir={nada}
      opciones={[{ valor: '1', etiqueta: 'Entero' }, { valor: '2', etiqueta: '½' }, { valor: '3', etiqueta: '⅓' }]}
      dividir={{ etiqueta: 'Dividir con…', alTocar: nada }} soltar={{ etiqueta: 'Soltar', alTocar: nada }} />,
  );
  it('es un grupo de opciones con nombre; sólo la elegida recibe el Tab', () => {
    expect(html).toContain('<div id="tira-1" class="pz-plato-porciones">');
    expect(html).toContain('<div class="pz-plato-selector" role="radiogroup" aria-label="Porción de Tacos al pastor">');
    expect(html).toContain('role="radio" aria-checked="true" tabindex="0" class="pz-plato-opcion pz-plato-opcion--elegida">½<');
    expect(html.match(/tabindex="-1"/g)).toHaveLength(2);
  });
  it('«Dividir con…» va antes de «Soltar» (D1086) y los dos son botones con su texto', () => {
    const dividir = html.indexOf('pz-plato-dividir');
    const soltar = html.indexOf('pz-plato-soltar');
    expect(dividir).toBeGreaterThan(0);
    expect(soltar).toBeGreaterThan(dividir);
    expect(html).toContain('Dividir con…</button>');
    expect(html).toContain('<button type="button" class="pz-plato-soltar">Soltar</button>');
  });
  it('sin «Dividir con…», cuando el plato no se puede repartir, queda «Soltar» sola', () => {
    const sin = renderToStaticMarkup(
      <PorcionesDelPlato nombre="Porción de Pizza" elegida="1" alElegir={nada} opciones={[{ valor: '1', etiqueta: 'Entero' }]}
        soltar={{ etiqueta: 'Soltar', alTocar: nada }} />,
    );
    expect(sin).not.toContain('pz-plato-dividir');
  });
});

describe('CantidadDePlato', () => {
  const html = renderToStaticMarkup(
    <CantidadDePlato nombre="Cantidad de Tacos al pastor" cantidad={1} nombreDeMenos="Una unidad menos de Tacos al pastor"
      nombreDeMas="Una unidad más de Tacos al pastor" alCambiar={nada} />,
  );
  it('es un grupo con nombre, dos botones con nombre y el valor que se anuncia al cambiar', () => {
    expect(html).toContain('<div class="pz-plato-cantidades" role="group" aria-label="Cantidad de Tacos al pastor">');
    expect(html).toContain('aria-label="Una unidad menos de Tacos al pastor"');
    expect(html).toContain('aria-label="Una unidad más de Tacos al pastor"');
    expect(html).toContain('<span class="pz-plato-valor" aria-live="polite">1</span>');
  });
  it('en el mínimo, el menos queda apagado', () => {
    expect(html).toMatch(/aria-label="Una unidad menos de Tacos al pastor" disabled=""/);
  });
});

describe('FilaDePlato · las medidas de la app', () => {
  it('la fila mide 56 px de alto mínimo y la elegida lleva el borde verde de 2 px', () => {
    expect(regla('.pz-plato')['min-height']).toBe('56px');
    expect(regla('.pz-plato--mio').border).toBe('2px solid var(--action-2)');
    expect(regla('.pz-plato--mio').background).toBe('var(--teal-l)');
    expect(regla('.pz-plato--otro').background).toBe('var(--surface-2)');
  });
  it('el círculo mide 24 px y su zona de toque llega a 44', () => {
    expect(regla('.pz-plato-circulo').width).toBe('24px');
    expect(regla('button.pz-plato-circulo::after').inset).toBe('-10px');
  });
  it('los botones de la tira y el más y menos tienen 44 px de zona de toque (D1054)', () => {
    expect(regla('.pz-plato-dividir')['min-height']).toBe('44px');
    expect(regla('.pz-plato-opcion')['min-width']).toBe('44px');
    expect(regla('.pz-plato-cantidades button').width).toBe('var(--tap-min)');
    expect(regla('.pz-plato-informacion').width).toBe('44px');
  });
  it('«Soltar» se ve de 30 px, como en la app, y su zona de toque llega a 44 sin cambiar lo que se ve (D1054)', () => {
    expect(GLOBAL).toMatch(/\n\.qc-soltar \{\n  position: relative;\n  flex: none;\n  height: 30px;/);
    const soltar = regla('.pz-plato-soltar');
    expect(soltar.height).toBe('30px');
    expect(soltar['min-height']).toBeUndefined();
    expect(soltar.position).toBe('relative');
    expect(regla('.pz-plato-soltar::after')).toMatchObject({
      left: '-4px', right: '-4px', top: '50%', height: 'var(--tap-min)', transform: 'translateY(-50%)',
    });
  });
});

describe('FilaDePlato · la pieza', () => {
  it('toda clase de la hoja empieza con pz-plato', () => {
    const clases = [...CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!);
    expect(clases.filter((c) => !c.startsWith('pz-plato'))).toEqual([]);
  });
  it('no trae textos propios: fuera de los comentarios, ni «Soltar» ni «Dividir con…» están en el código', () => {
    const codigo = FUENTE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(codigo).not.toMatch(/Soltar|Dividir con|Elegido|Queda |Cantidad de|unidad/);
  });
  it('cada variable que usa la hoja de estilos existe en la app: una que no existe anula la regla entera', () => {
    const usadas = [...new Set([...CSS.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!))];
    expect(usadas.length).toBeGreaterThan(3);
    expect(usadas.filter((v) => !new RegExp(`(?:^|[\\s;{])${v}:`).test(GLOBAL))).toEqual([]);
  });
});
