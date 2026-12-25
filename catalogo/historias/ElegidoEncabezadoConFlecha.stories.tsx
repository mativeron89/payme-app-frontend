import { AppHeaderBack, BubbleTabs } from '../../src/components/AppHeader';
import { FilaDeTitulo } from '../../src/components/TarjetaDeTitulo';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/1 · Elegido por Mati/Encabezado con flecha' };

const nada = () => undefined;

export const Elegido = () => (
  <Familia
    titulo="Encabezado con flecha"
    nota="Flecha para volver, logo al centro y campana, sin saludo. Va en todas las pantallas que no son Inicio, Mesas, Amigos ni Más (D1094 y D1166). Es el encabezado de la app, sin copiar."
  >
    <Muestra n={1} nombre="Con flecha" donde="Bloqueados" decision="D1094 y D1166" ancho={414}>
      <AppHeaderBack onBack={nada} onBell={nada} />
      <div className="title-card">
        <FilaDeTitulo icono="escudo">
          <h1 className="title-card-title">Bloqueados</h1>
        </FilaDeTitulo>
      </div>
    </Muestra>
    <Muestra n={2} nombre="Con avisos sin leer" donde="Tarjetas" decision="D1094 y D1166" ancho={414}>
      <AppHeaderBack onBack={nada} onBell={nada} unread={3} />
      <div className="title-card">
        <FilaDeTitulo icono="tarjeta">
          <h1 className="title-card-title">Tarjetas</h1>
        </FilaDeTitulo>
      </div>
    </Muestra>
    <Muestra n={3} nombre="Con flecha y pestañas" donde="Viaje · Balance" decision="D261 y D262" ancho={414}>
      <AppHeaderBack
        onBack={nada} onBell={nada}
        tabs={<BubbleTabs
          tabs={[{ id: 'consumos', label: 'Consumos' }, { id: 'miembros', label: 'Miembros' }]}
          active="consumos" onSelect={nada}
        />}
      />
    </Muestra>
    <Muestra n={4} nombre="En un teléfono angosto" donde="Bloqueados" decision="D1094 y D1166" ancho={344}>
      <AppHeaderBack onBack={nada} onBell={nada} />
      <div className="title-card">
        <FilaDeTitulo icono="escudo">
          <h1 className="title-card-title">Bloqueados</h1>
        </FilaDeTitulo>
      </div>
    </Muestra>
  </Familia>
);
