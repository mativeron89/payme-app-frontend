import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Familia, Muestra } from '../apoyo/Muestra';

export default { title: 'Por ratificar/2 · Como está hoy/20 · Letra y tamaños' };

// Mide la pieza marcada tal como la deja el CSS de la app y lo escribe debajo.
const Medida = ({ veces, children }: { veces: string; children: ReactNode }) => {
  const caja = useRef<HTMLDivElement>(null);
  const [medido, anotar] = useState('');
  useEffect(() => {
    const pieza = caja.current?.querySelector('[data-medir]');
    if (!pieza) return;
    const estilo = getComputedStyle(pieza);
    const letra = (estilo.fontFamily.split(',')[0] ?? '').replace(/["']/g, '');
    anotar(`${estilo.fontSize.replace('px', '').replace('.', ',')} · grosor ${estilo.fontWeight} · ${letra}`);
  }, []);
  return (
    <div ref={caja}>
      <div style={{ background: 'var(--surface)', padding: 12, borderRadius: 10, overflow: 'hidden' }}>{children}</div>
      <p className="caption" style={{ marginTop: 8 }}>Medido: {medido}. Según el inventario: {veces}.</p>
    </div>
  );
};
const titulo = (texto: string) => <p style={{ margin: '12px 0 0', fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--text)' }}>{texto}</p>;
const renglon = { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, padding: '8px 12px', background: 'var(--surface)', borderRadius: 10, color: 'var(--text)', fontSize: 20 } as const;
const al = { fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 400, color: 'var(--text-muted)' } as const;
const POCAS = 'menos de 80 veces';

export const Hoy = () => (
  <Familia titulo="20 · Letra y tamaños" nota="23 tamaños y 5 grosores hoy. Primero los grosores y las letras; después cada tamaño en una pieza real, con el número de la lámina. Lo medido sale del CSS de la app.">
    {titulo('Los cinco grosores')}
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ ...renglon, fontWeight: 700 }}><span>Tu mesa está lista</span><span style={al}>700 · 1914 veces</span></div>
      <div style={{ ...renglon, fontWeight: 400 }}><span>Tu mesa está lista</span><span style={al}>400 · 1174 veces</span></div>
      <div style={{ ...renglon, fontWeight: 600 }}><span>Tu mesa está lista</span><span style={al}>600 · 738 veces</span></div>
      <div style={{ ...renglon, fontWeight: 800 }}><span>Tu mesa está lista</span><span style={al}>800 · 510 veces</span></div>
      <div style={{ ...renglon, fontWeight: 500 }}><span>Tu mesa está lista</span><span style={al}>500 · 147 veces</span></div>
    </div>

    {titulo('Las letras')}
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ ...renglon, fontFamily: 'var(--font-display)' }}><span>Tu mesa está lista $183.39</span><span style={al}>Plus Jakarta Sans · títulos e importes (D1023)</span></div>
      <div style={{ ...renglon, fontFamily: 'var(--font-body)' }}><span>Tu mesa está lista $183.39</span><span style={al}>DM Sans · el texto (D1023)</span></div>
      <div style={{ ...renglon, fontFamily: 'var(--font-mono)' }}><span>PA-9910</span><span style={al}>Monoespaciada · los códigos</span></div>
      <div style={{ ...renglon, fontFamily: 'Arial' }}><span>Tu mesa está lista $183.39</span><span style={al}>Arial · 23 lugares sin estilo propio</span></div>
    </div>

    <Muestra n={1} nombre="40" donde="Mis estadísticas · Tu mesa">
      <Medida veces={POCAS}><div className="est-total" data-medir>$183.39</div></Medida>
    </Muestra>
    <Muestra n={2} nombre="34" donde="Entrar · el logo">
      <Medida veces={POCAS}><div style={{ background: 'var(--navy)', padding: 12 }}><div className="ingreso-marca" data-medir>PayMe</div></div></Medida>
    </Muestra>
    <Muestra n={3} nombre="32" donde="Crear mesa · Total de los consumos">
      <Medida veces={POCAS}><div className="ticket-total-card"><dl className="ticket-total-consumos"><dd className="ticket-title-amount" data-medir>$840</dd></dl></div></Medida>
    </Muestra>
    <Muestra n={4} nombre="28" donde="Mesa · Mi parte">
      <Medida veces={POCAS}><span className="mi-parte-amt" data-medir>$183.39</span></Medida>
    </Muestra>
    <Muestra n={5} nombre="26, otra letra" donde="Crear mesa · el código">
      <Medida veces={POCAS}><span className="share-code-txt" data-medir>PA-9910</span></Medida>
    </Muestra>
    <Muestra n={6} nombre="24" donde="Evolución · los totales">
      <Medida veces={POCAS}><dl className="evo-celdas"><div><dt>Total</dt><dd data-medir>$5,445</dd></div></dl></Medida>
    </Muestra>
    <Muestra n={7} nombre="22" donde="Mesas · título de pantalla" decision="D285">
      <Medida veces="117 veces"><h1 className="title-card-title" data-medir>Mesas</h1></Medida>
    </Muestra>
    <Muestra n={8} nombre="20" donde="Inicio · la tarjeta del tutorial">
      <Medida veces="227 veces"><span className="tarjeta-tutorial-titulo" data-medir>Tutorial</span></Medida>
    </Muestra>
    <Muestra n={9} nombre="19" donde="Contraseña nueva">
      <Medida veces={POCAS}><div className="h2" data-medir>Crear una contraseña nueva</div></Medida>
    </Muestra>
    <Muestra n={10} nombre="18" donde="Inicio · el viaje">
      <Medida veces={POCAS}><span className="viaje-burbuja-nombre" data-medir>Cancún 2026</span></Medida>
    </Muestra>
    <Muestra n={11} nombre="17" donde="Viaje · Ticket">
      <Medida veces={POCAS}><div className="vjt-card-titulo" data-medir>¿Qué consumiste?</div></Medida>
    </Muestra>
    <Muestra n={12} nombre="16,5" donde="Entrar · el botón">
      <Medida veces={POCAS}><button type="button" className="ingreso-entrar" data-medir>Entrar</button></Medida>
    </Muestra>
    <Muestra n={13} nombre="16" donde="La más usada">
      <Medida veces="1613 veces"><div className="sheet-title" data-medir>Propina de la mesa</div></Medida>
    </Muestra>
    <Muestra n={14} nombre="15,5" donde="Crear mesa · ¿Cómo dividen?">
      <Medida veces={POCAS}><div className="division-options"><div className="div-title" data-medir>Cada uno lo suyo</div></div></Medida>
    </Muestra>
    <Muestra n={15} nombre="15" donde="Botones">
      <Medida veces="502 veces"><button type="button" className="btn btn-ghost" data-medir>No me llegó</button></Medida>
    </Muestra>
    <Muestra n={16} nombre="14,5" donde="Mesa · Mi parte">
      <Medida veces={POCAS}><div className="mi-parte"><span className="mi-parte-lbl" data-medir>Mi parte · 1 plato</span></div></Medida>
    </Muestra>
    <Muestra n={17} nombre="14" donde="Texto de apoyo">
      <Medida veces="927 veces"><div className="title-card-sub" data-medir>Gasto del grupo $2,250</div></Medida>
    </Muestra>
    <Muestra n={18} nombre="13,5" donde="Entrar">
      <Medida veces={POCAS}><div className="ingreso-pie"><button type="button" className="login-toggle" data-medir>¿Olvidaste tu contraseña?</button></div></Medida>
    </Muestra>
    <Muestra n={19} nombre="13" donde="Botones chicos">
      <Medida veces="122 veces"><button type="button" className="btn btn-outline btn-sm" data-medir>Copiar link</button></Medida>
    </Muestra>
    <Muestra n={20} nombre="12,5" donde="Entrar · rótulo de campo">
      <Medida veces={POCAS}><label className="ingreso-campo"><span className="ingreso-etiqueta" data-medir>Nombre</span></label></Medida>
    </Muestra>
    <Muestra n={21} nombre="12" donde="Mesas · una mesa cerrada">
      <Medida veces="541 veces"><span className="fila-ticket-rotulo" data-medir>Te toca</span></Medida>
    </Muestra>
    <Muestra n={22} nombre="11,5" donde="Términos">
      <Medida veces={POCAS}><div className="caption" data-medir>Al continuar aceptas el Aviso de privacidad</div></Medida>
    </Muestra>
    <Muestra n={23} nombre="11" donde="Crear mesa · ¿Cuántos son?">
      <Medida veces={POCAS}><div className="sectlabel" data-medir>¿Cuántos son en la mesa?</div></Medida>
    </Muestra>
  </Familia>
);
