import { test, expect, type Browser, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';

/**
 * Leilão de elencos.
 * - Treino contra bots: a regra roda no aparelho.
 * - Online: a sala roda no servidor (a função `leilao`). O teste sobe um servidor local com o mesmo núcleo;
 *   rode com VITE_LEILAO_URL=http://localhost:5299 (o app aponta para ele).
 */
const ONLINE = process.env.VITE_LEILAO_URL;

async function aparelho(browser: Browser, nome: string) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript((n) => {
    localStorage.setItem('prancheta-x1-nome', n as string);
    localStorage.setItem('prancheta-convite-conta', String(Date.now()));
  }, nome);
  const page = await ctx.newPage();
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  return { ctx, page, erros };
}

const fechou = (p: Page) => p.getByRole('heading', { name: 'Time fechado!' });
const campeao = (p: Page) => p.getByText(/é o campeão do leilão|Você é o campeão!/);

/** Compra os primeiros `comprar` jogadores que der e passa nos outros, até os times fecharem. */
async function leiloar(p: Page, comprar: number) {
  let compras = 0;
  for (let i = 0; i < 3000 && !(await fechou(p).isVisible().catch(() => false)); i++) {
    const passar = p.getByRole('button', { name: 'Passar', exact: true });
    if (compras < comprar) {
      const lance = p.getByRole('button', { name: /^Dar lance de \d+ reais$/ }).and(p.locator(':enabled')).first();
      if (await lance.isVisible().catch(() => false)) {
        if (await lance.click({ timeout: 800 }).then(() => true).catch(() => false)) compras++;
      }
    } else if (await passar.isEnabled({ timeout: 100 }).catch(() => false)) await passar.click({ timeout: 800 }).catch(() => {});
    await p.waitForTimeout(120);
  }
  await expect(fechou(p)).toBeVisible();
}

/** Campeonato até o campeão: pronto a cada rodada e, na partida, pula para o fim. Guarda quando cada partida começou. */
async function campeonato(p: Page, inicios: number[] = []) {
  let jogando = false;
  for (let i = 0; i < 1500 && !(await campeao(p).isVisible().catch(() => false)); i++) {
    const pronto = p.getByRole('button', { name: 'Pronto para a rodada' });
    if (await pronto.isEnabled({ timeout: 50 }).catch(() => false)) await pronto.click({ timeout: 1000 }).catch(() => {});
    const fim = p.getByRole('button', { name: 'Ir para o fim' });
    const agora = await fim.isVisible().catch(() => false);
    if (agora && !jogando) inicios.push(Date.now());
    jogando = agora;
    if (agora) await fim.click({ timeout: 1000 }).catch(() => {});
    await p.waitForTimeout(250);
  }
  await expect(campeao(p)).toBeVisible();
}

test('leilão contra bots: lances, time de 11, campeonato assistido e campeão', async ({ browser }) => {
  test.setTimeout(900_000);
  const a = await aparelho(browser, 'Solo Leilão');
  await a.page.goto('/');
  await a.page.getByRole('button', { name: /Entrar no leilão/ }).click();
  await a.page.getByRole('button', { name: 'Treinar', exact: true }).click();
  await expect(a.page.getByLabel('Número de bots')).toHaveValue('3');
  await a.page.getByRole('button', { name: 'Começar o leilão' }).click();
  await expect(a.page.getByLabel('Jogador em leilão')).toBeVisible({ timeout: 120_000 });
  await expect(a.page.getByLabel('Seu saldo')).toHaveText('R$ 100');
  // o campinho mostra o time e onde o jogador em leilão entraria; o contador de segundos aparece
  await expect(a.page.getByRole('img', { name: 'Campo do meu time' })).toBeVisible();
  await expect(a.page.locator('[data-vaga="alvo"]').first()).toBeVisible();
  await expect(a.page.getByTestId('onde-entra')).toContainText(/entra em/);
  await expect(a.page.getByLabel('Segundos restantes')).toHaveText(/^\d+s/);
  // a formação muda as vagas: no 3-5-2 são 3 zagueiros no campinho e faltam 5 na defesa
  await a.page.getByLabel('Formação do meu time').selectOption('3-5-2');
  await expect(a.page.getByLabel('Formação do meu time')).toHaveValue('3-5-2', { timeout: 10_000 });
  await expect(a.page.getByRole('img', { name: 'Campo do meu time' }).getByText('ZAG', { exact: true })).toHaveCount(3);
  await expect(a.page.getByText('Defesa: faltam 5')).toBeVisible();
  // o aviso de vendido aparece e some sozinho
  const lance1 = a.page.getByRole('button', { name: 'Dar lance de 1 reais' });
  if (await lance1.isEnabled().catch(() => false)) await lance1.click();
  await a.page.getByRole('button', { name: 'Passar', exact: true }).click().catch(() => {});
  const aviso = a.page.getByRole('status').filter({ hasText: /Vendido!|Ninguém quis/ });
  await expect(aviso).toBeVisible({ timeout: 30_000 });
  await expect(aviso).toBeHidden({ timeout: 4000 });
  await leiloar(a.page, 3);
  await a.page.getByRole('button', { name: 'Pronto para o apito' }).click();
  // não existe mais "simular": a partida é assistida
  await expect(a.page.getByRole('button', { name: 'Pronto para a rodada' })).toBeVisible({ timeout: 60_000 });
  await expect(a.page.getByText(/Simular meu jogo/)).toHaveCount(0);
  await campeonato(a.page);
  await a.page.screenshot({ path: 'e2e/capturas/leilao-campeao.png' });
  expect(a.erros, a.erros.join('\n')).toEqual([]);
  await a.ctx.close();
});

test.describe('leilão online (sala no servidor)', () => {
  test.skip(!ONLINE, 'rode com VITE_LEILAO_URL=http://localhost:5299');
  let servidor: ChildProcess;
  test.beforeAll(async () => {
    servidor = spawn('npx', ['tsx', 'e2e/servidor-leilao.ts', '5299'], { shell: true, stdio: 'inherit' });
    for (let i = 0; i < 60; i++) {
      const ok = await fetch(`${ONLINE}`, { method: 'OPTIONS' }).then(() => true).catch(() => false);
      if (ok) break;
      await new Promise((r) => setTimeout(r, 500));
    }
  });
  test.afterAll(() => {
    // o npx abre um node filho: encerra quem estiver ouvindo a porta (taskkill do pai não alcança o filho)
    spawn('powershell', ['-NoProfile', '-Command', 'Get-NetTCPConnection -LocalPort 5299 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }']);
    servidor.kill();
  });

  test('dois aparelhos: disputa de lance, partidas que começam juntas e o mesmo campeão', async ({ browser }) => {
    test.setTimeout(900_000);
    const a = await aparelho(browser, 'Ana Leilão');
    await a.page.goto('/#/leilao');
    await a.page.getByRole('button', { name: 'Criar sala' }).click();
    const codigo = (await a.page.locator('p.num').filter({ hasText: /^[A-Z2-9]{5}$/ }).first().textContent({ timeout: 60_000 }))!.trim();
    const b = await aparelho(browser, 'Beto Leilão');
    await b.page.goto(`/#/leilao/${codigo}`);
    await expect(a.page.getByLabel('Técnicos na sala')).toContainText('Beto Leilão', { timeout: 30_000 });
    await expect(b.page.getByLabel('Técnicos na sala')).toContainText('Ana Leilão');
    // o dono escolhe o Mundo; o convidado vê a escolha
    await a.page.getByRole('group', { name: 'Jogadores do leilão' }).getByRole('button', { name: 'Mundo' }).click();
    await expect(b.page.getByText(/^Mundo ·/)).toBeVisible({ timeout: 10_000 });
    await a.page.getByRole('button', { name: 'Começar o leilão' }).click();

    await expect(a.page.getByLabel('Maior lance')).toHaveText('R$ 0', { timeout: 120_000 });
    await expect(b.page.getByLabel('Maior lance')).toHaveText('R$ 0', { timeout: 10_000 });
    await a.page.getByRole('button', { name: 'Dar lance de 1 reais' }).click();
    await expect(b.page.getByLabel('Maior lance')).toHaveText('R$ 1', { timeout: 5000 });
    // quem está levando fica bem evidente: verde para mim, laranja para o outro
    await expect(a.page.getByLabel('Jogador em leilão')).toHaveAttribute('data-levando', 'eu');
    await expect(a.page.getByText('Você está levando!')).toBeVisible();
    await expect(b.page.getByLabel('Jogador em leilão')).toHaveAttribute('data-levando', 'outro');
    await b.page.getByRole('button', { name: 'Dar lance de 2 reais' }).click();
    await expect(a.page.getByLabel('Maior lance')).toHaveText('R$ 2', { timeout: 5000 });
    await expect(a.page.getByText('Beto Leilão está levando')).toBeVisible();
    await expect(a.page.getByLabel('Jogador em leilão')).toHaveAttribute('data-levando', 'outro');
    await expect(a.page.getByRole('alert').filter({ hasText: 'Cobriram o seu lance!' })).toBeVisible({ timeout: 3000 });
    await expect(b.page.getByLabel('Jogador em leilão')).toHaveAttribute('data-levando', 'eu');
    await a.page.getByRole('button', { name: 'Passar', exact: true }).click();
    await expect(b.page.getByLabel('Seu saldo')).toHaveText('R$ 98', { timeout: 15_000 });
    await expect(a.page.getByLabel('Seu saldo')).toHaveText('R$ 100');

    await Promise.all([leiloar(a.page, 2), leiloar(b.page, 0)]);
    for (const p of [a.page, b.page]) await p.getByRole('button', { name: 'Pronto para o apito' }).click();
    // as partidas de todos começam juntas, na hora marcada pelo servidor
    const ia: number[] = [];
    const ib: number[] = [];
    await Promise.all([campeonato(a.page, ia), campeonato(b.page, ib)]);
    expect(ia.length).toBeGreaterThan(0);
    expect(Math.abs(ia[0] - ib[0]), 'a final começou junto nos dois aparelhos').toBeLessThan(2500);
    const placar = (p: Page) => p.getByLabel('Últimos resultados').locator('.num').first().textContent();
    expect(await placar(a.page)).toBe(await placar(b.page));
    expect([...a.erros, ...b.erros], [...a.erros, ...b.erros].join('\n')).toEqual([]);
    await a.ctx.close();
    await b.ctx.close();
  });

  test('sala pública aparece na lista de salas abertas e a privada não; dá para compartilhar', async ({ browser }) => {
    test.setTimeout(240_000);
    const criar = async (nome: string, publica: boolean) => {
      const x = await aparelho(browser, nome);
      await x.page.goto('/#/leilao');
      if (publica) await x.page.getByRole('group', { name: 'Quem pode entrar' }).getByRole('button', { name: 'Qualquer um' }).click();
      await x.page.getByRole('button', { name: 'Criar sala' }).click();
      await expect(x.page.getByLabel('Técnicos na sala')).toContainText(nome, { timeout: 60_000 });
      return x;
    };
    const aberta = await criar('Dona Pública', true);
    const fechada = await criar('Dono Privado', false);
    // a sala mostra se é pública ou privada e oferece compartilhar
    await expect(aberta.page.getByText(/Sala pública: aparece na lista/)).toBeVisible();
    await expect(fechada.page.getByText(/Sala privada: só entra quem tiver o link/)).toBeVisible();
    await expect(aberta.page.getByRole('button', { name: 'Compartilhar' })).toBeVisible();
    await expect(aberta.page.getByRole('button', { name: 'Copiar convite' })).toBeVisible();

    // quem chega na entrada do leilão vê só a pública, e entra por ela
    const visitante = await aparelho(browser, 'Visitante Live');
    await visitante.page.goto('/#/leilao');
    const lista = visitante.page.getByLabel('Salas abertas');
    await expect(lista).toContainText('Sala de Dona Pública', { timeout: 30_000 });
    await expect(lista).not.toContainText('Dono Privado');
    await expect(lista.getByRole('button', { name: /^Entrar na sala de/ })).toHaveCount(1);
    await visitante.page.getByRole('button', { name: 'Entrar na sala de Dona Pública' }).click();
    await expect(visitante.page.getByLabel('Técnicos na sala')).toContainText('Dona Pública', { timeout: 30_000 });
    await expect(aberta.page.getByLabel('Técnicos na sala')).toContainText('Visitante Live', { timeout: 30_000 });

    // a dona torna a sala privada: ela some da lista para quem ainda não entrou
    const outro = await aparelho(browser, 'Outro Visitante');
    await aberta.page.getByRole('group', { name: 'Quem pode entrar' }).getByRole('button', { name: 'Só com o link' }).click();
    await outro.page.goto('/#/leilao');
    await expect(outro.page.getByLabel('Salas abertas')).toContainText(/Nenhuma sala pública aberta/, { timeout: 30_000 });
    expect([...aberta.erros, ...fechada.erros, ...visitante.erros, ...outro.erros], 'sem erros na página').toEqual([]);
    for (const x of [aberta, fechada, visitante, outro]) await x.ctx.close();
  });

  test('o dono fecha o navegador e o leilão continua para os outros', async ({ browser }) => {
    test.setTimeout(300_000);
    const a = await aparelho(browser, 'Dono Some');
    await a.page.goto('/#/leilao');
    await a.page.getByRole('button', { name: 'Criar sala' }).click();
    const codigo = (await a.page.locator('p.num').filter({ hasText: /^[A-Z2-9]{5}$/ }).first().textContent({ timeout: 60_000 }))!.trim();
    const b = await aparelho(browser, 'Fica Aqui');
    await b.page.goto(`/#/leilao/${codigo}`);
    await expect(a.page.getByLabel('Técnicos na sala')).toContainText('Fica Aqui', { timeout: 30_000 });
    await a.page.getByLabel('Número de bots').fill('2');
    await a.page.getByRole('button', { name: 'Começar o leilão' }).click();
    await expect(b.page.getByLabel('Jogador em leilão')).toBeVisible({ timeout: 120_000 });
    const lote = async () => Number((await b.page.getByText(/^🔨 Lote \d+/).textContent())!.match(/Lote (\d+)/)![1]);
    const antes = await lote();
    await a.ctx.close();
    // sem o dono, os lotes seguem andando (prazos e bots no servidor) e o convidado ainda dá lance
    await expect.poll(lote, { timeout: 60_000 }).toBeGreaterThan(antes + 1);
    const lance = b.page.getByRole('button', { name: /^Dar lance de \d+ reais$/ }).and(b.page.locator(':enabled')).first();
    await expect(lance).toBeVisible({ timeout: 30_000 });
    await lance.click();
    await expect(b.page.getByText('Você está levando!')).toBeVisible({ timeout: 5000 });
    expect(b.erros, b.erros.join('\n')).toEqual([]);
    await b.ctx.close();
  });
});
