import { FichasDeIniciales, type FichaDePersona } from '../../src/piezas/FichasDeIniciales';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Fichas de iniciales',
  parameters: {
    descripcion: 'Fichas de iniciales (Initials chips). Quién está en la mesa y quién ya eligió, sólo con iniciales: nunca el nombre completo ni lo que paga cada persona. Es una pieza nueva con las medidas de las fichas de la app y los colores del Avatar de la librería.',
  },
  argTypes: {
    eligieron: { name: 'cuántos ya eligieron', control: { type: 'number', min: 0, max: 4 } },
    faltan: { name: 'lugares sin ocupar', control: { type: 'number', min: 0, max: 6 } },
    resto: { name: 'personas de más', control: { type: 'number', min: 0, max: 40 } },
  },
};

const EN_EL_PLATO = 'D628 y D639: debajo de cada plato, las iniciales de quien lo eligió, visibles sólo para los de la mesa. Inventario 12, n.º 9, «Fichas redondas» (36 usos en 11 capturas).';
const EN_LA_MESA = 'D1037 y D1038: mientras los pagos estén apagados, cada ficha dice «Ya eligió» o «Falta elegir», por consumo y en partes iguales. Con pagos dirá «Pagó» o «Falta pagar».';
const TU = 'D1056: la ficha de quien mira dice «Tú», con borde y sin relleno, y su estado se lee «Ya elegiste» o «Te falta elegir».';
const REPETIDAS = 'D1081: dos personas con las mismas iniciales se distinguen por el color y por el orden de llegada. El color sale del orden, no del nombre.';
const FALTAN = 'Los lugares que todavía nadie ocupó van con «?» y borde punteado; pasado el tope que entra en el renglón, «+N» resume el resto. Sin decisión encontrada sobre este formato.';

// Los textos llegan ya traducidos: aquí, los de la app en español.
const persona = (iniciales: string, orden: number, eligio?: boolean, tu = false): FichaDePersona => {
  if (eligio === undefined) return { iniciales: tu ? 'Tú' : iniciales, orden, tu };
  const estado = tu ? (eligio ? 'Ya elegiste' : 'Te falta elegir') : (eligio ? 'Ya eligió' : 'Falta elegir');
  return { iniciales: tu ? 'Tú' : iniciales, orden, tu, estado, nombre: (tu ? 'Tú' : iniciales) + ', ' + estado };
};
const LETRAS = ['AM', 'LP', 'JR', 'CS'];
const mesaCon = (eligieron: number, desde = 0) => LETRAS.slice(desde).map((letras, i) => persona(letras, i + desde, i + desde < eligieron, i + desde === 0));
const restoDe = (cantidad: number) => 'y ' + cantidad + ' más';

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Las fichas de la app en sus dos usos: debajo de un plato (D628 y D639) y en la lista de la mesa, con el estado de cada persona (D1037, D1038 y D1056). Cada celda lleva su rótulo.',
  },
  render: () => (
    <Variantes columna={320}>
      <Variante nombre="En el plato" estado="propuesto" origen={EN_EL_PLATO}>
        <FichasDeIniciales personas={[persona('LP', 1), persona('JR', 2)]} />
      </Variante>
      <Variante nombre="En el plato, con «Tú» y más personas" estado="propuesto" origen={TU}>
        <FichasDeIniciales personas={[persona('AM', 0, undefined, true), persona('LP', 1)]} resto={3} />
      </Variante>
      <Variante nombre="En la mesa: «Ya eligió» y «Falta elegir»" estado="propuesto" origen={EN_LA_MESA}>
        <FichasDeIniciales personas={mesaCon(2, 1)} />
      </Variante>
      <Variante nombre="En la mesa, con «Tú»" estado="propuesto" origen={TU}>
        <FichasDeIniciales personas={mesaCon(2)} />
      </Variante>
      <Variante nombre="Cuando te falta elegir" estado="propuesto" origen={TU}>
        <FichasDeIniciales personas={mesaCon(0).slice(0, 2)} />
      </Variante>
      <Variante nombre="Iniciales repetidas" estado="propuesto" origen={REPETIDAS}>
        <FichasDeIniciales personas={[persona('AM', 1, true), persona('AM', 2, false)]} />
      </Variante>
      <Variante nombre="Con lugares sin ocupar y personas de más" estado="propuesto" origen={FALTAN}>
        <FichasDeIniciales personas={mesaCon(1).slice(0, 2)} faltan={2} resto={4} nombreDelResto={restoDe(4)} />
      </Variante>
    </Variantes>
  ),
};

export const EnElPlato = {
  name: 'En el plato',
  parameters: { estado: 'propuesto', origen: EN_EL_PLATO, nota: 'Debajo del plato las fichas son sólo dibujo: el texto de al lado («Lo eligieron LP y JR») es lo que lee el lector de pantalla.' },
  render: () => <FichasDeIniciales personas={[persona('LP', 1), persona('JR', 2)]} />,
};

export const EnLaMesa = {
  name: 'En la mesa',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: EN_LA_MESA, nota: 'Cada ficha se lee completa: «LP, Ya eligió».' },
  args: { eligieron: 2, faltan: 0, resto: 0 },
  render: ({ eligieron, faltan, resto }: { eligieron: number; faltan: number; resto: number }) => (
    <FichasDeIniciales personas={mesaCon(eligieron)} faltan={faltan} resto={resto} nombreDelResto={restoDe(resto)} />
  ),
};

export const InicialesRepetidas = {
  name: 'Iniciales repetidas',
  parameters: { estado: 'propuesto', origen: REPETIDAS },
  render: () => <FichasDeIniciales personas={[persona('AM', 1, true), persona('AM', 2, false)]} />,
};
