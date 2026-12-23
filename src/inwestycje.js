(function () {
  "use strict";
  var tabelaRoku = window.F360.tabela;

  var KLUCZ = "f360_inwestycje_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var WLASCICIELE = ["Anna", "Krzysiek"];
  var POCZATKOWE = [["Złoto", "g"], ["Srebro", "g"], ["Obligacje", "szt."]];

  var teraz = new Date();
  var ui = { widok: "miesiac", rok: teraz.getFullYear(), miesiac: teraz.getMonth(), otwarte: {}, formularz: null, edInstr: null, nowyInstr: false, ostatniWl: "Anna" };
  var stan = wczytaj();
  var kontener = null;
  var tylkoMiesiac = false; /* w oknie Miesiąc: bez zakładek */
  var licznik = 0;

  /* ---------- dane ---------- */

  function domyslny() {
    var st = { instrumenty: [], zakupy: [], dom: {}, nadp: {} };
    POCZATKOWE.forEach(function (p, i) { st.instrumenty.push({ id: "i" + (i + 1), nazwa: p[0], jedn: p[1], cena: null, cenaData: null }); });
    return st;
  }

  function wczytaj() {
    try {
      var t = window.localStorage.getItem(KLUCZ);
      if (t) {
        var o = JSON.parse(t);
        if (o && o.instrumenty && o.zakupy && o.dom && o.nadp) { return o; }
      }
    } catch (e) { /* brak dostępu do pamięci przeglądarki */ }
    return domyslny();
  }

  function zapisz() {
    try { window.localStorage.setItem(KLUCZ, JSON.stringify(stan)); } catch (e) { /* tryb prywatny */ }
  }

  function noweId(prefiks) {
    licznik++;
    return prefiks + Date.now().toString(36) + licznik.toString(36);
  }

  function zaokragl(n) { return Math.round(n * 100) / 100; }

  function instrPoId(id) {
    for (var i = 0; i < stan.instrumenty.length; i++) { if (stan.instrumenty[i].id === id) { return stan.instrumenty[i]; } }
    return null;
  }

  function rokZakupu(w) { return parseInt(w.data.slice(0, 4), 10); }
  function miesiacZakupu(w) { return parseInt(w.data.slice(5, 7), 10) - 1; }

  /* Zakupy instrumentu w roku (m = null: cały rok). */
  function zakupyInstr(ins, y, m) {
    return stan.zakupy.filter(function (w) {
      return w.instr === ins.id && rokZakupu(w) === y && (m === null || miesiacZakupu(w) === m);
    }).sort(function (a, b) { return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0); });
  }

  function suma(lista) {
    var s = 0;
    lista.forEach(function (w) { s += w.kwota; });
    return zaokragl(s);
  }

  /* Plan na miesiąc: wartość wpisana w miesiącu albo kwota domyślna instrumentu. */
  function planMies(ins, y, m) {
    var r = stan.nadp[y] ? stan.nadp[y][ins.id] : null;
    var v = r ? r[m] : null;
    if (v !== null && v !== undefined) { return v; }
    return stan.dom[ins.id] || 0;
  }

  function ustawPlanMies(ins, y, m, v) {
    if (!stan.nadp[y]) { stan.nadp[y] = {}; }
    if (!stan.nadp[y][ins.id]) {
      var t = [];
      for (var i = 0; i < 12; i++) { t.push(null); }
      stan.nadp[y][ins.id] = t;
    }
    stan.nadp[y][ins.id][m] = v;
  }

  function planRoku(ins, y) {
    var s = 0;
    for (var m = 0; m < 12; m++) { s += planMies(ins, y, m); }
    return zaokragl(s);
  }

  /* Portfel: wszystkie zakupy instrumentu (bez względu na rok). */
  /* wl: undefined = wszyscy; "Anna"/"Krzysiek"; "" = zakupy bez przypisanego właściciela (sprzed wersji 0.7.7). */
  function portfel(ins, wl) {
    var ilosc = 0;
    var wydano = 0;
    stan.zakupy.forEach(function (w) {
      if (w.instr !== ins.id) { return; }
      if (wl !== undefined && (w.wlasciciel || "") !== wl) { return; }
      ilosc += w.ilosc; wydano += w.kwota;
    });
    var wycena = ins.cena !== null && ins.cena !== undefined;
    var wartosc = wycena ? zaokragl(ilosc * ins.cena) : null;
    return {
      ilosc: ilosc, wydano: zaokragl(wydano),
      srednia: ilosc > 0 ? wydano / ilosc : null,
      wycena: wycena, wartosc: wartosc,
      wynik: wycena ? zaokragl(wartosc - wydano) : null
    };
  }

  /* ---------- liczby i DOM ---------- */

  function liczba(tekst) {
    var t = String(tekst).replace(/\s/g, "").replace(",", ".");
    if (t === "") { return null; }
    var n = parseFloat(t);
    return isNaN(n) ? null : n;
  }

  function zl(n) {
    var r = zaokragl(n);
    var ulamek = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: ulamek, maximumFractionDigits: 2 }) + " zł";
  }

  function znak(n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + zl(Math.abs(n)); }

  function ilosc(n) { return (Math.round(n * 10000) / 10000).toLocaleString("pl-PL", { maximumFractionDigits: 4 }); }

  function dzisiaj() {
    var d = new Date();
    function dw(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + dw(d.getMonth() + 1) + "-" + dw(d.getDate());
  }

  function dataPl(iso) { return iso.slice(8, 10) + "." + iso.slice(5, 7) + "." + iso.slice(0, 4); }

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

  function poleKwoty(wartosc, onZmiana, etykieta, klasa) {
    var i = el("input", { type: "text", inputmode: "decimal", class: klasa || "kwota", placeholder: "0", "aria-label": etykieta });
    if (wartosc !== null && wartosc !== undefined) { i.value = String(wartosc).replace(".", ","); }
    if (onZmiana) { i.addEventListener("change", function () { onZmiana(liczba(i.value)); }); }
    return i;
  }

  function poleLiczby(wartosc, etykieta) {
    var i = el("input", { type: "text", inputmode: "decimal", placeholder: etykieta, "aria-label": etykieta });
    if (wartosc !== null && wartosc !== undefined) { i.value = String(wartosc).replace(".", ","); }
    return i;
  }

  function poleTekstu(wartosc, etykieta) {
    var i = el("input", { type: "text", "aria-label": etykieta, placeholder: etykieta });
    i.value = wartosc || "";
    return i;
  }

  function wiersz(nazwa, wartosc, klasa) {
    return el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: nazwa }), el("strong", { class: klasa || "", text: wartosc })]);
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
    kontener.appendChild(el("h1", { text: "Inwestycje" }));
    function przycisk(klucz, tekst) {
      return el("button", { class: ui.widok === klucz ? "aktywna" : "", "data-widok": klucz, text: tekst, onclick: function () { ui.widok = klucz; ui.formularz = null; przerysuj(); } });
    }
    if (tylkoMiesiac) { ui.widok = "miesiac"; }
    else { kontener.appendChild(el("div", { class: "zakladki" }, [przycisk("miesiac", "Miesiąc"), przycisk("rok", "Rok"), przycisk("portfel", "Portfel")])); }
    kontener.appendChild(ui.widok === "miesiac" ? widokMiesiaca() : (ui.widok === "rok" ? widokRoku() : widokPortfela()));
  }

  function nawigacja(tytul, wstecz, dalej) {
    return el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni", text: "‹", onclick: wstecz }),
      el("div", { class: "tytul", text: tytul }),
      el("button", { "aria-label": "Następny", text: "›", onclick: dalej })
    ]);
  }

  /* ---------- edytor instrumentu ---------- */

  function edytorInstrumentu(ins) {
    var nazwa = poleTekstu(ins ? ins.nazwa : "", "Nazwa instrumentu");
    var jedn = poleTekstu(ins ? ins.jedn : "", "Jednostka (np. g, szt.)");
    var dom = poleKwoty(ins && stan.dom[ins.id] ? stan.dom[ins.id] : null, null, "Plan domyślny na każdy miesiąc", "kwota");
    var komunikat = el("p", { class: "notka" });
    var pasek = el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", text: ins ? "Zapisz" : "Dodaj instrument", onclick: function () {
        var n = nazwa.value.trim();
        if (!n) { nazwa.focus(); return; }
        var j = jedn.value.trim() || "szt.";
        var v = liczba(dom.value);
        if (ins) { ins.nazwa = n; ins.jedn = j; stan.dom[ins.id] = v === null ? 0 : v; ui.edInstr = null; }
        else {
          var ni = { id: noweId("i"), nazwa: n, jedn: j, cena: null, cenaData: null };
          stan.instrumenty.push(ni); stan.dom[ni.id] = v === null ? 0 : v; ui.nowyInstr = false; ui.otwarte[ni.id] = true;
        }
        zapisz(); przerysuj();
      } }),
      el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.edInstr = null; ui.nowyInstr = false; przerysuj(); } })
    ]);
    if (ins) {
      pasek.appendChild(el("button", { class: "przycisk cichy", text: "Usuń instrument", onclick: function () {
        var uzyty = stan.zakupy.some(function (w) { return w.instr === ins.id; });
        if (uzyty) { komunikat.textContent = "Instrument ma zakupy. Najpierw je usuń."; return; }
        if (window.confirm("Usunąć instrument „" + ins.nazwa + "”?")) {
          stan.instrumenty = stan.instrumenty.filter(function (x) { return x.id !== ins.id; });
          delete stan.dom[ins.id];
          Object.keys(stan.nadp).forEach(function (r) { delete stan.nadp[r][ins.id]; });
          ui.edInstr = null; zapisz(); przerysuj();
        }
      } }));
    }
    return el("div", { class: "edytor" }, [
      el("div", { class: "formularz" }, [
        nazwa, jedn,
        el("div", { class: "pelny" }, [el("label", { class: "etykieta", text: "Plan domyślny na każdy miesiąc, zł (zmiana nie rusza kwot wpisanych w pojedynczych miesiącach)" }), dom])
      ]),
      komunikat, pasek
    ]);
  }

  /* ---------- formularz zakupu ---------- */

  function formularzZakupu(w, domyslnyInstr) {
    var data = el("input", { type: "date", "aria-label": "Data" });
    data.value = w ? w.data : dzisiaj();
    var instr = el("select", { "aria-label": "Instrument" });
    stan.instrumenty.forEach(function (i) {
      var o = el("option", { value: i.id, text: i.nazwa });
      if ((w && w.instr === i.id) || (!w && domyslnyInstr === i.id)) { o.selected = true; }
      instr.appendChild(o);
    });
    var wlasc = el("select", { "aria-label": "Właściciel (Anna / Krzysiek)", id: "zakup-wlasciciel" });
    if (w && !w.wlasciciel) { wlasc.appendChild(el("option", { value: "", text: "Wybierz: Anna / Krzysiek", selected: "selected" })); }
    WLASCICIELE.forEach(function (n) {
      var o = el("option", { value: n, text: n });
      if ((w && w.wlasciciel === n) || (!w && ui.ostatniWl === n)) { o.selected = true; }
      wlasc.appendChild(o);
    });
    var il = poleLiczby(w ? w.ilosc : null, "Ilość");
    var cena = poleLiczby(w && w.cena ? w.cena : null, "Cena za jednostkę");
    var kwota = poleLiczby(w ? w.kwota : null, "Kwota (zł)");
    var notatka = poleTekstu(w ? w.notatka : "", "Notatka (opcjonalnie)");
    var kwotaReczna = !!w;
    function przelicz() {
      if (kwotaReczna) { return; }
      var a = liczba(il.value);
      var c = liczba(cena.value);
      if (a !== null && c !== null) { kwota.value = String(zaokragl(a * c)).replace(".", ","); }
    }
    il.addEventListener("input", przelicz);
    cena.addEventListener("input", przelicz);
    kwota.addEventListener("input", function () { kwotaReczna = true; });
    var komunikat = el("p", { class: "notka" });

    return el("div", { class: "edytor", id: "formularz-zakupu" }, [
      el("div", { class: "formularz" }, [data, instr, wlasc, il, cena, kwota, notatka]),
      komunikat,
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: w ? "Zapisz" : "Dodaj zakup", onclick: function () {
          var a = liczba(il.value);
          var k = liczba(kwota.value);
          var c = liczba(cena.value);
          if (!data.value) { data.focus(); return; }
          if (!wlasc.value) { wlasc.focus(); komunikat.textContent = "Wybierz, czyj to zakup: Anna czy Krzysiek."; return; }
          if (a === null || a <= 0) { il.focus(); komunikat.textContent = "Wpisz ilość większą od zera."; return; }
          if (k === null || k < 0) { kwota.focus(); komunikat.textContent = "Wpisz kwotę (albo cenę za jednostkę)."; return; }
          var rekord = w || { id: noweId("z") };
          rekord.instr = instr.value; rekord.data = data.value; rekord.ilosc = a; rekord.cena = c; rekord.kwota = k; rekord.notatka = notatka.value.trim(); rekord.wlasciciel = wlasc.value; ui.ostatniWl = wlasc.value;
          if (!w) { stan.zakupy.push(rekord); }
          ui.rok = rokZakupu(rekord); ui.miesiac = miesiacZakupu(rekord);
          ui.otwarte[rekord.instr] = true;
          ui.formularz = null; zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.formularz = null; przerysuj(); } }),
        w ? el("button", { class: "przycisk cichy", text: "Usuń zakup", onclick: function () {
          if (window.confirm("Usunąć ten zakup?")) {
            stan.zakupy = stan.zakupy.filter(function (x) { return x.id !== w.id; });
            ui.formularz = null; zapisz(); przerysuj();
          }
        } }) : null
      ])
    ]);
  }

  /* ---------- widok miesiąca ---------- */

  function widokMiesiaca() {
    var y = ui.rok;
    var m = ui.miesiac;
    var kont = el("div");
    kont.appendChild(nawigacja(MIESIACE[m] + " " + y,
      function () { if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; } przerysuj(); },
      function () { if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; } przerysuj(); }));

    var plan = 0;
    var kupiono = 0;
    stan.instrumenty.forEach(function (i) { plan += planMies(i, y, m); kupiono += suma(zakupyInstr(i, y, m)); });
    plan = zaokragl(plan); kupiono = zaokragl(kupiono);
    kont.appendChild(el("div", { class: "karta" }, [
      wiersz("Plan na miesiąc", zl(plan), "s-plan"),
      wiersz("Zainwestowano", zl(kupiono), "s-kupiono"),
      wiersz(plan - kupiono < 0 ? "Przekroczono plan o" : "Pozostało z planu", zl(Math.abs(plan - kupiono)), "s-pozostalo" + (plan - kupiono < 0 ? " przekroczono" : ""))
    ]));

    kont.appendChild(el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", id: "dodaj-zakup", text: "+ Dodaj zakup", onclick: function () {
        ui.formularz = { tryb: "nowy", instr: stan.instrumenty.length ? stan.instrumenty[0].id : null }; przerysuj();
      } })
    ]));
    if (ui.formularz && ui.formularz.tryb === "nowy") {
      if (!stan.instrumenty.length) { kont.appendChild(el("p", { class: "notka", text: "Najpierw dodaj instrument." })); }
      else { kont.appendChild(formularzZakupu(null, ui.formularz.instr)); }
    }

    stan.instrumenty.forEach(function (i) { kont.appendChild(blokInstrumentu(i, y, m)); });

    kont.appendChild(el("div", { class: "pasek" }, [
      el("button", { class: "przycisk cichy", id: "dodaj-instrument", text: "+ Instrument", onclick: function () { ui.nowyInstr = true; przerysuj(); } })
    ]));
    if (ui.nowyInstr) { kont.appendChild(edytorInstrumentu(null)); }
    return kont;
  }

  function blokInstrumentu(ins, y, m) {
    var lista = zakupyInstr(ins, y, m);
    var kupiono = suma(lista);
    var plan = planMies(ins, y, m);
    var d = el("details", { class: "kategoria", "data-instr": ins.nazwa });
    if (ui.otwarte[ins.id]) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte[ins.id] = d.open; });
    d.appendChild(el("summary", null, [el("span", { class: "kat-nazwa", text: ins.nazwa }), el("span", { class: "kat-suma", text: zl(kupiono) })]));

    var tresc = el("div", { class: "kat-tresc" });
    var zostalo = zaokragl(plan - kupiono);
    tresc.appendChild(el("div", { class: "wiersz podwiersz plan" }, [
      el("div", { class: "nazwa" }, [
        el("span", { text: "Plan na " + MIESIACE[m] }),
        plan > 0 ? el("small", { class: zostalo < 0 ? "przekroczono" : "", text: zostalo < 0 ? "przekroczono o " + zl(-zostalo) : "pozostało " + zl(zostalo) }) : null
      ]),
      poleKwoty(plan === 0 ? null : plan, function (v) { ustawPlanMies(ins, y, m, v); zapisz(); przerysuj(); }, "Plan miesiąca: " + ins.nazwa)
    ]));

    lista.forEach(function (w) {
      if (ui.formularz && ui.formularz.tryb === "edycja" && ui.formularz.id === w.id) { tresc.appendChild(formularzZakupu(w, null)); return; }
      var opis = [(w.wlasciciel || "bez właściciela"), ilosc(w.ilosc) + " " + ins.jedn];
      if (w.cena) { opis.push(w.cena.toLocaleString("pl-PL") + " zł/" + ins.jedn); }
      if (w.notatka) { opis.push(w.notatka); }
      tresc.appendChild(el("div", { class: "wiersz pozycja wpis" }, [
        el("div", { class: "nazwa" }, [el("span", { text: dataPl(w.data) }), el("small", { text: opis.join(" · ") })]),
        el("strong", { class: "wpis-kwota", text: zl(w.kwota) }),
        el("button", { class: "usun", "aria-label": "Edytuj zakup z " + dataPl(w.data), text: "✎", onclick: function () { ui.formularz = { tryb: "edycja", id: w.id }; ui.otwarte[ins.id] = true; przerysuj(); } })
      ]));
    });
    if (!lista.length) { tresc.appendChild(el("div", { class: "puste", text: "Brak zakupów w tym miesiącu." })); }

    if (ui.edInstr === ins.id) { tresc.appendChild(edytorInstrumentu(ins)); }
    else {
      tresc.appendChild(el("div", { class: "pasek" }, [
        el("button", { class: "przycisk cichy", text: "Edytuj instrument", onclick: function () { ui.edInstr = ins.id; ui.otwarte[ins.id] = true; przerysuj(); } })
      ]));
    }
    d.appendChild(tresc);
    return d;
  }

  /* ---------- widok roczny ---------- */

  function widokRoku() {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));

    var plan = 0;
    var kupiono = 0;
    stan.instrumenty.forEach(function (i) { plan += planRoku(i, y); kupiono += suma(zakupyInstr(i, y, null)); });
    plan = zaokragl(plan); kupiono = zaokragl(kupiono);
    kont.appendChild(el("div", { class: "karta" }, [
      wiersz("Plan roku", zl(plan), "r-plan"),
      wiersz("Zainwestowano w roku", zl(kupiono), "r-kupiono"),
      wiersz("Pozostało z planu", zl(plan - kupiono), "r-pozostalo")
    ]));

    var siatka = el("div", { class: "kafelki" });
    for (var m = 0; m < 12; m++) {
      (function (m) {
        var s = 0;
        var p = 0;
        stan.instrumenty.forEach(function (i) { s += suma(zakupyInstr(i, y, m)); p += planMies(i, y, m); });
        s = zaokragl(s);
        siatka.appendChild(el("button", {
          class: "kafelek" + (p > 0 && s > p ? " z-niedoborem" : ""), "data-miesiac": String(m),
          onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); }
        }, [
          el("span", { class: "mies", text: MIESIACE[m] }),
          el("span", { class: "kw", text: zl(s) }),
          p > 0 ? el("span", { class: "zn", text: s > p ? "ponad plan" : "plan " + zl(p) }) : null
        ]));
      })(m);
    }
    siatka.className += " tylko-waski";
    kont.appendChild(siatka);
    var wiersze = [];
    var razemI = []; var planI = []; for (var a = 0; a < 12; a++) { razemI.push(0); planI.push(0); }
    stan.instrumenty.forEach(function (ins) {
      var v = []; for (var b = 0; b < 12; b++) { var s2 = suma(zakupyInstr(ins, y, b)); v.push(s2); razemI[b] += s2; planI[b] += planMies(ins, y, b); }
      wiersze.push({ nazwa: ins.nazwa, wart: v, wciecie: true, klasa: "t-poz" });
    });
    wiersze.push({ nazwa: "Zainwestowano razem", wart: razemI, klasa: "t-wynik" });
    wiersze.push({ nazwa: "Plan", wart: planI, klasa: "t-kat" });
    var tab = tabelaRoku(wiersze, function (m2) { ui.miesiac = m2; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    kont.appendChild(tab);
    

    var karta = el("div", { class: "karta" }, [el("h2", { text: "Instrumenty w roku" })]);
    stan.instrumenty.forEach(function (i) {
      var s = suma(zakupyInstr(i, y, null));
      var pl = planRoku(i, y);
      karta.appendChild(el("div", { class: "wiersz instr-roku", "data-instr": i.nazwa }, [
        el("div", { class: "nazwa" }, [el("span", { text: i.nazwa }), pl > 0 ? el("small", { class: s > pl ? "przekroczono" : "", text: "plan " + zl(pl) + (s > pl ? " · przekroczono o " + zl(s - pl) : "") }) : null]),
        el("strong", { text: zl(s) })
      ]));
    });
    kont.appendChild(karta);
    return kont;
  }

  /* ---------- portfel ---------- */

  function bezWlasciciela() { return stan.zakupy.some(function (w) { return !w.wlasciciel; }); }

  function listaWlascicieli() { return WLASCICIELE.concat(bezWlasciciela() ? [""] : []); }

  function etykietaWl(wl) { return wl === "" ? "Bez przypisania" : wl; }

  function widokPortfela() {
    var kont = el("div");
    var wydanoRazem = 0;
    var wartoscRazem = 0;
    var wynikRazem = 0;
    var brakCeny = false;
    var bloki = [];
    stan.instrumenty.forEach(function (ins) {
      var p = portfel(ins);
      wydanoRazem += p.wydano;
      if (p.wycena) { wartoscRazem += p.wartosc; wynikRazem += p.wynik; } else if (p.ilosc > 0) { brakCeny = true; }
      var cena = poleKwoty(ins.cena, function (v) { ins.cena = v; ins.cenaData = v === null ? null : dzisiaj(); zapisz(); przerysuj(); }, "Aktualna cena za jednostkę: " + ins.nazwa);
      var karta = el("div", { class: "karta", "data-instr": ins.nazwa }, [
        el("h2", { text: ins.nazwa }),
        wiersz("Ilość", ilosc(p.ilosc) + " " + ins.jedn, "p-ilosc"),
        wiersz("Wpłacono razem", zl(p.wydano), "p-wydano"),
        wiersz("Średnia cena zakupu", p.srednia === null ? "—" : zl(p.srednia) + "/" + ins.jedn, "p-srednia"),
        el("div", { class: "wiersz" }, [
          el("div", { class: "nazwa" }, [el("span", { text: "Aktualna cena za " + ins.jedn }), el("small", { text: ins.cenaData ? "zaktualizowano " + dataPl(ins.cenaData) : "wpisz, aby zobaczyć wartość" })]),
          cena
        ]),
        wiersz("Wartość", p.wycena ? zl(p.wartosc) : "—", "p-wartosc"),
        wiersz("Wynik", p.wycena ? znak(p.wynik) : "—", "p-wynik" + (p.wycena && p.wynik < 0 ? " przekroczono" : ""))
      ]);
      listaWlascicieli().forEach(function (wl) {
        var pw = portfel(ins, wl);
        var opis = "wpłacono " + zl(pw.wydano) + (pw.wycena ? " · wartość " + zl(pw.wartosc) + " · wynik " + znak(pw.wynik) : "");
        karta.appendChild(el("div", { class: "wiersz podwiersz wl-podwiersz", "data-wl": etykietaWl(wl) }, [
          el("div", { class: "nazwa" }, [el("span", { text: etykietaWl(wl) }), el("small", { text: opis })]),
          el("strong", { class: "p-wl-ilosc", text: ilosc(pw.ilosc) + " " + ins.jedn })
        ]));
      });
      bloki.push(karta);
    });
    wydanoRazem = zaokragl(wydanoRazem); wartoscRazem = zaokragl(wartoscRazem); wynikRazem = zaokragl(wynikRazem);
    var razem = el("div", { class: "karta" }, [
      wiersz("Wpłacono razem", zl(wydanoRazem), "pr-wydano"),
      wiersz("Wartość portfela", zl(wartoscRazem), "pr-wartosc"),
      el("div", { class: "wynik" + (wynikRazem < 0 ? " minus" : "") }, [el("span", { text: "Wynik" }), el("strong", { class: "pr-wynik", text: znak(wynikRazem) })])
    ]);
    if (brakCeny) { razem.appendChild(el("p", { class: "notka", text: "Wartość i wynik nie obejmują instrumentów bez wpisanej aktualnej ceny." })); }
    kont.appendChild(razem);
    listaWlascicieli().forEach(function (wl) {
      var wyd = 0; var war = 0; var wyn = 0; var brak = false;
      stan.instrumenty.forEach(function (ins) {
        var pw = portfel(ins, wl);
        wyd += pw.wydano;
        if (pw.wycena) { war += pw.wartosc; wyn += pw.wynik; } else if (pw.ilosc > 0) { brak = true; }
      });
      wyd = zaokragl(wyd); war = zaokragl(war); wyn = zaokragl(wyn);
      var kw = el("div", { class: "karta", "data-wl": etykietaWl(wl) }, [
        el("h2", { text: etykietaWl(wl) }),
        wiersz("Wpłacono razem", zl(wyd), "w-wydano"),
        wiersz("Wartość portfela", zl(war), "w-wartosc"),
        el("div", { class: "wynik" + (wyn < 0 ? " minus" : "") }, [el("span", { text: "Wynik" }), el("strong", { class: "w-wynik", text: znak(wyn) })])
      ]);
      if (brak) { kw.appendChild(el("p", { class: "notka", text: "Nie obejmuje instrumentów bez wpisanej aktualnej ceny." })); }
      if (wl === "") { kw.appendChild(el("p", { class: "notka", text: "To zakupy sprzed podziału. Otwórz zakup (✎) i wybierz Annę albo Krzyśka." })); }
      kont.appendChild(kw);
    });
    bloki.forEach(function (b) { kont.appendChild(b); });
    return kont;
  }

  window.F360 = window.F360 || {};
  /* Dla okna Podsumowanie: zakupy w miesiącu, a gdy ich brak dla instrumentu – plan miesiąca. Tylko odczyt. */
  function podsumowanie(y, m) {
    var wynik = { suma: 0, kupiono: 0, plan: 0, instrumenty: [] };
    stan.instrumenty.forEach(function (i) {
      var rz = suma(zakupyInstr(i, y, m));
      var s = rz > 0 ? rz : planMies(i, y, m);
      wynik.kupiono += rz;
      wynik.plan += planMies(i, y, m);
      wynik.suma += s;
      wynik.instrumenty.push({ nazwa: i.nazwa, suma: s });
    });
    wynik.suma = zaokragl(wynik.suma);
    return wynik;
  }

  /* Dla ekranu Start: cały portfel. Wartość tylko wtedy, gdy każdy posiadany instrument ma cenę. Tylko odczyt. */
  function stanPortfela() {
    var wydano = 0, wartosc = 0, brak = false, sa = false;
    stan.instrumenty.forEach(function (i) {
      var p = portfel(i);
      wydano += p.wydano;
      if (p.wycena) { wartosc += p.wartosc; if (p.ilosc > 0) { sa = true; } } else if (p.ilosc > 0) { brak = true; }
    });
    return { wydano: zaokragl(wydano), wartosc: sa && !brak ? zaokragl(wartosc) : null };
  }

  window.F360.inwestycje = { montuj: function (k, opcje) { kontener = k; tylkoMiesiac = !!(opcje && opcje.tylkoMiesiac); wczytajCzas(); przerysuj(); }, podsumowanie: podsumowanie, stanPortfela: stanPortfela };
})();
