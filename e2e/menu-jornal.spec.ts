import { test, expect } from '@playwright/test';

/** Celular: o menu de baixo se arrasta com o dedo e o jornal tem imagens. */
test('menu de baixo arrastável e jornal com imagens (celular)', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.addInitScript(() => localStorage.setItem('prancheta-convite-conta', String(Date.now())));
  await page.goto('/');
  await page.getByRole('button', { name: /Novo jogo solo/ }).click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor Menu');
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: /Começar carreira/ }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });

  const faixa = page.getByLabel(/Telas do jogo/);
  await expect(faixa).toBeVisible();
  const medidas = await faixa.evaluate((el) => ({ total: el.scrollWidth, visivel: el.clientWidth }));
  expect(medidas.total, 'a faixa tem mais telas do que cabem').toBeGreaterThan(medidas.visivel + 40);
  // o Jornal está fora da tela até arrastar a faixa
  const jornal = faixa.getByRole('link', { name: 'Jornal' });
  await faixa.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await expect(jornal).toBeInViewport();
  await jornal.click();
  await page.waitForURL(/#\/noticias/);

  // manchete e cartões com imagem
  await expect(page.getByRole('heading', { name: /Jornal da/ })).toBeVisible();
  await expect(page.getByLabel('Manchete').getByRole('img').first()).toBeVisible({ timeout: 30_000 });
  const larguras = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, tela: window.innerWidth }));
  expect(larguras.doc).toBeLessThanOrEqual(larguras.tela + 1);
  expect(erros, erros.join('\n')).toEqual([]);
  await ctx.close();
});
