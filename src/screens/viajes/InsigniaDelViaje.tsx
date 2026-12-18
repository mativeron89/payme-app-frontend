import { useEffect, useRef, useState } from 'react';
import { VisorDeFoto } from '../../components/VisorDeFoto';
import { useIdioma } from '../../i18n/idioma';
import { api } from '../../api';
import { claveFotoDeViaje, fotosEnMemoria } from '../../api/fotosEnMemoria';
import { FotosDeViajes } from '../../api/fotosDeViajes';
import { COLORES_VIAJE, type ColorViaje } from '../../api/viajes';
import { useAuth } from '../../auth/AuthContext';
import './viajes.css';

/**
 * D255-6 · la inicial del viaje, en su círculo. D255 tramo 2 · sobre el color
 * del viaje (la paleta del dueño, texto blanco ≥ 4.5:1) y, si tiene, su foto.
 * Sin color, el teal de la app.
 */
export function inicialDelViaje(nombre: string): string {
  const primera = Array.from(nombre.trim())[0];
  return primera ? primera.toLocaleUpperCase('es-MX') : '·';
}

export function InsigniaDelViaje({ nombre, color = null, foto = null, grande = false, burbuja = false, marca = false }: {
  nombre: string;
  color?: ColorViaje | null;
  foto?: string | null;
  grande?: boolean;
  /**
   * D275 · la de la burbuja del viaje en Inicio: 64×64, cuadrada redondeada (radio 18). Claude Design: «el círculo queda
   * para personas; así el viaje no se confunde con un amigo».
   */
  burbuja?: boolean;
  /** D293 · la marca del viaje en un renglón de Mesas, junto a su nombre: 18×18, cuadrada redondeada como la burbuja. */
  marca?: boolean;
}) {
  const tamano = burbuja ? ' vj-insignia--burbuja' : marca ? ' vj-insignia--marca' : grande ? ' vj-insignia--grande' : '';
  const clase = `vj-insignia${tamano}${color ? ' vj-insignia--color' : ''}`;
  return (
    <span className={clase} style={color ? { background: COLORES_VIAJE[color] } : undefined} aria-hidden="true">
      {foto ? <img className="vj-insignia-foto" src={foto} alt="" /> : inicialDelViaje(nombre)}
    </span>
  );
}

/**
 * D285 · el cuadro de la tarjeta de título de un viaje (el abierto, el que espera pagos y el cerrado): la foto del viaje
 * o, sin foto, la inicial blanca sobre el color del viaje. La tarjeta queda blanca aunque el viaje tenga color: el color
 * va sólo acá. Sin color, el turquesa de la paleta (el del prototipo de Claude Design).
 */
interface Portada {
  nombre: string;
  color?: ColorViaje | null;
  foto?: string | null;
}

export function CuadroDelViaje({ nombre, color = null, foto = null, onAbrir }: Portada & {
  onAbrir?: (boton: HTMLButtonElement) => void;
}) {
  const { t } = useIdioma();
  const cuadro = (
    <span className="title-card-cuadro vj-cuadro" style={{ background: COLORES_VIAJE[color ?? 'turquesa'] }} aria-hidden="true">
      {foto ? <img className="vj-insignia-foto" src={foto} alt="" /> : inicialDelViaje(nombre)}
    </span>
  );
  if (!foto || !onAbrir) return cuadro;
  return (
    <button type="button" className="vj-abrir-foto" aria-label={t('Ver la foto del viaje')}
      onClick={e => onAbrir(e.currentTarget)}>{cuadro}</button>
  );
}

/** Sólo los títulos abren la foto. En las listas, tocar la insignia sigue abriendo el viaje. */
export function PortadaDelViaje(props: Portada) {
  const boton = useRef<HTMLButtonElement | null>(null);
  const [abierta, abrir] = useState(false);
  return (
    <>
      <CuadroDelViaje {...props} onAbrir={origen => { boton.current = origen; abrir(true); }} />
      {abierta && props.foto && <VisorDeFoto nombre={props.nombre} foto={props.foto}
        returnFocusRef={boton} onCerrar={() => abrir(false)} />}
    </>
  );
}

/**
 * D255 · las fotos de los viajes que se muestran (la lista de Inicio, la
 * pantalla del viaje, Configuración), con `FotosDeViajes`. Devuelve la URL de la
 * foto de cada viaje (o `null`) y cómo pedir de nuevo la de uno.
 */
export function useFotosDeViajes(
  viajes: ReadonlyArray<{ readonly id: string; readonly has_photo: boolean }> | null,
): { fotoDe: (viajeId: string) => string | null; recargar: (viajeId: string) => void } {
  const { session } = useAuth();
  const sesionRef = useRef(session);
  sesionRef.current = session;
  const fotosRef = useRef<FotosDeViajes | null>(null);
  const [, setVersion] = useState(0);
  // Se crea en el efecto (como `useFotosDeMiembros`): StrictMode monta, desmonta y
  // vuelve a montar, y una instancia ya `dispose` no volvería a avisar.
  useEffect(() => {
    const fotos = new FotosDeViajes(
      () => sesionRef.current,
      async (viajeId, s) => (await api.getFotoDeViaje(viajeId, s)).blob,
      () => setVersion((n) => n + 1),
    );
    fotosRef.current = fotos;
    return () => {
      fotos.dispose();
      if (fotosRef.current === fotos) fotosRef.current = null;
    };
  }, []);
  useEffect(() => {
    if (viajes) fotosRef.current?.cargar(viajes);
  }, [viajes]);
  return {
    // En el primer render todavía no existe fotosRef. Si la imagen ya estaba en memoria,
    // una respuesta con los mismos bytes no dispara otro render (Inicio → Próximos).
    fotoDe: (viajeId) => session ? fotosEnMemoria.ver(session, claveFotoDeViaje(viajeId)) : null,
    recargar: (viajeId) => fotosRef.current?.recargar(viajeId),
  };
}
