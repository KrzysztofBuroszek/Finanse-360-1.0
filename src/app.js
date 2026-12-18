(function () {
  "use strict";

  /* Numer wersji: 0.<etap>.<kolejna paczka>. Zwiększany z każdą paczką z kodem. */
  var WERSJA = "1.1";
  var DATA_WERSJI = "18.12.2026";

  /* Nawigacja (0.7.9): górny pasek Plan | Real | Pojazdy | Inwestycje | Podsumowanie; drugi poziom tam, gdzie są podokna.
     Dane (klucze f360_*_v1) nie są tu dotykane. Klucz f360_okno nadal zapisuje nazwę okna (zgodność ze starszymi wersjami). */
  var KLUCZ_OKNA = "f360_okno";
  var KLUCZ_NAW = "f360_nawigacja";
  var STALE_I_DOCHODY = [{ id: "dochody", nazwa: "Dochody" }, { id: "wydatki-stale", nazwa: "Wydatki stałe" }, { id: "zaplanowane", nazwa: "Zaplanowane" }];
  var NAW = [
    { id: "plan", nazwa: "Plan", pod: STALE_I_DOCHODY },
    { id: "real", nazwa: "Real", pod: STALE_I_DOCHODY },
    { id: "pojazdy", nazwa: "Pojazdy", pod: null },
    { id: "inwestycje", nazwa: "Inwestycje", pod: [{ id: "inwestycje", nazwa: "Inwestycje" }, { id: "poduszka", nazwa: "Poduszka" }] },
    { id: "podsumowanie", nazwa: "Podsumowanie", pod: null }
  ];
  var MODULY = { "dochody": "dochody", "wydatki-stale": "wydatkiStale", "zaplanowane": "zaplanowane", "pojazdy": "pojazdy", "inwestycje": "inwestycje", "poduszka": "poduszka", "podsumowanie": "podsumowanie" };
  var nav = wczytajNaw();

  function pozycja(id) {
    for (var i = 0; i < NAW.length; i++) { if (NAW[i].id === id) { return NAW[i]; } }
    return null;
  }

  function poprawnePod(top, pod) {
    var p = pozycja(top);
    if (!p || !p.pod) { return null; }
    for (var i = 0; i < p.pod.length; i++) { if (p.pod[i].id === pod) { return pod; } }
    return p.pod[0].id;
  }

  /* Stara nazwa okna (f360_okno) -> miejsce w nowej nawigacji. */
  function zStaregoOkna(id) {
    var n = { top: "real", pod: { plan: "dochody", real: "dochody", inwestycje: "inwestycje" } };
    if (id === "dochody" || id === "wydatki-stale" || id === "zaplanowane") { n.top = "real"; n.pod.real = id; n.pod.plan = id; }
    else if (id === "pojazdy" || id === "podsumowanie") { n.top = id; }
    else if (id === "inwestycje" || id === "poduszka") { n.top = "inwestycje"; n.pod.inwestycje = id; }
    return n;
  }

  function wczytajNaw() {
    var n = null;
    try {
      var t = window.localStorage.getItem(KLUCZ_NAW);
      if (t) { n = JSON.parse(t); }
      if (!n || !pozycja(n.top) || !n.pod) { n = null; }
      if (!n) { n = zStaregoOkna(window.localStorage.getItem(KLUCZ_OKNA)); }
    } catch (e) { n = zStaregoOkna(null); }
    ["plan", "real", "inwestycje"].forEach(function (t) { n.pod[t] = poprawnePod(t, n.pod[t]); });
    return n;
  }

  function lisc() { return pozycja(nav.top).pod ? nav.pod[nav.top] : nav.top; }

  function zapiszNaw() {
    try {
      window.localStorage.setItem(KLUCZ_NAW, JSON.stringify(nav));
      window.localStorage.setItem(KLUCZ_OKNA, lisc());
    } catch (e) { /* tryb prywatny */ }
  }

  function el(tag, atrybuty) {
    var e = document.createElement(tag);
    Object.keys(atrybuty || {}).forEach(function (k) {
      if (k === "class") { e.className = atrybuty[k]; }
      else if (k === "text") { e.textContent = atrybuty[k]; }
      else if (k.indexOf("on") === 0) { e.addEventListener(k.slice(2), atrybuty[k]); }
      else { e.setAttribute(k, atrybuty[k]); }
    });
    return e;
  }

  function wysrodkuj(pasek) {
    var akt = pasek.querySelector("button.aktywne");
    if (akt) { pasek.scrollLeft = Math.max(0, akt.offsetLeft - (pasek.clientWidth - akt.offsetWidth) / 2); }
  }

  function rysuj() {
    var app = document.getElementById("app");
    app.innerHTML = "";
    app.className = "t-" + nav.top;
    /* Oba paski są w jednym nagłówku przypiętym u góry ekranu (1.1). */
    var naglowek = el("div", { class: "naglowek", id: "naglowek" });
    app.appendChild(naglowek);
    var pasek = el("div", { class: "okna", id: "pasek-glowny" });
    NAW.forEach(function (o) {
      pasek.appendChild(el("button", {
        class: o.id === nav.top ? "aktywne" : "", "data-okno": o.id,
        text: o.nazwa,
        onclick: function () { nav.top = o.id; zapiszNaw(); rysuj(); }
      }));
    });
    naglowek.appendChild(pasek);
    /* Paski są jednowierszowe; gdy nie mieszczą się (wąski telefon), przewijają się, a aktywna pozycja jest widoczna. */
    wysrodkuj(pasek);
    var p = pozycja(nav.top);
    if (p.pod) {
      var pod = el("div", { class: "okna podokna", id: "pasek-pod" });
      p.pod.forEach(function (o) {
        pod.appendChild(el("button", {
          class: o.id === nav.pod[nav.top] ? "aktywne" : "", "data-pod": o.id, text: o.nazwa,
          onclick: function () { nav.pod[nav.top] = o.id; zapiszNaw(); rysuj(); }
        }));
      });
      naglowek.appendChild(pod);
      wysrodkuj(pod);
    }
    var tresc = el("div", { class: p.pod ? "tresc tresc-pod" : "tresc" });
    app.appendChild(tresc);
    var id = lisc();
    var opcje = null;
    if (nav.top === "plan") { opcje = { tryb: "plan", widoki: ["plan"] }; }
    else if (nav.top === "real") { opcje = { tryb: "real", widoki: ["miesiac", "rok"] }; }
    window.F360[MODULY[id]].montuj(tresc, id === "zaplanowane" && opcje ? { tryb: opcje.tryb } : opcje);
    app.appendChild(el("div", { class: "wersja", id: "wersja", text: "Finanse 360 · wersja " + WERSJA + " · " + DATA_WERSJI }));
  }

  window.F360 = window.F360 || {};
  /* Pozwala jednemu oknu przełączyć aplikację na inne (np. z Dochodów do Wydatków stałych). */
  window.F360.przejdzDo = function (id, tryb) {
    if (id === "dochody" || id === "wydatki-stale" || id === "zaplanowane") {
      nav.top = tryb === "plan" ? "plan" : "real"; nav.pod[nav.top] = id;
    } else {
      var n = zStaregoOkna(id); nav.top = n.top;
      if (nav.top === "inwestycje") { nav.pod.inwestycje = n.pod.inwestycje; }
    }
    zapiszNaw(); rysuj();
  };

  rysuj();
})();
