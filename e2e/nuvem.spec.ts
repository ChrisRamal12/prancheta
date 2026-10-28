import { test, expect, type Page, type BrowserContext } from '@playwright/test';

/**
 * Save na conta (migração 0011) com o Supabase simulado: o aparelho A sobe a carreira e o aparelho B
 * (outro navegador, mesma conta) baixa e continua. Nada vai para o servidor de verdade.
 */
const REF = (process.env.VITE_SUPABASE_URL ?? 'https://pdwtgwezdmsjkvntdxnz.supabase.co').replace(/^https:\/\/([^.]+)\..*$/, '$1');
const UID = '0e2e0e2e-0000-4000-8000-00000000c10d';

/** Sessão falsa do supabase-js (não expira durante o teste). */
function sessao() {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.assinatura`;
  return {
    access_token: token,
    refresh_token: 'refresh-e2e',
    token_type: 'bearer',
    expires_in: 24 * 3600,
    expires_at: exp,
    user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'nuvem@e2e.test', user_metadata: { nome: 'Técnico Nuvem' }, app_metadata: {}, created_at: new Date().toISOString() },
  };
}

/** O supabase-js manda o Blob em multipart/form-data: o Storage guarda só a parte do arquivo. */
function arquivoDoUpload(corpo: Buffer, tipo: string): Buffer {
  const fronteira = /boundary=(.+)$/.exec(tipo)?.[1];
  if (!fronteira) return corpo;
  const partes = corpo.toString('latin1').split(`--${fronteira}`);
  const arquivo = partes.find((p) => /filename=/.test(p) || /application\/(gzip|octet-stream)/.test(p)) ?? '';
  // o bucket "saves" só aceita gzip: o Storage de verdade recusa outro tipo (foi o erro de octet-stream no celular)
  expect(/content-type: application\/gzip/i.test(arquivo.split('\r\n\r\n')[0]), 'o arquivo precisa ir como application/gzip').toBe(true);
  const inicio = arquivo.indexOf('\r\n\r\n') + 4;
  return Buffer.from(arquivo.slice(inicio, arquivo.length - 2), 'latin1');
}

/** "Servidor" compartilhado pelos dois aparelhos. */
const servidor: { arquivo: Buffer | null; ficha: Record<string, unknown> | null; uploads: number } = { arquivo: null, ficha: null, uploads: 0 };

async function aparelho(ctx: BrowserContext): Promise<{ page: Page; erros: string[] }> {
  await ctx.addInitScript(
    ([chave, s]) => {
      localStorage.setItem(chave as string, s as string);
      localStorage.setItem('prancheta-convite-conta', String(Date.now()));
    },
    [`sb-${REF}-auth-token`, JSON.stringify(sessao())],
  );
  await ctx.route('**/rest/v1/rpc/**', (r) => r.fulfill({ json: null }));
  await ctx.route('**/rest/v1/saves_nuvem**', async (r) => {
    const m = r.request().method();
    if (m === 'GET') return r.fulfill({ json: servidor.ficha ? [servidor.ficha] : [] });
    if (m === 'POST') {
      servidor.ficha = { ...(r.request().postDataJSON() as Record<string, unknown>) };
      return r.fulfill({ status: 201, json: [] });
    }
    if (m === 'DELETE') {
      servidor.ficha = null;
      return r.fulfill({ status: 204, body: '' });
    }
    return r.fulfill({ status: 405, body: '' });
  });
  await ctx.route(`**/storage/v1/object/**`, async (r) => {
    const m = r.request().method();
    expect(r.request().url()).toContain(`saves/${UID}/carreira.json.gz`);
    if (m === 'POST' || m === 'PUT') {
      servidor.arquivo = arquivoDoUpload(r.request().postDataBuffer()!, r.request().headers()['content-type'] ?? '');
      servidor.uploads++;
      return r.fulfill({ json: { Key: `saves/${UID}/carreira.json.gz` } });
    }
    if (m === 'GET' && servidor.arquivo) return r.fulfill({ status: 200, body: servidor.arquivo, contentType: 'application/gzip' });
    return r.fulfill({ status: 404, json: { message: 'not found' } });
  });
  const page = await ctx.newPage();
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && erros.push(m.text()));
  return { page, erros };
}

test('save na conta: um aparelho sobe a carreira, outro baixa e continua', async ({ browser }) => {
  // aparelho A: nova carreira e "salvar na conta"
  const ctxA = await browser.newContext();
  const a = await aparelho(ctxA);
  await a.page.goto('/');
  await expect(a.page.getByText('Conectado como', { exact: false })).toBeVisible({ timeout: 60_000 });
  await a.page.getByText('Novo jogo solo').click();
  await a.page.getByPlaceholder('Ex.: Professor Pardal').fill('Professor Nuvem');
  await a.page.getByText('Flamengo', { exact: true }).first().click({ timeout: 120_000 });
  await a.page.getByRole('button', { name: 'Começar carreira' }).click();
  await a.page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await a.page.goto('/');
  await a.page.getByRole('button', { name: 'Salvar na conta' }).click();
  await expect(a.page.getByText('Carreira salva na sua conta.')).toBeVisible({ timeout: 60_000 });
  expect(servidor.uploads).toBe(1);
  expect(servidor.arquivo!.length).toBeGreaterThan(100_000);
  expect([...servidor.arquivo!.subarray(0, 2)]).toEqual([0x1f, 0x8b]); // gzip
  expect(servidor.ficha).toMatchObject({ user_id: UID, clube: 'Flamengo', nome: 'Professor Nuvem' });
  await expect(a.page.getByRole('region', { name: 'Carreira salva na conta' })).toContainText('este aparelho está em dia');
  expect(a.erros, a.erros.join('\n')).toEqual([]);
  await ctxA.close();

  // aparelho B: sem saves locais, acha a carreira na conta e continua
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const b = await aparelho(ctxB);
  await b.page.goto('/');
  const cartao = b.page.getByRole('region', { name: 'Carreira salva na conta' });
  await expect(cartao).toContainText('Flamengo', { timeout: 60_000 });
  await expect(cartao).toContainText('ainda não está neste aparelho');
  await b.page.screenshot({ path: 'e2e/capturas/nuvem-outro-aparelho.png' });
  await cartao.getByRole('button', { name: 'Baixar e continuar' }).click();
  await b.page.waitForURL(/#\/jogo/, { timeout: 120_000 });
  await expect(b.page.getByText('Flamengo').first()).toBeVisible();
  // a carreira baixada passa a sincronizar deste aparelho
  expect(await b.page.evaluate(() => localStorage.getItem('prancheta-nuvem-slot'))).toBe(servidor.ficha!.slot);
  expect(b.erros, b.erros.join('\n')).toEqual([]);
  await ctxB.close();
});
