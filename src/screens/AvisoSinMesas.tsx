import { EstadoVacio } from '../components/EstadoVacio';
import type { AppBottomBarProps } from '../components/AppBottomBar';
import { useIdioma } from '../i18n/idioma';

/**
 * D1279 · queda sólo el título. El botón conserva la acción y su nombre accesible.
 * D277 · Mati: «No esta centrado el mensaje de “no tienes mesas..”», y eligió «En el medio del espacio vacío». Va al
 * final del contenido de Inicio, en el flujo, y toma el resto del alto: el texto queda centrado entre lo último de
 * arriba y el círculo de Nueva. Con mucho contenido, va debajo, con el aire mínimo (`.aviso-sin-mesas`).
 */
export function AvisoSinMesas({ accion }: { accion: NonNullable<AppBottomBarProps['center']> }) {
  const { t } = useIdioma();
  return (
    <EstadoVacio inicio titulo={t('No tienes mesas abiertas')}
      onClick={accion.onClick}
      disabled={accion.disabled || accion.busy}
      aria-busy={accion.busy || undefined}
      aria-label={accion.ariaLabel ? `${t('No tienes mesas abiertas')}. ${accion.ariaLabel}` : t('No tienes mesas abiertas. Escanear un ticket')}
    />
  );
}
