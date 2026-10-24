import { test, expect, type Page } from '@playwright/test';

function coletarErros(page: Page): string[] {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));
  return erros;
}

test('carreira de jogador (beta): cria o atleta, treina, conversa com o técnico e assiste ao jogo', async ({ page }) => {
  const erros = coletarErros(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Carreira de jogador/ }).click();
  await page.getByPlaceholder('Ex.: Ronaldo Nazário').fill('Teste da Silva');
  await page.getByPlaceholder('Ex.: Ronaldinho').fill('Testinho');
  await page.getByRole('button', { name: 'MEI: Meia' }).click();
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await expect(page.getByText(/você começa com overall/)).toBeVisible();
  await page.getByRole('button', { name: 'Assinar o primeiro contrato' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });

  // painel do atleta
  await expect(page.getByRole('heading', { name: 'Testinho' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Confiança do técnico').first()).toBeVisible();
  await expect(page.getByText('Disputa por posição').first()).toBeVisible();
  // técnico de verdade: nada de tática ou mercado no menu
  await expect(page.getByRole('link', { name: 'Tática', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Mercado', exact: true })).toHaveCount(0);

  // metas da temporada passadas pelo técnico
  await page.getByRole('button', { name: '+1 dia' }).first().click();
  await expect(page.getByText('Metas da temporada')).toBeVisible({ timeout: 30_000 });
  // treino e conversa
  await page.getByRole('button', { name: 'Físico', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Físico', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Perguntar o que melhorar' }).click();
  await expect(page.getByText(/ponto a melhorar/).first()).toBeVisible();
  await expect(page.getByText(/Nova conversa em/)).toBeVisible();

  // ficha completa
  await page.goto('/#/atleta');
  await expect(page.getByText('Atributos', { exact: true })).toBeVisible();
  await expect(page.getByText('Primeiro contrato', { exact: true })).toBeVisible();
  await page.goto('/#/jogo');

  // até o dia do jogo do Flamengo, e assiste com o atleta em destaque (sem controles de técnico)
  const assistir = page.getByRole('button', { name: '▶ Assistir ao jogo' });
  await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ })).toBeVisible({ timeout: 60_000 });
  for (let i = 0; i < 8 && !(await assistir.isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: 'Avançar até a próxima partida' }).click();
    await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ })).toBeVisible({ timeout: 120_000 });
  }
  await expect(page.getByText('Hoje tem jogo')).toBeVisible();
  await expect(page.getByText(/^(Titular|No banco|Fora)/).first()).toBeVisible();
  await assistir.click();
  await page.getByRole('button', { name: /Jogar$/ }).first().click();
  await page.getByRole('button', { name: '4x' }).click();
  await expect(page.locator('canvas').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Tática e substituições/ })).toHaveCount(0);
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('button', { name: /Começar o 2º tempo/ })).toBeVisible({ timeout: 120_000 });
  await expect(dialogo.getByRole('button', { name: /Substituições e tática/ })).toHaveCount(0);
  await dialogo.getByRole('button', { name: /Começar o 2º tempo/ }).click();
  await page.getByRole('button', { name: /Ir para o fim/ }).click();
  await expect(page.getByRole('button', { name: /Assistir replay/ })).toBeVisible({ timeout: 120_000 });

  // próximo jogo: simular rápido
  await page.goto('/#/jogo');
  await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ }).first()).toBeVisible({ timeout: 60_000 });
  for (let i = 0; i < 8 && !(await assistir.isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: 'Avançar até a próxima partida' }).click();
    await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ }).first()).toBeVisible({ timeout: 120_000 });
  }
  await page.getByRole('button', { name: 'Simular rápido' }).click();
  await expect(page.getByRole('dialog').getByText('Fim de jogo')).toBeVisible({ timeout: 120_000 });
  await page.getByRole('dialog').getByRole('button', { name: 'Continuar' }).click();

  // telas do modo abrem sem erro, e o save aparece como carreira de jogador
  for (const rota of ['atleta', 'elenco', 'competicoes', 'calendario', 'noticias', 'historico']) {
    await page.goto(`/#/${rota}`);
    await page.waitForTimeout(600);
  }
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Continuar carreira: Flamengo/ })).toBeVisible();
  expect(erros, erros.join('\n')).toEqual([]);
});

test('carreira de jogador no celular (390px): sem rolagem horizontal e botões com nome', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const erros = coletarErros(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Carreira de jogador/ }).click();
  await page.getByPlaceholder('Ex.: Ronaldo Nazário').fill('Celular Teste');
  await page.getByText('Palmeiras', { exact: true }).first().click({ timeout: 120_000 });
  for (const larg of [await page.evaluate(() => document.documentElement.scrollWidth)]) expect(larg, 'rolagem horizontal na criação').toBeLessThanOrEqual(391);
  await page.getByRole('button', { name: 'Assinar o primeiro contrato' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  for (const rota of ['jogo', 'atleta', 'elenco', 'calendario']) {
    await page.goto(`/#/${rota}`);
    await page.waitForTimeout(800);
    const larguras = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, tela: window.innerWidth }));
    expect(larguras.doc, `rolagem horizontal em /${rota}`).toBeLessThanOrEqual(larguras.tela + 1);
    const semNome = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => !(b.textContent ?? '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title')).length);
    expect(semNome, `botões sem nome em /${rota}`).toBe(0);
  }
  await page.goto('/#/jogo');
  await expect(page.getByRole('heading', { name: 'Celular' })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: 'test-results/atleta-celular.png', fullPage: true });
  expect(erros, erros.join('\n')).toEqual([]);
  await ctx.close();
});

test('modo raiz: rosto, Série D sorteada, decisões no jogo ao vivo e vida fora de campo', async ({ page }) => {
  const erros = coletarErros(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Carreira de jogador/ }).click();
  await page.getByRole('button', { name: /Modo raiz/ }).click();
  await page.getByPlaceholder('Ex.: Ronaldo Nazário').fill('Raiz Total');
  // rosto montado no editor
  await page.getByRole('button', { name: 'Tom de pele 6' }).click();
  await expect(page.getByRole('button', { name: 'Tom de pele 6' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Cacheado', exact: true }).click();
  // biotipo: as melhores posições aparecem (zagueiro alto)
  await page.getByRole('button', { name: 'ZAG: Zagueiro' }).click();
  await page.getByLabel('Altura').fill('196');
  await expect(page.getByText(/melhores posições/)).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: 'test-results/atleta-criacao.png', fullPage: true });
  await page.getByRole('button', { name: 'Sortear meu clube e assinar' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await expect(page.getByRole('heading', { name: 'Raiz' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('🌱 Raiz')).toBeVisible();
  await expect(page.getByText(/Série D/).first()).toBeVisible();

  // vida fora de campo: compra e equipe
  await page.goto('/#/vida');
  await expect(page.getByRole('heading', { name: 'Vida fora de campo' })).toBeVisible();
  await page.locator('div', { hasText: /^Chuteira de alta performance/ }).getByRole('button', { name: 'Comprar' }).first().click();
  await expect(page.getByText('✓ Seu')).toBeVisible();
  await page.screenshot({ path: 'test-results/atleta-vida.png', fullPage: true });
  await page.goto('/#/jogo');

  // jogo ao vivo: responde aos momentos de decisão até o fim
  const assistir = page.getByRole('button', { name: '▶ Assistir ao jogo' });
  await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ }).first()).toBeVisible({ timeout: 60_000 });
  for (let i = 0; i < 8 && !(await assistir.isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: 'Avançar até a próxima partida' }).click();
    await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ }).first()).toBeVisible({ timeout: 120_000 });
  }
  await assistir.click();
  await page.getByRole('button', { name: /Jogar$/ }).first().click();
  await page.getByRole('button', { name: '4x' }).click();
  const replay = page.getByRole('button', { name: /Assistir replay/ });
  const decisao = page.getByRole('dialog').filter({ hasText: 'Momento de decisão' });
  const segundo = page.getByRole('button', { name: /Começar o 2º tempo/ });
  let decisoes = 0;
  for (let i = 0; i < 400 && !(await replay.isVisible().catch(() => false)); i++) {
    if (await decisao.isVisible().catch(() => false)) {
      await decisao.getByRole('button', { name: /Chutar|Passar|Driblar|Lançar|Conduzir|Cruzar/ }).first().click();
      decisoes++;
    } else if (await segundo.isVisible().catch(() => false)) await segundo.click();
    else await page.waitForTimeout(400);
  }
  await expect(replay).toBeVisible({ timeout: 60_000 });
  console.log('decisões tomadas no jogo:', decisoes);
  expect(erros, erros.join('\n')).toEqual([]);
});
