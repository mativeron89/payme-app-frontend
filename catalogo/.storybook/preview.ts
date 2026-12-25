// El catálogo se ve como la app: sus mismas hojas y sus mismas letras (las dos
// familias las declara la hoja global). Primero las dos que la app carga al
// arrancar; después, las de cada pantalla y componente.
import '../../src/styles/global.css';
import '../../src/styles/ux-ui-hojas.css';
import '../apoyo/hojasDeLaApp';
import '../apoyo/catalogo.css';

// El build de la app deja su versión en esta constante y algunos componentes
// reales la leen al cargarse. El catálogo no es la app: lo dice aquí.
(globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ = 'catálogo';

export default {
  parameters: {
    layout: 'fullscreen',
    options: {
      storySort: {
        order: ['Catálogo', 'Ratificado', 'Por ratificar', [
          '1 · Elegido por Mati',
          ['Botón principal', 'Botón secundario', 'Botón de peligro', 'Encabezado con saludo', 'Encabezado con flecha'],
          '2 · Como está hoy',
        ]],
      },
    },
  },
};
