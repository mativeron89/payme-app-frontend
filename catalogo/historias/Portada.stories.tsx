import ratificadas from '../ratificadas.json';

export default { title: 'Catálogo' };

// Una pieza por archivo. La portada no es una pieza.
const piezas = import.meta.glob(['./*.stories.tsx', '!./Portada.stories.tsx']);
const pendientes = Object.keys(piezas).length - ratificadas.length;

export const Portada = () => (
  <main lang="es" style={{ maxWidth: 560, margin: 'auto', padding: '42px 24px' }}>
    <h1 style={{ fontSize: 28, fontWeight: 800 }}>Catálogo de diseño</h1>
    <section style={{ marginTop: 32 }}>
      <h2 className="title-card-title">Ratificado · {ratificadas.length}</h2>
      <p style={{ marginTop: 6, fontFamily: 'var(--font-body)' }}>
        Piezas que Mati vio y aprobó para usar en la app.
      </p>
    </section>
    <section style={{ marginTop: 24 }}>
      <h2 className="title-card-title">Por ratificar · {pendientes}</h2>
      <p style={{ marginTop: 6, fontFamily: 'var(--font-body)' }}>
        Ejemplos que esperan su revisión. Elegí uno en el menú para verlo.
      </p>
    </section>
  </main>
);
