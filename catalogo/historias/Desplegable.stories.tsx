import { useState, type ReactNode } from 'react';
import { Desplegable } from '../../src/piezas/Desplegable';
import { FichasDeIniciales } from '../../src/piezas/FichasDeIniciales';
import { Telefono, Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Desplegable',
  parameters: {
    descripcion: 'Desplegable (Disclosure). Un título que abre y cierra lo que tiene debajo: las secciones de la mesa y los meses del historial. Es una pieza nueva con las medidas de los dos desplegables de la app.',
  },
  argTypes: {
    titulo: { name: 'título', control: 'text' },
    resumen: { name: 'resumen', control: 'text' },
  },
};

const SECCION = 'D469: en la pantalla de la mesa van tres desplegables, cerrados de entrada: «Quiénes están en la mesa», «Solicitudes para unirse» y «Tus consumos». D369 dejó «Tus consumos» sin subtítulo.';
const RESUMEN = 'El mismo desplegable con un segundo renglón que resume lo que hay adentro, como «Solicitudes para unirse» y «Tu parte». El renglón ocupa su lugar aunque esté vacío, para que nada se mueva al llegar el dato.';
const MES = 'D1062: en Mesas los meses del historial se pueden desplegar. Es el título del mes, en mayúsculas, con la flecha a la derecha; abre el mes en curso y los demás quedan cerrados.';

const Ancho = ({ children }: { children: ReactNode }) => <div style={{ width: '100%' }}>{children}</div>;
const Texto = ({ children }: { children: ReactNode }) => (
  <p style={{ margin: 0, padding: '0 0 4px', fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--text-muted)' }}>{children}</p>
);
const QUIENES = [
  { iniciales: 'Tú', orden: 0, tu: true, estado: 'Ya elegiste', nombre: 'Tú, Ya elegiste' },
  { iniciales: 'LP', orden: 1, estado: 'Ya eligió', nombre: 'LP, Ya eligió' },
  { iniciales: 'JR', orden: 2, estado: 'Falta elegir', nombre: 'JR, Falta elegir' },
];

// Los desplegables responden: se abren y se cierran al tocar el título.
const Seccion = ({ titulo, resumen, abierta = false, children }: { titulo: string; resumen?: string; abierta?: boolean; children: ReactNode }) => {
  const [abierto, setAbierto] = useState(abierta);
  return (
    <Ancho>
      <Desplegable titulo={titulo} resumen={resumen} abierto={abierto} alAlternar={() => setAbierto(!abierto)}>{children}</Desplegable>
    </Ancho>
  );
};
const Mes = ({ nombre, abierto: deEntrada = false, children }: { nombre: string; abierto?: boolean; children: ReactNode }) => {
  const [abierto, setAbierto] = useState(deEntrada);
  return <Desplegable forma="mes" titulo={nombre} abierto={abierto} alAlternar={() => setAbierto(!abierto)}>{children}</Desplegable>;
};
const Meses = () => (
  <Ancho>
    <Mes nombre="Diciembre 2026" abierto><Texto>Las mesas de diciembre.</Texto></Mes>
    <Mes nombre="Noviembre 2026"><Texto>Las mesas de noviembre.</Texto></Mes>
    <Mes nombre="Octubre 2026"><Texto>Las mesas de octubre.</Texto></Mes>
  </Ancho>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Los dos desplegables de la app: las secciones de la mesa (D469) y los meses del historial de Mesas (D1062). Todos se pueden tocar.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Sección cerrada" estado="propuesto" origen={SECCION} telefono={375} relleno={16}>
        <Seccion titulo="Tus consumos"><Texto>Los platos que elegiste.</Texto></Seccion>
      </Variante>
      <Variante nombre="Sección abierta" estado="propuesto" origen={SECCION} telefono={375} relleno={16}>
        <Seccion titulo="Quiénes están en la mesa" abierta>
          <FichasDeIniciales personas={QUIENES} />
        </Seccion>
      </Variante>
      <Variante nombre="Sección con resumen" estado="propuesto" origen={RESUMEN} telefono={375} relleno={16}>
        <Seccion titulo="Solicitudes para unirse" resumen="2 personas esperan"><Texto>Las solicitudes pendientes.</Texto></Seccion>
      </Variante>
      <Variante nombre="Meses del historial" estado="propuesto" origen={MES} telefono={375} relleno={16}>
        <Meses />
      </Variante>
    </Variantes>
  ),
};

export const SeccionDeLaMesa = {
  name: 'Sección de la mesa',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: SECCION, nota: 'El título es un botón que dice si está abierto; el lector de pantalla nombra la sección por su título.' },
  args: { titulo: 'Tus consumos', resumen: '' },
  render: ({ titulo, resumen }: { titulo: string; resumen: string }) => (
    <Telefono ancho={375} relleno={16}>
      <Seccion key={titulo + resumen} titulo={titulo} resumen={resumen || undefined}><Texto>Lo que guarda «{titulo}».</Texto></Seccion>
    </Telefono>
  ),
};

export const SeccionConResumen = {
  name: 'Sección con resumen',
  parameters: { estado: 'propuesto', origen: RESUMEN },
  render: () => <Telefono ancho={375} relleno={16}><Seccion titulo="Tu parte" resumen="$277.50" abierta><Texto>El detalle de tu parte.</Texto></Seccion></Telefono>,
};

export const MesesDelHistorial = {
  name: 'Meses del historial',
  parameters: { estado: 'propuesto', origen: MES },
  render: () => <Telefono ancho={375} relleno={16}><Meses /></Telefono>,
};
