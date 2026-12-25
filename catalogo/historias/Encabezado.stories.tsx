import { useState, type ReactNode } from 'react';
import { AppHeader, AppHeaderBack, BubbleTabs, MountedCard } from '../../src/components/AppHeader';
import { FilaDeTitulo } from '../../src/components/TarjetaDeTitulo';
import { Variante, Variantes } from '../apoyo/Variantes';

export default {
  title: 'Compuestos/Encabezado',
  parameters: {
    descripcion: 'Encabezado (App header). Lo que va arriba de cada pantalla: el logo al centro, la campana de avisos y, según la pantalla, el saludo o la flecha para volver. Es el encabezado de la app (AppHeader y AppHeaderBack), sin copiar.',
  },
  argTypes: {
    nombre: { name: 'nombre de pila', control: 'text' },
    avisos: { name: 'avisos sin leer', control: { type: 'number', min: 0, max: 20 } },
  },
};

const nada = () => undefined;

// Los ya decididos empiezan con el número de su decisión.
const SALUDO = 'D1094, D1127 y D1166: saludo, logo al centro y campana, sólo en Inicio, Mesas, Amigos y Más. Inventario 5, n.º 2.';
const FLECHA = 'D1094 y D1166: flecha para volver, logo al centro y campana, sin saludo, en todas las demás pantallas. Inventario 5, n.º 3, el encabezado más usado.';
const PESTANAS_SALUDO = 'Inventario 5, n.º 1: el saludo con las pestañas pegadas debajo, en Inicio y Amigos (D1166). La pestaña activa se une a la tarjeta de contenido.';
const PESTANAS_FLECHA = 'Inventario 5, n.º 4: la flecha con las pestañas pegadas debajo, en el balance del viaje (D261 y D262).';
const ANGOSTO = 'D1063: el logo queda al centro aunque el nombre largo se corte. Es el mismo encabezado con saludo, en un teléfono angosto.';

// El ancho de un teléfono. Las pestañas y la tarjeta de título se montan sobre
// la banda azul, como en la app.
const Telefono = ({ children }: { children: ReactNode }) => (
  <div style={{ width: '100%', maxWidth: 390, paddingBottom: 16, borderRadius: 12, overflow: 'hidden', background: 'var(--bg)' }}>
    {children}
  </div>
);
const Titulo = ({ nombre, icono }: { nombre: string; icono: 'mesa' | 'escudo' }) => (
  <div className="title-card">
    <FilaDeTitulo icono={icono}>
      <h1 className="title-card-title">{nombre}</h1>
    </FilaDeTitulo>
  </div>
);
const Contenido = ({ de }: { de: string }) => (
  <p style={{ padding: 16, fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--text-muted)' }}>
    El contenido de «{de}».
  </p>
);

const DE_INICIO = [{ id: 'pago', label: 'Pago' }, { id: 'estadisticas', label: 'Estadísticas' }, { id: 'viajes', label: 'Viajes' }];
const DEL_VIAJE = [{ id: 'consumos', label: 'Consumos' }, { id: 'miembros', label: 'Miembros' }];
const costura = (pestanas: { id: string }[], activa: string) =>
  activa === pestanas[0]!.id ? 'left' as const : activa === pestanas[pestanas.length - 1]!.id ? 'right' as const : undefined;

// Las pestañas responden: al tocar una, cambia la activa y la tarjeta de abajo.
const SaludoConPestanas = ({ nombre = 'Ana', avisos = 2 }: { nombre?: string; avisos?: number }) => {
  const [activa, setActiva] = useState('pago');
  return (
    <Telefono>
      <AppHeader
        userName={nombre} saludo nombreDePila={nombre} alignChrome unread={avisos} onBell={nada}
        tabs={<BubbleTabs tabs={DE_INICIO} active={activa} onSelect={setActiva} />}
      />
      <div className="scroll">
        <MountedCard seam={costura(DE_INICIO, activa)}>
          <Contenido de={DE_INICIO.find(p => p.id === activa)!.label} />
        </MountedCard>
      </div>
    </Telefono>
  );
};
const FlechaConPestanas = ({ avisos = 0 }: { avisos?: number }) => {
  const [activa, setActiva] = useState('consumos');
  return (
    <Telefono>
      <AppHeaderBack
        onBack={nada} onBell={nada} unread={avisos}
        tabs={<BubbleTabs tabs={DEL_VIAJE} active={activa} onSelect={setActiva} />}
      />
      <div className="scroll">
        <MountedCard seam={costura(DEL_VIAJE, activa)}>
          <Contenido de={DEL_VIAJE.find(p => p.id === activa)!.label} />
        </MountedCard>
      </div>
    </Telefono>
  );
};

export const TodasLasVariantes = {
  name: 'Todas las variantes',
  parameters: {
    estado: 'propuesto',
    origen: 'Con saludo y con flecha son los dos encabezados que Mati ya decidió (D1094, D1127 y D1166). Con pestañas es el mismo encabezado con las pestañas de la app debajo. Cada celda lleva su rótulo.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con saludo" estado="elegido" origen={SALUDO}>
        <Telefono>
          <AppHeader userName="Ana" nombreDePila="Ana" unread={2} onBell={nada} />
          <Titulo nombre="Mesas" icono="mesa" />
        </Telefono>
      </Variante>
      <Variante nombre="Con flecha" estado="elegido" origen={FLECHA}>
        <Telefono>
          <AppHeaderBack onBack={nada} onBell={nada} />
          <Titulo nombre="Bloqueados" icono="escudo" />
        </Telefono>
      </Variante>
      <Variante nombre="Con saludo y pestañas" estado="propuesto" origen={PESTANAS_SALUDO}>
        <SaludoConPestanas />
      </Variante>
      <Variante nombre="Con flecha y pestañas" estado="propuesto" origen={PESTANAS_FLECHA}>
        <FlechaConPestanas />
      </Variante>
      <Variante nombre="Con saludo, angosto y nombre largo" estado="elegido" origen={ANGOSTO} ancho={372}>
        <Telefono>
          <AppHeader userName="Maximiliano" nombreDePila="Maximiliano" unread={12} onBell={nada} />
          <Titulo nombre="Mesas" icono="mesa" />
        </Telefono>
      </Variante>
    </Variantes>
  ),
};

export const ConSaludo = {
  name: 'Con saludo',
  tags: ['controles'],
  parameters: { estado: 'elegido', origen: SALUDO },
  args: { nombre: 'Ana', avisos: 2 },
  render: ({ nombre, avisos }: { nombre: string; avisos: number }) => (
    <Telefono>
      <AppHeader userName={nombre} nombreDePila={nombre} unread={avisos} onBell={nada} />
      <Titulo nombre="Mesas" icono="mesa" />
    </Telefono>
  ),
};

export const ConFlecha = {
  name: 'Con flecha',
  tags: ['controles'],
  parameters: { estado: 'elegido', origen: FLECHA },
  args: { avisos: 3 },
  argTypes: { nombre: { table: { disable: true } } },
  render: ({ avisos }: { avisos: number }) => (
    <Telefono>
      <AppHeaderBack onBack={nada} onBell={nada} unread={avisos} />
      <Titulo nombre="Bloqueados" icono="escudo" />
    </Telefono>
  ),
};

export const ConPestanas = {
  name: 'Con pestañas',
  parameters: {
    estado: 'propuesto',
    origen: 'Inventario 5, n.º 1 y n.º 4: el encabezado con saludo (D1166) o con flecha (D261 y D262) y las pestañas de la app debajo. Las pestañas se pueden tocar.',
  },
  render: () => (
    <Variantes columna={400}>
      <Variante nombre="Con saludo y pestañas" estado="propuesto" origen={PESTANAS_SALUDO}>
        <SaludoConPestanas />
      </Variante>
      <Variante nombre="Con flecha y pestañas" estado="propuesto" origen={PESTANAS_FLECHA}>
        <FlechaConPestanas />
      </Variante>
    </Variantes>
  ),
};
