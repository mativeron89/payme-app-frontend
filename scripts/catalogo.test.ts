import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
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
// e06:H5 · con barra ('../piezas/Boton') o sin ella ('../piezas', por un índice).
const usaPiezas = /['"\x60](?:[^'"\x60\n]*\bpiezas\/[^'"\x60\n]*|[^'"\x60\n]*\/piezas)['"\x60]/;

// e06:H1 · qué lee cada archivo del catálogo, por árbol sintáctico: un
// comentario o una cadena no cuentan, y lo que se agrega al lado de un import
// aprobado tampoco pasa.
function lecturas(ruta: string, fuente: string) {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true);
  const imports: string[] = [];
  const globs: string[] = [];
  const otras: string[] = [];
  const ver = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) {
      imports.push(ts.isStringLiteral(n.moduleSpecifier) ? n.moduleSpecifier.text : n.moduleSpecifier.getText(sf));
    } else if (ts.isImportEqualsDeclaration(n)) {
      otras.push(n.getText(sf));
    } else if (ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword || n.expression.getText(sf) === 'require')) {
      otras.push(n.getText(sf));
    } else if (ts.isMetaProperty(n)) {
      const acceso = n.parent;
      const llamada = acceso.parent;
      if (ts.isPropertyAccessExpression(acceso) && acceso.name.text === 'glob' && ts.isCallExpression(llamada) && llamada.expression === acceso) {
        globs.push(llamada.arguments.map(a => a.getText(sf)).join(', '));
      } else {
        otras.push(acceso.getText(sf));
      }
    }
    ts.forEachChild(n, ver);
  };
  ver(sf);
  return { imports, globs, otras };
}
// Lista cerrada. Los archivos de configuración, con sus imports exactos; las
// historias y el apoyo, sólo React, el apoyo y los componentes o piezas de la
// app. Nada de pantallas, de la capa de red, de la landing ni de un paquete.
const IMPORTS_EXACTOS: Record<string, string[]> = {
  'guardar.mjs': ['node:fs', 'node:path', 'node:url'],
  'vite.config.ts': ['./guardar.mjs', '@vitejs/plugin-react', 'vite'],
  '.storybook/main.ts': [],
  '.storybook/manager.js': ['storybook/manager-api'],
  '.storybook/preview.ts': [
    '../../src/styles/global.css', '../../src/styles/ux-ui-hojas.css', '../apoyo/hojasDeLaApp', '../apoyo/catalogo.css',
  ],
  'apoyo/hojasDeLaApp.ts': [],
  'historias/Portada.stories.tsx': ['../ratificadas.json'],
};
const GLOBS_EXACTOS: Record<string, string[]> = {
  'apoyo/hojasDeLaApp.ts': ["'../../src/**/*.css', { eager: true }"],
  'historias/Portada.stories.tsx': ["['./*.stories.tsx', '!./Portada.stories.tsx']"],
};
const DE_LA_APP = '\\.\\./\\.\\./src/(?:components|piezas)/\\w+';
const IMPORTS_ADMITIDOS: [RegExp, RegExp][] = [
  [/^historias\/\w+\.stories\.tsx$/, new RegExp('^(?:react|\\.\\./apoyo/\\w+|' + DE_LA_APP + ')$')],
  [/^apoyo\/\w+\.tsx$/, new RegExp('^(?:react|\\./\\w+|' + DE_LA_APP + ')$')],
];
function revisarLecturas(archivo: string, fuente: string) {
  const { imports, globs, otras } = lecturas(archivo, fuente);
  const exactos = IMPORTS_EXACTOS[archivo];
  const admitidos = IMPORTS_ADMITIDOS.find(([cuales]) => cuales.test(archivo))?.[1];
  if (exactos) {
    if (imports.join('\n') !== exactos.join('\n')) throw Error('Imports distintos de los aprobados: ' + archivo);
  } else if (!admitidos) {
    throw Error('Archivo sin regla de imports: ' + archivo);
  } else {
    for (const i of imports) if (!admitidos.test(i)) throw Error('Import fuera de la lista: ' + archivo + ' · ' + i);
  }
  if (globs.join('\n') !== (GLOBS_EXACTOS[archivo] ?? []).join('\n')) throw Error('Glob no aprobado: ' + archivo);
  if (otras.join('\n') !== (archivo === 'guardar.mjs' ? 'import.meta.url' : '')) throw Error('Lectura no admitida: ' + archivo);
  if (archivo !== 'guardar.mjs' && /\.env/i.test(fuente)) throw Error('Nombra un archivo de entorno: ' + archivo);
}
const fuentesDelCatalogo = () => archivos('catalogo')
  .filter(r => /\.[cm]?[jt]sx?$/.test(r))
  .map(r => relative('catalogo', r).split('\\').join('/'));

// e06:H1 · no alcanza con importar la pieza: la historia tiene que dibujarla.
function revisarBotonElegido(fuente: string, variante: string) {
  const sf = ts.createSourceFile('historia.tsx', fuente, ts.ScriptTarget.Latest, true);
  let propios = 0;
  const ver = (n: ts.Node): void => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const etiqueta = n.tagName.getText(sf);
      const atributos = n.attributes.properties.map(a => a.getText(sf));
      if (/^[a-z]/.test(etiqueta) && (etiqueta !== 'div' || atributos.some(a => !a.startsWith('style=')))) {
        throw Error('Marcado propio en una pieza elegida: ' + etiqueta);
      }
      if (etiqueta === 'Boton') {
        if (atributos.length !== 1 || !/^variante="(?:principal|secundario|peligro)"$/.test(atributos[0]!)) throw Error('Botón con otros atributos');
        if (atributos[0] === 'variante="' + variante + '"') propios++;
      }
    }
    if ((ts.isVariableDeclaration(n) || ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n) || ts.isParameter(n))
      && n.name?.getText(sf) === 'Boton') throw Error('Boton redefinido');
    ts.forEachChild(n, ver);
  };
  ver(sf);
  if (!propios) throw Error('La pieza elegida no dibuja su botón');
}

// e06:H2 · lo que una historia arrastra al compilado: el grafo de imports en
// ejecución (sin los `import type`), desde el catálogo hacia `src/`.
function alcanza(entradas: string[]): Set<string> {
  const vistos = new Set<string>();
  const cola = [...entradas];
  while (cola.length) {
    const ruta = cola.pop()!;
    if (vistos.has(ruta)) continue;
    vistos.add(ruta);
    if (!/\.[cm]?[jt]sx?$/.test(ruta)) continue;
    const fuente = leer(ruta);
    const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true);
    const pedidos: string[] = [];
    const ver = (n: ts.Node): void => {
      if (ts.isImportDeclaration(n)) {
        const c = n.importClause;
        const nombrados = c?.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : undefined;
        const soloTipos = c && (c.isTypeOnly || (!c.name && nombrados && nombrados.length > 0 && nombrados.every(e => e.isTypeOnly)));
        if (!soloTipos) pedidos.push((n.moduleSpecifier as ts.StringLiteral).text);
      } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && !n.isTypeOnly) {
        pedidos.push((n.moduleSpecifier as ts.StringLiteral).text);
      } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
        pedidos.push(n.arguments[0].text);
      }
      ts.forEachChild(n, ver);
    };
    ver(sf);
    for (const pedido of pedidos) {
      if (!pedido.startsWith('.')) continue;
      const base = join(dirname(ruta), pedido.split('?')[0]!);
      const destino = [base, base + '.ts', base + '.tsx', join(base, 'index.ts'), join(base, 'index.tsx')]
        .find(c => { try { return readFileSync(c) && true; } catch { return false; } });
      if (!destino) throw Error('Import sin resolver: ' + ruta + ' · ' + pedido);
      cola.push(destino);
    }
  }
  return new Set([...vistos].map(r => r.split('\\').join('/')));
}
const capaDeRed = /^src\/(?:auth\/|api\/(?:index|http)\.ts$|api\/mock\/|main\.tsx$)/;
const llamaAfuera = /\/api\/config|js\.stripe\.com/;

// E14:S1 · lo lee una persona de afuera: español de la app y sin la voz de quien lo armó.
const aca = /(?<!\p{L})ac[áa](?!\p{L})/iu;
const primeraPersona = /(?<!\p{L})(?:ubiqué|encontré|medí|armé|busqué|revisé|conté|probé|comparé)(?!\p{L})/iu;
const ultimo = (t: string) => t.split('/').pop()!;

describe('C433 · piezas elegidas y cómo está hoy', () => {
  it('el catálogo tiene estas 27 piezas y la portada, ni una más', () => {
    expect([...historias.keys()].sort()).toEqual([...BOTONES, ...ENCABEZADOS, 'FilaDeTitulo', ...DE_HOY, 'Portada']);
    expect(historias.size).toBe(28);
  });

  it('los botones elegidos salen de src/piezas y los encabezados de src/components/AppHeader', () => {
    const elegidas = [...historias.keys()].filter(id => id.startsWith('Elegido')).sort();
    expect(elegidas).toEqual([...BOTONES, ...ENCABEZADOS]);
    const variantes = { ElegidoBotonDePeligro: 'peligro', ElegidoBotonPrincipal: 'principal', ElegidoBotonSecundario: 'secundario' };
    for (const [id, variante] of Object.entries(variantes)) {
      const fuente = historias.get(id)!;
      expect(lecturas(id + '.tsx', fuente).imports, id)
        .toEqual(['../../src/piezas/Boton', '../apoyo/EstadosDeBoton', '../apoyo/Muestra']);
      expect(fuente, id).toContain("import { Boton } from '../../src/piezas/Boton';");
      expect(() => revisarBotonElegido(fuente, variante), id).not.toThrow();
      expect(fuente, id).toContain('<EstadosDeBoton variante="' + variante + '" ');
    }
    expect(Object.keys(variantes)).toEqual(BOTONES);
    // Los estados sin decidir también salen de la pieza, sin estilos propios.
    const estados = texto('apoyo/EstadosDeBoton.tsx');
    const botones = [...estados.matchAll(/<Boton ([^>]*)>/g)].map(m => m[1]!.replace(/"[^"]*"/g, '""'));
    expect(botones).toEqual([
      'variante={variante} data-muestra=""', 'variante={variante} data-muestra=""',
      'variante={variante} disabled', 'variante={variante} ocupado', 'variante={variante}',
    ]);
    // Sondas: importar la pieza y dibujar otra cosa no pasa.
    const principal = historias.get('ElegidoBotonPrincipal')!;
    expect(() => revisarBotonElegido(principal.replaceAll('<Boton variante="principal">', '<button className="btn btn-navy">')
      .replaceAll('</Boton>', '</button>'), 'principal')).toThrow('Marcado propio');
    expect(() => revisarBotonElegido(principal.replaceAll('variante="principal"', 'variante="secundario"'), 'principal'))
      .toThrow('no dibuja su botón');
    expect(() => revisarBotonElegido(principal.replace('variante="principal">', 'variante="principal" style={{ background: \'navy\' }}>'), 'principal'))
      .toThrow('otros atributos');
    expect(() => revisarBotonElegido(principal.replace('export const', 'const Boton = () => null;\nexport const'), 'principal'))
      .toThrow('Boton redefinido');
    expect(() => revisarBotonElegido(principal.replace('<Boton variante="principal">Finalizar</Boton>', '<div className="btn btn-navy">Finalizar</div>'), 'principal'))
      .toThrow('Marcado propio');
    // Los encabezados ya existen en la app, en src/components/AppHeader: se
    // montan los reales, no una copia ni una pieza nueva.
    for (const id of ENCABEZADOS) {
      expect(historias.get(id), id).toMatch(/^import \{ [\w, ]+ \} from '\.\.\/\.\.\/src\/components\/AppHeader';$/m);
      expect(historias.get(id), id).toMatch(id.endsWith('Saludo') ? /<AppHeader\s/ : /<AppHeaderBack\s/);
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
    for (const s of ["import { Boton } from '../piezas/Boton'", 'import("./piezas/Boton")', "@import '../piezas/boton.css';",
      "import { Boton } from '../piezas'", 'import("./piezas")', "export * from '../../piezas';"]) {
      expect(s).toMatch(usaPiezas);
    }
    for (const s of ["const piezas = ['a', 'b'];", "t('Faltan piezas')", "t('{0} piezas')"]) expect(s).not.toMatch(usaPiezas);
  });

  it('el catálogo carga todas las hojas de la app, con la global primero', () => {
    const preview = texto('.storybook/preview.ts');
    const sentencias = modulo(preview);
    expect(sentencias.slice(0, 4).map(s => s.getText())).toEqual([
      "import '../../src/styles/global.css';", "import '../../src/styles/ux-ui-hojas.css';",
      "import '../apoyo/hojasDeLaApp';", "import '../apoyo/catalogo.css';",
    ]);
    // e06:H3 · algunos componentes reales leen la versión al cargarse: sin esta
    // línea, cinco historias no abren.
    expect(sentencias[4]?.getText()).toBe("(globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ = 'catálogo';");
    expect(sentencias.length).toBe(6);
    expect(ts.isExportAssignment(sentencias[5]!)).toBe(true);
    // Una sola regla para las demás: una hoja nueva de la app entra sola. Va en
    // su módulo porque, en el mismo archivo, Vite la adelanta a la hoja global.
    expect(preview).not.toContain('import.meta.glob');
    expect(texto('apoyo/hojasDeLaApp.ts')).toContain("import.meta.glob('../../src/**/*.css', { eager: true });");
    // Lo único propio del catálogo: la página se desplaza entera, la app no.
    expect(texto('apoyo/catalogo.css').replace(/\/\*[\s\S]*?\*\//g, '').trim()).toBe('body {\n  height: auto;\n  min-height: 100%;\n}');
    expect(archivos('src').filter(r => r.endsWith('.css')).length).toBeGreaterThan(20);
    expect(archivos('catalogo').filter(r => r.endsWith('.css'))).toEqual([join('catalogo', 'apoyo', 'catalogo.css')]);
  });

  it('e06:H1 · cada archivo del catálogo importa sólo de su lista cerrada', () => {
    const fuentes = fuentesDelCatalogo();
    expect(fuentes.length).toBeGreaterThan(30);
    for (const archivo of fuentes) expect(() => revisarLecturas(archivo, texto(archivo)), archivo).not.toThrow();
    // Los dos únicos `import.meta.glob` del catálogo, con sus patrones exactos.
    expect(fuentes.filter(a => lecturas(a, texto(a)).globs.length)).toEqual(Object.keys(GLOBS_EXACTOS));
    // Sondas: lo que no puede entrar, puesto al lado de lo aprobado.
    const historia = "import { Icon } from '../../src/components/Icon';\nexport default { title: 'Por ratificar/Sonda' };\n";
    const rechaza = (archivo: string, fuente: string, motivo: string) =>
      expect(() => revisarLecturas(archivo, fuente), fuente).toThrow(motivo);
    expect(() => revisarLecturas('historias/Sonda.stories.tsx', historia)).not.toThrow();
    for (const de of ['../../landing/landing.css', '../../e2e/soporte', 'vite', '../../src/api', '../../src/api/viajes',
      '../../src/screens/viajes/InsigniaDelViaje', '../../src/auth/AuthContext', '../../src/main', '../../src/components/../api',
      '../../src/components/Icon?raw', '../../package.json', '../ratificadas.json', 'node:fs']) {
      rechaza('historias/Sonda.stories.tsx', "import x from '" + de + "';\n" + historia, 'Import fuera de la lista');
      rechaza('historias/Sonda.stories.tsx', historia + "export * from '" + de + "';\n", 'Import fuera de la lista');
      rechaza('apoyo/Sonda.tsx', "import type { X } from '" + de + "';\n", 'Import fuera de la lista');
    }
    const entorno = ['..', '..', '.e' + 'nv*'].join('/');
    rechaza('historias/Sonda.stories.tsx', historia + "import.meta.glob('" + entorno + "', { query: '?raw' });\n", 'Glob no aprobado');
    rechaza('historias/Sonda.stories.tsx', historia + "import.meta.glob('../../**/*');\n", 'Glob no aprobado');
    const hojas = texto('apoyo/hojasDeLaApp.ts');
    rechaza('apoyo/hojasDeLaApp.ts', hojas + "import.meta.glob('" + entorno + "', { query: '?raw', eager: true });\n", 'Glob no aprobado');
    rechaza('apoyo/hojasDeLaApp.ts', hojas.replace("'../../src/**/*.css'", "'../../**/*'"), 'Glob no aprobado');
    rechaza('historias/Sonda.stories.tsx', historia + "const leer = import.meta;\n", 'Lectura no admitida');
    rechaza('historias/Sonda.stories.tsx', historia + "const m = import.meta.env;\n", 'Lectura no admitida');
    rechaza('historias/Sonda.stories.tsx', historia + "const p = import('../../src/api');\n", 'Lectura no admitida');
    rechaza('historias/Sonda.stories.tsx', historia + "const r = require('node:fs');\n", 'Lectura no admitida');
    rechaza('historias/Sonda.stories.tsx', historia + "const u = new URL('./x', import.meta.url);\n", 'Lectura no admitida');
    rechaza('historias/Sonda.stories.tsx', historia + "const ruta = '" + entorno.slice(0, -1) + "';\n", 'archivo de entorno');
    rechaza('.storybook/preview.ts', texto('.storybook/preview.ts') + "import 'vite';\n", 'Imports distintos');
    rechaza('apoyo/Sonda.ts', 'export {};\n', 'Archivo sin regla');
    rechaza('Sonda.ts', 'export {};\n', 'Archivo sin regla');
    // Un comentario o una cadena con forma de import no engañan a la guarda.
    expect(() => revisarLecturas('historias/Sonda.stories.tsx', historia + "// import x from 'vite';\nconst s = \"import y from 'vite'\";\n")).not.toThrow();
  });

  it('e06:H2 · ninguna historia arrastra la red, la sesión ni el arranque de la app', () => {
    const entradas = fuentesDelCatalogo().filter(a => /^(?:historias|apoyo|\.storybook)\//.test(a)).map(a => join('catalogo', a));
    const deLaApp = [...alcanza(entradas)].filter(r => r.startsWith('src/'));
    expect(deLaApp.length).toBeGreaterThan(20);
    expect(deLaApp.filter(r => capaDeRed.test(r))).toEqual([]);
    expect(deLaApp.filter(r => /\.tsx?$/.test(r) && llamaAfuera.test(leer(r)))).toEqual([]);
    // Control: la pantalla que tres historias importaban sí la arrastra, y la guarda la ve.
    const pantalla = [...alcanza([join('src', 'screens', 'viajes', 'InsigniaDelViaje.tsx')])];
    expect(pantalla.filter(r => capaDeRed.test(r))).toEqual(expect.arrayContaining(['src/api/http.ts', 'src/api/index.ts', 'src/auth/AuthContext.tsx']));
    expect(pantalla.some(r => /\.tsx?$/.test(r) && llamaAfuera.test(leer(r)))).toBe(true);
  });

  it('E14:S1 · los textos del catálogo hablan como la app y sin primera persona', () => {
    const lee = fuentesDelCatalogo().filter(a => /^(?:historias|apoyo|\.storybook)\//.test(a));
    expect(lee.length).toBeGreaterThan(30);
    for (const archivo of lee) {
      expect(texto(archivo), archivo).not.toMatch(aca);
      expect(texto(archivo), archivo).not.toMatch(primeraPersona);
      // E14:T1 · un solo rótulo para lo que no tiene decisión.
      expect(texto(archivo), archivo).not.toMatch(/ninguna encontrada/i);
    }
    for (const s of ['Mati lo vio acá y aprobó.', 'Acá va el QR.', 'no se usa aca']) expect(s).toMatch(aca);
    for (const s of ['Saca la foto y destaca.', 'Opacá', 'Macará']) expect(s).not.toMatch(aca);
    for (const s of ['No ubiqué en el código la cruz.', 'no la encontré', 'Lo medí en la captura', 'Armé la lista', 'Busqué, revisé y probé']) {
      expect(s).toMatch(primeraPersona);
    }
    for (const s of ['No se ubicó en el código.', 'Sin decisión encontrada', 'La medida es 18', 'Armar lista', 'medía', 'encontrémoslo']) {
      expect(s).not.toMatch(primeraPersona);
    }
  });

  it('E14:T2 · las familias que ya tienen pieza elegida lo dicen y nombran su página', () => {
    const puentes: Record<string, string[]> = {
      Hoy01BotonPrincipal: ['Botón principal'], Hoy02BotonSecundario: ['Botón secundario'],
      Hoy04BorrarCerrarSalir: ['Botón de peligro'], Hoy05Encabezado: ['Encabezado con saludo', 'Encabezado con flecha'],
    };
    const paginas = [...BOTONES, ...ENCABEZADOS].map(id => ultimo(titulo(historias.get(id)!)));
    expect(Object.values(puentes).flat().sort()).toEqual([...paginas].sort());
    for (const [id, fuente] of historias) {
      const dice = /\selegida="([^"]+)"/.exec(fuente)?.[1];
      expect(dice, id).toBe(puentes[id]?.map(p => '«' + p + '»').join(' y '));
    }
    expect(texto('apoyo/Muestra.tsx')).toContain('Mati ya eligió para esta familia: mira {elegida} en la sección «1 · Elegido por Mati».');
  });

  it('la portada nombra las tres secciones y cuenta las piezas de cada una', () => {
    const portada = historias.get('Portada')!;
    for (const seccion of ['Ratificado', 'Elegido por Mati', 'Como está hoy']) expect(portada).toContain(seccion);
    expect(portada).toContain("import.meta.glob(['./*.stories.tsx', '!./Portada.stories.tsx'])");
    expect(portada).toMatch(/cuenta\('Elegido'\)/);
    expect(portada).toMatch(/cuenta\('Hoy'\)/);
    // E14:T3 · lo que queda fuera de las tres secciones se nombra, con el nombre de su página.
    const ratificadas = new Set((JSON.parse(texto('ratificadas.json')) as Fila[]).map(f => f.id));
    const sueltas = [...historias.keys()].filter(id => id !== 'Portada' && !/^(?:Elegido|Hoy)/.test(id) && !ratificadas.has(id));
    expect(sueltas).toEqual(['FilaDeTitulo']);
    for (const id of sueltas) expect(portada).toContain(id + ": '" + ultimo(titulo(historias.get(id)!)) + "'");
  });
});
