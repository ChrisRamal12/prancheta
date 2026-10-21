import { createWorld, mundoSintetico, simularDias, toISO } from '../src/index';

function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(v as object).sort()) {
      const x = (v as Record<string, unknown>)[k];
      if (x !== undefined) o[k] = canon(x);
    }
    return o;
  }
  return v;
}

function diff(a: unknown, b: unknown, path: string, out: string[]): void {
  if (out.length > 15) return;
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b)) {
    out.push(`${path}: tipo ${typeof a} vs ${typeof b}`);
    return;
  }
  if (a && typeof a === 'object') {
    const ka = Object.keys(a as object);
    const kb = Object.keys(b as object);
    for (const k of new Set([...ka, ...kb])) diff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], path + '.' + k, out);
    return;
  }
  if (a !== b) out.push(`${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
}

const a = createWorld(mundoSintetico(6));
simularDias(a, 20);
const b = JSON.parse(JSON.stringify(a));
for (let i = 0; i < 25; i++) {
  simularDias(a, 1);
  simularDias(b, 1);
  const ca = canon(JSON.parse(JSON.stringify(a)));
  const cb = canon(JSON.parse(JSON.stringify(b)));
  const out: string[] = [];
  diff(ca, cb, 'w', out);
  if (out.length) {
    console.log('divergiu em', toISO(a.dia - 1));
    console.log(out.join('\n'));
    process.exit(0);
  }
}
console.log('sem divergência de valores (só ordem de chaves)');
