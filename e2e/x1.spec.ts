import { test, expect, type Page } from '@playwright/test';
import { temSupabase } from './liga-comum';

/**
 * X1 online com o Supabase Realtime de verdade (só broadcast: nada é gravado no banco).
 * Dois navegadores: o anfitrião cria a sala, o convidado entra pelo link, os dois escolhem clube,
 * o convidado muda a postura durante o jogo, e no fim os dois veem o mesmo placar.
 */
test.skip(!temSupabase, 'Supabase não configurado');

async function aparelho(browser: import('@playwright/test').Browser, nome: string, celular = false) {
  const ctx = await browser.newContext(celular ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await ctx.addInitScript((n) => {
    localStorage.setItem('prancheta-x1-nome', n as string);
    localStorage.setItem('prancheta-convite-conta', String(Date.now()));
  }, nome);
  const page = await ctx.newPage();
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  return { ctx, page, erros };
}

async function escolher(page: Page, clube: string) {
  await page.getByPlaceholder('Buscar clube ou UF…').fill(clube);
  await page.getByText(clube, { exact: true }).first().click();
  await page.getByRole('button', { name: 'Pronto', exact: true }).click();
}

/** Assiste até o resultado, fechando o intervalo; `mexer` faz uma mudança tática no meio do jogo. */
async function jogar(page: Page, mexer: boolean) {
  let mexeu = false;
  const fim = page.getByRole('heading', { name: /Vitória!|Derrota/ });
  for (let i = 0; i < 600 && !(await fim.isVisible().catch(() => false)); i++) {
    const intervalo = page.getByRole('button', { name: /Começar o 2º tempo/ });
    if (await intervalo.isVisible().catch(() => false)) await intervalo.click().catch(() => {});
    if (mexer && !mexeu && i > 15) {
      const tatica = page.getByRole('button', { name: 'Tática e substituições' });
      if (await tatica.isVisible().catch(() => false)) {
        await tatica.click({ timeout: 10_000 });
        await page.getByRole('dialog').getByRole('button', { name: 'Ataque total' }).first().click({ timeout: 10_000 });
        await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click({ timeout: 10_000 });
        mexeu = true;
      }
    }
    await page.waitForTimeout(500);
  }
  await expect(fim).toBeVisible();
  if (mexer) expect(mexeu).toBe(true);
}

test('X1: dois técnicos, dois aparelhos, o mesmo jogo', async ({ browser }) => {
  test.setTimeout(600_000);
  const a = await aparelho(browser, 'Anfitrião E2E');
  await a.page.goto('/#/x1');
  await a.page.getByRole('button', { name: 'Criar sala' }).click();
  const codigo = (await a.page.locator('p.num').filter({ hasText: /^[A-Z2-9]{5}$/ }).first().textContent({ timeout: 120_000 }))!.trim();
  expect(codigo).toMatch(/^[A-Z2-9]{5}$/);

  const b = await aparelho(browser, 'Convidado E2E', true);
  await b.page.goto(`/#/x1/${codigo}`);
  await expect(a.page.getByRole('region', { name: 'Adversário' })).toContainText('Convidado E2E', { timeout: 120_000 });
  await expect(b.page.getByRole('region', { name: 'Adversário' })).toContainText('Anfitrião E2E', { timeout: 30_000 });

  await escolher(a.page, 'Flamengo');
  await escolher(b.page, 'Palmeiras');
  await expect(a.page.getByText('X1 ao vivo', { exact: false })).toBeVisible({ timeout: 60_000 });
  await expect(b.page.getByText('X1 ao vivo', { exact: false })).toBeVisible({ timeout: 60_000 });
  await a.page.screenshot({ path: 'e2e/capturas/x1-anfitriao.png' });
  await b.page.screenshot({ path: 'e2e/capturas/x1-convidado.png' });

  await Promise.all([jogar(a.page, false), jogar(b.page, true)]);
  const placar = async (p: Page) => (await p.locator('section.cartao-neon span.num').first().textContent())!.replace(/\s/g, '');
  const [pa, pb] = [await placar(a.page), await placar(b.page)];
  expect(pa).toBe(pb);
  const [ra, rb] = [await a.page.getByRole('heading', { name: /Vitória!|Derrota/ }).textContent(), await b.page.getByRole('heading', { name: /Vitória!|Derrota/ }).textContent()];
  expect(ra).not.toBe(rb); // um ganha, o outro perde (empate vai para os pênaltis)
  await a.page.screenshot({ path: 'e2e/capturas/x1-resultado.png' });
  expect([...a.erros, ...b.erros], [...a.erros, ...b.erros].join('\n')).toEqual([]);

  // revanche: os dois voltam para a sala
  await a.page.getByRole('button', { name: 'Revanche' }).click();
  await expect(a.page.getByRole('button', { name: 'Pronto', exact: true })).toBeVisible();
  await expect(b.page.getByRole('button', { name: 'Pronto', exact: true })).toBeVisible({ timeout: 30_000 });
  await a.ctx.close();
  await b.ctx.close();
});

test('X1 draft Brasileirão: pacotes, escolhas alternadas e o jogo', async ({ browser }) => {
  test.setTimeout(600_000);
  const a = await aparelho(browser, 'Ana Draft');
  await a.page.goto('/#/x1');
  await a.page.getByRole('button', { name: 'Criar sala' }).click();
  const codigo = (await a.page.locator('p.num').filter({ hasText: /^[A-Z2-9]{5}$/ }).first().textContent({ timeout: 120_000 }))!.trim();
  await a.page.getByRole('group', { name: 'Modo' }).getByRole('button', { name: 'Draft Brasileirão' }).click();

  const b = await aparelho(browser, 'Beto Draft', true);
  await b.page.goto(`/#/x1/${codigo}`);
  await expect(b.page.getByText('Modo: Draft Brasileirão')).toBeVisible({ timeout: 120_000 });
  await b.page.getByRole('group', { name: 'Formação' }).getByRole('button', { name: '3-5-2' }).click();
  await a.page.getByRole('button', { name: 'Pronto para o draft' }).click();
  await b.page.getByRole('button', { name: 'Pronto para o draft' }).click();

  // os dois abrem pacotes e escolhem na sua vez (o primeiro pacote aparece animado)
  await expect(a.page.getByRole('list', { name: 'Cartas do pacote' })).toBeVisible({ timeout: 60_000 });
  await a.page.waitForTimeout(800);
  await a.page.screenshot({ path: 'e2e/capturas/x1-draft-abrindo.png' });
  await a.page.waitForTimeout(2500);
  await a.page.screenshot({ path: 'e2e/capturas/x1-draft-pacote.png' });
  const escolher = async (p: Page) => {
    for (let i = 0; i < 400; i++) {
      if (await p.getByRole('region', { name: 'Ajuste final' }).isVisible().catch(() => false)) return;
      if (await p.getByText('X1 ao vivo', { exact: false }).isVisible().catch(() => false)) return;
      const carta = p.getByRole('button', { name: /^Escolher / }).and(p.locator(':enabled')).first();
      if (await carta.isVisible().catch(() => false)) await carta.click({ timeout: 2000 }).catch(() => {});
      await p.waitForTimeout(400);
    }
  };
  await Promise.all([escolher(a.page), escolher(b.page)]);
  // ajuste final: 11 titulares + 2 reservas; Ana troca dois jogadores de lugar e os dois ficam prontos
  const ajusteA = a.page.getByRole('region', { name: 'Ajuste final' });
  await expect(ajusteA.locator('li')).toHaveCount(13);
  const antes = await ajusteA.locator('li').nth(10).textContent();
  await ajusteA.locator('li').nth(10).getByRole('button').click();
  await ajusteA.locator('li').nth(11).getByRole('button').click();
  expect(await ajusteA.locator('li').nth(10).textContent()).not.toBe(antes);
  await a.page.screenshot({ path: 'e2e/capturas/x1-draft-ajuste.png', fullPage: true });
  await a.page.getByRole('button', { name: 'Pronto para o apito' }).click();
  await b.page.getByRole('button', { name: 'Pronto para o apito' }).click();

  await Promise.all([jogar(a.page, false), jogar(b.page, false)]);
  const placar = async (p: Page) => (await p.locator('section.cartao-neon span.num').first().textContent())!.replace(/\s/g, '');
  expect(await placar(a.page)).toBe(await placar(b.page));
  await expect(a.page.getByText('Time de Ana Draft')).toBeVisible();
  expect([...a.erros, ...b.erros], [...a.erros, ...b.erros].join('\n')).toEqual([]);
  await a.ctx.close();
  await b.ctx.close();
});

test('X1 contra o computador: draft, ajuste final e partida (sem servidor)', async ({ page }) => {
  test.setTimeout(400_000);
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('prancheta-x1-nome', 'Solo E2E');
    localStorage.setItem('prancheta-convite-conta', String(Date.now()));
  });
  await page.goto('/#/x1');
  await page.getByRole('button', { name: 'Jogar contra a IA' }).click();
  const cfg = page.getByRole('region', { name: 'Contra o computador' });
  await cfg.getByRole('group', { name: 'Banco de jogadores' }).getByRole('button', { name: 'Brasileirão' }).click();
  await cfg.getByRole('group', { name: 'Nível do computador' }).getByRole('button', { name: 'Difícil' }).click();
  await page.getByRole('button', { name: 'Abrir o primeiro pacote' }).click();
  // o computador escolhe sozinho na vez dele; eu escolho na minha
  for (let i = 0; i < 400; i++) {
    if (await page.getByRole('region', { name: 'Ajuste final' }).isVisible().catch(() => false)) break;
    const carta = page.getByRole('button', { name: /^Escolher / }).and(page.locator(':enabled')).first();
    if (await carta.isVisible().catch(() => false)) await carta.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  const ajuste = page.getByRole('region', { name: 'Ajuste final' });
  await expect(ajuste.locator('li')).toHaveCount(13);
  await page.getByRole('button', { name: 'Pronto para o apito' }).click();
  await page.getByRole('button', { name: '▶ Jogar' }).click();
  await page.getByRole('button', { name: 'Ir para o fim' }).click();
  await expect(page.getByRole('heading', { name: /Vitória!|Derrota/ })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('Computador (Difícil)')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'X1 contra a IA' })).toBeVisible();
  await page.screenshot({ path: 'e2e/capturas/x1-ia-resultado.png' });
  await page.getByRole('button', { name: 'Jogar de novo' }).click();
  await expect(page.getByRole('button', { name: 'Abrir o primeiro pacote' })).toBeVisible();
  expect(erros, erros.join('\n')).toEqual([]);
});
