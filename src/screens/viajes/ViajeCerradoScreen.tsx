import { olvidarLoDeViajes } from '../../api/ultimoVisto';
import { FilaItinerario, Itinerario } from './Itinerario';
import { InformacionDelConsumo } from '../../components/InformacionDelConsumo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { extractApiError } from '../../api/errors';
import { errorDeViaje, type ColorViaje, type MiembroViaje, type ResumenDeNotas, type ResumenDeViaje, type TipoAplicado } from '../../api/viajes';
import { useAuth } from '../../auth/AuthContext';
import { AppBottomBar } from '../../components/AppBottomBar';
import { AppHeaderBack } from '../../components/AppHeader';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/ui';
import { useIdioma, type Idioma } from '../../i18n/idioma';
import { goBack, navigate, replaceRoute } from '../../router';
import { formatMXN, formatMoneda } from '../../utils/format';
import { primerNombre } from '../../utils/identity';
import { etiquetaPorcion } from '../queConsumisteView';
import { anchoDeBarra, lineaDelViaje } from './listasView';
import { pedirInicioEnViajes } from './inicioEnViajes';
import { PortadaDelViaje, useFotosDeViajes } from './InsigniaDelViaje';
import { TiposAplicados, DesplegableMiembros, ESPERA_RECIBI_MS, HojaModal, HojaNoPuedeSalirVista, HojaSalirVista } from './ViajeScreen';
import { FilaDeNotas } from './FilaDeNotas';
import type { PorQueNoPuedeSalir } from './viajeView';
import { etiquetaTipoLugar, fechaCortaViaje, iconoTipoLugar, nombreDelLugar, type T } from './viajesView';
import './viajes.css';
import './viaje.css';
import './listas.css';
import { FilaDeTitulo } from '../../components/TarjetaDeTitulo';
import { nombreDePlato } from '../../utils/nombreDePlato';

/**
 * AF-VIAJES · D242 · el detalle de un viaje cerrado (1s): `GET …/resumen`.
 *
 * **Sólo lo propio (D240-17):** lo que consumiste, lo que pagaste, lo que te
 * transfirieron o transferiste, por tipo de lugar y lugar por lugar. Un renglón
 * abierto muestra sólo lo que elegiste tú. Nada de los demás: el dueño no lo
 * publica y la pantalla no lo pide.
 *
 * Si el viaje todavía no está cerrado (409 `viaje_not_closed`), la ruta pasa a
 * la del viaje abierto, que es donde vive. El 404 es uno solo (n325).
 *
 * H02 · App Backend 2.172.1 · D242-2: al pie, «Salir del viaje». El dueño deja
 * salir con las transferencias propias confirmadas; salir no borra nada, y el
 * viaje deja de aparecer para quien sale (vuelve a Inicio › Viajes).
 */
type HojaDeSalida = { readonly tipo: 'salir'; readonly abiertaEn: number } | { readonly tipo: 'no_puede'; readonly razon: PorQueNoPuedeSalir };

export type CargaDeResumen =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'error' }
  | { readonly estado: 'no_disponible' }
  | { readonly estado: 'listo'; readonly resumen: ResumenDeViaje };

/** Qué hace la pantalla cuando el dueño no devuelve el resumen. Puro. */
export function destinoDelError(err: unknown): 'abrir_viaje' | 'no_disponible' | 'reintentar' {
  const { status, code } = extractApiError(err);
  if (status === 409 && code === 'viaje_not_closed') return 'abrir_viaje';
  if (errorDeViaje(err).tipo === 'no_disponible') return 'no_disponible';
  return 'reintentar';
}

export function ViajeCerradoScreen({ viajeId }: { viajeId: string }) {
  const { t, idioma } = useIdioma();
  const { session } = useAuth();
  const [carga, setCarga] = useState<CargaDeResumen>({ estado: 'cargando' });
  // D285 · el cuadro de la tarjeta: el resumen no trae el color ni la foto del viaje; los trae el detalle (que responde
  // también con el viaje cerrado). Si no llega, queda la inicial sobre el turquesa.
  // D290 · y el resumen de las notas (`viaje_version=11`), para la fila «Notas».
  const [delViaje, setDelViaje] = useState<{
    readonly itinerario?: { total: number } | null;
    readonly color: ColorViaje | null;
    readonly has_photo: boolean;
    readonly tipos?: readonly TipoAplicado[];
    readonly notas: ResumenDeNotas;
    readonly miembros: readonly MiembroViaje[];
  } | null>(null);
  const fotos = useFotosDeViajes(delViaje?.has_photo ? [{ id: viajeId, has_photo: true }] : null);
  const [lecturaMiembros, setLecturaMiembros] = useState(0);
  const [intento, setIntento] = useState(0);
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(() => new Set());
  const toast = useToast();
  const [hoja, setHoja] = useState<HojaDeSalida | null>(null);
  const [enviando, setEnviando] = useState(false);
  const inicial = useRef<HTMLButtonElement | null>(null);
  const nombre = carga.estado === 'listo' ? carga.resumen.nombre : '';
  const confirmandoSalida = useRef(false);
  const montada = useRef(true);
  useEffect(() => {
    montada.current = true;
    return () => { montada.current = false; };
  }, []);
  const cerrarHoja = () => { if (!confirmandoSalida.current) setHoja(null); };

  async function confirmarSalida() {
    if (hoja?.tipo !== 'salir' || confirmandoSalida.current || enviando) return;
    if (performance.now() - hoja.abiertaEn < ESPERA_RECIBI_MS) return;
    confirmandoSalida.current = true;
    setEnviando(true);
    try {
      await api.salirDeViaje(viajeId);
      olvidarLoDeViajes();
      if (!montada.current) return;
      setHoja(null);
      toast(t('Saliste de {0}.', nombre), { sobreLaBarra: true });
      pedirInicioEnViajes();
      navigate('home');
    } catch (err) {
      if (!montada.current) return;
      const e = errorDeViaje(err);
      if (e.tipo === 'transferencias_pendientes') setHoja({ tipo: 'no_puede', razon: { tipo: 'pendientes', pendientes: e.pendientes } });
      else if (e.tipo === 'no_puede_salir') setHoja({ tipo: 'no_puede', razon: { tipo: 'motivo', motivo: e.motivo } });
      else if (e.tipo === 'no_disponible') {
        setHoja(null);
        setCarga({ estado: 'no_disponible' });
      } else toast(t('No pudimos guardarlo. Prueba de nuevo.'), { sobreLaBarra: true });
    } finally {
      confirmandoSalida.current = false;
      if (montada.current) setEnviando(false);
    }
  }

  useEffect(() => {
    let vivo = true;
    setCarga({ estado: 'cargando' });
    api.getResumenDeViaje(viajeId)
      .then((resumen) => { if (vivo) setCarga(actual => actual.estado === 'no_disponible' ? actual : { estado: 'listo', resumen }); })
      .catch((err: unknown) => {
        if (!vivo) return;
        const destino = destinoDelError(err);
        if (destino === 'abrir_viaje') replaceRoute('viaje', viajeId);
        else setCarga({ estado: destino === 'no_disponible' ? 'no_disponible' : 'error' });
      });
    return () => { vivo = false; };
  }, [viajeId, intento]);

  useEffect(() => {
    let vivo = true;
    api.getViaje(viajeId)
      .then((v) => { if (vivo) setDelViaje({ itinerario: v.itinerario, tipos: v.tipos_de_cambio, color: v.color, has_photo: v.has_photo, notas: v.notas, miembros: v.miembros }); })
      .catch((err: unknown) => {
        if (!vivo) return;
        if (errorDeViaje(err).tipo === 'no_disponible') {
          setDelViaje(null);
          setCarga({ estado: 'no_disponible' });
        }
      });
    return () => { vivo = false; };
  }, [viajeId, lecturaMiembros]);

  const [leyendoPlan, verPlan] = useState(false);
  const cerrarPlan = useCallback(() => verPlan(false), []);
  if (leyendoPlan && delViaje?.itinerario?.total) return <div className="screen has-appbar">
    <Itinerario id={viajeId} volver={cerrarPlan} />
    <AppBottomBar active={null} />
  </div>;

  const alternar = (ticketId: string) => {
    setAbiertos((prev) => {
      const sig = new Set(prev);
      if (sig.has(ticketId)) sig.delete(ticketId);
      else sig.add(ticketId);
      return sig;
    });
  };

  return (
    <div className="screen has-appbar">
      <AppHeaderBack nombreDePila={primerNombre(session) ?? undefined} onBack={() => goBack('viajes', 'cerrados')} />
      <VistaDelViajeCerrado
        carga={carga}
        t={t}
        idioma={idioma}
        abiertos={abiertos}
        onAlternar={alternar}
        onReintentar={() => setIntento((n) => n + 1)}
        onVerViajes={() => navigate('viajes', 'abiertos')}
        onSalir={() => setHoja({ tipo: 'salir', abiertaEn: performance.now() })}
        miembros={delViaje?.miembros}
        onRefrescarMiembros={() => setLecturaMiembros((n) => n + 1)}
        color={delViaje?.color ?? null}
        foto={delViaje?.has_photo ? fotos.fotoDe(viajeId) : null}
        tipos={delViaje?.tipos}
        notas={delViaje?.notas ?? null}
        plan={<FilaItinerario id={viajeId} resumen={delViaje?.itinerario} abrir={() => verPlan(true)} />}
        onNotas={() => navigate('viaje-notas', viajeId)}
      />
      <AppBottomBar active={null} />
      {carga.estado === 'listo' && hoja?.tipo === 'salir' && (
        <HojaModal key="salir" etiqueta={t('¿Salir de {0}?', nombre)} inicial={inicial} onCerrar={cerrarHoja}>
          <HojaSalirVista
            nombre={nombre}
            enviando={enviando}
            inicial={inicial}
            onConfirmar={() => void confirmarSalida()}
            onCancelar={cerrarHoja}
          />
        </HojaModal>
      )}
      {carga.estado === 'listo' && hoja?.tipo === 'no_puede' && (
        <HojaModal key="no_puede_salir" etiqueta={t('Todavía no puedes salir de {0}', nombre)} inicial={inicial} onCerrar={cerrarHoja}>
          <HojaNoPuedeSalirVista viaje={{ nombre }} razon={hoja.razon} inicial={inicial} onEntendido={cerrarHoja} />
        </HojaModal>
      )}
    </div>
  );
}

export interface VistaDelViajeCerradoProps {
  readonly carga: CargaDeResumen;
  readonly t: T;
  readonly idioma: Idioma;
  /** Los `ticket_id` de los renglones desplegados. */
  readonly abiertos: ReadonlySet<string>;
  readonly onAlternar: (ticketId: string) => void;
  readonly onReintentar: () => void;
  readonly onVerViajes: () => void;
  /** H02 · «Salir del viaje», al pie del resumen. */
  readonly onSalir?: () => void;
  /** D285 · el color y la foto del viaje, para el cuadro de la tarjeta. */
  readonly miembros?: readonly MiembroViaje[];
  readonly onRefrescarMiembros?: () => void;
  readonly color?: ColorViaje | null;
  readonly foto?: string | null;
  /** D290 · el resumen de las notas (del detalle; `null` mientras no llega) y la fila que abre el pizarrón. */
  readonly tipos?: readonly TipoAplicado[];
  readonly notas?: ResumenDeNotas | null;
  readonly plan?: React.ReactNode;
  readonly onNotas?: () => void;
}

/** La tarjeta de título y el contenido: pura, sin red ni efectos. */
export function VistaDelViajeCerrado({
  carga, t, idioma, abiertos, onAlternar, onReintentar, onVerViajes, onSalir, miembros, onRefrescarMiembros, color = null, foto = null, tipos, notas = null, plan, onNotas,
}: VistaDelViajeCerradoProps) {
  if (carga.estado !== 'listo') {
    return (
      <>
        <div className="title-card">
          <FilaDeTitulo icono="archivo">
            {carga.estado === 'cargando' ? (
              <span className="title-card-siluetas" aria-hidden="true">
                <span className="title-card-silueta" />
                <span className="title-card-silueta title-card-silueta--sub" />
              </span>
            ) : (
              <h1 className="title-card-title">{t('Viajes cerrados')}</h1>
            )}
          </FilaDeTitulo>
        </div>
        <div className="scroll vj-scroll">
          {carga.estado === 'cargando' ? (
            <div aria-busy="true" aria-label={t('Cargando…')}>
              <div className="vj-card">
                <span className="sk-line tall w100" />
                <span className="sk-line w70" />
                <span className="sk-line w55" />
              </div>
            </div>
          ) : carga.estado === 'no_disponible' ? (
            <div className="vj-card vjd-no-disponible">
              <p className="vjd-no-disponible-texto">{t('Este viaje ya no está disponible.')}</p>
              <button type="button" className="btn btn-navy" onClick={onVerViajes}>
                {t('Ver tus viajes')}
              </button>
            </div>
          ) : (
            <div className="state-error">
              <div className="state-error-row">
                <Icon name="x-circle" size={22} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="state-error-title">{t('No pudimos cargar el viaje')}</div>
                  <p className="state-error-body">{t('Revisa la conexión y prueba de nuevo.')}</p>
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onReintentar}>
                {t('Reintentar')}
              </button>
            </div>
          )}
        </div>
      </>
    );
  }

  const r = carga.resumen;
  return (
    <>
      <div className="title-card">
        <FilaDeTitulo cuadro={<PortadaDelViaje nombre={r.nombre} color={color} foto={foto} />}>
          <h1 className="title-card-title">{r.nombre}</h1>
          <div className="title-card-sub">
            {lineaDelViaje(r, idioma, t)}
            {' · '}
            {t('Cerrado')}
          </div>
        </FilaDeTitulo>
      </div>
      <div className="scroll vj-scroll">
        {miembros && <DesplegableMiembros viajeId={r.viaje_id} miembros={miembros} onRefrescar={onRefrescarMiembros} />}
        <dl className="vj-card vjd-resumen">
          <div className="vjd-fila vjd-fila--total">
            <dt>{t('Consumiste')}</dt>
            <dd>{formatMXN(r.consumiste_cents)}</dd>
          </div>
          <div className="vjd-fila">
            <dt>{t('Pagaste en tickets')}</dt>
            <dd>{formatMXN(r.pagaste_en_tickets_cents)}</dd>
          </div>
          {r.te_transfirieron_cents > 0 && (
            <div className="vjd-fila">
              <dt>{t('Te transfirieron')}</dt>
              <dd>{formatMXN(r.te_transfirieron_cents)}</dd>
            </div>
          )}
          {r.transferiste_cents > 0 && (
            <div className="vjd-fila">
              <dt>{t('Transferiste')}</dt>
              <dd>{formatMXN(r.transferiste_cents)}</dd>
            </div>
          )}
        </dl>

        {r.por_tipo_de_lugar.length > 0 && (
          <section className="vj-card vjd-tipos">
            <h2 className="vj-seccion">{t('Por tipo de lugar')}</h2>
            <ul className="vjd-tipos-lista">
              {r.por_tipo_de_lugar.map((p) => (
                <li key={p.tipo_lugar}>
                  <div className="vjd-tipo-fila">
                    <span className="vjd-tipo-nombre">{etiquetaTipoLugar(p.tipo_lugar, t, true)}</span>
                    <span className="vjd-tipo-monto">{formatMXN(p.monto_cents)}</span>
                  </div>
                  <span className="vjd-barra" aria-hidden="true">
                    <span className="vjd-barra-relleno" style={{ width: `${anchoDeBarra(p.monto_cents, r.por_tipo_de_lugar)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {r.lugares.length > 0 && (
          <>
            <h2 className="vj-seccion">{t('Lugares visitados · {0}', r.lugares.length)}</h2>
            <ul className="vjd-lugares">
              {r.lugares.map((l) => (
                <RenglonDeLugar
                  key={l.ticket_id}
                  lugar={l}
                  viajeId={r.viaje_id}
                  t={t}
                  idioma={idioma}
                  abierto={abiertos.has(l.ticket_id)}
                  onAlternar={() => onAlternar(l.ticket_id)}
                />
              ))}
            </ul>
          </>
        )}
        {/* D290 · Mati: «Debajo de «Lugares visitados»». Las notas quedan para leer. */}
        <TiposAplicados tipos={tipos} />
        {plan}
        {onNotas && <FilaDeNotas resumen={notas} onAbrir={onNotas} />}
        {onSalir && (
          <button type="button" className="vjv-salir" onClick={onSalir}>
            {t('Salir del viaje')}
          </button>
        )}
      </div>
    </>
  );
}

function RenglonDeLugar({ lugar: l, viajeId, t, idioma, abierto, onAlternar }: {
  viajeId: string; lugar: ResumenDeViaje['lugares'][number]; t: T; idioma: Idioma; abierto: boolean; onAlternar: () => void;
}) {
  const fecha = fechaCortaViaje(l.fecha_ticket, idioma);
  const desplegable = l.items.length > 0;
  const idItems = `vjd-items-${l.ticket_id}`;
  const contenido = (
    <>
      <span className="vjd-lugar-ico" aria-hidden="true">
        <Icon name={iconoTipoLugar(l.tipo_lugar)} size={20} />
      </span>
      <span className="vjd-lugar-cuerpo">
        <span className="vjd-lugar-nombre">{nombreDelLugar(l.lugar, l.tipo_lugar, t)}</span>
        {(fecha || l.pagaste_tu) && (
          <span className="vjd-lugar-sub">
            {fecha}
            {fecha && l.pagaste_tu && ' · '}
            {l.pagaste_tu && t('Pagaste tú')}
          </span>
        )}
      </span>
      <span className="vjd-lugar-monto">{formatMoneda(l.mi_monto_cents, l.moneda)}</span>
      {desplegable ? (
        <span className="vjd-lugar-chevron" aria-hidden="true">
          <Icon name="chevron-down" size={18} />
        </span>
      ) : (
        <span className="vjd-lugar-chevron vjd-lugar-chevron--vacio" aria-hidden="true" />
      )}
    </>
  );
  return (
    <li className="vj-card vjd-lugar">
      {desplegable ? (
        <button type="button" className="vjd-lugar-cabeza" aria-expanded={abierto} aria-controls={idItems} onClick={onAlternar}>
          {contenido}
        </button>
      ) : (
        <div className="vjd-lugar-cabeza">{contenido}</div>
      )}
      {desplegable && (
        <ul id={idItems} className="vjd-items" hidden={!abierto}>
          {l.items.map((i, k) => (
            <li key={k} className="vjd-item">
              <InformacionDelConsumo caja={i.ticket_crop} nombre={nombreDePlato(i.name)} origen={{ tipo: 'viaje', viajeId, ticketId: l.ticket_id }} />
              <span>
                {nombreDePlato(i.name)}
                {i.fraction_bps < 10000 && ` · ${etiquetaPorcion(i.fraction_bps, t)}`}
              </span>
              <span className="vjd-item-monto">{formatMoneda(i.amount_cents, l.moneda)}</span>
            </li>
          ))}
        </ul>
      )}
      {l.asignado_al_cierre_cents > 0 && (
        <p className="vjd-asignado">{t('Incluye {0} que se te asignó al cerrar.', formatMoneda(l.asignado_al_cierre_cents, l.moneda))}</p>
      )}
    </li>
  );
}
