import { origenConfigurable, URL_APP_POR_DEFECTO } from './origenConfigurable';

/** El origen de la app del comensal: `VITE_APP_URL` o producción. `vite.config.ts` lo valida al construir. */
export const ORIGEN_APP = origenConfigurable(import.meta.env.VITE_APP_URL, URL_APP_POR_DEFECTO, 'VITE_APP_URL');
