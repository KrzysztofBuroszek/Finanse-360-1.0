(function () {
  "use strict";
  var tabelaRoku = window.F360.tabela;

  var KLUCZ = "f360_inwestycje_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var WLASCICIELE = ["Anna", "Krzysiek", "Hela", "Wojtek"];
  var POCZATKOWE = [["Złoto", "g"], ["Srebro", "g"], ["Obligacje", "szt."]];

  var teraz = new Date();
  var ui = { wl: "wszyscy", widok: "portfel", rok: teraz.getFullYear(), miesiac: teraz.getMonth(), otwarte: {}, formularz: null, edInstr: null, nowyInstr: false, ostatniWl: "Anna" };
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
    if (ins.typ === "konto") {
      /* IKE/IKZE/PPK: wartość wpisywana ręcznie dla każdej osoby; liczona tylko, gdy ma ją każdy, kto wpłacał. */
      var w0 = ins.wartosci || {};
      var osoby = wl !== undefined ? [wl] : WLASCICIELE.concat([""]);
      var suma0 = 0, jest = false, brakuje = false;
      osoby.forEach(function (o) {
        if (w0[o]) { suma0 += w0[o].v; jest = true; }
        else if (stan.zakupy.some(function (z) { return z.instr === ins.id && (z.wlasciciel || "") === o; })) { brakuje = true; }
      });
      wycena = jest && !brakuje;
      wartosc = wycena ? zaokragl(suma0) : null;
    }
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
    if (!tylkoMiesiac) { kontener.appendChild(el("div", { class: "zakladki" }, [przycisk("portfel", "Portfel"), przycisk("miesiac", "Miesiąc"), przycisk("rok", "Rok")])); }
    kontener.appendChild(tylkoMiesiac || ui.widok === "miesiac" ? widokMiesiaca() : (ui.widok === "rok" ? widokRoku() : widokPortfela()));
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
    var wlasc = el("select", { "aria-label": "Właściciel", id: "zakup-wlasciciel" });
    if (w && !w.wlasciciel) { wlasc.appendChild(el("option", { value: "", text: "Wybierz właściciela", selected: "selected" })); }
    WLASCICIELE.forEach(function (n) {
      var o = el("option", { value: n, text: n });
      if ((w && w.wlasciciel === n) || (!w && ui.ostatniWl === n)) { o.selected = true; }
      wlasc.appendChild(o);
    });
    var il = poleLiczby(w ? w.ilosc : null, "Ilość");
    var cena = poleLiczby(w && w.cena ? w.cena : null, "Cena za jednostkę");
    var kwota = poleLiczby(w ? w.kwota : null, "Wartość (zł)");
    var nazwaZ = poleTekstu(w ? w.nazwa : "", "Nazwa (np. moneta 1 oz)");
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
    function konto() { var i = instrPoId(instr.value); return !!i && i.typ === "konto"; }
    function dopasuj() {
      var i = instrPoId(instr.value);
      var t = i && i.jedn === "g" ? "Waga (g)" : "Ilość (" + (i ? i.jedn : "szt.") + ")";
      il.placeholder = t; il.setAttribute("aria-label", t);
      il.style.display = cena.style.display = konto() ? "none" : "";
    }
    instr.addEventListener("change", dopasuj);
    dopasuj();

    return el("div", { class: "edytor", id: "formularz-zakupu" }, [
      el("div", { class: "formularz" }, [data, instr, wlasc, nazwaZ, il, cena, kwota, notatka]),
      komunikat,
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: w ? "Zapisz" : "Dodaj zakup", onclick: function () {
          var a = konto() ? 0 : liczba(il.value);
          var k = liczba(kwota.value);
          var c = konto() ? null : liczba(cena.value);
          if (!data.value) { data.focus(); return; }
          if (!wlasc.value) { wlasc.focus(); komunikat.textContent = "Wybierz, czyj to zakup."; return; }
          if (!konto() && (a === null || a <= 0)) { il.focus(); komunikat.textContent = "Wpisz wagę lub ilość większą od zera."; return; }
          if (k === null || k < 0) { kwota.focus(); komunikat.textContent = "Wpisz kwotę (albo cenę za jednostkę)."; return; }
          var rekord = w || { id: noweId("z") };
          rekord.instr = instr.value; rekord.data = data.value; rekord.ilosc = a; rekord.cena = c; rekord.kwota = k; rekord.notatka = notatka.value.trim(); rekord.wlasciciel = wlasc.value; rekord.nazwa = nazwaZ.value.trim() || instrPoId(instr.value).nazwa; ui.ostatniWl = wlasc.value;
          if (!w) { stan.zakupy.push(rekord); }
          if (tylkoMiesiac || ui.widok !== "portfel") { ui.rok = rokZakupu(rekord); ui.miesiac = miesiacZakupu(rekord); }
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

    var bloki = stan.instrumenty.map(function (i) { return blokInstrumentu(i, y, m); });
    bloki.forEach(function (b) { kont.appendChild(b); });

    kont.appendChild(el("div", { class: "pasek" }, [
      el("button", { class: "przycisk cichy", id: "dodaj-instrument", text: "+ Instrument", onclick: function () { ui.nowyInstr = true; przerysuj(); } })
    ]));
    if (ui.nowyInstr) { kont.appendChild(edytorInstrumentu(null)); }
    window.F360.kolumny(kont, bloki[Math.ceil(bloki.length / 2)]);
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
      var opis = [(w.wlasciciel || "bez właściciela")];
      if (w.nazwa && w.nazwa !== ins.nazwa) { opis.push(w.nazwa); }
      if (ins.typ !== "konto") { opis.push(ilosc(w.ilosc) + " " + ins.jedn); }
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

  var KOLORY = ["#c9a227", "#9aa4b2", "#5b7fa6", "#6f9a82", "#b4655f", "#8d6fa8", "#d08a4a", "#4a9aa8"];

  function wykres(czesci) { return window.F360.wykresy.pierscien(czesci, { id: "kolo-portfel" }); }

  function widokPortfela() {
    var kont = el("div", { id: "portfel" });
    var wl = ui.wl === "wszyscy" ? undefined : ui.wl;
    kont.appendChild(el("div", { class: "zakladki" }, [["Anna", "Anna"], ["Krzysiek", "Krzysiek"], ["Hela", "Hela"], ["Wojtek", "Wojtek"], ["wszyscy", "Wszystkie"]].map(function (o) {
      return el("button", { class: ui.wl === o[0] ? "aktywna" : "", "data-portfel": o[0], text: o[1], onclick: function () { ui.wl = o[0]; ui.formularz = null; przerysuj(); } });
    })));

    var wydano = 0, wartosc = 0, wynik = 0, brak = false;
    var czesci = [], karty = [];
    stan.instrumenty.forEach(function (ins, nr) {
      var p = portfel(ins, wl);
      wydano += p.wydano;
      if (p.wycena) { wartosc += p.wartosc; wynik += p.wartosc - p.wydano; } else if (p.wydano > 0) { brak = true; }
      var v = p.wycena ? p.wartosc : p.wydano;
      if (v > 0) { czesci.push({ nazwa: ins.nazwa, v: v, kolor: KOLORY[nr % KOLORY.length] }); }
      karty.push(kartaInstrumentu(ins, p, wl));
    });

    var gora = el("div", { class: "karta" }, [
      wiersz("Wartość", zl(zaokragl(wartosc)), "pr-wartosc"),
      wiersz("Wpłacono", zl(zaokragl(wydano)), "pr-wydano"),
      el("div", { class: "wynik" + (wynik < -0.004 ? " minus" : "") }, [el("span", { text: "Zysk / strata" }), el("strong", { class: "pr-wynik", text: znak(zaokragl(wynik)) })])
    ]);
    if (brak) { gora.appendChild(el("p", { class: "notka", text: "Wartość i zysk nie obejmują pozycji bez wpisanej ceny lub wartości (na wykresie liczą się wpłaty)." })); }
    kont.appendChild(gora);
    kont.appendChild(el("div", { class: "karta", id: "wykres" }, [el("h2", { text: "Podział aktywów" }), wykres(czesci)]));
    kont.appendChild(kartaWag(wl));
    karty.forEach(function (k) { kont.appendChild(k); });

    var pasek = el("div", { class: "pasek" }, [
      el("button", { class: "przycisk cichy", id: "dodaj-instrument", text: "+ Kategoria / instrument", onclick: function () { ui.nowyInstr = true; przerysuj(); } })
    ]);
    if (!stan.instrumenty.some(function (i) { return i.typ === "konto"; })) {
      pasek.appendChild(el("button", { class: "przycisk cichy", id: "dodaj-konta", text: "+ IKE, IKZE, PPK", onclick: function () {
        ["IKE", "IKZE", "PPK"].forEach(function (n) { stan.instrumenty.push({ id: noweId("i"), nazwa: n, jedn: "zł", cena: null, cenaData: null, typ: "konto", wartosci: {} }); });
        zapisz(); przerysuj();
      } }));
    }
    kont.appendChild(pasek);
    if (ui.nowyInstr) { kont.appendChild(edytorInstrumentu(null)); }
    kont.appendChild(historia(wl));
    window.F360.kolumny(kont, karty[0] || pasek);
    return kont;
  }

  /* Docelowe udziały (1.7): osobno dla właściciela. Porównanie po wartości, a bez ceny – po wpłatach. */
  function kartaWag(wl) {
    var karta = el("div", { class: "karta", id: "wagi" }, [el("h2", { text: "Docelowe udziały" + (wl ? " – " + wl : "") })]);
    if (wl === undefined) { karta.appendChild(el("p", { class: "notka", text: "Wybierz osobę u góry, aby ustawić i porównać udziały." })); return karta; }
    var wagi = (stan.wagi && stan.wagi[wl]) || {};
    var wart = stan.instrumenty.map(function (i) { var p = portfel(i, wl); return p.wycena ? p.wartosc : p.wydano; });
    var razem = wart.reduce(function (s, v) { return s + v; }, 0);
    var sumaWag = 0;
    stan.instrumenty.forEach(function (ins, n) {
      var cel = wagi[ins.id];
      sumaWag += cel || 0;
      var jest = razem > 0 ? Math.round(wart[n] / razem * 100) : 0;
      var pole = poleKwoty(cel === undefined ? null : cel, function (v) {
        if (!stan.wagi) { stan.wagi = {}; }
        if (!stan.wagi[wl]) { stan.wagi[wl] = {}; }
        if (v === null) { delete stan.wagi[wl][ins.id]; } else { stan.wagi[wl][ins.id] = Math.max(0, Math.min(100, v)); }
        zapisz(); przerysuj();
      }, "Udział %: " + ins.nazwa);
      var blok = el("div", { class: "waga", "data-waga": ins.nazwa }, [
        el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: ins.nazwa }), el("small", { text: "jest " + jest + "%" + (cel !== undefined ? " · cel " + cel + "% · " + (jest === Math.round(cel) ? "zgodnie" : (jest < cel ? "brakuje " : "za dużo o ") + Math.round(Math.abs(cel - jest)) + " pkt") : "") })]), pole])
      ]);
      [["pasek-jest", jest], ["pasek-cel", cel || 0]].forEach(function (b) {
        var tlo = el("div", { class: "waga-tlo" });
        var w = el("div", { class: b[0] });
        w.style.width = Math.min(100, b[1]) + "%";
        tlo.appendChild(w); blok.appendChild(tlo);
      });
      karta.appendChild(blok);
    });
    karta.appendChild(el("p", { class: "notka" + (sumaWag > 0 && Math.abs(sumaWag - 100) > 0.01 ? " przekroczono" : ""), text: "Suma celów: " + zaokragl(sumaWag) + "% (powinno być 100%). Górny pasek: jak jest, dolny: cel." }));
    return karta;
  }

  function kartaInstrumentu(ins, p, wl) {
    var konto = ins.typ === "konto";
    var d = el("details", { class: "kategoria", "data-instr": ins.nazwa });
    if (ui.otwarte["p" + ins.id]) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte["p" + ins.id] = d.open; });
    d.appendChild(el("summary", null, [el("span", { class: "kat-nazwa", text: ins.nazwa }), el("span", { class: "kat-suma", text: zl(p.wycena ? p.wartosc : p.wydano) })]));
    var t = el("div", { class: "kat-tresc" });
    if (!konto) { t.appendChild(wiersz(ins.jedn === "g" ? "Waga" : "Ilość", ilosc(p.ilosc) + " " + ins.jedn, "p-ilosc")); }
    t.appendChild(wiersz("Wpłacono", zl(p.wydano), "p-wydano"));
    if (konto) {
      (wl !== undefined ? [wl] : WLASCICIELE).forEach(function (o) {
        var z = (ins.wartosci || {})[o];
        t.appendChild(el("div", { class: "wiersz" }, [
          el("div", { class: "nazwa" }, [el("span", { text: "Aktualna wartość – " + o }), el("small", { text: z ? "zaktualizowano " + dataPl(z.data) : "wpisz z wyciągu" })]),
          poleKwoty(z ? z.v : null, function (v) {
            if (!ins.wartosci) { ins.wartosci = {}; }
            if (v === null) { delete ins.wartosci[o]; } else { ins.wartosci[o] = { v: v, data: dzisiaj() }; }
            zapisz(); przerysuj();
          }, "Aktualna wartość: " + ins.nazwa + " " + o)
        ]));
      });
    } else {
      t.appendChild(el("div", { class: "wiersz" }, [
        el("div", { class: "nazwa" }, [el("span", { text: "Aktualna cena za " + ins.jedn }), el("small", { text: ins.cenaData ? "zaktualizowano " + dataPl(ins.cenaData) : "wpisz, aby zobaczyć wartość" })]),
        poleKwoty(ins.cena, function (v) { ins.cena = v; ins.cenaData = v === null ? null : dzisiaj(); zapisz(); przerysuj(); }, "Aktualna cena za jednostkę: " + ins.nazwa)
      ]));
    }
    t.appendChild(wiersz("Zysk / strata", p.wycena ? znak(zaokragl(p.wartosc - p.wydano)) : "—", "p-wynik"));
    if (ui.edInstr === ins.id) { t.appendChild(edytorInstrumentu(ins)); }
    else { t.appendChild(el("div", { class: "pasek" }, [el("button", { class: "przycisk cichy", text: "Edytuj", onclick: function () { ui.edInstr = ins.id; ui.otwarte["p" + ins.id] = true; przerysuj(); } })])); }
    d.appendChild(t);
    return d;
  }

  function historia(wl) {
    var karta = el("div", { class: "karta", id: "historia" }, [el("h2", { text: "Zakupy i wpłaty" })]);
    karta.appendChild(el("div", { class: "pasek" }, [el("button", { class: "przycisk", id: "dodaj-zakup", text: "+ Dodaj zakup (także dawny)", onclick: function () { ui.formularz = { tryb: "nowy" }; przerysuj(); } })]));
    if (ui.formularz && ui.formularz.tryb === "nowy" && stan.instrumenty.length) { karta.appendChild(formularzZakupu(null, stan.instrumenty[0].id)); }
    var lista = stan.zakupy.filter(function (w) { return wl === undefined || (w.wlasciciel || "") === wl || !w.wlasciciel; })
      .sort(function (a, b) { return a.data < b.data ? 1 : (a.data > b.data ? -1 : 0); });
    lista.forEach(function (w) {
      if (ui.formularz && ui.formularz.tryb === "edycja" && ui.formularz.id === w.id) { karta.appendChild(formularzZakupu(w, null)); return; }
      var i = instrPoId(w.instr);
      var opis = [dataPl(w.data), i ? i.nazwa : ""];
      if (i && i.typ !== "konto") { opis.push(ilosc(w.ilosc) + " " + i.jedn); }
      opis.push(w.wlasciciel || "BEZ PRZYPISANIA – wybierz ✎");
      if (w.notatka) { opis.push(w.notatka); }
      var nazwa = w.nazwa || (i ? i.nazwa : "Zakup");
      karta.appendChild(el("div", { class: "wiersz wpis" }, [
        el("div", { class: "nazwa" }, [el("span", { text: nazwa }), el("small", { text: opis.join(" · ") })]),
        el("strong", { text: zl(w.kwota) }),
        el("button", { class: "usun", "aria-label": "Edytuj: " + nazwa + " " + dataPl(w.data), text: "✎", onclick: function () { ui.formularz = { tryb: "edycja", id: w.id }; przerysuj(); } })
      ]));
    });
    if (!lista.length) { karta.appendChild(el("div", { class: "puste", text: "Brak zakupów." })); }
    return karta;
  }

  window.F360 = window.F360 || {};
  /* Dla okna Podsumowanie: zakupy w miesiącu, a gdy ich brak dla instrumentu – plan miesiąca. Tylko odczyt. */
  function podsumowanie(y, m) {
    var wynik = { suma: 0, kupiono: 0, plan: 0, instrumenty: [] };
    stan.instrumenty.forEach(function (i) {
      var rz = suma(zakupyInstr(i, y, m).filter(function (w) { return !w.zDzieci; })); /* z konta dzieci – nie z dochodu */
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
      if (p.wycena) { wartosc += p.wartosc; if (p.ilosc > 0 || i.typ === "konto") { sa = true; } } else if (p.ilosc > 0 || p.wydano > 0) { brak = true; }
    });
    return { wydano: zaokragl(wydano), wartosc: sa && !brak ? zaokragl(wartosc) : null };
  }

  /* Przeniesienie nadwyżki z konta dzieci. */
  function dodajZDzieci(instrId, wlasciciel, data, kwota, il) {
    var i = instrPoId(instrId);
    var z = { id: noweId("z"), instr: instrId, data: data, ilosc: il || 0, cena: il ? zaokragl(kwota / il) : null, kwota: kwota, notatka: "z konta dzieci", wlasciciel: wlasciciel, nazwa: i.nazwa, zDzieci: true };
    stan.zakupy.push(z); zapisz();
    return z.id;
  }
  function usunZakupy(ids) { stan.zakupy = stan.zakupy.filter(function (w) { return ids.indexOf(w.id) < 0; }); zapisz(); }
  function instrumentyLista() { return stan.instrumenty.map(function (i) { return { id: i.id, nazwa: i.nazwa, konto: i.typ === "konto" }; }); }

  /* Dla Podsumowania: instrumenty w miesiącu (plan i zakupy) oraz zapis planu. */
  function instrumentyMiesiaca(y, m) {
    return stan.instrumenty.map(function (i) {
      return { id: i.id, nazwa: i.nazwa, plan: planMies(i, y, m), fakt: suma(zakupyInstr(i, y, m).filter(function (w) { return !w.zDzieci; })) };
    });
  }
  function ustawPlanKwote(y, m, id, v) { var i = instrPoId(id); if (i) { ustawPlanMies(i, y, m, v); zapisz(); } }

  window.F360.inwestycje = { instrumentyMiesiaca: instrumentyMiesiaca, ustawPlanKwote: ustawPlanKwote, dodajZDzieci: dodajZDzieci, usunZakupy: usunZakupy, instrumentyLista: instrumentyLista, montuj: function (k, opcje) { kontener = k; tylkoMiesiac = !!(opcje && opcje.tylkoMiesiac); wczytajCzas(); przerysuj(); }, podsumowanie: podsumowanie, stanPortfela: stanPortfela };
})();
