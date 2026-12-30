(function () {
  "use strict";

  /* Analizy (tylko iPad). Wyłącznie odczyt danych. Nowy klocek: dopisz go w KLOCKI i w UKLAD. */
  var MIES = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
  var rok = new Date().getFullYear();
  var kontener = null;

  function el(tag, klasa, tekst) {
    var e = document.createElement(tag);
    if (klasa) { e.className = klasa; }
    if (tekst !== undefined) { e.textContent = tekst; }
    return e;
  }
  function zl(n) {
    var r = Math.round(n * 100) / 100;
    var u = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: u, maximumFractionDigits: 2 }) + " zł";
  }
  function karta(id, tytul, caly) {
    var k = el("section", "karta klocek" + (caly ? " caly" : ""));
    k.id = "analiza-" + id;
    k.appendChild(el("h2", "", tytul));
    return k;
  }
  function tabela(naglowki, wiersze) {
    var t = el("table", "tabela-analiz");
    var g = el("tr");
    naglowki.forEach(function (n) { g.appendChild(el("th", "", n)); });
    t.appendChild(g);
    wiersze.forEach(function (w) {
      var tr = el("tr");
      w.forEach(function (c) { tr.appendChild(el("td", c.klasa || "", c.t !== undefined ? c.t : c)); });
      t.appendChild(tr);
    });
    return t;
  }

  var KLOCKI = {
    pigulka: function () {
      var k = karta("pigulka", "Rok w pigułce " + rok, true);
      var dane = [];
      for (var m = 0; m < 12; m++) {
        var d = window.F360.podsumowanie.dane(rok, m);
        dane.push({ d: d.dochod, w: d.stale + d.zaplanowane + d.inwestycje + d.poduszka + d.pojazdy + d.dzieci + d.niezaplanowane, z: d.wynik, p: d.prognoza });
      }
      var max = Math.max(1, Math.max.apply(null, dane.map(function (x) { return Math.max(x.d, x.w); })));
      var w = el("div", "slupki");
      var opis = el("p", "postep-opis", "Dotknij miesiąc, aby zobaczyć kwoty.");
      dane.forEach(function (x, i) {
        var b = el("button", "slupek" + (x.p ? " prognoza" : ""));
        b.type = "button";
        b.setAttribute("aria-label", MIES[i] + ": dochody " + zl(x.d) + ", wydatki " + zl(x.w));
        var pole = el("span", "slupek-pole");
        var a = el("i", "s-doch"); a.style.height = (x.d / max * 100) + "%";
        var c = el("i", "s-wyd"); c.style.height = (x.w / max * 100) + "%";
        pole.appendChild(a); pole.appendChild(c);
        b.appendChild(pole);
        b.appendChild(el("span", "", MIES[i]));
        b.appendChild(el("strong", x.z < -0.004 ? "przekroczono" : "", Math.round(x.z).toLocaleString("pl-PL")));
        b.addEventListener("click", function () { opis.textContent = MIES[i] + " " + rok + ": dochody " + zl(x.d) + " · wydatki " + zl(x.w) + " · zostaje " + zl(x.z) + (x.p ? " (prognoza)" : ""); });
        w.appendChild(b);
      });
      k.appendChild(w);
      k.appendChild(el("p", "notka", "Lewy słupek: dochody. Prawy: wydatki i oszczędności. Liczba pod miesiącem: ile zostaje. Blade słupki: prognoza."));
      k.appendChild(opis);
      return k;
    },
    porownanie: function () {
      var k = karta("porownanie", "Plan a wykonanie " + rok);
      var lista = window.F360.wydatkiStale.porownanie(rok);
      var z = window.F360.zaplanowane.porownanie(rok);
      z.nazwa = "Zaplanowane";
      lista.push(z);
      k.appendChild(tabela(["Kategoria", "Plan roku", "Plan opłaconych", "Wyszło", "Różnica"], lista.map(function (x) {
        var r = x.wyszlo - x.planOplaconych;
        return [x.nazwa, zl(x.planRok), zl(x.planOplaconych), zl(x.wyszlo), { t: (r > 0.004 ? "+" : r < -0.004 ? "−" : "") + zl(Math.abs(r)), klasa: r > 0.004 ? "przekroczono" : "" }];
      })));
      k.appendChild(el("p", "notka", "Różnica dotyczy tylko pozycji już opłaconych lub wykonanych."));
      return k;
    },
    niezaplanowane: function () {
      var k = karta("niezaplanowane", "Wydatki niezaplanowane " + rok);
      var w = [], suma = 0;
      for (var m = 0; m < 12; m++) {
        var v = window.F360.konta.niezaplanowane(rok, m);
        if (v) { suma += v; w.push([MIES[m], (v < 0 ? "wpływ " : "") + zl(Math.abs(v))]); }
      }
      if (w.length) { w.push(["Razem", (suma < 0 ? "wpływ " : "") + zl(Math.abs(suma))]); k.appendChild(tabela(["Miesiąc", "Kwota"], w)); }
      else { k.appendChild(el("p", "puste", "Brak danych. Wpisuj stany konta Wspólne w oknie Bank/konta (od 2027).")); }
      return k;
    },
    nadchodzace: function () {
      var k = karta("nadchodzace", "Najbliższe 3 miesiące");
      var t = new Date();
      for (var i = 0; i < 3; i++) {
        var d = new Date(t.getFullYear(), t.getMonth() + i, 1);
        var n = window.F360.zaplanowane.nadchodzace(d.getFullYear(), d.getMonth());
        var suma = n.lista.reduce(function (s, x) { return s + x.kwota; }, 0);
        k.appendChild(el("h3", "", MIES[d.getMonth()] + " " + d.getFullYear() + " · " + zl(suma)));
        k.appendChild(n.lista.length ? tabela(["Wydatek", "Kwota"], n.lista.map(function (x) { return [x.nazwa, zl(x.kwota)]; })) : el("p", "puste", "Brak wydatków."));
        if (n.saldo !== null) { k.appendChild(el("p", "postep-opis " + (n.saldo < -0.004 ? "przekroczono" : ""), n.saldo < -0.004 ? "Funduszu zabraknie: " + zl(-n.saldo) : "Fundusz wystarczy, zostanie " + zl(n.saldo))); }
      }
      return k;
    }
  };
  var UKLAD = ["pigulka", "porownanie", "niezaplanowane", "nadchodzace"];

  function rysuj() {
    kontener.innerHTML = "";
    var n = el("div", "nawig");
    [["‹", -1, "Poprzedni rok"], null, ["›", 1, "Następny rok"]].forEach(function (x) {
      if (!x) { n.appendChild(el("div", "tytul", "Rok " + rok)); return; }
      var b = el("button", "", x[0]);
      b.setAttribute("aria-label", x[2]);
      b.addEventListener("click", function () { rok += x[1]; rysuj(); });
      n.appendChild(b);
    });
    kontener.appendChild(n);
    var s = el("div", "analizy");
    UKLAD.forEach(function (id) { s.appendChild(KLOCKI[id]()); });
    kontener.appendChild(s);
  }

  window.F360 = window.F360 || {};
  window.F360.analizy = { montuj: function (k) { kontener = k; rysuj(); } };
})();
