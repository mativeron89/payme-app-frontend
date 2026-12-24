/**
 * D237 · «lo último visto»: de quién es, cuándo se vacía, que lo igual no se
 * vuelve a dibujar, y dónde se puede leer (sólo pantallas que MUESTRAN).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CLAVES_DE_AMIGOS,
  CLAVES_DE_AVISOS,
  CLAVES_DE_MESAS,
  UltimoVisto,
  inerteSi,
  subioSinLeer,
  type ClaveUltimoVisto,
} from './ultimoVisto';

function conDueno(inicial: string | null) {
  const estado = { dueno: inicial };
  const cache = new UltimoVisto(() => estado.dueno);
  /** Pide y guarda en el acto, con la cuenta de ahora (el caso de siempre). */
  const guardarYa = <T>(clave: ClaveUltimoVisto, valor: T) => cache.guardar(cache.turno(), clave, valor)?.valor;
  const sinLeerYa = (n: number) => cache.registrarSinLeer(cache.turno(), n)?.valor;
  return { cache, estado, guardarYa, sinLeerYa };
}

describe('🔴 D265 · los viajes abiertos de Inicio, con la regla de T-01 y C-07', () => {
  const viaje = { viajes: [{ id: 'v-1', nombre: 'Cancún 2026' }], counts: { abiertos: 1, cerrados: 0 } };

  it('lo de una cuenta no lo ve otra, y una respuesta tardía de la anterior no se guarda', () => {
    const { cache, estado, guardarYa } = conDueno('A');
    guardarYa('inicio.viajesAbiertos', viaje);
    expect(cache.leer('inicio.viajesAbiertos')).toEqual(viaje);
    const turnoDeA = cache.turno();
    estado.dueno = 'B';
    expect(cache.leer('inicio.viajesAbiertos')).toBeUndefined();
    expect(cache.guardar(turnoDeA, 'inicio.viajesAbiertos', viaje)).toBeNull();
    expect(cache.leer('inicio.viajesAbiertos')).toBeUndefined();
  });

  it('C-07 · al cambiar la sesión se vacía con todo lo demás', () => {
    const { cache, estado, guardarYa } = conDueno('A');
    let avisar: () => void = () => undefined;
    cache.vigilarSesion((oyente) => { avisar = oyente; return () => undefined; });
    guardarYa('inicio.viajesAbiertos', viaje);
    estado.dueno = 'B';
    avisar();
    expect(cache.tamano()).toBe(0);
  });

  it('no es de las mesas: subir el sin leer no lo borra (los viajes se olvidan después de sus acciones)', () => {
    const { cache, guardarYa, sinLeerYa } = conDueno('A');
    sinLeerYa(1);
    guardarYa('inicio.viajesAbiertos', viaje);
    sinLeerYa(5);
    expect(cache.leer('inicio.viajesAbiertos')).toEqual(viaje);
    expect(CLAVES_DE_MESAS).not.toContain('inicio.viajesAbiertos');
  });
});

describe('D237 · lo último visto, en memoria y por cuenta', () => {
  it('sin nada guardado no hay nada', () => {
    const { cache } = conDueno('A');
    expect(cache.leer('inicio.mesasAbiertas')).toBeUndefined();
  });

  it('lo guardado con una cuenta se lee con esa cuenta', () => {
    const { cache, guardarYa } = conDueno('A');
    guardarYa('mesas.historial', [{ id: 1 }]);
    expect(cache.leer('mesas.historial')).toEqual([{ id: 1 }]);
  });

  it('🔴 si lo nuevo es IGUAL, devuelve el MISMO objeto de antes (React no vuelve a dibujar)', () => {
    const { cache, guardarYa } = conDueno('A');
    const primero = guardarYa('amigos.amigos', [{ id: 'x', nombre: 'Ana' }]);
    const igual = guardarYa('amigos.amigos', [{ id: 'x', nombre: 'Ana' }]);
    expect(igual).toBe(primero);
    const distinto = guardarYa('amigos.amigos', [{ id: 'x', nombre: 'Ana López' }]);
    expect(distinto).not.toBe(primero);
    expect(cache.leer('amigos.amigos')).toBe(distinto);
  });

  it('🔴 con otra cuenta adentro no se lee nada, y lo de la anterior se vacía', () => {
    const { cache, estado, guardarYa } = conDueno('A');
    guardarYa('inicio.mesasAbiertas', { mesas: ['PA-1'] });
    estado.dueno = 'B';
    expect(cache.leer('inicio.mesasAbiertas')).toBeUndefined();
    expect(cache.tamano()).toBe(0);
    // Y aunque vuelva la A, lo suyo ya no está.
    estado.dueno = 'A';
    expect(cache.leer('inicio.mesasAbiertas')).toBeUndefined();
  });

  it('🔴 sin sesión no se lee ni se guarda', () => {
    const { cache, estado, guardarYa } = conDueno('A');
    guardarYa('sinLeer', 3);
    estado.dueno = null;
    expect(cache.leer('sinLeer')).toBeUndefined();
    guardarYa('sinLeer', 5);
    expect(cache.tamano()).toBe(0);
  });

  it('🔴 al cambiar la sesión (cerrar, otra cuenta) se vacía solo', () => {
    const { cache, estado, guardarYa } = conDueno('A');
    let avisar: () => void = () => undefined;
    cache.vigilarSesion((oyente) => {
      avisar = oyente;
      return () => undefined;
    });
    guardarYa('amigos.grupos', ['Familia']);
    guardarYa('mesas.tusMesas', { mesas: [] });
    // Un refresco de tokens no cambia el dueño: no se vacía.
    avisar();
    expect(cache.tamano()).toBe(2);
    // Cerrar sesión.
    estado.dueno = null;
    avisar();
    expect(cache.tamano()).toBe(0);
  });

  it('olvidar borra sólo lo pedido; las listas de mesas y de amigos', () => {
    const { cache, guardarYa } = conDueno('A');
    for (const clave of [...CLAVES_DE_MESAS, ...CLAVES_DE_AMIGOS, ...CLAVES_DE_AVISOS, 'sinLeer', 'tarjetas.metodos'] as const) {
      guardarYa(clave, 1);
    }
    cache.olvidar(...CLAVES_DE_MESAS);
    for (const clave of CLAVES_DE_MESAS) expect(cache.leer(clave)).toBeUndefined();
    for (const clave of CLAVES_DE_AMIGOS) expect(cache.leer(clave)).toBe(1);
    for (const clave of CLAVES_DE_AVISOS) expect(cache.leer(clave)).toBe(1);
    expect(cache.leer('sinLeer')).toBe(1);
    expect(cache.leer('tarjetas.metodos')).toBe(1);
    // D293 · las visitas de viaje de Mesas también dependen de las mesas (ocultar la mesa de un recibo vuelve visita al ticket).
    // D1055 · el resumen de Estadísticas y la primera página de Pagos también: pagar o cerrar una mesa los cambia.
    expect(CLAVES_DE_MESAS).toEqual([
      'inicio.mesasAbiertas',
      'inicio.invitaciones',
      'mesas.tusMesas',
      'mesas.historial',
      'mesas.visitas',
      'estadisticas.resumen',
      'pagos.historial',
    ]);
    expect(CLAVES_DE_AMIGOS).toEqual(['amigos.amigos', 'amigos.grupos', 'amigos.solicitudes']);
    // D1055 · los avisos van aparte: no son de las mesas (su `toEqual` no cambia por ellos).
    expect(CLAVES_DE_AVISOS).toEqual(['avisos.lista']);
    expect(CLAVES_DE_MESAS).not.toContain('avisos.lista');
    expect(CLAVES_DE_MESAS).not.toContain('tarjetas.metodos');
  });

  it('D293 · después de crear, aceptar, salir o cerrar un viaje, también se olvidan las visitas de viaje de Mesas', () => {
    const fuente = readFileSync(new URL('./ultimoVisto.ts', import.meta.url), 'utf8');
    const cuerpo = fuente.slice(fuente.indexOf('export function olvidarLoDeViajes(): void {'));
    expect(cuerpo.slice(0, cuerpo.indexOf('\n}\n'))).toContain("ultimoVisto.olvidar('mesas.visitas');");
  });

  it('🔴 al llegar el sin leer: si SUBIÓ se borra lo de las mesas y los avisos, y nada más', () => {
    const { cache, guardarYa, sinLeerYa } = conDueno('A');
    expect(sinLeerYa(2)).toBe(2);
    for (const clave of [...CLAVES_DE_MESAS, ...CLAVES_DE_AMIGOS, ...CLAVES_DE_AVISOS, 'tarjetas.metodos'] as const) {
      guardarYa(clave, 1);
    }
    // Igual: no se toca nada.
    sinLeerYa(2);
    for (const clave of [...CLAVES_DE_MESAS, ...CLAVES_DE_AVISOS]) expect(cache.leer(clave)).toBe(1);
    // Bajó (se leyó un aviso): tampoco.
    sinLeerYa(1);
    for (const clave of [...CLAVES_DE_MESAS, ...CLAVES_DE_AVISOS]) expect(cache.leer(clave)).toBe(1);
    // Subió: lo de las mesas y (D1055) la lista de avisos se van; lo de Amigos y las tarjetas quedan.
    expect(sinLeerYa(3)).toBe(3);
    for (const clave of CLAVES_DE_MESAS) expect(cache.leer(clave)).toBeUndefined();
    expect(cache.leer('avisos.lista')).toBeUndefined();
    for (const clave of CLAVES_DE_AMIGOS) expect(cache.leer(clave)).toBe(1);
    expect(cache.leer('tarjetas.metodos')).toBe(1);
    expect(cache.leer('sinLeer')).toBe(3);
  });

  it('el sin leer que SUBE borra lo de las mesas; igual o menos, no', () => {
    expect(subioSinLeer(undefined, 4)).toBe(false);
    expect(subioSinLeer(2, 2)).toBe(false);
    expect(subioSinLeer(3, 1)).toBe(false);
    expect(subioSinLeer(2, 3)).toBe(true);
  });
});

describe('🔴 D1055 · Estadísticas, Pagos, Avisos y Tarjetas: lo de una cuenta no lo ve otra (criterio 5)', () => {
  const CLAVES_D1055: readonly ClaveUltimoVisto[] = ['estadisticas.resumen', 'pagos.historial', 'avisos.lista', 'tarjetas.metodos'];
  const deA: Readonly<Record<string, unknown>> = {
    'estadisticas.resumen': { clave: 'this_month', stats: { month: { spent_cents: 216500 } } },
    'pagos.historial': { pagos: [{ id: 'pago-de-A', amount_cents: 22425 }], hayMas: false },
    'avisos.lista': [{ id: 'aviso-de-A', body: 'Se cobró el faltante' }],
    'tarjetas.metodos': [{ id: 'pm-de-A', bank_name: 'Santander', last_four: '4532' }],
  };

  it('con la cuenta B adentro, ninguna de las cuatro devuelve lo de A, y una respuesta tardía de A no se guarda', () => {
    const { cache, estado, guardarYa } = conDueno('A');
    for (const clave of CLAVES_D1055) guardarYa(clave, deA[clave]);
    for (const clave of CLAVES_D1055) expect(cache.leer(clave), clave).toEqual(deA[clave]);
    const turnoDeA = cache.turno();
    estado.dueno = 'B';
    for (const clave of CLAVES_D1055) {
      expect(cache.leer(clave), clave).toBeUndefined();
      expect(cache.guardar(turnoDeA, clave, deA[clave]), clave).toBeNull();
      expect(cache.leer(clave), clave).toBeUndefined();
    }
    expect(cache.tamano()).toBe(0);
  });

  it('cerrar sesión las vacía, y lo que pidió A antes no llega después de entrar B', () => {
    const { cache, cambiarA, guardarYa } = conSesion('A');
    for (const clave of CLAVES_D1055) guardarYa(clave, deA[clave]);
    const turnoDeA = cache.turno();
    cambiarA(null);
    expect(cache.tamano()).toBe(0);
    cambiarA('B');
    for (const clave of CLAVES_D1055) expect(cache.guardar(turnoDeA, clave, deA[clave]), clave).toBeNull();
    expect(cache.tamano()).toBe(0);
  });
});

/** Con la sesión enganchada, como en la app (`AuthProvider`). */
function conSesion(inicial: string | null) {
  const r = conDueno(inicial);
  let avisar: () => void = () => undefined;
  r.cache.vigilarSesion((oyente) => {
    avisar = oyente;
    return () => undefined;
  });
  const cambiarA = (dueno: string | null) => {
    r.estado.dueno = dueno;
    avisar();
  };
  return { ...r, cambiarA };
}

describe('🔴 T-01 · la respuesta tardía de otra cuenta no se guarda ni se muestra', () => {
  it('A pide, cierra sesión, entra B y recién ahí llega lo de A: B no lo ve', () => {
    const { cache, cambiarA, guardarYa } = conSesion('A');
    guardarYa('amigos.grupos', ['Familia de A']);
    const deA = cache.turno();
    cambiarA(null);
    cambiarA('B');
    expect(cache.esDeAhora(deA)).toBe(false);
    expect(cache.guardar(deA, 'amigos.amigos', [{ id: 'amiga-de-A' }])).toBeNull();
    expect(cache.leer('amigos.amigos')).toBeUndefined();
    expect(cache.tamano()).toBe(0);
    // Lo que pide B sí se guarda.
    expect(guardarYa('amigos.amigos', [{ id: 'amigo-de-B' }])).toEqual([{ id: 'amigo-de-B' }]);
    expect(cache.leer('amigos.amigos')).toEqual([{ id: 'amigo-de-B' }]);
  });

  it('lo mismo con nada guardado todavía de A', () => {
    const { cache, cambiarA } = conSesion('A');
    const deA = cache.turno();
    cambiarA(null);
    cambiarA('B');
    expect(cache.guardar(deA, 'inicio.mesasAbiertas', { mesas: ['PA-1'] })).toBeNull();
    expect(cache.leer('inicio.mesasAbiertas')).toBeUndefined();
    expect(cache.tamano()).toBe(0);
  });

  it('lo mismo si la sesión cambió sin aviso (otra pestaña del navegador)', () => {
    const { cache, estado, guardarYa } = conDueno('A');
    guardarYa('mesas.historial', [{ id: 'pago-de-A' }]);
    const deA = cache.turno();
    estado.dueno = 'B';
    expect(cache.guardar(deA, 'mesas.historial', [{ id: 'otro-pago-de-A' }])).toBeNull();
    expect(cache.leer('mesas.historial')).toBeUndefined();
  });

  it('🔴 un «vaciar» en el medio: lo pedido antes no se guarda, aunque sea la misma cuenta', () => {
    const { cache, guardarYa } = conDueno('A');
    guardarYa('mesas.historial', [{ id: 1 }]);
    const antes = cache.turno();
    cache.vaciar();
    expect(cache.esDeAhora(antes)).toBe(false);
    expect(cache.guardar(antes, 'mesas.historial', [{ id: 2 }])).toBeNull();
    expect(cache.registrarSinLeer(antes, 9)).toBeNull();
    expect(cache.leer('mesas.historial')).toBeUndefined();
    expect(cache.leer('sinLeer')).toBeUndefined();
    // Lo pedido después del vaciar, sí.
    expect(guardarYa('mesas.historial', [{ id: 3 }])).toEqual([{ id: 3 }]);
  });

  it('el sin leer tardío de A no borra lo de las mesas de B', () => {
    const { cache, cambiarA, guardarYa, sinLeerYa } = conSesion('A');
    sinLeerYa(1);
    const deA = cache.turno();
    cambiarA('B');
    sinLeerYa(5);
    guardarYa('mesas.tusMesas', { mesas: ['PA-B'] });
    expect(cache.registrarSinLeer(deA, 9)).toBeNull();
    expect(cache.leer('mesas.tusMesas')).toEqual({ mesas: ['PA-B'] });
    expect(cache.leer('sinLeer')).toBe(5);
  });

  it('🔴 lo que B ya pidió llega aunque la memoria tuviera todavía lo de A: su pantalla no queda esperando', () => {
    const { cache, estado, guardarYa } = conDueno('A');
    guardarYa('amigos.grupos', ['Familia de A']);
    estado.dueno = 'B';
    const primero = cache.turno();
    const segundo = cache.turno();
    expect(cache.guardar(primero, 'amigos.amigos', ['amigo de B'])?.valor).toEqual(['amigo de B']);
    // El primero soltó lo de A; el segundo pedido de B también llega.
    expect(cache.guardar(segundo, 'amigos.grupos', ['Familia de B'])?.valor).toEqual(['Familia de B']);
    expect(cache.leer('amigos.grupos')).toEqual(['Familia de B']);
  });
});

const FUENTES = import.meta.glob('../**/*.{ts,tsx}', {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>;

describe('🔴 D237 · guardas: memoria sola, y sólo para mostrar', () => {
  it('el módulo no toca localStorage, sessionStorage ni IndexedDB', () => {
    const codigo = FUENTES['./ultimoVisto.ts']!.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(codigo).not.toMatch(/localStorage|sessionStorage|indexedDB|IDB/);
  });

  /**
   * C334D · e06:F01 · las pantallas de D1055 guardan en memoria tarjetas (banco o marca y últimos 4), avisos, pagos y el
   * resumen de consumo: tampoco ellas pueden escribirlos en el almacenamiento del navegador. Sin contar comentarios.
   */
  it.each([
    '../components/CardsPanel.tsx',
    '../screens/AvisosScreen.tsx',
    '../screens/PagosScreen.tsx',
    '../screens/EstadisticasScreen.tsx',
  ])('🔴 D1055 · %s no toca localStorage, sessionStorage ni IndexedDB', (ruta) => {
    const fuente = FUENTES[ruta];
    expect(fuente, ruta).toBeDefined();
    const codigo = fuente!.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(codigo, ruta).not.toMatch(/localStorage|sessionStorage|indexedDB|\bIDB/);
  });

  /**
   * Los ÚNICOS archivos que leen lo último visto. Son pantallas que muestran
   * listas; ninguno es un camino de acción (pagar, cerrar la mesa, aceptar,
   * rechazar, unirse), que piden lo suyo. Sumar uno es un acto explícito: hay
   * que agregarlo acá y explicar por qué no es una acción.
   */
  const LECTORES = [
    // D1055 · Tarjetas, Avisos, Estadísticas y Pagos muestran; sus botones quedan inertes mientras lo que se ve es de
    // la memoria (Avisos y Tarjetas), y cada acción pide lo suyo.
    '../components/CardsPanel.tsx',
    '../components/useSinLeer.ts',
    '../screens/AvisosScreen.tsx',
    '../screens/EstadisticasScreen.tsx',
    '../screens/HomeScreen.tsx',
    '../screens/InvitacionEnInicio.tsx',
    '../screens/MesasScreen.tsx',
    '../screens/PagosScreen.tsx',
    '../screens/SocialScreen.tsx',
  ];

  it('sólo estos archivos leen lo último visto', () => {
    const lectores = Object.entries(FUENTES)
      .filter(([ruta]) => !/\.test\.tsx?$/.test(ruta) && ruta !== './ultimoVisto.ts')
      .filter(([, codigo]) => /ultimoVisto\.leer\s*[<(]/.test(codigo))
      .map(([ruta]) => ruta)
      .sort();
    expect(lectores).toEqual(LECTORES);
  });

  /**
   * T-01 · en cada lector, el turno se saca ANTES de pedir (la línea siguiente
   * es el pedido) y es lo que se le pasa a `guardar`/`registrarSinLeer`. Sacarlo
   * dentro del `.then` volvería a tomar la cuenta de cuando llega la respuesta.
   */
  /**
   * D271 · los `guardar` de más que usan el turno de otro, declarados uno por uno: Inicio guarda con el MISMO turno la
   * lista de viajes y, de esa misma cadena, los restaurantes pendientes de sus viajes (si cambió la cuenta o la
   * generación, no se guarda ninguno). Cualquier otro `guardar` sin su propio turno sigue rompiendo esta guarda.
   */
  const GUARDADOS_DE_MAS: Readonly<Record<string, number>> = { '../screens/HomeScreen.tsx': 1 };

  it('🔴 T-01 · cada lector saca el turno justo antes de pedir y guarda con ese turno', () => {
    for (const ruta of LECTORES) {
      const lineas = FUENTES[ruta]!.split('\n');
      const turnos = lineas.flatMap((l, i) => (l.includes('ultimoVisto.turno()') ? [i] : []));
      const guardados = lineas.filter((l) => /ultimoVisto\.(guardar|registrarSinLeer)\s*[<(]/.test(l));
      const dondeGuarda = lineas.flatMap((l, i) => (/ultimoVisto\.(guardar|registrarSinLeer)\s*[<(]/.test(l) ? [i] : []));
      expect(turnos.length, ruta).toBeGreaterThan(0);
      expect(guardados.length - turnos.length, ruta).toBe(GUARDADOS_DE_MAS[ruta] ?? 0);
      // Ningún `guardar` antes del primer turno, y ningún turno sin un `guardar` antes del turno siguiente.
      expect(dondeGuarda[0], ruta).toBeGreaterThan(turnos[0]!);
      turnos.forEach((i, k) => {
        const fin = turnos[k + 1] ?? lineas.length;
        expect(dondeGuarda.some((g) => g > i && g < fin), `${ruta}:${i + 1} · un turno que no guarda`).toBe(true);
      });
      for (const i of turnos) {
        expect(lineas[i]!.trim(), ruta).toBe('const turno = ultimoVisto.turno();');
        const siguiente = lineas.slice(i + 1).find((l) => l.trim() !== '' && !l.trim().startsWith('//'))!;
        expect(siguiente.trim(), `${ruta}:${i + 2}`).toMatch(/^(return )?(api\b|void Promise\.all\(|traerHistorialCompleto\()/);
      }
      for (const l of guardados) expect(l, ruta).toMatch(/ultimoVisto\.(guardar|registrarSinLeer)(<[^>]+>)?\(turno, /);
    }
  });

  it('🔴 T-01 · un error tardío de otra cuenta tampoco borra ni muestra nada: cada `catch` que olvida, primero mira el turno', () => {
    let vistos = 0;
    for (const ruta of LECTORES) {
      const lineas = FUENTES[ruta]!.split('\n');
      lineas.forEach((l, i) => {
        if (!/\.catch\(\(\) => \{\s*$/.test(l)) return;
        const fin = lineas.findIndex((x, j) => j > i && x.trim() === '});');
        const cuerpo = lineas.slice(i + 1, fin).filter((x) => x.trim() !== '' && !x.trim().startsWith('//'));
        if (!cuerpo.some((x) => x.includes('ultimoVisto.olvidar('))) return;
        vistos += 1;
        expect(cuerpo[0]!.trim(), `${ruta}:${i + 2}`).toBe('if (!ultimoVisto.esDeAhora(turno)) return;');
      });
    }
    // Inicio, invitaciones, tus mesas, historial, amigos, grupos, (D265) los viajes abiertos de Inicio, (D293) los
    // restaurantes de viaje de Mesas y (D1055) el resumen de Estadísticas, la primera página de Pagos, la lista de
    // Avisos, las tarjetas y las solicitudes de amistad.
    expect(vistos).toBe(13);
  });

  it('ni la mesa, ni el alta, ni la cámara lo leen', () => {
    // D1055 · Avisos salió de esta lista: muestra lo último visto, con la lista inerte hasta que llega la respuesta.
    for (const ruta of ['../screens/MesaScreen.tsx', '../screens/CreateMesaFlow.tsx', '../screens/JoinMesaScreen.tsx']) {
      expect(FUENTES[ruta], ruta).toBeDefined();
      expect(FUENTES[ruta], ruta).not.toMatch(/ultimoVisto\.leer|ultimoVisto\.guardar/);
    }
  });
});

/** El cuerpo de una función de un componente (de su firma hasta el `}` de su sangría). */
function cuerpoDe(ruta: string, firma: string): string {
  const fuente = FUENTES[ruta]!;
  const desde = fuente.indexOf(firma);
  if (desde < 0) return '';
  const sangria = fuente.slice(fuente.lastIndexOf('\n', desde) + 1, desde);
  const fin = fuente.indexOf(`\n${sangria}}\n`, desde);
  return fuente.slice(desde, fin < 0 ? undefined : fin);
}

describe('🔴 D1055 · lo último visto en Estadísticas, Pagos, Avisos y Tarjetas', () => {
  it('inerteSi pone y saca `inert` en el elemento (lo usa la ref desde el primer cuadro)', () => {
    const el = { inert: false } as unknown as HTMLElement;
    inerteSi(true)(el);
    expect(el.inert).toBe(true);
    inerteSi(false)(el);
    expect(el.inert).toBe(false);
    expect(() => inerteSi(true)(null)).not.toThrow();
  });

  it('criterio 2 · Estadísticas muestra lo guardado sólo si es del período elegido', () => {
    const fuente = FUENTES['../screens/EstadisticasScreen.tsx']!;
    const usos = fuente.match(/resumenDelPeriodo\(clave\)/g) ?? [];
    // El estado inicial y cada carga pasan por la misma lectura, que compara la clave del período.
    expect(usos.length).toBeGreaterThanOrEqual(2);
    expect(cuerpoDe('../screens/EstadisticasScreen.tsx', 'function resumenDelPeriodo(')).toMatch(/\.clave === clave \? .*\.stats : null/);
    expect(fuente).toMatch(/ultimoVisto\.guardar<ResumenGuardado>\(turno, 'estadisticas\.resumen', \{ clave, stats: s \}\)/);
  });

  it('criterio 6 · Avisos olvida su lista después de cada acción', () => {
    const ruta = '../screens/AvisosScreen.tsx';
    for (const firma of [
      'async function borrarUna(',
      'async function borrarTodas(',
      'async function markAll(',
      'async function openNotification(',
      'async function responderInvitacionAViaje(',
      'function aceptarInvitacion(',
    ]) {
      expect(cuerpoDe(ruta, firma), firma).toContain('olvidarLoDeAvisos();');
    }
  });

  it('criterio 6 · Tarjetas olvida después de hacer principal, quitar y guardar una', () => {
    const ruta = '../components/CardsPanel.tsx';
    for (const firma of ['async function setDefault(', 'async function removePm(', 'async function addCard(']) {
      expect(cuerpoDe(ruta, firma), firma).toContain("ultimoVisto.olvidar('tarjetas.metodos');");
    }
  });

  it('🔴 «nunca para botones que hacen algo»: con lo de la memoria, Avisos y Tarjetas quedan inertes', () => {
    const avisos = FUENTES['../screens/AvisosScreen.tsx']!;
    expect(avisos).toMatch(/<div className="avisos-actions" ref=\{inerteSi\(deMemoria\)\}/);
    expect(avisos).toMatch(/className=\{`inv-card[^`]*`\}\s+ref=\{inerteSi\(deMemoria && !falloLista\)\}/);
    expect(avisos).toMatch(/<div className="avisos-lista" ref=\{inerteSi\(deMemoria\)\} aria-busy=\{\(deMemoria && !falloLista\) \|\| undefined\}>/);
    const tarjetas = FUENTES['../components/CardsPanel.tsx']!;
    expect(tarjetas.match(/ref=\{inerteSi\(deMemoria\)\}/g)?.length).toBe(4);
    expect(tarjetas).toMatch(/className="pm-row" ref=\{inerteSi\(deMemoria\)\} aria-busy=\{\(deMemoria && !falloLista\) \|\| undefined\}>/);
    // La copia se suelta al revalidar. D1273: ante error se conserva inerte, con reintento fuera de la lista.
    expect(cuerpoDe('../screens/AvisosScreen.tsx', 'function load(')).toMatch(/setDeMemoria\(false\)[\s\S]*setDeMemoria\(false\)/);
    expect(cuerpoDe('../components/CardsPanel.tsx', 'function loadPms(')).toMatch(/setDeMemoria\(false\)[\s\S]*setDeMemoria\(false\)/);
  });

  it('D.4 · «Cargando mesa…» y «Cargando avisos…» son una línea neutra que espera 300 ms, sin texto nuevo', () => {
    const mesa = FUENTES['../screens/MesaScreen.tsx']!;
    expect(mesa).toContain('useEsperaVisible(mesa === null && errorDeCarga === null)');
    expect(mesa).toMatch(/<div className="sk-neutro" aria-busy="true" aria-label=\{t\('Cargando mesa…'\)\}>/);
    expect(mesa).not.toMatch(/className="loading"[^>]*>\s*\{t\('Cargando mesa…'\)\}/);
    const avisos = FUENTES['../screens/AvisosScreen.tsx']!;
    expect(avisos).toContain('useEsperaVisible(notifs === null)');
    expect(avisos).toMatch(/<div className="sk-neutro" aria-busy="true" aria-label=\{t\('Cargando avisos…'\)\}>/);
    expect(avisos).not.toContain("<div className=\"loading\">{t('Cargando avisos…')}</div>");
  });
});
