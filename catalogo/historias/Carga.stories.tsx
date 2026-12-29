import { Carga, EsqueletoDeFila, EsqueletoDeTarjeta } from '../../src/piezas/Carga';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Carga',
  parameters: {
    descripcion: 'Carga (Spinner). El círculo que gira mientras algo tarda; y el esqueleto (Skeleton), la silueta gris de lo que está por aparecer.',
  },
  argTypes: {
    nombre: { name: 'qué está cargando', control: 'text' },
    tamano: { name: 'tamaño', control: 'inline-radio', options: ['grande', 'chico'] },
    conTexto: { name: 'con el texto a la vista', control: 'boolean' },
  },
};

const GIRO = 'El círculo que gira de la lectura del ticket: 64 px con borde de 5, turquesa arriba y gris el resto, una vuelta cada 0,9 segundos. El inventario no lo cuenta: su familia 14 reúne las líneas y los renglones de carga.';
const GIRO_CHICO = 'El mismo círculo a 44 px con borde de 3, como en la espera de la lectura del ticket.';
const CON_TEXTO = 'Con el renglón gris de 13 px de «Armando tu recorrido…» (inventario 14.9).';
const VISIBLE = 'Hoy esas líneas casi no se distinguen del fondo y D1100 pide que se vean: aquí toman el gris y el pulso del esqueleto del ticket.';
const FILA = 'Inventario 14.8, las líneas de Inicio y Mesas mientras llegan las mesas, dentro de su fila blanca. ' + VISIBLE;
const FILA_CON_CIRCULO = 'Inventario 14.9, el esqueleto de «Qué visitar»: un círculo de 38 px y sus líneas. ' + VISIBLE;
const TARJETA = 'Inventario 14.8, la tarjeta de una mesa mientras carga: una línea alta para el título y renglones debajo. ' + VISIBLE;
const QUIETO = 'Si la persona pidió menos movimiento en su teléfono, nada gira ni late; el texto dice igual qué está cargando.';

const lleno = { flex: '1 1 100%', minWidth: 0 } as const;

type Args = { nombre: string; tamano: 'grande' | 'chico'; conTexto: boolean };
const Probador = ({ nombre, tamano, conTexto }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante
      nombre={'Indicador ' + tamano + (conTexto ? ', con texto' : '')}
      estado="propuesto"
      origen={conTexto ? CON_TEXTO : tamano === 'chico' ? GIRO_CHICO : GIRO}
      nota="Aunque el texto no se vea, el lector de pantalla dice qué está cargando."
      fondo="var(--surface)"
    >
      <Carga nombre={nombre} tamano={tamano} conTexto={conTexto} />
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'El indicador sale del círculo que gira de la lectura del ticket; los esqueletos, de las líneas de carga de Inicio, Mesas y «Qué visitar» (inventario 14.8 y 14.9). La pantalla de arranque (14.11) no es una pieza: está escrita en la página de entrada de la app.',
  },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Indicador" estado="propuesto" origen={GIRO} fondo="var(--surface)">
        <Carga nombre="Leyendo el ticket" />
      </Variante>
      <Variante nombre="Indicador chico" estado="propuesto" origen={GIRO_CHICO} fondo="var(--surface)">
        <Carga nombre="Enviando" tamano="chico" />
      </Variante>
      <Variante nombre="Indicador con texto" estado="propuesto" origen={CON_TEXTO} fondo="var(--surface)">
        <Carga nombre="Armando tu recorrido…" tamano="chico" conTexto />
      </Variante>
      <Variante nombre="Esqueleto de fila" estado="propuesto" origen={FILA}>
        <div style={lleno}><EsqueletoDeFila nombre="Cargando tus mesas" /></div>
      </Variante>
      <Variante nombre="Esqueleto de fila, con círculo" estado="propuesto" origen={FILA_CON_CIRCULO}>
        <div style={lleno}><EsqueletoDeFila nombre="Cargando tus amigos" conCirculo /></div>
      </Variante>
      <Variante nombre="Esqueleto de tarjeta" estado="propuesto" origen={TARJETA}>
        <div style={lleno}><EsqueletoDeTarjeta nombre="Cargando tu mesa" /></div>
      </Variante>
    </Variantes>
  ),
};

export const Indicador = {
  name: 'Indicador',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: GIRO + ' ' + QUIETO },
  args: { nombre: 'Leyendo el ticket', tamano: 'grande', conTexto: false },
  render: Probador,
};

export const EsqueletoDeUnaFila = {
  name: 'Esqueleto de fila',
  parameters: { estado: 'propuesto', origen: FILA },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Una fila" estado="propuesto" origen={FILA}>
        <div style={lleno}><EsqueletoDeFila nombre="Cargando tus mesas" /></div>
      </Variante>
      <Variante nombre="Una lista de personas" estado="propuesto" origen={FILA_CON_CIRCULO}>
        <div style={lleno}><EsqueletoDeFila nombre="Cargando tus amigos" conCirculo /></div>
        <div style={lleno}><EsqueletoDeFila nombre="Cargando tus amigos" conCirculo /></div>
        <div style={lleno}><EsqueletoDeFila nombre="Cargando tus amigos" conCirculo /></div>
      </Variante>
    </Variantes>
  ),
};

export const EsqueletoDeUnaTarjeta = {
  name: 'Esqueleto de tarjeta',
  parameters: { estado: 'propuesto', origen: TARJETA + ' ' + QUIETO },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Una tarjeta" estado="propuesto" origen={TARJETA}>
        <div style={lleno}><EsqueletoDeTarjeta nombre="Cargando tu mesa" /></div>
      </Variante>
      <Variante nombre="En un teléfono angosto" estado="propuesto" origen={TARJETA} ancho={260}>
        <div style={lleno}><EsqueletoDeTarjeta nombre="Cargando el viaje" /></div>
      </Variante>
    </Variantes>
  ),
};
