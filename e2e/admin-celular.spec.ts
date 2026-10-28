import { test, expect } from '@playwright/test';

/**
 * Painel do admin geral no celular (390px) com o Supabase simulado: nada pode passar da largura da tela.
 * Dados de exemplo com e-mails longos, IPv6, ligas com vários membros e carreiras solo.
 */
const REF = (process.env.VITE_SUPABASE_URL ?? 'https://pdwtgwezdmsjkvntdxnz.supabase.co').replace(/^https:\/\/([^.]+)\..*$/, '$1');
const UID = '0e2e0e2e-0000-4000-8000-0000000ad111';
const agora = new Date().toISOString();

function sessao() {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.assinatura`;
  return { access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'dono@e2e.test', user_metadata: { nome: 'Dono' }, app_metadata: {}, created_at: agora } };
}

const DADOS: Record<string, unknown> = {
  eh_superadmin: true,
  admin_resumo: { online: 12, online_logados: 7, contas: 1234, contas_teste: 56, ligas: 89, ligas_online: 14, por_dia: Array.from({ length: 30 }, (_, i) => ({ dia: `2026-10-${String(i + 1).padStart(2, '0')}`, visitantes: 40 + i * 3, logados: 10 + i })) },
  admin_usuarios: Array.from({ length: 6 }, (_, i) => ({
    id: `u${i}`,
    email: `torcedor.fanatico.do.mengao.numero${i}@provedor-de-email-muito-comprido.com.br`,
    nome: `Professor Com Nome Bem Comprido ${i}`,
    criado: agora,
    ultimo_login: agora,
    ultimo_visto: agora,
    ip: '2804:14c:5b81:8a3e:c1d5:7f2b:9a4e:1234',
    online: i % 2 === 0,
    ligas: i,
    teste: i === 5,
  })),
  admin_ligas: Array.from({ length: 3 }, (_, i) => ({
    id: `l${i}`,
    nome: `Liga dos Amigos do Bairro Que Jogam Toda Quinta ${i}`,
    codigo: 'ABCDEFGH',
    turno: 40 + i,
    dia: 20000,
    status: 'ativa',
    publica: i % 2 === 0,
    tem_senha: true,
    auto_modo: 'horarios',
    auto_intervalo: null,
    auto_horarios: [13, 14, 21],
    criado_em: agora,
    avancado_em: agora,
    admin: 'Administrador Com Nome Comprido',
    admin_id: 'u1',
    teste: false,
    online: true,
    ultimo_acesso: agora,
    membros: Array.from({ length: 6 }, (_, j) => ({ user_id: `m${i}${j}`, nome: `Treinador Número ${j} da Liga`, clube: 'atletico-mineiro', selecao: j === 0 ? 'Brasil' : null, ativo: j !== 3, online: j % 2 === 0 })),
  })),
  admin_solo: Array.from({ length: 5 }, (_, i) => ({
    visitante: `visitante-${i}-0000-0000-000000000000`,
    slot: `s${i}`,
    tecnico: `Técnico Solo Com Nome Grande ${i}`,
    clube: 'flamengo',
    clube_nome: 'Flamengo',
    divisao: 'A',
    selecao: i === 0 ? 'Seleção Brasileira' : null,
    dia: 20100,
    ano: 2027,
    rep: 70 + i,
    titulos: i,
    jogos: 80,
    aproveitamento: 61,
    caixa: 123_456_789,
    apagada: false,
    criado: agora,
    atualizado: agora,
    ip: '2804:14c:5b81:8a3e:c1d5:7f2b:9a4e:1234',
    email: `email.bem.comprido.de.teste.${i}@dominio-gigante.com.br`,
    online: i < 2,
  })),
  admin_apoiadores: [
    { email: 'apoiador.com.email.enorme.mesmo@provedor-de-email-muito-comprido.com.br', nome: 'Apoiador Fiel', desde: agora, ate: agora, ativo: true, obs: 'Pix 28/10/2026, R$ 10, comprovante pelo WhatsApp' },
    { email: 'vencido@x.com', nome: null, desde: agora, ate: agora, ativo: false, obs: null },
  ],
};

test('admin geral no celular: nada passa da largura da tela', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(([chave, s]) => localStorage.setItem(chave as string, s as string), [`sb-${REF}-auth-token`, JSON.stringify(sessao())]);
  await ctx.route('**/rest/v1/rpc/*', async (r) => {
    const nome = r.request().url().split('/rpc/')[1].split('?')[0];
    await r.fulfill({ json: nome in DADOS ? DADOS[nome] : null });
  });
  const page = await ctx.newPage();
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto('/#/admin-geral');
  await expect(page.getByRole('heading', { name: 'Admin geral' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Apoiador Fiel')).toBeVisible();
  await page.waitForTimeout(1500);
  const medir = async () => {
    const m = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.right > window.innerWidth + 1 && getComputedStyle(el).position !== 'fixed') out.push(`${el.tagName}.${String(el.className).slice(0, 60)} → ${Math.round(r.right)}px: ${(el.textContent ?? '').slice(0, 40)}`);
      }
      return { largura: document.documentElement.scrollWidth, out: out.slice(0, 15) };
    });
    expect(m.out, m.out.join('\n')).toEqual([]);
    expect(m.largura).toBeLessThanOrEqual(390);
  };
  await medir();
  // nome do usuário inteiro na lista (antes ficava "Profess…")
  const linha = page.getByRole('button', { name: /Professor Com Nome Bem Comprido 0/ });
  expect(await linha.locator('b').first().evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: 'e2e/capturas/admin-celular.png', fullPage: true });
  // as outras abas e a ficha do usuário
  await page.getByRole('tab', { name: /^Carreiras solo/ }).click();
  await medir();
  await page.screenshot({ path: 'e2e/capturas/admin-celular-solo.png', fullPage: true });
  await page.getByRole('tab', { name: /^Ligas/ }).click();
  await medir();
  await page.screenshot({ path: 'e2e/capturas/admin-celular-ligas.png', fullPage: true });
  await page.getByRole('tab', { name: /^Usuários/ }).click();
  await linha.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await medir();
  expect(erros, erros.join('\n')).toEqual([]);
  await ctx.close();
});
