/**
 * 📜 Plansza tablicy (`ksztalt: "tablica"`): pergamin z tytułem i tekstem wskazówki, rysowany na płótnie.
 *
 * Ten sam obraz idzie na ścianę (tekstura) i do karty „Przeczytaj” (podgląd 2D), więc to, co gracz widzi na ścianie,
 * jest dokładnie tym, co przeczyta z bliska — ostry tekst z manifestu, nie zmyślone litery z generatora obrazów.
 * Proporcje 3 : 2 = kształt tablicy (szerokość 1,5 × wysokość).
 */
const W = 1536, H = 1024;

function los(ziarno: number) {
  let a = ziarno >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}
const hash = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** Łamie tekst na linie mieszczące się w `szer` px (z zachowaniem \n z manifestu). */
function linie(ctx: CanvasRenderingContext2D, tekst: string, szer: number): string[] {
  const wynik: string[] = [];
  for (const akapit of tekst.split('\n')) {
    let linia = '';
    for (const slowo of akapit.split(/\s+/).filter(Boolean)) {
      const proba = linia ? `${linia} ${slowo}` : slowo;
      if (ctx.measureText(proba).width > szer && linia) { wynik.push(linia); linia = slowo; } else linia = proba;
    }
    wynik.push(linia);
  }
  return wynik;
}

const pamiec = new Map<string, HTMLCanvasElement>();

export function rysujPlansze(tytul: string, tekst: string, kolor: string | null): HTMLCanvasElement {
  const klucz = `${tytul}|${tekst}|${kolor}`;
  const jest = pamiec.get(klucz);
  if (jest) return jest;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const r = los(hash(klucz));

  // pergamin: barwa, plamy, ciemniejsze brzegi
  ctx.fillStyle = kolor ?? '#e3cfa2';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    const a = 0.03 + r() * 0.07;
    g.addColorStop(0, `rgba(110,72,30,${a})`); g.addColorStop(1, 'rgba(110,72,30,0)');
    ctx.save(); ctx.translate(r() * W, r() * H); ctx.scale(40 + r() * 220, 30 + r() * 160);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore();
  }
  const brzeg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  brzeg.addColorStop(0, 'rgba(60,34,12,0)'); brzeg.addColorStop(1, 'rgba(60,34,12,0.55)');
  ctx.fillStyle = brzeg; ctx.fillRect(0, 0, W, H);

  // podwójna ramka atramentem
  ctx.strokeStyle = 'rgba(52,30,12,0.85)';
  ctx.lineWidth = 6; ctx.strokeRect(46, 46, W - 92, H - 92);
  ctx.lineWidth = 2; ctx.strokeRect(62, 62, W - 124, H - 124);
  for (const [x, y] of [[62, 62], [W - 62, 62], [62, H - 62], [W - 62, H - 62]]) {
    ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fillStyle = 'rgba(52,30,12,0.85)'; ctx.fill();
  }

  // tytuł
  ctx.fillStyle = '#2b1709';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  let rozmiar = 96;
  do { ctx.font = `700 ${rozmiar}px Georgia, 'Times New Roman', serif`; rozmiar -= 4; } while (ctx.measureText(tytul).width > W - 220 && rozmiar > 40);
  ctx.fillText(tytul, W / 2, 110);
  const podTytulem = 110 + rozmiar + 34;
  ctx.fillRect(W / 2 - 260, podTytulem, 520, 3);
  ctx.beginPath(); ctx.arc(W / 2, podTytulem + 1.5, 9, 0, 7); ctx.fill();

  // tekst: największa czcionka, która się mieści
  ctx.textAlign = 'left';
  const gora = podTytulem + 50, dol = H - 110, szer = W - 300;
  let r2 = 54, l: string[] = [];
  for (; r2 >= 26; r2 -= 2) {
    ctx.font = `${r2}px Georgia, 'Times New Roman', serif`;
    l = linie(ctx, tekst, szer);
    if (l.length * r2 * 1.42 <= dol - gora) break;
  }
  ctx.fillStyle = '#33200f';
  l.forEach((t, i) => ctx.fillText(t, 150, gora + i * r2 * 1.42));

  pamiec.set(klucz, c);
  return c;
}
