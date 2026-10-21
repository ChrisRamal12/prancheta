/**
 * Hash de estado independente da ordem das chaves (serialização canônica).
 * Dois clientes com o mesmo estado lógico produzem o mesmo hash, mesmo que um deles
 * tenha restaurado o estado de um snapshot JSON (onde propriedades `undefined` somem).
 */
export function hashValue(v: unknown): string {
  const h = new Hasher();
  feed(h, v);
  return h.digest();
}

class Hasher {
  h1 = 0x811c9dc5;
  h2 = 0x01000193 ^ 0x5bd1e995;
  str(s: string): void {
    let h1 = this.h1;
    let h2 = this.h2;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= c;
      h2 = Math.imul(h2, 0x5bd1e995);
      h2 ^= h2 >>> 15;
    }
    this.h1 = h1;
    this.h2 = h2;
  }
  digest(): string {
    return (this.h1 >>> 0).toString(16).padStart(8, '0') + (this.h2 >>> 0).toString(16).padStart(8, '0');
  }
}

function feed(h: Hasher, v: unknown): void {
  if (v === null || v === undefined) {
    h.str('n');
    return;
  }
  const t = typeof v;
  if (t === 'number') {
    h.str('#' + (v as number));
    return;
  }
  if (t === 'string') {
    h.str('"' + (v as string));
    return;
  }
  if (t === 'boolean') {
    h.str(v ? 'T' : 'F');
    return;
  }
  if (Array.isArray(v)) {
    h.str('[' + v.length);
    for (const x of v) feed(h, x);
    h.str(']');
    return;
  }
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
  h.str('{');
  for (const k of keys) {
    h.str(k + ':');
    feed(h, o[k]);
  }
  h.str('}');
}

export function hashText(s: string): string {
  const h = new Hasher();
  h.str(s);
  return h.digest();
}

/** Clona profundamente um valor JSON. */
export function cloneJSON<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
