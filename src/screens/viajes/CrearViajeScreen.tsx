import { useImportarPlan } from './ImportarPlan';
import { useEffect, useRef, useState } from 'react';
import { api, newIdempotencyKey } from '../../api';
import { extractApiError } from '../../api/errors';
import { errorDeViaje } from '../../api/viajes';
import { useAuth } from '../../auth/AuthContext';
import { AppHeaderBack } from '../../components/AppHeader';
import { useIdioma } from '../../i18n/idioma';
import { goBack, navigate } from '../../router';
import { primerNombre } from '../../utils/identity';
import { CampoDeBusqueda, FilaPersona, ResultadosDeBusqueda, useBuscadorDeMiembros } from './BuscadorDeMiembros';
import { CampoHoraDeCierre } from './CampoHoraDeCierre';
import {
  completarCampo,
  contenidoDelPedido,
  fechasInvertidas,
  filaDe,
  HORA_DE_CIERRE_POR_DEFECTO,
  llaveParaElPedido,
  MAX_AGREGADOS,
  mensajeAlCrear,
  puedeCrear,
  type Candidato,
  type FilaDePersona,
  type LlaveDelPedido,
  type VistaDeBusqueda,
} from './crearViajeView';
import { iniciales } from './viajesView';
import './viajes.css';
import './crear.css';
import { olvidarLoDeViajes } from '../../api/ultimoVisto';
import { FilaDeTitulo } from '../../components/TarjetaDeTitulo';

/**
 * AF-VIAJES · D242 · 1d «Crear viaje» y 1e «buscar por @usuario»
 * (`POST /api/viajes`).
 *
 * Nombre (obligatorio), fechas Del/Al (opcionales, D242-5), con «Al» la hora de cierre (D279, 23:59 por defecto) y
 * miembros: amigos
 * aceptados (por su id) o lo que muestra la búsqueda por @ (por su @), hasta 19
 * más yo. A cada uno le llega una invitación; entran al aceptarla. Al crear, se
 * va directo al viaje.
 *
 * La búsqueda por @ es la misma de «Agregar amigo» (`BuscarPorArroba`): espera
 * `ESPERA_MS` sin teclear, sólo con 3+ caracteres del alfabeto del @ y sólo con
 * `features.username` encendida. De nadie se ve el correo.
 */

import { DestinoYMoneda, sinDestino, type Destino } from './SelectorDeMoneda';

export function CrearViajeScreen() {
  const { t } = useIdioma();
  const { session } = useAuth();

  const [destino, setDestino] = useState(sinDestino);
  const [nombre, setNombre] = useState('');
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; };
  }, []);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [hora, setHora] = useState(HORA_DE_CIERRE_POR_DEFECTO);
  const [agregados, setAgregados] = useState<readonly Candidato[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const foco = useRef<Element | null>(null);
  useEffect(() => {
    if (enviando || !error) return;
    if (document.activeElement === document.body && foco.current instanceof HTMLElement) foco.current.focus();
    foco.current = null;
  }, [enviando, error]);
  const llave = useRef<LlaveDelPedido | null>(null);
  const { texto, setTexto, secciones, vista: busquedaVista, arrobaHabilitada, miArroba } = useBuscadorDeMiembros(agregados);

  const plan = useImportarPlan({
    ocupado: enviando, moneda: destino.destino_pais ? destino.moneda : undefined,
    alTerminarCreacion: id => { if (vivo.current) navigate('viaje', id); },
    preparar: (vista, previo) => {
      cambio();
      setNombre(actual => completarCampo(actual, vista.nombre_sugerido));
      setDesde(actual => completarCampo(actual, previo.rango?.desde));
      setHasta(actual => completarCampo(actual, previo.rango?.hasta));
    },
  });

  function cambio() {
    setError(null);
  }

  function agregar(clave: string) {
    if (enviando) return;
    const c = [...secciones.amigos, ...secciones.otros].find((x) => x.clave === clave);
    if (!c) return;
    cambio();
    setAgregados((prev) => (prev.length >= MAX_AGREGADOS || prev.some((x) => x.clave === c.clave
      || (c.username !== null && x.username === c.username)) ? prev : [...prev, c]));
  }

  function quitar(clave: string) {
    if (enviando) return;
    cambio();
    setAgregados((prev) => prev.filter((x) => x.clave !== clave));
  }

  async function crear() {
    if (!puedeCrear({ nombre, agregados, desde, hasta, enviando, hora })) return;
    const contenido = contenidoDelPedido(nombre, desde, hasta, agregados, hora, destino);
    const actual = llaveParaElPedido(llave.current, contenido, newIdempotencyKey);
    llave.current = actual;
    foco.current = document.activeElement;
    setEnviando(true);
    setError(null);
    try {
      const viaje = await api.crearViaje({ ...contenido, idempotency_key: actual.clave });
      // D265 · un viaje abierto más: Inicio no muestra lo guardado sin él.
      olvidarLoDeViajes();
      if (!vivo.current) return;
      await plan.confirmarCreado(viaje.id);
    } catch (err) {
      // Defensivo: si el dueño dice que esta llave ya es de otro pedido, la próxima es nueva.
      if (extractApiError(err).code === 'idempotency_key_conflict') llave.current = null;
      setError(mensajeAlCrear(errorDeViaje(err), t));
      setEnviando(false);
    }
  }

  if (plan.pantalla) return plan.pantalla;
  const u = session?.user;

  return (
    <CrearViajeView
      plan={plan.entrada}
      nombreDePila={primerNombre(session) ?? undefined}
      nombre={nombre}
      desde={desde}
      hasta={hasta}
      hora={hora}
      texto={texto}
      yo={{
        iniciales: iniciales({ first_name: u?.first_name ?? null, last_name: u?.last_name ?? null, username: null, eliminada: false }),
        arroba: miArroba,
      }}
      agregados={agregados.map((c) => filaDe(c, arrobaHabilitada))}
      busqueda={busquedaVista}
      lleno={agregados.length >= MAX_AGREGADOS}
      error={error}
      enviando={enviando}
      puedeCrear={puedeCrear({ nombre, agregados, desde, hasta, enviando, hora })}
      onVolver={() => goBack('home')}
      destino={destino} onDestino={setDestino}
      onNombre={(v) => { cambio(); setNombre(v); }}
      onDesde={(v) => { cambio(); setDesde(v); }}
      onHasta={(v) => { cambio(); setHasta(v); }}
      onHora={(v) => { cambio(); setHora(v); }}
      onTexto={setTexto}
      onAgregar={agregar}
      onQuitar={quitar}
      onCrear={() => { void crear(); }}
    />
  );
}

// ─── La vista (pura: sin red ni estado) ────────────────────────────────────

export interface CrearViajeVistaProps {
  readonly plan?: React.ReactNode;
  readonly destino?: Destino;
  readonly onDestino?: (destino: Destino) => void;
  readonly nombreDePila?: string;
  readonly nombre: string;
  readonly desde: string;
  readonly hasta: string;
  /** D279 · la hora de cierre, «HH:MM»; se ve y se manda sólo con «Al». */
  readonly hora: string;
  readonly texto: string;
  readonly yo: { readonly iniciales: string; readonly arroba: string | null };
  readonly agregados: readonly FilaDePersona[];
  /** `null` mientras no se escribe en el buscador (1d); con texto, los resultados (1e). */
  readonly busqueda: VistaDeBusqueda | null;
  /** 19 agregados: ya no entra nadie más. */
  readonly lleno: boolean;
  readonly error: string | null;
  readonly enviando: boolean;
  readonly puedeCrear: boolean;
  readonly onVolver: () => void;
  readonly onNombre: (v: string) => void;
  readonly onDesde: (v: string) => void;
  readonly onHasta: (v: string) => void;
  readonly onHora: (v: string) => void;
  readonly onTexto: (v: string) => void;
  readonly onAgregar: (clave: string) => void;
  readonly onQuitar: (clave: string) => void;
  readonly onCrear: () => void;
}

export function CrearViajeView(p: CrearViajeVistaProps) {
  const { t } = useIdioma();
  const invertidas = fechasInvertidas(p.desde, p.hasta);
  const b = p.busqueda;

  return (
    <div className="screen vj-con-pie vjc">
      <AppHeaderBack nombreDePila={p.nombreDePila} onBack={p.onVolver} />
      <div className="title-card">
        <FilaDeTitulo icono="maleta-mas">
          <h1 className="title-card-title">{t('Crear viaje')}</h1>
        </FilaDeTitulo>
      </div>

      <div className="scroll vj-scroll">
        {p.plan}
        <section className="vj-card">
          <label className="vjc-etiqueta" htmlFor="vjc-nombre">{t('Nombre del viaje')}</label>
          <input
            id="vjc-nombre"
            disabled={p.enviando}
            className="input vjc-input"
            type="text"
            value={p.nombre}
            maxLength={80}
            autoComplete="off"
            enterKeyHint="next"
            onChange={(e) => p.onNombre(e.target.value)}
          />
        </section>

        <section className="vj-card">
          <div className="vjc-etiqueta-fila">
            <h2 className="vjc-etiqueta" id="vjc-fechas">{t('Fechas')}</h2>
            <span className="vjc-opcional">{t('Opcional')}</span>
          </div>
          <div className="vjc-fechas" role="group" aria-labelledby="vjc-fechas">
            <div className="vjc-fecha">
              <label className="vjc-sub" htmlFor="vjc-del">{t('Del')}</label>
              <input
                id="vjc-del"
                disabled={p.enviando}
                className="input vjc-input"
                type="date"
                value={p.desde}
                max={p.hasta || undefined}
                onChange={(e) => p.onDesde(e.target.value)}
              />
            </div>
            <div className="vjc-fecha">
              <label className="vjc-sub" htmlFor="vjc-al">{t('Al')}</label>
              <input
                id="vjc-al"
                disabled={p.enviando}
                className="input vjc-input"
                type="date"
                value={p.hasta}
                min={p.desde || undefined}
                aria-invalid={invertidas || undefined}
                aria-describedby={invertidas ? 'vjc-fechas-error' : undefined}
                onChange={(e) => p.onHasta(e.target.value)}
              />
            </div>
            {/* D279 · sin «Al» el viaje no se cierra solo: no hay hora que elegir. */}
            {p.hasta !== '' && <CampoHoraDeCierre disabled={p.enviando} id="vjc-hora" hora={p.hora} onHora={p.onHora} />}
          </div>
          {invertidas && (
            <p id="vjc-fechas-error" className="vjc-error" role="alert">
              {t('La fecha «Al» no puede ser antes de «Del».')}
            </p>
          )}
        </section>

        <section className="vj-card" aria-labelledby="vjc-destino">
          <h2 className="vjc-etiqueta" id="vjc-destino">{t('Destino')}</h2>
          <DestinoYMoneda valor={p.destino ?? sinDestino} cambiar={p.onDestino ?? (() => {})} guardando={p.enviando} />
        </section>

        <section className="vj-card" aria-labelledby="vjc-miembros">
          <h2 className="vjc-etiqueta" id="vjc-miembros">{t('Miembros')}</h2>
          <fieldset disabled={p.enviando} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
            <CampoDeBusqueda texto={p.texto} onTexto={p.onTexto} />
          </fieldset>
          {p.lleno && <p className="vjc-nota">{t('Un viaje admite hasta 20 personas.')}</p>}

          {b ? (
            <ResultadosDeBusqueda b={b} lleno={p.lleno || p.enviando} onAgregar={p.onAgregar} />
          ) : (
            <ul className="vjc-lista">
              <li className="vjc-fila">
                <span className="vj-avatar vjc-avatar" aria-hidden="true">{p.yo.iniciales}</span>
                <div className="vjc-quien">
                  <div className="vjc-nombre">{t('Tú')}</div>
                  {p.yo.arroba && <div className="vjc-arroba">{p.yo.arroba}</div>}
                </div>
                <span className="vjc-creas">{t('Creas el viaje')}</span>
              </li>
              {p.agregados.map((x) => (
                <FilaPersona key={x.clave} persona={x}>
                  <button type="button" className="vjc-quitar" disabled={p.enviando} aria-label={t('Quitar')} onClick={() => p.onQuitar(x.clave)}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
                    </svg>
                  </button>
                </FilaPersona>
              ))}
            </ul>
          )}
        </section>
        {/* D264 · Mati: sin la ayuda «Les llega una invitación…», como en Configuración (D259). */}
      </div>

      <div className="vj-pie">
        {p.error && <p className="vjc-error-pie" role="alert">{p.error}</p>}
        <button
          type="button"
          className="btn btn-navy"
          disabled={!p.puedeCrear}
          aria-busy={p.enviando || undefined}
          onClick={p.onCrear}
        >
          {t('Crear viaje')}
        </button>
      </div>
    </div>
  );
}
