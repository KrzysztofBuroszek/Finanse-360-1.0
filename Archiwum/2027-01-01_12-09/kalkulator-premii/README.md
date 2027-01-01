# Kalkulator premii

Aplikacja webowa odwzorowująca logikę arkusza `Premie_Podsumowanie` z pliku `Premie 0.9`.

## Adres strony
Opublikowana aplikacja: https://krzysztofburoszek.github.io/Finanse-360-1.0/kalkulator-premii/

## Uruchomienie lokalne
Otwórz plik `index.html` w przeglądarce. Nie wymaga instalacji, serwera ani dodatkowych bibliotek.

## Publikacja przez GitHub Pages
Aplikacja jest opublikowana w repozytorium `KrzysztofBuroszek/Finanse-360-1.0` na gałęzi `etap-1-dochody` w katalogu `kalkulator-premii/`.

Adres opublikowanej aplikacji:
`https://krzysztofburoszek.github.io/Finanse-360-1.0/kalkulator-premii/`

Osobna, samodzielna publikacja (nowe repozytorium):
1. Utwórz nowe repozytorium na GitHubie.
2. Wgraj do repozytorium plik `index.html` (oraz opcjonalnie ten README).
3. Wejdź w **Settings → Pages**.
4. W sekcji **Build and deployment** wybierz **Deploy from a branch**.
5. Wybierz gałąź `main` i katalog `/ (root)`, następnie zapisz.
6. Po chwili GitHub pokaże adres opublikowanej aplikacji.

## Źródło logiki
Jedynym arkuszem przyjętym jako obowiązujący jest `Premie_Podsumowanie`.

Stałe odczytane z arkusza:
- Gwarancje: Anna 500 zł, Natalia 0 zł, Barbara 300 zł, Łukasz 0 zł (C6 = 800 zł).
- Maksymalne premie: 1 000 zł, 900 zł, 900 zł, 650 zł (F6 = 3 450 zł).
- Dodatkowy podział: Natalia 900, Łukasz 650 (K6 = 1 550 zł).

Formuły odwzorowane w aplikacji:
- `B2 = zysk - C6`
- `D2:D5 = F2:F5 / F6`
- `G2:G5 = B2 * D2:D5`
- `H2:H5 = C2:C5 + G2:G5`
- `I2:I5 = IF(H2:H5 > F2:F5, F2:F5, H2:H5)`
- `J1 = zysk - I6`, gdzie `I6 = 1E-12`
- `J2 = I2`, `J3 = I3 + J1*L3`, `J4 = I4`, `J5 = I5 + J1*L5`
- `L3 = K3/K6`, `L5 = K5/K6`
- `M2:M5 = IF(J < C, C, IF(J > F, F, J))`
- `N2:N5 = M2:M5`

Aplikacja nie wprowadza własnych korekt ani dodatkowych reguł. W szczególności zachowuje sposób liczenia dodatkowego składnika Natalii i Łukasza zgodny z formułami arkusza.
