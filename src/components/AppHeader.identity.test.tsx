import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { Icon } from './Icon';
import { AppHeader, AppHeaderBack, AppHeaderFlow } from './AppHeader';

const HEADER_SOURCE = readFileSync(new URL('./AppHeader.tsx', import.meta.url), 'utf8');
const SCREEN_SOURCES = import.meta.glob<string>([
  '/src/screens/**/*.{jsx,tsx}',
  '!**/*.{test,spec}.{jsx,tsx}',
  '!**/__tests__/**',
], { eager: true, query: '?raw', import: 'default' });
const NOMBRE_DE_SESION = 'primerNombre(session) ?? undefined';
const NOMBRES_PERMITIDOS = new Set([NOMBRE_DE_SESION, 'nombreDePila', 'p.nombreDePila']);

describe('D1166 · identidad y salida de las cabeceras', () => {
  it('saluda por el nombre propio y nunca muestra otra identidad', () => {
    for (const nombreDePila of ['Sofía', undefined, '', '   ']) {
      const html = renderToStaticMarkup(<AppHeader nombreDePila={nombreDePila} userName="Sofía Fernández" />);
      expect(html).toContain(nombreDePila?.trim() ? '>Hola, Sofía<' : '>Hola<');
      expect(html).not.toMatch(/Fernández|payme_id|hdr-symbol/);
      expect(html).toContain('class="hdr-saludo"');
      expect(html).toContain('class="hdr-logo"');
    }
  });

  it.each([AppHeaderBack, AppHeaderFlow])('la única flecha es la primera acción y no hay saludo', Header => {
    const html = renderToStaticMarkup(<Header nombreDePila="Sofía" onBack={() => undefined} />);
    expect(html).toMatch(/<button[^>]*class="hdr-back"[^>]*aria-label="Volver"/);
    expect(html).toContain(renderToStaticMarkup(<Icon name="chevron-left" size={20} />));
    expect(html.match(/<button[^>]+>/)?.[0]).toContain('class="hdr-back"');
    expect(html).not.toMatch(/hdr-saludo|Hola|Sofía|👋|hdr-symbol/);
    expect(html).toContain('class="hdr-logo"');
    expect(html).toContain('class="hdr-bell"');
    expect(html.match(/class="hdr-row /g)).toHaveLength(1);
    expect(html).not.toContain('Volver</button>');
    expect(html.includes('hdr-mark-toques')).toBe(Header === AppHeaderBack);
  });

  it('D1166 · tampoco saluda al volver con pestañas o en formato compacto', () => {
    for (const compact of [false, true]) {
      const html = renderToStaticMarkup(<AppHeaderBack compact={compact} nombreDePila="Sofía"
        tabs={<span>Viajes</span>} onBack={() => undefined} />);
      expect(html).toContain('Viajes');
      const flujo = renderToStaticMarkup(<AppHeaderFlow compact={compact} nombreDePila="Sofía" onBack={() => undefined} />);
      expect(flujo).not.toMatch(/hdr-saludo|Hola|Sofía|👋|hdr-mark-toques/);
      expect(html).not.toMatch(/hdr-saludo|Hola|Sofía|👋/);
    }
  });

  it('cada pantalla pasa sólo el nombre de pila, también a través de componentes intermedios', () => {
    const expresiones = new Set<string>();
    let sitios = 0;
    let cabeceras = 0;
    let cabecerasDeInicio = 0;
    for (const [ruta, contenido] of Object.entries(SCREEN_SOURCES)) {
      const archivo = ts.createSourceFile(ruta, contenido, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
      function visitar(nodo: ts.Node) {
        if (ts.isJsxOpeningElement(nodo) || ts.isJsxSelfClosingElement(nodo)) {
          const componente = nodo.tagName.getText(archivo);
          const atributos = nodo.attributes.properties.filter(ts.isJsxAttribute);
          const nombres = atributos.filter(atributo => atributo.name.getText(archivo) === 'nombreDePila');
          const ubicacion = (n: ts.Node) =>
            `${ruta}:${archivo.getLineAndCharacterOfPosition(n.getStart(archivo)).line + 1}`;
          if (['AppHeader', 'AppHeaderBack', 'AppHeaderFlow'].includes(componente)) {
            cabeceras++;
            expect(nombres, ubicacion(nodo)).toHaveLength(1);
          }
          const esInicio = ruta === '/src/screens/HomeScreen.tsx' && componente === 'AppHeader';
          if (esInicio) cabecerasDeInicio++;
          for (const atributo of nombres) {
            const valor = atributo.initializer;
            const expresion = (valor && ts.isJsxExpression(valor) ? valor.expression : valor)?.getText(archivo) ?? '';
            expect(NOMBRES_PERMITIDOS, ubicacion(atributo)).toContain(expresion);
            if (esInicio) {
              expect(atributo.getText(archivo), ubicacion(atributo)).toBe(`nombreDePila={${NOMBRE_DE_SESION}}`);
            }
            expresiones.add(expresion);
            sitios++;
          }
        }
        ts.forEachChild(nodo, visitar);
      }
      visitar(archivo);
    }
    expect(cabecerasDeInicio).toBeGreaterThan(0);
    expect(cabeceras).toBeGreaterThan(30);
    expect(sitios).toBeGreaterThan(40);
    expect(expresiones).toEqual(NOMBRES_PERMITIDOS);
    expect(HEADER_SOURCE).not.toMatch(/\bpaymeId\b/);
  });
});

describe('D1045 · encabezado del Inicio', () => {
  it('saluda por el nombre, deja el toque en el saludo y oculta los adornos al lector', () => {
    const html = renderToStaticMarkup(<AppHeader saludo nombreDePila="Sofía" userName="Sofía Fernández" />);
    expect(html).toContain('Hola, Sofía');
    expect(html).toMatch(/<span[^>]*aria-hidden="true"[^>]*>👋<\/span>/);
    expect(html).toContain('<span class="hdr-inicio-marca" aria-hidden="true">');
    expect(html).toContain('<span class="hdr-logo">Pay<span class="hdr-logo-me">Me</span></span>');
    expect(html).not.toContain('class="hdr-symbol"');
    expect(html).not.toContain('Fernández');
    expect(html).toMatch(/class="hdr-mark-toques hdr-mark-toques--saludo"[^>]*>\s*<span class="hdr-saludo"/);
  });

  it('🔴 sin nombre de pila: «Hola» con la manito, sin coma', () => {
    for (const nombre of [undefined, '', '   ']) {
      const html = renderToStaticMarkup(<AppHeader saludo nombreDePila={nombre} />);
      expect(html, String(nombre)).toMatch(/>Hola<\/span>/);
      expect(html).not.toContain('Hola,');
      expect(html).toContain('👋');
    }
  });

  it('conserva la marca compacta anónima en el ingreso sin sesión', () => {
    const html = renderToStaticMarkup(<AppHeader compact />);
    expect(html).toContain('class="hdr-symbol"');
    expect(html).not.toContain('Hola');
  });
});
