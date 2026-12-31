(function () {
  "use strict";

  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var teraz = new Date();
  var ui = { tryb: "fakt", otwarte: {}, komorka: null, widok: "rok", rok: teraz.getFullYear(), miesiac: teraz.getMonth() };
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

  /* ---------- drzewo pozycji (1.9): jeden tryb naraz – faktyczne albo plan ---------- */

  function liczba(t) { t = String(t).replace(/\s/g, "").replace(",", "."); if (t === "") { return null; } var n = parseFloat(t); return isNaN(n) || n < 0 ? undefined : zaokragl(n); }

  function lisc(klucz, nazwa, v, ustaw, okno) { return { klucz: klucz, nazwa: nazwa, v: v || 0, puste: v === null || v === undefined, ustaw: ustaw || null, okno: okno || null }; }
  function galaz(klucz, nazwa, dzieci, klasa) {
    return { klucz: klucz, nazwa: nazwa, klasa: klasa, dzieci: dzieci, v: zaokragl(dzieci.reduce(function (a, d) { return a + d.v; }, 0)) };
  }

  function drzewo(y, m, tryb) {
    var F = window.F360, plan = tryb === "plan";
    var minelo = y * 12 + m <= teraz.getFullYear() * 12 + teraz.getMonth();
    var d = F.dochody.zrodlaMiesiaca(y, m);
    var doch = d.zrodla.map(function (z) {
      return lisc("d:" + z.id, z.nazwa, plan ? z.plan : z.fakt, function (v) { F.dochody.ustawKwote(y, m, z.id, tryb, v); });
    });
    if (!plan) { doch.push(lisc("d:jedn", "Dochody jednorazowe", d.jednorazowe, null, ["dochody"])); }
    var stale = F.wydatkiStale.pozycjeMiesiaca(y, m).map(function (k) {
      return galaz("k:" + k.id, k.nazwa, k.pozycje.map(function (p) {
        return lisc("s:" + p.id, p.nazwa, plan ? p.plan : p.fakt, function (v) { F.wydatkiStale.ustawKwote(y, m, p.id, tryb, v); });
      }), "t-kat");
    });
    var wp = F.zaplanowane.wplataMiesiaca(y, m);
    var zapl = lisc("zapl", "Wpłata na Zaplanowane", plan ? wp.plan : wp.fakt, function (v) { F.zaplanowane.ustawKwote(y, m, tryb, v); });
    var doplata = plan || minelo ? F.dzieci.przeplyw(y, m).doplata : 0;
    var inw = F.inwestycje.instrumentyMiesiaca(y, m).map(function (i) {
      return plan ? lisc("i:" + i.id, i.nazwa, i.plan, function (v) { F.inwestycje.ustawPlanKwote(y, m, i.id, v); })
        : lisc("i:" + i.id, i.nazwa, i.fakt, null, ["inwestycje", "oszczednosci"]);
    });
    var pod = plan ? lisc("pod", "Poduszka – wpłata", F.poduszka.plan(y, m), function (v) { F.poduszka.ustawPlanKwote(y, m, v); })
      : lisc("pod", "Poduszka – wpłaty", F.poduszka.wplacono(y, m), null, ["poduszka", "oszczednosci"]);
    var poj = F.pojazdy.pojazdyMiesiaca(y, m).map(function (p) {
      if (!plan) { return lisc("p:" + p.id, p.nazwa, p.fakt, null, ["pojazdy"]); }
      return galaz("p:" + p.id, p.nazwa, p.paliwa.map(function (r) {
        return lisc("pp:" + p.id + ":" + r.id, r.nazwa + " " + p.nazwa, r.plan, function (v) { F.pojazdy.ustawPlanPaliwa(y, m, p.id, r.id, v); });
      }), "t-pojazd");
    });
    var w = [
      galaz("dochody", "Dochody", doch, "t-dochod"),
      galaz("stale", "Wydatki stałe", stale, "t-stale"),
      galaz("zg", "Zaplanowane", [zapl], "t-zapl"),
      galaz("dzg", "Dopłata dla dzieci", [lisc("dz", "Dopłata (liczona sama)", doplata, null, ["dzieci"])], "t-zapl"),
      galaz("inw", "Inwestycje", inw, "t-inw"),
      galaz("podg", "Poduszka bezpieczeństwa", [pod], "t-pod"),
      galaz("poj", plan ? "Pojazdy (plan paliwa)" : "Koszty pojazdu", poj, "t-poj")
    ];
    if (!plan) {
      var nz = F.konta.niezaplanowane(y, m);
      var n = galaz("nz", "Wydatki niezaplanowane", [lisc("nzl", "Z konta Wspólne", nz, null, ["konta"])], "t-niezapl");
      w.push(n);
    }
    var wynik = zaokragl(w.reduce(function (a, g, i) { return a + (i === 0 ? g.v : -g.v); }, 0));
    return { grupy: w, wynik: wynik };
  }

  /* Łączy drzewa z 12 miesięcy w wiersze tabeli (kolejność jak przy pierwszym wystąpieniu). */
  function polacz(listy) {
    var kolej = [], mapa = {};
    listy.forEach(function (lista, m) {
      lista.forEach(function (w) {
        if (!mapa[w.klucz]) { mapa[w.klucz] = { klucz: w.klucz, nazwa: w.nazwa, klasa: w.klasa, mies: [], galaz: !!w.dzieci }; kolej.push(mapa[w.klucz]); }
        mapa[w.klucz].mies[m] = w;
      });
    });
    kolej.forEach(function (x) {
      if (x.galaz) { x.dzieci = polacz(x.mies.length ? Array.apply(null, Array(12)).map(function (_, m) { return x.mies[m] ? x.mies[m].dzieci : []; }) : []); }
    });
    return kolej;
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
    var y0 = window.scrollY;
    var op = kontener.querySelector(".tabela-roku-opak"); var x0 = op ? op.scrollLeft : 0;
    zapamietajCzas();
    kontener.innerHTML = "";
    kontener.appendChild(el("h1", { text: "Podsumowanie" }));
    function przycisk(pole, klucz, tekst) {
      return el("button", { class: ui[pole] === klucz ? "aktywna" : "", "data-wybor": klucz, text: tekst, onclick: function () { ui[pole] = klucz; ui.komorka = null; przerysuj(); } });
    }
    kontener.appendChild(el("div", { class: "zakladki" }, [przycisk("widok", "rok", "Rok"), przycisk("widok", "miesiac", "Miesiąc")]));
    kontener.appendChild(el("div", { class: "zakladki pods-tryb" }, [przycisk("tryb", "fakt", "Faktyczne"), przycisk("tryb", "plan", "Plan")]));
    kontener.appendChild(ui.widok === "rok" ? widokRoku() : widokMiesiaca());
    op = kontener.querySelector(".tabela-roku-opak"); if (op) { op.scrollLeft = x0; }
    window.scrollTo(window.scrollX, y0);
  }

  function nawigacja(tytul, wstecz, dalej) {
    return el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni", text: "‹", onclick: wstecz }),
      el("div", { class: "tytul", text: tytul }),
      el("button", { "aria-label": "Następny", text: "›", onclick: dalej })
    ]);
  }

  function przejdz(okno, m) {
    ui.miesiac = m; zapamietajCzas();
    window.F360.przejdzDo(okno[0], okno[1]);
  }

  function pole(w, etykieta, poZapisie) {
    var i = el("input", { type: "text", inputmode: "decimal", class: "kwota", placeholder: "0", "aria-label": etykieta });
    if (!w.puste) { i.value = String(w.v).replace(".", ","); }
    i.addEventListener("change", function () {
      var v = liczba(i.value);
      if (v === undefined) { i.value = w.puste ? "" : String(w.v).replace(".", ","); return; }
      w.ustaw(v); poZapisie();
    });
    return i;
  }

  function kartaWyniku(grupy, wynik, etykieta) {
    var wiersze = grupy.filter(function (g) { return g.v || g.klucz === "dochody" || g.klucz === "stale"; }).map(function (g) {
      return el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: g.nazwa }), el("strong", { text: zl(g.v) })]);
    });
    var w = el("div", { class: "wynik" + (wynik < 0 ? " minus" : "") }, [
      el("span", null, [document.createTextNode(etykieta + (ui.tryb === "plan" ? " (plan)" : " (faktycznie)")),
        window.F360.info(etykieta, "„Faktyczne” liczy tylko to, co wpisane, zapłacone lub kupione. „Plan” liczy tylko plan. Poprawiasz pozycje po rozwinięciu wiersza. Kwoty będące sumą wielu wpisów poprawiasz w ich oknie.")]),
      el("strong", { class: "p-wynik", text: znak(wynik) })
    ]);
    return el("div", { class: "karta" }, wiersze.concat([w]));
  }

  function przelacz(klucz) { ui.otwarte[klucz] = !ui.otwarte[klucz]; ui.komorka = null; przerysuj(); }
  function naglowekGalezi(x) {
    return el("button", { class: "galaz", "data-klucz": x.klucz, "aria-expanded": ui.otwarte[x.klucz] ? "true" : "false", text: (ui.otwarte[x.klucz] ? "▾ " : "▸ ") + x.nazwa, onclick: function () { przelacz(x.klucz); } });
  }

  function widokRoku() {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; ui.komorka = null; przerysuj(); }, function () { ui.rok++; ui.komorka = null; przerysuj(); }));
    var lata = [];
    for (var m = 0; m < 12; m++) { lata.push(drzewo(y, m, ui.tryb)); }
    var wiersze = polacz(lata.map(function (d) { return d.grupy; }));
    var sumy = wiersze.map(function (x) { return { klucz: x.klucz, nazwa: x.nazwa, v: zaokragl(x.mies.reduce(function (a, w) { return a + (w ? w.v : 0); }, 0)) }; });
    var wynikRoku = zaokragl(lata.reduce(function (a, d) { return a + d.wynik; }, 0));
    kont.appendChild(kartaWyniku(sumy, wynikRoku, "Wynik roku"));

    var siatka = el("div", { class: "kafelki tylko-waski" });
    lata.forEach(function (d, m) {
      siatka.appendChild(el("button", { class: "kafelek" + (d.wynik < 0 ? " z-niedoborem" : ""), "data-miesiac": String(m), onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); } }, [
        el("span", { class: "mies", text: MIESIACE[m] }), el("span", { class: "kw", text: znak(d.wynik) })
      ]));
    });
    kont.appendChild(siatka);
    [["stale", "Wydatki stałe wg kategorii", "kat-roku"], ["poj", ui.tryb === "plan" ? "Plan paliwa wg pojazdu" : "Koszty pojazdu wg pojazdu", "poj-roku"]].forEach(function (o) {
      var g = wiersze.filter(function (x) { return x.klucz === o[0]; })[0];
      var k = el("div", { class: "karta tylko-waski" }, [el("h2", { text: o[1] })]);
      if (!g.dzieci.length) { k.appendChild(el("div", { class: "puste", text: "Brak danych." })); }
      g.dzieci.forEach(function (d) {
        var suma = zaokragl(d.mies.reduce(function (a, w) { return a + (w ? w.v : 0); }, 0));
        k.appendChild(el("div", { class: "wiersz " + o[2], "data-nazwa": d.nazwa }, [el("div", { class: "nazwa", text: d.nazwa }), el("strong", { text: zl(suma) })]));
      });
      kont.appendChild(k);
    });

    var tab = el("table", { class: "tabela-roku pods-tabela" });
    var h = el("tr", null, [el("th", { class: "nz", text: "" })]);
    MIESIACE.forEach(function (n, m) {
      h.appendChild(el("th", null, [el("button", { class: "mies-gl", "data-miesiac": String(m), text: n.slice(0, 3), onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); } })]));
    });
    h.appendChild(el("th", { text: "Rok" }));
    tab.appendChild(el("thead", null, [h]));
    var b = el("tbody");
    function kw(v) { return v === 0 ? "–" : (v < 0 ? "−" : "") + Math.abs(Math.round(v)).toLocaleString("pl-PL"); }
    function dodaj(x, poziom) {
      var tr = el("tr", { class: (x.klasa || "") + (poziom ? " wciete poziom" + poziom : ""), "data-wiersz": x.klucz });
      tr.appendChild(el("td", { class: "nz" }, [x.galaz ? naglowekGalezi(x) : el("span", { text: x.nazwa })]));
      var suma = 0;
      for (var m = 0; m < 12; m++) {
        (function (m) {
          var w = x.mies[m];
          var v = w ? w.v : 0;
          suma += v;
          var td = el("td", { class: v === 0 ? "zero" : "", "data-m": String(m) });
          var id = x.klucz + "|" + m;
          if (w && w.ustaw && ui.komorka === id) {
            var i = pole(w, x.nazwa + " " + MIESIACE[m], function () { ui.komorka = null; przerysuj(); });
            i.addEventListener("keydown", function (e) { if (e.key === "Enter") { i.blur(); } if (e.key === "Escape") { ui.komorka = null; przerysuj(); } });
            td.appendChild(i);
          } else if (w && w.ustaw) {
            td.appendChild(el("button", { class: "komorka", "aria-label": "Edytuj " + x.nazwa + " " + MIESIACE[m], text: kw(v), onclick: function () {
              ui.komorka = id; przerysuj();
              var p = kontener.querySelector(".tabela-roku input"); if (p) { p.focus(); p.select(); }
            } }));
          } else if (w && w.okno) {
            td.appendChild(el("button", { class: "komorka odsylacz", "aria-label": "Otwórz " + x.nazwa + " " + MIESIACE[m], text: kw(v), onclick: function () { przejdz(w.okno, m); } }));
          } else { td.textContent = kw(v); }
          tr.appendChild(td);
        })(m);
      }
      tr.appendChild(el("td", { class: "rok-suma", text: kw(zaokragl(suma)) }));
      b.appendChild(tr);
      if (x.galaz && ui.otwarte[x.klucz]) { x.dzieci.forEach(function (d) { dodaj(d, poziom + 1); }); }
    }
    wiersze.forEach(function (x) { dodaj(x, 0); });
    var wr = el("tr", { class: "t-wynik" }, [el("td", { class: "nz", text: "Wynik" })]);
    lata.forEach(function (d) { wr.appendChild(el("td", { class: d.wynik < 0 ? "minus" : "", text: kw(d.wynik) })); });
    wr.appendChild(el("td", { class: "rok-suma", text: kw(wynikRoku) }));
    b.appendChild(wr);
    tab.appendChild(b);
    kont.appendChild(el("div", { class: "tabela-roku-opak tylko-szeroki" }, [tab]));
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
    var d = drzewo(y, m, ui.tryb);
    kont.appendChild(kartaWyniku(d.grupy, d.wynik, "Wynik miesiąca"));
    var karta = el("div", { class: "karta", id: "pods-pozycje" }, [el("h2", { text: "Pozycje" })]);
    function dodaj(x, poziom) {
      if (x.dzieci) {
        karta.appendChild(el("div", { class: "wiersz poziom" + poziom, "data-wiersz": x.klucz }, [el("div", { class: "nazwa" }, [naglowekGalezi(x)]), el("strong", { text: zl(x.v) })]));
        if (ui.otwarte[x.klucz]) {
          if (!x.dzieci.length) { karta.appendChild(el("div", { class: "puste", text: "Brak pozycji." })); }
          x.dzieci.forEach(function (c) { dodaj(c, poziom + 1); });
        }
        return;
      }
      var prawa = x.ustaw ? pole(x, x.nazwa, przerysuj)
        : el("div", { class: "pods-odczyt" }, [el("strong", { text: zl(x.v) }), x.okno ? el("button", { class: "przycisk cichy", text: "Otwórz", "aria-label": "Otwórz " + x.nazwa, onclick: function () { przejdz(x.okno, m); } }) : null]);
      karta.appendChild(el("div", { class: "wiersz poziom" + poziom, "data-wiersz": x.klucz }, [el("div", { class: "nazwa", text: x.nazwa }), prawa]));
    }
    d.grupy.forEach(function (g) { dodaj(g, 0); });
    kont.appendChild(karta);
    return kont;
  }

  window.F360 = window.F360 || {};
  window.F360.podsumowanie = { montuj: function (k) { kontener = k; wczytajCzas(); przerysuj(); }, dane: dane };
})();
