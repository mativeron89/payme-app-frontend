import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { extractApiError } from '../api/errors';
import type { StoredSession } from '../api/storage';
import {
  leerUnaVez, permisoDeSugerencias, recordarPermisoDeSugerencias, useCapacidadesOpcionales, type CapacidadOpcional,
  type ConsentimientosOpcionales, type EstadoDeConsentimiento, type FinalidadOpcional,
} from '../api/sugerencias';
import { useIdioma } from '../i18n/idioma';
import { PATH_PRIVACIDAD } from '../public/publicRoute';
import { ERROR_CAMBIO, ERROR_LECTURA, fotoHabilitada, type EstadoPrivacidadFoto } from './PrivacidadFotoPanel';
import { useAgenteDeSesion } from '../agente/useAgente';

/** Key por cuenta: ninguna respuesta ni elección de otra sesión se reutiliza (como `PrivacidadFotoPanel`). */
export function SeccionPrivacidad({ session }: { readonly session: StoredSession }) {
  return <Seccion key={`${session.family_id}:${session.principal_id}`} session={session} />;
}

function Seccion({ session }: { readonly session: StoredSession }) {
  // Lee (una vez por sesión) el estado del agente: de ahí sale la capacidad de «Recomendaciones».
  useAgenteDeSesion(session);
  const capacidades = useCapacidadesOpcionales();
  const lista = useListaDeConsentimientos(session, capacidades.sugerencias !== null
    || capacidades.recomendaciones !== null);
  const sugerencias = useFilaOpcional('sugerencias', session, capacidades.sugerencias, lista);
  const recomendaciones = useFilaOpcional('recomendaciones', session, capacidades.recomendaciones, lista);
  return <SeccionPrivacidadView sugerencias={sugerencias} recomendaciones={recomendaciones} />;
}

export function SeccionPrivacidadView({ sugerencias, recomendaciones }: {
  readonly sugerencias: JSX.Element | null;
  readonly recomendaciones: JSX.Element | null;
}) {
  const { t } = useIdioma();
  if (!sugerencias && !recomendaciones) return null;
  return (
    <section className="card config-card privacidad-seccion" aria-labelledby="privacidad-titulo">
      <h2 id="privacidad-titulo" className="privacidad-titulo">{t('Privacidad')}</h2>
      {sugerencias}
      {recomendaciones}
    </section>
  );
}

// Mantener el foco en la misma fila cuando se reemplaza un control por el otro.
function useFocoDeFila(ocupado: boolean, consultar: boolean) {
  const boton = useRef<HTMLButtonElement>(null);
  const control = useRef<HTMLInputElement>(null);
  const pendiente = useRef(false);
  useEffect(() => {
    if (!pendiente.current || ocupado) return;
    pendiente.current = false;
    if (document.activeElement !== document.body) return;
    if (consultar) boton.current?.focus();
    else control.current?.focus();
  }, [ocupado, consultar]);
  return { boton, control, recordar: () => { pendiente.current = true; } };
}

/** D499 b5 · la fila simple de la foto. D505 · sólo el título (sin descripción), el enlace al Aviso, los mensajes y el interruptor. */
export function FilaFotoView({ estado, onCambiar, onConsultar }: {
  readonly estado: EstadoPrivacidadFoto;
  readonly onCambiar: () => void;
  readonly onConsultar: () => void;
}) {
  const { t } = useIdioma();
  const { permiso, ocupado, error } = estado;
  const [consultando, setConsultando] = useState(false);
  useEffect(() => { if (!ocupado) setConsultando(false); }, [ocupado]);
  const mostrarConsulta = !!error || (consultando && ocupado);
  const foco = useFocoDeFila(ocupado, mostrarConsulta && !permiso);
  const habilitado = fotoHabilitada(estado, false);
  const nota = error === ERROR_LECTURA ? t('No pudimos confirmar el estado del permiso. Puedes consultar de nuevo.')
    : error === ERROR_CAMBIO ? t('No se confirmó el cambio. Consulta el estado antes de volver a intentarlo.')
      : error ? t('No recibimos la confirmación del cambio. El estado mostrado corresponde a una nueva consulta.')
        : !ocupado && permiso && !permiso.granted && !habilitado ? t('Este permiso no está disponible para activarlo en este momento.')
          : null;
  return (
    <div className="list-row privacidad-fila" style={{ cursor: 'default' }} aria-busy={ocupado}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div id="privacidad-foto-titulo" style={{ fontSize: 'var(--fs-legacy-sm)', fontWeight: 600 }}>
          {t('Mostrar mi foto a personas que no son mis amigos')}
        </div>
        <a className="caption privacidad-enlace" href={PATH_PRIVACIDAD} target="_blank" rel="noreferrer">
          {t('Más en el Aviso de Privacidad.')}
        </a>
        {nota && <div className="caption privacidad-mensaje" role={error ? 'alert' : 'status'}>{nota}</div>}
        {mostrarConsulta && (
          <button type="button" className="btn btn-ghost btn-sm privacidad-consultar" ref={foco.boton}
            aria-disabled={ocupado} onClick={() => {
              if (ocupado) return;
              foco.recordar();
              setConsultando(true);
              onConsultar();
            }}>
            {t('Consultar estado')}
          </button>
        )}
      </div>
      {(permiso !== null || !mostrarConsulta) && <input ref={foco.control}
        type="checkbox"
        role="switch"
        className="notif-switch"
        aria-labelledby="privacidad-foto-titulo"
        checked={permiso?.granted === true}
        disabled={!habilitado}
        onChange={() => { foco.recordar(); onCambiar(); }}
      />}
    </div>
  );
}

/** Los estados de la fila de D415 (propuesta 9ffd3bdb…), que D426 reusa. */
export type MensajeDeFila = 'no_elegible' | 'por_ahora' | 'no_se_guardo';

/** El mensaje de un rechazo del dueño (`account-consents-v1`): nunca dice «menor» ni «edad». */
export function mensajeDeRechazo(err: unknown): MensajeDeFila {
  // La capacidad se apagó entre la lectura y el gesto (revalidación local de la fachada).
  if (err instanceof Error && err.message === 'consent_grant_unavailable') return 'por_ahora';
  const { status } = extractApiError(err);
  if (status === 403) return 'no_elegible';
  if (status === 409) return 'por_ahora';
  return 'no_se_guardo';
}

// Un rechazo explícito deja intacta la última lectura. Si no hubo confirmación,
// sólo el GET puede resolver la duda. Nunca repetir la escritura.
export async function trasErrorDePermiso(err: unknown, finalidad: FinalidadOpcional, session: StoredSession,
  activar: boolean): Promise<{ estado?: EstadoDeConsentimiento | null; mensaje: MensajeDeFila | null }> {
  const { status } = extractApiError(err);
  const mensaje = mensajeDeRechazo(err);
  if (mensaje !== 'no_se_guardo' || (status !== null && status >= 400 && status < 500 && status !== 408)) {
    return { mensaje };
  }
  try {
    const estado = await api.getConsentimiento(finalidad, session);
    return { estado, mensaje: estado.granted === activar ? null : mensaje };
  } catch {
    return { estado: null, mensaje: 'por_ahora' };
  }
}

export function FilaPermisoOpcionalView({ finalidad, estado, ocupado, mensaje, onCambiar, onConsultar, soloRevocar = false }: {
  readonly finalidad: FinalidadOpcional;
  /** O1 · con la capacidad apagada: el interruptor sólo apaga; nunca otorga. */
  readonly soloRevocar?: boolean;
  readonly estado: EstadoDeConsentimiento | null;
  readonly ocupado: boolean;
  readonly mensaje: MensajeDeFila | null;
  readonly onConsultar?: () => void;
  readonly onCambiar: (activar: boolean) => void;
}) {
  const { t } = useIdioma();
  // Los textos aprobados, literales: D415 y D426. D554 · el de «Recomendaciones» lo propuso App Frontend con lo que
  // dice el contrato del dueño (la finalidad de `consent.js` y R-4 a): queda para revisar antes de encenderla.
  const titulo = finalidad === 'sugerencias' ? t('Sugerencias para dividir')
    : finalidad === 'analisis_interno' ? t('Análisis interno de PayMe') : t('Recomendaciones');
  const texto = finalidad === 'sugerencias'
    ? t('PayMe te sugiere cómo dividir según las mesas que abriste. Sólo lo ves tú.')
    : finalidad === 'analisis_interno'
      ? t('Opcional. PayMe analiza, sin tu nombre, cómo se consume en las mesas. No llega a restaurantes ni a otros usuarios. Puedes apagarlo.')
      : t('Opcional. PayMe usa lo que comes, tu horario y tu ubicación del momento para recomendarte lugares cerca. Tu ubicación no se guarda. Puedes apagarlo.');
  const aviso = mensaje === 'no_elegible' ? t('Esta opción no está disponible para tu cuenta.')
    : mensaje === 'por_ahora' ? t('Por ahora no está disponible. Prueba de nuevo más tarde.')
      : mensaje === 'no_se_guardo' ? t('No se pudo guardar') : null;
  const consultar = estado === null && mensaje !== null;
  const foco = useFocoDeFila(ocupado, consultar);
  const id = `privacidad-${finalidad}`;
  return (
    <div className="list-row privacidad-fila privacidad-fila--con-texto" style={{ cursor: 'default' }} aria-busy={ocupado}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div id={`${id}-titulo`} style={{ fontSize: 'var(--fs-legacy-sm)', fontWeight: 600 }}>{titulo}</div>
        <div id={`${id}-texto`} className="caption">{texto}</div>
        <a className="caption privacidad-enlace" href={PATH_PRIVACIDAD} target="_blank" rel="noreferrer">
          {t('Más en el Aviso de Privacidad.')}
        </a>
        {aviso && <div className="caption privacidad-mensaje" role="status">{aviso}</div>}
        {consultar && onConsultar && (
          <button type="button" className="btn btn-ghost btn-sm privacidad-consultar" ref={foco.boton}
            aria-disabled={ocupado} onClick={() => {
              if (ocupado) return;
              foco.recordar();
              onConsultar();
            }}>
            {t('Consultar estado')}
          </button>
        )}
      </div>
      {!consultar && <input ref={foco.control}
        type="checkbox"
        role="switch"
        className="notif-switch"
        aria-labelledby={`${id}-titulo`}
        aria-describedby={`${id}-texto`}
        checked={estado?.granted === true}
        disabled={ocupado || estado === null || (soloRevocar && !estado.granted)}
        onChange={(e) => { if (!soloRevocar || !e.target.checked) { foco.recordar(); onCambiar(e.target.checked); } }}
      />}
    </div>
  );
}

export type ModoDeFilaOpcional = 'oculta' | 'normal' | 'solo_revocar';

/**
 * O1 · cómo se muestra una fila opcional:
 * - sin la capacidad anunciada: oculta (y no se lee nada);
 * - encendida: normal;
 * - apagada: oculta hasta leer el estado; con el permiso otorgado, sólo para revocar; sin él, oculta. Una fila que ya
 *   se mostró en esta pantalla sigue (apagada y sin poder activarse) después de revocar, para que no desaparezca bajo
 *   el dedo.
 */
export function modoDeFilaOpcional(capacidad: CapacidadOpcional | null, estado: EstadoDeConsentimiento | null,
  leido: boolean, yaVisible: boolean): ModoDeFilaOpcional {
  if (capacidad === null) return 'oculta';
  if (capacidad.enabled) return 'normal';
  if (!leido) return 'oculta';
  return estado?.granted === true || yaVisible ? 'solo_revocar' : 'oculta';
}

interface ListaLeida {
  readonly leida: boolean;
  readonly error: boolean;
  readonly estados: ConsentimientosOpcionales;
}
const SIN_LEER: ListaLeida = { leida: false, error: false, estados: {} };

/** O1 · la lista de la sección: un pedido, con single-flight por cuenta (`leerUnaVez`). Sin capacidad anunciada, nada. */
function useListaDeConsentimientos(session: StoredSession, anunciadas: boolean): ListaLeida {
  const [lista, setLista] = useState<ListaLeida>(SIN_LEER);
  const sesionRef = useRef(session);
  sesionRef.current = session;
  const cuenta = `${session.family_id}:${session.principal_id}`;
  useEffect(() => {
    let vigente = true;
    setLista(SIN_LEER);
    if (!anunciadas) return () => { vigente = false; };
    leerUnaVez(cuenta, () => api.getConsentimientosOpcionales(sesionRef.current)).then(
      (estados) => {
        if (!vigente) return;
        setLista({ leida: true, error: false, estados });
        const s = estados.sugerencias;
        if (s) recordarPermisoDeSugerencias(s.granted);
      },
      () => { if (vigente) setLista({ leida: true, error: true, estados: {} }); },
    );
    return () => { vigente = false; };
  }, [cuenta, anunciadas]);
  return lista;
}

function useFilaOpcional(finalidad: FinalidadOpcional, session: StoredSession, capacidad: CapacidadOpcional | null,
  lista: ListaLeida): JSX.Element | null {
  // Lo que cambió en esta pantalla (activar o revocar) manda sobre lo leído.
  // undefined usa la lista inicial. null indica que la relectura falló.
  const [cambiado, setCambiado] = useState<EstadoDeConsentimiento | null>();
  const [ocupado, setOcupado] = useState(false);
  const [mensajeDelCambio, setMensajeDelCambio] = useState<MensajeDeFila | null>(null);
  const epoca = useRef(0);
  const yaVisible = useRef(false);
  const sesionRef = useRef(session);
  sesionRef.current = session;
  const cuenta = `${session.family_id}:${session.principal_id}`;

  useEffect(() => {
    epoca.current += 1;
    setCambiado(undefined);
    setOcupado(false);
    setMensajeDelCambio(null);
    yaVisible.current = false;
  }, [finalidad, cuenta]);

  // Ausente de una lista bien leída: nunca otorgado (la lista sólo trae lo otorgable o lo otorgado).
  const leido: EstadoDeConsentimiento | null = !lista.leida || lista.error ? null
    : lista.estados[finalidad] ?? { purpose_key: finalidad, granted: false, state: 'never' };
  const estado = cambiado === undefined ? leido : cambiado;
  const modo = modoDeFilaOpcional(capacidad, estado, lista.leida, yaVisible.current);
  if (modo !== 'oculta') yaVisible.current = true;
  const soloRevocar = modo === 'solo_revocar';
  // Una consulta fallida no afirma ninguna posición del interruptor.
  const mensaje = mensajeDelCambio ?? (cambiado === undefined && lista.error ? 'por_ahora' : null);

  async function consultar() {
    if (ocupado || estado !== null) return;
    const marca = ++epoca.current;
    setOcupado(true);
    try {
      const actual = await api.getConsentimiento(finalidad, sesionRef.current);
      if (marca !== epoca.current) return;
      setCambiado(actual);
      setMensajeDelCambio(null);
      if (finalidad === 'sugerencias') recordarPermisoDeSugerencias(actual.granted);
    } catch {
      if (marca === epoca.current) setMensajeDelCambio('por_ahora');
    } finally {
      if (marca === epoca.current) setOcupado(false);
    }
  }

  async function cambiar(activar: boolean) {
    if (ocupado || !lista.leida || estado === null || (activar && soloRevocar)) return;
    const marca = ++epoca.current;
    setOcupado(true);
    setMensajeDelCambio(null);
    try {
      const s = sesionRef.current;
      const nuevo = activar
        ? await api.grantConsentimiento(finalidad, (await api.getPrivacyNotice()).legal_text, s)
        : await api.revokeConsentimiento(finalidad, s);
      if (marca !== epoca.current) return;
      setCambiado(nuevo);
      if (finalidad === 'sugerencias') recordarPermisoDeSugerencias(nuevo.granted);
    } catch (err) {
      if (marca !== epoca.current) return;
      const resultado = await trasErrorDePermiso(err, finalidad, sesionRef.current, activar);
      if (marca !== epoca.current) return;
      if (resultado.estado !== undefined) {
        setCambiado(resultado.estado);
        if (finalidad === 'sugerencias') {
          if (resultado.estado) recordarPermisoDeSugerencias(resultado.estado.granted);
          else permisoDeSugerencias.olvidar();
        }
      }
      setMensajeDelCambio(resultado.mensaje);
    } finally {
      if (marca === epoca.current) setOcupado(false);
    }
  }

  // Con la capacidad apagada, un error de lectura no muestra una fila: no hay nada que revocar que se sepa.
  if (modo === 'oculta' || (soloRevocar && estado === null && cambiado !== null)) return null;
  return <FilaPermisoOpcionalView finalidad={finalidad} estado={estado} ocupado={ocupado || !lista.leida} mensaje={mensaje}
    soloRevocar={soloRevocar} onConsultar={consultar} onCambiar={(activar) => { void cambiar(activar); }} />;
}
