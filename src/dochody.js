(function () {
  "use strict";
  var tabelaRoku = window.F360.tabela;

  var KLUCZ = "f360_dochody_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var PRZEZNACZENIA = [
    ["stale", "Wydatki stałe"],
    ["zaplanowane", "Wydatki zaplanowane"],
    ["inwestycje", "Inwestycje"],
    ["pozyczka", "Spłata pożyczki"],
    ["poduszka", "Poduszka bezpieczeństwa"]
  ];
  var AUTO_OD = 2027; /* od tego roku „Przeznaczone” liczy się samo z faktycznych wpłat; wcześniej zostaje wpisane ręcznie */
  var JEDNORAZOWY = "jednorazowy";

  var stan = wczytaj();
  var teraz = new Date();
  var ui = { widok: "miesiac", rok: teraz.getFullYear(), miesiac: teraz.getMonth() };
  /* Widoki dozwolone w danym trybie nawigacji (Plan: tylko „Plan roku”; Real: Miesiąc i Rok). */
  var WSZYSTKIE_WIDOKI = ["miesiac", "rok", "plan"];
  var dozwolone = WSZYSTKIE_WIDOKI;
  function ustawDozwolone(opcje) {
    dozwolone = opcje && opcje.widoki ? opcje.widoki : WSZYSTKIE_WIDOKI;
    if (dozwolone.indexOf(ui.widok) < 0) { ui.widok = dozwolone[0]; }
  }
  var NAZWY_WIDOKOW = { miesiac: "Miesiąc", rok: "Rok", plan: "Plan roku" };

  var kontener = null;

  /* ---------- dane ---------- */

  function domyslny() {
    return { zrodla: [{ id: "s1", nazwa: "Anna" }, { id: "s2", nazwa: "Krzysiek" }], lata: {} };
  }

  function wczytaj() {
    try {
      var t = window.localStorage.getItem(KLUCZ);
      if (t) {
        var o = JSON.parse(t);
        if (o && o.zrodla && o.lata) { return o; }
      }
    } catch (e) { /* brak dostępu do pamięci przeglądarki */ }
    return domyslny();
  }

  function zapisz() {
    try { window.localStorage.setItem(KLUCZ, JSON.stringify(stan)); } catch (e) { /* tryb prywatny */ }
  }

  function pustaTablica() {
    var t = [];
    for (var i = 0; i < 12; i++) { t.push(null); }
    return t;
  }

  function rok() {
    var r = stan.lata[ui.rok];
    if (!r) {
      r = { plan: {}, rzecz: {}, jedn: [], przezn: [] };
      for (var i = 0; i < 12; i++) { r.jedn.push([]); r.przezn.push({}); }
      stan.lata[ui.rok] = r;
    }
    stan.zrodla.forEach(function (z) {
      if (!r.plan[z.id]) { r.plan[z.id] = pustaTablica(); }
      if (!r.rzecz[z.id]) { r.rzecz[z.id] = pustaTablica(); }
    });
    return r;
  }

  function nazwaZrodla(id) {
    for (var i = 0; i < stan.zrodla.length; i++) { if (stan.zrodla[i].id === id) { return stan.zrodla[i].nazwa; } }
    return "Dochód jednorazowy";
  }

  /* ---------- liczby ---------- */

  function liczba(tekst) {
    var t = String(tekst).replace(/\s/g, "").replace(",", ".");
    if (t === "") { return null; }
    var n = parseFloat(t);
    return isNaN(n) ? null : n;
  }

  function zl(n) {
    var r = Math.round(n * 100) / 100;
    var ulamek = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: ulamek, maximumFractionDigits: 2 }) + " zł";
  }

  function znak(n) {
    return (n > 0 ? "+" : n < 0 ? "−" : "") + zl(Math.abs(n));
  }

  /* Dochód źródła w miesiącu: rzeczywisty, a gdy go jeszcze nie wpisano – plan. */
  function dochodZrodla(r, id, m) {
    var rz = r.rzecz[id][m];
    if (rz !== null) { return rz; }
    var p = r.plan[id][m];
    return p !== null ? p : 0;
  }

  function dochodMiesiaca(r, m) {
    var suma = 0;
    stan.zrodla.forEach(function (z) { suma += dochodZrodla(r, z.id, m); });
    r.jedn[m].forEach(function (w) { suma += w.kwota; });
    return suma;
  }

  function listaPrzeznaczen(y) {
    return y >= AUTO_OD ? PRZEZNACZENIA.concat([["dzieci", "Dopłata dla dzieci"]]) : PRZEZNACZENIA;
  }

  /* Kwoty przeznaczone w miesiącu. */
  function przeznaczone(r, y, m) {
    if (y < AUTO_OD) { return (r && r.przezn[m]) || {}; }
    var F = window.F360;
    var ws = F.wydatkiStale.podsumowanie(y, m);
    return {
      stale: Math.round((ws.zaplacone - ws.zaplaconePozyczki) * 100) / 100,
      zaplanowane: F.zaplanowane.wplacono(y, m),
      inwestycje: F.inwestycje.podsumowanie(y, m).kupiono,
      pozyczka: ws.zaplaconePozyczki,
      poduszka: F.poduszka.wplacono(y, m),
      dzieci: F.dzieci.przeplyw(y, m).doplata
    };
  }

  function sumaPrzeznaczen(r, y, m) {
    var w = przeznaczone(r, y, m);
    var suma = 0;
    listaPrzeznaczen(y).forEach(function (p) { suma += w[p[0]] || 0; });
    return Math.round(suma * 100) / 100;
  }

  /* ---------- pomocnicze DOM ---------- */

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

  function poleKwoty(wartosc, placeholder, onZmiana, etykieta) {
    var i = el("input", { type: "text", inputmode: "decimal", class: "kwota", placeholder: placeholder || "0", "aria-label": etykieta || "kwota" });
    if (wartosc !== null && wartosc !== undefined) { i.value = String(wartosc).replace(".", ","); }
    i.addEventListener("change", function () { onZmiana(liczba(i.value)); });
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
    var app = kontener;
    app.innerHTML = "";
    var zak = zakladki();
    if (zak) { app.appendChild(zak); }
    app.appendChild(ui.widok === "miesiac" ? widokMiesiaca() : ui.widok === "rok" ? widokRoku() : widokPlanu());
  }

  function zakladki() {
    function przycisk(klucz, tekst) {
      return el("button", {
        class: ui.widok === klucz ? "aktywna" : "",
        text: tekst,
        onclick: function () { ui.widok = klucz; przerysuj(); }
      });
    }
    if (dozwolone.length < 2) { return null; }
    return el("div", { class: "zakladki" }, dozwolone.map(function (k) { return przycisk(k, NAZWY_WIDOKOW[k]); }));
  }

  /* Cele z planu dla miesiąca. Raty pożyczek liczone osobno, żeby nie były dwa razy. Tylko odczyt. */
  function celePrzeznaczen(y, m) {
    var F = window.F360;
    var ws = F.wydatkiStale.podsumowanie(y, m);
    return {
      stale: ws.plan - ws.planPozyczek,
      zaplanowane: F.zaplanowane.wplata(y, m),
      inwestycje: F.inwestycje.podsumowanie(y, m).plan,
      pozyczka: ws.planPozyczek,
      poduszka: F.poduszka.plan(y, m),
      dzieci: F.dzieci.przeplyw(y, m).doplata
    };
  }

  /* ---------- widok miesiąca ---------- */

  function widokMiesiaca() {
    var r = rok();
    var m = ui.miesiac;
    var kont = el("div");

    kont.appendChild(el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni miesiąc", text: "‹", onclick: function () {
        if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; }
        przerysuj();
      } }),
      el("div", { class: "tytul", text: MIESIACE[m] + " " + ui.rok }),
      el("button", { "aria-label": "Następny miesiąc", text: "›", onclick: function () {
        if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; }
        przerysuj();
      } })
    ]));

    /* dochody */
    var kartaD = el("div", { class: "karta" }, [el("h2", { text: "Dochody" })]);
    if (!stan.zrodla.length) { kartaD.appendChild(el("div", { class: "puste", text: "Brak źródeł. Dodaj je w zakładce „Plan roku”." })); }
    stan.zrodla.forEach(function (z) {
      var plan = r.plan[z.id][m];
      var rz = r.rzecz[z.id][m];
      var etykieta = el("div", { class: "nazwa", text: z.nazwa });
      var wiersz = el("div", { class: "wiersz" }, [etykieta]);
      if (rz !== null && plan !== null) {
        var d = rz - plan;
        wiersz.appendChild(el("span", { class: "rozn " + (d > 0 ? "plus" : d < 0 ? "minus" : "zero"), text: znak(d) }));
      }
      wiersz.appendChild(poleKwoty(rz, plan !== null ? String(plan).replace(".", ",") : "0", function (v) {
        r.rzecz[z.id][m] = v; zapisz(); przerysuj();
      }, z.nazwa));
      kartaD.appendChild(wiersz);
    });

    /* jednorazowe */
    r.jedn[m].forEach(function (w, idx) {
      var opis = el("div", { class: "nazwa" }, [
        document.createTextNode(nazwaZrodla(w.zrodlo)),
        (w.notatka || w.pozyczka) ? el("small", { text: (w.notatka || "") + (w.pozyczka ? (w.notatka ? " · " : "") + "pożyczka, do spłaty " + zl(w.doSplaty) : "") }) : null
      ]);
      kartaD.appendChild(el("div", { class: "wiersz" }, [
        opis,
        el("span", { text: zl(w.kwota) }),
        el("button", { class: "usun", "aria-label": "Usuń", text: "×", onclick: function () {
          r.jedn[m].splice(idx, 1); zapisz(); przerysuj();
        } })
      ]));
    });
    kartaD.appendChild(formularzJednorazowy(r, m));

    kartaD.appendChild(el("div", { class: "suma" }, [el("span", { text: "Suma dochodu" }), el("span", { text: zl(dochodMiesiaca(r, m)) })]));
    kartaD.appendChild(el("p", { class: "notka", text: "Gdy nie wpisano kwoty rzeczywistej, do sumy liczy się plan." }));
    kont.appendChild(kartaD);

    /* przeznaczenia: cel z planu (liczony, tylko do odczytu) i kwota przeznaczona (wpisywana) */
    var cele = celePrzeznaczen(ui.rok, m);
    var sumaCelow = 0;
    var kartaP = el("div", { class: "karta", id: "przeznaczenia" }, [el("h2", { text: "Przeznaczenie dochodu" })]);
    kartaP.appendChild(el("div", { class: "wiersz naglowek-celow" }, [el("div", { class: "nazwa" }), el("span", { class: "cel", text: "Cel z planu" }, [window.F360.info("Cel z planu", "Kwota z Planu roku i innych okien, liczona automatycznie. To nie są jeszcze wydane pieniądze. " + (ui.rok >= AUTO_OD ? "„Przeznaczone” liczy się samo z zapłaconych pozycji, wpłat i zakupów – niczego tu nie wpisujesz." : "Kwotę faktycznie przeznaczoną wpisujesz obok."))]), el("span", { class: "przezn-kol", text: "Przeznaczone" })]));
    var auto = ui.rok >= AUTO_OD;
    var kwoty = przeznaczone(r, ui.rok, m);
    listaPrzeznaczen(ui.rok).forEach(function (p) {
      sumaCelow += cele[p[0]];
      kartaP.appendChild(el("div", { class: "wiersz" }, [
        el("div", { class: "nazwa", text: p[1] }),
        el("span", { class: "cel", "data-cel": p[0], text: zl(cele[p[0]]) }),
        auto ? el("span", { class: "przezn-kol", "data-przezn": p[0], text: zl(kwoty[p[0]] || 0) }) : poleKwoty(r.przezn[m][p[0]] !== undefined ? r.przezn[m][p[0]] : null, "0", function (v) {
          if (v === null) { delete r.przezn[m][p[0]]; } else { r.przezn[m][p[0]] = v; }
          zapisz(); przerysuj();
        }, p[1])
      ]));
    });
    kartaP.appendChild(el("div", { class: "suma wiersz-sum" }, [el("span", { class: "nazwa", text: "Suma przeznaczeń" }), el("span", { class: "cel", "data-cel": "suma", text: zl(sumaCelow) }), el("span", { class: "przezn-kol", text: zl(sumaPrzeznaczen(r, ui.rok, m)) })]));
    if (auto) {
      kartaP.appendChild(el("div", { class: "wiersz" }, [
        el("div", { class: "nazwa" }, [el("span", { text: "Limit wpłaty na zaplanowane" }), window.F360.info("Limit wpłaty na zaplanowane", "Pole opcjonalne. Gdy wpiszesz kwotę, wyliczane wpłaty na Zaplanowane nie przekroczą jej w tym miesiącu.")]),
        poleKwoty(limitZaplanowane(ui.rok, m), "brak", function (v) {
          if (v === null) { delete r.przezn[m].zaplanowane; } else { r.przezn[m].zaplanowane = v; }
          zapisz(); przerysuj();
        }, "Limit wpłaty na zaplanowane")
      ]));
    }
    kont.appendChild(kartaP);

    var niedobor = sumaPrzeznaczen(r, ui.rok, m) - dochodMiesiaca(r, m);
    if (niedobor > 0.004) {
      kont.appendChild(el("div", { class: "niedobor" }, [el("span", { text: "Niedobór" }), el("span", { text: zl(niedobor) })]));
    } else {
      kont.appendChild(el("div", { class: "brak-niedoboru", text: "Brak niedoboru" }));
    }
    window.F360.kolumny(kont, kartaP);
    return kont;
  }

  function formularzJednorazowy(r, m) {
    var wybor = el("select", { "aria-label": "Źródło" });
    stan.zrodla.forEach(function (z) { wybor.appendChild(el("option", { value: z.id, text: z.nazwa })); });
    wybor.appendChild(el("option", { value: JEDNORAZOWY, text: "Dochód jednorazowy" }));
    var notatka = el("input", { type: "text", placeholder: "Notatka (np. OLX, darowizna)", class: "pelny", "aria-label": "Notatka" });
    var kwota = el("input", { type: "text", inputmode: "decimal", placeholder: "Kwota", "aria-label": "Kwota jednorazowa" });
    var cb = el("input", { type: "checkbox", id: "jedn-pozyczka", "aria-label": "To pożyczka" });
    var etCb = el("label", { class: "pozyczka-wybor", for: "jedn-pozyczka" }, [cb, document.createTextNode(" To pożyczka (podziel spłatę na raty w Wydatkach stałych)")]);
    var doSplaty = el("input", { type: "text", inputmode: "decimal", placeholder: "Kwota do spłaty (puste = taka jak pożyczka)", class: "pelny", "aria-label": "Kwota do spłaty" });
    var blokPozyczki = el("div", { class: "pelny" }, [etCb, doSplaty]);
    function pokazNotatke() {
      var j = wybor.value === JEDNORAZOWY;
      notatka.style.display = j ? "" : "none";
      blokPozyczki.style.display = j ? "" : "none";
      if (!j) { cb.checked = false; }
      doSplaty.style.display = cb.checked ? "" : "none";
    }
    wybor.addEventListener("change", pokazNotatke);
    cb.addEventListener("change", pokazNotatke);
    pokazNotatke();
    var dodaj = el("button", { class: "przycisk", text: "Dodaj", onclick: function () {
      var v = liczba(kwota.value);
      if (v === null) { kwota.focus(); return; }
      var poz = wybor.value === JEDNORAZOWY && cb.checked;
      var wpis = { zrodlo: wybor.value, notatka: wybor.value === JEDNORAZOWY ? notatka.value.trim() : "", kwota: v };
      var ds = null;
      if (poz) {
        ds = liczba(doSplaty.value);
        if (ds === null) { ds = v; }
        if (ds <= 0) { doSplaty.focus(); return; }
        wpis.pozyczka = true; wpis.doSplaty = ds;
      }
      r.jedn[m].push(wpis);
      zapisz();
      var WS = window.F360.wydatkiStale;
      if (poz && WS && WS.nowaPozyczka && window.F360.przejdzDo) {
        WS.nowaPozyczka(wpis.notatka || "Pożyczka", ds);
        window.F360.przejdzDo("wydatki-stale");
        return;
      }
      przerysuj();
    } });
    return el("div", { class: "formularz" }, [wybor, kwota, notatka, blokPozyczki, el("div", { class: "pelny" }, [dodaj])]);
  }

  /* ---------- widok roczny ---------- */

  function widokRoku() {
    var r = rok();
    var kont = el("div");
    kont.appendChild(el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni rok", text: "‹", onclick: function () { ui.rok--; przerysuj(); } }),
      el("div", { class: "tytul", text: "Rok " + ui.rok }),
      el("button", { "aria-label": "Następny rok", text: "›", onclick: function () { ui.rok++; przerysuj(); } })
    ]));

    var sumaRoku = 0;
    for (var i = 0; i < 12; i++) { sumaRoku += dochodMiesiaca(r, i); }
    kont.appendChild(el("div", { class: "karta" }, [
      el("h2", { text: "Suma dochodu roku" }),
      el("div", { class: "suma-roku", text: zl(sumaRoku) })
    ]));

    var siatka = el("div", { class: "kafelki" });
    for (var m = 0; m < 12; m++) {
      (function (m) {
        var niedobor = sumaPrzeznaczen(r, m) - dochodMiesiaca(r, m) > 0.004;
        siatka.appendChild(el("button", {
          class: "kafelek" + (niedobor ? " z-niedoborem" : ""),
          onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); }
        }, [
          el("span", { class: "mies", text: MIESIACE[m] }),
          el("span", { class: "kw", text: zl(dochodMiesiaca(r, m)) }),
          niedobor ? el("span", { class: "zn", text: "niedobór" }) : null
        ]));
      })(m);
    }
    siatka.className += " tylko-waski";
    kont.appendChild(siatka);
    var wiersze = [];
    stan.zrodla.forEach(function (z) {
      var w = []; for (var a = 0; a < 12; a++) { w.push(dochodZrodla(r, z.id, a)); }
      wiersze.push({ nazwa: z.nazwa, wart: w, wciecie: true, klasa: "t-poz" });
    });
    var jedn = []; var razem = []; var przezn = []; var niedob = [];
    for (var b = 0; b < 12; b++) {
      var js = 0; r.jedn[b].forEach(function (x) { js += x.kwota; });
      jedn.push(js); razem.push(dochodMiesiaca(r, b)); przezn.push(sumaPrzeznaczen(r, ui.rok, b));
      niedob.push(Math.max(0, przezn[b] - razem[b]));
    }
    wiersze.push({ nazwa: "Dochody jednorazowe", wart: jedn, wciecie: true, klasa: "t-poz" });
    wiersze.push({ nazwa: "Dochód razem", wart: razem, klasa: "t-wynik" });
    var kwotyRoku = []; for (var q = 0; q < 12; q++) { kwotyRoku.push(przeznaczone(r, ui.rok, q)); }
    listaPrzeznaczen(ui.rok).forEach(function (p) {
      var w = []; for (var c = 0; c < 12; c++) { w.push(kwotyRoku[c][p[0]] || 0); }
      wiersze.push({ nazwa: p[1], wart: w, wciecie: true, klasa: "t-poz" });
    });
    wiersze.push({ nazwa: "Suma przeznaczeń", wart: przezn, klasa: "t-kat" });
    wiersze.push({ nazwa: "Niedobór", wart: niedob, klasa: "t-niedobor", komorki: niedob.map(function (v) { return v > 0.004 ? "minus" : ""; }) });
    var tab = tabelaRoku(wiersze, function (m2) { ui.miesiac = m2; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    kont.appendChild(tab);
    
    return kont;
  }

  /* ---------- plan roku ---------- */

  function widokPlanu() {
    var r = rok();
    var kont = el("div");

    kont.appendChild(el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni rok", text: "‹", onclick: function () { ui.rok--; przerysuj(); } }),
      el("div", { class: "tytul", text: "Plan " + ui.rok }),
      el("button", { "aria-label": "Następny rok", text: "›", onclick: function () { ui.rok++; przerysuj(); } })
    ]));

    stan.zrodla.forEach(function (z) {
      var nazwaPole = el("input", { type: "text", class: "nazwa-zrodla", value: z.nazwa, "aria-label": "Nazwa źródła dochodu" });
      nazwaPole.addEventListener("change", function () {
        var n = nazwaPole.value.trim();
        if (!n) { nazwaPole.value = z.nazwa; return; }
        z.nazwa = n; zapisz(); przerysuj();
      });
      var karta = el("div", { class: "karta" }, [nazwaPole]);
      var siatka = el("div", { class: "siatka tylko-waski" });
      var suma = 0;
      for (var m = 0; m < 12; m++) {
        (function (m) {
          var p = r.plan[z.id][m];
          if (p !== null) { suma += p; }
          var i = poleKwoty(p, "0", function (v) { r.plan[z.id][m] = v; zapisz(); przerysuj(); }, z.nazwa + " " + MIESIACE[m]);
          i.className = "";
          siatka.appendChild(el("div", null, [el("label", { text: MIESIACE[m] }), i]));
        })(m);
      }
      karta.appendChild(siatka);
      karta.appendChild(el("div", { class: "suma" }, [el("span", { text: "Suma planu roku" }), el("span", { text: zl(suma) })]));

      var wszystkie = el("input", { type: "text", inputmode: "decimal", placeholder: "Kwota", class: "kwota", "aria-label": "Kwota na wszystkie miesiące" });
      var pasek = el("div", { class: "pasek" }, [
        wszystkie,
        el("button", { class: "przycisk cichy", text: "Wpisz we wszystkie miesiące", onclick: function () {
          var v = liczba(wszystkie.value);
          if (v === null) { wszystkie.focus(); return; }
          for (var k = 0; k < 12; k++) { r.plan[z.id][k] = v; }
          zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Usuń źródło", onclick: function () {
          if (window.confirm("Usunąć źródło „" + z.nazwa + "” razem z jego planem i wpisanymi kwotami?")) {
            stan.zrodla = stan.zrodla.filter(function (x) { return x.id !== z.id; });
            Object.keys(stan.lata).forEach(function (rk) { delete stan.lata[rk].plan[z.id]; delete stan.lata[rk].rzecz[z.id]; });
            zapisz(); przerysuj();
          }
        } })
      ]);
      karta.appendChild(pasek);
      kont.appendChild(karta);
    });

    if (stan.zrodla.length) { kont.appendChild(tabelaPlanu(r)); }

    var nowa = el("input", { type: "text", placeholder: "Nazwa nowego źródła", "aria-label": "Nazwa nowego źródła", class: "pelny" });
    kont.appendChild(el("div", { class: "karta" }, [
      el("h2", { text: "Nowe źródło dochodu" }),
      el("div", { class: "formularz" }, [
        nowa,
        el("div", { class: "pelny" }, [el("button", { class: "przycisk", text: "Dodaj źródło", onclick: function () {
          var n = nowa.value.trim();
          if (!n) { nowa.focus(); return; }
          stan.zrodla.push({ id: "s" + Date.now(), nazwa: n });
          zapisz(); przerysuj();
        } })])
      ]),
      el("p", { class: "notka", text: "Źródło zostaje na liście, dopóki go nie usuniesz." })
    ]));
    return kont;
  }

  /* Szeroki ekran: miesiące w wierszach, osoby w kolumnach. */
  function tabelaPlanu(r) {
    var glowa = el("tr", null, [el("th", { class: "nz", text: "Miesiąc" })]);
    stan.zrodla.forEach(function (z) { glowa.appendChild(el("th", { text: z.nazwa })); });
    glowa.appendChild(el("th", { text: "Jednorazowe" }));
    glowa.appendChild(el("th", { text: "Razem" }));
    var t = el("table", { class: "tabela-roku" }, [glowa]);
    var sumy = stan.zrodla.map(function () { return 0; });
    var sumaJ = 0;
    MIESIACE.forEach(function (nazwa, m) {
      var tr = el("tr", null, [el("td", { class: "nz", text: nazwa })]);
      var razem = 0;
      stan.zrodla.forEach(function (z, k) {
        var p = r.plan[z.id][m];
        if (p !== null) { razem += p; sumy[k] += p; }
        tr.appendChild(el("td", null, [poleKwoty(p, "0", function (v) { r.plan[z.id][m] = v; zapisz(); przerysuj(); }, "Tabela: " + z.nazwa + " " + nazwa)]));
      });
      var j = 0; r.jedn[m].forEach(function (w) { j += w.kwota; });
      sumaJ += j;
      tr.appendChild(el("td", { text: zl(j) }));
      tr.appendChild(el("td", { class: "rok-suma", text: zl(razem + j) }));
      t.appendChild(tr);
    });
    var dol = el("tr", { class: "t-wynik" }, [el("td", { class: "nz", text: "Suma roku" })]);
    var wszystko = sumaJ;
    sumy.forEach(function (x) { wszystko += x; dol.appendChild(el("td", { text: zl(x) })); });
    dol.appendChild(el("td", { text: zl(sumaJ) }));
    dol.appendChild(el("td", { text: zl(wszystko) }));
    t.appendChild(dol);
    return el("div", { class: "tabela-roku-opak tylko-szeroki", id: "tabela-planu-dochodow" }, [t]);
  }

  window.F360 = window.F360 || {};
  /* Dla okna Podsumowanie: tylko odczyt, niczego nie tworzy. */
  function podsumowanie(y, m) {
    var r = stan.lata[y];
    var wynik = { dochod: 0, plan: 0, roznica: 0, jednorazowe: 0, rzeczywiste: false };
    if (!r) { return wynik; }
    stan.zrodla.forEach(function (z) {
      var pl = r.plan[z.id] && r.plan[z.id][m] !== null && r.plan[z.id][m] !== undefined ? r.plan[z.id][m] : 0;
      var rz = r.rzecz[z.id] ? r.rzecz[z.id][m] : null;
      var dochod = rz !== null && rz !== undefined ? rz : pl;
      if (rz !== null && rz !== undefined) { wynik.rzeczywiste = true; }
      wynik.plan += pl; wynik.dochod += dochod; wynik.roznica += dochod - pl;
    });
    (r.jedn[m] || []).forEach(function (w) { wynik.jednorazowe += w.kwota; wynik.dochod += w.kwota; wynik.rzeczywiste = true; });
    return wynik;
  }

  /* Dla ekranu Start: niedobór w każdym miesiącu roku. Tylko odczyt. */
  function niedobory(y) {
    var r = stan.lata[y];
    var w = [];
    for (var m = 0; m < 12; m++) {
      var przezn = y >= AUTO_OD || (r && r.przezn[m]) ? sumaPrzeznaczen(r, y, m) : 0;
      w.push(Math.max(0, Math.round((przezn - podsumowanie(y, m).dochod) * 100) / 100));
    }
    return w;
  }

  /* Limit wpłaty na Wydatki zaplanowane w miesiącu (kwota z przeznaczeń) albo null, gdy nie wpisano. */
  function limitZaplanowane(y, m) {
    var r = stan.lata[y];
    if (!r || !r.przezn[m]) { return null; }
    var v = r.przezn[m].zaplanowane;
    return typeof v === "number" ? v : null;
  }

  /* Dla Podsumowania: źródła dochodu w miesiącu i zapis jednej kwoty. */
  function zrodlaMiesiaca(y, m) {
    var r = stan.lata[y];
    var l = stan.zrodla.map(function (z) {
      var pl = r && r.plan[z.id] ? r.plan[z.id][m] : null;
      var rz = r && r.rzecz[z.id] ? r.rzecz[z.id][m] : null;
      return { id: z.id, nazwa: z.nazwa, plan: pl, fakt: rz };
    });
    var j = 0; ((r && r.jedn[m]) || []).forEach(function (w) { j += w.kwota; });
    return { zrodla: l, jednorazowe: j };
  }
  function ustawKwote(y, m, id, tryb, v) {
    var byl = ui.rok; ui.rok = y; var r = rok(); ui.rok = byl;
    (tryb === "plan" ? r.plan : r.rzecz)[id][m] = v;
    zapisz();
  }

  window.F360.dochody = { zrodlaMiesiaca: zrodlaMiesiaca, ustawKwote: ustawKwote, montuj: function (k, opcje) { kontener = k; ustawDozwolone(opcje); wczytajCzas(); przerysuj(); }, podsumowanie: podsumowanie, niedobory: niedobory, limitZaplanowane: limitZaplanowane };
})();
