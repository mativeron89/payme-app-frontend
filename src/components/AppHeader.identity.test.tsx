import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AppHeader, AppHeaderBack, AppHeaderFlow, PayMeLogo } from './AppHeader';

const HEADER_SOURCE = readFileSync(new URL('./AppHeader.tsx', import.meta.url), 'utf8');
const GLOBAL_CSS = readFileSync(new URL('../styles/global.css', import.meta.url), 'utf8');
const SCREEN_SOURCES = import.meta.glob('/src/screens/*.tsx', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

const headerCalls = (source: string): string[] => (
  source.match(/<AppHeader(?:Back|Flow)?\b[\s\S]*?\/>/g) ?? []
);

describe('cabeceras autenticadas · identidad propia por nombre', () => {
  it('las tres variantes muestran nombre completo y jamás aceptan un fallback payme_id', () => {
    const name = 'Sofía Fernández';
    const html = [
      renderToStaticMarkup(<AppHeader userName={name} />),
      renderToStaticMarkup(<AppHeaderBack userName={name} onBack={() => undefined} />),
      renderToStaticMarkup(<AppHeaderFlow userName={name} onBack={() => undefined} />),
    ].join('\n');

    expect(html.match(/Sofía Fernández/g)).toHaveLength(3);
    expect(html.match(/class="hdr-symbol"/g)).toHaveLength(3);
    expect(html.match(/class="hdr-logo"/g)).toHaveLength(3);
    expect(html).not.toContain('payme_mx_');
    expect(HEADER_SOURCE).not.toMatch(/\bpaymeId\b/);
    expect(HEADER_SOURCE).not.toContain('hdr-id');
  });

  it('sin un nombre presentable deja el slot vacío y conserva el logo', () => {
    const html = [
      renderToStaticMarkup(<AppHeader />),
      renderToStaticMarkup(<AppHeaderBack onBack={() => undefined} />),
      renderToStaticMarkup(<AppHeaderFlow onBack={() => undefined} />),
    ].join('\n');

    expect(html.match(/class="hdr-mark"/g)).toHaveLength(3);
    expect(html).not.toContain('class="hdr-user"');
  });

  it('M04 · mantiene una sola caja óptica para marca y nombre', () => {
    expect(GLOBAL_CSS).toMatch(/\.hdr-user-group\s*\{[\s\S]*?align-items:\s*center;[\s\S]*?height:\s*34px;/);
  });

  /**
   * Decisión de Mati 2026-09-22 («Centrado verticalmente con el logo»: el centro
   * del nombre a la altura del centro del cuadrado azul y de «PayMe»). El
   * `translateY(-1px)` de M04 subía la tinta del nombre 1,5 px por encima del
   * cuadrado; sin desplazamientos el centrado de flex ya la deja a 0,5 px del
   * cuadrado y a 0,2 px de las mayúsculas de «PayMe» (medido con canvas; la
   * guarda en píxeles vive en `af-rediseno-12-censo-visual`). Cualquier
   * `transform`/`margin` vertical nuevo sobre `.hdr-user` vuelve a mover eso.
   */
  /**
   * Revisión de Mati del 22/09 en su iPhone («Sigue alto» → «Lo bajo un poco
   * más»): el descenso vive en UNA constante, `--hdr-user-nudge`, medida en
   * Chromium y WebKit (ver el comentario de `.hdr-user`). Ningún otro
   * desplazamiento vertical puede sumarse por fuera de esa constante.
   */
  it('el descenso del nombre es una sola constante medida en los dos motores', () => {
    // Iteración 3 (AF-HEADER-ITER3): 5.5px iguala las líneas base en WebKit.
    expect(GLOBAL_CSS).toMatch(/--hdr-user-nudge:\s*5\.5px;/);
    const regla = GLOBAL_CSS.match(/\.hdr-user\s*\{[^}]*\}/)?.[0] ?? '';
    expect(regla).toContain('align-self: center;');
    expect(regla).toContain('transform: translateY(var(--hdr-user-nudge));');
    expect(regla).not.toMatch(/margin-(top|bottom)\s*:/);
    expect(regla).not.toMatch(/(top|bottom)\s*:\s*-?\d/);
    // Una sola DEFINICIÓN (línea que empieza con la propiedad); las menciones
    // en comentarios no cuentan.
    expect((GLOBAL_CSS.match(/^\s*--hdr-user-nudge:/gm) ?? []).length).toBe(1);
  });

  // AF-29 (2026-09-19): 17 → 18 por `TusRestaurantesScreen` (2b), y AF-31:
  // 18 → 20 por `QueComesScreen` (2c) y `EvolucionScreen` (2f). Montan
  // `AppHeaderBack` con `userName`.
  // AF2 (2026-09-25): 20 → 21 por `NotificacionesScreen` (Configuración › Notificaciones).
  // D177 (2026-10-05): 21 → 20. El paso 1 de `CreateMesaFlow` dejó de montar
  // `AppHeaderFlow`: es la cámara a pantalla completa, sin cabecera.
  // D387: Join conserva dos cabeceras anónimas; el éxito intermedio y su
  // AppHeader compact se retiraron al abrir directamente los consumos.
  // D481 (2026-10-25): 20 → 21 por `PantallaDelTicketDeMesa` (3b), la pantalla
  // del ticket de una mesa en Mesas.
  it('los 23 montajes autenticados pasan userName y los dos pre-sesión siguen anónimos', () => {
    const authenticated = Object.entries(SCREEN_SOURCES)
      .filter(([path]) => !path.endsWith('/JoinMesaScreen.tsx'))
      .flatMap(([, source]) => headerCalls(source));
    const preSession = headerCalls(SCREEN_SOURCES['/src/screens/JoinMesaScreen.tsx']);

    expect(authenticated).toHaveLength(23);
    expect(authenticated.every((call) => /\buserName=/.test(call))).toBe(true);
    expect(authenticated.some((call) => /\bpaymeId=/.test(call))).toBe(false);
    expect(preSession).toHaveLength(2);
    expect(preSession.every((call) => !/\b(?:userName|paymeId)=/.test(call))).toBe(true);
  });
});

describe('D1045 · encabezado del Inicio', () => {
  it('saluda por el nombre, deja el toque en el saludo y oculta los adornos al lector', () => {
    const html = renderToStaticMarkup(<AppHeader saludo nombreDePila="Sofía" userName="Sofía Fernández" />);
    expect(html).toContain('Hola, Sofía');
    expect(html).toMatch(/<span[^>]*aria-hidden="true"[^>]*>👋<\/span>/);
    expect(html).toMatch(/class="hdr-inicio-marca" aria-hidden="true"><span class="hdr-mark"/);
    expect(html).toContain('class="hdr-symbol"');
    expect(html).not.toContain('class="hdr-logo"');
    expect(html).not.toContain('Fernández');
    expect(html).toMatch(/class="hdr-mark-toques hdr-mark-toques--saludo"[^>]*>\s*<span class="hdr-saludo"/);
  });

  it.each([
    ['simbolo', true, false],
    ['completo', true, true],
    ['palabra', false, true],
  ] as const)('compone la variante %s con las piezas de la marca', (variante, simbolo, palabra) => {
    const html = renderToStaticMarkup(<PayMeLogo variante={variante} />);
    expect(html.includes('class="hdr-symbol"')).toBe(simbolo);
    expect(html.includes('<span class="hdr-logo">Pay<span class="hdr-logo-me">Me</span>')).toBe(palabra);
  });

  it('🔴 sin nombre de pila: «Hola» con la manito, sin coma', () => {
    for (const nombre of [undefined, '', '   ']) {
      const html = renderToStaticMarkup(<AppHeader saludo nombreDePila={nombre} />);
      expect(html, String(nombre)).toMatch(/>Hola<\/span>/);
      expect(html).not.toContain('Hola,');
      expect(html).toContain('👋');
    }
  });

  it('🔴 sin `saludo` la cabecera sigue con el logo (las otras pantallas)', () => {
    const html = renderToStaticMarkup(<AppHeader nombreDePila="Sofía" userName="Sofía Fernández" />);
    expect(html).toContain('class="hdr-mark"');
    expect(html).not.toContain('Hola');
    expect(html).not.toContain('👋');
  });

  it('🔴 sólo el Inicio pide el saludo, y con el nombre de pila (`primerNombre`), nunca el completo', () => {
    const conSaludo = Object.entries(SCREEN_SOURCES)
      .filter(([, source]) => headerCalls(source).some((call) => /\bsaludo\b/.test(call)))
      .map(([path]) => path);
    expect(conSaludo).toEqual(['/src/screens/HomeScreen.tsx']);
    const llamada = headerCalls(SCREEN_SOURCES['/src/screens/HomeScreen.tsx']).find((call) => /\bsaludo\b/.test(call))!;
    expect(llamada).toMatch(/nombreDePila=\{primerNombre\(session\) \?\? undefined\}/);
  });
});
