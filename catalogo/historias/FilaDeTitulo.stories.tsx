import { FilaDeTitulo } from '../../src/components/TarjetaDeTitulo';

export default { title: 'Inventario anterior/Fila de título' };

export const Ejemplo = () => (
  <div style={{ width: 390, paddingTop: 84, margin: 'auto' }}>
    <div className="title-card">
      <FilaDeTitulo icono="engranaje">
        <h1 className="title-card-title">Configuración</h1>
      </FilaDeTitulo>
    </div>
  </div>
);
