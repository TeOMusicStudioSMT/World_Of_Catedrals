/** ♟️ ACH SQUER: adres meczu z wyborów menu — czyste, bez DOM (test w Node). */
export interface OpcjeMeczu { tryb: 'boty' | 'razem' | 'solo' | 'siec'; zasady: 'adventure' | 'ruch' | 'taktyczny'; boty: number; bot: 'latwy' | 'sredni' | 'trudny'; sojusze: boolean }

/** Adres meczu z wyborów menu — czyste (test). Zachowuje `most`, `test`, `jezyk` z bieżącego adresu. */
export function adresMeczu(o: OpcjeMeczu, biezacy = '', ziarno = Date.now() % 1_000_000): string {
  const p = new URLSearchParams(biezacy), w = new URLSearchParams({ arena: '1' });
  for (const k of ['most', 'test', 'jezyk']) if (p.has(k)) w.set(k, p.get(k)!);
  if (o.tryb === 'siec') w.set('siec', '1');
  else { w.set('ziarno', String(ziarno)); w.set('gracze', o.tryb === 'razem' ? 'ai' : o.tryb === 'solo' ? 'solo' : 'bot'); }
  w.set('zasady', o.zasady);
  const boty = o.tryb === 'solo' ? 0 : Math.max(o.tryb === 'boty' ? 1 : 0, Math.min(o.tryb === 'boty' ? 3 : 2, Math.trunc(o.boty) || 0));
  if (o.tryb !== 'solo') { w.set('boty', String(boty)); w.set('bot', o.bot); }
  if (o.sojusze && o.tryb !== 'solo') w.set('sojusze', '1');
  return `?${w}`;
}
