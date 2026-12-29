import { Grupo, Valor, leer } from '../apoyo/Valores';

export default {
  title: 'Fundamentos/Letra',
  parameters: {
    descripcion: 'Las letras de la app, sus tamaños y sus grosores, con su variable en los estilos y dónde se ven.',
  },
};

const FRASE = 'Tu mesa está lista';
const pie = { marginTop: 4, fontFamily: 'var(--font-body)', fontSize: 13, lineHeight: 1.45, color: '#334155' } as const;
const caja = { padding: '12px 14px', border: '1px solid #cbd5e1', borderRadius: 14, background: '#fff', overflow: 'hidden' } as const;

// Un renglón escrito con el tamaño o el grosor que se muestra, y debajo qué es.
const Renglon = ({ tamano, grosor, familia = 'var(--font-display)', children, texto = FRASE }: {
  tamano: number | string; grosor: number; familia?: string; children: string; texto?: string;
}) => (
  <div style={caja}>
    <div style={{ fontFamily: familia, fontSize: tamano, fontWeight: grosor, lineHeight: 1.2, color: 'var(--text)' }}>{texto}</div>
    <p style={pie}>{children}</p>
  </div>
);
const aa = (familia: string) => (
  <span aria-hidden="true" style={{ fontFamily: familia, fontSize: 40, fontWeight: 700, lineHeight: 1, color: 'var(--text)' }}>Aa</span>
);
const sinPx = (variable: string) => leer(variable).replace('px', '');

// Los seis tamaños con variable: qué es cada uno según los estilos de la app y
// cuántas veces aparece ese tamaño según el inventario.
const CON_VARIABLE: [string, number, string][] = [
  ['--fs-display', 800, 'El importe grande. Menos de 80 veces.'],
  ['--fs-h1', 800, 'Título de pantalla. Menos de 80 veces.'],
  ['--fs-h2', 700, 'Título de tarjeta y de sección. 227 veces.'],
  ['--fs-body', 400, 'El texto. Es el tamaño más usado: 1613 veces.'],
  ['--fs-sm', 500, 'Texto de apoyo. 927 veces.'],
  ['--fs-xs', 700, 'Etiquetas. 541 veces.'],
];
// Los otros diecisiete tamaños a la vista, con una pantalla donde aparece cada uno.
const SIN_VARIABLE: [number, string][] = [
  [34, 'Entrar · el logo.'], [32, 'Crear mesa · el total de los consumos.'], [26, 'Crear mesa · el código.'],
  [24, 'Evolución · los totales.'], [22, 'Mesas · el título de la pantalla (D285). 117 veces.'], [19, 'Contraseña nueva.'],
  [18, 'Inicio · el viaje.'], [17, 'Viaje · Ticket.'], [16.5, 'Entrar · el botón.'], [15.5, 'Crear mesa · ¿Cómo dividen?'],
  [15, 'Botones. 502 veces. Es también la letra de los botones de Componentes › Botón.'], [14.5, 'Mesa · Mi parte.'],
  [13.5, 'Entrar · los enlaces.'], [13, 'Botones chicos. 122 veces.'], [12.5, 'Entrar · el rótulo de un campo.'], [11.5, 'Términos.'],
  [11, 'Crear mesa · ¿Cuántos son?'],
];
const GROSORES: [number, number][] = [[700, 1914], [400, 1174], [600, 738], [800, 510], [500, 147]];
const IMPORTES = ['$183.39', '$840.00', '$2,250.00', '$5,445.00'];

export const Familias = {
  name: 'Familias',
  parameters: {
    estado: 'elegido',
    origen: 'D1023 (28/11/2026): «Sí, Hoy afinada». Conserva sin cambios las dos letras de la app.',
  },
  render: () => (
    <Grupo>
      <Valor muestra={aa('var(--font-display)')} nombre="Plus Jakarta Sans" variables={['--font-display']} donde="Títulos, botones e importes." />
      <Valor muestra={aa('var(--font-body)')} nombre="DM Sans" variables={['--font-body']} donde="El texto." />
    </Grupo>
  ),
};

export const Importes = {
  name: 'Importes',
  parameters: {
    estado: 'elegido',
    origen: 'D1023 (28/11/2026): todos los importes de dinero van en Plus Jakarta Sans con números tabulares, para que las cifras queden alineadas en columna.',
    nota: 'DM Sans, la letra del texto, no trae números tabulares: por eso los importes no van en ella.',
  },
  render: () => (
    <div style={{ ...caja, width: 240, maxWidth: '100%' }}>
      {IMPORTES.map(importe => (
        <div
          key={importe}
          style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, fontVariantNumeric: 'tabular-nums', textAlign: 'right', color: 'var(--text)' }}
        >
          {importe}
        </div>
      ))}
    </div>
  ),
};

export const Tamanos = {
  name: 'Tamaños',
  parameters: {
    estado: 'propuesto',
    origen: 'Variables de la app e inventario 20: seis tamaños con variable y 23 a la vista. El límite de seis está en el sistema de diseño, que sigue pendiente del OK completo de Mati.',
  },
  render: () => (
    <div>
      <Grupo titulo="Con variable: 6">
        {CON_VARIABLE.map(([variable, grosor, que]) => (
          <Renglon key={variable} tamano={`var(${variable})`} grosor={grosor}>{sinPx(variable) + ' · ' + variable + ' · ' + que}</Renglon>
        ))}
      </Grupo>
      <Grupo titulo="A la vista y sin variable: 17">
        {SIN_VARIABLE.map(([tamano, donde]) => (
          <Renglon key={tamano} tamano={tamano} grosor={700}>{String(tamano).replace('.', ',') + ' · ' + donde}</Renglon>
        ))}
      </Grupo>
    </div>
  ),
};

export const Grosores = {
  name: 'Grosores',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 20: cinco grosores a la vista, con las veces que aparece cada uno. Ninguno tiene variable.',
  },
  render: () => (
    <Grupo>
      {GROSORES.map(([grosor, veces]) => (
        <Renglon key={grosor} tamano={20} grosor={grosor}>{grosor + ' · ' + veces + ' veces'}</Renglon>
      ))}
    </Grupo>
  ),
};

export const OtrasLetras = {
  name: 'Otras letras',
  parameters: {
    estado: 'propuesto',
    origen: 'Variables de la app e inventario 20: una letra monoespaciada sólo para los códigos de mesa. Además, Arial aparece en 23 lugares que no tienen estilo propio.',
  },
  render: () => (
    <Grupo>
      <Valor muestra={aa('var(--font-mono)')} nombre="Monoespaciada" variables={['--font-mono']} donde="Crear mesa · el código (PA-9910)." />
      <Valor muestra={aa('Arial')} nombre="Arial" valor="Arial" donde="23 lugares sin estilo propio." />
    </Grupo>
  ),
};
