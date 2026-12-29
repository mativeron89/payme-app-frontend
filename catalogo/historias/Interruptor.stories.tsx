import { Interruptor } from '../../src/piezas/Interruptor';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Interruptor',
  parameters: {
    descripcion: 'Interruptor (Switch). Para encender o apagar algo que vale desde ese momento, sin botón de guardar.',
  },
  argTypes: {
    etiqueta: { control: 'text' },
    descripcion: { name: 'descripción', control: 'text' },
    disabled: { name: 'deshabilitado', control: 'boolean' },
    defaultChecked: { name: 'encendido', control: 'boolean' },
  },
};

const BASE = 'Inventario 11.7, el interruptor de «Mostrar en Inicio» del itinerario (D1230 pide que exista, no fija su dibujo; es el último que se hizo): riel de 48 × 28 px con perilla blanca de 22; apagado gris, encendido azul. El área para tocar mide 48 × 44.';
const OTRO = 'La app tiene otro más chico y turquesa en Notificaciones (inventario 11.8, 40 × 22 px, sin decisión): su área para tocar no llega a los 44 px.';
const DESHABILITADO = 'Con el 60 % de opacidad que usa el interruptor de Notificaciones cuando no se puede cambiar (inventario 11.8).';
const DESCRIPCION = 'Derivado: la etiqueta es la de «Mostrar en Inicio» (inventario 11.7) y debajo va un renglón gris de 14 px, la letra de las descripciones de la app; la app no tiene un interruptor con descripción.';
const FOCO = 'El anillo azul de 2 px de los controles de la app, alrededor del riel.';

const lleno = { flex: '1 1 100%', minWidth: 0 } as const;

type Args = { etiqueta: string; descripcion: string; disabled: boolean; defaultChecked: boolean };
const Probador = ({ etiqueta, descripcion, disabled, defaultChecked }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante
      nombre={disabled ? 'Deshabilitado' : descripcion ? 'Con etiqueta y descripción' : defaultChecked ? 'Encendido' : 'Apagado'}
      estado="propuesto"
      origen={disabled ? DESHABILITADO : descripcion ? DESCRIPCION : BASE}
      fondo="var(--surface)"
    >
      <div style={lleno}>
        <Interruptor etiqueta={etiqueta} descripcion={descripcion || undefined} disabled={disabled} defaultChecked={defaultChecked} />
      </div>
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Todas salen del interruptor de «Mostrar en Inicio» (inventario 11.7). ' + OTRO,
  },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Encendido" estado="propuesto" origen={BASE} fondo="var(--surface)">
        <div style={lleno}><Interruptor etiqueta="Mostrar en Inicio" defaultChecked /></div>
      </Variante>
      <Variante nombre="Apagado" estado="propuesto" origen={BASE} fondo="var(--surface)">
        <div style={lleno}><Interruptor etiqueta="Mostrar en Inicio" /></div>
      </Variante>
      <Variante nombre="Deshabilitado" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}>
          <Interruptor etiqueta="Mostrar en Inicio" defaultChecked disabled />
          <Interruptor etiqueta="Mostrar en Inicio" disabled />
        </div>
      </Variante>
      <Variante nombre="Con etiqueta y descripción" estado="propuesto" origen={DESCRIPCION} fondo="var(--surface)">
        <div style={lleno}>
          <Interruptor etiqueta="Te invitan a una mesa" descripcion="Te llega un aviso cuando un amigo te suma a su mesa." defaultChecked />
        </div>
      </Variante>
    </Variantes>
  ),
};

export const Encendido = {
  name: 'Encendido',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: BASE + ' ' + OTRO },
  args: { etiqueta: 'Mostrar en Inicio', descripcion: '', disabled: false, defaultChecked: true },
  render: Probador,
};

export const Apagado = {
  name: 'Apagado',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: BASE },
  args: { etiqueta: 'Mostrar en Inicio', descripcion: '', disabled: false, defaultChecked: false },
  render: Probador,
};

export const Deshabilitado = {
  name: 'Deshabilitado',
  parameters: { estado: 'propuesto', origen: DESHABILITADO },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Deshabilitado, encendido" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Interruptor etiqueta="Mostrar en Inicio" defaultChecked disabled /></div>
      </Variante>
      <Variante nombre="Deshabilitado, apagado" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Interruptor etiqueta="Mostrar en Inicio" disabled /></div>
      </Variante>
    </Variantes>
  ),
};

export const ConDescripcion = {
  name: 'Con etiqueta y descripción',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: DESCRIPCION },
  args: {
    etiqueta: 'Te invitan a una mesa',
    descripcion: 'Te llega un aviso cuando un amigo te suma a su mesa.',
    disabled: false,
    defaultChecked: true,
  },
  render: Probador,
};

export const Estados = {
  name: 'Estados',
  parameters: { estado: 'propuesto', origen: 'Cada estado sale de cómo se comportan hoy los interruptores de la app. Con el teclado se cambia con la barra espaciadora.' },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Apagado" estado="propuesto" origen={BASE} fondo="var(--surface)">
        <div style={lleno}><Interruptor etiqueta="Mostrar en Inicio" /></div>
      </Variante>
      <Variante nombre="Encendido" estado="propuesto" origen={BASE} fondo="var(--surface)">
        <div style={lleno}><Interruptor etiqueta="Mostrar en Inicio" defaultChecked /></div>
      </Variante>
      <Variante nombre="Con el foco del teclado" estado="propuesto" origen={FOCO} fondo="var(--surface)">
        <Forzado estado="foco">
          <div style={lleno}><Interruptor etiqueta="Mostrar en Inicio" defaultChecked /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Deshabilitado" estado="propuesto" origen={DESHABILITADO} fondo="var(--surface)">
        <div style={lleno}><Interruptor etiqueta="Mostrar en Inicio" defaultChecked disabled /></div>
      </Variante>
      <Variante nombre="Texto largo en un teléfono angosto" estado="propuesto" origen="El texto pasa a dos renglones y el interruptor queda a la derecha, sin achicarse." ancho={260} fondo="var(--surface)">
        <div style={lleno}><Interruptor etiqueta="Mostrar el itinerario de hoy en Inicio" /></div>
      </Variante>
    </Variantes>
  ),
};
