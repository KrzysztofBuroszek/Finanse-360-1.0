(function () {
  "use strict";

  /* Wspólne wykresy. Tylko rysują podane liczby, niczego nie zapisują.
     Koło: F360.wykresy.pierscien([{ nazwa, v, kolor?, opis?: [[nazwa, kwota]] }], { id }) */
  var KOLORY = ["#c9a227", "#5b7fa6", "#6f9a82", "#b4655f", "#8d6fa8", "#d08a4a", "#4a9aa8", "#9aa4b2"];
  var NS = "http://www.w3.org/2000/svg";

  function zl(n) {
    var r = Math.round(n * 100) / 100;
    var u = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: u, maximumFractionDigits: 2 }) + " zł";
  }
  function el(tag, klasa, tekst) {
    var e = document.createElement(tag);
    if (klasa) { e.className = klasa; }
    if (tekst) { e.textContent = tekst; }
    return e;
  }
  function svg(tag, atr) {
    var e = document.createElementNS(NS, tag);
    Object.keys(atr).forEach(function (k) { e.setAttribute(k, atr[k]); });
    return e;
  }

  function pierscien(czesci, opcje) {
    var dane = czesci.filter(function (c) { return c.v > 0.004; });
    var razem = dane.reduce(function (s, c) { return s + c.v; }, 0);
    if (razem <= 0) { return el("div", "puste", "Brak danych do wykresu."); }
    var box = el("div", "pierscien");
    if (opcje && opcje.id) { box.id = opcje.id; }
    var pole = el("div", "kolo-pole");
    var rys = svg("svg", { viewBox: "0 0 42 42", "class": "kolo", role: "img", "aria-label": "Wykres kołowy, razem " + zl(razem) });
    var srodek = el("div", "kolo-srodek");
    var szczegoly = el("div", "kolo-szczegoly");
    var legenda = el("div", "legenda");
    var luki = [], wiersze = [], wybrany = -1;
    var od = 25;
    function wybierz(i) {
      wybrany = wybrany === i ? -1 : i;
      var c = dane[wybrany];
      luki.forEach(function (k, n) { k.setAttribute("stroke-width", n === wybrany ? 8.5 : 6.5); k.style.opacity = wybrany < 0 || n === wybrany ? "1" : ".35"; });
      wiersze.forEach(function (w, n) { w.setAttribute("aria-pressed", String(n === wybrany)); });
      srodek.innerHTML = "";
      srodek.appendChild(el("span", "", c ? c.nazwa : "Razem"));
      srodek.appendChild(el("strong", "", zl(c ? c.v : razem)));
      if (c) { srodek.appendChild(el("span", "", Math.round(c.v / razem * 100) + "%")); }
      szczegoly.innerHTML = "";
      ((c && c.opis) || []).forEach(function (o) {
        var w = el("div", "wiersz");
        w.appendChild(el("div", "nazwa", o[0]));
        w.appendChild(el("strong", "", zl(o[1])));
        szczegoly.appendChild(w);
      });
    }
    dane.forEach(function (c, i) {
      var kolor = c.kolor || KOLORY[i % KOLORY.length];
      var proc = c.v / razem * 100;
      var k = svg("circle", { cx: 21, cy: 21, r: 15.9155, fill: "none", stroke: kolor, "stroke-width": 6.5, "stroke-dasharray": proc + " " + (100 - proc), "stroke-dashoffset": od });
      od -= proc;
      k.addEventListener("click", function () { wybierz(i); });
      rys.appendChild(k);
      luki.push(k);
      var w = el("button", "wiersz leg");
      w.type = "button";
      var kropka = el("i"); kropka.style.background = kolor;
      w.appendChild(kropka);
      w.appendChild(el("span", "nazwa", c.nazwa));
      w.appendChild(el("strong", "", zl(c.v) + " · " + Math.round(proc) + "%"));
      w.addEventListener("click", function () { wybierz(i); });
      legenda.appendChild(w);
      wiersze.push(w);
    });
    pole.appendChild(rys);
    pole.appendChild(srodek);
    box.appendChild(pole);
    box.appendChild(legenda);
    box.appendChild(szczegoly);
    wybierz(-1);
    return box;
  }

  window.F360 = window.F360 || {};
  window.F360.wykresy = { pierscien: pierscien };
})();
