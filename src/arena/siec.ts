/**
 * ♟️🌐 ACH SQUER B3 — Multiplayer ludzi: klient sali na moście gospodarza (TeO_Genesis `services/ArenaSieciowa.js`).
 *
 * Rundę liczy każdy gracz u siebie (`zasady.ts`, deterministycznie z ziarna). Most gospodarza jest sędzią kolejki:
 * przyjmuje ruch tylko od tego, czyja tura, i tylko jako następny numer. Tu: poczekalnia sali (otwarcie / dołączenie,
 * start), potem `wyslij` (mój ruch, zanim go zagram) i `pobierz` (ruchy innych od numeru, który już mam).
 *
 * Adres: gospodarz `?arena=1&siec=1&zasady=…&boty=…&sojusze=1&bot=…&imie=…` (otwiera salę — tylko przy swojej
 * maszynie), gość `?arena=1&sala=a-…` (ten sam most) albo `&most=https://<tunel gospodarza>` (z własnej Katedry).
 */
import { t } from '../jezyk.ts';

export type GraczSieci = { id: string; nazwa: string; postac: string; wyszedl: boolean };
export type RuchSieci = { nr: number; kto: string; ruch: Record<string, unknown> };
type Pokoj = {
  id: string; stan: 'czeka' | 'gra' | 'koniec'; ziarno: number; kolej: string | null; ja: string | null; gospodarz: boolean;
  opcje: { zasady: string; sojusze: boolean; boty: number; poziom: string };
  gracze: GraczSieci[]; ileRuchow: number; ruchy: RuchSieci[];
};

export type Siec = {
  sala: string; ja: string; gospodarz: boolean; ziarno: number; opcje: Pokoj['opcje']; gracze: GraczSieci[];
  /** Ile ruchów z listy sędziego już zagrano u mnie. */
  nr: number;
  /** Mój ruch (albo bota / gracza, który wyszedł — gospodarz) do sędziego; `null` = przyjęty. */
  wyslij(ruch: unknown, kolej: string, koniec: boolean): Promise<string | null>;
  /** Ruchy od `nr`, aktualna lista graczy (kto wyszedł). */
  pobierz(): Promise<RuchSieci[]>;
  wyjdz(): void;
};

function idGracza(): string {
  let id = sessionStorage.getItem('arena_gracz');
  if (!id || !/^[a-z0-9]{12}$/.test(id)) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
    sessionStorage.setItem('arena_gracz', id);
  }
  return id;
}

const czekaj = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Poczekalnia: otwiera salę (gospodarz) albo dołącza; wraca, gdy gospodarz da start. Rzuca, gdy sala nie istnieje
 * albo jest pełna — błąd pokazuje karta.
 */
export async function poczekalnia(kontener: HTMLElement, parametry: URLSearchParams, postac: string): Promise<Siec> {
  const baza = (parametry.get('most') ?? '').replace(/\/+$/, '');
  if (baza && !/^https?:\/\/[^/]+$/.test(baza)) throw new Error(t('Zły adres mostu (&most=https://…).', 'Bad bridge address (&most=https://…).'));
  const gracz = idGracza();
  const imie = (parametry.get('imie') ?? '').slice(0, 24) || '';
  const api = async (sciezka: string, cialo: unknown): Promise<{ status: number; d: { success?: boolean; message?: string; pokoj?: Pokoj } }> => {
    const r = await fetch(`${baza}/wizytowka/arena${sciezka}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cialo) });
    return { status: r.status, d: await r.json().catch(() => ({})) };
  };

  const karta = document.createElement('div');
  karta.id = 'arena-sala';
  karta.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:radial-gradient(#2a2216,#0d0a06);color:#f3e6c4;font:15px system-ui;z-index:20';
  kontener.appendChild(karta);
  const rysuj = (html: string) => { karta.innerHTML = `<div style="max-width:520px;padding:24px;border:1px solid #c9a24a;border-radius:12px;background:#1a140c">${html}</div>`; };

  let sala = parametry.get('sala') ?? '';
  let p: Pokoj;
  if (!sala) {
    const o = { zasady: parametry.get('zasady') ?? 'adventure', sojusze: parametry.get('sojusze') === '1', boty: Number(parametry.get('boty')) || 0, poziom: parametry.get('bot') ?? 'sredni' };
    const w = await api('', { gracz, nazwa: imie, postac, opcje: o });
    if (!w.d.pokoj) throw new Error(w.d.message ?? `HTTP ${w.status}`);
    p = w.d.pokoj;
    sala = p.id;
    const u = new URL(location.href);
    u.searchParams.delete('siec'); u.searchParams.set('sala', sala);
    history.replaceState(null, '', u);
  } else {
    if (!/^a-[a-z0-9]{6,16}$/.test(sala)) throw new Error(t('Zły kod sali.', 'Bad room code.'));
    const w = await api(`/${sala}`, { gracz, nazwa: imie, postac });
    if (!w.d.pokoj || w.status !== 200) throw new Error(w.d.message ?? `HTTP ${w.status}`);
    p = w.d.pokoj;
  }

  const link = (() => {
    const u = new URL(location.origin + location.pathname);
    u.searchParams.set('arena', '1'); u.searchParams.set('sala', sala);
    if (baza) u.searchParams.set('most', baza);
    return u.toString();
  })();
  while (p.stan === 'czeka') {
    const ludzie = p.gracze.map((g) => `<li>${g.id === p.ja ? '🐾' : '👤'} <b>${g.nazwa.replace(/[<>&]/g, '')}</b>${g.id === 'g1' ? ` · ${t('gospodarz', 'host')}` : ''}</li>`).join('');
    const boty = p.opcje.boty ? `<li>🤖 × ${p.opcje.boty} (${t('gra nimi ekran gospodarza', 'played by the host’s screen')})</li>` : '';
    rysuj(`<h2 style="margin:0 0 8px">♟️ ${t('Sala areny', 'Arena room')} <code>${sala}</code></h2>
      <p style="opacity:.8;margin:0 0 10px">${t('Tryb', 'Mode')}: <b>${p.opcje.zasady}</b>${p.opcje.sojusze ? ' · 🤝 ' + t('sojusze', 'alliances') : ''} · ${t('ludzie', 'humans')} ${p.gracze.length}/${4 - p.opcje.boty}</p>
      <ul style="margin:0 0 12px;padding-left:18px">${ludzie}${boty}</ul>
      <p style="font-size:13px;opacity:.85">${t('Link dla graczy (ta sama sieć / ten sam most):', 'Link for players (same network / same bridge):')}<br><input readonly value="${link}" style="width:100%;margin-top:4px" onclick="this.select()"></p>
      <p style="font-size:12px;opacity:.65">${t('Z innej Katedry: jej gra z dopiskiem &amp;most=https://&lt;tunel tej Katedry&gt;.', 'From another Cathedral: its game with &amp;most=https://&lt;this Cathedral’s tunnel&gt;.')}</p>
      ${p.gospodarz ? `<button id="sala-start" style="font-size:16px;padding:8px 18px" ${p.gracze.length + p.opcje.boty < 2 ? 'disabled' : ''}>▶ ${t('START RUNDY', 'START ROUND')}</button>` : `<p>⏳ ${t('Czekamy, aż gospodarz da start…', 'Waiting for the host to start…')}</p>`}`);
    const start = karta.querySelector<HTMLButtonElement>('#sala-start');
    let klik = false;
    start?.addEventListener('click', () => { klik = true; });
    for (let i = 0; i < 10 && !klik; i++) await czekaj(100);
    const w = await api(`/${sala}`, { gracz, ...(klik ? { start: true } : {}) });
    if (!w.d.pokoj) throw new Error(w.d.message ?? `HTTP ${w.status}`);
    p = w.d.pokoj;
  }
  karta.remove();
  if (!p.ja) throw new Error(t('Nie ma Cię w tej sali.', 'You are not in this room.'));

  const siec: Siec = {
    sala, ja: p.ja, gospodarz: p.gospodarz, ziarno: p.ziarno, opcje: p.opcje, gracze: p.gracze, nr: 0,
    async wyslij(ruch, kolej, koniec) {
      try {
        const w = await api(`/${sala}`, { gracz, nr: siec.nr, ruch, kolej, koniec, od: siec.nr });
        if (w.d.pokoj) siec.gracze = w.d.pokoj.gracze;
        return w.status === 200 ? null : (w.d.message ?? `HTTP ${w.status}`);
      } catch (e) { return (e as Error).message; }
    },
    async pobierz() {
      const w = await api(`/${sala}`, { gracz, od: siec.nr });
      if (!w.d.pokoj) throw new Error(w.d.message ?? `HTTP ${w.status}`);
      siec.gracze = w.d.pokoj.gracze;
      return w.d.pokoj.ruchy;
    },
    wyjdz() { navigator.sendBeacon?.(`${baza}/wizytowka/arena/${sala}/wyjdz`, new Blob([JSON.stringify({ gracz })], { type: 'application/json' })); },
  };
  return siec;
}
