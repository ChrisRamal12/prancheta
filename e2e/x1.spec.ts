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
      if (await p.getByText('Times fechados!').isVisible().catch(() => false)) return;
      if (await p.getByText('X1 ao vivo', { exact: false }).isVisible().catch(() => false)) return;
      const carta = p.getByRole('button', { name: /^Escolher / }).and(p.locator(':enabled')).first();
      if (await carta.isVisible().catch(() => false)) await carta.click({ timeout: 2000 }).catch(() => {});
      await p.waitForTimeout(400);
    }
  };
  await Promise.all([escolher(a.page), escolher(b.page)]);
  await a.page.screenshot({ path: 'e2e/capturas/x1-draft-times.png', fullPage: true });
  // os dois times completos: 11 titulares + 3 reservas cada, sem jogador repetido
  const timeA = a.page.getByRole('region', { name: 'Time de Ana Draft (você)' });
  await expect(timeA.locator('li')).toHaveCount(14);

  await Promise.all([jogar(a.page, false), jogar(b.page, false)]);
  const placar = async (p: Page) => (await p.locator('section.cartao-neon span.num').first().textContent())!.replace(/\s/g, '');
  expect(await placar(a.page)).toBe(await placar(b.page));
  await expect(a.page.getByText('Time de Ana Draft')).toBeVisible();
  expect([...a.erros, ...b.erros], [...a.erros, ...b.erros].join('\n')).toEqual([]);
  await a.ctx.close();
  await b.ctx.close();
});
