(function () {
  "use strict";
  var tabelaRoku = window.F360.tabela;

  var KLUCZ = "f360_poduszka_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var teraz = new Date();
  var ui = { widok: "miesiac", rok: teraz.getFullYear(), miesiac: teraz.getMonth(), formularz: null };
  var stan = wczytaj();
  var kontener = null;
  var tylkoMiesiac = false; /* w oknie Miesiąc: tylko ruchy miesiąca */
  var licznik = 0;

  function wczytaj() {
    try {
      var t = window.localStorage.getItem(KLUCZ);
      if (t) { var o = JSON.parse(t); if (o && o.ruchy && o.nadp) { return o; } }
    } catch (e) { /* brak dostępu do pamięci przeglądarki */ }
    return { cel: 0, saldo0: 0, dom: 0, nadp: {}, ruchy: [] };
  }
  function zapisz() { try { window.localStorage.setItem(KLUCZ, JSON.stringify(stan)); } catch (e) { /* tryb prywatny */ } }
  function noweId() { licznik++; return "r" + Date.now().toString(36) + licznik.toString(36); }
  function zaokragl(n) { return Math.round(n * 100) / 100; }
  function rok(r) { return parseInt(r.data.slice(0, 4), 10); }
  function mies(r) { return parseInt(r.data.slice(5, 7), 10) - 1; }

  function ruchyMies(y, m) {
    return stan.ruchy.filter(function (r) { return rok(r) === y && mies(r) === m; }).sort(function (a, b) { return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0); });
  }
  function wplatyMies(y, m) {
    var s = 0;
    ruchyMies(y, m).forEach(function (r) { if (r.typ === "wplata") { s += r.kwota; } });
    return zaokragl(s);
  }
  function wyplatyMies(y, m) {
    var s = 0;
    ruchyMies(y, m).forEach(function (r) { if (r.typ === "wyplata") { s += r.kwota; } });
    return zaokragl(s);
  }
  function planMies(y, m) {
    var t = stan.nadp[y];
    if (t && t[m] !== null && t[m] !== undefined) { return t[m]; }
    return stan.dom || 0;
  }
  function ustawPlan(y, m, v) {
    if (!stan.nadp[y]) { stan.nadp[y] = []; for (var i = 0; i < 12; i++) { stan.nadp[y].push(null); } }
    stan.nadp[y][m] = v;
  }
  function uzbierano() {
    var s = stan.saldo0 || 0;
    stan.ruchy.forEach(function (r) { s += r.typ === "wplata" ? r.kwota : -r.kwota; });
    return zaokragl(s);
  }

  function liczba(t) {
    var x = String(t).replace(/\s/g, "").replace(",", ".");
    if (x === "") { return null; }
    var n = parseFloat(x);
    return isNaN(n) ? null : n;
  }
  function zl(n) {
    var r = zaokragl(n);
    var u = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: u, maximumFractionDigits: 2 }) + " zł";
  }
  function dzisiaj() {
    var d = new Date();
    function dw(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + dw(d.getMonth() + 1) + "-" + dw(d.getDate());
  }
  function dataPl(i) { return i.slice(8, 10) + "." + i.slice(5, 7) + "." + i.slice(0, 4); }

  function el(tag, a, d) {
    var e = document.createElement(tag);
    if (a) {
      Object.keys(a).forEach(function (k) {
        if (k === "class") { e.className = a[k]; }
        else if (k === "text") { e.textContent = a[k]; }
        else if (k.indexOf("on") === 0) { e.addEventListener(k.slice(2), a[k]); }
        else { e.setAttribute(k, a[k]); }
      });
    }
    (d || []).forEach(function (x) { if (x) { e.appendChild(x); } });
    return e;
  }
  function pole(wartosc, onZmiana, etykieta) {
    var i = el("input", { type: "text", inputmode: "decimal", class: "kwota", placeholder: "0", "aria-label": etykieta });
    if (wartosc !== null && wartosc !== undefined && wartosc !== 0) { i.value = String(wartosc).replace(".", ","); }
    i.addEventListener("change", function () { onZmiana(liczba(i.value)); });
    return i;
  }
  function wiersz(n, w, k) { return el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: n }), el("strong", { class: k || "", text: w })]); }
  function wierszPole(n, w, onZmiana, k) {
    return el("div", { class: "wiersz " + (k || "") }, [el("div", { class: "nazwa", text: n }), pole(w, onZmiana, n)]);
  }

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
    zapamietajCzas();
    kontener.innerHTML = "";
    kontener.appendChild(el("h1", { text: "Poduszka" }));
    var brak = zaokragl(Math.max(0, (stan.cel || 0) - uzbierano()));
    if (tylkoMiesiac) { ui.widok = "miesiac"; kontener.appendChild(widokMiesiaca()); return; }
    kontener.appendChild(el("div", { class: "karta" }, [
      wiersz("Uzbierano", zl(uzbierano()), "pd-uzbierano"),
      wierszPole("Cel", stan.cel, function (v) { stan.cel = v === null ? 0 : v; zapisz(); przerysuj(); }, "pd-cel"),
      wiersz(stan.cel > 0 && uzbierano() >= stan.cel ? "Cel osiągnięty, nadwyżka" : "Brakuje do celu", stan.cel > 0 ? zl(stan.cel > 0 && uzbierano() >= stan.cel ? uzbierano() - stan.cel : brak) : "—", "pd-brakuje"),
      wierszPole("Saldo początkowe (to, co już odłożono)", stan.saldo0, function (v) { stan.saldo0 = v === null ? 0 : v; zapisz(); przerysuj(); }, "pd-saldo0"),
      wierszPole("Plan wpłaty na każdy miesiąc", stan.dom, function (v) { stan.dom = v === null ? 0 : v; zapisz(); przerysuj(); }, "pd-dom")
    ]));
    function przycisk(k, t) {
      return el("button", { class: ui.widok === k ? "aktywna" : "", "data-widok": k, text: t, onclick: function () { ui.widok = k; ui.formularz = null; przerysuj(); } });
    }
    kontener.appendChild(el("div", { class: "zakladki" }, [przycisk("miesiac", "Miesiąc"), przycisk("rok", "Rok")]));
    kontener.appendChild(ui.widok === "miesiac" ? widokMiesiaca() : widokRoku());
  }

  function nawig(t, w, d) {
    return el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni", text: "‹", onclick: w }),
      el("div", { class: "tytul", text: t }),
      el("button", { "aria-label": "Następny", text: "›", onclick: d })
    ]);
  }

  function formularz(r) {
    var data = el("input", { type: "date", "aria-label": "Data" });
    data.value = r ? r.data : dzisiaj();
    var typ = el("select", { "aria-label": "Rodzaj" }, [el("option", { value: "wplata", text: "Wpłata" }), el("option", { value: "wyplata", text: "Wypłata" })]);
    if (r) { typ.value = r.typ; }
    var kw = el("input", { type: "text", inputmode: "decimal", placeholder: "Kwota", "aria-label": "Kwota" });
    if (r) { kw.value = String(r.kwota).replace(".", ","); }
    var nt = el("input", { type: "text", placeholder: "Notatka (opcjonalnie)", "aria-label": "Notatka" });
    nt.value = r ? r.notatka : "";
    var kom = el("p", { class: "notka" });
    return el("div", { class: "edytor", id: "formularz-ruchu" }, [
      el("div", { class: "formularz" }, [data, typ, kw, nt]), kom,
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: r ? "Zapisz" : "Dodaj", onclick: function () {
          var k = liczba(kw.value);
          if (!data.value) { data.focus(); return; }
          if (k === null || k <= 0) { kom.textContent = "Wpisz kwotę większą od zera."; kw.focus(); return; }
          var x = r || { id: noweId() };
          x.data = data.value; x.typ = typ.value; x.kwota = k; x.notatka = nt.value.trim();
          if (!r) { stan.ruchy.push(x); }
          ui.rok = rok(x); ui.miesiac = mies(x); ui.formularz = null; zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.formularz = null; przerysuj(); } }),
        r ? el("button", { class: "przycisk cichy", text: "Usuń", onclick: function () {
          if (window.confirm("Usunąć ten wpis?")) { stan.ruchy = stan.ruchy.filter(function (z) { return z.id !== r.id; }); ui.formularz = null; zapisz(); przerysuj(); }
        } }) : null
      ])
    ]);
  }

  function widokMiesiaca() {
    var y = ui.rok;
    var m = ui.miesiac;
    var k = el("div");
    k.appendChild(nawig(MIESIACE[m] + " " + y,
      function () { if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; } przerysuj(); },
      function () { if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; } przerysuj(); }));
    var plan = planMies(y, m);
    var wp = wplatyMies(y, m);
    var wy = wyplatyMies(y, m);
    var roznica = zaokragl(plan - wp);
    k.appendChild(el("div", { class: "karta" }, [
      wierszPole("Plan wpłaty na miesiąc", plan, function (v) { ustawPlan(y, m, v === null ? 0 : v); zapisz(); przerysuj(); }, "pm-plan"),
      wiersz("Wpłacono", zl(wp), "pm-wplacono"),
      wiersz(roznica < 0 ? "Wpłacono ponad plan" : "Pozostało do wpłaty", zl(Math.abs(roznica)), "pm-pozostalo"),
      wy > 0 ? wiersz("Wypłacono", zl(wy), "pm-wyplacono") : null
    ]));
    var pasekRuch;
    k.appendChild(pasekRuch = el("div", { class: "pasek" }, [el("button", { class: "przycisk", id: "dodaj-ruch", text: "+ Wpłata / wypłata", onclick: function () { ui.formularz = { tryb: "nowy" }; przerysuj(); } })]));
    if (ui.formularz && ui.formularz.tryb === "nowy") { k.appendChild(formularz(null)); }
    var lista = ruchyMies(y, m);
    var karta = el("div", { class: "karta" }, [el("h2", { text: "Wpisy" })]);
    lista.forEach(function (r) {
      if (ui.formularz && ui.formularz.tryb === "edycja" && ui.formularz.id === r.id) { karta.appendChild(formularz(r)); return; }
      karta.appendChild(el("div", { class: "wiersz pozycja wpis" }, [
        el("div", { class: "nazwa" }, [el("span", { text: dataPl(r.data) + " · " + (r.typ === "wplata" ? "wpłata" : "wypłata") }), r.notatka ? el("small", { text: r.notatka }) : null]),
        el("strong", { class: "wpis-kwota", text: (r.typ === "wplata" ? "" : "−") + zl(r.kwota) }),
        el("button", { class: "usun", "aria-label": "Edytuj wpis z " + dataPl(r.data), text: "✎", onclick: function () { ui.formularz = { tryb: "edycja", id: r.id }; przerysuj(); } })
      ]));
    });
    if (!lista.length) { karta.appendChild(el("div", { class: "puste", text: "Brak wpisów w tym miesiącu." })); }
    k.appendChild(karta);
    window.F360.kolumny(k, pasekRuch);
    return k;
  }

  function widokRoku() {
    var y = ui.rok;
    var k = el("div");
    k.appendChild(nawig("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    var plan = 0;
    var wp = 0;
    for (var m = 0; m < 12; m++) { plan += planMies(y, m); wp += wplatyMies(y, m); }
    plan = zaokragl(plan); wp = zaokragl(wp);
    k.appendChild(el("div", { class: "karta" }, [
      wiersz("Plan wpłat w roku", zl(plan), "pr-plan"),
      wiersz("Wpłacono w roku", zl(wp), "pr-wplacono"),
      wiersz("Pozostało do wpłaty", zl(plan - wp), "pr-pozostalo")
    ]));
    var s = el("div", { class: "kafelki" });
    for (var i = 0; i < 12; i++) {
      (function (i) {
        var p = planMies(y, i);
        var w = wplatyMies(y, i);
        s.appendChild(el("button", { class: "kafelek" + (p > 0 && w < p ? " z-niedoborem" : ""), "data-miesiac": String(i), onclick: function () { ui.miesiac = i; ui.widok = "miesiac"; przerysuj(); } }, [
          el("span", { class: "mies", text: MIESIACE[i] }),
          el("span", { class: "kw", text: zl(w) }),
          p > 0 ? el("span", { class: "zn", text: "plan " + zl(p) }) : null
        ]));
      })(i);
    }
    s.className += " tylko-waski";
    k.appendChild(s);
    var plV = []; var wpV = []; var wyV = []; var saV = []; var kon = [];
    for (var j = 0; j < 12; j++) {
      plV.push(planMies(y, j)); wpV.push(wplatyMies(y, j)); wyV.push(wyplatyMies(y, j));
      var granica = y + "-" + (j < 9 ? "0" : "") + (j + 1) + "-31";
      var sa = stan.saldo0 || 0;
      stan.ruchy.forEach(function (r) { if (r.data <= granica) { sa += r.typ === "wplata" ? r.kwota : -r.kwota; } });
      saV.push(zaokragl(sa));
    }
    var tab = tabelaRoku([
      { nazwa: "Plan wpłaty", wart: plV, klasa: "t-kat" },
      { nazwa: "Wpłacono", wart: wpV, klasa: "t-kat" },
      { nazwa: "Wypłacono", wart: wyV, klasa: "t-kat" },
      { nazwa: "Uzbierano na koniec miesiąca", wart: saV, klasa: "t-wynik", bezSumy: true, koniec: saV[11] }
    ], function (m2) { ui.miesiac = m2; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    k.appendChild(tab);
    return k;
  }

  /* Dla Podsumowania (tylko odczyt): wpłaty w miesiącu, a gdy ich brak – plan miesiąca. Wypłaty nie zmieniają wyniku. */
  function podsumowanie(y, m) {
    var w = wplatyMies(y, m);
    return { suma: zaokragl(w > 0 ? w : planMies(y, m)) };
  }

  window.F360 = window.F360 || {};
  window.F360.poduszka = { ustawPlanKwote: function (y, m, v) { ustawPlan(y, m, v); zapisz(); }, przeplyw: function (y, m) { return { wplaty: wplatyMies(y, m), wyplaty: wyplatyMies(y, m) }; }, wplacono: wplatyMies, plan: planMies, montuj: function (c, opcje) { kontener = c; tylkoMiesiac = !!(opcje && opcje.tylkoMiesiac); wczytajCzas(); przerysuj(); }, podsumowanie: podsumowanie, stanKonta: function () { return { uzbierano: uzbierano(), cel: stan.cel || 0 }; } };
})();
