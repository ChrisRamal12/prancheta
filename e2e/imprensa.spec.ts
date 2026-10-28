import { test, expect } from '@playwright/test';

/** Coletiva com várias perguntas, reação e impacto de cada resposta; jornal com a resenha de polêmicas. */
test('coletiva de imprensa e jornal com polêmicas', async ({ page }) => {
  test.setTimeout(600_000);
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.addInitScript(() => localStorage.setItem('prancheta-convite-conta', String(Date.now())));
  await page.goto('/');
  await page.getByText('Novo jogo solo').click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor Teste');
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });

  // dias e jogos simulados até sair uma coletiva
  const coletiva = page.getByLabel('Coletiva de imprensa');
  for (let i = 0; i < 80 && !(await coletiva.getByText('“').first().isVisible().catch(() => false)); i++) {
    const simular = page.getByRole('button', { name: 'Simular rápido' });
    if (await simular.isVisible().catch(() => false)) {
      await simular.click();
      await page.waitForTimeout(2500);
      await page.goto('/#/jogo');
    } else await page.getByRole('button', { name: 'Avançar 1 dia' }).click();
    await page.waitForTimeout(700);
  }
  await expect(coletiva).toContainText('pergunta 1 de', { timeout: 10_000 });
  // responde todas as perguntas da coletiva; cada resposta mostra reação e impacto
  for (let q = 0; q < 3; q++) {
    const pergunta = coletiva.getByRole('button').filter({ hasNotText: /respostas anteriores/ }).last();
    if (!(await pergunta.isVisible().catch(() => false))) break;
    await pergunta.click({ timeout: 8_000 }).catch(() => {}); // a última resposta encerra a coletiva e o botão some no meio do clique
    await expect(coletiva.getByLabel('Impacto da resposta').first()).toBeVisible();
    if (await coletiva.getByText('Coletiva encerrada').isVisible().catch(() => false)) break;
  }
  await page.screenshot({ path: 'e2e/capturas/coletiva.png' });

  await page.goto('/#/noticias');
  await expect(page.getByRole('heading', { name: /Jornal da/ })).toBeVisible();
  // espera o jornal carregar antes de trocar de aba (o clique antes disso se perdia)
  await expect(page.getByLabel('Manchete')).toBeVisible();
  const resenha = page.getByRole('tab', { name: /Resenha e polêmicas/ });
  await resenha.click();
  await expect(resenha).toHaveAttribute('aria-selected', 'true');
  // só a resenha: a manchete e as demais são da editoria Resenha (nenhuma coletiva ou mercado)
  await expect(page.getByLabel('Manchete')).toContainText(/Resenha · \d+/);
  await expect(page.getByText(/(Coletiva|Mercado|Resultado) · \d+/)).toHaveCount(0);
  await page.screenshot({ path: 'e2e/capturas/jornal.png', fullPage: true });
  expect(erros, erros.join('\n')).toEqual([]);
});
