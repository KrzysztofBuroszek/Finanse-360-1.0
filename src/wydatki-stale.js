(function () {
  "use strict";

  var KLUCZ = "f360_wydatki_stale_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var POCZATKOWE = [
    ["Telefon i internet", ["Internet", "Telefon Krzysztofa", "Telefon Anny", "Telefon dzieci", "Bilety / inne"]],
    ["Subskrypcje", ["SkyShowtime", "HBO", "Prime", "Netflix", "Disney+", "Apple One"]],
    ["Dom", ["Prąd", "Gaz", "Woda", "Wywóz śmieci"]],
    ["Jedzenie", ["Jedzenie"]],
    ["Transport", ["MG", "Vectra"]],
    ["Zadłużenia", ["Kredyt konsumencki / inny", "Nadpłata kredytu", "Zadłużenia z pliku"]],
    ["Przyszłość", ["Ubezpieczenie Anny (Prudential / KIF)", "Ubezpieczenie Krzyśka", "Konto emerytalne Anny", "Konto emerytalne Krzyśka"]],
    ["Zapłać sobie", ["Anna", "Krzysiek", "Wyjścia"]]
  ];

  var teraz = new Date();
  var ui = {
    widok: "miesiac", rok: teraz.getFullYear(), miesiac: teraz.getMonth(),
    otwarte: {}, edytowana: null, edytowanaKat: null, dodawanieDo: null, nowaKategoria: false, pozyczka: null
  };
  var stan = wczytaj();
  var kontener = null;
  var licznik = 0;

  /* Widoki dozwolone w danym trybie nawigacji (Plan: tylko „Plan roku”; Real: Miesiąc i Rok). */
  var WSZYSTKIE_WIDOKI = ["miesiac", "rok", "plan"];
  var dozwolone = WSZYSTKIE_WIDOKI;
  function ustawDozwolone(opcje) {
    dozwolone = opcje && opcje.widoki ? opcje.widoki : WSZYSTKIE_WIDOKI;
    if (dozwolone.indexOf(ui.widok) < 0) { ui.widok = dozwolone[0]; }
  }
  var NAZWY_WIDOKOW = { miesiac: "Miesiąc", rok: "Rok", plan: "Plan roku" };


  /* ---------- dane ---------- */

  function domyslny() {
    var st = { kategorie: [], pozycje: [], lata: {} };
    POCZATKOWE.forEach(function (k, i) {
      var kid = "k" + (i + 1);
      st.kategorie.push({ id: kid, nazwa: k[0] });
      k[1].forEach(function (n, j) { st.pozycje.push({ id: "p" + (i + 1) + "_" + (j + 1), nazwa: n, kat: kid, kwota: 0 }); });
    });
    return st;
  }

  function wczytaj() {
    try {
      var t = window.localStorage.getItem(KLUCZ);
      if (t) {
        var o = JSON.parse(t);
        if (o && o.kategorie && o.pozycje && o.lata) { return o; }
      }
    } catch (e) { /* brak dostępu do pamięci przeglądarki */ }
    return domyslny();
  }

  function zapisz() {
    try { window.localStorage.setItem(KLUCZ, JSON.stringify(stan)); } catch (e) { /* tryb prywatny */ }
  }

  function noweId(prefiks) {
    licznik++;
    return prefiks + Date.now().toString(36) + licznik.toString(36);
  }

  function rokDane(y) {
    if (!stan.lata[y]) { stan.lata[y] = { nadp: {}, zapl: {} }; }
    return stan.lata[y];
  }

  function tablica(obiekt, id) {
    if (!obiekt[id]) {
      var t = [];
      for (var i = 0; i < 12; i++) { t.push(null); }
      obiekt[id] = t;
    }
    return obiekt[id];
  }

  function plan(p, y, m) {
    var o = tablica(rokDane(y).nadp, p.id)[m];
    return o !== null ? o : p.kwota;
  }

  function zaplacone(p, y, m) { return tablica(rokDane(y).zapl, p.id)[m]; }

  /* Pozycja pożyczki jest widoczna tylko w miesiącach, w których ma ratę lub jest zapłacona. */
  function widoczna(p, y, m) {
    if (!p.pozyczka) { return true; }
    return plan(p, y, m) !== 0 || zaplacone(p, y, m) !== null;
  }

  function sumyMiesiaca(y, m) {
    var s = { plan: 0, zaplacone: 0, pozostalo: 0, niezaplacone: 0 };
    stan.pozycje.forEach(function (p) {
      if (!widoczna(p, y, m)) { return; }
      var pl = plan(p, y, m);
      var z = zaplacone(p, y, m);
      s.plan += pl;
      if (z !== null) { s.zaplacone += z; }
      else { s.pozostalo += pl; if (pl > 0) { s.niezaplacone++; } }
    });
    return s;
  }

  /* ---------- liczby i DOM ---------- */

  function liczba(tekst) {
    var t = String(tekst).replace(/\s/g, "").replace(",", ".");
    if (t === "") { return null; }
    var n = parseFloat(t);
    return isNaN(n) ? null : n;
  }

  function zaokragl(n) { return Math.round(n * 100) / 100; }

  function zl(n) {
    var r = zaokragl(n);
    var ulamek = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: ulamek, maximumFractionDigits: 2 }) + " zł";
  }

  function el(tag, atrybuty, dzieci) {
    var e = document.createElement(tag);
    if (atrybuty) {
      Object.keys(atrybuty).forEach(function (k) {
        if (k === "class") { e.className = atrybuty[k]; }
        else if (k === "text") { e.textContent = atrybuty[k]; }
        else if (k.indexOf("on") === 0) { e.addEventListener(k.slice(2), atrybuty[k]); }
        else { e.setAttribute(k, atrybuty[k]); }
      });
    }
    (dzieci || []).forEach(function (d) { if (d) { e.appendChild(d); } });
    return e;
  }

  function poleKwoty(wartosc, onZmiana, etykieta, klasa) {
    var i = el("input", { type: "text", inputmode: "decimal", class: klasa || "kwota", placeholder: "0", "aria-label": etykieta });
    if (wartosc !== null && wartosc !== undefined) { i.value = String(wartosc).replace(".", ","); }
    i.addEventListener("change", function () { onZmiana(liczba(i.value)); });
    return i;
  }

  function poleTekstu(wartosc, etykieta) {
    var i = el("input", { type: "text", "aria-label": etykieta, placeholder: etykieta });
    i.value = wartosc || "";
    return i;
  }

  /* Wspólny miesiąc i rok we wszystkich oknach (1.1): tylko widok, dane się nie zmieniają. */
  function wczytajCzas() {
    var c = window.F360 && window.F360.czas;
    if (c && typeof c.rok === "number" && typeof c.miesiac === "number") { ui.rok = c.rok; ui.miesiac = c.miesiac; }
  }
  function zapamietajCzas() {
    window.F360 = window.F360 || {};
    window.F360.czas = { rok: ui.rok, miesiac: ui.miesiac };
  }

  function przerysuj() {
    zapamietajCzas();
    kontener.innerHTML = "";
    kontener.appendChild(el("h1", { text: "Wydatki stałe" }));
    var zak = zakladki();
    if (zak) { kontener.appendChild(zak); }
    kontener.appendChild(ui.widok === "miesiac" ? widokMiesiaca() : (ui.widok === "plan" ? widokPlanu() : widokRoku()));
  }

  function zakladki() {
    function przycisk(klucz, tekst) {
      return el("button", { class: ui.widok === klucz ? "aktywna" : "", text: tekst, onclick: function () { ui.widok = klucz; przerysuj(); } });
    }
    if (dozwolone.length < 2) { return null; }
    return el("div", { class: "zakladki" }, dozwolone.map(function (k) { return przycisk(k, NAZWY_WIDOKOW[k]); }));
  }

  function nawigacja(tytul, wstecz, dalej) {
    return el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni", text: "‹", onclick: wstecz }),
      el("div", { class: "tytul", text: tytul }),
      el("button", { "aria-label": "Następny", text: "›", onclick: dalej })
    ]);
  }

  /* ---------- widok miesiąca ---------- */

  function widokMiesiaca() {
    var y = ui.rok;
    var m = ui.miesiac;
    var kont = el("div");

    kont.appendChild(nawigacja(MIESIACE[m] + " " + y,
      function () { if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; } przerysuj(); },
      function () { if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; } przerysuj(); }));

    var s = sumyMiesiaca(y, m);
    kont.appendChild(el("div", { class: "karta" }, [
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Zaplanowane" }), el("strong", { class: "s-plan", text: zl(s.plan) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Zapłacone" }), el("strong", { class: "s-zaplacone", text: zl(s.zaplacone) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Pozostało do zapłaty" }), el("strong", { class: "s-pozostalo", text: zl(s.pozostalo) })])
    ]));

    var bloki = stan.kategorie.map(function (k) { return blokKategorii(k, y, m); });
    bloki.forEach(function (b) { kont.appendChild(b); });

    kont.appendChild(formularzKategorii());
    kont.appendChild(formularzPozyczki());
    window.F360.kolumny(kont, bloki[Math.ceil(bloki.length / 2)]);
    return kont;
  }

  function blokKategorii(k, y, m) {
    var pozycje = stan.pozycje.filter(function (p) { return p.kat === k.id; });
    var suma = 0;
    pozycje.forEach(function (p) { if (widoczna(p, y, m)) { suma += plan(p, y, m); } });

    var d = el("details", { class: "kategoria", "data-kat": k.nazwa });
    if (ui.otwarte[k.id]) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte[k.id] = d.open; });
    d.appendChild(el("summary", null, [el("span", { class: "kat-nazwa", text: k.nazwa }), el("span", { class: "kat-suma", text: zl(suma) })]));

    var tresc = el("div", { class: "kat-tresc" });
    pozycje.forEach(function (p) {
      if (ui.edytowana === p.id) { tresc.appendChild(edytorPozycji(p)); }
      else if (widoczna(p, y, m)) { tresc.appendChild(wierszPozycji(p, y, m)); }
    });
    if (!pozycje.length) { tresc.appendChild(el("div", { class: "puste", text: "Brak pozycji." })); }

    if (ui.dodawanieDo === k.id) { tresc.appendChild(formularzPozycji(k)); }
    if (ui.edytowanaKat === k.id) { tresc.appendChild(edytorKategorii(k, pozycje.length)); }

    var pasek = el("div", { class: "pasek" });
    pasek.appendChild(el("button", { class: "przycisk cichy", text: "Dodaj pozycję", onclick: function () { ui.dodawanieDo = k.id; ui.otwarte[k.id] = true; przerysuj(); } }));
    pasek.appendChild(el("button", { class: "przycisk cichy", text: "Edytuj kategorię", onclick: function () { ui.edytowanaKat = k.id; ui.otwarte[k.id] = true; przerysuj(); } }));
    tresc.appendChild(pasek);
    d.appendChild(tresc);
    return d;
  }

  function wierszPozycji(p, y, m) {
    var pl = plan(p, y, m);
    var z = zaplacone(p, y, m);
    var cb = el("input", { type: "checkbox", class: "ptaszek", "aria-label": "Zapłacone: " + p.nazwa });
    cb.checked = z !== null;
    cb.addEventListener("change", function () {
      tablica(rokDane(y).zapl, p.id)[m] = cb.checked ? plan(p, y, m) : null;
      zapisz(); przerysuj();
    });

    var wiersz = el("div", { class: "wiersz pozycja" }, [
      cb,
      el("div", { class: "nazwa", text: p.nazwa }),
      poleKwoty(pl, function (v) { tablica(rokDane(y).nadp, p.id)[m] = v; zapisz(); przerysuj(); }, "Kwota: " + p.nazwa),
      el("button", { class: "usun", "aria-label": "Edytuj pozycję " + p.nazwa, text: "✎", onclick: function () { ui.edytowana = p.id; przerysuj(); } })
    ]);
    if (z === null) { return wiersz; }

    var rzeczywista = el("div", { class: "wiersz podwiersz" }, [
      el("div", { class: "nazwa", text: "Zapłacono" }),
      poleKwoty(z, function (v) { tablica(rokDane(y).zapl, p.id)[m] = v === null ? plan(p, y, m) : v; zapisz(); przerysuj(); }, "Zapłacono: " + p.nazwa)
    ]);
    return el("div", null, [wiersz, rzeczywista]);
  }

  function opcjeKategorii(wybrana) {
    var s = el("select", { "aria-label": "Kategoria" });
    stan.kategorie.forEach(function (k) {
      var o = el("option", { value: k.id, text: k.nazwa });
      if (k.id === wybrana) { o.selected = true; }
      s.appendChild(o);
    });
    return s;
  }

  function edytorPozycji(p) {
    var nazwa = poleTekstu(p.nazwa, "Nazwa pozycji");
    var kat = opcjeKategorii(p.kat);
    var kwota = poleKwoty(p.kwota, function () {}, "Kwota domyślna na każdy miesiąc", "kwota");
    return el("div", { class: "edytor" }, [
      el("div", { class: "formularz" }, [
        nazwa, kat,
        el("div", { class: "pelny" }, [el("label", { class: "etykieta", text: "Kwota domyślna na każdy miesiąc (zmiana nie rusza kwot wpisanych w pojedynczych miesiącach)" }), kwota])
      ]),
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: "Zapisz", onclick: function () {
          var n = nazwa.value.trim();
          if (!n) { nazwa.focus(); return; }
          p.nazwa = n; p.kat = kat.value;
          var v = liczba(kwota.value);
          p.kwota = v === null ? 0 : v;
          ui.edytowana = null; zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.edytowana = null; przerysuj(); } }),
        el("button", { class: "przycisk cichy", text: "Usuń pozycję", onclick: function () {
          if (window.confirm("Usunąć pozycję „" + p.nazwa + "” razem z jej kwotami i oznaczeniami zapłaty?")) {
            stan.pozycje = stan.pozycje.filter(function (x) { return x.id !== p.id; });
            Object.keys(stan.lata).forEach(function (r) { delete stan.lata[r].nadp[p.id]; delete stan.lata[r].zapl[p.id]; });
            ui.edytowana = null; zapisz(); przerysuj();
          }
        } })
      ])
    ]);
  }

  function formularzPozycji(k) {
    var nazwa = poleTekstu("", "Nazwa nowej pozycji");
    var kwota = el("input", { type: "text", inputmode: "decimal", placeholder: "Kwota miesięczna", "aria-label": "Kwota nowej pozycji" });
    return el("div", { class: "edytor" }, [
      el("div", { class: "formularz" }, [nazwa, kwota]),
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: "Dodaj", onclick: function () {
          var n = nazwa.value.trim();
          if (!n) { nazwa.focus(); return; }
          var v = liczba(kwota.value);
          stan.pozycje.push({ id: noweId("p"), nazwa: n, kat: k.id, kwota: v === null ? 0 : v });
          ui.dodawanieDo = null; zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.dodawanieDo = null; przerysuj(); } })
      ])
    ]);
  }

  function edytorKategorii(k, ile) {
    var nazwa = poleTekstu(k.nazwa, "Nazwa kategorii");
    var komunikat = el("p", { class: "notka" });
    return el("div", { class: "edytor" }, [
      el("div", { class: "formularz" }, [el("div", { class: "pelny" }, [nazwa])]),
      komunikat,
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: "Zapisz", onclick: function () {
          var n = nazwa.value.trim();
          if (!n) { nazwa.focus(); return; }
          k.nazwa = n; ui.edytowanaKat = null; zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.edytowanaKat = null; przerysuj(); } }),
        el("button", { class: "przycisk cichy", text: "Usuń kategorię", onclick: function () {
          if (ile > 0) { komunikat.textContent = "Najpierw przenieś lub usuń pozycje z tej kategorii."; return; }
          if (window.confirm("Usunąć kategorię „" + k.nazwa + "”?")) {
            stan.kategorie = stan.kategorie.filter(function (x) { return x.id !== k.id; });
            ui.edytowanaKat = null; zapisz(); przerysuj();
          }
        } })
      ])
    ]);
  }

  function formularzKategorii() {
    if (!ui.nowaKategoria) {
      return el("div", { class: "pasek" }, [el("button", { class: "przycisk cichy", text: "Dodaj kategorię", onclick: function () { ui.nowaKategoria = true; przerysuj(); } })]);
    }
    var nazwa = poleTekstu("", "Nazwa nowej kategorii");
    return el("div", { class: "karta" }, [
      el("h2", { text: "Nowa kategoria" }),
      el("div", { class: "formularz" }, [el("div", { class: "pelny" }, [nazwa])]),
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: "Dodaj kategorię", onclick: function () {
          var n = nazwa.value.trim();
          if (!n) { nazwa.focus(); return; }
          stan.kategorie.push({ id: noweId("k"), nazwa: n });
          ui.nowaKategoria = false; zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.nowaKategoria = false; przerysuj(); } })
      ])
    ]);
  }

  /* ---------- pożyczka: podział na miesiące ---------- */

  function nastepnyMiesiac(i) {
    var mi = teraz.getMonth() + 1 + i;
    return { rok: teraz.getFullYear() + Math.floor(mi / 12), miesiac: mi % 12 };
  }

  function formularzPozyczki() {
    var P = ui.pozyczka;
    if (!P) {
      return el("div", { class: "pasek" }, [el("button", { class: "przycisk cichy", text: "Dodaj pożyczkę", onclick: function () {
        ui.pozyczka = { nazwa: "", kwota: null, n: 3, raty: null }; przerysuj();
      } })]);
    }
    var karta = el("div", { class: "karta" }, [el("h2", { text: "Nowa pożyczka (spłata od następnego miesiąca)" })]);

    if (!P.raty) {
      var nazwa = poleTekstu(P.nazwa, "Nazwa pożyczki");
      var kwota = el("input", { type: "text", inputmode: "decimal", placeholder: "Kwota pożyczki", "aria-label": "Kwota pożyczki" });
      if (P.kwota !== null) { kwota.value = String(P.kwota).replace(".", ","); }
      var n = el("input", { type: "number", min: "1", max: "60", "aria-label": "Liczba miesięcy" });
      n.value = P.n;
      karta.appendChild(el("div", { class: "formularz" }, [nazwa, kwota, el("div", { class: "pelny" }, [el("label", { class: "etykieta", text: "Na ile miesięcy podzielić" }), n])]));
      karta.appendChild(el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: "Podziel", onclick: function () {
          var nz = nazwa.value.trim();
          var kw = liczba(kwota.value);
          var ile = parseInt(n.value, 10);
          if (!nz) { nazwa.focus(); return; }
          if (kw === null || kw <= 0) { kwota.focus(); return; }
          if (!ile || ile < 1 || ile > 60) { n.focus(); return; }
          var baza = Math.floor(kw / ile * 100) / 100;
          var raty = [];
          for (var i = 0; i < ile; i++) { raty.push(baza); }
          raty[ile - 1] = zaokragl(kw - baza * (ile - 1));
          P.nazwa = nz; P.kwota = kw; P.n = ile; P.raty = raty;
          przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.pozyczka = null; przerysuj(); } })
      ]));
      return karta;
    }

    var razem = el("div", { class: "suma" });
    function odswiez() {
      var s = 0;
      P.raty.forEach(function (r) { s += r; });
      var roznica = zaokragl(s - P.kwota);
      razem.innerHTML = "";
      razem.appendChild(el("span", { text: "Suma rat" }));
      razem.appendChild(el("span", { class: "suma-rat", text: zl(s) + (roznica !== 0 ? " (różnica względem pożyczki: " + (roznica > 0 ? "+" : "−") + zl(Math.abs(roznica)) + ")" : "") }));
    }
    P.raty.forEach(function (r, i) {
      var mm = nastepnyMiesiac(i);
      karta.appendChild(el("div", { class: "wiersz" }, [
        el("div", { class: "nazwa", text: MIESIACE[mm.miesiac] + " " + mm.rok }),
        poleKwoty(r, function (v) { P.raty[i] = v === null ? 0 : v; odswiez(); }, "Rata " + (i + 1))
      ]));
    });
    odswiez();
    karta.appendChild(razem);
    karta.appendChild(el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", text: "Zatwierdź", onclick: function () {
        var kat = null;
        stan.kategorie.forEach(function (k) { if (k.nazwa === "Zadłużenia") { kat = k; } });
        if (!kat) { kat = { id: noweId("k"), nazwa: "Zadłużenia" }; stan.kategorie.push(kat); }
        var poz = { id: noweId("p"), nazwa: P.nazwa, kat: kat.id, kwota: 0, pozyczka: true };
        stan.pozycje.push(poz);
        P.raty.forEach(function (r, i) {
          var mm = nastepnyMiesiac(i);
          tablica(rokDane(mm.rok).nadp, poz.id)[mm.miesiac] = r;
        });
        ui.otwarte[kat.id] = true;
        ui.pozyczka = null; zapisz(); przerysuj();
      } }),
      el("button", { class: "przycisk cichy", text: "Wstecz", onclick: function () { P.raty = null; przerysuj(); } }),
      el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.pozyczka = null; przerysuj(); } })
    ]));
    return karta;
  }

  /* ---------- plan roku: kwoty domyślne pozycji ---------- */

  var SZEROKI = window.matchMedia("(min-width:700px)");
  if (SZEROKI.addEventListener) { SZEROKI.addEventListener("change", function () { if (ui.widok === "plan" && kontener && kontener.isConnected) { przerysuj(); } }); }

  /* Zwinięte kategorie w Planie roku: tylko widok, nic nie jest zapisywane. */
  var zwiniete = {};
  function guzikZwin(k) {
    return el("button", { class: "zwin", "data-zwin": k.nazwa, "aria-expanded": String(!zwiniete[k.id]), text: (zwiniete[k.id] ? "▸ " : "▾ ") + k.nazwa, onclick: function () { zwiniete[k.id] = !zwiniete[k.id]; przerysuj(); } });
  }
  function rocznieKat(poz) {
    var s = 0;
    poz.forEach(function (p) { for (var m = 0; m < 12; m++) { s += plan(p, ui.rok, m); } });
    return s;
  }

  function tabelaPlanu() {
    var y = ui.rok;
    var glowa = el("tr", null, [el("th", { class: "nz", text: "Pozycja" }), el("th", { text: "Co miesiąc" })]);
    MIESIACE.forEach(function (n) { glowa.appendChild(el("th", { text: n.slice(0, 3) })); });
    glowa.appendChild(el("th", { text: "Rok" }));
    var t = el("table", { class: "tabela-roku tabela-planu" }, [glowa]);
    stan.kategorie.forEach(function (k) {
      var poz = stan.pozycje.filter(function (p) { return p.kat === k.id && !p.pozyczka; });
      var suma = 0;
      var mies = MIESIACE.map(function () { return 0; });
      poz.forEach(function (p) { suma += p.kwota || 0; MIESIACE.forEach(function (n, m) { mies[m] += plan(p, y, m); }); });
      var g = el("tbody", { "data-kat": k.nazwa });
      var tr = el("tr", { class: "wiersz-kat" }, [el("td", { class: "nz" }, [guzikZwin(k)]), el("td", { class: "kat-suma", text: zl(suma) })]);
      if (zwiniete[k.id]) { g.className = "zwiniete"; }
      mies.forEach(function (v) { tr.appendChild(el("td", { text: zl(zaokragl(v)) })); });
      tr.appendChild(el("td", { class: "rok-suma", text: zl(zaokragl(mies.reduce(function (a, b) { return a + b; }, 0))) }));
      g.appendChild(tr);
      poz.forEach(function (p) {
        var n = poleTekstu(p.nazwa, "Nazwa pozycji");
        n.className = "nazwa-pozycji";
        n.addEventListener("change", function () { var x = n.value.trim(); if (x) { p.nazwa = x; zapisz(); } przerysuj(); });
        var w = el("tr", { class: "pozycja" }, [el("td", { class: "nz" }, [n]), el("td", { class: "domyslna" }, [poleKwoty(p.kwota, function (v) { p.kwota = v === null ? 0 : v; zapisz(); przerysuj(); }, "Plan na miesiąc: " + p.nazwa)])]);
        var rocznie = 0;
        MIESIACE.forEach(function (nazwa, m) {
          rocznie += plan(p, y, m);
          w.appendChild(el("td", null, [poleKwoty(plan(p, y, m), function (v) { zapytajOZakres(p, y, m, v); }, p.nazwa + " " + nazwa, "w-miesiacu")]));
        });
        w.appendChild(el("td", { class: "rok-suma", text: zl(zaokragl(rocznie)) }));
        g.appendChild(w);
      });
      t.appendChild(g);
    });
    var opak = el("div", { class: "tabela-roku-opak opak-planu" }, [t]);
    opak.addEventListener("scroll", function () { ui.przewin = opak.scrollLeft; });
    window.setTimeout(function () { opak.scrollLeft = ui.przewin || 0; }, 0);
    return opak;
  }

  function widokPlanu() {
    var kont = el("div");
    kont.appendChild(nawigacja("Plan " + ui.rok, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    var razem = 0;
    var bloki = [];
    stan.kategorie.forEach(function (k) {
      var poz = stan.pozycje.filter(function (p) { return p.kat === k.id && !p.pozyczka; });
      var suma = 0;
      poz.forEach(function (p) { suma += p.kwota || 0; });
      razem += suma;
      var karta = el("div", { class: "karta", "data-kat": k.nazwa });
      karta.appendChild(el("div", { class: "wiersz" }, [el("h2", null, [guzikZwin(k)]), el("strong", { class: "kat-suma", text: zl(suma) + " · rok " + zl(zaokragl(rocznieKat(poz))) })]));
      if (zwiniete[k.id]) { karta.className += " zwiniete"; }
      if (!poz.length) { karta.appendChild(el("div", { class: "puste", text: "Brak pozycji." })); }
      poz.forEach(function (p) {
        var n = poleTekstu(p.nazwa, "Nazwa pozycji");
        n.className = "nazwa-pozycji";
        n.addEventListener("change", function () { var t = n.value.trim(); if (t) { p.nazwa = t; zapisz(); } przerysuj(); });
        karta.appendChild(el("div", { class: "wiersz pozycja" }, [n, poleKwoty(p.kwota, function (v) { p.kwota = v === null ? 0 : v; zapisz(); przerysuj(); }, "Plan na miesiąc: " + p.nazwa)]));
        karta.appendChild(miesiacePozycji(p));
      });
      bloki.push(karta);
    });
    kont.appendChild(el("div", { class: "karta" }, [
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Plan miesięczny razem" }), el("strong", { class: "s-plan-razem", text: zl(razem) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Plan roczny razem" }), el("strong", { text: zl(razem * 12) })]),
      el("p", { class: "notka" }, [el("span", { text: "Jak działają kwoty" }), window.F360.info("Plan wydatków stałych", "„Co miesiąc” to kwota domyślna. Nie zmienia kwot wpisanych ręcznie w pojedynczych miesiącach. Raty pożyczek ustawiasz w menu Wydatki stałe.")])
    ]));
    kont.appendChild(el("div", { class: "pasek zwijanie" }, [
      el("button", { class: "przycisk cichy", id: "zwin-wszystkie", text: "Zwiń wszystkie", onclick: function () { stan.kategorie.forEach(function (k) { zwiniete[k.id] = true; }); przerysuj(); } }),
      el("button", { class: "przycisk cichy", id: "rozwin-wszystkie", text: "Rozwiń wszystkie", onclick: function () { zwiniete = {}; przerysuj(); } })
    ]));
    if (SZEROKI.matches) { kont.appendChild(tabelaPlanu()); }
    else { bloki.forEach(function (b) { kont.appendChild(b); }); }
    return kont;
  }

  function miesiacePozycji(p) {
    var y = ui.rok;
    var d = el("details", { class: "miesiace-poz" }, [el("summary", { text: "Miesiące " + y })]);
    if (ui.otwarte["m-" + p.id]) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte["m-" + p.id] = d.open; });
    var siatka = el("div", { class: "siatka" });
    MIESIACE.forEach(function (nazwa, m) {
      var pole = poleKwoty(plan(p, y, m), function (v) { zapytajOZakres(p, y, m, v); }, p.nazwa + " " + nazwa, "w-miesiacu");
      siatka.appendChild(el("div", null, [el("label", { text: nazwa }), pole]));
    });
    d.appendChild(siatka);
    return d;
  }

  /* Puste pole = powrót do kwoty domyślnej. Zapłaconych kwot nie zmienia. */
  function zapytajOZakres(p, y, m, v) {
    var tlo = el("div", { class: "info-tlo", id: "zakres-okno" });
    function zamknij(doMiesiaca) {
      if (doMiesiaca !== null) {
        var t = tablica(rokDane(y).nadp, p.id);
        for (var i = m; i <= doMiesiaca; i++) { t[i] = v; }
        zapisz();
      }
      tlo.parentNode.removeChild(tlo);
      przerysuj();
    }
    tlo.appendChild(el("div", { class: "info-okno", role: "dialog" }, [
      el("strong", { class: "info-tytul", text: p.nazwa + " – " + MIESIACE[m] + " " + y }),
      el("p", { class: "info-tekst", text: "Nowa kwota: " + (v === null ? "domyślna (" + zl(p.kwota) + ")" : zl(v)) + ". Gdzie ją wpisać?" }),
      el("button", { class: "przycisk info-zamknij", text: "Tylko ten miesiąc", onclick: function () { zamknij(m); } }),
      el("button", { class: "przycisk info-zamknij", text: "Od tego miesiąca do końca roku", onclick: function () { zamknij(11); } }),
      el("button", { class: "przycisk cichy info-zamknij", text: "Anuluj", onclick: function () { zamknij(null); } })
    ]));
    document.body.appendChild(tlo);
  }

  /* Dla Podsumowania: zapłacone kwoty w roku, edytowalne w komórce (tylko już odhaczone). */
  function tabelaZaplaconych(y, poZmianie) {
    var glowa = el("tr", null, [el("th", { class: "nz", text: "Pozycja" })]);
    MIESIACE.forEach(function (n) { glowa.appendChild(el("th", { text: n.slice(0, 3) })); });
    var t = el("table", { class: "tabela-roku" }, [glowa]);
    var ile = 0;
    var dane = stan.lata[y];
    stan.kategorie.forEach(function (k) {
      stan.pozycje.forEach(function (p) {
        var z = dane && dane.zapl[p.id];
        if (p.kat !== k.id || !z || !z.some(function (x) { return x !== null; })) { return; }
        ile++;
        var tr = el("tr", null, [el("td", { class: "nz", text: p.nazwa })]);
        MIESIACE.forEach(function (n, m) {
          if (z[m] === null) { tr.appendChild(el("td", { class: "zero", text: "–" })); return; }
          tr.appendChild(el("td", null, [poleKwoty(z[m], function (v) {
            if (v !== null) { z[m] = v; zapisz(); }
            poZmianie();
          }, "Zapłacono: " + p.nazwa + " " + n)]));
        });
        t.appendChild(tr);
      });
    });
    var karta = el("div", { class: "karta", id: "zaplacone-rok" }, [el("h2", { text: "Zapłacone wydatki stałe " + y }, [window.F360.info("Zapłacone wydatki stałe", "Tu poprawiasz kwoty już zapłacone. Nowe płatności odhaczasz w menu Wydatki stałe.")])]);
    karta.appendChild(ile ? el("div", { class: "tabela-roku-opak" }, [t]) : el("div", { class: "puste", text: "Nic jeszcze nie zapłacono." }));
    return karta;
  }

  /* ---------- widok roczny ---------- */


  var tabelaRoku = window.F360.tabela;

  function widokRoku() {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));

    var sumaRoku = 0;
    for (var i = 0; i < 12; i++) { sumaRoku += sumyMiesiaca(y, i).plan; }
    kont.appendChild(el("div", { class: "karta" }, [
      el("h2", { text: "Suma zaplanowana w roku" }),
      el("div", { class: "suma-roku", text: zl(sumaRoku) })
    ]));

    var siatka = el("div", { class: "kafelki" });
    for (var m = 0; m < 12; m++) {
      (function (m) {
        var s = sumyMiesiaca(y, m);
        var opis = s.niezaplacone > 0 ? "do zapłaty: " + s.niezaplacone : (s.plan > 0 ? "wszystko zapłacone" : "");
        siatka.appendChild(el("button", {
          class: "kafelek" + (s.niezaplacone > 0 ? " z-niedoborem" : ""),
          onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); }
        }, [
          el("span", { class: "mies", text: MIESIACE[m] }),
          el("span", { class: "kw", text: zl(s.plan) }),
          opis ? el("span", { class: "zn", text: opis }) : null
        ]));
      })(m);
    }
    siatka.className += " tylko-waski";
    kont.appendChild(siatka);
    var wiersze = [];
    var razem = [];
    for (var mm = 0; mm < 12; mm++) { razem.push(0); }
    stan.kategorie.forEach(function (k) {
      var pozycje = stan.pozycje.filter(function (p) { return p.kat === k.id; });
      var sumaKat = [];
      var wierszePoz = [];
      for (var c = 0; c < 12; c++) { sumaKat.push(0); }
      pozycje.forEach(function (p) {
        var wart = [];
        var kom = [];
        for (var c2 = 0; c2 < 12; c2++) {
          if (!widoczna(p, y, c2)) { wart.push(0); kom.push(""); continue; }
          var pl = plan(p, y, c2);
          var z = zaplacone(p, y, c2);
          wart.push(z !== null ? z : pl);
          kom.push(z !== null ? "zaplacone" : (pl > 0 ? "do-zaplaty" : ""));
          sumaKat[c2] += z !== null ? z : pl;
        }
        wierszePoz.push({ nazwa: p.nazwa, wart: wart, wciecie: true, klasa: "t-poz", komorki: kom });
      });
      for (var c3 = 0; c3 < 12; c3++) { razem[c3] += sumaKat[c3]; }
      wiersze.push({ nazwa: k.nazwa, wart: sumaKat, klasa: "t-kat" });
      wierszePoz.forEach(function (w) { wiersze.push(w); });
    });
    wiersze.push({ nazwa: "Razem", wart: razem, klasa: "t-wynik" });
    var tab = tabelaRoku(wiersze, function (m2) { ui.miesiac = m2; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    kont.appendChild(tab);
    return kont;
  }

  window.F360 = window.F360 || {};
  /* Udostępnia plan pozycji po nazwie (używa okno Koszty pojazdu do raty leasingu). */
  function planPoNazwie(nazwa, y, m) {
    var szukana = String(nazwa).trim().toLowerCase();
    for (var i = 0; i < stan.pozycje.length; i++) {
      var p = stan.pozycje[i];
      if (p.nazwa.trim().toLowerCase() === szukana) { return widoczna(p, y, m) ? plan(p, y, m) : 0; }
    }
    return null;
  }

  /* Dla okna Podsumowanie: zapłacone według zapłaconej kwoty, niezapłacone według planu. */
  function podsumowanie(y, m) {
    var wynik = { suma: 0, plan: 0, niezaplacone: 0, doZaplaty: 0, zaplacone: 0, planPozyczek: 0, zaplaconePozyczki: 0, kategorie: [] };
    stan.kategorie.forEach(function (k) {
      var s = 0;
      stan.pozycje.forEach(function (p) {
        if (p.kat !== k.id || !widoczna(p, y, m)) { return; }
        var pl = plan(p, y, m);
        var z = zaplacone(p, y, m);
        s += z !== null ? z : pl;
        wynik.plan += pl;
        if (z !== null) { wynik.zaplacone += z; }
        if (p.pozyczka) { wynik.planPozyczek += pl; }
        if (p.pozyczka && z !== null) { wynik.zaplaconePozyczki += z; }
        if (z === null && pl > 0) { wynik.niezaplacone++; wynik.doZaplaty += pl; }
      });
      wynik.suma += s;
      wynik.kategorie.push({ nazwa: k.nazwa, suma: s });
    });
    return wynik;
  }

  /* Z okna Dochody: otwiera formularz pożyczki z wpisaną nazwą i kwotą do spłaty (użytkownik zatwierdza podział na raty). */
  function nowaPozyczka(nazwa, kwota) {
    ui.pozyczka = { nazwa: nazwa, kwota: kwota, n: 12, raty: null };
    ui.widok = "miesiac";
    ui.miesiac = teraz.getMonth(); ui.rok = teraz.getFullYear();
  }

  /* Dla Analiz (tylko odczyt): plan i wykonanie roku według kategorii. */
  function porownanie(y) {
    var byl = !!stan.lata[y];
    var wynik = stan.kategorie.map(function (k) {
      var r = { nazwa: k.nazwa, planRok: 0, planOplaconych: 0, wyszlo: 0 };
      stan.pozycje.forEach(function (p) {
        if (p.kat !== k.id) { return; }
        for (var m = 0; m < 12; m++) {
          if (!widoczna(p, y, m)) { continue; }
          var pl = plan(p, y, m), z = zaplacone(p, y, m);
          r.planRok += pl;
          if (z !== null) { r.planOplaconych += pl; r.wyszlo += z; }
        }
      });
      return r;
    });
    if (!byl) { delete stan.lata[y]; }
    return wynik;
  }

  /* Dla Podsumowania: pozycje miesiąca według kategorii i zapis jednej kwoty. */
  function pozycjeMiesiaca(y, m) {
    return stan.kategorie.map(function (k) {
      return { id: k.id, nazwa: k.nazwa, pozycje: stan.pozycje.filter(function (p) { return p.kat === k.id && widoczna(p, y, m); }).map(function (p) {
        return { id: p.id, nazwa: p.nazwa, plan: plan(p, y, m), fakt: zaplacone(p, y, m) };
      }) };
    });
  }
  function ustawKwote(y, m, id, tryb, v) {
    tablica(tryb === "plan" ? rokDane(y).nadp : rokDane(y).zapl, id)[m] = v;
    zapisz();
  }

  window.F360.wydatkiStale = { pozycjeMiesiaca: pozycjeMiesiaca, ustawKwote: ustawKwote, porownanie: porownanie, montuj: function (k, opcje) { kontener = k; ustawDozwolone(opcje); wczytajCzas(); przerysuj(); }, planPoNazwie: planPoNazwie, podsumowanie: podsumowanie, nowaPozyczka: nowaPozyczka, tabelaZaplaconych: tabelaZaplaconych };
})();
