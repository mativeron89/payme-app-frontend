import { Fragment } from 'react';
import { Icon } from '../../components/Icon';
import { useIdioma } from '../../i18n/idioma';
import type { EstadoViaje } from '../../api/viajes';
import type { Busqueda, Fallo, Parada, Recorrido } from '../../api/viajesQueVisitar';
import { AgregarVisita, type Destino } from './AgregarVisita';
import { duracionExacta, duracionVisita, horaCupo, lugarParada, nombrePais } from './planVisita';

export function FilaVisita({ estado, pais, abrir }: { estado: EstadoViaje; pais: string | null; abrir: () => void }) {
  const { t, idioma } = useIdioma();
  if (estado === 'cerrado') return null;
  return <button className="nts-fila visita-fila" onClick={abrir}>
    <Icon name="pin" size={20} className="nts-fila-icono" />{t('Qué visitar')}
    <span className="nts-fila-espacio" /><span className="nts-fila-resumen">{nombrePais(pais, idioma)}</span>
    <Icon name="chevron-right" size={18} className="nts-fila-chev" />
  </button>;
}

const buscar = (texto: string) => !texto ? 'https://www.google.com/maps/' : 'https://www.google.com/maps/search/?api=1&query='
  + encodeURIComponent(texto.replace(/\p{Surrogate}/gu, '\uFFFD'));

type Tiempos = { tiempos: (number | null)[]; como: Busqueda['como'] };

function Traslado({ tiempo, como, destino }: { tiempo: number; como: 'a_pie' | 'auto'; destino: string }) {
  const { t } = useIdioma();
  const duracion = duracionExacta(tiempo);
  const nombre = como === 'a_pie' ? t('{0} a pie hasta {1}', duracion, destino) : t('{0} en auto hasta {1}', duracion, destino);
  return <div className="visita-traslado" role="img" aria-label={nombre}>
    <span aria-hidden="true">↓</span>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {como === 'a_pie' ? <>
        <circle cx="14" cy="4" r="2" />
        <path d="m5 12 2-3 5-2 3 4 4 1M12 7l-2 7 5 3 1 5M10 14l-2 5-4 3" />
      </> : <path d="m3 11 3-6h12l3 6v7H3zM3 11h18M6 14h2m8 0h2M5 18v2m14-2v2" />}
    </svg>
    {como === 'a_pie' ? t('{0} a pie', duracion) : t('{0} en auto', duracion)}
  </div>;
}

export function Paradas({ paradas, ciudad, tramos, tiempos, como, quitar }: Tiempos & {
  paradas: Parada[]; ciudad: string; tramos: string[]; quitar: (i: number) => void;
}) {
  const { t } = useIdioma();
  const { visita, traslado, total } = duracionVisita(paradas, tiempos);
  const titulo = total === null
    ? visita < 90 ? t('{0} min de visita', visita) : t('unas {0} h de visita', Math.round(visita / 60))
    : total < 90 ? t('{0} min en total', total) : t('unas {0} h en total', Math.round(total / 60));
  return <>
    <div className="visita-duracion">
      <h2 tabIndex={-1} className="vj-seccion">{paradas.length === 1 ? t('1 parada') : t('{0} paradas', paradas.length)}
        {' · '}{titulo}</h2>
      {traslado !== null && <p className="visita-nota">{como === 'a_pie'
        ? t('{0} de visita + {1} a pie', duracionExacta(visita, true), duracionExacta(traslado, true))
        : t('{0} de visita + {1} en auto', duracionExacta(visita, true), duracionExacta(traslado, true))}</p>}
    </div>
    <ol role="list" className="vj-card visita-lista">
      {paradas.map(({ nombre, porque, minutos }, i) => <Fragment key={i}>
        <li>
          <span className="visita-numero" aria-hidden="true">{i + 1}</span>
          <div>
            <a target="_blank" rel="noopener noreferrer" href={buscar(lugarParada(paradas[i]!, ciudad))}
              aria-label={t('{0}, ver en Google Maps', nombre)}>{nombre} <span aria-hidden="true">↗</span></a>
            <p>{porque}</p>
            <span className="visita-tiempo"><Icon name="clock" size={14} />{t('Visita de {0} min', minutos)}</span>
          </div>
          {paradas.length > 1 && <button aria-label={t('Quitar {0}', nombre)} onClick={() => quitar(i)}>
            <Icon name="x" size={18} /></button>}
        </li>
        {tiempos[i] != null && como !== 'transporte' && <li role="presentation" className="visita-separador">
          <Traslado tiempo={tiempos[i]} como={como} destino={paradas[i + 1]!.nombre} />
        </li>}
        {tramos[i] && <li role="presentation" className="visita-separador">
          <a className="visita-tramo" href={tramos[i]} target="_blank" rel="noopener noreferrer"
            aria-label={t('Cómo llegar de {0} a {1} en transporte público', nombre, paradas[i + 1]!.nombre)}>
            <Icon name="map" size={18} />{t('Cómo llegar')}<span aria-hidden="true">↗</span>
          </a>
        </li>}
      </Fragment>)}
    </ol>
  </>;
}

export function PieMapa({ tramos }: { tramos: string[] }) {
  const { t } = useIdioma();
  if (!tramos.length) return null;
  return <div className="vj-pie visita-mapas">
    {tramos.map((href, i) => <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="btn btn-navy">
      <Icon name="map" size={20} />
      {tramos.length === 1 ? t('Ver en Google Maps') : t('Ver en Google Maps · {0} de {1}', i + 1, tramos.length)}
    </a>)}
  </div>;
}

export function ResultadoVisita({ recorrido, paradas, tramos, tiempos, como, ciudad, conPunto, quitar, otra, destino, agotado, bloquear }: Tiempos & {
  recorrido: Recorrido; paradas: Parada[]; tramos: string[]; ciudad: string; conPunto: boolean; quitar: (i: number) => void; otra: () => void;
  destino: Destino; agotado: boolean; bloquear: (valor: boolean) => void;
}) {
  const { t, idioma } = useIdioma();
  const { restantes_hoy: n, renueva_en } = recorrido;
  return <>
    {agotado && <div tabIndex={-1} role="alert" className="state-warn"><strong>{t('Llegaste al límite de hoy')}</strong>
      <p>{t('Ya pediste todos los recorridos de hoy. Este sigue disponible.')}</p></div>}
    <Paradas tiempos={tiempos} como={como} tramos={tramos} paradas={paradas} ciudad={ciudad} quitar={quitar} />
    <AgregarVisita paradas={paradas} ciudad={ciudad} destino={destino} bloquear={bloquear} />
    <button className="nts-fila visita-otra" onClick={otra} disabled={!n} aria-disabled={!n}>
      <Icon name="refresh" size={20} />{t('Otra sugerencia')}<span className="nts-fila-espacio" />
      {n > 0 && <span className="nts-fila-resumen">{n === 1 ? t('Queda 1 hoy') : t('Quedan {0} hoy', n)}</span>}
      {n > 0 && <Icon name="chevron-right" size={18} />}
    </button>
    {!n && <p className="visita-nota">{horaCupo(renueva_en, idioma, t)}</p>}
    {conPunto && <p className="visita-fuentes">
      <span lang="en">Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> · </span>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
        {t('© colaboradores de OpenStreetMap')}
      </a>
    </p>}
  </>;
}

export function ErrorVisita({ fallo, ciudad, cambiar, volver, repetir }: {
  fallo: Fallo; ciudad: string; cambiar: () => void; volver: () => void; repetir: () => void;
}) {
  const { t, idioma } = useIdioma();
  const tipo = fallo.tipo;
  if (tipo === 'sesion') return null;
  const mapa = tipo === 'cupo' || tipo === 'apagado';
  const [titulo, detalle] = {
    cupo: [t('Llegaste al límite de hoy'), t('Ya pediste todos los recorridos de hoy.')],
    apagado: [t('No puedo armar recorridos por ahora'), t('Prueba de nuevo más tarde. Mientras, puedes buscar en Google Maps.')],
    sinLugares: [t('No encontramos lugares cerca'), t('Prueba con otra forma de moverte o elige otra ciudad o zona.')],
    viaje: [t('No pude abrir este viaje'), t('Es posible que ya no tengas acceso.')],
    limite: [t('Muchos intentos seguidos'), t('Prueba de nuevo en unos minutos.')],
    tiempo: [t('No pude armar el recorrido'), t('Tardó demasiado. Prueba otra vez en un momento.')],
    red: [t('Sin conexión'), t('Conéctate a internet para pedir ideas.')],
    invalida: [t('No pude armar el recorrido'), t('Prueba con una ciudad o zona más conocida, o intenta otra vez.')],
    generico: [t('No pude armar el recorrido'), t('Algo falló de nuestro lado. Prueba otra vez en un momento.')],
  }[tipo];
  return <div tabIndex={-1} role="alert" className={'visita-error ' + (mapa || tipo === 'sinLugares' ? 'state-warn' : 'state-error')}>
    <strong>{titulo}</strong><p>{detalle} {fallo.tipo === 'cupo' && horaCupo(fallo.renueva, idioma, t)}</p>
    {mapa ? <a href={buscar(ciudad)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">{t('Buscar en Google Maps')}</a>
      : tipo === 'viaje' ? <button className="btn btn-ghost" onClick={volver}>{t('Volver')}</button>
      : tipo !== 'limite' && tipo !== 'sinLugares' && <button className="btn btn-ghost" onClick={repetir}>{t('Reintentar')}</button>}
    {(tipo === 'invalida' || tipo === 'sinLugares') && <button className="btn btn-ghost" onClick={cambiar}>{t('Cambiar búsqueda')}</button>}
  </div>;
}
