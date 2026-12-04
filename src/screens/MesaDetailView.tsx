import { HojaDividirPlato, type AccionesDelReparto } from '../components/HojaDividirPlato';
import { platoRepartible } from './repartoView';
import { ManijaDeLaHoja } from '../components/ManijaDeLaHoja';
import '../styles/ux-consumos.css';
import { origenDelRecorteEnMesa } from '../api/recortePorConsumo';
import { InformacionDelConsumo } from '../components/InformacionDelConsumo';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useIdioma } from '../i18n/idioma';
import { AppBottomBar } from '../components/AppBottomBar';
import { AppHeaderFlow } from '../components/AppHeader';
import { Icon } from '../components/Icon';
import { HojaDeDecision } from '../components/HojaDeDecision';
import { useHojaModal } from '../components/useHojaModal';
import { Avatar, useToast } from '../components/ui';
import { InviteFriends, type MemoriaDeInvitaciones } from '../components/InviteFriends';
import { Desplegable, SolicitudesParaUnirse } from '../components/TuMesa';
import type { SolicitudParaElTitular } from '../api/joinRequests';
import type { MesaDetail, MesaItem } from '../api/types';
import { denominatorBps, originalParticipants } from '../api/mesaPresentation';
import { filaDeParticipante, type Participante } from '../api/participantes';
import { useUsernameCapability } from '../api/username';
import { countdownLong, countdownTo, formatMXN } from '../utils/format';
import { nombreDePlato } from '../utils/nombreDePlato';
import {
  availableSlotsOf,
  bpsLabel,
  bpsValido,
  confirmedConsumptionProgress,
  countdownIsUrgent,
  fractionPreview,
  informativoPublicado,
  limiteInformativo,
  nothingLeftFor,
  progresoConBorrador,
  restanteInformativo,
} from './mesaItemsView';
import { leerMiembros } from '../api/miembros';
import { estadoDeLaMesa } from './estadoDeLaMesaView';
import { EstadoDeLaMesa } from '../components/EstadoDeLaMesa';
import { etiquetaPorcion, porcionesDisponibles, textoPartes, textoPlatos } from './queConsumisteView';
import {
  elegidosAlGuardar,
  elegidosRegistrados,
  lineasElegidas,
  sinDuenoAntesDeCerrar,
} from './antesDeCerrar';
import { FilaDeTitulo } from '../components/TarjetaDeTitulo';
import { HojaDeLaMesa } from '../components/HojaDeLaMesa';
import { leerParteDelDetalle, type MyShare, type ShareTotals, type TipSetting } from '../api/miParte';
import {
  avisoDeAjustesOmitidos,
  lineasDeTusPlatos,
  lineaDeLaPropina,
  miParteDelDueno,
  muestraElDesglose,
  numeroDePartesIguales,
  renglonDeAjustes,
  rotuloDeAjustes,
  rotuloDePartesIguales,
  rotuloDePropina,
  montoDePropina,
  totalesDeLaMesa,
  vistaPreviaPorConsumo,
} from './miParteView';
import { textoDeLaPropinaDeLaMesa } from './propinaDeLaMesaView';
import { compartirTexto, montoDeAjustes, textoDelReparto } from './compartirReparto';
import type { PreparacionListo } from './mesaRecovery';
import { CodigoQr } from '../components/CodigoQr';
import { apilarCentinela } from '../utils/centinelaDeAtras';
import { FichasDeIniciales } from '../components/FichasDeIniciales';
import { FICHAS_POR_PLATO, fichasALaVista, quienEligioDelPlato, textoDeQuienEligio } from './quienEligioView';

/**
 * Mis ítems — `s-myitems`, SPEC_APP.md §1.5.
 *
 * **Es la pantalla que gobierna a cualquier participante autenticado de la
 * mesa**: organizador y, desde el rediseño de §1.2, también quien entró por
 * link. No existe más una vista reducida de "invitado".
 *
 * ## Por qué vive en su propio archivo
 *
 * `MesaScreen.tsx` mezclaba esto —prioridad 1, rediseñable— con el pago, el
 * procesando, la confirmación y la expiración, que son prioridad 3 y no se
 * tocan hasta que se resuelvan los bloqueos card-only. Rediseñar con las dos
 * juntas es cómo un cambio visual termina rozando dinero.
 *
 * ## Qué NO está acá, y es a propósito
 *
 * **No tiene estado propio y no llama a la red.** La selección, el journal
 * monetario, los locks y la identidad siguen siendo de `MesaScreen`: son lo que
 * decide si alguien paga dos veces. Acá entran valores ya calculados y salen
 * intenciones.
 *
 * `isGuest` baja como prop en vez de derivarse acá. Además de ser lo correcto
 * —es identidad, no presentación—, `pagoSinCuenta.test.ts` fija que la
 * superficie de invitado siga viva EN `MesaScreen.tsx`.
 */

/** AF-25 · n72 · el estado de «quiénes se sumaron», decidido por `MesaScreen`. */
export type QuienesSeSumaron =
  | { readonly estado: 'oculto' }
  | { readonly estado: 'cargando' }
  | { readonly estado: 'error' }
  | { readonly estado: 'lista'; readonly lista: readonly Participante[] };

/** D219 · D223 · las solicitudes para unirse, como las ve el titular. */
export type SolicitudesDeUnirse =
  | { readonly estado: 'oculto' }
  | { readonly estado: 'cargando' }
  | { readonly estado: 'error' }
  | { readonly estado: 'lista'; readonly lista: readonly SolicitudParaElTitular[] };

export interface MesaDetailViewProps {
  accionesReparto?: AccionesDelReparto;
  asignacionesPropias?: ReadonlyMap<string, string>;
  mesa: MesaDetail;
  /**
   * D268 · S-05 · el dueño respondió `403 invitation_not_accepted`: la invitación
   * a esta mesa sigue pendiente. Se dice y se ofrece ir a Avisos, donde se acepta.
   */
  invitacionPendiente?: boolean;
  onVerAvisos?: () => void;
  code: string;
  /** Nombre completo para la identidad propia en el detalle. La cabecera usa el nombre de pila. */
  userName?: string;
  nombreDePila?: string;
  /** Siempre `false` desde el cierre del pago sin cuenta — ver `MesaScreen`. */
  isGuest: boolean;
  guestHeader: ReactNode;
  selected: Map<string, number>;
  selectedDenominators: Map<string, number>;
  /** Ya calculado por el dueño del estado: acá no se recalcula plata. */
  itemsAmount: number;
  mySlotsTaken: number;
  /** Hay un pago sin confirmar: se avisa y se ofrece volver a ÉL, no a otro. */
  frozenScope: string | null;
  /**
   * n224 · ese pago sin confirmar NO se puede reenviar desde esta sesión
   * (`requiresReconciliation`, `freezeMachine.ts`): sólo queda reconciliarlo.
   * Antes el detalle no lo sabía y ofrecía «Reintentar ese pago», cuyo desenlace
   * inmediato era el bloqueo de la vista de pago. Con esto el detalle no promete
   * un reintento: el botón lleva a la misma vista, pero a revisar si se cobró.
   */
  frozenRequiresReconciliation: boolean;
  /**
   * CORTE DEL VIERNES (`releaseGates.ts`) · con el corte activo la pantalla
   * TERMINA acá: el círculo «Listo» no lleva al pago y no hay reintento de un pago
   * congelado. El aviso del pago congelado se conserva, sin su botón y con un
   * texto que no promete una acción que la app no ofrece.
   */
  pagosCortados: boolean;
  /**
   * 🔴 **D-R8 · el corte DECLARADO por el dueño, que no es lo mismo que
   * `pagosCortados`.**
   *
   * `pagosCortados` es fail-closed: también es `true` mientras el riel está
   * `pending`, o sea antes de que el backend conteste. Este otro sólo es `true`
   * cuando el dueño **declaró** que no hay pagos.
   *
   * La diferencia importa por dos razones. Una de producto: prometer «los pagos
   * llegan pronto» mientras no sabemos si están vivos sería inventar una
   * promesa. Y una de verificación, que era un hueco medido: `pending` y
   * `authoritative + disabled` producían señales IDÉNTICAS en toda la UI, así
   * que ningún recorrido podía distinguir «no llegó el config» de «llegó y dice
   * que no hay pagos» — y por eso una aserción de ausencia pasaba trivialmente.
   * Este aviso es la primera superficie que sólo existe con el estado
   * autoritativo: es el **testigo positivo** de esta capability.
   */
  corteDeclarado: boolean;
  /** Selección v2 cerrada: se muestra lo propio pero no se permite editar. */
  informativeReadOnly: boolean;
  /**
   * C3/AF-34 · la mesa cerró SIN COBROS (`cerroSinCobros`). Antes de Listo v2 lo
   * decía la pantalla «Cierre completado»; con la selección cerrada visible
   * (R1, `903b6a8`) esa pantalla ya no se alcanza, y el testigo de honestidad
   * ratificado tiene que seguir diciéndolo acá. No afirma ningún movimiento de
   * dinero: lo niega.
   */
  informativeClosedWithoutCharges: boolean;
  /**
   * P1 · lo que se ve coincide con lo guardado y no hubo edición después: la
   * vista deja una nota fija y el círculo pasa a «Guardado», deshabilitado,
   * hasta que la persona toque algo. Es la única señal de éxito: el toast de
   * 2,4 s se leía como «no pasa nada».
   */
  informativeSaved: boolean;
  /** Bloquea filas/fracciones durante lectura, escritura y recarga. */
  informativeEditingBlocked: boolean;
  /**
   * Decisión 79 · la selección informativa YA GUARDADA de esta cuenta (no el
   * borrador). Hace falta para saber cuánto puede declarar: el restante del
   * dueño ya la incluye.
   */
  informativasGuardadas: ReadonlyMap<string, number>;
  informativeLoading: boolean;
  /** Capability/ruta v2 ausente: nunca se presenta como guardada. */
  informativeUnsupported: boolean;
  /** GET propio falló: se recupera antes de permitir cualquier reemplazo. */
  informativeLoadError: boolean;
  onRetryInformative: () => void;
  busy: boolean;
  inviteOpen: boolean;
  onToggleItem: (id: string) => void;
  /** AF-25 · n80 · soltar un consumo propio no pagado. La red la hace `MesaScreen`. */
  onReleaseItem: (id: string) => void;
  /** AF-25 · el ítem que se está soltando, o `null`: apaga el botón mientras viaja. */
  soltando: string | null;
  /** AF-25 · `false` tras un 404 de ruta (backend anterior a v2.100.0). */
  soltarDisponible: boolean;
  /**
   * AF-25 · n72 · quiénes se sumaron. `oculto` para quien no organiza y para un
   * backend anterior (404): la sección no aparece. La red la hace `MesaScreen`.
   */
  quienesSeSumaron: QuienesSeSumaron;
  onReintentarQuienes: () => void;
  /**
   * D219 · D223 · las solicitudes para unirse (sólo el titular, con la mesa
   * abierta; `oculto` para los demás). La red y las decisiones las hace
   * `MesaScreen`; acá se dibujan y se avisan las intenciones.
   */
  solicitudes: SolicitudesDeUnirse;
  /** Los ids con una decisión en vuelo: su fila queda ocupada. */
  decidiendo: ReadonlySet<string>;
  onDecidirSolicitud: (id: string, accion: 'aceptar' | 'rechazar') => void;
  onReintentarSolicitudes: () => void;
  /**
   * AF-32 · la foto (`blob:`) de una fila, o `null` ⇒ iniciales. La pide y la
   * libera `MesaScreen`; acá sólo se dibuja.
   */
  fotoDe: (participantId: string | null) => string | null;
  /**
   * AF-34 · n98 · cerrar la mesa. `null` ⇒ el botón no está (retirado tras un
   * 403, un 409 `close_not_applicable` o un 404). La red la hace `MesaScreen`.
   */
  onCerrarMesa: (() => Promise<'resuelta' | 'reintentar' | 'ocupada' | 'sin_pedido'>) | null;
  cerrando: boolean;
  onSetFraction: (id: string, bps: number) => void;
  onSetDenominator: (id: string, denominator: number) => void;
  onGoToPay: (preparada?: PreparacionListo) => void;
  /** Lecturas completas antes de decidir hoja/guardado; opcional sólo para vistas inertes. */
  onPrepararListo?: () => Promise<PreparacionListo | null>;
  cierreSeleccion?: { mesa: MesaDetail; selected: ReadonlyMap<string, number> } | null;
  onConfirmarCierreSeleccion?: () => void;
  onCancelarCierreSeleccion?: () => void;
  leyendoListo?: boolean;
  recuperacion?: ReactNode;
  /** Guardado confirmado por el dueño, nunca una intención local. */
  avisoGuardado?: { importeCents: number | null } | null;
  onRetryFrozenPay: () => void;
  onOpenInvite: () => void;
  /** D379 · al cerrar la hoja del engranaje, el panel de invitar se pliega. */
  onCloseInvite?: () => void;
  /** D379 · la memoria de las invitaciones de la mesa: sobrevive a cerrar y reabrir la hoja. */
  memoriaDeInvitaciones?: MemoriaDeInvitaciones;
  onCopyInvitationLink: () => void;
  /** D622 · AF-3 · el link para el QR de la hoja del engranaje (el mismo de «Copiar link», D631), o `null` si no llegó. */
  linkDelQr?: string | null;
  /** D622 · AF-3 · pide ese link al abrir la hoja, una vez por apertura (sólo con la mesa recibiendo gente). */
  onPedirLinkDelQr?: () => void;
  tieneBorrador?: boolean;
  onBack: () => void;
  fotoDelTicket?: ReactNode;
  onFinalizar?: () => void;
  /**
   * D344 · el selector de la propina de la mesa del organizador, armado por
   * `MesaScreen` (que tiene la sesión y el pedido). `null`/ausente ⇒ no se
   * ofrece y, si el dueño publica la propina, se lee.
   */
  propinaDeLaMesa?: ReactNode;
  /** D553/D554 · la calificación con un toque (`CalificarMesa`), sólo con la mesa cerrada. Apagada, `null`. */
  calificacion?: ReactNode;
  /**
   * D344 · mientras el `PUT /tip` está en vuelo no se eligen platos (contrato,
   * `escritura.cliente`): las filas, «Soltar» y «Listo» quedan quietos.
   */
  propinaGuardando?: boolean;
  /**
   * D360-4b · el último `PUT /tip` no se pudo guardar (agotado o rechazado). Con
   * la hoja del engranaje cerrada, la página lo dice y ofrece abrirla.
   */
  propinaConFalla?: boolean;
  /**
   * D363 · D367 · P2 · es la mesa de ejemplo del tutorial (lo decide
   * `MesaScreen`). Sin engranaje, sin solicitudes, sin «Cerrar mesa», y el
   * «Listo» sólo guarda: nunca abre «Con esto se cierra la mesa».
   */
  ejemplo?: boolean;
}

/**
 * Los CINCO estados de una fila. Se nombran, en vez de recalcularse inline en
 * cada rama del JSX, porque de eso depende qué ve alguien sobre un plato que
 * quizá ya pagó: confundir "tomado" con "pagado" es confundir plata.
 */
type RowState = 'disponible' | 'parcial' | 'seleccionado' | 'tomado' | 'pagado' | 'indeterminado';

function rowStateOf(item: MesaItem, selected: Map<string, number>): RowState {
  if (selected.has(item.id)) return 'seleccionado';
  if (item.status === 'paid') return 'pagado';
  // ORDEN 1A.3 · sin un `remaining_bps` válido no se puede afirmar NADA de
  // este ítem: ni que está libre (era lo que pasaba: `undefined <= 0` y
  // `undefined > 0` son los dos `false`, así que caía en 'disponible') ni que
  // lo tomó otro. Queda no seleccionable y lo dice.
  if (!bpsValido(item.remaining_bps)) return 'indeterminado';
  // Bloqueado sólo si NO queda nada y nada es mío.
  if (item.remaining_bps <= 0 && item.my_bps === 0) return 'tomado';
  if (item.remaining_bps > 0 && item.remaining_bps < 10000) return 'parcial';
  return 'disponible';
}

/**
 * El copy del estado. Va SIEMPRE con palabras: el color y el ícono nunca son el
 * único portador de significado.
 *
 * *"Lo eligió otro"* y no *"Lo eligió otro · todavía no pagó"*: la mesa recarga
 * al montar, después de una acción propia, con el botón manual y —desde F-1
 * (decisión 79)— cada 10 s y al volver a la app. Sigue sin ser en vivo, así
 * que prometer "todavía no pagó" como hecho instantáneo no sería cierto (§1.5).
 */
function rowTag(state: RowState, item: MesaItem, t: (s: string, ...a: unknown[]) => string): string | null {
  if (state === 'pagado') return t('Pagado');
  if (state === 'tomado') return t('Lo eligió otro');
  // No afirma que lo tomó otro —no lo sabemos—: dice que no pudimos leerlo.
  if (state === 'indeterminado') return t('No pudimos leer este ítem');
  if (state === 'parcial') return t('Queda {0}', bpsLabel(item.remaining_bps));
  return null;
}

/**
 * Decisión 79 · la etiqueta de un plato en «igual». Mismos textos que consumo:
 * «Lo eligió otro» cuando no queda nada para esta cuenta, y «Queda {porción}»
 * mientras falte. Nunca dice quién eligió ni cuántos (el dueño no lo publica).
 */
function tagIgual(
  state: RowState,
  restante: number | null,
  t: (s: string, ...a: unknown[]) => string,
): string | null {
  if (state === 'tomado') return t('Lo eligió otro');
  if (restante !== null && restante > 0 && restante < 10000) return t('Queda {0}', bpsLabel(restante));
  return null;
}

/**
 * AF-25 · n80 · ¿el ítem es MÍO y lo elegí? Sólo en consumo, y nunca si ya está
 * pagado entero. Da la etiqueta «Lo elegiste», que antes no existía: medido el
 * 2026-09-19, un consumo ya reservado por la persona se veía «disponible» igual
 * que uno libre.
 */
export function esMioElegido(item: MesaItem, esConsumo: boolean): boolean {
  return esConsumo && item.status !== 'paid' && item.my_bps > 0;
}

/**
 * ¿Se OFRECE soltarlo?
 *
 * **AF-29 · con el dato del dueño (v2.103.0, cierra G-40):** si llega
 * `my_releasable_bps` válido, se ofrece si y sólo si es > 0. Es la misma
 * definición que usa la ruta de soltar (`itemClaims.sqlClaimLiberable`), así que
 * vale aunque en la mesa haya pagos de otros (`partially_paid`). Lo pagado y lo
 * que está en medio de un pago nunca entran en ese número.
 *
 * **AF-25 · sin el dato (backend anterior):** la regla provisoria. `my_bps`
 * suma lo reservado Y lo pagado, así que sólo se ofrece con la mesa `open` y
 * SIN NINGÚN pago (`paid_amount_cents === 0`), donde lo mío no puede estar
 * pagado. Un `my_releasable_bps` raro cuenta como ausente: se vuelve a esta.
 */
export function sePuedeSoltar(item: MesaItem, mesa: MesaDetail, esConsumo: boolean): boolean {
  if (!esMioElegido(item, esConsumo)) return false;
  if (bpsValido(item.my_releasable_bps)) {
    return item.my_releasable_bps > 0
      && (mesa.status === 'open' || mesa.status === 'partially_paid');
  }
  return item.locked_by_me
    && mesa.status === 'open'
    && mesa.paid_amount_cents === 0;
}

/**
 * AF-29 · el texto de lo mío. Con `my_paid_bps` > 0 distingue lo pagado de lo
 * elegido; sin el dato, lo de siempre («Lo elegiste» / «Elegiste ½»).
 */
export function etiquetaDeLoMio(item: MesaItem, t: (s: string, ...a: unknown[]) => string): string {
  const pagado = bpsValido(item.my_paid_bps) ? item.my_paid_bps : 0;
  if (pagado > 0) {
    const resto = item.my_bps - pagado;
    return resto > 0
      ? t('Pagaste {0} · elegiste {1} más', bpsLabel(pagado), bpsLabel(resto))
      : t('Ya lo pagaste');
  }
  return item.my_bps >= 10000 ? t('Lo elegiste') : t('Elegiste {0}', bpsLabel(item.my_bps));
}

/** Conserva el orden de la traducción y marca sólo los importes ya formateados. */
function conImportes(texto: string) {
  return texto.split(/([+−-]?\$\d+(?:,\d{3})*(?:\.\d{2})?)/g).map((parte, indice) =>
    indice % 2 ? <span key={indice} className="consumo-importe">{parte}</span> : parte);
}

/**
 * AF-34 · ¿se ofrece «Cerrar mesa»? Organizador, mesa SIN garantía y `open`.
 * Con pagos encendidos el dueño responde 409 `close_not_applicable` y el botón
 * se retira.
 */
export function sePuedeCerrar(mesa: Pick<MesaDetail, 'my_role' | 'guarantee_mode' | 'status'>): boolean {
  // Sólo `open`: el dueño responde 409 `mesa_not_active` a cualquier otro estado
  // (`contract-mirror/routes/mesas.js:1715`), también a `partially_paid`, y el
  // front diría «ya estaba cerrada» de una mesa que no lo estaba. Una mesa sin
  // garantía no tiene pagos, así que `partially_paid` no debería darse: igual no
  // se ofrece.
  return mesa.my_role === 'opener'
    && mesa.guarantee_mode === false
    && mesa.status === 'open';
}

/**
 * AF-34 · D240 punto 8 · la hoja ANTES de que la mesa se cierre: dice qué pasa,
 * muestra lo que elegiste y ofrece revisarlo, porque después ya no se puede
 * modificar. La usan «Cerrar mesa» y el «Listo» que completa la mesa. Va por
 * portal con `.sheet-overlay`. El foco entra en «Revisar», la salida segura
 * (D202); el ✕, Escape y el velo salen sin revisar. El botón de confirmar se
 * apaga mientras viaja.
 */
function HojaAntesDeCerrar({
  esReparto = false,
  titulo,
  sinDueno,
  renglones,
  mios,
  sinGuardar,
  confirmar,
  errorCierre,
  cerrando,
  onRevisar,
  onSalir,
  onConfirmar,
}: {
  titulo: string;
  esReparto?: boolean;
  sinDueno?: { cantidad: number; montoCents: number } | null;
  renglones: readonly string[];
  mios: readonly { key: string; texto: string }[];
  sinGuardar: boolean;
  confirmar: string;
  errorCierre?: boolean;
  cerrando: boolean;
  onRevisar: () => void;
  onSalir: () => void;
  onConfirmar: () => void;
}) {
  const { t } = useIdioma();
  const hoja = useRef<HTMLDivElement | null>(null);
  const revisar = useRef<HTMLButtonElement | null>(null);
  useHojaModal(hoja, revisar, onSalir);
  const reintento = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (errorCierre && !cerrando) reintento.current?.focus();
  }, [errorCierre, cerrando]);
  // Con muchos platos, los botones no se pierden debajo: hasta 4 y «y N más».
  const visibles = mios.slice(0, 4);
  const resto = mios.length - visibles.length;
  return createPortal(
    <div className="sheet-overlay" onClick={onSalir}>
      <div
        ref={hoja}
        data-cierre-reparto={esReparto || undefined}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
      >
        <ManijaDeLaHoja />
        <div className="sheet-head">
          <span className="sheet-title">{titulo}</span>
          <button type="button" className="sheet-close" aria-label={t('Cerrar')} onClick={onSalir}>✕</button>
        </div>
        {sinDueno && (
          <p className="note note-amber cerrar-mesa-sin-dueno">
            <strong>{conImportes(sinDueno.cantidad === 1
              ? t('Queda 1 plato sin dueño ({0})', formatMXN(sinDueno.montoCents))
              : t('Quedan {0} platos sin dueño ({1})', sinDueno.cantidad, formatMXN(sinDueno.montoCents)))}</strong>
            {' '}{t('Si cierras ahora, esos platos quedan fuera de las partes.')}
          </p>
        )}
        <p className="cerrar-mesa-aviso">{t('Revisa lo que elegiste: después de cerrar ya no se puede modificar.')}</p>
        <div className="cerrar-mesa-mios">
          <p className="cerrar-mesa-mios-titulo">{t('Lo que elegiste')}</p>
          {mios.length === 0 ? (
            <p className="cerrar-mesa-nada">{t('Todavía no elegiste nada.')}</p>
          ) : (
            <ul>
              {visibles.map((m) => <li key={m.key}>{m.texto}</li>)}
              {resto > 0 && <li className="cerrar-mesa-resto">{t('y {0} más', resto)}</li>}
            </ul>
          )}
        </div>
        {sinGuardar && (
          <p className="note note-amber cerrar-mesa-sin-guardar">
            {t('Marcaste consumos sin tocar «Continuar»: si cierras ahora, no quedan registrados.')}
          </p>
        )}
        <ul className="cerrar-mesa-lista">
          {renglones.map((r) => <li key={r}>{r}</li>)}
        </ul>
        {errorCierre && (
          <p className="title-card-note warn" role="alert">
            <Icon name="warning" size={16} /><span>{t('No pudimos confirmar el cierre. Prueba de nuevo: si la mesa ya se cerró, verás el cierre completado.')}</span>
          </p>
        )}
        <div className="cerrar-mesa-acciones">
          <button ref={revisar} type="button" className="btn btn-ghost" onClick={onRevisar}>{t('Revisar')}</button>
          <button ref={reintento} type="button" className="btn btn-navy" onClick={onConfirmar} disabled={cerrando}>
            {cerrando ? t('Cerrando…') : confirmar}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * D344 · el desglose de «Mi parte»: los montos que publica el dueño en `my_share`
 * (lo que vale). Platos, el renglón de ajustes con el rótulo del contrato, la
 * propina y el total. Nunca la parte de nadie más (R5).
 * D469 · ya no es una tarjeta con el título «Cómo se arma tu parte»: es el
 * desplegable «Tu parte», cerrado al abrir la mesa, y adentro va esto. El
 * renglón final dice «Total» (dentro de «Tu parte», repetir el rótulo sobraba).
 */
function DesgloseDeMiParte({
  totales,
  mia,
  origen,
  items,
  esConsumo,
  partes,
  tipSetting,
  abierto,
  onToggle,
  textoParaCompartir,
}: {
  readonly totales: ShareTotals;
  readonly mia: MyShare;
  readonly origen: ReturnType<typeof origenDelRecorteEnMesa>;
  readonly items: readonly MesaItem[];
  readonly esConsumo: boolean;
  readonly partes: number | null;
  readonly tipSetting: TipSetting | null;
  readonly abierto: boolean;
  readonly onToggle: () => void;
  /** D588–D591 · el texto de «Compartir», o `null` si no se ofrece (la mesa de ejemplo). */
  readonly textoParaCompartir: string | null;
}) {
  const { t } = useIdioma();
  const toast = useToast();
  const renglon = renglonDeAjustes(totales, mia);
  const platos = lineasDeTusPlatos(items, mia, esConsumo);
  const cuentaPropina = lineaDeLaPropina(totales, mia, tipSetting, esConsumo, partes, t);
  /**
   * D590 · D591 · «Compartir» al pie, debajo del total: la hoja nativa con el
   * texto y, sin hoja o si falla, la copia con su aviso. Si la persona cancela
   * la hoja, nada.
   */
  const compartir = async (): Promise<void> => {
    if (textoParaCompartir === null) return;
    const resultado = await compartirTexto(textoParaCompartir);
    if (resultado === 'copiado') toast(t('Copiado ✓'));
    else if (resultado === 'sin_portapapeles') toast(t('No se pudo copiar: tu navegador no habilitó el portapapeles'));
  };
  return (
    <Desplegable className="mi-parte-desglose" titulo={t('Tu parte')} resumen={formatMXN(mia.total_cents)} abierto={abierto} onToggle={onToggle}>
      <dl>
        <div className="mi-parte-desglose-fila">
          <dt>{esConsumo ? t('Tus platos') : rotuloDePartesIguales(partes, t)}</dt>
          <dd className="consumo-importe">{formatMXN(mia.items_cents)}</dd>
        </div>
        {platos.map((plato) => (
          <div key={plato.id} className="mi-parte-plato">
            <dt>{plato.nombre}{plato.porcion && <span className="mi-parte-plato-porcion"> · {plato.porcion}</span>}
              <InformacionDelConsumo caja={plato.ticket_crop} nombre={plato.nombre} origen={origen} />
            </dt>
            <dd>{plato.montoCents !== null ? <span className="consumo-importe">{formatMXN(plato.montoCents)}</span> : (
              <><span aria-hidden="true">—</span><span className="cuadre-ticket-anuncio">{t('Monto no disponible')}</span></>
            )}</dd>
          </div>
        ))}
        {renglon && (
          <div className="mi-parte-desglose-fila">
            <dt>{rotuloDeAjustes(renglon, t)}</dt>
            <dd className="consumo-importe">{montoDeAjustes(mia)}</dd>
          </div>
        )}
        {/* D360 · P47 · «Poner en negrita la propina»: el renglón entero. */}
        <div className="mi-parte-desglose-fila mi-parte-desglose-propina">
          <dt>{rotuloDePropina(tipSetting, t)}</dt>
          <dd>{conImportes(montoDePropina(tipSetting, mia, t))}</dd>
        </div>
        {cuentaPropina && (
          <div className="mi-parte-cuenta-propina"><dt>{t('Propina')}</dt><dd>{conImportes(cuentaPropina)}</dd></div>
        )}
        <div className="mi-parte-desglose-fila mi-parte-desglose-total">
          <dt>{t('Total')}</dt>
          <dd className="consumo-importe">{formatMXN(mia.total_cents)}</dd>
        </div>
      </dl>
      {platos.some(plato => plato.montoCents === null) && (
        <p className="title-card-note"><Icon name="info" size={16} /><span>{t('No pudimos calcular el importe de cada plato. El total de tu parte no cambia.')}</span></p>
      )}
      {textoParaCompartir !== null && (
        <div className="mi-parte-compartir">
          <button type="button" className="btn btn-ghost btn-sm btn-fit" onClick={() => { void compartir(); }}>
            <Icon name="share" size={16} className="ico-inline" /> {t('Compartir')}
          </button>
        </div>
      )}
    </Desplegable>
  );
}

export function MesaDetailView({
  accionesReparto, asignacionesPropias,
  mesa,
  invitacionPendiente = false,
  onVerAvisos,
  code,
  userName,
  nombreDePila,
  isGuest,
  guestHeader,
  selected,
  itemsAmount,
  mySlotsTaken,
  frozenScope,
  frozenRequiresReconciliation,
  pagosCortados,
  corteDeclarado,
  informativeReadOnly,
  informativeClosedWithoutCharges,
  informativeSaved,
  informativeEditingBlocked,
  informativasGuardadas,
  informativeLoading,
  informativeUnsupported,
  informativeLoadError,
  onRetryInformative,
  busy,
  inviteOpen,
  onToggleItem,
  onReleaseItem,
  soltando,
  soltarDisponible,
  quienesSeSumaron,
  onReintentarQuienes,
  solicitudes,
  decidiendo,
  onDecidirSolicitud,
  onReintentarSolicitudes,
  fotoDe,
  onCerrarMesa,
  cerrando,
  onSetFraction,
  onSetDenominator,
  onGoToPay,
  onPrepararListo,
  cierreSeleccion = null,
  onConfirmarCierreSeleccion,
  onCancelarCierreSeleccion,
  leyendoListo = false,
  recuperacion = null,
  avisoGuardado = null,
  onRetryFrozenPay,
  onOpenInvite,
  onCloseInvite,
  memoriaDeInvitaciones,
  onCopyInvitationLink,
  linkDelQr = null,
  onPedirLinkDelQr,
  onBack,
  fotoDelTicket,
  onFinalizar,
  tieneBorrador = false,
  propinaDeLaMesa = null,
  calificacion = null,
  propinaGuardando = false,
  propinaConFalla = false,
  ejemplo = false,
}: MesaDetailViewProps) {
  const { t } = useIdioma();
  /** AF-USERNAME-D104 · «Quiénes se sumaron» muestra el @, nunca el `payme_id`. */
  const { enabled: arrobaHabilitada } = useUsernameCapability();
  const toast = useToast();
  /** El par «scroll + pulso» de §1.4/§1.5 bis, acá para la lista de consumos. */
  const [itemsPulse, setItemsPulse] = useState(false);
  /**
   * AF-34 · D240 punto 8 · la hoja antes del cierre (distinta de la de D-R20):
   * `cerrar` la abre «Cerrar mesa»; la selección llega del desafío del dueño.
   */
  const [hojaCierre, setHojaCierre] = useState<null | 'cerrar' | 'reintentar'>(null);
  const botonCerrarMesa = useRef<HTMLButtonElement | null>(null);
  const volverRef = useRef<HTMLButtonElement>(null);
  const [salidaPendiente, setSalidaPendiente] = useState<{
    accion: () => void;
    disparador: HTMLButtonElement | null;
  } | null>(null);
  /**
   * D1053 · con platos marcados sin guardar, el «atrás» del sistema (gesto de borde de iOS, botón Atrás) abre el mismo
   * «Tienes cambios sin guardar» que el botón Volver, con su misma salida (`onBack`). Mientras haya borrador el
   * centinela se vuelve a armar: otro «atrás» vuelve a avisar. Al cerrar ese aviso («Seguir editando», o el «atrás»),
   * el foco vuelve al botón Volver, el equivalente del gesto en la pantalla (E14:H3: sin disparador quedaba en BODY).
   */
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  useEffect(() => {
    if (!tieneBorrador) return undefined;
    return apilarCentinela(() => setSalidaPendiente({ accion: () => onBackRef.current(), disparador: volverRef.current }));
  }, [tieneBorrador]);
  const cerrarAvisoYRestaurarFoco = () => {
    const disparador = salidaPendiente?.disparador;
    setSalidaPendiente(null);
    requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) {
        disparador?.focus({ preventScroll: true });
      }
    });
  };
  const pantallaRef = useRef<HTMLDivElement | null>(null);
  const itemsRef = useRef<HTMLDivElement | null>(null);
  const contextoRef = useRef<HTMLDivElement>(null);
  /**
   * D223 · «Tu mesa» es la del TITULAR. Quien no lo es ve la pantalla de
   * siempre, con «¿Qué consumiste?» y la lista abierta.
   */
  const esTitular = !isGuest && mesa.my_role === 'opener';
  /**
   * D845 · sin elecciones, la lista arranca abierta y guía el primer toque.
   * La mesa de ejemplo conserva la lista abierta para el recorrido de la guía.
   */
  const [consumosAbierto, setConsumosAbierto] = useState(() => ejemplo
    || (selected.size === 0 && informativasGuardadas.size === 0 && !mesa.items.some((item) => item.my_bps > 0)));
  /** D469 · «Tu parte» (el desglose de D344) arranca cerrado. */
  const [miParteAbierta, setMiParteAbierta] = useState(false);
  const avisoGuardadoRef = useRef<HTMLDivElement>(null);
  const focoTrasContinuar = useRef(false);
  useLayoutEffect(() => {
    if (!avisoGuardado) return;
    setMiParteAbierta(true);
    setConsumosAbierto(false);
    const aviso = avisoGuardadoRef.current;
    aviso?.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (focoTrasContinuar.current && document.activeElement === document.body) {
      aviso?.focus({ preventScroll: true });
    }
    focoTrasContinuar.current = false;
  }, [avisoGuardado]);
  /**
   * D360-4a · «Quiénes están en la mesa» arranca CERRADO siempre, haya o no
   * solicitudes (revisa la disposición de D223, turno 2 · 2.10–2.11). Las
   * solicitudes siguen abiertas hasta que la persona las cierre (`null` =
   * todavía no tocó).
   */
  const [quienesAbierto, setQuienesAbierto] = useState(false);
  const [solicitudesAbierto, setSolicitudesAbierto] = useState<boolean | null>(null);
  const solicitudesAbiertoEfectivo = solicitudesAbierto ?? true;
  /**
   * D360-4b · la hoja del engranaje de «Tu mesa»: el código para unirse,
   * «Copiar link» e «Invitar amigos» (D379) y la propina de la mesa. Sólo el
   * organizador, y sólo si hay algo que mostrar.
   */
  const [hojaDeLaMesa, setHojaDeLaMesa] = useState(false);
  const engranajeRef = useRef<HTMLButtonElement | null>(null);
  const codigoParaUnirse = mesa.status === 'open' || mesa.status === 'partially_paid' ? code : null;
  /**
   * D469 · la propina de la mesa como se lee (sin el selector). Ya no va suelta
   * en la página del organizador: está en «Tu parte» y, cuando no se puede
   * cambiar, en la hoja del engranaje.
   */
  const parteDelDueno = useMemo(() => leerParteDelDetalle(mesa), [mesa]);
  /** D622 · AF-2 · mejora 2 · el estado de la mesa (lo registrado, sin identidad), o `null` si no hay tarjeta. */
  const participante = !isGuest && !invitacionPendiente && !ejemplo && (esTitular || mesa.my_role === 'participant');
  const miembros = useMemo(() => participante ? leerMiembros(mesa) : null, [mesa, participante]);
  const estadoMesa = useMemo(
    () => estadoDeLaMesa(mesa, { esOrganizador: esTitular, ejemplo }, t, miembros),
    [mesa, esTitular, ejemplo, t, miembros],
  );
  const propinaLeida = mesa.guarantee_mode === false && parteDelDueno.tipSetting !== undefined
    ? conImportes(textoDeLaPropinaDeLaMesa(parteDelDueno.tipSetting, t))
    : null;
  /**
   * D469 · el engranaje se ve también después de «Listo». Antes salía sólo si la
   * mesa recibía gente o la propina se podía cambiar: con la mesa que ya no
   * recibe gente y la propina fija, la página mostraba «Propina de la mesa» y el
   * engranaje desaparecía. Ahora la hoja muestra la propina aunque no se pueda
   * cambiar, así que siempre tiene algo y el engranaje queda.
   */
  const hayConfiguracion = esTitular && !ejemplo
    && (codigoParaUnirse !== null || !!propinaDeLaMesa || propinaLeida !== null);
  // Si la hoja se queda sin nada (la mesa dejó de recibir gente y la propina ya
  // no se puede cambiar), se cierra sola: nunca una hoja vacía. Como al cerrarla
  // a mano, el panel de invitar se pliega (D379).
  useEffect(() => {
    if (hojaDeLaMesa && !hayConfiguracion) {
      setHojaDeLaMesa(false);
      onCloseInvite?.();
    }
  }, [hojaDeLaMesa, hayConfiguracion, onCloseInvite]);
  /**
   * D622 · AF-3 · al abrir la hoja (y si la mesa recibe gente) se avisa una vez por apertura que hace falta el link
   * del QR: la relectura de la mesa cada 10 s (D79) y cualquier otro render no lo vuelven a pedir (AF-4, M1 de E06:
   * lo fija `e2e/qr-compartir-la-mesa.spec.ts` con un espía sobre la fachada). `MesaScreen` no sale a la red si ya
   * tiene un link vigente (m2). Sin link, la hoja va sin QR.
   */
  const pedirLinkDelQrRef = useRef(onPedirLinkDelQr);
  pedirLinkDelQrRef.current = onPedirLinkDelQr;
  const hojaRecibeGente = hojaDeLaMesa && hayConfiguracion && codigoParaUnirse !== null;
  useEffect(() => {
    if (hojaRecibeGente) pedirLinkDelQrRef.current?.();
  }, [hojaRecibeGente]);
  const cerrarHojaDeLaMesa = (): void => {
    setHojaDeLaMesa(false);
    // D379 · el panel de invitar se pliega con la hoja: al reabrirla se ve «Invitar amigos», y lo enviado se conserva
    // (la memoria de la mesa).
    onCloseInvite?.();
    requestAnimationFrame(() => engranajeRef.current?.focus());
  };
  /**
   * D379 · «Copiar link» e «Invitar amigos», con el panel de invitar que se abre
   * debajo, dentro de la hoja del engranaje (sólo el organizador, y sólo con la
   * mesa recibiendo gente: el mismo criterio que el código para unirse).
   * AF-36 · colores elegidos por Mati: invitar en turquesa lleno, copiar con
   * borde turquesa. D181 · en la misma fila, mitad y mitad: a 320 px cada mitad
   * mide ~140 px, el texto visible es corto y el nombre accesible, el completo.
   */
  const compartirDeLaMesa = codigoParaUnirse !== null ? (
    <div className="mesa-secondary-actions">
      <div className="mesa-acciones-fila">
        <button
          className="btn btn-borde-turquesa btn-sm"
          onClick={onCopyInvitationLink}
          aria-label={t('Copiar link de invitación')}
        >
          <Icon name="link" size={16} className="ico-inline" /> {t('Copiar link')}
        </button>
        {!inviteOpen && (
          <button
            className="btn btn-turquesa btn-sm"
            onClick={onOpenInvite}
            data-guia="invitar"
            aria-label={t('Invitar amigos de PayMe')}
          >
            <Icon name="users" size={16} className="ico-inline" /> {t('Invitar amigos')}
          </button>
        )}
      </div>
      {inviteOpen && <InviteFriends code={code} memoria={memoriaDeInvitaciones} />}
    </div>
  ) : null;
  const ahora = new Date();
  const cd = countdownTo(mesa.expires_at, ahora);
  const urgente = countdownIsUrgent(cd);
  const relojLargo = cd && Number.parseInt(cd, 10) >= 10 ? countdownLong(mesa.expires_at, ahora) : null;
  const textoDelReloj = relojLargo ? t('Vence en {0}', relojLargo.text.replaceAll(' ', '\u00a0')) : cd ?? t('venció');
  const comprobandoCierre = !ejemplo && (mesa.status === 'open' || mesa.status === 'partially_paid')
    && (cd === null || cd === '0:00');
  const esConsumo = mesa.division_mode === 'consumo';
  /**
   * D344 · «Mi parte» con platos, ajustes y propina (P2–P4), sólo en la mesa
   * sin garantía y con lo que publica el dueño (`share_version=1`). Sin eso,
   * todo como antes. La vista previa antes de «Listo» es SÓLO por consumo; en
   * partes iguales va la parte del servidor, o lo de antes si no la publica.
   */
  const totales = totalesDeLaMesa(parteDelDueno, mesa.guarantee_mode);
  const mia = miParteDelDueno(parteDelDueno, mesa.guarantee_mode);
  const partes = numeroDePartesIguales(mesa.original_participants, mesa.expected_participants);
  // Sin la parte publicada (también en el tutorial), conserva la presentación anterior.
  const resumenMiParte = esConsumo || !mia
    ? textoPlatos(selected.size || mesa.items.filter((item) => item.my_bps > 0).length, t)
    : textoPartes(partes, t);
  const montoDeMiParte = esConsumo
    ? (totales ? vistaPreviaPorConsumo(itemsAmount, totales) ?? itemsAmount : itemsAmount)
    : (totales && mia ? mia.total_cents : itemsAmount);
  const avisoOmitidos = totales ? avisoDeAjustesOmitidos(totales, t) : null;
  /**
   * D588–D591 · el texto de «Compartir», con lo mismo que muestra «Tu parte» y
   * el total del encabezado. Sale sólo con el desglose, que por consumo es la
   * parte guardada después de «Listo» y en partes iguales la del servidor. No en
   * la mesa de ejemplo: la guía no comparte ni copia (D367).
   */
  const origenDelRecorte = origenDelRecorteEnMesa(mesa.code, isGuest, ejemplo);
  const desgloseDeMiParte = parteDelDueno.tipSetting !== undefined && totales && muestraElDesglose(mia, esConsumo) ? (
    <DesgloseDeMiParte
      totales={totales}
      mia={mia}
      origen={origenDelRecorte}
      items={mesa.items}
      esConsumo={esConsumo}
      partes={partes}
      tipSetting={parteDelDueno.tipSetting}
      abierto={miParteAbierta}
      onToggle={() => setMiParteAbierta((a) => !a)}
      textoParaCompartir={ejemplo ? null : textoDelReparto({
        restaurante: mesa.restaurant.name,
        status: mesa.status,
        divisionMode: mesa.division_mode,
        expectedParticipants: mesa.expected_participants,
        totalDeLaMesaCents: mesa.total_cents,
        totales,
        mia,
        tipSetting: parteDelDueno.tipSetting,
      }, t)}
    />
  ) : null;
  const original = originalParticipants(mesa.original_participants);
  /** AF-QUE-CONSUMISTE · el renglón propio que muestra el selector, o ninguno. */
  const [abierto, setAbierto] = useState<string | null>(null);
  const idDeLaTira = useId();
  const tiraRef = useRef<HTMLDivElement | null>(null);
  const focoDelPlato = useRef<string | null>(null);
  const idDelControl = (id: string): string => `${idDeLaTira}-plato-${id}`;
  useLayoutEffect(() => {
    if (focoDelPlato.current === null) return;
    const control = document.getElementById(focoDelPlato.current);
    if (!(control instanceof HTMLButtonElement) || control.disabled) {
      focoDelPlato.current = null;
      return;
    }
    focoDelPlato.current = null;
    control.focus({ preventScroll: true });
  });
  /**
   * D360-6 · la tira de porciones aparece DEBAJO del plato: al abrirse se trae a
   * la vista (su `scroll-margin-bottom` deja libre la barra de abajo) y el foco
   * pasa a la porción marcada, porque el botón que se tocó ya no está.
   */
  useEffect(() => {
    if (abierto === null) return;
    const tira = tiraRef.current;
    if (!tira) return;
    tira.scrollIntoView?.({ block: 'nearest' });
    tira.querySelector<HTMLButtonElement>('.qc-opcion.on')?.focus({ preventScroll: true });
  }, [abierto]);
  /**
   * Regla 3 del diseño · marcar un plato lo toma con la mayor porción que cabe
   * (la decide `MesaScreen`) y, si hay más de una, abre el selector; con una
   * sola opción se marca directo (regla 4). D360-6 · el selector ya no
   * reemplaza al renglón: va en una tira debajo, y se va al elegir.
   */
  const tomarPlato = (id: string, cuantasOpciones: number): void => {
    onToggleItem(id);
    setAbierto(cuantasOpciones > 1 ? id : null);
  };
  /**
   * Con el N de la mesa y los pagos apagados, la porción viaja como denominador
   * (AB-FRACCIONES-IGUAL); si no, como bps. Las cuatro porciones son de las dos
   * listas: 10000, 5000, 3333 y 2500.
   */
  const selectorNatural = pagosCortados && original !== null;
  const elegirPorcion = (id: string, denominator: number, cerrar = true): void => {
    if (selectorNatural) onSetDenominator(id, denominator);
    else onSetFraction(id, denominatorBps(denominator));
    if (cerrar) setAbierto(null);
  };
  // Decisión 79 · en «igual» con el dato del dueño (v2.134.0), la barra dice lo
  // ELEGIDO igual que en consumo, contando desde `informative_remaining_bps`.
  // Sin el dato rige lo de antes: lo pagado.
  //
  // AF-BARRA-EN-VIVO · decisión 107, punto 3 · y suma el borrador propio antes de
  // «Listo» (`progresoConBorrador`). En «igual», sólo con la selección guardada
  // ya leída: sin ella no se sabe qué reemplaza el borrador, y la barra dice lo
  // registrado.
  const guardadaLeida = !informativeLoading && !informativeUnsupported && !informativeLoadError
    && !informativeReadOnly;
  const repartoCalculado = useMemo(() => (!corteDeclarado
    ? null
    : esConsumo
      ? progresoConBorrador(
          mesa,
          (item) => item.remaining_bps,
          (item) => selected.has(item.id) && bpsValido(item.my_releasable_bps) ? item.my_releasable_bps : 0,
          selected,
        )
      : !informativoPublicado(mesa)
        ? null
        : guardadaLeida
          ? progresoConBorrador(
              mesa,
              (item) => item.informative_remaining_bps,
              (item) => informativasGuardadas.get(item.id) ?? 0,
              selected,
            )
          : confirmedConsumptionProgress(mesa, (item) => item.informative_remaining_bps)),
  [corteDeclarado, esConsumo, guardadaLeida, informativasGuardadas, mesa, selected]);
  // Mientras «Listo» viaja, la barra se queda como estaba: un refresco que llegue
  // en ese rato ya trae lo registrado, y sumado al borrador lo contaría dos veces.
  const repartoPrevio = useRef(repartoCalculado);
  useLayoutEffect(() => { if (!busy) repartoPrevio.current = repartoCalculado; });
  const reparto = busy ? repartoPrevio.current : repartoCalculado;
  const repartoConocido = reparto?.status === 'known' ? reparto : null;
  const pctPagado = mesa.total_cents > 0 ? Math.round((mesa.paid_amount_cents / mesa.total_cents) * 100) : 0;
  const pct = repartoConocido?.visualPercent ?? (reparto ? 0 : pctPagado);
  const availableSlots = availableSlotsOf(mesa);
  const nothingLeft = nothingLeftFor(mesa);
  const divisionLabel = esConsumo
    ? t('cada uno lo suyo')
    : mesa.expected_participants === 1
      ? pagosCortados ? t('toda la cuenta') : t('pagar el total')
      : t('partes iguales');

  /**
   * El aviso NO se oculta con el corte: el estado real de la persona es que
   * hay un pago sin confirmar. Lo que se retira es el botón, y con él la
   * promesa de reintentar. `#/pagos` se conserva y es donde puede verificarlo.
   *
   * n224 · con el pago que sólo se puede RECONCILIAR tampoco se promete un
   * reintento. Texto: decisión 10 de Mati, literal («Aprobar el texto»,
   * `DECISION_MATI_DECISIONES_7_A_14_20260923.md`), que además oculta «Reintentar»
   * mientras el pago esté en revisión. El botón que queda no reintenta: dice
   * «Revisar si se cobró», que es lo que la vista de pago ofrece en ese estado
   * (N-07). No se quita porque es el único camino a esa salida: sin él la
   * revisión nunca «se resuelve» y el pago quedaría bloqueado.
   */
  const soloReconciliar = frozenRequiresReconciliation && !pagosCortados;
  const avisoPagoCongelado = frozenScope && (
    <div className="note note-orange" role="status" style={{ marginBottom: 12 }}>
      <b>{t('Tienes un pago sin confirmar.')}</b>{' '}
      {soloReconciliar
        ? t('Este pago quedó pendiente de revisión. Cuando se resuelva, vas a poder reintentar.')
        : pagosCortados
          ? t('Puede que ya se haya cobrado. Puedes revisarlo en Mis pagos.')
          : t('Puede que ya se haya cobrado. Reinténtalo tal cual antes de cambiar tu selección.')}
      {!pagosCortados && (
        <button
          className="btn btn-ghost btn-sm btn-fit"
          style={{ marginTop: 8 }}
          onClick={onRetryFrozenPay}
        >
          {soloReconciliar ? t('Revisar si se cobró') : t('Reintentar ese pago')}
        </button>
      )}
    </div>
  );

  /**
   * Fila superior de la barra. Lo dinámico vive acá y no en el nav item, que
   * dice "Listo" siempre (decisión 90; antes "Continuar" hacia el pago): un nav
   * item que cambia de texto según el estado es un nav item inestable (§1.5).
   *
   * **La selección sólo manda en CONSUMO** (auditoría 2026-08-06, H-14). En
   * ese modo el monto SALE de lo elegido, así que sin selección la fila guía
   * ("Elegí lo que consumiste") y Continuar espera. En PARTES IGUALES marcar
   * es información para el restaurante y la propia pantalla lo dice — "no
   * cambia lo que pagás" —, pero el gate viejo exigía seleccionar igual:
   * copy y gate se contradecían, y con una mesa sin ítems el Continuar
   * quedaba apagado PARA SIEMPRE, sin salida al pago. En igual la fila
   * muestra "Mi parte" desde que se entra (el monto es el del casillero
   * libre, como manda la tabla del spec) y Continuar sólo espera a que haya
   * casillero. El contrato acompaña: `payMesa` acepta `item_ids: []`
   * (`schemas/index.js:233`, default []).
   */
  const faltaElegir = esConsumo && selected.size === 0 && !mia?.items_cents;

  const miParte = (
    <div data-guia="mi-parte" className={faltaElegir ? 'cuadre-ticket-anuncio' : 'mi-parte'} aria-live="polite" aria-atomic="true">
      {faltaElegir ? null : nothingLeft ? (
        <span>{pagosCortados ? t('No queda nada por elegir') : t('No queda nada por pagar')}</span>
      ) : !esConsumo && availableSlots === 0 ? (
        <span>{t('No quedan partes')}</span>
      ) : (
        <>
          {/* AF-1 · en igual, la parte no depende de los platos declarados. */}
          <span className="mi-parte-lbl">
            {mySlotsTaken > 0 && !esConsumo ? t('Otra parte') : t('Mi parte')}
            {resumenMiParte !== null && (
              <span className="mi-parte-platos"> · {resumenMiParte}</span>
            )}
            {totales !== null && totales.tip_cents > 0 && <span className="mi-parte-propina">{t('con propina')}</span>}
          </span>
          <span className="mi-parte-amt">{formatMXN(esConsumo && selected.size === 0 && mia ? mia.total_cents : montoDeMiParte)}</span>
        </>
      )}
    </div>
  );

  /**
   * 🔴 §5 bis · E, adjudicado 2026-08-21 — el círculo no se apaga por FALTA DE
   * UN DATO. Acá había tres razones mezcladas en una línea y sólo UNA es de esa
   * clase; se separan porque las otras dos NO se retiran:
   *
   *   busy                  operación EN VUELO   → sigue apagando (AF-04)
   *   availableSlots === 0  no quedan casilleros  → sigue apagando · ver abajo
   *   selected.size === 0   falta elegir ítems    → SE RETIRA, frena explicando
   *
   * ⚠️ `availableSlots === 0` NO es «falta un dato», aunque se le parezca: no
   * hay nada que la persona pueda completar para avanzar — la mesa se llenó.
   * Un círculo tocable que no puede avanzar nunca es el botón muerto que §E
   * quiere evitar, no el que quiere habilitar. Le declaré esta fila al
   * Bibliotecario como «se retira `selected.size===0`, se conserva `busy`»;
   * mirándola de cerca son TRES razones, no dos.
   */
  const faltaElegirConsumos = esConsumo && selected.size === 0;
  // Decisión 32 · en consumo, «registrado» vive en el dueño (`my_bps`): con algo
  // registrado y nada nuevo, «Listo» vuelve a Inicio en vez de quedarse mudo.
  // Frena explicando, no apagado (§5 bis · E): toast + scroll + pulso, las
  // tres. Compartido por «Continuar» y «Listo»: nunca se avanza sin elegir.
  const frenarSinEleccion = (): void => {
    toast(t('Elige lo que consumiste para continuar'));
    llevarALaLista(false);
  };
  /**
   * Scroll + pulso hasta la lista. D223 · en «Tu mesa» la lista vive dentro de
   * «Tus consumos», que puede estar cerrado: se abre ANTES de bajar, si no el
   * aviso lleva a una tarjeta cerrada que no dice qué falta. D240 punto 8 · desde
   * «Revisar» además deja el foco en la lista (la hoja se acaba de ir).
   */
  const llevarALaLista = (enfocar: boolean): void => {
    const ir = () => {
      itemsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      if (enfocar) itemsRef.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    };
    if (esTitular && !consumosAbierto) {
      setConsumosAbierto(true);
      requestAnimationFrame(ir);
    } else if (enfocar) {
      requestAnimationFrame(ir);
    } else {
      ir();
    }
    setItemsPulse(true);
  };
  // D450: sólo el rechazo atómico del servidor abre la hoja de selección.
  // La estimación local sigue sirviendo para mostrar avance, nunca para confirmar.
  /** Vuelve el foco al círculo «Listo» (el de esta pantalla). */
  const enfocarListo = (): void => {
    requestAnimationFrame(() => pantallaRef.current?.querySelector<HTMLButtonElement>('[data-guia="continuar"]')?.focus());
  };
  const preparandoRef = useRef(false);
  const intencionListoRef = useRef(0);
  async function terminarListo(alGuardar?: () => void, finalizar = false): Promise<void> {
    if (preparandoRef.current || busy || propinaGuardando || !onPrepararListo) return;
    preparandoRef.current = true;
    const intencion = ++intencionListoRef.current;
    try {
      const foto = await onPrepararListo();
      if (!foto || intencionListoRef.current !== intencion) return;
      const esConsumoAhora = foto.mesa.division_mode === 'consumo';
      const tieneRegistrado = foto.mesa.items.some((i) => i.my_bps > 0 && i.status !== 'paid');
      if (esConsumoAhora && foto.selected.size === 0 && !tieneRegistrado) {
        frenarSinEleccion(); return;
      }
      setHojaCierre(null);
      onGoToPay(alGuardar ? { ...foto, alGuardar, finalizar } : foto);
    } finally { preparandoRef.current = false; }
  }
  const finalizar = onFinalizar && pagosCortados && !invitacionPendiente && (
    <button type="button" className="btn btn-finalizar"
      disabled={busy || leyendoListo || propinaGuardando || (!esConsumo && informativeEditingBlocked)}
      onClick={() => { void terminarListo(onFinalizar, true); }}>
      {t('Finalizar')}
    </button>
  );
  const continuarDeshabilitado = busy || (!esConsumo && availableSlots === 0);

  useLayoutEffect(() => {
    const contexto = contextoRef.current;
    const nombre = contexto?.firstElementChild;
    if (!(nombre instanceof HTMLElement) || !contexto) return;
    const angosto = window.matchMedia('(max-width: 359px)');
    function ajustar() {
      if (!contexto || !(nombre instanceof HTMLElement)) return;
      contexto.removeAttribute('data-modalidad-en-otra-linea');
      contexto.toggleAttribute('data-modalidad-en-otra-linea',
        angosto.matches && nombre.scrollWidth > nombre.clientWidth);
    }
    ajustar();
    const resize = new ResizeObserver(ajustar);
    resize.observe(contexto);
    angosto.addEventListener('change', ajustar);
    document.fonts.addEventListener('loadingdone', ajustar);
    return () => {
      resize.disconnect();
      angosto.removeEventListener('change', ajustar);
      document.fonts.removeEventListener('loadingdone', ajustar);
    };
  }, [mesa.restaurant.name, divisionLabel]);

  const progresoDePlatillos = repartoConocido && mesa.items.length > 0 && !ejemplo && (
    <div className="consumos-progreso">
      <p>{t('{0} de {1} platillos elegidos', repartoConocido.platosElegidos, mesa.items.length)}</p>
      {repartoConocido.platosElegidos < mesa.items.length && (
        <button type="button" onClick={() => llevarALaLista(true)}>{t('Ver consumos')}</button>
      )}
    </div>
  );

  /**
   * La lista de «¿Qué consumiste?» (y la nota de «Ya pagaste»). Quien no es
   * titular la ve como siempre; en «Tu mesa» (D223) va dentro de «Tus consumos».
   */
  const [platoADividir, setPlatoADividir] = useState<{ plato: MesaItem; acciones: AccionesDelReparto } | null>(null);
  const disparadorDividir = useRef<HTMLButtonElement | null>(null);
  const devolverFocoDeReparto = useCallback(() => {
    const disparador = disparadorDividir.current;
    if (!disparador) return;
    disparadorDividir.current = null;
    const destino = disparador.isConnected ? disparador
      : itemsRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')
        ?? document.querySelector<HTMLButtonElement>('.screen button:not([disabled])');
    destino?.focus();
  }, []);
  const salirDeReparto = useCallback(() => {
    if (pantallaRef.current) setPlatoADividir(null);
    else if (disparadorDividir.current) requestAnimationFrame(devolverFocoDeReparto);
  }, [devolverFocoDeReparto]);
  // Al desmontarse la hoja, su efecto libera el fondo inerte antes de recuperar el foco.
  useEffect(() => {
    if (!platoADividir) devolverFocoDeReparto();
  }, [platoADividir, devolverFocoDeReparto]);
  // El sondeo puede reemplazar todo el detalle por el comprobante de mesa cerrada.
  useEffect(() => salirDeReparto, [salirDeReparto]);
  const totalAsignados = asignacionesPropias?.size ?? 0;
  const listaDeConsumos = (
    <>
      {/* AF-QUE-CONSUMISTE · decisión 90 de Mati · la lista de «¿Qué
          consumiste?» del diseño de Claude Design
          (`PANTALLA-que-consumiste.md`, sha256 fabae11b…). Reemplaza el bloque
          «¿Cuánto tomas tú?» que se abría debajo del plato y la lista con borde
          punteado, «Elegiste ½» y X roja:
          - regla 1: todos los renglones miden lo mismo; elegir, cambiar la
            porción o soltar nunca mueve la lista;
          - regla 2: lo propio queda en su lugar, en teal, con la píldora de
            porción y tu parte;
          - regla 3: la píldora abre el selector (D360-6: en una tira DEBAJO
            del renglón, que se va al elegir la porción; ya no lo reemplaza y,
            mientras está abierta, la lista sí se mueve);
          - reglas 5 y 6: «Queda ½» y «Lo eligió otro», sin nombre;
          - D622 · AF-4 · D628 · D639: con el dato del dueño (`members_version=1`),
            las iniciales de quienes eligieron el plato en lugar de «Lo eligió
            otro» (y debajo del nombre en un plato a medias o en uno propio que
            comparte alguien más). Nunca el nombre ni montos de otros; sin el
            dato, como antes;
          - regla 7: se suelta tocando el círculo o «Soltar», sin X roja.
          El estado (selección, límites de D79, bloqueos) sigue siendo de
          `MesaScreen`: acá sólo se dibuja y se avisan intenciones. */}
      {totalAsignados > 0 && <p className="reparto-resumen" role="status">{totalAsignados === 1
        ? t('Te asignaron 1 plato. Puedes soltarlo si no lo pediste.')
        : t('Te asignaron {0} platos. Puedes soltar los que no pediste.', totalAsignados)}</p>}
      <div
        ref={itemsRef}
        className={`card qc-lista${itemsPulse ? ' tk-fold--pulse' : ''}`}
        style={{ marginBottom: 14 }}
        onAnimationEnd={() => setItemsPulse(false)}
      >
        {mesa.items.map((i) => <div key={i.id} className="qc-renglon" data-plato={i.name}>{(() => {
          const fullPrice = i.price_cents * i.quantity;
          // D360-5b · D370 · el nombre como se muestra (y se anuncia): un nombre
          // todo en mayúsculas va con mayúscula inicial. `data-plato` y las
          // claves siguen con el nombre tal cual lo guardó el dueño.
          const nombre = nombreDePlato(i.name);
          const nombreAria = i.quantity > 1 ? t('{0} por {1}', nombre, i.quantity) : nombre;
          // D240 puntos 3 y 16 · la cantidad va ANTES del nombre («2 × Tiramisú»),
          // como en el ticket y en Mesas, y en su propio elemento: la elipsis
          // corta el nombre, nunca la cantidad.
          const titulo = (clase: string) => (
            <span className="qc-titulo">
              {i.quantity > 1 && <span className="qc-cant">{i.quantity} ×</span>}
              <span className={clase}>{nombre}</span>
            </span>
          );
          // En igualdad la selección sólo declara consumo y no reclama el
          // ítem. Decisión 79 · en «igual» el dueño v2.134.0 publica cuánto
          // queda del plato (de TODOS, sin nombres): esta cuenta puede declarar
          // eso más lo propio guardado; `null` = sin dato, no se limita.
          const restanteIgual = esConsumo ? null : restanteInformativo(i);
          const limiteIgual = esConsumo ? null : limiteInformativo(i, informativasGuardadas);
          const state = esConsumo
            ? rowStateOf(i, selected)
            : selected.has(i.id)
              ? 'seleccionado'
              : limiteIgual === 0 ? 'tomado' : 'disponible';
          const sel = state === 'seleccionado';
          // 1A.3 · 'indeterminado' bloquea igual que 'tomado'.
          const bloqueado = state === 'tomado' || state === 'pagado' || state === 'indeterminado';
          const registrado = !sel && esMioElegido(i, esConsumo);
          const autor = registrado ? asignacionesPropias?.get(i.id) : undefined;
          const atribucion = autor ? t('Te lo asignó {0}', autor) : '';
          const soltableRegistrado = registrado && soltarDisponible && !frozenScope && !busy && !propinaGuardando
            && sePuedeSoltar(i, mesa, esConsumo);
          // D344 · mientras se guarda la propina de la mesa, tampoco se elige.
          const editBloqueado = busy || (!esConsumo && informativeEditingBlocked) || propinaGuardando;
          // Regla 4 · las porciones que caben en la mesa y en lo que queda.
          const restanteParaPorcion = esConsumo ? i.remaining_bps : (limiteIgual ?? 10000);
          const opciones = porcionesDisponibles(original, restanteParaPorcion);
          const tag = esConsumo ? rowTag(state, i, t) : tagIgual(state, restanteIgual, t);
          const queda = !sel && !registrado && !bloqueado && (esConsumo
            ? state === 'parcial'
            : restanteIgual !== null && restanteIgual > 0 && restanteIgual < 10000);
          // D622 · AF-4 · quién eligió el plato: sólo por consumo, fuera de la guía y con el dato del dueño.
          const quien = quienEligioDelPlato(i, { esConsumo, ejemplo });
          const textoQuien = quien ? textoDeQuienEligio(quien, t) : null;
          const lineaQuien = quien && textoQuien ? (() => {
            const { visibles, resto } = fichasALaVista(quien, FICHAS_POR_PLATO);
            return (
              <span className="qc-quien">
                <FichasDeIniciales visibles={visibles} resto={resto} t={t} />
                <span className="qc-etiqueta">{textoQuien}</span>
              </span>
            );
          })() : null;
          // El nombre accesible con quién: «Pizza, $185, Lo eligieron AM y LP» (el precio de la línea, nunca el de nadie).
          const ariaQuien = lineaQuien ? `${atribucion ? '' : t(', {0}', formatMXN(fullPrice))}${t(', {0}', textoQuien)}` : '';

          if (sel || registrado) {
            const bps = sel ? (selected.get(i.id) ?? 10000) : i.my_bps;
            const etiqueta = etiquetaPorcion(bps, t);
            // Regla 2 del diseño · «píldora de porción + tu parte en pesos». En
            // consumo la última porción la ajusta el dueño (`fractionPreview`).
            // 🔴 En «igual» NO hay pesos por plato: la porción es una declaración
            // y lo que se paga es el casillero fijo («Mi parte» abajo). Mostrar
            // «$97.50» junto a ½ plato inventaría un precio que nadie cobra
            // (regla vigente desde 6d32f2e, que la pantalla nueva no deroga).
            const parte = !esConsumo
              ? null
              : sel
                ? fractionPreview(fullPrice, bps, i.remaining_bps)
                : fractionPreview(fullPrice, bps, 10000);
            // Con la edición bloqueada (D79: leyendo, guardando, sólo lectura)
            // el renglón propio no ofrece nada: ni selector, ni píldora que
            // abra, ni círculo que suelte. Se ve lo elegido y nada más.
            const tiraAbierta = sel && abierto === i.id && !editBloqueado && opciones.length > 1;
            const idTira = `${idDeLaTira}-${i.id}`;
            // D360-6 · «esa burbuja debe aparecer abajo del consumo y desaparecer
            // cuando se selecciona la cantidad para no tapar el ítem que se
            // seleccionó» (literal de Mati): el renglón queda como está —nombre,
            // píldora y tu parte— y la tira va debajo. Nada flota encima de
            // otros platos: la tira empuja lo de abajo.
            const tira = tiraAbierta ? (
              <div key="tira" ref={tiraRef} id={idTira} className="qc-porciones">
                <div data-guia="porcion" className="qc-selector" role="radiogroup" aria-label={t('Porción de {0}', nombreAria)}>
                  {opciones.map((d, indice) => {
                    const elegida = bps === denominatorBps(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        role="radio"
                        aria-checked={elegida}
                        tabIndex={elegida || (!opciones.some((o) => bps === denominatorBps(o)) && indice === 0) ? 0 : -1}
                        className={`qc-opcion${elegida ? ' on' : ''}`}
                        onClick={() => {
                          focoDelPlato.current = idDelControl(i.id);
                          elegirPorcion(i.id, d);
                        }}
                        onKeyDown={(evento) => {
                          if (evento.key === 'Escape') {
                            evento.preventDefault();
                            evento.stopPropagation();
                            focoDelPlato.current = idDelControl(i.id);
                            setAbierto(null);
                            return;
                          }
                          const siguiente = evento.key === 'ArrowRight' || evento.key === 'ArrowDown'
                            ? (indice + 1) % opciones.length
                            : evento.key === 'ArrowLeft' || evento.key === 'ArrowUp'
                              ? (indice + opciones.length - 1) % opciones.length
                              : -1;
                          if (siguiente < 0) return;
                          evento.preventDefault();
                          const botones = evento.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
                          elegirPorcion(i.id, opciones[siguiente], false);
                          botones?.[siguiente]?.focus({ preventScroll: true });
                        }}
                      >
                        {etiquetaPorcion(denominatorBps(d), t)}
                      </button>
                    );
                  })}
                </div>
                {accionesReparto && platoRepartible(i) && <button type="button" className="btn btn-ghost reparto-abrir"
                  onClick={evento => { disparadorDividir.current = evento.currentTarget; setPlatoADividir({ plato: i, acciones: accionesReparto }); }}>
                  <Icon name="users" size={16} /> {t('Dividir con…')}
                </button>}
                <button
                  type="button"
                  className="qc-soltar"
                  onClick={() => { setAbierto(null); onToggleItem(i.id); }}
                >
                  {t('Soltar')}
                </button>
              </div>
            ) : null;
            const fila = (
              <div
                key={i.id}
                className="qc-fila qc-mia"
                data-estado={sel ? 'mio' : 'registrado'}
                role="group"
                aria-description={t('Elegido')}
                aria-label={`${registrado ? `${nombreAria}${t(', {0}', etiquetaDeLoMio(i, t))}` : nombreAria}${ariaQuien}${atribucion && parte !== null ? t(', {0}', formatMXN(parte)) : ''}${atribucion ? t(', {0}', atribucion) : ''}`}
              >
                {sel && !editBloqueado ? (
                  <button
                    type="button"
                    id={idDelControl(i.id)}
                    className="qc-circulo qc-circulo--marcado"
                    aria-label={t('Soltar {0}', nombre)}
                    aria-pressed={true}
                    onClick={(evento) => {
                      if (evento.detail === 0) focoDelPlato.current = idDelControl(i.id);
                      setAbierto(null);
                      onToggleItem(i.id);
                    }}
                  >
                    <Icon name="check" size={14} />
                  </button>
                ) : soltableRegistrado ? (
                  <button
                    type="button"
                    className="qc-circulo qc-circulo--marcado"
                    aria-label={soltando === i.id ? t('Soltando…') : t('Soltar {0}', nombre)}
                    aria-busy={soltando === i.id || undefined}
                    disabled={soltando !== null}
                    onClick={() => onReleaseItem(i.id)}
                  >
                    <Icon name={soltando === i.id ? 'clock' : 'check'} size={14} />
                  </button>
                ) : (
                  <span className="qc-circulo qc-circulo--marcado" aria-hidden="true">
                    <Icon name="check" size={14} />
                  </span>
                )}
                {/* AF-29 · si parte de lo mío ya está PAGADO, el renglón lo dice
                    con palabras en una segunda línea («Pagaste ½ · elegiste ½
                    más»), como «Lo eligió otro»: confundir elegido con pagado es
                    confundir plata. Sin pago, la píldora ya dice la porción. */}
                {(registrado && bpsValido(i.my_paid_bps) && i.my_paid_bps > 0) || lineaQuien || atribucion ? (
                  <span className="qc-cuerpo">
                    {titulo('qc-nombre qc-nombre--mio')}
                    {registrado && bpsValido(i.my_paid_bps) && i.my_paid_bps > 0
                      && <span className="qc-etiqueta">{etiquetaDeLoMio(i, t)}</span>}
                    {atribucion && <span className="qc-etiqueta">{atribucion}</span>}
                    {lineaQuien}
                  </span>
                ) : titulo('qc-nombre qc-nombre--mio')}
                {sel && opciones.length > 1 && !editBloqueado ? (
                  <button
                    type="button"
                    className={`qc-pildora${tiraAbierta ? ' qc-pildora--abierta' : ''}`}
                    aria-label={t('Cambiar la porción de {0}: {1}', nombreAria, etiqueta)}
                    aria-expanded={tiraAbierta}
                    aria-controls={tiraAbierta ? idTira : undefined}
                    onClick={() => setAbierto(tiraAbierta ? null : i.id)}
                  >
                    {etiqueta}
                    <Icon name="chevron-down" size={12} />
                  </button>
                ) : (
                  <span className="qc-pildora qc-pildora--fija">{etiqueta}</span>
                )}
                {parte !== null && <span className="qc-parte">{formatMXN(parte)}</span>}
              </div>
            );
            return tira ? <>{fila}{tira}</> : fila;
          }

          if (bloqueado) {
            return (
              <div
                key={i.id}
                className="qc-fila qc-otro"
                data-estado={state}
                role="group"
                aria-label={state === 'tomado' && lineaQuien ? `${nombreAria}${ariaQuien}` : `${nombreAria}${tag ? t(', {0}', tag) : ''}`}
              >
                <span className="qc-candado" aria-hidden="true"><Icon name="lock" size={12} /></span>
                <span className="qc-cuerpo">
                  {titulo('qc-nombre qc-nombre--otro')}
                  {state === 'tomado' && lineaQuien ? lineaQuien : tag && <span className="qc-etiqueta">{tag}</span>}
                </span>
                <span className="qc-precio qc-precio--otro">{formatMXN(fullPrice)}</span>
              </div>
            );
          }

          return (
            <button
              key={i.id}
              type="button"
              id={idDelControl(i.id)}
              className="qc-fila qc-libre"
              data-estado={queda ? 'queda' : 'libre'}
              disabled={editBloqueado}
              aria-pressed={false}
              aria-label={`${nombreAria}${t(', {0}', formatMXN(fullPrice))}${textoQuien ? t(', {0}', textoQuien) : ''}${tag ? t(', {0}', tag) : ''}`}
              onClick={(evento) => {
                if (evento.detail === 0 && opciones.length <= 1) focoDelPlato.current = idDelControl(i.id);
                tomarPlato(i.id, opciones.length);
              }}
            >
              <span className="qc-circulo" aria-hidden="true" />
              {lineaQuien ? <span className="qc-cuerpo">{titulo('qc-nombre')}{lineaQuien}</span> : titulo('qc-nombre')}
              {queda && tag && <span className="qc-pildora qc-pildora--queda">{tag}</span>}
              <span className="qc-precio">{formatMXN(fullPrice)}</span>
            </button>
          );
        })()}
          <InformacionDelConsumo caja={i.ticket_crop} nombre={nombreDePlato(i.name)} origen={origenDelRecorte} />
        </div>)}
      </div>
      {/* v2.25 §4.3 (B-06): `claimed_by_me` es lo único que le permite al
          comensal ver que su parte YA está tomada. Sin esto volvía, veía
          casilleros libres y pagaba de nuevo — llevándose el de otro.
          No se bloquea: pagar más de una parte es legítimo (acta
          2026-07-25), pero tiene que ser una decisión, no un accidente. */}
      {mySlotsTaken > 0 && !esConsumo && (
        <div className="note note-teal" style={{ marginTop: 8 }}>
          <b>{t('Ya pagaste')} {mySlotsTaken === 1 ? t('tu parte') : t('{0} partes', mySlotsTaken)} ✓</b>
          {!pagosCortados && availableSlots > 0 && ' Si tocas pagar de nuevo, cubres la parte de otro comensal.'}
        </div>
      )}
    </>
  );

  return (
    <div ref={pantallaRef} className={`screen has-appbar${ejemplo ? '' : ' mesa-con-accion-ancha'}`}>
      <AppHeaderFlow
        nombreDePila={nombreDePila}
        backRef={volverRef}
        onBack={() => {
          if (tieneBorrador) {
            setSalidaPendiente({ accion: onBack, disparador: volverRef.current });
          } else onBack();
        }}
        bellBlocked={busy || !!frozenScope}
      />
      <div className="title-card mesa-selection-title">
        {/* D469 · el engranaje del organizador va ARRIBA A LA DERECHA de la
            tarjeta («la configuración de la mesa debe ir en la burbuja del
            encabezado arriba a la derecha como un engranaje», Mati). Hasta acá
            ocupaba el cuadro de la izquierda (D360-4b); el cuadro vuelve a ser la
            tienda (D285). Quien no organiza sigue con los cubiertos y sin engranaje. */}
        <FilaDeTitulo
          icono={esTitular ? 'tienda' : 'cubiertos'}
          derecha={hayConfiguracion ? (
            <button
              ref={engranajeRef}
              type="button"
              className="title-card-engranaje"
              data-guia="configurar-mesa"
              aria-label={t('Configuración de la mesa')}
              aria-haspopup="dialog"
              aria-expanded={hojaDeLaMesa}
              onClick={() => setHojaDeLaMesa(true)}
            >
              <Icon name="settings" size={22} />
            </button>
          ) : undefined}
        >
          {/* D223-4 · «Tu mesa» para el titular; para los demás, como siempre. */}
          <h1 className={`title-card-title${hayConfiguracion ? ' title-card-title--con-engranaje' : ''}`}>
            {esTitular ? t('Tu mesa') : t('¿Qué consumiste?')}
          </h1>
          <div className="title-card-sub mesa-selection-context" ref={contextoRef}>
            <span className="mesa-selection-context-main">{mesa.restaurant.name}</span>
            <strong>{divisionLabel}</strong>
          </div>
        </FilaDeTitulo>
        {/* Regla 8 · la barra de avance y el reloj van dentro de la burbuja
            del título, fija al scroll. */}
        <div
          className="mi-progress"
          role="progressbar"
          aria-valuenow={reparto?.status === 'unknown' ? undefined : pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={repartoConocido
            ? t('Asignado {0}% de la mesa', pct)
            : reparto
              ? t('No pudimos calcular el reparto confirmado')
              : t('Pagado {0}% de la mesa', pct)}
        >
          <div className="mi-progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="mi-meta">
          <span className="mi-meta-amt">
            {/* Decisión 77 de Mati: igual que el Inicio, sólo «monto / total
                (porcentaje)», sin «asignados» ni «por asignar». */}
            {/* Regla 8 · «$X / $840.00 (N%)»: lo elegido fuerte, el resto tenue. */}
            {repartoConocido ? (
              conImportes(t('Elegido {0} de {1}', formatMXN(repartoConocido.assignedCents), formatMXN(mesa.total_cents)))
            ) : reparto ? (
              t('No pudimos calcular el reparto confirmado')
            ) : (
              <>
                <b><span className="consumo-importe">{formatMXN(mesa.paid_amount_cents)}</span></b>
                <span className="mi-meta-resto"> / <span className="consumo-importe">{formatMXN(mesa.total_cents)}</span> ({pct}%)</span>
              </>
            )}
          </span>
          <span className={`mi-count ${urgente ? 'urgent' : ''}`}>
            <Icon name="clock" size={14} /> {textoDelReloj}
          </span>
        </div>
      </div>
      <div className="scroll flow-scroll con-fila-sobre-barra mesa-selection-scroll">
        {guestHeader}
        {comprobandoCierre && (
          <p className="note" role="status">{t('Estamos comprobando el estado de la mesa…')}</p>
        )}
        {recuperacion}
        {avisoGuardado && (
          <div ref={avisoGuardadoRef} className="card mesa-guardado" role="status" tabIndex={-1}>
            <span className="mesa-guardado-check" aria-hidden="true"><Icon name="check" size={24} /></span>
            <div><strong>{t('Listo, quedó guardado')}</strong>
              {avisoGuardado.importeCents !== null && <p>{conImportes(t('Tu parte: {0}', formatMXN(avisoGuardado.importeCents)))}</p>}
            </div>
          </div>
        )}
        <div className="toast-ingreso-reserva" aria-hidden="true" />
        {avisoPagoCongelado}
        {invitacionPendiente && (
          <div className="note note-orange" role="alert" style={{ marginBottom: 12 }}>
            {t('Primero acepta la invitación a esta mesa.')}
            {onVerAvisos && (
              <button type="button" className="btn btn-ghost btn-sm btn-fit" onClick={onVerAvisos}>
                {t('Ver avisos')}
              </button>
            )}
          </div>
        )}
        {!esConsumo && informativeReadOnly && (
          <div className="note note-teal" style={{ marginBottom: 12 }}>
            {informativeClosedWithoutCharges && (
              <div><strong>{t('Esta mesa cerró sin cobros')}</strong></div>
            )}
            <div>{t('Esta mesa ya cerró. Lo guardado es sólo de lectura.')}</div>
          </div>
        )}
        {fotoDelTicket}
        {calificacion}
        {!esConsumo && informativeSaved && (
          <div className="note note-teal" role="status" style={{ marginBottom: 12 }}>
            {t('Tu selección quedó guardada. Si cambias algo, vuelve a tocar «Continuar».')}
          </div>
        )}
        {!esConsumo && informativeLoading && !informativeSaved && (
          <div className="note note-teal" role="status" style={{ marginBottom: 12 }}>
            {t('Buscando lo que ya elegiste…')}
          </div>
        )}
        {!esConsumo && informativeUnsupported && (
          <div className="note note-amber" style={{ marginBottom: 12 }}>
            {t('Ahora no podemos guardar lo que elegiste. No se guardó nada: inténtalo de nuevo en un rato.')}
          </div>
        )}
        {!esConsumo && informativeLoadError && (
          <div className="note note-amber" role="alert" style={{ marginBottom: 12 }}>
            {t('No pudimos recuperar lo que habías elegido. No lo borramos: vuelve a intentarlo.')}
            <button type="button" className="btn btn-ghost btn-sm btn-fit" onClick={onRetryInformative}>
              {t('Reintentar lectura')}
            </button>
          </div>
        )}
        {esConsumo && nothingLeft && (
          <div className="note note-amber" style={{ marginBottom: 12 }}>
            {t('Los demás ya eligieron todo lo de esta mesa: no queda nada para ti.')}
          </div>
        )}
        {/* D344 · concreción 7: por qué los ajustes del ticket no entran. Lo ve
            todo participante: cambia la parte de cada uno. */}
        {avisoOmitidos && (
          <div className="note note-amber aviso-ajustes-omitidos" role="status" style={{ marginBottom: 12 }}>
            {avisoOmitidos}
          </div>
        )}
        {/* D622 · AF-2 · mejora 2 · la tarjeta con el estado de la mesa: antes de «Quiénes están en la mesa» y,
            para quien no organiza, arriba de la lista. Sin el conteo de personas (espera AB-1). */}
        {estadoMesa && <EstadoDeLaMesa estado={estadoMesa} />}
        {!estadoMesa?.personas && miembros?.fichas.some((f) => f.selection_status !== null) && (
          <section className="card card-p estado-mesa-personas seleccion-de-la-mesa" aria-labelledby="titulo-seleccion-mesa">
            <h2 id="titulo-seleccion-mesa" className="estado-mesa-titular">{t('Quiénes ya eligieron')}</h2>
            <FichasDeIniciales visibles={miembros.fichas} resto={miembros.mas} t={t} />
          </section>
        )}
        {esTitular ? (
          <>
            {/* D223 · «Tu mesa», en este orden (D469): quiénes están, solicitudes
                (sólo si hay), «Tu parte» y «Tus consumos» —los tres desplegables
                cerrados al abrir— y cerrar mesa. Compartir y la propina viven en
                el engranaje (D379). Cambia la DISPOSICIÓN: cómo se elige, se
                suelta, se divide y se paga es lo de siempre. */}
            {quienesSeSumaron.estado !== 'oculto' && (
              <Desplegable
                className="quienes"
                titulo={t('Quiénes están en la mesa')}
                abierto={quienesAbierto}
                onToggle={() => setQuienesAbierto((a) => !a)}
              >
                {/* La fila del titular sale de la sesión: el dueño no lo incluye
                    en la lista (`routes/mesas.js`, «p.user_id <> $2»). Después,
                    los demás en el orden de llegada del dueño. */}
                <ul className="quienes-lista">
                  <li className="quien quien--titular">
                    <Avatar name={userName ?? t('Tú')} />
                    <span className="quien-texto">
                      <span className="quien-nombre">{userName ?? t('Tú')}</span>
                      {userName && <span className="quien-id">{t('Tú')}</span>}
                    </span>
                  </li>
                  {quienesSeSumaron.estado === 'lista' && quienesSeSumaron.lista.map((p, idx) => {
                    const fila = filaDeParticipante(p, arrobaHabilitada);
                    return (
                      // Sin id estable en el contrato: el orden de llegada es el del dueño.
                      <li key={idx} className="quien">
                        {fila.tipo === 'persona' ? (
                          (() => {
                            // AF-32 · foto si el dueño la dio y llegó; si no, iniciales.
                            const foto = fotoDe(p.participantId);
                            const quien = fila.nombre ?? fila.arroba ?? '';
                            return foto ? (
                              <img className="avatar quien-foto" src={foto} alt={t('Foto de {0}', quien)} />
                            ) : (
                              <Avatar name={quien} />
                            );
                          })()
                        ) : (
                          // Invitado y cuenta eliminada: como antes, sin avatar;
                          // el hueco mantiene alineados los nombres.
                          <span className="quien-hueco" aria-hidden="true" />
                        )}
                        <span className="quien-texto">
                          {fila.tipo === 'invitado' ? (
                            <span className="quien-nombre">{t('Invitado')}</span>
                          ) : fila.tipo === 'eliminada' ? (
                            <span className="quien-nombre dim">{t('Cuenta eliminada')}</span>
                          ) : (
                            // AF-USERNAME-D104 · decisión 104: debajo del nombre, el @.
                            // Hasta 0.198.1 iba el `payme_id`, y EN LUGAR del nombre
                            // si faltaba; ahora sin nombre va el @, y sin los dos,
                            // «Sin nombre». El código nunca.
                            <>
                              <span className="quien-nombre">{fila.nombre ?? fila.arroba ?? t('Sin nombre')}</span>
                              {fila.nombre !== null && fila.arroba !== null && (
                                <span className="quien-id">{fila.arroba}</span>
                              )}
                            </>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {quienesSeSumaron.estado === 'cargando' ? (
                  <p className="quienes-vacio" aria-busy="true">{t('Cargando quiénes se sumaron…')}</p>
                ) : quienesSeSumaron.estado === 'error' ? (
                  <div className="quienes-vacio" role="alert">
                    {t('No pudimos cargar quiénes se sumaron.')}{' '}
                    <button type="button" className="btn btn-ghost btn-sm btn-fit" onClick={onReintentarQuienes}>
                      {t('Reintentar')}
                    </button>
                  </div>
                ) : quienesSeSumaron.estado === 'lista' && quienesSeSumaron.lista.length === 0 ? (
                  <p className="quienes-vacio">{t('Todavía no se sumó nadie.')}</p>
                ) : null}
              </Desplegable>
            )}
            {/* D363 · en el ejemplo `MesaScreen` no pide las solicitudes: quedan en «oculto». */}
            {solicitudes.estado === 'error' && (
              <div className="note note-amber solicitudes-error" role="alert">
                {t('No pudimos cargar las solicitudes.')}{' '}
                <button type="button" className="btn btn-ghost btn-sm btn-fit" onClick={onReintentarSolicitudes}>
                  {t('Reintentar')}
                </button>
              </div>
            )}
            {solicitudes.estado === 'lista' && solicitudes.lista.length > 0 && (
              <Desplegable
                className="solicitudes"
                titulo={t('Solicitudes para unirse')}
                resumen={solicitudes.lista.length === 1
                  ? t('1 pendiente')
                  : t('{0} pendientes', solicitudes.lista.length)}
                abierto={solicitudesAbiertoEfectivo}
                onToggle={() => setSolicitudesAbierto(!solicitudesAbiertoEfectivo)}
              >
                <SolicitudesParaUnirse lista={solicitudes.lista} decidiendo={decidiendo} onDecidir={onDecidirSolicitud} />
              </Desplegable>
            )}
            {/* T-F1: el organizador puede invitar amigos in-app también acá —
                la pantalla de compartir post-crear se ve UNA sola vez.
                D379 (Mati, «Pasarlos al engranaje») · «Copiar link» e «Invitar
                amigos» pasaron a la hoja del engranaje, junto al código y la
                propina (`compartirDeLaMesa`, abajo). */}
            {/* D344 · la propina de la mesa. D360-4b · el selector pasó a la hoja
                del engranaje. D469 · la línea «Propina de la mesa: X %» se quitó
                de la página (Mati: «es duplicar información»): está en «Tu parte»
                y en el engranaje. Queda, si hace falta, que se está guardando o
                que falló. */}
            {propinaGuardando && !hojaDeLaMesa && (
              <p className="propina-mesa-estado propina-mesa-estado--pagina" role="status">{t('Guardando la propina…')}</p>
            )}
            {propinaConFalla && !propinaGuardando && !hojaDeLaMesa && hayConfiguracion && (
              <div className="propina-mesa-estado propina-mesa-estado--pagina propina-mesa-estado--error" role="alert">
                <p>{t('No pudimos guardar la propina.')}</p>
                <button type="button" className="btn btn-ghost btn-sm btn-fit" onClick={() => setHojaDeLaMesa(true)}>
                  {t('Revisar')}
                </button>
              </div>
            )}
            {desgloseDeMiParte}
            {progresoDePlatillos}
            {/* D369 · sin subtítulo: ni «Toca para elegir» ni «N elegidos · toca
                para modificar». La barra de abajo ya dice cuántos platos elegiste,
                y la cabecera queda en un renglón que no cambia al elegir. */}
            <Desplegable
              className="tus-consumos"
              titulo={t('Tus consumos')}
              abierto={consumosAbierto}
              onToggle={() => setConsumosAbierto((a) => !a)}
            >
              <p className="tus-consumos-guia">{t('Toca lo que consumiste')}</p>
              {listaDeConsumos}
            </Desplegable>
            {finalizar}
            {/* AF-34 · n98 · sólo la mesa SIN garantía (el dueño responde 409
                `close_not_applicable` a las otras). D223 · al final, centrado,
                en tinte de error. */}
            {!ejemplo && onCerrarMesa && sePuedeCerrar(mesa) && (
              <div className="mesa-cerrar">
                {/* D181 · «abajo centrado la de cerrar mesa, ésta tiene que tener
                    un rojo clarito». Rojo claro de fondo y rojo oscuro de texto
                    (AA), el candado. */}
                <button
                  ref={botonCerrarMesa}
                  type="button"
                  className="btn btn-cerrar-mesa btn-sm btn-fit"
                  onClick={() => setHojaCierre('cerrar')}
                  disabled={cerrando}
                >
                  <Icon name="lock" size={16} className="ico-inline" /> {t('Cerrar mesa')}
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            {/* D344 · R5: quien no organiza ve la propina de la mesa y su parte, sin cambiar nada. */}
            {propinaLeida && <p className="propina-mesa-lectura">{propinaLeida}</p>}
            {desgloseDeMiParte}
            {progresoDePlatillos}
            {listaDeConsumos}
            {finalizar}
          </>
        )}
      </div>
      {salidaPendiente && (
        <HojaDeDecision
          titulo={t('Tienes cambios sin guardar')}
          detalle={t('Si sales ahora, lo que marcaste aquí no se guarda.')}
          cancelar={t('Seguir editando')}
          onCancelar={cerrarAvisoYRestaurarFoco}
        >
          <button type="button" className="btn btn-navy"
            disabled={busy || leyendoListo || propinaGuardando || (!esConsumo && informativeEditingBlocked)}
            onClick={() => {
              focoTrasContinuar.current = false;
              cerrarAvisoYRestaurarFoco();
              void terminarListo(salidaPendiente.accion);
            }}>
            {t('Guardar')}
          </button>
          <button type="button" className="btn btn-ghost btn-texto-peligro" onClick={() => {
            setSalidaPendiente(null);
            salidaPendiente.accion();
          }}>{t('Salir sin guardar')}</button>
        </HojaDeDecision>
      )}
      {hojaDeLaMesa && hayConfiguracion && (
        <HojaDeLaMesa
          codigo={codigoParaUnirse}
          qr={linkDelQr && codigoParaUnirse !== null ? <CodigoQr texto={linkDelQr} codigo={codigoParaUnirse} t={t} /> : null}
          compartir={compartirDeLaMesa}
          propina={propinaDeLaMesa ?? (propinaLeida !== null ? <p className="propina-mesa-lectura">{propinaLeida}</p> : null)}
          onCerrar={cerrarHojaDeLaMesa}
        />
      )}
      {hojaCierre !== null && onCerrarMesa && (
        <HojaAntesDeCerrar
          titulo={t('¿Cerrar la mesa?')}
          sinDueno={sinDuenoAntesDeCerrar(mesa)}
          renglones={[
            t('La mesa se cierra para todos.'),
            t('Lo que cada quien eligió queda como su consumo.'),
            t('No se puede reabrir: para seguir, abre una mesa nueva.'),
          ]}
          mios={lineasElegidas(elegidosRegistrados(mesa, esConsumo, informativasGuardadas))}
          sinGuardar={esConsumo ? selected.size > 0 : guardadaLeida && !informativeSaved}
          errorCierre={hojaCierre === 'reintentar'}
          confirmar={hojaCierre === 'reintentar' ? t('Reintentar cierre') : t('Sí, cerrar la mesa')}
          cerrando={cerrando}
          onRevisar={() => { setHojaCierre(null); llevarALaLista(true); }}
          onSalir={() => {
            setHojaCierre(null);
            // El foco vuelve al botón que abrió la hoja (un clic en Safari no lo enfoca).
            requestAnimationFrame(() => botonCerrarMesa.current?.focus());
          }}
          // La hoja queda abierta con «Cerrando…» apagado hasta que el dueño
          // contesta: un segundo toque cae en el botón apagado, no en lo que
          // hay debajo. Si se cerró, la pantalla pasa al cierre.
          onConfirmar={async () => {
            const resultado = await onCerrarMesa();
            if (resultado === 'ocupada') return;
            if (resultado === 'sin_pedido') requestAnimationFrame(() => botonCerrarMesa.current?.focus());
            setHojaCierre(actual => actual && resultado === 'reintentar' ? 'reintentar' : null);
          }}
        />
      )}
      {platoADividir && <HojaDividirPlato code={code} id={platoADividir.plato.id} nombre={nombreDePlato(platoADividir.plato.name)}
        original={original} acciones={platoADividir.acciones} salir={salirDeReparto}
        cierre={(lista, confirmar, revisar, enVuelo) => <HojaAntesDeCerrar esReparto titulo={t('Con esto se cierra la mesa')}
          sinGuardar={[...selected.keys()].some(id => id !== platoADividir.plato.id)}
          mios={[{ key: platoADividir.plato.id, texto: t('{0} · con {1}', nombreDePlato(platoADividir.plato.name), lista) }]}
          confirmar={t('Asignar y cerrar')} cerrando={enVuelo} onConfirmar={confirmar} onRevisar={revisar} onSalir={revisar}
          renglones={[t('Con este reparto ya se eligió todo lo de la mesa.'), t('Al confirmar, la mesa se cierra para todos.'),
            t('Quienes reciben una parte ya no podrán corregirla.')]} />} />}
      {cierreSeleccion && (
        <HojaAntesDeCerrar
          titulo={t('Con esto se cierra la mesa')}
          renglones={[
            t('Con tu selección ya se eligió todo lo de la mesa.'),
            t('Al guardar, la mesa se cierra para todos.'),
          ]}
          mios={lineasElegidas(elegidosAlGuardar(cierreSeleccion.mesa, cierreSeleccion.mesa.division_mode === 'consumo', cierreSeleccion.selected))}
          sinGuardar={false}
          confirmar={t('Guardar y cerrar')}
          cerrando={busy || leyendoListo}
          onRevisar={() => { intencionListoRef.current += 1; onCancelarCierreSeleccion?.(); llevarALaLista(true); }}
          onSalir={() => { intencionListoRef.current += 1; onCancelarCierreSeleccion?.(); enfocarListo(); }}
          // Gesto nuevo sobre el desafío vigente y el pedido congelado en memoria.
          onConfirmar={() => onConfirmarCierreSeleccion?.()}
        />
      )}
      {/* Con pagos apagados, Listo es el único acto explícito de persistencia.
          No cobra; con el guardado OK confirma en la mesa (D845) y si falla
          se queda mostrando el error; cerrado/lectura/error lo deshabilitan
          hasta que el estado propio sea conocido. */}
      <AppBottomBar
        active={null}
        accionAncha={!ejemplo}
        above={miParte}
        onAccion={(_, accion, disparador) => {
          if (tieneBorrador) setSalidaPendiente({ accion, disparador });
          else accion();
        }}
        center={pagosCortados ? {
          // P1 · con lo guardado a la vista el círculo lo dice; la primera
          // edición lo devuelve a «Listo». Decisión 32 · «Guardado» sigue
          // tocable: lleva a Inicio sin volver a enviar lo mismo.
          label: ejemplo ? t('Listo') : t('Continuar'),
          // Diseño de Claude Design: el círculo central lleva la flecha.
          icon: 'arrow-right',
          /**
           * D-R8 · con el corte el círculo **registra la selección** y termina
           * el recorrido; antes salía sin registrar nada, y el aviso que la
           * persona lee —«tu selección queda registrada»— habría sido falso.
           * Incluso vacío se envía como reemplazo deliberado, pero sólo después
           * de una lectura acreditada. Marcar el último ítem continúa siendo
           * local y nunca envía por sí mismo.
           */
          onClick: () => {
            if (preparandoRef.current || busy || leyendoListo) return;
            focoTrasContinuar.current = document.activeElement?.matches('[data-guia="continuar"]:focus-visible') ?? false;
            void terminarListo();
          },
          disabled: busy || leyendoListo || propinaGuardando || (!esConsumo && informativeEditingBlocked),
        } : {
          // Decisión 90 de Mati, definición 1: el círculo dice «Listo» también
          // cuando sigue al pago.
          label: ejemplo ? t('Listo') : t('Continuar'),
          icon: 'arrow-right',
          onClick: () => {
            if (faltaElegirConsumos) { frenarSinEleccion(); return; }
            onGoToPay();
          },
          disabled: continuarDeshabilitado || propinaGuardando,
        }}
      />
    </div>
  );
}
