import type { ReactNode } from 'react';
import { Icon } from '../../src/components/Icon';
import { FilaDeTitulo, ICONOS_DE_TARJETA } from '../../src/components/TarjetaDeTitulo';
import { Variante, Variantes } from '../apoyo/Variantes';

type IconoDeTarjeta = keyof typeof ICONOS_DE_TARJETA;

export default {
  title: 'Compuestos/Tarjeta de título',
  parameters: {
    descripcion: 'Tarjeta de título (Title card). El nombre de la pantalla, debajo del encabezado: un cuadro azul de 48 px con su ícono y el nombre en 22 px. Es la misma tarjeta que usa la app, sin copiar.',
  },
  argTypes: {
    nombre: { control: 'text' },
    subtitulo: { name: 'subtítulo', control: 'text' },
    icono: { name: 'ícono', control: 'select', options: Object.keys(ICONOS_DE_TARJETA) },
  },
};

const nada = () => undefined;

const SOLA = 'Inventario 6, n.º 1, «Sólo el nombre»: el formato más usado de la familia (73 veces). D285 fijó el cuadro y la letra, y D1180 pidió dejar sólo el nombre.';
const SUBTITULO = 'Inventario 6, n.º 2, «Con renglón gris» (20 veces): debajo del nombre, un renglón gris de 14 px (D285).';
const ENGRANAJE = 'Inventario 6, n.º 3: el engranaje de la mesa, arriba a la derecha, en 44 por 44 px (D469). En la app esta tarjeta lleva además la barra de avance de la mesa.';

// En la app la tarjeta se monta 42 px sobre la banda azul del encabezado. Suelta
// en el catálogo, ese lugar se le deja arriba.
const Suelta = ({ children }: { children: ReactNode }) => (
  <div style={{ width: '100%', maxWidth: 390, paddingTop: 58, paddingBottom: 16 }}>{children}</div>
);

const DeTitulo = ({ nombre, subtitulo, icono = 'mesa' }: { nombre: string; subtitulo?: string; icono?: IconoDeTarjeta }) => (
  <Suelta>
    <div className="title-card">
      <FilaDeTitulo icono={icono}>
        <h1 className="title-card-title">{nombre}</h1>
        {subtitulo && <div className="title-card-sub">{subtitulo}</div>}
      </FilaDeTitulo>
    </div>
  </Suelta>
);

const ConEngranaje = ({ nombre, subtitulo }: { nombre: string; subtitulo?: string }) => (
  <Suelta>
    <div className="title-card mesa-selection-title">
      <FilaDeTitulo
        icono="tienda"
        derecha={<button type="button" className="title-card-engranaje" aria-label="Configuración de la mesa" onClick={nada}>
          <Icon name="settings" size={22} />
        </button>}
      >
        <h1 className="title-card-title title-card-title--con-engranaje">{nombre}</h1>
        {subtitulo && <div className="title-card-sub">{subtitulo}</div>}
      </FilaDeTitulo>
    </div>
  </Suelta>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Una sola base (inventario 6): tarjeta blanca, cuadro azul de 48 px y nombre en 22 px. Cambia lo que se le agrega: un subtítulo o una acción a la derecha.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Sólo el nombre" estado="propuesto" origen={SOLA} telefono={375}>
        <DeTitulo nombre="Mesas" />
      </Variante>
      <Variante nombre="Con subtítulo" estado="propuesto" origen={SUBTITULO} telefono={375}>
        <DeTitulo nombre="Cerrar mesa" subtitulo="Tacos El Güero" icono="check" />
      </Variante>
      <Variante nombre="Con acción a la derecha" estado="propuesto" origen={ENGRANAJE} telefono={375}>
        <ConEngranaje nombre="Tu mesa" subtitulo="Tacos El Güero" />
      </Variante>
      <Variante nombre="Con un nombre largo" estado="propuesto" origen="El mismo formato cuando el nombre no entra en un renglón: pasa a dos y el cuadro queda centrado a su altura." telefono={375}>
        <DeTitulo nombre="Configuración de la cuenta" icono="engranaje" />
      </Variante>
    </Variantes>
  ),
};

export const SoloElNombre = {
  name: 'Sólo el nombre',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: SOLA },
  args: { nombre: 'Mesas', icono: 'mesa' },
  argTypes: { subtitulo: { table: { disable: true } } },
  render: ({ nombre, icono }: { nombre: string; icono: IconoDeTarjeta }) => <DeTitulo nombre={nombre} icono={icono} />,
};

export const ConSubtitulo = {
  name: 'Con subtítulo',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: SUBTITULO },
  args: { nombre: 'Cerrar mesa', subtitulo: 'Tacos El Güero', icono: 'check' },
  render: ({ nombre, subtitulo, icono }: { nombre: string; subtitulo: string; icono: IconoDeTarjeta }) => (
    <DeTitulo nombre={nombre} subtitulo={subtitulo} icono={icono} />
  ),
};

export const ConAccionALaDerecha = {
  name: 'Con acción a la derecha',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: ENGRANAJE },
  args: { nombre: 'Tu mesa', subtitulo: 'Tacos El Güero' },
  argTypes: { icono: { table: { disable: true } } },
  render: ({ nombre, subtitulo }: { nombre: string; subtitulo: string }) => <ConEngranaje nombre={nombre} subtitulo={subtitulo} />,
};
