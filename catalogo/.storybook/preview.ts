// El catálogo se ve como la app: sus mismas hojas y sus mismas letras (las dos
// familias las declara la hoja global). Primero las que la app carga al
// arrancar, en su orden; después, las de cada pantalla y componente.
import '../../src/styles/global.css';
import '../../src/styles/crear-cuenta.css';
import '../../src/styles/ux-ui-hojas.css';
import '../apoyo/hojasDeLaApp';
import '../apoyo/catalogo.css';
import { conRotulo } from '../apoyo/Rotulo';

// El build de la app deja su versión en esta constante y algunos componentes
// reales la leen al cargarse. El catálogo no es la app: lo dice aquí.
(globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ = 'catálogo';

export default {
  // Arriba de cada historia de la librería, su estado y de dónde sale.
  decorators: [conRotulo],
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: false, disableSaveFromUI: true },
    actions: { disable: true },
    interactions: { disable: true },
    options: {
      storySort: {
        order: [
          'Catálogo',
          'Fundamentos', ['Color', 'Letra', 'Espacios y esquinas', 'Íconos'],
          'Componentes', [
            'Botón', 'Botón de ícono', 'Casilla', 'Radio', 'Interruptor', 'Campo', 'Etiqueta', 'Aviso', 'Pestañas', 'Avatar',
            'Importe', 'Carga', 'Segmentos', 'Opción con tilde', 'Círculo de elegir', 'Punto de novedad',
          ],
          'Compuestos', [
            'Encabezado', 'Encabezado de flujo', 'Tarjeta de título', 'Tarjeta', 'Fila de lista', 'Fila de plato',
            'Fichas de iniciales', 'Desplegable', 'Ayuda', 'Hoja', 'Foto del ticket', 'Barra de abajo', 'Estado vacío',
            'Selector de propina',
          ],
        ],
      },
    },
  },
};
