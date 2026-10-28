import { test, expect } from '@playwright/test';

/**
 * Modo grátis (sem conta/apoio) e vestiário do técnico: limite de 1 carreira por aparelho com a janela
 * explicando o apoio, página "Apoie o jogo", conversa com jogador e preleção no dia do jogo.
 */
test('apoio e vestiário: limite de carreiras, página de apoio, conversa e preleção', async ({ page }) => {
  test.setTimeout(400_000);
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.addInitScript(() => localStorage.setItem('prancheta-convite-conta', String(Date.now())));
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Apoie o jogo' })).toContainText('3 temporadas');

  // primeira carreira
  await page.getByText('Novo jogo solo').click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Teste Apoio');
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await expect(page.getByRole('link', { name: /Temporada 1 de 3 grátis/ })).toBeVisible();

  // conversa com um jogador do elenco
  await page.goto('/#/elenco');
  await page.locator('tr.clicavel').first().click();
  await page.getByRole('button', { name: /Elogiar/ }).click();
  await expect(page.getByText(/gostou de ser reconhecido|achou o elogio exagerado/)).toBeVisible();
  await expect(page.getByText(/Dá para falar de novo em 14 dia/)).toBeVisible();

  // preleção no dia do jogo
  await page.goto('/#/jogo');
  // um dia de cada vez até o dia do jogo (propostas e avisos não interrompem assim)
  for (let i = 0; i < 20 && !(await page.getByLabel('Preleção').isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: 'Avançar 1 dia' }).click();
    await page.waitForTimeout(1500);
  }
  const prelecao = page.getByLabel('Preleção');
  await expect(prelecao).toBeVisible({ timeout: 120_000 });
  await prelecao.getByRole('button', { name: /Motivar/ }).click();
  await expect(prelecao).toContainText('Você escolheu');
  await page.screenshot({ path: 'e2e/capturas/prelecao.png' });

  // segunda carreira: bloqueada no modo grátis, com a explicação do apoio
  await page.goto('/#/novo');
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Segunda');
  await page.getByText('Palmeiras', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  const janela = page.getByRole('dialog');
  await expect(janela).toContainText('Uma carreira por aparelho no modo grátis');
  await janela.getByRole('button', { name: /Quero apoiar/ }).click();
  await expect(page.getByRole('heading', { name: /Apoie a/ })).toBeVisible();
  await expect(page.getByText('Para onde vai o dinheiro')).toBeVisible();
  await page.screenshot({ path: 'e2e/capturas/apoie.png', fullPage: true });
  expect(erros, erros.join('\n')).toEqual([]);
});
