import { Importe, type TamanoDeImporte } from '../../src/piezas/Importe';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Componentes/Importe',
  parameters: {
    descripcion: 'Importe (Amount). Una cantidad de dinero escrita siempre igual, a partir de centavos enteros.',
  },
  argTypes: {
    centavos: { control: { type: 'number', step: 1 } },
    moneda: { control: 'inline-radio', options: ['MXN', 'USD', 'EUR'] },
    tamano: { name: 'tamaño', control: 'inline-radio', options: ['chico', 'mediano', 'grande'] },
    balance: { control: 'boolean' },
    tachado: { control: 'boolean' },
  },
};

const ORIGENES: Record<TamanoDeImporte, string> = {
  chico: 'Inventario, familia 17: 16 px en negrita, el importe más usado de la app (153 veces), el de cada plato y cada ticket.',
  mediano: 'Inventario, familia 17: 28 px con grosor 800, el de «Mi parte» (D845).',
  grande: 'Inventario, familia 17: 40 px con grosor 800, el total grande de Estadísticas (D449) y del viaje.',
};
const LETRA = 'Todos llevan la letra de los títulos (D1023) y números del mismo ancho, para que las columnas queden alineadas.';
const OTROS = 'La app tiene hoy 20 combinaciones de tamaño y grosor para un importe (inventario, familia 17): aquí quedan tres.';
const BALANCE = 'D245 y D275: en rojo y con el signo menos lo que debes; en verde lo que te deben, como en la burbuja del viaje de Inicio.';
const MONEDA = 'Los pesos van sólo con «$», sin decimales cuando no los hay (D181). Otra moneda lleva delante su símbolo o su código, como en los gastos de un viaje (D1159 a D1162).';
const TACHADO = 'Derivado: la app sólo tacha textos, en gris y con raya (las listas de Notas y el plan de hoy), y no tiene un importe tachado.';

const NOMBRES: [TamanoDeImporte, string][] = [['chico', 'Chico'], ['mediano', 'Mediano'], ['grande', 'Grande']];
const fila = { display: 'flex', gap: 12, alignItems: 'baseline' } as const;

type Args = { centavos: number; moneda: string; tamano: TamanoDeImporte; balance: boolean; tachado: boolean };
const Probador = (args: Args) => (
  <div style={{ maxWidth: 390 }}>
    <Variante
      nombre={args.tachado ? 'Tachado' : args.balance ? 'Balance' : NOMBRES.find(([t]) => t === args.tamano)![1]}
      estado="propuesto"
      origen={args.tachado ? TACHADO : args.balance ? BALANCE : ORIGENES[args.tamano]}
      nota="Se escribe en centavos enteros: 84000 son $840. Con decimales, la pieza falla en lugar de redondear."
      fondo="var(--surface)"
    >
      <Importe {...args} />
    </Variante>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: { estado: 'propuesto', origen: OTROS + ' ' + LETRA },
  render: () => (
    <Variantes>
      {NOMBRES.map(([tamano, nombre]) => (
        <Variante key={tamano} nombre={nombre} estado="propuesto" origen={ORIGENES[tamano]} fondo="var(--surface)">
          <Importe centavos={tamano === 'chico' ? 19500 : tamano === 'mediano' ? 18339 : 269500} tamano={tamano} />
        </Variante>
      ))}
      <Variante nombre="Positivo y negativo" estado="propuesto" origen={BALANCE} fondo="var(--surface)">
        <Importe centavos={31800} balance tamano="mediano" />
        <Importe centavos={-54200} balance tamano="mediano" />
      </Variante>
      <Variante nombre="Con moneda" estado="propuesto" origen={MONEDA} fondo="var(--surface)">
        <Importe centavos={84000} />
        <Importe centavos={125000} moneda="EUR" />
        <Importe centavos={220050} moneda="USD" />
      </Variante>
      <Variante nombre="Tachado" estado="propuesto" origen={TACHADO} fondo="var(--surface)">
        <div style={fila}>
          <Importe centavos={84000} tachado />
          <Importe centavos={79000} />
        </div>
      </Variante>
    </Variantes>
  ),
};

export const Tamanos = {
  name: 'Tamaños',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: OTROS + ' ' + LETRA },
  args: { centavos: 18339, moneda: 'MXN', tamano: 'mediano', balance: false, tachado: false },
  render: Probador,
};

export const PositivoYNegativo = {
  name: 'Positivo y negativo',
  parameters: { estado: 'propuesto', origen: BALANCE },
  render: () => (
    <Variantes>
      <Variante nombre="Lo que te deben" estado="propuesto" origen={BALANCE} fondo="var(--surface)">
        <Importe centavos={31800} balance tamano="mediano" />
      </Variante>
      <Variante nombre="Lo que debes" estado="propuesto" origen={BALANCE} fondo="var(--surface)">
        <Importe centavos={-54200} balance tamano="mediano" />
      </Variante>
      <Variante nombre="En cero" estado="propuesto" origen="Sin deuda ni saldo a favor, el importe no cambia de color." fondo="var(--surface)">
        <Importe centavos={0} balance tamano="mediano" />
      </Variante>
      <Variante nombre="Negativo que no es balance" estado="propuesto" origen="Fuera de un balance, un negativo lleva su signo menos y conserva el color del texto." fondo="var(--surface)">
        <Importe centavos={-5000} />
      </Variante>
    </Variantes>
  ),
};

export const ConMoneda = {
  name: 'Con moneda',
  parameters: { estado: 'propuesto', origen: MONEDA },
  render: () => (
    <Variantes>
      <Variante nombre="Pesos" estado="propuesto" origen={MONEDA} fondo="var(--surface)">
        <Importe centavos={84000} />
        <Importe centavos={18339} />
      </Variante>
      <Variante nombre="Euros" estado="propuesto" origen={MONEDA} fondo="var(--surface)">
        <Importe centavos={125000} moneda="EUR" />
      </Variante>
      <Variante nombre="Dólares" estado="propuesto" origen={MONEDA + ' El dólar va con su código para no confundirlo con el peso.'} fondo="var(--surface)">
        <Importe centavos={220050} moneda="USD" />
        <Importe centavos={-220050} moneda="USD" balance />
      </Variante>
    </Variantes>
  ),
};

export const Tachado = {
  name: 'Tachado',
  parameters: { estado: 'propuesto', origen: TACHADO },
  render: () => (
    <Variantes>
      {NOMBRES.map(([tamano, nombre]) => (
        <Variante key={tamano} nombre={nombre + ', junto al que vale'} estado="propuesto" origen={TACHADO} fondo="var(--surface)">
          <div style={fila}>
            <Importe centavos={84000} tamano={tamano} tachado />
            <Importe centavos={79000} tamano={tamano} />
          </div>
        </Variante>
      ))}
    </Variantes>
  ),
};
