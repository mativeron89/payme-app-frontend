import { QueVisitar } from './QueVisitar';
import { FilaVisita } from './ResultadoVisita';
import { useImportarPlan } from './ImportarPlan';
import { FilaItinerario, Itinerario } from './Itinerario';
import { ManijaDeLaHoja } from '../../components/ManijaDeLaHoja';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../api';
import { extractApiError } from '../../api/errors';
import { FilaDeslizable } from '../../components/FilaDeslizable';
import { HojaDeDecision } from '../../components/HojaDeDecision';
import {
  errorDeViaje,
  type AccionTransferencia,
  type DetalleViaje,
  type MiembroViaje,
  type PersonaViaje,
  type TransferenciaViaje,
  type VistaPreviaCierre, type TipoAplicado, type TipoSugerido, type TipoEnviado,
} from '../../api/viajes';
import { FotosDeMiembrosDeViaje } from '../../api/fotosDeMiembrosDeViaje';
import { useAuth } from '../../auth/AuthContext';
import { AppBottomBar } from '../../components/AppBottomBar';
import { AppHeaderBack } from '../../components/AppHeader';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/ui';
import { useHojaModal } from '../../components/useHojaModal';
import { useIdioma } from '../../i18n/idioma';
import { goBack, navigate, replaceRoute } from '../../router';
import { leerTipo, micros } from './tipoDeCambio';
import { balancesVisibles } from './monedaView';
import { formatMoneda, formatMonedaDicha, formatMXN } from '../../utils/format';
import { primerNombre } from '../../utils/identity';
import {
  avisosDeCierre,
  estadoDeTransferencia,
  miembroPorId,
  nombreCompletoDeId,
  nombreDePilaDeId,
  partirPlantilla,
  progresoDePagos,
  textoNoPuedeSalir,
  textoTransferenciasPendientes,
  tramosDeTransferencias,
  vistaDePagos,
  type PorQueNoPuedeSalir,
} from './viajeView';
import {
  fechaCortaViaje,
  iniciales,
  nombreDeMiembro,
  parametroDeTicket,
  textoDeMiBalance,
  type T,
} from './viajesView';
import { pedirInicioEnViajes } from './inicioEnViajes';
import { circuloDelViaje, recordarNombreDeViaje } from './circuloDelViaje';
import { ConfiguracionDelViaje } from './ConfiguracionDelViaje';
import { PortadaDelViaje, useFotosDeViajes } from './InsigniaDelViaje';
import './viajes.css';
import './viaje.css';
import { olvidarLoDeViajes } from '../../api/ultimoVisto';
import { FilaDeTitulo } from '../../components/TarjetaDeTitulo';
import { FilaDeNotas } from './FilaDeNotas';

/**
 * AF-VIAJES · D242 · el viaje (`/viaje/<id>`): abierto (1g) con su hoja de
 * cierre (1m) y la de salida (1q); esperando pagos con las transferencias
 * sugeridas (1n), lo que me transfieren (1o) o cuántas faltan (1p).
 *
 * PayMe no mueve dinero: muestra lo que calcula el dueño y cada uno marca su
 * transferencia. El front no suma balances ni arma transferencias. Cerrado, el
 * viaje vive en `/viaje-cerrado/<id>`.
 *
 * Dos piezas: `ViajeScreen` (red y estado) y las vistas puras de abajo, que se
 * prueban con `renderToStaticMarkup`.
 */

export type CargaDeViaje =
  | { readonly tipo: 'cargando' }
  | { readonly tipo: 'error' }
  | { readonly tipo: 'no_disponible' }
  | { readonly tipo: 'listo'; readonly viaje: DetalleViaje };

/**
 * El viaje del dueño, con su 404 uniforme. Cerrado no se muestra acá: se
 * reemplaza la ruta por el detalle de Cerrados. `refrescar` vuelve a pedirlo
 * sin borrar lo que se ve (si falla, queda lo de antes).
 */
export function useDetalleViaje(viajeId: string): {
  readonly carga: CargaDeViaje;
  readonly vivo: { readonly current: boolean };
  readonly mostrar: (v: DetalleViaje) => void;
  readonly cargar: () => void;
  readonly refrescar: () => Promise<void>;
  readonly noDisponible: () => void;
} {
  const [carga, setCarga] = useState<CargaDeViaje>({ tipo: 'cargando' });
  const vivo = useRef(true);
  const lectura = useRef(0);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      lectura.current += 1;
    };
  }, []);

  const mostrar = useCallback((v: DetalleViaje) => {
    if (!vivo.current) return;
    lectura.current += 1;
    if (v.estado === 'cerrado') {
      replaceRoute('viaje-cerrado', viajeId);
      return;
    }
    // D250 · el escaneo de este viaje lo titula sin esperar la red.
    recordarNombreDeViaje(v.id, v.nombre);
    setCarga({ tipo: 'listo', viaje: v });
  }, [viajeId]);

  const pedir = useCallback(async (silencioso: boolean) => {
    const id = ++lectura.current;
    try {
      const detalle = await api.getViaje(viajeId);
      if (id === lectura.current) mostrar(detalle);
    } catch (err) {
      if (!vivo.current || id !== lectura.current) return;
      if (errorDeViaje(err).tipo === 'no_disponible') setCarga({ tipo: 'no_disponible' });
      else if (!silencioso) setCarga({ tipo: 'error' });
    }
  }, [mostrar, viajeId]);

  const cargar = useCallback(() => {
    setCarga({ tipo: 'cargando' });
    void pedir(false);
  }, [pedir]);

  const refrescar = useCallback(() => pedir(true), [pedir]);
  const noDisponible = useCallback(() => {
    lectura.current += 1;
    setCarga({ tipo: 'no_disponible' });
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return { carga, mostrar, cargar, refrescar, noDisponible, vivo };
}

/**
 * D245 · las fotos de los miembros (App Backend 2.172.0): una
 * `FotosDeMiembrosDeViaje` por viaje, que pide sólo con `has_avatar` y una vez
 * por miembro por lectura nueva. Devuelve la URL en memoria de cada uno, o `null` (iniciales).
 * La sesión se lee por ref para no recrear —y re-pedir— en cada render.
 */
export function useFotosDeMiembros(
  viajeId: string,
  /** D290 · también los apartados del pizarrón de notas: alcanza con el id de miembro y `has_avatar`. */
  miembros: ReadonlyArray<Pick<MiembroViaje, 'id' | 'has_avatar'>> | null,
): (miembroId: string) => string | null {
  const { session } = useAuth();
  const sesionRef = useRef(session);
  sesionRef.current = session;
  const fotosRef = useRef<FotosDeMiembrosDeViaje | null>(null);
  const [, setVersion] = useState(0);
  useEffect(() => {
    const fotos = new FotosDeMiembrosDeViaje(
      viajeId,
      () => sesionRef.current,
      async (miembroId, s) => (await api.getAvatarDeMiembroDeViaje(viajeId, miembroId, s)).blob,
      () => setVersion((n) => n + 1),
    );
    fotosRef.current = fotos;
    return () => {
      fotos.dispose();
      if (fotosRef.current === fotos) fotosRef.current = null;
    };
  }, [viajeId]);
  useEffect(() => {
    if (miembros) fotosRef.current?.cargar(miembros, true);
  }, [miembros]);
  return (miembroId) => fotosRef.current?.url(miembroId) ?? null;
}

type Hoja =
  | { readonly tipo: 'cerrar'; readonly abiertaEn: number; readonly preview: VistaPreviaCierre | null;
      readonly fallo: boolean; readonly monedas?: string[]; readonly tipos?: readonly TipoSugerido[];
      readonly escritos: Escritos; readonly revisar: boolean; readonly pedido: symbol }
  | { readonly tipo: 'recibi'; readonly transferencia: TransferenciaViaje; readonly disparador: HTMLButtonElement; readonly abiertaEn: number }
  | { readonly tipo: 'salir'; readonly abiertaEn: number }
  | { readonly tipo: 'no_llego'; readonly transferencia: TransferenciaViaje; readonly disparador: HTMLButtonElement | null; readonly abiertaEn: number }
  | { readonly tipo: 'no_puede_salir'; readonly razon: PorQueNoPuedeSalir };

// La hoja puede abrir debajo del dedo: ignorar el segundo toque sin deshabilitar ni mover el foco.
export const ESPERA_RECIBI_MS = 350;
type AccionDirecta = Exclude<AccionTransferencia, 'recibi'>;

export function ViajeScreen({ viajeId }: { viajeId: string }) {
  const { t } = useIdioma();
  const { session } = useAuth();
  const toast = useToast();
  const { carga, mostrar, cargar, refrescar, noDisponible, vivo } = useDetalleViaje(viajeId);
  const [hoja, setHoja] = useState<Hoja | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [marcando, setMarcando] = useState<string | null>(null);
  const confirmandoRecibi = useRef<symbol | null>(null);
  const duenoEnvio = useRef<symbol | null>(null);
  const duenoMarca = useRef<symbol | null>(null);

  function liberarEnvio(propio: symbol) {
    if (duenoEnvio.current !== propio) return;
    duenoEnvio.current = null;
    setEnviando(false);
  }
  const origenDeViaje = useRef<HTMLButtonElement | null>(null);
  const pantalla = useRef<HTMLDivElement | null>(null);
  const tituloRecibi = useRef<HTMLHeadingElement | null>(null);
  const focoAlCerrar = useRef<'titulo' | HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    // Los botones conservan su disabled de envío; el título sostiene el foco dentro de la hoja.
    if ((hoja?.tipo === 'recibi' || hoja?.tipo === 'no_llego') && enviando) tituloRecibi.current?.focus();
  }, [hoja, enviando]);

  useEffect(() => {
    if (hoja || !focoAlCerrar.current) return;
    // Tras desmontar la hoja, useHojaModal ya quitó inert de la app.
    const destino = focoAlCerrar.current === 'titulo'
      ? pantalla.current?.querySelector<HTMLElement>('h1') : focoAlCerrar.current;
    focoAlCerrar.current = null;
    if (destino) {
      if (destino.tagName === 'H1') destino.tabIndex = -1;
      destino.focus();
    }
  }, [hoja]);
  /** D255-8 · Configuración, una vista dentro del viaje (no una ruta). */
  const [configuracion, setConfiguracion] = useState(false);
  const cerrarConfiguracion = useCallback(() => setConfiguracion(false), []);
  const inicial = useRef<HTMLButtonElement | null>(null);

  const viaje = carga.tipo === 'listo' ? carga.viaje : null;
  const fotoDe = useFotosDeMiembros(viajeId, viaje?.miembros ?? null);
  // D255 · la foto del viaje, para su burbuja y Configuración.
  const conFoto = useMemo(() => (viaje ? [viaje] : null), [viaje]);
  const fotoDelViaje = useFotosDeViajes(conFoto);
  const nombre = viaje?.nombre ?? '';

  /** Otro miembro lo cerró mientras mirabas: se avisa y se vuelve a pedir. */
  const yaSeCerro = useCallback(() => {
    setHoja(null);
    toast(t('Este viaje ya se cerró.'), { sobreLaBarra: true });
    void refrescar();
  }, [refrescar, t, toast]);

  const pedirSalida = (boton: HTMLButtonElement) => {
    origenDeViaje.current = boton;
    setHoja({ tipo: 'salir', abiertaEn: performance.now() });
  };

  const pedirCierre = useCallback((boton?: HTMLButtonElement, conservar?: Escritos) => {
    const pedido = Symbol();
    if (boton) origenDeViaje.current = boton;
    setHoja({ tipo: 'cerrar', abiertaEn: performance.now(), preview: null, fallo: false,
      pedido, escritos: conservar ?? {}, revisar: conservar !== undefined });
    api.getCierreDeViaje(viajeId)
      .then(({ tipos_de_cambio: tipos, vista_previa: preview }) => setHoja(h => {
        if (h?.tipo !== 'cerrar' || h.pedido !== pedido) return h;
        const escritos = Object.fromEntries(tipos.map(f => [f.moneda, h.escritos[f.moneda] ?? f.tasa ?? '']));
        return { ...h, tipos, preview, escritos };
      }))
      .catch((err: unknown) => {
        const e = errorDeViaje(err);
        if (e.tipo === 'monedas_sin_cambio') {
          setHoja(h => h?.tipo === 'cerrar' && h.pedido === pedido ? { ...h, preview: null, monedas: e.monedas } : h);
        } else if (e.tipo === 'no_abierto') yaSeCerro();
        else if (e.tipo === 'no_disponible') {
          setHoja(null);
          noDisponible();
        } else setHoja((h) => (h?.tipo === 'cerrar' && h.pedido === pedido ? { ...h, fallo: true } : h));
      });
  }, [noDisponible, viajeId, yaSeCerro]);

  async function confirmarCierre() {
    if (hoja?.tipo !== 'cerrar' || duenoEnvio.current || enviando) return;
    if (performance.now() - hoja.abiertaEn < ESPERA_RECIBI_MS) return;
    if (!hoja.tipos || hoja.monedas || hoja.fallo) return;
    const tipos = paraEnviar(hoja.tipos, hoja.escritos);
    if (!tipos) return;
    const propio = Symbol();
    duenoEnvio.current = propio;
    setEnviando(true);
    try {
      const v = await api.cerrarViaje(viajeId, tipos);
      // D265 · su burbuja de Inicio pasa a «Esperando pagos».
      olvidarLoDeViajes();
      setHoja(null);
      // D279 · se cierra desde Configuración: se vuelve a la pantalla del viaje, que ya espera pagos.
      setConfiguracion(false);
      mostrar(v);
      if (v.estado !== 'cerrado') void refrescar();
    } catch (err) {
      const e = errorDeViaje(err);
      if (e.tipo === 'tipos_invalidos') {
        pedirCierre(undefined, hoja.escritos);
      } else if (e.tipo === 'monedas_sin_cambio') {
        setHoja(h => h?.tipo === 'cerrar' ? { ...h, preview: null, monedas: e.monedas } : h);
      } else if (e.tipo === 'no_abierto') yaSeCerro();
      else if (e.tipo === 'no_disponible') {
        setHoja(null);
        noDisponible();
      } else if (e.tipo === 'no_creador') {
        // D279 · la pantalla quedó vieja: se explica sin pantalla de error y, al volver a pedirlo, el botón se va.
        setHoja(null);
        toast(t('Sólo quien creó el viaje puede cerrarlo.'), { sobreLaBarra: true });
        void refrescar();
      } else toast(t('No pudimos guardarlo. Prueba de nuevo.'), { sobreLaBarra: true });
    } finally {
      liberarEnvio(propio);
    }
  }

  async function confirmarSalida() {
    if (hoja?.tipo !== 'salir' || duenoEnvio.current || enviando) return;
    if (performance.now() - hoja.abiertaEn < ESPERA_RECIBI_MS) return;
    const propio = Symbol();
    duenoEnvio.current = propio;
    setEnviando(true);
    try {
      await api.salirDeViaje(viajeId);
      // D265 · su burbuja de Inicio se va.
      olvidarLoDeViajes();
      if (!vivo.current) return;
      setHoja(null);
      toast(t('Saliste de {0}.', nombre), { sobreLaBarra: true });
      // H02 · a Inicio › Viajes: el viaje ya no está.
      pedirInicioEnViajes();
      navigate('home');
    } catch (err) {
      const e = errorDeViaje(err);
      if (e.tipo === 'no_puede_salir') setHoja({ tipo: 'no_puede_salir', razon: { tipo: 'motivo', motivo: e.motivo } });
      else if (e.tipo === 'transferencias_pendientes') {
        setHoja({ tipo: 'no_puede_salir', razon: { tipo: 'pendientes', pendientes: e.pendientes } });
      } else if (e.tipo === 'no_abierto') yaSeCerro();
      else if (e.tipo === 'no_disponible') {
        setHoja(null);
        noDisponible();
      } else toast(t('No pudimos guardarlo. Prueba de nuevo.'), { sobreLaBarra: true });
    } finally {
      liberarEnvio(propio);
    }
  }

  async function marcar(transferenciaId: string, accion: AccionTransferencia, alConfirmar?: () => void, alFallar?: (liberarMarca: () => void) => void) {
    if (marcando) return;
    const propio = Symbol();
    duenoMarca.current = propio;
    setMarcando(transferenciaId);
    const liberarMarca = () => {
      if (duenoMarca.current !== propio) return;
      duenoMarca.current = null;
      setMarcando(null);
    };
    try {
      const r = await api.marcarTransferenciaDeViaje(viajeId, transferenciaId, accion);
      if (!vivo.current) return;
      alConfirmar?.();
      if (r.viaje_estado === 'cerrado') {
        toast(t('{0} quedó cerrado. Todos pagaron y ya está en Cerrados.', nombre), { sobreLaBarra: true });
        replaceRoute('viaje-cerrado', viajeId);
        return;
      }
      if (accion === 'recibi') toast(t('Listo, quedó guardado'), { sobreLaBarra: true });
      await refrescar();
    } catch (err) {
      const e = errorDeViaje(err);
      if (e.tipo === 'no_disponible') noDisponible();
      else {
        // `no_abierto`: ya no espera pagos (quedó cerrado); el refresco lleva a Cerrados.
        if (e.tipo !== 'no_abierto') {
          alFallar?.(liberarMarca);
          toast(t('No pudimos guardarlo. Prueba de nuevo.'), { sobreLaBarra: true });
        }
        await refrescar();
      }
    } finally {
      liberarMarca();
    }
  }

  const cerrarHoja = () => {
    if (enviando || duenoEnvio.current || confirmandoRecibi.current) return;
    if (hoja?.tipo === 'recibi' || hoja?.tipo === 'no_llego') {
      const disparador = hoja.disparador;
      // El toque en Safari no asegura foco previo; guardamos el botón que abrió esta hoja.
      if (disparador) requestAnimationFrame(() => disparador.focus());
    }
    if (hoja?.tipo === 'cerrar' || hoja?.tipo === 'salir' || hoja?.tipo === 'no_puede_salir') {
      focoAlCerrar.current = origenDeViaje.current;
    }
    setHoja(null);
  };

  async function confirmarRecibi() {
    if (hoja?.tipo !== 'recibi' || confirmandoRecibi.current || marcando) return;
    if (performance.now() - hoja.abiertaEn < ESPERA_RECIBI_MS) return;
    // Consumir antes del await: también cubre dos toques dentro del mismo render.
    const propio = Symbol();
    confirmandoRecibi.current = propio;
    duenoEnvio.current = propio;
    setEnviando(true);
    let hojaCerrada = false;
    try {
      await marcar(hoja.transferencia.id, 'recibi', () => {
        hojaCerrada = true;
        focoAlCerrar.current = 'titulo';
        // El POST ya asentó el pago: el GET posterior no debe mantener la app inerte.
        if (confirmandoRecibi.current === propio) confirmandoRecibi.current = null;
        liberarEnvio(propio);
        setHoja(null);
      }, (liberarMarca) => {
        hojaCerrada = true;
        focoAlCerrar.current = hoja.disparador;
        // El POST falló: habilitar el origen antes de devolverle el foco, sin esperar el GET.
        liberarMarca();
        if (confirmandoRecibi.current === propio) confirmandoRecibi.current = null;
        liberarEnvio(propio);
        setHoja(null);
      });
    } finally {
      if (!hojaCerrada) {
        focoAlCerrar.current = hoja.disparador;
        setHoja(null);
        if (confirmandoRecibi.current === propio) confirmandoRecibi.current = null;
        liberarEnvio(propio);
      }
    }
  }

  async function confirmarNoLlego() {
    if (hoja?.tipo !== 'no_llego' || duenoEnvio.current || marcando) return;
    if (performance.now() - hoja.abiertaEn < ESPERA_RECIBI_MS) return;
    const propio = Symbol();
    duenoEnvio.current = propio;
    setEnviando(true);
    let hojaCerrada = false;
    try {
      await marcar(hoja.transferencia.id, 'no-llego', () => {
        hojaCerrada = true;
        focoAlCerrar.current = 'titulo';
        liberarEnvio(propio);
        setHoja(null);
      }, (liberarMarca) => {
        hojaCerrada = true;
        focoAlCerrar.current = hoja.disparador;
        liberarMarca();
        liberarEnvio(propio);
        setHoja(null);
      });
    } finally {
      if (!hojaCerrada) {
        focoAlCerrar.current = hoja.disparador;
        setHoja(null);
        liberarEnvio(propio);
      }
    }
  }

  /** Las hojas de cerrar y salir: las mismas en la pantalla del viaje y en Configuración (D279). */
  const hojas = (
    <>
      {viaje && hoja?.tipo === 'cerrar' && (
        <HojaModal key="cerrar" etiqueta={t('¿Cerrar {0}?', nombre)} inicial={inicial} onCerrar={cerrarHoja}>
          <HojaCerrarVista
            viaje={viaje}
            preview={hoja.preview}
            tipos={hoja.tipos}
            escritos={hoja.escritos}
            revisar={hoja.revisar}
            onEscribir={(moneda, texto) => setHoja(h => h?.tipo === 'cerrar' && h.pedido === hoja.pedido
              ? { ...h, escritos: { ...h.escritos, [moneda]: texto } } : h)}
            fallo={hoja.fallo}
            monedas={hoja.monedas}
            enviando={enviando}
            inicial={inicial}
            onConfirmar={() => void confirmarCierre()}
            onRevisar={cerrarHoja}
            onReintentar={() => pedirCierre(undefined, hoja.revisar ? hoja.escritos : undefined)}
          />
        </HojaModal>
      )}
      {viaje && hoja?.tipo === 'recibi' && (
        <HojaModal key="recibi" etiqueta={t('¿Recibiste {0} de {1}?', formatMXN(hoja.transferencia.monto_cents), nombreDePilaDeId(viaje.miembros, hoja.transferencia.de, t))} inicial={inicial} onCerrar={cerrarHoja}>
          <div className="vjv-hoja">
            <h2 ref={tituloRecibi} tabIndex={-1} data-cabecera-hoja className="vjv-hoja-titulo">{t('¿Recibiste {0} de {1}?', formatMXN(hoja.transferencia.monto_cents), nombreDePilaDeId(viaje.miembros, hoja.transferencia.de, t))}</h2>
            <p className="vjv-hoja-texto">{t('Queda como pagado y no se puede deshacer.')}</p>
            <div className="vjv-hoja-botones">
              <button type="button" className="btn btn-navy" disabled={enviando} onClick={() => void confirmarRecibi()}>
                {t('Sí, recibí')}
              </button>
              <button ref={inicial} type="button" className="btn btn-ghost" disabled={enviando} onClick={cerrarHoja}>
                {t('Cancelar')}
              </button>
            </div>
          </div>
        </HojaModal>
      )}
      {viaje && hoja?.tipo === 'no_llego' && (
        <HojaModal key="no_llego" etiqueta={t('¿No te llegaron {0} de {1}?', formatMXN(hoja.transferencia.monto_cents), nombreDePilaDeId(viaje.miembros, hoja.transferencia.de, t))} inicial={inicial} onCerrar={cerrarHoja}>
          <div className="vjv-hoja">
            <h2 ref={tituloRecibi} tabIndex={-1} data-cabecera-hoja className="vjv-hoja-titulo">{t('¿No te llegaron {0} de {1}?', formatMXN(hoja.transferencia.monto_cents), nombreDePilaDeId(viaje.miembros, hoja.transferencia.de, t))}</h2>
            <p className="vjv-hoja-texto">{t('Le vamos a avisar a {1} y el aviso no se puede retirar.', formatMXN(hoja.transferencia.monto_cents), nombreDePilaDeId(viaje.miembros, hoja.transferencia.de, t))}</p>
            <div className="vjv-hoja-botones">
              <button type="button" className="btn btn-navy" disabled={enviando} onClick={() => void confirmarNoLlego()}>
                {t('Sí, no me llegó')}
              </button>
              <button ref={inicial} type="button" className="btn btn-ghost" disabled={enviando} onClick={cerrarHoja}>
                {t('Cancelar')}
              </button>
            </div>
          </div>
        </HojaModal>
      )}
      {viaje && hoja?.tipo === 'salir' && (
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
      {viaje && hoja?.tipo === 'no_puede_salir' && (
        <HojaModal key="no_puede_salir" etiqueta={t('Todavía no puedes salir de {0}', nombre)} inicial={inicial} onCerrar={cerrarHoja}>
          <HojaNoPuedeSalirVista viaje={viaje} razon={hoja.razon} inicial={inicial} onEntendido={cerrarHoja} />
        </HojaModal>
      )}
    </>
  );

  const [leyendoPlan, verPlan] = useState<boolean | 'agregar'>(false);
  const [visita, setVisita] = useState<{ fecha: string | null } | null>(null);
  const cerrarVisita = useCallback(() => setVisita(null), []);
  const cerrarPlan = useCallback(() => verPlan(false), []);
  const plan = useImportarPlan({ viaje, moneda: viaje?.moneda, alConfirmar: () => { setConfiguracion(false); cargar(); } });
  if (plan.pantalla) return plan.pantalla;
  if (visita && viaje && viaje.estado !== 'cerrado') return <QueVisitar viaje={viaje} fecha={visita.fecha}
    volver={cerrarVisita} alGuardar={refrescar} verPlan={() => { verPlan(true); cerrarVisita(); }} />;
  if (leyendoPlan && viaje) return <div className="screen has-appbar">
    <Itinerario key={JSON.stringify([viajeId, session?.principal_id, session?.family_id])} id={viajeId}
      agregar={leyendoPlan === 'agregar'} desde={viaje.fecha_desde} hasta={viaje.fecha_hasta}
      volver={cerrarPlan} abierto={viaje.estado === 'abierto'} alCambiar={refrescar} visitar={viaje.estado === 'cerrado' ? undefined : fecha => setVisita({ fecha })} />
    <AppBottomBar active={null} center={circuloDelViaje(viaje, t)} />
  </div>;
  if (configuracion && viaje?.estado === 'abierto') {
    return (
      <div className="screen has-appbar">
        <ConfiguracionDelViaje
          plan={<>{plan.entrada}
            {viaje.itinerario?.total === 0 && <button type="button" className="btn btn-ghost iti-vacio"
              onClick={() => verPlan('agregar')}>{t('Agregar actividad')}</button>}
          </>}
          viaje={viaje}
          nombreDePila={primerNombre(session) ?? undefined}
          foto={viaje.has_photo ? fotoDelViaje.fotoDe(viaje.id) : null}
          onFotoCambiada={() => fotoDelViaje.recargar(viaje.id)}
          onVolver={cerrarConfiguracion}
          onActualizado={mostrar}
          onYaSeCerro={() => {
            setConfiguracion(false);
            yaSeCerro();
          }}
          onCerrarViaje={pedirCierre}
          onSalirDelViaje={pedirSalida}
        />
        <AppBottomBar active={null} center={circuloDelViaje(viaje, t)} />
        {hojas}
      </div>
    );
  }

  return (
    <div ref={pantalla} className="screen has-appbar">
      <AppHeaderBack nombreDePila={primerNombre(session) ?? undefined} onBack={() => goBack('viajes', 'abiertos')} />
      <ViajeVista
        carga={carga}
        marcando={marcando}
        onReintentar={cargar}
        onRefrescarMiembros={refrescar}
        onVerViajes={() => navigate('viajes', 'abiertos')}
        onVerBalance={() => navigate('viaje-balance', viajeId)}
        onAbrirTicket={(ticketId) => navigate('viaje-ticket', parametroDeTicket(viajeId, ticketId))}
        onCargaManual={() => navigate('viaje-gasto', viajeId)}
        onConfiguracion={() => setConfiguracion(true)}
        onItinerario={() => verPlan(true)}
        onVisitar={() => setVisita({ fecha: null })}
        onNotas={() => navigate('viaje-notas', viajeId)}
        fotoDe={fotoDe}
        fotoDelViaje={viaje?.has_photo ? fotoDelViaje.fotoDe(viaje.id) : null}
        onSalir={pedirSalida}
        onMarcar={(id, accion, disparador) => {
          if (accion === 'no-llego') {
            const transferencia = viaje?.transferencias.find((tr) => tr.id === id);
            if (transferencia) setHoja({ tipo: 'no_llego', transferencia, disparador: disparador ?? null, abiertaEn: performance.now() });
          } else void marcar(id, accion);
        }}
        onRecibir={(transferencia, disparador) => setHoja({ tipo: 'recibi', transferencia, disparador, abiertaEn: performance.now() })}
      />
      {/* D250 · el círculo de la cámara escanea para este viaje mientras está abierto. */}
      <AppBottomBar active={null} center={circuloDelViaje(viaje, t)} />

      {hojas}
    </div>
  );
}

/** La hoja inferior: por portal, con foco atrapado y Escape (`useHojaModal`); tocar afuera la cierra. */
export function HojaModal({
  etiqueta,
  inicial,
  onCerrar,
  children,
}: {
  etiqueta: string;
  inicial: RefObject<HTMLButtonElement | null>;
  onCerrar: () => void;
  children: ReactNode;
}) {
  const hoja = useRef<HTMLDivElement | null>(null);
  useHojaModal(hoja, inicial, onCerrar);
  return createPortal(
    <div className="sheet-overlay" onClick={onCerrar}>
      <div
        ref={hoja}
        className="sheet vjv-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={etiqueta}
        onClick={(e) => e.stopPropagation()}
      >
        <ManijaDeLaHoja />
        {children}
      </div>
    </div>,
    document.body,
  );
}

// ─── Vistas puras ─────────────────────────────────────────────────────────

/** El avatar con iniciales (sin foto). */
/** Las iniciales, o la foto (D245) cuando el dueño dice que hay y ya llegó. */
export function AvatarDeViaje({ persona, foto = null }: { persona: PersonaViaje | null; foto?: string | null }) {
  return (
    <span className="vj-avatar" aria-hidden="true">
      {foto ? <img className="vj-avatar-foto" src={foto} alt="" /> : persona ? iniciales(persona) : ''}
    </span>
  );
}

/** «PayMe no mueve dinero…»: va siempre que se habla de transferencias. */
export function NotaNoMueveDinero() {
  const { t } = useIdioma();
  return (
    <p className="vj-nota vjv-nota-sola">
      <Icon name="info" size={18} />
      <span>{t('PayMe no mueve dinero. Cada uno transfiere desde su banco y lo marca aquí.')}</span>
    </p>
  );
}

/** Los estados sin viaje: cargando, sin red y el 404 uniforme. */
export function EstadoSinViaje({
  carga,
  onReintentar,
  onVerViajes,
}: {
  carga: Exclude<CargaDeViaje, { tipo: 'listo' }>;
  onReintentar: () => void;
  onVerViajes: () => void;
}) {
  const { t } = useIdioma();
  if (carga.tipo === 'cargando') {
    return (
      <div aria-busy="true" aria-label={t('Cargando…')}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="vj-card sk">
            <span className="sk-line w55" />
            <span className="sk-line w40" />
          </div>
        ))}
      </div>
    );
  }
  if (carga.tipo === 'no_disponible') {
    return (
      <div className="state-error">
        <div className="state-error-row">
          <Icon name="info" size={22} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="state-error-title">{t('Este viaje ya no está disponible.')}</div>
          </div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onVerViajes}>
          {t('Ver tus viajes')}
        </button>
      </div>
    );
  }
  return (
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
  );
}

/** Plantilla traducida con algunas partes en negrita (el monto, quién transfiere). */
function Frase({ plantilla, partes }: { plantilla: string; partes: readonly ReactNode[] }) {
  const nodos = partirPlantilla(plantilla).map((p, i) => {
    const contenido = 'texto' in p ? p.texto : partes[p.indice];
    return <span key={i}>{contenido}</span>;
  });
  return <>{nodos}</>;
}

export interface ViajeVistaProps {
  readonly carga: CargaDeViaje;
  readonly marcando: string | null;
  readonly onReintentar: () => void;
  readonly onVerViajes: () => void;
  readonly onVerBalance: () => void;
  /** D244/D245 · «Carga manual»: la pantalla del gasto a mano. */
  readonly onCargaManual: () => void;
  /** D255-8 · «Configuración» del viaje abierto. */
  readonly onConfiguracion: () => void;
  readonly onVisitar?: () => void;
  readonly onItinerario?: () => void;
  /** D290 · la fila «Notas»: el pizarrón del viaje. */
  readonly onNotas: () => void;
  /** D245 · la foto de un miembro, si la hay (si no, iniciales). */
  readonly onRefrescarMiembros?: () => void;
  readonly fotoDe?: (miembroId: string) => string | null;
  /** D255 · la foto del viaje, si la hay, para su burbuja. */
  readonly fotoDelViaje?: string | null;
  readonly onAbrirTicket: (ticketId: string) => void;
  readonly onSalir: (boton: HTMLButtonElement) => void;
  readonly onMarcar: (transferenciaId: string, accion: AccionDirecta, disparador?: HTMLButtonElement) => void;
  readonly onRecibir: (transferencia: TransferenciaViaje, disparador: HTMLButtonElement) => void;
}

export function ViajeVista(props: ViajeVistaProps) {
  const { t } = useIdioma();
  const { carga } = props;
  if (carga.tipo !== 'listo') {
    return (
      <>
        <div className="title-card">
          <FilaDeTitulo icono="maleta">
            <h1 className="title-card-title">{t('Viajes')}</h1>
          </FilaDeTitulo>
        </div>
        <div className="scroll vj-scroll">
          <EstadoSinViaje carga={carga} onReintentar={props.onReintentar} onVerViajes={props.onVerViajes} />
        </div>
      </>
    );
  }
  const v = carga.viaje;
  return (
    <>
      <TarjetaDeTitulo viaje={v} foto={props.fotoDelViaje ?? null} onConfiguracion={props.onConfiguracion} />
      {/* La clave por estado: al cerrarse el viaje la pantalla es otra y
          arranca arriba, no donde estaba el botón «Cerrar viaje». */}
      <div key={v.estado} className={`scroll vj-scroll ${v.estado === 'abierto' ? 'vjv-scroll-abierto' : ''}`}>
        {v.estado === 'abierto' ? <ViajeAbierto viaje={v} {...props} /> : (
          <>
            <DesplegableMiembros viajeId={v.id} miembros={v.miembros} fotoDe={props.fotoDe} onRefrescar={props.onRefrescarMiembros} />
            <EsperandoPagos viaje={v} {...props} />
          </>
        )}
      </div>
    </>
  );
}

/**
 * D255 tramo 2 · la burbuja del viaje lleva su color y, si tiene, su foto.
 * D285 · 0.242.0: la tarjeta queda blanca aunque el viaje tenga color (antes `vj-titulo-color` la pintaba entera): el
 * color o la foto van sólo en el cuadro, a la izquierda del nombre.
 * D297 · 0.245.1 (Mati eligió «Sólo el engranaje (Recomendada)»): con el viaje abierto, la Configuración pasa a un
 * cuadrado con el engranaje a la derecha de la tarjeta, separado por una línea vertical, en el formato de «+ Gasto» de
 * la burbuja de Inicio (D291): la tarjeta flex, el divisor de 1 px en `--border` y el cuadrado a todo el alto. Sale la
 * fila «Configuración» de abajo. Esperando pagos no había fila, y no hay engranaje.
 */
function TarjetaDeTitulo({ viaje: v, foto, onConfiguracion }: {
  viaje: DetalleViaje;
  foto: string | null;
  onConfiguracion: () => void;
}) {
  const { t } = useIdioma();
  const cuadro = <PortadaDelViaje nombre={v.nombre} color={v.color} foto={foto} />;
  if (v.estado !== 'abierto') {
    const conChip = vistaDePagos(v.transferencias) !== 'resto';
    return (
      <div className="title-card">
        <FilaDeTitulo cuadro={cuadro}>
          <h1 className="title-card-title">{v.nombre}</h1>
          <div className="title-card-sub">{t('Gasto del grupo {0}', formatMXN(v.gasto_del_grupo_cents))}</div>
        </FilaDeTitulo>
        {conChip && (
          <span className="vjv-chip vjv-chip-info vjv-titulo-chip">{t('Esperando pagos · faltan {0}', v.transferencias_pendientes)}</span>
        )}
      </div>
    );
  }
  // D245-2 · la burbuja dice sólo el nombre del viaje: sin fechas ni avatares.
  return (
    <div className="title-card vjv-titulo-con-engranaje">
      <FilaDeTitulo cuadro={cuadro}>
        <h1 className="title-card-title">{v.nombre}</h1>
      </FilaDeTitulo>
      <span className="vjv-titulo-divisor" aria-hidden="true" />
      <button type="button" className="vjv-titulo-engranaje" aria-label={t('Configuración del viaje')} onClick={onConfiguracion}>
        <Icon name="settings" size={22} />
      </button>
    </div>
  );
}

/**
 * D245 · la pantalla del viaje abierto, más simple (pedido de Mati, 6 puntos):
 * el balance como monto enseguida de la burbuja (verde a favor, rojo con «−» la
 * deuda, «$0» en negro), el desplegable «Miembros», «Escanear ticket» y «Carga
 * manual» lado a lado y «Ver balance del viaje». Los tickets pasan a Balance ›
 * Consumos.
 * D255-7 · el monto centrado entre la burbuja y «Miembros»; debajo de «Ver
 * balance del viaje», «Configuración» (D297: pasó al engranaje de la tarjeta).
 * D279 · «Cerrar viaje» y «Salir del viaje» pasaron a Configuración; en su lugar,
 * «Toca el [cámara] para cargar un ticket», en el medio del espacio libre (D277).
 */
function ViajeAbierto({ viaje: v, onVerBalance, onCargaManual, onItinerario, onVisitar, onNotas, fotoDe, onRefrescarMiembros }: ViajeVistaProps & { viaje: DetalleViaje }) {
  const { t } = useIdioma();
  return (
    <>
      <Balances viaje={v} />
      <DesplegableMiembros miembros={v.miembros} fotoDe={fotoDe} viajeId={v.id} onRefrescar={onRefrescarMiembros} />
      {/* D250 · escanear es el círculo de la cámara de la barra; «Carga manual» queda sola, a todo el ancho. */}
      <div className="vjv-acciones vjv-acciones-una">
        <button type="button" data-guia="agregar-gasto" className="btn btn-primary" onClick={onCargaManual}>
          <Icon name="pencil" size={20} />
          {t('Agregar gasto')}
        </button>
      </div>
      <button type="button" data-guia="balance" className="vj-card vjv-ver-balance" onClick={onVerBalance}>
        <span>{t('Ver balance del viaje')}</span>
        <Icon name="chevron-down" size={18} className="vjv-chev" />
      </button>
      {/* D290 · «Notas», debajo de «Ver balance del viaje». D297: la fila «Configuración» que seguía pasó al engranaje
          de la tarjeta de título. */}
      {onItinerario && <FilaItinerario id={v.id} resumen={v.itinerario} abrir={onItinerario} />}
      {onVisitar && <FilaVisita estado={v.estado} pais={v.destino_pais} abrir={onVisitar} />}
      <FilaDeNotas resumen={v.notas} onAbrir={onNotas} />
      {/* D279 · Mati eligió «Toca el [cámara] para cargar un ticket»: la línea del aviso de Inicio, con la cámara de
          Nueva, en el medio del espacio libre entre «Notas» y el círculo (D277), sin `fixed`. */}
      <div className="vjv-aviso-cargar">
        <div className="aviso-sin-mesas-cuerpo">
          <span>{t('Toca el')}</span>
          <span className="aviso-sin-mesas-camara" role="img" aria-label={t('ícono de cámara')}>
            <Icon name="camera" size={20} />
          </span>
          <span>{t('para cargar un ticket')}</span>
        </div>
      </div>
    </>
  );
}

/**
 * D245-3 · el balance propio como monto: a favor en verde («$1,200»), deuda en
 * rojo con signo menos («−$542») y cero en negro («$0»). Sin «Debes», «Te deben»
 * ni «Estás a mano» a la vista; el color nunca va solo: el lector de pantalla
 * oye la misma frase que en la lista de viajes.
 */
function Balances({ viaje }: { viaje: DetalleViaje }) {
  const { t } = useIdioma();
  const balances = balancesVisibles(viaje);
  return <>
    {balances.map(({ cents, moneda }, i) => <MontoDeBalance key={moneda} cents={cents} moneda={moneda} secundario={i > 0} />)}
    {viaje.monedas.some(f => f.moneda !== 'MXN') && (
      <div className="vjv-totales">{viaje.monedas.map(f => (
        <div key={f.moneda}>{t('Gasto del grupo {0}', formatMoneda(f.gasto_del_grupo_cents, f.moneda))}</div>
      ))}</div>
    )}
  </>;
}

const monedasConSimbolo = ['MXN', 'EUR', 'GBP'];

export function MontoDeBalance({ cents, moneda = 'MXN', secundario }: { cents: number; moneda?: string; secundario?: boolean }) {
  const { t, locale } = useIdioma();
  const tono = cents > 0 ? 'a-favor' : cents < 0 ? 'deuda' : 'cero';
  const visible = cents < 0 ? `\u2212${formatMoneda(-cents, moneda)}` : formatMoneda(cents, moneda);
  const dicho = textoDeMiBalance(cents, t, moneda === 'MXN' ? formatMXN : c => formatMonedaDicha(c, moneda, locale));
  return (
    <p data-guia="mi-balance" className={`vjv-monto vjv-monto-${tono}`}
      data-secundario={secundario || undefined} data-largo={visible.length > 11 || undefined}>
      {secundario && monedasConSimbolo.includes(moneda) && <span className="vjv-codigo" aria-hidden="true">{moneda}</span>}
      <span aria-hidden="true">{visible}</span>
      <span className="vj-oculto">{dicho}</span>
    </p>
  );
}

/**
 * D245-4 · «Miembros», cerrado con su título; abierto, las personas del viaje,
 * con su foto si la tiene (`has_avatar`, App Backend 2.172.0; un menor nunca) y
 * si no, sus iniciales.
 */
export function mensajeAlQuitarMiembro(err: unknown, nombre: string, t: T): string {
  const { status, code, extra } = extractApiError(err);
  if (status === 409 && code === 'viaje_member_cannot_be_removed') {
    if (extra.reason === 'only_present_in_ticket') return t('{0} es la única persona en un ticket.', nombre);
    return t('No puedes quitar a {0} porque ya tiene consumos o pagos en este viaje.', nombre);
  }
  if (status === 409 && code === 'viaje_member_transfers_pending') {
    return t('No puedes quitar a {0} hasta que se resuelvan sus transferencias.', nombre);
  }
  return t('No pudimos quitar a {0}. Prueba de nuevo.', nombre);
}

export function DesplegableMiembros({ viajeId, miembros, abiertoInicial = false, fotoDe, onRefrescar }: {
  viajeId?: string;
  onRefrescar?: () => void;
  miembros: readonly MiembroViaje[];
  abiertoInicial?: boolean;
  fotoDe?: (miembroId: string) => string | null;
}) {
  const { t } = useIdioma();
  const toast = useToast();
  const [abierto, setAbierto] = useState(abiertoInicial);
  const [fila, setFila] = useState<string | null>(null);
  const [objetivo, setObjetivo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enCurso = useRef(false);
  const disparador = useRef<HTMLButtonElement | null>(null);
  const cabecera = useRef<HTMLButtonElement | null>(null);
  const miembro = miembros.find((m) => m.id === objetivo && m.puedo_quitar === true);

  function cerrarConfirmacion() {
    if (enCurso.current) return;
    setObjetivo(null);
    requestAnimationFrame(() => {
      if (disparador.current?.isConnected) disparador.current.focus();
      else cabecera.current?.focus();
    });
  }

  async function confirmar() {
    if (!miembro || !viajeId || enCurso.current) return;
    enCurso.current = true;
    setEnviando(true);
    try {
      await api.quitarMiembro(viajeId, miembro.id);
      toast(t('Quitaste a {0} del viaje.', nombreDeMiembro(miembro, t)), { sobreLaBarra: true });
      olvidarLoDeViajes();
      onRefrescar?.();
    } catch (err) {
      toast(mensajeAlQuitarMiembro(err, nombreDeMiembro(miembro, t), t), { sobreLaBarra: true });
      const { status } = extractApiError(err);
      if (status === 404 || status === 409) onRefrescar?.();
    } finally {
      enCurso.current = false;
      setEnviando(false);
      setObjetivo(null);
      setFila(null);
      requestAnimationFrame(() => cabecera.current?.focus({ preventScroll: true }));
    }
  }
  return (
    <section className="vj-card vjv-miembros">
      <button
        type="button"
        ref={cabecera}
        className="vjv-miembros-cabeza"
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
      >
        <span className="vjv-miembros-titulo">{t('Miembros')}</span>
        <span className="vjv-miembros-cuantos">{miembros.length}</span>
        <Icon name="chevron-down" size={18} className={`vjv-miembros-chev ${abierto ? 'abierto' : ''}`} />
      </button>
      {abierto && (
        <ul className="vjv-miembros-lista">
          {miembros.map((m) => {
            const nombre = nombreDeMiembro(m, t);
            const contenido = (
              <div className="vjv-miembro-contenido">
                <AvatarDeViaje persona={m} foto={fotoDe?.(m.id) ?? null} />
                <span className="vjv-miembro-quien">
                  <span className="vjv-miembro-nombre">{nombre}</span>
                  {m.username && <span className="vjv-miembro-arroba">@{m.username}</span>}
                </span>
              </div>
            );
            return (
              <li key={m.id} className="vjv-miembro">
                {m.puedo_quitar === true ? (
                  <FilaDeslizable nombre={nombre} etiquetaEliminar={t('Quitar')} nombreEliminar={t('Quitar {0}', nombre)}
                    abierta={fila === m.id} onAbrir={() => setFila(m.id)} onCerrar={() => setFila(null)}
                    onEliminar={(boton) => {
                      disparador.current = boton;
                      setObjetivo(m.id);
                    }}>
                    {contenido}
                  </FilaDeslizable>
                ) : contenido}
              </li>
            );
          })}
        </ul>
      )}
      {miembro && (
        <HojaDeDecision titulo={t('¿Quitar a {0} del viaje?', nombreDeMiembro(miembro, t))}
          detalle={t('Ya no verá el viaje. Puedes volver a invitar a {0} cuando quieras.', nombreDeMiembro(miembro, t))}
          cancelar={t('Cancelar')} onCancelar={cerrarConfirmacion}>
          <button className="btn btn-danger" type="button" disabled={enviando} onClick={() => void confirmar()}>
            {t('Quitar')}
          </button>
        </HojaDeDecision>
      )}
    </section>
  );
}

function EsperandoPagos({ viaje: v, marcando, onMarcar, onRecibir, onSalir, onItinerario, onVisitar, onNotas }: ViajeVistaProps & { viaje: DetalleViaje }) {
  const { t } = useIdioma();
  const vista = vistaDePagos(v.transferencias);
  const mias = v.transferencias.filter((tr) => tr.mia === 'debo');
  const ajenas = v.transferencias.filter((tr) => tr.mia === null);
  const aMi = v.transferencias.filter((tr) => tr.mia === 'me_deben');
  const ocupado = marcando !== null;

  if (vista === 'resto') {
    const { faltan, total, partes } = progresoDePagos(v);
    return (
      <>
        <section className="vj-card">
          <div className="vjv-progreso-fila">
            <strong>{t('Faltan {0} de {1}', faltan, total)}</strong>
            <span>{t('transferencias')}</span>
          </div>
          <div className="vjv-partes" aria-hidden="true">
            {partes.map((llena, i) => <span key={i} className={llena ? 'vjv-parte vjv-parte-llena' : 'vjv-parte'} />)}
          </div>
        </section>
        {v.transferencias.length > 0 && (
          <ul className="vj-card vjv-lista">
            {v.transferencias.map((tr) => {
              const de = miembroPorId(v.miembros, tr.de);
              return (
                <li key={tr.id} className="vjv-lista-fila">
                  <AvatarDeViaje persona={de} />
                  <span className="vjv-lista-quien">
                    <strong>{de?.es_yo ? t('Tú') : nombreDePilaDeId(v.miembros, tr.de, t)}</strong>
                    {' → '}
                    {nombreDeId(v.miembros, tr.a, t)}
                  </span>
                  <span className="vjv-lista-der">
                    <strong>{formatMXN(tr.monto_cents)}</strong>
                    <ChipDeEstado tr={tr} />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="vjv-pie-texto">{t('Cuando todas estén pagadas, el viaje pasa a Cerrados.')}</p>
        <NotaNoMueveDinero />
        {/* D290 · esperando pagos, las notas quedan para leer: la fila, antes de «Salir del viaje». */}
        <TiposAplicados tipos={v.tipos_de_cambio} />
        {onItinerario && <FilaItinerario id={v.id} resumen={v.itinerario} abrir={onItinerario} />}
        {onVisitar && <FilaVisita estado={v.estado} pais={v.destino_pais} abrir={onVisitar} />}
        <FilaDeNotas resumen={v.notas} onAbrir={onNotas} />
        <BotonSalir onSalir={onSalir} />
      </>
    );
  }

  return (
    <>
      {vista === 'debo' && (
        <>
          <h2 className="vj-seccion">{t('Transferencias sugeridas · {0}', v.transferencias.length)}</h2>
          {mias.map((tr) => (
            <TransferenciaMia key={tr.id} tr={tr} miembros={v.miembros} ocupado={ocupado} enviando={marcando === tr.id} onMarcar={onMarcar} />
          ))}
          {ajenas.map((tr) => (
            <article key={tr.id} className="vjv-tr">
              <div className="vjv-tr-fila">
                <AvatarDeViaje persona={miembroPorId(v.miembros, tr.de)} />
                <p className="vjv-tr-frase">
                  <Frase
                    plantilla={t('{0} le transfiere {1} a {2}')}
                    partes={[
                      <strong key="de">{nombreCompletoDeId(v.miembros, tr.de, t)}</strong>,
                      <strong key="monto">{formatMXN(tr.monto_cents)}</strong>,
                      nombreCompletoDeId(v.miembros, tr.a, t),
                    ]}
                  />
                </p>
              </div>
              <ChipDeEstado tr={tr} />
            </article>
          ))}
        </>
      )}
      {aMi.length > 0 && (
        <>
          <h2 className="vj-seccion">{t('Te transfieren')}</h2>
          {tramosDeTransferencias(aMi).map((tramo) => (
            <article
              key={tramo.filas[0]?.id}
              className={tramo.destacada ? 'vjv-tr vjv-tr-destacada' : 'vjv-tr vjv-tr-blanca vjv-tr-grupo'}
            >
              {tramo.filas.map((tr) => (
                <TransferenciaAMi key={tr.id} tr={tr} miembros={v.miembros} ocupado={ocupado} enviando={marcando === tr.id} onMarcar={onMarcar} onRecibir={onRecibir} />
              ))}
            </article>
          ))}
        </>
      )}
      <NotaNoMueveDinero />
      <TiposAplicados tipos={v.tipos_de_cambio} />
      {onItinerario && <FilaItinerario id={v.id} resumen={v.itinerario} abrir={onItinerario} />}
      {onVisitar && <FilaVisita estado={v.estado} pais={v.destino_pais} abrir={onVisitar} />}
      <FilaDeNotas resumen={v.notas} onAbrir={onNotas} />
      <BotonSalir onSalir={onSalir} />
    </>
  );
}

/**
 * H02 · App Backend 2.172.1 · D242-2: también con el viaje en esperando pagos se
 * puede pedir salir; el dueño deja si las transferencias propias están
 * confirmadas y, si no, dice cuántas faltan (la hoja de 1q).
 */
export function BotonSalir({ onSalir }: { onSalir: (boton: HTMLButtonElement) => void }) {
  const { t } = useIdioma();
  return (
    <button type="button" className="vjv-salir" onClick={e => onSalir(e.currentTarget)}>
      {t('Salir del viaje')}
    </button>
  );
}

/** «Tú» para mí; si no, el nombre completo (o «Cuenta eliminada»). */
function nombreDeId(miembros: readonly MiembroViaje[], id: string | null, t: T): string {
  const m = miembroPorId(miembros, id);
  return m ? nombreDeMiembro(m, t) : t('Cuenta eliminada');
}

function ChipDeEstado({ tr }: { tr: TransferenciaViaje }) {
  const { t } = useIdioma();
  if (tr.estado === 'anulada_por_baja') return <p className="vjv-tr-anulada">{estadoDeTransferencia(tr, t)}</p>;
  if (tr.estado === 'pagada') {
    return (
      <span className="vjv-chip vjv-chip-ok">
        <Icon name="check" size={14} />
        {estadoDeTransferencia(tr, t)}
      </span>
    );
  }
  return <span className="vjv-chip">{estadoDeTransferencia(tr, t)}</span>;
}

interface FilaDeTransferencia {
  readonly tr: TransferenciaViaje;
  readonly miembros: readonly MiembroViaje[];
  readonly ocupado: boolean;
  readonly enviando: boolean;
  readonly onMarcar: (transferenciaId: string, accion: AccionDirecta, disparador?: HTMLButtonElement) => void;
}

/** 1n · la mía: «Tú le transfieres $542 a Luis Pérez» con «Ya pagué» / «Deshacer». */
function TransferenciaMia({ tr, miembros, ocupado, enviando, onMarcar }: FilaDeTransferencia) {
  const { t } = useIdioma();
  const yo = miembros.find((m) => m.es_yo) ?? null;
  return (
    <article className="vjv-tr vjv-tr-destacada" aria-busy={enviando || undefined}>
      <div className="vjv-tr-fila">
        <AvatarDeViaje persona={yo} />
        <p className="vjv-tr-frase">
          <Frase
            plantilla={t('Tú le transfieres {0} a {1}')}
            partes={[<strong key="monto">{formatMXN(tr.monto_cents)}</strong>, nombreCompletoDeId(miembros, tr.a, t)]}
          />
        </p>
      </div>
      {tr.estado === 'pendiente' && (
        <>
          <p className="vjv-tr-ayuda">{t('Hazla desde tu banco y márcala aquí.')}</p>
          <button type="button" className="btn btn-navy" disabled={ocupado} onClick={() => onMarcar(tr.id, 'pague')}>
            {t('Ya pagué')}
          </button>
        </>
      )}
      {tr.estado === 'marcada' && (
        <>
          <span className="vjv-chip vjv-chip-aviso">{t('Esperando que {0} confirme', nombreDePilaDeId(miembros, tr.a, t))}</span>
          <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={() => onMarcar(tr.id, 'deshacer')}>
            {t('Deshacer')}
          </button>
        </>
      )}
      {(tr.estado === 'pagada' || tr.estado === 'anulada_por_baja') && <ChipDeEstado tr={tr} />}
    </article>
  );
}

/** 1o · una que me pagan: con «Recibí» (también desde pendiente, D242-1) y, si la marcaron, «No me llegó». */
function TransferenciaAMi({ tr, miembros, ocupado, enviando, onMarcar, onRecibir }: FilaDeTransferencia & Pick<ViajeVistaProps, 'onRecibir'>) {
  const { t } = useIdioma();
  const de = miembroPorId(miembros, tr.de);
  return (
    <div className="vjv-tr-item" aria-busy={enviando || undefined}>
      <div className="vjv-tr-persona">
        <AvatarDeViaje persona={de} />
        <div className="vjv-tr-quien">
          <div className="vjv-tr-nombre">{nombreCompletoDeId(miembros, tr.de, t)}</div>
          {de?.username && !de.eliminada && <div className="vjv-tr-arroba">@{de.username}</div>}
        </div>
        <div className="vjv-tr-monto">{formatMXN(tr.monto_cents)}</div>
      </div>
      {tr.estado === 'marcada' && (
        <>
          <p className="vj-nota vjv-nota-sola">
            <Icon name="info" size={18} />
            <span>{t('{0} marcó que te pagó. Revisa tu banco y confírmalo.', nombreDePilaDeId(miembros, tr.de, t))}</span>
          </p>
          <div className="vjv-tr-botones">
            <button type="button" className="btn btn-ghost" disabled={ocupado} onClick={(e) => onMarcar(tr.id, 'no-llego', e.currentTarget)}>
              {t('No me llegó')}
            </button>
            <button type="button" className="btn btn-navy" disabled={ocupado} onClick={(e) => onRecibir(tr, e.currentTarget)}>
              {t('Recibí')}
            </button>
          </div>
        </>
      )}
      {tr.estado === 'pendiente' && (
        <div className="vjv-tr-pie">
          <ChipDeEstado tr={tr} />
          <button type="button" className="btn btn-ghost btn-sm btn-fit" disabled={ocupado} onClick={(e) => onRecibir(tr, e.currentTarget)}>
            {t('Recibí')}
          </button>
        </div>
      )}
      {(tr.estado === 'pagada' || tr.estado === 'anulada_por_baja') && <ChipDeEstado tr={tr} />}
    </div>
  );
}

// ─── Las hojas ────────────────────────────────────────────────────────────

type Escritos = Readonly<Record<string, string>>;

function paraEnviar(tipos: readonly TipoSugerido[], escritos: Escritos): TipoEnviado[] | null {
  const salida: TipoEnviado[] = [];
  for (const { moneda } of tipos) {
    const lectura = leerTipo(escritos[moneda] ?? '');
    if ('error' in lectura) return null;
    salida.push({ moneda, tasa: lectura.tasa });
  }
  return salida;
}

function FuenteDelTipo({ fila, texto }: { fila: TipoSugerido | TipoAplicado; texto?: string }) {
  const { t, idioma } = useIdioma();
  if (fila.fuente === 'manual') return <>{t('Manual')}</>;
  if (fila.fuente === null) return <>{t('No pudimos obtener el tipo de cambio. Escríbelo tú.')}</>;
  const lectura = texto === undefined ? null : leerTipo(texto);
  if (lectura && ('error' in lectura || lectura.valor !== micros(fila.tasa))) return <>{t('Manual (editado)')}</>;
  const fecha = fechaCortaViaje(fila.fecha, idioma, true);
  return <>{fila.moneda === 'EUR' ? t('Tipo de cambio del BCE del {0}.', fecha)
    : t('Tipo de cambio del BCE del {0}, calculado con el euro.', fecha)}</>;
}

export function TiposAplicados({ tipos }: { tipos?: readonly TipoAplicado[] }) {
  const { t } = useIdioma();
  if (!tipos?.length) return null;
  return <section className="vj-card vj-cambio">
    <h2>{t('Tipo de cambio')}</h2>
    {tipos.map(f => <div key={f.moneda}>
      <strong>1 {f.moneda} = ${f.tasa} {t('MXN')}</strong>
      <p><FuenteDelTipo fila={f} /></p>
    </div>)}
  </section>;
}

function CampoDeTipo({ fila, texto, enviando, escribir }: {
  fila: TipoSugerido; texto: string; enviando: boolean; escribir: (texto: string) => void;
}) {
  const { t } = useIdioma();
  const lectura = leerTipo(texto);
  const error = 'error' in lectura ? lectura.error : null;
  const ayuda = 'tipo-' + fila.moneda;
  return <div className="vj-cambio">
    <label className="vj-cambio-fila">
      <span>1 {fila.moneda} = $</span>
      <input inputMode="decimal" autoComplete="off" disabled={enviando} value={texto}
        aria-label={t('Tipo de cambio de {0}', fila.moneda)} aria-describedby={ayuda}
        aria-invalid={!!error} onChange={event => escribir(event.currentTarget.value)} />
      <span>{t('MXN')}</span>
    </label>
    <div id={ayuda}>
      <p><FuenteDelTipo fila={fila} texto={texto} /></p>
      {error && <p className="vj-cambio-error" role="alert">{error === 'decimales' ? t('Usa hasta 6 decimales.')
        : error === 'maximo' ? t('El máximo es 100000.') : t('Escribe un número mayor que 0.')}</p>}
    </div>
  </div>;
}

/** 1m · «¿Cerrar Cancún 2026?» con quién no eligió y cuánto se le asigna. */
export function HojaCerrarVista({
  viaje,
  preview,
  tipos = [],
  escritos = {},
  revisar,
  onEscribir,
  monedas,
  fallo,
  enviando,
  inicial,
  onConfirmar,
  onRevisar,
  onReintentar,
}: {
  viaje: DetalleViaje;
  monedas?: string[];
  preview: VistaPreviaCierre | null;
  tipos?: readonly TipoSugerido[];
  escritos?: Escritos;
  revisar?: boolean;
  onEscribir?: (moneda: string, texto: string) => void;
  fallo: boolean;
  enviando: boolean;
  inicial?: RefObject<HTMLButtonElement>;
  onConfirmar: () => void;
  onRevisar: () => void;
  onReintentar: () => void;
}) {
  const { t, idioma } = useIdioma();
  if (monedas?.length) {
    const lista = monedas.length === 1 ? monedas[0] : t('{0} y {1}', monedas.slice(0, -1).join(', '), monedas.at(-1));
    return <div className="vjv-hoja">
      <h2 data-cabecera-hoja className="vjv-hoja-titulo">{t('¿Cerrar {0}?', viaje.nombre)}</h2>
      <p className="vjv-hoja-texto" role="alert">{t('Este viaje tiene gastos en {0}. Todavía no se pueden pasar a pesos, así que por ahora no se puede cerrar.', lista)}</p>
      <p className="vjv-hoja-texto">{t('El viaje se queda abierto y puedes seguir cargando gastos.')}</p>
      <button ref={inicial} type="button" className="btn btn-navy" onClick={onRevisar}>{t('Entendido')}</button>
    </div>;
  }
  const cargando = preview === null && tipos.length === 0;
  const envio = paraEnviar(tipos, escritos);
  const vigente = envio !== null && tipos.every((f, i) => micros(f.tasa) === micros(envio[i]!.tasa));
  const avisos = vigente && preview ? avisosDeCierre(preview, viaje, t, idioma, formatMXN) : [];
  const todos = preview !== null && (preview.todos_eligieron || preview.asignaciones.length === 0);
  return (
    <div className="vjv-hoja">
      <h2 data-cabecera-hoja className="vjv-hoja-titulo">{t('¿Cerrar {0}?', viaje.nombre)}</h2>
      <p className="vjv-hoja-texto">
        {t('Ya no se pueden cargar tickets. PayMe calcula lo que debe cada uno y sugiere quién le transfiere a quién.')}
      </p>
      {revisar && <p className="vjv-hoja-texto" role="alert">{t('Algo cambió en el viaje. Revisa los tipos de cambio.')}</p>}
      {tipos.map(f => <CampoDeTipo key={f.moneda} fila={f} texto={escritos[f.moneda] ?? ''}
        enviando={enviando} escribir={texto => onEscribir?.(f.moneda, texto)} />)}
      {fallo ? (
        <div className="state-error">
          <div className="state-error-row">
            <Icon name="x-circle" size={22} />
            <p className="state-error-body">{t('Revisa la conexión y prueba de nuevo.')}</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onReintentar}>
            {t('Reintentar')}
          </button>
        </div>
      ) : cargando ? (
        <div aria-busy="true" aria-label={t('Cargando…')}>
          <span className="sk-line w100" />
          <span className="sk-line w70" />
        </div>
      ) : !vigente ? (
        <p className="vjv-hoja-texto">{t('Al cerrar, PayMe pasa los gastos a pesos con estos tipos de cambio.')}</p>
      ) : (
        avisos.map((a, i) => (
          <p key={i} className={todos ? 'vjv-hoja-aviso ok' : 'vjv-hoja-aviso'}>
            <Icon name={todos ? 'check-circle' : 'warning'} size={18} />
            <span>{a}</span>
          </p>
        ))
      )}
      <p className="vjv-hoja-pie">{t('Les avisamos a todos que cerraste el viaje.')}</p>
      <div className="vjv-hoja-botones">
        <button type="button" className="btn btn-navy" disabled={cargando || fallo || !envio || enviando} onClick={onConfirmar}>
          {t('Cerrar viaje')}
        </button>
        <button ref={inicial} type="button" className="btn btn-ghost" disabled={enviando} onClick={onRevisar}>
          {t('Revisar tickets')}
        </button>
      </div>
    </div>
  );
}

/** «¿Salir de Cancún 2026?» antes de pedirlo. */
export function HojaSalirVista({
  nombre,
  enviando,
  inicial,
  onConfirmar,
  onCancelar,
}: {
  nombre: string;
  enviando: boolean;
  inicial?: RefObject<HTMLButtonElement>;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const { t } = useIdioma();
  return (
    <div className="vjv-hoja">
      <h2 data-cabecera-hoja className="vjv-hoja-titulo">{t('¿Salir de {0}?', nombre)}</h2>
      <p className="vjv-hoja-texto">{t('Ya no vas a ver los tickets de este viaje.')}</p>
      <div className="vjv-hoja-botones">
        <button type="button" className="btn btn-navy" disabled={enviando} onClick={onConfirmar}>
          {t('Salir del viaje')}
        </button>
        <button ref={inicial} type="button" className="btn btn-ghost" disabled={enviando} onClick={onCancelar}>
          {t('Cancelar')}
        </button>
      </div>
    </div>
  );
}

/** 1q y H02 · el dueño no deja salir (409 con su motivo, o con cuántas transferencias faltan confirmar). */
export function HojaNoPuedeSalirVista({
  viaje,
  razon,
  inicial,
  onEntendido,
}: {
  viaje: { readonly nombre: string; readonly tickets?: DetalleViaje['tickets'] };
  razon: PorQueNoPuedeSalir;
  inicial?: RefObject<HTMLButtonElement>;
  onEntendido: () => void;
}) {
  const { t } = useIdioma();
  const texto = razon.tipo === 'pendientes'
    ? textoTransferenciasPendientes(razon.pendientes, t)
    : textoNoPuedeSalir(razon.motivo, viaje.tickets ?? [], t);
  return (
    <div className="vjv-hoja">
      <span className="vjv-hoja-icono" aria-hidden="true">
        <Icon name="arrow-left" size={22} />
      </span>
      <h2 data-cabecera-hoja className="vjv-hoja-titulo">{t('Todavía no puedes salir de {0}', viaje.nombre)}</h2>
      <p className="vjv-hoja-texto">{texto}</p>
      <div className="vjv-hoja-botones">
        <button ref={inicial} type="button" className="btn btn-navy" onClick={onEntendido}>
          {t('Entendido')}
        </button>
      </div>
    </div>
  );
}
