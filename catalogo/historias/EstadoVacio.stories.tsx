import type { ReactNode } from 'react';
import { EstadoVacio } from '../../src/components/EstadoVacio';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Estado vacío',
  parameters: {
    descripcion: 'Estado vacío (Empty state). Lo que se ve cuando todavía no hay nada que mostrar: una frase y la acción para empezar. Es el mismo componente que usa la app, sin copiar. Todo el bloque se toca.',
  },
  argTypes: {
    titulo: { name: 'frase', control: 'text' },
    accion: { name: 'acción', control: 'text' },
    icono: { name: 'ícono', control: 'select', options: ['receipt', 'users', 'briefcase', 'bell', 'chart', 'search', 'warning'] },
  },
};

const nada = () => undefined;

const ENLACE = 'Inventario 14, n.º 2, «Vacío: ícono, frase y enlace»: ícono de 28 px, la frase y la acción subrayada, como en Mesas sin mesas cerradas. Sin decisión encontrada.';
const SUELTO = 'Inventario 14, n.º 1, «Vacío: suelto al centro»: la frase sola, sin ícono ni enlace, como en Inicio sin mesas abiertas (D277 y D839). Al tocarla abre Escanear.';

const SIN_CONEXION = 'Derivada: la app no usa este componente cuando no hay conexión. Hoy lo dice con un texto suelto («Sin conexión», en las ideas del viaje). Aquí va con el formato del estado vacío y la acción para volver a probar. Sin decisión encontrada.';
const SIN_RESULTADOS = 'Derivada: en Amigos, una búsqueda sin coincidencias muestra hoy el renglón «Sin resultados para esa búsqueda.», sin ícono ni acción. Aquí va con el formato del estado vacío y la acción para borrar lo escrito. Sin decisión encontrada.';

const Ancho = ({ children }: { children: ReactNode }) => <div style={{ width: '100%', maxWidth: 366 }}>{children}</div>;

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Los dos formatos del componente de la app (inventario 14, n.º 1 y n.º 2). El componente no tiene un texto aparte debajo de la frase ni un botón: la acción es un enlace.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con ícono, frase y acción" estado="propuesto" origen={ENLACE}>
        <Ancho>
          <EstadoVacio titulo="Todavía no cerraste ninguna mesa." icono="receipt" accion="Escanear" onClick={nada} />
        </Ancho>
      </Variante>
      <Variante nombre="Con otro ícono" estado="propuesto" origen="El mismo formato con el ícono que pide la pantalla (inventario 14, n.º 2).">
        <Ancho>
          <EstadoVacio titulo="Todavía no tienes viajes." icono="briefcase" accion="Crear viaje" onClick={nada} />
        </Ancho>
      </Variante>
      <Variante nombre="Suelto al centro" estado="propuesto" origen={SUELTO}>
        <Ancho>
          <EstadoVacio inicio titulo="No tienes mesas abiertas" onClick={nada} aria-label="No tienes mesas abiertas. Escanear un ticket" />
        </Ancho>
      </Variante>
      <Variante nombre="Sin conexión" estado="propuesto" origen={SIN_CONEXION}>
        <Ancho>
          <EstadoVacio titulo="Sin conexión" icono="warning" accion="Reintentar" onClick={nada} />
        </Ancho>
      </Variante>
      <Variante nombre="Búsqueda sin resultados" estado="propuesto" origen={SIN_RESULTADOS}>
        <Ancho>
          <EstadoVacio titulo="Sin resultados para esa búsqueda." icono="search" accion="Borrar la búsqueda" onClick={nada} />
        </Ancho>
      </Variante>
    </Variantes>
  ),
};

type Controles = { titulo: string; accion: string; icono: 'receipt' | 'users' | 'briefcase' | 'bell' | 'chart' | 'search' | 'warning' };
export const ConIconoFraseYAccion = {
  name: 'Con ícono, frase y acción',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: ENLACE },
  args: { titulo: 'Todavía no cerraste ninguna mesa.', accion: 'Escanear', icono: 'receipt' },
  render: ({ titulo, accion, icono }: Controles) => (
    <Ancho><EstadoVacio titulo={titulo} icono={icono} accion={accion || undefined} onClick={nada} /></Ancho>
  ),
};

export const SueltoAlCentro = {
  name: 'Suelto al centro',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: SUELTO },
  args: { titulo: 'No tienes mesas abiertas' },
  argTypes: { accion: { table: { disable: true } }, icono: { table: { disable: true } } },
  render: ({ titulo }: { titulo: string }) => (
    <Ancho><EstadoVacio inicio titulo={titulo} onClick={nada} aria-label={titulo + '. Escanear un ticket'} /></Ancho>
  ),
};

export const SinConexion = {
  name: 'Sin conexión',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: SIN_CONEXION },
  args: { titulo: 'Sin conexión', accion: 'Reintentar', icono: 'warning' },
  render: ({ titulo, accion, icono }: Controles) => (
    <Ancho><EstadoVacio titulo={titulo} icono={icono} accion={accion || undefined} onClick={nada} /></Ancho>
  ),
};

export const BusquedaSinResultados = {
  name: 'Búsqueda sin resultados',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: SIN_RESULTADOS },
  args: { titulo: 'Sin resultados para esa búsqueda.', accion: 'Borrar la búsqueda', icono: 'search' },
  render: ({ titulo, accion, icono }: Controles) => (
    <Ancho><EstadoVacio titulo={titulo} icono={icono} accion={accion || undefined} onClick={nada} /></Ancho>
  ),
};
