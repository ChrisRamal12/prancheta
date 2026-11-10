import { test, expect, type Page, type Browser, type BrowserContext } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Gravação das cenas dos Reels (não é teste de verdade; só roda com VIDEO=<pasta>).
 * Celular 432×768 com DPR 2 = quadros 864×1536, o tamanho da "tela" na montagem.
 */
const OUT = process.env.VIDEO ?? '';
test.skip(!OUT, 'só para gravar vídeos (VIDEO=<pasta>)');
test.setTimeout(900_000);
test.use({ actionTimeout: 20_000 });

const tempos: Record<string, number[]> = {};
const marcas: Record<string, number> = {};
function salvarMeta() {
  const arqT = join(OUT, 'tempos.json');
  const arqM = join(OUT, 'marcas.json');
  const t = existsSync(arqT) ? JSON.parse(readFileSync(arqT, 'utf8')) : {};
  const m = existsSync(arqM) ? JSON.parse(readFileSync(arqM, 'utf8')) : {};
  writeFileSync(arqT, JSON.stringify({ ...t, ...tempos }));
  writeFileSync(arqM, JSON.stringify({ ...m, ...marcas }, null, 1));
}

/** VIDEO_MODO=video: grava vídeo contínuo (fluido) e só anota onde cada cena começa e termina. */
const MODO_VIDEO = process.env.VIDEO_MODO === 'video';
let inicioVideo = 0;

async function gravar(page: Page, id: string, ms: number, acao?: (t0: number) => Promise<unknown>) {
  if (MODO_VIDEO) {
    const t0 = Date.now();
    if (acao) await acao(t0);
    const resto = ms - (Date.now() - t0);
    if (resto > 0) await esperar(resto);
    const arq = join(OUT, 'segmentos.json');
    const atual = existsSync(arq) ? JSON.parse(readFileSync(arq, 'utf8')) : {};
    atual[id] = [(t0 - inicioVideo) / 1000, (Date.now() - inicioVideo) / 1000];
    writeFileSync(arq, JSON.stringify(atual, null, 1));
    marcas[id + '_mv'] = 1;
    salvarMeta();
    return;
  }
  return gravarQuadros(page, id, ms, acao);
}

async function fechar(ctx: BrowserContext, page: Page, _nome: string) {
  if (MODO_VIDEO) await page.screencast.stop();
  await ctx.close();
}

/** Grava quadros por `ms` (ou até a ação terminar, o que for maior). */
async function gravarQuadros(page: Page, id: string, ms: number, acao?: (t0: number) => Promise<unknown>) {
  const dir = join(OUT, 'cenas', id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ts: number[] = [];
  let feita = !acao;
  const t0 = Date.now();
  const loop = (async () => {
    let i = 0;
    while ((!feita || Date.now() - t0 < ms) && Date.now() - t0 < 120_000) {
      await page.screenshot({ path: join(dir, String(i++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 88 });
      ts.push(Date.now() / 1000);
    }
  })();
  if (acao) {
    await acao(t0);
    feita = true;
  }
  await loop;
  tempos[id] = ts;
  salvarMeta();
}

async function celular(browser: Browser, nome: string) {
  // No vídeo contínuo a janela é maior (594×1056, ainda layout de celular) porque o screencast grava em pixels CSS.
  const ctx = await browser.newContext(
    MODO_VIDEO
      ? { viewport: { width: 594, height: 1056 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }
      : { viewport: { width: 432, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  );
  const page = await ctx.newPage();
  if (MODO_VIDEO) {
    mkdirSync(join(OUT, 'webm'), { recursive: true });
    await page.screencast.start({ path: join(OUT, 'webm', nome + '.webm'), size: { width: 594, height: 1056 }, quality: 95, fps: 30 });
  }
  inicioVideo = Date.now();
  // sem o aviso de novidades por cima das cenas
  await page.addInitScript(() => {
    try {
      localStorage.setItem('prancheta:novidades-vistas', '2026-10-24e');
    } catch {
      /* */
    }
  });
  return { ctx, page };
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function rolar(page: Page, total: number, passos = 12, pausa = 140) {
  for (let i = 0; i < passos; i++) {
    await page.mouse.wheel(0, total / passos);
    await esperar(pausa);
  }
}

async function ateJogo(page: Page) {
  const hoje = page.getByRole('button', { name: /Jogo hoje/ }).first();
  for (let i = 0; i < 10 && !(await hoje.isVisible().catch(() => false)); i++) {
    await page.getByRole('button', { name: 'Avançar até a próxima partida' }).click();
    await expect(page.getByRole('button', { name: /Avançar até a próxima partida|Jogo hoje/ }).first()).toBeVisible({ timeout: 120_000 });
  }
}

test('técnico do Santos: cenas dos vídeos da liga e do Mbappé', async ({ browser }) => {
  const { ctx, page } = await celular(browser, 'tecnico');
  // conta e liga: a tela de cadastro (sem enviar nada)
  await page.goto('/#/ligas');
  await expect(page.getByText(/Não tem conta\? Cadastre-se/)).toBeVisible({ timeout: 60_000 });
  await gravar(page, 'o_conta', 5200, async () => {
    await esperar(500);
    await page.getByText(/Não tem conta\? Cadastre-se/).click();
    await esperar(400);
    await page.getByLabel('Nome de treinador').pressSequentially('Professor da Resenha', { delay: 55 });
    await page.getByLabel('E-mail').pressSequentially('voce@email.com', { delay: 55 });
  });

  await page.goto('/');
  await page.getByText('Novo jogo solo').click();
  await page.getByText('Corinthians', { exact: true }).first().waitFor({ timeout: 120_000 });
  await gravar(page, 'm_clubes', 6000, async () => {
    for (const c of ['Corinthians', 'São Paulo', 'Palmeiras', 'Flamengo', 'Santos']) {
      await page.getByText(c, { exact: true }).first().scrollIntoViewIfNeeded();
      await page.getByText(c, { exact: true }).first().click();
      await esperar(900);
    }
  });
  await page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor');
  await page.getByRole('button', { name: 'Começar carreira' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });

  for (const [id, comp] of [
    ['o_tabela', 'BRA_A-2026'],
    ['m_libertadores', 'LIB-2026'],
    ['m_copas', 'CDB-2026'],
    ['m_copinha', 'COPINHA-2026'],
  ] as const) {
    await page.goto(`/#/competicao/${comp}`);
    await page.waitForTimeout(1500);
    await gravar(page, id, 6000, () => rolar(page, 700, 20, 220));
  }

  await page.goto('/#/mercado');
  await page.waitForTimeout(1500);
  await gravar(page, 'm_mercado', 4500, async () => {
    await esperar(400);
    await page.getByLabel('Buscar por nome ou clube').pressSequentially('Mbappé', { delay: 110 });
    await esperar(1500);
  });
  await page.goto('/#/jogador/p-q21621995');
  await page.waitForTimeout(1500);
  await gravar(page, 'm_mbappe', 4600, async () => {
    await esperar(1800);
    await page.getByRole('button', { name: 'Fazer proposta' }).click();
  });

  // fora das câmeras: o editor de elencos do modo solo leva o Mbappé para o Santos
  await page.goto('/#/editor');
  await page.getByPlaceholder('Buscar jogador…').fill('Mbapp');
  await page.locator('li', { hasText: 'Kylian Mbapp' }).getByRole('button', { name: 'Editar' }).first().click();
  await page.getByLabel('Clube (id)').fill('santos');
  await page.getByRole('button', { name: /Salvar/ }).click();
  await page.waitForTimeout(800);
  await page.goto('/#/elenco');
  await page.waitForTimeout(1500);
  await page.locator('select').first().selectOption('ovr');
  await page.waitForTimeout(600);
  await gravar(page, 'm_santos', 4600, () => rolar(page, 200, 10, 260));

  // o cartão do dia passando os dias até o jogo
  await page.goto('/#/jogo');
  await page.waitForTimeout(1500);
  await gravar(page, 'o_dias', 6500, async () => {
    await page.getByRole('button', { name: 'Avançar até a próxima partida' }).first().click();
    await esperar(6000);
  });
  await ateJogo(page);
  await page.getByRole('button', { name: /Jogo hoje/ }).first().click();
  await page.getByRole('button', { name: /Jogar e assistir/ }).click();
  await page.getByRole('button', { name: /Jogar$/ }).first().click();
  await page.getByRole('button', { name: '2x' }).click();
  await gravar(page, 'o_partida', 9000);
  await fechar(ctx, page, 'tecnico');
});

test('carreira de jogador (raiz): cenas do vídeo do modo novo', async ({ browser }) => {
  const { ctx, page } = await celular(browser, 'jogador');
  await page.goto('/#/novo-atleta');
  await page.getByRole('button', { name: /Modo raiz/ }).waitFor({ timeout: 120_000 });
  await gravar(page, 'j_criacao', 6000, async () => {
    await page.getByRole('button', { name: /Modo raiz/ }).click();
    await esperar(300);
    for (const t of [2, 4, 6, 5]) {
      await page.getByRole('button', { name: `Tom de pele ${t}` }).click();
      await esperar(220);
    }
    for (const c of ['Topete', 'Cacheado', 'Raspado']) {
      await page.getByRole('button', { name: c, exact: true }).click();
      await esperar(260);
    }
    await page.getByRole('button', { name: 'Cavanhaque', exact: true }).click();
    await esperar(300);
    await page.getByLabel('Altura').scrollIntoViewIfNeeded();
    for (const a of [170, 178, 186, 192]) {
      await page.getByLabel('Altura').fill(String(a));
      await esperar(220);
    }
    await page.getByRole('button', { name: 'ZAG: Zagueiro' }).click();
    await esperar(700);
  });
  await page.getByPlaceholder('Ex.: Ronaldo Nazário').fill('Seu Nome Aqui');
  await page.getByPlaceholder('Ex.: Ronaldinho').fill('Você');
  await page.getByRole('button', { name: 'Sortear meu clube e assinar' }).click();
  await page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await expect(page.getByRole('heading', { name: 'Você' })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await gravar(page, 'j_painel', 8000, () => rolar(page, 1500, 30, 220));

  await page.goto('/#/vida');
  await page.waitForTimeout(1200);
  await gravar(page, 'j_vida', 5000, async () => {
    await rolar(page, 900, 12, 160);
    await page.locator('div', { hasText: /^Chuteira de alta performance/ }).getByRole('button', { name: 'Comprar' }).first().click();
    await esperar(1200);
  });

  // jogo ao vivo até o primeiro momento de decisão
  await page.goto('/#/jogo');
  await ateJogo(page);
  await page.getByRole('button', { name: '▶ Assistir ao jogo' }).click();
  await page.getByRole('button', { name: /Jogar$/ }).first().click();
  await page.getByRole('button', { name: '2x' }).click();
  const decisao = page.getByRole('dialog').filter({ hasText: 'Momento de decisão' });
  await gravar(page, 'j_decisao', 3000, async (t0) => {
    // o jogador sorteado pode não ter lances de decisão: espera até o fim do jogo e desiste da cena
    const limite = Date.now() + 200_000;
    const segundoTempo = page.getByRole('button', { name: /Começar o 2º tempo/ });
    while (!(await decisao.isVisible().catch(() => false))) {
      if (Date.now() > limite || (await page.getByRole('button', { name: /Assistir replay/ }).isVisible().catch(() => false))) {
        delete marcas.j_decisao;
        return;
      }
      if (await segundoTempo.isVisible().catch(() => false)) await segundoTempo.click({ timeout: 3000 }).catch(() => {});
      await esperar(250);
    }
    marcas.j_decisao = (Date.now() - t0) / 1000;
    await esperar(2200);
    await decisao.getByRole('button', { name: /Driblar|Chutar|Lançar/ }).first().click();
    await esperar(3500);
  });
  // o jogo segue até o fim sem câmera
  for (let i = 0; i < 300 && !(await page.getByRole('button', { name: /Assistir replay/ }).isVisible().catch(() => false)); i++) {
    if (await decisao.isVisible().catch(() => false)) await decisao.getByRole('button', { name: /Deixar o lance fluir/ }).click();
    else if (await page.getByRole('button', { name: /Começar o 2º tempo/ }).isVisible().catch(() => false)) await page.getByRole('button', { name: /Começar o 2º tempo/ }).click();
    else if (await page.getByRole('button', { name: /Ir para o fim/ }).isVisible().catch(() => false)) await page.getByRole('button', { name: /Ir para o fim/ }).click({ timeout: 3000 }).catch(() => {});
    else await page.waitForTimeout(300);
  }

  // até aparecer uma escolha do dia a dia
  await page.goto('/#/jogo');
  const escolha = page.getByRole('region', { name: 'Escolha' });
  for (let i = 0; i < 80 && !(await escolha.isVisible().catch(() => false)); i++) {
    if (await page.getByRole('button', { name: 'Simular rápido' }).isVisible().catch(() => false)) {
      await page.getByRole('button', { name: 'Simular rápido' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Continuar' }).click({ timeout: 120_000 });
      await page.goto('/#/jogo');
    } else if (await page.getByRole('button', { name: /Jogo hoje/ }).first().isVisible().catch(() => false)) {
      await page.getByRole('button', { name: /Jogo hoje/ }).first().click();
    } else {
      await page.getByRole('button', { name: 'Avançar 1 dia' }).first().click();
      await page.waitForTimeout(500);
    }
  }
  await escolha.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(600);
  await gravar(page, 'j_escolha', 7000, async () => {
    await esperar(3000);
    await escolha.getByRole('button').first().click();
    await esperar(3500);
  });
  await fechar(ctx, page, 'jogador');
});
