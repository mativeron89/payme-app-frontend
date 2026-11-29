import { expect, test } from '@playwright/test';
import { ingresar } from './_app';

for (const nombre of ['Matias', 'María-Alejandra-Fernanda']) {
  test(`sólo la palabra PayMe queda en el centro de la banda; saludo con ${nombre}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ingresar(page);
    await page.evaluate((primero) => {
      const clave = 'payme_app_session__mock';
      const sesion = JSON.parse(localStorage.getItem(clave)!);
      sesion.user.first_name = `${primero} Miguel`;
      sesion.user.last_name = 'Ejemplo';
      localStorage.setItem(clave, JSON.stringify(sesion));
    }, nombre);
    await page.reload();

    const banda = page.locator('.hdr');
    const saludo = banda.locator('.hdr-saludo');
    const marca = banda.locator('.hdr-inicio-marca');
    const logo = marca.locator('.hdr-logo');
    await expect(logo).toHaveText('PayMe');
    await expect(marca.locator('svg')).toHaveCount(0);
    await expect(saludo).toHaveText(`Hola, ${nombre} 👋`);
    await expect(logo).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    await expect(saludo).toHaveCSS('font-size', '16px');
    await expect(saludo).toHaveCSS('font-family', /^["']?DM Sans["']?, sans-serif$/);
    const [b, l, s, tabs] = await Promise.all([
      banda.boundingBox(), logo.boundingBox(), saludo.boundingBox(), banda.getByRole('tablist').boundingBox(),
    ]);
    // Geometría medida en la base a 390 × 844, sin inset simulado.
    expect(b!.height).toBe(154);
    expect(tabs!.y - b!.y).toBe(73);
    expect(tabs!.height).toBe(40);
    expect(Math.abs(l!.x + l!.width / 2 - b!.x - b!.width / 2)).toBeLessThanOrEqual(1);
    expect(s!.x + s!.width).toBeLessThanOrEqual(l!.x);
    expect(Math.abs(s!.y + s!.height / 2 - l!.y - l!.height / 2)).toBeLessThanOrEqual(1);
    await expect(saludo).toHaveCSS('text-overflow', 'ellipsis');
    await expect(saludo).toHaveCSS('overflow', 'hidden');
    expect(await saludo.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(nombre !== 'Matias');
  });
}
