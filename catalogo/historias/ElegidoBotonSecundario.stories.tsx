import { Boton } from '../../src/piezas/Boton';
import { EstadosDeBoton } from '../apoyo/EstadosDeBoton';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/1 · Elegido por Mati/Botón secundario' };

export const Elegido = () => (
  <Familia
    titulo="Botón secundario"
    nota="Mati, 25/12: «Relieve en todos.» Blanco, con borde y labio grises. Las mismas medidas que el principal. Contraste de la letra: 16,52 a 1."
  >
    <Muestra n={1} nombre="Elegido" decision="«Relieve en todos.»">
      <Boton variante="secundario">Revisar tickets</Boton>
    </Muestra>
    <Muestra n={2} nombre="Sobre una hoja blanca" decision="«Relieve en todos.»" fondo="#fff">
      <Boton variante="secundario">Revisar tickets</Boton>
    </Muestra>
    <Muestra n={3} nombre="Al lado del principal" decision="«Relieve en todos.»" fondo="#fff">
      <div style={{ display: 'flex', gap: 8 }}>
        <Boton variante="secundario">Copiar link</Boton>
        <Boton variante="principal">Invitar amigos</Boton>
      </div>
    </Muestra>
    <EstadosDeBoton variante="secundario" texto="Revisar tickets" desde={4} />
  </Familia>
);
