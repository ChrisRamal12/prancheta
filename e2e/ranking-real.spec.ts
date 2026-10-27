import { test, expect } from '@playwright/test';

/**
 * Ranking com o Supabase de verdade (rodar contra o site publicado: URL=https://… npx playwright test e2e/ranking-real.spec.ts).
 * Cria uma conta de teste (e2e-…@prancheta.test, apagada pelo "limpar testes" do admin geral), joga 5 partidas,
 * confere a carreira no ranking e no fim apaga o save (a carreira sai do ranking público).
 */
test.skip(!process.env.URL, 'só contra um site publicado com Supabase');

test('conta nova pelo convite: a carreira de técnico entra no ranking com o nome da conta', async ({ page }) => {
  test.setTimeout(900_000);
  const nome = `E2E Ranking ${Date.now().toString(36).slice(-4)}`;
  const email = `e2e-ranking-${Date.now().toString(36)}@prancheta.test`;
  // navegador de teste: libera o resumo da carreira e o convite
  await page.addInitScript(() => {
    localStorage.setItem('prancheta-e2e-telemetria', '1');
    localStorage.setItem('prancheta-e2e-convite', '1');
    localStorage.setItem('prancheta-convite-conta', String(Date.now()));
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Novo jogo solo/ }).click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill(nome);
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: /Começar carreira/ }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });

  // 5 jogos
  const simular = page.getByRole('button', { name: 'Simular rápido' });
  let jogos = 0;
  for (let i = 0; i < 40 && jogos < 5; i++) {
    await expect(page.getByRole('button', { name: /Parar/ })).toHaveCount(0, { timeout: 120_000 });
    if (await simular.isVisible().catch(() => false)) {
      await simular.click();
      await expect(page.getByRole('dialog').getByText('Fim de jogo')).toBeVisible({ timeout: 120_000 });
      await page.getByRole('dialog').getByRole('button', { name: 'Continuar' }).click();
      jogos++;
    } else await page.locator('header button:enabled', { hasText: 'Próxima partida' }).click({ timeout: 60_000 });
    await page.waitForTimeout(500);
  }
  expect(jogos).toBe(5);

  // cria a conta pela janela do ranking
  await page.goto('/');
  const secao = page.getByRole('region', { name: /Ranking de técnicos/ });
  await secao.getByRole('button', { name: 'Criar conta e entrar no ranking' }).click({ timeout: 60_000 });
  const dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('Nome no ranking').fill(nome);
  await dialogo.getByLabel('E-mail').fill(email);
  await dialogo.getByLabel('Senha').fill('teste-ranking-123');
  await dialogo.getByRole('button', { name: 'Criar conta e entrar no ranking' }).click();
  await expect(dialogo.getByText('Sua conta está ativa')).toBeVisible({ timeout: 60_000 });
  await dialogo.getByRole('button', { name: 'Ver o ranking' }).click();

  // o resumo da carreira (com a conta) vai no próximo salvamento: abre o jogo e salva
  await page.reload();
  await page.getByRole('button', { name: /Continuar carreira/ }).click({ timeout: 60_000 });
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await page.locator('header button', { hasText: 'Salvar' }).click();
  await page.waitForTimeout(4000);

  await page.goto('/');
  await expect(secao.getByText(nome)).toBeVisible({ timeout: 60_000 });
  await expect(secao.getByText('(você)')).toBeVisible();
  await expect(secao.getByText(/Você: \d+º/)).toBeVisible();
  await secao.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e/capturas/ranking-real.png' });

  // limpeza: apaga o save (a carreira sai do ranking)
  await page.getByRole('button', { name: 'Apagar save' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: /Apagar|Sim|Confirmar/ }).first().click();
  await page.waitForTimeout(3000);
  await page.reload();
  await expect(page.getByRole('region', { name: /Ranking de técnicos/ })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('region', { name: /Ranking de técnicos/ }).getByText(nome)).toHaveCount(0);
});
