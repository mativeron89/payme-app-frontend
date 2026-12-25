import ratificadas from '../ratificadas.json';

export default { title: 'Catálogo' };

// Una pieza por archivo. La portada no es una pieza.
const piezas = Object.keys(import.meta.glob(['./*.stories.tsx', '!./Portada.stories.tsx']));
const cuenta = (prefijo: string) => piezas.filter(ruta => ruta.startsWith('./' + prefijo)).length;
const elegidas = cuenta('Elegido');
const deHoy = cuenta('Hoy');
const sueltas = piezas.length - ratificadas.length - elegidas - deHoy;
const secciones = [
  ['Ratificado', ratificadas.length, 'Piezas que Mati vio aquí y aprobó. Lo que no está en esta sección no se usa en pantallas nuevas.'],
  ['Elegido por Mati', elegidas, 'Lo que ya eligió, armado como pieza de la app. Falta que lo vea aquí para ratificarlo.'],
  ['Como está hoy', deHoy, 'Una página por familia, con todos los formatos que la app tiene hoy, para elegir uno.'],
] as const;

export const Portada = () => (
  <main lang="es" style={{ maxWidth: 560, margin: 'auto', padding: '42px 24px' }}>
    <h1 style={{ fontSize: 28, fontWeight: 800 }}>Catálogo de diseño</h1>
    {secciones.map(([nombre, cantidad, explicacion]) => (
      <section key={nombre} style={{ marginTop: 24 }}>
        <h2 className="title-card-title">{nombre} · {cantidad}</h2>
        <p style={{ marginTop: 6, fontFamily: 'var(--font-body)' }}>{explicacion}</p>
      </section>
    ))}
    {sueltas > 0 && (
      <p style={{ marginTop: 24, fontFamily: 'var(--font-body)' }}>
        Además, por ratificar fuera de esas secciones: {sueltas}.
      </p>
    )}
  </main>
);
