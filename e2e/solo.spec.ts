import { test, expect, type Page } from '@playwright/test';

function coletarErros(page: Page): string[] {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  // falhas ao carregar imagens externas (escudos/fotos) dependem da rede, não do app: o jogo cai para outra fonte
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));
  return erros;
}

test('carreira solo: novo jogo, avanço e partida ao vivo até o fim', async ({ page }) => {
  const erros = coletarErros(page);
  await page.goto('/');
  // changelog: aviso de atualização e tela de novidades
  await expect(page.getByText(/^Atualização: /)).toBeVisible();
  await page.getByRole('button', { name: 'Novidades', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Carreira de jogador: pênaltis, metas e evolução' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByText(/^Atualização: /)).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Instagram do Prancheta/ })).toHaveAttribute('href', 'https://www.instagram.com/fcprancheta');
  await expect(page.getByRole('link', { name: /Entrar na comunidade do Prancheta no WhatsApp/ }).first()).toHaveAttribute('href', 'https://chat.whatsapp.com/IqiEXeeko0a6TNT3NuLADe');
  await page.getByText('Novo jogo solo').click();
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor Teste');
  await page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });

  // salvamento automático visível no topo (toque salva na hora)
  await expect(page.getByRole('button', { name: /Jogo salvo/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /Jogo salvo/ }).click();
  await expect(page.getByText('Jogo salvo neste aparelho.')).toBeVisible();
  // quem volta à tela inicial acha a carreira salva no topo
  await page.goto('/');
  await page.getByRole('button', { name: /Continuar carreira: Flamengo/ }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 60_000 });

  // tática: opções para uma posição vêm do elenco inteiro (titulares também — tocar troca os dois)
  await page.goto('/#/tatica');
  await page.getByRole('button', { name: /^(VOL|MC): / }).first().click();
  await expect(page.getByText(/^Opções para (VOL|MC)/)).toBeVisible();
  await expect(page.getByText(/^em campo · /).first()).toBeVisible();
  await page.getByRole('button', { name: /Ver o elenco todo/ }).click();
  await expect(page.getByText(/^elenco$/).first()).toBeVisible();
  await page.goto('/#/jogo');

  // avança até o dia do jogo do Flamengo
  const jogoHoje = page.getByRole('button', { name: /Jogo hoje/ });
  for (let i = 0; i < 6 && !(await jogoHoje.isVisible().catch(() => false)); i++) {
    // os dias passam no cartão do dia até o jogo (ou param antes numa decisão)
    await page.getByRole('button', { name: 'Avançar até a próxima partida' }).click();
    await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ })).toBeVisible({ timeout: 120_000 });
  }
  await expect(jogoHoje).toBeVisible();
  await jogoHoje.click();
  // dia de jogo: formação, mentalidade e as opções de jogar/simular/prévia
  await expect(page.getByText('Hoje tem jogo')).toBeVisible();
  await page.getByRole('button', { name: 'Ver prévia' }).click();
  await expect(page.getByText('Prévia do confronto')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Jogar e assistir/ }).click();
  await page.getByRole('button', { name: /Jogar$/ }).first().click();
  await page.getByRole('button', { name: '4x' }).click();
  await expect(page.locator('canvas').first()).toBeVisible();
  // intervalo: a partida para no fim do 1º tempo
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('button', { name: /Começar o 2º tempo/ })).toBeVisible({ timeout: 120_000 });
  // trocas ficam marcadas (sai/entra) até confirmar; dá para desistir
  await dialogo.getByRole('button', { name: /Substituições e tática/ }).click();
  await page.getByRole('dialog').locator('li button').first().click();
  await page.getByRole('dialog').locator('li button').first().click();
  await expect(page.getByText('1 troca marcada')).toBeVisible();
  await page.getByRole('button', { name: 'Desistir das trocas' }).click();
  await expect(page.getByText('1 troca marcada')).toHaveCount(0);
  await page.getByRole('button', { name: 'Voltar ao jogo' }).click();
  await page.getByRole('button', { name: /Começar o 2º tempo/ }).click();
  await page.getByRole('button', { name: /Ir para o fim/ }).click();
  // fim de jogo: o dia fecha sozinho, abre o relatório e o painel já está no dia seguinte (livre)
  await expect(page.getByRole('button', { name: /Assistir replay/ })).toBeVisible({ timeout: 120_000 });
  await page.goto('/#/jogo');
  await expect(page.getByRole('button', { name: /Avançar 1 dia|Jogo hoje/ }).first()).toBeVisible({ timeout: 60_000 });
  // (se o dia seguinte também tiver jogo — Copa e estadual na mesma semana —, o painel já mostra o dia de jogo)
  if (!(await jogoHoje.isVisible())) {
    const cartao = page.getByRole('region', { name: 'Cartão do dia' });
    await expect(cartao.getByText('– ONTEM –')).toBeVisible();
    await expect(cartao.getByText(/VITÓRIA|EMPATE|DERROTA/)).toBeVisible();
    await expect(cartao.getByText(/Próximo jogo em|Jogo hoje/)).toBeVisible();
    await page.getByRole('button', { name: 'Avançar 1 dia' }).click();
    await expect(page.getByRole('button', { name: /Avançar 1 dia|Jogo hoje/ }).first()).toBeVisible({ timeout: 60_000 });
  }

  // próximo jogo: simular rápido mostra o popup de resultado com o craque do jogo
  await page.goto('/#/jogo');
  // espera o painel carregar antes de decidir se precisa avançar (o calendário muda com a semente do jogo)
  await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ })).toBeVisible({ timeout: 60_000 });
  for (let i = 0; i < 8 && !(await jogoHoje.isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: 'Avançar até a próxima partida' }).click();
    await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ })).toBeVisible({ timeout: 120_000 });
  }
  await jogoHoje.click();
  await page.getByRole('button', { name: 'Simular rápido' }).click();
  await expect(page.getByRole('dialog').getByText('Fim de jogo')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('Craque do jogo')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Continuar' }).click();

  // recarregar a página retoma o mesmo jogo na mesma tela
  await page.goto('/#/mercado');
  await expect(page.getByRole('heading', { name: /Mercado/i })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/#\/mercado/, { timeout: 60_000 });
  await expect(page.getByRole('heading', { name: /Mercado/i })).toBeVisible({ timeout: 60_000 });

  // telas principais abrem sem erro
  // olheiros: jogador de outro clube → pedir observação → relatório marcado para daqui a alguns dias
  await page.goto('/#/elenco/palmeiras');
  await page.locator('tr.clicavel').first().click();
  await expect(page.getByText('Scouting', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Pedir observação/ }).click();
  await expect(page.getByText(/Olheiro observando/)).toBeVisible();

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
    // campos com letra < 16px fazem o Safari do iPhone dar zoom ao focar
    const camposPequenos = await page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=color]):not([type=file]), select, textarea')].filter((el) => el.getClientRects().length && parseFloat(getComputedStyle(el).fontSize) < 16).length);
    expect(camposPequenos, `campos que dão zoom no iOS em /${rota}`).toBe(0);
  }
  // o menu "Mais" fecha ao trocar de tela (também pelo botão voltar)
  await page.goto('/#/jogo');
  await page.getByRole('button', { name: 'Mais' }).click();
  await page.getByRole('menu').getByRole('link', { name: 'Calendário' }).click();
  await expect(page.getByRole('menu')).toBeHidden();
  await page.getByRole('button', { name: 'Mais' }).click();
  await page.goBack();
  await expect(page.getByRole('menu')).toBeHidden();
  expect(erros, erros.join('\n')).toEqual([]);
  await ctx.close();
});
