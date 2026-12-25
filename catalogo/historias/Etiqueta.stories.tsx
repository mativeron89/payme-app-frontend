import { useState } from 'react';
import { Icon } from '../../src/components/Icon';
import { Chip, Contador, Etiqueta, type TonoDeEtiqueta } from '../../src/piezas/Etiqueta';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Etiqueta',
  parameters: {
    descripcion: 'Etiqueta (Badge). Un dato corto pegado a otra cosa: un estado, una cantidad o, como chip (Chip), algo que la persona eligió y puede quitar.',
  },
  argTypes: {
    children: { name: 'texto', control: 'text' },
    tono: { control: 'inline-radio', options: ['neutra', 'exito', 'aviso', 'error', 'informacion'] },
    cantidad: { control: { type: 'number', min: 0, max: 99, step: 1 } },
  },
};

const FORMA = 'Píldora con letra de 13 px en negrita, la de los cartelitos de Viajes.';
const ORIGENES: Record<TonoDeEtiqueta, string> = {
  neutra: 'Inventario 12.8, el gris muy pálido de «Pendiente» en un viaje que espera pagos. ' + FORMA,
  exito: 'Inventario 12.5, el verde de «Hoy» en el itinerario y del pago recibido de un viaje. ' + FORMA,
  aviso: 'Inventario 12.3, el amarillo de lo que debes en la lista de viajes (D245). ' + FORMA,
  error: 'Derivada de los cartelitos de Viajes con el rojo de la paleta de estados; la app no tiene una etiqueta roja de estado.',
  informacion: 'Inventario 12.2, el celeste de un viaje que espera pagos (D291). ' + FORMA,
  atraso: 'Inventario 12.4, el amarillo de atraso de «Plan de hoy» en Inicio (D1240): píldora amarilla muy pálida con letra azul de 14 px en negrita, la del título al que va pegada. Dice cuántos minutos se corrió el plan.',
};
const ATRASO_Y_AVISO = 'El atraso (inventario 12.4) y el aviso (12.3) comparten el amarillo pálido; cambia la letra: azul y de 14 px en el atraso, marrón y de 13 px en el aviso.';
const MAS_USADA = 'La etiqueta más usada hoy es otra: turquesa, con letra de 11 px (inventario 12.1, 9 veces, sin decisión). Esa letra queda por debajo del mínimo de 12 px que la app se fija.';
const CON_ICONO = 'Un dibujo de 14 px antes del texto, como la tilde del pago recibido de un viaje (inventario 12.5) y el reloj de «falta elegir» (12.6; D1037 y D1038).';
const CONTADOR = 'Inventario 12.10, el número rojo de la campana (el más usado: 19 veces; D230 y D240): círculo de 18 px, número blanco de 11 y un aro del azul del encabezado, donde va la campana. Pasado el 9 escribe «9+».';
const CONTADOR_OTRO = 'El número azul de las pestañas de Amigos (inventario 12.11) está en Pestañas. La app tiene además otro celeste (12.12), sin decisión encontrada.';
const CHIP = 'Derivado: la app quita personas con una cruz al final de su fila (Crear viaje) y no tiene un chip con cruz. Toma la píldora de «Tipo de lugar» del ticket de un viaje y esa cruz, con 44 px para el dedo.';

const NOMBRES: [TonoDeEtiqueta, string, string][] = [
  ['neutra', 'Neutra', 'Pendiente'], ['exito', 'De éxito', 'Pagado'], ['aviso', 'De aviso', 'Debes $542'],
  ['error', 'De error', 'Vencida'], ['informacion', 'De información', 'Esperando pagos'],
];
const lleno = { flex: '1 1 100%', minWidth: 0 } as const;
const titulo = { display: 'flex', alignItems: 'center', gap: 8, margin: 0, fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, color: 'var(--text)' } as const;
const sobreAzul = { display: 'flex', gap: 16, padding: '12px 16px', borderRadius: 12, background: 'var(--action)' } as const;
const fila = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' } as const;

// Los chips recuerdan cuáles quedan para poder probar la cruz.
const Chips = ({ personas }: { personas: string[] }) => {
  const [quedan, setQuedan] = useState(personas);
  return (
    <div style={fila}>
      {quedan.map((persona) => (
        <Chip key={persona} nombreDeQuitar={'Quitar a ' + persona} alQuitar={() => setQuedan(quedan.filter((otra) => otra !== persona))}>
          {persona}
        </Chip>
      ))}
    </div>
  );
};
const nada = () => undefined;

type Args = { children: string; tono: TonoDeEtiqueta };
const Probador = ({ children, tono }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={NOMBRES.find(([t]) => t === tono)![1]} estado="propuesto" origen={ORIGENES[tono]}>
      <Etiqueta tono={tono}>{children}</Etiqueta>
    </Variante>
  </div>
);
const ProbadorDeContador = ({ cantidad }: { cantidad: number }) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre="Contador" estado="propuesto" origen={CONTADOR} nota="En cero no se dibuja.">
      <div style={sobreAzul}>
        <Contador cantidad={cantidad} nombre={cantidad + ' sin leer'} />
      </div>
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Las de estado salen de los cartelitos de Viajes (inventario 12.2, 12.3, 12.5 y 12.8); la de atraso, de «Plan de hoy» (12.4); el contador, del número rojo de la campana (12.10). ' + MAS_USADA,
  },
  render: () => (
    <Variantes>
      {NOMBRES.map(([tono, nombre, texto]) => (
        <Variante key={tono} nombre={nombre} estado="propuesto" origen={ORIGENES[tono]}>
          <Etiqueta tono={tono}>{texto}</Etiqueta>
        </Variante>
      ))}
      <Variante nombre="De atraso" estado="propuesto" origen={ORIGENES.atraso}>
        <Etiqueta tono="atraso">+25 min</Etiqueta>
      </Variante>
      <Variante nombre="Con ícono" estado="propuesto" origen={CON_ICONO}>
        <Etiqueta tono="exito" icono={<Icon name="check" size={14} />}>Pagado</Etiqueta>
        <Etiqueta icono={<Icon name="clock" size={14} />}>Falta elegir</Etiqueta>
      </Variante>
      <Variante nombre="Contador con número" estado="propuesto" origen={CONTADOR}>
        <div style={sobreAzul}>
          <Contador cantidad={1} nombre="1 sin leer" />
          <Contador cantidad={5} nombre="5 sin leer" />
          <Contador cantidad={12} nombre="12 sin leer" />
        </div>
      </Variante>
      <Variante nombre="Chip que se quita" estado="propuesto" origen={CHIP}>
        <Chips personas={['Luis', 'Sofía', 'Diego']} />
      </Variante>
    </Variantes>
  ),
};

export const DeEstado = {
  name: 'De estado',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: 'Cinco tonos con una sola forma. ' + FORMA + ' ' + MAS_USADA },
  args: { children: 'Pendiente', tono: 'neutra' },
  render: Probador,
};

export const ConIcono = {
  name: 'Con ícono',
  parameters: { estado: 'propuesto', origen: CON_ICONO },
  render: () => (
    <Variantes>
      <Variante nombre="Con tilde" estado="propuesto" origen={CON_ICONO}>
        <Etiqueta tono="exito" icono={<Icon name="check" size={14} />}>Pagado</Etiqueta>
      </Variante>
      <Variante nombre="Con reloj" estado="propuesto" origen={CON_ICONO}>
        <Etiqueta icono={<Icon name="clock" size={14} />}>Falta elegir</Etiqueta>
      </Variante>
      <Variante nombre="Con aviso" estado="propuesto" origen={CON_ICONO}>
        <Etiqueta tono="aviso" icono={<Icon name="warning" size={14} />}>2 filas con dudas</Etiqueta>
      </Variante>
    </Variantes>
  ),
};

export const ContadorConNumero = {
  name: 'Contador',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: CONTADOR + ' ' + CONTADOR_OTRO },
  args: { cantidad: 5 },
  render: ProbadorDeContador,
};

export const ChipQueSeQuita = {
  name: 'Chip que se quita',
  parameters: { estado: 'propuesto', origen: CHIP },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="Varios chips" estado="propuesto" origen={CHIP} nota="Toca una cruz para quitar el chip.">
        <div style={lleno}><Chips personas={['Luis', 'Sofía', 'Diego', 'Ana']} /></div>
      </Variante>
      <Variante nombre="Con un texto largo" estado="propuesto" origen="Si no entra, el texto se corta con puntos suspensivos y la cruz queda a la vista." ancho={220}>
        <div style={lleno}><Chips personas={['Tagliatelle Bolognese para compartir']} /></div>
      </Variante>
      <Variante nombre="La cruz con el foco del teclado" estado="propuesto" origen="El anillo azul de 2 px de los controles de la app.">
        <Forzado estado="foco">
          <Chip nombreDeQuitar="Quitar a Luis" alQuitar={nada}>Luis</Chip>
        </Forzado>
      </Variante>
      <Variante nombre="La cruz presionada" estado="propuesto" origen="El fondo gris pálido de la cruz de Crear viaje al tocarla.">
        <Forzado estado="presionado">
          <Chip nombreDeQuitar="Quitar a Luis" alQuitar={nada}>Luis</Chip>
        </Forzado>
      </Variante>
    </Variantes>
  ),
};

export const DeAtraso = {
  name: 'De atraso',
  parameters: { estado: 'propuesto', origen: ORIGENES.atraso },
  render: () => (
    <Variantes>
      <Variante nombre="Suelta" estado="propuesto" origen={ORIGENES.atraso} fondo="var(--surface)">
        <Etiqueta tono="atraso">+25 min</Etiqueta>
        <Etiqueta tono="atraso">+5 min</Etiqueta>
        <Etiqueta tono="atraso">+120 min</Etiqueta>
      </Variante>
      <Variante nombre="Junto al título" estado="propuesto" origen={ORIGENES.atraso} fondo="var(--surface)">
        <h3 style={titulo}>Plan de hoy <Etiqueta tono="atraso">+25 min</Etiqueta></h3>
      </Variante>
      <Variante nombre="Al lado de la de aviso" estado="propuesto" origen={ATRASO_Y_AVISO} fondo="var(--surface)">
        <Etiqueta tono="atraso">+25 min</Etiqueta>
        <Etiqueta tono="aviso">Debes $542</Etiqueta>
      </Variante>
    </Variantes>
  ),
};
