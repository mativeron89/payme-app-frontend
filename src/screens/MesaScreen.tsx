import { FotoDeMesaAbierta } from './FotoDeMesaAbierta';
import { CLOSURE_CHANGED, closureDeadlineValid, decodeSelectionClosureRejection, freezeSelectionRequest, isSelectionClosureRejection, selectionClosureConfirmation } from '../api/selectionClosure';
import type { AccionesDelReparto } from '../components/HojaDividirPlato';
import { nombreDePlato } from '../utils/nombreDePlato';
import type { SelectionClosureChallenge } from '../api/types';
import { Component, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { olvidarLoDeMesas, useEsperaVisible } from '../api/ultimoVisto';
import { useIdioma } from '../i18n/idioma';
import { api, IS_MOCK, newIdempotencyKey } from '../api';
import { leerMiembros } from '../api/miembros';
import { FotosDeParticipantes } from '../api/fotosDeParticipantes';
import { resultadoDeCerrar } from '../api/cerrarMesa';
import { useWalletRail } from '../api/walletRail';
import { corteDePagosView } from '../api/releaseGates';
import { useNativeWallets } from '../api/nativeWallets';
import type { MonetaryIntentHandle, UnconfirmedAttempt } from '../api/idempotency';
import {
  acquireMonetaryIntent,
  clearUnconfirmed,
  completeMonetaryIntent,
  markUnconfirmed,
  prepareMonetaryRequest,
  crossActorIntentExists,
  readUnconfirmed,
  reconcileMonetaryIntent,
  recallPaymentMethod,
  rememberPaymentMethod,
  scopeForActor,
  shouldRotateOnError,
  useMoneyActor,
} from '../api/idempotency';
import type { StripeCardElement } from '@stripe/stripe-js';
import { extractApiError } from '../api/errors';
import { HttpNetworkError } from '../api/http';
import { esInvitacionNoAceptada } from '../api/invitacionNoAceptada';
import { canUseCardRail, useMoneyRail } from '../api/moneyRail';
import { isDefinitiveMutationError, isServiceUnavailable } from '../api/mutationRetry';
import { mesaClosureView, mesaPaymentOutcome } from '../api/paymentStatus';
import { payableEqualSlotAmounts, type PayMesaExpectation } from '../api/moneyGuards';
import { confirmCardPayment, createCardPaymentMethod } from '../api/stripe';
import {
  CARD_RAIL_UNAVAILABLE_COPY,
  CardField,
  CardRailUnavailable,
  type CardFieldState,
} from '../components/CardField';
import { AppHeaderBack, AppHeaderFlow } from '../components/AppHeader';
import { metadatosDelBody } from './comprobanteDelBody';
import { filaPropina } from './propinaRecibo';
import { AppBottomBar } from '../components/AppBottomBar';
import { Icon } from '../components/Icon';
import type {
  LockFractionRequest,
  InformativeSelectionResponse,
  ReplaceInformativeSelectionRequest,
  MesaDetail,
  PayMesaRequest,
  PayMesaResponse,
  PaymentMethod,
  PaymentType,
} from '../api/types';
import { denominatorBps, originalParticipants, topePorcion } from '../api/mesaPresentation';
import {
  REPARTO_INACTIVO, claveDeAsignaciones, estadoTrasFallaDeLectura, repartoAplica, repartoAplicaSinLectura, type EstadoDelReparto,
} from './repartoView';
import { useAuth } from '../auth/AuthContext';
import { memoriaParaIdentidad } from '../components/InviteFriends';
import { fullName, primerNombre } from '../utils/identity';
import { CardBrandChip, TopBar, useToast } from '../components/ui';
import {
  atribucionInicial,
  payGate,
  paymentLanded,
  requiresReconciliation,
} from './freezeMachine';
import { MesaDetailView, type QuienesSeSumaron, type SolicitudesDeUnirse } from './MesaDetailView';
import { CalificarMesa, mesaCalificable } from '../agente/CalificarMesa';
import { bpsLabel, bpsValido, confirmedConsumptionProgress, itemsAmountFor, limiteInformativo } from './mesaItemsView';
import { porcionesDisponibles } from './queConsumisteView';
import { goBack, navigate } from '../router';
import { formatMXN } from '../utils/format';
import { tipFromBps } from '../utils/money';
import { GUARDAR_TARJETA_DEFAULT } from './saveCardView';
import { frenoPorMetodo, metodoSinElegir, SIN_TARJETA_ELEGIDA } from './tarjetaElegida';
import {
  NO_TIP_CHOSEN,
  TIP_OPTIONS,
  type TipChoice,
  propinaDesmedida,
  sanearMontoPropio,
  tipCentsFor,
  tipIsChosen,
  tipPayloadFor,
  tipScopeToken,
} from './tipSelectorView';
import { createInFlightMutex } from '../utils/inFlight';
import { RequestEpoch } from '../utils/requestEpoch';
import { type AvisoDeIngresoAMesa } from './avisoDeIngresoAMesa';
import { writeClipboardText } from '../utils/clipboard';
import {
  readInformativeSelectionCapability,
  informativeSelectionEditingBlocked,
  replaceInformativeSelectionRequest,
  sameInformativeSelection,
  selectionMap,
  showClosedInformativeSelection,
  type InformativeSelectionState,
} from './informativeSelectionView';
import { consumoConfirmado, lecturaCompatible, mismoBorrador, rechazoDefinitivoSeleccion, type PreparacionListo } from './mesaRecovery';
import { FilaDeTitulo } from '../components/TarjetaDeTitulo';
import { leerParteDelDetalle, type TipSetting } from '../api/miParte';
import { miParteDelDueno } from './miParteView';
import { guardarPropinaDeLaMesa } from '../api/propinaDeLaMesa';
import { ejemploLocal, useEjemplo } from '../ayuda/ejemplo/estadoEjemplo';
import { esCodigoDeEjemplo } from '../ayuda/ejemplo/fixtureEjemplo';
import { linkDelQrVigente, msHastaQueVenza } from './linkDelQr';
import { PropinaDeLaMesa, dependenciasDePropina, useEstadoDePropina } from '../components/PropinaDeLaMesa';
import { PagadoPorLosComensales } from '../components/PagadoPorLosComensales';
import {
  mensajeDeRechazo,
  mismaPropina,
  puedeFijarPropina,
  rechazoOcultaElSelector,
  rechazoReleeLaMesa,
} from './propinaDeLaMesaView';

/**
 * Pantalla de mesa (T2/T3/T4): detalle + mis ítems con lock, pago con
 * propina al mesero, procesando → comprobante, y cierre con semántica A-2
 * ("tu garantía cubrió $X"). Sirve para organizador, participante e
 * INVITADO por link (#/mesa/:code?t=token, sin login).
 */

type View = 'detail' | 'pay' | 'confirm';
type SolicitudCierre = {
  readonly challenge: SelectionClosureChallenge;
  readonly preparada: PreparacionListo;
  readonly identidad: string;
  readonly operacion: { modo: 'consumo'; request: { items: LockFractionRequest[] } }
    | { modo: 'igual'; request: ReplaceInformativeSelectionRequest };
};
type IntentoSeleccion = {
  readonly selected: ReadonlyMap<string, number>;
  readonly revision: number;
  readonly alGuardar?: () => void;
} & ({ readonly modo: 'consumo' } | {
  readonly modo: 'igual'; readonly request: ReplaceInformativeSelectionRequest;
});

/**
 * F-1 · cada cuánto se relee una mesa abierta mientras se mira. 10 s es lo que
 * propuso el diagnóstico del dueño (AB-DIAG-MESA §5): lo bastante seguido para
 * no duplicar platos, sin martillar el servicio. Al volver a la app se relee ya.
 */
export const INTERVALO_REFRESCO_MS = 10_000;

/**
 * 🔴 **C3 · el discriminador del cierre SIN COBROS, y por qué NO es
 * `guarantee_mode`.**
 *
 * El dueño publica los dos campos, y el que parece resolver la pregunta es el
 * equivocado. Su derivación exige TRES condiciones —`guarantee_mode:false`, su
 * marca interna `sin_garantia` y `status:'expired'`— y **la del medio no se
 * publica** (`contract-mirror/routes/mesas.js:193-216`). Su propio comentario
 * dice por qué existe: *una mesa legacy sin garantía en `expired` venció por el
 * camino monetario de siempre*.
 *
 * Entonces **hay mesas con `guarantee_mode:false` que SÍ cobraron**. Decidir con
 * ese booleano les taparía la fila de la garantía a todas: el mismo error de
 * afirmar de más, en espejo. El único dato que acredita el cierre sin cobros es
 * `closure_reason`, y su conjunto es CERRADO —`CHANGELOG_v2.85.0.md` del dueño—:
 * cualquier otro valor, o su ausencia, es cierre monetario.
 *
 * ⚠️ Y tampoco se deduce de `paid_amount_cents === 0`: eso taparía también una
 * mesa con garantía real donde nadie pagó, que es un caso distinto y verdadero.
 */
// AF-34 · `closed_by_organizer` (dueño v2.114.0) entra al conjunto: el cierre del
// organizador tampoco cobra nada. Sin él, esta pantalla afirmaría «Tu garantía
// cubrió $X» sobre una mesa que nunca tuvo garantía.
const CIERRES_SIN_COBROS: readonly string[] = ['all_items_selected', 'time', 'closed_by_organizer'];

export function cerroSinCobros(mesa: Pick<MesaDetail, 'closure_reason'>): boolean {
  return typeof mesa.closure_reason === 'string'
    && CIERRES_SIN_COBROS.includes(mesa.closure_reason);
}

/**
 * AF-34 · por qué cerró una mesa sin cobros, en una línea. Se rotulan los tres
 * motivos del mismo modo; cualquier otro valor no dibuja nada.
 */
/**
 * F-2 (decisión 80) · ¿la respuesta de la acción propia dice que la mesa se
 * cerró porque se eligió todo? Consumo: `mesa_status` de `items/lock`; «igual»:
 * `mesa.status` del PUT informativo. Sólo el par exacto del dueño lo acredita.
 */
export function cerroPorSeleccion(r: { readonly mesa_status?: unknown; readonly closure_reason?: unknown }): boolean {
  return r.mesa_status === 'expired' && r.closure_reason === 'all_items_selected';
}

export function motivoDelCierre(
  closureReason: string | null | undefined,
  esOrganizador: boolean,
  t: (s: string) => string,
): string | null {
  if (closureReason === 'time') return t('Venció el tiempo de la mesa.');
  if (closureReason === 'all_items_selected') return t('Se eligieron todos los consumos.');
  if (closureReason === 'closed_by_organizer') {
    return esOrganizador ? t('La cerraste tú.') : t('La cerró quien la organizó.');
  }
  return null;
}

/**
 * §1.5 bis · fallback: el selector de propina no se pudo MOSTRAR.
 *
 * No es el caso de "no eligió" —ése frena y se resuelve en un toque— sino el
 * que protege el acta: **un control roto no puede impedir un pago.** El cobro
 * continúa con propina 0 (ver `tipPayloadFor`), la nota es informativa y no
 * alarma, y el bloque de mesero no aparece por el gate de `tipCents > 0` que
 * ya existía.
 *
 * Es una clase porque los error boundaries no tienen equivalente en hooks.
 */
class TipSelectorBoundary extends Component<
  { onFail: () => void; fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // La pantalla necesita SABERLO: con el selector caído el obligatorio no se
    // dispara, porque no habría dónde elegir.
    this.props.onFail();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * El selector de propina — `SPEC_APP.md` §1.5 bis.
 *
 * 🔴 **Es un componente propio porque si no el boundary de arriba no sirve
 * para nada.** Medido: con este JSX inline en `MesaScreen`, un error acá
 * explota mientras la PANTALLA arma sus hijos, o sea fuera del subárbol que el
 * boundary observa — y se lleva la pantalla de pago entera, fallback o no.
 * Como hijo, el error queda adentro y el cobro puede continuar con propina 0,
 * que es lo que manda el acta.
 *
 * No tiene estado: la propina la sigue teniendo `MesaScreen`, que es la dueña
 * del pago. Esto sólo dibuja y avisa qué se tocó.
 */
function TipSelector({
  sectionRef,
  tip,
  onChoose,
  customTipStr,
  onCustomChange,
  baseCents,
  selectedTipCents,
  disabled,
  pending,
  pulse,
  onPulseEnd,
}: {
  sectionRef: React.RefObject<HTMLDivElement>;
  tip: TipChoice;
  onChoose: (tip: TipChoice) => void;
  customTipStr: string;
  onCustomChange: (value: string) => void;
  baseCents: number;
  selectedTipCents: number;
  disabled: boolean;
  pending: boolean;
  pulse: boolean;
  onPulseEnd: () => void;
}) {
  const { t } = useIdioma();
  return (
    /* 🔴 La distinción "no elegí" vs "elegí 0 %" vive en el MARCO, no en la
       píldora. Si viviera en la píldora, el 0 % necesitaría un estado visual
       propio y quedaría de segunda clase — justo lo que el acta prohíbe. */
    <div
      ref={sectionRef}
      className={`tip-block${pulse ? ' tip-block--pulse' : ''}`}
      onAnimationEnd={onPulseEnd}
    >
      <div className="sectlabel tip-block-title" id="lbl-propina">
        {t('Propina')}
      </div>
      <div className="caption" style={{ margin: '0 2px 8px' }}>
        {t('Base')} {formatMXN(baseCents)}
        {!pending && <> · {t('propina')} {formatMXN(selectedTipCents)}</>}
      </div>
      {pending && pulse && <p className="tip-ayuda" role="status">{t('Elige una opción para continuar')}</p>}
      <div className="tip-row tip-choices" role="radiogroup" aria-labelledby="lbl-propina">
        {TIP_OPTIONS.map((pct) => {
          const elegida = tip.mode === 'pct' && tip.pct === pct;
          return (
            <button
              key={pct}
              className={`tip-pill ${elegida ? 'sel' : ''}`}
              onClick={() => onChoose({ mode: 'pct', pct })}
              disabled={disabled}
              role="radio"
              aria-checked={elegida}
            >
              {pct}%
            </button>
          );
        })}
        <button
          className={`tip-pill tip-pill--otro ${tip.mode === 'custom' ? 'sel' : ''}`}
          onClick={() => onChoose({ mode: 'custom' })}
          disabled={disabled}
          role="radio"
          aria-checked={tip.mode === 'custom'}
        >
          {t('Otro')}
        </button>
      </div>
      {tip.mode === 'custom' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '10px 2px 0' }}>
          <span style={{ fontWeight: 700 }}>$</span>
          <input
            className="input"
            style={{ flex: 1, padding: '10px 12px' }}
            inputMode="decimal"
            placeholder="0.00"
            value={customTipStr}
            onChange={(e) => onCustomChange(sanearMontoPropio(e.target.value, customTipStr))}
            disabled={disabled}
            aria-label={t('Monto de propina a mano')}
          />
        </div>
      )}
    </div>
  );
}

interface PayResult {
  itemsAmount: number;
  tip: number;
  gross: number;
  methodLabel: string;
  /**
   * Pivote a Stripe Connect (2026-07-24): con TARJETA (incl. Apple/Google
   * Pay) el comercio es el RESTAURANTE, no PayMe. Con saldo no aplica: ese
   * riel sigue siendo de PayMe.
   */
  chargedByRestaurant: boolean;
  /** G-10: descriptor del resumen de tarjeta. Ausente hasta que el contrato lo exponga. */
  statementDescriptor: string | null;
  /**
   * Fidelidad tanda 4 · lo que hace falta para el rótulo de la propina, y se
   * captura al pagar porque `tip`/`staffId` se resetean al cerrar el intento.
   * `null` = monto libre (sin porcentaje) o sin destinatario elegido; los dos
   * son estados legítimos y **no se rellenan** (`propinaRecibo.ts`).
   */
  tipPct: number | null;
  tipToName: string | null;
}

/**
 * Binding contractual de la respuesta. Los montos de preview no intervienen:
 * consumo se acredita con el recibo de ítems; igualdad, con un monto de slot
 * que efectivamente pertenece a la mesa.
 */
function payExpectationFor(mesa: MesaDetail, body: PayMesaRequest): PayMesaExpectation {
  const expectedTip = body.tip_cents ?? tipFromBps(
    mesa.total_cents,
    mesa.expected_participants || 1,
    body.tip_bps ?? 0,
  );
  if (mesa.division_mode === 'consumo') {
    return {
      divisionMode: 'consumo',
      tipCents: expectedTip,
    };
  }
  return {
    divisionMode: 'igual',
    possibleItemsAmountCents: payableEqualSlotAmounts(mesa.division_slots),
    tipCents: expectedTip,
  };
}

export function MesaScreen({ code, guestToken, avisoDeIngreso }: { code: string; guestToken?: string; avisoDeIngreso?: AvisoDeIngresoAMesa }) {
  const { t } = useIdioma();
  // D237 · acá pasan las acciones sobre una mesa (crear, elegir, pagar,
  // cerrar, aceptar a alguien): al salir, lo guardado de las mesas para Inicio y
  // Mesas ya no se puede dar por cierto y se borra. La próxima visita pide.
  useEffect(() => () => olvidarLoDeMesas(), []);
  const moneyRail = useMoneyRail();
  /**
   * F2 · el corte lo declara el dueño. Antes era una constante de módulo leída
   * una vez; ahora sale del MISMO riel que ya gobierna la superficie de tarjeta,
   * así que no hay dos autoridades ni una constante que alguien pueda leer en su
   * lugar. Fail-closed: mientras el riel no sea autoritativo con pagos vivos, la
   * vista `pay` no se abre.
   */
  const CORTE = corteDePagosView(moneyRail);
  const corteDeclarado = moneyRail.status === 'authoritative' && !moneyRail.puedeCargarTarjeta;
  const nativeWallets = useNativeWallets();
  // OLA 5D · método de pago con saldo y copy asociada: los declara el BACKEND.
  const { walletRailEnabled } = useWalletRail();
  const { session } = useAuth();
  const { actor, error: actorError } = useMoneyActor(guestToken);
  const toast = useToast();
  // Sólo el recibo de ESTE montaje: una respuesta vieja no consume un ingreso
  // posterior, aunque vuelva a tener el mismo código. El Shell valida contexto.
  const reciboDeIngreso = useRef(avisoDeIngreso?.capturar(code) ?? null);
  const avisoVivo = useRef(true);
  useEffect(() => {
    avisoVivo.current = true;
    return () => { avisoVivo.current = false; };
  }, []);
  const resolverAviso = useRef<(nombre?: string | null) => void>(() => undefined);
  resolverAviso.current = (nombre) => {
    if (!avisoVivo.current || !avisoDeIngreso?.consumir(reciboDeIngreso.current)) return;
    toast(nombre?.trim() ? t('Te sumaste a {0}', nombre) : t('Te sumaste a la mesa'), { ingresoAMesa: true });
  };
  /**
   * ⚠️ OBSOLETO PERO NO BORRADO · `guestToken` no puede llegar nunca.
   *
   * El comentario anterior decía que App decidía acá la vista de invitado "sin
   * sesión siempre; con sesión solo en la demo". **Las dos mitades están
   * vencidas**: el modo demo se eliminó el 2026-08-03, y desde el cierre del
   * pago sin cuenta (backend v2.32.0) App monta esta pantalla en UN solo lugar
   * y **sin el prop**. `isGuest` es `false` siempre.
   *
   * Todo lo que cuelga de `isGuest` queda inalcanzable e INTACTO, igual que las
   * ramas `req.isGuest` que el emisor dejó en pie: mezclar borrado de código con
   * un cambio de autorización sobre rutas de dinero es cómo se cuelan errores.
   * Un test impide que alguien vuelva a montar esta pantalla con un token.
   */
  const isGuest = !!guestToken;
  const previewingAsGuest = isGuest && !!session;
  /**
   * D363 · D367 · P2 · la mesa de ejemplo del tutorial (2e). UN solo booleano,
   * el que baja a `MesaDetailView` (censo P36: sólo booleanos). La mesa la
   * contesta de memoria la fachada envuelta; acá se saltean lo que pediría al
   * servidor por su cuenta (solicitudes, tarjetas) y la propina. En pantalla
   * queda «Tu mesa» del titular sin engranaje, sin solicitudes y sin «Cerrar mesa».
   */
  const ejemplo = useEjemplo().activo && !isGuest && esCodigoDeEjemplo(code);
  useEffect(() => { if (ejemplo) ejemploLocal.irA('mesa'); }, [ejemplo]);
  /**
   * D344 · el `PUT /tip` de esta mesa, con clave cuenta + código: lo pudo
   * empezar «Compartir la mesa» antes de llegar acá. Mientras se guarda no se
   * eligen platos (contrato, `escritura.cliente`) y el refresco no pisa la
   * propina que está en camino.
   */
  const cuentaDePropina = session?.principal_id ?? null;
  const clavePropina = useMemo(
    () => (cuentaDePropina && !isGuest ? { cuenta: cuentaDePropina, code } : null),
    [cuentaDePropina, isGuest, code],
  );
  const estadoPropina = useEstadoDePropina(clavePropina);
  const propinaGuardando = estadoPropina.fase === 'guardando';
  const [mesa, setMesa] = useState<MesaDetail | null>(null);
  const [errorDeCarga, setErrorDeCarga] = useState<'sin-conexion' | 'no-encontrada' | 'error-generico' | null>(null);
  /**
   * D1055 · D.4 · «Cargando mesa…» es una línea neutra y sólo si la mesa tarda más de 300 ms (D237): un parpadeo de
   * 100 ms no informa nada. Va acá, antes de cualquier `return`, para que el orden de los hooks no cambie.
   */
  const esperaDeLaMesa = useEsperaVisible(mesa === null && errorDeCarga === null);
  const [view, setView] = useState<View>('detail');
  // v2.18 (fracciones): selección = ítem → fracción elegida en bps.
  const [selected, setSelected] = useState<Map<string, number>>(new Map());
  /** V04 · sólo el lock nuevo necesita denominador; pagos conservan su schema. */
  const [selectedDenominators, setSelectedDenominators] = useState<Map<string, number>>(new Map());
  const [informativeState, setInformativeState] = useState<InformativeSelectionState>('idle');
  /**
   * P1 (`AF-LISTO-CONFIRMACION-FRACCIONES-HEADER-CLAUDE-20260922`) · lo
   * guardado coincide con lo que se ve. Un toast de 2,4 s sobre una pantalla
   * que no cambia se leía como «no pasa nada» (diagnóstico del 22/09 en
   * producción: cuatro PUT 200 en diez segundos). Nace `true` cuando el GET
   * propio trae una selección guardada o cuando un PUT confirma; vuelve a
   * `false` con la primera edición local. Sólo tiene sentido en igualdad con
   * el riel apagado: la vista lo ignora fuera de ese caso.
   */
  const [informativeSaved, setInformativeSaved] = useState(false);
  const [avisoGuardado, setAvisoGuardado] = useState<{ importeCents: number | null } | null>(null);
  /**
   * Decisión 79 · la selección informativa YA GUARDADA (no el borrador de
   * `selected`). El restante que publica el dueño la incluye, así que hace falta
   * para saber cuánto más puede declarar esta cuenta sin pasar del entero.
   */
  const [informativasGuardadas, setInformativasGuardadas] = useState<ReadonlyMap<string, number>>(new Map());
  /**
   * F-2 (decisión 80) · la acción PROPIA acaba de cerrar la mesa (se eligió
   * todo). Antes se volvía mudo al Inicio; ahora se dice «La mesa se cerró».
   */
  const [cierrePropio, setCierrePropio] = useState(false);
  /** AF-25 · n80 · el ítem que se está soltando; `null` sin pedido en vuelo. */
  const [soltando, setSoltando] = useState<string | null>(null);
  const soltandoRef = useRef(false);
  /**
   * AF-25 · un backend anterior a v2.100.0 no tiene la ruta: contesta 404 SIN
   * `item_id` (el `item_not_found` del dueño sí lo trae). El dueño no publica una
   * capability de «soltar», así que no se puede saber antes; después del primer
   * 404 de ruta, «Soltar» deja de ofrecerse en esta mesa en vez de fallar en
   * cada toque con un «intenta de nuevo» que no es cierto.
   */
  const [soltarNoDisponible, setSoltarNoDisponible] = useState(false);
  // D268 · S-05 · el dueño dijo que la invitación a esta mesa sigue pendiente.
  const [invitacionPendiente, setInvitacionPendiente] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const cerrandoRef = useRef(false);
  const [cerrarRetirado, setCerrarRetirado] = useState(false);
  const [lockTokens, setLockTokens] = useState<string[]>([]);
  /**
   * §1.5 bis · 🔴 LA PROPINA NACE SIN ELEGIR.
   *
   * Acá había `useState(15)` con modo `'pct'`: quien no tocaba el selector
   * pagaba 15 % de su parte y el payload salía con `tip_bps: 1500` como si lo
   * hubiera elegido. **El sistema elegía por la persona, y con su plata.**
   *
   * `TipChoice` ya no puede representar eso: el porcentaje vive adentro de la
   * variante elegida (ver `tipSelectorView.ts`). D7 sigue igual — `'pct'` manda
   * `tip_bps` y lo computa el server; `'custom'` manda `tip_cents`.
   */
  const [tip, setTip] = useState<TipChoice>(NO_TIP_CHOSEN);
  const [customTipStr, setCustomTipStr] = useState('');
  /** El selector no se pudo mostrar: el cobro CONTINÚA con propina 0. */
  const [tipSelectorFailed, setTipSelectorFailed] = useState(false);
  /** El pulso de una sola vez del borde cuando se toca "Pagar" sin elegir. */
  const [tipPulse, setTipPulse] = useState(false);
  const tipSectionRef = useRef<HTMLDivElement | null>(null);
  const [metodoPulse, setMetodoPulse] = useState(false);
  const metodoSectionRef = useRef<HTMLButtonElement | null>(null);
  /**
   * §1.5 bis (2026-08-06) · reconfirmación de propina desmedida (> 3× la
   * base). `tipConfirmedRef` = "esta propina ya fue reconfirmada": expira en
   * cuanto la propina CAMBIA — una confirmación no puede cubrir un monto
   * distinto del que se mostró en el diálogo.
   */
  const [showTipConfirm, setShowTipConfirm] = useState(false);
  const tipConfirmedRef = useRef(false);
  useEffect(() => {
    tipConfirmedRef.current = false;
    setShowTipConfirm(false);
  }, [tip, customTipStr]);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [payType, setPayType] = useState<PaymentType>('card');
  // Feedback Mati: las tarjetas van en un desglosable, no sueltas en la lista.
  const [cardsOpen, setCardsOpen] = useState(false);
  // T-F1: invitador in-app desplegable en la mesa (el paso compartir es one-shot).
  const [inviteOpen, setInviteOpen] = useState(false);
  /**
   * D379 · la memoria de las invitaciones in-app de ESTA mesa (claves por
   * destinatario, lo reservado y los «Invitado ✓»). El panel vive en la hoja
   * del engranaje y se desmonta al cerrarla: la memoria queda acá, así reabrir y
   * reintentar reutiliza la misma `Idempotency-Key`. Es una por mesa e
   * identidad: cambia con la mesa, el token de invitado o la cuenta.
   *
   * Es estado y no `useMemo`: React puede descartar un valor memoizado y
   * recalcularlo, y perder la memoria es perder la key de un reintento. Cuando
   * cambia la tupla (mesa, token, cuenta) se reemplaza durante el render, el
   * patrón de «estado derivado de las props».
   */
  const [invitaciones, setInvitaciones] = useState(() =>
    memoriaParaIdentidad(null, code, guestToken ?? null, session?.principal_id ?? null));
  const invitacionesVigentes = memoriaParaIdentidad(invitaciones, code, guestToken ?? null, session?.principal_id ?? null);
  if (invitacionesVigentes !== invitaciones) setInvitaciones(invitacionesVigentes);
  const memoriaDeInvitaciones = invitacionesVigentes.memoria;
  const shareAttemptsRef = useRef<Map<string, string>>(new Map());
  const shareLinksRef = useRef<Map<string, string>>(new Map());
  const shareInFlightRef = useRef(createInFlightMutex());
  /**
   * D622 · AF-3 · el link del QR de la hoja del engranaje, atado a su mesa. Se pide al abrir la hoja: el dueño
   * reutiliza la invitación por link pendiente de la mesa, así que es el mismo link que copia «Copiar link» (D631).
   * AF-4 · m2 de E06: con su vencimiento (`expires_at`). Vencido no se muestra, y la próxima apertura lo pide otra
   * vez; «Copiar link» lo reemplaza por el que copia, así el QR y lo copiado son siempre el mismo link.
   */
  const [linkDelQr, setLinkDelQr] = useState<{
    readonly code: string; readonly link: string; readonly expiresAt: string;
  } | null>(null);
  const qrAttemptsRef = useRef<Map<string, string>>(new Map());
  const qrInFlightRef = useRef(createInFlightMutex());
  // D4: tarjetas guardadas. `cardChoice` = pm_… elegido o 'new' (otra
  // tarjeta); `saveCard` = checkbox "guardar" — nace DESMARCADO (Mati,
  // 2026-08-06; el porqué vive en `saveCardView.ts`). El invitado sin cuenta
  // no tenía guardadas: siempre tarjeta nueva sin checkbox.
  // (Rama inalcanzable desde v2.32.0 — ver el docblock de `isGuest`.)
  const [cards, setCards] = useState<PaymentMethod[]>([]);
  /**
   * §1.5 bis · **nace SIN ELEGIR, no en `'new'`.** `'new'` es una elección
   * real —«voy a tipear otra»— y nacía marcada sin que nadie la tocara: la
   * lista desplegada mostraba «Usar otra tarjeta» con su `aria-checked` desde
   * el arranque. Es la misma familia de afirmación sin elección que la
   * ORDEN 1-B corrigió en Garantía, un nivel más adentro.
   */
  const [cardChoice, setCardChoice] = useState<string>(SIN_TARJETA_ELEGIDA);
  const [saveCard, setSaveCard] = useState(GUARDAR_TARJETA_DEFAULT);
  const [cardEl, setCardEl] = useState<StripeCardElement | null>(null);
  const [cardState, setCardState] = useState<CardFieldState>({
    complete: false,
    error: null,
    empty: true,
  });
  // Espejo en ref: la carga async de tarjetas no debe pisar la selección si
  // el usuario ya está tipeando una nueva (ver useEffect de abajo).
  const cardStateRef = useRef(cardState);
  const handleCardChange = useCallback((s: CardFieldState) => {
    cardStateRef.current = s;
    setCardState(s);
  }, []);
  /**
   * B-06: una vez que el usuario apretó "Pagar", ninguna respuesta de red
   * puede cambiarle el método de pago por su cuenta. Cambiarlo mueve el scope
   * de la clave, y si el pago quedó en el aire, el reintento cobraría de nuevo.
   */
  const payStartedRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const payInFlightRef = useRef(createInFlightMutex());
  const [error, setError] = useState<string | null>(null);
  /** El replay trajo un pago ya reembolsado: volver a pagar se decide a mano. */
  const [refundedNotice, setRefundedNotice] = useState(false);
  const [result, setResult] = useState<PayResult | null>(null);
  const [, forceTick] = useState(0);
  // Toda lectura de esta instancia captura el epoch. Cambiar token/código
  // invalida antes de renderizar la identidad siguiente y un resolve tardío
  // de A no puede escribir mesa, error, tarjetas ni errorDeCarga de B.
  const identityEpochRef = useRef(new RequestEpoch());
  const mesaReadEpochRef = useRef(new RequestEpoch());
  const seleccionRef = useRef(selected);
  const denominadoresRef = useRef(selectedDenominators);
  seleccionRef.current = selected;
  denominadoresRef.current = selectedDenominators;
  const revisionBorradorRef = useRef(0);
  const borradorEditadoRef = useRef(false);
  const intentoSeleccionRef = useRef<IntentoSeleccion | null>(null);
  const solicitudCierreRef = useRef<SolicitudCierre | null>(null);
  const [solicitudCierre, setSolicitudCierre] = useState<SolicitudCierre | null>(null);
  function descartarSolicitudCierre(): void {
    solicitudCierreRef.current = null;
    setSolicitudCierre(null);
  }
  const [seleccionIncierta, setSeleccionIncierta] = useState(false);
  const tarjetaRecuperacion = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (seleccionIncierta) tarjetaRecuperacion.current?.scrollIntoView({ block: 'start' });
  }, [seleccionIncierta]);
  const [leyendoListo, setLeyendoListo] = useState(false);
  const listoEnVueloRef = useRef(false);
  const identidadActual = JSON.stringify([code, guestToken ?? null, session?.principal_id ?? null]);
  const identidadActualRef = useRef(identidadActual);
  identidadActualRef.current = identidadActual;
  const mesaActualRef = useRef(mesa);
  mesaActualRef.current = mesa;

  function editarBorrador(): void {
    descartarSolicitudCierre();
    revisionBorradorRef.current += 1;
    borradorEditadoRef.current = true;
  }

  // Un token guest nuevo para el mismo código es otra identidad: ningún
  // estado visual o lock de A puede sobrevivir para B.
  useEffect(() => {
    identityEpochRef.current.next();
    mesaReadEpochRef.current.next();
    revisionBorradorRef.current += 1;
    borradorEditadoRef.current = false;
    descartarSolicitudCierre();
    intentoSeleccionRef.current = null;
    setAvisoGuardado(null);
    setSeleccionIncierta(false); setLeyendoListo(false); listoEnVueloRef.current = false;
    setMesa(null); setErrorDeCarga(null); setSelected(new Map()); setSelectedDenominators(new Map()); setInformativeState('idle'); setInformativeSaved(false); setLockTokens([]);
    setInformativasGuardadas(new Map()); setCierrePropio(false);
    // La mesa nueva también nace sin elegir: acá estaba el segundo `15`.
    setTip(NO_TIP_CHOSEN); setCustomTipStr(''); setStaffId(null);
    setTipSelectorFailed(false); setTipPulse(false); setMetodoPulse(false);
    setPayType('card'); setCardsOpen(false); setInviteOpen(false); setCards([]);
    shareInFlightRef.current = createInFlightMutex();
    qrInFlightRef.current = createInFlightMutex(); setLinkDelQr(null);
    // El reset por mesa vuelve AL DEFAULT, no a un literal propio: acá vivía
    // el segundo `true`, igual que el segundo `15` de la propina.
    setCardChoice(SIN_TARJETA_ELEGIDA); setSaveCard(GUARDAR_TARJETA_DEFAULT); setCardEl(null);
    const emptyCard: CardFieldState = { complete: false, error: null, empty: true };
    cardStateRef.current = emptyCard; setCardState(emptyCard);
    payStartedRef.current = false; payInFlightRef.current = createInFlightMutex();
    setRefundedNotice(false); setResult(null); setError(null); setBusy(false); setView('detail');
    return () => {
      solicitudCierreRef.current = null;
      identityEpochRef.current.next();
      mesaReadEpochRef.current.next();
    };
  }, [guestToken, code, session?.principal_id]);

  /**
   * Una lectura al abrir la mesa, otra cuando cambia el número de personas o lo mío sin pagar y una al cerrarse.
   * Un 404 o item_share_not_applicable suprime las lecturas posteriores en esa mesa.
   * El padrón y las atribuciones viven en memoria y se descartan al cambiar de identidad.
   */
  const [reparto, setReparto] = useState<EstadoDelReparto>(REPARTO_INACTIVO);
  const repartoNoAplicaRef = useRef(false);
  const repartoLecturaRef = useRef(0);
  const cerradaParaReparto = mesa?.status === 'expired' || mesa?.status === 'completed';
  const leeReparto = !!mesa && repartoAplicaSinLectura({
    mesa, pagosCortados: CORTE.pagosCortados, isGuest, ejemplo, invitacionPendiente,
  }, cerradaParaReparto);
  const cantidadReparto = cerradaParaReparto ? undefined : leerMiembros(mesa)?.joinedCount;
  const claveReparto = cerradaParaReparto ? 'cerrada' : mesa ? claveDeAsignaciones(mesa.items) : '';
  useEffect(() => {
    repartoNoAplicaRef.current = false;
    repartoLecturaRef.current += 1;
    setReparto(REPARTO_INACTIVO);
  }, [guestToken, code, session?.principal_id]);
  useEffect(() => {
    if (!leeReparto || repartoNoAplicaRef.current) return;
    const identityEpoch = identityEpochRef.current.capture();
    const lectura = ++repartoLecturaRef.current;
    const vigente = () => identityEpochRef.current.isCurrent(identityEpoch) && repartoLecturaRef.current === lectura;
    setReparto((anterior) => (anterior.estado === 'listo' ? anterior : { estado: 'cargando', lectura: null }));
    api.getReparto(code)
      .then((leido) => {
        if (vigente()) setReparto({ estado: 'listo', lectura: leido, cerrada: cerradaParaReparto });
      })
      .catch((err) => {
        if (!vigente()) return;
        const { code: codigo, status } = extractApiError(err);
        const estado = estadoTrasFallaDeLectura(codigo, status);
        if (estado === 'no_aplica') repartoNoAplicaRef.current = true;
        setReparto({ estado, lectura: null });
      });
    return () => { repartoLecturaRef.current += 1; };
  }, [leeReparto, claveReparto, cantidadReparto, cerradaParaReparto, code, session?.principal_id]);

  const asignacionesPropias = new Map<string, string>();
  if (leeReparto && reparto.estado === 'listo' && reparto.cerrada === cerradaParaReparto && mesa) {
    for (const asignacion of reparto.lectura?.assignments ?? []) {
      if (mesa.items.some(i => i.id === asignacion.itemId && bpsValido(i.my_bps) && i.my_bps > 0)) {
        asignacionesPropias.set(asignacion.itemId, asignacion.assignedByInitials);
      }
    }
  }

  async function copyInvitationLink() {
    if (!shareInFlightRef.current.tryEnter()) return;
    const identityEpoch = identityEpochRef.current.capture();
    try {
      let link = shareLinksRef.current.get(code) ?? null;
      if (!link) {
        const key = shareAttemptsRef.current.get(code) ?? newIdempotencyKey();
        shareAttemptsRef.current.set(code, key);
        const invitation = await api.createInvitation(code, key);
        if (invitation.invitation.status === 'expired') {
          shareAttemptsRef.current.delete(code);
          toast(t('La invitación anterior venció. Toca de nuevo para generar otra.'));
          return;
        }
        if (!invitation.link) {
          toast(t('La invitación pudo haberse creado, pero no recibimos el link. Reintenta la misma operación; no generes otra.'));
          return;
        }
        // La mutación terminó. Si falla el clipboard, se conserva SOLO el
        // link ya generado para volver a copiarlo sin hacer otro POST.
        shareAttemptsRef.current.delete(code);
        link = invitation.link;
        shareLinksRef.current.set(code, link);
        // D622 · AF-4 · m2 · el QR de la hoja muestra el link que se acaba de copiar (D631), con su vencimiento.
        if (identityEpochRef.current.isCurrent(identityEpoch)) {
          setLinkDelQr({ code, link, expiresAt: invitation.invitation.expires_at });
        }
      }
      try {
        const copied = await writeClipboardText(link);
        if (!copied) throw new Error('clipboard_unavailable');
        shareLinksRef.current.delete(code);
        toast(t('Link de invitación copiado ✓'));
      } catch {
        toast(t('El link ya se generó, pero no se pudo copiar. Toca de nuevo: no vamos a crear otro.'));
      }
    } catch (err) {
      const failure = extractApiError(err);
      const definitive = isDefinitiveMutationError(failure.code, failure.status);
      if (definitive) shareAttemptsRef.current.delete(code);
      toast(
        failure.status === 429 && failure.code === 'mesa_invitations_rate_limited'
          ? t('Enviaste muchas invitaciones seguidas. Espera unos minutos y vuelve a intentarlo.')
          : isServiceUnavailable(failure.status)
          ? t('El servicio no pudo confirmar el link. Reintenta esta misma operación; no generes otra.')
          : definitive
            ? t('No se pudo generar el link')
            : t('No pudimos confirmar el link. Reintenta la misma operación: vamos a reutilizarla.'),
      );
    } finally {
      shareInFlightRef.current.leave();
    }
  }

  /**
   * D622 · AF-3 · el link para el QR de la hoja. Sin link (vencido, sin respuesta o error) no hay QR y nada más:
   * «Copiar link» sigue al lado y avisa lo suyo. La clave se conserva sólo cuando no se sabe si se creó.
   */
  async function pedirLinkDelQr(): Promise<void> {
    // AF-4 · m2 · un link guardado sólo vale mientras no venza: vencido, se pide otra vez.
    if (linkDelQr?.code === code && linkDelQrVigente(linkDelQr.expiresAt, Date.now())) return;
    // El candado de ESTA identidad: si cambia la mesa o la sesión, el reinicio pone otro y este pedido no lo suelta.
    const candado = qrInFlightRef.current;
    if (!candado.tryEnter()) return;
    const pedido = code;
    const identityEpoch = identityEpochRef.current.capture();
    try {
      const key = qrAttemptsRef.current.get(pedido) ?? newIdempotencyKey();
      qrAttemptsRef.current.set(pedido, key);
      const invitation = await api.createInvitation(pedido, key);
      if (invitation.invitation.status === 'expired') {
        qrAttemptsRef.current.delete(pedido);
        return;
      }
      if (!invitation.link) return;
      qrAttemptsRef.current.delete(pedido);
      if (!identityEpochRef.current.isCurrent(identityEpoch)) return;
      setLinkDelQr({ code: pedido, link: invitation.link, expiresAt: invitation.invitation.expires_at });
    } catch (err) {
      const failure = extractApiError(err);
      if (isDefinitiveMutationError(failure.code, failure.status)) qrAttemptsRef.current.delete(pedido);
    } finally {
      candado.leave();
    }
  }

  // AF-4 · m2 · al vencer, el link del QR se descarta: el QR se va de la hoja abierta (sin esperar la relectura) y la
  // próxima apertura lo pide otra vez.
  useEffect(() => {
    if (!linkDelQr) return undefined;
    const vencido = linkDelQr;
    const timer = window.setTimeout(() => {
      setLinkDelQr((actual) => (actual === vencido ? null : actual));
    }, msHastaQueVenza(vencido.expiresAt, Date.now()));
    return () => window.clearTimeout(timer);
  }, [linkDelQr]);

  // Una sola lectura completa para carga, Listo y recuperación. La época
  // invalida respuestas anteriores, incluida una lectura silenciosa en vuelo.
  type EstadoGuardado = Extract<InformativeSelectionState, 'available' | 'readonly'>;
  const leerMesaPropia = useCallback(async (estadoGuardado?: EstadoGuardado) => {
    const readEpoch = mesaReadEpochRef.current.next();
    const identityEpoch = identityEpochRef.current.capture();
    const identidad = identidadActualRef.current;
    const revision = revisionBorradorRef.current;
    const vigente = () => mesaReadEpochRef.current.isCurrent(readEpoch)
      && identityEpochRef.current.isCurrent(identityEpoch)
      && identidadActualRef.current === identidad;
    try {
      const r = await api.getMesa(code, guestToken);
      if (!vigente()) return null;
      const capability = readInformativeSelectionCapability(r.mesa.informative_selection_capability);
      let propia: InformativeSelectionResponse | null = null;
      const lecturaPropiaFallida = (estado: EstadoGuardado | 'error' = 'error') => {
        if (!vigente() || intentoSeleccionRef.current) return;
        // En la carga inicial se conserva la mesa sólo para presentar el error
        // y su botón de lectura. No es un par utilizable por Listo.
        if (!mesaActualRef.current) { setMesa(r.mesa); setErrorDeCarga(null); }
        setInformativeState(estado);
      };
      if (r.mesa.division_mode === 'igual' && !guestToken && capability?.supported) {
        // Sólo presenta la mesa inicial; loading impide editar o guardar hasta
        // recibir la propia. No devuelve una foto utilizable antes de ese GET.
        if (!mesaActualRef.current) { setMesa(r.mesa); setErrorDeCarga(null); }
        try { propia = await api.getInformativeSelection(code); }
        catch { lecturaPropiaFallida(estadoGuardado); return null; }
      }
      if (!vigente()) return null;
      if (propia && !lecturaCompatible(r.mesa, propia)) { lecturaPropiaFallida(); return null; }
      return { mesa: r.mesa, propia, readEpoch, identityEpoch, revision };
    } catch (err) {
      if (!vigente()) return null;
      throw err;
    }
  }, [code, guestToken, session?.principal_id]);

  type FotoPropia = NonNullable<Awaited<ReturnType<typeof leerMesaPropia>>>;
  const aplicarFotoPropia = useCallback((foto: FotoPropia) => {
    setMesa(foto.mesa); setErrorDeCarga(null);
    resolverAviso.current(foto.mesa.restaurant.name);
    if (foto.propia) {
      const guardadas = selectionMap(foto.propia);
      setInformativasGuardadas(guardadas);
      // Nunca pisar una edición hecha antes o durante el GET, ni el intento
      // retenido por una respuesta perdida. Lo guardado y el borrador difieren.
      if (!borradorEditadoRef.current && !intentoSeleccionRef.current
          && foto.revision === revisionBorradorRef.current) {
        seleccionRef.current = guardadas;
        denominadoresRef.current = new Map();
        setSelected(guardadas); setSelectedDenominators(new Map());
      }
      setInformativeSaved(mismoBorrador(seleccionRef.current, guardadas)
        && foto.propia.selection.updated_at !== null);
      setInformativeState(foto.propia.mesa.mutable ? 'available' : 'readonly');
    } else {
      setInformativeState(foto.mesa.division_mode === 'igual' && !guestToken ? 'unsupported' : 'idle');
    }
  }, [guestToken]);

  const reload = useCallback(async (estadoGuardado?: EstadoGuardado) => {
    setInformativeState('loading');
    const identityEpoch = identityEpochRef.current.capture();
    const identidad = identidadActualRef.current;
    try {
      const foto = await leerMesaPropia(estadoGuardado);
      if (foto) aplicarFotoPropia(foto);
      return foto;
    } catch (err) {
      if (!identityEpochRef.current.isCurrent(identityEpoch) || identidadActualRef.current !== identidad) return null;
      if (!mesaActualRef.current) {
        const { status } = extractApiError(err);
        // El invitado durmiente y los rechazos HTTP conservan su mensaje.
        if (guestToken || (status !== null && status >= 400 && status < 500)) {
          setErrorDeCarga('no-encontrada');
        } else {
          const falloDeRed = err instanceof HttpNetworkError
            || (err instanceof DOMException && err.name === 'AbortError');
          setErrorDeCarga(falloDeRed || (status !== null && status >= 500 && status < 600)
            ? 'sin-conexion' : 'error-generico');
        }
        resolverAviso.current();
      } else setInformativeState(estadoGuardado ?? 'error');
      return null;
    }
  }, [leerMesaPropia, aplicarFotoPropia, guestToken]);

  function ocultarReparto() {
    repartoLecturaRef.current++;
    repartoNoAplicaRef.current = true;
    setReparto({ estado: 'no_aplica', lectura: null });
  }

  const accionesReparto: AccionesDelReparto = {
    leer: async () => {
      const identidad = identityEpochRef.current.capture();
      try { return await api.getReparto(code); }
      catch (error) {
        const fallo = extractApiError(error);
        if (identityEpochRef.current.isCurrent(identidad) && estadoTrasFallaDeLectura(fallo.code, fallo.status) === 'no_aplica') ocultarReparto();
        throw error;
      }
    },
    enviar: async (cuerpo, desafio) => {
      if (!CORTE.pagosCortados) return Promise.reject(new Error('item_share_not_applicable'));
      const acuse = await api.repartirPlato(code, cuerpo, desafio ? selectionClosureConfirmation(desafio) : undefined);
      if (acuse.itemId !== cuerpo.item_id || acuse.shared !== true) throw new Error('acuse_invalido');
    },
    ocultar: ocultarReparto,
    avisar: texto => toast(texto, { sobreLaBarra: true }),
    actualizar: () => { void reload(); },
    invitacionPendiente: () => setInvitacionPendiente(true),
    terminado: async (id, nombre) => {
      editarBorrador();
      const platos = new Map(seleccionRef.current);
      const denominadores = new Map(denominadoresRef.current);
      platos.delete(id);
      denominadores.delete(id);
      seleccionRef.current = platos;
      denominadoresRef.current = denominadores;
      setSelected(platos);
      setSelectedDenominators(denominadores);
      setAvisoGuardado(null);
      toast(t('Listo, dividiste {0}. Cada persona ya ve su parte.', nombre), { sobreLaBarra: true });
      await reload();
    },
  };

  useEffect(() => {
    reload();
    const tick = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(tick);
  }, [reload]);

  /**
   * F-1 (decisión 79) · la mesa abierta se refresca sola: lo que eligen los
   * demás aparece sin tocar nada. Es una lectura SILENCIOSA y acotada:
   *  - sólo reemplaza `mesa` (lo que queda por plato, estado, montos); nunca
   *    el borrador `selected` ni la selección propia guardada;
   *  - captura la época de lectura SIN avanzarla: no puede invalidar una
   *    lectura completa en curso (la del GET informativo propio), y si esa
   *    lectura empieza después, este resultado se descarta;
   *  - sus propias épocas descartan una respuesta vieja que llega tarde;
   *  - si el estado de la mesa cambió (se cerró), delega en la lectura completa,
   *    que es la que sabe pasar a sólo lectura.
   * Un fallo no se muestra: la próxima vuelta reintenta y el botón manual sigue.
   */
  const refrescoEpochRef = useRef(new RequestEpoch());
  const estadoDeMesaRef = useRef<string | null>(null);
  useEffect(() => { estadoDeMesaRef.current = mesa?.status ?? null; }, [mesa?.status]);
  const refrescarMesa = useCallback(() => {
    if (listoEnVueloRef.current || intentoSeleccionRef.current) return;
    const readEpoch = mesaReadEpochRef.current.capture();
    const identityEpoch = identityEpochRef.current.capture();
    const refrescoEpoch = refrescoEpochRef.current.next();
    api
      .getMesa(code, guestToken)
      .then((r) => {
        if (!mesaReadEpochRef.current.isCurrent(readEpoch)
            || !identityEpochRef.current.isCurrent(identityEpoch)
            || !refrescoEpochRef.current.isCurrent(refrescoEpoch)) return;
        if (estadoDeMesaRef.current !== null && r.mesa.status !== estadoDeMesaRef.current) {
          reload();
          return;
        }
        setMesa(r.mesa);
      })
      .catch(() => undefined);
  }, [code, guestToken, reload]);

  const puedeRefrescarRef = useRef(false);
  puedeRefrescarRef.current = view === 'detail'
    && !busy
    && !leyendoListo
    && !seleccionIncierta
    && !propinaGuardando
    && !cierrePropio
    && (mesa?.status === 'open' || mesa?.status === 'partially_paid')
    && informativeState !== 'loading';
  useEffect(() => {
    const intentar = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (puedeRefrescarRef.current) {
        refrescarMesa();
        // D223 · las solicitudes para unirse, con el mismo refresco (sólo el titular).
        refrescarSolicitudesRef.current?.();
      }
    };
    const cadaTanto = setInterval(intentar, INTERVALO_REFRESCO_MS);
    const alVolver = () => { if (document.visibilityState === 'visible') intentar(); };
    window.addEventListener('focus', intentar);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(cadaTanto);
      window.removeEventListener('focus', intentar);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [refrescarMesa]);

  /**
   * D344 · al terminar el `PUT /tip` se vuelve a leer la mesa: el 200 trae sólo
   * `tip_setting`, y `share_totals`/«Mi parte» cambian con la propina. La lectura
   * completa avanza la época, así que un refresco que salió antes se descarta.
   * Ante 409 `mesa_not_active` (pendiente MENOR 4) también: se muestra lo que
   * quedó guardado, que puede ser el valor de un 200 perdido. Y ante 409
   * `tip_setting_not_applicable` (contrato 2.186.1: el dinero se encendió entre
   * un intento y otro, y el primer PUT pudo guardarse). Sólo en la
   * transición desde «guardando»: si el pedido terminó en «Compartir la mesa»,
   * la primera lectura de esta pantalla ya es posterior.
   */
  const faseDePropinaRef = useRef(estadoPropina.fase);
  useEffect(() => {
    const antes = faseDePropinaRef.current;
    faseDePropinaRef.current = estadoPropina.fase;
    if (antes !== 'guardando') return;
    if (estadoPropina.fase === 'guardada') { reload(); return; }
    if (estadoPropina.fase !== 'rechazada') return;
    if (rechazoReleeLaMesa(estadoPropina.codigo)) reload();
    // Estos dos sacan el selector de la pantalla: el aviso no puede quedar adentro.
    if (rechazoOcultaElSelector(estadoPropina.codigo)) toast(mensajeDeRechazo(estadoPropina, t));
  }, [estadoPropina, reload, toast, t]);

  /**
   * AF-25 · n72 · quiénes se sumaron, **sólo si soy el organizador**. A otro no
   * se le pide nunca: el dueño le contestaría 403 `not_mesa_organizer`, y pedir
   * algo que la persona no puede ver ya es mal diseño aunque falle cerrado.
   *
   * 404 = backend anterior a v2.101.0 (o mesa que ya no existe): la sección no
   * aparece. 403 también la oculta. Cualquier otro error se muestra con
   * reintento, sin tocar el resto de la mesa. Misma guarda de identidad que las
   * otras lecturas de esta pantalla: una respuesta de otra sesión no se pinta.
   */
  const esOrganizador = !isGuest && mesa?.my_role === 'opener';
  const [quienes, setQuienes] = useState<QuienesSeSumaron>({ estado: 'oculto' });
  /**
   * D223 · `silencioso`: después de aceptar a alguien la lista se vuelve a pedir
   * sin pasar por «Cargando…» (la de antes queda hasta que llega la nueva).
   */
  const cargarQuienes = useCallback((silencioso = false) => {
    const identityEpoch = identityEpochRef.current.capture();
    if (!silencioso) setQuienes({ estado: 'cargando' });
    api
      .getMesaParticipants(code)
      .then((lista) => {
        if (identityEpochRef.current.isCurrent(identityEpoch)) setQuienes({ estado: 'lista', lista });
      })
      .catch((err) => {
        if (!identityEpochRef.current.isCurrent(identityEpoch)) return;
        const { status } = extractApiError(err);
        if (silencioso && status !== 404 && status !== 403) return;
        setQuienes(status === 404 || status === 403 ? { estado: 'oculto' } : { estado: 'error' });
      });
  }, [code]);
  useEffect(() => {
    if (esOrganizador) cargarQuienes();
    else setQuienes({ estado: 'oculto' });
  }, [esOrganizador, cargarQuienes]);

  /**
   * D219 · D223 · las solicitudes para unirse, **sólo el titular** y sólo con la
   * mesa abierta (`open` o `partially_paid`, la misma condición que compartir).
   * Se piden al entrar, con el refresco de la mesa y después de cada decisión.
   * 403/404 ocultan la sección; otro error la muestra con reintento, sin
   * inventar una lista vacía (T03). Aceptar o rechazar no mueve a nadie de forma
   * optimista (X11): después del 200 se recargan las solicitudes y, al aceptar,
   * quiénes están; con un conflicto, también, y se dice por qué.
   */
  const admiteSolicitudes = !ejemplo && esOrganizador && (mesa?.status === 'open' || mesa?.status === 'partially_paid');
  const [solicitudes, setSolicitudes] = useState<SolicitudesDeUnirse>({ estado: 'oculto' });
  const cargarSolicitudes = useCallback((silencioso = false) => {
    const identityEpoch = identityEpochRef.current.capture();
    if (!silencioso) setSolicitudes({ estado: 'cargando' });
    api
      .getMesaJoinRequests(code)
      .then((lista) => {
        if (identityEpochRef.current.isCurrent(identityEpoch)) setSolicitudes({ estado: 'lista', lista });
      })
      .catch((err) => {
        if (!identityEpochRef.current.isCurrent(identityEpoch)) return;
        const { status } = extractApiError(err);
        if (status === 404 || status === 403) {
          setSolicitudes({ estado: 'oculto' });
          return;
        }
        // Un refresco que falla deja la lista que había; la primera carga, el error.
        setSolicitudes((actual) => (silencioso && actual.estado === 'lista' ? actual : { estado: 'error' }));
      });
  }, [code]);
  useEffect(() => {
    if (admiteSolicitudes) cargarSolicitudes();
    else setSolicitudes({ estado: 'oculto' });
  }, [admiteSolicitudes, cargarSolicitudes]);
  const refrescarSolicitudesRef = useRef<(() => void) | null>(null);
  refrescarSolicitudesRef.current = admiteSolicitudes ? () => cargarSolicitudes(true) : null;

  const decidiendoRef = useRef(new Set<string>());
  const [decidiendo, setDecidiendo] = useState<ReadonlySet<string>>(() => new Set());
  const decidirSolicitud = useCallback(async (id: string, accion: 'aceptar' | 'rechazar') => {
    if (decidiendoRef.current.has(id)) return;
    decidiendoRef.current.add(id);
    setDecidiendo(new Set(decidiendoRef.current));
    const identityEpoch = identityEpochRef.current.capture();
    try {
      if (accion === 'aceptar') await api.acceptJoinRequest(code, id);
      else await api.rejectJoinRequest(code, id);
    } catch (err) {
      if (!identityEpochRef.current.isCurrent(identityEpoch)) return;
      const { status, code: error } = extractApiError(err);
      if (status === 403) {
        setSolicitudes({ estado: 'oculto' });
        return;
      }
      toast(error === 'mesa_not_joinable'
        ? t('Ya no se puede sumar gente a esta mesa.')
        : status === 409 || status === 410 || status === 404
          ? t('Esta solicitud ya no está disponible.')
          : t('No pudimos confirmar el resultado. Intenta de nuevo.'));
    } finally {
      decidiendoRef.current.delete(id);
      setDecidiendo(new Set(decidiendoRef.current));
      if (identityEpochRef.current.isCurrent(identityEpoch)) {
        cargarSolicitudes(true);
        if (accion === 'aceptar') cargarQuienes(true);
      }
    }
  }, [code, cargarSolicitudes, cargarQuienes, t, toast]);

  /**
   * AF-32 · las fotos de quienes se sumaron (dueño v2.110.0). Una
   * `FotosDeParticipantes` por mesa: pide sólo con `has_avatar`, una vez por
   * persona por lectura de participantes y sin sondeo propio. E173-3 · decisión 175: la foto queda en el caché
   * en memoria de la sesión; volver a la mesa la muestra al instante y
   * desmontar ya no revoca. La sesión se lee por ref para no recrear —y
   * re-pedir— en cada render.
   */
  const sesionRef = useRef(session);
  sesionRef.current = session;
  const fotosRef = useRef<FotosDeParticipantes | null>(null);
  const [, setVersionFotos] = useState(0);
  useEffect(() => {
    const fotos = new FotosDeParticipantes(
      code,
      () => sesionRef.current,
      async (participantId, s) => (await api.getParticipantAvatar(code, participantId, s)).blob,
      () => setVersionFotos((v) => v + 1),
    );
    fotosRef.current = fotos;
    return () => {
      fotos.dispose();
      if (fotosRef.current === fotos) fotosRef.current = null;
    };
  }, [code]);
  useEffect(() => {
    // Sólo el organizador, y sólo desde la lista que el dueño le dio a él.
    if (!esOrganizador || quienes.estado !== 'lista') return;
    fotosRef.current?.cargar(quienes.lista, true);
  }, [esOrganizador, quienes]);

  useEffect(() => {
    // D363 · punto 8 · el ejemplo no tiene tarjetas que leer: los pagos no son parte del tutorial.
    if (!isGuest && !ejemplo) {
      const identityEpoch = identityEpochRef.current.capture();
      let alive = true;
      api
        .getPaymentMethods()
        .then((r) => {
          if (!alive || !identityEpochRef.current.isCurrent(identityEpoch)) return;
          // D4 (v2.16): las guardadas se reusan con su uuid (payment_method_id).
          setCards(r.payment_methods);
          const def = r.payment_methods.find((p) => p.is_default) ?? r.payment_methods[0];
          /**
           * 🔴 AF-05 DEL DICTAMEN (2026-08-20) · EN UN REPLAY CONGELADO NO SE
           * ATRIBUYE NINGUNA TARJETA.
           *
           * El cobro estaba bien —el replay reenvía `frozen.payload`, el cuerpo
           * original, y por eso no hay doble cobro—, **pero la pantalla
           * preseleccionaba la tarjeta por defecto**, que puede no ser la del
           * intento congelado. La persona leía «voy a pagar con esta» mientras
           * el reenvío usaba otra. **El dinero estaba bien y el relato no**, y
           * en una pantalla de cobro el relato también importa.
           *
           * Es la misma corrección que la ORDEN 1-B hizo en la garantía: no
           * afirmar una tarjeta que nadie eligió. Acá el matiz es más fino —
           * no es que nadie eligió, es que **eligió otra vez, antes, y no
           * sabemos cuál**.
           */
          defaultCandidatoRef.current = def?.id ?? null;
          aplicarAtribucion();
        })
        .catch(() => { if (alive && identityEpochRef.current.isCurrent(identityEpoch)) setCards([]); });
      return () => { alive = false; };
    }
    return undefined;
  }, [isGuest, guestToken, code, ejemplo]);

  const payable = mesa?.status === 'open' || mesa?.status === 'partially_paid';
  const informativePersistenceActive = mesa?.division_mode === 'igual' && !CORTE.allowsPay;
  const informativeReadOnly = !!informativePersistenceActive
    && (!payable || informativeState === 'readonly');
  const informativeEditingBlocked = informativeSelectionEditingBlocked({
    active: !!informativePersistenceActive,
    state: informativeState,
    busy,
    payable: !!payable,
  });

  // `FRACTIONS`, `bpsLabel`, `fractionPreview` y esta cuenta viven ahora en
  // `mesaItemsView.ts`: son puras y estaban declaradas adentro del componente,
  // donde no había forma de ejercitarlas sin montar la pantalla entera.
  const itemsAmount = useMemo(() => itemsAmountFor(mesa, selected), [mesa, selected]);

  // D7 (v2.17): la propina es % de tu parte IGUALITARIA (total ÷ N), no de tu
  // consumo. Preview con la réplica exacta de tipFromBps; el cobro real lo
  // computa el server y el comprobante usa SU tip_cents. Sin elección es 0, y
  // por eso la pantalla puede mostrar la base sola en vez de un total inventado.
  const tipCents = mesa
    ? tipCentsFor(tip, {
        totalCents: mesa.total_cents,
        participants: mesa.expected_participants || 1,
        customStr: customTipStr,
      })
    : 0;
  const gross = itemsAmount + tipCents;
  const tipChosen = tipIsChosen(tip);

  function toggleItem(id: string) {
    if (seleccionIncierta || busy) return;
    // D344 · con la propina de la mesa en camino no se elige (la fila ya está apagada).
    if (propinaGuardando) return;
    // B-06: con un pago sin confirmar, cambiar la selección cambiaría el
    // payload de la clave congelada → 409 en el reintento (o, peor, un cobro
    // nuevo). Primero se resuelve ese pago.
    if (frozenRef.current) {
      toast(t('Tienes un pago sin confirmar: resuélvelo antes de cambiar tu selección'));
      return;
    }
    if (informativeEditingBlocked) {
      toast(t('Espera a que terminemos de leer o guardar tu selección.'));
      return;
    }
    const next = new Map(selected);
    const nextDenominators = new Map(selectedDenominators);
    if (next.has(id)) {
      next.delete(id);
      nextDenominators.delete(id);
    } else {
      const item = mesa?.items.find((i) => i.id === id);
      // ORDEN 1A.3 · acá vivían DOS defaults fabricados —`?? 10000` dos
      // veces— que ante la ausencia del dato preseleccionaban EL PLATO
      // ENTERO: la opción más cara. Ahora, sin `remaining_bps` válido no se
      // selecciona nada; la fila ya se muestra bloqueada por `rowStateOf`.
      // En igualdad esta fracción es una DECLARACIÓN sin efecto monetario:
      // no compite por `remaining_bps` y empieza en entero. En consumo sigue
      // siendo una tenencia real y sólo se ofrece lo que queda.
      const original = originalParticipants(mesa?.original_participants);
      // Decisión 79 · en «igual», si el dueño publica lo que queda del plato,
      // la declaración nace en la mayor porción que todavía entra (lo que
      // queda + lo propio guardado). Sin el dato rige lo de antes: entero.
      const limiteIgual = mesa?.division_mode === 'igual' && item
        ? limiteInformativo(item, informativasGuardadas)
        : null;
      if (limiteIgual === 0) {
        toast(t('Ese plato ya está completo'));
        return;
      }
      // AF-QUE-CONSUMISTE · decisión 90 · se marca con la MAYOR de las
      // porciones que se ofrecen (Entero, ½, ⅓, ¼) que cabe en la mesa y en lo
      // que queda: la misma lista que muestra el selector, así que nunca nace
      // una porción que no se puede elegir (⅔, ¾). Con N conocido viaja además
      // como denominador (AB-FRACCIONES-IGUAL); sin N, sólo como bps.
      const restante = mesa?.division_mode === 'igual'
        ? (limiteIgual ?? 10000)
        : (item && bpsValido(item.remaining_bps) ? item.remaining_bps : Number.NaN);
      const opciones = porcionesDisponibles(original, restante);
      const denominator = original === null ? null : (opciones[0] ?? null);
      const def = opciones.length > 0 ? denominatorBps(opciones[0]!) : null;
      if (def === null && mesa?.division_mode === 'igual') {
        toast(t('Ese plato ya está completo'));
        return;
      }
      if (def === null) {
        toast(t('No pudimos leer cuánto queda de ese ítem. Actualiza la mesa.'));
        return;
      }
      next.set(id, def);
      if (!CORTE.allowsPay && denominator !== null) nextDenominators.set(id, denominator);
    }
    editarBorrador();
    seleccionRef.current = next;
    setSelected(next);
    denominadoresRef.current = nextDenominators;
    setSelectedDenominators(nextDenominators);
    setAvisoGuardado(null);
    setInformativeSaved(false);
  }

  function setFraction(id: string, bps: number) {
    if (seleccionIncierta || propinaGuardando || busy) return;
    if (frozenRef.current) {
      toast(t('Tienes un pago sin confirmar: resuélvelo antes de cambiar tu selección'));
      return;
    }
    if (informativeEditingBlocked) {
      toast(t('Espera a que terminemos de leer o guardar tu selección.'));
      return;
    }
    // Decisión 79 · en «igual» no se ofrece pasar del entero; la vista ya no
    // muestra esas porciones, y esto lo sostiene si llegara un toque viejo.
    const itemIgual = mesa?.division_mode === 'igual' ? mesa.items.find((i) => i.id === id) : undefined;
    const limiteIgual = itemIgual ? limiteInformativo(itemIgual, informativasGuardadas) : null;
    if (limiteIgual !== null && bps > limiteIgual) return;
    const next = new Map(selected);
    next.set(id, bps);
    editarBorrador();
    seleccionRef.current = next;
    setSelected(next);
    const nextDenominators = new Map(selectedDenominators);
    nextDenominators.delete(id);
    denominadoresRef.current = nextDenominators;
    setSelectedDenominators(nextDenominators);
    setAvisoGuardado(null);
    setInformativeSaved(false);
  }

  function setDenominator(id: string, denominator: number) {
    if (seleccionIncierta || propinaGuardando || busy) return;
    if (frozenRef.current || CORTE.allowsPay) {
      if (frozenRef.current) toast(t('Tienes un pago sin confirmar: resuélvelo antes de cambiar tu selección'));
      return;
    }
    const original = originalParticipants(mesa?.original_participants);
    const item = mesa?.items.find((candidate) => candidate.id === id);
    // En «igual» la declaración no compite por lo restante: sólo N la acota.
    if (original === null || !item || !Number.isSafeInteger(denominator)
        || denominator < 1 || denominator > topePorcion(original)
        || (mesa?.division_mode === 'consumo' && denominatorBps(denominator) > item.remaining_bps)) return;
    // Decisión 79 · en «igual», tampoco por encima de lo que queda del plato.
    const limiteIgual = mesa?.division_mode === 'igual' ? limiteInformativo(item, informativasGuardadas) : null;
    if (limiteIgual !== null && denominatorBps(denominator) > limiteIgual) return;
    editarBorrador();
    seleccionRef.current = new Map(selected).set(id, denominatorBps(denominator));
    denominadoresRef.current = new Map(selectedDenominators).set(id, denominator);
    setSelected(seleccionRef.current);
    setSelectedDenominators(denominadoresRef.current);
    setAvisoGuardado(null);
    setInformativeSaved(false);
  }

  /**
   * AF-25 · n80 · soltar un consumo propio no pagado (`POST items/release`).
   *
   * **Un envío por vez**: `soltandoRef` corta el doble toque antes del primer
   * render, que es cuando `soltando` todavía no llegó al botón. Con un pago sin
   * confirmar no se suelta nada, por la misma razón que no se cambia la
   * selección (B-06). No toca cobros: el dueño nunca suelta lo pagado.
   *
   * Lo que se le dice a la persona sale de `released`, no de haber mandado el
   * pedido: vacío es «no había nada para soltar» —ya estaba suelto, o se pagó—,
   * y en los dos casos la mesa se recarga para mostrar lo que hay.
   */
  async function releaseItem(id: string) {
    descartarSolicitudCierre();
    if (!mesa || soltandoRef.current || intentoSeleccionRef.current) return;
    if (frozenRef.current) {
      toast(t('Tienes un pago sin confirmar: resuélvelo antes de cambiar tu selección'));
      return;
    }
    soltandoRef.current = true;
    setSoltando(id);
    try {
      const soltado = await api.releaseItems(code, [id]);
      const confirmado = soltado.some((r) => r.itemId === id);
      if (confirmado) setAvisoGuardado(null);
      toast(confirmado
        ? t('Listo, lo soltaste. Ya lo puede elegir otra persona.')
        : t('No había nada para soltar.'));
    } catch (err) {
      const { code: ec, status, extra } = extractApiError(err);
      if (esInvitacionNoAceptada(err)) {
        setInvitacionPendiente(true);
      } else if (status === 404 && typeof extra.item_id !== 'string') {
        setSoltarNoDisponible(true);
        toast(t('Soltar todavía no está disponible.'));
      } else {
        toast(ec === 'mesa_not_active'
          ? t('La mesa ya no acepta cambios.')
          : t('No pudimos soltarlo. Intenta de nuevo.'));
      }
    } finally {
      soltandoRef.current = false;
      setSoltando(null);
      reload();
    }
  }

  /**
   * AF-34 · «Cerrar mesa». Un solo envío en vuelo (ref, no estado: dos toques en
   * el mismo frame ven el mismo estado). El resultado lo decide `resultadoDeCerrar`.
   */
  async function cerrarMesa(): Promise<'resuelta' | 'reintentar' | 'ocupada' | 'sin_pedido'> {
    if (cerrandoRef.current) return 'ocupada';
    if (!mesa || intentoSeleccionRef.current || listoEnVueloRef.current) return 'sin_pedido';
    cerrandoRef.current = true;
    setCerrando(true);
    try {
      await api.closeMesa(code);
      reload();
    } catch (err) {
      const { status, code: ec } = extractApiError(err);
      const r = resultadoDeCerrar(status, ec);
      if (r.accion === 'recargar') {
        toast(t('La mesa ya estaba cerrada.'));
        reload();
      } else if (r.accion === 'retirar') {
        setCerrarRetirado(true);
        if (r.aviso === 'no_disponible') toast(t('Cerrar la mesa todavía no está disponible.'));
      } else {
        void reload();
        return 'reintentar';
      }
    } finally {
      cerrandoRef.current = false;
      setCerrando(false);
    }
    return 'resuelta';
  }

  /**
   * D845 · el guardado confirmado se anuncia en esta mesa; el error conserva
   * la selección y no anuncia éxito. La guía mantiene su recorrido local.
   */
  function registrarPrimeraMesa(): void {
    if (!ejemplo) try { localStorage.setItem('payme.app.mesa-guardada.v1', '1'); } catch { /* preferencia no durable */ }
  }

  async function confirmarGuardado(estadoGuardado?: EstadoGuardado, alGuardar?: () => void): Promise<void> {
    registrarPrimeraMesa();
    if (alGuardar) { alGuardar(); return; }
    // El tutorial conserva su recorrido local (D363).
    if (ejemplo) { ejemploLocal.irA('listo'); navigate('home'); return; }
    const identidad = identidadActualRef.current;
    const identityEpoch = identityEpochRef.current.capture();
    const revision = revisionBorradorRef.current;
    const foto = await reload(estadoGuardado);
    if (!identityEpochRef.current.isCurrent(identityEpoch) || identidadActualRef.current !== identidad
        || revisionBorradorRef.current !== revision) return;

    // El lock o PUT ya confirmó el guardado. La recarga sólo acredita su importe.
    const parte = foto && mesaReadEpochRef.current.isCurrent(foto.readEpoch)
      ? miParteDelDueno(leerParteDelDetalle(foto.mesa), foto.mesa.guarantee_mode)
      : null;
    setAvisoGuardado({ importeCents: parte && parte.total_cents > 0 ? parte.total_cents : null });
  }

  async function prepararListo(): Promise<PreparacionListo | null> {
    if (listoEnVueloRef.current || intentoSeleccionRef.current || busy || propinaGuardando) return null;
    setAvisoGuardado(null);
    listoEnVueloRef.current = true; setLeyendoListo(true);
    const identityEpoch = identityEpochRef.current.capture();
    try {
      const foto = await leerMesaPropia();
      if (!foto) return null;
      aplicarFotoPropia(foto);
      if (foto.mesa.status !== 'open' && foto.mesa.status !== 'partially_paid') {
        toast(foto.mesa.division_mode === 'igual'
          ? t('La mesa ya cerró. Conservamos tu selección local sin reemplazar la guardada.')
          : t('No pudimos reservar lo que elegiste'));
        return null;
      }
      if (foto.mesa.division_mode === 'igual' && (!foto.propia || !foto.propia.mesa.mutable)) return null;
      const guardadas = foto.propia ? selectionMap(foto.propia) : new Map<string, number>();
      return {
        mesa: foto.mesa, selected: new Map(seleccionRef.current), denominators: new Map(denominadoresRef.current),
        informativasGuardadas: guardadas,
        informativeSaved: !!foto.propia && foto.propia.selection.updated_at !== null
          && mismoBorrador(seleccionRef.current, guardadas),
        guardadaLeida: foto.propia !== null,
        identityEpoch: foto.identityEpoch, readEpoch: foto.readEpoch, revision: revisionBorradorRef.current,
      };
    } catch {
      if (identityEpochRef.current.isCurrent(identityEpoch)) {
        setInformativeState('error');
        toast(t('No pudimos leer tu selección guardada. Reintenta la lectura antes de guardar.'));
      }
      return null;
    } finally {
      if (identityEpochRef.current.isCurrent(identityEpoch)) {
        listoEnVueloRef.current = false; setLeyendoListo(false);
      }
    }
  }

  function confirmarInformativa(saved: InformativeSelectionResponse, revision: number, alGuardar?: () => void): void {
    registrarPrimeraMesa();
    const guardadas = selectionMap(saved);
    setInformativasGuardadas(guardadas);
    const sinEdicionPosterior = revisionBorradorRef.current === revision;
    if (sinEdicionPosterior) {
      borradorEditadoRef.current = false;
      seleccionRef.current = guardadas; denominadoresRef.current = new Map();
      setSelected(guardadas); setSelectedDenominators(new Map());
    }
    const estadoGuardado = saved.mesa.mutable ? 'available' : 'readonly';
    setInformativeState(estadoGuardado);
    setInformativeSaved(sinEdicionPosterior);
    if (cerroPorSeleccion({ mesa_status: saved.mesa.status, closure_reason: saved.mesa.closure_reason })) {
      setCierrePropio(true);
      if (sinEdicionPosterior && alGuardar) alGuardar();
      else reload();
    } else if (sinEdicionPosterior) confirmarGuardado(estadoGuardado, alGuardar);
  }

  type Reconciliacion =
    | { estado: 'confirmada' | 'sin_lectura' }
    | { estado: 'no_figura'; foto: FotoPropia };

  async function reconciliarSeleccion(): Promise<Reconciliacion> {
    const intento = intentoSeleccionRef.current;
    if (!intento) return { estado: 'sin_lectura' };
    try {
      const foto = await leerMesaPropia();
      if (!foto || intentoSeleccionRef.current !== intento || foto.mesa.code !== code
          || foto.mesa.division_mode !== intento.modo || (intento.modo === 'igual' && !foto.propia)
          || !identityEpochRef.current.isCurrent(foto.identityEpoch)
          || !mesaReadEpochRef.current.isCurrent(foto.readEpoch)) return { estado: 'sin_lectura' };
      const confirmada = intento.modo === 'consumo'
        ? consumoConfirmado(foto.mesa, intento.selected)
        : foto.propia !== null && sameInformativeSelection(intento.request, foto.propia);
      // Un GET contradictorio no borra la incertidumbre ni convierte el
      // siguiente Listo en otro POST/PUT. Tampoco se reemplaza el borrador.
      if (!confirmada) return { estado: 'no_figura', foto };
      aplicarFotoPropia(foto);
      intentoSeleccionRef.current = null; setSeleccionIncierta(false);
      if (intento.modo === 'igual' && foto.propia) {
        confirmarInformativa(foto.propia, intento.revision, intento.alGuardar);
      } else {
        const sinEdicionPosterior = revisionBorradorRef.current === intento.revision;
        if (sinEdicionPosterior) {
          borradorEditadoRef.current = false;
          setSelected(new Map()); setSelectedDenominators(new Map());
        }
        if (cerroPorSeleccion({ mesa_status: foto.mesa.status, closure_reason: foto.mesa.closure_reason })) {
          setCierrePropio(true);
          if (sinEdicionPosterior) intento.alGuardar?.();
        } else if (sinEdicionPosterior) confirmarGuardado(undefined, intento.alGuardar);
      }
      return { estado: 'confirmada' };
    } catch {
      return { estado: 'sin_lectura' };
    }
  }

  async function actualizarSeleccionIncierta(): Promise<void> {
    const intento = intentoSeleccionRef.current;
    if (!intento || listoEnVueloRef.current) return;
    listoEnVueloRef.current = true; setBusy(true);
    const identityEpoch = identityEpochRef.current.capture();
    try {
      const resultado = await reconciliarSeleccion();
      if (resultado.estado === 'confirmada' || !identityEpochRef.current.isCurrent(identityEpoch)
          || intentoSeleccionRef.current !== intento) return;
      if (resultado.estado !== 'no_figura' || !mesaReadEpochRef.current.isCurrent(resultado.foto.readEpoch)) {
        toast(t('No pudimos leer tu selección guardada. Reintenta la lectura antes de guardar.'));
        return;
      }
      // Sólo el gesto de actualizar permite otro intento. No guarda ni navega.
      const { foto } = resultado;
      borradorEditadoRef.current = true;
      aplicarFotoPropia(foto);
      intentoSeleccionRef.current = null;
      setSeleccionIncierta(false);
      toast(foto.mesa.status === 'open' || foto.mesa.status === 'partially_paid'
        ? t('No pudimos confirmar el guardado. Conservamos tu selección para que reintentes.')
        : t('La mesa cambió. Conservamos tu selección; revísala antes de continuar.'));
    } finally {
      if (identityEpochRef.current.isCurrent(identityEpoch)) {
        listoEnVueloRef.current = false; setBusy(false);
      }
    }
  }

  function solicitudCierreVigente(solicitud: SolicitudCierre): boolean {
    return solicitud.identidad === identidadActualRef.current
      && identityEpochRef.current.isCurrent(solicitud.preparada.identityEpoch)
      && mesaReadEpochRef.current.isCurrent(solicitud.preparada.readEpoch)
      && revisionBorradorRef.current === solicitud.preparada.revision
      && mesaActualRef.current?.code === solicitud.challenge.mesa_code
      && mesaActualRef.current.division_mode === solicitud.challenge.division_mode;
  }

  async function procesarRechazoCierre(
    err: unknown, preparada: PreparacionListo | undefined,
    operacion: SolicitudCierre['operacion'], identidad: string,
  ): Promise<boolean> {
    const failure = extractApiError(err);
    if (!isSelectionClosureRejection(failure.code, failure.status)) return false;
    // Ambos códigos son rechazos SIN escritura, incluso si el body está roto.
    intentoSeleccionRef.current = null; setSeleccionIncierta(false); descartarSolicitudCierre();
    borradorEditadoRef.current = true;
    const rechazo = decodeSelectionClosureRejection(failure.code, failure.status, failure.extra,
      { mesaCode: code, mode: operacion.modo });
    if (preparada?.finalizar) {
      toast(rechazo?.challenge && preparada.mesa.guarantee_mode === false
        ? t('Con esto se cierra la mesa. Toca «Continuar» para confirmarlo.')
        : t('No se guardó tu selección. Revisa la mesa antes de continuar.'), { sobreLaBarra: 'continuar' });
      return true;
    }
    if (!rechazo || !preparada || ejemplo || isGuest || preparada.mesa.guarantee_mode !== false) {
      toast(t('No pudimos verificar la confirmación de cierre. Revisa tu selección y toca «Continuar» de nuevo.'));
      return true;
    }
    let fotoParaConfirmar = preparada;
    if (rechazo.code === CLOSURE_CHANGED) {
      // Sólo GET: ni reenvío automático ni éxito deducido de un rechazo.
      try {
        const foto = await leerMesaPropia();
        if (!foto || identidadActualRef.current !== identidad
            || !identityEpochRef.current.isCurrent(preparada.identityEpoch)) return true;
        aplicarFotoPropia(foto);
        if (foto.mesa.status !== 'open' && foto.mesa.status !== 'partially_paid') {
          toast(t('La mesa cambió. Conservamos tu selección; revísala antes de continuar.'));
          return true;
        }
        fotoParaConfirmar = { ...preparada, mesa: foto.mesa, readEpoch: foto.readEpoch };
      } catch {
        if (identidadActualRef.current === identidad) toast(t('No pudimos leer tu selección guardada. Reintenta la lectura antes de guardar.'));
        return true;
      }
      toast(t('La mesa cambió. Revisa la selección y confirma de nuevo si quieres cerrarla.'));
    }
    if (rechazo.challenge) {
      const nueva: SolicitudCierre = Object.freeze({ challenge: rechazo.challenge, identidad, operacion,
        preparada: { ...fotoParaConfirmar, selected: new Map(preparada.selected), denominators: new Map(preparada.denominators) } });
      if (solicitudCierreVigente(nueva)) { solicitudCierreRef.current = nueva; setSolicitudCierre(nueva); }
    }
    return true;
  }

  function confirmarCierreSeleccion(): void {
    const solicitud = solicitudCierreRef.current;
    if (!solicitud || busy || propinaGuardando) return;
    descartarSolicitudCierre(); // Consume antes del await: doble toque no duplica el pedido.
    if (!solicitudCierreVigente(solicitud) || !closureDeadlineValid(solicitud.challenge.valid_until, Date.now())) {
      toast(t('La confirmación venció. Revisa tu selección y toca «Continuar» de nuevo.'));
      return;
    }
    void goToPay(solicitud.preparada, solicitud);
  }

  async function goToPay(preparada?: PreparacionListo, cierre?: SolicitudCierre) {
    if (intentoSeleccionRef.current || busy || propinaGuardando) return;
    // La rama de pagos conserva su camino. Con el corte sólo escribe una foto
    // que salió del callsite real de Listo y sigue perteneciendo a esta época.
    if (!CORTE.allowsPay && (!preparada
        || !identityEpochRef.current.isCurrent(preparada.identityEpoch)
        || !mesaReadEpochRef.current.isCurrent(preparada.readEpoch)
        || revisionBorradorRef.current !== preparada.revision)) return;
    if (cierre && !solicitudCierreVigente(cierre)) return;
    const mesaDeLaVista = preparada?.mesa ?? mesaActualRef.current;
    if (!mesaDeLaVista) return;
    const mesa = mesaDeLaVista;
    const selected = preparada?.selected ?? seleccionRef.current;
    const selectedDenominators = preparada?.denominators ?? denominadoresRef.current;
    const identityEpoch = identityEpochRef.current.capture();
    const identidad = identidadActualRef.current;
    const vigente = () => identityEpochRef.current.isCurrent(identityEpoch)
      && identidadActualRef.current === identidad;
    const revision = preparada?.revision ?? revisionBorradorRef.current;
    const alGuardar = preparada?.alGuardar && (() => {
      // La intención de navegar pertenece al borrador que la persona confirmó.
      if (vigente() && revisionBorradorRef.current === revision) preparada.alGuardar?.();
    });
    /**
     * 🔴 **D-R8 · dónde termina el recorrido con el corte, y por qué el lock
     * ahora SÍ ocurre.**
     *
     * El tramo anterior cortaba ANTES de `lockItems`, con un motivo que era
     * correcto entonces: *un lock sin pago detrás es un ítem reservado diez
     * minutos para nadie*. **Ese motivo ya no aplica**: el dueño publica
     * `item_lock_seconds: null` con el dinero apagado, o sea que en este modo la
     * reserva NO vence. Sin vencimiento, el lock deja de ser un ítem secuestrado
     * y pasa a ser lo único que hace verdadera la promesa que ve la persona —
     * «tu selección queda registrada».
     *
     * Así que con el corte se reserva y se vuelve al detalle; sin él, se
     * reserva y se sigue al pago, como siempre. Lo que **nunca** ocurre es
     * llegar a `pay` con el corte activo: eso lo cierra `allowsPay` abajo.
     */
    setAvisoGuardado(null);
    setError(null);
    if (mesa.division_mode === 'consumo') {
      if (selected.size === 0) {
        // D845 · ya registrado y sin nada nuevo: se confirma en la mesa.
        // Sin nada registrado, la vista explica qué falta antes de llegar acá.
        if (mesa.items.some((i) => i.my_bps > 0 && i.status !== 'paid')) confirmarGuardado(undefined, alGuardar);
        return;
      }
      const request = cierre?.operacion.modo === 'consumo' ? cierre.operacion.request : freezeSelectionRequest({
        items: [...selected.entries()].map(([item_id, fraction_bps]): LockFractionRequest => {
          const denominator = selectedDenominators.get(item_id);
          return denominator === undefined ? { item_id, fraction_bps } : { item_id, fraction_denominator: denominator };
        }),
      });
      setBusy(true);
      try {
        // El segundo pedido conserva exactamente los ítems del que fue rechazado.
        const requests = request.items;
        if (!CORTE.allowsPay) intentoSeleccionRef.current = { modo: 'consumo', selected: new Map(selected), revision, alGuardar };
        const r = await api.lockItems(code, requests, guestToken, cierre ? selectionClosureConfirmation(cierre.challenge) : undefined);
        if (!vigente()) return;
        intentoSeleccionRef.current = null; setSeleccionIncierta(false); borradorEditadoRef.current = false;
        registrarPrimeraMesa();
        setLockTokens([r.lock_token]);
        // F-2 (decisión 80) · la última selección cerró la mesa: el dueño lo dice
        // en esta misma respuesta (`mesa_status`), y se muestra en vez de volver
        // mudo al Inicio.
        if (cerroPorSeleccion(r)) {
          setSelected(new Map()); setSelectedDenominators(new Map());
          setCierrePropio(true);
          if (alGuardar) alGuardar();
          else reload();
          return;
        }
        // Con el corte la selección queda registrada y el recorrido termina acá:
        // se recarga para que «Mis ítems» muestre lo tomado, y no se abre `pay`.
        //
        // AF-25 · y la selección LOCAL se vacía: desde acá lo elegido vive en el
        // dueño (`my_bps`) y la fila lo muestra como «Lo elegiste», con «Soltar».
        // Antes quedaba marcada con un selector de porción vacío y «Tu parte:
        // $0.00», porque lo que quedaba libre del ítem ya era 0 (medido).
        //
        // D845 · el lock confirmado recarga la mesa y muestra el aviso de éxito.
        if (!CORTE.allowsPay) {
          setSelected(new Map());
          setSelectedDenominators(new Map());
          confirmarGuardado(undefined, alGuardar);
          return;
        }
        setView('pay');
      } catch (err) {
        if (!vigente()) return;
        if (!CORTE.allowsPay && await procesarRechazoCierre(err, preparada, { modo: 'consumo', request }, identidad)) return;
        if (!vigente()) return;
        const { code: ec, extra, status } = extractApiError(err);
        if (!CORTE.allowsPay && !rechazoDefinitivoSeleccion(ec, status)) {
          setSeleccionIncierta(true);
          if ((await reconciliarSeleccion()).estado !== 'confirmada' && vigente()) toast(t('No pudimos reservar lo que elegiste'));
          return;
        }
        intentoSeleccionRef.current = null;
        if (esInvitacionNoAceptada(err)) {
          setInvitacionPendiente(true);
        } else if (ec === 'fraction_not_available') {
          const rem = typeof extra.remaining_bps === 'number' ? extra.remaining_bps : 0;
          toast(rem > 0 ? t('De ese plato queda solo {0}', bpsLabel(rem)) : t('Ese plato ya está completo'));
          const itemId = typeof extra.item_id === 'string' ? extra.item_id : null;
          if (itemId) {
            const next = new Map(selected);
            next.delete(itemId);
            seleccionRef.current = next;
            setSelected(next);
            const nextDenominators = new Map(selectedDenominators);
            nextDenominators.delete(itemId);
            denominadoresRef.current = nextDenominators;
            setSelectedDenominators(nextDenominators);
          }
          reload();
        } else if (ec === 'item_already_locked' || ec === 'item_already_paid') {
          toast(t('Alguien ya tomó uno de esos consumos'));
          const itemId = typeof extra.item_id === 'string' ? extra.item_id : null;
          if (itemId) {
            const next = new Map(selected);
            next.delete(itemId);
            seleccionRef.current = next;
            setSelected(next);
            const nextDenominators = new Map(selectedDenominators);
            nextDenominators.delete(itemId);
            denominadoresRef.current = nextDenominators;
            setSelectedDenominators(nextDenominators);
          }
          reload();
        } else if (ec === 'original_participants_unknown') {
          toast(t('Esta mesa no guardó el número original de personas. Actualiza para usar las porciones disponibles de siempre.'));
          setSelectedDenominators(new Map());
          reload();
        } else if (ec === 'fraction_denominator_exceeds_original'
            || ec === 'fraction_not_allowed_for_original_participants'
            || ec === 'fraction_denominator_consumo_only') {
          toast(t('Esa porción no es válida para esta mesa.'));
          reload();
        } else {
          toast(t('No pudimos reservar lo que elegiste'));
        }
      } finally {
        if (vigente()) setBusy(false);
      }
    } else {
      // Partes iguales (H-14, auditoría 2026-08-06): marcar lo consumido es
      // INFORMACIÓN para el restaurante — la propia pantalla dice "no cambia
      // lo que pagás" — y por eso NO condiciona el pago. El guard viejo
      // (`selected.size === 0 → return`) era el mismo gate contradictorio que
      // el `disabled` de la barra, en su segundo lugar. El contrato acompaña:
      // `payMesa` acepta una declaración vacía vía `item_ids: []`.
      //
      // Con el corte no hay pago al que ir y en igualdad no hay lock que
      // registrar —la declaración es informativa—: el recorrido termina donde
      // está, sin abrir una pantalla de cobro que no puede cobrar.
      if (!CORTE.allowsPay) {
        // Decisión 32 · lo guardado sigue igual (ninguna edición desde el último
        // guardado acreditado): «Guardado» lleva a Inicio sin volver a enviar.
        if (preparada?.informativeSaved) { confirmarGuardado('available', alGuardar); return; }
        if (!preparada && (informativeState === 'unsupported' || informativeState === 'idle')) {
          toast(t('Guardar esta selección todavía no está disponible.'));
          return;
        }
        if (!preparada && (informativeState === 'loading')) {
          toast(t('Estamos leyendo tu selección. Intenta de nuevo en un momento.'));
          return;
        }
        if (!preparada && informativeState === 'error') {
          toast(t('No pudimos leer tu selección guardada. Reintenta la lectura antes de guardar.'));
          reload();
          return;
        }
        if (!preparada && (informativeState === 'readonly')) {
          toast(t('Esta mesa ya cerró. Tu selección queda disponible sólo para consulta.'));
          return;
        }
        const request = cierre?.operacion.modo === 'igual' ? cierre.operacion.request : freezeSelectionRequest(replaceInformativeSelectionRequest(selected));
        setBusy(true);
        intentoSeleccionRef.current = { modo: 'igual', selected: new Map(selected), revision, request, alGuardar };
        try {
          const saved = await api.replaceInformativeSelection(code, cierre
            ? { ...request, closure_confirmation: selectionClosureConfirmation(cierre.challenge) } : request);
          if (!vigente()) return;
          intentoSeleccionRef.current = null; setSeleccionIncierta(false);
          confirmarInformativa(saved, revision, alGuardar);
        } catch (err) {
          if (!vigente()) return;
          if (await procesarRechazoCierre(err, preparada, { modo: 'igual', request }, identidad)) return;
          if (!vigente()) return;
          const failure = extractApiError(err);
          if (!rechazoDefinitivoSeleccion(failure.code, failure.status)) {
            setSeleccionIncierta(true);
            if ((await reconciliarSeleccion()).estado !== 'confirmada' && vigente()) {
              toast(t('No pudimos confirmar el guardado. Conservamos tu selección para que reintentes.'));
            }
            return;
          }
          // Un rechazo definitivo no se convierte en éxito porque otra
          // pestaña haya guardado el mismo contenido. Se conserva el borrador.
          intentoSeleccionRef.current = null;
          if (esInvitacionNoAceptada(err)) { setInvitacionPendiente(true); return; }
          if (failure.status === 404) setInformativeState('unsupported');
          if (failure.code === 'informative_fraction_exceeds_item') {
            const rem = typeof failure.extra.remaining_bps === 'number' ? failure.extra.remaining_bps : 0;
            toast(rem > 0 ? t('De ese plato queda solo {0}', bpsLabel(rem)) : t('Ese plato ya está completo'));
            const itemId = typeof failure.extra.item_id === 'string' ? failure.extra.item_id : null;
            if (itemId) {
              const next = new Map(selected); next.delete(itemId);
              const nextDenominators = new Map(selectedDenominators); nextDenominators.delete(itemId);
              seleccionRef.current = next; denominadoresRef.current = nextDenominators;
              setSelected(next); setSelectedDenominators(nextDenominators);
            }
            refrescarMesa(); return;
          }
          toast(failure.status === 404
            ? t('Guardar esta selección todavía no está disponible.')
            : failure.code === 'informative_selection_read_only'
              ? t('La mesa ya cerró. Conservamos tu selección local sin reemplazar la guardada.')
              : failure.code === 'fraction_not_allowed_for_original_participants'
                ? t('Esa porción no es válida para esta mesa.')
                : failure.code === 'original_participants_unknown'
                  ? t('Esta mesa no guardó el número original de personas. Actualiza para usar las porciones disponibles de siempre.')
                  : t('No pudimos confirmar el guardado. Conservamos tu selección para que reintentes.'));
        } finally {
          if (vigente()) setBusy(false);
        }
        return;
      }
      setView('pay');
    }
  }

  /** Comprobante en texto plano para enviar/descargar (contabilidad). */
  function receiptText(): string {
    if (!mesa || !result) return '';
    return [
      t('Comprobante PayMe'),
      t('Restaurante: {0}', mesa.restaurant.name),
      t('Mesa: {0}', code),
      t('Fecha: {0}', new Date().toLocaleString('es-MX')),
      t('Método: {0}', result.methodLabel),
      // Connect: con tarjeta el comercio es el restaurante (con saldo, PayMe).
      ...(result.chargedByRestaurant
        ? [
            t('Cobrado por: {0}', mesa.restaurant.name),
            ...(result.statementDescriptor
              ? [t('En tu resumen de tarjeta: {0}', result.statementDescriptor)]
              : []),
          ]
        : []),
      t('{0}: {1}', mesa.division_mode === 'igual' ? t('Mi parte') : t('Mis consumos'), formatMXN(result.itemsAmount)),
      // 🔴 BLOQUEANTE 2 DE CODEX (2026-08-20), y era mío: al arreglar la fila de
      // propina de la VISTA no miré las superficies vecinas del mismo dato.
      // Acá seguía saliendo `Propina (al mesero)` fijo — incluso sin mesero
      // atribuido y con propina CERO—, así que **la misma operación se contaba
      // distinto en pantalla que en el papel que la persona manda o guarda**.
      // Ahora las tres superficies usan LA MISMA función pura del rótulo y la
      // MISMA regla de omisión, y hay un caso que lo fija.
      ...(() => {
        const r = filaPropina(result.tip, { pct: result.tipPct, nombre: result.tipToName });
        return r ? [t('{0}: {1}', t(r.clave, ...r.args), formatMXN(result.tip))] : [];
      })(),
      t('Total pagado: {0}', formatMXN(result.gross)),
    ].join('\n');
  }

  async function shareReceipt() {
    const text = receiptText();
    try {
      if (navigator.share) {
        await navigator.share({ title: t('Comprobante PayMe'), text });
        return;
      }
      const copied = await writeClipboardText(text);
      toast(copied
        ? t('Comprobante copiado ✓')
        : t('No se pudo copiar: tu navegador no habilitó el portapapeles'));
    } catch {
      // el usuario canceló el share del sistema: no es un error
    }
  }

  function downloadReceipt() {
    const blob = new Blob([receiptText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comprobante-payme-${code}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  /**
   * B-06: el scope crudo conserva el CONTENIDO completo para direccionar los
   * artefactos en memoria. El índice durable NO sale de este raw: serializa por
   * actor + `mesa_pay:<code>` y el fingerprint del journal detecta un payload
   * distinto bajo la misma intención para fallar cerrado. Mismo payload = mismo
   * replay, aunque el usuario haya recargado o salido y vuelto.
   *
   * Va `cardChoice` y NO el `pm_`: el pm_ de una tarjeta tipeada se genera
   * dentro de doPay y se cachea BAJO este scope, así que el reintento recupera
   * el mismo y el hash del backend no se mueve. Meterlo acá sería circular.
   *
   * `lock_tokens` y la fuente quedan afuera a propósito: el contrato G-37
   * publica que los intentos nuevos usan `mesa_pay` v2; la fuente ganadora se
   * sella durablemente fuera del hash. El raw de UI sigue incluyéndola sólo
   * para direccionar artefactos efímeros, no para definir identidad durable.
   */
  const rawContentScope = useMemo(() => {
    // v2.68: los dos modos transportan `items`. En consumo los bps son dinero;
    // en igualdad son una declaración separada, pero en ambos casos forman
    // parte del request y por eso deben entrar al fingerprint sin pérdida.
    const sel = [...selected.entries()].map(([id, bps]) => `${id}:${bps}`).sort().join(',');
    // §1.5 bis: el token sale del MISMO payload que se manda, no del estado de
    // la UI. Las formas `b<bps>` y `c<centavos>` no se mueven.
    const tipToken = tipScopeToken(tipPayloadFor(tip, tipCents));
    return `pay:${code}|${payType}|${cardChoice}|${sel}|${tipToken}|${staffId ?? '-'}`;
  }, [code, selected, tip, tipCents, payType, cardChoice, staffId]);
  const contentScope = actor ? scopeForActor(actor, rawContentScope) : '';

  /**
   * Intento sin confirmar (error ambiguo). Mientras exista, el pago queda
   * CONGELADO en ese scope: no se puede cambiar nada y el único camino es
   * reintentar el mismo pago, que el backend replaya en vez de re-cobrar.
   */
  const payArea = actor ? scopeForActor(actor, `pay:${code}`) : '';
  const [frozen, setFrozen] = useState<UnconfirmedAttempt | null>(null);
  /**
   * El INTENTO congelado, no su scope. `frozenRef` guarda el scope (un string)
   * y es otra cosa: usarla para decidir la atribución visual habría comparado
   * la cosa equivocada. Existe porque el efecto que carga tarjetas corre antes
   * de esta declaración y necesita el valor vigente, no el del primer render.
   */
  const frozenAttemptRef = useRef<UnconfirmedAttempt | null>(null);
  useEffect(() => { frozenAttemptRef.current = frozen; }, [frozen]);
  /**
   * 🔴 P2-① · COORDINACIÓN DE LAS DOS PROMESAS, porque la regla de atribución
   * cerraba por ESTADO y no por TIEMPO.
   *
   * `getPaymentMethods()` y `readUnconfirmed()` corren en efectos distintos y
   * **no tienen orden garantizado**. Si las tarjetas resolvían primero, el
   * journal todavía no había dicho «hay un replay» y la pantalla
   * preseleccionaba la default — la misma atribución falsa que AF-05 vino a
   * cerrar, sólo que por una ventana temporal en vez de por lógica.
   *
   * ⚠️ **Mi guarda de AF-05 no lo vio porque en tests el orden era el
   * inverso**: el fixture no producía el caso. Por eso los tests nuevos
   * FUERZAN los dos órdenes en vez de dejarlos al azar del runner.
   *
   * La coordinación no es esperar: **el que termina último aplica**. Así no
   * importa quién gane la carrera, y no se agrega latencia al caso normal.
   */
  const journalResueltoRef = useRef(false);
  /**
   * 🔴 P2 DE LA TERCERA VUELTA · LA VENTANA SE CIERRA, NO SE LIMPIA DESPUÉS.
   *
   * `atribucionInicial()` contesta **cuál tarjeta al entrar**, y eso estaba
   * bien — pero **nadie gobernaba la elección HUMANA hecha durante la
   * ventana**. Si las tarjetas resolvían con el journal pendiente, la persona
   * podía elegir una guardada; cuando después aparecía el replay, la regla
   * devolvía `null` y **no limpiaba esa elección**: la pantalla seguía
   * atribuyendo una tarjeta mientras el reintento enviaba otra.
   *
   * Limpiar después sería peor: la app le sacaría de las manos algo que la
   * persona acaba de tocar. **Mientras no se sepa si hay replay no existe
   * elección legítima**, así que el selector no se ofrece. Es un instante, y
   * el estado honesto es «todavía no sé», no «elegí lo que quieras y después
   * te lo cambio».
   */
  const [journalPendiente, setJournalPendiente] = useState(true);
  useEffect(() => { setJournalPendiente(true); }, [guestToken, code]);
  const defaultCandidatoRef = useRef<string | null>(null);
  const aplicarAtribucion = useCallback(() => {
    // Las dos condiciones de UI —tipeando una tarjeta nueva, o pago ya en
    // vuelo— son de este componente. La REGLA está en `atribucionInicial`, que
    // es la que prueban los tests: acá no se decide, se aplica.
    if (!cardStateRef.current.empty || payStartedRef.current) return;
    const elegida = atribucionInicial({
      journalResuelto: journalResueltoRef.current,
      defaultCandidato: defaultCandidatoRef.current,
      frozen: frozenAttemptRef.current,
    });
    if (elegida) setCardChoice(elegida);
  }, []);
  useEffect(() => {
    // Identidad o mesa nuevas: la carrera se corre otra vez desde cero.
    journalResueltoRef.current = false;
    defaultCandidatoRef.current = null;
  }, [guestToken, code]);
  useEffect(() => {
    if (!payArea) return;
    let alive = true;
    const identityEpoch = identityEpochRef.current.capture();
    void readUnconfirmed(payArea, `mesa_pay:${code}`)
      .then((attempt) => {
        if (!alive || !identityEpochRef.current.isCurrent(identityEpoch)) return;
        setFrozen(attempt);
        // El ref se actualiza ACÁ y no por el efecto de `frozen`: ese efecto
        // corre en el commit siguiente, y para entonces la carrera ya se
        // resolvió con el valor viejo.
        frozenAttemptRef.current = attempt;
        journalResueltoRef.current = true;
        setJournalPendiente(false);
        aplicarAtribucion();
        if (attempt?.reconciliationRequired) {
          setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
        }
      })
      .catch(() => {
        if (!alive || !identityEpochRef.current.isCurrent(identityEpoch)) return;
        // 🔴 Un journal ilegible NO habilita la atribución: si no se pudo leer,
        // no se sabe si hay replay, y en la duda no se afirma una tarjeta.
        // `journalResueltoRef` queda en false a propósito.
        setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
      });
    return () => { alive = false; };
  }, [payArea, code, aplicarAtribucion]);
  useEffect(() => { setFrozen(null); }, [guestToken, code]);
  const frozenScope = frozen?.scope ?? null;
  /**
   * 🔴 EL PREDICADO ÚNICO DE LA SELECCIÓN (P27, quinta vuelta).
   *
   * La ventana tiene **DOS estados que la cierran**, y son distintos:
   *   · `journalPendiente` — *«todavía no sé si hay replay»*
   *   · `frozenScope`      — *«sé que hay uno, y el reenvío manda su cuerpo»*
   *
   * Le pasé a `CardField` **sólo la primera**, así que cuando el journal
   * resolvía **EN frozen** la primera se apagaba, la segunda nunca le llegaba,
   * y el SDK volvía a habilitar el campo: con cero tarjetas guardadas la
   * persona podía tipear otra **mientras el aviso decía que el método no se
   * puede cambiar y `doPay()` reenviaba el cuerpo original sin mirarla**.
   *
   * Es la clase de la proyección: **la superficie especial recibió una copia
   * parcial del predicado en vez del predicado.** Por eso ahora hay UNO solo y
   * todas lo consumen — `CardField` deja de tener llave propia.
   */
  const seleccionBloqueada = journalPendiente || !!frozenScope;
  /**
   * §1.5 bis · «hay entre qué elegir y nadie eligió». La REGLA vive en
   * `tarjetaElegida.ts` —pura y probada aparte—; acá sólo se aplica.
   */
  const metodoPendiente = metodoSinElegir(payType, cards.length, cardChoice);
  /**
   * Qué dice la fila cuando SÍ hay elección: la guardada, o «Usar otra
   * tarjeta» si se eligió tipear una. `null` = no hay nada que nombrar —ni
   * porque no eligió, ni porque no hay guardadas—, y entonces la fila vuelve
   * a su rótulo genérico.
   *
   * 🔴 Se calcula UNA vez. Antes el `cards.find(...)` estaba escrito TRES
   * veces en la misma expresión, con dos `!` de por medio.
   */
  const tarjetaElegidaTexto = ((): string | null => {
    if (cardChoice === 'new') return t('Usar otra tarjeta');
    const guardada = cards.find((c) => c.id === cardChoice);
    return guardada ? t('{0} ···· {1}', guardada.bank_name ?? guardada.brand, guardada.last_four) : null;
  })();
  const tarjetaElegida = cardChoice === 'new' ? null : (cards.find((c) => c.id === cardChoice) ?? null);
  const cardRailAvailable = canUseCardRail(moneyRail, !!frozenScope);
  // La decisión vive en `freezeMachine.ts`, que sí tiene cobertura: acá sólo
  // se consume. Antes era lógica inline sin un solo test.
  const frozenRequiresReconciliation = requiresReconciliation(frozen);
  const payScope = frozenScope ?? contentScope;
  const frozenRef = useRef(frozenScope);
  frozenRef.current = frozenScope;

  /**
   * §1.5 bis · falta elegir la propina, y hay dónde hacerlo.
   *
   * 🔴 Las dos exclusiones no son detalles:
   * - **Selector caído** (`tipSelectorFailed`): el acta manda que el cobro
   *   continúe. Pedir una elección sin control dónde hacerla es encerrar a la
   *   persona con la tarjeta en la mano.
   * - **Pago congelado** (B-06): la propina ya viajó dentro de la clave de
   *   idempotencia de ese intento. Pedir que se elija de nuevo sería pedir
   *   cambiar algo que ya no se puede cambiar — el selector va `disabled`.
   */
  const tipPending = !tipChosen && !tipSelectorFailed && !frozenScope;

  /** Agregado informativo del principal; nunca prueba qué intento concreto llegó. */
  const mySlotsTaken = mesa?.division_slots?.filter((s) => s.claimed_by_me).length ?? 0;

  /**
   * N-08 · cruce invitado↔autenticado. La misma persona en la misma mesa por
   * las dos puertas obtenía journal virgen y key nueva; en división igual eso
   * es un segundo casillero, o sea doble cobro.
   *
   * `claimed_by_me` no lo detecta: el backend lo computa por identidad (hash
   * del token de invitado vs `user_id`), así que también ve dos personas. La
   * evidencia posible sin cambiar contrato es local a este dispositivo.
   *
   * NO bloquea —pagar varias partes es legítimo y el guard
   * un-usuario-un-casillero está vetado por acta—: exige una confirmación
   * explícita para que sea una decisión y no un accidente.
   */
  const [crossActor, setCrossActor] = useState(false);
  const [crossActorAcknowledged, setCrossActorAcknowledged] = useState(false);
  const [showExtraPartConfirm, setShowExtraPartConfirm] = useState(false);
  useEffect(() => {
    if (!payArea) return;
    let alive = true;
    void crossActorIntentExists(payArea, `mesa_pay:${code}`)
      .then((exists) => alive && setCrossActor(exists))
      .catch(() => alive && setCrossActor(true));
    return () => { alive = false; };
  }, [payArea, code]);
  useEffect(() => { setCrossActorAcknowledged(false); setShowExtraPartConfirm(false); }, [guestToken, code]);

  const freezePay = useCallback(
    (scope: string, handle: MonetaryIntentHandle, payload?: unknown) => {
      if (!payArea) throw new Error('money_actor_unavailable');
      try {
        markUnconfirmed(payArea, scope, handle, payload);
        setFrozen({ actor: scope.split('::')[0], scope, handle, ...(payload !== undefined && { payload }) });
      } catch (error) {
        if (extractApiError(error).code !== 'monetary_family_reconciliation_required') throw error;
        setFrozen({ actor: scope.split('::')[0], scope, handle, reconciliationRequired: true });
      }
    },
    [payArea],
  );
  const unfreezePay = useCallback((handle: MonetaryIntentHandle) => {
    if (!payArea) return;
    clearUnconfirmed(payArea, handle);
    setFrozen((current) => current && current.handle.key === handle.key && current.handle.generation === handle.generation ? null : current);
  }, [payArea]);

  /**
   * N-07 · SALIDA del intento congelado. Antes no existía ninguna: sin payload
   * en memoria —tras un reload o el back del navegador— el pago quedaba
   * bloqueado para siempre.
   *
   * No hay TTL ni desbloqueo automático. Se consulta la EVIDENCIA AUTORITATIVA
   * del backend (`claimed_by_me` sobre los casilleros, o mis ítems pagados) y
   * recién con eso se cierra el intento:
   *  - si el pago llegó, se informa y se cierra sin cobrar nada;
   *  - si no llegó, se pide una confirmación explícita antes de liberar, porque
   *    el intento siguiente será un cobro nuevo.
   */
  const [reconciling, setReconciling] = useState(false);
  const [reconcileVerdict, setReconcileVerdict] = useState<'landed' | 'absent' | null>(null);

  const checkReconciliation = useCallback(async () => {
    if (!frozen || !payArea) return;
    setReconciling(true);
    setError(null);
    try {
      const fresh = await api.getMesa(code, guestToken);
      setMesa(fresh.mesa);
      const landed = paymentLanded(fresh.mesa);
      if (landed) {
        await reconcileMonetaryIntent(frozen.scope, `mesa_pay:${code}`, frozen.handle);
        setFrozen(null);
        setReconcileVerdict(null);
        toast(t('Ese pago ya está registrado ✓'));
      } else {
        // No se libera solo: el usuario tiene que decidirlo viendo el aviso.
        setReconcileVerdict('absent');
      }
    } catch {
      setError(t('No pudimos consultar el estado de la mesa. Prueba de nuevo en un momento.'));
    } finally {
      setReconciling(false);
    }
  }, [frozen, payArea, code, guestToken, toast]);

  const releaseAfterReconciliation = useCallback(async () => {
    if (!frozen) return;
    setReconciling(true);
    try {
      await reconcileMonetaryIntent(frozen.scope, `mesa_pay:${code}`, frozen.handle);
      setFrozen(null);
      setReconcileVerdict(null);
      setError(null);
      toast(t('Listo: puedes pagar de nuevo'));
    } catch {
      setError(t('No pudimos cerrar ese intento. Sigue bloqueado por seguridad.'));
    } finally {
      setReconciling(false);
    }
  }, [frozen, code, toast]);

  // `claimed_by_me` es un agregado del principal, no identifica qué intento
  // pagó. Otro dispositivo puede aumentarlo mientras ESTE POST sigue ambiguo;
  // por eso nunca terminaliza ni descongela el journal local.

  /**
   * Respuesta del pago (nueva o REPLAY idempotente): 3DS, reembolsado y
   * comprobante. Vive aparte porque el reintento congelado la comparte, y los
   * datos del comprobante salen del CUERPO que se mandó, no del estado de la
   * pantalla — tras una recarga ese estado ya no existe.
   */
  async function handlePayResponse(r: PayMesaResponse, scope: string, intent: MonetaryIntentHandle, body: PayMesaRequest) {
    // El comprobante se deriva del CUERPO, que es lo único que sobrevive a un
    // remount. Se calcula una sola vez, acá arriba, para que no haya dos
    // caminos que puedan divergir.
    const metaPropina = metadatosDelBody(body, mesa?.active_staff);
    const payKind = body.payment_type;
    const savedCard = body.payment_method_id
      ? (cards.find((c) => c.id === body.payment_method_id) ?? null)
      : null;
    // Acá vivía `savingNewCard`, que sólo alimentaba el aviso de guardado
    // omitido — retirado con el cierre de G-11 (v2.46.0).
    // El pago con tarjeta puede volver en `requires_action`: ahí el banco
    // pide 3DS y hay que confirmarlo con Stripe.js antes de dar por hecho el
    // cobro. Sin esto el usuario vería "pagado" con el cobro sin confirmar.
    // El REPLAY idempotente devuelve la fila cruda del attempt: el secreto
    // se llama `stripe_client_secret` y no trae `requires_action` (se deriva
    // del status). Sin tolerar ese shape, un replay en 3DS saltaba el
    // desafío del banco y pintaba "pagado" con el cobro sin confirmar.
    const at = r.attempt;
    const clientSecret = at.client_secret ?? at.stripe_client_secret;
    const needsAction = at.requires_action ?? at.status === 'requires_action';
    // B-06: un replay puede traer un pago YA REEMBOLSADO. El backend
    // devuelve 200 con status 'refunded' a propósito (un 409 nos haría
    // rotar la clave y RE-COBRAR el reembolso). Se trata por el status.
    if (at.status === 'refunded') {
      // El intento quedó resuelto (se cobró y se devolvió). Marcar terminal
      // no emite red: solo permite que una acción posterior y explícita del
      // usuario adquiera otra generación con una clave distinta.
      await completeMonetaryIntent(scope, `mesa_pay:${code}`, intent);
      unfreezePay(intent);
      setRefundedNotice(true);
      setError(t('Ese pago se cobró y después te lo reembolsaron. No volvimos a cobrarte.'));
      setBusy(false);
      reload();
      return;
    }
    if (needsAction && clientSecret) {
      // v2.24 (Connect · direct charge): si el intent vive en la cuenta del
      // restaurante, Stripe.js DEBE inicializarse con esa cuenta o el 3DS es
      // inconfirmable. Ausente es contrato incompleto: el owner falla cerrado.
      const confirmed = await confirmCardPayment(clientSecret, at.connected_account_id);
      if (!confirmed.ok) {
        if (confirmed.definitive) {
          // El banco rechazó: el intento murió y el backend liberó lo tomado.
          await completeMonetaryIntent(scope, `mesa_pay:${code}`, intent);
          unfreezePay(intent);
          setError(confirmed.error);
        } else {
          // Se cayó la red durante el 3DS: el banco pudo haber autorizado
          // igual. Se congela; el reintento replaya en vez de re-cobrar.
          freezePay(scope, intent, body);
          setError(t('Se cortó la conexión mientras el banco confirmaba. No reintentes con otro método: toca "Reintentar el pago sin confirmar".'));
        }
        setBusy(false);
        reload();
        return;
      }
      // La aprobación de Stripe no acredita sola el pago en PayMe. Esperamos
      // el estado del backend y conservamos key/payload mientras tanto.
      freezePay(scope, intent, body);
      setError(t('Tu banco aprobó la operación; todavía estamos confirmando el pago. Reintenta esta misma confirmación, sin cambiar el método.'));
      setBusy(false);
      reload();
      return;
    }
    const outcome = mesaPaymentOutcome(at.status);
    if (outcome === 'definitive') {
      await completeMonetaryIntent(scope, `mesa_pay:${code}`, intent);
      unfreezePay(intent);
      setError(t('Ese pago no prosperó. Puedes iniciar uno nuevo.'));
      setBusy(false);
      reload();
      return;
    }
    if (outcome !== 'success') {
      // pending/requires_action/processing, shapes incompletos y estados
      // nuevos no son acreditación. Se conserva el intento para reconciliar.
      freezePay(scope, intent, body);
      setError(t('Estamos confirmando este pago. No inicies otro ni cambies el método hasta que se resuelva.'));
      setBusy(false);
      reload();
      return;
    }
    const methodLabel =
      payKind === 'wallet'
        ? 'Saldo PayMe'
        : payKind === 'apple_pay'
          ? t('Apple Pay')
          : payKind === 'google_pay'
            ? t('Ⓖ Google Pay')
            : `${savedCard ? t('{0} ···· {1}', savedCard.bank_name ?? savedCard.brand, savedCard.last_four) : t('Tarjeta')}`;
    setResult({
      // Exacto del server: la fracción completadora puede ajustar ±1¢.
      itemsAmount: r.attempt.gross_amount_cents - (r.attempt.tip_cents ?? body.tip_cents ?? tipCents),
      tip: r.attempt.tip_cents ?? body.tip_cents ?? tipCents,
      gross: r.attempt.gross_amount_cents,
      methodLabel,
      // v2.24: "Cobrado por el restaurante" es cierto SOLO en el riel
      // DIRECTO. En el de plataforma cobra PayMe — afirmarlo siempre era
      // mentirle al comensal en el 99% de los pagos de hoy.
      chargedByRestaurant: payKind !== 'wallet' && !!r.attempt.connected_account_id,
      statementDescriptor: r.attempt.statement_descriptor ?? null,
      // 🔴 P2-② · SALEN DEL BODY QUE VIAJÓ, no del estado visual.
      //
      // Acá decía «se capturan al pagar porque `tip` y `staffId` se resetean».
      // Era la mitad correcta del razonamiento: **en un replay tras remount el
      // estado visual es NUEVO** —la selección arranca vacía— y el cuerpo que
      // se reenvía es el ORIGINAL. Capturar «al pagar» seguía siendo capturar
      // del lugar equivocado: el importe salía bien —lo devuelve el server—
      // pero el porcentaje y el mesero se perdían, y vista, compartir y
      // descargar quedaban **uniformemente incorrectos**. Uniformes y mal es
      // peor que divergentes: no hay dos superficies que se contradigan.
      tipPct: metaPropina.pct,
      tipToName: metaPropina.nombre,
    });
    // Intento completado: el próximo pago de esta mesa (otra parte, otro
    // plato) es una intención NUEVA y necesita clave nueva.
    await completeMonetaryIntent(scope, `mesa_pay:${code}`, intent);
    unfreezePay(intent);
    setView('confirm');
    setBusy(false);
    // El comprobante dice si la mesa quedó completa: se lee la mesa ya con este pago.
    reload();
  }

  async function doPay() {
    if (!mesa) return;
    if (!payInFlightRef.current.tryEnter()) return;
    // B-06: el scope se CONGELA acá. Si algo lo mueve mientras el pago vuela
    // (una respuesta tardía de /payment-methods, un re-render), la clave que
    // se conserva para el reintento sigue siendo la de ESTE intento.
    const scope = payScope;
    /**
     * 🔴 P3 · LA PUERTA VA PRIMERO Y ES UNA SOLA.
     *
     * Acá había DOS cortes —actor y reconciliación— **antes** de llamar a
     * `payGate`, y más abajo la llamada real. Con cortes previos la primitiva
     * no era la autoridad: era la tercera opinión, y la que los tests cubrían.
     * Ahora **nada decide sobre el cobro antes que ella**.
     *
     * El copy sigue siendo el específico de cada caso: unificar la DECISIÓN no
     * significa unificar lo que se le dice a la persona.
     */
    const puerta = payGate({
      // 🔴 P23-AF-04 · LA VENTANA SE ADJUDICA ACÁ, EXPLÍCITAMENTE.
      //
      // No cobraba de más —el journal durable frenaba— **pero eso era una
      // inferencia de seguridad, no una decisión**: la puerta no sabía nada de
      // la ventana. Con el journal pendiente **no se sabe si hay un replay**,
      // así que iniciar un pago sería emitir una clave sin saber si ya hay una
      // viva. Se trata como falta de actor: no hay identidad monetaria
      // resuelta todavía.
      hasActor: !!actor && !!scope && !journalPendiente,
      frozen,
      acknowledged: crossActorAcknowledged,
      crossActorIntent: crossActor,
      mySlotsTaken,
    });
    if (!puerta.allowed) {
      if (puerta.reason === 'no_actor') {
        setError(actorError ? t('No pudimos verificar una identidad segura para este pago.') : t('Preparando una identidad segura para este pago…'));
      } else if (puerta.reason === 'frozen_reconcile') {
        setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
      } else {
        // N-08: no se emite una clave nueva sobre una mesa donde este
        // dispositivo (o esta identidad) ya tiene un pago, sin confirmarlo.
        setError(null);
        setShowExtraPartConfirm(true);
      }
      payInFlightRef.current.leave();
      return;
    }
    // Estrechamiento de tipo, NO una política: `payGate` ya garantizó que hay
    // actor, y `payScope` es no vacío exactamente cuando lo hay. Queda para
    // que TypeScript lo sepa; alcanzarlo sería un defecto de esa equivalencia,
    // no una decisión de producto.
    if (!scope) {
      payInFlightRef.current.leave();
      return;
    }
    /**
     * §1.5 bis · el obligatorio. **No se envía nada** y no se deja a nadie
     * atrapado: el CTA sigue activo —un botón gris se lee como error del
     * sistema, no como "te falta un paso"— y acá se avisa, se lleva el ojo al
     * selector y el borde pulsa una vez. Elegir es un toque, y el 0 % está ahí.
     */
    if (tipPending) {
      toast(t('Elige tu propina para pagar'));
      // `scrollIntoView` es opcional a propósito: si el navegador no lo tiene,
      // el toast y el pulso siguen siendo la señal.
      tipSectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      setTipPulse(true);
      payInFlightRef.current.leave();
      return;
    }
    /**
     * §1.5 bis · EL MÉTODO TAMPOCO SE ADIVINA — y esta es la mitad DURA.
     *
     * 🔴 El `disabled` del CTA no alcanzaría, y acá ni siquiera se usa: esta
     * pantalla ya decidió —y Mati lo ratificó para la propina, dos párrafos
     * arriba— que **un botón gris se lee como error del sistema, no como «te
     * falta un paso»**. Se avisa, se lleva el ojo al selector y el borde pulsa
     * una vez, igual que la propina. Elegir es un toque.
     *
     * Lo que NO puede pasar es que se envíe algo: sin esta guarda, con
     * guardadas y ninguna elegida, `savedCard` da `null` y el envío cae al
     * camino de la tarjeta NUEVA — en mock cobra con un `pm_` inventado que
     * nadie eligió, y en real muere pidiendo datos de un campo que ni siquiera
     * está en pantalla. **La guarda dura es esta, no el botón.**
     *
     * 🔴 `!frozen?.payload` NO es defensivo: sin eso esto TRABA el reintento.
     *
     * Un reintento congelado reenvía `frozen.payload` —el cuerpo original, que
     * ya trae su método— y por eso `cardChoice` no interviene. Pero tras una
     * recarga la pantalla arranca sin selección, así que `metodoPendiente`
     * daría `true` y esta guarda cortaría **la única salida que tiene ese
     * estado**, pidiendo elegir algo que no se va a usar.
     *
     * ⚠️ En Garantía la guarda equivalente SÍ corta el reenvío, y no es una
     * incoherencia: allá, con `not_found`, el reenvío CREA por primera vez y la
     * tarjeta que se manda ES la que respalda la garantía. Acá el cuerpo ya
     * está escrito. **Misma regla, dos consecuencias, porque el reenvío no
     * significa lo mismo en las dos pantallas.**
     */
    if (frenoPorMetodo({ metodoPendiente, frozenTienePayload: !!frozen?.payload })) {
      toast(t('Elige tu método de pago'));
      metodoSectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      setMetodoPulse(true);
      payInFlightRef.current.leave();
      return;
    }
    /**
     * §1.5 bis (2026-08-06) · propina desmedida: > 3× la base del emisor.
     * Chequeo SECUENCIAL — corre después del de "sin elegir", no en su
     * lugar — y NO es el bloqueo que el acta prohíbe: el diálogo siempre
     * tiene "Sí, pagar". Quien quiere dejar una propina enorme a propósito,
     * puede — con un toque más.
     */
    if (mesa && !tipConfirmedRef.current && propinaDesmedida(tipCents, mesa.tip_base_cents)) {
      setShowTipConfirm(true);
      payInFlightRef.current.leave();
      return;
    }
    if (payType === 'card' && !cardRailAvailable) {
      setError(t(CARD_RAIL_UNAVAILABLE_COPY));
      payInFlightRef.current.leave();
      return;
    }
    payStartedRef.current = true;
    setBusy(true);
    setError(null);
    // El cuerpo EXACTO que salió, para poder congelarlo si la respuesta se
    // pierde: el reintento tiene que reenviar esto, no reconstruirlo.
    let sentBody: PayMesaRequest | null = null;
    let intent: MonetaryIntentHandle | null = frozen?.handle ?? null;
    try {
      /**
       * B-06: reintento de un intento CONGELADO. Se manda el MISMO cuerpo que
       * se mandó la primera vez, no uno reconstruido: tras una recarga el
       * estado de la pantalla arranca vacío, y reconstruirlo mandaría otro
       * payload con la misma clave → 409 en bucle, sin salida.
       */
      if (frozen?.payload) {
        const body = frozen.payload as PayMesaRequest;
        intent = frozen.handle;
        sentBody = body;
        await prepareMonetaryRequest(scope, `mesa_pay:${code}`, intent, body);
        const r = await api.payMesa(code, body, guestToken, payExpectationFor(mesa, body), intent);
        await handlePayResponse(r, scope, intent, body);
        return;
      }
      // D4 (v2.16): tarjeta GUARDADA → `payment_method_id` (uuid); tarjeta
      // NUEVA → pm_ desde el Card Element como `stripe_payment_method_id`,
      // con `save_payment_method` según el checkbox.
      const savedCard = payType === 'card' ? (cards.find((c) => c.id === cardChoice) ?? null) : null;
      intent = intent ?? await acquireMonetaryIntent(scope, `mesa_pay:${code}`);
      const idempotencyKey = intent.key;
      let stripePmId: string | null = null;
      let savedPmId: string | null = null;
      let savingNewCard = false;
      if (payType === 'card') {
        if (savedCard) {
          savedPmId = savedCard.id;
        } else if (IS_MOCK) {
          stripePmId = recallPaymentMethod(scope, intent) ?? `pm_mock_nueva_${Date.now().toString(36)}`;
          await rememberPaymentMethod(scope, intent, stripePmId);
          savingNewCard = !isGuest && saveCard;
        } else {
          if (!cardEl) {
            setError(t('Ingresa los datos de la tarjeta para continuar.'));
            setBusy(false);
            return;
          }
          // En un reintento se reusa el pm_ ya tokenizado para no fabricar
          // PaymentMethods huérfanos. G-37 confirma que v2 NO lo hashea; la
          // fuente ganadora queda sellada durablemente fuera del fingerprint.
          const cached = recallPaymentMethod(scope, intent);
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
            await rememberPaymentMethod(scope, intent, stripePmId);
          }
          savingNewCard = !isGuest && saveCard;
        }
      }

      const body: PayMesaRequest = {
          payment_type: payType,
          // IMPORTANTÍSIMO (Mati): también en partes iguales viaja QUÉ consumió
          // cada uno y, desde v2.68, la FRACCIÓN DECLARADA. Es dato separado:
          // el dinero de igualdad sigue saliendo exclusivamente del slot.
          // Ordenados por item_id: el backend v2.25 ya no rompe por orden,
          // pero mandarlos estables nos deja a salvo de una versión vieja.
          ...(selected.size > 0
            ? {
                items: [...selected.entries()]
                  .map(([item_id, fraction_bps]) => ({ item_id, fraction_bps }))
                  .sort((a, b) => a.item_id.localeCompare(b.item_id)),
              }
            : { item_ids: [] }),
          ...(lockTokens.length > 0 && { lock_tokens: lockTokens }),
          // §1.5 bis: el mismo payload del que sale el token del scope. Sin
          // elección sólo se llega acá por el fallback, y ahí va `tip_bps: 0`.
          ...tipPayloadFor(tip, tipCents),
          ...(staffId && { tip_to_staff_id: staffId }),
          ...(stripePmId && { stripe_payment_method_id: stripePmId }),
          ...(savedPmId && { payment_method_id: savedPmId }),
          ...(savingNewCard && { save_payment_method: true }),
          // El pm_ de utilería de Apple/Google Pay es SOLO del mock: contra el
          // backend real haría fallar el clonado a la cuenta conectada (alarma
          // connect_pm_clone_failed) y degradaría el pivote en silencio.
          ...(IS_MOCK &&
            payType !== 'card' &&
            payType !== 'wallet' && { stripe_payment_method_id: 'pm_mock_walletpay' }),
          idempotency_key: idempotencyKey,
      };
      sentBody = body;
      await prepareMonetaryRequest(scope, `mesa_pay:${code}`, intent, body);
      const r = await api.payMesa(code, body, guestToken, payExpectationFor(mesa, body), intent);
      await handlePayResponse(r, scope, intent, body);
    } catch (err) {
      const { code: ec, extra, status } = extractApiError(err);
      // B-06, la decisión central: si el intento MURIÓ (el backend ya liberó
      // el casillero o el ítem), se rota y el reintento arranca de cero. Si
      // el error es AMBIGUO —red caída, respuesta perdida, timeout— se
      // CONSERVA la clave Y se CONGELA el pago: el reintento cae en el replay
      // del backend en vez de cobrar de nuevo, y hasta entonces no se puede
      // cambiar nada (cambiar algo generaría clave nueva = doble cobro).
      const definitivo = shouldRotateOnError(ec, status);
      if (intent && definitivo) {
        await completeMonetaryIntent(scope, `mesa_pay:${code}`, intent);
        unfreezePay(intent);
      }
      if (ec === 'monetary_family_reconciliation_required') {
        setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
      } else if (ec === 'idempotency_key_terminal') {
        // El backend usa 409 tanto para conflicto VIVO como para intento
        // terminal. Este último sí murió: conservar su clave deja al usuario
        // reintentando el mismo 409 para siempre.
        if (intent) {
          await completeMonetaryIntent(scope, `mesa_pay:${code}`, intent);
          unfreezePay(intent);
        }
        setError(t('Ese intento de pago ya no sirve. Prueba de nuevo.'));
        reload();
      } else if (ec === 'monetary_generation_stale') {
        setError(t('Otra pestaña ya cerró este intento. Actualizamos la mesa antes de permitir una nueva acción.'));
        reload();
      } else if (ec === 'idempotency_conflict') {
        // Hay un intento VIVO con otro payload. Rotar acá sería el doble
        // cobro; se congela en el scope que el backend ya conoce.
        if (intent) freezePay(scope, intent, sentBody ?? frozen?.payload);
        setError(t('Tienes un pago sin confirmar en esta mesa. Reintenta ese mismo pago antes de cambiar nada.'));
        reload();
      } else if (ec === 'insufficient_funds') {
        const available = typeof extra.available === 'number' ? extra.available : 0;
        setError(
          // Sin riel saldo, "Cargá saldo" manda a #/cargar, que responde con la
          // pantalla de bloqueo: sería empujar a una ruta muerta.
          walletRailEnabled
            ? `Saldo insuficiente: tienes ${formatMXN(available)} disponibles y necesitas ${formatMXN(gross)}. Carga saldo o paga con tarjeta.`
            : `Saldo insuficiente: tienes ${formatMXN(available)} disponibles y necesitas ${formatMXN(gross)}. Paga con tarjeta.`,
        );
      } else if (ec === 'wallet_requires_auth') {
        setError(
          walletRailEnabled
            ? 'Para pagar con saldo PayMe tienes que iniciar sesión.'
            : t('Ese método de pago no está disponible. Paga con tarjeta.'),
        );
      } else if (ec === 'mesa_not_payable') {
        setError(t('La mesa ya cerró.'));
        reload();
      } else if (ec === 'no_slots_available') {
        setError(t('Ya no quedan partes por pagar en esta mesa.'));
        reload();
      } else if (esInvitacionNoAceptada(err)) {
        // D268 · S-05 · el 403 no cobró nada: primero se acepta la invitación.
        setError(t('Primero acepta la invitación a esta mesa.'));
        setInvitacionPendiente(true);
      } else if (definitivo) {
        // 4xx sin código propio: el backend dijo que NO y ya liberó lo tomado.
        // La clave se rotó arriba, así que reintentar arranca de cero.
        setError(t('No pudimos completar el pago. Revisa la mesa y prueba de nuevo.'));
        reload();
      } else {
        // Error ambiguo (5xx, red, timeout): puede que el cobro SÍ haya salido.
        // Se CONGELA el pago con esta clave: el reintento cae en el replay del
        // backend, y hasta resolverlo no se puede cambiar nada (cualquier
        // cambio generaría clave nueva y cobraría de nuevo). La mesa se
        // recarga solo para mostrar estado; ningún agregado cierra el intento.
        if (intent) freezePay(scope, intent, sentBody ?? frozen?.payload);
        setError(t('No pudimos confirmar el pago. Puede que se haya cobrado igual: reintenta ESTE mismo pago, no armes otro.'));
        reload();
      }
      setBusy(false);
    } finally {
      payInFlightRef.current.leave();
    }
  }

  // ─── Estados de carga / error ────────────────────────────
  // OJO: el invitado NO puede salir a 'home' — navigate() reescribe el hash sin
  // el token ?t= y perdería el acceso a la mesa (quedaría en el login).
  if (errorDeCarga) {
    return (
      <div className="screen">
        <TopBar title={t('Mesa')} onBack={isGuest ? undefined : () => goBack('mesas')} />
        <div className="empty">
          <div className="emoji"><Icon name={errorDeCarga === 'no-encontrada' ? 'search' : 'warning'} size={40} /></div>
          {errorDeCarga !== 'no-encontrada' ? (
            <>
              <div>{t('No pudimos cargar tu mesa')}</div>
              <p className="state-error-body">{errorDeCarga === 'sin-conexion' ? t('Revisa tu conexión y vuelve a intentarlo.') : t('Intenta de nuevo.')}</p>
            </>
          ) : t('No encontramos esta mesa. Puede que el link haya vencido o que ya se haya cerrado la cuenta.')}
          <div style={{ marginTop: 16 }}>
            <button
              className="btn btn-ghost btn-sm btn-tactil"
              onClick={() => {
                if (isGuest) { window.location.reload(); return; }
                setErrorDeCarga(null);
                reload();
              }}
            >
              {t('Reintentar')}
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!mesa) {
    return (
      <div className="screen">
        <TopBar title={t('Mesa')} onBack={isGuest ? undefined : () => goBack('mesas')} />
        {esperaDeLaMesa && (
          <div className="sk-neutro" aria-busy="true" aria-label={t('Cargando mesa…')}><span className="sk-line w55" /></div>
        )}
      </div>
    );
  }
  const guestHeader = isGuest && (
    <div style={{ background: 'var(--teal-l)', padding: '14px 16px', borderBottom: '1px solid var(--teal)' }}>
      <div className="caption" style={{ color: 'var(--navy)' }}>
        {t('Te invitaron a')}
      </div>
      <div style={{ fontSize: 'var(--fs-legacy-md)', fontWeight: 700 }}>
        {code} · {mesa.restaurant.name}
      </div>
      {previewingAsGuest && (
        <button
          className="login-toggle"
          style={{ padding: '6px 0 0' }}
          onClick={() => navigate('home')}
        >
          {t('← Volver a mi cuenta')}
        </button>
      )}
    </div>
  );

  // ─── F-2 · la acción propia cerró la mesa (decisión 80) ────
  // Antes se volvía mudo al Inicio y la persona no sabía que la mesa ya no
  // estaba abierta. Se dice acá, con el nombre de la mesa (P4); «Ver la mesa»
  // lleva al cierre completo, que se relee en segundo plano.
  if (cierrePropio) {
    return (
      <div className="screen">
        <TopBar title={t('Cierre completado')} onBack={isGuest ? undefined : () => navigate('home')} />
        {guestHeader}
        <div className="scroll" style={{ padding: '20px 16px' }}>
          <div style={{ textAlign: 'center', padding: '8px 0 18px' }} role="status">
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Icon name="check-circle" size={40} />
            </div>
            <div className="h2" style={{ marginTop: 8 }}>{t('¡Listo! Ya se eligió todo y la mesa se cerró.')}</div>
            <div className="body-text" style={{ marginTop: 6 }}>{mesa.restaurant.name}</div>
          </div>
          {/* D553/D554 · la calificación con un toque, al cerrar la mesa. Apagada en el dueño, no aparece. */}
          {!isGuest && !ejemplo && <CalificarMesa code={code} />}
        </div>
        <div className="action-bar">
          <button className="btn btn-ghost" onClick={() => setCierrePropio(false)}>
            {t('Ver la mesa')}
          </button>
          {!isGuest && (
            <button className="btn btn-navy" onClick={() => navigate('home')}>
              <Icon name="home" size={16} className="ico-inline" /> {t('Inicio')}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ─── Mesa cerrada (A-2) ──────────────────────────────────
  const muestraSeleccionInformativaCerrada = showClosedInformativeSelection({
    active: !!informativePersistenceActive,
    state: informativeState,
    payable: !!payable,
  });
  if (!payable && view === 'detail' && !muestraSeleccionInformativaCerrada) {
    // AF-34 · el dueño cierra la mesa sin cobros con `status:'expired'` en los
    // tres motivos; el mock usa `completed` para el de tiempo. Sin este atajo, la
    // mesa cerrada por el organizador caía en «Mesa vencida» con el backend real.
    const closure = cerroSinCobros(mesa) && mesa.status === 'expired'
      ? { title: '', detail: '', completed: true }
      : mesaClosureView(mesa.status);
    // Solo `completed` acredita cierre/dispersión. fully_paid y settled son
    // avances reales, pero no prueban qué recibió el restaurante.
    if (!closure.completed) {
      return (
        <div className="screen">
          <TopBar title={closure.title} onBack={isGuest ? undefined : () => navigate('mesas')} />
          {guestHeader}
          <div className="empty">{closure.detail}</div>
          <div className="action-bar"><button className="btn btn-navy" onClick={() => reload()}>{t('Actualizar estado')}</button></div>
        </div>
      );
    }
    const shortfall = Math.max(0, mesa.total_cents - mesa.paid_amount_cents);
    const isOpener = mesa.my_role === 'opener';
    /**
     * 🔴 Sin cobros, la diferencia entre el total y lo pagado **no es un
     * faltante que alguien cubrió**: es lo que nunca se cobró. Mostrar la fila
     * de la garantía acá afirmaría un movimiento de dinero inexistente, y por el
     * monto máximo posible — con nadie pagando, `shortfall` ES el total.
     */
    const sinCobros = cerroSinCobros(mesa);
    const repartoCierre = corteDeclarado
      && mesa.division_mode === 'consumo'
      && mesa.closure_reason === 'all_items_selected'
      ? confirmedConsumptionProgress(mesa)
      : null;
    const repartoCierreConocido = repartoCierre?.status === 'known' ? repartoCierre : null;
    return (
      <div className="screen">
        <TopBar
          title={t('Cierre completado')}
          onBack={isGuest ? undefined : () => navigate('mesas')}
        />
        {guestHeader}
        <div className="scroll" style={{ padding: '20px 16px' }}>
          <div style={{ textAlign: 'center', padding: '8px 0 18px' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Icon name={shortfall > 0 ? 'clock' : 'check-circle'} size={40} />
            </div>
            <div className="h2" style={{ marginTop: 8 }}>
              {sinCobros
                ? t('Esta mesa cerró sin cobros')
                : shortfall > 0 ? t('Se cerró por tiempo') : t('Quedó todo pago')}
            </div>
            <div className="body-text" style={{ marginTop: 6 }}>
              {mesa.restaurant.name} {t('· Mesa')} {code}
            </div>
            {sinCobros && motivoDelCierre(mesa.closure_reason, isOpener, t) && (
              <div className="body-text cierre-motivo" style={{ marginTop: 4 }}>
                {motivoDelCierre(mesa.closure_reason, isOpener, t)}
              </div>
            )}
          </div>
          <div className="card card-p" style={{ marginBottom: 14 }}>
            <div className="receipt-row">
              <span className="lbl">{t('Total mesa')}</span>
              <span className="val">{formatMXN(mesa.total_cents)}</span>
            </div>
            {/* D674 · con los pagos apagados, sin «Pagado por los comensales · $0». */}
            <PagadoPorLosComensales rail={moneyRail} paidCents={mesa.paid_amount_cents} />
            {repartoCierreConocido ? (
              <>
                <div
                  className="mi-progress"
                  role="progressbar"
                  aria-valuenow={repartoCierreConocido.visualPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={t('Asignado {0}% de la mesa', repartoCierreConocido.visualPercent)}
                >
                  <div className="mi-progress-fill" style={{ width: `${repartoCierreConocido.visualPercent}%` }} />
                </div>
                <div className="receipt-row">
                  <span className="lbl">{t('Asignado')}</span>
                  <span className="val">{formatMXN(repartoCierreConocido.assignedCents)}</span>
                </div>
                <div className="receipt-row">
                  <span className="lbl">
                    {repartoCierreConocido.differenceCents >= 0 ? t('Por asignar') : t('Por encima del total')}
                  </span>
                  <span className="val">{formatMXN(Math.abs(repartoCierreConocido.differenceCents))}</span>
                </div>
              </>
            ) : null}
            {repartoCierre?.status === 'unknown' ? (
              <div className="note note-amber" role="status">
                {t('No pudimos calcular el reparto confirmado')}
              </div>
            ) : null}
            {!sinCobros && shortfall > 0 && (
              <div className="receipt-row">
                <span className="lbl">{isOpener ? t('Cubrió tu garantía') : t('Cubrió la garantía')}</span>
                <span className="val" style={{ color: 'var(--orange-txt)' }}>
                  {formatMXN(shortfall)}
                </span>
              </div>
            )}
            {/* AF-34 · sin cobros nada pasó por PayMe: afirmar que el restaurante
                recibió el total sería otro movimiento de dinero inexistente. */}
            {!sinCobros && (
              <div className="receipt-row">
                <span className="lbl" style={{ fontWeight: 700, color: 'var(--navy)' }}>
                  {t('Recibió el restaurante')}
                </span>
                <span className="val hl">{formatMXN(mesa.total_cents)}</span>
              </div>
            )}
          </div>
          {/* La segunda afirmación de garantía, y por eso lleva el MISMO gate:
              una mesa sin cobros no capturó nada y nadie quedó debiendo por una
              garantía que no existió. */}
          {!sinCobros && shortfall > 0 && isOpener && (
            <div className="note note-teal">
              <b>{t('Tu garantía cubrió')} {formatMXN(shortfall)}.</b> {t('El restaurante cobró el total y nadie quedó debiendo en la mesa. Pronto vas a poder pedirle ese monto a quien no llegó a pagar.')}
            </div>
          )}
          {mesa.items.map(item => {
            const autor = asignacionesPropias.get(item.id);
            return autor && <p key={item.id}>{nombreDePlato(item.name)} · {t('Te lo asignó {0}', autor)}</p>;
          })}
          {/* D553/D554 · la calificación con un toque, en la mesa cerrada. Apagada en el dueño, no aparece. */}
          {!isGuest && !ejemplo && <CalificarMesa code={code} />}
        </div>
        {/* La barra se muestra SIEMPRE: sin esto el invitado quedaba en una
            pantalla de solo lectura sin ninguna salida. */}
        <div className="action-bar">
          {isGuest ? (
            <button className="btn btn-navy" onClick={() => reload()}>
              {t('Actualizar')}
            </button>
          ) : (
            <button className="btn btn-navy" onClick={() => navigate('home')}>
              <Icon name="home" size={16} className="ico-inline" /> {t('Inicio')}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ─── Comprobante ─────────────────────────────────────────
  if (view === 'confirm' && result) {
    return (
      <div className="screen has-appbar receipt-screen af-diseno-flow">
        {/* AF-REDISENO-12 · comprobante usa la cabecera común de dos filas.
            Volver cierra el flujo hacia Inicio: nunca reabre ni deshace el pago. */}
        <AppHeaderBack nombreDePila={primerNombre(session) ?? undefined} onBack={() => navigate('home')} />
          {/* La burbuja cierra el flujo con título y subtítulo. El tilde y el
              importe viven una sola vez, dentro del comprobante. */}
          <div className="title-card recibo-cierre">
            {/* D285 · el cuadro de cierre: el único naranja de las tarjetas. */}
            <FilaDeTitulo icono="check" cierre>
              <h1 className="title-card-title recibo-cierre-tit">
                {t('¡Listo!')}
              </h1>
              <div className="title-card-sub">
                {t('Pagaste tu parte de la mesa')}
              </div>
            </FilaDeTitulo>
          </div>
        <div className="scroll flow-scroll recibo-flow-scroll">
          <div className="card recibo-card">
            <div className="recibo-card-body">
            <div className="recibo-summary">
              <div className="success-circle" aria-hidden="true"><Icon name="check" size={28} /></div>
              <div className="recibo-summary-label">{t('Total pagado')}</div>
              <div className="recibo-summary-total">{formatMXN(result.gross)}</div>
            </div>
            <div className="recibo-status">
              {mesa.paid_amount_cents < mesa.total_cents ? (
                t('La mesa sigue abierta para los demás.')
              ) : (
                <>{t('La mesa quedó completa.')} <Icon name="party" size={16} className="ico-inline" /></>
              )}
            </div>
            <div className="recibo-label">
              {t('Comprobante')}
            </div>
            <div className="receipt-row">
              <span className="lbl">{t('Restaurante')}</span>
              <span className="val">{mesa.restaurant.name}</span>
            </div>
            <div className="receipt-row">
              <span className="lbl">{t('Mesa')}</span>
              <span className="val">{code}</span>
            </div>
            <div className="receipt-row">
              <span className="lbl">{t('Método')}</span>
              <span className="val">{result.methodLabel}</span>
            </div>
            {/* Connect: con tarjeta el merchant of record es el RESTAURANTE. */}
            {result.chargedByRestaurant && (
              <div className="receipt-row">
                <span className="lbl">{t('Cobrado por')}</span>
                <span className="val">{mesa.restaurant.name}</span>
              </div>
            )}
            {result.chargedByRestaurant && result.statementDescriptor && (
              <div className="caption" style={{ marginTop: -4, marginBottom: 8 }}>
                {t('En tu resumen de tarjeta vas a ver')}{' '}
                <b style={{ color: 'var(--navy)', fontFamily: 'monospace' }}>
                  {result.statementDescriptor}
                </b>
              </div>
            )}
            {/* G-11 CERRADO (backend v2.46.0): acá vivía el aviso "en este
                restaurante la tarjeta no se guarda" — la advertencia posterior
                que nunca corrige una promesa previa. El guardado bajo direct
                charge es real desde 7e45db0 y el workaround se retiró. */}
            <div className="receipt-row">
              <span className="lbl">{mesa.division_mode === 'igual' ? t('Mi parte') : t('Mis consumos')}</span>
              <span className="val">{formatMXN(result.itemsAmount)}</span>
            </div>
            {/* ④ decía «Propina (al mesero)», genérico. Ahora trae el
                porcentaje y el nombre — **los que existan**: con monto libre
                no hay porcentaje y elegir destinatario es opcional. La regla
                vive en `propinaRecibo.ts`: lo que no se sabe, no se nombra.
                Y la fila **no aparece sin propina** (`tip > 0`), en vez de
                mostrar un $0.00 que nadie dejó. */}
            {(() => {
              const r = filaPropina(result.tip, { pct: result.tipPct, nombre: result.tipToName });
              if (!r) return null;
              return (
                <div className="receipt-row">
                  <span className="lbl">{t(r.clave, ...r.args)}</span>
                  <span className="val">{formatMXN(result.tip)}</span>
                </div>
              );
            })()}
            </div>
            <div className="recibo-acciones">
              <button type="button" className="linkbtn" onClick={() => void shareReceipt()}>
                <Icon name="share" size={16} className="ico-inline" /> {t('Enviar')}
              </button>
              <button type="button" className="linkbtn" onClick={downloadReceipt}>
                <Icon name="download" size={16} className="ico-inline" /> {t('Descargar')}
              </button>
            </div>
          </div>
          {isGuest && (
            <div className="note note-teal" style={{ marginTop: 14 }}>
              {t('Con una cuenta PayMe puedes abrir la mesa tú la próxima vez.')}
            </div>
          )}
        </div>
        {/* 🔴 ⑤ · UN SOLO PATRÓN EN EL PIE. Había TRES apilados: dos botones
            outline lado a lado y abajo uno navy de ancho completo — el mismo
            defecto que el paquete señala como el que existía ANTES del
            rediseño. «Enviar» y «Descargar» bajan a acciones `--link` al pie
            de la tarjeta del comprobante, **donde está el comprobante que
            accionan**, y el cierre queda en la barra completa sin posición activa.
            ⚠️ La rama de invitado NO se toca: está durmiente desde v2.32.0 y
            mezclar su retiro con un cambio visual es cómo se cuelan errores. */}
        {isGuest ? (
        <div className="action-bar">
          {(
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-ghost"
                onClick={() => { setView('detail'); setSelected(new Map()); setSelectedDenominators(new Map()); reload(); }}
              >
                {t('Ver la mesa')}
              </button>
              <button className="btn btn-navy" onClick={() => navigate('home')}>
                {t('Crear mi cuenta')}
              </button>
            </div>
          )}
        </div>
        ) : (
          /* El círculo de casa CIERRA el flujo, no lo avanza: es el único
             lugar del paquete donde ese glifo significa terminar. */
          <AppBottomBar
            active={null}
            center={{ label: t('Ir a Inicio'), icon: 'home', onClick: () => navigate('home') }}
          />
        )}
      </div>
    );
  }

  // ─── Pago (s-payment) ────────────────────────────────────
  if (view === 'pay') {
    return (
      <div className="screen has-appbar af-diseno-flow">
        {/* 🔴 FIDELIDAD VISUAL (2026-08-20 @ 1b99639, completada por
            AF-DISENO-02). Era la misma cabecera blanca de una
            fila que ya se corrigió en Garantía y 3DS. **Sin contador de
            paso:** esta pantalla no es un paso del armado, se vuelve a ella
            mientras la mesa siga abierta.
            🔴 **Y el candado sale**, textual del paquete: *«no es un control
            del sistema»* — un ícono que no hace nada en la pantalla donde se
            paga sugiere una garantía que nadie prometió. */}
        <AppHeaderFlow
          nombreDePila={primerNombre(session) ?? undefined}
          onBack={() => setView('detail')}
          bellBlocked={journalPendiente || busy || !!frozenScope || frozenRequiresReconciliation}
        />
        {guestHeader}
          {/* 🔴 Defecto 2: era la MISMA tarjeta navy inventada que ya se sacó
              de Garantía. Pasa a `--teal-l` con texto navy, como todo el
              flujo. Los estilos inline se van a clases: mientras vivían
              inline, ninguna guarda de color los veía. */}
          <div className="title-card pay-title">
            {/* <h1> y no <div>: con la cabecera navy la pantalla se quedaba
                SIN encabezado accesible, que es peor que el defecto de color
                que vino a arreglarse. Mismo patrón que scan, Garantía y 3DS. */}
            <FilaDeTitulo icono="tarjeta">
              <h1 className="title-card-title pay-title-lbl">
                {frozenRequiresReconciliation || frozenScope ? t('Pendiente de confirmar') : t('Pagar mi parte')}
              </h1>
              {/* Defecto 3: el contexto del restaurante vive acá, no en la fila
                  de método. Es el dato que dice DÓNDE se está pagando. */}
              {frozenScope && mesa?.restaurant?.name && (
                <div className="title-card-sub pay-title-place">
                  {mesa.restaurant.name}
                  {mesa.restaurant.address ? ` · ${mesa.restaurant.address}` : ''}
                </div>
              )}
              {/* §1.5 bis · antes de elegir se muestra LA BASE SOLA. Acá
                  salía base + 15 % adivinado: un número en pantalla que la
                  persona no eligió, que es el bug que esto cierra. */}
              {!frozenScope && (
                <div className="title-card-sub pay-title-breakdown">
                  {mesa.division_mode === 'igual' ? t('Tu parte') : t('Consumos propios')} · {formatMXN(itemsAmount)}
                </div>
              )}
            </FilaDeTitulo>
            {/* Con un intento congelado, el monto de la pantalla NO es el del
                pago que quedó en el aire (tras una recarga la selección
                arranca vacía). Mostrarlo sería mentir sobre lo que se reenvía. */}
            {frozenScope ? (
              <>
                <div style={{ fontSize: 'var(--fs-legacy-xl)', fontWeight: 800, color: 'var(--action)' }}>
                  {t('Pago sin confirmar')}
                </div>
                <div style={{ fontSize: 'var(--fs-legacy-xs)', color: 'var(--action)', opacity: 0.75, marginTop: 4, fontFamily: 'var(--font-body)' }}>
                  {frozenRequiresReconciliation
                    ? t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.')
                    : t('Reinténtalo para saber si se cobró: mandamos el mismo pago, no uno nuevo.')}
                </div>
                {/* N-07: la salida. Antes este estado no tenía ninguna y el
                    área quedaba bloqueada para siempre. Se resuelve con la
                    evidencia del backend, nunca con un TTL. */}
                {frozenRequiresReconciliation && reconcileVerdict !== 'absent' && (
                  <button
                    className="btn btn-sm"
                    style={{ background: 'rgba(16,30,59,0.10)', color: 'var(--action)', marginTop: 12 }}
                    onClick={() => void checkReconciliation()}
                    disabled={reconciling}
                  >
                    {reconciling ? t('Consultando…') : t('Revisar de nuevo')}
                  </button>
                )}
                {frozenRequiresReconciliation && reconcileVerdict === 'absent' && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 'var(--fs-legacy-xs)', color: 'var(--action)', fontFamily: 'var(--font-body)' }}>
                      {t('No encontramos ese pago en la mesa: no llegó a tomar tu parte. Si continúas, el próximo intento es un')} <b>{t('cobro nuevo')}</b>.
                    </div>
                    <button
                      className="btn btn-sm btn-teal"
                      style={{ marginTop: 8 }}
                      onClick={() => void releaseAfterReconciliation()}
                      disabled={reconciling}
                    >
                      {reconciling ? t('Cerrando…') : t('Entiendo, desbloquear el pago')}
                    </button>
                  </div>
                )}
              </>
            ) : null}
          </div>
        <div className="scroll flow-scroll pay-flow-scroll">
          {/* N-08: este dispositivo ya pagó una parte de esta mesa, por esta
              identidad o por la otra puerta (invitado/autenticado). No se
              bloquea —pagar varias partes es legítimo— pero se confirma. */}
          {/* §1.5 bis · reconfirmación de propina desmedida. Monto exacto +
              comparación, nunca un "¿estás seguro?" genérico. La salida
              afirmativa existe SIEMPRE (el acta prohíbe bloquear); la de
              editar conserva el valor tipeado intacto. */}
          {showTipConfirm && mesa && (
            <div className="note note-orange" role="alertdialog" aria-label={t('Confirmar propina')}>
              <b>{t('Tu propina:')} {formatMXN(tipCents)}.</b> {t('Es más de 3 veces la base de')}{' '}
              {formatMXN(mesa.tip_base_cents)} {t('(la cuenta ÷')} {mesa.expected_participants}).
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-sm btn-teal btn-fit"
                  onClick={() => {
                    setShowTipConfirm(false);
                    tipSectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
                  }}
                >
                  {t('Volver a editar')}
                </button>
                <button
                  className="btn btn-ghost btn-sm btn-fit"
                  onClick={() => {
                    tipConfirmedRef.current = true;
                    setShowTipConfirm(false);
                    void doPay();
                  }}
                >
                  {t('Sí, pagar')}
                </button>
              </div>
            </div>
          )}
          {showExtraPartConfirm && (
            <div className="note note-orange" role="alertdialog" aria-label={t('Confirmar parte adicional')}>
              <b>{t('Desde este teléfono ya se pagó una parte de esta mesa.')}</b>{' '}
              {mySlotsTaken > 0
                ? t('Tu parte ya figura pagada.')
                : t('Fue con otra sesión (link de invitado o tu cuenta).')}{' '}
              {t('Si continúas vas a pagar una parte')} <b>{t('adicional')}</b>{t(', y se cobra aparte.')}
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-sm btn-teal btn-fit"
                  onClick={() => {
                    setCrossActorAcknowledged(true);
                    setShowExtraPartConfirm(false);
                  }}
                >
                  {t('Sí, pagar otra parte')}
                </button>
                <button
                  className="btn btn-ghost btn-sm btn-fit"
                  onClick={() => setShowExtraPartConfirm(false)}
                >
                  {t('Cancelar')}
                </button>
              </div>
            </div>
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {/* B-06: pago sin confirmar. Se bloquea todo lo que cambiaría el
              payload — con la clave congelada, cambiar algo es cobrar de
              nuevo. El único camino es reintentar ESTE pago. */}
          {frozenScope && (
            <div className="note note-orange" role="status">
              {frozenRequiresReconciliation ? (
                <><b>{t('Hay un pago que no podemos reenviar.')}</b> {t('Pertenece a una sesión anterior o se perdió su cuerpo exacto al recargar. Sigue bloqueado para evitar un segundo cobro.')}</>
              ) : (
                <><b>{t('Tienes un pago sin confirmar.')}</b> {t('Puede que ya se haya cobrado. Reinténtalo tal cual está: si ya salió, no te cobramos de nuevo. Hasta resolverlo no puedes cambiar propina, método ni consumos.')}</>
              )}
            </div>
          )}
          {refundedNotice && (
            <div className="note note-amber" role="status">
              {t('Ese pago se te')} <b>{t('reembolsó')}</b>{t('. No lo repetimos solos: si quieres pagar igual, toca el botón de abajo.')}
            </div>
          )}
          <TipSelectorBoundary
            onFail={() => setTipSelectorFailed(true)}
            fallback={
              <div
                className="caption"
                style={{ display: 'flex', gap: 6, alignItems: 'flex-start', margin: '0 2px 16px', color: 'var(--text-muted)' }}
                role="status"
              >
                <Icon name="info" size={16} aria-hidden="true" />
                <span>{t('No pudimos cargar las opciones de propina — tu pago sigue sin propina.')}</span>
              </div>
            }
          >
            <TipSelector
              sectionRef={tipSectionRef}
              tip={tip}
              onChoose={setTip}
              customTipStr={customTipStr}
              onCustomChange={setCustomTipStr}
              baseCents={mesa.tip_base_cents}
              selectedTipCents={tipCents}
              disabled={seleccionBloqueada}
              pending={tipPending}
              pulse={tipPulse}
              onPulseEnd={() => setTipPulse(false)}
            />
          </TipSelectorBoundary>
          {tipCents > 0 && mesa.active_staff.length > 0 && (
            <div className="card tip-recipient-card">
              <div className="sectlabel" id="lbl-mesero">
                {t('¿Para quién?')}
              </div>
              <div className="tip-row" style={{ flexWrap: 'wrap' }} role="group" aria-labelledby="lbl-mesero">
                {mesa.active_staff.map((s) => (
                  <button
                    key={s.id}
                    className={`tip-pill ${staffId === s.id ? 'sel' : ''}`}
                    style={{ flex: 'none' }}
                    onClick={() => setStaffId(staffId === s.id ? null : s.id)}
                    disabled={seleccionBloqueada}
                    aria-pressed={staffId === s.id}
                  >
                    {s.display_name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Connect: quién cobra depende del riel, y el front NO lo afirma
              antes de pagar (G-11). El comprobante sólo muestra «Cobrado por»
              cuando la respuesta ya acredita ese dato. */}
          {payType === 'card' && !cardRailAvailable && <CardRailUnavailable />}
          <div role="radiogroup" aria-label={t('Método de pago')}>
            {!isGuest && walletRailEnabled && (
              <button
                className={`method-card ${payType === 'wallet' ? 'sel' : ''}`}
                onClick={() => setPayType('wallet')}
                disabled={seleccionBloqueada}
                role="radio"
                aria-checked={payType === 'wallet'}
              >
                <div className="method-icon" style={{ background: 'var(--teal-l)' }} aria-hidden="true">
                  <Icon name="wallet" size={22} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 'var(--fs-legacy-base)' }}>Saldo PayMe</div>
                </div>
                <div className="radio" aria-hidden="true" />
              </button>
            )}
            {/* 🔴 §1.5 bis · UN CONTROL CON DOS ESTADOS HONESTOS, no dos
                controles fijos. Acá convivían el chevron y el círculo de radio
                —los dos `aria-hidden`, o sea DECORACIÓN— espejando dos estados
                distintos: si la lista está abierta y si el método elegido es
                tarjeta. **Se leían redundantes** mirando la pantalla quieta, y
                la fidelidad visual pidió reemplazarlos por «la tarjeta elegida
                + Cambiar».

                ⚠️ Esa propuesta, tal cual, **reintroducía el defecto que cerró
                la ORDEN 1-B**: nombrar una tarjeta cuando nadie eligió. Diseño
                resolvió con el mismo marco «sin elegir / elegido» que ya usa la
                propina de esta pantalla, y por eso el estado vacío NO nombra
                ninguna tarjeta —ni la default ni la última—.

                ⚠️ **La semántica `role="radio"` se CONSERVA aunque hoy el grupo
                tenga un solo miembro** (saldo apagado por capability, Apple y
                Google por disponibilidad runtime independiente). Es lo que hace que la fila se
                lea redundante hoy, y lo que va a hacer falta el día que los
                hermanos vuelvan: sacarla es fácil, reponerla bien no. */}
            <button
              ref={metodoSectionRef}
              className={`method-card pay-method-card ${payType === 'card' ? 'sel' : ''}${metodoPendiente ? ' method-card--pending' : ''}${metodoPulse ? ' method-card--pulse' : ''}`}
              onAnimationEnd={() => setMetodoPulse(false)}
              onClick={() => {
                setPayType('card');
                if (cards.length > 0) setCardsOpen((v) => payType !== 'card' ? true : !v);
              }}
              disabled={seleccionBloqueada}
              role="radio"
              aria-checked={payType === 'card'}
              aria-expanded={cards.length > 0 ? cardsOpen : undefined}
            >
              {tarjetaElegida && !metodoPendiente ? (
                <div className="pay-method-brand"><CardBrandChip brand={tarjetaElegida.brand} /></div>
              ) : (
                <div
                  className="method-icon"
                  style={{ background: metodoPendiente ? 'var(--warning-tint)' : 'var(--gray-l)' }}
                  aria-hidden="true"
                >
                  <Icon name={metodoPendiente ? 'warning' : 'card'} size={22} />
                </div>
              )}
              <div style={{ flex: 1 }}>
                {/* Los dos renglones SE INVIERTEN entre estados, como pide la
                    spec: elegido, manda la tarjeta; sin elegir, manda la
                    instrucción y la tarjeta no aparece en ningún lado. */}
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 'var(--fs-legacy-base)',
                    ...(metodoPendiente && { color: 'var(--warning)' }),
                  }}
                >
                  {metodoPendiente ? t('Elige tu método de pago') : (tarjetaElegidaTexto ?? t('Tarjeta de crédito o débito'))}
                </div>
                {!metodoPendiente && (
                  <div className="caption">
                    {tarjetaElegidaTexto
                      ? t('Tarjeta de crédito o débito')
                      : IS_MOCK
                        ? t('La ingresas al confirmar (segura, vía Stripe)')
                        : t('Ingresa los datos abajo (seguro, vía Stripe)')}
                  </div>
                )}
              </div>
              {/* La pista de que la fila entera es tocable — no un control
                  aparte: vive DENTRO del mismo botón y es `aria-hidden`. */}
              {cards.length > 0 && (
                metodoPendiente
                  ? <span className="method-hint method-hint--warning" aria-hidden="true">›</span>
                  : <span className="method-hint method-hint--link" aria-hidden="true">{t('Cambiar')}</span>
              )}
            </button>
            {/* D4 + feedback Mati: las guardadas viven en el desglosable, no
                sueltas en la lista principal. */}
            {payType === 'card' && cards.length > 0 && cardsOpen && (
              <div role="radiogroup" aria-label={t('Tarjeta guardada')} style={{ margin: '2px 0 4px' }}>
                {cards.map((c) => (
                  <button
                    key={c.id}
                    className={`method-card ${cardChoice === c.id ? 'sel' : ''}`}
                    onClick={() => setCardChoice(c.id)}
                    disabled={seleccionBloqueada || !cardRailAvailable}
                    role="radio"
                    aria-checked={cardChoice === c.id}
                  >
                    <CardBrandChip brand={c.brand} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 'var(--fs-legacy-base)' }}>
                        {c.bank_name ?? c.brand} ···· {c.last_four}
                        {c.is_default && (
                          <span className="caption" style={{ marginLeft: 8 }}>
                            {t('Principal')}
                          </span>
                        )}
                      </div>
                      <div className="caption">
                        {t('Vence')} {String(c.exp_month).padStart(2, '0')}/{String(c.exp_year % 100).padStart(2, '0')}
                      </div>
                    </div>
                    <div className="radio" aria-hidden="true" />
                  </button>
                ))}
                <button
                  className={`method-card ${cardChoice === 'new' ? 'sel' : ''}`}
                  onClick={() => setCardChoice('new')}
                  disabled={seleccionBloqueada || !cardRailAvailable}
                  role="radio"
                  aria-checked={cardChoice === 'new'}
                >
                  <div className="method-icon" style={{ background: 'var(--gray-l)' }} aria-hidden="true">
                    <Icon name="plus" size={22} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 'var(--fs-legacy-base)' }}>{t('Usar otra tarjeta')}</div>
                  </div>
                  <div className="radio" aria-hidden="true" />
                </button>
              </div>
            )}
            {/* Tarjeta nueva: Elements en real; en mock no se pide número. */}
            {payType === 'card' && (cards.length === 0 || (cardChoice === 'new' && cardsOpen)) && (
              <div style={{ margin: '2px 0 10px' }}>
                {!IS_MOCK && (cardRailAvailable ? (
                  <>
                    <CardField
                      // P23-AF-01: la novena superficie, y la única que no es
                      // un control HTML. 🔴 P27: recibe el predicado UNIFICADO,
                      // no una copia parcial — ése fue el defecto de la vuelta
                      // anterior.
                      disabled={seleccionBloqueada}
                      onReady={setCardEl}
                      onChange={handleCardChange}
                      continuation={!!frozenScope}
                    />
                    {cardState.error && (
                      <div className="caption" style={{ color: 'var(--red)' }} role="alert">
                        {cardState.error}
                      </div>
                    )}
                  </>
                ) : null)}
                {!isGuest && (
                  <label
                    className="caption"
                    style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}
                  >
                    <input
                      type="checkbox"
                      checked={saveCard}
                      disabled={seleccionBloqueada || !cardRailAvailable}
                      onChange={(e) => setSaveCard(e.target.checked)}
                    />
                    {t('Guardar esta tarjeta para la próxima')}
                  </label>
                )}
              </div>
            )}
            {/* Dark A separa capability owner de discovery local. Sin discovery
                autoritativa ambas opciones permanecen invisibles. */}
            {nativeWallets.apple.available && (
            <button
              className={`method-card ${payType === 'apple_pay' ? 'sel' : ''}`}
              onClick={() => setPayType('apple_pay')}
              disabled={seleccionBloqueada}
              role="radio"
              aria-checked={payType === 'apple_pay'}
            >
              <div className="method-icon" style={{ background: '#000', color: '#fff' }} aria-hidden="true">
                <Icon name="apple" size={22} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 'var(--fs-legacy-base)' }}>{t('Apple Pay')}</div>
                <div className="caption">{t('vía Stripe')}</div>
              </div>
              <div className="radio" aria-hidden="true" />
            </button>
            )}
            {nativeWallets.google.available && (
            <button
              className={`method-card ${payType === 'google_pay' ? 'sel' : ''}`}
              onClick={() => setPayType('google_pay')}
              disabled={seleccionBloqueada}
              role="radio"
              aria-checked={payType === 'google_pay'}
            >
              <div
                className="method-icon"
                style={{ background: '#fff', border: '1.5px solid var(--gray-b)', fontWeight: 800, fontSize: 'var(--fs-legacy-md)' }}
                aria-hidden="true"
              >
                G
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 'var(--fs-legacy-base)' }}>{t('Google Pay')}</div>
                <div className="caption">{t('vía Stripe')}</div>
              </div>
              <div className="radio" aria-hidden="true" />
            </button>
            )}
          </div>
          {!frozenScope && (
            <div className="card pay-total-card" aria-live="polite">
              <span>{t('Total a pagar')}</span>
              <strong>{tipPending ? '—' : formatMXN(gross)}</strong>
              {!tipPending && <dl className="pay-total-desglose">
                <div><dt>{mesa.division_mode === 'igual' ? t('Tu parte') : t('Consumos propios')}</dt><dd>{formatMXN(itemsAmount)}</dd></div>
                <div><dt>{t('Propina')}</dt><dd>{formatMXN(tipCents)}</dd></div>
              </dl>}
            </div>
          )}
          {/* 🔴 Defecto 4: acá había un segundo aviso de demo, en amarillo,
              que repetía la banda que ya está fija arriba de la app. Textual
              del paquete: *«El cuadro amarillo repetía la banda de arriba»*.
              Se retira EL AVISO duplicado; la banda —que es la que de verdad
              impide creer que se cobró— no se toca. */
          }
          {isGuest && (
            <div className="note note-orange" style={{ marginTop: 6 }}>
              {/* OLA 5C (c): esta nota se lee SIN sesión, por URL pública — es
                  la ruta de más tráfico. Con el riel apagado le anunciaba al
                  comensal un saldo PayMe que no existe. */}
              {t('Sin iniciar sesión pagas con tarjeta')}{nativeWallets.apple.available ? ' o Apple Pay' : ''}{nativeWallets.google.available ? ' o Google Pay' : ''}
              {walletRailEnabled ? ' (el saldo PayMe pide cuenta)' : ''}.
            </div>
          )}
        </div>
        {/* 🔴 Defecto 5 · LA BARRA DE CINCO POSICIONES, con el círculo diciendo
            sólo «Pagar». El monto ya está arriba, en la tarjeta: repetirlo en
            el botón es el mismo dato dos veces.

            ⚠️ **Este bloque se escribió bajo un freno que YA SE LEVANTÓ, y se
            re-adjudicó en vez de darlo por bueno.** Cuando se escribió, el
            equivalente de 3DS estaba frenado porque la barra agregaba las
            primeras salidas de navegación a una pantalla que no tenía ninguna,
            y *«qué pasa si la persona sale con una autorización en curso»*
            era un hueco sin decidir. **Mati lo decidió** (acta
            `[PAYME]_ACTA_2026-08-19_3DS_ABANDONADO_RETOMAR_Y_BARRER.md`,
            «A+B»): salir queda declarado seguro **y con retome**.

            Acá, además, la salida **ya existía** —la cabecera siempre tuvo
            una acción Volver—, así que esta barra nunca habilitó un camino
            nuevo: cambia dónde vive el mismo botón. **Las dos razones apuntan
            igual, pero la que manda ahora es el acta, no mi comparación.**

            **El handler, el `disabled` y todos sus estados quedan EXACTAMENTE
            iguales.** Lo único que cambia es el envoltorio. */}
        <AppBottomBar
          active={null}
          accionAncha
          center={{
            label: busy
              ? t('Procesando…')
              : frozenRequiresReconciliation
                ? t('Pendiente de confirmar')
                : frozenScope
                  ? t('Reintentar el pago sin confirmar')
                  : refundedNotice
                    ? t('Pagar de nuevo')
                    : t('Pagar {0}', formatMXN(gross)),
            icon: 'card',
            onClick: () => { void (async () => {
            // Reembolsado: volver a pagar es una decisión explícita del
            // usuario, nunca automática (rotar solo = re-cobrar un reembolso).
            if (refundedNotice) {
              setError(t('Estamos confirmando un intento anterior. No se hizo ningún cobro nuevo. Vuelve a intentar en unos minutos.'));
              return;
            }
            await doPay();
          })();
          },
            disabled:
            // 🔴 P23-AF-04 · el CTA también mira la ventana. Ofrecer «Pagar»
            // mientras está abierta invita a una acción que la puerta va a
            // rechazar: un botón que se puede tocar y no hace nada es peor
            // que uno apagado por un instante.
            journalPendiente ||
            busy ||
            frozenRequiresReconciliation ||
            (!frozenScope && gross === 0) ||
            (!frozenScope && payType === 'card' && !cardRailAvailable) ||
            (!frozenScope &&
              !IS_MOCK &&
              payType === 'card' &&
              (cards.length === 0 || cardChoice === 'new') &&
              !cardState.complete),
          }}
        />
      </div>
    );
  }

  // ─── Detalle + selección (s-myitems) ─────────────────────
  // El JSX vive en `MesaDetailView`: es la pantalla que §1.5 rediseña, y tenerla
  // en el mismo archivo que el pago hacía que un cambio visual rozara dinero.
  // Acá queda el cableado — estado adentro, intenciones afuera.
  //
  // D344 · el selector de la propina de la mesa (sólo el organizador, mesa sin
  // garantía abierta y el corte DECLARADO: con el riel en `pending` el dueño
  // podría contestar 409). Lo que no se puede cambiar, se lee en la vista.
  const parteDeLaMesa = leerParteDelDetalle(mesa);
  const propinaGuardada = parteDeLaMesa.tipSetting ?? null;
  const ofrecePropina = !!clavePropina
    && !(estadoPropina.fase === 'rechazada' && rechazoOcultaElSelector(estadoPropina.codigo))
    && puedeFijarPropina({
      esTitular: esOrganizador,
      pagosCortados: corteDeclarado,
      guaranteeMode: mesa.guarantee_mode,
      status: mesa.status,
      tipSetting: parteDeLaMesa.tipSetting,
    });
  const elegirPropina = (setting: TipSetting | null): void => {
    if (!clavePropina) return;
    // Repetir lo guardado no cambia nada: no se espera por eso.
    if (estadoPropina.fase !== 'agotada' && estadoPropina.fase !== 'rechazada'
        && mismaPropina(setting, propinaGuardada)) return;
    void guardarPropinaDeLaMesa(clavePropina, setting, dependenciasDePropina(() => sesionRef.current?.principal_id ?? null));
  };
  const selectorDePropina = ofrecePropina ? (
    <PropinaDeLaMesa
      guardada={propinaGuardada}
      totales={mesa.guarantee_mode === false ? parteDeLaMesa.shareTotals : null}
      estado={estadoPropina}
      onElegir={elegirPropina}
      onReintentar={() => { if (estadoPropina.fase === 'agotada') elegirPropina(estadoPropina.deseado); }}
    />
  ) : null;
  return (
    <MesaDetailView
      asignacionesPropias={asignacionesPropias}
      accionesReparto={repartoAplica({ mesa, pagosCortados: CORTE.pagosCortados, isGuest, ejemplo, invitacionPendiente }, reparto)
        ? accionesReparto : undefined}
      fotoDelTicket={!ejemplo && !isGuest && !invitacionPendiente && session && mesa.code === code
        && (mesa.my_role === 'opener' || mesa.my_role === 'participant')
        && (mesa.status === 'open' || mesa.status === 'partially_paid')
        && <FotoDeMesaAbierta key={JSON.stringify([session.principal_id, code])} session={session} mesa={mesa} />}
      onFinalizar={!ejemplo && !isGuest && (mesa.status === 'open' || mesa.status === 'partially_paid')
        ? () => {
          navigate('home');
          toast(t('Listo, quedó guardado'), { sobreLaBarra: true });
        } : undefined}
      mesa={mesa}
      code={code}
      userName={fullName(session) ?? undefined}
      nombreDePila={primerNombre(session) ?? undefined}
      isGuest={isGuest}
      guestHeader={guestHeader}
      selected={selected}
      selectedDenominators={selectedDenominators}
      itemsAmount={itemsAmount}
      avisoGuardado={avisoGuardado}
      mySlotsTaken={mySlotsTaken}
      frozenScope={frozenScope}
      frozenRequiresReconciliation={frozenRequiresReconciliation}
      busy={busy || seleccionIncierta}
      leyendoListo={leyendoListo}
      onPrepararListo={prepararListo}
      recuperacion={seleccionIncierta ? (
        <div className="card" role="status" ref={tarjetaRecuperacion}
          style={{ marginBottom: 'var(--sp-3)', paddingTop: 'var(--sp-2)' }}>
          <p style={{ padding: '0 var(--sp-3) var(--sp-2)', fontSize: 'var(--fs-sm)', lineHeight: 1.25 }}>{t('No pudimos confirmar el guardado. Conservamos tu selección para que reintentes.')}</p>
          <button className="btn btn-navy" disabled={busy} onClick={() => void actualizarSeleccionIncierta()}>
            {t('Actualizar estado')}
          </button>
        </div>
      ) : null}
      inviteOpen={inviteOpen}
      informativasGuardadas={informativasGuardadas}
      onToggleItem={toggleItem}
      onReleaseItem={releaseItem}
      soltando={soltando}
      soltarDisponible={!soltarNoDisponible}
      onCerrarMesa={cerrarRetirado ? null : cerrarMesa}
      cerrando={cerrando}
      quienesSeSumaron={quienes}
      fotoDe={(participantId) => fotosRef.current?.url(participantId) ?? null}
      onReintentarQuienes={() => cargarQuienes()}
      ejemplo={ejemplo}
      solicitudes={solicitudes}
      decidiendo={decidiendo}
      onDecidirSolicitud={(id, accion) => { void decidirSolicitud(id, accion); }}
      onReintentarSolicitudes={() => cargarSolicitudes()}
      onSetFraction={setFraction}
      onSetDenominator={setDenominator}
      onGoToPay={goToPay}
      onRetryFrozenPay={() => { if (CORTE.allowsPay) setView('pay'); }}
      invitacionPendiente={invitacionPendiente}
      onVerAvisos={() => navigate('avisos')}
      pagosCortados={CORTE.pagosCortados}
      // El corte DECLARADO por el dueño: sólo con el riel autoritativo. Ver el
      // porqué en la prop de `MesaDetailView`.
      corteDeclarado={corteDeclarado}
      informativeReadOnly={informativeReadOnly}
      informativeClosedWithoutCharges={!!informativePersistenceActive && cerroSinCobros(mesa)}
      // Sólo mientras la mesa sigue editable: cerrada/lectura tienen su propia nota.
      informativeSaved={!!informativePersistenceActive && informativeSaved
        && (informativeState === 'available' || informativeState === 'loading')}
      informativeEditingBlocked={informativeEditingBlocked}
      informativeLoading={!!informativePersistenceActive
        && (informativeState === 'idle' || informativeState === 'loading')}
      informativeUnsupported={!!informativePersistenceActive && informativeState === 'unsupported'}
      informativeLoadError={!!informativePersistenceActive && informativeState === 'error'}
      onRetryInformative={() => { void reload(); }}
      cierreSeleccion={solicitudCierre && solicitudCierreVigente(solicitudCierre)
        ? { mesa: solicitudCierre.preparada.mesa, selected: solicitudCierre.preparada.selected } : null}
      onConfirmarCierreSeleccion={confirmarCierreSeleccion}
      onCancelarCierreSeleccion={descartarSolicitudCierre}
      onOpenInvite={() => setInviteOpen(true)}
      onCloseInvite={() => setInviteOpen(false)}
      memoriaDeInvitaciones={memoriaDeInvitaciones}
      onCopyInvitationLink={() => void copyInvitationLink()}
      linkDelQr={linkDelQr?.code === code && linkDelQrVigente(linkDelQr.expiresAt, Date.now()) ? linkDelQr.link : null}
      onPedirLinkDelQr={() => void pedirLinkDelQr()}
      tieneBorrador={!ejemplo && !isGuest && CORTE.pagosCortados
        && (mesa.division_mode === 'consumo' ? selected.size > 0 : !mismoBorrador(selected, informativasGuardadas))}
      onBack={() => goBack('mesas')}
      propinaDeLaMesa={selectorDePropina}
      // D553/D554 · con la mesa ya cerrada (sólo lectura), la calificación con un toque.
      calificacion={mesaCalificable(mesa.status) && !isGuest && !ejemplo ? <CalificarMesa code={code} /> : null}
      propinaGuardando={propinaGuardando}
      // D360-4b · con la hoja del engranaje cerrada, la página dice que falló.
      propinaConFalla={ofrecePropina && (estadoPropina.fase === 'agotada' || estadoPropina.fase === 'rechazada')}
    />
  );
}
