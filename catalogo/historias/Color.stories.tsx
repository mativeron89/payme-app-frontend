import { Grupo, Valor, leer } from '../apoyo/Valores';

export default {
  title: 'Fundamentos/Color',
  parameters: {
    descripcion: 'Los colores de la app, con su valor, su variable en los estilos y dónde se ven. El valor se lee de la app al abrir la página.',
  },
};

type Fila = { nombre: string; variables?: string[]; suelto?: string; donde?: string; nota?: string };

const muestra = (color: string) => (
  <span aria-hidden="true" style={{ width: 64, height: 64, borderRadius: 12, background: color, border: '1px solid #cbd5e1' }} />
);
const Lista = ({ filas }: { filas: Fila[] }) => (
  <Grupo>
    {filas.map(({ nombre, variables, suelto, donde, nota }) => {
      const valor = suelto ?? leer(variables?.[0] ?? '');
      return <Valor key={nombre} muestra={muestra(valor)} nombre={nombre} valor={valor} variables={variables} donde={donde} nota={nota} />;
    })}
  </Grupo>
);

const MARCA: Fila[] = [
  { nombre: 'Azul marino', variables: ['--navy', '--action', '--text'], donde: 'Letra, botones y encabezado. Como letra es el color más usado: 2360 veces.', nota: 'Tres variables para el mismo color.' },
  { nombre: 'Turquesa', variables: ['--teal', '--action-2'], donde: 'Logo, Tu mesa y Avisos.', nota: 'Como letra sobre blanco da 2,97 a 1: no llega a 4,5. Para letra va el turquesa oscuro de los enlaces.' },
  { nombre: 'Naranja de marca', variables: ['--brand', '--orange'], donde: 'Botones de Entrar, Crear mesa y Tu mesa (D236, D373 y D945).', nota: 'Con letra blanca encima da 2,96 a 1, por debajo de 4,5. Es un riesgo ya aceptado por Mati: queda a la vista para revisarlo. Con letra azul da 5,58.' },
  { nombre: 'Naranja de Escanear, donde empieza el degradé', variables: ['--escanear-inicio'], donde: 'El círculo de escanear (D694).', nota: 'D1023 lo pasó de #F0703C a #E5602B: el ícono blanco encima pasó de 2,96 a 3,48 a 1.' },
  { nombre: 'Naranja de Escanear, donde termina el degradé', suelto: '#cf4f17', donde: 'El círculo de escanear (D694).', nota: 'D1023 lo deja como estaba.' },
  { nombre: 'Gris de los textos secundarios', variables: ['--text-muted'], donde: 'Texto de apoyo en la mayoría de las pantallas: 1195 veces como letra.', nota: 'D1023 lo pasó de #5B6B82 a #51617A. Sobre blanco da 6,29 a 1.' },
];

const LETRA_FONDOS_Y_BORDES: Fila[] = [
  { nombre: 'Turquesa oscuro, para enlaces', variables: ['--link', '--teal-txt'], donde: 'Enlaces y botones de texto: 292 veces como letra.', nota: 'Sobre blanco da 5,05 a 1. Los estilos lo citan como AF-36, que no es una decisión numerada.' },
  { nombre: 'Naranja para letra', variables: ['--brand-ink', '--orange-txt'], donde: 'Puntos y letra elegida en la barra de abajo, Amigos y Entrar: 49 veces como letra.' },
  { nombre: 'Gris de adorno', variables: ['--text-faint'], donde: 'Letra gris en la mayoría de las pantallas.', nota: 'Los estilos de la app lo reservan para adornos, no para datos.' },
  { nombre: 'Fondo de la pantalla', variables: ['--bg'], donde: 'Fondos: pantalla, botones y notas.' },
  { nombre: 'Blanco de tarjetas y hojas', variables: ['--surface', '--white'] },
  { nombre: 'Borde suave', variables: ['--border'], donde: 'Viajes, Más y Amigos.', nota: 'Sobre blanco da 1,22 a 1: casi no se ve.' },
  { nombre: 'Borde de campos', variables: ['--border-control'], donde: 'Campos de Entrar, Viajes y Crear mesa.', nota: 'Sobre blanco da 3,51 a 1: llega a 3, el mínimo para bordes.' },
  { nombre: 'Blanco sobre azul', variables: ['--on-dark'] },
];

const ESTADOS: Fila[] = [
  { nombre: 'Peligro', variables: ['--danger'], donde: 'Deudas y errores en Viaje, Inicio y Mesa (D245).' },
  { nombre: 'Fondo de peligro', variables: ['--danger-tint', '--danger-l'], donde: 'Errores y avisos (D181 y D240).' },
  { nombre: 'Éxito', variables: ['--success'], donde: 'Ticket, Amigos y Crear mesa.' },
  { nombre: 'Fondo de éxito', variables: ['--success-tint', '--green-l'] },
  { nombre: 'Aviso', variables: ['--warning'], donde: 'Entrar, Elige tu usuario y Mesa.' },
  { nombre: 'Fondo de aviso', variables: ['--warning-tint'], donde: 'Entrar, Viajes y Mesa.' },
  { nombre: 'Información', variables: ['--info'], donde: 'Viaje, Viajes y Amigos.' },
  { nombre: 'Fondo de información', variables: ['--info-tint'], donde: 'Avisos y Solicitudes.' },
];

const PARECIDOS: Fila[] = [
  { nombre: 'Naranja de puntos', suelto: '#f25c25', donde: 'Barra de abajo, Amigos y Entrar.' },
  { nombre: 'Verde azulado', suelto: '#0f766e', donde: 'Viaje, Viajes y Amigos.', nota: 'Uno de los seis colores de viaje.' },
  { nombre: 'Turquesa más oscuro', suelto: '#086468', donde: 'Viaje, Viajes y Amigos.' },
  { nombre: 'Celeste', variables: ['--teal-l'], donde: 'Avisos y Solicitudes.', nota: 'Casi igual al fondo de información.' },
  { nombre: 'Rojo oscuro', suelto: '#9b3a26', donde: 'Tu mesa, Tutorial y Cerrar mesa (D181).' },
  { nombre: 'Rojo más oscuro', suelto: '#991b1b', donde: 'Tu mesa, Tutorial y Cerrar mesa.' },
  { nombre: 'Rojo vivo', variables: ['--red'], donde: 'Tu mesa, Tutorial y Cerrar mesa.' },
  { nombre: 'Rosa', suelto: '#fdecea', donde: 'Errores y avisos.' },
  { nombre: 'Rosa claro', variables: ['--red-l'], donde: 'Errores y avisos.' },
  { nombre: 'Naranja claro', variables: ['--brand-soft', '--orange-l'], donde: 'Errores y avisos.' },
  { nombre: 'Marrón oscuro', suelto: '#7c2d12', donde: 'Entrar, Elige tu usuario y Mesa.' },
  { nombre: 'Amarillo', suelto: '#fef3c7', donde: 'Entrar, Viajes y Mesa.' },
  { nombre: 'Verde', variables: ['--green'], donde: 'Ticket, Amigos y Crear mesa.' },
  { nombre: 'Verde para compartir por mensaje', variables: ['--channel-whatsapp'], donde: 'Ticket, Amigos y Crear mesa.' },
  { nombre: 'Gris de letra', variables: ['--gray-txt'], donde: 'Letra gris en la mayoría de las pantallas.' },
  { nombre: 'Gris de letra, más oscuro', variables: ['--gray-d'], donde: 'Letra gris en la mayoría de las pantallas.' },
  { nombre: 'Gris claro de borde', variables: ['--gray-b'], donde: 'Viajes, Más y Amigos.', nota: 'Es el de las flechas de Grupos: sobre blanco da 1,48 a 1.' },
  { nombre: 'Gris claro de fondo', variables: ['--gray-l'], donde: 'Fondos: pantalla, botones y notas.' },
  { nombre: 'Fondo alterno', variables: ['--surface-2'], donde: 'Fondos: pantalla, botones y notas.' },
];

export const Marca = {
  name: 'Marca',
  parameters: {
    estado: 'elegido',
    origen: 'D1023 (28/11/2026): «Sí, Hoy afinada». Conserva sin cambios el azul marino, el turquesa y el naranja de marca, y afina el naranja de Escanear y el gris de los textos secundarios.',
  },
  render: () => <Lista filas={MARCA} />,
};

export const LetraFondosYBordes = {
  name: 'Letra, fondos y bordes',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 19 y variables de la app: los colores que la app usa para letra, fondo y borde. D1023 conserva los colores de la app sin nombrar estos uno por uno.',
  },
  render: () => <Lista filas={LETRA_FONDOS_Y_BORDES} />,
};

export const Estados = {
  name: 'Estados',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 19 y variables de la app: un color de letra y un fondo claro para cada estado. Hay decisión sobre piezas que los usan (D245, D181 y D240), no sobre cada valor.',
  },
  render: () => <Lista filas={ESTADOS} />,
};

export const ParecidosYSinVariable = {
  name: 'Parecidos y sin variable',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 19: la app tiene 65 colores distintos a la vista. Estos se parecen a otro que ya tiene variable, o están escritos a mano en los estilos. Quedan a la vista para decidir cuáles se unifican.',
  },
  render: () => <Lista filas={PARECIDOS} />,
};
