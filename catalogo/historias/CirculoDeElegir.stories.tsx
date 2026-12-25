import { useState } from 'react';
import { CirculoDeElegir } from '../../src/piezas/CirculoDeElegir';
import { Forzado } from '../apoyo/Forzado';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Círculo de elegir',
  parameters: {
    descripcion: 'Círculo de elegir (Selection circle). El círculo de cada plato de la mesa: vacío mientras está libre y lleno, con tilde, cuando es tuyo.',
  },
  argTypes: {
    marcado: { control: 'boolean' },
    ocupado: { control: 'boolean' },
    apagado: { control: 'boolean' },
  },
};

const VACIO = 'Inventario 11.4, el círculo de cada plato de la mesa (el más usado de su familia: 49 veces; D240): 24 px, borde gris fuerte de 2 px y fondo blanco.';
const MARCADO = 'Inventario 11.4 (D240): turquesa sin borde, con una tilde de 14 px en el azul que se lee sobre el turquesa (6,67 a 1). Tocarlo marcado suelta el plato.';
const OCUPADO = 'Mientras se suelta un plato, la app cambia la tilde por un reloj y no admite otro toque.';
const DIBUJO = 'En la app, cuando la fila entera se toca, el círculo es sólo un dibujo y lo dice la fila.';
const APAGADO = 'Derivado con el 60 % de opacidad de los controles apagados de la app; la app no tiene este formato.';
const FOCO = 'El anillo azul de 2 px de la app, 2 px hacia afuera.';
const DEDO = 'El círculo mide 24 px y deja 44 px para el dedo a su alrededor, como en la app.';
const nada = () => undefined;

// El círculo recuerda si está marcado para poder probarlo.
const Circulo = ({ plato, inicial = false }: { plato: string; inicial?: boolean }) => {
  const [marcado, setMarcado] = useState(inicial);
  return <CirculoDeElegir nombre={(marcado ? 'Soltar ' : 'Tomar ') + plato} marcado={marcado} alTocar={() => setMarcado(!marcado)} />;
};

type Args = { marcado: boolean; ocupado: boolean; apagado: boolean };
const Probador = ({ marcado, ocupado, apagado }: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante nombre={marcado ? 'Marcado' : 'Vacío'} estado="propuesto" origen={apagado ? APAGADO : ocupado && marcado ? OCUPADO : marcado ? MARCADO : VACIO}>
      <CirculoDeElegir nombre={marcado ? 'Soltar Tacos al pastor' : 'Tomar Tacos al pastor'} marcado={marcado} ocupado={ocupado} apagado={apagado} alTocar={nada} />
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: { estado: 'propuesto', origen: VACIO + ' ' + DEDO },
  render: () => (
    <Variantes columna={230}>
      <Variante nombre="Vacío" estado="propuesto" origen={VACIO} fondo="var(--surface)">
        <Circulo plato="Tacos al pastor" />
      </Variante>
      <Variante nombre="Marcado" estado="propuesto" origen={MARCADO} fondo="var(--surface)">
        <Circulo plato="Tacos al pastor" inicial />
      </Variante>
      <Variante nombre="Ocupado" estado="propuesto" origen={OCUPADO} fondo="var(--surface)">
        <CirculoDeElegir nombre="Soltando Tacos al pastor" marcado ocupado alTocar={nada} />
      </Variante>
      <Variante nombre="Sólo el dibujo" estado="propuesto" origen={DIBUJO} fondo="var(--surface)">
        <CirculoDeElegir marcado={false} />
        <CirculoDeElegir marcado />
      </Variante>
      <Variante nombre="Apagado" estado="propuesto" origen={APAGADO} fondo="var(--surface)">
        <CirculoDeElegir nombre="Tomar Tacos al pastor" marcado={false} apagado alTocar={nada} />
        <CirculoDeElegir nombre="Soltar Tacos al pastor" marcado apagado alTocar={nada} />
      </Variante>
    </Variantes>
  ),
};

export const UnCirculo = {
  name: 'Un círculo',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: VACIO + ' ' + MARCADO },
  args: { marcado: false, ocupado: false, apagado: false },
  render: Probador,
};

export const JuntoAUnPlato = {
  name: 'Junto a un plato',
  parameters: { estado: 'propuesto', origen: 'Inventario 11.4: en la mesa el círculo va a la izquierda del nombre del plato. La fila completa del plato es otro componente.' },
  render: () => (
    <Variantes columna={300}>
      <Variante nombre="Tres platos" estado="propuesto" origen={VACIO + ' ' + DEDO} fondo="var(--surface)" nota="Toca un círculo para tomar o soltar el plato.">
        <div style={{ flex: '1 1 100%', display: 'grid', gap: 20 }}>
          {['Tacos al pastor', 'Guacamole', 'Agua de horchata'].map((plato, i) => (
            <div key={plato} style={{ display: 'flex', alignItems: 'center', gap: 12, fontFamily: 'var(--font-body)', fontSize: 16, color: 'var(--text)' }}>
              <Circulo plato={plato} inicial={i === 1} />
              <span>{plato}</span>
            </div>
          ))}
        </div>
      </Variante>
    </Variantes>
  ),
};

export const Estados = {
  name: 'Estados',
  parameters: { estado: 'propuesto', origen: 'Cada estado sale de cómo se comporta hoy el círculo de la mesa.' },
  render: () => (
    <Variantes columna={230}>
      <Variante nombre="Con el foco del teclado" estado="propuesto" origen={FOCO} fondo="var(--surface)">
        <Forzado estado="foco">
          <CirculoDeElegir nombre="Tomar Tacos al pastor" marcado={false} alTocar={nada} />
          <CirculoDeElegir nombre="Soltar Tacos al pastor" marcado alTocar={nada} />
        </Forzado>
      </Variante>
      <Variante nombre="Ocupado" estado="propuesto" origen={OCUPADO} fondo="var(--surface)">
        <CirculoDeElegir nombre="Soltando Tacos al pastor" marcado ocupado alTocar={nada} />
      </Variante>
      <Variante nombre="Apagado" estado="propuesto" origen={APAGADO} fondo="var(--surface)">
        <CirculoDeElegir nombre="Tomar Tacos al pastor" marcado={false} apagado alTocar={nada} />
        <CirculoDeElegir nombre="Soltar Tacos al pastor" marcado apagado alTocar={nada} />
      </Variante>
    </Variantes>
  ),
};
