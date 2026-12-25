import { textoDeMonto } from '../utils/textoDeMonto';
import { compartirTexto } from './compartirReparto';
import '../ayuda/ayuda.css';
import type { StripeCardElement } from '@stripe/stripe-js';
import { useOcrRail } from '../api/ocrRail';
import {
  type ModoUI,
  modoContrato,
  participantesTrasCambio,
  pisoDe,
  tituloStepper,
} from './divisionModo';
import { useDeslizarParaCerrar } from '../components/useDeslizarParaCerrar';
import { useIdioma } from '../i18n/idioma';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { olvidarLoDeMesas } from '../api/ultimoVisto';
import { api, IS_MOCK, MAX_TICKET_IMAGE_BYTES, QR_RESTAURANT_ID, newIdempotencyKey, type UploadProgress } from '../api';
import { useWalletRail } from '../api/walletRail';
import { extractApiError } from '../api/errors';
import { canUseCardRail, useMoneyRail } from '../api/moneyRail';
import {
  acquireMonetaryIntent,
  clearUnconfirmed,
  completeMonetaryIntent,
  markUnconfirmed,
  prepareMonetaryRequest,
  readEconomicFingerprint,
  readMonetaryReference,
  rememberMonetaryReference,
  readUnconfirmed,
  reconcileMonetaryIntent,
  recallPaymentMethod,
  rememberPaymentMethod,
  scopeForActor,
  shouldRotateOnError,
  useMoneyActor,
  type MonetaryIntentHandle,
  type UnconfirmedAttempt,
} from '../api/idempotency';
import { isDefinitiveMutationError, isServiceUnavailable } from '../api/mutationRetry';
import {
  decisionReconciliacion,
  decisionSinRespuesta,
  esDelIntento,
  type DecisionReconciliacion,
} from './reconciliacionMesaView';
import { GUARDAR_TARJETA_DEFAULT } from './saveCardView';
import { fuenteGuardadaVigente, SIN_TARJETA_ELEGIDA } from './tarjetaElegida';
import { decideOcrScan } from './ocrScanView';
import {
  desgloseDelTicket,
  montoDeDescuento,
  notaDeLoQueNoSeReparte,
  notaNeutraDelAlta,
  type LoQueNoSeReparte,
} from './desgloseDelTicket';
import { abrirCamaraNativa, alRecibirFotoDeLaCamara } from '../camara/camaraNativa';
import {
  codificarFoto,
  decodificarFoto,
  herramientasDelNavegador,
  miniaturaDeLaParte,
  OBJETIVO_BYTES,
  OBJETIVO_BYTES_VARIAS,
  LADO_VISTA_DE_LA_TANDA,
  type AjustesDeFoto,
  type FotoDecodificada,
  type FotoPreparada,
  type Herramientas,
} from '../camara/fotoDelTicket';
import { rechazoLocalDePartes, techoPorParte, useCapacidadOcrPaginas } from '../api/ocrPaginas';
import { analizarMuestra, LADO_MUESTRA, SIN_ANALISIS, type AnalisisDeFoto } from '../camara/mejoraDeFoto';
import { MARCO_ENTERO, recortePixeles, type Marco } from '../camara/marcoDelRecorte';
import { RecorteDelTicket } from '../components/RecorteDelTicket';
import { FotosAlVolver } from '../components/FotosAlVolver';
import { resolutionRequest } from '../api/restaurantResolution';
import { MAX_PERSONAS, canLabelPrivateUnknownRestaurant, validateRestaurantLabel } from '../api/mesaPresentation';

import { MOCK_RESTAURANTS } from '../api/mock/seedData';
import { createCardPaymentMethod } from '../api/stripe';
import type { CreateMesaResponse, OcrMerchant, PaymentMethod, Restaurant, TicketAdjustment, TicketTotals } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { primerNombre } from '../utils/identity';
import { AppBottomBar } from '../components/AppBottomBar';
import { AppHeaderFlow } from '../components/AppHeader';
import {
  CARD_RAIL_UNAVAILABLE_COPY,
  CardField,
  CardRailUnavailable,
  type CardFieldState,
} from '../components/CardField';
import { Icon } from '../components/Icon';
import { InviteFriends } from '../components/InviteFriends';
import { CardBrandChip, useToast } from '../components/ui';
import { navigate, replaceRoute } from '../router';
import { guardarTicketEscaneado } from './viajes/ticketEscaneado';
import { nombreDeViajeRecordado } from './viajes/circuloDelViaje';
import { useCapacidadViajes } from '../api/viajes';
import { Esqueleto } from '../components/Esqueleto';
import { formatMXN } from '../utils/format';
import { centsToString, sumCents } from '../utils/money';
import { ejemploLocal, useEjemplo } from '../ayuda/ejemplo/estadoEjemplo';
import { AccionesDeCompartirEjemplo, AmigosDeEjemplo } from '../ayuda/ejemplo/CompartirEjemplo';
import { CODIGO_EJEMPLO, PLATOS_DE_EJEMPLO, RESTAURANTE_DE_EJEMPLO, TOTAL_DE_EJEMPLO_CENTS } from '../ayuda/ejemplo/fixtureEjemplo';
import { precioDeLinea, totalDeLinea } from './lineaDelTicket';
import { filasDudosas, type MotivoDeDuda } from './filasDudosas';
import { estadoDelCuadre } from './cuadreDelTicket';
import { FranjaDelCuadre } from '../components/FranjaDelCuadre';
import { nombreDePlato } from '../utils/nombreDePlato';
import { createInFlightMutex } from '../utils/inFlight';
import { writeClipboardText } from '../utils/clipboard';
import { FilaDeTitulo } from '../components/TarjetaDeTitulo';
import { AyudaDeOpcion } from '../components/AyudaDeOpcion';
import { leerParteDelDetalle, type ParteDelDetalle, type TipSetting } from '../api/miParte';
import { guardarPropinaDeLaMesa } from '../api/propinaDeLaMesa';
import { PropinaDeLaMesa, dependenciasDePropina, useEstadoDePropina } from '../components/PropinaDeLaMesa';
import { mensajeDeRechazo, mismaPropina, rechazoOcultaElSelector } from './propinaDeLaMesaView';
import { useCapacidadFotoDelTicket } from '../api/fotoDelTicket';
import { textoDeSugerencia } from '../api/sugerencias';
import { useSugerenciaDeDividir } from './useSugerenciaDeDividir';
import { CodigoQr } from '../components/CodigoQr';

/**
 * Wizard del organizador (T2): scan → ticket → división → GARANTÍA (A-1,
 * pantalla que la maqueta no tenía) → compartir. La mesa recién existe
 * cuando la garantía queda autorizada: sin garantía no hay mesa (D1).
 */

type Step = 'scan' | 'ticket' | 'garantia' | 'threeds' | 'share';
type LinkState = 'idle' | 'loading' | 'ready' | 'error';

/**
 * D5: fila EDITABLE del ticket. El precio vive como string en pesos mientras
 * se tipea; a centavos enteros recién al calcular (sin floats).
 */
interface EditItem {
  name: string;
  priceStr: string;
  quantity: number;
  category?: string;
  confidence?: number;
  /** Señal del owner: se conserva incluso después de editar; no se finge certeza. */
  lowConfidence?: true;
  /**
   * AF-NOMBRES-CORREGIDOS · D240 punto 15 · lo que decía el ticket
   * (`original_name`, App Backend 2.170.0). `name` nace con el corregido; esto
   * se guarda para poder volver a él desde la edición del nombre.
   */
  originalName?: string;
}

export type TicketOpeningRoute = 'wait_for_user' | 'resolving_restaurant' | 'record_only_blocked' | 'create_without_money' | 'guarantee';

/** Decisión pura usada por el CTA: resolver nunca equivale a crear. */
export function ticketOpeningRoute(input: {
  userAction: boolean;
  restaurantReady: boolean;
  recordOnly: boolean;
  moneyEnabled: boolean;
}): TicketOpeningRoute {
  if (!input.userAction) return 'wait_for_user';
  if (!input.restaurantReady) return 'resolving_restaurant';
  if (input.recordOnly && input.moneyEnabled) return 'record_only_blocked';
  return input.moneyEnabled ? 'guarantee' : 'create_without_money';
}

/**
 * D484 · D486 · una parte de un ticket largo, ya preparada: el JPEG sin
 * metadatos que se sube y una miniatura chica para la tira (su URL de memoria).
 * Nunca la foto decodificada: cuatro fotos grandes en memoria son un riesgo en
 * Safari.
 */
/** D547 · suelta la miniatura y la vista de una foto de la tanda. */
function soltarVistas(f: { readonly miniatura: string | null; readonly vista: string | null }): void {
  if (f.miniatura) URL.revokeObjectURL(f.miniatura);
  if (f.vista) URL.revokeObjectURL(f.vista);
}

interface ParteDelTicket {
  readonly id: number;
  readonly foto: Blob;
  readonly miniatura: string | null;
}

/**
 * D509 · n322 · mide la foto recién llegada con una muestra chica: el borde
 * del ticket, el giro y el aviso de foco y luz. Si el navegador no da la
 * muestra (o algo falla), sin análisis: todo queda como antes.
 */
function analizarFotoRecibida<F>(foto: FotoDecodificada<F>, herramientas: Herramientas<F>): AnalisisDeFoto {
  try {
    const muestra = herramientas.muestrear?.(foto.fuente, LADO_MUESTRA);
    return muestra ? analizarMuestra(muestra.datos, muestra.ancho, muestra.alto) : SIN_ANALISIS;
  } catch {
    return SIN_ANALISIS;
  }
}

/**
 * D509 · lo que se le hace a la foto al codificarla: el giro medido y, con el papel desteñido, el realce. Sin
 * ninguno de los dos, `null`: la foto se codifica exactamente como antes.
 */
function ajustesDeLaFoto(analisis: AnalisisDeFoto): AjustesDeFoto | null {
  return analisis.giro !== 0 || analisis.realzar ? { giro: analisis.giro, realzar: analisis.realzar } : null;
}

// El pedido expande cada cantidad en unidades. El límite de AB es del arreglo resultante.
export function superaLimiteDePlatos(filas: readonly { quantity: number }[]) {
  return filas.reduce((n, fila) => n + fila.quantity, 0) > 100;
}

export function rechazoPorPlatos(status: number | null, code: string, extra: Record<string, unknown>) {
  return status === 400 && code === 'validation_error' && Array.isArray(extra.issues) &&
    extra.issues.some(i => i?.path === 'items' && i.message === 'Array must contain at most 100 element(s)');
}

export function ocrFailureIssue(code: string, status: number | null):
  'daily_quota' | 'budget_exhausted' | 'budget_unavailable' | 'too_large' | 'too_small' | 'image_type' | 'partes_pesadas' | 'ocr' {
  if (status === 429 && code === 'ocr_daily_quota_exhausted') return 'daily_quota';
  if (status === 429 && code === 'ocr_monthly_budget_exhausted') return 'budget_exhausted';
  if (status === 503 && code === 'ocr_budget_unavailable') return 'budget_unavailable';
  // D484 · D486 · App Backend 2.196.0: las fotos de un ticket largo, juntas, pasan el tope del dueño (o son más que
  // `max_pages`). Antes que el 413 de una foto: no es «la foto pesa más de 8 MB».
  if (code === 'pages_too_large' || code === 'too_many_pages') return 'partes_pesadas';
  // n81 · App Backend v2.133.0: la imagen es válida pero no se puede leer.
  if (status === 422 && code === 'ticket_image_too_small') return 'too_small';
  if (status === 413 || code === 'image_too_large') return 'too_large';
  if (status === 415 || code === 'unsupported_image_type_for_provider'
      || code === 'invalid_image_type' || code === 'invalid_multipart') return 'image_type';
  return 'ocr';
}

/**
 * n81 · el rechazo ANTES de subir, por tamaño. El techo es el de siempre
 * (8 MiB); el piso es el que publica el dueño en `features.ocr.min_image_bytes`
 * y SÓLO si lo publica: sin él (`null`), una foto chica se sube y decide el 422
 * del dueño, igual que antes. Ningún número propio hace de fuente de verdad.
 */
export function rechazoLocalDeImagen(
  bytes: number,
  maxBytes: number,
  minBytes: number | null,
): 'too_large' | 'too_small' | null {
  if (bytes > maxBytes) return 'too_large';
  if (minBytes !== null && bytes < minBytes) return 'too_small';
  return null;
}

/**
 * D360 · P04 · D371 · el precio de la línea: vacío es incompleto y «0» es un
 * plato válido de $0 (`lineaDelTicket.ts`). Sólo se llama al armar el alta, con
 * el ticket ya válido (todas las líneas completas), así que el `?? 0` no se usa.
 */
function priceCentsOf(it: EditItem): number {
  return precioDeLinea(it.priceStr) ?? 0;
}

function lineTotalCents(it: EditItem): number | null {
  return totalDeLinea(it.priceStr, it.quantity);
}

export function errorRestaurante(err: unknown, t: ReturnType<typeof useIdioma>['t']) {
  return extractApiError(err).status === 404
    ? t('No encontramos ese restaurante.')
    : t('No pudimos conectar. Prueba de nuevo.');
}

type Traducir = ReturnType<typeof useIdioma>['t'];

export function NotaErrorRestaurante({ mensaje }: { mensaje: string }) {
  return <div role="alert" className="note note-orange">{mensaje}</div>;
}

// Una carga por QR. Sólo «Continuar» reintenta después de una falla transitoria.
// El resultado identifica el restaurante, nunca abre una mesa por su cuenta.
export function iniciarCargaQR(
  pedir: () => ReturnType<typeof api.getRestaurant>,
  guardar: (restaurant: Restaurant) => void,
  avisar: (mensaje: string | null) => void,
  t: Traducir,
) {
  let vigente = true;
  let estado: 'pendiente' | 'reintentable' | 'ausente' | 'listo' = 'pendiente';

  async function cargar() {
    estado = 'pendiente';
    try {
      const { restaurant } = await pedir();
      if (!vigente) return;
      estado = 'listo';
      guardar(restaurant);
      avisar(null);
    } catch (err) {
      if (!vigente) return;
      estado = extractApiError(err).status === 404 ? 'ausente' : 'reintentable';
      avisar(errorRestaurante(err, t));
    }
  }

  void cargar();
  return {
    continuar() {
      if (!vigente || estado === 'ausente' || estado === 'listo') return;
      avisar(t('Identificando el restaurante… prueba de nuevo en un momento.'));
      if (estado === 'reintentable') void cargar();
    },
    cancelar() { vigente = false; },
  };
}

interface ResolucionTicket {
  sessionId: string;
  fingerprint: string;
  promise: ReturnType<typeof api.resolveRestaurant>;
}

export function resolverRestauranteTicket(
  resolutionRef: { current: ResolucionTicket | null },
  { sessionId, fingerprint }: Pick<ResolucionTicket, 'sessionId' | 'fingerprint'>,
  pedir: () => ReturnType<typeof api.resolveRestaurant>,
  { setRestaurant, setRestaurantRecordOnly, setRestaurantError, t }: {
    setRestaurant: (restaurant: Restaurant) => void;
    setRestaurantRecordOnly: (privado: boolean) => void;
    setRestaurantError: (mensaje: string | null) => void;
    t: Traducir;
  },
) {
  const current = resolutionRef.current;
  if (current && current.sessionId === sessionId && current.fingerprint === fingerprint) {
    return current.promise;
  }
  setRestaurantError(null);
  let promise: ReturnType<typeof api.resolveRestaurant>;
  promise = pedir()
    .then((result) => {
      // Si apareció un QR/fallback verificado, o arrancó otra resolución,
      // este resultado privado quedó obsoleto. Se devuelve al caller que lo
      // inició, pero no muta la identidad que usa la apertura de la mesa.
      if (resolutionRef.current?.promise !== promise) return result;
      setRestaurant(result.restaurant);
      setRestaurantRecordOnly(result.record_only);
      return result;
    })
    .catch((err) => {
      if (resolutionRef.current?.promise === promise) {
        resolutionRef.current = null;
        setRestaurantError(errorRestaurante(err, t));
      }
      throw err;
    });
  resolutionRef.current = { sessionId, fingerprint, promise };
  return promise;
}

// La referencia se conecta cuando aparece la hoja, después de montar el flujo.
function CapaTicket({ hoja, bloqueada, cerrar, children }: {
  hoja: React.RefObject<HTMLDivElement>;
  bloqueada: boolean;
  cerrar: () => void;
  children: React.ReactNode;
}) {
  useDeslizarParaCerrar(hoja, () => !bloqueada && !hoja.current?.closest('[inert]'), cerrar);
  return <div className="ticket-sheet-layer sheet-overlay">{children}</div>;
}

/**
 * AF-VIAJES · D242 · con `viajeId`, la cámara de siempre escanea un ticket del
 * viaje: pide `trip_version=1`, no resuelve restaurante, no ofrece «Cargarlo a
 * mano» (el ticket del viaje exige el recibo del escaneo) y lo leído va, en
 * memoria, a «Ticket nuevo» (`ticketEscaneado.ts`). Sin `viajeId`, la mesa de
 * siempre, sin un solo cambio.
 */
export function CreateMesaFlow({ viajeId = null }: { readonly viajeId?: string | null } = {}) {
  const enViaje = viajeId !== null;
  const { t } = useIdioma();
  // D464 · D466 · con la capacidad de la foto del ticket encendida (hoy, apagada), el escaneo avisa que se guarda.
  const capacidadFoto = useCapacidadFotoDelTicket();
  /**
   * D363 · D367 · la mesa de ejemplo del tutorial pasa por acá (2a → 2d). Con el
   * ejemplo activo la foto no se lee, el ticket es el del ejemplo, «Continuar»
   * no crea ninguna mesa y Compartir no genera link, invitaciones ni propina.
   * Nunca dentro de un viaje: el ejemplo es sólo de restaurante (D365).
   */
  const estadoDelEjemplo = useEjemplo();
  const ejemplo = estadoDelEjemplo.activo && !enViaje;
  /**
   * Revisión de V sobre ff5dec7 · el seguro: los platos del ejemplo están en pantalla (desde que llegan hasta que se
   * vuelve al principio o los reemplaza un ticket real). Con esto en `true`, ningún camino real sigue: ni
   * `resolveRestaurant` ni `createMesa`.
   */
  const ticketDeEjemploRef = useRef(false);
  // Si el ejemplo se apaga con su ticket en pantalla (alguien lo descartó, el motor de la guía no estaba), el flujo
  // vuelve a «Escanea el ticket» sin nada del ejemplo. De layout: antes de que nada vea los platos en modo real.
  const ejemploAntesRef = useRef(ejemplo);
  useLayoutEffect(() => {
    const antes = ejemploAntesRef.current;
    ejemploAntesRef.current = ejemplo;
    if (antes && !ejemplo && ticketDeEjemploRef.current) volverAlPrincipioDelEjemplo();
    // `volverAlPrincipioDelEjemplo` sólo usa setters y refs.
  }, [ejemplo]);
  // D250 · el escaneo de un viaje se titula «Ticket para {viaje}»: con el nombre
  // que dejó la pantalla del viaje o, si no hay (una recarga), el que da el dueño.
  const [nombreDelViaje, setNombreDelViaje] = useState<string | null>(() => nombreDeViajeRecordado(viajeId));
  const capacidadViajes = useCapacidadViajes();
  useEffect(() => {
    // Sin la capacidad confirmada no se pide (la fachada no pide Viajes a ciegas).
    if (viajeId === null || nombreDelViaje !== null || capacidadViajes !== 'encendida') return;
    let vivo = true;
    api.getViaje(viajeId).then((v) => { if (vivo) setNombreDelViaje(v.nombre); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [viajeId, nombreDelViaje, capacidadViajes]);
  // D237 · acá pasan las acciones sobre una mesa (crear, elegir, pagar,
  // cerrar, aceptar a alguien): al salir, lo guardado de las mesas para Inicio y
  // Mesas ya no se puede dar por cierto y se borra. La próxima visita pide.
  useEffect(() => () => olvidarLoDeMesas(), []);
  const { accept: acceptOcr, minImageBytes } = useOcrRail();
  const moneyRail = useMoneyRail();
  /**
   * 🔴 C3 · **la mesa sin garantía, y cuándo existe.**
   *
   * El dueño la admite SÓLO con el dinero apagado: con el riel vivo, pedir
   * `guarantee_method:'none'` devuelve `409 guarantee_required`
   * (`contract-mirror/routes/mesas.js:243-250`), porque «la garantía es lo que
   * hace que el restaurante cobre» sigue ratificado para el riel monetario.
   *
   * Por eso el front no elige: **lee**. Y exige el estado AUTORITATIVO, no la
   * simple ausencia de pagos: con el riel en `pending` no se sabe qué modo rige,
   * y abrir una mesa sin garantía contra un backend que sí cobra sería crear una
   * mesa que el restaurante no puede cobrar. Mientras no se sepa, no se abre.
   */
  const sinGarantia = moneyRail.status === 'authoritative' && !moneyRail.puedeCargarTarjeta;
  // OLA 5D · el método "Saldo PayMe" de la garantía lo habilita el BACKEND.
  const { walletRailEnabled } = useWalletRail();
  const toast = useToast();
  // Nombre propio visible en la cabecera; nunca cae al `payme_id`.
  const { session } = useAuth();
  const { actor, error: actorError } = useMoneyActor();
  const [step, setStep] = useState<Step>('scan');
  const [scanning, setScanning] = useState(false);
  /**
   * D202 · H-03 (auditoría Codex): dos toques en Capturar iniciaban dos
   * lecturas. `scanning` se prende recién al empezar la lectura y el JPEG se
   * espera antes: en ese hueco pasaban los dos. La reserva es una ref que se
   * toma ANTES del primer await: un estado llega al render siguiente, tarde
   * para un segundo toque en el mismo tick. Desde ese render los botones quedan
   * deshabilitados por `capturando` y, sin volver a habilitarse, por
   * `scanning`: los dos cambian en el mismo render cuando llega el JPEG.
   * D212 · el JPEG ahora es el de la foto preparada (`recibirFoto`).
   */
  const capturandoRef = useRef(false);
  const [capturando, setCapturando] = useState(false);
  /**
   * El intento de lectura vigente. Cambia al empezar otro (capturar o elegir de
   * la galería) y al desmontar: salir de la cámara navega a Inicio y desmonta
   * esta pantalla. Una captura o una respuesta que llega tarde de un intento que
   * ya no es el vigente se descarta, sin pantalla ni restaurante.
   */
  const intentoLecturaRef = useRef(0);
  useEffect(() => () => { intentoLecturaRef.current += 1; }, []);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [editItems, setEditItems] = useState<EditItem[]>([]);
  /**
   * §1.6 · qué salió mal en la captura. Son estados distintos porque tamaño,
   * formato, cero ítems y proveedor caído tienen salidas/consejos diferentes;
   * colapsarlos vuelve falsa al menos una explicación.
   */
  const [scanIssue, setScanIssue] = useState<
    'ocr' | 'no_items' | 'no_prices' | 'provider' | 'image_type' | 'too_large' | 'too_small'
    | 'daily_quota' | 'budget_exhausted' | 'budget_unavailable' | 'partes_pesadas' | 'limite_partes' | null
  >(null);
  /**
   * §1.3 · el total que el OCR leyó del ticket IMPRESO, tal como vino. Existe
   * sólo para poder contrastarlo contra la suma de las filas y avisar la
   * diferencia: antes se descartaba, y por eso la observación "chequeá que el
   * total coincida" no podía detectar nada — el total en pantalla ERA la suma.
   *
   * NUNCA viaja al backend. Lo que se manda en `total_cents` sigue siendo la
   * suma de lo que la persona ve y editó (ver el guardarraíl de D5 más abajo):
   * si mandáramos el del OCR, un ticket mal leído abriría una mesa por un monto
   * que nadie miró, y la garantía retiene ese monto.
   */
  const [scannedTotalCents, setScannedTotalCents] = useState<number | null>(null);
  /**
   * D209 · el subtotal y el IVA de la lectura, cuando el dueño los publica
   * (`ticket_totals`). Como el total impreso, sólo se MUESTRAN: nunca viajan en
   * el alta (el dueño los toma del recibo firmado) y el IVA no se reparte (D215).
   */
  const [scannedTotals, setScannedTotals] = useState<TicketTotals | null>(null);
  /** D218 · el descuento impreso de la lectura, aparte. Tampoco se reparte. */
  const [scannedAdjustments, setScannedAdjustments] = useState<TicketAdjustment[] | null>(null);
  /** §1.3 · "Modificar ítems": vista normal ↔ modo edición, y qué fila se abrió. */
  const [editingItems, setEditingItems] = useState(false);
  const [expandedItem, setExpandedItem] = useState<number | null>(null);
  const expandedRowRef = useRef<HTMLDivElement | null>(null);
  const removedItemFocusRef = useRef<number | null>(null);
  /**
   * La fila que se abre puede quedar FUERA de la pantalla — pasa siempre al
   * agregar un consumo, porque nace al final de una lista de seis. Abrir un
   * campo que la persona no ve es lo mismo que no abrirlo: se queda mirando la
   * lista sin entender qué pasó. Verificado a 375px, que es donde ocurre.
   */
  useLayoutEffect(() => {
    if (expandedItem === null) return;
    expandedRowRef.current?.scrollIntoView({ block: 'nearest' });
    // El lápiz se desmontó: la primera tecla tiene que llegar a esta fila.
    const row = expandedRowRef.current;
    const nombre = row?.querySelector<HTMLInputElement>('input.tk-edit-input:not(.amt)');
    // Al agregar, la primera tarea es nombrar el consumo; un lápiz conserva el precio.
    (nombre?.value === '' ? nombre : row?.querySelector<HTMLInputElement>('input.amt'))?.focus();
  }, [expandedItem]);
  // TRES formas en la UI (§1.3-bis) y DOS en el contrato: la traducción vive
  // entera en `divisionModo.ts`, nunca acá.
  const [division, setDivision] = useState<ModoUI>('consumo');
  /** D366 · el «?» abierto de «¿Cómo dividen?», uno a la vez (o ninguno). */
  const [ayudaAbierta, setAyudaAbierta] = useState<ModoUI | null>(null);
  const idDeLasAyudas = useId();
  // El ticket nace PLEGADO. `totalMismatch` lo fuerza a abrirse, así que este
  // booleano es la intención de la persona, no el estado visible.
  const [ticketAbierto, setTicketAbierto] = useState(false);
  // D363 · en el ejemplo, cerrar la hoja del ticket (3a) es llegar a ¿Cómo dividen? (2c).
  useEffect(() => {
    if (ejemplo && step === 'ticket' && !ticketAbierto) ejemploLocal.irA('dividir');
  }, [ejemplo, step, ticketAbierto]);
  // Y al revés: el Siguiente de la guía en 3a mueve la fase, y la hoja se cierra (sin un toque sintético). Sólo en ese
  // paso de fase: si la persona la vuelve a abrir en 2c, queda abierta.
  const faseAnteriorRef = useRef(estadoDelEjemplo.fase);
  useEffect(() => {
    const anterior = faseAnteriorRef.current;
    faseAnteriorRef.current = estadoDelEjemplo.fase;
    if (ejemplo && anterior === 'ticket' && estadoDelEjemplo.fase === 'dividir') setTicketAbierto(false);
  }, [ejemplo, estadoDelEjemplo.fase]);
  /**
   * §1.4 (spec 2026-08-06): el stepper se pregunta SIEMPRE y nace SIN ELEGIR.
   * Acá vivía `useState(4)` — un 4 que en modo consumo nadie veía ni podía
   * editar, viajaba como `expected_participants` y era lo único que separaba
   * al usuario de una base de propina = la cuenta entera (÷1, el default del
   * contrato). El número correcto no existe: por eso se pregunta, no se
   * inventa. `null` = todavía no eligió, mismo patrón que la propina.
   */
  const [participants, setParticipants] = useState<number | null>(null);
  const [stepperPulse, setStepperPulse] = useState(false);
  const stepperRef = useRef<HTMLDivElement | null>(null);
  /**
   * Lo mismo que el stepper, para el TICKET incompleto — §5 bis · E, adjudicado
   * por Diseño el 2026-08-21 (`diseno@0206d44`): el círculo no se apaga por
   * falta de un dato. 🔴 D231 (Mati, «Quitarlo del todo»): ya no dice por qué —
   * ni la fila sobre la barra ni el toast—; abre el ticket y lo hace latir.
   */
  const [ticketPulse, setTicketPulse] = useState(false);
  const ticketRef = useRef<HTMLDivElement | null>(null);
  const ticketTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cuerpoDivision = useRef<HTMLDivElement>(null);
  const [divisionDesplazable, setDivisionDesplazable] = useState(false);
  useLayoutEffect(() => {
    const cuerpo = cuerpoDivision.current;
    const pantalla = cuerpo?.parentElement;
    const titulo = cuerpo?.previousElementSibling;
    const total = cuerpo?.firstElementChild;
    const radio = cuerpo?.querySelector('.div-card');
    const barra = pantalla?.querySelector('.appbar-block');
    if (!pantalla || !titulo || !total || !radio || !barra) return;

    const medir = () => {
      const altoBajoTitulo = pantalla.getBoundingClientRect().bottom - titulo.getBoundingClientRect().bottom;
      const espacioParaOpciones = altoBajoTitulo - total.getBoundingClientRect().height
        - barra.getBoundingClientRect().height - 10; // Margen sobre la tarjeta del total.
      setDivisionDesplazable(espacioParaOpciones < radio.getBoundingClientRect().height * 2);
    };
    medir();
    const observer = new ResizeObserver(medir);
    for (const elemento of [pantalla, titulo, total, radio, barra]) observer.observe(elemento);
    return () => observer.disconnect();
  }, [step]);
  const ticketCloseRef = useRef<HTMLButtonElement | null>(null);
  // Piso del CONTRATO, no inventado: `schemas/index.js` exige >= 2 en partes
  // iguales (refine sobre division_mode) y >= 1 en el resto.
  const pisoComensales = pisoDe(division);
  // La pregunta describe qué significa N en cada modo. Visible y accesible
  // salen de la misma clave para que no puedan divergir.
  const preguntaStepper = tituloStepper(division) === '¿Cuántos pagan?'
    ? t('¿Cuántos pagan?')
    : t('¿Cuántos son en la mesa?');
  const [method, setMethod] = useState<'card' | 'wallet'>('card');
  // D4: tarjetas guardadas. `cardChoice` es el pm_… elegido o 'new' (otra
  // tarjeta); `saveCard` = checkbox "guardar" — nace DESMARCADO (Mati,
  // 2026-08-06; el porqué vive en `saveCardView.ts`).
  const [cards, setCards] = useState<PaymentMethod[]>([]);
  const [cardsLoaded, setCardsLoaded] = useState(false);
  const [cardChoicePulse, setCardChoicePulse] = useState(false);
  const cardChoicesRef = useRef<HTMLDivElement | null>(null);
  /**
   * 🔴 ORDEN 1-B · `cardChoice` también puede estar SIN ELEGIR (`''`), y ese
   * estado no existía. Sus dos valores previos —el uuid de una guardada o
   * `'new'`— son los dos una AFIRMACIÓN sobre con qué se garantiza; después de
   * un reload sobre una apertura congelada no tenemos derecho a hacer ninguna.
   * Ver `sinAutoseleccionRef`.
   */
  const [cardChoice, setCardChoice] = useState<string>('new');
  const [saveCard, setSaveCard] = useState(GUARDAR_TARJETA_DEFAULT);
  /**
   * 🔴 ORDEN 1-B · LA UI NO PUEDE ATRIBUIRLE LA GARANTÍA A UNA TARJETA QUE NO
   * ELIGIÓ NADIE.
   *
   * `loadCards()` autoselecciona la tarjeta DEFAULT. Después de recargar sobre
   * una apertura congelada eso produce una MENTIRA VISUAL: si la garantía se
   * hizo con una guardada NO-default, la pantalla muestra la default como
   * seleccionada y los botones están deshabilitados, así que la persona
   * tampoco puede corregirlo.
   *
   * Y en un caso NO es sólo visual: si el diagnóstico dice `not_found` —la
   * creación nunca ocurrió— el reenvío CREA por primera vez, y entonces la
   * fuente que mandamos ES la que respalda la garantía. Autoseleccionar la
   * default ahí garantizaría una mesa con una tarjeta que la persona no eligió.
   *
   * G-38 quedó cerrado owner-first: el backend publica sólo el UUID interno
   * guardado. Se restaura exclusivamente si sigue en la lista activa; null,
   * ausencia o una tarjeta eliminada conservan el estado sin elección.
   */
  const sinAutoseleccionRef = useRef(false);
  const [reconciledSavedPaymentMethodId, setReconciledSavedPaymentMethodId] =
    useState<string | null | undefined>(undefined);
  const reconciledSourceAppliedRef = useRef(false);
  const fuenteGarantiaExacta = fuenteGuardadaVigente(reconciledSavedPaymentMethodId, cards);
  const fuenteGarantiaRestaurada = fuenteGarantiaExacta !== SIN_TARJETA_ELEGIDA;
  useEffect(() => {
    if (reconciledSavedPaymentMethodId === undefined || reconciledSourceAppliedRef.current) return;
    if (reconciledSavedPaymentMethodId !== null && !cardsLoaded) return;
    reconciledSourceAppliedRef.current = true;
    sinAutoseleccionRef.current = true;
    setCardChoice(fuenteGarantiaExacta);
  }, [cardsLoaded, fuenteGarantiaExacta, reconciledSavedPaymentMethodId]);
  const [busy, setBusy] = useState(false);
  const createInFlightRef = useRef(createInFlightMutex());
  const [ticketContinuing, setTicketContinuing] = useState(false);
  const turnoContinuacion = useRef(0);
  const ticketContinueInFlightRef = useRef(createInFlightMutex());
  const confirm3dsInFlightRef = useRef(createInFlightMutex());
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreateMesaResponse | null>(null);
  /**
   * D344 · la propina de la mesa en «Compartir la mesa», apenas se crea la mesa
   * sin garantía y antes de que salga el link (respuesta 1 de V). La vista
   * previa necesita `share_totals`, que existe recién con la mesa: se lee el
   * detalle negociado una vez. El pedido vive en `propinaDeLaMesa.ts` y
   * sobrevive a irse de esta pantalla; «Tu mesa» espera su respuesta.
   */
  const [parteAlCompartir, setParteAlCompartir] = useState<ParteDelDetalle | null>(null);
  const codigoCreado = created?.mesa.code ?? null;
  const creadaSinGarantia = created?.guarantee.method === 'none';
  const cuentaDePropina = session?.principal_id ?? null;
  const clavePropina = useMemo(
    () => (cuentaDePropina && codigoCreado ? { cuenta: cuentaDePropina, code: codigoCreado } : null),
    [cuentaDePropina, codigoCreado],
  );
  const estadoPropina = useEstadoDePropina(clavePropina);
  const sesionDePropinaRef = useRef(session);
  sesionDePropinaRef.current = session;
  useEffect(() => {
    setParteAlCompartir(null);
    // D363 · en el ejemplo no corre: no hay `created` (la mesa de ejemplo no se crea), así que no hay código.
    if (step !== 'share' || !codigoCreado || !creadaSinGarantia || !sinGarantia || enViaje) return;
    let vigente = true;
    api.getMesa(codigoCreado)
      .then((r) => { if (vigente) setParteAlCompartir(leerParteDelDetalle(r.mesa)); })
      .catch(() => undefined);
    return () => { vigente = false; };
  }, [step, codigoCreado, creadaSinGarantia, sinGarantia, enViaje]);
  // Un rechazo que saca el selector de la pantalla se avisa afuera de él.
  const faseDePropinaRef = useRef(estadoPropina.fase);
  useEffect(() => {
    const antes = faseDePropinaRef.current;
    faseDePropinaRef.current = estadoPropina.fase;
    if (antes === 'guardando' && estadoPropina.fase === 'rechazada' && rechazoOcultaElSelector(estadoPropina.codigo)) {
      toast(mensajeDeRechazo(estadoPropina, t));
    }
  }, [estadoPropina, toast, t]);
  const [link, setLink] = useState<string | null>(null);
  const [linkState, setLinkState] = useState<LinkState>('idle');
  const [linkError, setLinkError] = useState<string | null>(null);
  const linkAttemptsRef = useRef<Map<string, string>>(new Map());
  const linkInFlightRef = useRef(createInFlightMutex());
  const fileInput = useRef<HTMLInputElement | null>(null);
  /**
   * D212 · la foto del paso 1, ya preparada, en pantalla mientras se sube. La
   * cámara es la nativa del teléfono (`camaraNativa`): la foto llega por
   * `alRecibirFotoDeLaCamara` mientras se está en el paso, o por la galería.
   */
  const [captura, setCaptura] = useState<string | null>(null);
  useEffect(() => () => { if (captura) URL.revokeObjectURL(captura); }, [captura]);
  /**
   * D222 · la foto recién llegada, decodificada UNA vez, en pantalla con el
   * marco hasta «Usar foto». `origen` decide el texto y la salida de «Sacar
   * otra» (la cámara) o «Elegir otra» (la galería). `intento` es el de
   * `intentoLecturaRef` de cuando llegó: una foto de un intento abandonado no
   * se usa. El marco arranca en la foto entera: sin tocarlo, se manda entera.
   */
  const [recortando, setRecortando] = useState<{
    foto: FotoDecodificada<HTMLImageElement>;
    herramientas: Herramientas<HTMLImageElement>;
    origen: 'camara' | 'galeria';
    intento: number;
    /** D509 · n322 · el borde del ticket, el giro y los avisos de foco y luz, medidos al llegar. */
    analisis: AnalisisDeFoto;
  } | null>(null);
  const [marco, setMarco] = useState<Marco>(MARCO_ENTERO);
  /** D222 · el recorte no se pudo dibujar y se mandó la foto entera. */
  const [recorteFallido, setRecorteFallido] = useState(false);
  /**
   * D484 · D486 · varias fotos de un ticket largo. Mati: «Otra idea: sacar mas de una foto para tickets
   * largos...implementala»; D486: hasta 4 fotos, también en Viajes. Sólo con la capacidad `ocr_pages` encendida y
   * fuera del ejemplo de la guía: sin ella, esta pantalla es la de siempre.
   *
   * Las partes ya preparadas van en el orden del papel, de arriba hacia abajo, sólo en memoria (`fotosEnMemoria.ts`).
   * No se reordenan ni se deduplican: la unión la decide el dueño. Se sueltan al salir del paso o de la pantalla.
   */
  const capacidadPartes = useCapacidadOcrPaginas();
  const variasFotos = capacidadPartes !== null && !ejemplo;
  const maxPartes = capacidadPartes?.maxPartes ?? 1;
  const [partes, setPartes] = useState<readonly ParteDelTicket[]>([]);
  const partesRef = useRef(partes);
  partesRef.current = partes;
  const idDeParteRef = useRef(0);
  /** Cambia al soltar las partes: una parte que termina de prepararse después ya no es de este ticket. */
  const generacionDePartesRef = useRef(0);
  /** La parte que se está preparando al tocar «Agregar otra parte», mientras la cámara ya está abierta. */
  const preparandoParteRef = useRef<Promise<void> | null>(null);
  const [preparandoParte, setPreparandoParte] = useState(false);
  /** La parte que el dueño rechazó (`page_index`): se marca y se pide repetirla. */
  const [parteConError, setParteConError] = useState<number | null>(null);
  /** La parte que se está volviendo a sacar: la foto del marco la reemplaza en su lugar. */
  const [reemplazando, setReemplazandoEstado] = useState<number | null>(null);
  const reemplazandoRef = useRef<number | null>(null);
  const setReemplazando = useCallback((i: number | null) => {
    reemplazandoRef.current = i;
    setReemplazandoEstado(i);
  }, []);
  /** D484 · la lectura de varias fotos avisó que no pudo saber cuántos renglones se repetían entre ellas. */
  const [solapeIncierto, setSolapeIncierto] = useState(false);
  const soltarPartes = useCallback(() => {
    generacionDePartesRef.current += 1;
    for (const p of partesRef.current) if (p.miniatura) URL.revokeObjectURL(p.miniatura);
    partesRef.current = [];
    setPartes([]);
    setParteConError(null);
    setReemplazando(null);
  }, [setReemplazando]);
  useEffect(() => () => {
    generacionDePartesRef.current += 1;
    for (const p of partesRef.current) if (p.miniatura) URL.revokeObjectURL(p.miniatura);
  }, []);
  /**
   * D547 · las fotos que la cámara nativa mandó y esperan el ✓ de «la pantalla al volver» (`FotosAlVolver`).
   * D935 muestra la última foto grande. Se guardan los originales, sólo en memoria: el recuadro los decodifica de
   * a uno después del ✓ y las partes salen de ahí (`prepararParte`, sin EXIF). Sólo con la capacidad de varias fotos y
   * sólo las de la cámara: la galería y la foto que repite una parte van al recuadro como siempre.
   *
   * Auditoría de PR108, punto 4 · la pantalla NO dibuja el original (un 12 MP son ~46 MiB decodificado; con cuatro, una
   * pestaña de Safari se puede recargar y perder las fotos). Al llegar, cada foto se decodifica una vez, de a una
   * (`vistasDeLaTandaRef`), se sacan una miniatura chica y una vista de 1024 (`miniaturaDeLaParte`) y la decodificación
   * se suelta. La foto grande que queda en memoria es sólo la del recuadro, como en D484.
   */
  const [tanda, setTanda] = useState<readonly {
    id: number;
    original: Blob;
    /** La de la fila, chica. `null` mientras se prepara o si el navegador no pudo dibujarla. */
    miniatura: string | null;
    /** La de la foto grande, de hasta 1024. `null` igual. */
    vista: string | null;
  }[]>([]);
  const tandaRef = useRef(tanda);
  tandaRef.current = tanda;
  const idDeFotoRef = useRef(0);
  /** La preparación de las vistas de la tanda en curso: la siguiente foto (o el recuadro) espera a que termine. */
  const vistasDeLaTandaRef = useRef<Promise<void>>(Promise.resolve());
  /** D547 · la foto de la tanda que no se pudo usar en el recuadro (su número): la pantalla lo avisa. */
  const [avisoDeLaTanda, setAvisoDeLaTanda] = useState<number | null>(null);
  /**
   * D547 · después del ✓, la foto de la tanda que está en el recuadro (`indice`) y cuántas partes había antes de la
   * tanda (`partesAntes`): «Volver a las fotos» deja sólo esas.
   */
  const [secuencia, setSecuenciaEstado] = useState<{ indice: number; partesAntes: number } | null>(null);
  const secuenciaRef = useRef(secuencia);
  const setSecuencia = useCallback((s: { indice: number; partesAntes: number } | null) => {
    secuenciaRef.current = s;
    setSecuenciaEstado(s);
  }, []);
  const soltarTanda = useCallback(() => {
    for (const f of tandaRef.current) soltarVistas(f);
    tandaRef.current = [];
    setTanda([]);
    setAvisoDeLaTanda(null);
    setSecuencia(null);
  }, [setSecuencia]);
  useEffect(() => () => {
    for (const f of tandaRef.current) soltarVistas(f);
    // Una vista que termina de prepararse después ya no tiene tanda donde quedar.
    tandaRef.current = [];
  }, []);
  // La foto en recorte es de esta pantalla: se suelta al reemplazarla o al irse.
  // Con «Usar foto» la suelta `codificarFoto`, y antes se saca de acá.
  const recortandoRef = useRef(recortando);
  recortandoRef.current = recortando;
  const soltarRecorte = useCallback(() => {
    const actual = recortandoRef.current;
    recortandoRef.current = null;
    if (actual) {
      actual.foto.soltar();
      actual.herramientas.terminar();
    }
    setRecortando(null);
  }, []);
  useEffect(() => () => {
    const actual = recortandoRef.current;
    recortandoRef.current = null;
    if (actual) {
      actual.foto.soltar();
      actual.herramientas.terminar();
    }
  }, []);
  useEffect(() => {
    if (step !== 'scan') {
      soltarRecorte();
      soltarPartes();
      soltarTanda();
    }
  }, [step, soltarRecorte, soltarPartes, soltarTanda]);
  const recibirFotoRef = useRef(recibirFoto);
  recibirFotoRef.current = recibirFoto;
  useEffect(() => {
    if (step !== 'scan') return undefined;
    // D368 · la que llega del menú del teléfono puede ser del carrete: se trata
    // como de la galería («Elegir otra» en el marco).
    return alRecibirFotoDeLaCamara((foto, origen) => {
      void recibirFotoRef.current(foto, origen === 'menu' ? 'galeria' : 'camara');
    });
  }, [step]);
  const [cardEl, setCardEl] = useState<StripeCardElement | null>(null);
  const [cardState, setCardState] = useState<CardFieldState>({
    complete: false,
    error: null,
    empty: true,
  });
  // Espejo en ref para que loadCards (async) lea el estado ACTUAL del campo y
  // no pise la selección si el usuario ya empezó a tipear (race de red lenta).
  const cardStateRef = useRef(cardState);
  const handleCardChange = useCallback((s: CardFieldState) => {
    cardStateRef.current = s;
    setCardState(s);
  }, []);

  function finishTicketContinuation() {
    ticketContinueInFlightRef.current.leave();
    setTicketContinuing(false);
  }

  /**
   * G-01 RESUELTO (backend v2.21): el restaurante se resuelve contra
   * GET /restaurants/:id. El id llega por el QR de la mesa (`?r=<uuid>`) y,
   * como fallback de la demo, por VITE_RESTAURANT_ID. Un 404 = QR viejo o
   * restaurante suspendido: se avisa ANTES de dejar armar la mesa.
   */
  const restaurantId =
    QR_RESTAURANT_ID ??
    (IS_MOCK && moneyRail.status === 'authoritative' && moneyRail.puedeCargarTarjeta
      ? MOCK_RESTAURANTS[0].id
      : ((import.meta.env.VITE_RESTAURANT_ID as string | undefined) ?? ''));
  /**
   * B-06: clave estable del intento de ABRIR mesa, derivada del CONTENIDO
   * (restaurante + total + división + garantía). Editar el ticket después de
   * un error ambiguo es otra mesa, no el mismo intento: con un scope fijo
   * daba `409 idempotency_conflict` y quedaba trabado.
   *
   * El total entra porque es lo que se retiene: una garantía por otro monto
   * NUNCA puede replayar la anterior.
   */
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [restaurantRecordOnly, setRestaurantRecordOnly] = useState(false);
  const [restaurantError, setRestaurantError] = useState<string | null>(null);
  const [ocrMerchant, setOcrMerchant] = useState<OcrMerchant | undefined>();
  /**
   * AF-ORIGEN-POR-PLATO · decisión 141 · el `receipt` del ÚLTIMO escaneo, tal
   * cual llegó del OCR. Sólo en memoria de este flujo: no se guarda en
   * storage ni en el journal (que guarda huellas). Viaja como `ocr_receipt` en
   * el alta aunque la persona haya editado ítems: el servidor decide, plato por
   * plato, qué salió del ticket. Sigue el mismo camino que `ocrMerchant`: cada
   * lectura lo reemplaza, y se borra con una sesión nueva y al volver a la
   * cámara, que es la única entrada a Escanear después de un ticket. Por eso
   * «Cargarlo a mano», que sólo existe en Escanear, nunca encuentra un recibo
   * viejo. No se muestra en ningún lado.
   */
  const ocrReceiptRef = useRef<string | null>(null);
  const [restaurantLabel, setRestaurantLabel] = useState('');
  /**
   * AF-NOMBRE-EN-TICKET · pedido 127 de Mati: el nombre se pone o se cambia
   * desde la hoja del ticket, con un lápiz. Se edita un BORRADOR y «Guardar» lo
   * pasa a `restaurantLabel`, que es lo único que viaja (como antes).
   * `nombreRechazado`: el dueño contestó 409 `restaurant_label_not_allowed` al
   * último nombre guardado. `nombreErrorEnPantalla`: el error apareció al tocar
   * Continuar, así que también se dice en la pantalla, con «Editar en el ticket».
   */
  const [editandoNombre, setEditandoNombre] = useState(false);
  const [borradorNombre, setBorradorNombre] = useState('');
  const [nombreRechazado, setNombreRechazado] = useState(false);
  const [nombreErrorEnPantalla, setNombreErrorEnPantalla] = useState(false);
  const campoNombreRef = useRef<HTMLInputElement | null>(null);
  const ticketFallbackRef = useRef<string | null>(null);
  const resolutionRef = useRef<ResolucionTicket | null>(null);
  const cargaQR = useRef<ReturnType<typeof iniciarCargaQR> | null>(null);
  // Los handlers de captura atraviesan awaits del OCR. Estas refs les permiten
  // consultar la fuente vigente después del await, en vez de la del render que
  // inició la captura.
  const restaurantIdRef = useRef(restaurantId);
  const restaurantRef = useRef(restaurant);
  restaurantIdRef.current = restaurantId;
  restaurantRef.current = restaurant;
  const effectiveRestaurantId = restaurant?.id ?? restaurantId;
  // n420 · «dividir como siempre», APAGADO hoy: sin la capacidad del `/config` no pide nada ni cambia nada.
  const sugerencia = useSugerenciaDeDividir({
    activo: step === 'ticket' && !enViaje && !ejemplo,
    listo: restaurant !== null || restaurantRecordOnly || restaurantError !== null,
    restaurantId: effectiveRestaurantId || null,
    session,
  });
  const mesaScopeBase = actor
    ? scopeForActor(actor, `mesa:${effectiveRestaurantId || 'sin-restaurante'}`)
    : '';
  useEffect(() => {
    // D363 · el ejemplo trae su restaurante: no se lee el del QR.
    if (ejemplo) return;
    if (!restaurantId) {
      // n179: sin QR, la identidad se obtiene del ticket y se resuelve por el
      // endpoint autenticado. La ausencia ya no es un error previo al OCR.
      setRestaurant(null);
      setRestaurantRecordOnly(false);
      setRestaurantError(null);
      return;
    }
    // El fallback demo depende de una capability asíncrona: el OCR puede haber
    // empezado sin `restaurantId` y seguir resolviendo un registro privado
    // cuando el config habilita el restaurante verificado. Esa resolución ya
    // no pertenece a la fuente vigente y no debe poder pisarla al terminar.
    resolutionRef.current = null;
    setRestaurant(null);
    setRestaurantRecordOnly(false);
    setRestaurantError(null);
    const carga = iniciarCargaQR(
      () => api.getRestaurant(restaurantId),
      restaurant => {
        setRestaurant(restaurant);
        setRestaurantRecordOnly(false);
      },
      setRestaurantError, t,
    );
    cargaQR.current = carga;
    return () => {
      carga.cancelar();
      cargaQR.current = null;
    };
  }, [restaurantId, ejemplo]);

  useEffect(() => {
    // Una sesión nueva nunca hereda el fallback ni el resultado privado de la
    // anterior. El mock y el owner aíslan por usuario; el front también.
    ticketFallbackRef.current = null;
    resolutionRef.current = null;
    ocrReceiptRef.current = null;
    setOcrMerchant(undefined);
    setRestaurantLabel('');
    setEditandoNombre(false);
    setNombreRechazado(false);
    setNombreErrorEnPantalla(false);
    if (!restaurantId) {
      setRestaurant(null);
      setRestaurantRecordOnly(false);
    }
  }, [session?.principal_id]);

  // Sin QR + resolución genérica sin señales sólo puede provenir del fallback
  // privado de esta cuenta. Se deriva de esas señales durables y no del flag
  // transitorio `recordOnly`, que también gobierna el ruteo y puede cambiar en
  // una actualización de sesión mientras termina el OCR.
  const restaurantLabelEligible = canLabelPrivateUnknownRestaurant({
    hasRestaurantFromQr: !!restaurantId,
    restaurantName: restaurant?.name,
    ocrName: ocrMerchant?.name,
    ocrRfc: ocrMerchant?.rfc,
  });
  const restaurantLabelValidation = validateRestaurantLabel(restaurantLabel);
  const normalizedRestaurantLabel = restaurantLabelEligible && restaurantLabelValidation.ok
    ? restaurantLabelValidation.normalized
    : null;
  const mensajeNombreInvalido = (v: typeof restaurantLabelValidation) => (v.ok
    ? null
    : v.reason === 'control_character'
      ? t('El nombre no puede contener saltos de línea ni caracteres de control.')
      : t('Usa un nombre de hasta 200 caracteres.'));
  const restaurantLabelError = mensajeNombreInvalido(restaurantLabelValidation);
  const validacionBorrador = validateRestaurantLabel(borradorNombre);
  const errorBorrador = mensajeNombreInvalido(validacionBorrador);
  const errorNombreRechazado = t('No podemos usar ese nombre para este restaurante. Déjalo vacío o cámbialo y prueba de nuevo.');
  /** El error del nombre GUARDADO: la validación local o el 409 del dueño. */
  const errorDelNombre = restaurantLabelEligible
    ? restaurantLabelError ?? (nombreRechazado ? errorNombreRechazado : null)
    : null;

  function empezarEdicionNombre() {
    setBorradorNombre(restaurantLabel);
    setEditandoNombre(true);
  }
  function guardarNombre() {
    if (!validateRestaurantLabel(borradorNombre).ok) return;
    setRestaurantLabel(borradorNombre);
    setNombreRechazado(false);
    setNombreErrorEnPantalla(false);
    setEditandoNombre(false);
  }

  async function resolveTicketRestaurant(merchant: OcrMerchant | undefined) {
    // El seguro: con los platos del ejemplo en pantalla no se resuelve nada contra el servidor.
    if (ticketDeEjemploRef.current) return null;
    if (restaurantIdRef.current) {
      return restaurantRef.current
        ? { restaurant: restaurantRef.current, record_only: false as const }
        : null;
    }
    const sessionId = session?.principal_id;
    if (!sessionId) {
      setRestaurantError(t('No pudimos identificar el restaurante: entra desde el QR de la mesa.'));
      return null;
    }
    ticketFallbackRef.current ??= crypto.randomUUID();
    const request = resolutionRequest(merchant, ticketFallbackRef.current);
    const fingerprint = JSON.stringify({
      name: request.name ?? null,
      rfc: request.rfc ?? null,
      fallback: request.fallback_key,
      // D504 · otra lectura del mismo comercio que ahora trae la dirección es otro pedido.
      address: request.address ?? null,
    });
    return resolverRestauranteTicket(
      resolutionRef, { sessionId, fingerprint }, () => api.resolveRestaurant(request),
      { setRestaurant, setRestaurantRecordOnly, setRestaurantError, t },
    );
  }
  // D5: el total SIEMPRE sale de lo que el usuario ve/editó — guardarraíl:
  // si el total está mal, la división está mal.
  const lineTotals = editItems.map(lineTotalCents);
  const ticketCompleto = lineTotals.every((line) => line !== null);
  let total = 0;
  try {
    total = lineTotals.some((line) => line === null)
      ? 0
      : sumCents(...lineTotals as number[]);
  } catch {
    total = 0;
  }
  // Los campos son los MISMOS que el backend hashea en `PAYLOAD_KEYS.create_mesa`.
  // La tarjeta elegida queda AFUERA a propósito, igual que allá: el `pm_` de una
  // tarjeta tipeada cambia en cada invocación de Stripe.js, y meterlo acá haría
  // que cambiar de tarjeta abriera una segunda mesa con un segundo hold.
  const contentScope = actor
    ? scopeForActor(actor, `mesa:${effectiveRestaurantId || 'sin-restaurante'}|${normalizedRestaurantLabel ?? ''}|${total}|${division}|${participants}|${method}`)
    : '';
  /**
   * Intento de apertura SIN CONFIRMAR (error ambiguo). La mesa puede existir
   * ya, con su garantía por el TOTAL retenida. Mientras esté congelado no se
   * puede editar nada: abrir otra mesa sería un segundo hold por el total.
   */
  const [frozen, setFrozen] = useState<UnconfirmedAttempt | null>(null);
  const [priorAttemptCheckedFor, setPriorAttemptCheckedFor] = useState('');
  const [priorAttemptCheckFailedFor, setPriorAttemptCheckFailedFor] = useState('');
  const priorAttemptChecked = !!mesaScopeBase && priorAttemptCheckedFor === mesaScopeBase;
  /**
   * AF-N134 · sin actor todavía, `mesaScopeBase` es '' y el estado inicial también: la comparación sola daba
   * «falló» antes de que la verificación empezara, y la pantalla abandonaba la espera con el error falso «No
   * pudimos descartar una apertura anterior» mientras el actor seguía resolviéndose (medido en n181 caso 1, 20 de
   * 20). Actor PENDIENTE ⇒ todavía no se verificó: se espera. Actor FALLIDO ⇒ la verificación no se puede hacer:
   * eso sí es fallar, y el caso 2 lo exige (sin esto «Continuando…» quedaba colgado para siempre).
   */
  const priorAttemptCheckFailed = mesaScopeBase ? priorAttemptCheckFailedFor === mesaScopeBase : !!actorError;
  useEffect(() => {
    setFrozen(null);
    setPriorAttemptCheckedFor('');
    setPriorAttemptCheckFailedFor('');
    // El diagnóstico y su autorización de reenvío pertenecen al intento que se
    // estaba mirando, y lo dicen ellos mismos (clave y generación): si cambia el
    // principal, el intento es otro y dejan de aplicar solos. 🔴 D206 · no se
    // borran acá: este efecto también corre cuando el riel termina de cargar y el
    // scope pasa de `sin-restaurante` al restaurante, con el MISMO intento, y
    // borrarlos ahí perdía la consulta que la persona acababa de hacer.
    reconciledSourceAppliedRef.current = false;
    setReconciledSavedPaymentMethodId(undefined);
    sinAutoseleccionRef.current = false;
    if (!mesaScopeBase) return;
    let alive = true;
    void readUnconfirmed(mesaScopeBase, 'create_mesa')
      .then((attempt) => {
        if (!alive) return;
        setFrozen(attempt);
        setPriorAttemptCheckedFor(mesaScopeBase);
        if (attempt?.reconciliationRequired) {
          // Sin la fuente original no hay nada que restaurar y sí algo que NO
          // afirmar. Se limpia incluso si `loadCards` ya autoseleccionó.
          sinAutoseleccionRef.current = true;
          setCardChoice(SIN_TARJETA_ELEGIDA);
        }
        // ORDEN 2A · acá se seteaba además un `role="alert"` con casi el mismo
        // texto que el panel. Dos motivos para sacarlo: quedaban DOS avisos
        // apilados diciendo lo mismo —y sólo uno con la salida—, y el del
        // alert decía "no vamos a reenviarla" incluso después de que el
        // contrato autorizara el reenvío. Un cartel que no se entera de que la
        // puerta se abrió es peor que no tener cartel.
      })
      .catch(() => {
        if (!alive) return;
        setPriorAttemptCheckFailedFor(mesaScopeBase);
        setPriorAttemptCheckedFor(mesaScopeBase);
        setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
      });
    return () => { alive = false; };
  }, [mesaScopeBase]);
  const mesaScope = frozen?.scope ?? contentScope;
  const [createRequested, setCreateRequested] = useState(false);
  const frozenRequiresReconciliation = frozen?.reconciliationRequired === true;
  const cardRailAvailable = canUseCardRail(moneyRail, !!frozen);
  function freezeMesa(scope: string, handle: MonetaryIntentHandle) {
    if (!mesaScopeBase) throw new Error('money_actor_unavailable');
    try {
      markUnconfirmed(mesaScopeBase, scope, handle);
      setFrozen({ actor: scope.split('::')[0], scope, handle });
    } catch (error) {
      if (extractApiError(error).code !== 'monetary_family_reconciliation_required') throw error;
      setFrozen({ actor: scope.split('::')[0], scope, handle, reconciliationRequired: true });
    }
  }
  function unfreezeMesa(handle: MonetaryIntentHandle) {
    if (!mesaScopeBase) return;
    clearUnconfirmed(mesaScopeBase, handle);
    setFrozen((current) => current && current.handle.key === handle.key && current.handle.generation === handle.generation ? null : current);
  }

  useEffect(() => {
    if (!createRequested || !sinGarantia || !restaurant) return;
    if (priorAttemptCheckFailed) {
      setCreateRequested(false);
      setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
      finishTicketContinuation();
      return;
    }
    if (!priorAttemptChecked) return;
    setCreateRequested(false);
    void createMesa();
  }, [createRequested, sinGarantia, restaurant?.id, priorAttemptChecked, priorAttemptCheckFailed]);

  /**
   * N-07 · SALIDA de la apertura congelada. Era el caso más grave del journal:
   * el área de `create_mesa` es GLOBAL por principal, así que un corte de red
   * abriendo una mesa dejaba al organizador sin poder abrir NINGUNA mesa nunca
   * más en ese navegador — y no existía transición posible.
   */
  const [reconciling, setReconciling] = useState(false);
  /** El diagnóstico de la consulta y el intento al que pertenece (D206). */
  const [diagnostico, setDiagnostico] = useState<{ de: MonetaryIntentHandle; decision: DecisionReconciliacion } | null>(null);
  /**
   * ORDEN 2A · autorización de REENVÍO, y sólo con la MISMA clave. Guarda el
   * handle exacto que el contrato habilitó, no un booleano: si `frozen` cambia
   * de generación, esta autorización deja de aplicar sola en vez de quedar
   * flotando sobre un intento distinto.
   */
  const [replayAutorizado, setReplayAutorizado] = useState<MonetaryIntentHandle | null>(null);
  const replayHabilitado =
    !!frozen && !!replayAutorizado &&
    replayAutorizado.key === frozen.handle.key &&
    replayAutorizado.generation === frozen.handle.generation;
  /** Sólo se muestra el diagnóstico del intento congelado vigente, igual que el reenvío. */
  const decision = diagnostico && esDelIntento(diagnostico.de, frozen?.handle) ? diagnostico.decision : null;

  /**
   * ORDEN 2A · la reconciliación PREGUNTA en vez de inferir.
   *
   * Hasta acá la evidencia era `GET /mesas/open` y no alcanzaba en ninguna de
   * las dos direcciones: por presencia acreditaba mesas ajenas del mismo
   * restaurante, y por ausencia "probaba" que no existía una mesa que ese
   * listado no muestra (`pending_auth` no se lista). Ahora se consulta
   * `GET /mesas/creations/:idempotency_key`, resuelto por
   * `(opener_user_id, idempotency_key)` — la misma unicidad que gobierna la
   * creación. **La clave es `frozen.handle.key`**: la que el journal ya tiene,
   * la que se mandó, la que B-06 respeta.
   *
   * El endpoint es de SOLO LECTURA (el dueño no reusó `mesaReplayResponse`
   * porque ésa reconduce holds contra Stripe), así que consultar las veces que
   * haga falta no mueve un centavo.
   *
   * 🔴 **Cruce con la referencia guardada.** Si el journal guardó el código de
   * la mesa cuando llegó la respuesta, tiene que coincidir con el que contesta
   * el endpoint. Dos fuentes independientes que se contradicen no acreditan
   * nada: el veredicto pasa a NO CONCLUYENTE y el intento sigue congelado.
   */
  async function checkMesaReconciliation() {
    if (!frozen) return;
    const intento = frozen.handle;
    setReconciling(true);
    setError(null);
    setDiagnostico(null);
    setReplayAutorizado(null);
    try {
      // ORDEN 2-A · el `payload_hash` sale del JOURNAL: es el sello congelado
      // antes del primer envío. No se recalcula desde el formulario —tras un
      // reload los ítems ni existen— y si el sello es de la versión vieja
      // viene `null` y la consulta va sin hash, que el contrato permite.
      const sello = await readEconomicFingerprint(frozen.scope, 'create_mesa').catch(() => null);
      const lookup = await api.getMesaCreation(frozen.handle.key, sello ?? undefined);
      setReconciledSavedPaymentMethodId(lookup.guarantee?.savedPaymentMethodId ?? null);
      const referencia = await readMonetaryReference(frozen.scope, 'create_mesa').catch(() => null);
      const resultado = decisionReconciliacion(lookup, referencia?.reference);
      if (resultado.liberaJournal) {
        await reconcileMonetaryIntent(frozen.scope, 'create_mesa', frozen.handle);
        setFrozen(null);
        if (resultado.veredicto === 'sin_rastro') toast(t('Comprobamos que esa mesa no se llegó a abrir. Ya puedes abrirla con el ticket nuevo.'));
        if (resultado.navegarA) {
          setDiagnostico(null);
          toast(t('Esa mesa ya existe: {0}', resultado.navegarA));
          navigate('mesa', resultado.navegarA);
          return;
        }
      }
      if (resultado.permiteReintento) setReplayAutorizado(frozen.handle);
      setDiagnostico({ de: intento, decision: resultado });
    } catch {
      // Cualquier cosa que no sea una respuesta del contrato —red, 5xx, un
      // cuerpo que no decodifica— es "no sabemos", y no sabemos NO es saber
      // que no: el intento queda como estaba.
      setDiagnostico({ de: intento, decision: decisionSinRespuesta() });
    } finally {
      setReconciling(false);
    }
  }

  /**
   * 🔴 EL AVISO Y SU SALIDA VIVEN JUNTOS, EN TODOS LOS PASOS (ORDEN 2A).
   *
   * Defecto encontrado recorriendo el flujo con el e2e nuevo, no leyéndolo:
   * tras la recarga la app vuelve al **paso 1 (Escaneá el ticket)** —los ítems
   * y la división son estado en memoria y no sobreviven— y ahí sólo aparecía
   * el `role="alert"` diciendo *"no vamos a reenviarla ni abrir otra hasta
   * reconciliarla"*. **El botón que reconcilia estaba tres pasos más
   * adelante**, dentro del paso de garantía: había que volver a escanear y a
   * dividir para encontrar la única salida que existe.
   *
   * Un aviso que nombra una acción y no la ofrece donde la nombra es un
   * callejón sin salida con cartel. Por eso el panel es una función y se
   * pinta desde el primer paso: consultar es de solo lectura y ofrecerlo
   * temprano no puede mover un centavo.
   */
  function avisoApertura() {
    if (!frozen) return null;
    return (
      // B-06: apertura sin confirmar. La mesa PUEDE existir ya con su garantía
      // retenida: cambiar el método abriría una segunda.
      <div className="note note-orange" role="status">
        {frozenRequiresReconciliation ? (
          <>
            <b>{t('Hay una apertura de una sesión anterior.')}</b> {t('Puede que la garantía ya exista.')}
            {replayHabilitado
              ? ' Ya sabemos cómo quedó: puedes reenviarla tal cual desde el botón de abajo.'
              : t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.')}
            {/* N-07: la salida. Antes este estado dejaba al organizador sin
                poder abrir NINGUNA mesa en este navegador.
                ORDEN 2A · el veredicto ya no se infiere de `/mesas/open`
                —que no acredita ni por presencia ni por ausencia— sino que se
                PREGUNTA por la clave de idempotencia. Y sigue pudiendo ser
                "no lo sabemos": ahí la pantalla lo dice sin ofrecer una
                salida que cobre de nuevo. */}
            <div style={{ marginTop: 10 }}>
              {decision?.copy && (
                <div style={{ marginBottom: 8 }}>{decision.copy}</div>
              )}
              <button
                className="btn btn-sm btn-teal btn-fit"
                onClick={() => void checkMesaReconciliation()}
                disabled={reconciling}
              >
                {reconciling ? t('Consultando…') : t('Revisar de nuevo')}
              </button>
            </div>
          </>
        ) : sinGarantia ? (
          // n179 abre sin garantía: nombrar una retención acá fabricaría un
          // riesgo que este camino no tiene. Este copy fija, en un solo panel,
          // resultado ambiguo, posible mesa existente, replay del mismo intento
          // y prohibición de abrir otra.
          <>{t('No pudimos confirmar la apertura. Puede que la mesa ya se haya creado: reintenta esta misma apertura, no armes otra.')}</>
        ) : (
          <><b>{t('Tienes una apertura sin confirmar.')}</b> {t('Puede que la mesa ya se haya creado con su garantía. Reinténtala tal cual: si ya existe, te devolvemos esa misma mesa en vez de retener el total otra vez.')}</>
        )}
      </div>
    );
  }

  const demasiadosPlatos = superaLimiteDePlatos(editItems);
  const avisoPlatos = t('Una mesa admite hasta 100 platos. Quita algunos para continuar.');
  const ticketValid =
    editItems.length > 0 &&
    editItems.every((i, index) => i.name.trim().length > 0 && lineTotals[index] !== null) &&
    total > 0;
  /**
   * §1.3 · la suma de las filas contra el total IMPRESO que leyó el OCR. Se
   * compara sólo cuando las dos cifras son de fiar: sin total del OCR, o con
   * alguna fila incompleta (que fuerza `total` a 0), una diferencia no
   * significaría nada y el aviso sería ruido.
   *
   * D790: una diferencia medida bloquea Continuar hasta corregir los consumos
   * o volver a sacar el ticket. Nunca se ajustan importes automáticamente.
   */
  /**
   * D209 · D215 · subtotal e IVA del ticket, sólo si cierran con los ítems de
   * AHORA. Con IVA agregado (los ítems suman el subtotal), la diferencia contra
   * el impreso no es una lectura mala: subtotal + IVA cierra. Lo que se divide
   * sigue siendo `total`; el IVA no se reparte.
   */
  const desglose = desgloseDelTicket({
    sumaItems: total,
    ticketValido: ticketValid,
    impreso: scannedTotalCents,
    totales: scannedTotals,
    ajustes: scannedAdjustments,
  });
  /** D344 · la nota del alta: neutra si la mesa va a ser sin garantía (dinero apagado), la de siempre si no. */
  const notaDelAlta = (aparte: LoQueNoSeReparte): string | null => (sinGarantia
    ? notaNeutraDelAlta(aparte, t)
    : notaDeLoQueNoSeReparte(aparte, t));
  /**
   * D622 · AF-2 · mejora 4 · el cuadre con el ticket: «cuadra», «sobran» o
   * «faltan». La regla de cuándo NO cuadra es la de siempre (las dos cifras de
   * fiar y el desglose impreso que no cierra); `totalMismatch` sale de acá para
   * que la franja y la hoja forzada abierta nunca se contradigan.
   */
  const cuadre = estadoDelCuadre({
    sumaItems: total,
    impreso: scannedTotalCents,
    desglose,
    filasCompletas: ticketValid,
  });
  const totalMismatch = cuadre && cuadre.tipo !== 'cuadra' ? cuadre : null;
  /** La franja del pie se ve con un cuadre medido, salvo en la mesa de ejemplo de la guía. */
  const franjaDelCuadreVisible = cuadre !== null && !ejemplo;
  const ticketForcedOpen = totalMismatch !== null;
  const ticketVisible = ticketAbierto || ticketForcedOpen;
  const cuadreSlotRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const slot = cuadreSlotRef.current;
    if (!slot) return;
    // Trinquete de geometría: también desde Cuadra, al reabrir y con baja confianza.
    // Mejora parcial: puede crecer una vez al aparecer un aviso más alto; nunca se contrae.
    slot.style.minHeight = editingItems
      ? `${Math.max(parseFloat(slot.style.minHeight) || 0, slot.getBoundingClientRect().height)}px` : '';
  });
  useLayoutEffect(() => {
    if (editingItems) {
      const dialog = ticketRef.current;
      (dialog?.querySelector<HTMLButtonElement>('.tk-row-warning .tk-pencil')
        ?? dialog?.querySelector<HTMLButtonElement>('.tk-pencil'))?.focus();
    }
  }, [editingItems]);
  // Cambiar el cuadre durante el tipeo no vuelve a montar el efecto ni roba el foco.
  const ticketForcedOpenRef = useRef(ticketForcedOpen);
  ticketForcedOpenRef.current = ticketForcedOpen;
  /**
   * D509 · cuando la suma no cierra con el ticket, las filas que explican la diferencia quedan marcadas para
   * revisar (`filasDudosas`). Nunca se corrigen solas.
   */
  const dudas: ReadonlyMap<number, MotivoDeDuda> = totalMismatch
    ? filasDudosas({
      filas: editItems.map((it) => ({ precioCents: precioDeLinea(it.priceStr), cantidad: it.quantity })),
      impreso: scannedTotalCents,
      totales: scannedTotals,
      ajustes: scannedAdjustments,
    })
    : new Map();
  const textoDeDuda = (motivo: MotivoDeDuda): string => (motivo === 'repetida'
    ? t('¿Está repetido? Revísalo con el ticket.')
    : motivo === 'cantidad'
      ? t('Revisa la cantidad con el ticket.')
      : motivo === 'precio'
        ? t('Revisa el precio: puede tener un dígito de más o de menos.')
        : t('Este importe es mayor que todo el ticket. Revísalo.'));

  useEffect(() => {
    if (!ticketVisible) return;
    const dialog = ticketRef.current;
    // AF-NOMBRE-EN-TICKET · abierta desde «Editar en el ticket», el foco va al campo.
    // En el ejemplo, la burbuja enfoca el paso cuando su portal ya es visible.
    if (!ticketDeEjemploRef.current || !dialog?.hasAttribute('data-guia-convive')) {
      (campoNombreRef.current ?? (ticketForcedOpenRef.current ? dialog : ticketCloseRef.current))?.focus();
    }
    const keepFocusInside = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !ticketForcedOpenRef.current) {
        event.preventDefault();
        setTicketAbierto(false);
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusables = [...dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter((el) => el.getClientRects().length > 0);
      if (focusables.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (document.activeElement === dialog || !dialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', keepFocusInside);
    return () => {
      document.removeEventListener('keydown', keepFocusInside);
      ticketTriggerRef.current?.focus();
    };
  }, [ticketVisible]);

  useLayoutEffect(() => {
    const removed = removedItemFocusRef.current;
    if (removed === null) return;
    removedItemFocusRef.current = null;
    const dialog = ticketRef.current;
    const pencils = dialog?.querySelectorAll<HTMLButtonElement>('.tk-pencil');
    const nearby = pencils?.[Math.min(removed, (pencils?.length ?? 0) - 1)];
    (nearby ?? dialog?.querySelector<HTMLButtonElement>('.tk-add-item'))?.focus();
  }, [editItems]);

  function updateItem(idx: number, patch: Partial<EditItem>) {
    setEditItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }
  function removeItem(idx: number) {
    removedItemFocusRef.current = idx;
    setEditItems((prev) => prev.filter((_, i) => i !== idx));
    // La fila abierta desaparece, y los índices de abajo se corren: dejar
    // `expandedItem` quieto abriría OTRA fila, o una que ya no existe.
    setExpandedItem((open) => (open === null || open === idx ? null : open > idx ? open - 1 : open));
  }
  function addItem() {
    // Nace vacío y se abre solo: sin esto habría que adivinar que la fila nueva
    // se toca para completarla.
    setEditItems((prev) => {
      setExpandedItem(prev.length);
      return [...prev, { name: '', priceStr: '', quantity: 1 }];
    });
  }

  /**
   * D212 · «Sacar foto», «Sacar otra foto» y «Reintentar» abren la cámara
   * nativa en este mismo toque (iOS sólo la abre dentro del gesto). La foto y
   * el aviso anteriores se quedan hasta que llega la nueva: si la persona
   * cancela la cámara, el motivo por el que falló sigue en pantalla.
   */
  function doScan() {
    abrirCamaraNativa();
  }

  /**
   * Una foto, de la cámara nativa o de la galería. D222 · primero se decodifica
   * UNA vez y queda en pantalla con el marco (`RecorteDelTicket`): «Usar foto»
   * la prepara y la sube. Si no se puede decodificar (un HEIC fuera de Safari,
   * un archivo dañado), no hay marco ni subida: el aviso de formato.
   *
   * D202 · una foto a la vez: la reserva se toma antes del primer await. Si se
   * salió de la pantalla mientras se decodificaba, la foto se descarta. La foto
   * que estaba con el marco queda hasta que llega la nueva: si la persona
   * cancela la cámara, sigue ahí.
   */
  async function recibirFoto(original: Blob, origen: 'camara' | 'galeria') {
    if (ejemplo) {
      cargarTicketDeEjemplo();
      return;
    }
    // D484 · la parte anterior todavía se está preparando: una foto grande a la vez en memoria.
    if (preparandoParteRef.current) await preparandoParteRef.current;
    // D547 · la de la cámara, con varias fotos, va a «la pantalla al volver» y espera el ✓ (salvo que repita una parte).
    if (variasFotos && origen === 'camara' && reemplazandoRef.current === null && secuenciaRef.current === null) {
      if (partesRef.current.length + tandaRef.current.length >= maxPartes) {
        setScanIssue('limite_partes');
        return;
      }
      const foto = { id: ++idDeFotoRef.current, original, miniatura: null, vista: null };
      const siguientes = [...tandaRef.current, foto];
      tandaRef.current = siguientes;
      setTanda(siguientes);
      setAvisoDeLaTanda(null);
      setScanIssue(null);
      prepararVistasDeLaTanda(foto.id, original);
      return;
    }
    // D484 · con las partes completas, una foto más no tiene lugar (salvo que se esté repitiendo una).
    if (variasFotos && reemplazandoRef.current === null && partesRef.current.length >= maxPartes) {
      setScanIssue('limite_partes');
      return;
    }
    await alRecuadro(original, origen);
  }

  /**
   * La foto al recuadro: se decodifica UNA vez y se mide (D509). `false` si no se pudo abrir (el aviso de formato ya
   * quedó puesto) o si llegó otra antes.
   */
  async function alRecuadro(original: Blob, origen: 'camara' | 'galeria'): Promise<boolean> {
    if (capturandoRef.current) return false;
    capturandoRef.current = true;
    setCapturando(true);
    setScanIssue(null);
    setCaptura(null);
    setRecorteFallido(false);
    const intento = ++intentoLecturaRef.current;
    try {
      const herramientas = herramientasDelNavegador();
      const foto = await decodificarFoto(original, herramientas);
      if (intento !== intentoLecturaRef.current) {
        foto?.soltar();
        herramientas.terminar();
        return false;
      }
      soltarRecorte();
      // AF-D212-SEGUIMIENTO · sin una foto recodificada no se sube nada: el
      // original podría llevar metadatos. El aviso de formato que ya existe,
      // con «Sacar otra foto», «Cargarlo a mano» y la galería abajo.
      if (!foto) {
        herramientas.terminar();
        setScanIssue('image_type');
        return false;
      }
      // D509 · n322 · la foto se mide una vez al llegar (una muestra chica): el
      // marco arranca sobre el papel si se lo ve claro, y si no, entero como antes.
      const analisis = analizarFotoRecibida(foto, herramientas);
      setMarco(analisis.marco ?? MARCO_ENTERO);
      const nueva = { foto, herramientas, origen, intento, analisis };
      recortandoRef.current = nueva;
      setRecortando(nueva);
      return true;
    } finally {
      capturandoRef.current = false;
      setCapturando(false);
    }
  }

  /**
   * D547 · auditoría de PR108, punto 4 · la miniatura y la vista de una foto de la tanda, después de las anteriores:
   * una sola foto decodificada a la vez, que se suelta apenas salen las dos. Si la foto ya no está en la tanda
   * (quitada, soltada, fuera de la pantalla), no se prepara nada o se descarta.
   */
  function prepararVistasDeLaTanda(id: number, original: Blob) {
    const sigue = () => tandaRef.current.some((f) => f.id === id);
    const anterior = vistasDeLaTandaRef.current;
    const trabajo = (async () => {
      await anterior;
      if (!sigue()) return;
      const herramientas = herramientasDelNavegador();
      let miniatura: Blob | null = null;
      let vista: Blob | null = null;
      try {
        const foto = await decodificarFoto(original, herramientas);
        if (foto) {
          try {
            miniatura = await miniaturaDeLaParte(foto, herramientas, null);
            vista = await miniaturaDeLaParte(foto, herramientas, null, LADO_VISTA_DE_LA_TANDA);
          } finally {
            foto.soltar();
          }
        }
      } finally {
        herramientas.terminar();
      }
      if (!sigue()) return;
      const urls = {
        miniatura: miniatura ? URL.createObjectURL(miniatura) : null,
        vista: vista ? URL.createObjectURL(vista) : null,
      };
      const siguientes = tandaRef.current.map((f) => (f.id === id ? { ...f, ...urls } : f));
      tandaRef.current = siguientes;
      setTanda(siguientes);
    })().catch(() => undefined);
    vistasDeLaTandaRef.current = trabajo;
  }

  /** D547 · ✕ de una foto de la tanda (desde su vista grande): sale; las demás siguen en su orden. */
  function quitarDeLaTanda(id: number) {
    const quitada = tandaRef.current.find((f) => f.id === id);
    if (!quitada) return;
    soltarVistas(quitada);
    const siguientes = tandaRef.current.filter((f) => f.id !== id);
    tandaRef.current = siguientes;
    setTanda(siguientes);
    if (siguientes.length === 0) {
      // Al quitar la única foto desaparece «Listo». El teclado vuelve a la cámara.
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.camara .camara-volver')?.focus());
    }
    setAvisoDeLaTanda(null);
    if (scanIssue === 'limite_partes') setScanIssue(null);
  }

  /**
   * D547 · el ✓: la primera foto de la tanda al recuadro. Antes termina la preparación de las vistas que esté en
   * curso: una sola foto grande decodificada a la vez.
   */
  async function recuadroDeLaTanda() {
    if (tandaRef.current.length === 0 || capturandoRef.current || preparandoParteRef.current) return;
    capturandoRef.current = true;
    setCapturando(true);
    try {
      await vistasDeLaTandaRef.current;
    } finally {
      capturandoRef.current = false;
      setCapturando(false);
    }
    const primera = tandaRef.current[0];
    if (!primera) return;
    setAvisoDeLaTanda(null);
    setScanIssue(null);
    setRecorteFallido(false);
    setSecuencia({ indice: 0, partesAntes: partesRef.current.length });
    if (!(await alRecuadro(primera.original, 'camara'))) volverALasFotos(0);
  }

  /**
   * D547 · «Volver a las fotos» (y «Volver» arriba, con el recuadro de la tanda): sin la foto del recuadro y sin las
   * partes que salieron de esta tanda; las fotos quedan. Con `fallida`, el número de la que no se pudo usar.
   */
  function volverALasFotos(fallida: number | null = null) {
    const s = secuenciaRef.current;
    if (!s || capturandoRef.current) return;
    intentoLecturaRef.current += 1;
    soltarRecorte();
    generacionDePartesRef.current += 1;
    const actuales = partesRef.current;
    for (const p of actuales.slice(s.partesAntes)) if (p.miniatura) URL.revokeObjectURL(p.miniatura);
    const siguientes = actuales.slice(0, s.partesAntes);
    partesRef.current = siguientes;
    setPartes(siguientes);
    setRecorteFallido(false);
    setScanIssue(null);
    setSecuencia(null);
    setAvisoDeLaTanda(fallida === null ? null : s.partesAntes + fallida + 1);
  }

  /** D547 · «Siguiente foto»: la del recuadro queda como parte y la que sigue de la tanda pasa al recuadro. */
  async function siguienteDeLaTanda() {
    const s = secuenciaRef.current;
    const elegida = recortandoRef.current;
    if (!s || !elegida || capturandoRef.current || preparandoParteRef.current) return;
    capturandoRef.current = true;
    setCapturando(true);
    recortandoRef.current = null;
    setRecortando(null);
    setRecorteFallido(false);
    const generacion = generacionDePartesRef.current;
    let guardada = false;
    try {
      const r = await prepararParte(elegida);
      if (generacion !== generacionDePartesRef.current) return;
      guardada = guardarParte(r, null);
    } finally {
      capturandoRef.current = false;
      setCapturando(false);
    }
    if (secuenciaRef.current !== s) return;
    if (!guardada) {
      volverALasFotos(s.indice);
      return;
    }
    const indice = s.indice + 1;
    const siguiente = tandaRef.current[indice];
    if (!siguiente) return;
    setSecuencia({ ...s, indice });
    if (!(await alRecuadro(siguiente.original, 'camara'))) volverALasFotos(indice);
  }

  /**
   * D547 · la última foto de la tanda: desde acá es «Usar foto» de siempre (una foto, la lectura de una imagen) o «Leer
   * ticket (N fotos)» de D484. La tanda ya no hace falta.
   */
  function ultimaDeLaTanda() {
    if (!recortandoRef.current || capturandoRef.current || preparandoParteRef.current) return;
    soltarTanda();
    void usarFoto();
  }

  /**
   * D363 · 2b → 3a: en el ejemplo la foto, venga de la cámara o del menú del
   * teléfono (D368), no se decodifica ni se lee: no hay recorte ni `scanTicket`.
   * Llega el ticket de ejemplo con el mismo estado que deja una lectura buena, el
   * restaurante es el del ejemplo (no se resuelve contra nadie) y la hoja del
   * ticket se abre por estado, no con un toque sintético (3a).
   */
  function cargarTicketDeEjemplo() {
    ticketDeEjemploRef.current = true;
    soltarRecorte();
    setCaptura(null);
    setScanIssue(null);
    setRestaurant({ ...RESTAURANTE_DE_EJEMPLO });
    setRestaurantRecordOnly(false);
    setRestaurantError(null);
    setEditItems(PLATOS_DE_EJEMPLO.map((p) => ({ name: p.name, priceStr: centsToString(p.price_cents), quantity: 1 })));
    setScannedTotalCents(TOTAL_DE_EJEMPLO_CENTS);
    setScannedTotals(null);
    setScannedAdjustments(null);
    setEditingItems(false);
    setExpandedItem(null);
    setTicketAbierto(true);
    setStep('ticket');
    ejemploLocal.irA('ticket');
  }

  /**
   * Revisión de V sobre ff5dec7 · vuelve a «Escanea el ticket» sin nada del ejemplo: ni platos, ni total, ni forma de
   * dividir, ni personas, ni el restaurante del ejemplo (el del QR, si lo hay, lo vuelve a leer su efecto). No toca una
   * foto real que esté llegando: ni `intentoLecturaRef` ni el recorte.
   */
  function volverAlPrincipioDelEjemplo() {
    ticketDeEjemploRef.current = false;
    ticketFallbackRef.current = null;
    resolutionRef.current = null;
    ocrReceiptRef.current = null;
    setOcrMerchant(undefined);
    setEditItems([]);
    setScannedTotalCents(null);
    setScannedTotals(null);
    setScannedAdjustments(null);
    setParticipants(null);
    setDivision('consumo');
    setAyudaAbierta(null);
    setEditingItems(false);
    setExpandedItem(null);
    setTicketAbierto(false);
    setError(null);
    setRestaurantError(null);
    setRestaurantLabel('');
    setEditandoNombre(false);
    setNombreRechazado(false);
    setNombreErrorEnPantalla(false);
    if (restaurantRef.current?.id === RESTAURANTE_DE_EJEMPLO.id) {
      setRestaurant(null);
      setRestaurantRecordOnly(false);
    }
    setStep('scan');
  }

  /**
   * D222 · «Usar foto»: la foto con el marco, preparada (`fotoDelTicket`: el
   * recorte y la escala en un solo dibujo, lado largo hasta 4096, hasta 8 MiB,
   * derecha, en JPEG y sin metadatos). Sin tocar el marco, la foto entera, como
   * antes. Después queda en pantalla y, si pasa los límites de tamaño, va al
   * OCR de siempre. El techo y el piso se miran ACÁ y no después de subir: con
   * mala señal, mandar 12 MB para que el backend conteste 413 es un minuto
   * perdido en la mesa. El adaptador conserva su guarda igual. n81 · el piso,
   * si el dueño lo publica (`rechazoLocalDeImagen`), sobre la foto preparada.
   */
  async function usarFoto() {
    // D484 · con partes ya guardadas (o repitiendo una), la foto del marco es una parte más del ticket.
    if (variasFotos && (partesRef.current.length > 0 || reemplazandoRef.current !== null)) {
      await usarFotoComoParte();
      return;
    }
    const elegida = recortandoRef.current;
    if (!elegida || capturandoRef.current) return;
    capturandoRef.current = true;
    setCapturando(true);
    // Desde acá la foto es de `codificarFoto`, que la suelta al terminar.
    recortandoRef.current = null;
    setRecortando(null);
    const { intento } = elegida;
    try {
      if (intento !== intentoLecturaRef.current) {
        elegida.foto.soltar();
        elegida.herramientas.terminar();
        return;
      }
      const recorte = recortePixeles(marco, elegida.foto.ancho, elegida.foto.alto);
      // D509 · enderezada y realzada para papel térmico al codificarla.
      const { foto, enteraPorFallo } = await codificarFoto(
        elegida.foto,
        MAX_TICKET_IMAGE_BYTES,
        elegida.herramientas,
        recorte,
        Math.min(OBJETIVO_BYTES, MAX_TICKET_IMAGE_BYTES),
        ajustesDeLaFoto(elegida.analisis),
      );
      if (intento !== intentoLecturaRef.current) return;
      if (foto === 'muy_grande') {
        setScanIssue('too_large');
        return;
      }
      if (foto === 'sin_preparar') {
        setScanIssue('image_type');
        return;
      }
      setCaptura(URL.createObjectURL(foto));
      setRecorteFallido(enteraPorFallo);
      const rechazo = rechazoLocalDeImagen(foto.size, MAX_TICKET_IMAGE_BYTES, minImageBytes);
      if (rechazo) {
        setScanIssue(rechazo);
        return;
      }
      void runScan(foto, intento);
    } finally {
      capturandoRef.current = false;
      setCapturando(false);
    }
  }

  /**
   * D484 · la foto del marco como parte de un ticket en varias fotos: primero la miniatura chica (antes de soltar la
   * foto) y después el JPEG con el objetivo de 3 MB y el techo por parte que deja entrar todas en el tope del dueño
   * (`techoPorParte`, de `max_total_bytes`). El marco se lee ahora, en el toque. Suelta la foto al terminar.
   */
  async function prepararParte(elegida: NonNullable<typeof recortando>): Promise<{
    foto: FotoPreparada;
    miniatura: Blob | null;
    enteraPorFallo: boolean;
  }> {
    const recorte = recortePixeles(marco, elegida.foto.ancho, elegida.foto.alto);
    const techo = capacidadPartes ? techoPorParte(capacidadPartes, MAX_TICKET_IMAGE_BYTES) : MAX_TICKET_IMAGE_BYTES;
    let miniatura: Blob | null = null;
    try {
      miniatura = await miniaturaDeLaParte(elegida.foto, elegida.herramientas, recorte);
    } catch {
      miniatura = null;
    }
    const { foto, enteraPorFallo } = await codificarFoto(
      elegida.foto, techo, elegida.herramientas, recorte, Math.min(OBJETIVO_BYTES_VARIAS, techo),
      ajustesDeLaFoto(elegida.analisis),
    );
    return { foto, miniatura, enteraPorFallo };
  }

  /**
   * D484 · guarda la parte preparada al final (o en `indice`, si se está repitiendo). Si no se pudo preparar, o queda
   * fuera de los límites de siempre, el aviso de siempre y no se guarda. `false` = no se guardó.
   */
  function guardarParte(
    r: { foto: FotoPreparada; miniatura: Blob | null; enteraPorFallo: boolean },
    indice: number | null,
  ): boolean {
    if (r.foto === 'muy_grande' || r.foto === 'sin_preparar') {
      setScanIssue(r.foto === 'muy_grande' ? 'too_large' : 'image_type');
      return false;
    }
    const rechazo = rechazoLocalDeImagen(r.foto.size, MAX_TICKET_IMAGE_BYTES, minImageBytes);
    if (rechazo) {
      setScanIssue(rechazo);
      return false;
    }
    if (r.enteraPorFallo) setRecorteFallido(true);
    const parte: ParteDelTicket = {
      id: ++idDeParteRef.current,
      foto: r.foto,
      miniatura: r.miniatura ? URL.createObjectURL(r.miniatura) : null,
    };
    const actuales = partesRef.current;
    let siguientes: readonly ParteDelTicket[];
    if (indice !== null && indice < actuales.length) {
      const vieja = actuales[indice];
      if (vieja?.miniatura) URL.revokeObjectURL(vieja.miniatura);
      siguientes = actuales.map((p, i) => (i === indice ? parte : p));
    } else {
      siguientes = [...actuales, parte];
    }
    partesRef.current = siguientes;
    setPartes(siguientes);
    return true;
  }

  /**
   * D484 · «Agregar otra parte»: la foto del marco queda como una parte y, en este mismo toque, se abre la cámara (o la
   * galería, si vino de ahí) para la siguiente: iOS sólo la abre dentro del gesto. La parte se prepara mientras tanto; la
   * foto siguiente espera a que termine (`recibirFoto`).
   */
  function agregarParte() {
    const elegida = recortandoRef.current;
    if (!elegida || !variasFotos || capturandoRef.current || preparandoParteRef.current) return;
    if (reemplazandoRef.current !== null || partesRef.current.length + 1 >= maxPartes) return;
    recortandoRef.current = null;
    setRecortando(null);
    setScanIssue(null);
    setRecorteFallido(false);
    if (elegida.origen === 'camara') doScan();
    else fileInput.current?.click();
    const generacion = generacionDePartesRef.current;
    setPreparandoParte(true);
    const trabajo = (async () => {
      try {
        const r = await prepararParte(elegida);
        if (generacion === generacionDePartesRef.current) guardarParte(r, null);
      } finally {
        preparandoParteRef.current = null;
        setPreparandoParte(false);
      }
    })();
    preparandoParteRef.current = trabajo;
  }

  /** D484 · la última parte (o la que se repetía) va a la lista y se lee el ticket con todas. */
  async function usarFotoComoParte() {
    const elegida = recortandoRef.current;
    if (!elegida || capturandoRef.current || preparandoParteRef.current) return;
    capturandoRef.current = true;
    setCapturando(true);
    recortandoRef.current = null;
    setRecortando(null);
    setRecorteFallido(false);
    const indice = reemplazandoRef.current;
    const generacion = generacionDePartesRef.current;
    let guardada = false;
    try {
      const r = await prepararParte(elegida);
      if (generacion !== generacionDePartesRef.current) return;
      guardada = guardarParte(r, indice);
      if (guardada) {
        setReemplazando(null);
        setParteConError(null);
      }
    } finally {
      capturandoRef.current = false;
      setCapturando(false);
    }
    if (guardada) leerPartes();
  }

  /** D484 · «Leer ticket (N fotos)»: las partes, en el orden del papel, a una sola lectura. */
  function leerPartes() {
    const lista = partesRef.current;
    if (lista.length === 0 || !capacidadPartes || capturandoRef.current || preparandoParteRef.current) return;
    const fotos = lista.map((p) => p.foto);
    if (rechazoLocalDePartes(fotos.map((f) => f.size), capacidadPartes)) {
      setScanIssue('partes_pesadas');
      return;
    }
    setParteConError(null);
    setScanIssue(null);
    setCaptura(URL.createObjectURL(fotos[0]!));
    const intento = ++intentoLecturaRef.current;
    void runScan(fotos.length === 1 ? fotos[0] : fotos, intento);
  }

  /** D484 · ✕ de una parte: sale de la lista; las demás conservan su orden. */
  function quitarParte(indice: number) {
    const actuales = partesRef.current;
    const quitada = actuales[indice];
    if (!quitada || capturandoRef.current) return;
    if (quitada.miniatura) URL.revokeObjectURL(quitada.miniatura);
    const siguientes = actuales.filter((_, i) => i !== indice);
    partesRef.current = siguientes;
    setPartes(siguientes);
    setParteConError(null);
    setReemplazando(null);
    setScanIssue(null);
  }

  /** D484 · la parte que el dueño rechazó se vuelve a sacar: la foto nueva ocupa su lugar. */
  function repetirParte(indice: number) {
    setReemplazando(indice);
    setScanIssue(null);
    doScan();
  }

  /** D484 · con partes, «Reintentar» después de una lectura que falló vuelve a mandar las mismas. */
  function reintentarLectura() {
    if (variasFotos && partesRef.current.length > 0) leerPartes();
    else doScan();
  }

  /** D484 · con partes, una lectura sin platos se vuelve a sacar desde el principio. */
  function volverASacar() {
    if (partesRef.current.length > 0) soltarPartes();
    doScan();
  }

  /**
   * §1.6 · **siempre existe la salida manual**: un OCR que falla no puede
   * terminar el flujo. Se entra al Ticket en modo edición con una fila vacía —
   * exactamente el mismo estado en el que queda un OCR que contestó 200 con
   * cero ítems, así que no estrena camino: reusa el que ya estaba probado.
   */
  function cargarAMano() {
    setScanIssue(null);
    setSolapeIncierto(false);
    setScannedTotalCents(null);
    setScannedTotals(null);
    setScannedAdjustments(null);
    // 🔴 P3-01 (Codex, 2026-08-20): el ticket vuelve a nacer PLEGADO en cada
    // llegada a la pantalla. Sin este reset, abrir el acordeón, volver y
    // escanear otro ticket lo mostraba abierto — el estado de un ticket que
    // ya no existe. Es estado de VISTA, no de datos: se reinicia donde se
    // reinician los datos.
    setTicketAbierto(false);
    ticketDeEjemploRef.current = false;
    setEditItems([{ name: '', priceStr: '', quantity: 1 }]);
    setEditingItems(true);
    setExpandedItem(0);
    setStep('ticket');
    // El toque en “Cargarlo a mano” es la acción explícita. Sin merchant, el
    // owner usa el UUID estable del intento y crea un registro privado.
    if (!restaurantIdRef.current) void resolveTicketRestaurant(ocrMerchant).catch(() => undefined);
  }

  async function runScan(image: Blob | readonly Blob[] | undefined, intento: number) {
    setScanning(true);
    setUploadProgress(null);
    setError(null);
    // Otra lectura invalida incluso una resolución que todavía está en vuelo.
    // El QR y el nombre escrito por la persona no vienen del OCR.
    if (!enViaje && !restaurantIdRef.current) {
      resolutionRef.current = null;
      setOcrMerchant(undefined);
      setRestaurant(null);
      setRestaurantRecordOnly(false);
      setRestaurantError(null);
    }
    // El cartel del intento anterior se va cuando este intento EMPIEZA, no
    // cuando se toca el botón: si la persona abre la cámara y la cancela, el
    // motivo por el que falló la vez pasada tiene que seguir en pantalla.
    setScanIssue(null);
    try {
      const r = enViaje
        ? await api.scanTicket(image, setUploadProgress, { viaje: true })
        : await api.scanTicket(image, setUploadProgress);
      // D202 · una respuesta de un intento abandonado no toca nada: ni el
      // recibo, ni el restaurante, ni el paso.
      if (intento !== intentoLecturaRef.current) return;
      // Cada lectura reemplaza el recibo, aunque venga sin él.
      ocrReceiptRef.current = r.receipt ?? null;
      setOcrMerchant(r.merchant);
      // D484 · el dueño no pudo saber con el TOTAL cuántos renglones se repetían entre dos fotos.
      setSolapeIncierto(r.warnings.includes('pages_overlap_uncertain'));
      // Resolver no crea la mesa. Sólo prepara la identidad privada/pública
      // para que el CTA posterior pueda abrirla sin QR. En un viaje no hay mesa.
      if (!enViaje && !restaurantIdRef.current) void resolveTicketRestaurant(r.merchant).catch(() => undefined);
      const decision = decideOcrScan(r);
      if (decision.kind === 'provider_unavailable') {
        setScannedTotalCents(null);
        setScannedTotals(null);
    setScannedAdjustments(null);
        setScanIssue('provider');
        return;
      }
      if (decision.kind === 'no_items' || decision.kind === 'no_prices') {
        setScannedTotalCents(null);
        setScannedTotals(null);
    setScannedAdjustments(null);
        setScanIssue(decision.kind);
        return;
      }
      // AF-VIAJES · lo leído va, en memoria, a «Ticket nuevo» del viaje. Sin
      // recibo no hay ticket del viaje: el dueño lo exige.
      if (enViaje && viajeId !== null) {
        if (!decision.response.receipt) {
          setScanIssue('ocr');
          return;
        }
        guardarTicketEscaneado(viajeId, decision.response);
        // Reemplaza a la cámara en el historial: «Volver» desde «Ticket nuevo»
        // va al viaje, no a una cámara negra.
        replaceRoute('viaje-ticket-nuevo', viajeId);
        return;
      }
      ticketDeEjemploRef.current = false;
      setEditItems(
        decision.response.items.map((i) => ({
          name: i.name,
          priceStr: centsToString(i.price_cents),
          quantity: i.quantity,
          ...(i.category && { category: i.category }),
          ...(i.confidence !== undefined && { confidence: i.confidence }),
          ...(i.low_confidence === true && { lowConfidence: true as const }),
          ...(i.original_name !== undefined && { originalName: i.original_name }),
        })),
      );
      // El total impreso, para contrastarlo (§1.3). Ausente significa “no lo
      // sé”; cero PRESENTE sí es un valor contractual y debe producir mismatch.
      setScannedTotalCents(decision.printedTotalCents);
      setScannedTotals(decision.response.ticket_totals ?? null);
      setScannedAdjustments(decision.response.ticket_adjustments ?? null);
      setScanIssue(null);
      // La baja confianza abre los lápices desde el primer frame. No bloquea
      // continuar: la persona ve la señal y decide qué corregir.
    // 🔴 P3-01 (Codex, 2026-08-20): el ticket vuelve a nacer PLEGADO en cada
    // llegada a la pantalla. Sin este reset, abrir el acordeón, volver y
    // escanear otro ticket lo mostraba abierto — el estado de un ticket que
    // ya no existe. Es estado de VISTA, no de datos: se reinicia donde se
    // reinician los datos.
    setTicketAbierto(false);
      setEditingItems(decision.hasLowConfidence);
      setExpandedItem(null);
      setStep('ticket');
    } catch (err) {
      // El techo se mira ANTES de subir, pero el backend sigue siendo autoridad:
      // clasifica tamaño, formato y multipart; red/timeout/2xx malformado quedan
      // neutrales porque no prueban que haya faltado luz.
      const apiError = extractApiError(err);
      setScanIssue(ocrFailureIssue(apiError.code, apiError.status));
      // D484 · D486 · con varias fotos, el dueño dice cuál falló (`page_index`): se marca y se pide repetirla.
      const pagina = apiError.extra.page_index;
      if (Array.isArray(image) && typeof pagina === 'number'
          && Number.isSafeInteger(pagina) && pagina >= 0 && pagina < image.length) {
        setParteConError(pagina);
      }
      // El cartel de §1.6 dice lo mismo con sus dos salidas al lado. El toast
      // encima era el segundo aviso del mismo hecho, y tapaba justo la barra.
    } finally {
      setScanning(false);
      setUploadProgress(null);
    }
  }

  async function loadCards() {
    if (cards.length > 0) {
      setCardsLoaded(true);
      return;
    }
    try {
      const r = await api.getPaymentMethods();
      // D4 (v2.16): las guardadas se reusan con su uuid (payment_method_id).
      setCards(r.payment_methods);
      const def = r.payment_methods.find((p) => p.is_default) ?? r.payment_methods[0];
      // Si la respuesta llegó tarde y el usuario YA está tipeando una tarjeta
      // nueva, no le pisamos la selección (destruiría lo tipeado).
      // ORDEN 1-B · y si hay una apertura congelada, no se autoselecciona
      // NADA: la selección sería una afirmación sobre con qué se garantizó.
      // El ref cubre las dos carreras — si `loadCards` llega primero, el
      // efecto que descubre el intento congelado limpia la selección después.
      if (def && cardStateRef.current.empty && !sinAutoseleccionRef.current) setCardChoice(def.id);
    } catch {
      setCards([]);
    } finally {
      setCardsLoaded(true);
    }
  }

  async function createMesa() {
    // El seguro, en la escritura misma: nunca una mesa real con los platos del ejemplo.
    if (ticketDeEjemploRef.current) {
      volverAlPrincipioDelEjemplo();
      finishTicketContinuation();
      return;
    }
    if (!ticketValid || demasiadosPlatos) {
      finishTicketContinuation();
      return;
    }
    // §1.4: sin N elegido no se abre mesa. Este guard NO inventa un default —
    // el gate de la pantalla fusionada ya lo exige, y si algún camino nuevo
    // llegara acá sin elección, vuelve a ELLA en vez de fabricar un número.
    // Que no exista camino que mande un N que el usuario no eligió es la
    // condición de la orden, y un `?? 4` acá la violaría en silencio.
    if (participants === null) {
      toast(t('Elige cuántos son'));
      setStep('ticket');
      finishTicketContinuation();
      return;
    }
    if (restaurantLabelEligible && !restaurantLabelValidation.ok) {
      // AF-NOMBRE-EN-TICKET · el error va en la hoja y en la pantalla, con
      // «Editar en el ticket»: el campo ya no está en esta pantalla.
      setNombreErrorEnPantalla(true);
      finishTicketContinuation();
      return;
    }
    if (!createInFlightRef.current.tryEnter()) return;
    if (!mesaScope || !actor) {
      setError(actorError ? t('No pudimos verificar una identidad segura para esta garantía.') : t('Preparando una identidad segura para esta garantía…'));
      createInFlightRef.current.leave();
      finishTicketContinuation();
      return;
    }
    if (!priorAttemptChecked || priorAttemptCheckFailed) {
      setError(priorAttemptCheckFailed
        ? t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.')
        : t('Estamos verificando que no exista otra apertura. Espera un momento.'));
      createInFlightRef.current.leave();
      finishTicketContinuation();
      return;
    }
    // ORDEN 2A · el bloqueo se levanta SÓLO con un diagnóstico del contrato que
    // habilite reenviar, y lo que se habilita es reenviar ESTE intento con SU
    // clave —nunca abrir otro—: `intent` sale de `frozen.handle` unas líneas
    // más abajo y no se rota. Por B-06 eso no puede duplicar: si la mesa ya
    // existe, el backend devuelve ESA; si no, la crea por primera vez.
    //
    // ✅ CORREGIDO EN LA ORDEN 2-A. Acá decía que con tarjeta TIPEADA el reenvío
    // tras un reload iba a cortar con `monetary_payload_ambiguous`, porque el
    // fingerprint local cubría el request entero mientras el del dueño deja la
    // fuente de pago afuera. **Ya no**: el sello es la identidad económica
    // (`src/utils/payloadIdentity.ts`), así que otro `pm_` no rompe nada. El
    // texto viejo describía un límite que dejó de existir, y un comentario que
    // describe un estado que no es, es una orden latente.
    if (frozenRequiresReconciliation && !replayHabilitado) {
      setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
      createInFlightRef.current.leave();
      finishTicketContinuation();
      return;
    }
    // ORDEN 1-B · sin elección explícita no se reenvía. El silencio no puede
    // resolverse con la default: si la creación nunca ocurrió, esa default
    // TERMINA respaldando la garantía.
    // Sin garantía no viaja ninguna fuente y no hay selector en pantalla: va
    // anidado para no pedir una tarjeta que no se puede elegir.
    if (!sinGarantia) {
      if (method === 'card' && cardChoice === SIN_TARJETA_ELEGIDA) {
        setError(t('Elige con qué tarjeta reenviar esta apertura.'));
        toast(t('Elige con qué tarjeta garantizar'));
        cardChoicesRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        setCardChoicePulse(true);
        createInFlightRef.current.leave();
        finishTicketContinuation();
        return;
      }
    }
    /**
     * C3 · sin garantía no hay riel de tarjeta que exigir: `method` conserva su
     * valor de UI pero no viaja, y pedir una tarjeta acá sería pedirla para nada.
     *
     * ⚠️ Va ANIDADO y no como una condición más, a propósito: el gate de AF-02
     * lo vigila `src/components/cardRailSurfaces.test.ts` por su texto exacto
     * —`if (method === 'card' && !cardRailAvailable)`— y agregarle un término
     * habría roto una guarda ajena y viva. Cuando el sujeto puede adaptarse, se
     * adapta el sujeto: la guarda sigue mirando lo mismo y este camino queda
     * fuera por envoltura, no por dilución del predicado.
     */
    if (!sinGarantia) {
      if (method === 'card' && !cardRailAvailable) {
        setError(t(CARD_RAIL_UNAVAILABLE_COPY));
        createInFlightRef.current.leave();
        finishTicketContinuation();
        return;
      }
    }
    setBusy(true);
    setError(null);
    let intent: MonetaryIntentHandle | null = frozen?.handle ?? null;
    try {
      intent = intent ?? await acquireMonetaryIntent(mesaScope, 'create_mesa');
      const idempotencyKey = intent.key;
      // Garantía con tarjeta (D4 v2.16): una GUARDADA viaja como
      // `payment_method_id` (uuid, sin Elements); una NUEVA se crea desde el
      // Card Element y viaja como `stripe_payment_method_id` (pm_…), con
      // `save_payment_method` según el checkbox.
      let stripePmId: string | null = null;
      let savedPmId: string | null = null;
      let savingNewCard = false;
      const savedCard = cards.find((c) => c.id === cardChoice) ?? null;
      /**
       * 🔴 C3 · **sin garantía no se tokeniza NADA**, y por eso la condición
       * incluye `!sinGarantia` en vez de confiar en `method`.
       *
       * `method` es estado de UI y conserva su default `'card'` aunque el body
       * viaje con `'none'`: la pantalla de garantía nunca se montó, así que no
       * hay tarjeta elegida ni Card Element. Sin este corte el flujo pedía un
       * `pm_` que no existe —en mock inventaba uno inútil, en real fallaba— y
       * dejaba la apertura congelada con un aviso de «apertura sin confirmar»
       * sobre una mesa que jamás se intentó crear. **Lo cazó el navegador, no la
       * suite**: los 2191 unitarios pasaban.
       */
      if (!sinGarantia && method === 'card') {
        if (savedCard) {
          savedPmId = savedCard.id;
        } else if (IS_MOCK) {
          stripePmId =
            recallPaymentMethod(mesaScope, intent) ?? `pm_mock_nueva_${Date.now().toString(36)}`;
          await rememberPaymentMethod(mesaScope, intent, stripePmId);
          savingNewCard = saveCard;
        } else {
          // v2.16: el backend crea el cliente Stripe lazy en la propia
          // garantía — el bootstrap de setup-intent (v2.14) ya no hace falta.
          if (!cardEl) {
            setError(t('Carga los datos de la tarjeta para continuar.'));
            setBusy(false);
            return;
          }
          // B-06: en el reintento se reusa el pm_ ya tokenizado.
          // ⚠️ EL MOTIVO CAMBIÓ y el comentario decía el viejo: NO es que "el
          // backend lo hashea y daría 409" — `PAYLOAD_KEYS.create_mesa`
          // EXCLUYE la fuente a propósito, justamente para que un pm_ nuevo no
          // rote la clave. Reusarlo sigue valiendo por dos razones reales: no
          // acumular PaymentMethods huérfanos en Stripe por cada reintento, y
          // conservar la fuente que la persona eligió dentro de la sesión.
          const cached = recallPaymentMethod(mesaScope, intent);
          if (cached) {
            stripePmId = cached;
          } else {
            const res = await createCardPaymentMethod(cardEl);
            if ('error' in res) {
              setError(res.error);
              setBusy(false);
              return;
            }
            stripePmId = res.paymentMethodId;
            await rememberPaymentMethod(mesaScope, intent, stripePmId);
          }
          savingNewCard = saveCard;
        }
      }

      if (!restaurant) {
        setError(restaurantError ?? t('Identificando el restaurante… prueba de nuevo en un momento.'));
        setBusy(false);
        return;
      }

      const request = {
        restaurant_id: restaurant.id,
        total_cents: total,
        division_mode: modoContrato(division),
        // El N que la persona ELIGIÓ, en los dos modos. El ternario viejo era
        // inerte (las dos ramas mandaban el mismo default invisible).
        expected_participants: participants,
        ...(normalizedRestaurantLabel ? { restaurant_label: normalizedRestaurantLabel } : {}),
        // C3 · `none` cuando el dueño declara el dinero apagado. Su refine exige
        // CERO fuentes de pago, y los spreads de abajo no las agregan porque en
        // ese modo no hay tarjeta elegida ni tipeada.
        guarantee_method: sinGarantia ? ('none' as const) : method,
        // B-06 (v2.25): clave estable del intento de ABRIR la mesa. Sin esto,
        // perder la respuesta y reintentar creaba una segunda mesa con una
        // segunda garantía por el total, que termina capturándose sola.
        idempotency_key: idempotencyKey,
        ...(stripePmId && { stripe_payment_method_id: stripePmId }),
        ...(savedPmId && { payment_method_id: savedPmId }),
        ...(savingNewCard && { save_payment_method: true }),
        // AF-ORIGEN-POR-PLATO · el recibo del último escaneo, si lo hubo. No
        // entra en la identidad económica (`PAYLOAD_KEYS.create_mesa`).
        ...(ocrReceiptRef.current !== null && { ocr_receipt: ocrReceiptRef.current }),
        // Cantidades EXPANDIDAS en unidades: "Tiramisú ×2" viaja como dos
        // ítems de $70 → cada unidad se elige/reserva por separado (pedido de
        // Mati). El total no cambia y el contrato ya lo acepta (quantity 1).
        items: editItems.flatMap((i) =>
          Array.from({ length: i.quantity }, () => ({
            name: i.name.trim(),
            price_cents: priceCentsOf(i),
            quantity: 1,
            ...(i.category && { category: i.category }),
          })),
        ),
      };
      await prepareMonetaryRequest(mesaScope, 'create_mesa', intent, request);
      const r = await api.createMesa(request, intent);
      // ORDEN 1A.1 · la ÚNICA prueba exacta de esta apertura, guardada apenas
      // llega y ANTES del 3DS: si la pestaña muere durante el desafío del
      // banco, la reconciliación tiene el código en vez de tener que
      // adivinarlo por el nombre del restaurante. Best-effort: el journal ya
      // hizo lo suyo y un fallo acá no puede tumbar una mesa creada.
      try {
        await rememberMonetaryReference(mesaScope, 'create_mesa', intent, r.mesa.code);
      } catch { /* sin referencia, la reconciliación dirá "sin evidencia". */ }
      setCreated(r);
      // G-11 CERRADO (backend v2.46.0, 7e45db0): acá se anotaba que el hold
      // directo IGNORABA save_payment_method, para avisarlo en "compartir".
      // El guardado de la garantía es real también en directo (post-3DS lo
      // cubre el webhook del emisor) y el aviso se retiró con su workaround.
      if (r.guarantee.status === 'requires_action') {
        // OJO: acá NO se rota. La mesa existe pero su garantía todavía no está
        // autorizada, y no hay endpoint para re-garantizar: conservar la clave
        // permite reintentar el MISMO 3DS sobre la MISMA mesa (el replay del
        // backend devuelve su client_secret vivo) en vez de abrir otra mesa
        // con otro hold por el total.
        freezeMesa(mesaScope, intent);
        setStep('threeds');
      } else {
        // Un 2xx con una mesa que no quedó abierta no acredita una garantía.
        // La respuesta ya se recibió, pero sin estado contractual de éxito se
        // conserva journal/clave y se obliga a reconciliar la misma operación.
        // C3 · la mesa sin garantía llega con `guarantee.status:'none'` y la
        // mesa ya `open`: eso ES el éxito, no una garantía a medio autorizar.
        const abiertaSinGarantia = r.guarantee.method === 'none'
          && r.guarantee.status === 'none'
          && r.mesa.status === 'open';
        if (!abiertaSinGarantia && (r.guarantee.status !== 'open' || r.mesa.status !== 'open')) {
          freezeMesa(mesaScope, intent);
          setError(t('La garantía sigue en verificación. No abras otra mesa ni cambies el método todavía.'));
          return;
        }
        // Mesa abierta y garantía autorizada: el intento se cierra. Sin rotar,
        // la próxima mesa del mismo restaurante y mismo total recibiría el
        // replay de ésta — una mesa vieja, quizá ya cerrada.
        await completeMonetaryIntent(mesaScope, 'create_mesa', intent);
        unfreezeMesa(intent);
        await makeLink(r.mesa.code);
      }
    } catch (err) {
      const { code, extra, status } = extractApiError(err);
      // B-06: se rota solo si el intento MURIÓ. Ante error ambiguo (red,
      // respuesta perdida) la clave se conserva y el reintento cae en el
      // replay del backend, en vez de abrir una segunda mesa con una
      // segunda garantía por el total.
      const definitivo = shouldRotateOnError(code, status);
      if (intent && definitivo) {
        await completeMonetaryIntent(mesaScope, 'create_mesa', intent);
        unfreezeMesa(intent);
      }
      if (code === 'monetary_family_reconciliation_required') {
        setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
      } else if (rechazoPorPlatos(status, code, extra)) {
        setStep('ticket');
        setError(avisoPlatos);
      } else if (code === 'restaurant_label_not_allowed') {
        // AF-NOMBRE-EN-TICKET · el dueño rechaza el nombre en una creación
        // NUEVA y antes de crear nada: sin mesa ni hold (AB `routes/mesas.js`,
        // `assertLabelAllowed` antes del gate y dentro de la transacción sin
        // garantía, que se revierte). No está entre los 409 definitivos de
        // `mutationRetry`, así que sin esta rama la apertura quedaba congelada
        // como ambigua y el reintento mandaba el mismo nombre: un callejón. Se
        // cierra el intento para que el reintento, con otro nombre o sin él, use
        // una clave nueva, y el error va a la hoja y a la pantalla.
        if (intent && !definitivo) {
          await completeMonetaryIntent(mesaScope, 'create_mesa', intent);
          unfreezeMesa(intent);
        }
        setNombreRechazado(true);
        setNombreErrorEnPantalla(true);
        setStep('ticket');
      } else if (code === 'guarantee_failed') {
        if (intent) {
          await completeMonetaryIntent(mesaScope, 'create_mesa', intent);
          unfreezeMesa(intent);
        }
        const available = typeof extra.available === 'number' ? extra.available : null;
        setError(
          available !== null
            ? walletRailEnabled
              ? `Saldo insuficiente para garantizar: tienes ${formatMXN(available)} disponibles y la mesa necesita ${formatMXN(total)}. Carga saldo o garantiza con tarjeta.`
              : `Saldo insuficiente para garantizar: tienes ${formatMXN(available)} disponibles y la mesa necesita ${formatMXN(total)}. Garantiza con tarjeta.`
            : t('No pudimos autorizar la garantía. Prueba con otro método.'),
        );
      } else if (code === 'idempotency_key_terminal') {
        // La mesa de ese intento quedó muerta: se arranca una nueva.
        if (intent) {
          await completeMonetaryIntent(mesaScope, 'create_mesa', intent);
          unfreezeMesa(intent);
        }
        setError(t('Ese intento ya no sirve. Prueba de nuevo para abrir la mesa.'));
      } else if (code === 'idempotency_conflict') {
        // Hay un intento VIVO con otro contenido. Rotar acá abriría una
        // segunda mesa con un segundo hold por el total.
        if (intent) freezeMesa(mesaScope, intent);
        setError(t('Tienes una apertura sin confirmar. Reinténtala tal cual antes de cambiar el ticket.'));
      } else if (code === 'monetary_payload_ambiguous') {
        // El mismo conflicto, cortado ANTES de la red por el sello local
        // (`prepareMonetaryRequest`): el ticket cambió respecto del intento vivo.
        // Sin esta rama caía en «ambiguo» con `setError(null)`: nada en pantalla.
        if (intent) freezeMesa(mesaScope, intent);
        setError(t('Tienes una apertura sin confirmar. Reinténtala tal cual antes de cambiar el ticket.'));
      } else if (code === 'restaurant_record_only') {
        setError(t('No pudimos abrir la mesa. Prueba de nuevo.'));
      } else if (definitivo) {
        // 4xx sin código propio: el backend rechazó y no creó nada.
        setError(t('No pudimos abrir la mesa. Prueba de nuevo.'));
      } else {
        // Ambiguo (5xx, red, timeout): la mesa PUEDE existir ya —y, cuando el
        // riel monetario está vivo, también su garantía—. Se congela el intento:
        // el replay devuelve esa misma mesa en vez de crear otra.
        if (intent) {
          freezeMesa(mesaScope, intent);
          // `avisoApertura()` es el estado canónico del intento congelado. Un
          // `form-error` con el mismo copy dejaba dos avisos adyacentes y hacía
          // ambiguo hasta el selector accesible. La falla previa ya se limpió
          // al empezar este envío; no se fabrica otra copia acá.
          setError(null);
        } else {
          // Defensa residual: si no hubo handle que congelar, no existe panel
          // persistente y el fallo igual tiene que quedar visible.
          setError(t('No pudimos confirmar la apertura. Puede que la mesa ya se haya creado: reintenta esta misma apertura, no armes otra.'));
        }
      }
    } finally {
      createInFlightRef.current.leave();
      setBusy(false);
      finishTicketContinuation();
    }
  }

  async function continueFromTicket() {
    const turno = ++turnoContinuacion.current;
    let handedOffToCreation = false;
    try {
      // D363 · «Continuar» del ejemplo: ni restaurante, ni `createMesa`, ni journal
      // de dinero. La mesa de ejemplo se arma en memoria y se pasa a Compartir.
      if (ejemplo) {
        if (participants === null) return;
        ejemploLocal.armarMesa(division, participants);
        setStep('share');
        return;
      }
      // El seguro: el ejemplo se apagó con sus platos en pantalla. Se vuelve al principio, sin pedir nada.
      if (ticketDeEjemploRef.current) {
        volverAlPrincipioDelEjemplo();
        return;
      }
      if (!restaurant && restaurantIdRef.current) {
        cargaQR.current?.continuar();
        return;
      }
      let resolved = restaurant;
      let recordOnly = restaurantRecordOnly;
      if (!resolved) {
        try {
          const pendiente = resolveTicketRestaurant(ocrMerchant);
          // El UUID del ticket ya quedó fijado por la llamada (no tiene awaits propios).
          const ticketAlContinuar = ticketFallbackRef.current;
          const result = await pendiente;
          // «Volver» durante la espera empezó OTRO ticket: este Continuar ya no vale.
          if (ticketFallbackRef.current !== ticketAlContinuar) return;
          resolved = result?.restaurant ?? null;
          recordOnly = result?.record_only ?? false;
        } catch {
          return;
        }
      }
      const route = ticketOpeningRoute({
        userAction: true,
        restaurantReady: !!resolved,
        recordOnly,
        moneyEnabled: !sinGarantia,
      });
      if (route === 'resolving_restaurant') {
        setRestaurantError(t('Identificando el restaurante… prueba de nuevo en un momento.'));
        return;
      }
      if (route === 'record_only_blocked') {
        setError(t('No pudimos abrir la mesa. Prueba de nuevo.'));
        return;
      }
      if (route === 'create_without_money') {
        handedOffToCreation = true;
        setCreateRequested(true);
        return;
      }
      void loadCards();
      setStep('garantia');
    } finally {
      if (!handedOffToCreation && turno === turnoContinuacion.current) finishTicketContinuation();
    }
  }

  async function confirm3ds() {
    if (!created) return;
    const intent = frozen?.handle;
    if (!intent) {
      setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
      return;
    }
    if (!confirm3dsInFlightRef.current.tryEnter()) return;
    // El replay de una mesa en `pending_auth` recupera el client_secret con
    // best-effort: si Stripe no respondió, viene vacío. Mandarlo así hacía
    // fallar la confirmación y el mensaje mentía ("el banco no autorizó").
    if (!created.guarantee.client_secret) {
      setError(t('Estamos recuperando la confirmación de tu banco. Toca reintentar en unos segundos.'));
      setStep('garantia');
      confirm3dsInFlightRef.current.leave();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // v2.24 (Connect): si el hold vive en la cuenta del restaurante, el 3DS
      // se confirma con Stripe.js apuntando a esa cuenta.
      const confirmation = await api.confirmGuarantee3ds(
        created.mesa.code,
        created.guarantee.client_secret,
        created.guarantee.connected_account_id,
      );
      if (confirmation.outcome === 'ambiguous') {
        setError(confirmation.error ?? t('Tu banco pudo haber autorizado la retención; todavía la estamos verificando.'));
        return;
      }
      if (confirmation.outcome === 'definitive') {
        await completeMonetaryIntent(mesaScope, 'create_mesa', intent);
        unfreezeMesa(intent);
        setCreated(null);
        setError(confirmation.error ?? t('El banco no autorizó la retención. Prueba con otra tarjeta.'));
        setStep('garantia');
        return;
      }
      // Garantía autorizada: el intento se cierra acá.
      await completeMonetaryIntent(mesaScope, 'create_mesa', intent);
      unfreezeMesa(intent);
      await makeLink(created.mesa.code);
    } catch {
      // Excepción local inesperada: no hay evidencia de rechazo del banco.
      setError(t('No pudimos verificar la garantía. Reintenta esta misma confirmación; no abras otra mesa.'));
    } finally {
      confirm3dsInFlightRef.current.leave();
      setBusy(false);
    }
  }

  async function makeLink(code: string) {
    if (!linkInFlightRef.current.tryEnter()) return;
    setStep('share');
    setLinkState('loading');
    setLinkError(null);
    setLink(null);
    try {
      const key = linkAttemptsRef.current.get(code) ?? newIdempotencyKey();
      linkAttemptsRef.current.set(code, key);
      const inv = await api.createInvitation(code, key);
      if (inv.invitation.status === 'expired') {
        linkAttemptsRef.current.delete(code);
        setLinkState('error');
        setLinkError(t('La invitación anterior venció. Toca de nuevo para generar otra.'));
        return;
      }
      if (!inv.link) {
        setLinkState('error');
        setLinkError(t('La invitación pudo haberse creado, pero no recibimos el link. Reintenta esta misma operación; no generes otra.'));
        return;
      }
      linkAttemptsRef.current.delete(code);
      setLink(inv.link);
      setLinkState('ready');
    } catch (err) {
      const failure = extractApiError(err);
      const definitive = isDefinitiveMutationError(failure.code, failure.status);
      if (definitive) linkAttemptsRef.current.delete(code);
      setLinkState('error');
      setLinkError(
        failure.status === 429 && failure.code === 'mesa_invitations_rate_limited'
          ? t('Enviaste muchas invitaciones seguidas. Espera unos minutos y vuelve a intentarlo.')
          : isServiceUnavailable(failure.status)
          ? t('El servicio no pudo confirmar el link. Reintenta esta misma operación; no generes otra.')
          : definitive
            ? t('No pudimos generar el link. Prueba de nuevo.')
            : t('No pudimos confirmar el link. Reintenta la misma operación: vamos a reutilizarla para no crear otra invitación.'),
      );
    } finally {
      linkInFlightRef.current.leave();
    }
  }

  function back() {
    retroceder(false);
  }

  function retroceder(repetirFoto: boolean) {
    // B-06: con una apertura sin confirmar, volver a editar el ticket cambia
    // el contenido → clave nueva → segunda mesa con un segundo hold por el
    // total. Primero se resuelve ese intento.
    if (frozen && (step === 'garantia' || step === 'threeds')) {
      toast(t('Tienes una apertura sin confirmar: reinténtala antes de cambiar la mesa'));
      return;
    }
    // D547 · con una foto de la tanda en el recuadro, «Volver» vuelve a las fotos, no se va.
    if (step === 'scan' && secuenciaRef.current !== null) return volverALasFotos();
    if (step === 'scan') return enViaje && viajeId !== null ? navigate('viaje', viajeId) : navigate('home');
    // D363 · Q7 · en el ejemplo, «Volver» desde el ticket o ¿Cómo dividen? es irse del recorrido: la mesa de
    // ejemplo se descarta (la guía se cierra sola al verlo) y se vuelve a Inicio, con la tarjeta Tutorial a la vista.
    if (step === 'ticket' && ejemplo) {
      ejemploLocal.descartar();
      return navigate('home');
    }
    if (step === 'ticket') {
      turnoContinuacion.current++;
      setCreateRequested(false);
      finishTicketContinuation();
      // Volver a cámara inicia OTRO ticket. Sólo acá rota el fallback; los
      // reintentos dentro de Scan conservan el UUID del intento actual.
      ticketFallbackRef.current = null;
      resolutionRef.current = null;
      ocrReceiptRef.current = null;
      setOcrMerchant(undefined);
      if (!repetirFoto) setRestaurantLabel('');
      if (!restaurantId) {
        setRestaurant(null);
        setRestaurantRecordOnly(false);
      }
      // D212 · vuelve «Escanea el ticket», sin la foto anterior: «Sacar foto»
      // abre la cámara. «Volver» no la abre solo.
      setCaptura(null);
      return setStep('scan');
    }
    if (step === 'garantia') return setStep('ticket');
    // threeds/share: la mesa ya existe (o está autorizándose); no se vuelve.
    return navigate('home');
  }

  // ─── Paso 1: scan · la cámara nativa (D212) ──────────────
  /**
   * D212 · decisión 212 de Mati, «Cámara del iPhone (Recomendada)»: «Nueva»
   * abre la cámara NATIVA del teléfono en el mismo toque (`camaraNativa`), con
   * su máxima calidad, enfoque y luz automáticos y la pantalla entera para
   * encuadrar. Reemplaza la cámara en vivo de D177 (un cuadro de video de
   * 1920×1080 con un recuadro chico: los tickets largos no se leían) y conserva
   * su intención: sin pantalla intermedia.
   *
   *  - Esta pantalla queda DEBAJO de la cámara. Muestra la ayuda corta, la foto
   *    ya preparada mientras se sube y los avisos de siempre. Si la persona
   *    cancela la cámara, acá tiene «Sacar foto» (el botón redondo, que la
   *    vuelve a abrir) y la galería. Nunca una pantalla muerta.
   *  - La galería, en su propia fila arriba del botón redondo (D214; antes,
   *    abajo a la izquierda): el mismo `<input type="file">` SIN `capture` de la
   *    decisión 91, que en iPhone ofrece Fototeca y Archivos (y Drive, si está
   *    instalado). La foto elegida pasa por la misma preparación que la de la
   *    cámara.
   *  - D536 · el «Escanear» de la barra vuelve a abrir la cámara directo, como
   *    el botón redondo, «Sacar otra» y «Reintentar»: sale el menú del teléfono
   *    de D368. El carrete es «Elegir de la galería», acá abajo.
   *  - Sin marco ni recuadro: la foto es la de la cámara entera.
   *  - El título sigue siendo «Escanea el ticket».
   *
   * **G-29 cerrado:** el multipart del OCR tiene un transporte XHR dedicado,
   * aislado del `fetch` de creación de mesa/pagos/refunds. Cuando el navegador
   * conoce el largo se muestra progreso real; con `lengthComputable=false` se
   * conserva el texto honesto sin fabricar porcentaje ni barra.
   */
  if (step === 'scan') {
    const tituloDelEscaneo = enViaje && nombreDelViaje !== null ? t('Ticket para {0}', nombreDelViaje) : t('Escanea el ticket');
    // D547 · las fotos de la cámara esperan el ✓ en «la pantalla al volver».
    if (variasFotos && tanda.length > 0 && secuencia === null) {
      return (
        <FotosAlVolver
          fotos={tanda}
          previas={partes.length}
          max={maxPartes}
          aviso={avisoDeLaTanda}
          topeAlcanzado={scanIssue === 'limite_partes'}
          titulo={tituloDelEscaneo}
          onSacarOtra={doScan}
          onListo={() => { void recuadroDeLaTanda(); }}
          onQuitar={quitarDeLaTanda}
          onSalir={back}
        />
      );
    }
    /** D547 · el recuadro de una foto de la tanda: cuántas fotos suma el ticket y si es la última. */
    // Mientras la foto se decodifica o la parte se prepara no hay recuadro: los botones esperan deshabilitados.
    const enLaTanda = secuencia !== null;
    const fotosDelTicket = secuencia !== null ? secuencia.partesAntes + tanda.length : 0;
    const ultimaDeLaTandaEnElRecuadro = secuencia !== null && secuencia.indice >= tanda.length - 1;
    const uploadPercentage = uploadProgress && uploadProgress.totalBytes !== null
      ? Math.min(100, Math.floor((uploadProgress.loadedBytes * 100) / uploadProgress.totalBytes))
      : null;
    return (
      <div className="screen camara">
        <div className="camara-arriba">
          <button type="button" className="camara-volver" onClick={back}>
            <Icon name="arrow-left" size={20} />
            {t('Volver')}
          </button>
          {/* <h1> y no <div>: es el único título de esta pantalla. */}
          <h1 className="camara-titulo">{tituloDelEscaneo}</h1>
          <div id="etapa-del-escaneo" className="camara-sub" aria-live="polite" aria-atomic="true">
            {scanning
              ? (uploadPercentage === 100 || (IS_MOCK && uploadProgress === null)
                ? t('Leyendo el ticket…')
                : `${t('Subiendo la foto…')}${uploadPercentage === null ? '' : ` ${uploadPercentage}%`}`)
              : capturando
                ? t('Preparando la foto…')
                : recortando
                  // D484 · con partes, el marco es el de la parte que sigue (o la que se repite).
                  ? variasFotos && (partes.length > 0 || reemplazando !== null || fotosDelTicket > 1)
                    ? t('Parte {0}: ajusta el marco para dejar sólo esa parte', (reemplazando ?? partes.length) + 1)
                    : t('Deja sólo el ticket')
                  : variasFotos && partes.length > 0
                    ? partes.length >= maxPartes
                      ? t('Ya tienes {0} fotos. Lee el ticket.', partes.length)
                      : t('Saca la parte siguiente. Deja que se repitan una o dos líneas.')
                    : t('Ticket completo y con luz')}
          </div>
          {/* D464 · D466 · 🔴 TEXTO PROVISORIO: se reemplaza por el que apruebe la abogada antes de encender. Sólo con
              la capacidad encendida, que es cuando el escaneo negocia `ticket_image_version=1` y el dueño guarda la
              foto; sin ella (hoy), nada nuevo. */}
          {/* D481 · 1i · el mismo texto, en una fila propia con el ícono de imagen: se distingue del subtítulo sin
              color de alerta. */}
          {capacidadFoto && (
            <p className="captura-foto-guardada">
              <Icon name="image" size={20} />
              <span>{t('PayMe guarda la foto de este ticket para que la veas después en Mesas.')}</span>
            </p>
          )}
        </div>
        <div className="camara-foto-slot">
          {recortando ? (
            <RecorteDelTicket
              foto={recortando.foto.fuente}
              ancho={recortando.foto.ancho}
              alto={recortando.foto.alto}
              marco={marco}
              onMarco={setMarco}
              disabled={capturando}
            />
          ) : (
          <div className="camara-foto" aria-busy={scanning || capturando || undefined}>
            {captura ? (
              <img
                className="camara-captura"
                src={captura}
                alt=""
                aria-hidden="true"
                // Por las dudas: si la vista previa no se puede dibujar, se oculta;
                // la foto igual se sube.
                onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
              />
            ) : (
              <Icon name="camera" size={48} />
            )}
            {scanning && <Esqueleto descripcionId="etapa-del-escaneo" />}
          </div>
          )}
        </div>
        <div className="camara-panel">
          {/* D484 · D486 · las partes del ticket ya preparadas, numeradas en el orden del papel. ✕ quita una; la que
              el dueño rechazó queda marcada. Sin la capacidad (o sin partes) no existe. */}
          {variasFotos && partes.length > 0 && (
            <ol className="camara-partes" aria-label={t('Partes del ticket')}>
              {partes.map((p, i) => (
                <li key={p.id} className={i === parteConError ? 'camara-parte camara-parte--error' : 'camara-parte'}>
                  <span className="camara-parte-foto" aria-hidden="true">
                    {p.miniatura ? <img src={p.miniatura} alt="" draggable={false} /> : <Icon name="receipt" size={18} />}
                  </span>
                  <span className="camara-parte-nombre">{t('Parte {0}', i + 1)}</span>
                  <button
                    type="button"
                    className="camara-parte-quitar"
                    aria-label={t('Quitar la parte {0}', i + 1)}
                    onClick={() => quitarParte(i)}
                    disabled={scanning || capturando || secuencia !== null}
                  >
                    <Icon name="x" size={14} />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {parteConError !== null && (scanIssue === 'too_small' || scanIssue === 'image_type' || scanIssue === 'too_large') && (
            <div className="state-warn" role="alert">
              <div className="state-error-row">
                <Icon name="warning" size={22} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="state-error-title">{t('No pudimos leer la parte {0}', parteConError + 1)}</div>
                  <p className="state-error-body">
                    {scanIssue === 'too_small'
                      ? t('Toma otra más cerca, con buena luz y sin recortarla.')
                      : t('Vuelve a sacar esa parte.')}
                  </p>
                </div>
              </div>
              <div className="state-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => repetirParte(parteConError)}>
                  {t('Repetir la parte {0}', parteConError + 1)}
                </button>
              </div>
            </div>
          )}
          {scanIssue === 'limite_partes' && (
            <p className="state-warn" role="alert">{t('Ya tienes {0} fotos; esa no se agregó.', maxPartes)}</p>
          )}
          {scanIssue === 'partes_pesadas' && (
            <div className="state-warn" role="alert">
              <div className="state-error-row">
                <Icon name="warning" size={22} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="state-error-title">{t('Las fotos pesan demasiado juntas')}</div>
                  <p className="state-error-body">{t('Quita una parte o vuelve a sacarlas.')}</p>
                </div>
              </div>
              {partes.length > 0 && (
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm" disabled={scanning || capturando || secuencia !== null}
                    onClick={() => quitarParte(partes.length - 1)}>
                    {t('Quitar la última foto')}
                  </button>
                </div>
              )}
            </div>
          )}
          {/* D509 · n322 · con la foto en el marco: el marco ya está sobre el papel (se mueve igual) y, si la foto
              salió movida, oscura o con reflejo, un aviso. Nunca bloquea «Usar foto»: sólo avisa. */}
          {recortando && (recortando.analisis.marco || recortando.analisis.avisos.movida
            || recortando.analisis.avisos.oscura || recortando.analisis.avisos.quemada) && (
            <div className="card recorte-aviso foto-avisos" role="status">
              {recortando.analisis.marco && (
                <div className="foto-avisos-marco">
                  <span>{t('Ajustamos el marco al ticket.')}</span>
                  {/* Si la detección se equivocó, volver a la foto entera es un toque, y la detección se descarta: el
                      aviso no vuelve a aparecer mientras la persona mueve el marco a mano (ni corre la foto). */}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setMarco(MARCO_ENTERO);
                      setRecortando((r) => (r ? { ...r, analisis: { ...r.analisis, marco: null } } : r));
                    }}
                  >
                    {t('Usar la foto entera')}
                  </button>
                </div>
              )}
              {recortando.analisis.avisos.movida && (
                <span>{t('La foto parece movida. Si puedes, sácala de nuevo con el teléfono quieto.')}</span>
              )}
              {recortando.analisis.avisos.oscura && (
                <span>{t('Hay poca luz. Si puedes, sácala de nuevo con más luz.')}</span>
              )}
              {recortando.analisis.avisos.quemada && (
                <span>{t('Hay mucho brillo sobre el ticket. Si puedes, evita el reflejo.')}</span>
              )}
            </div>
          )}
          {/* D222 · el recorte no se pudo dibujar: se mandó la foto entera, que
              es la de antes del marco. Se dice, sin ámbar y sin frenar. */}
          {recorteFallido && (
            <div className="card card-p recorte-aviso" role="status">
              <Icon name="info" size={18} />
              <span>{t('No pudimos recortar la foto. Mandamos la foto entera.')}</span>
            </div>
          )}
          {scanning && uploadProgress && uploadProgress.totalBytes !== null && (
            <div className="scan-upload-progress">
              <progress
                max={uploadProgress.totalBytes}
                value={uploadProgress.loadedBytes}
                aria-label={t('Progreso de subida')}
              />
              <span aria-hidden="true">{uploadPercentage}%</span>
            </div>
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {/* La apertura congelada avisa DESDE ACÁ, con su salida al lado: es
              el paso al que vuelve la app después de una recarga. */}
          {!enViaje && avisoApertura()}
          {/* G-01: un QR roto/suspendido se avisa acá, antes de armar nada. */}
          {!enViaje && restaurantError && <NotaErrorRestaurante mensaje={restaurantError} />}
            {scanIssue === 'daily_quota' && (
              <div className="state-error" role="alert">
                <p className="state-error-body">{t('Llegaste al límite de 30 fotos por hoy. Puedes cargar los platos a mano.')}</p>
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm"
                    onClick={() => viajeId === null ? cargarAMano() : navigate('viaje-gasto', viajeId)}>
                    {t('Cargarlo a mano')}
                  </button>
                </div>
              </div>
            )}
            {(scanIssue === 'budget_exhausted' || scanIssue === 'budget_unavailable') && (
              <div className="state-error" role="alert">
                <div className="state-error-row">
                  <Icon name="x-circle" size={22} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="state-error-title">{t('No pudimos leer el ticket')}</div>
                    <p className="state-error-body">
                      {enViaje
                        ? t('Prueba de nuevo más tarde.')
                        : scanIssue === 'budget_exhausted'
                          ? t('Se alcanzó el límite mensual de lectura. Puedes cargar los consumos a mano.')
                          : t('El servicio de lectura no está disponible. Puedes cargar los consumos a mano.')}
                    </p>
                  </div>
                </div>
                <div className="state-actions">
                  {!enViaje && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={cargarAMano}>
                      {t('Cargarlo a mano')}
                    </button>
                  )}
                </div>
              </div>
            )}
            {scanIssue === 'ocr' && (
              <div className="state-error" role="alert">
                <div className="state-error-row">
                  <Icon name="x-circle" size={22} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="state-error-title">{t('No pudimos leer el ticket')}</div>
                    <p className="state-error-body">{t('Prueba de nuevo más tarde.')}</p>
                  </div>
                </div>
                {/* Las DOS salidas, al lado. Un OCR que falla no puede terminar
                    el flujo: sin "Cargarlo a mano" la mesa queda sin abrir. */}
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={reintentarLectura}>
                    {t('Reintentar')}
                  </button>
                  {!enViaje && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={cargarAMano}>
                      {t('Cargarlo a mano')}
                    </button>
                  )}
                </div>
              </div>
            )}
            {scanIssue === 'no_items' && (
              <div className="state-error" role="alert">
                <div className="state-error-row">
                  <Icon name="x-circle" size={22} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="state-error-title">{t('No pudimos leer el ticket')}</div>
                    <p className="state-error-body">
                      {enViaje
                        ? t('Prueba sacar la foto de nuevo con más luz.')
                        : t('Prueba sacar la foto de nuevo con más luz, o carga los consumos a mano.')}
                    </p>
                  </div>
                </div>
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={volverASacar}>
                    {t('Sacar otra foto')}
                  </button>
                  {!enViaje && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={cargarAMano}>
                      {t('Cargarlo a mano')}
                    </button>
                  )}
                </div>
              </div>
            )}
            {/* AF-NOCHE-COMANDA · App Backend 2.161.0 (`no_prices_found`): la foto
                se leyó, pero es una comanda de cocina, sin importes. No es un error
                de la persona ni de la lectura: hace falta el ticket con precios.
                Sólo las dos salidas a otra foto (D212: sin manualidades). */}
            {scanIssue === 'no_prices' && (
              <div className="state-warn" role="alert">
                <div className="state-error-row">
                  <Icon name="receipt" size={22} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="state-error-title">{t('Parece una comanda sin precios')}</div>
                    <p className="state-error-body">
                      {t('Necesitamos el ticket con precios.')}
                    </p>
                  </div>
                </div>
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={volverASacar}>
                    {t('Sacar otra foto')}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileInput.current?.click()}>
                    {t('Elegir de la galería o Drive')}
                  </button>
                </div>
              </div>
            )}
            {scanIssue === 'provider' && (
              <div className="state-error" role="alert">
                <div className="state-error-row">
                  <Icon name="x-circle" size={22} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="state-error-title">{t('No pudimos leer el ticket')}</div>
                    <p className="state-error-body">{t('Prueba de nuevo más tarde.')}</p>
                  </div>
                </div>
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={reintentarLectura}>
                    {t('Reintentar')}
                  </button>
                  {!enViaje && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={cargarAMano}>
                      {t('Cargarlo a mano')}
                    </button>
                  )}
                </div>
              </div>
            )}
            {scanIssue === 'image_type' && parteConError === null && (
              <div className="state-warn" role="alert">
                <div className="state-error-row">
                  <Icon name="warning" size={22} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="state-error-title">{t('No pudimos leer el ticket')}</div>
                  </div>
                </div>
                {/* Sin el consejo falso de “más luz”: formato/bytes requieren
                    otra imagen o carga manual. La copy nominal de formato queda
                    para Diseño; estas dos salidas ya son exactas. */}
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={doScan}>
                    {t('Sacar otra foto')}
                  </button>
                  {!enViaje && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={cargarAMano}>
                      {t('Cargarlo a mano')}
                    </button>
                  )}
                </div>
              </div>
            )}
            {scanIssue === 'too_large' && parteConError === null && (
              <div className="state-warn" role="alert">
                <div className="state-error-row">
                  <Icon name="warning" size={22} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="state-error-title">{t('La foto pesa más de 8 MB')}</div>
                    <p className="state-error-body">{enViaje ? t('Saca otra foto.') : t('Saca otra foto o corrígelo a mano.')}</p>
                  </div>
                </div>
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm btn-tactil" onClick={doScan}>
                    {t('Sacar otra foto')}
                  </button>
                  {!enViaje && (
                    <button type="button" className="btn btn-ghost btn-sm btn-tactil" onClick={cargarAMano}>
                      {t('Corregir a mano')}
                    </button>
                  )}
                </div>
              </div>
            )}
            {/* n81 · decisión 67 de Mati. Texto propuesto por el dueño (tuteo),
                en la lista de Mati para revisar; las dos oraciones, tal cual. */}
            {scanIssue === 'too_small' && parteConError === null && (
              <div className="state-warn" role="alert">
                <div className="state-error-row">
                  <Icon name="warning" size={22} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="state-error-title">{t('La foto es demasiado pequeña para leer el ticket.')}</div>
                    <p className="state-error-body">{t('Toma otra más cerca, con buena luz y sin recortarla.')}</p>
                  </div>
                </div>
                <div className="state-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={doScan}>
                    {t('Sacar otra foto')}
                  </button>
                </div>
              </div>
            )}
        </div>
        <div className="camara-controles">
          {/* D222 · con la foto en el marco: «Sacar otra» (o «Elegir otra», si
              vino de la galería) arriba y «Usar foto» abajo, donde cae el
              pulgar. «Sacar otra» abre la cámara en este mismo toque, como el
              botón redondo. La foto actual queda hasta que llega la otra. */}
          {scanIssue === 'daily_quota' ? null : enLaTanda ? (
            // D547 · el recuadro de una foto de la tanda: «Volver a las fotos» arriba y, donde cae el pulgar, la que
            // sigue o, en la última, la lectura de siempre («Usar foto» o «Leer ticket (N fotos)»).
            <>
              <button type="button" className="camara-galeria" onClick={() => volverALasFotos()} disabled={capturando}>
                <Icon name="arrow-left" size={20} />
                <span>{t('Volver a las fotos')}</span>
              </button>
              <button
                type="button"
                className="camara-usar"
                onClick={ultimaDeLaTandaEnElRecuadro ? ultimaDeLaTanda : () => { void siguienteDeLaTanda(); }}
                disabled={capturando || preparandoParte || !recortando}
              >
                {!ultimaDeLaTandaEnElRecuadro
                  ? t('Siguiente foto')
                  : fotosDelTicket > 1
                    ? t('Leer ticket ({0} fotos)', fotosDelTicket)
                    : t('Usar foto')}
              </button>
            </>
          ) : recortando ? (
            <>
              {recortando.origen === 'camara' ? (
                <button type="button" className="camara-galeria" onClick={doScan} disabled={capturando}>
                  <Icon name="camera" size={20} />
                  <span>{t('Sacar otra')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="camara-galeria"
                  onClick={() => fileInput.current?.click()}
                  disabled={capturando}
                >
                  <Icon name="image" size={20} />
                  <span>{t('Elegir otra')}</span>
                </button>
              )}
              {/* D484 · D486 · «Agregar otra parte»: la foto del marco queda como una parte y se abre la cámara para la
                  siguiente. Con la última que entra, deshabilitado con el tope del dueño. Repitiendo una, no va. */}
              {variasFotos && reemplazando === null && (
                <button
                  type="button"
                  className="camara-galeria camara-agregar-parte"
                  onClick={agregarParte}
                  disabled={capturando || preparandoParte || partes.length + 1 >= maxPartes}
                >
                  <Icon name="plus" size={20} />
                  <span>{partes.length + 1 >= maxPartes ? t('Hasta {0} fotos', maxPartes) : t('Agregar otra parte')}</span>
                </button>
              )}
              <button
                type="button"
                className="camara-usar"
                onClick={() => { void usarFoto(); }}
                disabled={capturando || preparandoParte}
              >
                {variasFotos && (partes.length > 0 || reemplazando !== null)
                  ? t('Leer ticket ({0} fotos)', reemplazando !== null ? partes.length : partes.length + 1)
                  : t('Usar foto')}
              </button>
            </>
          ) : variasFotos && partes.length > 0 ? (
            // D484 · con partes y sin foto en el marco (la cámara se canceló, o la parte se está preparando): la galería y
            // el botón redondo suman la parte siguiente; «Leer ticket» manda las que hay.
            <>
              <button
                type="button"
                className="camara-galeria"
                onClick={() => fileInput.current?.click()}
                disabled={scanning || capturando || partes.length >= maxPartes}
              >
                <Icon name="image" size={20} />
                <span>{t('Elegir de la galería o Drive')}</span>
              </button>
              <button
                type="button"
                className="camara-disparador"
                onClick={doScan}
                disabled={scanning || capturando || partes.length >= maxPartes}
                aria-label={t('Sacar la parte siguiente')}
              />
              <button
                type="button"
                className="camara-usar"
                onClick={leerPartes}
                disabled={scanning || capturando || preparandoParte}
              >
                {partes.length === 1 ? t('Leer ticket (1 foto)') : t('Leer ticket ({0} fotos)', partes.length)}
              </button>
            </>
          ) : (
          <>
          {/* AF-GALERIA · decisión 91 («Sí, las dos»), D177 y D212: la galería
              (desde D214, en su fila arriba del botón redondo). 🔴 El `accept` sale del DUEÑO del contrato, no
              de una lista acá: Textract procesa jpeg y png. `readOcrRail` lo
              construye según el modo publicado. ⚠️ `accept` es una SUGERENCIA, no
              un gate: la foto igual pasa por `recibirFoto`, que la convierte a
              JPEG. */}
          {/* D214 · «Cámara directa + botón claro»: la galería deja de ser un
              ícono solo y dice qué abre. Va en su propia fila, arriba del botón
              redondo: a 375 px el texto no entra al lado sin taparlo. */}
          <button
            type="button"
            className="camara-galeria"
            data-guia="galeria"
            onClick={() => fileInput.current?.click()}
            disabled={scanning || capturando}
          >
            <Icon name="image" size={20} />
            <span>{t('Elegir de la galería o Drive')}</span>
          </button>
          {/* D212 · el botón redondo abre la cámara nativa en este toque. */}
          <button
            type="button"
            className="camara-disparador"
            data-guia="foto"
            onClick={doScan}
            disabled={scanning || capturando}
            aria-label={t('Sacar foto')}
          />
          </>
          )}
          <input
            ref={fileInput}
            type="file"
            accept={acceptOcr}
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              void recibirFoto(file, 'galeria');
            }}
          />
        </div>
      </div>
    );
  }

  // ─── Paso 2: TICKET Y DIVISIÓN FUSIONADAS (§1.3-bis) ─────
  /**
   * 🔴 **Una sola pantalla, ratificada por Mati el 2026-08-20** — pregunta
   * literal *"¿Querés avanzar con la fusión Ticket + División en una sola
   * pantalla, con 'Pagar el total' como tercera forma de dividir?"*, etiqueta
   * **"Sí, ratificar y armar el lote"**. Supersede la separación en dos
   * pantallas de §1.3/§1.4.
   *
   * **No reescribe ninguna de las dos: las combina.** La pregunta y las tres
   * formas arriba, con el mismo stepper y las mismas reglas de §1.4; el ticket
   * de §1.3 abajo, íntegro, sólo que **plegado por default**.
   *
   * 🔴 **La tensión que la fusión introduce, y cómo se resuelve.** §1.3 exige
   * que la suma de las filas y el total coincidan EN PANTALLA, y plegar el
   * ticket esconde esa verificación. Por eso el pliegue **no es libre cuando
   * hay conflicto**: si el total no cierra, el ticket se expande solo, la
   * observación pasa a `--warning` con la diferencia exacta, y **no se puede
   * volver a plegar** — un error escondido detrás de un pliegue es peor que
   * el pliegue.
   *
   * El tercer modo NO agrega un título de stepper: son DOS títulos para TRES
   * formas, porque "pagar el total" reparte lo mismo que "partes iguales".
   * Toda esa traducción vive en `divisionModo.ts`, en un solo lugar.
   */
  if (step === 'ticket') {
    return (
      <div className={`screen has-appbar af-diseno-flow${ticketVisible ? ' ticket-sheet-open' : ''}`}>
        <AppHeaderFlow
          nombreDePila={primerNombre(session) ?? undefined}
          onBack={back}
          bellBlocked={!!frozen || reconciling || frozenRequiresReconciliation}
        />
        {/* «EL TICKET SUBE» — SPEC_APP.md §1.3-bis, refinamiento 2026-08-21.
            El total viaja a la tarjeta de título porque al pie, debajo del
            stepper, había que scrollear para saber QUÉ se está dividiendo.

            No se duplica: el bloque de abajo DEJA de mostrar el monto y pasa a
            ser la barra «Ver el ticket». §5 bis · F lo exige — *un dato, un
            lugar*: ningún monto se repite en dos bloques de la misma pantalla.

            AF-DISENO-02 reunía ubicación, total y acceso al detalle en una sola
            pieza; D366 la parte en dos (abajo). */}
        {/* D366 · la tarjeta se parte, como el canvas 2c del paquete de Claude
            Design: el título solo, y el total con «Ver el ticket» en otra
            tarjeta debajo. Las dos quedan fijas, fuera del scroll: el total se
            sigue viendo sin bajar (§1.3-bis). */}
        <div className="title-card ticket-title-card">
          <FilaDeTitulo icono="dividir">
            <h1 className="title-card-title">{t('¿Cómo dividen?')}</h1>
          </FilaDeTitulo>
        </div>
        <div ref={cuerpoDivision} className={`ticket-flow-body${divisionDesplazable ? ' ticket-flow-body--desplazable' : ''}`}>
        <div className="card ticket-total-card">
          <div className="ticket-total-fila">
            {/* D360 · P04 · con alguna línea incompleta (un precio vacío) no hay
                total todavía: se dice «—», nunca «$0», un total que nadie midió.
                `total` sigue en 0 para la validación (D5). */}
            <dl className="ticket-total-consumos">
              <dt>{t('Total de los consumos')}</dt>
              <dd className="ticket-title-amount">{ticketCompleto ? formatMXN(total) : '—'}</dd>
            </dl>
            <div
              className={`tk-fold ticket-title-fold${!ticketValid ? ' tk-fold--pending' : ''}${ticketPulse ? ' tk-fold--pulse' : ''}`}
              onAnimationEnd={() => setTicketPulse(false)}
            >
              <button
                ref={ticketTriggerRef}
                data-guia="revisar-ticket"
                className="tk-fold-head"
                onClick={() => setTicketAbierto((o) => !o)}
                aria-expanded={ticketVisible}
                disabled={!!totalMismatch}
              >
                <span className="tk-fold-ico-box" aria-hidden="true">
                  <Icon name="receipt" size={20} className="tk-fold-ico" />
                </span>
                <span className="tk-fold-txt">
                  <span className="tk-fold-lbl">{t('Ver el ticket')}</span>
                </span>
                <Icon
                  name="chevron-down"
                  size={18}
                  className={`tk-fold-chev ${ticketVisible ? 'open' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
          {/* D215 · D218 · «Dejarlo para los pagos»: con IVA agregado o con un
              descuento, lo que se divide es la suma de los platos. Se dice, sin
              ámbar y sin frenar nada. Una sola nota aunque sean las dos cosas.
              D344 · en la mesa que va a ser sin garantía «Mi parte» sí los
              incluye, salvo que el dueño no los pueda aplicar: antes de crearla
              no se sabe, y la nota dice dónde se ve sin afirmar ninguna de las
              dos cosas (respuesta 4 de V). Con garantía, la de siempre. */}
          {desglose.tipo === 'cierra' && notaDelAlta(desglose.aparte) && (
            <p className="ticket-title-iva">
              <Icon name="info" size={15} className="ico-inline" />
              <span>{notaDelAlta(desglose.aparte)}</span>
            </p>
          )}
        </div>
        <div className="scroll flow-scroll ticket-flow-scroll">
          {demasiadosPlatos && !ticketVisible && <div className="form-error" role="alert">{avisoPlatos}</div>}
          {ticketContinuing && (
            <div className="note" role="status" aria-live="polite">
              {t('Continuando…')}
            </div>
          )}
          {restaurantError && (
            <div className="form-error" role="alert">
              {restaurantError}
            </div>
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {avisoApertura()}
          {/* AF-NOMBRE-EN-TICKET · pedido 127 de Mati: sale la tarjeta «Nombre del
              restaurante (opcional)» para que las tres formas y «¿Cuántos son?»
              entren en una vista. El nombre se pone desde la hoja del ticket
              (lápiz junto al nombre). Si al tocar Continuar el nombre tiene un
              error, se dice acá también, con el camino para arreglarlo. */}
          {nombreErrorEnPantalla && errorDelNombre && (
            <div className="form-error nombre-error-pantalla" role="alert">
              <span>{errorDelNombre}</span>
              <button
                type="button"
                className="nombre-error-editar"
                disabled={!!frozen}
                onClick={() => {
                  empezarEdicionNombre();
                  setTicketAbierto(true);
                }}
              >
                {t('Editar en el ticket')}
              </button>
            </div>
          )}
          {/* Las tres formas salen de UNA lista, no de tres bloques copiados:
              con tres copias, agregar un estado visual a una y olvidarse de
              las otras es cuestión de tiempo. */}
          {/* 🔴 P3-02 (Codex): eran `<button>` sin semántica — el elegido sólo
              vivía en la clase `sel`, así que un lector de pantalla no podía
              decir cuál estaba elegido ni que fueran alternativas de una misma
              pregunta. `radiogroup` + `aria-checked` lo dicen. */}
          <div data-guia="reparto" className="division-options" role="radiogroup" aria-label={t('¿Cómo dividen?')}
            onKeyDown={(event) => {
              const opciones = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
              const actual = opciones.indexOf(event.target as HTMLButtonElement);
              if (actual < 0) return;
              let siguiente: number;
              switch (event.key) {
                case 'Home': siguiente = 0; break;
                case 'End': siguiente = opciones.length - 1; break;
                case 'ArrowLeft': case 'ArrowUp': siguiente = (actual + opciones.length - 1) % opciones.length; break;
                case 'ArrowRight': case 'ArrowDown': siguiente = (actual + 1) % opciones.length; break;
                default: return;
              }
              event.preventDefault();
              opciones[siguiente]?.focus();
              opciones[siguiente]?.click();
            }}>
          {/* D366 · cada forma lleva un «?» que la explica, para todos. Es un
              botón HERMANO del radio (nunca adentro); uno abierto a la vez.
              Textos del paquete de Claude Design, salvo «Pagar el total»: ahí
              elegir es opcional, así que dice que todos PUEDEN marcar lo que
              comieron (texto de AF; Mati lo aprueba en la prueba). */}
          {([
            { modo: 'consumo', ico: <Icon name="users" size={22} />, title: t('Cada uno lo suyo'), ayuda: sinGarantia
              ? t('Cada uno marca lo que consumió.')
              : t('Cada uno selecciona sus ítems y paga por lo que consumió.') },
            { modo: 'igual', ico: '÷', title: t('En partes iguales'), ayuda: t('Cada uno selecciona sus ítems, pero la cuenta se divide en partes iguales.') },
            // La referencia dibuja una billetera, pero el MVP prohíbe cualquier
            // affordance wallet: acá mandan P1.5 y el riel card-only ratificado.
            { modo: 'total', ico: <Icon name="card" size={22} className="div-total-icon" />, title: t('Pagar el total'), ayuda: t('Sólo algunas personas van a pagar la cuenta, pero todos pueden marcar lo que comieron.') },
          ] as const).map((op) => {
            const titulo = op.title;
            const sugerida = textoDeSugerencia(sugerencia, op.modo, t);
            return (
            <div key={op.modo} className="div-opcion">
              <button
                className={`div-card ${division === op.modo ? 'sel' : ''}`}
                role="radio"
                tabIndex={division === op.modo ? 0 : -1}
                aria-checked={division === op.modo}
                onClick={() => {
                  setDivision(op.modo);
                  // Un N que deja de ser válido se vuelve a preguntar, NO se
                  // corrige solo: un número que la app ajusta sin avisar es un
                  // número que nadie eligió.
                  setParticipants((n) => participantesTrasCambio(n, op.modo));
                }}
              >
                <div className="div-radio" />
                <div className="div-ico">{op.ico}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="div-title">{titulo}</div>
                  {/* D411 · D413 · sólo la opción sugerida lleva una segunda línea. */}
                  {sugerida && <div className="div-sub">{sugerida}</div>}
                </div>
              </button>
              <AyudaDeOpcion
                id={`${idDeLasAyudas}-${op.modo}`}
                opcion={titulo}
                texto={op.ayuda}
                abierta={ayudaAbierta === op.modo}
                onAbrir={() => setAyudaAbierta(op.modo)}
                onCerrar={() => setAyudaAbierta(null)}
              />
            </div>
            );
          })}
          </div>
          {/* §1.4 sin cambios: nace SIN ELEGIR, Continuar nunca se apaga,
              toast + scroll + pulso si tocan sin elegir. */}
          <div
            ref={stepperRef}
            className={`card card-p division-stepper${participants === null ? ' division-stepper--pending' : ''}${stepperPulse ? ' tip-block--pulse' : ''}`}
            onAnimationEnd={() => setStepperPulse(false)}
          >
            <div className="sectlabel division-stepper-title">
              {preguntaStepper}
            </div>
            {/* El nombre accesible y el rótulo visible comparten la misma
                pregunta; consumo cuenta mesa, igual/total cuentan pagadores. */}
            {/* D377 · «Como el diseño» (Mati): en las tres formas, sólo −, el
                número y +, centrado y sin el monto de al lado: «cuánto paga cada
                uno se ve después, en «Mi parte»». Sale la caja que reservaba el
                ancho del monto (pedidos 127 y 136, D181): era lo que descentraba
                el grupo (P03). Sin número, el «—» y el borde punteado de la
                tarjeta (`division-stepper--pending`). El «+» no se corre bajo el
                dedo al cambiar N porque el número ocupa siempre su ancho mínimo. */}
            <div className="division-stepper-fila">
              <div data-guia="personas" className="stepper" role="group" aria-label={preguntaStepper}>
                <button
                  onClick={() => setParticipants(participants === null ? pisoComensales : Math.max(pisoComensales, participants - 1))}
                  aria-label={t('Un comensal menos')}
                >
                  −
                </button>
                <div className="val" aria-live="polite">
                  {participants ?? '—'}
                </div>
                <button
                  onClick={() => setParticipants(participants === null ? pisoComensales : Math.min(MAX_PERSONAS, participants + 1))}
                  aria-label={t('Un comensal más')}
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
        </div>
        {ticketVisible && (
          <CapaTicket hoja={ticketRef} bloqueada={ticketForcedOpen} cerrar={() => setTicketAbierto(false)}>
            {totalMismatch ? (
              <div className="ticket-sheet-overlay" style={{ background: 'transparent' }} aria-hidden="true" />
            ) : (
              <button
                type="button"
                className="ticket-sheet-overlay" style={{ background: 'transparent' }}
                aria-label={t('Cerrar ticket tocando fuera')}
                onClick={() => setTicketAbierto(false)}
              />
            )}
            <div
              ref={ticketRef}
              className="ticket-sheet"
              data-guia="hoja-ticket"
              // D363 · 3a · la hoja convive con la burbuja de la guía, sólo mientras el ejemplo está ahí.
              data-guia-convive={ejemplo && estadoDelEjemplo.fase === 'ticket' ? '' : undefined}
              role="dialog"
              tabIndex={-1}
              aria-modal="true"
              aria-labelledby="ticket-sheet-title"
            >
              <div className="ticket-sheet-head" data-cabecera-hoja>
                <span id="ticket-sheet-title">{t('Ticket')} · {editItems.length === 1
                  ? t('1 consumo')
                  : t('{0} consumos', editItems.length)}</span>
                {!totalMismatch && (
                  <button
                    ref={ticketCloseRef}
                    type="button"
                    onClick={() => setTicketAbierto(false)}
                    aria-label={t('Cerrar hoja del ticket')}
                  >
                    ×
                  </button>
                )}
              </div>
              <div className="ticket-sheet-scroll">
                <div className="tk-fold-body">
                {demasiadosPlatos && <div className="form-error" role="alert">{avisoPlatos}</div>}
                <div className="tk-fold-restaurant">
                  {/* AF-NOMBRE-EN-TICKET · el lápiz aparece con la MISMA condición
                      que tenía la tarjeta: comercio sin identificar (ni QR ni
                      OCR) y sin una apertura congelada. */}
                  {editandoNombre && restaurantLabelEligible && !frozen ? (
                    <form
                      className="tk-nombre-edit"
                      onSubmit={(event) => {
                        event.preventDefault();
                        guardarNombre();
                      }}
                    >
                      <input
                        ref={campoNombreRef}
                        type="text"
                        className="tk-nombre-input"
                        aria-label={t('Nombre del restaurante (opcional)')}
                        value={borradorNombre}
                        maxLength={400}
                        autoFocus
                        placeholder={t('Restaurante sin identificar')}
                        aria-invalid={errorBorrador ? true : undefined}
                        aria-describedby={errorBorrador || nombreRechazado ? 'tk-nombre-error' : undefined}
                        onChange={(event) => setBorradorNombre(event.target.value)}
                        onKeyDown={(event) => {
                          // Esc cancela la edición; no cierra la hoja.
                          if (event.key === 'Escape') {
                            event.preventDefault();
                            event.stopPropagation();
                            setEditandoNombre(false);
                          }
                        }}
                      />
                      {(errorBorrador ?? (nombreRechazado ? errorNombreRechazado : null)) && (
                        <span id="tk-nombre-error" className="form-error tk-nombre-error">
                          {errorBorrador ?? errorNombreRechazado}
                        </span>
                      )}
                      <div className="tk-nombre-acciones">
                        <button type="button" className="btn btn-ghost" onClick={() => setEditandoNombre(false)}>
                          {t('Cancelar')}
                        </button>
                        <button type="submit" className="btn btn-navy" disabled={!validacionBorrador.ok}>
                          {t('Guardar')}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="tk-fold-name-row">
                      <div className="tk-fold-name">{normalizedRestaurantLabel || restaurant?.name || t('Restaurante')}</div>
                      {restaurantLabelEligible && !frozen && (
                        <button
                          type="button"
                          className="tk-nombre-lapiz"
                          aria-label={t('Editar el nombre del restaurante')}
                          onClick={empezarEdicionNombre}
                        >
                          <Icon name="pencil" size={18} />
                        </button>
                      )}
                    </div>
                  )}
                  {!editandoNombre && errorDelNombre && (
                    <div className="form-error tk-nombre-error">{errorDelNombre}</div>
                  )}
                  {restaurant?.address && (
                    <div className="tk-fold-addr">
                      <Icon name="pin" size={14} className="ico-inline" /> {restaurant.address}
                    </div>
                  )}
                </div>
                {/* D622 · AF-2 · mejora 4 · la diferencia pasó a la franja del pie (`FranjaDelCuadre`), que se sigue
                    viendo al editar. Acá queda la ayuda de la hoja, sólo cuando no hay diferencia.
                    AF-3 (m4 de E06): y sólo cuando la franja no está; con «Cuadra con el ticket» los dos avisos decían
                    lo mismo. Sin total impreso (no se afirma «cuadra») la ayuda sigue. */}
                {!editingItems && !totalMismatch && !franjaDelCuadreVisible && (
                  <div className="title-card-note">
                    <Icon name="info" size={16} />
                    <span>{t('Checa que el total coincida con el total del ticket')}</span>
                  </div>
                )}
                {/* D484 · D486 · `pages_overlap_uncertain`: con varias fotos, el dueño no pudo saber con el TOTAL cuántos
                    renglones se repetían entre ellas. La persona corrige acá. */}
                {solapeIncierto && (
                  <div className="title-card-note warn tk-partes-aviso" role="note">
                    <Icon name="warning" size={16} />
                    <span>{t('Las fotos se superponían: revisa que ningún plato quede repetido.')}</span>
                  </div>
                )}
              <div className="tk-list">
                {editItems.map((it, idx) => {
                  // D360-5b · D370 · el nombre como se muestra en la fila y en sus
                  // nombres accesibles. El campo que se edita, «En el ticket
                  // decía…» y lo que se manda al crear la mesa siguen tal cual.
                  const nombre = nombreDePlato(it.name.trim());
                  const etiqueta = nombre || t('consumo {0}', idx + 1);
                  const unitario = precioDeLinea(it.priceStr);
                  const confidenceWarning = it.lowConfidence ? (
                    <span
                      className="tk-confidence-warning"
                      aria-hidden="true"
                    >
                      ?
                    </span>
                  ) : null;
                  // D509 · la fila que explica que la suma no cierre: marcada, con el motivo.
                  const duda = dudas.get(idx);
                  const dudaWarning = duda ? (
                    <span className="tk-confidence-warning tk-duda" aria-hidden="true">
                      !
                    </span>
                  ) : null;
                  const motivo = duda ? textoDeDuda(duda) : it.lowConfidence ? t('No se leyó bien: revísalo con el ticket.') : null;
                  const renglonMotivo = motivo && <span className="tk-motivo" data-duda={duda}>{motivo}</span>;
                  const marcada = it.lowConfidence || duda !== undefined;
                  if (editingItems && expandedItem === idx) {
                    return (
                      <div
                        className={`tk-edit ${marcada ? 'tk-edit-warning' : ''}`}
                        key={idx}
                        ref={expandedRowRef}
                      >
                        {confidenceWarning}
                        {dudaWarning}
                        {renglonMotivo}
                        <label className="tk-edit-field">
                          <span className="tk-edit-lbl">{t('Consumo')}</span>
                          <input
                            className="tk-edit-input"
                            value={it.name}
                            placeholder={t('Nombre del consumo')}
                            onChange={(e) => updateItem(idx, { name: e.target.value })}
                          />
                        </label>
                        {/* AF-NOMBRES-CORREGIDOS · D240 punto 15 · volver a lo que decía el
                            ticket: sólo dentro de la edición y sólo si es distinto de lo que
                            hay en el campo (sin ruido en la lista). El recibo firma el
                            corregido: volver al original con otras letras cuenta como edición
                            para el dueño, igual que tipear. */}
                        {it.originalName !== undefined && it.originalName !== it.name.trim() && (
                          <div className="tk-original">
                            <span className="tk-original-txt">{t('En el ticket decía «{0}».', it.originalName)}</span>
                            <button
                              type="button"
                              className="tk-original-usar"
                              onClick={() => {
                                updateItem(idx, { name: it.originalName });
                                // El botón se desmonta; Consumo sigue en esta misma fila.
                                expandedRowRef.current?.querySelector<HTMLInputElement>('input.tk-edit-input:not(.amt)')?.focus();
                              }}
                            >
                              {t('Usar ese nombre')}
                            </button>
                          </div>
                        )}
                        <label className="tk-edit-field">
                          <span className="tk-edit-lbl">{t('Precio por unidad')}</span>
                          <input
                            className="tk-edit-input amt"
                            inputMode="decimal"
                            value={it.priceStr}
                            placeholder="0"
                            onChange={(e) =>
                              // Conservar separadores: el lector canónico distingue decimales de miles.
                              updateItem(idx, { priceStr: textoDeMonto(e.target.value, it.priceStr) })
                            }
                          />
                        </label>
                        <div className="tk-edit-row">
                          <div className="stepper" role="group" aria-label={t('Cantidad de {0}', etiqueta)}>
                            <button
                              onClick={() => updateItem(idx, { quantity: Math.max(1, it.quantity - 1) })}
                              aria-label={t('Una unidad menos de {0}', etiqueta)}
                            >
                              −
                            </button>
                            <div className="val" aria-live="polite">
                              {it.quantity}
                            </div>
                            <button
                              onClick={() => updateItem(idx, { quantity: it.quantity + 1 })}
                              aria-label={t('Una unidad más de {0}', etiqueta)}
                            >
                              +
                            </button>
                          </div>
                          <button className="tk-del" onClick={() => removeItem(idx)}>
                            <Icon name="trash" size={18} /> {t('Eliminar')}
                          </button>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className={`tk-row ${marcada ? 'tk-row-warning' : ''}`} key={idx} data-duda={duda}>
                      <span className="tk-qty">{it.quantity}</span>
                      {confidenceWarning}
                      {dudaWarning}
                      <span className={`tk-name ${nombre ? '' : 'tk-sin-nombre'}`}>
                        <span>{nombre || t('Sin nombre')}</span>
                        {renglonMotivo}
                        {it.quantity > 1 && unitario !== null && (
                          <small className="tk-precio-unitario">{it.quantity} × {formatMXN(unitario)}</small>
                        )}
                      </span>
                      <span className="tk-price">
                        {lineTotals[idx] === null ? '—' : formatMXN(lineTotals[idx] as number)}
                      </span>
                      {editingItems && (
                        <button
                          className="tk-pencil"
                          onClick={() => { setTicketAbierto(true); setExpandedItem(idx); }}
                          aria-label={t('Modificar {0}', etiqueta)}
                        >
                          <Icon name="pencil" size={20} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {/* D209 · D218 · D224 · el subtotal, el IVA, el cargo por servicio y el descuento impresos, arriba
                  del total y en el orden de la cuenta, sólo cuando el dueño los
                  publica y cierran con los ítems de ahora. Sin ellos, la hoja
                  queda como antes. */}
              {desglose.tipo === 'cierra' && (
                <dl className="tk-desglose">
                  {desglose.filas.map((fila) => (
                    <div key={fila.clave} className={fila.clave === 'total' ? 'tk-desglose-total' : undefined}>
                      <dt>
                        {fila.clave === 'subtotal' ? t('Subtotal')
                          : fila.clave === 'iva' ? t('IVA')
                            // D224 · el cargo por servicio, en su línea, sin signo como el IVA.
                            : fila.clave === 'servicio' ? t('Cargo por servicio')
                              : fila.clave === 'descuento' ? t('Descuento')
                                : t('Total del ticket')}
                      </dt>
                      <dd>{fila.clave === 'descuento' ? montoDeDescuento(fila.cents) : formatMXN(fila.cents)}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {/* D363 · D367 · en el ejemplo el ticket no se edita: sin «Modificar ítems». */}
              {!ejemplo && (
              <div className="tk-foot">
                <button
                  className="tk-edit-link"
                  onClick={() => {
                    // También fija la hoja si se entró por el cuadre forzado (D790).
                    setTicketAbierto(true);
                    setEditingItems((on) => !on);
                    setExpandedItem(null);
                  }}
                >
                  <Icon name={editingItems ? 'check' : 'pencil'} size={18} />
                  {editingItems ? t('Listo') : t('Modificar ítems')}
                </button>
                {editingItems && (
                  <button className="tk-edit-link tk-add-item" onClick={() => { setTicketAbierto(true); addItem(); }}>
                    <Icon name="plus" size={18} /> {t('Agregar consumo')}
                  </button>
                )}
                </div>
              )}
              </div>
            </div>
            {/* D622 · AF-2 · mejora 4 · fija al pie de la hoja, fuera del scroll. En el ejemplo de la guía no va
                (D367: la guía no afirma nada del ticket). */}
            {(franjaDelCuadreVisible || editingItems) && !ejemplo && (
              <div ref={cuadreSlotRef} className="ticket-cuadre-slot">
                {cuadre ? <FranjaDelCuadre estado={cuadre} t={t} /> : (
                  <div className="cuadre-ticket">
                    <Icon name="info" size={18} />
                    <span>{t('Checa que el total coincida con el total del ticket')}</span>
                  </div>
                )}
              </div>
            )}
            {totalMismatch && !ejemplo && (
              <div className="ticket-recovery" hidden={editingItems}>
                <p>{t('Para continuar, corrige los consumos o saca otra foto.')}</p>
                <button className="tk-edit-link" onClick={() => {
                  setTicketAbierto(false);
                  retroceder(true);
                }}>
                  <Icon name="camera" size={18} /> {t('Sacar otra foto')}
                </button>
                <button className="tk-edit-link" aria-disabled={editingItems} onClick={() => {
                  if (editingItems) return;
                  setTicketAbierto(true);
                  setEditingItems(true);
                  setExpandedItem(null);
                }}>
                  <Icon name="pencil" size={18} /> {t('Corregir a mano')}
                </button>
              </div>
            )}
          </div>
          </CapaTicket>
        )}
        <AppBottomBar
          active={null}
          center={{
            label: ticketContinuing ? t('Continuando…') : t('Continuar'),
            icon: 'arrow-right',
            onClick: () => {
              // El CTA nunca se apaga por el stepper: frena explicando (§1.4).
              if (participants === null) {
                toast(t('Elige cuántos son'));
                stepperRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
                setStepperPulse(true);
                return;
              }
              /**
               * 🔴 EL TICKET INCOMPLETO YA NO APAGA EL CÍRCULO (§5 bis · E,
               * adjudicado 2026-08-21): faltar consumos frena, igual que el
               * stepper.
               *
               * 🔴 D231 · Mati eligió «Quitarlo del todo»: «No se muestra nunca.
               * Si falta un dato, «Continuar» no avanza y no dice por qué.» Sale
               * el toast con el motivo, además de la fila sobre la barra; queda
               * abrir el ticket y el pulso, sin texto. (Descartó «Sólo al tocar
               * Continuar», que es lo que hacía el toast.)
               *
               * ⚠️ SE ABRE EL ACORDEÓN, y no es un extra: el ticket nace
               * PLEGADO, y abierto se ven las marcas de los campos incompletos.
               */
              if (demasiadosPlatos || !ticketValid || totalMismatch) {
                setTicketAbierto(true);
                setTicketPulse(true);
                return;
              }
              if (!ticketContinueInFlightRef.current.tryEnter()) return;
              setTicketContinuing(true);
              setError(null);
              if (!restaurantIdRef.current) setRestaurantError(null);
              // C3 · sin garantía no hay tarjeta que elegir ni paso que
              // mostrar: se crea la mesa y se va al link. Pedirle a alguien que
              // "garantice" en un modo donde el dueño rechaza la garantía sería
              // un callejón con cartel.
              void continueFromTicket();
            },
            disabled: ticketContinuing || demasiadosPlatos || totalMismatch !== null,
            busy: ticketContinuing,
          }}
        />
      </div>
    );
  }


  // ─── Paso 4: GARANTÍA (A-1, pantalla nueva) ──────────────
  if (step === 'garantia') {
    return (
      <div className="screen has-appbar af-diseno-flow">
        {/* 🔴 FIDELIDAD VISUAL (2026-08-20, `diseno/referencias/
            FIDELIDAD_VISUAL_APP_2026-08-20.md` @ f4fefc0 · defecto 1). Acá
            había un `TopBar` blanco de una fila, que dejaba a Garantía como la
            única pantalla del flujo con otra cabecera. Va la navy de dos filas
            de §1.3, igual que Ticket/División y Mis ítems.
            **`Paso 3 de 4` y no 4 de 5:** la fusión de §1.3-bis dejó el flujo
            en cuatro pasos, y este número tiene que seguirla. */}
        <AppHeaderFlow
          nombreDePila={primerNombre(session) ?? undefined}
          onBack={back}
          bellBlocked={busy || !!frozen || frozenRequiresReconciliation}
        />
        <div className="title-card gar-title">
          <FilaDeTitulo icono="escudo">
            <h1 className="title-card-title">{t('Garantiza la mesa')}</h1>
            <div className="title-card-sub">
              {t('Se retiene {0} hasta que todos paguen', formatMXN(total))}
            </div>
          </FilaDeTitulo>
        </div>
        <div className="scroll flow-scroll gar-flow-scroll">
          {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
          {avisoApertura()}
          {method === 'card' && !cardRailAvailable && <CardRailUnavailable />}
          {/* G-38 · sólo mostramos incertidumbre cuando el owner no publicó
              una guardada vigente. Si publicó su UUID y sigue activa, el radio
              exacto se restaura y queda sellado durante el reenvío. */}
          {frozenRequiresReconciliation && !fuenteGarantiaRestaurada && (
            <div className="note" role="status">
              <b>{t('No podemos mostrarte con qué tarjeta se garantizó esta mesa.')}</b>{' '}
              {decision?.veredicto === 'a_medias'
                ? t('La mesa ya existe y su garantía sigue respaldada por la tarjeta original: la que elijas aquí acompaña el reenvío, no la reemplaza.')
                : t('Elige con cuál reenviar.')}
            </div>
          )}
          <div
            ref={cardChoicesRef}
            role="radiogroup"
            aria-label={t('Tarjeta para garantizar')}
            className={`gar-cards-group${cardChoicePulse ? ' tip-block--pulse' : ''}`}
            onAnimationEnd={() => setCardChoicePulse(false)}
          >
          {/* Sin opción "Tarjeta" padre (redundante — feedback de Mati): las
              tarjetas guardadas SON las opciones. Elegir una = garantizar con
              esa (D4, sin Elements; 3DS igual). */}
          {cards.map((c) => (
              <button
                key={c.id}
                className={`method-card gar-method-card ${method === 'card' && cardChoice === c.id ? 'sel' : ''}`}
                onClick={() => {
                  setMethod('card');
                  setCardChoice(c.id);
                }}
                // ORDEN 1-B · con el reenvío autorizado la selección VUELVE a
                // estar viva: si el diagnóstico dijo `not_found`, la fuente que
                // se mande es la que va a respaldar la garantía, y tiene que
                // elegirla la persona.
                disabled={!cardRailAvailable || (!!frozen && !replayHabilitado) || fuenteGarantiaRestaurada}
                role="radio"
                aria-checked={method === 'card' && cardChoice === c.id}
              >
                <div className="radio gar-radio" aria-hidden="true" />
                <div className="gar-brand-chip"><CardBrandChip brand={c.brand} /></div>
                <div className="gar-card-copy">
                  <div className="gar-card-name">
                    {c.bank_name ?? c.brand} ···· {c.last_four}
                  </div>
                  <div className="gar-card-meta">
                    {c.is_default && <span className="gar-card-principal">{t('Principal')}</span>}
                    <span>{t('Vence')} {String(c.exp_month).padStart(2, '0')}/{String(c.exp_year % 100).padStart(2, '0')}</span>
                  </div>
                </div>
              </button>
            ))}
          {(
            <button
              className={`method-card gar-other-card ${method === 'card' && cardChoice === 'new' ? 'sel' : ''}`}
              onClick={() => {
                setMethod('card');
                setCardChoice('new');
              }}
              disabled={!cardRailAvailable || (!!frozen && !replayHabilitado) || fuenteGarantiaRestaurada}
              role="radio"
              aria-checked={method === 'card' && cardChoice === 'new'}
            >
              <div className="gar-other-icon" aria-hidden="true">
                <Icon name="plus" size={22} />
              </div>
              <div className="gar-other-copy">
                <div className="gar-other-title">
                  {t('Agregar nueva tarjeta')}
                </div>
                <div className="caption">{t('Puede pedir confirmación del banco')}</div>
              </div>
            </button>
          )}
          {/* Tarjeta nueva: Elements en real; en mock no se pide número. */}
          {method === 'card' && (cards.length === 0 || cardChoice === 'new') && (
            <div style={{ margin: '4px 0 12px' }}>
              {cardRailAvailable ? (
                IS_MOCK ? (
                <div className="caption">{t('La ingresas al confirmar (segura, vía Stripe).')}</div>
                ) : (
                <>
                  <CardField
                    onReady={setCardEl}
                    onChange={handleCardChange}
                    continuation={!!frozen}
                  />
                  {cardState.error && (
                    <div className="caption" style={{ color: 'var(--red)' }} role="alert">
                      {cardState.error}
                    </div>
                  )}
                  <div className="caption">
                    {t('Los datos van directo a Stripe: PayMe nunca ve el número completo.')}
                  </div>
                </>
                )
              ) : null}
              <label className="caption" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <input
                  type="checkbox"
                  checked={saveCard}
                  disabled={!cardRailAvailable}
                  onChange={(e) => setSaveCard(e.target.checked)}
                />
                {t('Guardar esta tarjeta para la próxima')}
              </label>
            </div>
          )}
          {walletRailEnabled && <button
            className={`method-card ${method === 'wallet' ? 'sel' : ''}`}
            onClick={() => setMethod('wallet')}
            disabled={!!frozen}
            role="radio"
            aria-checked={method === 'wallet'}
          >
            <div className="method-icon" style={{ background: 'var(--teal-l)' }} aria-hidden="true">
              <Icon name="wallet" size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--fs-legacy-base)' }}>Saldo PayMe</div>
              <div className="caption">
                Congela {formatMXN(total)} de tu saldo hasta que la mesa cierre
              </div>
            </div>
            <div className="radio" aria-hidden="true" />
          </button>}
          </div>
          {/* 🔴 Defecto 3 · EL PÁRRAFO VA ACÁ, AL PIE — no arriba. Decisión
              explícita del paquete de diseño, citada literal en
              `FIDELIDAD_VISUAL_APP_2026-08-20.md`: *«la pantalla pide una
              decisión y el párrafo se le adelantaba. Con las tarjetas arriba,
              lo primero que hay que elegir queda primero, después del monto.
              Al pie queda la mecánica, no la tranquilidad.»*

              Connect (v2.24): la retención puede vivir en la cuenta del
              restaurante o en la de PayMe según el restaurante. El texto no
              nombra al dueño de la retención: es verdadero en los dos rieles. */}
        </div>
        <div className="gar-note-fixed">
          {t('La retención no es un cobro: si todos pagan lo suyo, se libera sola al cerrar la mesa.')}
        </div>
        <AppBottomBar
          active={null}
          center={{
            label: busy
              ? t('Autorizando…')
              : frozenRequiresReconciliation && !replayHabilitado
                ? t('Pendiente de confirmar')
                : frozen
                  ? t('Reintentar esta apertura')
                  : t('Garantizar'),
            icon: 'arrow-right',
            onClick: createMesa,
            disabled:
              busy ||
              !priorAttemptChecked ||
              priorAttemptCheckFailed ||
              (frozenRequiresReconciliation && !replayHabilitado) ||
              (!frozen && method === 'card' && !cardRailAvailable) ||
              (!frozen &&
                !IS_MOCK &&
                method === 'card' &&
                (cards.length === 0 || cardChoice === 'new') &&
                !cardState.complete),
          }}
        />
      </div>
    );
  }

  // ─── Paso 4b: 3DS (requires_action) ──────────────────────
  if (step === 'threeds') {
    return (
      <div className="screen has-appbar af-diseno-flow">
        {/* 🔴 FIDELIDAD VISUAL (2026-08-20 @ 8183295, completada por
            AF-DISENO-02). Los cambios 3 y 6 quedan habilitados sólo en su
            composición visual; la máquina 3DS y sus gates no se alteran.

            Antes este paso no tenía ninguna salida: la mesa quedaba sin
            garantizar y el usuario atrapado en la pantalla. El `backLabel`
            vuelve a la garantía. **Sin contador de paso**, como Compartir:
            3DS no es un paso más del armado, es una interrupción del banco
            dentro de la garantía. */}
        <AppHeaderFlow
          nombreDePila={primerNombre(session) ?? undefined}
          onBack={() => setStep('garantia')}
          bellBlocked
        />
        {/* Defecto 2: el título y el subtítulo estaban sueltos en el cuerpo;
            van en la tarjeta de título, como todo el flujo (blanca desde D285). */}
        <div className="title-card tds-title">
          <FilaDeTitulo icono="banco">
            <h1 className="title-card-title">{t('Tu banco pide confirmar')}</h1>
            <div className="title-card-sub">
              {t('La retención de')} {formatMXN(total)} {t('necesita que la confirmes con tu banco.')}
            </div>
          </FilaDeTitulo>
        </div>
        <div className="scroll flow-scroll tds-flow-scroll">
          {/* AF-DISENO-02 · la maqueta final manda que esta tarjeta explique
              la transición antes de abrir el banco. `aria-busy` diferencia
              el instante en que la confirmación ya está en curso, sin usar la
              composición visual como fuente de verdad monetaria. */}
          <div
            className="tds-espera"
            role={busy ? 'status' : undefined}
            aria-live={busy ? 'polite' : 'off'}
            aria-busy={busy}
          >
            <div className="spinner" aria-hidden="true" />
            <div className="tds-espera-tit">{t('Esperando a tu banco')}</div>
            <div className="tds-espera-sub">
              {t('No cierres la app: la confirmación se abre en un momento.')}
            </div>
          </div>
          {/* 🔴 Defecto 4 · QUÉ TARJETA SE ESTÁ AUTORIZANDO. Sólo se muestra
              cuando de verdad se sabe: con tarjeta tipeada, Stripe Elements no
              publica marca ni últimos cuatro antes de confirmar, y **una fila
              inventada acá diría con qué se está reteniendo plata**. Cuando no
              se sabe, no se dice nada — el hueco honesto. */}
          {(() => {
            const elegida = cards.find((c) => c.id === cardChoice);
            if (!elegida) return null;
            return (
              <div className="tds-card" role="group" aria-label={t('Tarjeta que se autoriza')}>
                <div className="gar-brand-chip"><CardBrandChip brand={elegida.brand} /></div>
                <span className="tds-card-txt">
                  <span className="tds-card-name">{elegida.bank_name ?? elegida.brand} ···· {elegida.last_four}</span>
                  <span className="tds-card-sub">{t('La tarjeta que elegiste para garantizar')}</span>
                </span>
              </div>
            );
          })()}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {/* Defecto 5: se retiró el aviso «En la versión final, aquí se abre
              la verificación de tu banco.» — decisión explícita del paquete.
              Se sacó EL TEXTO; no había lógica detrás de él. */}
          {/* 🔴 ⑥ · «Cancelar y elegir otra garantía» baja a LINK y el CTA sube
              a la barra. Eran dos botones del mismo peso para acciones de peso
              muy distinto: una confirma una retención, la otra vuelve atrás.
              Con `busy` no se cancela: hay una autorización en vuelo. */}
          <button
            type="button"
            className="linkbtn tds-cancelar"
            onClick={() => setStep('garantia')}
            disabled={busy}
          >
            {t('Cancelar y elegir otra garantía')}
          </button>
        </div>
        {/* 🔴 LA BARRA DE CINCO EN 3DS · destrabada por el acta «A+B»
            (`[PAYME]_ACTA_2026-08-19_3DS_ABANDONADO_RETOMAR_Y_BARRER.md`).

            **Esto estuvo FRENADO por mí y el motivo era real:** la barra agrega
            cuatro salidas de navegación a la pantalla donde se autoriza una
            retención, y *«qué pasa si la persona sale con un 3DS en curso»*
            era un hueco **explícitamente sin decidir**. Mati lo decidió: salir
            queda **seguro y con retome** — y el retome ya es alcanzable desde
            Inicio (orden A). Sin esa segunda mitad, esta barra seguiría siendo
            una salida a ninguna parte.

            **Lo que NO cambia, y es lo único que importa acá:** `confirm3ds` y
            su `disabled` son los mismos. Cambia dónde vive el botón. */}
        <AppBottomBar
          active={null}
          center={{
            label: busy ? t('Confirmando…') : t('Confirmar'),
            icon: 'check',
            onClick: confirm3ds,
            disabled: busy,
          }}
        />
      </div>
    );
  }

  // ─── Paso 5: compartir ───────────────────────────────────
  /**
   * SPEC_APP.md §1.7, aplicado. Es el momento de triunfo del organizador — la
   * mesa quedó garantizada — y hasta hoy era una `TopBar` genérica con el link
   * suelto en un recuadro punteado.
   *
   *  - Cabecera de flujo de dos filas —**sin contador de paso**, ver abajo— y
   *    tarjeta de título `--teal-l`: *"Compartir la mesa"* + restaurante y
   *    código. Con eso se cae la nota que repetía lo mismo
   *    en un párrafo — y que además todavía nombraba el saldo como método de
   *    garantía.
   *  - **El código es el protagonista**: mono, grande, y tocarlo copia.
   *  - **"WhatsApp"**, no "Compartir link" genérico: es el canal real. Fondo
   *    `#075E54`, el teal oscuro histórico de la marca y **no** el
   *    verde moderno `#25D366` que tenía — blanco sobre ese verde da 1.98:1;
   *    sobre este teal da 7.67:1.
   *  - CTA: barra completa sin posición activa. El centro continúa a Mis ítems
   *    y la salida segura a Inicio permanece en la cabecera.
   *
   * **El QR queda AFUERA**, resuelto en el spec el 2026-08-04: no hay generador
   * de QR en el repo y Stripe.js es la única dependencia pre-autorizada. No se
   * deja deshabilitado ni con copy de "próximamente" —mismo tratamiento que
   * Cuentas Asociadas— y un QR decorativo que no decodifique sería peor que no
   * tenerlo. Cuando exista la orden de dependencia, el toggle vuelve tal cual.
   * → **Volvió con D622 · AF-3 (0.272.0)**, sin dependencia: D630 eligió el
   *   generador propio (`src/qr/`) y D631 que abra el link directo. Va entre el
   *   código y los botones, sólo con el link listo y nunca en la mesa de ejemplo.
   *
   * **La pestaña "Ya se sumaron" también queda afuera (G-30)**, así que el
   * componente de pestañas en burbuja no aplica: una sola sección no es un
   * selector. Invitar va como panel único, sin chrome de tab.
   *
   * **"Volver" NO puede llevar a División, aunque sea el paso anterior.** Acá
   * la mesa YA existe y la garantía YA está autorizada: volver a dividir
   * cambiaría el contenido, o sea la clave, o sea una segunda mesa con un
   * segundo hold por el total — que es exactamente lo que B-06 evita. Lleva a la
   * mesa, que además es donde el organizador tiene que ir a elegir lo suyo.
   *
   * **Y por eso ya no se llama "Volver" (Diseño, 2026-08-04).** El destino era
   * correcto y el nombre no: *un control que dice "Volver" y no retrocede es
   * una etiqueta que miente*.
   *
   * **Se retira "Paso 5 de 5"** por lo mismo: ir a la mesa no es un paso hacia
   * atrás del asistente sino una salida lateral a la mesa en vivo; contar pasos
   * al lado de un control que no navega el asistente ya no significa nada.
   *
   * ─── 🔴 2026-08-13 · el organizador ya no queda expulsado a Inicio ─────────
   *
   * **Los dos destinos se INTERCAMBIARON. Decisión de Mati**, con su motivo:
   * el que escanea crea la mesa, comparte el link y *«el último paso, en vez de
   * ser seleccionar lo que consumió, lo manda al Home para que luego busque la
   * mesa»*. El ciclo tiene que cerrar donde el organizador elige lo suyo.
   *
   * **Nada hubo que recablear: los dos destinos ya existían y funcionaban.**
   * `navigate('mesa', code)` **ya era** Mis ítems (§1.5) —`#/mesa/:code` monta
   * `MesaScreen`— y `navigate('home')` ya era Inicio. **Lo que estaba mal era
   * la JERARQUÍA**: el camino que cierra el ciclo vivía en la flecha y el que
   * expulsa ocupaba el control principal.
   *
   * 🔴 **Y el renombre de 2026-08-04 arregló el NOMBRE sin mover la POSICIÓN.**
   * El comentario de acá arriba celebraba que ya *"lo nombra"* — y era cierto,
   * pero lo nombraba en el control chico mientras el grande seguía expulsando.
   * **Quedó bien nombrado y escondido igual.** Se deja escrito porque es la
   * clase de corrección que se siente completa y no lo está.
   *
   * ⚠️ **La salida a Inicio se conserva —Mati la quiso— pero deja de ser la
   * destacada:** baja al encabezado, cuyo botón conserva el nombre accesible «Ir a Inicio». Por eso **el subtítulo nombra lo que sigue**: es el
   * único lugar donde quien MIRA la pantalla lee que todavía le falta elegir lo
   * suyo. El círculo no puede decirlo sin romper §1.7, que Mati ratificó.
   *
   * 🔴 **Y sigue vigente el límite de arriba: la flecha NO puede retroceder a
   * División.** Al liberarla de "Ver mesa" lo natural es hacerla "volver", y
   * eso abriría una segunda mesa con un segundo hold por el total (B-06).
   * Por eso lleva a Inicio, que es una salida lateral, y no al paso anterior.
   */
  // D363 · la mesa de ejemplo no se crea: Compartir muestra su código, PA-1224.
  const codigoDeCompartir = ejemplo ? CODIGO_EJEMPLO : created?.mesa.code ?? null;
  if (step === 'share' && codigoDeCompartir !== null) {
    const code = codigoDeCompartir;
    const displayedRestaurantName = normalizedRestaurantLabel ?? restaurant?.name;
    // D344 · lo guardado: lo que confirmó el PUT si terminó acá, o lo que publica el dueño.
    const propinaGuardada = estadoPropina.fase === 'guardada'
      ? estadoPropina.setting
      : (parteAlCompartir?.tipSetting ?? null);
    // D367 · en el ejemplo no hay propina: sin `created` no hay `clavePropina` ni `parteAlCompartir`.
    const ofrecePropina = !!clavePropina
      && parteAlCompartir !== null
      && parteAlCompartir.tipSetting !== undefined
      && !(estadoPropina.fase === 'rechazada' && rechazoOcultaElSelector(estadoPropina.codigo));
    const elegirPropina = (setting: TipSetting | null): void => {
      if (!clavePropina) return;
      if (estadoPropina.fase !== 'agotada' && estadoPropina.fase !== 'rechazada'
          && mismaPropina(setting, propinaGuardada)) return;
      void guardarPropinaDeLaMesa(
        clavePropina, setting, dependenciasDePropina(() => sesionDePropinaRef.current?.principal_id ?? null),
      );
    };
    const copiarLink = () => {
      if (!link) return;
      void writeClipboardText(link).then((copied) =>
        toast(copied ? t('Link de invitación copiado ✓') : t('No se pudo copiar: tu navegador no habilitó el portapapeles')),
      );
    };
    return (
      <div className="screen has-appbar af-diseno-flow">
        <AppHeaderFlow
          nombreDePila={primerNombre(session) ?? undefined}
          onBack={() => navigate('home')}
          backLabel={t('Ir a Inicio')}
          backIcon="home"
        />
        <div className="title-card share-title">
          <FilaDeTitulo icono="compartir">
            <h1 className="title-card-title">{t('Compartir la mesa')}</h1>
            <div className="title-card-sub">
              {displayedRestaurantName ? `${displayedRestaurantName} · ` : ''}{t('Mesa {0}', code)}
            </div>
          </FilaDeTitulo>
        </div>
        <div className="scroll flow-scroll share-flow-scroll">
          {ofrecePropina && (
            <PropinaDeLaMesa
              ayuda={t('Voluntaria; se reparte según lo que consumió cada quien.')}
              guardada={propinaGuardada}
              totales={parteAlCompartir?.shareTotals}
              estado={estadoPropina}
              onElegir={elegirPropina}
              onReintentar={() => { if (estadoPropina.fase === 'agotada') elegirPropina(estadoPropina.deseado); }}
            />
          )}
          <div className="share-card" data-guia="compartir">
            {/* La maqueta final separa la credencial de las acciones visuales,
                pero el refinamiento es aditivo: tocar el código y el botón
                «Copiar link» copian la misma credencial completa con `?t=`. */}
            <button
              type="button"
              className="share-code"
              onClick={copiarLink}
              disabled={!link}
              aria-label={t('Copiar el link de invitación de la mesa {0}', code)}
            >
              <span className="share-code-label">{t('Código de la mesa')}</span>
              <span className="share-code-txt">{code}</span>
            </button>
            {/* D622 · AF-3 · el QR del MISMO link que «Copiar link» y WhatsApp (D631). Sin link (generando o con
                error) no hay QR, y la guía no lo dibuja: no comparte ni copia (D367). */}
            {!ejemplo && link && <CodigoQr texto={link} codigo={code} t={t} />}
            {/* 🔴 A1 · el BOTÓN reemplaza al link impreso (Diseño, ratificado
                2026-08-16, etiqueta «Confirmo sacarlo»). Antes el link viajaba
                también como texto en pantalla; ahora el código táctil y «Copiar
                link» son dos superficies para la misma copia completa, mientras
                el texto visible del código sigue siendo la credencial para dictar.
                ⚠️ El riesgo va aceptado a sabiendas y está en el acta: si el
                portapapeles falla, NO queda de dónde copiar a mano. Por eso el
                código táctil y el botón se apagan sin link en vez de fingir que
                copiaron. */}
            {/* La corrección visual del 2026-08-24 fija «Copiar link» primero y
                WhatsApp segundo. El orden del DOM conserva ese mismo orden de
                foco por teclado; ambas superficies transportan el link completo. */}
            {/* D429 · el ejemplo muestra las mismas acciones, que sólo explican. */}
            {ejemplo ? <AccionesDeCompartirEjemplo t={t} /> : (
            <div className="share-actions">
              <button
                type="button"
                className="btn btn-ghost share-copy"
                onClick={copiarLink}
                disabled={!link}
              >
                <Icon name="copy" size={18} className="ico-inline" /> {t('Copiar link')}
              </button>
              <a
                className={`btn share-wa ${link ? '' : 'off'}`}
                href={link ? `https://wa.me/?text=${encodeURIComponent(t('Súmate a la mesa {0} en PayMe: {1}', code, link))}` : undefined}
                target="_blank"
                rel="noreferrer"
                aria-disabled={link ? undefined : true}
              >
                <Icon name="message" size={18} className="ico-inline" /> {t('WhatsApp')}
              </a>
              {typeof navigator.share === 'function' && <button type="button" className="btn btn-ghost share-native" disabled={!link}
                onClick={async () => {
                  if (!link) return;
                  const resultado = await compartirTexto(t('Súmate a la mesa {0} en PayMe: {1}', code, link));
                  if (resultado === 'copiado') toast(t('Link de invitación copiado ✓'));
                  else if (resultado === 'sin_portapapeles') toast(t('No se pudo copiar: tu navegador no habilitó el portapapeles'));
                }}>
                <Icon name="share" size={18} /> {t('Compartir…')}
              </button>}
            </div>
            )}
          </div>
          {/* 🔴 A1 · ACÁ SE IMPRIMÍA EL LINK Y SU AVISO, y se retiraron.
              El comentario viejo defendía lo contrario —«esconderla detrás del
              portapapeles deja a quien no pudo copiar sin nada»— y ese argumento
              NO se refutó: Mati lo eligió igual, con las tres razones del 04/08 a
              la vista. La pregunta se lo dijo textual y respondió «Confirmo
              sacarlo». Queda escrito porque el próximo que lea sólo el diseño no
              va a saber que se está pagando un precio conocido.
              ⚠️ Lo que se retira es el link EN TEXTO, no el estado: «generando» y
              el error siguen, porque un fallo silencioso sería otra cosa. */}
          {/* En el ejemplo `makeLink` no corre: el link nunca pasa por «loading». */}
          {linkState === 'loading' && (
            <p className="share-link" aria-busy="true">
              {t('Generando el link…')}
            </p>
          )}
          {!ejemplo && linkState !== 'ready' && linkState !== 'loading' && (
            <div className="state-error" role="alert">
              <div className="state-error-row">
                <Icon name="x-circle" size={22} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="state-error-title">{t('No pudimos generar el link')}</div>
                  <p className="state-error-body">
                    {linkError ?? t('La mesa sigue abierta.')}
                  </p>
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void makeLink(code)}>
                {t('Reintentar el mismo link')}
              </button>
            </div>
          )}
          {ejemplo ? <AmigosDeEjemplo t={t} /> : <InviteFriends code={code} />}
        </div>
        {/* Barra completa sin posición activa. Hasta el 2026-08-13 el círculo NO
            llevaba flecha, y el motivo estaba escrito: "no significa avanzar un
            paso, cierra el flujo". **Eso dejó de ser cierto cuando el destino
            pasó a ser Mis ítems**: ahí el organizador sí avanza, a lo único que
            le falta hacer.

            🔴 **Flecha, elegida por Mati mirando la pantalla.** El glifo de
            plato era correcto como sustantivo —adónde vas— y mudo como verbo:
            no decía que hubiera algo por hacer. La flecha se apoya en lo que el
            propio asistente ya enseñó cuatro veces, porque es el MISMO círculo
            que en los pasos 1 a 4 dice "Continuar". **Es lo más parecido a una
            etiqueta que este control puede tener sin romper §1.7**, que lo dejó
            sin texto visible a propósito.

            El nombre accesible es "Continuar": la flecha resuelve a quien
            MIRA, y el `aria-label` a quien no. */}
        <AppBottomBar
          active={null}
          center={{ label: t('Continuar'), icon: 'arrow-right', onClick: () => navigate('mesa', code) }}
        />
      </div>
    );
  }

  return null;
}
