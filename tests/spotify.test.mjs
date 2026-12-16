// 🎧 Fala 1 F1a: wybór odtwarzacza Spotify (pokój → świat → album utworu) i biała lista albumów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GRA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(GRA, p)).href);
const { ALBUMY, ROTACJA, albumUtworu, spotifyPokoju } = await imp('src/silnik/albumy.ts');
const { naSpotify } = await imp('src/silnik/manifest.ts');

const ALBUM = 'https://open.spotify.com/album/AAAAAAAAAAAAAAAAAAAAAA';
const SWIATA = 'https://open.spotify.com/playlist/BBBBBBBBBBBBBBBBBBBBBB';
const POKOJU = 'https://open.spotify.com/track/CCCCCCCCCCCCCCCCCCCCCC';
const proba = [{ nazwa: 'Próba', spotify: ALBUM, katalogi: ['muzyka:Spotify_Releases/0.00G Christmas/'] }];
const UTWOR = 'muzyka:Spotify_Releases/0.00G Christmas/07_Simply Home/original.mp3';

test('🎧 kolejność: pokój, potem świat, potem album utworu', () => {
  assert.equal(spotifyPokoju(POKOJU, SWIATA, UTWOR, proba), POKOJU);
  assert.equal(spotifyPokoju(undefined, SWIATA, UTWOR, proba), SWIATA);
  assert.equal(spotifyPokoju(undefined, undefined, UTWOR, proba), ALBUM);
  assert.equal(spotifyPokoju(undefined, undefined, 'muzyka:inny/plik.mp3', proba, ''), undefined);
  assert.equal(spotifyPokoju(undefined, undefined, undefined, proba, ''), undefined);
  assert.equal(spotifyPokoju(undefined, undefined, 'muzyka:inny/plik.mp3', proba), ROTACJA);
});

test('🎧 zły link świata nie przechodzi (tylko open.spotify.com)', () => {
  assert.equal(spotifyPokoju(undefined, 'https://zlo.example/album/x', UTWOR, proba), ALBUM);
  assert.equal(spotifyPokoju(undefined, undefined, undefined, proba, 'https://zlo.example/x'), undefined);
  assert.equal(spotifyPokoju(undefined, 'spotify:album:BBBBBBBBBBBBBBBBBBBBBB', undefined, proba), 'https://open.spotify.com/album/BBBBBBBBBBBBBBBBBBBBBB');
});

test('🎧 album bez linku = brak odtwarzacza', () => {
  assert.equal(albumUtworu(UTWOR, [{ ...proba[0], spotify: '' }]), undefined);
});

test('🎧 biała lista: wpisane linki są poprawne, utwory Kreatora mają album', () => {
  assert.ok(naSpotify(ROTACJA), 'zła playlista rotacji');
  for (const a of ALBUMY) assert.ok(naSpotify(a.spotify), `${a.nazwa}: zły link ${a.spotify}`);
  const katalogi = ALBUMY.flatMap((a) => a.katalogi);
  const pliki = fs.readFileSync(path.join(GRA, 'src/silnik/generator.ts'), 'utf8').match(/MUZ\('[^']+'\)/g) ?? [];
  assert.ok(pliki.length >= 7);
  assert.ok(katalogi.some((k) => k === 'muzyka:Spotify_Releases/0.00G Christmas/'), 'album utworów Kreatora jest na liście');
});
