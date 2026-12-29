export const STAGES = ['Perlu dilakukan', 'Dikerjakan', 'Selesai'] as const;
export type Stage = typeof STAGES[number];
export type Attachment = { name: string; url: string };
export type NoteCard = { body: string; stage: Stage; due: string; links: Attachment[] };

// API 2.4.0 hanya menerima tujuh kolom catatan. Tambahan tetap terbaca di aplikasi lama.
// Jangan menulis penanda pada catatan biasa, atau mengubah isi lama saat membacanya.
const marker = '\n\n--- Papan PagiFarm v1 ---\n';
export const BODY_LIMIT = 4000;

export function webLink(value: string): URL | null {
  const raw = value.trim();
  if (!/^https?:\/\//i.test(raw) || /[\s\\]/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return null;
    return url;
  } catch { return null; }
}

export function cleanLinks(links: Attachment[]): Attachment[] {
  const seen = new Set<string>();
  return links.filter(x => x.name.trim() || x.url.trim()).map(({name, url}, i) => {
    const target = webLink(url);
    if (!target) throw new Error('Periksa tautan ke-' + (i + 1) + '. Gunakan alamat lengkap https:// atau http:// tanpa kata sandi.');
    if (seen.has(target.href)) throw new Error('Tautan ke-' + (i + 1) + ' sudah dilampirkan.');
    seen.add(target.href);
    return { name: name.trim().replace(/[\r\n]+/g, ' '), url: url.trim() };
  });
}

export function cardBody({ body, stage, due, links }: NoteCard): string {
  if (stage === STAGES[0] && !due && !links.length && !body.includes(marker)) return body;
  const lines = ['Status: ' + stage];
  if (due) lines.push('Tenggat: ' + due);
  for (const link of links) lines.push('Lampiran: ' + link.url + (link.name ? ' ' + link.name : ''));
  return body + marker + lines.join('\n');
}

export function readCard(raw: string): NoteCard {
  const plain: NoteCard = { body: raw, stage: STAGES[0], due: '', links: [] };
  const at = raw.lastIndexOf(marker);
  if (at < 0) return plain;
  const lines = raw.slice(at + marker.length).split('\n');
  const status = lines.shift();
  const stage = STAGES.find(s => status === 'Status: ' + s);
  if (!stage) return plain;
  let due = '';
  if (lines[0]?.startsWith('Tenggat: ')) {
    due = lines.shift()!.slice('Tenggat: '.length);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || !Number.isFinite(Date.parse(due)) || new Date(due).toISOString().slice(0, 10) !== due) return plain;
  }
  const links: Attachment[] = [];
  for (const line of lines) {
    const match = /^Lampiran: (\S+)(?: (.+))?$/.exec(line);
    if (!match || !webLink(match[1])) return plain;
    links.push({url: match[1], name: match[2] ?? ''});
  }
  return {body: raw.slice(0, at), stage, due, links};
}

export function packCard(card: NoteCard): string {
  const text = cardBody({...card, links: cleanLinks(card.links)});
  if (text.length > BODY_LIMIT) throw new Error('Isi dan rincian kartu melebihi batas 4.000 karakter. Kurangi ' + (text.length - BODY_LIMIT) + ' karakter.');
  return text;
}
