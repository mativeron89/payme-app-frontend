import { type ComponentProps, useState } from 'react';
import { Icon } from '../../src/components/Icon';
import { type FormatoDeSegmentos, Segmentos } from '../../src/piezas/Segmentos';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Segmentos',
  parameters: {
    descripcion: 'Segmentos (Segmented control). Una barra para quedarse con una sola de pocas opciones; al tocar otra, cambia lo que se ve debajo.',
  },
  argTypes: {
    formato: { control: 'inline-radio', options: ['barra', 'chica', 'turquesa', 'burbujas'] },
    apagado: { control: 'boolean' },
  },
};

const ORIGENES: Record<FormatoDeSegmentos, string> = {
  barra: 'Inventario 8.3, la barra de «Qué comes» en Estadísticas (D449): caja blanca con borde y esquina de 14, segmentos de 44 px y el que está en uso en azul marino con letra blanca. La app no le fija la letra y queda la del teléfono, de 13 px: lleva la de la app, de 14.',
  chica: 'Inventario 8.4, el selector de idioma ES y EN (sin decisión encontrada): 28 px de alto, borde gris muy pálido y el que está en uso en azul marino. El área que se toca llega a 44 px.',
  turquesa: 'Inventario 8.5, las porciones de un plato en la mesa (la más usada: 12 veces; sin decisión encontrada): 28 px de alto, esquina de 8 y el que está en uso en turquesa con letra azul. Lleva la letra de 16 px que tiene en la mesa; en el ticket de un viaje es de 12,5. El área que se toca llega a 44 px.',
  burbujas: 'Inventario 8.2, «Elegir a quién invitar» (sin decisión encontrada): dos tarjetas sueltas con sombra; la que está en uso, con borde turquesa de 2 px y letra oscura.',
};
const NOMBRES: Record<FormatoDeSegmentos, string> = { barra: 'Barra', chica: 'Chica', turquesa: 'Turquesa', burbujas: 'Burbujas' };
const RADIOS = 'Derivado: en la app cada barra se anuncia distinto (pestañas en Estadísticas e Invitar, botones apretados en el idioma, radios en las porciones). En la pieza todas son radios: las flechas del teclado pasan de un segmento a otro.';
const APAGADO = 'Derivado con el 60 % de opacidad de los controles apagados de la app; la app no tiene una barra apagada.';
const FOCO_BARRA = 'El anillo turquesa de 3 px de las pestañas de Estadísticas (inventario 8.3).';
const FOCO = 'El anillo azul de 2 px de los controles de la app.';
const EN_TELEFONO = 'En la app ocupa todo el ancho de la pantalla, con 16 px a cada lado: se muestra con el ancho de un teléfono.';
const LARGO = 'Derivado: si un texto no entra en su segmento, se corta con puntos suspensivos y la barra no desborda.';

const VISTAS = [{ valor: 'platos', etiqueta: 'Platos' }, { valor: 'ingredientes', etiqueta: 'Ingredientes' }, { valor: 'momentos', etiqueta: 'Momentos' }];
const IDIOMAS = [{ valor: 'es', etiqueta: 'ES' }, { valor: 'en', etiqueta: 'EN' }];
const PORCIONES = [{ valor: '1', etiqueta: 'Entero' }, { valor: '2', etiqueta: '1/2' }, { valor: '3', etiqueta: '1/3' }, { valor: '4', etiqueta: '1/4' }];
const INVITAR = [
  { valor: 'amigos', etiqueta: 'Amigos', icono: <Icon name="users" size={20} /> },
  { valor: 'grupos', etiqueta: 'Grupos', icono: <Icon name="users-group" size={20} /> },
];
const DATOS = {
  barra: { leyenda: 'Qué comes', segmentos: VISTAS, inicial: 'platos' },
  chica: { leyenda: 'Idioma', segmentos: IDIOMAS, inicial: 'es' },
  turquesa: { leyenda: 'Porción de Tacos al pastor', segmentos: PORCIONES, inicial: '2' },
  burbujas: { leyenda: 'A quién invitar', segmentos: INVITAR, inicial: 'amigos' },
} as const;
const lleno = { flex: '1 1 100%', minWidth: 0 } as const;

// La barra recuerda el segmento en uso para poder probarla.
type DeLaBarra = Omit<ComponentProps<typeof Segmentos>, 'valor' | 'alCambiar'> & { inicial: string };
const Barra = ({ inicial, ...resto }: DeLaBarra) => {
  const [valor, setValor] = useState(inicial);
  return <Segmentos {...resto} valor={valor} alCambiar={setValor} />;
};
const barraDe = (formato: FormatoDeSegmentos, nombre: string, apagado = false) => (
  <Barra nombre={nombre} formato={formato} apagado={apagado} {...DATOS[formato]} />
);

type Args = { formato: FormatoDeSegmentos; apagado: boolean };
const Probador = ({ formato, apagado }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={NOMBRES[formato]} estado="propuesto" origen={apagado ? APAGADO : ORIGENES[formato]} telefono={formato === 'barra' ? 375 : undefined} relleno={16}>
      <div style={formato === 'chica' ? undefined : lleno}>{barraDe(formato, 'probador-' + formato, apagado)}</div>
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Las cuatro barras de segmentos que la app tiene hoy (inventario 8.2 a 8.5), como formatos de una misma pieza. Sólo la de Estadísticas tiene decisión (D449).',
    nota: RADIOS,
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Barra" estado="propuesto" origen={ORIGENES.barra + ' ' + EN_TELEFONO} telefono={375} relleno={16}>
        {barraDe('barra', 'todas-barra')}
      </Variante>
      <Variante nombre="Chica" estado="propuesto" origen={ORIGENES.chica}>
        {barraDe('chica', 'todas-chica')}
      </Variante>
      <Variante nombre="Turquesa" estado="propuesto" origen={ORIGENES.turquesa}>
        <div style={lleno}>{barraDe('turquesa', 'todas-turquesa')}</div>
      </Variante>
      <Variante nombre="Burbujas" estado="propuesto" origen={ORIGENES.burbujas}>
        <div style={lleno}>{barraDe('burbujas', 'todas-burbujas')}</div>
      </Variante>
      <Variante nombre="Barra apagada" estado="propuesto" origen={APAGADO} telefono={375} relleno={16}>
        {barraDe('barra', 'todas-apagada', true)}
      </Variante>
      <Variante nombre="Barra con dos segmentos" estado="propuesto" origen={ORIGENES.barra}>
        <div style={lleno}><Barra nombre="todas-dos" leyenda="Qué comes" segmentos={VISTAS.slice(0, 2)} inicial="ingredientes" /></div>
      </Variante>
    </Variantes>
  ),
};

export const UnFormato = {
  name: 'Un formato',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: 'Los cuatro formatos, para probar con los controles. ' + RADIOS },
  args: { formato: 'barra', apagado: false },
  render: Probador,
};

export const Estados = {
  name: 'Estados',
  parameters: { estado: 'propuesto', origen: 'Cada estado sale de cómo se comportan hoy las barras de la app. Con el teclado, las flechas pasan de un segmento a otro.' },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="El segmento con el foco del teclado, en la barra" estado="propuesto" origen={FOCO_BARRA}>
        <Forzado estado="foco">
          <div style={lleno}><Barra nombre="estados-foco-barra" leyenda="Qué comes" segmentos={VISTAS.slice(0, 1)} inicial="platos" /></div>
        </Forzado>
      </Variante>
      <Variante nombre="El segmento con el foco del teclado, en la turquesa" estado="propuesto" origen={FOCO}>
        <Forzado estado="foco">
          <div style={lleno}><Barra nombre="estados-foco-turquesa" formato="turquesa" leyenda="Porción" segmentos={PORCIONES.slice(1, 2)} inicial="2" /></div>
        </Forzado>
      </Variante>
      <Variante nombre="Un solo segmento apagado" estado="propuesto" origen={APAGADO} telefono={375} relleno={16}>
        <Barra nombre="estados-uno" leyenda="Qué comes" segmentos={[VISTAS[0]!, VISTAS[1]!, { ...VISTAS[2]!, apagado: true }]} inicial="platos" />
      </Variante>
      <Variante nombre="Toda la barra apagada" estado="propuesto" origen={APAGADO}>
        <div style={lleno}>{barraDe('turquesa', 'estados-apagada', true)}</div>
      </Variante>
      <Variante nombre="Con textos largos en un teléfono angosto" estado="propuesto" origen={LARGO} ancho={260}>
        <div style={lleno}>
          <Barra
            nombre="estados-largo"
            leyenda="Qué comes"
            segmentos={[{ valor: 'a', etiqueta: 'Platos más pedidos' }, { valor: 'b', etiqueta: 'Ingredientes' }, { valor: 'c', etiqueta: 'Momentos del día' }]}
            inicial="a"
          />
        </div>
      </Variante>
    </Variantes>
  ),
};
