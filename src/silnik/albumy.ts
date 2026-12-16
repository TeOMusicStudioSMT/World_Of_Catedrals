/**
 * 🎧 Nasze albumy na Spotify (Fala 1, F1a) — biała lista w kodzie, nie w manifeście.
 *
 * Kolejność wyboru odtwarzacza w pokoju: własne `spotify` pokoju → `spotify` świata (swiat.json) → album,
 * z którego gra utwór pokoju (po katalogu pliku muzyki) → playlista rotacji (0.00G Sessions, Elara & Kael).
 * Pokoje gracza (link #p= / #g=) dostają TYLKO dwie ostatnie drogi: ich manifest nie może nieść linku, a album
 * bierzemy stąd, więc obcy link nie pokaże dowolnego odtwarzacza.
 *
 * Pusty `spotify` = albumu jeszcze nie podpięto (brak przycisku 🎧). Wklej link open.spotify.com/album/<id>.
 */
import { naSpotify } from './manifest.ts';

export interface Album { nazwa: string; spotify: string; katalogi: string[] }

export const ALBUMY: Album[] = [
  { nazwa: '0.00G Christmas', spotify: 'https://open.spotify.com/album/7ewf88x7Oi1S1nZfHdDpCF', katalogi: ['muzyka:Spotify_Releases/0.00G Christmas/', 'muzyka:DistroKid/0.00G Christmas (artysta 0.00G)/'] },
  { nazwa: 'Solar Puso 0.00G', spotify: 'https://open.spotify.com/album/6ubSdageqduCRQCzIPCEpI', katalogi: ["muzyka:OtakOS RADIO Album's/2Solar Puso/"] },
];

/** 🔀 Rotacja: pokój, którego utwór nie jest z żadnego albumu, dostaje playlistę wszystkich sesji 0.00G. */
export const ROTACJA = 'https://open.spotify.com/playlist/3A9KX43SwFTPB5VUm3HSYQ';

/** Kanoniczny link albumu, z którego gra ten plik; undefined = nie nasz album albo bez linku. */
export function albumUtworu(plik: string | undefined, albumy: Album[] = ALBUMY): string | undefined {
  if (!plik) return undefined;
  const a = albumy.find((x) => x.katalogi.some((k) => plik.startsWith(k)));
  return (a && naSpotify(a.spotify)) || undefined;
}

/** 🎧 Link odtwarzacza dla pokoju: pokój → świat → album utworu → rotacja (pokój gracza: od albumu utworu). */
export function spotifyPokoju(pokoj: string | undefined, swiat: unknown, plikMuzyki: string | undefined, albumy: Album[] = ALBUMY, rotacja: string = ROTACJA): string | undefined {
  return pokoj ?? (naSpotify(swiat) || undefined) ?? albumUtworu(plikMuzyki, albumy) ?? (naSpotify(rotacja) || undefined);
}
