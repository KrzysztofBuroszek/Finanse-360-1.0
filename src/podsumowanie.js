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
    var przyszly = y * 12 + m > teraz.getFullYear() * 12 + teraz.getMonth();
    /* Prognoza: miesiąc w przyszłości, są niezapłacone pozycje stałe albo brak rzeczywistych dochodów. */
    var prognoza = przyszly || s.niezaplacone > 0 || !d.rzeczywiste;
    return {
      dochod: d.dochod, roznica: d.roznica, stale: s.suma, kategorie: s.kategorie,
      zaplanowane: zaokragl(wp),
      inwestycje: zaokragl(inw),
      poduszka: zaokragl(pod),
      pojazdy: p.suma, listaPojazdow: p.pojazdy,
      wynik: zaokragl(d.dochod - s.suma - wp - inw - pod - p.suma), prognoza: prognoza
    };
  }

  function dodajDoMapy(mapa, lista, klucz) {
    lista.forEach(function (x) { mapa[x.nazwa] = (mapa[x.nazwa] || 0) + x.suma; });
    return mapa;
  }

  function dlaRoku(y) {
    var r = { dochod: 0, roznica: 0, stale: 0, zaplanowane: 0, inwestycje: 0, poduszka: 0, pojazdy: 0, wynik: 0, miesiace: [], kategorie: {}, pojazdyLista: {}, kolejnoscKat: [], kolejnoscPoj: [] };
    for (var m = 0; m < 12; m++) {
      var d = dane(y, m);
      r.miesiace.push(d);
      r.dochod += d.dochod; r.roznica += d.roznica; r.stale += d.stale; r.zaplanowane += d.zaplanowane; r.inwestycje += d.inwestycje; r.poduszka += d.poduszka; r.pojazdy += d.pojazdy;
      d.kategorie.forEach(function (k) { if (r.kolejnoscKat.indexOf(k.nazwa) < 0) { r.kolejnoscKat.push(k.nazwa); } });
      d.listaPojazdow.forEach(function (k) { if (r.kolejnoscPoj.indexOf(k.nazwa) < 0) { r.kolejnoscPoj.push(k.nazwa); } });
      dodajDoMapy(r.kategorie, d.kategorie);
      dodajDoMapy(r.pojazdyLista, d.listaPojazdow);
    }
    r.wynik = zaokragl(r.dochod - r.stale - r.zaplanowane - r.inwestycje - r.poduszka - r.pojazdy);
    return r;
  }

  /* ---------- widoki ---------- */

  function przerysuj() {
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
    var w = el("div", { class: "wynik" + (d.wynik < 0 ? " minus" : "") }, [
      el("span", null, [document.createTextNode(etykietaWyniku), prognoza ? el("span", { class: "znacznik", text: " (prognoza)" }) : null]),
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


  /* Tabela roku dla szerokich ekranów (iPad): pierwsza kolumna nazwy, 12 miesięcy, suma roku. */
  var KROTKIE = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
  function tabelaRoku(wiersze, naMiesiac) {
    var t = el("table", { class: "tabela-roku" });
    var h = el("tr");
    h.appendChild(el("th", { class: "nz", text: "" }));
    for (var m = 0; m < 12; m++) {
      (function (m) { h.appendChild(el("th", null, [el("button", { class: "mies-gl", "data-miesiac": String(m), text: KROTKIE[m], onclick: function () { naMiesiac(m); } })])); })(m);
    }
    h.appendChild(el("th", { text: "Rok" }));
    t.appendChild(el("thead", null, [h]));
    var b = el("tbody");
    wiersze.forEach(function (w) {
      var tr = el("tr", { class: (w.klasa || "") + (w.wciecie ? " wciete" : "") });
      tr.appendChild(el("td", { class: "nz", text: w.nazwa }));
      var suma = 0;
      for (var m = 0; m < 12; m++) {
        var v = w.wart[m];
        suma += v;
        var td = el("td", { class: (v < 0 ? "minus " : "") + (v === 0 ? "zero " : "") + (w.komorki && w.komorki[m] ? w.komorki[m] : ""), text: v === 0 ? "–" : tys(v, w.znak) });
        tr.appendChild(td);
      }
      tr.appendChild(el("td", { class: "rok-suma", text: tys(zaokragl2(suma), w.znak) }));
      b.appendChild(tr);
    });
    t.appendChild(b);
    return el("div", { class: "tabela-roku-opak" }, [t]);
  }
  function zaokragl2(n) { return Math.round(n * 100) / 100; }
  function tys(n, znakiem) {
    var r = Math.round(n);
    var s = Math.abs(r).toLocaleString("pl-PL");
    return znakiem ? (r > 0 ? "+" : r < 0 ? "−" : "") + s : (r < 0 ? "−" : "") + s;
  }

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
    w("Inwestycje", "inwestycje", "t-inw");
    w("Poduszka bezpieczeństwa", "poduszka", "t-pod");
    w("Koszty pojazdu", "pojazdy", "t-poj");
    r.kolejnoscPoj.forEach(function (n) {
      wiersze.push({ nazwa: n, wciecie: true, klasa: "t-pojazd", wart: r.miesiace.map(function (d) { var x = d.listaPojazdow.filter(function (k) { return k.nazwa === n; })[0]; return x ? x.suma : 0; }) });
    });
    wiersze.push({ nazwa: "Wynik", wart: r.miesiace.map(function (d) { return d.wynik; }), klasa: "t-wynik", znak: true, komorki: r.miesiace.map(function (d) { return d.prognoza ? "prognoza" : ""; }) });
    var tab = tabelaRoku(wiersze, function (m) { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    kont.appendChild(tab);
    var l1 = listaKart("Wydatki stałe wg kategorii", r.kolejnoscKat, r.kategorie, "kat-roku"); l1.className += " tylko-waski";
    var l2 = listaKart("Koszty pojazdu wg pojazdu", r.kolejnoscPoj, r.pojazdyLista, "poj-roku"); l2.className += " tylko-waski";
    kont.appendChild(l1); kont.appendChild(l2);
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
  window.F360.podsumowanie = { montuj: function (k) { kontener = k; przerysuj(); } };
})();
