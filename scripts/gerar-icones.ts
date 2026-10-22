/**
 * Gera o favicon e os ícones do app (PWA, iPhone) a partir do símbolo da logo (apps/web/src/ui/logo-svg.ts).
 *   npm run icones
 * Usa o Chromium do Playwright para desenhar o SVG em PNG.
 */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SIMBOLO_SVG } from '../apps/web/src/ui/logo-svg';

const PUBLICO = join(import.meta.dirname, '..', 'apps', 'web', 'public');

// favicon: só o símbolo (fundo transparente, a prancheta já é escura)
writeFileSync(join(PUBLICO, 'favicon.svg'), SIMBOLO_SVG.replace(/\n/g, ''));

const fundo = 'linear-gradient(135deg, #1d6b3a 0%, #0c2016 55%, #070b09 100%)';
/** nome, tamanho, cantos arredondados?, fração do símbolo */
const ICONES: [string, number, boolean, number][] = [
  ['icon-192.png', 192, true, 0.74],
  ['icon-512.png', 512, true, 0.74],
  // adaptável (Android recorta em círculo/forma própria): sangra até a borda, símbolo dentro da área segura
  ['icon-maskable-512.png', 512, false, 0.6],
  // iPhone arredonda sozinho: quadrado cheio
  ['apple-touch-icon.png', 180, false, 0.72],
  // foto de perfil do Instagram (recorte redondo): quadrado cheio, símbolo dentro do círculo
  ['instagram-perfil.png', 1080, false, 0.62],
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [nome, t, arredondado, frac] of ICONES) {
  await page.setViewportSize({ width: t, height: t });
  const s = Math.round(t * frac);
  await page.setContent(
    `<html><body style="margin:0;background:transparent">
      <div style="width:${t}px;height:${t}px;display:flex;align-items:center;justify-content:center;background:${fundo};border-radius:${arredondado ? Math.round(t * 0.22) : 0}px">
        <div style="width:${s}px;height:${s}px;margin-top:${Math.round(t * 0.01)}px">${SIMBOLO_SVG.replace('<svg ', `<svg width="${s}" height="${s}" `)}</div>
      </div></body></html>`,
  );
  await page.screenshot({ path: join(PUBLICO, nome), omitBackground: true, clip: { x: 0, y: 0, width: t, height: t } });
  console.log('gerado', nome);
}
await browser.close();
