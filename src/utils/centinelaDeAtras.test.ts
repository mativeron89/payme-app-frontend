import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * D1053 · el «atrás» del sistema (gesto de borde de iOS, botón Atrás) con una hoja abierta o con platos sin guardar.
 *
 * Se prueba el módulo REAL contra un historial de mentira que se comporta como el del navegador en lo que importa:
 * `pushState` corta lo de adelante, `go(n)` es ASÍNCRONO (el traslado y su `popstate` llegan después, cuando la prueba
 * llama a `recorrer`) y `history.state` es el de la entrada en la que se está. El `popstate` lo atiende el router
 * (`atenderPopstate` antes de re-rutear); acá se llama igual, y lo que devuelve es si el router se queda quieto.
 */

interface Entrada { url: string; state: unknown }

function navegador(inicial = '/mesa/PA-1') {
  const entradas: Entrada[] = [{ url: inicial, state: null }];
  let i = 0;
  const pedidos: number[] = [];
  const copia = (s: unknown) => (s === undefined ? null : structuredClone(s));
  const history = {
    get state() { return entradas[i]!.state; },
    get length() { return entradas.length; },
    pushState: vi.fn((s: unknown, _t: string, u?: string | null) => {
      entradas.splice(i + 1);
      entradas.push({ url: u ?? entradas[i]!.url, state: copia(s) });
      i += 1;
    }),
    replaceState: vi.fn((s: unknown, _t: string, u?: string | null) => {
      entradas[i] = { url: u ?? entradas[i]!.url, state: copia(s) };
    }),
    go: vi.fn((n: number) => { pedidos.push(n); }),
    back: vi.fn(() => { pedidos.push(-1); }),
  };
  const url = () => new URL(entradas[i]!.url, 'http://localhost');
  vi.stubGlobal('window', {
    history,
    location: {
      get pathname() { return url().pathname; },
      get search() { return url().search; },
      get hash() { return url().hash; },
      assign: vi.fn(),
      replace: vi.fn(),
    },
    dispatchEvent: () => true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
  const vaciar = () => new Promise((r) => { setTimeout(r, 0); });
  return {
    history,
    url: () => entradas[i]!.url,
    urls: () => entradas.map((e) => e.url),
    indice: () => i,
    vaciar,
    /** El navegador hace los traslados que la app pidió (`go`/`back`) y avisa cada uno con su `popstate`. */
    async recorrer(atender: () => boolean): Promise<boolean[]> {
      const vistos: boolean[] = [];
      await vaciar();
      while (pedidos.length > 0) {
        const n = pedidos.shift()!;
        i = Math.min(entradas.length - 1, Math.max(0, i + n));
        vistos.push(atender());
        await vaciar();
      }
      return vistos;
    },
    /** La persona aprieta Atrás (o hace el gesto de borde). */
    atras(atender: () => boolean): boolean {
      i = Math.max(0, i - 1);
      return atender();
    },
    adelante(atender: () => boolean): boolean {
      i = Math.min(entradas.length - 1, i + 1);
      return atender();
    },
  };
}

async function modulo() {
  return import('./centinelaDeAtras');
}

beforeEach(() => { vi.resetModules(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('D1053 · I1 · abrir suma exactamente una entrada y cerrar deja el historial como estaba', () => {
  it('apilar empuja UNA entrada con la misma URL; soltar la baja y queda en la entrada de antes', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, centinelasEnElHistorial } = await modulo();
    const soltar = apilarCentinela(() => undefined);
    expect(b.history.pushState).toHaveBeenCalledTimes(1);
    expect(b.urls()).toEqual(['/mesa/PA-1', '/mesa/PA-1']);
    expect(centinelasEnElHistorial()).toBe(1);
    soltar();
    // El popstate de la bajada es propio: el router no re-rutea.
    expect(await b.recorrer(atenderPopstate)).toEqual([true]);
    expect(b.indice()).toBe(0);
    expect(centinelasEnElHistorial()).toBe(0);
  });

  it('I5 · abrir y cerrar tres veces no acumula entradas muertas: el largo del historial queda en base + 1', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate } = await modulo();
    for (let vez = 0; vez < 3; vez += 1) {
      const soltar = apilarCentinela(() => undefined);
      soltar();
      await b.recorrer(atenderPopstate);
      expect(b.indice()).toBe(0);
    }
    expect(b.history.length).toBe(2);
  });

  it('sin `window` (pruebas de nodo, como useHojaModal.test.ts) apilar no hace nada', async () => {
    const { apilarCentinela } = await modulo();
    expect(() => apilarCentinela(() => undefined)()).not.toThrow();
  });
});

describe('D1053 · I2/I3 · «atrás» con un centinela', () => {
  it('I2 · lo entrega al dueño UNA vez y el router no cambia de pantalla', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, centinelasEnElHistorial } = await modulo();
    const alAtras = vi.fn();
    apilarCentinela(alAtras);
    expect(b.atras(atenderPopstate)).toBe(true);
    expect(alAtras).toHaveBeenCalledTimes(1);
    expect(b.url()).toBe('/mesa/PA-1');
    expect(centinelasEnElHistorial()).toBe(0);
  });

  it('I3 · si el dueño sigue (platos sin guardar), el centinela se vuelve a armar y otro «atrás» vuelve a avisar', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, centinelasEnElHistorial } = await modulo();
    const alAtras = vi.fn();
    apilarCentinela(alAtras);
    b.atras(atenderPopstate);
    await b.vaciar();
    expect(centinelasEnElHistorial()).toBe(1);
    expect(b.history.pushState).toHaveBeenCalledTimes(2);
    b.atras(atenderPopstate);
    expect(alAtras).toHaveBeenCalledTimes(2);
  });

  it('una hoja que se cierra al recibir el «atrás» no se vuelve a armar', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, centinelasEnElHistorial } = await modulo();
    let soltar = () => undefined as void;
    soltar = apilarCentinela(() => soltar());
    b.atras(atenderPopstate);
    await b.vaciar();
    expect(centinelasEnElHistorial()).toBe(0);
    expect(b.history.pushState).toHaveBeenCalledTimes(1);
    expect(b.history.go).not.toHaveBeenCalled();
  });

  it('I6 · dos centinelas (borrador y hoja): el primer «atrás» es de la hoja y el segundo del borrador', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate } = await modulo();
    const orden: string[] = [];
    apilarCentinela(() => orden.push('borrador'));
    let soltarHoja = () => undefined as void;
    soltarHoja = apilarCentinela(() => { orden.push('hoja'); soltarHoja(); });
    b.atras(atenderPopstate);
    await b.vaciar();
    expect(orden).toEqual(['hoja']);
    b.atras(atenderPopstate);
    expect(orden).toEqual(['hoja', 'borrador']);
  });

  it('🔴 I7 · un popstate sintético (la entrada no cambió, `state` nulo en el evento) no llama a nadie', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, centinelasEnElHistorial } = await modulo();
    const alAtras = vi.fn();
    apilarCentinela(alAtras);
    // Es lo que hace `dispatchEvent(new PopStateEvent('popstate'))`: el router lo atiende sin traslado.
    expect(atenderPopstate()).toBe(false);
    expect(alAtras).not.toHaveBeenCalled();
    expect(centinelasEnElHistorial()).toBe(1);
    expect(b.history.go).not.toHaveBeenCalled();
  });

  it('Adelante después de cerrar con «atrás» no deja una entrada muerta: la baja sola', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, centinelasEnElHistorial } = await modulo();
    let soltar = () => undefined as void;
    soltar = apilarCentinela(() => soltar());
    b.atras(atenderPopstate);
    await b.vaciar();
    expect(b.adelante(atenderPopstate)).toBe(true);
    await b.recorrer(atenderPopstate);
    expect(b.indice()).toBe(0);
    expect(centinelasEnElHistorial()).toBe(0);
  });

  it('un popstate a una entrada de otra página (el atrás largo de Safari) desarma sin llamar a nadie', async () => {
    const b = navegador('/home');
    b.history.pushState(null, '', '/mesa/PA-1');
    const { apilarCentinela, atenderPopstate, centinelasEnElHistorial } = await modulo();
    const alAtras = vi.fn();
    apilarCentinela(alAtras);
    b.atras(atenderPopstate);
    // Salta dos de una: queda en /home, fuera de la cadena.
    b.atras(() => false);
    expect(atenderPopstate()).toBe(false);
    expect(alAtras).toHaveBeenCalledTimes(1);
    expect(centinelasEnElHistorial()).toBe(0);
  });
});

describe('D1053 · riesgo 1 · StrictMode', () => {
  it('🔴 montar, soltar y volver a montar en el mismo tick deja UNA entrada y no baja nada', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, centinelasEnElHistorial } = await modulo();
    const primero = apilarCentinela(() => undefined);
    primero();
    apilarCentinela(() => undefined);
    await b.recorrer(atenderPopstate);
    expect(b.history.pushState).toHaveBeenCalledTimes(1);
    expect(b.history.go).not.toHaveBeenCalled();
    expect(centinelasEnElHistorial()).toBe(1);
    expect(b.urls()).toEqual(['/mesa/PA-1', '/mesa/PA-1']);
  });

  it('el segundo montaje es el dueño: el «atrás» le llega a él y no al desmontado', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate } = await modulo();
    const viejo = vi.fn();
    const nuevo = vi.fn();
    apilarCentinela(viejo)();
    apilarCentinela(nuevo);
    await b.vaciar();
    b.atras(atenderPopstate);
    expect(viejo).not.toHaveBeenCalled();
    expect(nuevo).toHaveBeenCalledTimes(1);
  });
});

describe('D1053 · navegar con centinelas puestos (router)', () => {
  it('conHistorialLibre baja primero los centinelas, espera su popstate y recién ahí corre la navegación', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, conHistorialLibre } = await modulo();
    apilarCentinela(() => undefined);
    apilarCentinela(() => undefined);
    const op = vi.fn(() => { window.history.pushState(null, '', '/mesas'); return true; });
    conHistorialLibre(op);
    expect(op).not.toHaveBeenCalled();
    expect(b.history.go).toHaveBeenCalledWith(-2);
    expect(await b.recorrer(atenderPopstate)).toEqual([true]);
    expect(op).toHaveBeenCalledTimes(1);
    // Sin entradas muertas: […, mesa, mesas], como sin centinelas.
    expect(b.urls()).toEqual(['/mesa/PA-1', '/mesas']);
  });

  it('después de navegar, los dueños que siguen montados un instante no vuelven a empujar en la página nueva', async () => {
    const b = navegador();
    const { apilarCentinela, atenderPopstate, conHistorialLibre } = await modulo();
    apilarCentinela(() => undefined);
    conHistorialLibre(() => { window.history.pushState(null, '', '/mesas'); return true; });
    await b.recorrer(atenderPopstate);
    await b.vaciar();
    expect(b.urls()).toEqual(['/mesa/PA-1', '/mesas']);
  });

  it('🔴 con UN centinela, navigate cambia la URL EN EL ACTO pisando esa entrada: el aviso de después ya sale en la página nueva', async () => {
    const b = navegador('/home');
    const router = await import('../router');
    const { apilarCentinela, atenderPopstate } = await modulo();
    router.navigate('mesa', 'PA-1');
    apilarCentinela(() => undefined);
    router.navigate('home');
    // Sincrónico: quien navega y después muestra un aviso (Finalizar, D945) ya lo muestra en Inicio.
    expect(b.url()).toBe('/home');
    expect(b.history.go).not.toHaveBeenCalled();
    // Sin entradas muertas: […, home, mesa, home], como sin centinelas.
    expect(b.urls()).toEqual(['/home', '/mesa/PA-1', '/home']);
    // Y el atrás de después vuelve a la mesa como una página más (el router re-rutea).
    expect(b.atras(atenderPopstate)).toBe(false);
    expect(b.url()).toBe('/mesa/PA-1');
  });

  it('sin centinelas, la navegación corre en el acto (como siempre)', async () => {
    navegador();
    const { conHistorialLibre } = await modulo();
    const op = vi.fn(() => true);
    conHistorialLibre(op);
    expect(op).toHaveBeenCalledTimes(1);
  });

  it('riesgo 4 · goBack con N centinelas salta N + 1 de una, e `internalNavs` no los cuenta', async () => {
    const b = navegador('/home');
    const router = await import('../router');
    const { apilarCentinela, atenderPopstate } = await modulo();
    router.navigate('mesa', 'PA-1');
    apilarCentinela(() => undefined);
    apilarCentinela(() => undefined);
    router.goBack('mesas');
    expect(b.history.go).toHaveBeenCalledWith(-3);
    // La llegada es a otra página: el router SÍ re-rutea.
    expect(await b.recorrer(atenderPopstate)).toEqual([false]);
    expect(b.url()).toBe('/home');
    // Una sola navegación interna: el segundo goBack ya no tiene adónde volver y va al fallback.
    router.goBack('mesas');
    expect(b.url()).toBe('/mesas');
  });

  it('goBack sin centinelas sigue siendo un history.back() (el de siempre)', async () => {
    const b = navegador('/home');
    const router = await import('../router');
    router.navigate('mesas');
    router.goBack('home');
    expect(b.history.back).toHaveBeenCalledTimes(1);
    expect(b.history.go).not.toHaveBeenCalled();
  });
});
