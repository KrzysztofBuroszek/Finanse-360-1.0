(function () {
  "use strict";

  /* Bank/konta (1.8). Własny magazyn: stany kont wpisywane raz w miesiącu (na koniec miesiąca), od 2027.
     Pozostałe okna są tylko czytane. */
  var KLUCZ = "f360_konta_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var OD_ROKU = 2027;
  var KONTA = [
    { id: "wspolne", nazwa: "Wspólne" },
    { id: "zaplanowane", nazwa: "Zaplanowane" },
    { id: "poduszka", nazwa: "Poduszka" },
    { id: "dzieci", nazwa: "Dzieci zaplanowane" }
  ];
  var WSPOLNA_CZESC = " Na początku wpisujesz stan na 1 stycznia 2027, potem raz w miesiącu stan z banku na koniec miesiąca.";
  var OPISY = {
    wspolne: "Powinno być = początek miesiąca + dochody − zapłacone wydatki i wpłaty na inne konta, inwestycje, pojazdy. Różnica z bankiem to wydatki niezaplanowane (albo wpływy). Najpierw oznacz, co zapłacone." + WSPOLNA_CZESC,
    zaplanowane: "Powinno być = początek miesiąca + zatwierdzone wpłaty − wykonane wydatki. Różnicę możesz wyrównać z notatką." + WSPOLNA_CZESC,
    poduszka: "Powinno być = początek miesiąca + wpłaty − wypłaty. Różnicę możesz wyrównać z notatką." + WSPOLNA_CZESC,
    dzieci: "Powinno być = początek miesiąca + stałe wpływy i dopłata − wykonane wydatki i przeniesienia. Stan na 1 stycznia to ta sama liczba co w oknie Zaplanowane dzieci." + WSPOLNA_CZESC
  };
  var teraz = new Date();
  var ui = { widok: "miesiac", rok: teraz.getFullYear(), miesiac: teraz.getMonth(), wyrownaj: null };
  var stan = wczytaj();
  var kontener = null;
  var licznik = 0;

  function wczytaj() {
    var s = null;
    try { s = JSON.parse(window.localStorage.getItem(KLUCZ) || "null"); } catch (e) { s = null; }
    s = s && typeof s === "object" ? s : {};
    if (!s.start) { s.start = {}; }
    if (!s.stany) { s.stany = {}; }
    if (!s.korekty) { s.korekty = []; }
    return s;
  }
  function zapisz() { try { window.localStorage.setItem(KLUCZ, JSON.stringify(stan)); } catch (e) { /* tryb prywatny */ } }
  function zaokragl(n) { return Math.round(n * 100) / 100; }
  function liczba(t) { t = String(t).replace(/\s/g, "").replace(",", ".").replace("−", "-"); if (t === "") { return null; } var n = parseFloat(t); return isNaN(n) ? null : zaokragl(n); }
  function zl(n) {
    var r = zaokragl(n); var u = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return (r < 0 ? "−" : "") + Math.abs(r).toLocaleString("pl-PL", { minimumFractionDigits: u, maximumFractionDigits: 2 }) + " zł";
  }
  function znak(n) { return (n > 0.004 ? "+" : "") + zl(n); }
  function el(tag, atr, dzieci) {
    var e = document.createElement(tag);
    Object.keys(atr || {}).forEach(function (k) {
      if (k === "class") { e.className = atr[k]; }
      else if (k === "text") { e.textContent = atr[k]; }
      else if (k.indexOf("on") === 0) { e.addEventListener(k.slice(2), atr[k]); }
      else { e.setAttribute(k, atr[k]); }
    });
    (dzieci || []).forEach(function (d) { if (d) { e.appendChild(d); } });
    return e;
  }
  function wiersz(nazwa, prawa, klasa, opis) {
    return el("div", { class: "wiersz " + (klasa || "") }, [el("div", { class: "nazwa" }, [el("span", { text: nazwa }), opis ? el("small", { text: opis }) : null]),
      typeof prawa === "string" ? el("strong", { text: prawa }) : prawa]);
  }
  function przycisk(t, klasa, f) { return el("button", { class: "przycisk " + (klasa || ""), text: t, onclick: f }); }

  /* ---------- obliczenia ---------- */

  function stanWpisany(id, y, m) {
    var r = stan.stany[y + "-" + m];
    return r && typeof r[id] === "number" ? r[id] : null;
  }
  /* Konto dzieci ma stan początkowy zapisany w oknie Zaplanowane dzieci – jedna liczba, dwa miejsca. */
  function stanStart(id) {
    if (id === "dzieci") { return window.F360.dzieci.saldoStart(); }
    return typeof stan.start[id] === "number" ? stan.start[id] : null;
  }
  function ustawStart(id, v) {
    if (id === "dzieci") { window.F360.dzieci.ustawSaldoStart(v); return; }
    if (v === null) { delete stan.start[id]; } else { stan.start[id] = v; }
    zapisz();
  }
  function korektyMies(id, y, m) {
    return stan.korekty.filter(function (k) { return k.konto === id && k.rok === y && k.m === m; });
  }

  /* Ruchy konta w miesiącu: lista [nazwa, kwota ze znakiem]. */
  function ruchy(id, y, m) {
    var F = window.F360;
    if (id === "zaplanowane") {
      var z = F.zaplanowane.przeplyw(y, m);
      return [["Wpłaty (zatwierdzone)", z.wplaty], ["Korekty", z.korekty], ["Wykonane wydatki", -z.wydatki]];
    }
    if (id === "poduszka") {
      var p = F.poduszka.przeplyw(y, m);
      return [["Wpłaty", p.wplaty], ["Wypłaty", -p.wyplaty]];
    }
    var d = F.dzieci.przeplyw(y, m);
    if (id === "dzieci") {
      return [["Stałe wpływy", d.wplywy], ["Dopłata ze Wspólnego", d.doplata], ["Korekty", d.korekty], ["Wykonane wydatki", -d.wykonane], ["Przeniesione do portfela", -d.przeniesione]];
    }
    var s = F.wydatkiStale.podsumowanie(y, m);
    var pod = F.poduszka.przeplyw(y, m);
    return [
      ["Dochody", F.dochody.podsumowanie(y, m).dochod],
      ["Zapłacone wydatki stałe (z ratami)", -s.zaplacone],
      ["Wpłata na Zaplanowane", -F.zaplanowane.przeplyw(y, m).wplaty],
      ["Wpłata na Poduszkę", -pod.wplaty],
      ["Wypłata z Poduszki", pod.wyplaty],
      ["Dopłata dla dzieci", -d.doplata],
      ["Inwestycje", -F.inwestycje.podsumowanie(y, m).kupiono],
      ["Pojazdy", -F.pojazdy.podsumowanie(y, m).suma]
    ];
  }

  /* Łańcuch miesięcy od stycznia 2027. Każdy miesiąc zaczyna od stanu z banku z poprzedniego,
     a gdy go brak – od stanu oczekiwanego. */
  function przebieg(id, doRoku, doMies) {
    var baza = stanStart(id);
    var wynik = null;
    var przerwa = false;
    for (var y = OD_ROKU; y <= doRoku; y++) {
      for (var m = 0; m < 12; m++) {
        var lista = null, oczek = null, bank = stanWpisany(id, y, m);
        var ostatni = y === doRoku && m === doMies;
        if (baza !== null) {
          lista = ruchy(id, y, m);
          var kor = korektyMies(id, y, m).reduce(function (a, k) { return a + k.kwota; }, 0);
          oczek = zaokragl(lista.reduce(function (a, x) { return a + x[1]; }, baza) + kor);
        }
        wynik = { baza: baza, ruchy: lista, oczekiwane: oczek, bank: bank, od: przerwa,
          roznica: oczek !== null && bank !== null ? zaokragl(bank - oczek) : null };
        if (ostatni) { return wynik; }
        przerwa = bank === null;
        baza = bank !== null ? bank : oczek;
      }
    }
    return wynik;
  }

  function cokolwiek() { return Object.keys(stan.start).length > 0 || Object.keys(stan.stany).length > 0; }

  /* Wydatki niezaplanowane miesiąca (dodatnie = z banku ubyło więcej, niż wynika z aplikacji;
     ujemne = niezaplanowane wpływy). 0, gdy nie wpisano stanu Wspólnego. */
  function niezaplanowane(y, m) {
    if (y < OD_ROKU || !cokolwiek() || stanWpisany("wspolne", y, m) === null) { return 0; }
    var p = przebieg("wspolne", y, m);
    return p.roznica === null ? 0 : zaokragl(-p.roznica);
  }

  /* ---------- widoki ---------- */

  function poleStanu(wartosc, etykieta, onZmiana) {
    var i = el("input", { type: "text", inputmode: "text", class: "kwota", placeholder: "stan", "aria-label": etykieta });
    if (wartosc !== null && wartosc !== undefined) { i.value = String(wartosc).replace(".", ","); }
    i.addEventListener("change", function () { onZmiana(liczba(i.value)); });
    return i;
  }

  function ustawStan(id, y, m, v) {
    var k = y + "-" + m;
    if (v === null) {
      if (stan.stany[k]) { delete stan.stany[k][id]; if (!Object.keys(stan.stany[k]).length) { delete stan.stany[k]; } }
    } else {
      if (!stan.stany[k]) { stan.stany[k] = {}; }
      stan.stany[k][id] = v;
    }
    zapisz(); przerysuj();
  }

  function ostrzezenia(y, m) {
    var F = window.F360, l = [];
    var n = F.wydatkiStale.podsumowanie(y, m).niezaplacone;
    if (n) { l.push("Wydatki stałe nieoznaczone jako zapłacone: " + n + "."); }
    var z = F.zaplanowane.przeplyw(y, m);
    if (z.niezatwierdzona) { l.push("Wpłata na Zaplanowane nie jest oznaczona jako wpłacona."); }
    var d = F.dochody.podsumowanie(y, m);
    if (!d.rzeczywiste && d.dochod > 0) { l.push("Brak rzeczywistych dochodów – do obliczeń liczy się plan."); }
    return l;
  }

  function kartaKonta(k, y, m) {
    var p = przebieg(k.id, y, m);
    var karta = el("div", { class: "karta konto", "data-konto": k.id }, [el("h2", { text: k.nazwa }, [window.F360.info(k.nazwa, OPISY[k.id])])]);
    var pierwszy = y === OD_ROKU && m === 0;
    if (pierwszy) {
      karta.appendChild(wiersz("Stan na 1 stycznia " + OD_ROKU, poleStanu(stanStart(k.id), k.nazwa + " – stan na 1 stycznia", function (v) {
        ustawStart(k.id, v); przerysuj();
      }), "konto-start"));
    }
    if (p.baza === null) {
      if (!pierwszy) { karta.appendChild(wiersz("Brak stanu na 1 stycznia " + OD_ROKU, "–", "konto-brak")); }
    } else {
      karta.appendChild(wiersz(p.od ? "Na początek miesiąca (wyliczone – brak stanu z banku)" : "Na początek miesiąca", zl(p.baza), "konto-baza"));
      p.ruchy.forEach(function (x) { if (Math.abs(x[1]) > 0.004) { karta.appendChild(wiersz(x[0], znak(x[1]), "konto-ruch")); } });
      korektyMies(k.id, y, m).forEach(function (kor) {
        karta.appendChild(wiersz("Wyrównanie", el("div", { class: "konto-kor" }, [
          el("strong", { text: znak(kor.kwota) }),
          przycisk("Cofnij", "cichy", function () { stan.korekty = stan.korekty.filter(function (z) { return z !== kor; }); zapisz(); przerysuj(); })
        ]), "konto-wyr", kor.notatka));
      });
      karta.appendChild(wiersz("Powinno być na koniec miesiąca", zl(p.oczekiwane), "konto-oczek"));
    }
    karta.appendChild(wiersz("Jest w banku (koniec miesiąca)", poleStanu(p.bank, k.nazwa + " – stan w banku", function (v) { ustawStan(k.id, y, m, v); }), "konto-bank"));
    if (p.roznica === null) { return karta; }
    if (k.id === "wspolne") {
      var wyd = -p.roznica;
      karta.appendChild(wiersz(wyd < -0.004 ? "Niezaplanowane wpływy" : "Wydatki niezaplanowane", zl(Math.abs(wyd)), "konto-niezapl"));
      var l = ostrzezenia(y, m);
      if (l.length) { karta.appendChild(el("div", { class: "konto-uwaga" }, [el("strong", { text: "Sprawdź, bo zmienia to wynik:" })].concat(l.map(function (t) { return el("div", { text: t }); })))); }
      return karta;
    }
    if (Math.abs(p.roznica) < 0.005) {
      karta.appendChild(el("div", { class: "brak-niedoboru", text: "Zgadza się" }));
      return karta;
    }
    karta.appendChild(el("div", { class: "niedobor konto-roznica" }, [el("span", { text: p.roznica > 0 ? "W banku więcej o" : "W banku brakuje" }), el("span", { text: zl(Math.abs(p.roznica)) })]));
    if (ui.wyrownaj === k.id) {
      var notka = el("input", { type: "text", placeholder: "Notatka (skąd różnica)", "aria-label": "Notatka" });
      karta.appendChild(el("div", { class: "formularz" }, [notka, el("div", { class: "pasek" }, [
        przycisk("Zapisz wyrównanie", "konto-zapisz", function () {
          licznik++;
          stan.korekty.push({ id: "k" + Date.now().toString(36) + licznik, konto: k.id, rok: y, m: m, kwota: p.roznica, notatka: notka.value.trim() });
          ui.wyrownaj = null; zapisz(); przerysuj();
        }),
        przycisk("Anuluj", "cichy", function () { ui.wyrownaj = null; przerysuj(); })
      ])]));
    } else {
      karta.appendChild(el("div", { class: "pasek" }, [przycisk("Wyrównaj", "konto-wyrownaj", function () { ui.wyrownaj = k.id; przerysuj(); })]));
    }
    return karta;
  }

  function nawig(tytul, wstecz, dalej) {
    return el("div", { class: "nawig" }, [el("button", { "aria-label": "Poprzedni", text: "‹", onclick: wstecz }), el("div", { class: "tytul", text: tytul }), el("button", { "aria-label": "Następny", text: "›", onclick: dalej })]);
  }
  function idz(y, m) {
    ui.rok = y; ui.miesiac = m; ui.wyrownaj = null;
    window.F360.czas = { rok: y, miesiac: m };
    przerysuj();
  }

  function widokMiesiaca() {
    var y = ui.rok, m = ui.miesiac;
    var kont = el("div");
    kont.appendChild(nawig(MIESIACE[m] + " " + y,
      function () { if (y === OD_ROKU && m === 0) { return; } idz(m === 0 ? y - 1 : y, m === 0 ? 11 : m - 1); },
      function () { idz(m === 11 ? y + 1 : y, m === 11 ? 0 : m + 1); }));
    var karty = KONTA.map(function (k) { return kartaKonta(k, y, m); });
    karty.forEach(function (x) { kont.appendChild(x); });
    if (window.F360.kolumny) { window.F360.kolumny(kont, karty[1]); }
    return kont;
  }

  function widokHistorii() {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawig("Rok " + y, function () { if (y > OD_ROKU) { idz(y - 1, ui.miesiac); } }, function () { idz(y + 1, ui.miesiac); }));
    MIESIACE.forEach(function (n, m) {
      var opis = KONTA.filter(function (k) { return stanWpisany(k.id, y, m) !== null; }).map(function (k) { return k.nazwa + " " + zl(stanWpisany(k.id, y, m)); });
      kont.appendChild(el("button", { class: "wiersz dz-mies konto-mies", onclick: function () { ui.widok = "miesiac"; idz(y, m); } }, [
        el("div", { class: "nazwa" }, [el("span", { text: n }), el("small", { text: opis.length ? opis.join(" · ") : "brak wpisanych stanów" })]),
        el("strong", { text: "›" })
      ]));
    });
    return kont;
  }

  function przerysuj() {
    kontener.innerHTML = "";
    kontener.appendChild(el("div", { class: "zakladki" }, [["miesiac", "Miesiąc"], ["historia", "Historia"]].map(function (w) {
      return el("button", { class: ui.widok === w[0] ? "aktywna" : "", "data-widok": w[0], text: w[1], onclick: function () { ui.widok = w[0]; ui.wyrownaj = null; przerysuj(); } });
    })));
    kontener.appendChild(ui.widok === "miesiac" ? widokMiesiaca() : widokHistorii());
  }

  window.F360 = window.F360 || {};
  window.F360.konta = {
    montuj: function (k) {
      kontener = k;
      var c = window.F360.czas;
      if (c && typeof c.rok === "number") { ui.rok = c.rok; ui.miesiac = c.miesiac; }
      if (ui.rok < OD_ROKU) { ui.rok = OD_ROKU; ui.miesiac = 0; }
      ui.wyrownaj = null;
      przerysuj();
    },
    niezaplanowane: niezaplanowane
  };
})();
