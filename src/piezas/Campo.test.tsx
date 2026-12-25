import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Campo, CampoArea, CampoDeCodigo, CampoSelector, soloCifras } from './Campo';
import CSS from './campo.css?raw';

/**
 * Campo (Input). Sale del campo de Entrar y Crea tu cuenta (inventario 10.1):
 * 48 px de alto, esquina 12, borde gris fuerte de 1 px y etiqueta arriba.
 * Importe, código, buscador y área de texto salen de sus formatos de hoy
 * (10.11 y 10.4, 10.10, 10.6 y 10.2).
 */
function regla(selector: string): Record<string, string> {
  const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const encontrada = CSS.match(new RegExp(`(?:^|\\n)${escapado} \\{\\n([^}]*)\\}`));
  if (!encontrada) throw new Error(`falta la regla ${selector} en campo.css`);
  return Object.fromEntries(encontrada[1]!.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
}
const atributo = (html: string, nombre: string) => html.match(new RegExp(` ${nombre}="([^"]*)"`))?.[1];

describe('Campo · texto con etiqueta, ayuda y error', () => {
  it('la etiqueta nombra al campo', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Nombre del viaje" defaultValue="Vuelo a Cancún" />);
    const id = atributo(html, 'for');
    expect(id).toBeTruthy();
    expect(html).toContain(`<label class="pz-campo__etiqueta" for="${id}">Nombre del viaje</label>`);
    expect(html).toContain(`<input type="text" class="pz-campo__control" id="${id}" value="Vuelo a Cancún"/>`);
    expect(html).not.toMatch(/aria-invalid|aria-describedby/);
  });

  it('la ayuda se lee con el campo', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Tu usuario" ayuda="De 3 a 20 caracteres." />);
    const descrito = atributo(html, 'aria-describedby');
    expect(html).toContain(`<p class="pz-campo__ayuda" id="${descrito}">De 3 a 20 caracteres.</p>`);
  });

  it('con error: lo anuncia y suma el mensaje a lo que se lee', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Tu usuario" ayuda="De 3 a 20 caracteres." error="Ese usuario ya existe." />);
    expect(html).toContain('<div class="pz-campo pz-campo--error">');
    expect(html).toContain('aria-invalid="true"');
    const [ayuda, error] = atributo(html, 'aria-describedby')!.split(' ');
    expect(html).toContain(`<p class="pz-campo__ayuda" id="${ayuda}">De 3 a 20 caracteres.</p>`);
    expect(html).toContain(`<p class="pz-campo__error" id="${error}">Ese usuario ya existe.</p>`);
  });

  it('acepta lo que acepta un campo: apagado, obligatorio y texto de ejemplo', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Contraseña" type="password" placeholder="Tu contraseña" disabled required />);
    expect(html).toContain('type="password"');
    expect(html).toContain('placeholder="Tu contraseña"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('required=""');
  });
});

describe('Campo · importe, buscador, fecha y hora', () => {
  it('importe: el signo va afuera, no se lee dos veces y el teclado es de números', () => {
    const html = renderToStaticMarkup(<Campo tipo="importe" etiqueta="Monto" placeholder="0.00" />);
    expect(html).toContain('<div class="pz-campo__caja pz-campo__caja--importe"><span class="pz-campo__prefijo" aria-hidden="true">$</span>');
    expect(html).toContain('inputMode="decimal"');
    expect(html).toContain('type="text"');
  });

  it('la etiqueta se puede dejar sólo para el lector de pantalla cuando lo de al lado ya dice qué es', () => {
    const html = renderToStaticMarkup(<Campo tipo="importe" etiqueta="Monto de la propina de la mesa" etiquetaOculta />);
    expect(html).toMatch(/<label class="pz-campo__etiqueta pz-campo__etiqueta--oculta" for="[^"]+">Monto de la propina de la mesa<\/label>/);
    expect(html).not.toContain('etiquetaOculta');
    expect(renderToStaticMarkup(<Campo etiqueta="Nombre" />)).toContain('<label class="pz-campo__etiqueta" for=');
    // El buscador la oculta siempre: su texto de ejemplo ya dice qué busca.
    expect(renderToStaticMarkup(<Campo tipo="buscador" etiqueta="Buscar" etiquetaOculta={false} />)).toContain('pz-campo__etiqueta--oculta');
  });

  it('buscador: lupa, tipo de búsqueda y etiqueta sólo para el lector de pantalla', () => {
    const html = renderToStaticMarkup(<Campo tipo="buscador" etiqueta="Buscar entre tus amigos" placeholder="Buscar entre tus amigos" />);
    expect(html).toContain('<label class="pz-campo__etiqueta pz-campo__etiqueta--oculta"');
    expect(html).toContain('<div class="pz-campo__caja pz-campo__caja--buscador"><svg');
    expect(html).toContain('type="search"');
  });

  it('fecha y hora usan los campos del teléfono', () => {
    expect(renderToStaticMarkup(<Campo tipo="fecha" etiqueta="Fecha" defaultValue="2026-10-08" />)).toContain('type="date"');
    expect(renderToStaticMarkup(<Campo tipo="hora" etiqueta="Hora" defaultValue="13:30" />)).toContain('type="time"');
  });
});

describe('Campo · selector desplegable y área de texto', () => {
  it('el selector es el del teléfono, con su etiqueta y sus opciones', () => {
    const html = renderToStaticMarkup(
      <CampoSelector
        etiqueta="Aparece en Inicio"
        defaultValue="30"
        opciones={[{ valor: '7', etiqueta: '7 días antes' }, { valor: '30', etiqueta: '30 días antes' }]}
      />,
    );
    const id = atributo(html, 'for');
    expect(html).toContain(`<select class="pz-campo__control pz-campo__control--selector" id="${id}">`);
    expect(html).toContain('<option value="7">7 días antes</option><option value="30" selected="">30 días antes</option>');
  });

  it('el área de texto comparte etiqueta, ayuda y error', () => {
    const html = renderToStaticMarkup(<CampoArea etiqueta="Notas" error="Escribe hasta 500 caracteres." maxLength={500} />);
    expect(html).toContain('<div class="pz-campo pz-campo--error">');
    expect(html).toMatch(/<textarea class="pz-campo__control pz-campo__control--area" id="[^"]+" aria-invalid="true" aria-describedby="[^"]+" maxLength="500"><\/textarea>/);
  });
});

describe('Campo · código en casilleros', () => {
  const nada = () => undefined;

  it('un solo campo real dibujado en casilleros, con el prefijo fijo', () => {
    const html = renderToStaticMarkup(<CampoDeCodigo etiqueta="Escribe el código de la mesa" prefijo="PA-" valor="48" alCambiar={nada} />);
    expect(html).toContain('<span class="pz-codigo__prefijo" aria-hidden="true">PA-</span>');
    expect(html.match(/class="pz-codigo__celda[^"]*" aria-hidden="true"/g)).toHaveLength(5);
    expect(html).toContain('<span class="pz-codigo__celda" aria-hidden="true">4</span><span class="pz-codigo__celda" aria-hidden="true">8</span>');
    expect(html.match(/<input /g)).toHaveLength(1);
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('maxLength="5"');
    expect(html).toContain('value="48"');
  });

  it('la cantidad de casilleros se puede cambiar', () => {
    const html = renderToStaticMarkup(<CampoDeCodigo etiqueta="Código" celdas={6} valor="" alCambiar={nada} />);
    expect(html.match(/class="pz-codigo__celda[^"]*" aria-hidden="true"/g)).toHaveLength(6);
    expect(html).toContain('maxLength="6"');
    expect(html).not.toContain('pz-codigo__prefijo');
  });

  it('sólo deja cifras y nunca más que los casilleros', () => {
    expect(soloCifras('PA-48 213', 5)).toBe('48213');
    expect(soloCifras('4821377', 5)).toBe('48213');
    expect(soloCifras('abc', 5)).toBe('');
  });

  it('con error y apagado', () => {
    const html = renderToStaticMarkup(<CampoDeCodigo etiqueta="Código" valor="48213" alCambiar={nada} error="No hay una mesa abierta con ese código." apagado />);
    expect(html).toContain('<div class="pz-campo pz-campo--error">');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('disabled=""');
  });
});

describe('Campo · las medidas', () => {
  it('formato 10.1: 48 px de alto, esquina 12, borde gris fuerte y letra de 16', () => {
    const control = regla('.pz-campo__control');
    expect(control.height).toBe('48px');
    expect(control['border-radius']).toBe('12px');
    expect(control.border).toBe('1px solid var(--border-control)');
    expect(control.background).toBe('var(--surface)');
    expect(control.font).toBe('16px/1.3 var(--font-body)');
    expect(regla('.pz-campo__etiqueta').font).toBe('700 12.5px/1.3 var(--font-body)');
  });

  it('con foco: borde turquesa oscuro y un halo de 3 px', () => {
    expect(regla('.pz-campo__control:focus-visible')).toEqual({
      outline: 'none', 'border-color': 'var(--link)', 'box-shadow': '0 0 0 3px rgba(10, 123, 128, 0.14)',
    });
  });

  it('con error: borde de 2 px marrón y el mensaje en el mismo color; apagado, a medias', () => {
    expect(regla(".pz-campo__control[aria-invalid='true']")).toEqual({ 'border-width': '2px', 'border-color': 'var(--warning)' });
    expect(regla('.pz-campo__error').color).toBe('var(--warning)');
    expect(regla('.pz-campo__control:disabled').opacity).toBe('0.6');
  });

  it('formato 10.10: casilleros de 44 × 54 con esquina 12 y número de 22', () => {
    const celda = regla('.pz-codigo__celda');
    expect(celda.width).toBe('44px');
    expect(celda.height).toBe('54px');
    // En una pantalla angosta los casilleros se achican parejo en vez de salirse:
    // seis de 44 px con sus espacios no entran en un teléfono de 320.
    expect(regla('.pz-codigo__celdas')['min-width']).toBe('0');
    expect(celda['min-width']).toBe('0');
    expect(celda['border-radius']).toBe('12px');
    expect(celda['font-size']).toBe('22px');
  });

  it('con foco se marca el casillero que toca llenar; lleno, el último', () => {
    expect(CSS).toMatch(/\.pz-codigo__control:focus-visible ~ \.pz-codigo__celda--proxima \{\n  border: 2px solid var\(--navy\);/);
    const celdas = (valor: string) => renderToStaticMarkup(<CampoDeCodigo etiqueta="Código" valor={valor} alCambiar={() => undefined} />)
      .match(/class="pz-codigo__celda[^"]*" aria-hidden/g)!.map((c) => c.includes('--proxima'));
    expect(celdas('48')).toEqual([false, false, true, false, false]);
    expect(celdas('48213')).toEqual([false, false, false, false, true]);
  });

  it('formato 10.6: el buscador no lleva caja, sólo una línea abajo', () => {
    const buscador = regla('.pz-campo__caja--buscador .pz-campo__control');
    expect(buscador.border).toBe('0');
    expect(buscador['border-bottom']).toBe('1px solid var(--border)');
    expect(buscador['min-height']).toBe('45px');
  });
});

describe('Campo · sólo lectura', () => {
  it('el campo se puede leer y copiar, pero no escribir', () => {
    expect(renderToStaticMarkup(<Campo etiqueta="Código del viaje" defaultValue="VJ-20418" readOnly />)).toContain(' readonly=""');
  });

  it('fondo gris muy pálido y borde pálido: se ve que no se escribe, sin parecer apagado', () => {
    expect(regla('.pz-campo__control[readonly]')).toEqual({ 'border-color': 'var(--border)', background: 'var(--surface-2)' });
  });
});

describe('Campo · contraseña', () => {
  it('sin `ojo` es el campo de contraseña de hoy, sin botón', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Contraseña" tipo="contrasena" />);
    expect(atributo(html, 'type')).toBe('password');
    expect(html).not.toContain('<button');
  });

  it('con `ojo` suma un botón que dice si la contraseña está a la vista', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Contraseña" tipo="contrasena" ojo={{ mostrar: 'Mostrar contraseña', ocultar: 'Ocultar contraseña' }} />);
    expect(html).toContain('<div class="pz-campo__caja pz-campo__caja--contrasena"><input type="password" class="pz-campo__control"');
    expect(html).toContain('<button type="button" class="pz-campo__ojo" aria-label="Mostrar contraseña" aria-pressed="false">');
  });

  it('a la vista pasa a texto y el botón ofrece ocultarla', () => {
    const html = renderToStaticMarkup(
      <Campo etiqueta="Contraseña" tipo="contrasena" ojo={{ mostrar: 'Mostrar contraseña', ocultar: 'Ocultar contraseña', aLaVista: true }} />,
    );
    expect(atributo(html, 'type')).toBe('text');
    expect(html).toContain('<button type="button" class="pz-campo__ojo" aria-label="Ocultar contraseña" aria-pressed="true">');
    // El dibujo también cambia: el ojo tachado.
    expect(html).toContain('d="M4 4l16 16"');
  });

  it('el ojo ocupa 44 px dentro de la caja y el texto no se mete debajo', () => {
    expect(regla('.pz-campo__ojo')).toMatchObject({
      position: 'absolute', 'inset-inline-end': '2px', top: '2px', width: 'var(--tap-min)', height: 'var(--tap-min)', border: '0',
      background: 'none', color: 'var(--text-muted)', cursor: 'pointer',
    });
    expect(regla('.pz-campo__caja--contrasena .pz-campo__control')).toEqual({ 'padding-inline-end': '48px' });
    expect(regla('.pz-campo__ojo:focus-visible')).toEqual({ outline: '2px solid var(--action)', 'outline-offset': '-2px' });
  });
});

describe('Campo · con «@» (inventario 10.9)', () => {
  it('la arroba va fija delante, dentro de la caja, y no se lee ni se escribe', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Tu usuario" tipo="arroba" />);
    expect(html).toContain('<div class="pz-campo__caja pz-campo__caja--arroba"><span class="pz-campo__prefijo pz-campo__prefijo--arroba" aria-hidden="true">@</span><input type="text" class="pz-campo__control"');
  });

  it('el teléfono no corrige ni pone mayúsculas en un usuario', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Tu usuario" tipo="arroba" />);
    expect(atributo(html, 'autoCapitalize')).toBe('none');
    expect(atributo(html, 'autoCorrect')).toBe('off');
    expect(atributo(html, 'autoComplete')).toBe('off');
    expect(atributo(html, 'spellcheck')).toBe('false');
    expect(atributo(renderToStaticMarkup(<Campo etiqueta="Nombre" />), 'autoCapitalize')).toBeUndefined();
  });

  it('la caja es la del 10.1 y el campo de adentro no dibuja la suya', () => {
    expect(regla('.pz-campo__caja--arroba')).toEqual({
      'box-sizing': 'border-box', height: '48px', padding: '0 14px', border: '1px solid var(--border-control)', 'border-radius': '12px', background: 'var(--surface)',
    });
    expect(regla('.pz-campo__caja--arroba .pz-campo__control')).toEqual({
      flex: '1 1 auto', height: 'auto', padding: '12px 0', border: '0', 'border-radius': '0', background: 'transparent',
    });
    expect(regla('.pz-campo__prefijo--arroba')).toEqual({ 'margin-right': '2px', font: '600 16px var(--font-body)', color: 'var(--gray-txt)' });
  });

  it('el foco, el error y el apagado se marcan en la caja entera', () => {
    expect(regla('.pz-campo__caja--arroba:has(.pz-campo__control:focus-visible)')).toEqual({
      'border-color': 'var(--link)', 'box-shadow': '0 0 0 3px rgba(10, 123, 128, 0.14)',
    });
    expect(regla('.pz-campo__caja--arroba .pz-campo__control:focus-visible')).toEqual({ 'box-shadow': 'none' });
    expect(regla('.pz-campo--error .pz-campo__caja--arroba')).toEqual({ 'border-width': '2px', 'border-color': 'var(--warning)' });
    expect(regla(".pz-campo__caja--arroba .pz-campo__control[aria-invalid='true']")).toEqual({ border: '0' });
    expect(regla('.pz-campo__caja--arroba:has(.pz-campo__control:disabled)')).toEqual({ opacity: '0.6' });
    expect(regla('.pz-campo__caja--arroba .pz-campo__control:disabled')).toEqual({ opacity: '1' });
  });
});

describe('Campo · buscador con borde (inventario 10.7)', () => {
  it('suma su clase a la del buscador y conserva la etiqueta oculta', () => {
    const html = renderToStaticMarkup(<Campo etiqueta="Buscar amigos" tipo="buscador" conBorde />);
    expect(html).toContain('<div class="pz-campo__caja pz-campo__caja--buscador pz-campo__caja--con-borde">');
    expect(html).toContain('class="pz-campo__etiqueta pz-campo__etiqueta--oculta"');
    expect(renderToStaticMarkup(<Campo etiqueta="Buscar amigos" tipo="buscador" />)).toContain('<div class="pz-campo__caja pz-campo__caja--buscador">');
  });

  it('50 px de alto, borde pálido de 1,5 px, esquina de 10 y la lupa a 12 px', () => {
    expect(regla('.pz-campo__caja--con-borde .pz-campo__control')).toEqual({
      'min-height': '50px', 'padding-inline': '40px 10px', border: '1.5px solid var(--border)', 'border-radius': 'var(--r-sm)',
    });
    expect(regla('.pz-campo__caja--con-borde .pz-campo__lupa')).toEqual({ 'inset-inline-start': '12px' });
    expect(regla('.pz-campo__caja--con-borde .pz-campo__control::placeholder')).toEqual({ 'font-size': 'var(--fs-sm)' });
  });

  it('con foco, borde turquesa doble, como los campos de Crear viaje', () => {
    expect(regla('.pz-campo__caja--con-borde .pz-campo__control:focus-visible')).toEqual({
      outline: 'none', 'border-color': 'var(--action-2)', 'box-shadow': '0 0 0 1px var(--action-2)',
    });
  });
});

describe('Campo · lo que anuncia la pieza no lo pisa quien la usa (e06:H8)', () => {
  const FORMAS = {
    Campo: (props: object) => <Campo etiqueta="Tu usuario" {...props} />,
    CampoSelector: (props: object) => <CampoSelector etiqueta="Moneda" opciones={[{ valor: 'MXN', etiqueta: 'Peso mexicano' }]} {...props} />,
    CampoArea: (props: object) => <CampoArea etiqueta="Nota" {...props} />,
  };

  for (const [nombre, forma] of Object.entries(FORMAS)) {
    it(`${nombre}: con error se anuncia inválido aunque se le pase lo contrario`, () => {
      const html = renderToStaticMarkup(forma({ error: 'Falta este dato.', 'aria-invalid': false }));
      expect(atributo(html, 'aria-invalid')).toBe('true');
    });

    it(`${nombre}: la ayuda y el error de la pieza se leen siempre, y lo que se le suma va después`, () => {
      const html = renderToStaticMarkup(forma({ id: 'dato', ayuda: 'Una ayuda.', error: 'Falta este dato.', 'aria-describedby': 'otra-nota' }));
      expect(atributo(html, 'aria-describedby')).toBe('dato-ayuda dato-error otra-nota');
      expect(html).toContain('<p class="pz-campo__ayuda" id="dato-ayuda">Una ayuda.</p>');
      expect(html).toContain('<p class="pz-campo__error" id="dato-error">Falta este dato.</p>');
    });

    it(`${nombre}: sin ayuda ni error conserva lo que se le pasa, y el nombre que se le da une la etiqueta con el campo`, () => {
      const html = renderToStaticMarkup(forma({ id: 'dato', 'aria-describedby': 'otra-nota', 'aria-invalid': true }));
      expect(atributo(html, 'aria-describedby')).toBe('otra-nota');
      expect(atributo(html, 'aria-invalid')).toBe('true');
      expect(atributo(html, 'for')).toBe('dato');
      expect(html.match(/ id="dato"/g)).toHaveLength(1);
    });
  }
});
