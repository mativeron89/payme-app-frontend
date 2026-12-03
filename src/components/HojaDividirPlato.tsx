import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { newIdempotencyKey } from '../api';
import type { CuerpoDeReparto, RepartoLeido } from '../api/reparto';
import type { SelectionClosureChallenge } from '../api/types';
import { closureDeadlineValid, decodeSelectionClosureRejection } from '../api/selectionClosure';
import { extractApiError } from '../api/errors';
import { useIdioma } from '../i18n/idioma';
import { cuerpoDeReparto, estadoTrasFallaDeLectura, mapaDeErrores, ordenDeLaHoja, textoDeLaParte, topeDePersonas } from '../screens/repartoView';
import { HojaDeDecision } from './HojaDeDecision';
import '../styles/reparto.css';

export interface AccionesDelReparto {
  leer: () => Promise<RepartoLeido>;
  enviar: (cuerpo: CuerpoDeReparto, cierre?: SelectionClosureChallenge) => Promise<void>;
  actualizar: () => void;
  avisar: (texto: string) => void;
  ocultar: () => void;
  invitacionPendiente: () => void;
  terminado: (id: string, nombre: string) => Promise<void>;
}

interface Props {
  acciones: AccionesDelReparto;
  code: string;
  id: string;
  nombre: string;
  original: number | null;
  salir: () => void;
  cierre: (lista: string, confirmar: () => void, revisar: () => void, enVuelo: boolean) => ReactNode;
}

interface Intento {
  cuerpo: CuerpoDeReparto;
  desafio?: SelectionClosureChallenge;
}

export function HojaDividirPlato({ acciones, code, id, nombre, original, salir, cierre }: Props) {
  const { t, locale } = useIdioma();
  const [padron, setPadron] = useState<RepartoLeido | null>(null);
  const [ordinales, elegir] = useState<number[]>([]);
  const [aviso, setAviso] = useState('');
  const [errorLectura, setErrorLectura] = useState(false);
  const [envio, setEnvio] = useState<'listo' | 'enVuelo' | 'conAcuse'>('listo');
  const enVuelo = envio === 'enVuelo';
  const [incierto, setIncierto] = useState<Intento | null>(null);
  const [confirmacion, setConfirmacion] = useState<Intento | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const ocupado = useRef(false);
  const generacion = useRef(0);
  const primeraLectura = useRef(true);
  const botonAsignar = useRef<HTMLButtonElement>(null);
  const textoDelAviso = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!aviso || confirmacion) return;
    // Al volver del cierre, la hoja modal coloca primero su foco inicial.
    const frame = requestAnimationFrame(() => {
      if (document.activeElement !== botonAsignar.current) textoDelAviso.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [aviso, confirmacion]);
  const lista = useRef<HTMLDivElement>(null);
  const carga = useRef<HTMLParagraphElement>(null);
  const enfocarTrasReintento = useRef(false);
  useLayoutEffect(() => {
    if (!enfocarTrasReintento.current) return;
    // Sólo recuperamos el foco perdido al desmontar Reintentar o Cargando.
    if (document.activeElement === document.body) (lista.current ?? carga.current)?.focus();
    if (!leyendo) enfocarTrasReintento.current = false;
  }, [leyendo, padron, errorLectura]);

  const tope = topeDePersonas(original);
  const k = ordinales.length;
  const personas = ordenDeLaHoja(padron?.members ?? []);
  const avisoId = useId();

  async function cargar(marcarPropia: boolean, anterior?: RepartoLeido) {
    const turno = ++generacion.current;
    setLeyendo(true);
    if (!anterior) { setPadron(null); elegir([]); }
    setErrorLectura(false);
    try {
      const lectura = await acciones.leer();
      if (turno !== generacion.current) return;
      primeraLectura.current = false;
      setPadron(lectura);
      if (anterior && anterior.rosterRevision === lectura.rosterRevision) return;
      elegir(marcarPropia ? lectura.members.filter(m => m.mine).map(m => m.ordinal) : []);
    } catch (err) {
      if (turno !== generacion.current) return;
      const { code: codigo, status } = extractApiError(err);
      if (estadoTrasFallaDeLectura(codigo, status) === 'no_aplica') salir();
      else setErrorLectura(true);
    } finally {
      if (turno === generacion.current) setLeyendo(false);
    }
  }

  useEffect(() => {
    // StrictMode desmonta y remonta el efecto antes del primer microtask.
    let abierta = true;
    queueMicrotask(() => { if (abierta) void cargar(true); });
    return () => { abierta = false; generacion.current++; };
  }, []);

  function cancelar() {
    if (ocupado.current && envio !== 'conAcuse') return;
    if (incierto && envio !== 'conAcuse') acciones.actualizar();
    salir();
  }

  function desafioVigente(desafio?: SelectionClosureChallenge) {
    if (!desafio || closureDeadlineValid(desafio.valid_until, Date.now())) return true;
    setConfirmacion(null);
    if (incierto) {
      setIncierto(null);
      acciones.actualizar();
      void cargar(false, padron ?? undefined);
    }
    setAviso(t('La confirmación venció. Revisa tu selección y toca «Asignar» de nuevo.'));
    return false;
  }

  async function enviar(intento: Intento) {
    if (ocupado.current || !desafioVigente(intento.desafio)) return;
    ocupado.current = true;
    setEnvio('enVuelo');
    setAviso('');
    const turno = generacion.current;
    try {
      await acciones.enviar(intento.cuerpo, intento.desafio);
      if (turno !== generacion.current) return;
      setEnvio('conAcuse');
      setIncierto(null);
      setConfirmacion(null);
      await acciones.terminado(id, nombre);
      if (turno === generacion.current) salir();
    } catch (err) {
      if (turno !== generacion.current) return;
      const { code: codigo, status, extra } = extractApiError(err);
      const destino = mapaDeErrores(codigo, status);
      setConfirmacion(null);
      setIncierto(null);
      switch (destino) {
        case 'cierre_requerido': {
          const rechazo = decodeSelectionClosureRejection(codigo, status, extra, { mesaCode: code, mode: 'consumo' });
          if (rechazo?.challenge) setConfirmacion({ cuerpo: intento.cuerpo, desafio: rechazo.challenge });
          else setAviso(t('No pudimos verificar la confirmación de cierre. Revisa tu selección y toca «Asignar» de nuevo.'));
          break;
        }
        case 'sin_respuesta':
          setIncierto(intento);
          setAviso(t('No pudimos confirmar el reparto. Puedes reintentar: no se asigna dos veces.'));
          break;
        case 'miembro_no_disponible':
          setAviso(t('No pudimos asignarle el plato a alguien de la lista. Elige a otras personas.'));
          if (padron) void cargar(false, padron);
          break;
        case 'corregido':
          setAviso(t('Alguien ya corrigió este plato. Elige a otras personas.'));
          break;
        case 'redondeo':
          setAviso(t('Este plato no se puede dividir así. Elige otra cantidad de personas.'));
          break;
        case 'padron_cambio':
        case 'cierre_cambio':
          setAviso(destino === 'padron_cambio' ? t('La lista de la mesa cambió. Elige de nuevo.')
            : t('La mesa cambió. Revisa la selección y confirma de nuevo si quieres cerrarla.'));
          if (destino === 'cierre_cambio') acciones.actualizar();
          void cargar(false);
          break;
        case 'no_aplica': acciones.ocultar(); salir(); break;
        case 'invitacion_pendiente': acciones.invitacionPendiente(); salir(); break;
        case 'recargar': acciones.actualizar(); salir(); break;
        case 'mesa_no_activa':
        case 'ya_tomado':
          acciones.avisar(destino === 'mesa_no_activa' ? t('La mesa ya no acepta cambios.') : t('Alguien ya tomó uno de esos consumos'));
          acciones.actualizar();
          salir();
          break;
        default:
          acciones.actualizar();
          setAviso(t('No pudimos dividir el plato. Intenta de nuevo.'));
      }
    } finally {
      ocupado.current = false;
      setEnvio('listo');
    }
  }

  function asignar() {
    if (ocupado.current || leyendo || errorLectura || !padron || confirmacion) return;
    if (incierto) {
      if (incierto.desafio) {
        if (desafioVigente(incierto.desafio)) setConfirmacion(incierto);
      } else void enviar(incierto);
      return;
    }
    const cuerpo = cuerpoDeReparto({ itemId: id, revision: padron.rosterRevision,
      ordinales, original, clave: newIdempotencyKey() });
    if (cuerpo) void enviar({ cuerpo });
  }

  if (confirmacion) {
    const elegidas = personas.filter(p => ordinales.includes(p.ordinal));
    const nombres = [...elegidas.filter(p => !p.mine).map(p => p.initials), ...elegidas.filter(p => p.mine).map(() => t('tú'))];
    return cierre(new Intl.ListFormat(locale).format(nombres), () => void enviar(confirmacion),
      () => { if (!ocupado.current) setConfirmacion(null); }, enVuelo);
  }

  return <HojaDeDecision titulo={t('Dividir {0}', nombre)}
    detalle={t('Elige quiénes lo comparten. Cada quien recibe la misma parte.')}
    cancelar={t('Cancelar')} onCancelar={cancelar}>
    {errorLectura ? <div role="alert">
      {t('No pudimos cargar a las personas de la mesa. Intenta de nuevo.')}
      <button type="button" className="btn btn-ghost" autoFocus onClick={() => {
        enfocarTrasReintento.current = true;
        void cargar(primeraLectura.current, padron ?? undefined);
      }}>{t('Reintentar')}</button>
    </div> : !padron && <p ref={carga} tabIndex={-1} role="status">{t('Cargando personas…')}</p>}
    {padron && <SeleccionDelReparto lista={lista} personas={personas} ordinales={ordinales} tope={tope}
      congelada={envio !== 'listo' || leyendo || errorLectura || !!incierto} alternar={ordinal => {
        if (ocupado.current) return;
        setAviso('');
        elegir(prev => prev.includes(ordinal) ? prev.filter(o => o !== ordinal) : [...prev, ordinal]);
      }} />}
    {aviso && <p ref={textoDelAviso} tabIndex={-1} role="alert">{aviso}</p>}
    <p id={avisoId}>{t('Cada persona verá su parte y podrá soltarla mientras la mesa esté abierta; tú no podrás deshacerlo.')}</p>
    <button type="button" ref={botonAsignar} className="btn btn-navy reparto-asignar" disabled={!padron || k < 2 || k > tope}
        aria-disabled={envio !== 'listo' || leyendo || errorLectura || undefined}
        aria-describedby={avisoId} onClick={asignar}>{enVuelo ? t('Asignando…') : incierto ? t('Reintentar') : t('Asignar')}</button>
  </HojaDeDecision>;
}

export function SeleccionDelReparto({ lista, personas, ordinales, tope, congelada, alternar }: {
  lista?: Ref<HTMLDivElement>;
  personas: ReturnType<typeof ordenDeLaHoja>; ordinales: readonly number[]; tope: number;
  congelada: boolean; alternar: (ordinal: number) => void;
}) {
  const { t } = useIdioma();
  const k = ordinales.length;
  return <>
    <div ref={lista} tabIndex={-1} className="reparto-personas" role="group" aria-label={t('Personas de la mesa')}>
      {personas.map(p => {
        const marcada = ordinales.includes(p.ordinal);
        const alTope = !marcada && k >= tope;
        return <button type="button" key={p.ordinal} className="reparto-persona" style={{ backgroundColor: p.color }}
          aria-label={p.mine ? t('Tú') : p.initials} aria-pressed={marcada}
          aria-disabled={alTope || undefined} disabled={congelada}
          onClick={() => {
            if (!alTope && !congelada) alternar(p.ordinal);
          }}>
          {p.mine ? t('Tú') : p.initials}{marcada && <span aria-hidden="true" className="reparto-marca">✓</span>}
        </button>;
      })}
    </div>
    <div aria-live="polite">
      {k < 2 ? t('Elige al menos 2 personas.') : k <= 4 ? t('{0} personas · {1} cada una', k, textoDeLaParte(k))
        : t('{0} personas · partes iguales', k)}
      {k >= tope && <p>{t('Máximo {0} personas para este plato.', tope)}</p>}
    </div>
  </>;
}
