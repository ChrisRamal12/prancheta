import { test, expect, type Page } from '@playwright/test';

function coletarErros(page: Page): string[] {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  return erros;
}

test('carreira solo: novo jogo, avanço e partida ao vivo até o fim', async ({ page }) => {
  const erros = coletarErros(page);
  await page.goto('/');
  await page.getByText('Novo jogo solo').click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor Teste');
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });

  // avança até o dia do jogo do Flamengo
  const jogoHoje = page.getByRole('button', { name: /Jogo hoje/ });
  for (let i = 0; i < 6 && !(await jogoHoje.isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: /Avançar/ }).click();
    await page.getByRole('button', { name: 'Continuar' }).click({ timeout: 120_000 });
  }
  await expect(jogoHoje).toBeVisible();
  await jogoHoje.click();
  await page.getByRole('button', { name: /Jogar ao vivo/ }).click();
  await page.getByRole('button', { name: /Jogar$/ }).first().click();
  await page.getByRole('button', { name: '4x' }).click();
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.getByRole('button', { name: /Ir para o fim/ }).click();
  await expect(page.getByText(/Estatísticas|Fim de jogo|Notas/).first()).toBeVisible({ timeout: 120_000 });

  // recarregar a página retoma o mesmo jogo na mesma tela
  await page.goto('/#/mercado');
  await expect(page.getByRole('heading', { name: /Mercado/i })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/#\/mercado/, { timeout: 60_000 });
  await expect(page.getByRole('heading', { name: /Mercado/i })).toBeVisible({ timeout: 60_000 });

  // telas principais abrem sem erro
  for (const rota of ['elenco', 'tatica', 'competicoes', 'mercado', 'base', 'clube', 'selecao', 'carreira', 'historico', 'editor']) {
    await page.goto(`/#/${rota}`);
    await page.waitForTimeout(600);
  }
  expect(erros, erros.join('\n')).toEqual([]);
});

test('mobile (390px): telas principais sem rolagem horizontal e com rótulos acessíveis', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const erros = coletarErros(page);
  await page.goto('/');
  await page.getByText('Novo jogo solo').click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor Mobile');
  await page.getByText('Palmeiras', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  for (const rota of ['jogo', 'elenco', 'tatica', 'competicoes', 'mercado', 'clube', 'calendario', 'noticias']) {
    await page.goto(`/#/${rota}`);
    await page.waitForTimeout(700);
    const larguras = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, tela: window.innerWidth }));
    expect(larguras.doc, `rolagem horizontal em /${rota}`).toBeLessThanOrEqual(larguras.tela + 1);
    // todo botão precisa de nome acessível
    const semNome = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => !(b.textContent ?? '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title')).length);
    expect(semNome, `botões sem nome em /${rota}`).toBe(0);
  }
  expect(erros, erros.join('\n')).toEqual([]);
  await ctx.close();
});
