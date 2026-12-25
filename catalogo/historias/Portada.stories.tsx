import ratificadas from '../ratificadas.json';

export default { title: 'Catálogo' };

// Lo que hay en el catálogo se cuenta de las propias historias: cada una
// declara su grupo en el título y su estado en `parameters.estado`.
type Historia = { name?: string; parameters?: { estado?: string } };
const modulos = import.meta.glob<Record<string, Historia> & { default: { title: string } }>(
  ['./*.stories.tsx', '!./Portada.stories.tsx'], { eager: true },
);
const componentes = Object.values(modulos).map(({ default: meta, ...historias }) => {
  const [grupo, nombre] = meta.title.split('/') as [string, string];
  // La grilla «Todas las variantes» repite lo que muestran las demás: no se cuenta.
  const estados = Object.values(historias).filter(h => h.name !== 'Todas las variantes').map(h => h.parameters?.estado);
  const cuenta = (estado: string) => estados.filter(e => e === estado).length;
  return { grupo, nombre, aprobadas: cuenta('aprobado'), elegidas: cuenta('elegido'), propuestas: cuenta('propuesto') };
});
const GRUPOS = [
  ['Fundamentos', 'Color, letra, espacios, esquinas, sombras e íconos: lo que comparten todos los componentes.'],
  ['Componentes', 'Las piezas simples: botón, casilla, campo, etiqueta y las demás.'],
  ['Compuestos', 'Lo que se arma con varias piezas: encabezado, tarjeta, fila de lista, hoja y las demás.'],
] as const;
const ESTADOS = [
  ['Aprobado', 'Mati lo vio aquí y dijo que sí. Sólo lo aprobado se usa en pantallas nuevas. Hoy son ' + ratificadas.length + '.'],
  ['Elegido el 25/12', 'Lo que Mati eligió sobre imágenes de la app. Falta que lo vea aquí para aprobarlo.'],
  ['Propuesto', 'Armado con un formato que la app ya tiene; cada uno dice de cuál sale. Falta decidirlo.'],
] as const;
const anteriores = componentes.filter(c => !GRUPOS.some(([grupo]) => grupo === c.grupo)).length;
const cuerpo = { marginTop: 6, fontFamily: 'var(--font-body)' } as const;

export const Portada = () => (
  <main lang="es" style={{ maxWidth: 640, margin: 'auto', padding: '42px 24px 64px' }}>
    <h1 style={{ fontSize: 28, fontWeight: 800 }}>PayMe · Catálogo de diseño</h1>
    <p style={cuerpo}>
      Una librería de componentes para aplicar después a la app, pantalla por pantalla. Cada componente tiene una
      página con todas sus variantes, y cada variante lleva un rótulo con su estado.
    </p>
    <h2 className="title-card-title" style={{ marginTop: 28 }}>Los rótulos</h2>
    {ESTADOS.map(([nombre, explicacion]) => (
      <p key={nombre} style={cuerpo}><b>{nombre}.</b> {explicacion}</p>
    ))}
    {GRUPOS.map(([grupo, explicacion]) => {
      const suyos = componentes.filter(c => c.grupo === grupo);
      return (
        <section key={grupo} style={{ marginTop: 28 }}>
          <h2 className="title-card-title">{grupo} · {suyos.length}</h2>
          <p style={cuerpo}>{explicacion}</p>
          {suyos.map(c => (
            <p key={c.nombre} style={cuerpo}>
              <b>{c.nombre}.</b> Páginas aprobadas: {c.aprobadas} · elegidas el 25/12: {c.elegidas} · propuestas: {c.propuestas}.
            </p>
          ))}
          {suyos.length === 0 && <p style={cuerpo}>Todavía no hay ninguno cargado.</p>}
        </section>
      );
    })}
    {anteriores > 0 && (
      <p style={{ ...cuerpo, marginTop: 28 }}>
        «Inventario anterior» ({anteriores} páginas) muestra los formatos que la app tiene hoy. Se retira a medida que
        cada familia pasa a ser un componente.
      </p>
    )}
  </main>
);
