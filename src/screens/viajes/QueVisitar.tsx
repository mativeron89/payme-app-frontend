import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { pedirExacta, valida, type Punto } from '../../api/ubicacionExacta';
import { falloRecorrido, pedidoRecorrido, type Busqueda, type Fallo, type Recorrido } from '../../api/viajesQueVisitar';
import type { ItemPlan } from '../../api/viajesItinerario';
import { useAuth } from '../../auth/AuthContext';
import { useIdioma } from '../../i18n/idioma';
import { apilarCentinela } from '../../utils/centinelaDeAtras';
import type { Destino } from './AgregarVisita';
import { etiquetasVisita, FormularioVisita, type EstadoPosicion } from './FormularioVisita';
import { fechaLocal, TituloPlan } from './Itinerario';
import { ciudadInicial, nombrePais } from './planVisita';
import { ErrorVisita, PieMapa, ResultadoVisita } from './ResultadoVisita';
import './queVisitar.css';

function Cargando() {
  const { t } = useIdioma();
  const [demora, avisar] = useState(false);
  useEffect(() => {
    const reloj = setTimeout(() => avisar(true), 8000);
    return () => clearTimeout(reloj);
  }, []);
  return <div className="vj-card">
    <div role="status" className="loading">{t('Armando tu recorrido…')}
      {demora && <p>{t('Esto puede tardar un momento.')}</p>}</div>
    {[1, 2, 3, 4].map(n => <div key={n} aria-hidden="true" className="visita-esqueleto" />)}
  </div>;
}

type Vista = 'formulario' | 'cargando' | 'resultado' | 'error';
type Props = Omit<Destino, 'items'> & { volver: () => void };

export function QueVisitar(props: Props) {
  const { session } = useAuth();
  const adulto = session?.user?.is_adult === true;
  return <Pantalla key={String(adulto)} {...props} adulto={adulto} />;
}

function Pantalla({ viaje, fecha, volver, alGuardar, verPlan, adulto }: Props & { adulto: boolean }) {
  const { idioma, t } = useIdioma();
  const [datos, actualizar] = useState<Busqueda>({ ciudad: '', momento: 'todo_el_dia', como: 'a_pie', intereses: [], idioma });
  const [items, guardarItems] = useState<ItemPlan[]>([]);
  const [estado, situar] = useState<EstadoPosicion>(adulto ? 'pidiendo' : null);
  const [cerca, marcar] = useState(true);
  const [vista, mostrar] = useState<Vista>('formulario');
  const [numero, siguiente] = useState(0);
  const [resultado, guardar] = useState<Recorrido | null>(null);
  const [fallo, informar] = useState<Fallo | null>(null);
  const [conPunto, indicar] = useState(false);
  const [ocupado, bloquear] = useState(false);
  const punto = useRef<Punto | null>(null);
  const lectura = useRef(0);
  const editada = useRef(false);
  const envio = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => apilarCentinela(volver), [volver]);
  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [vista]);

  function localizar() {
    if (!adulto) return;
    const turno = ++lectura.current;
    situar('pidiendo');
    void pedirExacta(adulto).then(pos => {
      if (turno !== lectura.current) return;
      punto.current = valida(pos) ? pos : null;
      situar(valida(pos) ? 'lista' : pos);
    });
  }

  useEffect(() => {
    const c = new AbortController();
    // Una sola apertura incluso con la repetición de efectos de StrictMode.
    queueMicrotask(() => {
      if (c.signal.aborted) return;
      localizar();
      void api.getItinerario(viaje.id, c.signal).then(plan => {
        if (c.signal.aborted) return;
        guardarItems(plan);
        if (!editada.current) actualizar(b => ({ ...b, ciudad: ciudadInicial(plan, fecha, fechaLocal(new Date())) }));
      }, () => {});
    });
    return () => {
      c.abort();
      lectura.current++;
      punto.current = null;
      envio.current?.abort();
    };
  }, [viaje.id, fecha, adulto]);

  function cambiar() {
    envio.current?.abort();
    envio.current = null;
    guardar(null);
    informar(null);
    mostrar('formulario');
    if (estado === 'lista' || estado === 'pidiendo') {
      situar('lista');
      marcar(false);
    }
  }

  async function pedir(otra = false) {
    if (envio.current) return;
    const c = new AbortController();
    envio.current = c;
    lectura.current++;
    editada.current = true;
    mostrar('cargando');
    informar(null);
    const anterior = conPunto;
    const buscarDeNuevo = otra && adulto && cerca && conPunto;
    const pos = buscarDeNuevo ? await pedirExacta(adulto) : punto.current;
    punto.current = null;
    if (c.signal.aborted) return;
    try {
      const pedido = pedidoRecorrido({ ...datos, idioma }, adulto, cerca, pos);
      indicar(!!pedido.ubicacion);
      const r = await api.queVisitar(viaje.id, pedido, c.signal);
      if (c.signal.aborted) return;
      siguiente(n => n + 1);
      guardar(r);
      mostrar('resultado');
    } catch (e) {
      if (c.signal.aborted) return;
      const error = falloRecorrido(e);
      if (error.tipo === 'sesion') { cambiar(); return; }
      informar(error);
      if (resultado && error.tipo === 'cupo') {
        indicar(anterior);
        guardar({ ...resultado, restantes_hoy: 0, renueva_en: error.renueva });
        mostrar('resultado');
      } else mostrar('error');
    } finally {
      if (envio.current === c) envio.current = null;
    }
  }

  const ciudad = datos.ciudad.trim();
  const etiquetas = etiquetasVisita(t);
  const contexto = [conPunto && t('Cerca de ti'), etiquetas[datos.momento], etiquetas[datos.como],
    datos.intereses.map(x => etiquetas[x]).join(', ')].filter(Boolean).join(' · ');
  return <div className="screen vj-con-pie iti-paso visita">
    <TituloPlan icono="pin" titulo={t('Qué visitar')} volver={volver} />
    <div ref={scroll} className="scroll vj-scroll iti-scroll">
      {vista === 'formulario' && <FormularioVisita datos={datos} editar={campos => {
        if ('ciudad' in campos) editada.current = true;
        actualizar(b => ({ ...b, ...campos }));
      }} pais={items.length ? '' : nombrePais(viaje.destino_pais, idioma)}
        estado={estado} cerca={cerca} marcar={() => {
          if (!cerca && !punto.current) localizar();
          marcar(!cerca);
        }} probar={localizar} />}
      {vista === 'cargando' && <Cargando />}
      {(vista === 'resultado' || vista === 'error') && <div className="vj-card iti-resumen">
        <div><strong>{ciudad}</strong><p className="visita-nota">{contexto}</p></div>
        <button className="btn btn-ghost btn-sm" disabled={ocupado} onClick={cambiar}>{t('Cambiar')}</button>
      </div>}
      {vista === 'error' && fallo && <ErrorVisita fallo={fallo} ciudad={ciudad} cambiar={cambiar} volver={volver} repetir={() => pedir(true)} />}
      {resultado && <div hidden={vista !== 'resultado'} className="visita-resultado">
        <ResultadoVisita key={numero} recorrido={resultado} ciudad={ciudad}
        quitar={i => guardar({ ...resultado, paradas: resultado.paradas.filter((_, j) => j !== i) })}
        otra={() => pedir(true)} destino={{ viaje, fecha, items, alGuardar, verPlan }} agotado={fallo?.tipo === 'cupo'} bloquear={bloquear} />
      </div>}
    </div>
    {vista === 'formulario' && <div className="vj-pie"><button className="btn btn-navy" disabled={!ciudad}
      onClick={() => pedir()}>{t('Armar recorrido')}</button></div>}
    {vista === 'cargando' && <div className="vj-pie"><button className="btn btn-ghost" onClick={cambiar}>{t('Cancelar')}</button></div>}
    {vista === 'resultado' && resultado && <PieMapa paradas={resultado.paradas} ciudad={ciudad} />}
  </div>;
}
