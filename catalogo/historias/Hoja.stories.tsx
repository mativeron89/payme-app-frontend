import { useId, useState, type ReactNode } from 'react';
import { Boton } from '../../src/piezas/Boton';
import { Campo } from '../../src/piezas/Campo';
import { Hoja, LaminaDeHoja } from '../../src/piezas/Hoja';
import { Radio } from '../../src/piezas/Radio';
import { Telefono, Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Hoja',
  parameters: {
    descripcion: 'Hoja desde abajo (Bottom sheet). Sube desde el borde de abajo para pedir una decisión o completar un dato sin salir de la pantalla. Es una pieza nueva armada sobre el sistema de hojas de la app: el velo, la manija y el cierre deslizando.',
  },
};

const nada = () => undefined;

const DECISION = 'Inventario 15, n.º 1 y n.º 2: la hoja de decisión de la app (10 usos; D1031 y D867), con su título de 24 px, el texto y dos botones apilados. Los botones son los de la librería.';
const PELIGRO = 'La misma hoja de decisión cuando lo que se confirma no se puede deshacer: el primer botón es el de peligro (inventario 15, n.º 2, como «¿Borrar…?» en el itinerario).';
const FORMULARIO = 'Inventario 15, n.º 3, «Título con cruz»: título, cruz para cerrar, el contenido y un botón (D1052). La cruz se toca en 44 por 44 px, como la de la hoja de la mesa (n.º 7).';
const OPCIONES = 'Derivada de inventario 15, n.º 6, «Casi toda la pantalla» (la hoja de monedas del viaje): título, cruz y una lista para elegir una sola opción. La lista es el Radio de la librería; elegir no cierra la hoja, la cierra «Listo».';
const ALTA = 'La misma hoja cuando la lista no entra: llega hasta el 70 % del alto de la pantalla, como todas las hojas de la app, y lo de adentro se desplaza. El fondo queda quieto. En esta muestra el 70 % se mide sobre la ventana del navegador, no sobre el teléfono dibujado.';
const GESTO = 'Se cierra deslizando hacia abajo desde la manija o el título, con Escape, tocando el velo o con sus botones (D1052).';

// La hoja y su velo son fijos en la app. Dentro de este marco quedan contenidos,
// como si el marco fuera la pantalla del teléfono.
const Pantalla = ({ alto = 420, children, alMontar }: { alto?: number; children: ReactNode; alMontar?: (nodo: HTMLDivElement | null) => void }) => (
  <div
    ref={alMontar}
    style={{
      position: 'relative', transform: 'translateZ(0)', width: '100%', height: alto, overflow: 'hidden',
      borderRadius: 12, background: 'var(--bg)',
    }}
  >
    {children}
  </div>
);

const DosBotones = ({ primero, alElegir, peligro = false }: { primero: string; alElegir: () => void; peligro?: boolean }) => (
  <>
    <Boton jerarquia="principal" tono={peligro ? 'peligro' : 'primario'} anchoCompleto onClick={alElegir}>{primero}</Boton>
    <Boton jerarquia="secundario" anchoCompleto onClick={alElegir}>Cancelar</Boton>
  </>
);

const CampoDeNombre = () => {
  const [nombre, setNombre] = useState('Cumple de Leo');
  return <Campo etiqueta="Nombre" value={nombre} onChange={evento => setNombre(evento.currentTarget.value)} />;
};

const MONEDAS = [
  ['MXN', 'Peso mexicano'], ['USD', 'Dólar estadounidense'], ['EUR', 'Euro'], ['GBP', 'Libra esterlina'], ['CAD', 'Dólar canadiense'],
  ['BRL', 'Real brasileño'], ['ARS', 'Peso argentino'], ['CLP', 'Peso chileno'], ['COP', 'Peso colombiano'], ['PEN', 'Sol peruano'],
  ['CHF', 'Franco suizo'], ['SEK', 'Corona sueca'], ['NOK', 'Corona noruega'], ['DKK', 'Corona danesa'], ['AUD', 'Dólar australiano'],
  ['NZD', 'Dólar neozelandés'],
].map(([valor, descripcion]) => ({ valor: valor!, etiqueta: valor!, descripcion }));
const ListaDeMonedas = ({ cuantas }: { cuantas: number }) => {
  const [moneda, setMoneda] = useState('MXN');
  const grupo = useId();
  return <Radio nombre={'moneda' + grupo} leyenda="Moneda del gasto" leyendaOculta opciones={MONEDAS.slice(0, cuantas)} valor={moneda} alCambiar={setMoneda} />;
};

type Cual = 'decision' | 'peligro' | 'formulario' | 'opciones' | 'alta';
const partesDe = (cual: Cual, alCerrar: () => void) => cual === 'opciones' || cual === 'alta'
  ? {
    titulo: 'Moneda del gasto', nombreDeLaCruz: 'Cerrar', children: <ListaDeMonedas cuantas={cual === 'alta' ? MONEDAS.length : 3} />,
    acciones: <Boton jerarquia="principal" anchoCompleto onClick={alCerrar}>Listo</Boton>,
  }
  : cual === 'formulario'
  ? {
    titulo: 'Nombre de la mesa', nombreDeLaCruz: 'Cerrar', children: <CampoDeNombre />,
    acciones: <Boton jerarquia="principal" anchoCompleto onClick={alCerrar}>Guardar</Boton>,
  }
  : cual === 'peligro'
    ? {
      titulo: '¿Borrar «Vuelo a Cancún»?', texto: 'Esta actividad se borra para todo el grupo.',
      acciones: <DosBotones primero="Borrar" peligro alElegir={alCerrar} />,
    }
    : {
      titulo: '¿Guardar los cambios?', texto: 'Si sales sin guardar, se pierde lo que cambiaste.',
      acciones: <DosBotones primero="Guardar" alElegir={alCerrar} />,
    };

// Quieta: la lámina sobre el velo, sin el comportamiento de la hoja.
const Quieta = ({ cual, alto }: { cual: Cual; alto?: number }) => (
  <Pantalla alto={alto}>
    <div className="sheet-overlay">
      <LaminaDeHoja {...partesDe(cual, nada)} alCerrar={nada} />
    </div>
  </Pantalla>
);

// Viva: la hoja de verdad dentro del marco. Se cierra y se vuelve a abrir.
const Viva = ({ cual, alto }: { cual: Cual; alto?: number }) => {
  const [abierta, setAbierta] = useState(true);
  const [marco, setMarco] = useState<HTMLDivElement | null>(null);
  const cerrar = () => setAbierta(false);
  return (
    <Pantalla alto={alto} alMontar={setMarco}>
      <div style={{ padding: 16 }}>
        <Boton jerarquia="secundario" anchoCompleto onClick={() => setAbierta(true)}>Abrir la hoja</Boton>
      </div>
      {/* Sin el «atrás» del sistema: el historial de esta página es del catálogo. */}
      {marco && <Hoja abierta={abierta} destino={marco} cierraConAtras={false} {...partesDe(cual, cerrar)} alCerrar={cerrar} />}
    </Pantalla>
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Una sola hoja con dos usos: de decisión y de formulario (inventario 15). En esta página están quietas; cada variante tiene su página, donde la hoja se abre, se desliza y se cierra.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="De decisión" estado="propuesto" origen={DECISION} telefono={375}>
        <Quieta cual="decision" />
      </Variante>
      <Variante nombre="De decisión, de peligro" estado="propuesto" origen={PELIGRO} telefono={375}>
        <Quieta cual="peligro" />
      </Variante>
      <Variante nombre="De formulario" estado="propuesto" origen={FORMULARIO} telefono={375}>
        <Quieta cual="formulario" />
      </Variante>
      <Variante nombre="Con lista de opciones" estado="propuesto" origen={OPCIONES} telefono={375}>
        <Quieta cual="opciones" alto={480} />
      </Variante>
      <Variante nombre="Alta, con desplazamiento" estado="propuesto" origen={ALTA} telefono={375}>
        <Quieta cual="alta" alto={640} />
      </Variante>
    </Variantes>
  ),
};

export const DeDecision = {
  name: 'De decisión',
  parameters: { estado: 'propuesto', origen: DECISION, nota: GESTO },
  render: () => <Telefono ancho={375}><Viva cual="decision" /></Telefono>,
};

export const DeDecisionDePeligro = {
  name: 'De decisión, de peligro',
  parameters: { estado: 'propuesto', origen: PELIGRO, nota: GESTO },
  render: () => <Telefono ancho={375}><Viva cual="peligro" /></Telefono>,
};

export const DeFormulario = {
  name: 'De formulario',
  parameters: { estado: 'propuesto', origen: FORMULARIO, nota: GESTO },
  render: () => <Telefono ancho={375}><Viva cual="formulario" /></Telefono>,
};

export const ConListaDeOpciones = {
  name: 'Con lista de opciones',
  parameters: { estado: 'propuesto', origen: OPCIONES, nota: GESTO },
  render: () => <Telefono ancho={375}><Viva cual="opciones" alto={480} /></Telefono>,
};

export const AltaConDesplazamiento = {
  name: 'Alta, con desplazamiento',
  parameters: { estado: 'propuesto', origen: ALTA, nota: 'La lista se desplaza dentro de la hoja con el dedo, la rueda o las flechas. ' + GESTO },
  render: () => <Telefono ancho={375}><Viva cual="alta" alto={640} /></Telefono>,
};
