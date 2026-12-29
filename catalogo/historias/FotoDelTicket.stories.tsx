import { useEffect, useState, type ReactNode } from 'react';
import { FotosAlVolver, type FotoAlVolver } from '../../src/components/FotosAlVolver';
import { Telefono, Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Foto del ticket',
  parameters: {
    descripcion: 'Foto del ticket (Ticket photo). Lo que se ve al volver de la cámara: la foto grande, las miniaturas numeradas, el «+» para sacar otra y el check para seguir, hasta cuatro fotos por ticket. Es la misma pantalla que usa la app, sin copiar. Las fotos de aquí son dibujos: un papel con renglones.',
  },
  argTypes: {
    cantidad: { name: 'fotos sacadas', control: { type: 'number', min: 1, max: 4 } },
  },
};

const nada = () => undefined;

const UNA = 'D547 y D935: al volver de la cámara se ve la foto grande, su miniatura numerada abajo a la izquierda y, a la derecha, el «+» circular junto al check. D935 cambió el texto «Sacar otra» por el «+».';
const VARIAS = 'D486: hasta cuatro fotos por ticket, en el orden en que se sacaron. Cada miniatura lleva su número y, al tocarla, abre la foto en grande con «Quitar esta foto».';
const TOPE = 'D486: con cuatro fotos el «+» se apaga y la pantalla dice «Ya tienes 4 fotos, el máximo por ticket.».';
const AVISO = 'Cuando una foto no se pudo usar, la pantalla avisa cuál y pide quitarla y sacar otra. El aviso se anuncia al lector de pantalla. Sin decisión encontrada sobre este texto.';

// Un ticket dibujado: un papel con renglones. Ninguna foto real.
function dibujarTicket(ancho: number, alto: number, renglones: number): string {
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const c = lienzo.getContext('2d');
  if (!c) return '';
  c.fillStyle = '#f7f5ef';
  c.fillRect(0, 0, ancho, alto);
  c.fillStyle = '#8a8f98';
  c.fillRect(ancho * 0.3, alto * 0.06, ancho * 0.4, alto * 0.025);
  for (let i = 0; i < renglones; i += 1) {
    const y = alto * 0.16 + i * ((alto * 0.68) / renglones);
    c.fillStyle = '#b6bac2';
    c.fillRect(ancho * 0.1, y, ancho * (0.36 + ((i * 7) % 5) * 0.05), alto * 0.014);
    c.fillStyle = '#8a8f98';
    c.fillRect(ancho * 0.76, y, ancho * 0.14, alto * 0.014);
  }
  c.fillStyle = '#5b606a';
  c.fillRect(ancho * 0.1, alto * 0.9, ancho * 0.24, alto * 0.02);
  c.fillRect(ancho * 0.7, alto * 0.9, ancho * 0.2, alto * 0.02);
  return lienzo.toDataURL('image/png');
}

// La pantalla ocupa todo el teléfono: este marco le da el alto.
const Pantalla = ({ children }: { children: ReactNode }) => (
  <div style={{ display: 'flex', width: '100%', height: 600 }}>{children}</div>
);

// Las fotos responden: el «+» suma una, hasta cuatro, y cada miniatura se abre y se quita.
const AlVolver = ({ cantidad = 1, aviso = null }: { cantidad?: number; aviso?: number | null }) => {
  const [fotos, setFotos] = useState<FotoAlVolver[]>([]);
  useEffect(() => {
    setFotos(Array.from({ length: cantidad }, (_, i) => ({
      id: i + 1, miniatura: dibujarTicket(88, 104, 5 + i), vista: dibujarTicket(360, 560, 9 + i * 2),
    })));
  }, [cantidad]);
  const sumar = () => setFotos(antes => {
    const id = antes.reduce((mayor, f) => Math.max(mayor, f.id), 0) + 1;
    return [...antes, { id, miniatura: dibujarTicket(88, 104, 4 + id), vista: dibujarTicket(360, 560, 8 + id * 2) }];
  });
  return (
    <Pantalla>
      <FotosAlVolver fotos={fotos} previas={0} max={4} aviso={aviso} titulo="Escanea el ticket"
        onSacarOtra={sumar} onListo={nada} onQuitar={id => setFotos(antes => antes.filter(f => f.id !== id))} onSalir={nada} />
    </Pantalla>
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'La pantalla al volver de la cámara (D547 y D935), con una foto, con varias y con el tope de cuatro (D486). El «+» y las miniaturas se pueden tocar.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con una foto" estado="propuesto" origen={UNA} telefono={375}>
        <AlVolver />
      </Variante>
      <Variante nombre="Con varias fotos" estado="propuesto" origen={VARIAS} telefono={375}>
        <AlVolver cantidad={3} />
      </Variante>
      <Variante nombre="Con el tope de cuatro" estado="propuesto" origen={TOPE} telefono={375}>
        <AlVolver cantidad={4} />
      </Variante>
      <Variante nombre="Con una foto que no se pudo usar" estado="propuesto" origen={AVISO} telefono={375}>
        <AlVolver cantidad={2} aviso={2} />
      </Variante>
    </Variantes>
  ),
};

export const ConFotos = {
  name: 'Con fotos',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: UNA, nota: 'Al tocar una miniatura se abre la foto en grande, con «Quitar esta foto» y el botón para volver. Escape la cierra.' },
  args: { cantidad: 1 },
  render: ({ cantidad }: { cantidad: number }) => <Telefono ancho={375}><AlVolver key={cantidad} cantidad={Math.min(4, Math.max(1, cantidad))} /></Telefono>,
};

export const ConElTopeDeCuatro = {
  name: 'Con el tope de cuatro',
  parameters: { estado: 'propuesto', origen: TOPE },
  render: () => <Telefono ancho={375}><AlVolver cantidad={4} /></Telefono>,
};

export const ConUnaFotoQueNoSePudoUsar = {
  name: 'Con una foto que no se pudo usar',
  parameters: { estado: 'propuesto', origen: AVISO },
  render: () => <Telefono ancho={375}><AlVolver cantidad={2} aviso={2} /></Telefono>,
};
