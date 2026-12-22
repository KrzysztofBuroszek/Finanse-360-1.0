(function () {
  "use strict";
  /* Wspólna tabela roku (iPad): pierwsza kolumna nazwy, 12 miesięcy, suma roku. */
  function el(tag, atr, dzieci) {
    var e = document.createElement(tag);
    if (atr) {
      Object.keys(atr).forEach(function (k) {
        if (k === "class") { e.className = atr[k]; }
        else if (k === "text") { e.textContent = atr[k]; }
        else if (k.indexOf("on") === 0) { e.addEventListener(k.slice(2), atr[k]); }
        else { e.setAttribute(k, atr[k]); }
      });
    }
    (dzieci || []).forEach(function (d) { if (d) { e.appendChild(d); } });
    return e;
  }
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
      tr.appendChild(el("td", { class: "rok-suma", text: w.bezSumy ? (w.koniec !== undefined ? tys(w.koniec, w.znak) : "") : tys(zaokragl2(suma), w.znak) }));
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


  window.F360 = window.F360 || {};
  window.F360.tabela = tabelaRoku;
})();
