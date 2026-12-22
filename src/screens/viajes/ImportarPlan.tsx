import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { HttpNetworkError } from '../../api/http';
import { extractApiError } from '../../api/errors';
import type { DetalleViaje } from '../../api/viajes';
import { decodeDudas, dudasDeFecha, type Confirmacion, type FechaPlan, type Duda, type PedidoPrevio, type Previo, type Resolucion, type Seleccion, type Tipo, type VistaPlan } from '../../api/viajesItinerario';
import { HojaDeDecision } from '../../components/HojaDeDecision';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/ui';
import { useIdioma } from '../../i18n/idioma';
import { apilarCentinela } from '../../utils/centinelaDeAtras';
import { ColumnasPlan, DudasPlan } from './ColumnasPlan';
import { corregir, omitirColumna } from './dudasPlan';
import { cantidad, Dias, FilaPlan, TituloPlan } from './Itinerario';
import type { T } from './viajesView';

export function puedeReemplazar(viaje: Pick<DetalleViaje, 'estado' | 'puedo_cerrar'>) {
  return viaje.estado === 'abierto' && viaje.puedo_cerrar === true;
}

type Paso = 'inicio' | 'leyendo' | 'columnas' | 'previa' | 'fallo';
type CampoFecha = Pick<Duda, 'fila' | 'columna'>;
type Reintento =
  | { paso: 'previa'; pedido: PedidoPrevio; avanzar: boolean; fecha?: CampoFecha }
  | { paso: 'confirmar'; viajeId: string; pedido: Confirmacion; nuevo: boolean };

interface Opciones {
  alTerminarCreacion?: (id: string) => void;
  viaje?: DetalleViaje | null;
  moneda?: string;
  ocupado?: boolean;
  preparar?: (vista: VistaPlan, previo: Previo) => void;
  alConfirmar?: () => void;
}

export function reintentable(err: unknown) {
  const { status } = extractApiError(err);
  return err instanceof HttpNetworkError
    || (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError'))
    || status === 408 || status === 429 || (status !== null && status >= 500 && status < 600);
}

export function mensajePlan(err: unknown, t: T) {
  const { status, code } = extractApiError(err);
  if (status === 403 && code === 'viaje_not_creator') return [t('Sólo quien creó el viaje puede reemplazar el plan.')];
  if (status === 429) return [t('Muchos intentos seguidos'), t('Prueba de nuevo en unos minutos.')];
  if (status === 408) return [t('La subida tardó demasiado'), t('Prueba otra vez con mejor señal.')];
  if (status === 404 || status === 410) return [t('Pasó demasiado tiempo. Sube el archivo otra vez.')];
  if (code === 'itinerario_lleno') return [t('El itinerario llega a 300 actividades. Quita filas de la planilla y vuelve a importarla.')];
  if (status === 413 || code === 'planilla_ilegible' || code === 'planilla_hoja') {
    return [t('No pude leer el archivo'), t('Sube un Excel (.xlsx) o un .csv de hasta 2 MB.')];
  }
  if (code === 'viaje_closed') return [t('Este viaje ya se cerró.')];
  return [t('No pudimos guardarlo. Prueba de nuevo.')];
}

function borrar(id: string) {
  void api.cancelarImportacion(id).catch(() => {});
}

// El archivo sólo hace falta para cambiar de hoja. Ningún borrador sale del ciclo de esta pantalla.
export function useImportarPlan({ viaje, moneda, ocupado, preparar, alConfirmar, alTerminarCreacion }: Opciones) {
  const { t } = useIdioma();
  const toast = useToast();
  const [paso, ir] = useState<Paso>('inicio');
  const [dialogo, abrir] = useState<'subir' | 'modo' | null>(null);
  const [vista, setVista] = useState<VistaPlan>();
  const [manual, setManual] = useState<Previo>();
  const [armado, setArmado] = useState(false);
  const [fechas, setFechas] = useState<FechaPlan[]>([]);
  const [pendientes, setPendientes] = useState<Duda[]>([]);
  const [creado, setCreado] = useState<string>();
  const interpretacion = armado ? vista?.interpretacion : undefined;
  const corregidas = fechas.flatMap(r => r.accion === 'usar_fecha' ? [r.fecha] : []);
  // Los pendientes no traen la actividad. Sólo AB puede incorporarla al confirmar.
  const diasPlan = [...(interpretacion?.items.map(a => a.fecha) ?? []), ...corregidas].sort();
  const previo: Previo | undefined = interpretacion ? {
    items: interpretacion.items, items_total: interpretacion.items.length + corregidas.length,
    filas_con_dudas: pendientes, sin_fechas: !diasPlan.length,
    rango: corregidas.length ? { desde: diasPlan[0]!, hasta: diasPlan.at(-1)! } : interpretacion.rango,
  } : manual;
  const [dudasManuales, setDudas] = useState<Duda[]>([]);
  const dudas = armado ? pendientes : dudasManuales;
  const [seleccion, elegir] = useState<Seleccion>({ mapeo: {}, resoluciones: [] });
  const [repetidas, marcar] = useState<number[]>([]);
  const [fallo, setFallo] = useState<string[]>([]);
  const [errorCorreccion, setErrorCorreccion] = useState<false | 'general' | CampoFecha>(false);
  const fechaRechazada = typeof errorCorreccion === 'object' ? errorCorreccion : undefined;
  const [reintento, ofrecer] = useState<Reintento>();
  const [revisando, revisar] = useState(false);
  const [enviando, enviar] = useState(false);
  const confirmando = useRef(false);
  const [vacio, setVacio] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const foco = useRef<Element | null>(null);
  const archivo = useRef<File>();
  const id = useRef<string>();
  const solicitud = useRef<AbortController>();
  const demora = useRef<number>();
  const scroll = useRef<HTMLDivElement>(null);

  function detener() {
    window.clearTimeout(demora.current);
    solicitud.current?.abort();
    solicitud.current = undefined;
  }
  function descartar() {
    detener();
    if (id.current) borrar(id.current);
    id.current = undefined;
    archivo.current = undefined;
  }
  useEffect(() => descartar, []);
  function salir() {
    descartar();
    ofrecer(undefined);
    setErrorCorreccion(false);
    ir('inicio');
    abrir(null);
    setVista(undefined);
    setArmado(false);
    setFechas([]);
    setPendientes([]);
    setCreado(undefined);
    setManual(undefined);
    elegir({ mapeo: {}, resoluciones: [] });
    setDudas([]);
    marcar([]);
    revisar(false);
    setVacio(false);
  }
  function volver() {
    if (enviando) return;
    const alta = creado ?? (reintento?.paso === 'confirmar' && reintento.nuevo ? reintento.viajeId : undefined);
    const vuelveAlPlan = vista?.interpretacion && (paso === 'columnas' || (paso === 'previa' && !armado && !reintento));
    if (alta && !vuelveAlPlan) {
      salir();
      alTerminarCreacion?.(alta);
      return;
    }
    if (paso === 'columnas' && vista?.interpretacion) {
      detener();
      ofrecer(undefined);
      revisar(false);
      marcar([]);
      setVacio(false);
      setArmado(true);
      ir('previa');
    } else if (paso === 'previa' && !armado) {
      ofrecer(undefined);
      detener();
      setErrorCorreccion(false);
      revisar(false);
      setDudas([]);
      setVacio(false);
      ir('columnas');
    }
    else salir();
  }
  const atras = useRef(volver);
  atras.current = volver;
  const enPantalla = paso !== 'inicio';
  useEffect(() => {
    if (enPantalla) return apilarCentinela(() => atras.current());
  }, [enPantalla]);
  function cerrarHoja() {
    abrir(null);
    const el = foco.current;
    requestAnimationFrame(() => { if (el instanceof HTMLElement && el.isConnected) el.focus(); });
  }
  function error(err: unknown) {
    const { code, extra, status } = extractApiError(err);
    if (code === 'columnas_repetidas' && Array.isArray(extra.columnas)) {
      marcar(extra.columnas.filter(Number.isInteger));
      ir('columnas');
      requestAnimationFrame(() => scroll.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
      return;
    }
    if (status === 422) {
      try {
        if (armado && vista && code === 'itinerario_filas_con_dudas') {
          const nuevas = dudasDeFecha(extra.filas_con_dudas, vista.columnas.length, true, vista.sin_encabezados ? 1 : 2);
          if (nuevas.length) {
            setPendientes(nuevas);
            setFechas(rs => rs.filter(r => !nuevas.some(d => d.fila === r.fila)));
            ir('previa');
            scroll.current?.scrollTo(0, 0);
            return;
          }
        }
        setArmado(false);
        const pendientes = decodeDudas(extra.filas_con_dudas ?? [], true);
        setDudas(pendientes);
        setVacio(!pendientes.length);
        setManual(undefined);
        ir(pendientes.length ? 'previa' : 'columnas');
        return;
      } catch { /* Respuesta inesperada: no mostrar contenido del servidor. */ }
    }
    setFallo(mensajePlan(err, t));
    ir('fallo');
  }
  async function subir(file: File, hoja?: number) {
    salir();
    setCreado(creado);
    const c = solicitud.current = new AbortController();
    archivo.current = file;
    ir('leyendo');
    try {
      const respuesta = await api.subirPlanilla(file, hoja, c.signal);
      // Sin fechas ni actividades, tampoco hay una vista armada a la que volver.
      const { interpretacion, ...columnas } = respuesta;
      const v: VistaPlan = respuesta.sin_fechas && interpretacion?.items.length === 0 ? columnas : respuesta;
      if (c.signal.aborted) return borrar(v.id);
      id.current = v.id;
      setVista(v);
      elegir({ mapeo: Object.fromEntries(v.columnas.map(x => [x.indice, x.tipo_propuesto])), resoluciones: [] });
      setDudas([]);
      setArmado(!!v.interpretacion);
      setPendientes(v.interpretacion?.filas_con_dudas ?? []);
      ir(v.interpretacion ? 'previa' : 'columnas');
    } catch (err) {
      if (!c.signal.aborted) error(err);
    }
  }
  function cambiar(i: number, tipo: Tipo) {
    ofrecer(undefined);
    detener();
    revisar(false);
    setVacio(false);
    marcar([]);
    setDudas([]);
    setManual(undefined);
    elegir({ mapeo: { ...seleccion.mapeo, [i]: tipo }, resoluciones: [] });
  }
  function pedirPrevia(s: Seleccion, avanzar: boolean, fecha?: CampoFecha) {
    return previsualizar(moneda ? { ...s, moneda } : s, avanzar, fecha);
  }
  async function previsualizar(pedido: PedidoPrevio, avanzar: boolean, fecha?: CampoFecha) {
    if (!vista) return;
    ofrecer(undefined);
    detener();
    const c = solicitud.current = new AbortController();
    revisar(true);
    try {
      const p = await api.previsualizarItinerario(vista.id, pedido, c.signal);
      if (c.signal.aborted) return;
      setDudas(p.filas_con_dudas);
      setManual(p);
      const listo = !p.filas_con_dudas.length && !p.sin_fechas && p.items.length > 0;
      setVacio(!listo && !p.filas_con_dudas.length);
      if (avanzar && (listo || p.filas_con_dudas.length)) ir('previa');
      else if (p.filas_con_dudas.length || !listo) scroll.current?.scrollTo(0, 0);
    } catch (err) {
      if (c.signal.aborted) return;
      if (reintentable(err)) {
        mostrarReintento(err, { paso: 'previa', pedido, avanzar, fecha });
      } else if (!avanzar && extractApiError(err).status === 400) {
        setErrorCorreccion(fecha ?? 'general');
        scroll.current?.scrollTo(0, 0);
      } else error(err);
    } finally {
      if (!c.signal.aborted) revisar(false);
    }
  }
  function resolver(r: Resolucion) {
    if (armado) {
      if (r.accion !== 'usar_fecha' && r.accion !== 'dejar_fuera') return;
      const decision: FechaPlan = r.accion === 'usar_fecha'
        ? { fila: r.fila, accion: r.accion, fecha: r.fecha } : r;
      setFechas(rs => [...rs.filter(a => a.fila !== r.fila), decision]);
      setPendientes(ds => ds.filter(d => d.fila !== r.fila));
      return;
    }
    const resoluciones = corregir(dudas, seleccion.resoluciones, r);
    if (resoluciones === seleccion.resoluciones) return;
    // La fecha heredada puede enviarse en la fila de origen. Se marca la que se editó.
    const fecha = r.accion === 'usar_fecha' ? { fila: r.fila, columna: r.columna }
      : r.accion === 'dejar_fuera' && r.fila === fechaRechazada?.fila ? undefined : fechaRechazada;
    aplicar({ ...seleccion, resoluciones }, fecha);
  }
  function aplicar(s: Seleccion, fecha?: CampoFecha) {
    detener();
    ofrecer(undefined);
    setErrorCorreccion(false);
    elegir(s);
    revisar(true);
    demora.current = window.setTimeout(() => void pedirPrevia(s, false, fecha), 350);
  }
  function mostrarReintento(err: unknown, intento: Reintento) {
    setFallo(extractApiError(err).status === 429 ? mensajePlan(err, t) : [t('No pude guardarlo. Prueba de nuevo.')]);
    ofrecer(intento);
    scroll.current?.scrollTo(0, 0);
  }
  function repetir(intento: Reintento) {
    if (intento.paso === 'previa') void previsualizar(intento.pedido, intento.avanzar, intento.fecha);
    else void confirmar(intento.viajeId, intento.pedido, intento.nuevo);
  }
  async function confirmar(viajeId: string, pedido: Confirmacion, nuevo = false) {
    if (!id.current || confirmando.current) return;
    confirmando.current = true;
    ofrecer(undefined);
    abrir(null);
    enviar(true);
    const c = solicitud.current = new AbortController();
    try {
      await api.confirmarItinerario(viajeId, id.current, pedido, c.signal);
      if (c.signal.aborted) return;
      id.current = undefined;
      salir();
      if (nuevo) alTerminarCreacion?.(viajeId);
      else alConfirmar?.();
    } catch (err) {
      if (c.signal.aborted) return;
      if (reintentable(err)) {
        ir('previa');
        mostrarReintento(err, { paso: 'confirmar', viajeId, pedido, nuevo });
      } else if (nuevo && 'interpretacion' in pedido && extractApiError(err).code === 'itinerario_filas_con_dudas') {
        setCreado(viajeId);
        error(err);
      } else if (nuevo) {
        const { status } = extractApiError(err);
        salir();
        toast(status === 404 || status === 410 ? mensajePlan(err, t)[0]!
          : t('No pude agregar el itinerario. Vuelve a importarlo desde Configuración.'), { sobreLaBarra: true });
        alTerminarCreacion?.(viajeId);
      } else error(err);
    } finally {
      confirmando.current = false;
      enviar(false);
    }
  }
  function pedidoPara(modo: Confirmacion['modo']): Confirmacion {
    return armado ? { interpretacion: true, modo, resoluciones: fechas } : { ...seleccion, modo };
  }
  function agregar(e: React.MouseEvent<HTMLButtonElement>) {
    if (!vista || !previo || enviando || !listo) return;
    if (creado) return void confirmar(creado, pedidoPara('sumar'), true);
    if (preparar) {
      preparar(vista, previo);
      ir('inicio');
    } else if (viaje?.itinerario?.total) {
      foco.current = e.currentTarget;
      abrir('modo');
    } else if (viaje) void confirmar(viaje.id, pedidoPara('sumar'));
  }
  const total = viaje?.itinerario?.total;
  const dias = new Set(armado ? diasPlan : previo?.items.map(a => a.fecha)).size;
  const vacioArmado = armado && !pendientes.length && !previo?.items_total;
  const listo = (armado ? !vacioArmado : Object.values(seleccion.mapeo).includes('fecha'))
    && !reintento && !errorCorreccion && !revisando && !dudas.length && !repetidas.length && !vacio;
  const input = <input hidden ref={entrada} type="file" accept=".xlsx,.csv" onChange={e => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void subir(f);
  }} />;
  const fila = preparar && previo ? <section className="vj-card">
    <h2 className="vjc-etiqueta">{t('Itinerario')}</h2>
    <div className="iti-resumen"><Icon name="check" size={20} />
    <div className="vjc-quien"><strong className="vjc-nombre">{dias === 1 ? t('{0} en 1 día', cantidad(previo.items_total, t))
      : t('{0} en {1} días', cantidad(previo.items_total, t), dias)}</strong>
      <div className="vjc-arroba">{archivo.current?.name}</div></div>
    <button className="btn btn-ghost" type="button" disabled={ocupado} onClick={() => ir('previa')}>{t('Ver')}</button></div>
  </section> : <FilaPlan importar desactivada={ocupado} resumen={total ? cantidad(total, t) : t('Excel')}
    abrir={origen => { foco.current = origen; abrir('subir'); }} />;
  const inicio = (preparar || (viaje?.estado === 'abierto' && viaje.itinerario)) ? <>
    {fila}
    {dialogo === 'subir' && <HojaDeDecision titulo={t('Importar mi plan')} detalle={t('Con fechas, lugares u hoteles. No hace falta un formato.')}
      cancelar={t('Cancelar')} onCancelar={cerrarHoja}>
      {input}
      <button type="button" className="btn btn-navy" onClick={() => entrada.current?.click()}>
        <Icon name="archive" size={20} />{t('Subir Excel')}
      </button>
    </HojaDeDecision>}
  </> : null;
  const previa = paso === 'previa';
  const columnas = paso === 'columnas';
  const pantalla = enPantalla ? <div className="screen vj-con-pie iti-paso">
    <TituloPlan volver={volver} titulo={previa ? t('Tu itinerario') : columnas ? t('Esto encontré') : t('Importar mi plan')}
      icono={previa ? 'map' : columnas ? 'controles' : 'archivo'} />
    <div className="scroll vj-scroll iti-scroll" key={paso} ref={scroll}>
      {paso === 'leyendo' && <section className="vj-card" role="status" aria-live="polite"><strong className="vjc-nombre">{archivo.current?.name}</strong><div className="loading">{t('Leyendo tu plan…')}</div></section>}
      {paso === 'fallo' && <div role="alert" className="state-error"><strong>{fallo[0]}</strong>
        {fallo[1] && <p>{fallo[1]}</p>}{input}
        <button type="button" className="btn btn-ghost" onClick={() => entrada.current?.click()}>{t('Elegir otro archivo')}</button>
      </div>}
      {reintento && <div role="alert" className="state-error"><strong>{fallo[0]}</strong>
        {fallo[1] && <p>{fallo[1]}</p>}
        <button type="button" className="btn btn-ghost" onClick={() => repetir(reintento)}>{t('Reintentar')}</button>
      </div>}
      {(vacio || vacioArmado) && <div className="state-warn" role="alert">{t('No encontré actividades. Revisa las columnas.')}</div>}
      {previa && <>
        {revisando && <div role="status">{t('Revisando los cambios…')}</div>}
        {errorCorreccion && <div role="alert" className="state-error" id="iti-error-correccion">
          {fechaRechazada ? t('Esa fecha no se pudo usar. Elige otra.') : t('No pudimos guardarlo. Prueba de nuevo.')}
        </div>}
        <DudasPlan dudas={dudas} resolver={resolver} fechaRechazada={fechaRechazada} omitir={columna => {
          setDudas(dudas.filter(d => d.columna !== columna));
          aplicar(omitirColumna(seleccion, columna), fechaRechazada?.columna === columna ? undefined : fechaRechazada);
        }} />
      </>}
      {columnas && vista && <>
        <ColumnasPlan vista={vista} mapeo={seleccion.mapeo} repetidas={repetidas} cambiar={cambiar}
          hoja={n => { if (archivo.current) void subir(archivo.current, n); }} />
      </>}
      {previa && previo && <Dias items={previo.items} />}
      {previa && armado && <button type="button" className="iti-columnas" disabled={enviando || !!reintento}
        onClick={() => { setArmado(false); ir('columnas'); }}>{t('Elegir columnas a mano')}</button>}
    </div>
    <div className="vj-pie">
      {columnas ? <button className="btn btn-navy" disabled={!listo} onClick={() => void pedirPrevia(seleccion, true)}>{t('Ver itinerario')}</button>
        : previa ? <button className="btn btn-navy" disabled={!listo || !previo || enviando} onClick={agregar}>{t('Agregar al viaje')}</button>
        : <button className="btn btn-ghost" onClick={volver}>{t('Cancelar')}</button>}
    </div>
    {dialogo === 'modo' && viaje && <HojaDeDecision titulo={t('Este viaje ya tiene itinerario')} detalle={t('¿Qué hago con lo que ya está?')}
      cancelar={t('Cancelar')} onCancelar={cerrarHoja}>
      <button type="button" className="btn btn-navy" onClick={() => void confirmar(viaje.id, pedidoPara('sumar'))}>{t('Sumar lo nuevo')}</button>
      {puedeReemplazar(viaje) && <button type="button" className="btn btn-ghost btn-texto-peligro" onClick={() => void confirmar(viaje.id, pedidoPara('reemplazar'))}>{t('Reemplazar todo')}</button>}
    </HojaDeDecision>}
  </div> : null;
  // El viaje ya existe. Al reintentar o salir, nunca se repite el alta.
  function confirmarCreado(viajeId: string) {
    if (!id.current) return alTerminarCreacion?.(viajeId);
    return confirmar(viajeId, pedidoPara('sumar'), true);
  }
  return { entrada: inicio, pantalla, confirmarCreado };
}
