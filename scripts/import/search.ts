import { getJSON } from './http';
export async function buscar(lang: string, q: string): Promise<string[]> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=6&format=json&formatversion=2&srsearch=${encodeURIComponent(q)}`;
  const r = await getJSON<{ query?: { search: { title: string }[] } }>(url);
  return (r.query?.search ?? []).map((s) => s.title);
}
