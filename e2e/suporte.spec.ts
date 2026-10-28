import { test, expect, type BrowserContext, type Page } from '@playwright/test';

/**
 * Chat de suporte e página Apoie com o Supabase simulado: o jogador lê os valores, manda o comprovante pelo chat,
 * o admin (no celular) abre a conversa, libera o apoio e responde, e o jogador vê o aviso de resposta nova.
 */
const REF = (process.env.VITE_SUPABASE_URL ?? 'https://pdwtgwezdmsjkvntdxnz.supabase.co').replace(/^https:\/\/([^.]+)\..*$/, '$1');
const U_JOGADOR = '0e2e0e2e-0000-4000-8000-00000000a001';
const U_ADMIN = '0e2e0e2e-0000-4000-8000-00000000a002';
const EMAIL_JOGADOR = 'torcedor.apoiador@e2e.test';

function sessao(id: string, email: string, nome: string) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp, role: 'authenticated' })}.assinatura`;
  return { access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id, aud: 'authenticated', role: 'authenticated', email, user_metadata: { nome }, app_metadata: {}, created_at: new Date().toISOString() } };
}

interface Msg {
  id: number;
  user_id: string;
  de: 'usuario' | 'admin';
  texto: string;
  criado: string;
  lida: boolean;
}
/** "Servidor" compartilhado pelos dois aparelhos. */
const banco: { msgs: Msg[]; seq: number; apoios: { email: string; meses: number | null }[] } = { msgs: [], seq: 1, apoios: [] };
const pub = (m: Msg) => ({ id: m.id, de: m.de, texto: m.texto, criado: m.criado, lida: m.lida });

async function aparelho(ctx: BrowserContext, uid: string, email: string, nome: string, admin: boolean) {
  await ctx.addInitScript(
    ([chave, s]) => {
      localStorage.setItem(chave as string, s as string);
      localStorage.setItem('prancheta-convite-conta', String(Date.now()));
    },
    [`sb-${REF}-auth-token`, JSON.stringify(sessao(uid, email, nome))],
  );
  await ctx.route('**/rest/v1/rpc/*', async (r) => {
    const nome = r.request().url().split('/rpc/')[1].split('?')[0];
    const a = (r.request().postDataJSON() ?? {}) as Record<string, unknown>;
    const json = (v: unknown) => r.fulfill({ json: v });
    switch (nome) {
      case 'eh_superadmin':
        return json(admin);
      case 'suporte_resumo':
        return json({
          nao_lidas: banco.msgs.filter((m) => m.user_id === uid && m.de === 'admin' && !m.lida).length,
          admin: admin ? new Set(banco.msgs.filter((m) => m.de === 'usuario' && !m.lida).map((m) => m.user_id)).size : null,
        });
      case 'suporte_minhas':
        return json(banco.msgs.filter((m) => m.user_id === uid).map(pub));
      case 'suporte_enviar': {
        const m: Msg = { id: banco.seq++, user_id: uid, de: 'usuario', texto: String(a.p_texto).trim(), criado: new Date().toISOString(), lida: false };
        banco.msgs.push(m);
        return json(pub(m));
      }
      case 'suporte_marcar_lidas':
        banco.msgs.filter((m) => m.user_id === uid && m.de === 'admin').forEach((m) => (m.lida = true));
        return json(null);
      case 'admin_suporte_conversas': {
        const por = new Map<string, Msg[]>();
        for (const m of banco.msgs) por.set(m.user_id, [...(por.get(m.user_id) ?? []), m]);
        return json(
          [...por.entries()].map(([id, ms]) => ({
            user_id: id,
            email: EMAIL_JOGADOR,
            nome: 'Torcedor Apoiador',
            ultima: ms.at(-1)!.texto,
            ultima_de: ms.at(-1)!.de,
            ultima_em: ms.at(-1)!.criado,
            nao_lidas: ms.filter((m) => m.de === 'usuario' && !m.lida).length,
            apoiador: banco.apoios.some((x) => x.email === EMAIL_JOGADOR),
          })),
        );
      }
      case 'admin_suporte_conversa': {
        banco.msgs.filter((m) => m.user_id === a.p_user && m.de === 'usuario').forEach((m) => (m.lida = true));
        return json({ email: EMAIL_JOGADOR, nome: 'Torcedor Apoiador', apoiador: banco.apoios.some((x) => x.email === EMAIL_JOGADOR), mensagens: banco.msgs.filter((m) => m.user_id === a.p_user).map(pub) });
      }
      case 'admin_suporte_responder': {
        const m: Msg = { id: banco.seq++, user_id: String(a.p_user), de: 'admin', texto: String(a.p_texto).trim(), criado: new Date().toISOString(), lida: false };
        banco.msgs.push(m);
        return json(pub(m));
      }
      case 'admin_apoiador':
        banco.apoios.push({ email: String(a.p_email), meses: a.p_meses as number | null });
        return json({ email: a.p_email, ate: null });
      case 'admin_apoiadores':
      case 'admin_usuarios':
      case 'admin_ligas':
      case 'admin_solo':
        return json([]);
      case 'admin_resumo':
        return json({ online: 1, online_logados: 1, contas: 2, contas_teste: 0, ligas: 0, ligas_online: 0, por_dia: [] });
      default:
        return json(null);
    }
  });
}

/** Nada pode passar da largura da tela do celular. */
async function semEstouro(page: Page, largura = 390) {
  const m = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > window.innerWidth + 1 && getComputedStyle(el).position !== 'fixed') out.push(`${el.tagName}.${String(el.className).slice(0, 50)} → ${Math.round(r.right)}px`);
    }
    return { largura: document.documentElement.scrollWidth, out: out.slice(0, 10) };
  });
  expect(m.out, m.out.join('\n')).toEqual([]);
  expect(m.largura).toBeLessThanOrEqual(largura);
}

test('suporte: valores do apoio, chat do jogador e resposta do admin no celular', async ({ browser }) => {
  test.setTimeout(240_000);
  const celular = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  const erros: string[] = [];

  // ── jogador: lê os valores e manda o comprovante
  const ctxJ = await browser.newContext(celular);
  await aparelho(ctxJ, U_JOGADOR, EMAIL_JOGADOR, 'Torcedor Apoiador', false);
  const jogador = await ctxJ.newPage();
  jogador.on('pageerror', (e) => erros.push('jogador: ' + e.message));
  await jogador.goto('/#/apoie');
  const planos = jogador.getByRole('region', { name: 'Quanto apoiar' });
  await expect(planos).toContainText('R$ 10', { timeout: 60_000 });
  await expect(planos).toContainText('R$ 25');
  await expect(planos).toContainText('R$ 80');
  await expect(planos).toContainText('R$ 0,01');
  await expect(planos).toContainText('não liberam');
  const como = jogador.getByRole('region', { name: /Como apoiar/ });
  await expect(como).toContainText(EMAIL_JOGADOR);
  await expect(como).toContainText('No campo de mensagem do Pix, escreva o e-mail da sua conta');
  await semEstouro(jogador);
  await jogador.screenshot({ path: 'e2e/capturas/apoie-valores.png', fullPage: true });
  await como.getByRole('button', { name: /Enviar comprovante pelo chat/ }).click();
  const caixa = jogador.getByLabel('Mensagem');
  await expect(caixa).toHaveValue(new RegExp(`Fiz um Pix.*${EMAIL_JOGADOR.replace('.', '\\.')}`));
  await caixa.fill(`Fiz um Pix de R$ 10 hoje para apoiar o jogo. O e-mail da minha conta é ${EMAIL_JOGADOR}.`);
  await jogador.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(jogador.getByLabel('Conversa com o suporte')).toContainText('Fiz um Pix de R$ 10');
  await semEstouro(jogador);

  // ── admin (no celular): vê a mensagem nova, libera o apoio e responde
  const ctxA = await browser.newContext(celular);
  await aparelho(ctxA, U_ADMIN, 'dono@e2e.test', 'Dono', true);
  const admin = await ctxA.newPage();
  admin.on('pageerror', (e) => erros.push('admin: ' + e.message));
  await admin.goto('/#/admin-geral');
  const aba = admin.getByRole('tab', { name: /Mensagens/ });
  await expect(aba).toContainText('1 nova', { timeout: 60_000 });
  // aviso fixo no topo: leva direto para a aba de mensagens
  await admin.getByRole('button', { name: /1 conversa com mensagem nova/ }).click();
  await expect(aba).toHaveAttribute('aria-selected', 'true');
  await expect(admin.getByLabel('Conversas')).toContainText(EMAIL_JOGADOR);
  await semEstouro(admin);
  await admin.screenshot({ path: 'e2e/capturas/admin-mensagens-lista.png', fullPage: true });
  await admin.getByLabel('Conversas').getByRole('button', { name: new RegExp(EMAIL_JOGADOR.replace('.', '\\.')) }).click();
  const aberta = admin.getByLabel('Conversa aberta');
  await expect(aberta).toContainText('Fiz um Pix de R$ 10');
  await expect(aberta).toContainText(EMAIL_JOGADOR);
  // o nome aparece inteiro (antes ficava cortado)
  expect(await aberta.locator('b').first().evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await aberta.getByRole('button', { name: /^1 mês · R\$ 10$/ }).click();
  await expect(aberta.getByText('💜 apoiador')).toBeVisible();
  expect(banco.apoios).toEqual([{ email: EMAIL_JOGADOR, meses: 1 }]);
  // a resposta pronta "Apoio liberado" já vem na caixa
  await expect(aberta.getByLabel('Resposta')).toHaveValue(/liberei o modo Apoiador/);
  await aberta.getByRole('button', { name: 'Responder' }).click();
  await expect(aberta.getByLabel('Mensagens da conversa')).toContainText('liberei o modo Apoiador');
  await semEstouro(admin);
  await admin.screenshot({ path: 'e2e/capturas/admin-mensagens-conversa.png', fullPage: true });
  // mensagem do jogador lida: o contador some
  await expect(admin.getByRole('tab', { name: /Mensagens/ })).not.toContainText('nova', { timeout: 60_000 });

  // ── jogador: aviso de resposta nova na tela inicial e a resposta na conversa
  await jogador.goto('/#/');
  await jogador.reload();
  const banner = jogador.getByRole('button', { name: 'Ler resposta do suporte' });
  await expect(banner).toContainText('1 resposta nova', { timeout: 60_000 });
  await jogador.screenshot({ path: 'e2e/capturas/inicio-resposta-nova.png' });
  await banner.click();
  await expect(jogador.getByLabel('Conversa com o suporte')).toContainText('liberei o modo Apoiador');
  await semEstouro(jogador);
  await jogador.screenshot({ path: 'e2e/capturas/suporte-conversa.png', fullPage: true });
  // lida: o banner some ao voltar para a tela inicial
  await jogador.goto('/#/');
  await jogador.reload();
  await expect(jogador.getByRole('button', { name: 'Ler resposta do suporte' })).toHaveCount(0, { timeout: 30_000 });
  expect(erros, erros.join('\n')).toEqual([]);
  await ctxJ.close();
  await ctxA.close();
});

test('suporte sem conta: pede para entrar', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('prancheta-convite-conta', String(Date.now())));
  await page.goto('/#/suporte');
  await expect(page.getByRole('button', { name: 'Entrar ou criar conta' })).toBeVisible({ timeout: 60_000 });
});
