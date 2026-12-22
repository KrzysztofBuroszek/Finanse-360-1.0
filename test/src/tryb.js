(function () {
  "use strict";

  /* TRYB TESTOWY (przebudowa): ten plik MUSI ładować się jako pierwszy.
     Wszystkie klucze f360_* są zapisywane z przedrostkiem test_, więc ta wersja nie widzi i nie zmienia prawdziwych danych.
     Chmura jest wyłączona (chmura.js). Przed wydaniem na produkcję ten plik jest usuwany. */
  var PRZEDROSTEK = "test_";
  window.F360 = window.F360 || {};
  try {
    var proto = window.Storage.prototype;
    var pamiec = window.localStorage;
    ["getItem", "setItem", "removeItem"].forEach(function (nazwa) {
      var oryginal = proto[nazwa];
      proto[nazwa] = function (klucz) {
        var a = Array.prototype.slice.call(arguments);
        if (this === pamiec && String(klucz).indexOf("f360_") === 0) { a[0] = PRZEDROSTEK + klucz; }
        return oryginal.apply(this, a);
      };
      if (proto[nazwa] === oryginal) { throw new Error("nie udało się odciąć danych"); }
    });
    window.F360.tryb = "test";
  } catch (e) { /* bez trybu testowego aplikacja się nie uruchomi (app.js) */ }
})();
