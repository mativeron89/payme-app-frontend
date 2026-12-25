import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const leer = (p: string) => readFileSync(p, 'utf8');
const texto = (p: string) => leer(join('catalogo', p));
const omitidos = new Set(['node_modules', 'storybook-static', 'storybook.lock']);
function archivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (/^\.env/i.test(e.name) || e.isSymbolicLink()) throw Error('Entrada no permitida');
    if (dir === 'catalogo' && omitidos.has(e.name)) return [];
    const ruta = join(dir, e.name);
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
    expect(readdirSync('catalogo/.storybook').sort()).toEqual(['main.ts', 'manager.js', 'preview.ts']);
    const vite = texto('vite.config.ts');
    expect(vite).not.toMatch(/loadEnv|\.\.\/|allowedHosts|insecure/);
    for (const fragmento of ['plugins: [react()]', 'publicDir: false', "envDir: '.vacio'", "dedupe: ['react', 'react-dom']"]) {
      expect(vite).toContain(fragmento);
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
it('C8 · sin datos personales ni llamadas a servicios', () => {
  for (const ruta of archivos('catalogo')) {
    if (/\.(png|webp)$/.test(ruta)) continue;
    const contenido = leer(ruta);
    for (const [nombre, patron] of Object.entries(formas)) expect(patron.test(contenido), ruta + ' · ' + nombre).toBe(false);
    if (/\.[cm]?[jt]sx?$/.test(ruta)) expect(contenido).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|Stripe|Google)\b|https?:\/\//i);
  }
});
it.each([
  ['correo', ['sonda', 'dominio.invalid'].join('@')], ['telefono', '0'.repeat(10)],
  ['curp', 'XXXX' + '0'.repeat(6) + 'HXXXXX00'], ['rfc', 'XXX' + '0'.repeat(6) + 'AAA'],
  ['clabe', '0'.repeat(18)], ['tarjeta', '0'.repeat(16)],
] as const)('C8 · detecta %s', (k, muestra) => expect(muestra).toMatch(formas[k]));
