import { useState, type ReactNode } from 'react';
import { FichasDeIniciales } from '../../src/piezas/FichasDeIniciales';
import { CantidadDePlato, FilaDePlato, PorcionesDelPlato } from '../../src/piezas/FilaDePlato';
import { Telefono, Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Fila de plato',
  parameters: {
    descripcion: 'Fila de plato (Dish row). Un consumo de la mesa: su nombre, su precio y si alguien ya lo eligió. Al tocarlo queda elegido y debajo se abre la tira con las porciones, «Dividir con…» y «Soltar». Es una pieza nueva con las medidas de la fila de la app.',
  },
  argTypes: {
    nombre: { name: 'nombre del plato', control: 'text' },
    cantidad: { name: 'unidades', control: { type: 'number', min: 1, max: 12 } },
    centavos: { name: 'precio, en centavos', control: { type: 'number', min: 0, step: 500 } },
  },
};

const nada = () => undefined;
// Los textos llegan ya traducidos: aquí, los de la app en español.
const pesos = (centavos: number) => '$' + (centavos % 100 === 0 ? String(centavos / 100) : (centavos / 100).toFixed(2));

const LIBRE = 'Inventario 9, n.º 9, «Plato con círculo» (52 usos en 8 capturas): el círculo vacío, el nombre en hasta dos renglones y el precio entero de la línea. Toda la fila se toca.';
const CANTIDAD = 'La misma fila cuando la línea trae más de una unidad: «2 ×» va delante y en su propio elemento, así el corte con puntos suspensivos nunca se lleva la cantidad.';
const QUEDA = 'Cuando otra persona ya tomó una porción, la fila dice cuánto queda y quién lo eligió, sólo con iniciales (D628 y D639): nunca el nombre completo ni lo que paga cada quien.';
const MIA = 'Inventario 9, n.º 9, y 11, n.º 4, «Círculo lleno»: borde verde, círculo marcado, la porción elegida y la parte de quien mira. El círculo suelta el plato y la píldora abre las porciones.';
const TIRA = 'D1075 y D1086: «Dividir con…» va debajo del plato, en su fila propia, arriba de «Soltar». «Soltar» se ve de 30 px y se toca en 44 (D1054). Las porciones son las barras de inventario 8, n.º 5. La tira empuja lo de abajo: no flota sobre otros platos.';
const ASIGNADO = 'D1085: la fila que otra persona te asignó dice «Te lo asignó» con sus iniciales y muestra tu propio importe, nunca el de los demás. Quien recibe sólo puede soltar (D1082).';
const OTRO = 'La fila que ya eligió otra persona: candado, letra atenuada y sin acción. Dice «Lo eligió» con las iniciales (D628) o «Lo eligió otro» cuando el servidor no publica quién.';
const CERO = 'D371 y D389: un plato en $0 no se cobra y cuenta como elegido para cerrar la mesa. Se ve y se elige igual que los demás. Sin decisión encontrada sobre un formato propio.';
const INFORMACION = 'D947: el circulito «i» de cada consumo, que muestra sólo el recorte del ticket donde aparece. Va al lado de la fila, con 44 px de zona de toque, y no elige el plato.';
const MAS_Y_MENOS = 'El más y menos de la cantidad. En la app no está en la fila de la mesa: vive en la edición del ticket, al corregir un consumo (inventario 9, n.º 10, «Plato con cantidad»).';
const APAGADA = 'Mientras se guarda, la fila libre no se puede tocar. Variante derivada: la app la apaga sin cambiar el color; aquí baja la opacidad para que se note. Sin decisión encontrada.';

// La tarjeta de la lista de consumos.
const Lista = ({ children }: { children: ReactNode }) => (
  <div style={{ width: '100%', borderRadius: 14, overflow: 'hidden', background: 'var(--surface)', boxShadow: 'var(--sh-1)' }}>
    {children}
  </div>
);
const Iniciales = ({ de }: { de: string[] }) => (
  <FichasDeIniciales personas={de.map((iniciales, i) => ({ iniciales, orden: i + 1 }))} />
);
const PORCIONES = [{ valor: '1', etiqueta: 'Entero' }, { valor: '2', etiqueta: '½' }, { valor: '3', etiqueta: '⅓' }, { valor: '4', etiqueta: '¼' }];
const etiquetaDe = (valor: string) => PORCIONES.find(p => p.valor === valor)!.etiqueta;

// El plato responde: se elige, se cambia la porción y se suelta.
const PlatoVivo = ({ nombre = 'Tacos al pastor', cantidad = 1, centavos = 18500, elegido = false, abierto = false, conDividir = true }:
  { nombre?: string; cantidad?: number; centavos?: number; elegido?: boolean; abierto?: boolean; conDividir?: boolean }) => {
  const [mio, setMio] = useState(elegido);
  const [tira, setTira] = useState(abierto);
  const [porcion, setPorcion] = useState('1');
  const soltar = () => { setMio(false); setTira(false); setPorcion('1'); };
  if (!mio) {
    return (
      <Lista>
        <FilaDePlato estado="libre" nombre={nombre} cantidad={cantidad} centavos={centavos}
          nombreAccesible={nombre + ', ' + pesos(centavos)} alElegir={() => { setMio(true); setTira(true); }} />
      </Lista>
    );
  }
  return (
    <Lista>
      <FilaDePlato estado="mio" nombre={nombre} cantidad={cantidad} nombreAccesible={nombre} descripcion="Elegido"
        porcion={etiquetaDe(porcion)} parteCentavos={Math.round(centavos / Number(porcion))}
        soltar={{ nombre: 'Soltar ' + nombre, alTocar: soltar }}
        porciones={{ nombre: 'Cambiar la porción de ' + nombre + ': ' + etiquetaDe(porcion), abiertas: tira, controla: 'tira-del-plato', alAlternar: () => setTira(!tira) }} />
      {tira && (
        <PorcionesDelPlato id="tira-del-plato" nombre={'Porción de ' + nombre} opciones={PORCIONES} elegida={porcion} alElegir={setPorcion}
          dividir={conDividir ? { etiqueta: 'Dividir con…', alTocar: nada } : undefined} soltar={{ etiqueta: 'Soltar', alTocar: soltar }} />
      )}
    </Lista>
  );
};
const Cantidad = ({ desde = 2 }: { desde?: number }) => {
  const [cantidad, setCantidad] = useState(desde);
  return (
    <CantidadDePlato nombre="Cantidad de Tacos al pastor" cantidad={cantidad} alCambiar={setCantidad}
      nombreDeMenos="Una unidad menos de Tacos al pastor" nombreDeMas="Una unidad más de Tacos al pastor" />
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Las tres formas de la fila de consumos de la mesa (inventario 9, n.º 9): libre, elegida por quien mira y tomada por otra persona, con la tira del reparto por iniciales (D1075, D1082, D1085 y D1086). Cada celda lleva su rótulo.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Libre" estado="propuesto" origen={LIBRE} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="libre" nombre="Tacos al pastor" centavos={18500} nombreAccesible="Tacos al pastor, $185" alElegir={nada} />
          <FilaDePlato estado="libre" nombre="Enchiladas suizas de pollo con crema, queso gratinado y cebolla morada" centavos={21000}
            nombreAccesible="Enchiladas suizas de pollo con crema, queso gratinado y cebolla morada, $210" alElegir={nada} />
        </Lista>
      </Variante>
      <Variante nombre="Con cantidad" estado="propuesto" origen={CANTIDAD} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="libre" nombre="Agua mineral" cantidad={2} centavos={9000} nombreAccesible="2 Agua mineral, $90" alElegir={nada} />
        </Lista>
      </Variante>
      <Variante nombre="Con lo que queda y quién lo eligió" estado="propuesto" origen={QUEDA} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="libre" nombre="Pizza margarita" centavos={24000} queda="Queda ½" detalle="Lo eligió AM" quienes={<Iniciales de={['AM']} />}
            nombreAccesible="Pizza margarita, $240, Lo eligió AM, Queda ½" alElegir={nada} />
        </Lista>
      </Variante>
      <Variante nombre="Elegida" estado="propuesto" origen={MIA} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="mio" nombre="Tacos al pastor" nombreAccesible="Tacos al pastor" descripcion="Elegido" porcion="Entero" parteCentavos={18500}
            soltar={{ nombre: 'Soltar Tacos al pastor', alTocar: nada }}
            porciones={{ nombre: 'Cambiar la porción de Tacos al pastor: Entero', abiertas: false, alAlternar: nada }} />
        </Lista>
      </Variante>
      <Variante nombre="Elegida, con «Dividir con…» y «Soltar»" estado="propuesto" origen={TIRA} telefono={375} relleno={16}>
        <PlatoVivo elegido abierto />
      </Variante>
      <Variante nombre="Te lo asignó otra persona" estado="propuesto" origen={ASIGNADO} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="mio" nombre="Pizza margarita" nombreAccesible="Pizza margarita, ½, $120, Te lo asignó AM" descripcion="Elegido"
            porcion="½" parteCentavos={12000} detalle="Te lo asignó AM" soltar={{ nombre: 'Soltar Pizza margarita', alTocar: nada }} />
        </Lista>
      </Variante>
      <Variante nombre="Tomada por otra persona" estado="propuesto" origen={OTRO} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="otro" nombre="Guacamole" centavos={12000} detalle="Lo eligieron AM y LP" quienes={<Iniciales de={['AM', 'LP']} />}
            nombreAccesible="Guacamole, $120, Lo eligieron AM y LP" />
          <FilaDePlato estado="otro" nombre="Cerveza" centavos={7500} detalle="Lo eligió otro" nombreAccesible="Cerveza, Lo eligió otro" />
        </Lista>
      </Variante>
      <Variante nombre="Plato en $0" estado="propuesto" origen={CERO} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="libre" nombre="Totopos de cortesía" centavos={0} nombreAccesible="Totopos de cortesía, $0" alElegir={nada} />
        </Lista>
      </Variante>
      <Variante nombre="Con la «i» del consumo" estado="propuesto" origen={INFORMACION} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="libre" nombre="Tacos al pastor" centavos={18500} nombreAccesible="Tacos al pastor, $185" alElegir={nada}
            informacion={{ nombre: 'Ver renglón de Tacos al pastor en el ticket', alTocar: nada }} />
        </Lista>
      </Variante>
      <Variante nombre="Cantidad con más y menos" estado="propuesto" origen={MAS_Y_MENOS} telefono={375} relleno={16}>
        <Cantidad />
      </Variante>
      <Variante nombre="Apagada" estado="propuesto" origen={APAGADA} telefono={375} relleno={16}>
        <Lista>
          <FilaDePlato estado="libre" nombre="Tacos al pastor" centavos={18500} nombreAccesible="Tacos al pastor, $185" apagada alElegir={nada} />
        </Lista>
      </Variante>
    </Variantes>
  ),
};

type Controles = { nombre: string; cantidad: number; centavos: number };
export const Libre = {
  name: 'Libre',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: LIBRE, nota: 'Se puede tocar: queda elegida y abre la tira. El círculo marcado o «Soltar» la devuelven.' },
  args: { nombre: 'Tacos al pastor', cantidad: 1, centavos: 18500 },
  render: ({ nombre, cantidad, centavos }: Controles) => <Telefono ancho={375} relleno={16}><PlatoVivo key={nombre + cantidad + centavos} nombre={nombre} cantidad={cantidad} centavos={centavos} /></Telefono>,
};

export const ElegidaConLaTira = {
  name: 'Elegida, con «Dividir con…» y «Soltar»',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: TIRA, nota: 'Las porciones se eligen con un toque o con las flechas del teclado. La parte cambia con la porción.' },
  args: { nombre: 'Tacos al pastor', cantidad: 1, centavos: 18500 },
  render: ({ nombre, cantidad, centavos }: Controles) => (
    <Telefono ancho={375} relleno={16}>
      <PlatoVivo key={nombre + cantidad + centavos} nombre={nombre} cantidad={cantidad} centavos={centavos} elegido abierto />
    </Telefono>
  ),
};

export const TeLoAsigno = {
  name: 'Te lo asignó otra persona',
  parameters: { estado: 'propuesto', origen: ASIGNADO },
  render: () => (
    <Telefono ancho={375} relleno={16}>
      <Lista>
        <FilaDePlato estado="mio" nombre="Pizza margarita" nombreAccesible="Pizza margarita, ½, $120, Te lo asignó AM" descripcion="Elegido"
          porcion="½" parteCentavos={12000} detalle="Te lo asignó AM" soltar={{ nombre: 'Soltar Pizza margarita', alTocar: nada }} />
      </Lista>
    </Telefono>
  ),
};

export const TomadaPorOtraPersona = {
  name: 'Tomada por otra persona',
  parameters: { estado: 'propuesto', origen: OTRO },
  render: () => (
    <Telefono ancho={375} relleno={16}>
      <Lista>
        <FilaDePlato estado="otro" nombre="Guacamole" centavos={12000} detalle="Lo eligieron AM y LP" quienes={<Iniciales de={['AM', 'LP']} />}
          nombreAccesible="Guacamole, $120, Lo eligieron AM y LP" />
        <FilaDePlato estado="otro" nombre="Cerveza" centavos={7500} detalle="Lo eligió otro" nombreAccesible="Cerveza, Lo eligió otro" />
      </Lista>
    </Telefono>
  ),
};

export const PlatoEnCero = {
  name: 'Plato en $0',
  parameters: { estado: 'propuesto', origen: CERO },
  render: () => <Telefono ancho={375} relleno={16}><PlatoVivo nombre="Totopos de cortesía" centavos={0} conDividir={false} /></Telefono>,
};

export const ConLaInformacion = {
  name: 'Con la «i» del consumo',
  parameters: { estado: 'propuesto', origen: INFORMACION },
  render: () => (
    <Telefono ancho={375} relleno={16}>
      <Lista>
        <FilaDePlato estado="libre" nombre="Tacos al pastor" centavos={18500} nombreAccesible="Tacos al pastor, $185" alElegir={nada}
          informacion={{ nombre: 'Ver renglón de Tacos al pastor en el ticket', alTocar: nada }} />
        <FilaDePlato estado="otro" nombre="Guacamole" centavos={12000} detalle="Lo eligió otro" nombreAccesible="Guacamole, Lo eligió otro"
          informacion={{ nombre: 'Ver renglón de Guacamole en el ticket', alTocar: nada }} />
      </Lista>
    </Telefono>
  ),
};

export const CantidadConMasYMenos = {
  name: 'Cantidad con más y menos',
  parameters: { estado: 'propuesto', origen: MAS_Y_MENOS, nota: 'En una unidad, el menos queda apagado.' },
  render: () => <Telefono ancho={375} relleno={16}><Cantidad /></Telefono>,
};
