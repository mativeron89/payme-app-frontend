import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const leer = (p: string) => readFileSync(p, 'utf8');
const texto = (p: string) => leer(join('catalogo', p));
const omitidos = new Set(['node_modules', 'storybook-static']);
function archivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (/^\.env/i.test(e.name) || e.isSymbolicLink()) throw Error('Entrada no permitida');
    if (dir === 'catalogo' && omitidos.has(e.name)) return [];
    const ruta = join(dir, e.name);
    if (ruta === join('catalogo', '.storybook', 'storybook.lock') && e.isFile()) return [];
    return e.isDirectory() ? archivos(ruta) : [ruta];
  });
}

// Configuración cerrada sin ejecutar el módulo ni instalar Storybook.
// Sólo literales. No se admiten spreads, getters ni claves duplicadas.
function literal(n: ts.Node): unknown {
  if (ts.isStringLiteral(n)) return n.text;
  if (n.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (n.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isArrayLiteralExpression(n)) return n.elements.map(literal);
  if (!ts.isObjectLiteralExpression(n)) throw Error('Se esperaba un literal');
  const obj: Record<string, unknown> = Object.create(null);
  for (const p of n.properties) {
    if (!ts.isPropertyAssignment(p) || !ts.isIdentifier(p.name) || p.name.text in obj) throw Error('Clave no admitida');
    obj[p.name.text] = literal(p.initializer);
  }
  return obj;
}
function modulo(fuente: string) {
  return ts.createSourceFile('entrada.tsx', fuente, ts.ScriptTarget.Latest, true).statements;
}
const main = texto('.storybook/main.ts');
function config(fuente: string) {
  const [unica, ...otras] = modulo(fuente);
  if (!unica || otras.length || !ts.isExportAssignment(unica) || unica.isExportEquals) throw Error('Configuración abierta');
  return literal(unica.expression);
}
const esperada = {
  stories: ['../historias/*.stories.tsx'], framework: '@storybook/react-vite',
  core: { disableTelemetry: true, disableWhatsNewNotifications: true, disableProjectJson: true },
  features: { sidebarOnboardingChecklist: false, menuOnboardingChecklist: false },
  typescript: { reactDocgen: false }, addons: [],
};
const comandos = {
  prebuild: 'node guardar.mjs', predev: 'node guardar.mjs',
  build: 'storybook build --disable-telemetry',
  dev: 'storybook dev --host 127.0.0.1 --port 6006 --exact-port --no-open --no-version-updates --disable-telemetry',
};
type Entrada = { version: string; integrity: string; resolved: string; hasInstallScript?: boolean };
const paquetes = (p: string): Record<string, Entrada> => JSON.parse(leer(p)).packages;
const raiz = paquetes('package-lock.json');
const versiones = Object.fromEntries(['react', 'react-dom', 'vite', 'typescript', '@vitejs/plugin-react']
  .map(k => [k, raiz['node_modules/' + k]!.version]));
const exactas = { ...versiones, storybook: '10.6.11', '@storybook/react-vite': '10.6.11' };
const pkg = JSON.parse(texto('package.json'));

describe('Catálogo local · instalación y arranque', () => {
  it('C2/C4 · sólo comandos y dependencias autorizados', () => {
    expect(pkg).toEqual({ name: 'catalogo', private: true, type: 'module', scripts: comandos, devDependencies: exactas });
    const lock = paquetes('catalogo/package-lock.json');
    expect(lock['']).toMatchObject({ devDependencies: exactas });
    for (const [k, v] of Object.entries(exactas)) expect(lock['node_modules/' + k]?.version).toBe(v);
    expect(lock['node_modules/storybook']?.integrity).toBe('sha512-GkZAMa43vaJsKzBp4KIKTzEQhPEPsj5W+R4OJRzcDyUQ6Vcrp/lgAQ6WEXWsfaliqP4/mHe4R0NDClZk4UbLEg==');
    expect(lock['node_modules/@storybook/react-vite']?.integrity).toBe('sha512-xfVgnslsUfxbEybtULCa0RkAME97oc91uXsOxj5OmveBAQ+pEHpI/nOX9oJL6aTreR1fcOtaY0LKG0fQ6y/A0Q==');
    for (const [p, entry] of Object.entries(lock)) {
      if (!p) continue;
      expect(entry.resolved).toMatch(/^https:\/\/registry\.npmjs\.org\//);
      expect(entry.integrity).toMatch(/^sha512-/);
      expect(p).not.toMatch(/chromatic|@storybook\/addon-/);
      if (entry.hasInstallScript) expect(p).toMatch(/node_modules\/(esbuild|fsevents)$/);
    }
  });

  it('C3/C5 · sin extensiones, avisos ni configuración de la app', () => {
    expect(config(main)).toEqual(esperada);
    const ficheros = readdirSync('catalogo/.storybook', { withFileTypes: true });
    expect(ficheros.every(e => e.isFile())).toBe(true);
    expect(ficheros.map(e => e.name).filter(n => n !== 'storybook.lock').sort())
      .toEqual(['main.ts', 'manager.js', 'preview.ts']);
  });

  it('C4 · Git ignora el lock generado junto a main.ts', () => {
    const ruta = 'catalogo/.storybook/storybook.lock';
    expect(execFileSync('git', ['check-ignore', '--', ruta], {
      encoding: 'utf8', env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
    }).trim()).toBe(ruta);
  });

  it('C5 · Vite sólo carga el guardián y la configuración aislada', () => {
    // Comparamos los dos árboles impresos sin comentarios, sin ejecutar plugins.
    const imprimir = (fuente: string) => ts.createPrinter({ removeComments: true }).printFile(
      ts.createSourceFile('vite.config.ts', fuente, ts.ScriptTarget.Latest, true),
    );
    expect(imprimir(texto('vite.config.ts'))).toBe(imprimir(`
      import './guardar.mjs';
      import react from '@vitejs/plugin-react';
      import { defineConfig } from 'vite';
      export default defineConfig({
        plugins: [react()],
        publicDir: false,
        envDir: '.vacio',
        resolve: { dedupe: ['react', 'react-dom'] },
      });
    `));
  });

  it('C5 · el guardián exige la carpeta propia y rechaza archivos de entorno', () => {
    const temporal = mkdtempSync(join(tmpdir(), 'catalogo-'));
    const dir = join(temporal, 'catalogo');
    const modulo = join(dir, 'guardar.mjs');
    const ejecutar = (cwd: string) => spawnSync(process.execPath, [modulo], { cwd, env: {}, encoding: 'utf8' });
    try {
      mkdirSync(dir);
      copyFileSync('catalogo/guardar.mjs', modulo);
      expect(ejecutar(dir).status).toBe(0);
      const ajena = ejecutar(temporal);
      expect(ajena.status).toBe(1);
      expect(ajena.stderr).toContain('desde la carpeta del catálogo');
      writeFileSync(join(dir, '.env'), 'SONDA=inventada');
      const contaminada = ejecutar(dir);
      expect(contaminada.status).toBe(1);
      expect(contaminada.stderr).toContain('no admite archivos de entorno');
    } finally {
      rmSync(temporal, { recursive: true, force: true });
    }
  });

  it.each(['disableTelemetry', 'disableWhatsNewNotifications', 'disableProjectJson',
    'sidebarOnboardingChecklist', 'menuOnboardingChecklist', 'reactDocgen', 'addons',
    'refs', 'enableCrashReports', 'allowedHosts', 'insecureAllowRoot'])('C3 · rechaza alteración de %s', clave => {
    const cambio = main.includes(clave + ':')
      ? main.replace(new RegExp(clave + ': (true|false|\\[\\])'), (_, valor) => clave + ': ' + (valor !== 'true'))
      : main.replace('{', '{ ' + clave + ': true,');
    expect(config(cambio)).not.toEqual(esperada);
  });
});

type Fila = { id: string; componente: string; fecha: string; literal: string; imagen: string };
function validarLista(historias: Map<string, string>, lista: Fila[]) {
  const ratificadas = new Set<string>();
  for (const [id, fuente] of historias) {
    const sentencias = modulo(fuente);
    const meta = sentencias.filter(ts.isExportAssignment);
    if (meta.length !== 1) throw Error('Falta título único');
    const { title } = literal(meta[0]!.expression) as { title: string };
    if (id === 'Portada') {
      if (title !== 'Catálogo') throw Error('Portada fuera de lugar');
      continue;
    }
    if (!/^(Ratificado|Por ratificar)\/.+/.test(title)) throw Error('Sección desconocida');
    const piezas = sentencias.filter(s => ts.isVariableStatement(s) && s.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword));
    const pieza = piezas[0];
    if (piezas.length !== 1 || !pieza || !ts.isVariableStatement(pieza)
      || pieza.declarationList.declarations.length !== 1
      || sentencias.some(s => ts.isExportDeclaration(s) || ts.isFunctionDeclaration(s))) {
      throw Error('Una pieza por archivo');
    }
    if (title.startsWith('Ratificado/')) ratificadas.add(id);
  }
  for (const fila of lista) {
    if (!ratificadas.delete(fila.id) || !/^[A-Z]\w+$/.test(fila.componente)
      || !historias.get(fila.id)?.includes('import { ' + fila.componente + ' } from \'../../src/')
      || !/^\d{4}-\d\d-\d\d$/.test(fila.fecha) || !fila.literal.trim()
      || !/^imagenes\/[\w-]+\.(png|webp)$/.test(fila.imagen) || !readdirSync('catalogo/imagenes').includes(fila.imagen.slice(9))) {
      throw Error('Ratificación incompleta o sin historia');
    }
  }
  if (ratificadas.size) throw Error('Falta ratificación');
}
const historias = new Map(readdirSync('catalogo/historias').map(nombre => {
  if (!/^\w+\.stories\.tsx$/.test(nombre)) throw Error('Historia fuera del índice');
  return [nombre.split('.')[0]!, texto('historias/' + nombre)];
}));
it('cada pieza ratificada tiene evidencia y cada evidencia tiene pieza', () => {
  validarLista(historias, JSON.parse(texto('ratificadas.json')));
  expect(historias.get('FilaDeTitulo')).toContain("import { FilaDeTitulo } from '../../src/components/TarjetaDeTitulo'");
  expect(historias.get('Portada')).toBeTruthy();
  const sinFila = new Map([['Sonda', "export default {title: 'Ratificado/Sonda'}; export const Pieza = () => null;"]]);
  expect(() => validarLista(sinFila, [])).toThrow('Falta ratificación');
  expect(() => validarLista(new Map(), [{ id: 'Sonda' } as Fila])).toThrow('sin historia');
});

const dependencia = /(?:^|[/'"\x60])(?:catalogo|@?storybook)(?:[/'"\x60)?#]|$)/im;
it('C7 · la app y la landing no importan el catálogo', () => {
  for (const ruta of [...archivos('src'), ...archivos('landing')]) {
    if (/\.(?:[cm]?[jt]sx?|css|html)$/.test(ruta)) expect(dependencia.test(leer(ruta)), ruta).toBe(false);
  }
  for (const s of ["import '../catalogo/a'", "import('storybook')", "export * from '@storybook/react'"]) expect(s).toMatch(dependencia);
});

const formas = {
  correo: /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i,
  telefono: /(?:^|\D)(?:\+?52[ .-]?)?\(?\d{2,3}\)?[ .-]?\d{3,4}[ .-]?\d{4}(?!\d)/,
  curp: /\b[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d\b/i,
  rfc: /\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/i,
  clabe: /\b\d{18}\b/,
  tarjeta: /\b(?:\d[ -]?){12,18}\d\b/,
};
// npm puede incluir el contacto del proveedor en la nota de deprecación.
// Sólo se excluye esa cadena en la entrada de una dependencia del lock.
function textoParaBarrido(ruta: string, contenido: string) {
  if (ruta !== join('catalogo', 'package-lock.json')) return contenido;
  const lock = JSON.parse(contenido);
  for (const [nombre, entrada] of Object.entries<Record<string, unknown>>(lock.packages)) {
    if (nombre.startsWith('node_modules/') && typeof entrada.deprecated === 'string') delete entrada.deprecated;
  }
  return JSON.stringify(lock);
}
it('C8 · sólo se omite la nota de deprecación de una dependencia del lock', () => {
  const correo = ['sonda', 'dominio.invalid'].join('@');
  const muestra = (campo: string) => JSON.stringify({ packages: { 'node_modules/prueba': { [campo]: correo } } });
  const ruta = join('catalogo', 'package-lock.json');
  expect(textoParaBarrido(ruta, muestra('deprecated'))).not.toMatch(formas.correo);
  expect(textoParaBarrido(ruta, muestra('description'))).toMatch(formas.correo);
  expect(textoParaBarrido('catalogo/package.json', muestra('deprecated'))).toMatch(formas.correo);
});
it('C8 · sin datos personales ni llamadas a servicios', () => {
  for (const ruta of archivos('catalogo')) {
    if (/\.(png|webp)$/.test(ruta)) continue;
    const contenido = textoParaBarrido(ruta, leer(ruta));
    for (const [nombre, patron] of Object.entries(formas)) expect(patron.test(contenido), ruta + ' · ' + nombre).toBe(false);
    if (/\.[cm]?[jt]sx?$/.test(ruta)) expect(contenido).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|Stripe|Google)\b|https?:\/\//i);
  }
});
it.each([
  ['correo', ['sonda', 'dominio.invalid'].join('@')], ['telefono', '0'.repeat(10)],
  ['curp', 'XXXX' + '0'.repeat(6) + 'HXXXXX00'], ['rfc', 'XXX' + '0'.repeat(6) + 'AAA'],
  ['clabe', '0'.repeat(18)], ['tarjeta', '0'.repeat(16)],
] as const)('C8 · detecta %s', (k, muestra) => expect(muestra).toMatch(formas[k]));

// C433 · lo que Mati ya eligió entra al catálogo como pieza real de la app, y
// lo que hay hoy se muestra con el CSS de la app. Nada de esto ratifica: la
// sección «Ratificado» sigue dependiendo de `ratificadas.json`.
const BOTONES = ['ElegidoBotonDePeligro', 'ElegidoBotonPrincipal', 'ElegidoBotonSecundario'];
const ENCABEZADOS = ['ElegidoEncabezadoConFlecha', 'ElegidoEncabezadoConSaludo'];
const DE_HOY = [
  'Hoy01BotonPrincipal', 'Hoy02BotonSecundario', 'Hoy03BotonDeTexto', 'Hoy04BorrarCerrarSalir', 'Hoy05Encabezado',
  'Hoy06BurbujaDeTitulo', 'Hoy07Tarjeta', 'Hoy08Pestanas', 'Hoy09FilaDeLista', 'Hoy10Campo', 'Hoy11CasillaEInterruptor',
  'Hoy12Etiqueta', 'Hoy13ErrorYAviso', 'Hoy14VacioYCarga', 'Hoy15HojaDesdeAbajo', 'Hoy16BarraDeAbajo', 'Hoy17Importe',
  'Hoy18Icono', 'Hoy19Color', 'Hoy20Letra', 'Hoy21EspaciosYEsquinas',
];
const titulo = (fuente: string) =>
  (literal(modulo(fuente).filter(ts.isExportAssignment)[0]!.expression) as { title: string }).title;
const dePiezas = join('src', 'piezas', ' ').trimEnd();
const usaPiezas = /['"\x60][^'"\x60\n]*\bpiezas\/[^'"\x60\n]*['"\x60]/;

describe('C433 · piezas elegidas y cómo está hoy', () => {
  it('el catálogo tiene estas 27 piezas y la portada, ni una más', () => {
    expect([...historias.keys()].sort()).toEqual([...BOTONES, ...ENCABEZADOS, 'FilaDeTitulo', ...DE_HOY, 'Portada']);
    expect(historias.size).toBe(28);
  });

  it('los botones elegidos salen de src/piezas y los encabezados de src/components/AppHeader', () => {
    const elegidas = [...historias.keys()].filter(id => id.startsWith('Elegido')).sort();
    expect(elegidas).toEqual([...BOTONES, ...ENCABEZADOS]);
    for (const id of BOTONES) {
      expect(historias.get(id), id).toContain("import { Boton } from '../../src/piezas/Boton';");
    }
    // Los encabezados ya existen en la app, en src/components/AppHeader: se
    // montan los reales, no una copia ni una pieza nueva.
    for (const id of ENCABEZADOS) {
      expect(historias.get(id), id).toMatch(/^import \{ [\w, ]+ \} from '\.\.\/\.\.\/src\/components\/AppHeader';$/m);
    }
    for (const id of elegidas) {
      expect(titulo(historias.get(id)!), id).toMatch(/^Por ratificar\/1 · Elegido por Mati\/.+/);
    }
  });

  it('«Como está hoy»: el número del título es el del archivo y la pieza se llama Hoy', () => {
    for (const [id, fuente] of historias) {
      if (!id.startsWith('Hoy')) continue;
      const numero = /^Hoy(\d\d)[A-Z]\w+$/.exec(id)?.[1];
      expect(numero, id).toBeTruthy();
      expect(titulo(fuente), id).toMatch(new RegExp('^Por ratificar/2 · Como está hoy/' + numero + ' · .+'));
      expect(fuente, id).toMatch(/^export const Hoy = /m);
    }
  });

  it('las piezas nuevas existen y ninguna pantalla las usa todavía', () => {
    const fuentes = [...archivos('src'), ...archivos('landing')].filter(r => /\.(?:[cm]?[jt]sx?|css|html)$/.test(r));
    const propias = fuentes.filter(r => r.startsWith(dePiezas));
    expect(propias).toContain(join('src', 'piezas', 'Boton.tsx'));
    expect(propias).toContain(join('src', 'piezas', 'boton.css'));
    expect(fuentes.length - propias.length).toBeGreaterThan(100);
    for (const ruta of fuentes) {
      if (!propias.includes(ruta)) expect(usaPiezas.test(leer(ruta)), ruta).toBe(false);
    }
    for (const s of ["import { Boton } from '../piezas/Boton'", 'import("./piezas/Boton")', "@import '../piezas/boton.css';"]) {
      expect(s).toMatch(usaPiezas);
    }
    expect("const piezas = ['a', 'b'];").not.toMatch(usaPiezas);
  });

  it('el catálogo carga todas las hojas de la app, con la global primero', () => {
    const preview = texto('.storybook/preview.ts');
    const importes = [...preview.matchAll(/^import '([^']+)';$/gm)].map(m => m[1]);
    expect(importes).toEqual([
      '../../src/styles/global.css', '../../src/styles/ux-ui-hojas.css', '../apoyo/hojasDeLaApp', '../apoyo/catalogo.css',
    ]);
    // Una sola regla para las demás: una hoja nueva de la app entra sola. Va en
    // su módulo porque, en el mismo archivo, Vite la adelanta a la hoja global.
    expect(preview).not.toContain('import.meta.glob');
    expect(texto('apoyo/hojasDeLaApp.ts')).toContain("import.meta.glob('../../src/**/*.css', { eager: true });");
    // Lo único propio del catálogo: la página se desplaza entera, la app no.
    expect(texto('apoyo/catalogo.css').replace(/\/\*[\s\S]*?\*\//g, '').trim()).toBe('body {\n  height: auto;\n  min-height: 100%;\n}');
    expect(archivos('src').filter(r => r.endsWith('.css')).length).toBeGreaterThan(20);
  });

  it('la portada nombra las tres secciones y cuenta las piezas de cada una', () => {
    const portada = historias.get('Portada')!;
    for (const seccion of ['Ratificado', 'Elegido por Mati', 'Como está hoy']) expect(portada).toContain(seccion);
    expect(portada).toContain("import.meta.glob(['./*.stories.tsx', '!./Portada.stories.tsx'])");
    expect(portada).toMatch(/cuenta\('Elegido'\)/);
    expect(portada).toMatch(/cuenta\('Hoy'\)/);
    // La portada habla como la app: de tú, y «aquí».
    const aca = /(?<!\p{L})ac[áa](?!\p{L})/iu;
    expect(portada).not.toMatch(aca);
    expect('Mati lo vio acá y aprobó.').toMatch(aca);
    expect('Saca la foto y destaca.').not.toMatch(aca);
  });
});
