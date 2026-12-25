import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { censarFuente } from './textosFueraDelTraductor.mjs';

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

// C433C · el catálogo es una librería por componente. Cada archivo de historias
// es un componente de uno de los tres grupos; cada historia declara su estado
// y de dónde sale, y «aprobado» sólo existe con su fila en `ratificadas.json`.
type Fila = {
  id: string; historia: string; componente: string; fecha: string; literal: string;
  fuente: string; sha256: string; imagen: string;
};
const GRUPO = /^(Fundamentos|Componentes|Compuestos)\/[^/]+$/;
const ESTADOS = ['aprobado', 'elegido', 'propuesto'];
const TODAS = 'Todas las variantes';
// Lista cerrada: cada archivo de historias, con el título que lleva en el menú.
// No entra ninguno que no esté aquí.
const FUNDAMENTOS: Record<string, string> = {
  Color: 'Fundamentos/Color', Letra: 'Fundamentos/Letra',
  EspaciosYEsquinas: 'Fundamentos/Espacios y esquinas', Iconos: 'Fundamentos/Íconos',
};
// Los componentes, con la pieza de `src/piezas/` que dibuja cada uno.
const COMPONENTES: Record<string, { titulo: string; pieza: string }> = {
  Boton: { titulo: 'Componentes/Botón', pieza: 'Boton' },
  BotonDeIcono: { titulo: 'Componentes/Botón de ícono', pieza: 'BotonDeIcono' },
  Casilla: { titulo: 'Componentes/Casilla', pieza: 'Casilla' },
  Radio: { titulo: 'Componentes/Radio', pieza: 'Radio' },
  Interruptor: { titulo: 'Componentes/Interruptor', pieza: 'Interruptor' },
  Campo: { titulo: 'Componentes/Campo', pieza: 'Campo' },
  Etiqueta: { titulo: 'Componentes/Etiqueta', pieza: 'Etiqueta' },
  Aviso: { titulo: 'Componentes/Aviso', pieza: 'Aviso' },
  Pestanas: { titulo: 'Componentes/Pestañas', pieza: 'Pestanas' },
  Avatar: { titulo: 'Componentes/Avatar', pieza: 'Avatar' },
  Importe: { titulo: 'Componentes/Importe', pieza: 'Importe' },
  Carga: { titulo: 'Componentes/Carga', pieza: 'Carga' },
  Segmentos: { titulo: 'Componentes/Segmentos', pieza: 'Segmentos' },
  OpcionConTilde: { titulo: 'Componentes/Opción con tilde', pieza: 'OpcionConTilde' },
  CirculoDeElegir: { titulo: 'Componentes/Círculo de elegir', pieza: 'CirculoDeElegir' },
  PuntoDeNovedad: { titulo: 'Componentes/Punto de novedad', pieza: 'PuntoDeNovedad' },
  Tarjeta: { titulo: 'Compuestos/Tarjeta', pieza: 'Tarjeta' },
  FilaDeLista: { titulo: 'Compuestos/Fila de lista', pieza: 'FilaDeLista' },
  Hoja: { titulo: 'Compuestos/Hoja', pieza: 'Hoja' },
  BarraDeAbajo: { titulo: 'Compuestos/Barra de abajo', pieza: 'BarraDeAbajo' },
  SelectorDePropina: { titulo: 'Compuestos/Selector de propina', pieza: 'SelectorDePropina' },
  FilaDePlato: { titulo: 'Compuestos/Fila de plato', pieza: 'FilaDePlato' },
  FichasDeIniciales: { titulo: 'Compuestos/Fichas de iniciales', pieza: 'FichasDeIniciales' },
  Desplegable: { titulo: 'Compuestos/Desplegable', pieza: 'Desplegable' },
};
// La excepción de la orden: lo que ya existe limpio en `src/components` se
// documenta tal cual, sin pieza nueva. Cada uno, con el módulo de la app que muestra.
const YA_EN_LA_APP: Record<string, { titulo: string; componente: string }> = {
  Encabezado: { titulo: 'Compuestos/Encabezado', componente: 'AppHeader' },
  TarjetaDeTitulo: { titulo: 'Compuestos/Tarjeta de título', componente: 'TarjetaDeTitulo' },
  EstadoVacio: { titulo: 'Compuestos/Estado vacío', componente: 'EstadoVacio' },
  EncabezadoDeFlujo: { titulo: 'Compuestos/Encabezado de flujo', componente: 'AppHeader' },
  Ayuda: { titulo: 'Compuestos/Ayuda', componente: 'AyudaDeOpcion' },
  FotoDelTicket: { titulo: 'Compuestos/Foto del ticket', componente: 'FotosAlVolver' },
};
const TITULOS: Record<string, string> = {
  ...FUNDAMENTOS,
  ...Object.fromEntries(Object.entries({ ...COMPONENTES, ...YA_EN_LA_APP }).map(([id, c]) => [id, c.titulo])),
};
const LIBRERIA = Object.keys(TITULOS);
// Las dos piezas cuya historia no escribe nada propio alrededor.
const ESTRICTAS = ['Boton', 'BotonDeIcono'];
// La hoja de una pieza se llama como ella, en minúsculas con guiones (las que
// llegaron primero, todo junto).
const hojaDe = (pieza: string) => (['Pestanas'].includes(pieza) || !/[a-z][A-Z]/.test(pieza)
  ? pieza.toLowerCase() : pieza.replace(/(?!^)([A-Z])/g, '-$1').toLowerCase()) + '.css';
// «Elegido» también es una lista cerrada: lo que Mati ya decidió, y su origen
// empieza con la fecha o con el número de la decisión.
const ELEGIDAS = [
  'Color/Marca', 'Letra/Familias', 'Letra/Importes', 'Boton/Principal', 'Boton/Secundario', 'Boton/DePeligro',
  'Encabezado/ConSaludo', 'Encabezado/ConFlecha',
];
const DECIDIDO = /^(?:\d\d\/\d\d\/\d{4} · |D\d{2,4}(?:(?:, | y )D\d{2,4})*(?: \(\d\d\/\d\d\/\d{4}\))?: )/;

const cadena = (n: ts.Node | undefined) => (n && ts.isStringLiteralLike(n) ? n.text : undefined);
// Las claves de un objeto literal, sin spreads, claves calculadas ni repetidas:
// lo que la guarda lee no puede pisarse desde otro lado.
function claves(n: ts.Node | undefined, que: string): Map<string, ts.Node> {
  if (!n || !ts.isObjectLiteralExpression(n)) throw Error('Se esperaba un objeto literal: ' + que);
  const mapa = new Map<string, ts.Node>();
  for (const p of n.properties) {
    if (ts.isSpreadAssignment(p) || !p.name || !ts.isIdentifier(p.name) || mapa.has(p.name.text)) throw Error('Clave no admitida: ' + que);
    mapa.set(p.name.text, ts.isPropertyAssignment(p) ? p.initializer : p);
  }
  return mapa;
}
type Declarada = { exporta: string; nombre: string; estado: string };
// El origen de una historia: escrito en ella o tomado de la tabla de orígenes
// del mismo archivo (`ORIGENES['clave'][1]`, con o sin un agregado detrás).
function origenEscrito(fuente: string, origen: ts.Node): string | undefined {
  const escrito = cadena(origen);
  if (escrito !== undefined) return escrito;
  const clave = /^ORIGENES\['([\w ]+)'\]\[1\](?: \+ '[^']*')?$/.exec(origen.getText())?.[1];
  if (clave) return new RegExp("^ {2}'" + clave + "': \\['\\w+', '([^']+)'\\],$", 'm').exec(fuente)?.[1];
  return ts.isIdentifier(origen) ? constanteDe(fuente, origen.text) : undefined;
}
// Una constante de texto del archivo, declarada una sola vez y arriba de todo.
function constanteDe(fuente: string, nombre: string): string | undefined {
  const declaradas = [...fuente.matchAll(new RegExp('^const ' + nombre + " = '([^']+)';$", 'gm'))];
  const veces = fuente.match(new RegExp('\\b(?:const|let|var|function) ' + nombre + '\\b', 'g'))?.length;
  return declaradas.length === 1 && veces === 1 ? declaradas[0]![1] : undefined;
}
function componente(id: string, fuente: string): { titulo: string; historias: Declarada[] } {
  const sentencias = modulo(fuente);
  const metas = sentencias.filter(ts.isExportAssignment);
  if (metas.length !== 1) throw Error('Falta título único: ' + id);
  const meta = claves(metas[0]!.expression, id);
  const titulo = cadena(meta.get('title'));
  if (!titulo || !GRUPO.test(titulo)) throw Error('Grupo desconocido: ' + id);
  const delComponente = claves(meta.get('parameters'), id + ' · parameters');
  const descripcion = cadena(delComponente.get('descripcion'))?.trim() ?? '';
  if (descripcion.length < 20) throw Error('Falta la descripción: ' + id);
  // Convención 4 · el nombre habitual en inglés, entre paréntesis.
  if (!titulo.startsWith('Fundamentos/') && !/\([A-Z][A-Za-z ]+\)/.test(descripcion)) throw Error('Falta el nombre en inglés: ' + id);
  if (delComponente.has('estado') || delComponente.has('origen')) throw Error('El estado va en cada historia: ' + id);
  if (sentencias.some(s => ts.isExportDeclaration(s)
    || ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)))) {
    throw Error('Sólo se exportan historias: ' + id);
  }
  const historias: Declarada[] = [];
  for (const s of sentencias) {
    if (!ts.isVariableStatement(s) || !s.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const d of s.declarationList.declarations) {
      const exporta = d.name.getText();
      const historia = claves(d.initializer, id + ' · ' + exporta);
      const nombre = cadena(historia.get('name'))?.trim();
      if (!nombre || historias.some(h => h.nombre === nombre)) throw Error('Historia sin nombre propio: ' + id + ' · ' + exporta);
      const propios = claves(historia.get('parameters'), id + ' · ' + exporta + ' · parameters');
      const estado = cadena(propios.get('estado'));
      if (!estado || !ESTADOS.includes(estado)) throw Error('Falta el estado: ' + id + ' · ' + exporta);
      const origen = propios.get('origen');
      const escrito = cadena(origen);
      if (!origen || (escrito !== undefined ? escrito.trim().length < 20 : /^(?:undefined|null|void\b.*)$/.test(origen.getText()))) {
        throw Error('Falta el origen: ' + id + ' · ' + exporta);
      }
      if (estado === 'elegido' && !DECIDIDO.test(origenEscrito(fuente, origen) ?? '')) {
        throw Error('Lo elegido empieza con su fecha o su decisión: ' + id + ' · ' + exporta);
      }
      historias.push({ exporta, nombre, estado });
    }
  }
  if (!historias.length) throw Error('Componente sin historias: ' + id);
  // También las celdas: una variante elegida dentro de una grilla dice de cuándo es.
  const celdas = [
    ...[...fuente.matchAll(/estado="elegido"([^>]*)/g)].map(m => /\sorigen="([^"]*)"/.exec(m[1]!)?.[1]
      ?? constanteDe(fuente, /\sorigen=\{(\w+)\}/.exec(m[1]!)?.[1] ?? '') ?? ''),
    ...[...fuente.matchAll(/\['elegido', ('[^']*'|[^,\]]*)/g)].map(m => (m[1]!.startsWith("'") ? m[1]!.slice(1, -1) : '')),
  ];
  if (/estado=\{[^}]*elegido|estado: 'elegido' as const/.test(fuente) || celdas.some(origen => !DECIDIDO.test(origen))) {
    throw Error('Lo elegido empieza con su fecha o su decisión: ' + id + ' · una celda');
  }
  if (!titulo.startsWith('Fundamentos/') && historias[0]!.nombre !== TODAS) throw Error('Primero «' + TODAS + '»: ' + id);
  return { titulo, historias };
}
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const esImagen = (b: Buffer | undefined) => Boolean(b && b.length >= 2048
  && (b.subarray(0, 8).equals(PNG) || (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP')));
const imagenDelCatalogo = (ruta: string) => { try { return readFileSync(join('catalogo', ruta)); } catch { return undefined; } };
function validarLista(historias: Map<string, string>, lista: Fila[], imagen = imagenDelCatalogo) {
  const aprobadas = new Set<string>();
  for (const [id, fuente] of historias) {
    if (id === 'Portada') {
      const sentencias = modulo(fuente);
      const meta = sentencias.filter(ts.isExportAssignment);
      if (meta.length !== 1) throw Error('Falta título único');
      const { title } = literal(meta[0]!.expression) as { title: string };
      if (title !== 'Catálogo') throw Error('Página fuera de lugar: ' + id);
      const piezas = sentencias.filter(s => ts.isVariableStatement(s) && s.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword));
      const pieza = piezas[0];
      if (piezas.length !== 1 || !pieza || !ts.isVariableStatement(pieza)
        || pieza.declarationList.declarations.length !== 1
        || sentencias.some(s => ts.isExportDeclaration(s) || ts.isFunctionDeclaration(s))) {
        throw Error('Una pieza por archivo');
      }
      continue;
    }
    for (const h of componente(id, fuente).historias) if (h.estado === 'aprobado') aprobadas.add(id + '/' + h.exporta);
  }
  for (const fila of lista) {
    if (!aprobadas.delete(fila.id + '/' + fila.historia)) throw Error('Ratificación sin historia aprobada');
    if (!/^[A-Z]\w+$/.test(fila.componente ?? '')
      || !historias.get(fila.id)?.includes('import { ' + fila.componente + ' } from \'../../src/')
      || !/^\d{4}-\d\d-\d\d$/.test(fila.fecha ?? '') || !fila.literal?.trim()) {
      throw Error('Ratificación incompleta');
    }
    // La decisión de Mati, por su archivo y su huella: sin eso no hay «aprobado».
    if (!/^DECISION_MATI_[\w.-]+\.md$/.test(fila.fuente ?? '') || !/^[0-9a-f]{64}$/.test(fila.sha256 ?? '')) {
      throw Error('Ratificación sin fuente de la decisión');
    }
    if (!/^imagenes\/[\w-]+\.(png|webp)$/.test(fila.imagen ?? '') || !esImagen(imagen(fila.imagen))) {
      throw Error('Ratificación sin imagen real');
    }
  }
  if (aprobadas.size) throw Error('Falta ratificación');
}
const historias = new Map(readdirSync('catalogo/historias').map(nombre => {
  if (!/^\w+\.stories\.tsx$/.test(nombre)) throw Error('Historia fuera del índice');
  return [nombre.split('.')[0]!, texto('historias/' + nombre)];
}));
const sonda = (estado: string, extra = '') => "import { Sonda } from '../../src/piezas/Sonda';\n"
  + "export default { title: 'Componentes/Sonda', parameters: { descripcion: 'Sonda (Probe). Una pieza inventada para la guarda.' } };\n"
  + "export const Todas = { name: 'Todas las variantes', parameters: { estado: 'propuesto', origen: 'Reúne las variantes de la sonda.' } };\n"
  + "export const Una = { name: 'Una', parameters: { estado: '" + estado + "', origen: 'Sale de un formato inventado para la guarda.'" + extra + " } };\n";
it('«aprobado» ⇔ fila en ratificadas.json, con la fuente de la decisión y una imagen real', () => {
  const lista: Fila[] = JSON.parse(texto('ratificadas.json'));
  validarLista(historias, lista);
  // Hoy Mati no aprobó nada aquí: ni filas ni historias que digan «aprobado».
  expect(lista).toEqual([]);
  const aprobada = new Map([['Sonda', sonda('aprobado')]]);
  const fila: Fila = {
    id: 'Sonda', historia: 'Una', componente: 'Sonda', fecha: '2026-12-25', literal: 'Sí, ésa.',
    fuente: 'DECISION_MATI_0000_SONDA_20261225.md', sha256: 'a'.repeat(64), imagen: 'imagenes/sonda.png',
  };
  const real = () => Buffer.concat([PNG, Buffer.alloc(4096, 7)]);
  expect(() => validarLista(aprobada, [fila], real)).not.toThrow();
  expect(() => validarLista(aprobada, [])).toThrow('Falta ratificación');
  expect(() => validarLista(new Map(), [fila], real)).toThrow('sin historia aprobada');
  expect(() => validarLista(new Map([['Sonda', sonda('propuesto')]]), [fila], real)).toThrow('sin historia aprobada');
  const elegida = sonda('elegido').replace('Sale de un formato', 'D1023 (28/11/2026): sale de un formato');
  expect(() => validarLista(new Map([['Sonda', elegida]]), [fila], real)).toThrow('sin historia aprobada');
  expect(() => validarLista(aprobada, [{ ...fila, historia: 'Todas' }], real)).toThrow('sin historia aprobada');
  expect(() => validarLista(aprobada, [fila, fila], real)).toThrow('sin historia aprobada');
  for (const cambio of [{ componente: 'Otra' }, { fecha: '25/12' }, { literal: ' ' }]) {
    expect(() => validarLista(aprobada, [{ ...fila, ...cambio }], real), JSON.stringify(cambio)).toThrow('Ratificación incompleta');
  }
  for (const cambio of [{ fuente: '' }, { fuente: 'lo dijo en una llamada' }, { sha256: '' }, { sha256: 'a'.repeat(63) }, { sha256: undefined as unknown as string }]) {
    expect(() => validarLista(aprobada, [{ ...fila, ...cambio }], real), JSON.stringify(cambio)).toThrow('sin fuente de la decisión');
  }
  expect(() => validarLista(aprobada, [{ ...fila, imagen: '../sonda.png' }], real)).toThrow('sin imagen real');
  for (const falsa of [() => undefined, () => Buffer.alloc(0), () => PNG, () => Buffer.alloc(4096, 7)]) {
    expect(() => validarLista(aprobada, [fila], falsa)).toThrow('sin imagen real');
  }
  // Sin lector inyectado, la imagen se busca en el catálogo: la de la sonda no existe.
  expect(() => validarLista(aprobada, [fila])).toThrow('sin imagen real');
});

it('cada historia declara su estado y su origen; cada componente, su grupo y su descripción', () => {
  for (const id of LIBRERIA) expect(componente(id, historias.get(id)!).titulo, id).toBe(TITULOS[id]);
  expect(componente('Sonda', sonda('propuesto')).historias).toEqual([
    { exporta: 'Todas', nombre: TODAS, estado: 'propuesto' }, { exporta: 'Una', nombre: 'Una', estado: 'propuesto' },
  ]);
  const rechaza = (fuente: string, motivo: string) => expect(() => componente('Sonda', fuente), fuente).toThrow(motivo);
  const base = sonda('propuesto');
  for (const estado of ['', 'ratificado', 'Aprobado', 'listo']) rechaza(sonda(estado), 'Falta el estado');
  rechaza(base.replace("estado: 'propuesto', origen: 'Sale", "origen: 'Sale"), 'Falta el estado');
  rechaza(base.replace("{ estado: 'propuesto', origen: 'Sale", "{ estado: ESTADO, origen: 'Sale"), 'Falta el estado');
  rechaza(base.replace(", origen: 'Sale de un formato inventado para la guarda.'", ''), 'Falta el origen');
  rechaza(base.replace("'Sale de un formato inventado para la guarda.'", "'Propio.'"), 'Falta el origen');
  rechaza(base.replace("'Sale de un formato inventado para la guarda.'", 'undefined'), 'Falta el origen');
  rechaza(sonda('propuesto', ', ...OTROS'), 'Clave no admitida');
  rechaza(sonda('propuesto', ", estado: 'aprobado'"), 'Clave no admitida');
  rechaza(base.replace("name: 'Una', parameters: {", "name: 'Una', ...BASE, parameters: {"), 'Clave no admitida');
  rechaza(base.replace("name: 'Una'", "name: 'Todas las variantes'"), 'sin nombre propio');
  rechaza(base.replace("name: 'Una', ", ''), 'sin nombre propio');
  rechaza(base.replace("export const Una = {", 'export const Una = () => null; const no = {'), 'objeto literal');
  rechaza(base + 'export function Otra() { return null; }\n', 'Sólo se exportan historias');
  rechaza(base + "export * from './Otra.stories';\n", 'Sólo se exportan historias');
  rechaza(base.replace("name: 'Todas las variantes'", "name: 'Resumen'"), 'Primero «Todas las variantes»');
  for (const titulo of ['Ratificado/Sonda', 'Por ratificar/Sonda', 'Inventario anterior/Sonda', 'Componentes', 'Componentes/Sonda/Otra', 'Catálogo']) {
    rechaza(base.replace("'Componentes/Sonda'", "'" + titulo + "'"), 'Grupo desconocido');
  }
  rechaza(base.replace('Sonda (Probe). ', 'Sonda. '), 'nombre en inglés');
  rechaza(base.replace("descripcion: 'Sonda (Probe). Una pieza inventada para la guarda.'", "descripcion: '(X)'"), 'Falta la descripción');
  rechaza(base.replace("parameters: { descripcion:", "parameters: { estado: 'aprobado', descripcion:"), 'El estado va en cada historia');
  // En Fundamentos no hay variantes que reunir ni nombre en inglés que dar.
  expect(() => componente('Sonda', base.replace("'Componentes/Sonda'", "'Fundamentos/Sonda'").replace('Sonda (Probe). ', 'La sonda. ')
    .replace("name: 'Todas las variantes'", "name: 'Resumen'"))).not.toThrow();
  // Una página sin estado no entra, se llame como se llame su grupo.
  const vieja = "export default { title: 'Inventario anterior/Sonda' };\nexport const Hoy = () => null;\n";
  expect(() => validarLista(new Map([['Sonda', vieja]]), [])).toThrow('Grupo desconocido');
  expect(() => validarLista(new Map([['Sonda', vieja.replace('Inventario anterior', 'Componentes')]]), [])).toThrow('objeto literal');
  expect(() => validarLista(new Map([['Portada', vieja]]), [])).toThrow('fuera de lugar');
});

it('lo elegido dice de cuándo es: su origen empieza con la fecha o con el número de la decisión', () => {
  for (const origen of ['25/12/2026 · «Naranja» y «Relieve en todos.»: naranja con letra blanca.', 'D1023 (28/11/2026): «Sí, Hoy afinada».',
    'D1094, D1127 y D1166: el encabezado con saludo.', 'D694 y D1023 (28/11/2026): el naranja de Escanear.']) {
    expect(origen).toMatch(DECIDIDO);
  }
  for (const origen of ['«Naranja» y «Relieve en todos.»: naranja con letra blanca.', 'Elegido el 25/12: naranja con letra blanca.',
    'Lo decidió Mati en D1023, el 28/11.', 'Derivado de D1023: la app no tiene este formato.', '25/12 · «Naranja».', 'D1023 «Sí, Hoy afinada».',
    'Inventario 19, D1023: el azul de la marca.']) {
    expect(origen).not.toMatch(DECIDIDO);
  }
  const rechaza = (fuente: string) => expect(() => componente('Sonda', fuente), fuente).toThrow('Lo elegido empieza con su fecha o su decisión');
  const fechada = sonda('elegido').replace("origen: 'Sale de un formato inventado para la guarda.'", "origen: 'D1023 (28/11/2026): la sonda se conserva sin cambios.'");
  expect(() => componente('Sonda', fechada)).not.toThrow();
  rechaza(sonda('elegido'));
  rechaza(sonda('elegido').replace("origen: 'Sale de un formato inventado para la guarda.'", 'origen: ORIGEN'));
  rechaza(sonda('elegido').replace("origen: 'Sale de un formato inventado para la guarda.'", "origen: ORIGENES['una sonda'][1]"));
  // Por la tabla de orígenes del archivo, si la fila empieza como debe.
  const porTabla = (fila: string) => "const ORIGENES = {\n  'una sonda': ['elegido', '" + fila + "'],\n};\n"
    + sonda('elegido').replace("origen: 'Sale de un formato inventado para la guarda.'", "origen: ORIGENES['una sonda'][1] + ' Y algo más.'");
  expect(() => componente('Sonda', porTabla('25/12/2026 · «Sí, ésa.»: la sonda elegida.'))).not.toThrow();
  rechaza(porTabla('«Sí, ésa.»: la sonda elegida.'));
  // Y cada celda elegida de una grilla, igual.
  const celda = (origen: string) => sonda('propuesto') + 'const c = <Variante nombre="Una" estado="elegido" origen="' + origen + '">x</Variante>;\n';
  expect(() => componente('Sonda', celda('D1023 (28/11/2026): la sonda se conserva.'))).not.toThrow();
  rechaza(celda('Sale de un formato inventado para la guarda.'));
  rechaza(sonda('propuesto') + 'const c = <Variante nombre="Una" origen="D1023 (28/11/2026): al revés." estado="elegido">x</Variante>;\n');
  rechaza(sonda('propuesto') + "const c = <Variante nombre=\"Una\" estado={elegida ? 'elegido' : 'propuesto'} origen=\"x\">x</Variante>;\n");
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

// C433C · la librería: qué hay en el catálogo, de dónde sale cada pieza y qué
// puede leer cada archivo.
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
  '.storybook/manager.js': ['storybook/manager-api', 'storybook/theming'],
  '.storybook/preview.ts': [
    '../../src/styles/global.css', '../../src/styles/crear-cuenta.css', '../../src/styles/ux-ui-hojas.css', '../apoyo/hojasDeLaApp', '../apoyo/catalogo.css',
    '../apoyo/Rotulo',
  ],
  'apoyo/hojasDeLaApp.ts': [],
  'historias/Portada.stories.tsx': ['../ratificadas.json'],
};
const GLOBS_EXACTOS: Record<string, string[]> = {
  'apoyo/hojasDeLaApp.ts': ["'../../src/**/*.css', { eager: true }"],
  'historias/Portada.stories.tsx': ["['./*.stories.tsx', '!./Portada.stories.tsx'], { eager: true }"],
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

// La historia de una pieza la dibuja con la pieza: sin botones propios, sin
// clases de la app al lado y sin estilos puestos encima de la pieza.
// Lo que una historia puede escribir a mano alrededor de su pieza. Para el Botón
// y el Botón de ícono, sólo cajas sin clase: lo demás sería un botón propio. Las
// otras piezas llevan contenido de ejemplo (un texto, un marco de teléfono), pero
// nada que se toque ni clases de la app: eso lo ponen las piezas. Las únicas
// clases admitidas son el velo y el título de hoja de la app, que `Hoja` usa.
// Las clases que nombran los selectores de una hoja de estilos.
function clasesDe(css: string): string[] {
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...sinComentarios.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)].flatMap(m => [...m[1]!.matchAll(/\.([A-Za-z_][\w-]*)/g)].map(c => c[1]!));
}
const SIN_ACCION = /^(?:div|span|p|b|strong|em|h[1-6]|ul|ol|li|br|hr)$/;
const CLASES_DE_LA_APP = ['sheet-overlay'];
function revisarQueDibuja(fuente: string, pieza: string, conContenido = false) {
  const sf = ts.createSourceFile('historia.tsx', fuente, ts.ScriptTarget.Latest, true);
  let veces = 0;
  const ver = (n: ts.Node): void => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const etiqueta = n.tagName.getText(sf);
      const atributos = n.attributes.properties.map(a => (ts.isJsxAttribute(a) ? a.name.getText(sf) : '...'));
      if (/^[a-z]/.test(etiqueta) && conContenido) {
        const clase = n.attributes.properties.find(a => ts.isJsxAttribute(a) && a.name.getText(sf) === 'className');
        const valor = clase && ts.isJsxAttribute(clase) ? cadena(clase.initializer) : undefined;
        if (!SIN_ACCION.test(etiqueta) || atributos.some(a => /^on[A-Z]|^(?:role|tabIndex|href|id)$|^\.\.\.$/.test(a))
          || (clase && !CLASES_DE_LA_APP.includes(valor ?? ''))) {
          throw Error('Marcado propio en la historia de una pieza: ' + etiqueta);
        }
      } else if (/^[a-z]/.test(etiqueta) && (etiqueta !== 'div' || atributos.some(a => a !== 'style' && a !== 'key'))) {
        throw Error('Marcado propio en la historia de una pieza: ' + etiqueta);
      }
      if (etiqueta === pieza) {
        if (atributos.some(a => a === 'style' || a === 'className' || a.startsWith('data-'))) throw Error('La pieza no se retoca desde la historia');
        veces++;
      }
    }
    if ((ts.isVariableDeclaration(n) || ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n) || ts.isParameter(n))
      && n.name?.getText(sf) === pieza) throw Error('Pieza redefinida: ' + pieza);
    ts.forEachChild(n, ver);
  };
  ver(sf);
  if (!veces) throw Error('La historia no dibuja su pieza');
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

describe('C433C · la librería por componente', () => {
  it('Par:P1 · el catálogo compila: un import roto en una historia pone roja la suite', () => {
    const tsc = spawnSync(process.execPath, [join('node_modules', 'typescript', 'bin', 'tsc'), '-p', join('catalogo', 'tsconfig.json')], { encoding: 'utf8' });
    expect(tsc.stdout + tsc.stderr).toBe('');
    expect(tsc.status).toBe(0);
  }, 120_000);

  it('el catálogo tiene la portada y estas páginas de los tres grupos, ni una más', () => {
    expect([...historias.keys()].sort()).toEqual([...LIBRERIA, 'Portada'].sort());
    expect(historias.size).toBe(35);
    // Ningún título fuera de los tres grupos y la portada.
    const titulos = [...historias.values()].map(fuente => /title: '([^']+)'/.exec(fuente)![1]!);
    expect(titulos.filter(t => !/^(?:Catálogo$|(?:Fundamentos|Componentes|Compuestos)\/[^/]+$)/.test(t))).toEqual([]);
    // Y cada página tiene su lugar en el orden del menú.
    const preview = texto('.storybook/preview.ts');
    for (const titulo of Object.values(TITULOS)) {
      const [grupo, nombre] = titulo.split('/') as [string, string];
      const lista = new RegExp("\\n {10}'" + grupo + "', \\[([^\\]]*)\\]").exec(preview)?.[1] ?? '';
      expect(lista, titulo).toContain("'" + nombre + "'");
    }
  });

  it('las secciones «Elegido por Mati» y «Como está hoy» ya no existen en ningún texto', () => {
    const lee = [...fuentesDelCatalogo().filter(a => /^(?:historias|apoyo|\.storybook)\//.test(a)), 'README.md'];
    for (const archivo of lee) {
      expect(texto(archivo), archivo).not.toMatch(/Elegido por Mati|Como está hoy|Por ratificar|Ratificado|Inventario anterior|Elegido el 25\/12/);
    }
    for (const viejo of ['Hoy05Encabezado', 'ElegidoEncabezadoConSaludo', 'FilaDeTitulo']) expect(historias.has(viejo), viejo).toBe(false);
  });

  it('«Elegido» es una lista cerrada: lo que Mati ya decidió, con su fecha o su decisión, y nada más', () => {
    const elegidas = LIBRERIA.flatMap(id => componente(id, historias.get(id)!).historias
      .filter(h => h.estado === 'elegido').map(h => id + '/' + h.exporta));
    expect(elegidas).toEqual(ELEGIDAS);
    // Dentro de la página del Botón, tres combinaciones y ninguna otra celda.
    const boton = historias.get('Boton')!;
    expect([...boton.matchAll(/^ {2}'(\w+ \w+)': \['elegido', '25\/12\/2026 · («[^»]+»)/gm)].map(m => m[1] + ' ' + m[2])).toEqual([
      'principal primario «Naranja»', 'principal peligro «B, con relieve»', 'secundario primario «Relieve en todos.»',
    ]);
    expect(boton.match(/estado: 'elegido'/g)!.length).toBe(3);
    expect(boton.match(/\['elegido',/g)!.length).toBe(3);
    expect(boton).not.toMatch(/estado="elegido"|['"]aprobado['"]/);
    // En Fundamentos, sólo lo que nombra D1023, citada con su fecha: la marca, las
    // dos letras y los importes.
    for (const [id, cuantas] of [['Color', 1], ['Letra', 2]] as const) {
      const fuente = historias.get(id)!;
      const escritas = [...fuente.matchAll(/estado: 'elegido',\s+origen: '([^']+)'/g)].map(m => m[1]!);
      expect(escritas.length, id).toBe(cuantas);
      for (const origen of escritas) expect(origen, id).toMatch(/^D1023 \(28\/11\/2026\): /);
      expect(fuente.match(/elegido/g)!.length, id).toBe(cuantas);
      expect(fuente, id).not.toMatch(/['"]aprobado['"]/);
    }
    // En el Encabezado, los dos que Mati ya decidió y, en la grilla, el mismo con
    // saludo en un teléfono angosto (D1063).
    const encabezado = historias.get('Encabezado')!;
    expect([...encabezado.matchAll(/^const (\w+) = '(D\d+(?:(?:, | y )D\d+)*): /gm)].map(m => m[1] + ' ' + m[2])).toEqual([
      'SALUDO D1094, D1127 y D1166', 'FLECHA D1094 y D1166', 'ANGOSTO D1063',
    ]);
    expect([...encabezado.matchAll(/estado: 'elegido', origen: (\w+)/g)].map(m => m[1])).toEqual(['SALUDO', 'FLECHA']);
    expect([...encabezado.matchAll(/estado="elegido" origen=\{(\w+)\}/g)].map(m => m[1])).toEqual(['SALUDO', 'FLECHA', 'ANGOSTO']);
    expect(encabezado.match(/elegido/g)!.length).toBe(5);
    // e06:H1 · «aprobado» tampoco entra por una celda, con cualquiera de las dos comillas.
    expect(encabezado).not.toMatch(/['"]aprobado['"]/);
    for (const id of LIBRERIA.filter(i => !['Boton', 'Color', 'Letra', 'Encabezado'].includes(i))) {
      expect(historias.get(id), id).not.toMatch(/['"](?:elegido|aprobado)['"]/);
    }
    // Convención 7 · el contraste del blanco sobre el naranja queda a la vista.
    expect(boton).toContain('contraste de 2,96 a 1');
  });

  it('el Botón se dibuja con la pieza de src/piezas, sin botones propios', () => {
    const boton = historias.get('Boton')!;
    expect(lecturas('Boton.stories.tsx', boton).imports).toEqual([
      'react', '../../src/components/Icon', '../../src/piezas/Boton', '../apoyo/Forzado', '../apoyo/Rotulo', '../apoyo/Variantes',
    ]);
    expect(() => revisarQueDibuja(boton, 'Boton')).not.toThrow();
    expect(componente('Boton', boton).historias.map(h => h.nombre)).toEqual([
      TODAS, 'Principal', 'Secundario', 'Contorno', 'Terciario', 'De peligro', 'Tamaños', 'Con ícono', 'Estados',
      'Formatos de la app sin lugar todavía', 'Par de botones',
    ]);
    // Sondas: importar la pieza y dibujar otra cosa no pasa.
    const con = (de: string, a: string) => { expect(boton).toContain(de); return boton.replace(de, a); };
    expect(() => revisarQueDibuja(con('<Boton {...args} />', '<button className="btn btn-navy">Finalizar</button>'), 'Boton')).toThrow('Marcado propio');
    expect(() => revisarQueDibuja(con('<Boton {...args} />', '<div className="btn btn-navy">Finalizar</div>'), 'Boton')).toThrow('Marcado propio');
    expect(() => revisarQueDibuja(con('<Boton {...args} />', "<Boton {...args} style={{ background: 'navy' }} />"), 'Boton')).toThrow('no se retoca');
    expect(() => revisarQueDibuja(con('<Boton {...args} />', '<Boton {...args} data-muestra="foco" />'), 'Boton')).toThrow('no se retoca');
    expect(() => revisarQueDibuja(con('export const TodasLasVariantes', 'const Boton = () => null;\nexport const TodasLasVariantes'), 'Boton')).toThrow('Pieza redefinida');
    expect(() => revisarQueDibuja(boton.replaceAll('<Boton', '<Otra').replaceAll('</Boton>', '</Otra>'), 'Boton')).toThrow('no dibuja su pieza');
  });

  it('cada componente se dibuja con su pieza de src/piezas y trae su hoja y su prueba', () => {
    for (const [id, { pieza }] of Object.entries(COMPONENTES)) {
      const fuente = historias.get(id)!;
      expect(lecturas(id, fuente).imports, id).toContain('../../src/piezas/' + pieza);
      expect(() => revisarQueDibuja(fuente, pieza, !ESTRICTAS.includes(id)), id).not.toThrow();
      expect(() => leer(join('src', 'piezas', pieza + '.tsx')), id).not.toThrow();
      expect(() => leer(join('src', 'piezas', pieza + '.test.tsx')), id).not.toThrow();
      const hojas = [...leer(join('src', 'piezas', pieza + '.tsx')).matchAll(/^import '\.\/([a-z-]+\.css)';$/gm)].map(m => m[1]!);
      expect(hojas, id).toEqual([hojaDe(pieza)]);
      // Toda clase de la hoja de una pieza empieza con «pz-»: no pisa ni toma prestada una de la app.
      const clases = clasesDe(leer(join('src', 'piezas', hojas[0]!)));
      expect(clases.length, id).toBeGreaterThan(0);
      expect(clases.filter(clase => !clase.startsWith('pz-')), id).toEqual([]);
      // Y la pieza no trae textos: los recibe ya traducidos. Lo mide el mismo censo que cuida a la app.
      const ruta = join('src', 'piezas', pieza + '.tsx');
      expect(censarFuente(ruta, leer(ruta)).map(h => h.texto), id).toEqual([]);
    }
    // Sondas: una clase de la app y un texto fijo se ven.
    expect(clasesDe('/* .nota */\n.pz-a, .pz-a > .card:hover {\n  margin: 0.5px;\n}\n@media (min-width: 1.5em) {\n  .btn.pz-b {\n  }\n}\n')).toEqual(['pz-a', 'pz-a', 'card', 'btn', 'pz-b']);
    expect(censarFuente('src/piezas/X.tsx', 'export const X = () => <button aria-label="Cerrar">Guardar</button>;').map(h => h.texto).sort()).toEqual(['Cerrar', 'Guardar']);
    // Sondas de la revisión con contenido: un texto de ejemplo pasa; lo que se toca, no.
    const tarjeta = historias.get('Tarjeta')!;
    const con = (de: string, a: string) => { expect(tarjeta).toContain(de); return tarjeta.replace(de, a); };
    expect(() => revisarQueDibuja(tarjeta, 'Tarjeta')).toThrow('Marcado propio');
    for (const propio of ['<button type="button">Abrir</button>', '<a href="#">Abrir</a>', '<input />', '<div onClick={nada}>Abrir</div>',
      '<div role="button">Abrir</div>', '<div className="card">Abrir</div>', '<p {...resto}>Abrir</p>', '<label>Abrir</label>']) {
      expect(() => revisarQueDibuja(con('<Texto />', propio), 'Tarjeta', true), propio).toThrow('Marcado propio');
    }
    expect(() => revisarQueDibuja(con('<Tarjeta>', "<Tarjeta style={{ margin: 0 }}>"), 'Tarjeta', true)).toThrow('no se retoca');
    expect(() => revisarQueDibuja(tarjeta.replaceAll('<Tarjeta', '<Otra').replaceAll('</Tarjeta>', '</Otra>'), 'Tarjeta', true)).toThrow('no dibuja su pieza');
  });

  it('lo que ya existe limpio en la app se documenta tal cual: seis compuestos, sin pieza nueva', () => {
    for (const [id, { componente: modulo }] of Object.entries(YA_EN_LA_APP)) {
      const fuente = historias.get(id)!;
      expect(lecturas(id, fuente).imports, id).toContain('../../src/components/' + modulo);
      expect(lecturas(id, fuente).imports.filter(i => i.includes('/piezas/')), id).toEqual([]);
      expect(() => leer(join('src', 'components', modulo + '.tsx')), id).not.toThrow();
      expect(() => leer(join('src', 'piezas', id + '.tsx')), id).toThrow();
      // Y lo dice con palabras de quien mira la pantalla: es el mismo de la app, sin copiar.
      expect(/descripcion: '([^']+)'/.exec(fuente)![1], id).toMatch(/ Es (?:el mismo|la misma) [a-záéíóúñ ]+ que usa la app, sin copiar\./);
    }
  });

  it('el Botón de ícono: cuatro tonos, sus usos y sus estados, todo propuesto', () => {
    const fuente = historias.get('BotonDeIcono')!;
    expect(lecturas('BotonDeIcono.stories.tsx', fuente).imports).toEqual([
      '../../src/components/Icon', '../../src/piezas/BotonDeIcono', '../apoyo/Forzado', '../apoyo/Variantes',
    ]);
    expect(componente('BotonDeIcono', fuente).historias).toEqual([
      TODAS, 'Neutro', 'Tenue', 'De peligro', 'Sobre fondo oscuro', 'Para qué se usa', 'Estados',
    ].map(nombre => expect.objectContaining({ nombre, estado: 'propuesto' })));
    // Sin texto a la vista, cada uno lleva su nombre para el lector de pantalla.
    const sf = ts.createSourceFile('historia.tsx', fuente, ts.ScriptTarget.Latest, true);
    let dibujados = 0;
    const ver = (n: ts.Node): void => {
      if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText(sf) === 'BotonDeIcono') {
        dibujados++;
        const atributos = n.attributes.properties.map(a => (ts.isJsxAttribute(a) ? a.name.getText(sf) : '...'));
        expect(atributos.includes('nombre') || atributos.includes('...'), n.getText(sf)).toBe(true);
      }
      ts.forEachChild(n, ver);
    };
    ver(sf);
    expect(dibujados).toBeGreaterThanOrEqual(5);
  });

  it('Fundamentos: cada variable que se muestra o se usa existe en la hoja global de la app', () => {
    const global = leer(join('src', 'styles', 'global.css'));
    const declarada = (v: string) => new RegExp('(?:^|[\\s;{])' + v + ':').test(global);
    // En las historias y el apoyo: las nombradas para mostrarlas y las usadas en un estilo.
    const lee = fuentesDelCatalogo().filter(a => /^(?:historias|apoyo)\//.test(a));
    const nombradas = new Set<string>();
    for (const archivo of lee) {
      for (const m of texto(archivo).matchAll(/['"\x60(](--[a-z][\w-]*)['"\x60),]/g)) nombradas.add(m[1]!);
    }
    expect(nombradas.size).toBeGreaterThan(60);
    expect([...nombradas].filter(v => !declarada(v))).toEqual([]);
    // En las hojas de las piezas: las de la app, o las propias (`--pz-`) declaradas ahí mismo.
    const hojas = archivos('src').filter(r => r.startsWith(dePiezas) && r.endsWith('.css'));
    expect(hojas.length).toBeGreaterThanOrEqual(2);
    for (const ruta of hojas) {
      const hoja = leer(ruta);
      const usadas = [...new Set([...hoja.matchAll(/var\((--[\w-]+)/g)].map(m => m[1]!))];
      expect(usadas.length, ruta).toBeGreaterThan(2);
      const faltan = usadas.filter(v => (v.startsWith('--pz-') ? !new RegExp('(?:^|[\\s;{])' + v + ':').test(hoja) : !declarada(v)));
      expect(faltan, ruta).toEqual([]);
    }
    // Sondas: una variable que no existe anula la regla entera, y la guarda la ve.
    expect(declarada('--sp-4')).toBe(true);
    for (const v of ['--sp-5', '--pz-letra', '--tap', '--naranja']) expect(declarada(v), v).toBe(false);
  });

  it('Fundamentos › Íconos muestra el juego completo: los mismos nombres que tiene la app', () => {
    const icono = ts.createSourceFile('Icon.tsx', leer(join('src', 'components', 'Icon.tsx')), ts.ScriptTarget.Latest, true);
    let deLaApp: string[] = [];
    const ver = (n: ts.Node): void => {
      if (ts.isVariableDeclaration(n) && n.name.getText(icono) === 'GLYPHS') {
        let objeto = n.initializer!;
        while (ts.isSatisfiesExpression(objeto) || ts.isAsExpression(objeto)) objeto = objeto.expression;
        deLaApp = (objeto as ts.ObjectLiteralExpression).properties.map(p => (ts.isStringLiteral(p.name!) ? p.name.text : p.name!.getText(icono)));
      }
      ts.forEachChild(n, ver);
    };
    ver(icono);
    expect(deLaApp.length).toBeGreaterThan(70);
    const lista = /const JUEGO: IconName\[\] = \[([^\]]+)\];/.exec(historias.get('Iconos')!)![1]!;
    expect([...lista.matchAll(/'([^']+)'/g)].map(m => m[1])).toEqual(deLaApp);
  });

  it('los estados quietos se arman en el catálogo: las piezas no traen ganchos suyos', () => {
    const propias = archivos('src').filter(r => r.startsWith(dePiezas) && !/\.test\.tsx?$/.test(r));
    expect(propias.length).toBeGreaterThanOrEqual(2);
    for (const ruta of propias) expect(leer(ruta), ruta).not.toMatch(/data-muestra|(?<![\w-])cat-/);
    for (const s of ['.pz-boton[data-muestra=\'foco\']', '.cat-foco .pz-boton', 'className="cat-presionado"']) expect(s).toMatch(/data-muestra|(?<![\w-])cat-/);
    for (const s of ['.pz-boton--principal', 'justify-content: center', 'indicat-or']) expect(s).not.toMatch(/data-muestra|(?<![\w-])cat-/);
    const forzado = texto('apoyo/Forzado.tsx');
    expect(forzado).toContain("presionado: { pseudo: ':active', clase: 'cat-presionado' }");
    expect(forzado).toContain("foco: { pseudo: ':focus-visible', clase: 'cat-foco' }");
    expect(forzado).toContain("regla.selectorText.includes('.pz-')");
  });

  it('las piezas nuevas existen y ninguna pantalla las usa todavía', () => {
    const fuentes = [...archivos('src'), ...archivos('landing')].filter(r => /\.(?:[cm]?[jt]sx?|css|html)$/.test(r));
    const propias = fuentes.filter(r => r.startsWith(dePiezas));
    // Una pieza, una hoja y una prueba por componente, más la prueba común de las primarias.
    const piezas = Object.values(COMPONENTES).map(c => c.pieza);
    expect(piezas.length).toBe(24);
    expect(propias.sort()).toEqual([
      ...piezas.flatMap(pieza => [pieza + '.tsx', pieza + '.test.tsx', hojaDe(pieza)]), 'Primarias.test.tsx',
    ].map(nombre => join('src', 'piezas', nombre)).sort());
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

  it('el catálogo carga todas las hojas de la app, con la global primero, y rotula cada historia', () => {
    const preview = texto('.storybook/preview.ts');
    const sentencias = modulo(preview);
    // Las hojas que la app carga al arrancar, las mismas y en su orden: se leen de
    // `src/main.tsx`, así que una que se sume allá deja esto en rojo hasta sumarla aquí.
    const alArrancar = [...leer(join('src', 'main.tsx')).matchAll(/^import '\.\/styles\/([\w-]+\.css)';$/gm)].map(m => m[1]!);
    expect(alArrancar.slice(0, 1)).toEqual(['global.css']);
    expect(alArrancar.length).toBeGreaterThanOrEqual(3);
    const primeras = alArrancar.length;
    expect(sentencias.slice(0, primeras + 3).map(s => s.getText())).toEqual([
      ...alArrancar.map(hoja => "import '../../src/styles/" + hoja + "';"),
      "import '../apoyo/hojasDeLaApp';", "import '../apoyo/catalogo.css';",
      "import { conRotulo } from '../apoyo/Rotulo';",
    ]);
    // e06:H3 · algunos componentes reales leen la versión al cargarse: sin esta
    // línea, cinco historias no abren.
    expect(sentencias[primeras + 3]?.getText()).toBe("(globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ = 'catálogo';");
    expect(sentencias.length).toBe(primeras + 5);
    const configuracion = claves((sentencias[primeras + 4] as ts.ExportAssignment).expression, 'preview');
    expect([...configuracion.keys()]).toEqual(['decorators', 'parameters']);
    expect(configuracion.get('decorators')!.getText()).toBe('[conRotulo]');
    // El menú: la portada y los tres grupos en su orden, y nada más.
    const orden = /order: \[([\s\S]*?)\n {8}\],/.exec(preview)![1]!;
    expect([...orden.matchAll(/^ {10}'([^']+)'/gm)].map(m => m[1])).toEqual(['Catálogo', 'Fundamentos', 'Componentes', 'Compuestos']);
    // Una sola regla para las demás: una hoja nueva de la app entra sola. Va en
    // su módulo porque, en el mismo archivo, Vite la adelanta a la hoja global.
    expect(preview).not.toContain('import.meta.glob');
    expect(texto('apoyo/hojasDeLaApp.ts')).toContain("import.meta.glob('../../src/**/*.css', { eager: true });");
    // Lo único propio del catálogo: la página se desplaza entera, la app no.
    expect(texto('apoyo/catalogo.css').replace(/\/\*[\s\S]*?\*\//g, '').trim()).toBe('body {\n  height: auto;\n  min-height: 100%;\n}');
    expect(archivos('src').filter(r => r.endsWith('.css')).length).toBeGreaterThan(20);
    expect(archivos('catalogo').filter(r => r.endsWith('.css'))).toEqual([join('catalogo', 'apoyo', 'catalogo.css')]);
  });

  it('el rótulo sale del estado de la historia, con estos tres textos', () => {
    const rotulo = texto('apoyo/Rotulo.tsx');
    expect([...rotulo.matchAll(/^ {2}(\w+): \{ texto: '([^']+)'/gm)].map(m => m[1] + ' → ' + m[2])).toEqual([
      'aprobado → Aprobado', 'elegido → Elegido', 'propuesto → Propuesto',
    ]);
    expect(rotulo).toContain('const { estado, origen, descripcion, nota } = parameters;');
    expect(rotulo).toContain('if (!estado || !origen) return <Historia />;');
    expect(rotulo).toContain("export const TODAS = '" + TODAS + "';");
  });

  it('el menú se llama «PayMe · Catálogo de diseño» y no enlaza a ningún sitio', () => {
    const gestor = texto('.storybook/manager.js');
    expect(gestor).toContain("theme: create({ base: 'light', brandTitle: 'PayMe · Catálogo de diseño' }),");
    expect(gestor).not.toMatch(/brandUrl|brandImage|brandTarget/);
    // Los controles, sólo en las historias marcadas: las que tienen algo que mover.
    expect(gestor).toContain("tags?.includes('controles') ? porDefecto : false");
    let conControles = 0;
    for (const id of [...Object.keys(COMPONENTES), ...Object.keys(YA_EN_LA_APP)]) {
      for (const historia of historias.get(id)!.split(/^export const /m).slice(1)) {
        const nombre = /^\w+/.exec(historia)![0];
        expect(/^ {2}tags: \['controles'\],$/m.test(historia), id + ' · ' + nombre).toBe(/^ {2}args: /m.test(historia));
        if (/^ {2}args: /m.test(historia)) conControles++;
      }
    }
    expect(conControles).toBeGreaterThan(30);
    // Cada control se llama en español, como lo lee quien no programa: el nombre de la
    // propiedad si ya es una palabra, o el que le pone `argTypes`.
    const enCodigo = /[a-z][A-Z]|_|^(?:children|disabled|placeholder|checked|type|value|size|label|name)$/;
    const nombresDe = (fuente: string) => {
      const tipos = new Map([.../^ {2}argTypes: \{\n([\s\S]*?)\n {2}\},$/m.exec(fuente)?.[1]?.matchAll(/^ {4}(\w+): \{(.*)\},$/gm) ?? []]
        .map(m => [m[1]!, /name: '([^']*)'/.exec(m[2]!)?.[1]] as const));
      const claves = [...fuente.matchAll(/^ {2}args: \{([\s\S]*?)\},?$/gm)]
        .flatMap(m => [...m[1]!.replace(/'(?:[^'\\]|\\.)*'/g, "''").matchAll(/(\w+):/g)].map(c => c[1]!));
      return [...new Set([...claves, ...tipos.keys()])].map(clave => tipos.get(clave) ?? clave);
    };
    let nombres = 0;
    for (const id of LIBRERIA) {
      const visibles = nombresDe(historias.get(id)!);
      expect(visibles.filter(n => enCodigo.test(n)), id).toEqual([]);
      nombres += visibles.length;
    }
    expect(nombres).toBeGreaterThan(60);
    expect(nombresDe("  argTypes: {\n    disabled: { control: 'boolean' },\n  },\n  args: { defaultChecked: true, texto: 'a: b' },\n"))
      .toEqual(['defaultChecked', 'texto', 'disabled']);
    for (const id of Object.keys(FUNDAMENTOS)) expect(historias.get(id), id).not.toMatch(/controles|argTypes|args:/);
  });

  it('e06:H1 · cada archivo del catálogo importa sólo de su lista cerrada', () => {
    const fuentes = fuentesDelCatalogo();
    expect(fuentes.length).toBeGreaterThanOrEqual(18);
    for (const archivo of fuentes) expect(() => revisarLecturas(archivo, texto(archivo)), archivo).not.toThrow();
    // Los dos únicos `import.meta.glob` del catálogo, con sus patrones exactos.
    expect(fuentes.filter(a => lecturas(a, texto(a)).globs.length)).toEqual(Object.keys(GLOBS_EXACTOS));
    // Sondas: lo que no puede entrar, puesto al lado de lo aprobado.
    const historia = "import { Icon } from '../../src/components/Icon';\nexport default { title: 'Componentes/Sonda' };\n";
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
    expect(deLaApp.length).toBeGreaterThanOrEqual(8);
    expect(deLaApp.filter(r => capaDeRed.test(r))).toEqual([]);
    // Par:P5 · por lo permitido, y medido: de la capa de datos entran sólo estos dos
    // módulos (sin red propia: leen la versión del mismo origen y un enlace), por el
    // encabezado real de la app. Cualquier otro, rojo.
    expect(deLaApp.filter(r => /^src\/(?:api|auth)\//.test(r)).sort()).toEqual(['src/api/emailChangeLink.ts', 'src/api/versionPublicada.ts']);
    // Y de contextos, sólo el del idioma y el de los avisos flotantes: ninguno de sesión.
    expect(deLaApp.filter(r => /\.tsx?$/.test(r) && /createContext|useContext\b/.test(leer(r))).sort())
      .toEqual(['src/components/ui.tsx', 'src/i18n/idioma.tsx']);
    // Las piezas de la librería, ni eso: no alcanzan la capa de datos, ningún contexto ni una pantalla.
    const deLasPiezas = [...alcanza(Object.values(COMPONENTES).map(c => join('src', 'piezas', c.pieza + '.tsx')))].filter(r => r.startsWith('src/'));
    expect(deLasPiezas.length).toBeGreaterThan(40);
    expect(deLasPiezas.filter(r => /^src\/(?:api|auth|screens|i18n)\//.test(r)
      || (/\.tsx?$/.test(r) && /createContext|useContext\b/.test(leer(r)))).sort()).toEqual([]);
    // De la app toman sólo esto: el ícono, el sistema de hojas, el «9+» y el formato de moneda.
    expect(deLasPiezas.filter(r => !r.startsWith(dePiezas)).sort()).toEqual([
      'src/components/Icon.tsx', 'src/components/ManijaDeLaHoja.tsx', 'src/components/burbuja.ts',
      'src/components/useDeslizarParaCerrar.ts', 'src/components/useHojaModal.ts', 'src/utils/centinelaDeAtras.ts', 'src/utils/format.ts',
    ]);
    expect(deLaApp.filter(r => /\.tsx?$/.test(r) && llamaAfuera.test(leer(r)))).toEqual([]);
    // Control: la pantalla que tres historias importaban sí la arrastra, y la guarda la ve.
    const pantalla = [...alcanza([join('src', 'screens', 'viajes', 'InsigniaDelViaje.tsx')])];
    expect(pantalla.filter(r => capaDeRed.test(r))).toEqual(expect.arrayContaining(['src/api/http.ts', 'src/api/index.ts', 'src/auth/AuthContext.tsx']));
    expect(pantalla.some(r => /\.tsx?$/.test(r) && llamaAfuera.test(leer(r)))).toBe(true);
  });

  it('E14:S1 · los textos del catálogo hablan como la app y sin primera persona', () => {
    const lee = fuentesDelCatalogo().filter(a => /^(?:historias|apoyo|\.storybook)\//.test(a));
    expect(lee.length).toBeGreaterThanOrEqual(16);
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

  it('la portada explica los tres grupos y los tres rótulos, y cuenta de las propias historias', () => {
    const portada = historias.get('Portada')!;
    for (const dice of ['Fundamentos', 'Componentes', 'Compuestos', "['Aprobado', ", "['Elegido', ", "['Propuesto', ",
      'Lo que Mati ya decidió, con su fecha o su número de decisión. Falta que lo vea aquí para aprobarlo.']) {
      expect(portada, dice).toContain(dice);
    }
    // Sólo cuenta páginas de los tres grupos: no hay otro grupo que contar.
    expect(portada).not.toMatch(/anteriores|25\/12/);
    expect(portada).toContain("['./*.stories.tsx', '!./Portada.stories.tsx'], { eager: true },");
    expect(portada).toContain("h.name !== '" + TODAS + "'");
    expect(portada).toContain('ratificadas.length');
    expect(lecturas('Portada.stories.tsx', portada).imports).toEqual(['../ratificadas.json']);
  });
});

// Lo que se lee en una página: cadenas y textos con cuatro palabras o más.
function frases(fuente: string): string[] {
  const encontradas: string[] = [];
  const visitar = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isJsxText(n) || ts.isTemplateHead(n)
      || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      if ((n.text.match(/\p{L}{3,}/gu) ?? []).length >= 4) encontradas.push(n.text);
    }
    ts.forEachChild(n, visitar);
  };
  visitar(ts.createSourceFile('historia.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return encontradas;
}
// Un nombre del código en medio de una frase: dos palabras pegadas con mayúscula
// en el medio, una clase entre comillas o la jerga de cómo se midió.
const nombreDelCodigo = /(?<!\p{L})(?!PayMe(?!\p{L}))\p{L}*\p{Ll}\p{Lu}\p{L}*|«[a-z]+(?:-[a-z]+)+»|estilo que calcula/u;

describe('C433D · arreglos de la revisión de diseño', () => {
  it('E14:S1 · ninguna muestra fuerza el ancho de la página: se achica o se desplaza por dentro', () => {
    // La medida real es del navegador: el recorrido del compilado a 390 px de
    // ancho no admite que una página desborde. Esto cuida la causa.
    const apoyo = texto('apoyo/Variantes.tsx');
    // La celda de la grilla no impone el ancho de lo que lleva adentro.
    expect(apoyo).toMatch(/<section\s+style=\{\{[^}]*\bminWidth: 0\b/);
    expect(apoyo).toContain("width: ancho, maxWidth: '100%'");
    // La muestra de teléfono mide lo que dice, lo rotula y, si no entra, se desplaza ella.
    expect(apoyo).toContain("export const Telefono = ({ ancho, relleno = 0, sangria = 20, children }: {");
    expect(apoyo).toContain('ancho: 375 | 320;');
    expect(apoyo).toContain("<div style={{ maxWidth: '100%', overflowX: 'auto' }}>");
    expect(apoyo).toContain('<div data-telefono={ancho} style={{ boxSizing: \'border-box\', width: ancho, padding: relleno,');
    expect(apoyo).toContain('Teléfono de {ancho} px de ancho');
    // Fuera de esa muestra, ninguna historia fija un ancho de más de 320 px: es lo
    // que queda en un teléfono de 390 px sin los márgenes de la página y de la celda.
    let anchos = 0;
    for (const [id, fuente] of historias) {
      const fijos = [...fuente.matchAll(/\b(?:width|minWidth): (\d+)|(?<!<Telefono )\bancho=\{(\d+)\}/g)].map(m => Number(m[1] ?? m[2]));
      expect(fijos.filter(n => n > 320), id).toEqual([]);
      anchos += fijos.length;
    }
    expect(anchos).toBeGreaterThan(5);
    // El Encabezado va siempre en una muestra de teléfono: 375 px, y 320 el angosto.
    const encabezado = historias.get('Encabezado')!;
    expect(encabezado).not.toMatch(/maxWidth|ancho=\{\d+\}\s*>/);
    expect([...encabezado.matchAll(/telefono=\{(\d+)\}|<Telefono ancho=\{(\d+)\}/g)].map(m => Number(m[1] ?? m[2])))
      .toEqual([375, 375, 375, 375, 320, 375, 375, 375, 375]);
  });

  it('E14:S2 · la fila que se muestra deslizada lleva un nombre que se alcanza a ver', () => {
    // Abierta, la fila se corre 192 px: un nombre corto queda entero fuera de la
    // vista. La medida real también es del recorrido del compilado.
    const fila = historias.get('FilaDeLista')!;
    const abiertas = [...fila.matchAll(/<Deslizable nombre=(?:"([^"]+)"|\{(\w+)\}) alInicio \/>/g)].map(m => m[1] ?? m[2]);
    expect(abiertas).toEqual(['LARGO', 'LARGO']);
    expect(/^const LARGO = '([^']+)';$/m.exec(fila)![1]!.length).toBeGreaterThanOrEqual(26);
    expect([...fila.matchAll(/telefono=\{(\d+)\}/g)].map(m => m[1])).toEqual(['375', '375', '375']);
  });

  it('E14:S3 · el rótulo de la Tarjeta base dice la esquina que tiene la app', () => {
    const tarjeta = historias.get('Tarjeta')!;
    expect(tarjeta).toContain("const BASE = 'Inventario 7, n.º 1: la tarjeta blanca más usada de la app (93 veces; D310), con esquina de 16 px.");
    expect(tarjeta).not.toMatch(/esquina (?:de )?22/);
  });

  it('E14:T1 · el Botón no cita decisiones que hablan de otra cosa', () => {
    // D237 es de las pestañas y D290 del pizarrón de notas del viaje.
    expect(historias.get('Boton')).not.toMatch(/D237|D290/);
  });

  it('E14:T2 · lo que se lee no trae nombres del código', () => {
    let leidas = 0;
    for (const [id, fuente] of historias) {
      const todas = frases(fuente);
      expect(todas.filter(f => nombreDelCodigo.test(f)), id).toEqual([]);
      leidas += todas.length;
    }
    expect(leidas).toBeGreaterThan(300);
    for (const s of ['Es el encabezado de la app (AppHeader y AppHeaderBack), sin copiar.', 'las de la app (FilaDeslizable)',
      'dentro de la caja «title-card», sin copiar', 'tomadas del estilo que calcula el navegador', 'usa nombreDePila']) {
      expect(s).toMatch(nombreDelCodigo);
    }
    for (const s of ['PayMe · Catálogo de diseño', 'Tacos El Güero', 'Es el mismo encabezado que usa la app, sin copiar.', '«Relieve en todos.»',
      'el punto turquesa de «¿Cómo dividen?»', 'Inventario 9, n.º 1']) {
      expect(s).not.toMatch(nombreDelCodigo);
    }
    expect(frases("const a = 'Una frase de más de tres palabras'; const b = 'corto'; const c = <p>Otra frase bien larga aquí</p>;"))
      .toEqual(['Una frase de más de tres palabras', 'Otra frase bien larga aquí']);
    // Los nombres de los íconos sí son los del código, y la página lo dice.
    expect(historias.get('Iconos')).toContain('Los nombres van en inglés porque son los que usa el código.');
  });

  it('E14:T3 · el rótulo del Botón terciario dice de dónde toma el color', () => {
    const boton = historias.get('Boton')!;
    const terciario = /'terciario primario': \['propuesto', '([^']+)'\],/.exec(boton)![1]!;
    expect(terciario).toContain('Toma el turquesa oscuro que ese botón tiene al pie de Entrar, no el claro de su formato base');
    // Y es cierto en la hoja de la app: la base usa el claro y el pie de Entrar, el oscuro.
    const global = leer('src/styles/global.css');
    expect(/\n\.login-toggle \{\n[^}]*\n {2}color: var\(--teal\);/.test(global)).toBe(true);
    expect(/\n\.ingreso-pie \.login-toggle \{\n[^}]*\n {2}color: var\(--link\);/.test(global)).toBe(true);
    expect(leer('src/piezas/boton.css')).toMatch(/\.pz-boton--terciario\.pz-boton--primario \{\n[^}]*--pz-letra: var\(--link\);/);
  });
});

// e06 · C433C · H4. Las personas de los ejemplos son personajes del modo de
// ejemplo de la app: ningún nombre con apellido armado para el catálogo.
const PERSONAJES = [
  'Ana López', 'Luis Pérez', 'Diego Torres', 'Sofía Fernández', 'Leo Paz', 'Valentina Ríos', 'Carla Méndez', 'Pablo Núñez', 'Nicolás Salas',
];
// La única excepción: E14:S2 pide un nombre de 26 letras o más para la fila que
// se muestra deslizada, y el modo de ejemplo no tiene ninguno tan largo.
const NOMBRE_LARGO = 'Valentina Hernández Castillo';
// Dos o más palabras seguidas con mayúscula que no nombran a una persona:
// platos, lugares, una letra y comienzos de frase.
const NO_SON_PERSONAS = [
  'Con Inicio', 'Con Node', 'El Botón', 'Elegir Tacos', 'La Docena', 'Plus Jakarta Sans', 'Soltando Tacos', 'Soltar Pizza', 'Soltar Tacos',
  'Tacos El Güero', 'Tagliatelle Bolognese', 'Tomar Tacos',
];
// Nombres de pila corrientes: si aparece uno, tiene que ser el de un personaje.
const NOMBRES_DE_PILA = ['Alejandro', 'Andrea', 'Andrés', 'Antonio', 'Beatriz', 'Camila', 'Carla', 'Carlos', 'Daniel', 'Daniela', 'David', 'Diego',
  'Eduardo', 'Elena', 'Emilia', 'Emilio', 'Fernanda', 'Fernando', 'Gabriel', 'Gabriela', 'Héctor', 'Isabel', 'Javier', 'Jimena', 'Jorge', 'José',
  'Juan', 'Julia', 'Julián', 'Laura', 'Lucía', 'Luis', 'Manuel', 'Marcelo', 'Marcos', 'Mariana', 'Mario', 'Marta', 'Martina', 'María', 'Mateo',
  'Matías', 'Maximiliano', 'Miguel', 'Natalia', 'Nicolás', 'Pablo', 'Paula', 'Pedro', 'Rafael', 'Renata', 'Ricardo', 'Roberto', 'Rodrigo',
  'Sebastián', 'Sergio', 'Sofía', 'Valentina', 'Valeria', 'Ximena'];
const conMayusculas = /(?<!\p{L})\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+)+(?!\p{L})/gu;
function personasFueraDeLista(fuente: string): string[] {
  const deLosPersonajes = new Set(PERSONAJES.map(p => p.split(' ')[0]!));
  const conApellido = [...fuente.matchAll(conMayusculas)].map(m => m[0])
    .filter(n => ![...PERSONAJES, NOMBRE_LARGO, ...NO_SON_PERSONAS].includes(n));
  const dePila = NOMBRES_DE_PILA.filter(n => !deLosPersonajes.has(n) && new RegExp('(?<!\\p{L})' + n + '(?!\\p{L})', 'u').test(fuente));
  return [...new Set([...conApellido, ...dePila])];
}

describe('e06 · C433C · auditoría de la librería', () => {
  it('H4 · toda persona de los ejemplos es un personaje del modo de ejemplo de la app', () => {
    // Cada personaje existe en el modo de ejemplo, con ese nombre y ese apellido.
    const ejemplo = archivos(join('src', 'api', 'mock')).filter(r => !/\.test\.tsx?$/.test(r)).map(leer).join('\n');
    for (const personaje of PERSONAJES) {
      const [nombre, apellido] = personaje.split(' ');
      expect(ejemplo, personaje).toMatch(new RegExp(`'${nombre}', '${apellido}'|first_name: '${nombre}',\\s*last_name: '${apellido}'|'${personaje}'`));
    }
    // El nombre largo no existe en la app: es la excepción, una sola, y se dice.
    expect(ejemplo).not.toContain('Hernández');
    expect(NOMBRE_LARGO.length).toBeGreaterThanOrEqual(26);
    // Lo que se lee: las historias, el apoyo, la configuración, el instructivo y las piezas con sus pruebas.
    const leidos = [
      ...archivos('catalogo').filter(r => /^catalogo\/(?:historias|apoyo|\.storybook)\/|^catalogo\/README\.md$/.test(r.split('\\').join('/'))),
      ...archivos(join('src', 'piezas')),
    ];
    expect(leidos.length).toBeGreaterThan(100);
    // Si falla: una persona se nombra con un personaje de `PERSONAJES`; lo que no es
    // una persona (un plato, un lugar) se suma a `NO_SON_PERSONAS`.
    for (const ruta of leidos) expect(personasFueraDeLista(leer(ruta)), ruta).toEqual([]);
    const usados = new Set(leidos.flatMap(r => [...leer(r).matchAll(conMayusculas)].map(m => m[0])));
    for (const n of [...PERSONAJES, ...NO_SON_PERSONAS, NOMBRE_LARGO]) expect(usados.has(n), 'Sobra en la lista: ' + n).toBe(true);
    expect(leer(join('catalogo', 'historias', 'FilaDeLista.stories.tsx'))).toContain(`const LARGO = '${NOMBRE_LARGO}';`);
    // Sondas: los cinco nombres que encontró la auditoría, uno de pila y uno de la app que el catálogo no usa.
    for (const [frase, fuera] of [
      ["['Ana López', 'Jimena Ríos']", ['Jimena Ríos', 'Jimena']], ['nombre="Carla Soto"', ['Carla Soto']], ["'Sofía Mora'", ['Sofía Mora']],
      ['// como le pasa a Pablo Gil.', ['Pablo Gil']], ['<p>Elena Cruz</p>', ['Elena Cruz', 'Elena']], ['nombreDePila="Maximiliano"', ['Maximiliano']],
      ["'Juan López'", ['Juan López', 'Juan']], ["'Valentina Hernández Castro'", ['Valentina Hernández Castro']],
    ] as const) expect(personasFueraDeLista(frase), frase).toEqual(fuera);
    for (const frase of ["['Ana López', 'Luis Pérez']", 'Quitaste a Luis del viaje.', 'Tacos El Güero', "'Valentina Hernández Castillo'", 'Hola, Valentina']) {
      expect(personasFueraDeLista(frase), frase).toEqual([]);
    }
  });
});
