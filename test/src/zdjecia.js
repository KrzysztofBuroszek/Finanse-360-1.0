(function () {
  "use strict";

  /* Zdjęcia (1.10): trzymane w IndexedDB, poza pamięcią z danymi (localStorage jest za małe).
     Wszystkie są też w pamięci programu, żeby lista i kopia do pliku działały od razu.
     Zdjęcie się nie zmienia: nowe zdjęcie dostaje nowy identyfikator. */
  var BAZA = (window.F360.tryb === "test" ? "test_" : "") + "f360_zdjecia";
  var SKLEP = "z";
  var pamiec = {};
  var db = null;
  var licznik = 0;
  var blad = false;

  var gotowe = new Promise(function (ok) {
    var r;
    try { r = window.indexedDB.open(BAZA, 1); } catch (e) { blad = true; ok(); return; }
    r.onupgradeneeded = function () { r.result.createObjectStore(SKLEP); };
    r.onerror = function () { blad = true; ok(); };
    r.onsuccess = function () {
      db = r.result;
      var t = db.transaction(SKLEP, "readonly");
      var k = t.objectStore(SKLEP).openCursor();
      k.onsuccess = function () { var c = k.result; if (c) { pamiec[c.key] = c.value; c.continue(); } };
      t.oncomplete = function () { ok(); };
      t.onabort = function () { blad = true; ok(); };
    };
  });

  function operacja(f) {
    return gotowe.then(function () {
      return new Promise(function (ok, nie) {
        if (!db) { nie(new Error("brak miejsca na zdjęcia")); return; }
        var t = db.transaction(SKLEP, "readwrite");
        f(t.objectStore(SKLEP));
        t.oncomplete = function () { ok(); };
        t.onerror = t.onabort = function () { nie(t.error || new Error("nie zapisano zdjęcia")); };
      });
    });
  }

  function noweId() { licznik++; return "f" + Date.now().toString(36) + licznik.toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function zapisz(id, dane) { return operacja(function (s) { s.put(dane, id); }).then(function () { pamiec[id] = dane; return id; }); }
  function usun(id) { delete pamiec[id]; return operacja(function (s) { s.delete(id); }).catch(function () { /* nic */ }); }

  /* Zmniejszenie zdjęcia z aparatu: dłuższy bok „bok” pikseli, JPEG. */
  function zmniejsz(plik, bok, jakosc) {
    return new Promise(function (ok, nie) {
      var url = URL.createObjectURL(plik);
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, bok / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * s));
        c.height = Math.max(1, Math.round(img.naturalHeight * s));
        var x = c.getContext("2d");
        x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL("image/jpeg", jakosc));
      };
      img.onerror = function () { URL.revokeObjectURL(url); nie(new Error("to nie jest zdjęcie")); };
      img.src = url;
    });
  }

  window.F360.zdjecia = {
    gotowe: gotowe, noweId: noweId, zapisz: zapisz, usun: usun, zmniejsz: zmniejsz,
    daj: function (id) { return (id && pamiec[id]) || null; },
    dziala: function () { return !blad; }
  };
})();
