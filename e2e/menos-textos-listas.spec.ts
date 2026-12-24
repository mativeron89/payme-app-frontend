import { expect, test } from '@playwright/test';
import { ingresar, irEnLaApp } from './_app';

const listas = [
  ['amigos', 'getFriends', 'friends', 'friends', 'Todavía no agregaste amigos.', "You haven't added any friends yet."],
  ['grupos', 'getGroups', 'groups', 'groups', 'Todavía no tienes grupos.', 'No groups yet.'],
  ['avisos', 'getNotifications', 'notifications', 'notifications', 'No tienes avisos.', 'You have no notifications.'],
  ['tarjetas', 'getPaymentMethods', 'payment_methods', 'cards', 'Todavía no guardaste ninguna tarjeta.', "You haven't saved any cards yet."],
] as const;

for (const [lista, metodo, campo, nombre, vacio, empty] of listas) {
  for (const en of [false, true]) {
    test(`D1273 · ${lista} ${en ? 'EN' : 'ES'}: falla, reintento y vacío confirmado`, async ({ page }) => {
      await ingresar(page, { sinInvitaciones: true });
      if (en) {
        await page.goto('/#/mas');
        await page.getByRole('button', { name: 'EN', exact: true }).click();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      }
      await page.evaluate(({ metodo, campo }) => {
        const ruta = '/src/api/index.ts';
        return import(/* @vite-ignore */ ruta).then(({ api }) => {
          api[metodo] = async () => { throw new Error('sin conexión'); };
          if (campo === 'notifications') api.getPendingInvitations = async () => ({ invitations: [] });
        });
      }, { metodo, campo });
      await irEnLaApp(page, lista === 'grupos' ? '/amigos' : '/' + lista);
      if (lista === 'grupos') await page.getByRole('tab', { name: en ? 'Groups' : 'Grupos' }).click();
      const aviso = page.getByText(en ? `We couldn't load your ${nombre}.` : `No pudimos cargar tus ${lista}.`, { exact: true });
      const sinFilas = page.getByText(en ? empty : vacio, { exact: true });
      await expect(aviso).toBeVisible();
      await expect(sinFilas).toHaveCount(0);
      await page.evaluate(async ({ metodo, campo }) => {
        const ruta = '/src/api/index.ts';
        const { api } = await import(/* @vite-ignore */ ruta);
        api[metodo] = async () => ({ [campo]: [] });
      }, { metodo, campo });
      const boton = page.getByRole('button', { name: en ? 'Retry' : 'Reintentar', exact: true });
      expect((await boton.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await boton.click();
      await expect(sinFilas).toBeVisible();
      await expect(aviso).toHaveCount(0);
    });
  }
}
