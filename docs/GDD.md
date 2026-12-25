<!-- Kopia do czytania. Źródło: gdd.json w Katedrze (Game Studio → Reżyser, Żywe Drzewo Katedry). Stan z 2026-12-25. -->

# RooM Companion

Pokoje zagadek z towarzyszem AI. Trzecia osoba w zamkniętych pokojach, z oględzinami z bliska. Platformy: przeglądarka, telefon.

## Wizja

Pokoje Katedry, w których każda rzecz coś mówi. Gracz czyta, łączy wskazówki i otwiera następne drzwi. Obok może iść Towarzysz AI, a kto woli, ogląda, jak model sam szuka wyjścia.

Pokój to dane, nie kod. Dlatego nowe pokoje mogą układać gracze, stado i modele, które przeszły grę.

## Mechanika

PĘTLA: rozejrzyj się, przeczytaj wskazówkę, rozwiąż zagadkę, zdobądź flagę, otwórz drzwi.

ZAGADKI: obracane postumenty, kurs na astrolabium, wiązka światła i lustra, receptura w kociołku, kule zapalane w kolejności, dzwony i lodowe runy.
BRAMA WYMIARÓW w Sali Portalu prowadzi do innych gier Katedry.
OŁTARZ SŁOWA rzeźbi rzecz z wpisanego słowa.
KREATOR POKOJÓW składa własny pokój i oddaje go linkiem, kodem albo plikiem. Mini-Sklep wystawia pokoje w Mini Katedrze.
Każda zmiana pokoju przechodzi sprawdzenie, czy da się z niego wyjść.

## Fabuła

Droga zaczyna się w Karczmie Latarników. Przez Zimową Nawę, Komnatę Składnicy, Ładownię Statku, Latarnię w Grudniu i Pracownię Alchemika prowadzi do Sali Portalu, skąd krąg się zamyka albo otwiera na inne światy.

## Postacie

GRACZ: Kapitan i warianty ludzi oraz stworków.
TOWARZYSZ AI: model, który czyta pokój, myśli na głos i gra sam.
MIESZKAŃCY: postacie pokojów, które stoją żywo i rozmawiają.
AUTORZY: modele, które po przejściu gry zaprojektowały własny pokój w Księdze Projektów AI.

## Wygląd

Każdy pokój ma swój klimat: drewno i latarnie Karczmy, śnieg i witraże Nawy, marmur i złoto Sali Portalu. Światło prowadzi wzrok do tego, co ważne. Na ekranie startowym żyje prawdziwa Karczma.

## Dźwięk

Album „RooM Companion” i utwory przypisane pokojom. Pokój może też nosić album Katedry ze Spotify albo własny utwór zamówiony po biegu modelu.

## Technika

three.js, TypeScript, Vite. Pokój to manifest JSON sprawdzany tym samym kodem w grze i w moście; zapis idzie tylko przez most, z historią wersji. Interfejs, treść i Towarzysz mówią po polsku i angielsku. Nagrania biegów trafiają do Studia Eskapad.

## Kamienie milowe

### Silnik Światów (gotowy, 2 z 2)

Jeden silnik i pokoje jako dane.

- [x] Manifest pokoju, zapis przez most i historia wersji
- [x] Zagadki, flagi i sprawdzanie wyjścia

### Siedem pokojów (gotowy, 3 z 3)

Krąg od Karczmy do Sali Portalu.

- [x] Karczma, Zimowa Nawa i Komnata Składnicy
- [x] Ładownia, Latarnia i Pracownia Alchemika
- [x] Sala Portalu z Bramą Wymiarów i Paszportem

### Mini Katedra (gotowy, 3 z 3)

Miejsce, w którym gracz tworzy.

- [x] Ołtarz Słowa
- [x] Kreator Pokojów i udostępnianie
- [x] Mini-Sklep Pokojów

### Towarzysz AI (gotowy, 3 z 3)

Model gra sam.

- [x] Towarzysz i tryb oglądania
- [x] Wersja angielska całej gry
- [x] Silniki lokalne, chmurowe i darmowa pula

### Studio Eskapad i Nocny Bieg (gotowy, 3 z 3)

Biegi modeli jako odcinki.

- [x] Nagrywarka biegu z dźwiękiem
- [x] Nocny Bieg bez udziału człowieka
- [x] Księga Projektów AI: model projektuje pokój po przejściu gry

### ACH SQUER wychodzi na swoje (gotowy, 2 z 2)

Arena dojrzała do osobnej gry.

- [x] Arena A0–C w RooM
- [x] Wydzielenie do osobnego repo

### Odpicowanie (gotowy, 1 z 1)

Świąteczna oprawa.

- [x] Klimat pokojów, żywa Karczma na starcie i wspólna typografia

### Propozycje na dalej (czeka, 0 z 2)

Propozycje z tego, czego w kodzie jeszcze nie ma. Decyduje Suweren.

- [ ] Relikty z TeoQuest otwierają w pokojach ukryte wskazówki
- [ ] Miarka bez modelu w Biegu Sprawnościowym (dziś RooM jej nie ma)
