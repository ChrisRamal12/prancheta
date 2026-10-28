import { test, expect, type Page } from '@playwright/test';

/** Resposta simulada do Supabase (o teste não depende do banco nem cria contas de verdade). */
const RANKING = {
  top: Array.from({ length: 14 }, (_, i) => ({
    pos: i + 1,
    nome: `Técnico ${i + 1}`,
    clube: ['flamengo', 'palmeiras', 'liverpool', 'corinthians', 'botafogo'][i % 5],
    clube_nome: ['Flamengo', 'Palmeiras', 'Liverpool', 'Corinthians', 'Botafogo'][i % 5],
    divisao: 'A',
    selecao: i === 0 ? 'Brasil' : null,
    rep: 90 - i * 3,
    titulos: 5 - Math.min(5, i),
    jogos: 120 - i * 5,
    aproveitamento: 70 - i,
    ano: 2028,
    eu: false,
  })),
  total: 14,
  jogando: 37,
  minha: null,
  possivel: { pos: 4, clube_nome: 'Grêmio', rep: 80, titulos: 2, tecnico: 'Teste' },
};

async function prepararPagina(page: Page) {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));
  await page.route('**/rest/v1/rpc/ranking_tecnicos', (r) => r.fulfill({ json: RANKING }));
  // sem a migração 0010 no servidor: a tela mostra o ranking por reputação
  await page.route('**/rest/v1/rpc/ranking_pontos', (r) => r.fulfill({ status: 404, json: { code: 'PGRST202', message: 'função inexistente' } }));
  await page.route('**/rest/v1/rpc/ping', (r) => r.fulfill({ json: null }));
  await page.route('**/rest/v1/rpc/reportar_solo', (r) => r.fulfill({ json: null }));
  // o convite automático fica desligado em navegador de teste, salvo com esta chave
  await page.addInitScript(() => localStorage.setItem('prancheta-e2e-convite', '1'));
  return erros;
}

test('tela inicial: ranking de técnicos e convite para criar conta', async ({ page }) => {
  const erros = await prepararPagina(page);
  await page.goto('/');
  const secao = page.getByRole('region', { name: /Ranking de técnicos/ });
  await expect(secao).toBeVisible({ timeout: 30_000 });
  await expect(secao.getByText('Técnico 1', { exact: true })).toBeVisible();
  await expect(secao.getByText('37 técnicos jogando', { exact: false })).toBeVisible();
  await expect(secao.locator('li')).toHaveCount(10);
  await secao.getByRole('button', { name: 'Ver o top 14' }).click();
  await expect(secao.locator('li')).toHaveCount(14);
  await expect(secao.getByText(/ficaria em/)).toContainText('4º lugar');

  // popup automático depois de alguns segundos
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toBeVisible({ timeout: 15_000 });
  await expect(dialogo).toContainText('Apareça no ranking de técnicos');
  await expect(dialogo).toContainText('4º lugar');
  await expect(dialogo.getByLabel('Nome no ranking')).toBeVisible();
  await dialogo.getByRole('button', { name: 'Já tenho conta' }).click();
  await expect(dialogo.getByLabel('Nome no ranking')).toHaveCount(0);
  await page.screenshot({ path: 'e2e/capturas/ranking-popup.png' });
  await dialogo.getByRole('button', { name: 'Agora não' }).click();
  await expect(dialogo).toHaveCount(0);

  // não volta no mesmo dia
  await page.reload();
  await expect(secao).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(6000);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await secao.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e/capturas/ranking-inicio.png', fullPage: true });

  // o botão do ranking abre a mesma janela
  await secao.getByRole('button', { name: 'Criar conta e entrar no ranking' }).click();
  await expect(page.getByRole('dialog')).toContainText('Apareça no ranking');
  expect(erros, erros.join('\n')).toEqual([]);
});

test('ranking no celular (390px): sem rolagem horizontal', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await prepararPagina(page);
  await page.addInitScript(() => localStorage.setItem('prancheta-convite-conta', String(Date.now())));
  await page.goto('/');
  const secao = page.getByRole('region', { name: /Ranking de técnicos/ });
  await expect(secao).toBeVisible({ timeout: 30_000 });
  await secao.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e/capturas/ranking-celular.png' });
  const larg = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(larg).toBeLessThanOrEqual(391);
  await ctx.close();
});

test('dentro do jogo: técnico sem conta recebe o convite depois de um mês de temporada', async ({ page }) => {
  const erros = await prepararPagina(page);
  await page.goto('/');
  // o convite da tela inicial já foi visto hoje: só o do jogo pode aparecer
  await page.evaluate(() => localStorage.setItem('prancheta-convite-conta', '0'));
  await page.getByRole('button', { name: /Novo jogo solo/ }).click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Teste Ranking');
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: /Começar carreira/ }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  // fecha o convite que a tela inicial possa ter aberto antes de sair dela
  if (await page.getByRole('dialog').isVisible().catch(() => false)) await page.getByRole('dialog').getByRole('button', { name: 'Agora não' }).click();
  await page.evaluate(() => localStorage.setItem('prancheta-convite-conta', '0'));
  const dialogo = page.getByRole('dialog').filter({ hasText: 'Apareça no ranking' });
  const simular = page.getByRole('button', { name: 'Simular rápido' });
  for (let i = 0; i < 40 && !(await dialogo.isVisible().catch(() => false)); i++) {
    await expect(page.getByRole('button', { name: /Parar/ })).toHaveCount(0, { timeout: 120_000 });
    if (await dialogo.isVisible().catch(() => false)) break;
    if (await simular.isVisible().catch(() => false)) {
      await simular.click();
      await expect(page.getByRole('dialog').getByText('Fim de jogo')).toBeVisible({ timeout: 120_000 });
      await page.getByRole('dialog').getByRole('button', { name: 'Continuar' }).click();
    } else {
      await page.locator('header button:enabled', { hasText: 'Próxima partida' }).click({ timeout: 60_000 });
    }
    await page.waitForTimeout(500);
  }
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toContainText('4º lugar');
  await page.screenshot({ path: 'e2e/capturas/ranking-jogo.png' });
  expect(erros, erros.join('\n')).toEqual([]);
});

/** Ranking por jogo (migração 0010): abas Semana / Temporada / Carreira. */
const pontosDe = (recorte: string) => ({
  recorte,
  top: Array.from({ length: 12 }, (_, i) => ({
    pos: i + 1,
    nome: `${recorte} ${i + 1}`,
    pontos: (recorte === 'carreira' ? 900 : recorte === 'temporada' ? 200 : 40) - i * 3,
    jogos: 30 - i,
    v: 20 - i,
    e: 5,
    d: 5,
    titulos: i === 0 ? 2 : 0,
    clube: 'flamengo',
    clube_nome: 'Flamengo',
    divisao: 'A',
    ano: 2027,
    eu: false,
  })),
  total: 12,
  jogando: 37,
  minha: null,
  possivel: { pos: 7, pontos: 25 },
});

test('ranking por pontos: abas de semana, temporada e carreira', async ({ page }) => {
  const erros = await prepararPagina(page);
  const pedidos: string[] = [];
  await page.route('**/rest/v1/rpc/ranking_pontos', async (r) => {
    const recorte = (r.request().postDataJSON() as { p_recorte: string }).p_recorte;
    pedidos.push(recorte);
    await r.fulfill({ json: pontosDe(recorte) });
  });
  await page.addInitScript(() => localStorage.setItem('prancheta-convite-conta', String(Date.now())));
  await page.goto('/');
  const secao = page.getByRole('region', { name: /Ranking de técnicos/ });
  await expect(secao.getByText('semana 1', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(secao.getByText('40', { exact: true })).toBeVisible();
  await expect(secao.getByText(/ficaria em/)).toContainText('7º lugar');
  await secao.getByRole('tab', { name: 'Temporada' }).click();
  await expect(secao.getByText('temporada 1', { exact: true })).toBeVisible();
  await secao.getByRole('tab', { name: 'Carreira' }).click();
  await expect(secao.getByText('carreira 1', { exact: true })).toBeVisible();
  await expect(secao.getByText('900', { exact: true })).toBeVisible();
  await expect(secao.locator('li')).toHaveCount(10);
  await secao.getByRole('button', { name: 'Ver o top 12' }).click();
  await expect(secao.locator('li')).toHaveCount(12);
  expect(pedidos).toEqual(expect.arrayContaining(['semana', 'temporada', 'carreira']));
  await secao.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e/capturas/ranking-pontos.png' });
  expect(erros, erros.join('\n')).toEqual([]);
});

test('ranking e apoio em destaque: atalhos no topo, valores, pódio e página do ranking (celular)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const erros = await prepararPagina(page);
  await page.route('**/rest/v1/rpc/ranking_pontos', async (r) => {
    const recorte = (r.request().postDataJSON() as { p_recorte: string }).p_recorte;
    await r.fulfill({ json: pontosDe(recorte) });
  });
  await page.addInitScript(() => localStorage.setItem('prancheta-convite-conta', String(Date.now())));
  const semEstouro = async () => {
    const m = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.right > window.innerWidth + 1 && getComputedStyle(el).position !== 'fixed') out.push(`${el.tagName}.${String(el.className).slice(0, 50)} → ${Math.round(r.right)}px`);
      }
      return { largura: document.documentElement.scrollWidth, out: out.slice(0, 8) };
    });
    expect(m.out, m.out.join('\n')).toEqual([]);
    expect(m.largura).toBeLessThanOrEqual(390);
  };
  await page.goto('/');
  // atalhos no topo e o cartão de apoio com os valores, logo abaixo do destaque
  const atalhos = page.getByLabel('Atalhos');
  await expect(atalhos).toContainText('Ranking', { timeout: 60_000 });
  await expect(atalhos).toContainText('Apoie');
  const apoie = page.getByRole('region', { name: 'Apoie o jogo' });
  await expect(apoie).toContainText('R$ 10');
  await expect(apoie).toContainText('R$ 25');
  await expect(apoie).toContainText('R$ 80');
  await expect(apoie.getByRole('button', { name: /Quero apoiar/ })).toBeVisible();
  // ranking com pódio
  const secao = page.getByRole('region', { name: /Ranking de técnicos/ });
  await expect(secao.getByLabel('Pódio').locator('li')).toHaveCount(3);
  await expect(secao.getByLabel('Pódio')).toContainText('semana 1');
  await semEstouro();
  await page.screenshot({ path: 'e2e/capturas/inicio-destaque.png', fullPage: false });
  await secao.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e/capturas/ranking-podio.png' });

  // página própria do ranking
  await atalhos.getByRole('button', { name: /Ranking/ }).click();
  await expect(page.getByRole('heading', { name: /Ranking de/, level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Como pontua' })).toContainText('Vitória');
  await expect(page.getByRole('region', { name: 'Minha carreira não aparece' })).toContainText('Precisa estar com a conta');
  await expect(page.getByRole('region', { name: /Ranking de técnicos/ }).locator('li')).not.toHaveCount(0);
  await semEstouro();
  await page.screenshot({ path: 'e2e/capturas/ranking-pagina.png', fullPage: true });
  expect(erros, erros.join('\n')).toEqual([]);
  await ctx.close();
});
