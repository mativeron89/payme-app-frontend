import { Icon } from '../../src/components/Icon';
import { PuntoDeNovedad } from '../../src/piezas/PuntoDeNovedad';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Punto de novedad',
  parameters: {
    descripcion: 'Punto de novedad (Notification dot). Un punto que avisa que hay algo nuevo, sin decir cuánto.',
  },
  argTypes: {
    nombre: { name: 'lo que se lee', control: 'text' },
    sobre: { name: 'sobre un ícono', control: 'boolean' },
  },
};

const PUNTO = 'Inventario 12.13, el punto naranja de «Hay notas nuevas» en la fila de Notas de un viaje (D290): 8 px, redondo, del naranja de la marca.';
const LECTURA = 'En la app el punto se lee como una imagen con su texto («Hay notas nuevas»). Sin texto es un adorno y lo de al lado tiene que decirlo.';
const SOBRE = 'Derivado del punto de Notas, colgado de la esquina de un ícono con un aro del color del fondo; la app no tiene este formato (sobre la campana usa el número rojo, inventario 12.10).';
const CUANTO = 'Para decir cuántas cosas nuevas hay está el contador de Etiqueta (inventario 12.10).';
const texto = { fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600, color: 'var(--link)' } as const;
const fila = { display: 'flex', alignItems: 'center', gap: 8 } as const;

type Args = { nombre: string; sobre: boolean };
const Probador = ({ nombre, sobre }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={sobre ? 'Sobre un ícono' : 'Suelto'} estado="propuesto" origen={sobre ? SOBRE : PUNTO} fondo="var(--surface)">
      <PuntoDeNovedad nombre={nombre} sobre={sobre}>
        <Icon name="notas" size={24} />
      </PuntoDeNovedad>
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: { estado: 'propuesto', origen: PUNTO + ' ' + CUANTO },
  render: () => (
    <Variantes columna={230}>
      <Variante nombre="Suelto" estado="propuesto" origen={PUNTO} fondo="var(--surface)">
        <PuntoDeNovedad nombre="Hay notas nuevas" />
      </Variante>
      <Variante nombre="Junto a un texto" estado="propuesto" origen={PUNTO} fondo="var(--surface)">
        <div style={fila}>
          <Icon name="notas" size={20} />
          <span style={texto}>Notas</span>
          <PuntoDeNovedad nombre="Hay notas nuevas" />
        </div>
      </Variante>
      <Variante nombre="Sobre un ícono" estado="propuesto" origen={SOBRE} fondo="var(--surface)">
        <PuntoDeNovedad nombre="Hay notas nuevas" sobre>
          <Icon name="notas" size={24} />
        </PuntoDeNovedad>
      </Variante>
      <Variante nombre="Sobre un fondo de color" estado="propuesto" origen={PUNTO} fondo="var(--teal-l)">
        <div style={fila}>
          <span style={texto}>Notas</span>
          <PuntoDeNovedad nombre="Hay notas nuevas" />
        </div>
      </Variante>
    </Variantes>
  ),
};

export const UnPunto = {
  name: 'Un punto',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: PUNTO + ' ' + LECTURA },
  args: { nombre: 'Hay notas nuevas', sobre: false },
  render: Probador,
};

export const DeAdorno = {
  name: 'De adorno',
  parameters: { estado: 'propuesto', origen: LECTURA },
  render: () => (
    <Variantes columna={260}>
      <Variante nombre="Con su texto para leer" estado="propuesto" origen={LECTURA} fondo="var(--surface)">
        <div style={fila}>
          <span style={texto}>Notas</span>
          <PuntoDeNovedad nombre="Hay notas nuevas" />
        </div>
      </Variante>
      <Variante nombre="De adorno, con el texto al lado" estado="propuesto" origen={LECTURA} fondo="var(--surface)">
        <div style={fila}>
          <PuntoDeNovedad />
          <span style={texto}>Hay notas nuevas</span>
        </div>
      </Variante>
    </Variantes>
  ),
};
