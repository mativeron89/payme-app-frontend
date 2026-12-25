import { useId, useState, type ReactNode } from 'react';
import { AyudaDeOpcion } from '../../src/components/AyudaDeOpcion';
import { Icon } from '../../src/components/Icon';
import { Telefono, Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Ayuda',
  parameters: {
    descripcion: 'Ayuda (Help hint). El circulito «?» que explica una opción en una burbuja, y el circulito «i» de cada consumo, que muestra su renglón del ticket. Es la misma ayuda que usa la app, sin copiar. Del «i» va sólo el botón, dibujado aquí con el estilo de la app: lo que abre en la app lee la foto del ticket y no se muestra aquí.',
  },
  argTypes: {
    texto: { name: 'explicación', control: 'text' },
  },
};

const nada = () => undefined;

const PREGUNTA = 'D366: en «¿Cómo dividen?» cada opción lleva su «?». El círculo se ve de 22 px y se toca en 44. Al tocarlo abre una burbuja con la explicación, que se cierra con el mismo «?», con la cruz o con Escape.';
const ABIERTA = 'D366: la burbuja se abre arriba de la opción; si arriba no entra, se abre debajo. Al abrirse toma el foco, y por eso aquí se ve con su borde de foco; al cerrarla, el foco vuelve al «?».';
const INFORMACION = 'D947: en cada consumo, un circulito «i» que muestra sólo el recorte del ticket donde aparece. Se toca en 44 px y avisa al lector de pantalla que abre un diálogo.';

const EXPLICACION = 'Cada uno selecciona sus ítems, pero la cuenta se divide en partes iguales.';
const Marco = ({ children, alto }: { children: ReactNode; alto?: number }) => (
  <div style={{ width: '100%', height: alto, overflowY: 'auto', boxSizing: 'border-box', paddingTop: alto ? 120 : 0 }}>{children}</div>
);

// La opción de «¿Cómo dividen?» con su ayuda al lado. El «?» responde.
const Opcion = ({ titulo = 'En partes iguales', texto = EXPLICACION, abierta = false }: { titulo?: string; texto?: string; abierta?: boolean }) => {
  const [ayuda, setAyuda] = useState(abierta);
  const id = useId();
  return (
    <div className="div-opcion">
      <button type="button" className="div-card sel" role="radio" aria-checked="true" onClick={nada}>
        <div className="div-radio" />
        <div className="div-ico">÷</div>
        <div style={{ flex: 1, minWidth: 0 }}><div className="div-title">{titulo}</div></div>
      </button>
      <AyudaDeOpcion id={id} opcion={titulo} texto={texto} abierta={ayuda} onAbrir={() => setAyuda(true)} onCerrar={() => setAyuda(false)} />
    </div>
  );
};
const Consumo = () => (
  <div style={{ position: 'relative', width: '100%', minHeight: 44, display: 'flex', alignItems: 'center', boxSizing: 'border-box', padding: '0 52px 0 14px', borderRadius: 14, background: 'var(--surface)', boxShadow: 'var(--sh-1)', fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 500 }}>
    Tacos al pastor
    <button type="button" className="info-consumo" aria-haspopup="dialog" aria-label="Ver renglón de Tacos al pastor en el ticket" onClick={nada}>
      <Icon name="info" size={18} />
    </button>
  </div>
);

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Las dos ayudas chicas de la app: el «?» de cada opción de «¿Cómo dividen?» (D366) y el «i» de cada consumo (D947).',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="«?» cerrado" estado="propuesto" origen={PREGUNTA} telefono={375} relleno={16}>
        <Marco><Opcion /></Marco>
      </Variante>
      <Variante nombre="«?» con la burbuja abierta" estado="propuesto" origen={ABIERTA} telefono={375} relleno={16}>
        <Marco alto={220}><Opcion abierta /></Marco>
      </Variante>
      <Variante nombre="«i» del consumo" estado="propuesto" origen={INFORMACION} telefono={375} relleno={16}>
        <Consumo />
      </Variante>
    </Variantes>
  ),
};

export const LaPregunta = {
  name: '«?» de una opción',
  tags: ['controles'],
  parameters: { estado: 'propuesto', origen: PREGUNTA, nota: 'Se puede tocar: abre y cierra la burbuja.' },
  args: { texto: EXPLICACION },
  render: ({ texto }: { texto: string }) => <Telefono ancho={375} relleno={16}><Marco alto={220}><Opcion key={texto} texto={texto} /></Marco></Telefono>,
};

export const LaInformacion = {
  name: '«i» del consumo',
  parameters: { estado: 'propuesto', origen: INFORMACION, nota: 'La hoja que abre («Renglón del ticket») no está en el catálogo: necesita la foto de un ticket.' },
  render: () => <Telefono ancho={375} relleno={16}><Consumo /></Telefono>,
};
