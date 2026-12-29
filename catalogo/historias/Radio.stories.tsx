import { type ComponentProps, useState } from 'react';
import { Icon } from '../../src/components/Icon';
import { Radio } from '../../src/piezas/Radio';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Radio',
  parameters: {
    descripcion: 'Radio (Radio button). Para elegir una sola opción entre varias que se ven a la vez.',
  },
  argTypes: {
    leyenda: { name: 'pregunta', control: 'text' },
    enTarjeta: { name: 'en tarjeta', control: 'boolean' },
    apagado: { control: 'boolean' },
  },
};

const PUNTO = 'Inventario 11.5, el punto turquesa de «¿Cómo dividen?»: círculo de 22 px con borde de 2 px y, al elegirlo, un punto de 11 px turquesa oscuro.';
const OTRO = 'La app tiene además el punto azul del navegador en «¿Dónde?» de Qué visitar (inventario 11.6, sin decisión).';
const TARJETA = 'Inventario 11.5: así se ve hoy «¿Cómo dividen?», cada opción en una tarjeta con borde de 2 px y esquina de 22; la elegida, con borde turquesa.';
const SUELTO = 'Derivado del punto turquesa (inventario 11.5) sin la tarjeta, con el texto de 16 px de las opciones de «¿Dónde?» (11.6).';
const APAGADO = 'Derivado con el 60 % de opacidad de los controles apagados de la app; la app no tiene un radio apagado.';
const CON_ERROR = 'Derivado del punto turquesa con el marrón que usan los campos de Entrar cuando algo falta (inventario 10.1 y 13.6): el borde de cada punto y el mensaje, una sola vez, debajo del grupo. La app no tiene un radio con error.';
const FOCO = 'El anillo azul de 2 px de los controles de la app, alrededor del punto de la opción que tiene el foco.';

const lleno = { flex: '1 1 100%', minWidth: 0 } as const;
const DONDE = [
  { valor: 'aqui', etiqueta: 'Mi ubicación actual' },
  { valor: 'otra', etiqueta: 'Otra ciudad o zona' },
];
const DIVISION = [
  { valor: 'consumo', etiqueta: 'Cada uno lo suyo', descripcion: 'Cada uno marca lo que consumió.', icono: <Icon name="users" size={22} /> },
  { valor: 'igual', etiqueta: 'En partes iguales', descripcion: 'Cada uno selecciona sus ítems, pero la cuenta se divide en partes iguales.', icono: '÷' },
];

// El grupo recuerda la opción elegida para poder probarlo.
type DelGrupo = Omit<ComponentProps<typeof Radio>, 'valor' | 'alCambiar'> & { inicial: string | null };
const Grupo = ({ inicial, ...resto }: DelGrupo) => {
  const [valor, setValor] = useState(inicial);
  return <Radio {...resto} valor={valor} alCambiar={setValor} />;
};

type Args = { leyenda: string; enTarjeta: boolean; apagado: boolean };
const Probador = ({ leyenda, enTarjeta, apagado }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={enTarjeta ? 'En tarjeta' : 'Grupo'} estado="propuesto" origen={apagado ? APAGADO : enTarjeta ? TARJETA : SUELTO}>
      <div style={lleno}>
        <Grupo nombre="probador" leyenda={leyenda} opciones={enTarjeta ? DIVISION : DONDE} inicial={enTarjeta ? 'consumo' : 'aqui'} enTarjeta={enTarjeta} apagado={apagado} />
      </div>
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Todas salen del punto turquesa de «¿Cómo dividen?» (inventario 11.5), que la app muestra en tarjeta. ' + OTRO,
  },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Grupo con una opción elegida" estado="propuesto" origen={SUELTO}>
        <div style={lleno}><Grupo nombre="todas-donde" leyenda="¿Dónde?" opciones={DONDE} inicial="aqui" /></div>
      </Variante>
      <Variante nombre="En tarjeta" estado="propuesto" origen={TARJETA}>
        <div style={lleno}><Grupo nombre="todas-division" leyenda="¿Cómo dividen?" opciones={DIVISION} inicial="consumo" enTarjeta /></div>
      </Variante>
      <Variante nombre="Apagado" estado="propuesto" origen={APAGADO}>
        <div style={lleno}><Grupo nombre="todas-apagado" leyenda="¿Dónde?" opciones={DONDE} inicial="aqui" apagado /></div>
      </Variante>
      <Variante nombre="En tarjeta, con una opción apagada" estado="propuesto" origen={APAGADO}>
        <div style={lleno}>
          <Grupo nombre="todas-una" leyenda="¿Cómo dividen?" opciones={[DIVISION[0]!, { ...DIVISION[1]!, apagada: true }]} inicial="consumo" enTarjeta />
        </div>
      </Variante>
      <Variante nombre="Con error" estado="propuesto" origen={CON_ERROR}>
        <div style={lleno}><Grupo nombre="todas-error" leyenda="¿Dónde?" opciones={DONDE} inicial={null} error="Elige una opción para seguir." /></div>
      </Variante>
      <Variante nombre="En tarjeta, con error" estado="propuesto" origen={CON_ERROR}>
        <div style={lleno}><Grupo nombre="todas-error-tarjeta" leyenda="¿Cómo dividen?" opciones={DIVISION} inicial={null} enTarjeta error="Elige cómo dividen para seguir." /></div>
      </Variante>
    </Variantes>
  ),
};

export const GrupoConUnaElegida = {
  name: 'Grupo',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: SUELTO + ' ' + OTRO },
  args: { leyenda: '¿Dónde?', enTarjeta: false, apagado: false },
  render: Probador,
};

export const EnTarjeta = {
  name: 'En tarjeta',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: TARJETA },
  args: { leyenda: '¿Cómo dividen?', enTarjeta: true, apagado: false },
  render: Probador,
};

export const Apagado = {
  name: 'Apagado',
  parameters: { estado: 'propuesto', origen: APAGADO },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Todo el grupo apagado" estado="propuesto" origen={APAGADO}>
        <div style={lleno}><Grupo nombre="apagado-grupo" leyenda="¿Dónde?" opciones={DONDE} inicial="aqui" apagado /></div>
      </Variante>
      <Variante nombre="Una sola opción apagada" estado="propuesto" origen={APAGADO}>
        <div style={lleno}>
          <Grupo nombre="apagado-una" leyenda="¿Dónde?" opciones={[DONDE[0]!, { ...DONDE[1]!, apagada: true }]} inicial="aqui" />
        </div>
      </Variante>
      <Variante nombre="En tarjeta, apagado" estado="propuesto" origen={APAGADO}>
        <div style={lleno}><Grupo nombre="apagado-tarjeta" leyenda="¿Cómo dividen?" opciones={DIVISION} inicial="consumo" enTarjeta apagado /></div>
      </Variante>
    </Variantes>
  ),
};

export const Estados = {
  name: 'Estados',
  parameters: { estado: 'propuesto', origen: 'Cada estado sale de cómo se comportan hoy los controles de la app. Con el teclado, las flechas pasan de una opción a otra.' },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Sin elegir" estado="propuesto" origen={PUNTO}>
        <div style={lleno}><Grupo nombre="estados-sin" leyenda="¿Dónde?" opciones={DONDE} inicial={null} /></div>
      </Variante>
      <Variante nombre="Con una elegida" estado="propuesto" origen={PUNTO}>
        <div style={lleno}><Grupo nombre="estados-con" leyenda="¿Dónde?" opciones={DONDE} inicial="otra" /></div>
      </Variante>
      <Variante nombre="Con el foco del teclado" estado="propuesto" origen={FOCO}>
        <Forzado estado="foco">
          <div style={lleno}><Grupo nombre="estados-foco" leyenda="¿Dónde?" opciones={[DONDE[0]!]} inicial="aqui" /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Apagado" estado="propuesto" origen={APAGADO}>
        <div style={lleno}><Grupo nombre="estados-apagado" leyenda="¿Dónde?" opciones={DONDE} inicial="aqui" apagado /></div>
      </Variante>
    </Variantes>
  ),
};

export const ConError = {
  name: 'Con error',
  parameters: { estado: 'propuesto', origen: CON_ERROR },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Sin elegir" estado="propuesto" origen={CON_ERROR} nota="El mensaje dice qué falta y se lee junto con la pregunta.">
        <div style={lleno}><Grupo nombre="error-sin" leyenda="¿Dónde?" opciones={DONDE} inicial={null} error="Elige una opción para seguir." /></div>
      </Variante>
      <Variante nombre="En tarjeta" estado="propuesto" origen={CON_ERROR}>
        <div style={lleno}><Grupo nombre="error-tarjeta" leyenda="¿Cómo dividen?" opciones={DIVISION} inicial={null} enTarjeta error="Elige cómo dividen para seguir." /></div>
      </Variante>
    </Variantes>
  ),
};
