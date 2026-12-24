import { useEffect, useRef, useState } from 'react';
import { extractApiError } from '../../api/errors';
import { api } from '../../api';
import { pedirExacta, valida, type Punto } from '../../api/ubicacionExacta';
import { falloRecorrido, pedidoRecorrido, type Busqueda, type Fallo, type Recorrido } from '../../api/viajesQueVisitar';
import type { ItemPlan } from '../../api/viajesItinerario';
import { ensurePrivateFeatureCapabilities } from '../../api/privateFeatures';
import type { StoredSession } from '../../api/storage';
import { useAuth } from '../../auth/AuthContext';
import { useIdioma } from '../../i18n/idioma';
import { apilarCentinela } from '../../utils/centinelaDeAtras';
import type { Destino } from './AgregarVisita';
import { etiquetasVisita, FormularioVisita, usaUbicacion, type EstadoPosicion } from './FormularioVisita';
import { fechaLocal, TituloPlan } from './Itinerario';
import { ciudadInicial, nombrePais, planVisible } from './planVisita';
import { ErrorVisita, PieMapa, ResultadoVisita } from './ResultadoVisita';
import { mapaVisita } from './recorrido';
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
  return <Pantalla key={JSON.stringify([session?.principal_id, session?.family_id, props.viaje.id, props.fecha])}
    {...props} sesion={session} />;
}

function Pantalla({ viaje, fecha, volver, alGuardar, verPlan, sesion }: Props & { sesion: StoredSession | null }) {
  // La consulta privada se limita a esta apertura y a la misma cuenta.
  const inicial = useRef(sesion);
  const adulto = useRef(false);
  const { idioma, t } = useIdioma();
  const [datos, actualizar] = useState<Busqueda>({ ciudad: '', momento: 'todo_el_dia', como: 'a_pie', intereses: [], idioma });
  const [sinLugar, indicarSinLugar] = useState(true);
  const [items, guardarItems] = useState<ItemPlan[]>([]);
  const [estado, situar] = useState<EstadoPosicion>(null);
  const [vista, mostrar] = useState<Vista>('formulario');
  const [numero, siguiente] = useState(0);
  const [resultado, guardar] = useState<Recorrido | null>(null);
  const [quitadas, quitar] = useState<number[]>([]);
  const [fallo, informar] = useState<Fallo | null>(null);
  const [conPunto, indicar] = useState(false);
  const [ocupado, bloquear] = useState(false);
  const punto = useRef<Punto | null>(null);
  const lectura = useRef(0);
  const editada = useRef(false);
  const envio = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const enfocarCiudad = useRef(false);
  useEffect(() => apilarCentinela(volver), [volver]);
  useEffect(() => {
    const panel = scroll.current;
    panel?.scrollTo(0, 0);
    if (vista === 'formulario' && enfocarCiudad.current) {
      enfocarCiudad.current = false;
      panel?.querySelector<HTMLElement>('#visita-ciudad, .visita-ubicacion input:checked')?.focus({ preventScroll: true });
    } else if (vista === 'resultado' || vista === 'error') {
      panel?.querySelector<HTMLElement>('[role="alert"], .visita-resultado h2')?.focus({ preventScroll: true });
    }
  }, [vista, fallo]);

  function pedirCiudad(motivo: 'negada' | 'sin-senal' | 'rechazada') {
    punto.current = null;
    cambiar();
    situar(motivo);
  }

  function elegir(actual: boolean) {
    if (actual) return localizar();
    // Una lectura del navegador no se puede cancelar. Invalidar también su respuesta.
    lectura.current++;
    punto.current = null;
    situar('ciudad');
  }

  function localizar() {
    if (!adulto.current) return;
    const turno = ++lectura.current;
    situar('pidiendo');
    void pedirExacta(adulto.current).then(pos => {
      if (turno !== lectura.current) return;
      if (!valida(pos)) {
        pedirCiudad(pos === 'negada' ? 'negada' : 'sin-senal');
        return;
      }
      punto.current = pos;
      situar('lista');
    });
  }

  useEffect(() => {
    const c = new AbortController();
    // Una sola apertura incluso con la repetición de efectos de StrictMode.
    queueMicrotask(() => {
      if (c.signal.aborted) return;
      const sesion = inicial.current;
      const turno = lectura.current;
      if (sesion) void ensurePrivateFeatureCapabilities().then(async () => {
        if (c.signal.aborted) return;
        const { user } = await api.getProfileIdentity(sesion);
        if (c.signal.aborted || user.id !== sesion.principal_id) return;
        adulto.current = user.is_adult === true;
        if (!adulto.current) return;
        // El perfil vale para la apertura. Sólo el turno original puede iniciar la lectura.
        if (turno === lectura.current && !editada.current) localizar();
        else if (turno === lectura.current) situar('ciudad');
        else situar('lista');
      }).catch(() => { /* Sin perfil confirmado sólo se usa la ciudad. */ });
      void api.getItinerario(viaje.id, c.signal).then(({ items: plan }) => {
        if (c.signal.aborted) return;
        guardarItems(plan);
        const ciudad = ciudadInicial(plan, fecha, fechaLocal(new Date()));
        indicarSinLugar(!ciudad);
        if (!editada.current) actualizar(b => ({ ...b, ciudad }));
      }, () => {});
    });
    return () => {
      c.abort();
      lectura.current++;
      punto.current = null;
      envio.current?.abort();
    };
  }, [viaje.id, fecha]);

  function cambiar() {
    envio.current?.abort();
    envio.current = null;
    guardar(null);
    informar(null);
    enfocarCiudad.current = true;
    mostrar('formulario');
  }

  async function pedir(otra = false) {
    if (envio.current) return;
    const c = new AbortController();
    envio.current = c;
    lectura.current++;
    if (!porUbicacion) editada.current = true;
    mostrar('cargando');
    informar(null);
    const anterior = conPunto;
    // Un reintento por ciudad nunca incorpora una posición que llegó tarde.
    const usarPunto = adulto.current && (otra ? conPunto : porUbicacion);
    const buscarDeNuevo = usarPunto && !punto.current;
    const pos = buscarDeNuevo ? await pedirExacta(adulto.current) : punto.current;
    punto.current = null;
    if (c.signal.aborted) return;
    try {
      if (usarPunto && !valida(pos)) {
        pedirCiudad(pos === 'negada' ? 'negada' : 'sin-senal');
        return;
      }
      const pedido = pedidoRecorrido({ ...datos, idioma }, adulto.current, usarPunto, pos);
      indicar(!!pedido.ubicacion);
      const r = await api.queVisitar(viaje.id, pedido, c.signal, adulto.current);
      if (c.signal.aborted) return;
      siguiente(n => n + 1);
      quitar([]);
      guardar(r);
      mostrar('resultado');
    } catch (e) {
      if (c.signal.aborted) return;
      const { status, code } = extractApiError(e);
      if (usarPunto && status === 400 && code === 'validation_error') {
        pedirCiudad('rechazada');
        return;
      }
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

  const porUbicacion = usaUbicacion(estado);
  const ciudad = resultado?.ciudad ?? (conPunto && vista === 'error' ? '' : datos.ciudad.trim());
  const plan = resultado && planVisible(resultado, quitadas);
  const mapa = plan && mapaVisita(plan.paradas, ciudad, datos.como);
  const etiquetas = etiquetasVisita(t);
  const contexto = [conPunto && t('Cerca de ti'), etiquetas[datos.momento], etiquetas[datos.como],
    datos.intereses.map(x => etiquetas[x]).join(', ')].filter(Boolean).join(' · ');
  return <div className="screen vj-con-pie iti-paso visita">
    <TituloPlan icono="pin" titulo={t('Qué visitar')} volver={volver} />
    <div ref={scroll} className="scroll vj-scroll iti-scroll">
      {vista === 'formulario' && <FormularioVisita datos={datos} editar={campos => {
        if ('ciudad' in campos) editada.current = true;
        actualizar(b => ({ ...b, ...campos }));
      }} pais={sinLugar ? nombrePais(viaje.destino_pais, idioma) : ''}
        estado={estado} elegir={elegir} />}
      {vista === 'cargando' && <Cargando />}
      {(vista === 'resultado' || vista === 'error') && <div className="vj-card iti-resumen">
        <div><strong>{ciudad}</strong><p className="visita-nota">{contexto}</p></div>
        {fallo?.tipo !== 'sinLugares' && <button className="btn btn-ghost btn-sm" disabled={ocupado} onClick={cambiar}>{t('Cambiar')}</button>}
      </div>}
      {vista === 'error' && fallo && <ErrorVisita fallo={fallo} ciudad={ciudad} cambiar={cambiar} volver={volver} repetir={() => pedir(true)} />}
      {resultado && plan && mapa && <div hidden={vista !== 'resultado'} className="visita-resultado">
        <ResultadoVisita key={numero} tramos={mapa.tramos} conPunto={conPunto} ciudad={ciudad}
        recorrido={resultado} paradas={plan.paradas} tiempos={plan.tramos} como={datos.como}
        quitar={i => quitar(prev => [...prev, plan.indices[i]!])}
        otra={() => pedir(true)} destino={{ viaje, fecha, items, alGuardar, verPlan }} agotado={fallo?.tipo === 'cupo'} bloquear={bloquear} />
      </div>}
    </div>
    {vista === 'formulario' && <div className="vj-pie"><button className="btn btn-navy" disabled={estado === 'pidiendo' || (!porUbicacion && !ciudad)}
      onClick={() => pedir()}>{t('Armar recorrido')}</button></div>}
    {vista === 'cargando' && <div className="vj-pie"><button className="btn btn-ghost" onClick={cambiar}>{t('Cancelar')}</button></div>}
    {vista === 'resultado' && mapa && <PieMapa tramos={mapa.pie} />}
  </div>;
}
