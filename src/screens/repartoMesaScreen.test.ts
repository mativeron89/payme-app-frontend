import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * D1031 · C353 · P1 · criterio 17 y §6.5, por AST (como `corteGuard.test.ts` para `api.lockItems`): esta suite
 * no tiene librería de render, así que se afirma la FORMA del código, que es más débil que ejecutarlo, y queda
 * dicho. El e2e de la pantalla llega con P2.
 *
 *   1. `api.repartirPlato` sólo se llama detrás de `CORTE.pagosCortados`, en cualquier archivo de la app.
 *      En P1 nadie lo llama todavía; el verificador se prueba además con un caso guardado y uno sin guarda.
 *   2. `MesaScreen` lee el padrón (`api.getReparto`) sólo cuando `repartoAplicaSinLectura` lo permite, y le
 *      pasa `pagosCortados: CORTE.pagosCortados`.
 *   3. Costo (criterio 4): la lectura depende de la clave de «lo mío sin pagar», no del objeto de la mesa que
 *      cambia en cada sondeo de 10 s.
 *   4. Sin storage (criterio 8): ni el módulo del reparto ni la lectura tocan localStorage, sessionStorage ni IndexedDB.
 */

const FUENTES = import.meta.glob(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>;

function arbol(nombre: string, fuente: string): ts.SourceFile {
  return ts.createSourceFile(nombre, fuente, ts.ScriptTarget.Latest, true, nombre.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

function* recorrer(n: ts.Node): Generator<ts.Node> {
  yield n;
  for (const h of n.getChildren()) yield* recorrer(h);
}

function esLlamadaA(n: ts.Node, sf: ts.SourceFile, objeto: string, metodo: string): n is ts.CallExpression {
  return ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)
    && n.expression.name.text === metodo && n.expression.expression.getText(sf) === objeto;
}

const mencionaElCorte = (texto: string) => /\bCORTE\.pagosCortados\b/.test(texto);

/**
 * Una llamada está guardada si (a) algún `if` que la contiene en su rama verdadera tiene una condición que
 * exige `CORTE.pagosCortados` (sin negarlo), o (b) en algún bloque que la contiene, una sentencia anterior es
 * `if (!CORTE.pagosCortados ...) return;`.
 */
function guardada(llamada: ts.Node, sf: ts.SourceFile): boolean {
  let hijo: ts.Node = llamada;
  for (let p: ts.Node | undefined = llamada.parent; p; hijo = p, p = p.parent) {
    if (ts.isIfStatement(p) && p.thenStatement === hijo) {
      const cond = p.expression.getText(sf);
      if (mencionaElCorte(cond) && !/!\s*CORTE\.pagosCortados/.test(cond)) return true;
    }
    if (ts.isBlock(p) || ts.isSourceFile(p)) {
      const sentencias = (p as ts.Block).statements;
      const indice = sentencias.indexOf(hijo as ts.Statement);
      for (const s of sentencias.slice(0, Math.max(0, indice))) {
        if (ts.isIfStatement(s) && /!\s*CORTE\.pagosCortados/.test(s.expression.getText(sf))
            && /^\{?\s*return\b/.test(s.thenStatement.getText(sf))) return true;
      }
    }
  }
  return false;
}

function llamadasSinGuarda(nombre: string, fuente: string): string[] {
  const sf = arbol(nombre, fuente);
  return [...recorrer(sf)]
    .filter((n) => esLlamadaA(n, sf, 'api', 'repartirPlato'))
    .filter((n) => !guardada(n, sf))
    .map((n) => `${nombre}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`);
}

describe('C353 · criterio 17 · api.repartirPlato sólo bajo CORTE.pagosCortados', () => {
  it('control del verificador: una llamada guardada pasa; sin guarda, con la guarda negada o sólo en el else, no', () => {
    const guardadaConIf = 'async function f() { if (CORTE.pagosCortados && ok) { await api.repartirPlato(c, b); } }';
    const guardadaConReturn = 'async function f() { if (!CORTE.pagosCortados) return; await api.repartirPlato(c, b); }';
    expect(llamadasSinGuarda('a.ts', guardadaConIf)).toEqual([]);
    expect(llamadasSinGuarda('b.ts', guardadaConReturn)).toEqual([]);
    expect(llamadasSinGuarda('c.ts', 'async function f() { await api.repartirPlato(c, b); }')).toEqual(['c.ts:1']);
    expect(llamadasSinGuarda('d.ts', 'async function f() { if (!CORTE.pagosCortados) { await api.repartirPlato(c, b); } }')).toEqual(['d.ts:1']);
    expect(llamadasSinGuarda('e.ts', 'async function f() { if (CORTE.pagosCortados) {} else { await api.repartirPlato(c, b); } }')).toEqual(['e.ts:1']);
  });

  it('🔴 ninguna llamada de la app a api.repartirPlato queda fuera del corte', () => {
    const archivos = Object.keys(FUENTES).filter((r) => !r.startsWith('/src/api/'));
    expect(archivos.length).toBeGreaterThan(50);
    const sinGuarda = archivos.flatMap((r) => llamadasSinGuarda(r, FUENTES[r]!));
    expect(sinGuarda).toEqual([]);
  });
});

describe('C353 · §6.5 · MesaScreen lee el padrón sólo cuando corresponde', () => {
  const RUTA = '/src/screens/MesaScreen.tsx';
  const fuente = FUENTES[RUTA]!;
  const sf = arbol(RUTA, fuente);
  const lecturas = [...recorrer(sf)].filter((n) => esLlamadaA(n, sf, 'api', 'getReparto') && efectoDe(n));

  /** El `useEffect` que contiene la lectura. */
  function efectoDe(n: ts.Node): ts.CallExpression | undefined {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
      if (ts.isCallExpression(p) && p.expression.getText(sf) === 'useEffect') return p;
    }
    return undefined;
  }

  it('hay exactamente una lectura, dentro de un efecto', () => {
    expect(lecturas).toHaveLength(1);
    expect(efectoDe(lecturas[0]!)).toBeDefined();
  });

  it('🔴 el efecto sale antes de leer si no aplica, y el contexto lleva pagosCortados: CORTE.pagosCortados', () => {
    const efecto = efectoDe(lecturas[0]!)!;
    const cuerpo = efecto.arguments[0]!.getText(sf);
    expect(cuerpo.indexOf('if (!leeReparto')).toBeGreaterThanOrEqual(0);
    expect(cuerpo.indexOf('if (!leeReparto')).toBeLessThan(cuerpo.indexOf('api.getReparto('));
    const definicion = [...recorrer(sf)].find(
      (n): n is ts.VariableDeclaration => ts.isVariableDeclaration(n) && n.name.getText(sf) === 'leeReparto',
    );
    expect(definicion, 'no se encontró leeReparto').toBeDefined();
    const init = definicion!.initializer!.getText(sf);
    expect(init).toMatch(/repartoAplicaSinLectura\(/);
    expect(init).toMatch(/pagosCortados:\s*CORTE\.pagosCortados/);
    expect(init).toMatch(/\bejemplo\b/);
    expect(init).toMatch(/\binvitacionPendiente\b/);
    expect(init).toMatch(/\bisGuest\b/);
  });

  it('🔴 criterio 4 · costo: el efecto depende de la cantidad de personas, de la clave de lo mío y del código, nunca del objeto de la mesa', () => {
    const efecto = efectoDe(lecturas[0]!)!;
    const deps = efecto.arguments[1];
    expect(deps && ts.isArrayLiteralExpression(deps)).toBe(true);
    const nombres = (deps as ts.ArrayLiteralExpression).elements.map((e) => e.getText(sf)).sort();
    expect(nombres).toEqual(['cantidadReparto', 'cerradaParaReparto', 'claveReparto', 'code', 'leeReparto', 'session?.principal_id']);
    const clave = [...recorrer(sf)].find(
      (n): n is ts.VariableDeclaration => ts.isVariableDeclaration(n) && n.name.getText(sf) === 'claveReparto',
    );
    expect(clave?.initializer?.getText(sf)).toMatch(/claveDeAsignaciones\(mesa\.items\)/);
  });

  it('la respuesta se descarta si cambió la identidad o llegó otra lectura después (fail-closed entre cuentas)', () => {
    const cuerpo = efectoDe(lecturas[0]!)!.arguments[0]!.getText(sf);
    expect(cuerpo).toMatch(/identityEpochRef\.current\.capture\(\)/);
    expect(cuerpo).toMatch(/identityEpochRef\.current\.isCurrent\(/);
    expect(cuerpo).toMatch(/repartoLecturaRef\.current === lectura/);
    // Ninguna lectura vieja sobrevive a otra cuenta o a otra mesa: el reinicio va atado a la identidad.
    expect(fuente).toMatch(/useEffect\(\(\) => \{\s*repartoNoAplicaRef\.current = false;\s*repartoLecturaRef\.current \+= 1;\s*setReparto\(REPARTO_INACTIVO\);\s*\}, \[guestToken, code, session\?\.principal_id\]\);/);
  });

  it('el éxito y el rechazo comprueban la vigencia antes de cambiar el estado', () => {
    const nodos = [...recorrer(efectoDe(lecturas[0]!)!)];
    for (const metodo of ['then', 'catch']) {
      const llamada = nodos.find((n): n is ts.CallExpression => ts.isCallExpression(n)
        && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === metodo);
      const fn = llamada?.arguments[0];
      if (!fn || !ts.isArrowFunction(fn) || !ts.isBlock(fn.body)) throw new Error(metodo);
      const guarda = fn.body.statements[0];
      if (!guarda || !ts.isIfStatement(guarda)) throw new Error(metodo);
      expect(guarda.expression.getText(sf)).toBe(metodo === 'then' ? 'vigente()' : '!vigente()');
      expect(guarda.thenStatement.getText(sf)).toMatch(metodo === 'then' ? /^setReparto\(/ : /^return;/);
    }
    expect(nodos.some(n => ts.isPrefixUnaryExpression(n) && n.operator === ts.SyntaxKind.PlusPlusToken
      && n.operand.getText(sf) === 'repartoLecturaRef.current')).toBe(true);
  });

  it('la lectura usa la identidad y la invitación efectivas y App remonta al cambiar de cuenta', () => {
    const llamada = [...recorrer(sf)].find((n): n is ts.CallExpression => ts.isCallExpression(n)
      && n.expression.getText(sf) === 'repartoAplicaSinLectura');
    const contexto = llamada?.arguments[0];
    if (!contexto || !ts.isObjectLiteralExpression(contexto)) throw new Error('contexto');
    for (const nombre of ['isGuest', 'invitacionPendiente']) {
      expect(contexto.properties.some(p => ts.isShorthandPropertyAssignment(p) && p.name.text === nombre)).toBe(true);
    }
    const app = arbol('App.tsx', FUENTES['/src/App.tsx']!);
    const guia = [...recorrer(app)].find((n): n is ts.JsxOpeningElement => ts.isJsxOpeningElement(n) && n.tagName.getText(app) === 'GuiaProvider');
    const key = guia?.attributes.properties.find(p => ts.isJsxAttribute(p) && p.name.getText(app) === 'key');
    expect(key?.getText(app)).toBe('key={`${session.principal_id}:${session.family_id}`}');
  });

  it('🔴 criterio 8 · sin storage: ni la lectura ni los módulos del reparto tocan localStorage, sessionStorage ni IndexedDB', () => {
    const cuerpo = efectoDe(lecturas[0]!)!.getText(sf);
    const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const texto of [cuerpo, FUENTES['/src/api/reparto.ts']!, FUENTES['/src/screens/repartoView.ts']!]) {
      expect(texto).toBeTruthy();
      expect(sinComentarios(texto)).not.toMatch(/localStorage|sessionStorage|indexedDB/i);
    }
  });
});
