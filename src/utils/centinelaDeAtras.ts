/**
 * D1053 · el «atrás» del sistema —el gesto de borde de iOS, el botón Atrás del navegador— hace lo mismo que el botón
 * de la app: con una hoja abierta la cierra primero, y con platos sin guardar abre «Tienes cambios sin guardar»
 * (extiende D867/D875; D388 no se toca: «Eliminar» sigue confirmando).
 *
 * **El centinela.** Mientras algo pide «atrás = otra cosa» (una hoja abierta, un borrador), hay en el historial una
 * entrada propia con la MISMA URL y un `state` marcado (`{ pmCadena, pmCentinela: n }`, `n` = profundidad). La entrada
 * de abajo, la de la pantalla, se marca con `n = 0` al empujar la primera. Un `popstate` que baja de profundidad dentro
 * de la cadena es un «atrás» y se le entrega al dueño del centinela de arriba; la URL no cambió, así que el router no
 * re-rutea (`atenderPopstate` devuelve `true`).
 *
 * Lo que se cuida (invariantes I1–I7 de la especificación, ESPEC_C332_C334_AF §3.3):
 * - Abrir suma exactamente una entrada; cerrar por cualquier camino la baja (`history.go(-n)`), así que el historial
 *   queda como estaba: un solo «atrás» real después lleva a la pantalla anterior.
 * - Si el dueño sigue después de su «atrás» (los platos siguen sin guardar), el centinela se vuelve a armar.
 * - Navegar con centinelas puestos baja primero los centinelas, espera ese `popstate` (que se ignora) y recién ahí
 *   empuja la página nueva: sin entradas muertas. Con UN solo centinela (el caso común: una hoja o un borrador), la
 *   página nueva PISA esa entrada en el acto (`replaceState`): el historial queda igual, `[…, pantalla, nueva]`, y la
 *   URL cambia sincrónicamente, como sin centinelas (quien navega y después muestra un aviso, como «Finalizar» con
 *   «Listo, quedó guardado», D945/D954, ya lo muestra en la página nueva). `goBack` salta los N centinelas y la
 *   pantalla de una (`history.go(-(N + 1))`). `internalNavs` (router) no los cuenta.
 * - 🔴 **StrictMode** (`main.tsx`): en desarrollo un efecto se monta, se suelta y se vuelve a montar en el mismo
 *   cuadro. Empujar es inmediato, pero bajar se difiere una microtarea y se recalcula ahí: si alguien volvió a apilar,
 *   no se baja nada.
 * - 🔴 **Un `popstate` sintético** (`dispatchEvent(new PopStateEvent('popstate'))`, unas 20 pruebas) no cierra ni
 *   abre nada: la profundidad se lee de `history.state` (la entrada en la que de verdad se está), no del evento, y un
 *   evento sin traslado no cambia la profundidad.
 *
 * **Declarado y aceptado:** recargar con una hoja abierta deja la entrada marcada de la carga anterior; con la cadena
 * de esta carga no coincide, así que un «atrás» ahí no hace nada visible (una entrada muerta). No se reescribe el
 * historial al arrancar para «arreglarlo». Lo mismo si alguien salta varias entradas de una con el menú largo de Atrás.
 */

const CLAVE_CADENA = 'pmCadena';
const CLAVE_PROFUNDIDAD = 'pmCentinela';
/** Red de seguridad: si el `popstate` de un traslado propio no llega, la cola no se queda colgada para siempre. */
const ESPERA_MAXIMA_MS = 600;

interface Dueno {
  readonly alAtras: () => void;
  /** Tiene (o debe tener) su entrada en el historial. Al cambiar de página, los que siguen montados se desarman. */
  armado: boolean;
}

/** De abajo hacia arriba, en orden de apilado: el de arriba recibe el «atrás». */
let duenos: Dueno[] = [];
/** Cuántas entradas propias hay hoy arriba de la entrada de la pantalla. */
let enHistorial = 0;
/** La cadena de esta pantalla en esta carga; `null` hasta que se empuja la primera entrada. */
let cadena: string | null = null;
const CARGA = Math.random().toString(36).slice(2, 10);
let cadenas = 0;

/**
 * Un traslado propio en vuelo: hasta su `popstate` no se toca el historial. `objetivo` es la profundidad a la que se
 * baja (sólo `bajar`): si el `popstate` no llega a tiempo, se da por llegado ahí y NO se vuelve a pedir (E14:H2).
 */
let enVuelo: {
  readonly tipo: 'bajar' | 'salir';
  readonly objetivo: number;
  readonly reloj: ReturnType<typeof setTimeout>;
} | null = null;
/**
 * e06:H1 · el router escucha `popstate` una vez por `useRoute()` montado (2 en la mesa, 3 en Inicio) y cada uno llama
 * a `atenderPopstate`. Es una máquina de estados: se atiende UNA vez por evento y los demás leen el resultado.
 */
const atendidos = new WeakMap<object, boolean>();
/** Lo que necesita el historial sin centinelas (empujar o reemplazar la página). */
const cola: Array<() => boolean> = [];
let salidaPedida = false;
let revisionAgendada = false;

function historial(): History | null {
  return typeof window === 'undefined' ? null : window.history ?? null;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

/** La profundidad de la entrada actual si es de la cadena de ahora; `null` si es de otra página, carga o nadie. */
function profundidadActual(): number | null {
  const estado = historial()?.state as unknown;
  if (cadena === null || !esObjeto(estado) || estado[CLAVE_CADENA] !== cadena) return null;
  const n = estado[CLAVE_PROFUNDIDAD];
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null;
}

function armados(): Dueno[] {
  return duenos.filter((d) => d.armado);
}

/** La página cambió (o se salió de la cadena): nada queda en el historial y los dueños vivos se desarman. */
function soltarCadena(): void {
  enHistorial = 0;
  cadena = null;
  for (const d of duenos) d.armado = false;
}

function empujar(objetivo: number): void {
  const h = historial();
  if (!h) return;
  try {
    if (enHistorial === 0) {
      // La entrada de la pantalla pasa a ser la base de la cadena (si no lo era ya).
      if (profundidadActual() !== 0) cadena = `${CARGA}-${++cadenas}`;
      const previo = h.state as unknown;
      h.replaceState({ ...(esObjeto(previo) ? previo : {}), [CLAVE_CADENA]: cadena, [CLAVE_PROFUNDIDAD]: 0 }, '');
    }
    while (enHistorial < objetivo) {
      h.pushState({ [CLAVE_CADENA]: cadena, [CLAVE_PROFUNDIDAD]: enHistorial + 1 }, '');
      enHistorial += 1;
    }
  } catch {
    // Un navegador que no deja tocar el historial: sin centinela, el «atrás» hace lo de siempre.
  }
}

function trasladar(delta: number, tipo: 'bajar' | 'salir'): void {
  const h = historial();
  if (!h) return;
  enVuelo = { tipo, objetivo: Math.max(0, enHistorial + delta), reloj: setTimeout(vencerTraslado, ESPERA_MAXIMA_MS) };
  h.go(delta);
}

function vencerTraslado(): void {
  if (!enVuelo || !historial()) return;
  const { tipo, objetivo } = enVuelo;
  enVuelo = null;
  if (tipo === 'salir') soltarCadena();
  // Se da por llegado a donde se pidió: leer `history.state` acá volvería a pedir la misma bajada (E14:H2).
  else enHistorial = objetivo;
  procesar(true);
}

/**
 * Lleva el historial a lo que piden los dueños. Empujar es inmediato; bajar sólo con `bajar` (desde la microtarea
 * diferida o después de un traslado propio), para que StrictMode no saque una entrada que se vuelve a pedir.
 */
function procesar(bajar = false): void {
  if (enVuelo || !historial()) return;
  if (cola.length > 0) {
    if (enHistorial > 0) {
      trasladar(-enHistorial, 'bajar');
      return;
    }
    const op = cola.shift()!;
    if (op()) soltarCadena();
    procesar(bajar);
    return;
  }
  if (salidaPedida) {
    salidaPedida = false;
    trasladar(-(enHistorial + 1), 'salir');
    return;
  }
  const objetivo = armados().length;
  if (objetivo > enHistorial) empujar(objetivo);
  else if (objetivo < enHistorial) {
    if (bajar) trasladar(objetivo - enHistorial, 'bajar');
    else agendarRevision();
  }
}

function agendarRevision(): void {
  if (revisionAgendada) return;
  revisionAgendada = true;
  queueMicrotask(() => {
    revisionAgendada = false;
    procesar(true);
  });
}

/**
 * Pide que el próximo «atrás» del sistema llame a `alAtras` en lugar de cambiar de pantalla. Devuelve cómo soltarlo
 * (idempotente). `alAtras` debería hacer lo mismo que el botón de la app: cerrar la hoja, o abrir el aviso.
 */
export function apilarCentinela(alAtras: () => void): () => void {
  if (!historial()) return () => undefined;
  const dueno: Dueno = { alAtras, armado: true };
  duenos.push(dueno);
  procesar();
  let suelto = false;
  return () => {
    if (suelto) return;
    suelto = true;
    duenos = duenos.filter((d) => d !== dueno);
    agendarRevision();
  };
}

/**
 * Lo llama el router en cada `popstate`, antes de re-rutear. `true` = fue un movimiento entre centinelas de esta
 * pantalla (la URL no cambió): el router se queda quieto. `false` = el router hace lo de siempre.
 *
 * Con `evento`, se atiende una sola vez por evento: el router lo llama desde cada `useRoute()` montado, y el segundo
 * oyente del mismo `popstate` no puede tomar por propio el traslado que pidió el primero (e06:H1).
 */
export function atenderPopstate(evento?: Event): boolean {
  if (evento) {
    const visto = atendidos.get(evento);
    if (visto !== undefined) return visto;
    const resultado = atenderUnaVez();
    atendidos.set(evento, resultado);
    return resultado;
  }
  return atenderUnaVez();
}

function atenderUnaVez(): boolean {
  if (!historial()) return false;
  const n = profundidadActual();
  if (enVuelo) {
    clearTimeout(enVuelo.reloj);
    const { tipo } = enVuelo;
    enVuelo = null;
    if (tipo === 'bajar' && n !== null) {
      enHistorial = n;
      procesar(true);
      return true;
    }
    soltarCadena();
    procesar(true);
    return false;
  }
  if (n === null) {
    // Otra página (Atrás largo, una navegación sintética de prueba con su `pushState`): nada que entregar.
    if (enHistorial > 0 || cadena !== null) soltarCadena();
    return false;
  }
  // I7 · sin traslado (un `popstate` sintético) la profundidad no cambió: no es un «atrás».
  if (n === enHistorial) return false;
  if (n > enHistorial) {
    // Adelante, a un centinela que ya se había cerrado: si nadie lo pide, se baja solo.
    enHistorial = n;
    agendarRevision();
    return true;
  }
  const tocados = armados().slice(n, enHistorial).reverse();
  enHistorial = n;
  for (const d of tocados) d.alAtras();
  // Si el dueño sigue (el borrador), se vuelve a armar en la microtarea, después del render de React.
  agendarRevision();
  return true;
}

/**
 * Corre `op` (empujar o reemplazar la página) con el historial sin centinelas: si hay, los baja primero y espera su
 * `popstate`. Sin centinelas corre en el acto. `op` devuelve si cambió de página: entonces los dueños que todavía
 * estén montados un instante no vuelven a empujar en la página nueva. `pisarElCentinela` (opcional, sólo `navigate`)
 * es la misma navegación hecha sobre la entrada de un único centinela, sincrónica.
 */
export function conHistorialLibre(op: () => boolean, pisarElCentinela?: () => boolean): void {
  if (!historial() || (enHistorial === 0 && !enVuelo && cola.length === 0)) {
    if (op()) soltarCadena();
    return;
  }
  // Un solo centinela y nada en vuelo: la página nueva ocupa su entrada en el acto (sólo para empujar una página;
  // reemplazar la ruta tiene que sacar también la de abajo, y esa espera la bajada).
  if (pisarElCentinela && enHistorial === 1 && !enVuelo && cola.length === 0 && profundidadActual() === 1) {
    if (pisarElCentinela()) soltarCadena();
    return;
  }
  cola.push(op);
  procesar(true);
}

/** El `goBack` del router con navegaciones propias: salta los centinelas y la pantalla de un solo traslado. */
export function volverAtras(): void {
  const h = historial();
  if (!h) return;
  if (enHistorial === 0 && !enVuelo && cola.length === 0) {
    h.back();
    return;
  }
  salidaPedida = true;
  procesar(true);
}

/** Cuántas entradas propias hay hoy en el historial (diagnóstico y pruebas). */
export function centinelasEnElHistorial(): number {
  return enHistorial;
}
