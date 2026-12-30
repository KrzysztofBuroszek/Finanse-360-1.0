(function () {
  "use strict";

  /* Zaplanowane dzieci (1.7). Własny magazyn. Na konto wpływają stałe wpływy; gdy brakuje – dopłata ze Wspólnego.
     Nadwyżkę można przenieść do portfela Heli i Wojtka. */
  var KLUCZ = "f360_dzieci_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var OD_ROKU = 2027; /* konto dzieci i przenoszenie z Zaplanowanych: od tego roku */
  var teraz = new Date();
  var ui = { widok: "miesiac", rok: teraz.getFullYear(), miesiac: teraz.getMonth(), dodaj: false, edycja: null, przenies: false };
  var stan = wczytaj();
  var kontener = null;
  var licznik = 0;

  function wczytaj() {
    var s = null;
    try { s = JSON.parse(window.localStorage.getItem(KLUCZ) || "null"); } catch (e) { s = null; }
    s = s && typeof s === "object" ? s : {};
    ["wydatki", "kategorie", "korekty", "przeniesienia"].forEach(function (k) { if (!s[k]) { s[k] = []; } });
    ["wplywy", "saldoPocz"].forEach(function (k) { if (!s[k]) { s[k] = {}; } });
    return s;
  }
  function zapisz() { try { window.localStorage.setItem(KLUCZ, JSON.stringify(stan)); } catch (e) { /* tryb prywatny */ } }
  function noweId(p) { licznik++; return p + Date.now().toString(36) + licznik.toString(36); }
  function zaokragl(n) { return Math.round(n * 100) / 100; }
  function liczba(t) { t = String(t).replace(/\s/g, "").replace(",", "."); if (t === "") { return null; } var n = parseFloat(t); return isNaN(n) ? null : n; }
  function zl(n) {
    var r = zaokragl(n); var u = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: u, maximumFractionDigits: 2 }) + " zł";
  }
  function el(tag, atr, dzieci) {
    var e = document.createElement(tag);
    Object.keys(atr || {}).forEach(function (k) {
      if (k === "class") { e.className = atr[k]; }
      else if (k === "text") { e.textContent = atr[k]; }
      else if (k.indexOf("on") === 0) { e.addEventListener(k.slice(2), atr[k]); }
      else { e.setAttribute(k, atr[k]); }
    });
    (dzieci || []).forEach(function (d) { if (d) { e.appendChild(d); } });
    return e;
  }
  function pole(wartosc, etykieta, onZmiana) {
    var i = el("input", { type: "text", inputmode: "decimal", class: "kwota", placeholder: "0", "aria-label": etykieta });
    if (wartosc !== null && wartosc !== undefined) { i.value = String(wartosc).replace(".", ","); }
    if (onZmiana) { i.addEventListener("change", function () { onZmiana(liczba(i.value)); }); }
    return i;
  }
  function tekst(wartosc, etykieta) { var i = el("input", { type: "text", placeholder: etykieta, "aria-label": etykieta }); i.value = wartosc || ""; return i; }
  function wiersz(nazwa, prawa, klasa, opis) {
    return el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: nazwa }), opis ? el("small", { text: opis }) : null]),
      typeof prawa === "string" ? el("strong", { class: klasa || "", text: prawa }) : prawa]);
  }
  function przycisk(t, klasa, f) { return el("button", { class: "przycisk " + (klasa || ""), text: t, onclick: f }); }

  /* ---------- obliczenia ---------- */

  function wplywyRoku(y) {
    if (stan.wplywy[y]) { return stan.wplywy[y]; }
    var lata = Object.keys(stan.wplywy).map(Number).filter(function (r) { return r < y; }).sort();
    return lata.length ? stan.wplywy[lata[lata.length - 1]] : [{ nazwa: "Wpływ 1", kwota: 0 }, { nazwa: "Wpływ 2", kwota: 0 }];
  }
  function sumaWplywow(y) { return zaokragl(wplywyRoku(y).reduce(function (s, w) { return s + (w.kwota || 0); }, 0)); }
  function wystapienia(y, m) {
    var l = [];
    stan.wydatki.forEach(function (w) { w.wyst.forEach(function (o) { if (o.rok === y && o.m === m) { l.push({ w: w, o: o }); } }); });
    return l;
  }
  function pierwszyRok() {
    var lata = Object.keys(stan.wplywy).concat(Object.keys(stan.saldoPocz)).map(Number);
    stan.wydatki.forEach(function (w) { w.wyst.forEach(function (o) { lata.push(o.rok); }); });
    return lata.length ? Math.max(OD_ROKU, Math.min.apply(null, lata)) : null;
  }
  /* Miesiące od pierwszego roku z danymi do końca roku „doRoku”. */
  function przebieg(doRoku) {
    var wynik = {};
    var od = pierwszyRok();
    if (od === null) { return wynik; }
    var saldo = 0;
    for (var y = od; y <= doRoku; y++) {
      if (stan.saldoPocz[y] !== undefined && stan.saldoPocz[y] !== null) { saldo = stan.saldoPocz[y]; }
      for (var m = 0; m < 12; m++) {
        var wyd = 0; wystapienia(y, m).forEach(function (x) { wyd += x.o.wyk !== null ? x.o.wyk : x.o.kwota; });
        var kor = 0; stan.korekty.forEach(function (k) { if (k.rok === y && k.m === m) { kor += k.kwota; } });
        var prz = 0; stan.przeniesienia.forEach(function (p) { if (p.rok === y && p.m === m) { prz += p.hela + p.wojtek; } });
        var pocz = saldo;
        var wpl = sumaWplywow(y);
        var przed = zaokragl(pocz + wpl + kor - wyd - prz);
        var doplata = przed < 0 ? -przed : 0;
        saldo = zaokragl(przed + doplata);
        wynik[y * 12 + m] = { pocz: pocz, wplywy: wpl, wydatki: zaokragl(wyd), korekty: zaokragl(kor), przeniesione: zaokragl(prz), doplata: zaokragl(doplata), saldo: saldo };
      }
    }
    return wynik;
  }
  function pusty(y) { var w = sumaWplywow(y); return { pocz: 0, wplywy: w, wydatki: 0, korekty: 0, przeniesione: 0, doplata: 0, saldo: 0 }; }
  function miesiacDane(y, m) { return przebieg(y)[y * 12 + m] || pusty(y); }
  /* Ile można przenieść: najniższe saldo od wybranego miesiąca przez kolejne 12 miesięcy. */
  function bezpieczne(y, m) {
    var p = przebieg(y + 1); var k = y * 12 + m;
    if (!p[k]) { return 0; }
    var min = p[k].saldo;
    for (var i = k; i <= k + 12; i++) { if (p[i]) { min = Math.min(min, p[i].saldo); } }
    return Math.max(0, zaokragl(min));
  }

  /* ---------- widoki ---------- */

  function nawig(tytul, wstecz, dalej) {
    return el("div", { class: "nawig" }, [el("button", { "aria-label": "Poprzedni", text: "‹", onclick: wstecz }), el("div", { class: "tytul", text: tytul }), el("button", { "aria-label": "Następny", text: "›", onclick: dalej })]);
  }

  function przerysuj() {
    if (ui.rok < OD_ROKU) { ui.rok = OD_ROKU; ui.miesiac = 0; }
    window.F360.czas = { rok: ui.rok, miesiac: ui.miesiac };
    kontener.innerHTML = "";
    kontener.appendChild(el("div", { class: "zakladki" }, [["miesiac", "Miesiąc"], ["rok", "Rok"], ["plan", "Ustawienia konta"]].map(function (w) {
      return el("button", { class: ui.widok === w[0] ? "aktywna" : "", "data-widok": w[0], text: w[1], onclick: function () { ui.widok = w[0]; ui.dodaj = false; ui.edycja = null; ui.przenies = false; przerysuj(); } });
    })));
    kontener.appendChild(ui.widok === "miesiac" ? widokMiesiaca() : (ui.widok === "rok" ? widokRoku() : widokUstawien()));
  }

  function widokMiesiaca() {
    var y = ui.rok, m = ui.miesiac, d = miesiacDane(y, m);
    var kont = el("div");
    kont.appendChild(nawig(MIESIACE[m] + " " + y,
      function () { if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; } ui.edycja = null; ui.przenies = false; przerysuj(); },
      function () { if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; } ui.edycja = null; ui.przenies = false; przerysuj(); }));
    kont.appendChild(el("div", { class: "karta", id: "dzieci-saldo" }, [
      wiersz("Saldo z poprzedniego miesiąca", zl(d.pocz), "dz-pocz"),
      wiersz("Stałe wpływy", zl(d.wplywy), "dz-wplywy"),
      d.korekty ? wiersz("Korekty", zl(d.korekty)) : null,
      wiersz("Wydatki", zl(d.wydatki), "dz-wydatki"),
      d.przeniesione ? wiersz("Przeniesione do portfela", zl(d.przeniesione), "dz-przen") : null,
      wiersz("Dopłać ze wspólnego", zl(d.doplata), "dz-doplata"),
      wiersz("Saldo na koniec miesiąca", zl(d.saldo), "dz-saldo")
    ]));
    if (!sumaWplywow(y)) { kont.appendChild(el("p", { class: "notka", text: "Wpisz stałe wpływy w zakładce „Ustawienia konta”." })); }

    kont.appendChild(el("div", { class: "pasek" }, [przycisk("+ Dodaj wydatek", "dz-dodaj", function () { ui.dodaj = true; ui.edycja = null; przerysuj(); })]));
    if (ui.dodaj) { kont.appendChild(formularz()); }
    var lista = el("div", { class: "karta", id: "dzieci-wydatki" }, [el("h2", { text: "Wydatki w miesiącu" })]);
    var l = wystapienia(y, m);
    if (!l.length) { lista.appendChild(el("div", { class: "puste", text: "Brak wydatków." })); }
    l.forEach(function (x) {
      var kat = stan.kategorie.filter(function (k) { return k.id === x.w.kat; })[0];
      var opis = [kat ? kat.nazwa : "", x.w.notatka, x.o.wyk !== null ? "wykonane (plan " + zl(x.o.kwota) + ")" : ""].filter(Boolean).join(" · ");
      lista.appendChild(el("div", { class: "wiersz wpis" }, [
        el("div", { class: "nazwa" }, [el("span", { text: x.w.nazwa }), el("small", { text: opis })]),
        el("strong", { text: zl(x.o.wyk !== null ? x.o.wyk : x.o.kwota) }),
        przycisk(x.o.wyk === null ? "Wykonane" : "Cofnij", "cichy dz-wyk", function () { x.o.wyk = x.o.wyk === null ? x.o.kwota : null; zapisz(); przerysuj(); }),
        el("button", { class: "usun", "aria-label": "Edytuj " + x.w.nazwa, text: "✎", onclick: function () { ui.edycja = x.w.id; ui.dodaj = false; przerysuj(); } })
      ]));
      if (ui.edycja === x.w.id) { lista.appendChild(edytor(x)); }
    });
    kont.appendChild(lista);
    kont.appendChild(kartaPrzeniesienia(y, m));
    if (window.F360.kolumny) { window.F360.kolumny(kont, lista); }
    return kont;
  }

  function edytor(x) {
    var nazwa = tekst(x.w.nazwa, "Nazwa");
    var plan = pole(x.o.kwota, "Kwota planowana");
    var wyk = x.o.wyk !== null ? pole(x.o.wyk, "Kwota wykonana") : null;
    return el("div", { class: "edytor" }, [
      nazwa, wiersz("Kwota planowana (tylko ten miesiąc)", plan), wyk ? wiersz("Kwota wykonana", wyk) : null,
      el("div", { class: "pasek" }, [
        przycisk("Zapisz", "dz-zapisz", function () {
          var v = liczba(plan.value); if (v === null || v < 0) { plan.focus(); return; }
          if (nazwa.value.trim()) { x.w.nazwa = nazwa.value.trim(); }
          x.o.kwota = v;
          if (wyk) { var v2 = liczba(wyk.value); if (v2 !== null && v2 >= 0) { x.o.wyk = v2; } }
          ui.edycja = null; zapisz(); przerysuj();
        }),
        przycisk("Usuń z tego miesiąca", "cichy", function () {
          if (!window.confirm("Usunąć „" + x.w.nazwa + "” z tego miesiąca?")) { return; }
          x.w.wyst = x.w.wyst.filter(function (o) { return o !== x.o; });
          if (!x.w.wyst.length) { stan.wydatki = stan.wydatki.filter(function (w) { return w !== x.w; }); }
          ui.edycja = null; zapisz(); przerysuj();
        }),
        przycisk("Anuluj", "cichy", function () { ui.edycja = null; przerysuj(); })
      ])
    ]);
  }

  function formularz() {
    var y = ui.rok;
    var nazwa = tekst("", "Nazwa wydatku");
    var kwota = pole(null, "Kwota");
    var kat = tekst("", "Kategoria (opcjonalnie)");
    var notatka = tekst("", "Notatka (opcjonalnie)");
    var zazn = {}; zazn[ui.miesiac] = true;
    var chipy = el("div", { class: "chipy" });
    MIESIACE.forEach(function (n, i) {
      var cb = el("input", { type: "checkbox", "aria-label": "Miesiąc " + n });
      cb.checked = !!zazn[i];
      cb.addEventListener("change", function () { zazn[i] = cb.checked; });
      chipy.appendChild(el("label", { class: "chip" }, [cb, el("span", { text: n.slice(0, 3) })]));
    });
    var kom = el("p", { class: "notka" });
    return el("div", { class: "edytor", id: "dz-formularz" }, [
      nazwa, kwota, kat, notatka, el("label", { class: "etykieta", text: "Miesiące roku " + y }), chipy, kom,
      el("div", { class: "pasek" }, [
        przycisk("Dodaj", "dz-zatwierdz", function () {
          var n = nazwa.value.trim(), k = liczba(kwota.value);
          var mies = []; for (var i = 0; i < 12; i++) { if (zazn[i]) { mies.push(i); } }
          if (!n) { nazwa.focus(); return; }
          if (k === null || k < 0) { kwota.focus(); return; }
          if (!mies.length) { kom.textContent = "Zaznacz co najmniej jeden miesiąc."; return; }
          var kid = "", kn = kat.value.trim();
          if (kn) {
            var jest = stan.kategorie.filter(function (z) { return z.nazwa.toLowerCase() === kn.toLowerCase(); })[0];
            if (!jest) { jest = { id: noweId("dk"), nazwa: kn }; stan.kategorie.push(jest); }
            kid = jest.id;
          }
          stan.wydatki.push({ id: noweId("dw"), nazwa: n, kat: kid, notatka: notatka.value.trim(), wyst: mies.map(function (mm) { return { rok: y, m: mm, kwota: k, wyk: null }; }) });
          ui.dodaj = false; zapisz(); przerysuj();
        }),
        przycisk("Anuluj", "cichy", function () { ui.dodaj = false; przerysuj(); })
      ])
    ]);
  }

  function kartaPrzeniesienia(y, m) {
    var karta = el("div", { class: "karta", id: "dzieci-portfel" }, [el("h2", { text: "Nadwyżka na inwestycje" })]);
    var przyszly = y * 12 + m > teraz.getFullYear() * 12 + teraz.getMonth();
    var ile = bezpieczne(y, m);
    karta.appendChild(wiersz("Można bezpiecznie przenieść", zl(ile), "dz-bezpieczne", "tyle zostaje po wydatkach z 12 kolejnych miesięcy"));
    stan.przeniesienia.filter(function (p) { return p.rok === y && p.m === m; }).forEach(function (p) {
      karta.appendChild(el("div", { class: "wiersz wpis" }, [
        el("div", { class: "nazwa" }, [el("span", { text: "Przeniesione" }), el("small", { text: "Hela " + zl(p.hela) + " · Wojtek " + zl(p.wojtek) })]),
        przycisk("Cofnij", "cichy dz-cofnij", function () {
          if (!window.confirm("Cofnąć przeniesienie? Znikną też te zakupy w Inwestycjach.")) { return; }
          window.F360.inwestycje.usunZakupy(p.zakupy);
          stan.przeniesienia = stan.przeniesienia.filter(function (z) { return z !== p; });
          zapisz(); przerysuj();
        })
      ]));
    });
    if (przyszly) { karta.appendChild(el("p", { class: "notka", text: "Przenosić można w bieżącym lub minionym miesiącu." })); return karta; }
    if (!ui.przenies) { karta.appendChild(el("div", { class: "pasek" }, [przycisk("Przenieś do portfela", "dz-przenies", function () { ui.przenies = true; przerysuj(); })])); return karta; }

    var instr = window.F360.inwestycje.instrumentyLista();
    var sel = el("select", { "aria-label": "Instrument" });
    instr.forEach(function (i) { sel.appendChild(el("option", { value: i.id, text: i.nazwa })); });
    var pol = Math.floor(ile / 2 * 100) / 100;
    var kh = pole(pol, "Kwota Hela"), kw = pole(zaokragl(ile - pol), "Kwota Wojtek");
    var ih = pole(null, "Ilość Hela"), iw = pole(null, "Ilość Wojtek");
    var rih = wiersz("Ilość / waga – Hela", ih), riw = wiersz("Ilość / waga – Wojtek", iw);
    function wybrany() { return instr.filter(function (i) { return i.id === sel.value; })[0]; }
    function dopasuj() { var i = wybrany(); rih.hidden = riw.hidden = !i || i.konto; }
    sel.addEventListener("change", dopasuj); dopasuj();
    var kom = el("p", { class: "notka" });
    karta.appendChild(el("div", { class: "edytor" }, [
      wiersz("Instrument", sel), wiersz("Kwota – Hela", kh), rih, wiersz("Kwota – Wojtek", kw), riw, kom,
      el("div", { class: "pasek" }, [
        przycisk("Zapisz przeniesienie", "dz-zapisz-przen", function () {
          var i = wybrany(), a = liczba(kh.value) || 0, b = liczba(kw.value) || 0;
          if (!i || a < 0 || b < 0 || a + b <= 0) { kom.textContent = "Wpisz kwoty większe od zera."; return; }
          var qa = i.konto ? 0 : liczba(ih.value), qb = i.konto ? 0 : liczba(iw.value);
          if (!i.konto && ((a > 0 && !(qa > 0)) || (b > 0 && !(qb > 0)))) { kom.textContent = "Wpisz kupioną ilość lub wagę."; return; }
          if (a + b > ile + 0.004 && !window.confirm("To więcej niż bezpieczna kwota (" + zl(ile) + "). Przenieść mimo to?")) { return; }
          var teraz_ = new Date();
          var dzien = y === teraz_.getFullYear() && m === teraz_.getMonth() ? teraz_.getDate() : 1;
          var data = y + "-" + (m < 9 ? "0" : "") + (m + 1) + "-" + (dzien < 10 ? "0" : "") + dzien;
          var ids = [];
          if (a > 0) { ids.push(window.F360.inwestycje.dodajZDzieci(i.id, "Hela", data, a, qa)); }
          if (b > 0) { ids.push(window.F360.inwestycje.dodajZDzieci(i.id, "Wojtek", data, b, qb)); }
          stan.przeniesienia.push({ id: noweId("dp"), rok: y, m: m, hela: a, wojtek: b, zakupy: ids });
          ui.przenies = false; zapisz(); przerysuj();
        }),
        przycisk("Anuluj", "cichy", function () { ui.przenies = false; przerysuj(); })
      ])
    ]));
    return karta;
  }

  function widokRoku() {
    var y = ui.rok, p = przebieg(y);
    var kont = el("div");
    kont.appendChild(nawig("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    var karta = el("div", { class: "karta", id: "dzieci-rok" });
    MIESIACE.forEach(function (n, m) {
      var d = p[y * 12 + m] || pusty(y);
      karta.appendChild(el("button", { class: "wiersz dz-mies", onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); } }, [
        el("span", { class: "nazwa" }, [el("span", { text: n }), el("small", { text: "wpływy " + zl(d.wplywy) + " · wydatki " + zl(d.wydatki) + (d.doplata ? " · dopłata " + zl(d.doplata) : "") })]),
        el("strong", { text: zl(d.saldo) })
      ]));
    });
    kont.appendChild(karta);
    return kont;
  }

  function widokUstawien() {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawig("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    var w = wplywyRoku(y).map(function (x) { return { nazwa: x.nazwa, kwota: x.kwota }; });
    var karta = el("div", { class: "karta", id: "dzieci-wplywy" }, [el("h2", { text: "Stałe wpływy (co miesiąc)" })]);
    w.forEach(function (x, i) {
      var n = tekst(x.nazwa, "Nazwa wpływu " + (i + 1));
      n.addEventListener("change", function () { x.nazwa = n.value.trim() || x.nazwa; stan.wplywy[y] = w; zapisz(); });
      karta.appendChild(el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [n]), pole(x.kwota || null, "Kwota wpływu " + (i + 1), function (v) { x.kwota = v || 0; stan.wplywy[y] = w; zapisz(); przerysuj(); })]));
    });
    kont.appendChild(karta);
    kont.appendChild(el("div", { class: "karta" }, [
      wiersz("Saldo konta na 1 stycznia " + y, pole(stan.saldoPocz[y], "Saldo początkowe", function (v) { if (v === null) { delete stan.saldoPocz[y]; } else { stan.saldoPocz[y] = v; } zapisz(); przerysuj(); }), "", "puste = przechodzi z poprzedniego roku")
    ]));
    kont.appendChild(kartaPrzenoszenia());
    return kont;
  }

  function kartaPrzenoszenia() {
    var karta = el("div", { class: "karta", id: "dzieci-przenies" }, [el("h2", { text: "Wydatki dzieci z Zaplanowanych" })]);
    var z = window.F360.zaplanowane;
    var lista = z.kategorieDzieci(OD_ROKU);
    if (lista.length) {
      lista.forEach(function (x) { karta.appendChild(wiersz(x.nazwa, zl(x.suma), "", x.kategoria + " · " + x.ile + " mies. od " + OD_ROKU)); });
      karta.appendChild(el("div", { class: "pasek" }, [przycisk("Przenieś do dzieci (od " + OD_ROKU + ")", "dz-przenies-zapl", function () {
        if (!window.confirm("Przenieść " + lista.length + " wydatków (od " + OD_ROKU + ") do Zaplanowanych dzieci? Lata wcześniejsze zostają bez zmian.")) { return; }
        var wyjete = z.wyjmijDzieci(OD_ROKU);
        wyjete.kategorie.forEach(function (k) { if (!stan.kategorie.some(function (a) { return a.id === k.id; })) { stan.kategorie.push(k); } });
        wyjete.wydatki.forEach(function (w) { w.zZaplanowanych = true; stan.wydatki.push(w); });
        ui.rok = OD_ROKU; zapisz(); przerysuj();
      })]));
    } else {
      karta.appendChild(el("p", { class: "notka", text: "Brak wydatków do przeniesienia (kategorie z „konta dzieci” w nazwie, od " + OD_ROKU + ")." }));
    }
    var przeniesione = stan.wydatki.filter(function (w) { return w.zZaplanowanych; });
    if (przeniesione.length) {
      karta.appendChild(el("div", { class: "pasek" }, [przycisk("Cofnij przeniesienie (" + przeniesione.length + ")", "cichy dz-cofnij-zapl", function () {
        if (!window.confirm("Przenieść te wydatki z powrotem do Zaplanowanych?")) { return; }
        z.oddajDzieci(przeniesione, stan.kategorie);
        stan.wydatki = stan.wydatki.filter(function (w) { return !w.zZaplanowanych; });
        zapisz(); przerysuj();
      })]));
    }
    return karta;
  }

  window.F360 = window.F360 || {};
  window.F360.dzieci = {
    /* Dla Bank/konta, Dochodów i Podsumowania (tylko odczyt). Konto działa od 2027. */
    /* Stan na 1 stycznia 2027: ta sama liczba co w „Ustawieniach konta”. */
    saldoStart: function () { var v = stan.saldoPocz[OD_ROKU]; return typeof v === "number" ? v : null; },
    ustawSaldoStart: function (v) { if (v === null) { delete stan.saldoPocz[OD_ROKU]; } else { stan.saldoPocz[OD_ROKU] = v; } zapisz(); },
    przeplyw: function (y, m) {
      var r = { wplywy: 0, korekty: 0, wykonane: 0, przeniesione: 0, doplata: 0 };
      if (y < OD_ROKU) { return r; }
      var d = miesiacDane(y, m);
      wystapienia(y, m).forEach(function (x) { if (x.o.wyk !== null) { r.wykonane += x.o.wyk; } });
      r.wplywy = d.wplywy; r.korekty = d.korekty; r.przeniesione = d.przeniesione; r.doplata = d.doplata; r.wykonane = zaokragl(r.wykonane);
      return r;
    },
    montuj: function (k) {
      kontener = k;
      var c = window.F360.czas;
      if (c && typeof c.rok === "number") { ui.rok = c.rok; ui.miesiac = c.miesiac; }
      przerysuj();
    }
  };
})();
