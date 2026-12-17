(function () {
  "use strict";

  /* Numer wersji: 0.<etap>.<kolejna paczka>. Zwiększany z każdą paczką z kodem. */
  var WERSJA = "0.7.8";
  var DATA_WERSJI = "17.12.2026";

  var KLUCZ_OKNA = "f360_okno";
  var OKNA = [
    { id: "dochody", nazwa: "Dochody" },
    { id: "wydatki-stale", nazwa: "Wydatki stałe" },
    { id: "zaplanowane", nazwa: "Zaplanowane" },
    { id: "pojazdy", nazwa: "Pojazdy" },
    { id: "inwestycje", nazwa: "Inwestycje" },
    { id: "poduszka", nazwa: "Poduszka" },
    { id: "podsumowanie", nazwa: "Podsumowanie" }
  ];
  var aktywne = wczytajOkno();

  function wczytajOkno() {
    try {
      var o = window.localStorage.getItem(KLUCZ_OKNA);
      for (var i = 0; i < OKNA.length; i++) { if (OKNA[i].id === o) { return o; } }
    } catch (e) { /* brak dostępu do pamięci przeglądarki */ }
    return OKNA[0].id;
  }

  function zapiszOkno() {
    try { window.localStorage.setItem(KLUCZ_OKNA, aktywne); } catch (e) { /* tryb prywatny */ }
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

  function rysuj() {
    var app = document.getElementById("app");
    app.innerHTML = "";
    var pasek = el("div", { class: "okna" });
    OKNA.forEach(function (o) {
      pasek.appendChild(el("button", {
        class: o.id === aktywne ? "aktywne" : "",
        text: o.nazwa,
        onclick: function () { aktywne = o.id; zapiszOkno(); rysuj(); }
      }));
    });
    app.appendChild(pasek);
    /* Pasek jest jednowierszowy; gdy nie mieści się (wąski telefon), przewija się, a aktywne okno jest widoczne. */
    var akt = pasek.querySelector("button.aktywne");
    if (akt) { pasek.scrollLeft = Math.max(0, akt.offsetLeft - (pasek.clientWidth - akt.offsetWidth) / 2); }
    var tresc = el("div");
    app.appendChild(tresc);
    var modul = window.F360[{ "dochody": "dochody", "wydatki-stale": "wydatkiStale", "zaplanowane": "zaplanowane", "pojazdy": "pojazdy", "inwestycje": "inwestycje", "poduszka": "poduszka", "podsumowanie": "podsumowanie" }[aktywne]];
    modul.montuj(tresc);
    app.appendChild(el("div", { class: "wersja", id: "wersja", text: "Finanse 360 · wersja " + WERSJA + " · " + DATA_WERSJI }));
  }

  window.F360 = window.F360 || {};
  /* Pozwala jednemu oknu przełączyć aplikację na inne (np. z Dochodów do Wydatków stałych). */
  window.F360.przejdzDo = function (id) { aktywne = id; zapiszOkno(); rysuj(); };

  rysuj();
})();
