import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Icon } from './Icon';
import { AppHeader, AppHeaderBack, AppHeaderFlow } from './AppHeader';

const HEADER_SOURCE = readFileSync(new URL('./AppHeader.tsx', import.meta.url), 'utf8');
const SCREEN_SOURCES = import.meta.glob('/src/screens/**/*.tsx', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const headerCalls = (source: string) => source.match(/<AppHeader(?:Back|Flow)?\b[\s\S]*?(?=\/>)/g) ?? [];

describe('D1093/D1094 · identidad y salida de las cabeceras', () => {
  it.each([AppHeader, AppHeaderBack, AppHeaderFlow])('saluda por el nombre propio y nunca muestra otra identidad', Header => {
    for (const nombreDePila of ['Sofía', undefined, '', '   ']) {
      const html = renderToStaticMarkup(<Header nombreDePila={nombreDePila} userName="Sofía Fernández" onBack={() => undefined} />);
      expect(html).toContain(nombreDePila?.trim() ? '>Hola, Sofía<' : '>Hola<');
      expect(html).not.toMatch(/Fernández|payme_id|hdr-symbol/);
      expect(html).toContain('class="hdr-saludo"');
      expect(html).toContain('class="hdr-logo"');
    }
  });

  it.each([AppHeaderBack, AppHeaderFlow])('la única flecha es la primera acción y va en la fila del saludo', Header => {
    const html = renderToStaticMarkup(<Header nombreDePila="Sofía" onBack={() => undefined} />);
    expect(html).toMatch(/<button[^>]*class="hdr-back"[^>]*aria-label="Volver"/);
    expect(html).toContain(renderToStaticMarkup(<Icon name="chevron-left" size={20} />));
    expect(html.indexOf('<button')).toBeLessThan(html.indexOf('hdr-saludo'));
    expect(html.match(/class="hdr-row /g)).toHaveLength(1);
    expect(html).not.toContain('Volver</button>');
  });

  it('los montajes de pantalla pasan el nombre de pila, incluido el ingreso compacto', () => {
    const llamadas = Object.entries(SCREEN_SOURCES).filter(([path]) => !path.includes('.test.')).flatMap(([,src]) => headerCalls(src));
    expect(llamadas.length).toBeGreaterThan(30);
    for (const llamada of llamadas) {
      expect(llamada).toContain('nombreDePila=');
      expect(llamada).not.toMatch(/nombreDePila=\{(?:fullName|.*payme_id)/);
    }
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
