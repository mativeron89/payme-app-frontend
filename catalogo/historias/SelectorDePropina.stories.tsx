import { useState } from 'react';
import { PROPINA_INICIAL, SelectorDePropina, type ValorDePropina } from '../../src/piezas/SelectorDePropina';
import { Tarjeta } from '../../src/piezas/Tarjeta';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Selector de propina',
  parameters: {
    descripcion: 'Selector de propina (Tip selector). Seis opciones para fijar la propina de la mesa: 0, 5, 10, 15 y 20 % y «Monto en pesos». Es una pieza nueva con las medidas del selector de la app.',
  },
};

const DIEZ = 'El selector de «Propina de la mesa» de la app (inventario 11, n.º 10; 30 veces), que arranca con el 10 % marcado (D1015).';
const CERO = 'El 0 % se elige igual que cualquier otra opción: elegir es obligatorio, dejar propina no.';
const MONTO = 'La sexta opción dice «Monto en pesos» (D905) y abre un campo para escribir el importe, con teclado de números.';
const NARANJA = 'La opción elegida va en naranja, como hoy en la app. D845 dejó el naranja para la acción principal: queda a la vista para revisarlo.';

// Los textos del selector de la app. La pieza no trae ninguno: los recibe.
const TEXTOS = { titulo: 'Propina de la mesa', monto: 'Monto en pesos', nombreDelMonto: 'Monto de la propina de la mesa' };

// El selector no guarda nada: quien lo usa recuerda lo elegido. Cada muestra
// arranca en su valor y después responde al toque.
const Selector = ({ inicial, montoInicial = '' }: { inicial: ValorDePropina; montoInicial?: string }) => {
  const [valor, setValor] = useState<ValorDePropina>(inicial);
  const [monto, setMonto] = useState(montoInicial);
  return (
    <div style={{ width: '100%', maxWidth: 366 }}>
      <Tarjeta>
        <SelectorDePropina valor={valor} alCambiar={setValor} monto={monto} alCambiarMonto={setMonto} textos={TEXTOS} />
      </Tarjeta>
    </div>
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'El selector de propina de la app, dentro de una tarjeta: con el 10 % de entrada (D1015), con el 0 % y con «Monto en pesos» (D905). Las opciones se pueden tocar.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con el 10 % marcado" estado="propuesto" origen={DIEZ} nota={NARANJA}>
        <Selector inicial={PROPINA_INICIAL} />
      </Variante>
      <Variante nombre="Con el 0 %" estado="propuesto" origen={CERO}>
        <Selector inicial={0} />
      </Variante>
      <Variante nombre="Con monto en pesos" estado="propuesto" origen={MONTO}>
        <Selector inicial="monto" montoInicial="150" />
      </Variante>
    </Variantes>
  ),
};

export const ConElDiezMarcado = {
  name: 'Con el 10 % marcado',
  parameters: { estado: 'propuesto', origen: DIEZ, nota: NARANJA + ' Con las flechas del teclado se pasa de una opción a la otra.' },
  render: () => <Selector inicial={PROPINA_INICIAL} />,
};

export const ConElCero = {
  name: 'Con el 0 %',
  parameters: { estado: 'propuesto', origen: CERO },
  render: () => <Selector inicial={0} />,
};

export const ConMontoEnPesos = {
  name: 'Con monto en pesos',
  parameters: { estado: 'propuesto', origen: MONTO },
  render: () => <Selector inicial="monto" montoInicial="150" />,
};
