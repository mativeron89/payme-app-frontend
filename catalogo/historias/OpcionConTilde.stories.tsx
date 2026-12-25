import { useState } from 'react';
import { GrupoDeOpciones, OpcionConTilde } from '../../src/piezas/OpcionConTilde';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Opción con tilde',
  parameters: {
    descripcion: 'Opción con tilde (Toggle chip). Un botón que queda marcado al tocarlo; se pueden marcar varios a la vez y cada marcado muestra una tilde.',
  },
  argTypes: {
    children: { name: 'texto', control: 'text' },
    marcada: { control: 'boolean' },
    apagada: { control: 'boolean' },
  },
};

const BASE = 'Inventario 11.9, los botones con tilde de «Qué visitar» (28 veces; sin decisión encontrada): 48 px de alto, esquina de 16, borde gris de 1 px y letra de 14 seminegrita.';
const MARCADA = 'Inventario 11.9: marcada, fondo celeste, borde turquesa doble y una tilde de 16 px antes del texto.';
const GRUPO = 'Inventario 11.9: en «Qué visitar» van en una grilla de tres columnas (el momento del día) o de dos (los temas), con 8 px entre una y otra.';
const APAGADA = 'Derivada con el 60 % de opacidad de los controles apagados de la app; la app no tiene este formato.';
const FOCO = 'El anillo azul de 2 px de los controles de la app.';
const LARGO = 'Derivado: el texto que no entra pasa al renglón siguiente y el botón crece; no se corta.';
const OTRO = 'La app tiene otros botones que quedan marcados: los de la propina, que se marcan en naranja (inventario 11.10; D845 dejó el naranja sólo para la acción principal).';

const MOMENTOS = ['Mañana', 'Tarde', 'Todo el día'];
const TEMAS = ['Gastronomía', 'Museos', 'Naturaleza', 'Playa', 'Historia', 'Compras'];
const lleno = { flex: '1 1 100%', minWidth: 0 } as const;
const nada = () => undefined;

// Cada opción recuerda si está marcada para poder probarla.
const Opcion = ({ texto, inicial = false, apagada = false }: { texto: string; inicial?: boolean; apagada?: boolean }) => {
  const [marcada, setMarcada] = useState(inicial);
  return <OpcionConTilde elegida={marcada} alCambiar={setMarcada} apagada={apagada}>{texto}</OpcionConTilde>;
};

type Args = { children: string; marcada: boolean; apagada: boolean };
const Probador = ({ children, marcada, apagada }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={marcada ? 'Marcada' : 'Sin marcar'} estado="propuesto" origen={apagada ? APAGADA : marcada ? MARCADA : BASE}>
      <div style={{ width: 150 }}>
        <OpcionConTilde elegida={marcada} alCambiar={nada} apagada={apagada}>{children}</OpcionConTilde>
      </div>
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: { estado: 'propuesto', origen: BASE + ' ' + OTRO },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Sin marcar" estado="propuesto" origen={BASE}>
        <div style={{ width: 150 }}><Opcion texto="Museos" /></div>
      </Variante>
      <Variante nombre="Marcada" estado="propuesto" origen={MARCADA}>
        <div style={{ width: 150 }}><Opcion texto="Museos" inicial /></div>
      </Variante>
      <Variante nombre="Grupo de tres columnas" estado="propuesto" origen={GRUPO}>
        <div style={lleno}>
          <GrupoDeOpciones nombre="Momento del día">
            {MOMENTOS.map((momento, i) => <Opcion key={momento} texto={momento} inicial={i === 0} />)}
          </GrupoDeOpciones>
        </div>
      </Variante>
      <Variante nombre="Grupo de dos columnas" estado="propuesto" origen={GRUPO}>
        <div style={lleno}>
          <GrupoDeOpciones nombre="Qué les gusta" columnas={2}>
            {TEMAS.map((tema, i) => <Opcion key={tema} texto={tema} inicial={i === 0 || i === 3} />)}
          </GrupoDeOpciones>
        </div>
      </Variante>
      <Variante nombre="Apagada" estado="propuesto" origen={APAGADA}>
        <div style={{ width: 150 }}><Opcion texto="Museos" apagada /></div>
        <div style={{ width: 150 }}><Opcion texto="Playa" inicial apagada /></div>
      </Variante>
    </Variantes>
  ),
};

export const UnaOpcion = {
  name: 'Una opción',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: BASE },
  args: { children: 'Museos', marcada: false, apagada: false },
  render: Probador,
};

export const EnGrupo = {
  name: 'En grupo',
  parameters: { estado: 'propuesto', origen: GRUPO },
  render: () => (
    <Variantes columna={340}>
      <Variante nombre="Tres columnas" estado="propuesto" origen={GRUPO} nota="Toca una opción para marcarla o desmarcarla.">
        <div style={lleno}>
          <GrupoDeOpciones nombre="Momento del día">
            {MOMENTOS.map((momento, i) => <Opcion key={momento} texto={momento} inicial={i === 1} />)}
          </GrupoDeOpciones>
        </div>
      </Variante>
      <Variante nombre="Dos columnas" estado="propuesto" origen={GRUPO}>
        <div style={lleno}>
          <GrupoDeOpciones nombre="Qué les gusta" columnas={2}>
            {TEMAS.map((tema, i) => <Opcion key={tema} texto={tema} inicial={i === 1} />)}
          </GrupoDeOpciones>
        </div>
      </Variante>
    </Variantes>
  ),
};

export const Estados = {
  name: 'Estados',
  parameters: { estado: 'propuesto', origen: 'Cada estado sale de cómo se comportan hoy los controles de la app.' },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Con el foco del teclado" estado="propuesto" origen={FOCO}>
        <Forzado estado="foco">
          <div style={{ width: 150 }}><Opcion texto="Museos" /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Marcada con el foco del teclado" estado="propuesto" origen={FOCO}>
        <Forzado estado="foco">
          <div style={{ width: 150 }}><Opcion texto="Museos" inicial /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Apagada" estado="propuesto" origen={APAGADA}>
        <div style={{ width: 150 }}><Opcion texto="Museos" apagada /></div>
      </Variante>
      <Variante nombre="Con texto largo en un teléfono angosto" estado="propuesto" origen={LARGO} ancho={260}>
        <div style={lleno}>
          <GrupoDeOpciones nombre="Cómo se mueven">
            <Opcion texto="A pie" />
            <Opcion texto="Transporte público" inicial />
            <Opcion texto="Auto" />
          </GrupoDeOpciones>
        </div>
      </Variante>
    </Variantes>
  ),
};
