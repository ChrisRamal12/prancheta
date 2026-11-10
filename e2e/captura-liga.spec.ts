import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escolherTime, novoTreinador, temSupabase, turno } from './liga-comum';

/**
 * Gravação das cenas da LIGA COM AMIGOS para os Reels (não é teste de verdade; só roda com VIDEO=<pasta>).
 * O anfitrião é gravado em vídeo contínuo (celular 594×1056); o amigo é outro navegador sem gravação.
 * Cria no Supabase duas contas de teste (@prancheta.test) e uma liga privada.
 */
const OUT = process.env.VIDEO ?? '';
test.skip(!OUT || !temSupabase, 'só para gravar vídeos (VIDEO=<pasta>) e precisa do Supabase');
test.setTimeout(900_000);
test.use({ actionTimeout: 40_000 });

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
let inicio = 0;
const segs: Record<string, [number, number]> = {};
const agora = () => (Date.now() - inicio) / 1000;
async function seg(id: string, ms: number, acao?: () => Promise<unknown>) {
  const t0 = agora();
  if (acao) await acao();
  const resto = ms - (agora() - t0) * 1000;
  if (resto > 0) await esperar(resto);
  segs[id] = [t0, agora()];
  writeFileSync(join(OUT, 'segmentos.json'), JSON.stringify(segs, null, 1));
}

/** A sala abre rolada; o código, "Convidar amigos" e os membros ficam no topo. */
const topo = async (p: import('@playwright/test').Page) => {
  await p.evaluate(() => {
    window.scrollTo(0, 0);
    document.scrollingElement?.scrollTo(0, 0);
  });
  await esperar(400);
};

// salva o vídeo mesmo se uma cena falhar
let pararGravacao: (() => Promise<void>) | null = null;
test.afterEach(async () => {
  await pararGravacao?.().catch(() => {});
  pararGravacao = null;
});

test('liga com amigos: cenas do vídeo', async ({ browser }) => {
  // anfitrião: celular, conta nova (o cadastro fica fora das câmeras)
  const ctx = await browser.newContext({ viewport: { width: 594, height: 1056 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('prancheta-convite-conta', String(Date.now()));
      localStorage.setItem('prancheta:novidades-vistas', '2026-10-30c');
    } catch {
      /* */
    }
  });
  const admin = await ctx.newPage();
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  await admin.goto('/#/ligas');
  await admin.getByRole('button', { name: 'Não tem conta? Cadastre-se' }).click();
  await admin.getByLabel('Nome de treinador').fill('Você');
  await admin.getByLabel('E-mail').fill(`e2e-${id}@prancheta.test`);
  await admin.getByLabel('Senha').fill(`senha-${id}`);
  await admin.getByRole('button', { name: 'Criar conta e entrar' }).click();
  await expect(admin.getByText('Minhas ligas')).toBeVisible();

  mkdirSync(join(OUT, 'webm'), { recursive: true });
  await admin.screencast.start({ path: join(OUT, 'webm', 'liga.webm'), size: { width: 594, height: 1056 }, quality: 95, fps: 30 });
  inicio = Date.now();
  pararGravacao = () => admin.screencast.stop();

  await seg('l_ligas', 3500);
  await admin.getByRole('button', { name: 'Nova liga' }).click();
  await seg('l_nova', 6000, async () => {
    await esperar(600);
    await admin.getByLabel('Nome da liga').pressSequentially('Liga dos Amigos', { delay: 70 });
  });
  await admin.getByRole('checkbox', { name: 'Aparecer no lobby (qualquer um pode achar e entrar)' }).uncheck(); // privada: fora do lobby
  await admin.getByRole('button', { name: 'Criar e escolher meu time' }).click();
  await admin.getByText('Flamengo', { exact: true }).first().waitFor({ timeout: 180_000 });
  await seg('l_clube', 5000, async () => {
    await esperar(800);
    await admin.getByText('Flamengo', { exact: true }).first().click();
  });
  await admin.getByRole('button', { name: 'Confirmar e entrar' }).click();
  await admin.waitForURL(/#\/jogo/, { timeout: 180_000 });
  await admin.goto('/#/liga');
  const codigo = (await admin.locator('code').first().textContent())!.trim();
  await topo(admin);
  await seg('l_codigo', 5500);

  // o amigo entra com o código e escolhe outro clube
  const amigo = await novoTreinador(browser, 'Seu Amigo');
  await amigo.getByPlaceholder('Ex.: 3F9A1C2B').fill(codigo);
  await amigo.getByRole('button', { name: 'Entrar na liga' }).click();
  await escolherTime(amigo, 'Palmeiras');
  await amigo.goto('/#/liga');
  await expect(admin.getByText('palmeiras').first()).toBeVisible({ timeout: 120_000 });
  await topo(admin);
  await seg('l_membros', 5000);

  // chat da liga
  await amigo.getByLabel('Mensagem').fill('Bora jogar, Mengão? Vai cair!');
  await amigo.getByRole('button', { name: 'Enviar' }).click();
  const msg = admin.getByText('Bora jogar, Mengão? Vai cair!');
  await expect(msg).toBeVisible({ timeout: 60_000 });
  await msg.scrollIntoViewIfNeeded();
  await admin.evaluate(() => window.scrollBy(0, 220)); // sobra espaço para o campo de mensagem
  await seg('l_chat', 5000);

  // os dois marcam "Pronto" e o dia avança junto (no topo: bolinhas de pronto dos membros)
  await topo(admin);
  await seg('l_pronto', 4500, async () => {
    await admin.getByRole('button', { name: /^Pronto/ }).click();
    await expect(amigo.getByRole('button', { name: /Pronto.*1\/2/ })).toBeVisible({ timeout: 60_000 });
  });
  await seg('l_avanco', 5000, async () => {
    await amigo.getByRole('button', { name: /^Pronto/ }).click();
    await expect(turno(admin)).toHaveText(/turno 1/, { timeout: 120_000 });
  });

  // de volta ao painel: as rodadas avançam até o dia de jogo do anfitrião (a primeira fica na câmera)
  await admin.goto('/#/jogo');
  const data = (p: import('@playwright/test').Page) => p.locator('header a.chip[href="#/calendario"]').first();
  const prontoBtn = (p: import('@playwright/test').Page) => p.getByRole('button', { name: /^Pronto \d+\/\d+$/ });
  const bolaHoje = admin.getByRole('button', { name: '⚽', exact: true });
  let gravouDias = false;
  for (let i = 0; i < 25; i++) {
    await esperar(1200);
    if (await bolaHoje.isVisible().catch(() => false)) break;
    const antes = (await data(admin).textContent()) ?? '';
    const rodada = async () => {
      await prontoBtn(admin).click();
      await prontoBtn(amigo).click();
      await expect(data(admin)).not.toHaveText(antes, { timeout: 180_000 });
      await expect(data(amigo)).toHaveText((await data(admin).textContent()) ?? '', { timeout: 180_000 });
    };
    if (!gravouDias) {
      await seg('l_dias', 6000, rodada);
      gravouDias = true;
    } else await rodada();
  }
  await expect(bolaHoje).toBeVisible();

  // dia de jogo: os dois times, partida ao vivo, intervalo e fim
  await bolaHoje.click();
  await expect(admin.getByRole('heading', { name: 'Hoje tem jogo' })).toBeVisible({ timeout: 60_000 });
  await seg('l_hoje', 5500);
  await admin.getByRole('button', { name: /Jogar e assistir/ }).click();
  await admin.getByRole('button', { name: /Jogar$/ }).first().click({ timeout: 60_000 });
  await admin.getByRole('button', { name: '2x' }).click();
  await seg('l_partida', 13_000);
  await admin.getByRole('button', { name: '4x' }).click();
  await seg('l_rapido', 7000);
  const fimJogo = admin.getByText('Fim de jogo', { exact: true });
  const intervalo = admin.getByRole('button', { name: /Começar o 2º tempo/ });
  let gravouIntervalo = false;
  for (let i = 0; i < 300 && !(await fimJogo.isVisible().catch(() => false)); i++) {
    if (await intervalo.isVisible().catch(() => false)) {
      if (!gravouIntervalo) {
        await seg('l_intervalo', 4500);
        gravouIntervalo = true;
      }
      await intervalo.click({ timeout: 3000 }).catch(() => {});
      await seg('l_segundo', 6000);
    } else if (await admin.getByRole('button', { name: 'Ir para o fim' }).isVisible().catch(() => false)) {
      await admin.getByRole('button', { name: 'Ir para o fim' }).click({ timeout: 3000 }).catch(() => {});
    }
    await esperar(400);
  }
  await expect(fimJogo).toBeVisible();
  await seg('l_fim', 6000, async () => {
    await esperar(2500);
    await admin.mouse.wheel(0, 500);
  });

  // a rodada avança com o "Pronto" dos dois e os resultados dos amigos aparecem na liga
  await admin.getByRole('button', { name: 'Voltar ao painel' }).click();
  await esperar(1000);
  const antesRodada = (await data(admin).textContent()) ?? '';
  await seg('l_rodada', 6000, async () => {
    // quem já está pronto não tem o botão "Pronto n/n" (mostra "✓ Pronto")
    await prontoBtn(admin).click({ timeout: 5000 }).catch(() => {});
    await prontoBtn(amigo).click({ timeout: 5000 }).catch(() => {});
    await expect(data(admin)).not.toHaveText(antesRodada, { timeout: 180_000 });
  });
  await admin.goto('/#/liga');
  await admin.getByText('Jogos dos amigos').first().scrollIntoViewIfNeeded();
  await admin.evaluate(() => window.scrollBy(0, 120));
  await seg('l_amigos', 5500);

  await admin.screencast.stop();
  pararGravacao = null;
  await ctx.close();
  await amigo.context().close();
});
