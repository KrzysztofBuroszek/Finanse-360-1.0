(function () {
  "use strict";

  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var teraz = new Date();
  var ui = { widok: "rok", rok: teraz.getFullYear(), miesiac: teraz.getMonth() };
  var kontener = null;

  function zaokragl(n) { return Math.round(n * 100) / 100; }

  function zl(n) {
    var r = zaokragl(n);
    var ulamek = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: ulamek, maximumFractionDigits: 2 }) + " zł";
  }

  function znak(n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + zl(Math.abs(n)); }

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

  /* ---------- dane z innych okien (tylko odczyt) ---------- */

  function dane(y, m) {
    var F = window.F360;
    var d = F.dochody.podsumowanie(y, m);
    var s = F.wydatkiStale.podsumowanie(y, m);
    var p = F.pojazdy.podsumowanie(y, m);
    var inw = F.inwestycje && F.inwestycje.podsumowanie ? F.inwestycje.podsumowanie(y, m).suma : 0;
    var pod = F.poduszka && F.poduszka.podsumowanie ? F.poduszka.podsumowanie(y, m).suma : 0;
    var wp = F.zaplanowane && F.zaplanowane.wplata ? F.zaplanowane.wplata(y, m) : 0;
    var dz = F.dzieci.przeplyw(y, m).doplata;
    var nz = F.konta.niezaplanowane(y, m);
    var przyszly = y * 12 + m > teraz.getFullYear() * 12 + teraz.getMonth();
    /* Prognoza: miesiąc w przyszłości, są niezapłacone pozycje stałe albo brak rzeczywistych dochodów. */
    var prognoza = przyszly || s.niezaplacone > 0 || !d.rzeczywiste;
    return {
      dochod: d.dochod, roznica: d.roznica, stale: s.suma, kategorie: s.kategorie,
      zaplanowane: zaokragl(wp),
      inwestycje: zaokragl(inw),
      poduszka: zaokragl(pod),
      pojazdy: p.suma, listaPojazdow: p.pojazdy,
      dzieci: dz, niezaplanowane: nz,
      wynik: zaokragl(d.dochod - s.suma - wp - inw - pod - p.suma - dz - nz), prognoza: prognoza
    };
  }

  function dodajDoMapy(mapa, lista, klucz) {
    lista.forEach(function (x) { mapa[x.nazwa] = (mapa[x.nazwa] || 0) + x.suma; });
    return mapa;
  }

  function dlaRoku(y) {
    var r = { dochod: 0, roznica: 0, stale: 0, zaplanowane: 0, inwestycje: 0, poduszka: 0, pojazdy: 0, dzieci: 0, niezaplanowane: 0, wynik: 0, miesiace: [], kategorie: {}, pojazdyLista: {}, kolejnoscKat: [], kolejnoscPoj: [] };
    for (var m = 0; m < 12; m++) {
      var d = dane(y, m);
      r.miesiace.push(d);
      r.dochod += d.dochod; r.roznica += d.roznica; r.stale += d.stale; r.zaplanowane += d.zaplanowane; r.inwestycje += d.inwestycje; r.poduszka += d.poduszka; r.pojazdy += d.pojazdy; r.dzieci += d.dzieci; r.niezaplanowane += d.niezaplanowane;
      d.kategorie.forEach(function (k) { if (r.kolejnoscKat.indexOf(k.nazwa) < 0) { r.kolejnoscKat.push(k.nazwa); } });
      d.listaPojazdow.forEach(function (k) { if (r.kolejnoscPoj.indexOf(k.nazwa) < 0) { r.kolejnoscPoj.push(k.nazwa); } });
      dodajDoMapy(r.kategorie, d.kategorie);
      dodajDoMapy(r.pojazdyLista, d.listaPojazdow);
    }
    r.wynik = zaokragl(r.dochod - r.stale - r.zaplanowane - r.inwestycje - r.poduszka - r.pojazdy - r.dzieci - r.niezaplanowane);
    return r;
  }

  /* ---------- widoki ---------- */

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
    kontener.appendChild(el("h1", { text: "Podsumowanie" }));
    function przycisk(klucz, tekst) {
      return el("button", { class: ui.widok === klucz ? "aktywna" : "", text: tekst, onclick: function () { ui.widok = klucz; przerysuj(); } });
    }
    kontener.appendChild(el("div", { class: "zakladki" }, [przycisk("rok", "Rok"), przycisk("miesiac", "Miesiąc")]));
    kontener.appendChild(ui.widok === "rok" ? widokRoku() : widokMiesiaca());
  }

  function nawigacja(tytul, wstecz, dalej) {
    return el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni", text: "‹", onclick: wstecz }),
      el("div", { class: "tytul", text: tytul }),
      el("button", { "aria-label": "Następny", text: "›", onclick: dalej })
    ]);
  }

  function wiersz(nazwa, wartosc, klasa, podpis) {
    return el("div", { class: "wiersz" }, [
      el("div", { class: "nazwa" }, [el("span", { text: nazwa }), podpis ? el("small", { text: podpis }) : null]),
      el("strong", { class: klasa || "", text: wartosc })
    ]);
  }

  function kartaWyniku(d, etykietaWyniku, prognoza) {
    var wiersze = [
      wiersz("Dochody", zl(d.dochod), "p-dochody", d.roznica !== 0 ? "względem planu " + znak(d.roznica) : ""),
      wiersz("Wydatki stałe", zl(d.stale), "p-stale"),
      wiersz("Wpłaty na Wydatki zaplanowane", zl(d.zaplanowane), "p-zaplanowane"),
      wiersz("Inwestycje", zl(d.inwestycje), "p-inwestycje"),
      wiersz("Poduszka bezpieczeństwa", zl(d.poduszka), "p-poduszka"),
      wiersz("Koszty pojazdu", zl(d.pojazdy), "p-pojazdy")
    ];
    if (d.dzieci) { wiersze.splice(3, 0, wiersz("Dopłata dla dzieci", zl(d.dzieci), "p-dzieci")); }
    if (d.niezaplanowane) {
      wiersze.push(d.niezaplanowane > 0 ? wiersz("Wydatki niezaplanowane", zl(d.niezaplanowane), "p-niezapl") : wiersz("Niezaplanowane wpływy", zl(-d.niezaplanowane), "p-niezapl"));
    }
    var w = el("div", { class: "wynik" + (d.wynik < 0 ? " minus" : "") }, [
      el("span", null, [document.createTextNode(etykietaWyniku), prognoza ? el("span", { class: "znacznik", text: " (prognoza)" }) : null,
        window.F360.info(etykietaWyniku, "Dochody minus wszystkie pozycje z tej karty. Gdy nie ma jeszcze kwot rzeczywistych, liczy się plan (wtedy widać „prognoza”).")]),
      el("strong", { class: "p-wynik", text: znak(d.wynik) })
    ]);
    return el("div", { class: "karta" }, wiersze.concat([w]));
  }

  function listaKart(tytul, nazwy, mapa, klasa) {
    var k = el("div", { class: "karta" }, [el("h2", { text: tytul })]);
    if (!nazwy.length) { k.appendChild(el("div", { class: "puste", text: "Brak danych." })); }
    nazwy.forEach(function (n) {
      k.appendChild(el("div", { class: "wiersz " + klasa, "data-nazwa": n }, [el("div", { class: "nazwa", text: n }), el("strong", { text: zl(mapa[n] || 0) })]));
    });
    return k;
  }


  var tabelaRoku = window.F360.tabela;

  function widokRoku() {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    var r = dlaRoku(y);
    var cokolwiekPrognoza = r.miesiace.some(function (d) { return d.prognoza; });
    kont.appendChild(kartaWyniku(r, "Wynik roku", cokolwiekPrognoza));

    var siatka = el("div", { class: "kafelki" });
    for (var m = 0; m < 12; m++) {
      (function (m) {
        var d = r.miesiace[m];
        siatka.appendChild(el("button", {
          class: "kafelek" + (d.wynik < 0 ? " z-niedoborem" : ""), "data-miesiac": String(m),
          onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); }
        }, [
          el("span", { class: "mies", text: MIESIACE[m] }),
          el("span", { class: "kw", text: znak(d.wynik) }),
          el("span", { class: "zn", text: d.prognoza ? "prognoza" : "" })
        ]));
      })(m);
    }
    siatka.className += " tylko-waski";
    kont.appendChild(siatka);
    var wiersze = [];
    function w(nazwa, pole, klasa) { wiersze.push({ nazwa: nazwa, wart: r.miesiace.map(function (d) { return d[pole]; }), klasa: klasa }); }
    w("Dochody", "dochod", "t-dochod");
    w("Wydatki stałe", "stale", "t-stale");
    r.kolejnoscKat.forEach(function (n) {
      wiersze.push({ nazwa: n, wciecie: true, klasa: "t-kat", wart: r.miesiace.map(function (d) { var x = d.kategorie.filter(function (k) { return k.nazwa === n; })[0]; return x ? x.suma : 0; }) });
    });
    w("Wpłaty na Wydatki zaplanowane", "zaplanowane", "t-zapl");
    w("Dopłata dla dzieci", "dzieci", "t-zapl");
    w("Inwestycje", "inwestycje", "t-inw");
    w("Poduszka bezpieczeństwa", "poduszka", "t-pod");
    w("Koszty pojazdu", "pojazdy", "t-poj");
    r.kolejnoscPoj.forEach(function (n) {
      wiersze.push({ nazwa: n, wciecie: true, klasa: "t-pojazd", wart: r.miesiace.map(function (d) { var x = d.listaPojazdow.filter(function (k) { return k.nazwa === n; })[0]; return x ? x.suma : 0; }) });
    });
    w("Wydatki niezaplanowane", "niezaplanowane", "t-niezapl");
    wiersze.push({ nazwa: "Wynik", wart: r.miesiace.map(function (d) { return d.wynik; }), klasa: "t-wynik", znak: true, komorki: r.miesiace.map(function (d) { return d.prognoza ? "prognoza" : ""; }) });
    var tab = tabelaRoku(wiersze, function (m) { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    kont.appendChild(tab);
    var l1 = listaKart("Wydatki stałe wg kategorii", r.kolejnoscKat, r.kategorie, "kat-roku"); l1.className += " tylko-waski";
    var l2 = listaKart("Koszty pojazdu wg pojazdu", r.kolejnoscPoj, r.pojazdyLista, "poj-roku"); l2.className += " tylko-waski";
    kont.appendChild(l1); kont.appendChild(l2);
    kont.appendChild(window.F360.wydatkiStale.tabelaZaplaconych(y, przerysuj));
    return kont;
  }

  function widokMiesiaca() {
    var y = ui.rok;
    var m = ui.miesiac;
    var kont = el("div");
    kont.appendChild(nawigacja(MIESIACE[m] + " " + y,
      function () { if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; } przerysuj(); },
      function () { if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; } przerysuj(); }));
    var d = dane(y, m);
    kont.appendChild(kartaWyniku(d, "Wynik miesiąca", d.prognoza));
    var kat = {}; var nk = [];
    d.kategorie.forEach(function (k) { kat[k.nazwa] = k.suma; nk.push(k.nazwa); });
    var poj = {}; var np = [];
    d.listaPojazdow.forEach(function (k) { poj[k.nazwa] = k.suma; np.push(k.nazwa); });
    kont.appendChild(listaKart("Wydatki stałe wg kategorii", nk, kat, "kat-roku"));
    kont.appendChild(listaKart("Koszty pojazdu wg pojazdu", np, poj, "poj-roku"));
    return kont;
  }

  window.F360 = window.F360 || {};
  window.F360.podsumowanie = { montuj: function (k) { kontener = k; wczytajCzas(); przerysuj(); }, dane: dane };
})();
