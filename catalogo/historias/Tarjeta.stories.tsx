import type { ReactNode } from 'react';
import { Tarjeta, TarjetaDeMesa, TarjetaDeViaje } from '../../src/piezas/Tarjeta';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Tarjeta',
  parameters: {
    descripcion: 'Tarjeta (Card). La caja blanca donde vive el contenido. Tres usos: la base, la de una mesa abierta y la de un viaje. Son piezas nuevas armadas con las medidas de las tarjetas de la app.',
  },
  argTypes: {
    restaurante: { control: 'text' },
    importe: { control: 'text' },
    avance: { control: { type: 'range', min: 0, max: 100, step: 1 } },
    detalleDelAvance: { name: 'avance en palabras', control: 'text' },
    vencimiento: { control: 'text' },
    nombre: { control: 'text' },
    inicial: { control: 'text' },
    balance: { control: 'text' },
    tono: { control: 'inline-radio', options: ['a-favor', 'cero', 'deuda'] },
    conGasto: { name: 'con el botón «Gasto»', control: 'boolean' },
  },
};

const nada = () => undefined;
// Los textos del botón «Gasto» de la app. La pieza no trae ninguno: los recibe.
const gastoEn = (viaje: string) => ({ etiqueta: 'Gasto', nombre: `Cargar un gasto a mano en ${viaje}`, alTocar: nada });

const BASE = 'Inventario 7, n.º 1: la tarjeta blanca más usada de la app (93 veces; D310), con esquina de 16 px. Con 16 px de relleno, o sin relleno para las listas.';
const MESA = 'Derivada de dos formatos que la app tiene por separado: la mesa en tarjeta suelta de «Mesas» (inventario 9, n.º 5; D1062) y la barra de avance con el vencimiento de la tarjeta de título de la mesa (inventario 6, n.º 3; D469). La app no tiene los cuatro datos juntos en una tarjeta.';
const VIAJE = 'Inventario 7, n.º 2, «Blanca, borde y más sombra»: la tarjeta del viaje en Inicio (20 veces; D275 y D291), con la insignia, el nombre, el balance de la persona y el botón «Gasto».';

const SOLO = ['restaurante', 'importe', 'avance', 'detalleDelAvance', 'vencimiento', 'nombre', 'inicial', 'balance', 'tono', 'conGasto'];
const sinControles = (...quedan: string[]) =>
  Object.fromEntries(SOLO.filter(c => !quedan.includes(c)).map(c => [c, { table: { disable: true } }]));

const Ancho = ({ children }: { children: ReactNode }) => <div style={{ width: '100%', maxWidth: 366 }}>{children}</div>;
const Texto = () => (
  <p style={{ fontFamily: 'var(--font-body)', fontSize: 16, lineHeight: 1.5 }}>
    El contenido de la tarjeta: un texto, una lista de filas o un selector.
  </p>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Las tres tarjetas salen de formatos de la app (inventario 7 y 9). La de mesa abierta junta dos que hoy van separados: lo dice su rótulo.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Base" estado="propuesto" origen={BASE}>
        <Ancho><Tarjeta><Texto /></Tarjeta></Ancho>
      </Variante>
      <Variante nombre="De mesa abierta" estado="propuesto" origen={MESA}>
        <Ancho>
          <TarjetaDeMesa restaurante="Tacos El Güero" importe="$840" avance={38}
            detalleDelAvance="Elegido $320 de $840" vencimiento="Vence en 5 h" onClick={nada} />
        </Ancho>
      </Variante>
      <Variante nombre="De viaje, con deuda" estado="propuesto" origen={VIAJE}>
        <Ancho>
          <TarjetaDeViaje nombre="Cancún 2026" inicial="C" balance="−$542" tono="deuda" alAbrir={nada} gasto={gastoEn('Cancún 2026')} />
        </Ancho>
      </Variante>
      <Variante nombre="De viaje, a favor" estado="propuesto" origen="El mismo formato con el balance a favor, en verde (inventario 7, n.º 2).">
        <Ancho>
          <TarjetaDeViaje nombre="Oaxaca con amigos" inicial="O" balance="+$1,250" tono="a-favor" alAbrir={nada} gasto={gastoEn('Oaxaca con amigos')} />
        </Ancho>
      </Variante>
      <Variante nombre="De viaje, cerrado" estado="propuesto" origen="El mismo formato sin el botón «Gasto»: en un viaje cerrado ya no se cargan gastos (inventario 7, n.º 2).">
        <Ancho>
          <TarjetaDeViaje nombre="Valle de Bravo" inicial="V" balance="$0" tono="cero" alAbrir={nada} />
        </Ancho>
      </Variante>
    </Variantes>
  ),
};

export const Base = {
  name: 'Base',
  parameters: { estado: 'propuesto', origen: BASE },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con relleno" estado="propuesto" origen={BASE}>
        <Ancho><Tarjeta><Texto /></Tarjeta></Ancho>
      </Variante>
      <Variante nombre="Sin relleno" estado="propuesto" origen="La misma tarjeta sin los 16 px de relleno: el contenido llega al borde, como en las listas de filas de la app.">
        <Ancho>
          <Tarjeta relleno={false}>
            <div style={{ padding: '18px 16px', borderBottom: '1px solid var(--border)', fontWeight: 600 }}>Primera fila</div>
            <div style={{ padding: '18px 16px', fontWeight: 600 }}>Segunda fila</div>
          </Tarjeta>
        </Ancho>
      </Variante>
    </Variantes>
  ),
};

type DeMesa = { restaurante: string; importe: string; avance: number; detalleDelAvance: string; vencimiento: string };
export const DeMesaAbierta = {
  name: 'De mesa abierta',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: MESA },
  args: { restaurante: 'Tacos El Güero', importe: '$840', avance: 38, detalleDelAvance: 'Elegido $320 de $840', vencimiento: 'Vence en 5 h' },
  argTypes: sinControles('restaurante', 'importe', 'avance', 'detalleDelAvance', 'vencimiento'),
  render: (args: DeMesa) => <Ancho><TarjetaDeMesa {...args} onClick={nada} /></Ancho>,
};

type DeUnViaje = { nombre: string; inicial: string; balance: string; tono: 'a-favor' | 'cero' | 'deuda'; conGasto: boolean };
export const DeViaje = {
  name: 'De viaje',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: VIAJE },
  args: { nombre: 'Cancún 2026', inicial: 'C', balance: '−$542', tono: 'deuda', conGasto: true },
  argTypes: sinControles('nombre', 'inicial', 'balance', 'tono', 'conGasto'),
  render: ({ conGasto, ...args }: DeUnViaje) => (
    <Ancho><TarjetaDeViaje {...args} alAbrir={nada} gasto={conGasto ? gastoEn(args.nombre) : undefined} /></Ancho>
  ),
};
