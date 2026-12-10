import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { reconciledReadDestination } from './AvisosScreen';
import { TIPOS_AVISO_VIAJE } from './viajes/avisosDeViaje';
import type { AppNotification } from '../api/types';
import { traducir } from '../i18n/idioma';

const SOURCE = readFileSync(new URL('./AvisosScreen.tsx', import.meta.url), 'utf8');
const CSS = readFileSync(new URL('../styles/global.css', import.meta.url), 'utf8');

describe('M04 · Avisos', () => {
  it('confirma la lectura individual antes de navegar y conserva error visible', () => {
    const handler = SOURCE.match(/async function openNotification[\s\S]*?\n  }\n\n  const hasUnread/)?.[0] ?? '';
    const patch = handler.indexOf('await api.markNotificationRead(notification.id)');
    const update = handler.indexOf('setNotifs');
    // AF-VIAJES · el destino es `{ page, param }`: para una mesa, `destinoDeMesa`
    // = `{ page: 'mesa', param: mesaDelAviso(n) }` (lo fija `labels.test.ts`).
    const navigation = handler.lastIndexOf('navigate(destino.page, destino.param)');

    expect(patch).toBeGreaterThanOrEqual(0);
    expect(update).toBeGreaterThan(patch);
    expect(navigation).toBeGreaterThan(update);
    expect(handler).not.toContain('markAllNotificationsRead');
    expect(handler).toContain('const refreshed = await api.getNotifications()');
    expect(handler).toContain('reconciledReadDestination(');
    expect(handler).toContain("toast(t('No se pudo marcar como leído'), { sobreLaBarra: true })");
  });

  it('D1155 · los seis avisos conservan su texto y aparecen sobre la barra', () => {
    const fuente = ts.createSourceFile('AvisosScreen.tsx', SOURCE, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const mensajes: string[] = [];
    function visitar(nodo: ts.Node) {
      if (ts.isCallExpression(nodo) && ts.isIdentifier(nodo.expression) && nodo.expression.text === 'toast') {
        const [mensaje, opciones] = nodo.arguments;
        expect(nodo.arguments).toHaveLength(2);
        expect(opciones?.getText(fuente)).toBe('{ sobreLaBarra: true }');
        mensajes.push(mensaje!.getText(fuente));
      }
      ts.forEachChild(nodo, visitar);
    }
    visitar(fuente);
    expect(mensajes).toEqual([
      "t('No se pudo marcar como leído')",
      "t('No se pudo borrar la notificación')",
      "t('No se pudieron borrar las notificaciones')",
      "t('Este viaje ya no está disponible.')",
      "t('No pudimos guardarlo. Prueba de nuevo.')",
      "t('No se pudo marcar como leído')",
    ]);
  });

  it('🔴 D278-3 · cada tipo de aviso de un viaje tiene su ícono (sin él, cae en la campana genérica)', () => {
    const bloque = SOURCE.match(/const NOTIF_ICON[\s\S]*?\n};/)?.[0] ?? '';
    expect(bloque).not.toBe('');
    expect(bloque).toContain("viaje_member_removed: 'x-circle'");
    for (const type of TIPOS_AVISO_VIAJE) expect(bloque, type).toMatch(new RegExp(`\\n  ${type}: '[a-z-]+',`));
  });

  it('una carrera 404 sólo continúa si el GET confirma misma fila leída y mismo destino', () => {
    const row: AppNotification = {
      id: 'n-1',
      type: 'mesa_expired',
      title: null,
      body: 'Mesa cerrada',
      payload: { mesa_code: 'PA-1099' },
      related_entity_type: 'mesa',
      related_entity_id: null,
      read_at: '2026-09-21T12:00:00.000Z',
      created_at: '2026-09-21T11:00:00.000Z',
    };

    expect(reconciledReadDestination([row], 'n-1', 'PA-1099')).toBe('PA-1099');
    expect(reconciledReadDestination([{ ...row, read_at: null }], 'n-1', 'PA-1099')).toBeNull();
    expect(reconciledReadDestination([row], 'n-ajena', 'PA-1099')).toBeNull();
    expect(reconciledReadDestination([row], 'n-1', 'PA-0000')).toBeNull();
  });

  it('AF-VIAJES · cualquier aviso que no es de un viaje sigue yendo a su mesa, como antes', () => {
    const destino = SOURCE.match(/function destinoDelAviso[\s\S]*?\n  }\n/)?.[0] ?? '';
    expect(destino).toContain('if (esAvisoDeViaje(n.type)) return destinoDeAvisoDeViaje(');
    expect(destino.trim().endsWith('return destinoDeMesa(n);\n  }')).toBe(true);
    // La fila usa ese destino, y la reconciliación compara página y parámetro.
    expect(SOURCE).toContain('const destino = destinoDelAviso(n);');
    expect(SOURCE).toContain('(fila) => claveDeDestino(destinoDelAviso(fila))');
  });

  it('AF-VIAJES · la carrera 404 de un aviso de viaje también exige mismo destino', () => {
    const row: AppNotification = {
      id: 'n-2',
      type: 'viaje_finished',
      title: 'Viaje cerrado',
      body: 'Oaxaca puente quedó cerrado. Todos pagaron y ya está en Cerrados.',
      payload: { viaje_id: 'v-1' },
      related_entity_type: 'viaje',
      related_entity_id: 'v-1',
      read_at: '2026-10-09T12:00:00.000Z',
      created_at: '2026-10-09T11:00:00.000Z',
    };
    const clave = (n: AppNotification) => (n.payload?.viaje_id === 'v-1' ? 'viaje-cerrado/v-1' : null);
    expect(reconciledReadDestination([row], 'n-2', 'viaje-cerrado/v-1', clave)).toBe('viaje-cerrado/v-1');
    expect(reconciledReadDestination([{ ...row, read_at: null }], 'n-2', 'viaje-cerrado/v-1', clave)).toBeNull();
    expect(reconciledReadDestination([{ ...row, payload: { viaje_id: 'v-2' } }], 'n-2', 'viaje-cerrado/v-1', clave)).toBeNull();
  });

  it('muestra restaurante / ID sólo con ambos datos y separa título de contenido', () => {
    expect(SOURCE).toContain('<span className="inv-mesa-code"> / {inv.mesaCode}</span>');
    expect(SOURCE).toContain('className="scroll flow-scroll avisos-scroll"');
    expect(CSS).toMatch(/\.avisos-scroll\s*\{[\s\S]*?padding-top:\s*var\(--sp-6\);/);
  });

  /**
   * 🔴 D293 (adenda «Otros avisos», 7ded7366…) · con invitaciones arriba, la lista de los avisos comunes lleva su rótulo,
   * y no repite el título de la pantalla: «Otros avisos» («Other alerts»). «Te invitaron» y el título «Avisos» no cambian.
   */
  it('🔴 D293 · con invitaciones, la sección de abajo es «Otros avisos»; el título sigue «Avisos» y la de arriba «Te invitaron»', () => {
    expect(SOURCE).toContain(`{invitations.length > 0 && hayNotificaciones && <h2 className="sectlabel">{t('Otros avisos')}</h2>}`);
    expect(SOURCE).toContain(`<h2 className="sectlabel">{t('Te invitaron')}</h2>`);
    expect(SOURCE).toContain(`<h1 className="title-card-title">{t('Avisos')}</h1>`);
    // «Avisos» queda sólo en el título: ningún rótulo de sección lo repite.
    expect(SOURCE.match(/<h2[^>]*>\{t\('Avisos'\)\}<\/h2>/g)).toBeNull();
    expect(traducir('Otros avisos', 'en')).toBe('Other alerts');
    expect(traducir('Avisos', 'en')).toBe('Alerts');
  });
});
