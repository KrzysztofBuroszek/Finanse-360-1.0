(function () {
  "use strict";

  /* Panel po prawej stronie Startu (iPad) – wersja BETA. Tylko odczyt danych.
     Żeby zmienić zawartość: dopisz klocek w KLOCKI i ustaw kolejność w UKLAD. Reszta Startu się nie zmienia. */
  function el(tag, klasa, tekst) {
    var e = document.createElement(tag);
    if (klasa) { e.className = klasa; }
    if (tekst) { e.textContent = tekst; }
    return e;
  }
  function zl(n) {
    var r = Math.round(n * 100) / 100;
    var u = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: u, maximumFractionDigits: 2 }) + " zł";
  }
  function karta(id, tytul) {
    var k = el("section", "karta klocek");
    k.id = "klocek-" + id;
    k.appendChild(el("h2", "", tytul));
    return k;
  }

  var KLOCKI = {
    postep: function (y, m) {
      var s = window.F360.wydatkiStale.podsumowanie(y, m);
      var razem = s.zaplacone + s.doZaplaty;
      var proc = razem > 0 ? Math.round(s.zaplacone / razem * 100) : 0;
      var k = karta("postep", "Płatności stałe w miesiącu");
      k.className += " caly";
      var pasek = el("div", "postep");
      pasek.setAttribute("role", "progressbar");
      pasek.setAttribute("aria-valuenow", String(proc));
      var wyp = el("i"); wyp.style.width = proc + "%";
      pasek.appendChild(wyp);
      k.appendChild(pasek);
      k.appendChild(el("p", "postep-opis", "Zapłacone " + zl(s.zaplacone) + " z " + zl(razem) + " (" + proc + "%)"));
      return k;
    },
    podzial: function (y, m) {
      var d = window.F360.podsumowanie.dane(y, m);
      var k = karta("podzial", "Na co idą pieniądze" + (d.prognoza ? " (prognoza)" : ""));
      k.appendChild(window.F360.wykresy.pierscien([
        { nazwa: "Wydatki stałe", v: d.stale, opis: d.kategorie.filter(function (x) { return x.suma > 0; }).map(function (x) { return [x.nazwa, x.suma]; }) },
        { nazwa: "Zaplanowane", v: d.zaplanowane },
        { nazwa: "Pojazdy", v: d.pojazdy, opis: d.listaPojazdow.filter(function (x) { return x.suma > 0; }).map(function (x) { return [x.nazwa, x.suma]; }) },
        { nazwa: "Oszczędności", v: d.inwestycje + d.poduszka, opis: [["Inwestycje", d.inwestycje], ["Poduszka", d.poduszka]] },
        { nazwa: "Dopłata dla dzieci", v: d.dzieci },
        { nazwa: "Niezaplanowane", v: Math.max(0, d.niezaplanowane) },
        { nazwa: "Zostaje", v: d.wynik, kolor: "#3fa56b" }
      ], { id: "kolo-podzial" }));
      if (d.wynik < -0.004) { k.appendChild(el("p", "notka przekroczono", "Brakuje " + zl(-d.wynik) + " – wydatki są większe niż dochody.")); }
      return k;
    },
    stale: function (y, m) {
      var s = window.F360.wydatkiStale.podsumowanie(y, m);
      var k = karta("stale", "Wydatki stałe wg kategorii");
      k.appendChild(window.F360.wykresy.pierscien(s.kategorie.map(function (x) { return { nazwa: x.nazwa, v: x.suma }; }), { id: "kolo-stale" }));
      return k;
    }
  };
  var UKLAD = ["postep", "podzial", "stale"];

  window.F360 = window.F360 || {};
  window.F360.panel = function (cel, y, m) {
    UKLAD.forEach(function (n) { cel.appendChild(KLOCKI[n](y, m)); });
  };
})();
