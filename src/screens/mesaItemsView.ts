import type { MesaDetail, MesaItem } from '../api/types';
import { fractionAmount } from '../utils/money';

/**
 * Lógica PURA de la selección de ítems de una mesa — SPEC_APP.md §1.5.
 *
 * Sale de `MesaScreen.tsx` sin un cambio de comportamiento: son las mismas
 * funciones y las mismas cuentas, movidas. Estaban declaradas adentro del
 * componente, así que se recreaban en cada render y **no había forma de
 * ejercitarlas** sin montar una pantalla de 1900 líneas que mueve dinero.
 *
 * Nada de acá toca red, estado ni React. `MesaScreen` sigue siendo el dueño de
 * la selección y del pago; este módulo sólo responde preguntas sobre ellos.
 */

/** Valores del contrato (`schemas.lockItems` del espejo). No inventar otros. */
export const FRACTIONS: ReadonlyArray<{ bps: number; label: string }> = [
  { bps: 10000, label: '1' },
  { bps: 7500, label: '¾' },
  { bps: 6667, label: '⅔' },
  { bps: 5000, label: '½' },
  { bps: 3333, label: '⅓' },
  { bps: 2500, label: '¼' },
];

/**
 * ORDEN 1A.3 · `remaining_bps` ES DATO DEL CONTRATO Y SE VALIDA COMO TAL.
 *
 * `GET /mesas/:code` no pasa por ningún decoder: la respuesta se castea a
 * `MesaDetailResponse` y las pantallas leen el campo como si fuera número.
 * Con `undefined`, las dos comparaciones de `rowStateOf` daban `false`
 * (`undefined <= 0` y `undefined > 0`), así que un ítem 100 % tomado por otro
 * se pintaba DISPONIBLE — sin candado, sin "Lo eligió otro" y con el precio
 * entero. La persona tocaba el plato de otro y el `POST /items/lock` rebotaba:
 * el backend salva la plata, pero la pantalla ya invitó a un camino muerto.
 *
 * 🔴 Y el default fabricado era el MÁXIMO: `item?.remaining_bps ?? 10000` más
 * `FRACTIONS.find(...)?.bps ?? 10000` preseleccionaban **el plato entero** —
 * la opción más cara y la que más consume del ítem— cuando el dato faltaba.
 * Es la lección de `tipSelectorView` ("el sistema elegía por la persona, y
 * elegía con su plata") en otra pantalla: ante la duda no se elige el máximo,
 * no se elige nada.
 *
 * Válido = entero entre 0 y 10000 inclusive. Cualquier otra cosa —ausente,
 * `null`, string, `NaN`, negativo, > 10000, fraccionario— es respuesta
 * inválida, y el ítem queda NO SELECCIONABLE. Esto es contrato y UX: no
 * inventa ni mueve un centavo.
 */
export function bpsValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 && valor <= 10000;
}

/**
 * F1 (revisión de V sobre 0.253.1) · la tolerancia con la que el dueño da un
 * plato por completo: un faltante de MENOS de 100 bps cuenta como cubierto
 * (3 × ⅓ = 9999 cierra el plato). Es `COMPLETING_TOLERANCE_BPS` de
 * `services/itemClaims.js` (:51). La usan `effectiveBps` en consumo (el pedido
 * que dejaría menos de 100 se queda con todo lo que queda) e
 * `informativeSelections.restanteDe` en «igual», que la importa.
 *
 * Procedencia: inventario adoptado de 67cf3f1b (candidato backend 2.191.0,
 * todavía NO SERVIDO). D450 cambia ambas fuentes para proyectar y confirmar el
 * cierre. Cotejo estático contra c8432e7: la constante, effectiveBps y restanteDe
 * conservan exactamente sus bytes y el borde < 100. El espejo no copia código
 * del servidor (D268); el test conserva los hashes completos de ambas fuentes.
 */
export const TOLERANCIA_DE_COMPLETAR = {
  bps: 100,
  fuentes: [
    {
      ruta: 'services/itemClaims.js',
      donde: '`COMPLETING_TOLERANCE_BPS` (:51) y `effectiveBps` (:59-66)',
      // C353 · AB 2.221.8 (8cf9f94) sólo cambió `acquire` (:207 en adelante, claimId y assignedBy): las líneas 1-206,
      // con la constante y effectiveBps, son byte a byte las de 468dc52.
      sha256: '549705a90dad24c05b040054dee5be065d5e62d7ce0173df1a54f473f3abd58d',
    },
    {
      ruta: 'services/informativeSelections.js',
      donde: '`restanteDe` (:67-68), que importa la constante',
      sha256: '577ef083abd5b4d3cb9910ab1bcffc0b64dd2dc708d91871245c42de91aa9c3f',
    },
  ],
} as const;

/**
 * Cuánto queda de un plato si se guarda este borrador, con la decisión del
 * dueño sobre si queda completo. `restante` es lo que publica (ya con la
 * tolerancia aplicada), `propio` lo mío que el borrador reemplaza y `nuevo` lo
 * del borrador. `null` si el borrador no entra: el dueño lo rechaza. Si el
 * borrador toca el plato y dejaría menos de la tolerancia, queda 0: en consumo
 * `effectiveBps` absorbe el remanente y en «igual» `restanteDe` lo da por
 * cubierto. Sin tocarlo, lo publicado manda (el cierre de consumo suma lo
 * guardado contra 10000 exacto).
 *
 * Lo que da el llamador como `propio`, y sus límites (anteriores a F1):
 * - «igual»: lo guardado. Si lo publicado ya está en 0 por la tolerancia, el
 *   faltante real (1 a 99 bps) no se ve: al bajar lo propio, el importe puede
 *   diferir en esos bps del que publique el dueño. La decisión de cierre no
 *   cambia, porque la diferencia queda en 100 o más.
 * - consumo, en la hoja: lo liberable del plato que el borrador toca
 *   (`propioEnConsumo` de `antesDeCerrar`), como el dueño, que lo suelta y lo
 *   vuelve a tomar. La barra en vivo todavía da 0 (el borrador suma): sólo
 *   difiere si el borrador incluye un plato que esta cuenta ya registró (una
 *   respuesta perdida, dos pestañas), y ahí es sólo lo que muestra.
 *
 * Lo usan la hoja «antes de cerrar» (`seleccionCierraLaMesa`) y la barra en
 * vivo (`progresoConBorrador`): una sola definición.
 */
export function restanteAlGuardar(restante: number, propio: number, nuevo: number): number | null {
  const disponible = Math.min(10000, restante + propio);
  if (!bpsValido(nuevo) || nuevo > disponible) return null;
  const queda = disponible - nuevo;
  return nuevo > 0 && queda < TOLERANCIA_DE_COMPLETAR.bps ? 0 : queda;
}

/**
 * La fracción con la que se PRESELECCIONA un ítem recién tildado: la mayor que
 * entra en lo que queda. `null` cuando el dato no es válido o cuando no entra
 * ninguna — y `null` significa "no se selecciona", nunca "tomá el entero".
 */
export function fraccionInicial(remainingBps: unknown): number | null {
  if (!bpsValido(remainingBps)) return null;
  return FRACTIONS.find((f) => f.bps <= remainingBps)?.bps ?? null;
}

export function bpsLabel(bps: number): string {
  if (bps >= 10000) return 'entero';
  if (bps === 5000) return '½';
  if (bps === 6667 || bps === 6666) return '⅔';
  if (bps === 3333 || bps === 3334) return '⅓';
  if (bps === 7500) return '¾';
  if (bps === 2500) return '¼';
  return `${Math.round(bps / 100)}%`;
}

/**
 * Preview del monto de MI fracción. La fracción COMPLETADORA —la que cierra el
 * ítem— la ajusta el servidor: acá se aproxima con el nominal de lo tomado, y
 * por eso el comprobante usa el `gross_amount_cents` del backend y no esto.
 *
 * Completa también la que deja un faltante menor a la tolerancia del dueño
 * (`effectiveBps`: ⅓ sobre 3334 se queda con los 3334 y paga lo que queda).
 * Residual n423: antes la vista mostraba el nominal, unos centavos menos.
 */
export function fractionPreview(priceCents: number, bps: number, remainingBps: number): number {
  if (bps >= remainingBps || remainingBps - bps < TOLERANCIA_DE_COMPLETAR.bps) {
    return Math.max(0, priceCents - fractionAmount(priceCents, 10000 - remainingBps));
  }
  return fractionAmount(priceCents, bps);
}

/**
 * Lo que voy a pagar de ítems, sin propina.
 *
 * En división IGUAL no depende de la selección: es el monto del primer
 * casillero libre. Marcar consumos ahí es información para el restaurante y no
 * mueve un centavo (pedido explícito de Mati).
 */
export function itemsAmountFor(mesa: MesaDetail | null, selected: Map<string, number>): number {
  if (!mesa) return 0;
  if (mesa.division_mode === 'igual') {
    return mesa.division_slots?.find((s) => s.status === 'available')?.amount_cents ?? 0;
  }
  return mesa.items
    .filter((i) => selected.has(i.id))
    .reduce(
      (s, i) => s + fractionPreview(i.price_cents * i.quantity, selected.get(i.id) ?? 10000, i.remaining_bps),
      0,
    );
}

export type ConfirmedConsumptionProgress =
  | {
      readonly status: 'known';
      readonly assignedCents: number;
      /** Renglones cubiertos por completo, incluidos los de $0 en mesas sin garantía. */
      readonly platosElegidos: number;
      /** Positivo = falta asignar; negativo = las líneas exceden el total legacy. */
      readonly differenceCents: number;
      readonly itemsTotalCents: number;
      readonly totalMatchesItems: boolean;
      readonly complete: boolean;
      /** Porcentaje de presentación: nunca llega a 100 antes de `complete`. */
      readonly visualPercent: number;
    }
  | {
      readonly status: 'unknown';
      readonly reason: 'invalid_total' | 'duplicate_item' | 'invalid_item' | 'invalid_bps' | 'overflow';
    };

/**
 * Avance GENERAL ya confirmado de una mesa por consumo, sin identidad.
 *
 * `remaining_bps` es el agregado del owner de todos los claims vivos
 * (`locked` + `paid`). Por eso esta cuenta:
 *
 * - no usa `selected`, que todavía es una intención local rechazable;
 * - no suma `paid_amount_cents`, porque un claim pagado ya está incluido;
 * - cuenta cada línea una vez y aplica cantidad antes de la fracción;
 * - falla cerrado ante datos que permitirían fabricar un cero o un 100 %.
 *
 * La discrepancia entre líneas y `total_cents` NO vuelve desconocidos los
 * importes: se conserva para mostrarla. Lo único que pierde es la capacidad de
 * afirmar «completo».
 */
export function confirmedConsumptionProgress(
  mesa: Pick<MesaDetail, 'total_cents' | 'items' | 'guarantee_mode'>,
  /**
   * Decisión 79 · de dónde sale «lo que queda» de cada plato. Por defecto el
   * `remaining_bps` de consumo; en «igual» con pagos apagados, el
   * `informative_remaining_bps` del dueño v2.134.0. Es la MISMA regla que usa
   * el dueño para `assigned_cents` de `/mesas/open` (wire §5).
   */
  restanteDe: (item: MesaItem) => unknown = (item) => item.remaining_bps,
): ConfirmedConsumptionProgress {
  if (!Number.isSafeInteger(mesa.total_cents) || mesa.total_cents < 0) {
    return { status: 'unknown', reason: 'invalid_total' };
  }
  if (!Array.isArray(mesa.items)) return { status: 'unknown', reason: 'invalid_item' };

  /**
   * D389 · en una mesa SIN garantía, un plato de importe 0 cuenta como cubierto
   * aunque nadie lo haya elegido (enmienda a D76/D81 sólo para el $0, la misma
   * regla del dueño en 2.188.0). Si no, la mesa quedaba en 99 % con «Por
   * asignar $0.00» y no se cerraba sola. El plato sigue siendo elegible y su
   * `remaining_bps` no cambia. El dueño exige además una marca interna que no
   * publica (`sin_garantia`); acá se usa `guarantee_mode === false`, y las mesas
   * legacy con ese valor no tienen platos de $0 (el OCR los descarta y el $0 a
   * mano llegó con D371).
   */
  const ceroCubierto = mesa.guarantee_mode === false;
  const ids = new Set<string>();
  let assigned = 0n;
  let itemsTotal = 0n;
  let platosElegidos = 0;
  const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);

  for (const item of mesa.items) {
    if (!item || typeof item.id !== 'string' || item.id.length === 0) {
      return { status: 'unknown', reason: 'invalid_item' };
    }
    if (ids.has(item.id)) return { status: 'unknown', reason: 'duplicate_item' };
    ids.add(item.id);
    if (!Number.isSafeInteger(item.price_cents) || item.price_cents < 0
      || !Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      return { status: 'unknown', reason: 'invalid_item' };
    }
    const restante = restanteDe(item);
    if (!bpsValido(restante)) return { status: 'unknown', reason: 'invalid_bps' };

    const line = BigInt(item.price_cents) * BigInt(item.quantity);
    if (line > maxSafe) return { status: 'unknown', reason: 'overflow' };
    itemsTotal += line;
    if (itemsTotal > maxSafe) return { status: 'unknown', reason: 'overflow' };

    const takenBps = 10000 - restante;
    if (restante === 0 || (ceroCubierto && line === 0n)) platosElegidos++;
    try {
      assigned += BigInt(fractionAmount(Number(line), takenBps));
    } catch {
      return { status: 'unknown', reason: 'overflow' };
    }
    if (assigned > maxSafe) return { status: 'unknown', reason: 'overflow' };
  }

  const assignedCents = Number(assigned);
  const itemsTotalCents = Number(itemsTotal);
  const totalMatchesItems = itemsTotalCents === mesa.total_cents;
  const complete = mesa.total_cents > 0
    && totalMatchesItems
    && platosElegidos === mesa.items.length
    && assignedCents === mesa.total_cents;

  let roundedPercent = 0;
  if (mesa.total_cents > 0) {
    const total = BigInt(mesa.total_cents);
    roundedPercent = Number((assigned * 100n + total / 2n) / total);
  }
  const visualPercent = complete ? 100 : Math.min(99, Math.max(0, roundedPercent));

  return {
    status: 'known',
    platosElegidos,
    assignedCents,
    differenceCents: mesa.total_cents - assignedCents,
    itemsTotalCents,
    totalMatchesItems,
    complete,
    visualPercent,
  };
}

/**
 * D622 · AF-2 · mejora 2 · cuántos platos (renglones) no tienen dueño —ninguna
 * parte elegida, `remaining_bps` 10000— y cuántos están a medias. Sale del
 * agregado del dueño (`locked` + `paid`), sin identidad. Como
 * `confirmedConsumptionProgress`, en una mesa sin garantía el plato de $0 ya
 * cuenta como cubierto (D389) y no se nombra. Un restante ilegible no se cuenta
 * como nada: `null`.
 */
export function platosSinDueno(
  mesa: Pick<MesaDetail, 'items' | 'guarantee_mode'>,
): { readonly sinDueno: number; readonly aMedias: number } | null {
  if (!Array.isArray(mesa.items)) return null;
  let sinDueno = 0;
  let aMedias = 0;
  for (const item of mesa.items) {
    if (!bpsValido(item?.remaining_bps)) return null;
    if (mesa.guarantee_mode === false && item.price_cents * item.quantity === 0) continue;
    if (item.remaining_bps === 10000) sinDueno += 1;
    else if (item.remaining_bps > 0) aMedias += 1;
  }
  return { sinDueno, aMedias };
}

/**
 * AF-BARRA-EN-VIVO · decisión 107, punto 3 (n190) · la barra de «¿Qué
 * consumiste?» suma lo que la persona va eligiendo antes de «Listo».
 *
 * Es la MISMA cuenta que `confirmedConsumptionProgress`, con lo que queda de
 * cada plato ajustado por la cuenta propia: `restante + propio − borrador`.
 * - `propioRegistrado` es lo propio que ya está dentro del restante del dueño.
 *   En «igual» es la selección guardada, que el borrador REEMPLAZA entera. En
 *   consumo es 0: el borrador se suma a lo registrado, nunca lo repite (nace
 *   como mucho con lo que queda).
 * - Así lo propio cuenta UNA vez: lo guardado sale y entra el borrador.
 * - Un borrador que ya no entra en ese plato (otra persona eligió después, y el
 *   dueño lo va a rechazar con el 409 de «De ese plato queda solo…») NO cuenta:
 *   para ese plato vale lo registrado. Recortarlo a lo que queda inventaría una
 *   porción que nadie eligió.
 *
 * 🔴 **El 100 % sólo lo da lo registrado.** Si lo registrado de la mesa no está
 * completo, el borrador no la lleva a 100: el tope es 99, el mismo que antes de
 * completarse. El borrador lo ve sólo quien lo elige; no viaja hasta «Listo».
 */
export function progresoConBorrador(
  mesa: Pick<MesaDetail, 'total_cents' | 'items' | 'guarantee_mode'>,
  restanteDe: (item: MesaItem) => unknown,
  propioRegistrado: (item: MesaItem) => number,
  borrador: ReadonlyMap<string, number>,
): ConfirmedConsumptionProgress {
  const registrado = confirmedConsumptionProgress(mesa, restanteDe);
  if (registrado.status !== 'known') return registrado;
  const enVivo = confirmedConsumptionProgress(mesa, (item) => {
    const restante = restanteDe(item);
    if (!bpsValido(restante)) return restante;
    const propio = bpsValido(propioRegistrado(item)) ? propioRegistrado(item) : 0;
    const nuevo = borrador.get(item.id) ?? 0;
    return restanteAlGuardar(restante, propio, nuevo) ?? restante;
  });
  if (enVivo.status !== 'known') return registrado;
  if (enVivo.complete && !registrado.complete) return { ...enVivo, complete: false, visualPercent: 99 };
  return enVivo;
}

/**
 * No queda NADA seleccionable: sin esto la pantalla seguía diciendo "elegí tus
 * consumos" sobre una lista donde ya no había nada elegible.
 *
 * Un ítem `locked` que es MÍO no cuenta como tomado — es justamente lo que
 * estoy por pagar.
 */
export function nothingLeftFor(mesa: MesaDetail): boolean {
  return (
    mesa.division_mode === 'consumo' &&
    mesa.items.length > 0 &&
    mesa.items.every((i) => i.status === 'paid' || (i.status === 'locked' && !i.locked_by_me))
  );
}

export function availableSlotsOf(mesa: MesaDetail): number {
  return mesa.division_slots?.filter((s) => s.status === 'available').length ?? 0;
}

/**
 * §1.5 · el countdown se pinta en `--brand-ink` cuando falta menos de UNA hora.
 *
 * Recibe la salida de `countdownTo`, que es `"MM:SS"` con los minutos SIN topar
 * en 60 —una mesa de 90 minutos da `"90:00"`—, así que la pregunta se responde
 * leyendo los minutos. `null` es "ya venció": urgente no aplica, porque no
 * queda nada que apurar.
 */
export function countdownIsUrgent(countdown: string | null): boolean {
  if (!countdown) return false;
  const minutes = Number(countdown.split(':')[0]);
  return Number.isFinite(minutes) && minutes < 60;
}

// ─── Decisión 79 · mesa compartida en «partes iguales» (dueño v2.134.0) ────

/**
 * Cuánto queda por elegir del plato, sumando lo que declararon todos. `null`
 * si el dueño no lo publica (mesa que no admite selección informativa, o un
 * dueño anterior) o si el valor no es un entero 0..10000: nunca se inventa.
 */
export function restanteInformativo(item: Pick<MesaItem, 'informative_remaining_bps'>): number | null {
  const valor = item.informative_remaining_bps;
  return bpsValido(valor) ? valor : null;
}

/**
 * Lo que ESTA persona puede declarar del plato. El restante del dueño incluye
 * lo propio ya guardado (wire §1), así que se le suma de vuelta; nunca pasa del
 * entero. `null` = sin dato: rige la conducta anterior (no se limita).
 */
export function limiteInformativo(
  item: Pick<MesaItem, 'id' | 'informative_remaining_bps'>,
  guardadas: ReadonlyMap<string, number>,
): number | null {
  const restante = restanteInformativo(item);
  if (restante === null) return null;
  return Math.min(10000, restante + (guardadas.get(item.id) ?? 0));
}

/** ¿El dueño publica lo que queda por plato? Con uno solo alcanza para usarlo. */
export function informativoPublicado(mesa: Pick<MesaDetail, 'items'>): boolean {
  return Array.isArray(mesa.items)
    && mesa.items.some((item) => item.informative_remaining_bps !== undefined && item.informative_remaining_bps !== null);
}
