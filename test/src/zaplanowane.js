(function () {
  "use strict";
  var tabelaRoku = window.F360.tabela;

  /* ---------- kalkulator wpłat ---------- */
  /* Czysty kalkulator wpłat (bez DOM). Używany przez okno Zaplanowane i testowany osobno.
     wej: { S0, Send, e[12] wydatki, c[12] korekty, stala[12] (liczba albo null = miesiąc wolny), limit[12] (liczba albo null) }
     wyj: { wyliczona[12] (dla miesięcy wolnych, dla stałych null) } */
  function liczWplaty(wej) {
    var S0 = wej.S0, Send = wej.Send, e = wej.e, c = wej.c, limit = wej.limit;
    var stala = wej.stala.slice();
    var EPS = 1e-9;

    function jedenPrzebieg() {
      var wolne = [];
      var m;
      for (m = 0; m < 12; m++) { if (stala[m] === null) { wolne.push(m); } }
      /* wymagane skumulowane wpłaty z wolnych miesięcy */
      var bez = S0; var N = [];
      var sumaStalych = 0;
      for (m = 0; m < 12; m++) {
        var s = stala[m] !== null ? stala[m] : 0;
        sumaStalych += s;
        bez += s + c[m] - e[m];
        N.push(Math.max(0, -bez));
      }
      var T = Send - S0 - sumaStalych;
      for (m = 0; m < 12; m++) { T -= (c[m] - e[m]); }
      var n = wolne.length;
      var wynik = [];
      for (m = 0; m < 12; m++) { wynik.push(null); }
      if (n === 0) { return { wynik: wynik, wolne: wolne }; }
      /* bariera przy k-tym wolnym miesiącu: max N od niego do przed następnym wolnym */
      var bar = [];
      for (var k = 0; k < n; k++) {
        var od = wolne[k];
        var doM = k + 1 < n ? wolne[k + 1] - 1 : 11;
        var b = 0;
        for (m = od; m <= doM; m++) { b = Math.max(b, N[m]); }
        bar.push(b);
      }
      var Tk = Math.max(T, 0);
      bar.forEach(function (b) { Tk = Math.max(Tk, b); });
      /* najmniejsza wklęsła majoranta punktów (0,0), (k+1,bar[k]), (n,Tk) */
      var pts = [[0, 0]];
      for (k = 0; k < n - 1; k++) { pts.push([k + 1, bar[k]]); }
      pts.push([n, Tk]);
      var hull = [];
      pts.forEach(function (p) {
        while (hull.length >= 2) {
          var a = hull[hull.length - 2]; var b2 = hull[hull.length - 1];
          var cross = (b2[0] - a[0]) * (p[1] - a[1]) - (b2[1] - a[1]) * (p[0] - a[0]);
          if (cross >= -EPS) { hull.pop(); } else { break; }
        }
        hull.push(p);
      });
      function wartosc(x) {
        for (var i = 0; i + 1 < hull.length; i++) {
          if (x >= hull[i][0] - EPS && x <= hull[i + 1][0] + EPS) {
            var dx = hull[i + 1][0] - hull[i][0];
            return hull[i][1] + (hull[i + 1][1] - hull[i][1]) * (dx === 0 ? 0 : (x - hull[i][0]) / dx);
          }
        }
        return Tk;
      }
      for (k = 0; k < n; k++) {
        var p = wartosc(k + 1) - wartosc(k);
        p = Math.max(0, Math.ceil(p - 1e-6));
        wynik[wolne[k]] = p;
      }
      return { wynik: wynik, wolne: wolne };
    }

    var wyliczona;
    for (var iter = 0; iter < 14; iter++) {
      var r = jedenPrzebieg();
      wyliczona = r.wynik;
      var naruszenie = -1;
      for (var m2 = 0; m2 < 12; m2++) {
        if (wyliczona[m2] !== null && limit[m2] !== null && wyliczona[m2] > limit[m2] + 1e-9) { naruszenie = m2; break; }
      }
      if (naruszenie < 0) { break; }
      stala[naruszenie] = limit[naruszenie];
    }
    /* miesiące zamknięte limitem zostają z wartością limitu */
    for (var m3 = 0; m3 < 12; m3++) {
      if (wej.stala[m3] === null && stala[m3] !== null) { wyliczona[m3] = stala[m3]; }
    }
    return { wyliczona: wyliczona };
  }

  /* ---------- dane ---------- */

  var KLUCZ = "f360_zaplanowane_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var teraz = new Date();
  var ui = {
    tryb: "real", widok: "miesiac", rok: teraz.getFullYear(), miesiac: teraz.getMonth(),
    otwarte: {}, lista: { tekst: "", podglad: null, komunikat: "" }, formularz: null, inna: null, korekta: false, nowaKat: false, wartosciForm: null
  };
  var stan = wczytaj();
  var kontener = null;
  var licznik = 0;

  function domyslny() {
    return { kategorie: [{ id: "inne", nazwa: "Inne" }], wydatki: [], lata: {} };
  }

  function wczytaj() {
    try {
      var t = window.localStorage.getItem(KLUCZ);
      if (t) {
        var o = JSON.parse(t);
        if (o && o.kategorie && o.wydatki && o.lata) { return o; }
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

  function rokDane(y) {
    if (!stan.lata[y]) {
      var w = [];
      for (var i = 0; i < 12; i++) { w.push({ zatw: null, zabl: false, wplacona: null }); }
      stan.lata[y] = { saldoPocz: null, saldoKoniec: null, wplaty: w, korekty: [] };
    }
    return stan.lata[y];
  }

  function zaokragl(n) { return Math.round(n * 100) / 100; }

  /* wystąpienia wydatków (nie zarchiwizowanych) w miesiącu */
  function wystapienia(y, m) {
    var lista = [];
    stan.wydatki.forEach(function (w) {
      if (w.archiwum) { return; }
      w.wyst.forEach(function (o, idx) { if (o.rok === y && o.m === m) { lista.push({ w: w, o: o, idx: idx }); } });
    });
    return lista;
  }

  function wydatkiMiesiaca(y, m) {
    var s = 0;
    wystapienia(y, m).forEach(function (x) { s += x.o.wyk !== null ? x.o.wyk : x.o.kwota; });
    return zaokragl(s);
  }

  function korektyMiesiaca(y, m) {
    var s = 0;
    rokDane(y).korekty.forEach(function (k) { if (k.m === m) { s += k.kwota; } });
    return zaokragl(s);
  }

  function limit(y, m) {
    var d = window.F360 && window.F360.dochody;
    if (!d || !d.limitZaplanowane) { return null; }
    return d.limitZaplanowane(y, m);
  }

  var glebokosc = 0;
  /* Czy rok ma cokolwiek do policzenia: zapisane wpłaty albo wydatki. */
  function maDane(y) {
    return !!stan.lata[y] || stan.wydatki.some(function (w) { return !w.archiwum && w.wyst.some(function (o) { return o.rok === y; }); });
  }
  function saldoPoczatkowe(y) {
    var d = rokDane(y);
    if (d.saldoPocz !== null) { return d.saldoPocz; }
    if (maDane(y - 1) && glebokosc < 6) {
      glebokosc++;
      var w = oblicz(y - 1).saldo[11];
      glebokosc--;
      return zaokragl(w);
    }
    return 0;
  }

  /* pełne obliczenie roku: wyliczone wpłaty, wpłaty obowiązujące, salda, statusy */
  function oblicz(y) {
    var d = rokDane(y);
    var S0 = saldoPoczatkowe(y);
    var Send = d.saldoKoniec !== null ? d.saldoKoniec : S0;
    var e = []; var c = []; var stala = []; var lim = [];
    for (var m = 0; m < 12; m++) {
      e.push(wydatkiMiesiaca(y, m)); c.push(korektyMiesiaca(y, m));
      var w = d.wplaty[m];
      stala.push(w.wplacona !== null ? w.wplacona : (w.zabl ? (w.zatw !== null ? w.zatw : 0) : null));
      lim.push(limit(y, m));
    }
    var wyl = liczWplaty({ S0: S0, Send: Send, e: e, c: c, stala: stala, limit: lim }).wyliczona;
    var wplata = []; var saldo = []; var status = []; var b = S0;
    for (m = 0; m < 12; m++) {
      var wp;
      if (d.wplaty[m].wplacona !== null) { wp = d.wplaty[m].wplacona; }
      else if (d.wplaty[m].zabl) { wp = d.wplaty[m].zatw !== null ? d.wplaty[m].zatw : 0; }
      else if (d.wplaty[m].zatw !== null) { wp = d.wplaty[m].zatw; }
      else { wp = wyl[m] !== null ? wyl[m] : 0; }
      wplata.push(wp);
      b = zaokragl(b + wp + c[m] - e[m]);
      saldo.push(b);
    }
    for (m = 0; m < 12; m++) {
      var brak = 0;
      if (saldo[m] < -0.005) { brak = Math.max(brak, -saldo[m]); }
      if (lim[m] !== null && wplata[m] > lim[m] + 0.005) { brak = Math.max(brak, wplata[m] - lim[m]); }
      if (m === 11 && saldo[11] < Send - 0.005) { brak = Math.max(brak, Send - saldo[11]); }
      var aktywny = e[m] !== 0 || c[m] !== 0 || wplata[m] !== 0;
      status.push(brak > 0 ? { typ: "niedobor", kwota: zaokragl(brak) } : (aktywny ? { typ: "ok", kwota: 0 } : { typ: "brak", kwota: 0 }));
    }
    return { S0: S0, Send: Send, e: e, c: c, wyliczona: wyl, wplata: wplata, saldo: saldo, status: status, limit: lim };
  }

  function poprzednieSaldo(o, m) { return m === 0 ? o.S0 : o.saldo[m - 1]; }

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

  function poleTekstu(wartosc, etykieta) {
    var i = el("input", { type: "text", "aria-label": etykieta, placeholder: etykieta });
    i.value = wartosc || "";
    return i;
  }

  function statusEl(s) {
    if (s.typ === "niedobor") { return el("span", { class: "status niedobor-st", text: "niedobór " + zl(s.kwota) }); }
    if (s.typ === "ok") { return el("span", { class: "status ok-st", text: "OK" }); }
    return null;
  }

  function nazwaKategorii(id) {
    for (var i = 0; i < stan.kategorie.length; i++) { if (stan.kategorie[i].id === id) { return stan.kategorie[i].nazwa; } }
    return "Inne";
  }

  /* ---------- szkielet ---------- */

  var zewnetrznyTryb = false;

  /* Przełączenie trybu: pierwszy widok trybu; w Plan od razu otwarty formularz nowego wydatku. */
  function ustawTryb(t) {
    ui.tryb = t; ui.widok = t === "plan" ? "plan" : "miesiac";
    ui.formularz = t === "plan" ? { tryb: "nowy" } : null;
    ui.inna = null; ui.korekta = false; ui.wartosciForm = null;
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
    kontener.appendChild(el("h1", { text: "Wydatki zaplanowane" }));
    /* Dwa poziomy: REAL (Miesiąc, Archiwum, Rok) i PLAN (Dodaj wydatek, Plan roku). */
    var TRYBY = {
      real: { nazwa: "Real", widoki: [["miesiac", "Miesiąc"], ["archiwum", "Archiwum"], ["rok", "Rok"]] },
      plan: { nazwa: "Plan", widoki: [["plan", "Plan roku"], ["dodaj", "Dodaj wydatek"], ["lista", "Z listy"]] }
    };
    /* Tryb (Real / Plan) wybiera górny pasek aplikacji; okno ma tylko własne zakładki widoków. */
    if (!zewnetrznyTryb) {
      var gora = el("div", { class: "zakladki tryby" });
      ["real", "plan"].forEach(function (t) {
        gora.appendChild(el("button", { class: ui.tryb === t ? "aktywna" : "", "data-tryb": t, text: TRYBY[t].nazwa, onclick: function () {
          if (ui.tryb === t) { return; }
          ustawTryb(t);
          przerysuj();
        } }));
      });
      kontener.appendChild(gora);
    }
    var pasek = el("div", { class: "zakladki" });
    TRYBY[ui.tryb].widoki.forEach(function (w) {
      pasek.appendChild(el("button", { class: ui.widok === w[0] ? "aktywna" : "", "data-widok": w[0], text: w[1], onclick: function () {
        ui.widok = w[0]; ui.formularz = w[0] === "dodaj" ? { tryb: "nowy" } : null; ui.inna = null; ui.korekta = false; ui.wartosciForm = null; przerysuj();
      } }));
    });
    kontener.appendChild(pasek);
    var widoki = { miesiac: widokMiesiaca, rok: widokRoku, plan: widokPlanu, archiwum: widokArchiwum, dodaj: widokDodaj, lista: widokLista };
    kontener.appendChild(widoki[ui.widok]());
  }

  /* PLAN → Dodaj wydatek: formularz nowego wydatku (oraz korekta salda) dla wybranego roku. */
  function widokDodaj() {
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + ui.rok, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    if (ui.formularz && ui.formularz.tryb === "nowy") { kont.appendChild(formularzWydatku(null)); }
    else {
      kont.appendChild(el("p", { class: "notka", id: "dodano", text: ui.komunikatDodano || "Wydatek zapisany. Zobaczysz go w Zaplanowane → Miesiąc." }));
    }
    kont.appendChild(el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", id: "dodaj-wydatek", text: "+ Dodaj wydatek", onclick: function () { ui.formularz = { tryb: "nowy" }; ui.korekta = false; przerysuj(); } }),
      el("button", { class: "przycisk cichy", id: "dodaj-korekte", text: "+ Korekta", onclick: function () { ui.korekta = true; przerysuj(); } })
    ]));
    if (ui.korekta) { kont.appendChild(formularzKorekty(ui.rok, ui.miesiac)); }
    return kont;
  }

  /* ---------- Plan → Z listy: wklejona lista „miesiąc; nazwa; kwota”, podgląd, dopisanie ---------- */
  /* Funkcja tylko DOPISUJE nowe wydatki (nic nie zmienia i nie usuwa); najpierw podgląd, zapis dopiero po zatwierdzeniu. */

  var FORMY_MIESIECY = [
    ["styczen", "stycznia", "sty"], ["luty", "lutego", "lut"], ["marzec", "marca", "mar"], ["kwiecien", "kwietnia", "kwi"],
    ["maj", "maja"], ["czerwiec", "czerwca", "cze"], ["lipiec", "lipca", "lip"], ["sierpien", "sierpnia", "sie"],
    ["wrzesien", "wrzesnia", "wrz"], ["pazdziernik", "pazdziernika", "paz"], ["listopad", "listopada", "lis"], ["grudzien", "grudnia", "gru"]
  ];

  function bezOgonkow(t) {
    return t.toLowerCase().replace(/ą/g, "a").replace(/ć/g, "c").replace(/ę/g, "e").replace(/ł/g, "l").replace(/ń/g, "n").replace(/ó/g, "o").replace(/ś/g, "s").replace(/[źż]/g, "z");
  }

  /* Miesiąc z nazwy (pełna, w dopełniaczu, skrót 3 litery, z kropką) lub numeru 1–12; -1 gdy nierozpoznany. */
  function miesiacZTekstu(t) {
    t = bezOgonkow(String(t).trim()).replace(/\.$/, "");
    if (/^\d{1,2}$/.test(t)) { var n = parseInt(t, 10); return n >= 1 && n <= 12 ? n - 1 : -1; }
    for (var i = 0; i < FORMY_MIESIECY.length; i++) { if (FORMY_MIESIECY[i].indexOf(t) >= 0) { return i; } }
    return -1;
  }

  function kwotaZTekstu(t) {
    var c = String(t).replace(/\s/g, "").replace(/zł$/i, "").replace(",", ".");
    if (!/^\d+(\.\d+)?$/.test(c)) { return null; }
    return parseFloat(c);
  }

  function kluczNazwy(n) { return n.trim().toLowerCase().replace(/\s+/g, " "); }

  /* Parsuje tekst listy. Zwraca { grupy, bledy, duplikaty, pozycje }. */
  function przetworzListe(tekst, y) {
    var wynik = { grupy: [], bledy: [], duplikaty: [], pozycje: 0 };
    var poKluczu = {};
    String(tekst).split(/\r?\n/).forEach(function (linia, idx) {
      if (!linia.trim()) { return; }
      var nr = idx + 1;
      var pola = linia.split(/;|\t/);
      if (pola.length !== 3) { wynik.bledy.push("Linia " + nr + ": oczekiwane 3 pola (miesiąc; nazwa; kwota), jest " + pola.length + ": „" + linia.trim() + "”"); return; }
      var m = miesiacZTekstu(pola[0]);
      var nazwa = pola[1].trim().replace(/\s+/g, " ");
      var k = kwotaZTekstu(pola[2]);
      if (m < 0) { wynik.bledy.push("Linia " + nr + ": nie rozpoznano miesiąca „" + pola[0].trim() + "”"); return; }
      if (!nazwa) { wynik.bledy.push("Linia " + nr + ": brak nazwy"); return; }
      if (k === null) { wynik.bledy.push("Linia " + nr + ": niepoprawna kwota „" + pola[2].trim() + "”"); return; }
      var kl = kluczNazwy(nazwa);
      var g = poKluczu[kl];
      if (!g) { g = { nazwa: nazwa, pozycje: [], kat: "inne", must: false, dodaj: true, pominiete: [] }; poKluczu[kl] = g; wynik.grupy.push(g); }
      if (g.pozycje.some(function (o) { return o.m === m; }) || g.pominiete.some(function (o) { return o.m === m; })) {
        wynik.bledy.push("Linia " + nr + ": powtórzony miesiąc „" + MIESIACE[m] + "” dla „" + nazwa + "”"); return;
      }
      var istnieje = stan.wydatki.some(function (w) {
        return !w.archiwum && kluczNazwy(w.nazwa) === kl && w.wyst.some(function (o) { return o.rok === y && o.m === m && o.kwota === k; });
      });
      if (istnieje) { g.pominiete.push({ m: m, kwota: k }); wynik.duplikaty.push(nazwa + " – " + MIESIACE[m] + " " + zl(k)); return; }
      g.pozycje.push({ m: m, kwota: k });
      wynik.pozycje++;
    });
    wynik.grupy.forEach(function (g) {
      g.pozycje.sort(function (a, b) { return a.m - b.m; });
      if (!g.pozycje.length) { g.dodaj = false; }
    });
    return wynik;
  }

  function widokLista() {
    var y = ui.rok;
    var L = ui.lista;
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; L.podglad = null; przerysuj(); }, function () { ui.rok++; L.podglad = null; przerysuj(); }));
    if (L.komunikat) { kont.appendChild(el("p", { class: "notka", id: "lista-komunikat", text: L.komunikat })); }
    kont.appendChild(el("p", { class: "notka", text: "Wklej listę: jedna pozycja w linii, w formacie „miesiąc; nazwa; kwota”, np. „styczeń; Wakacje; 3000”. Miesiąc może być nazwą lub numerem 1–12. Wydatki zostaną dopisane do roku " + y + ". Istniejące wydatki nie są zmieniane." }));
    var pole = el("textarea", { id: "lista-tekst", rows: "8", "aria-label": "Lista wydatków", placeholder: "styczeń; Wakacje; 3000\nmarzec; Ubezpieczenie domu; 1200,50" });
    pole.value = L.tekst || "";
    var podglad = el("div", { id: "podglad-listy" });
    pole.addEventListener("input", function () {
      L.tekst = pole.value;
      if (L.podglad) { L.podglad = null; podglad.innerHTML = ""; podglad.appendChild(el("p", { class: "notka", text: "Tekst zmieniony. Kliknij „Podgląd”, aby zobaczyć aktualną listę." })); }
    });
    kont.appendChild(pole);
    kont.appendChild(el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", id: "lista-podglad", text: "Podgląd", onclick: function () {
        L.tekst = pole.value; L.komunikat = "";
        L.podglad = przetworzListe(L.tekst, y);
        L.podglad.rok = y;
        rysujPodglad(podglad);
      } }),
      el("button", { class: "przycisk cichy", text: "Wyczyść", onclick: function () { L.tekst = ""; L.podglad = null; L.komunikat = ""; przerysuj(); } })
    ]));
    kont.appendChild(podglad);
    if (L.podglad && L.podglad.rok === y) { rysujPodglad(podglad); } else { L.podglad = null; }
    return kont;
  }

  function rysujPodglad(kont) {
    var L = ui.lista; var P = L.podglad; var y = P.rok;
    kont.innerHTML = "";
    var doDodania = P.grupy.filter(function (g) { return g.dodaj && g.pozycje.length; });
    var liczbaPozycji = 0; doDodania.forEach(function (g) { liczbaPozycji += g.pozycje.length; });
    var podsum = "Rozpoznano " + P.pozycje + " " + (P.pozycje === 1 ? "pozycję" : "pozycji") + " w " + P.grupy.filter(function (g) { return g.pozycje.length; }).length + " wydatkach (rok " + y + ").";
    if (P.duplikaty.length) { podsum += " Pominięto duplikaty: " + P.duplikaty.length + "."; }
    if (P.bledy.length) { podsum += " Linie z błędami: " + P.bledy.length + " (nie zostaną dodane)."; }
    kont.appendChild(el("div", { class: "karta", id: "podglad-podsumowanie" }, [el("h2", { text: "Podgląd" }), el("p", { class: "notka", text: podsum })]));
    if (P.bledy.length) {
      var kb = el("div", { class: "karta uwaga", id: "podglad-bledy" }, [el("h2", { text: "Błędy" })]);
      P.bledy.forEach(function (b) { kb.appendChild(el("div", { class: "puste", text: b })); });
      kont.appendChild(kb);
    }
    if (P.duplikaty.length) {
      var kd = el("div", { class: "karta", id: "podglad-duplikaty" }, [el("h2", { text: "Już istnieją (pominięte)" })]);
      P.duplikaty.forEach(function (d) { kd.appendChild(el("div", { class: "puste", text: d })); });
      kont.appendChild(kd);
    }
    if (!P.grupy.some(function (g) { return g.pozycje.length; })) { return; }

    /* kategoria dla wszystkich + nowa kategoria */
    var wszystkim = el("select", { "aria-label": "Kategoria dla wszystkich", id: "lista-kat-wszystkim" });
    function opcjeKat(sel, wybrana, naglowek) {
      if (naglowek) { sel.appendChild(el("option", { value: "", text: naglowek })); }
      stan.kategorie.forEach(function (k) { var o = el("option", { value: k.id, text: k.nazwa }); if (k.id === wybrana) { o.selected = true; } sel.appendChild(o); });
    }
    opcjeKat(wszystkim, null, "— wybierz —");
    wszystkim.addEventListener("change", function () {
      if (!wszystkim.value) { return; }
      P.grupy.forEach(function (g) { g.kat = wszystkim.value; });
      rysujPodglad(kont);
    });
    var nowaKat = poleTekstu("", "Nazwa nowej kategorii");
    nowaKat.id = "lista-nowa-kat";
    nowaKat.placeholder = "np. Dom";
    var narzedzia = el("div", { class: "karta" }, [
      el("div", { class: "formularz" }, [
        el("div", null, [el("label", { class: "etykieta", text: "Kategoria dla wszystkich pozycji" }), wszystkim]),
        el("div", null, [el("label", { class: "etykieta", text: "Nowa kategoria" }), nowaKat])
      ]),
      el("div", { class: "pasek" }, [el("button", { class: "przycisk cichy", id: "lista-dodaj-kat", text: "+ Dodaj kategorię", onclick: function () {
        var n = nowaKat.value.trim(); if (!n) { nowaKat.focus(); return; }
        var jest = stan.kategorie.some(function (k) { return k.nazwa.toLowerCase() === n.toLowerCase(); });
        if (!jest) { stan.kategorie.push({ id: noweId("kat"), nazwa: n }); zapisz(); }
        rysujPodglad(kont);
      } })])
    ]);
    kont.appendChild(narzedzia);

    P.grupy.forEach(function (g) {
      if (!g.pozycje.length) { return; }
      var dodaj = el("input", { type: "checkbox", class: "ptaszek", "aria-label": "Dodaj: " + g.nazwa });
      dodaj.checked = g.dodaj;
      dodaj.addEventListener("change", function () { g.dodaj = dodaj.checked; rysujPodglad(kont); });
      var kat = el("select", { "aria-label": "Kategoria: " + g.nazwa });
      opcjeKat(kat, g.kat, null);
      kat.addEventListener("change", function () { g.kat = kat.value; });
      var must = el("input", { type: "checkbox", class: "ptaszek", "aria-label": "Must: " + g.nazwa });
      must.checked = g.must;
      must.addEventListener("change", function () { g.must = must.checked; });
      var suma = 0; g.pozycje.forEach(function (o) { suma += o.kwota; });
      var miesiace = g.pozycje.map(function (o) { return MIESIACE[o.m].slice(0, 3) + " " + zl(o.kwota); }).join(" · ");
      kont.appendChild(el("div", { class: "karta", "data-grupa": g.nazwa }, [
        el("label", { class: "wiersz-cb" }, [dodaj, el("strong", { text: g.nazwa }), el("span", { class: "znacznik", text: " razem " + zl(suma) })]),
        el("p", { class: "notka", text: miesiace }),
        g.pominiete.length ? el("p", { class: "notka", text: "Pominięte duplikaty: " + g.pominiete.map(function (o) { return MIESIACE[o.m].slice(0, 3); }).join(", ") }) : null,
        el("div", { class: "formularz" }, [kat, el("label", { class: "wiersz-cb" }, [must, el("span", { text: "Must (tylko oznaczenie)" })])])
      ]));
    });

    var komunikat = el("p", { class: "notka", id: "lista-info", text: doDodania.length ? "" : "Nic nie jest zaznaczone do dodania." });
    var zatwierdz = el("button", { class: "przycisk", id: "lista-zatwierdz", text: "Dodaj do planu (" + doDodania.length + " " + (doDodania.length === 1 ? "wydatek" : "wydatków") + ", " + liczbaPozycji + " " + (liczbaPozycji === 1 ? "pozycja" : "pozycji") + ")", onclick: function () {
      doDodania.forEach(function (g) {
        stan.wydatki.push({
          id: noweId("w"), nazwa: g.nazwa, kat: g.kat, must: !!g.must, notatka: "", archiwum: false,
          wyst: g.pozycje.map(function (o) { return { rok: y, m: o.m, kwota: o.kwota, wyk: null }; })
        });
      });
      zapisz();
      L.komunikat = "Dodano " + doDodania.length + " " + (doDodania.length === 1 ? "wydatek" : "wydatków") + " (" + liczbaPozycji + " " + (liczbaPozycji === 1 ? "pozycja" : "pozycji") + ") do roku " + y + ". Zobaczysz je w Zaplanowane → Miesiąc.";
      L.tekst = ""; L.podglad = null;
      przerysuj();
    } });
    if (!doDodania.length) { zatwierdz.disabled = true; }
    kont.appendChild(el("div", { class: "pasek" }, [
      zatwierdz,
      el("button", { class: "przycisk cichy", text: "Anuluj podgląd", onclick: function () { L.podglad = null; kont.innerHTML = ""; } })
    ]));
    kont.appendChild(komunikat);
  }

  function nawigacja(tytul, wstecz, dalej) {
    return el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni", text: "‹", onclick: wstecz }),
      el("div", { class: "tytul", text: tytul }),
      el("button", { "aria-label": "Następny", text: "›", onclick: dalej })
    ]);
  }

  /* ---------- wpłaty: akcje ---------- */

  function ustawWplate(y, m, v) {
    var w = rokDane(y).wplaty[m];
    w.zatw = v === null ? 0 : v; w.zabl = true;
    zapisz(); przerysuj();
  }

  function przelaczKlodke(y, m) {
    var w = rokDane(y).wplaty[m];
    if (w.zabl) { w.zabl = false; } else { var o = oblicz(y); w.zatw = o.wplata[m]; w.zabl = true; }
    zapisz(); przerysuj();
  }

  function przelaczWplacona(y, m) {
    var w = rokDane(y).wplaty[m];
    if (w.wplacona !== null) { w.wplacona = null; }
    else { w.wplacona = oblicz(y).wplata[m]; }
    zapisz(); przerysuj();
  }

  function zatwierdzWplaty(y) {
    var d = rokDane(y);
    var o = oblicz(y);
    for (var m = 0; m < 12; m++) {
      var w = d.wplaty[m];
      if (w.wplacona === null && !w.zabl) { w.zatw = o.wyliczona[m] !== null ? o.wyliczona[m] : 0; }
    }
    zapisz(); przerysuj();
  }

  function listaZmian(y, o) {
    var d = rokDane(y);
    var zm = [];
    for (var m = 0; m < 12; m++) {
      var w = d.wplaty[m];
      if (w.wplacona !== null || w.zabl || o.wyliczona[m] === null) { continue; }
      var stara = w.zatw !== null ? w.zatw : null;
      if (stara !== null && Math.abs(o.wyliczona[m] - stara) > 0.005) { zm.push({ m: m, stara: stara, nowa: o.wyliczona[m] }); }
    }
    return zm;
  }

  /* ---------- widok miesiąca ---------- */

  function widokMiesiaca() {
    var y = ui.rok; var m = ui.miesiac;
    var kont = el("div");
    kont.appendChild(nawigacja(MIESIACE[m] + " " + y,
      function () { if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; } przerysuj(); },
      function () { if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; } przerysuj(); }));

    kont.appendChild(el("div", { class: "pasek dodaj-real" }, [
      el("button", { class: "przycisk", id: "dodaj-wydatek-real", text: "+ Dodaj wydatek", onclick: function () { ui.formularz = { tryb: "nowy" }; ui.wartosciForm = null; przerysuj(); } }),
      window.F360.info("Dodaj wydatek", "Dodaj tu wydatek, który pojawił się w ciągu roku. Wybierz miesiąc i kwotę, a aplikacja uwzględni go w planie i wpłatach.")
    ]));
    if (ui.formularz && ui.formularz.tryb === "nowy") { kont.appendChild(formularzWydatku(null)); }

    var o = oblicz(y);
    var w = rokDane(y).wplaty[m];
    var wplata = o.wplata[m];

    var kartaWiersze = [];
    kartaWiersze.push(el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Saldo na początku" }), el("strong", { class: "m-pocz", text: zl(poprzednieSaldo(o, m)) })]));

    var cb = el("input", { type: "checkbox", class: "ptaszek", "aria-label": "Wpłacone", onchange: function () { przelaczWplacona(y, m); } });
    cb.checked = w.wplacona !== null;
    var podpis = [];
    if (w.wplacona !== null) { podpis.push("wpłacone"); }
    else if (o.wyliczona[m] !== null && Math.abs(o.wyliczona[m] - wplata) > 0.005) { podpis.push("propozycja " + zl(o.wyliczona[m])); }
    else if (w.zabl) { podpis.push("zablokowana"); }
    var wierszWplaty = el("div", { class: "wiersz pozycja" }, [
      cb,
      el("div", { class: "nazwa" }, [el("span", { text: "Wpłata" }), podpis.length ? el("small", { text: podpis.join(" · ") }) : null]),
      poleKwoty(wplata, function (v) { ustawWplate(y, m, v); }, "Wpłata"),
      el("button", { class: "usun", "aria-label": w.zabl ? "Odblokuj wpłatę" : "Zablokuj wpłatę", text: w.zabl ? "🔒" : "🔓", onclick: function () { przelaczKlodke(y, m); } })
    ]);
    kartaWiersze.push(wierszWplaty);
    var lim = o.limit[m];
    if (lim !== null) { kartaWiersze.push(el("div", { class: "wiersz podwiersz" }, [el("div", { class: "nazwa", text: "Limit z Dochodów" }), el("span", { text: zl(lim) })])); }
    kartaWiersze.push(el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Wydatki" }), el("strong", { class: "m-wydatki", text: zl(o.e[m]) })]));
    if (o.c[m] !== 0) { kartaWiersze.push(el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Korekty" }), el("strong", { class: "m-korekty", text: znak(o.c[m]) })])); }
    kartaWiersze.push(el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Saldo na końcu" }), el("strong", { class: "m-koniec", text: zl(o.saldo[m]) })]));
    var st = statusEl(o.status[m]);
    if (st) { kartaWiersze.push(el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Status" }), st])); }
    kont.appendChild(el("div", { class: "karta" }, kartaWiersze));

    var zm = listaZmian(y, o);
    if (zm.length) { kont.appendChild(komunikatZmian(y, zm)); }

    var lista = wystapienia(y, m);
    var doWyk = lista.filter(function (x) { return x.o.wyk === null; });
    var wyk = lista.filter(function (x) { return x.o.wyk !== null; });

    var doKarta = el("div", { class: "karta" }, [el("h2", { text: "Do wykonania" })]);
    if (!doWyk.length) { doKarta.appendChild(el("div", { class: "puste", text: "Brak wydatków do wykonania." })); }
    doWyk.forEach(function (x) { doKarta.appendChild(wierszDoWykonania(x)); });
    kont.appendChild(doKarta);

    var d = el("details", { class: "kategoria", "data-sekcja": "wykonane" });
    if (ui.otwarte.wykonane) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte.wykonane = d.open; });
    d.appendChild(el("summary", null, [el("span", { class: "kat-nazwa", text: "Wykonane (" + wyk.length + ")" })]));
    var tresc = el("div", { class: "kat-tresc" });
    wyk.forEach(function (x) { tresc.appendChild(wierszWykonany(x)); });
    if (!wyk.length) { tresc.appendChild(el("div", { class: "puste", text: "Brak wykonanych wydatków." })); }
    d.appendChild(tresc);
    kont.appendChild(d);

    var kor = rokDane(y).korekty.filter(function (k) { return k.m === m; });
    if (kor.length) {
      var kk = el("div", { class: "karta" }, [el("h2", { text: "Korekty" })]);
      kor.forEach(function (k) {
        kk.appendChild(el("div", { class: "wiersz wpis" }, [
          el("div", { class: "nazwa" }, [el("span", { text: k.notatka || "Korekta" })]),
          el("strong", { text: znak(k.kwota) }),
          el("button", { class: "usun", "aria-label": "Usuń korektę", text: "✕", onclick: function () {
            var dd = rokDane(y); dd.korekty = dd.korekty.filter(function (z) { return z.id !== k.id; }); zapisz(); przerysuj();
          } })
        ]));
      });
      kont.appendChild(kk);
    }
    window.F360.kolumny(kont, doKarta);
    return kont;
  }

  function komunikatZmian(y, zm) {
    var k = el("div", { class: "karta uwaga", id: "zmiany-wplat" }, [el("h2", { text: "Wpłaty do aktualizacji" })]);
    zm.forEach(function (z) {
      k.appendChild(el("div", { class: "wiersz podwiersz" }, [el("div", { class: "nazwa", text: MIESIACE[z.m] }), el("span", { text: zl(z.stara) + " → " + zl(z.nowa) })]));
    });
    k.appendChild(el("div", { class: "pasek" }, [el("button", { class: "przycisk", id: "zatwierdz-nowe", text: "Zatwierdź nowe wpłaty", onclick: function () { zatwierdzWplaty(y); } })]));
    k.appendChild(el("p", { class: "notka", text: "Do zatwierdzenia obowiązują dotychczasowe wpłaty." }));
    return k;
  }

  function opisWydatku(x) {
    var czesci = [nazwaKategorii(x.w.kat)];
    if (x.w.notatka) { czesci.push(x.w.notatka); }
    return czesci.join(" · ");
  }

  function wierszDoWykonania(x) {
    var nazwa = (x.w.must ? "★ " : "") + x.w.nazwa;
    var wiersz = el("div", { class: "wiersz pozycja wpis", "data-wydatek": x.w.nazwa }, [
      el("div", { class: "nazwa" }, [el("span", { text: nazwa }), el("small", { text: opisWydatku(x) })]),
      el("strong", { text: zl(x.o.kwota) }),
      el("button", { class: "usun", "aria-label": "Edytuj wydatek " + x.w.nazwa, text: "✎", onclick: function () { ui.formularz = { tryb: "edycja", id: x.w.id }; przerysuj(); } })
    ]);
    var edytuje = ui.formularz && ui.formularz.tryb === "edycja" && ui.formularz.id === x.w.id;
    if (edytuje) { return formularzWydatku(x.w); }
    var inna = ui.inna && ui.inna.id === x.w.id && ui.inna.idx === x.idx;
    var pasek = el("div", { class: "pasek maly" }, [
      el("button", { class: "przycisk", text: "Wykonane", "aria-label": "Wykonane: " + x.w.nazwa, onclick: function () { x.o.wyk = x.o.kwota; zapisz(); przerysuj(); } }),
      el("button", { class: "przycisk cichy", text: "Inna kwota", "aria-label": "Inna kwota: " + x.w.nazwa, onclick: function () { ui.inna = { id: x.w.id, idx: x.idx }; przerysuj(); } })
    ]);
    var kont = el("div", null, [wiersz, pasek]);
    if (inna) {
      var pole = poleKwoty(x.o.kwota, null, "Rzeczywista kwota: " + x.w.nazwa);
      kont.appendChild(el("div", { class: "edytor" }, [
        el("div", { class: "formularz" }, [pole]),
        el("div", { class: "pasek" }, [
          el("button", { class: "przycisk", text: "Zapisz kwotę", onclick: function () {
            var v = liczba(pole.value);
            if (v === null) { pole.focus(); return; }
            x.o.wyk = v; ui.inna = null; zapisz(); przerysuj();
          } }),
          el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.inna = null; przerysuj(); } })
        ])
      ]));
    }
    return kont;
  }

  function wierszWykonany(x) {
    var roz = zaokragl(x.o.wyk - x.o.kwota);
    return el("div", { class: "wiersz pozycja wpis" }, [
      el("div", { class: "nazwa" }, [
        el("span", { text: (x.w.must ? "★ " : "") + x.w.nazwa }),
        el("small", { class: roz > 0 ? "przekroczono" : "", text: "plan " + zl(x.o.kwota) + (roz > 0 ? " · przekroczono o " + zl(roz) : (roz < 0 ? " · mniej o " + zl(-roz) : "")) })
      ]),
      el("strong", { text: zl(x.o.wyk) }),
      el("button", { class: "usun", "aria-label": "Cofnij wykonanie " + x.w.nazwa, text: "↩", onclick: function () { x.o.wyk = null; zapisz(); przerysuj(); } })
    ]);
  }

  function formularzKorekty(y, m) {
    var kwota = poleKwoty(null, null, "Kwota korekty (+ lub −)");
    var notatka = poleTekstu("", "Notatka korekty");
    var mies = el("select", { "aria-label": "Miesiąc korekty", id: "korekta-miesiac" });
    MIESIACE.forEach(function (n, i) {
      var op = el("option", { value: String(i), text: n });
      if (i === m) { op.selected = true; }
      mies.appendChild(op);
    });
    return el("div", { class: "edytor", id: "formularz-korekty" }, [
      el("div", { class: "formularz" }, [mies, kwota, el("div", { class: "pelny" }, [notatka])]),
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: "Dodaj korektę", onclick: function () {
          var v = liczba(kwota.value);
          if (v === null || v === 0) { kwota.focus(); return; }
          rokDane(y).korekty.push({ id: noweId("k"), m: parseInt(mies.value, 10), kwota: v, notatka: notatka.value.trim() });
          ui.korekta = false; zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.korekta = false; przerysuj(); } })
      ])
    ]);
  }

  /* ---------- formularz wydatku (dodawanie, edycja, przywracanie) ---------- */

  function formularzWydatku(w) {
    var wstepne = ui.wartosciForm || {};
    var y = ui.rok;
    var nazwa = poleTekstu(w ? w.nazwa : (wstepne.nazwa || ""), "Nazwa wydatku");
    var kwota = poleKwoty(w ? (pierwszaKwota(w, y)) : (wstepne.kwota !== undefined ? wstepne.kwota : null), null, "Kwota planowana");
    var kat = el("select", { "aria-label": "Kategoria" });
    var wybranaKat = w ? w.kat : (wstepne.kat || "inne");
    var kategorie = stan.kategorie.slice();
    kategorie.forEach(function (k) {
      var op = el("option", { value: k.id, text: k.nazwa });
      if (k.id === wybranaKat) { op.selected = true; }
      kat.appendChild(op);
    });
    var must = el("input", { type: "checkbox", class: "ptaszek", "aria-label": "Must" });
    must.checked = w ? !!w.must : !!wstepne.must;
    var notatka = poleTekstu(w ? w.notatka : (wstepne.notatka || ""), "Notatka (opcjonalnie)");

    var zaznaczone = {};
    if (w) { w.wyst.forEach(function (o) { if (o.rok === y) { zaznaczone[o.m] = true; } }); }
    else { zaznaczone[ui.miesiac] = true; }
    var chipy = el("div", { class: "chipy" });
    MIESIACE.forEach(function (n, i) {
      var cb = el("input", { type: "checkbox", "aria-label": "Miesiąc " + n });
      cb.checked = !!zaznaczone[i];
      cb.addEventListener("change", function () { zaznaczone[i] = cb.checked; });
      chipy.appendChild(el("label", { class: "chip" }, [cb, el("span", { text: n.slice(0, 3) })]));
    });

    var info = wstepne.info ? el("p", { class: "notka", text: wstepne.info }) : null;
    var komunikat = el("p", { class: "notka" });

    var zapisz_ = el("button", { class: "przycisk", text: w ? "Zapisz" : "Dodaj wydatek", onclick: function () {
      var n = nazwa.value.trim();
      var k = liczba(kwota.value);
      var mies = [];
      for (var i = 0; i < 12; i++) { if (zaznaczone[i]) { mies.push(i); } }
      if (!n) { nazwa.focus(); return; }
      if (k === null || k < 0) { kwota.focus(); return; }
      if (!mies.length) { komunikat.textContent = "Zaznacz co najmniej jeden miesiąc."; return; }
      var rekord = w;
      if (!rekord) { rekord = { id: noweId("w"), nazwa: n, kat: kat.value, must: must.checked, notatka: notatka.value.trim(), archiwum: false, wyst: [] }; stan.wydatki.push(rekord); }
      rekord.nazwa = n; rekord.kat = kat.value; rekord.must = must.checked; rekord.notatka = notatka.value.trim();
      /* miesiące wybranego roku: zostają istniejące (z wykonaniem), znikają odznaczone, dochodzą nowe */
      var zostaje = [];
      rekord.wyst.forEach(function (o) {
        if (o.rok !== y) { zostaje.push(o); }
        else if (zaznaczone[o.m]) { if (o.wyk === null) { o.kwota = k; } zostaje.push(o); }
      });
      mies.forEach(function (mm) {
        var jest = zostaje.some(function (o) { return o.rok === y && o.m === mm; });
        if (!jest) { zostaje.push({ rok: y, m: mm, kwota: k, wyk: null }); }
      });
      rekord.wyst = zostaje;
      ui.formularz = null; ui.wartosciForm = null; ui.nowaKat = false;
      ui.komunikatDodano = "Zapisano „" + n + "”: " + zl(k) + ", " + mies.length + " " + (mies.length === 1 ? "miesiąc" : "mies.") + ". Zobaczysz go w Zaplanowane → Miesiąc.";
      zapisz(); przerysuj();
    } });

    var dodajKat = el("div", { class: "pasek" });
    if (ui.nowaKat) {
      var nk = poleTekstu("", "Nazwa nowej kategorii");
      dodajKat.appendChild(nk);
      dodajKat.appendChild(el("button", { class: "przycisk cichy", text: "Dodaj kategorię", onclick: function () {
        var n = nk.value.trim(); if (!n) { nk.focus(); return; }
        stan.kategorie.push({ id: noweId("kat"), nazwa: n }); ui.nowaKat = false; zapisz(); przerysuj();
      } }));
    } else {
      dodajKat.appendChild(el("button", { class: "przycisk cichy", text: "+ Kategoria", onclick: function () { ui.nowaKat = true; przerysuj(); } }));
    }

    var akcje = [zapisz_, el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.formularz = null; ui.wartosciForm = null; przerysuj(); } })];
    if (w) {
      akcje.push(el("button", { class: "przycisk cichy", text: "Do archiwum", onclick: function () { w.archiwum = true; ui.formularz = null; zapisz(); przerysuj(); } }));
    }
    return el("div", { class: "edytor", id: "formularz-wydatku" }, [
      el("div", { class: "formularz" }, [
        el("div", { class: "pelny" }, [nazwa]), kwota, kat,
        el("label", { class: "wiersz-cb pelny" }, [must, el("span", { text: "Must (tylko oznaczenie)" })]),
        el("div", { class: "pelny" }, [el("label", { class: "etykieta", text: "Miesiące roku " + y + " (kwota dotyczy każdego zaznaczonego)" }), chipy]),
        el("div", { class: "pelny" }, [notatka])
      ]),
      dodajKat, info, komunikat, el("div", { class: "pasek" }, akcje)
    ]);
  }

  function pierwszaKwota(w, y) {
    for (var i = 0; i < w.wyst.length; i++) { if (w.wyst[i].rok === y) { return w.wyst[i].kwota; } }
    return w.wyst.length ? w.wyst[0].kwota : null;
  }

  /* ---------- widok roku ---------- */

  function widokRoku() {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    var o = oblicz(y);
    var sw = 0; var se = 0;
    for (var m = 0; m < 12; m++) { sw += o.wplata[m]; se += o.e[m]; }
    kont.appendChild(el("div", { class: "karta" }, [
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Saldo początkowe" }), el("strong", { class: "r-pocz", text: zl(o.S0) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Wpłaty w roku" }), el("strong", { class: "r-wplaty", text: zl(sw) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Wydatki w roku" }), el("strong", { class: "r-wydatki", text: zl(se) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Saldo końcowe" }), el("strong", { class: "r-koniec", text: zl(o.saldo[11]) })])
    ]));
    var siatka = el("div", { class: "kafelki" });
    for (m = 0; m < 12; m++) {
      (function (m) {
        var s = o.status[m];
        siatka.appendChild(el("button", {
          class: "kafelek" + (s.typ === "niedobor" ? " z-niedoborem" : ""), "data-miesiac": String(m),
          onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); }
        }, [
          el("span", { class: "mies", text: MIESIACE[m] }),
          el("span", { class: "kw", text: zl(o.saldo[m]) }),
          el("span", { class: "zn", text: s.typ === "niedobor" ? "niedobór " + zl(s.kwota) : (s.typ === "ok" ? "OK" : "") })
        ]));
      })(m);
    }
    siatka.className += " tylko-waski";
    kont.appendChild(siatka);
    var wiersze = [];
    var pocz = []; var wpl = []; var wyd = []; var kor = []; var kon = []; var kom = [];
    for (var a = 0; a < 12; a++) {
      pocz.push(poprzednieSaldo(o, a)); wpl.push(o.wplata[a]); wyd.push(o.e[a]); kor.push(o.c[a]); kon.push(o.saldo[a]);
      kom.push(o.status[a].typ === "niedobor" ? "minus" : "");
    }
    wiersze.push({ nazwa: "Saldo na początku", wart: pocz, klasa: "t-kat", bezSumy: true, koniec: o.S0 });
    wiersze.push({ nazwa: "Wpłata", wart: wpl, klasa: "t-kat" });
    wiersze.push({ nazwa: "Wydatki", wart: wyd, klasa: "t-kat" });
    stan.wydatki.forEach(function (w) {
      if (w.archiwum) { return; }
      var v = []; for (var b = 0; b < 12; b++) { v.push(0); }
      w.wyst.forEach(function (x) { if (x.rok === y) { v[x.m] += x.wyk !== null ? x.wyk : x.kwota; } });
      wiersze.push({ nazwa: w.nazwa, wart: v, wciecie: true, klasa: "t-poz" });
    });
    wiersze.push({ nazwa: "Korekty", wart: kor, klasa: "t-kat" });
    wiersze.push({ nazwa: "Saldo na końcu", wart: kon, klasa: "t-wynik", komorki: kom, bezSumy: true, koniec: o.saldo[11] });
    var tab = tabelaRoku(wiersze, function (m2) { ui.miesiac = m2; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    kont.appendChild(tab);
    
    return kont;
  }

  /* ---------- plan roku ---------- */

  /* Plan roku: zaplanowane wydatki według miesięcy. Dotknięcie pozycji zmienia tylko kwotę tego miesiąca. */
  function podgladWydatkow(y) {
    var d = el("details", { class: "karta", id: "podglad-planu" });
    if (ui.otwarte.podglad !== false) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte.podglad = d.open; });
    var razem = 0;
    var bloki = [];
    for (var m = 0; m < 12; m++) {
      (function (m) {
        var lista = wystapienia(y, m);
        if (!lista.length) { return; }
        var s = 0; lista.forEach(function (x) { s += x.o.kwota; });
        razem += s;
        bloki.push(el("div", { class: "wiersz podglad-mies" }, [el("div", { class: "nazwa", text: MIESIACE[m] }), el("strong", { text: zl(zaokragl(s)) })]));
        lista.forEach(function (x) {
          var klucz = x.w.id + "|" + x.idx;
          bloki.push(el("button", { class: "wiersz podwiersz podglad-poz", onclick: function () { ui.podglad = ui.podglad === klucz ? null : klucz; przerysuj(); } }, [
            el("span", { class: "nazwa", text: x.w.nazwa + (x.o.wyk !== null ? " ✓" : "") }),
            el("span", { text: zl(x.o.kwota) })
          ]));
          if (ui.podglad !== klucz) { return; }
          var pole = poleKwoty(x.o.kwota, null, "Kwota: " + x.w.nazwa);
          bloki.push(el("div", { class: "edytor" }, [
            el("p", { class: "notka", text: "Kwota planowana tylko na: " + MIESIACE[m] + " " + y }),
            pole,
            el("div", { class: "pasek" }, [
              el("button", { class: "przycisk podglad-zapisz", text: "Zapisz", onclick: function () {
                var v = liczba(pole.value);
                if (v === null || v < 0) { pole.focus(); return; }
                x.o.kwota = v; ui.podglad = null; zapisz(); przerysuj();
              } }),
              el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.podglad = null; przerysuj(); } })
            ])
          ]));
        });
      })(m);
    }
    d.appendChild(el("summary", { text: "Zaplanowane wydatki " + y + " · " + zl(zaokragl(razem)) }));
    if (!bloki.length) { d.appendChild(el("div", { class: "puste", text: "Brak zaplanowanych wydatków w tym roku." })); }
    bloki.forEach(function (b) { d.appendChild(b); });
    return d;
  }

  function widokPlanu() {
    var y = ui.rok;
    var d = rokDane(y);
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    var o = oblicz(y);

    var pocz = poleKwoty(d.saldoPocz, function (v) { d.saldoPocz = v; zapisz(); przerysuj(); }, "Saldo początkowe");
    pocz.placeholder = String(o.S0).replace(".", ",");
    var koniec = poleKwoty(d.saldoKoniec, function (v) { d.saldoKoniec = v; zapisz(); przerysuj(); }, "Saldo na koniec roku");
    koniec.placeholder = String(o.S0).replace(".", ",");
    kont.appendChild(el("div", { class: "karta" }, [
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: "Saldo początkowe" }), el("small", { text: d.saldoPocz === null ? "podpowiedź z poprzedniego roku" : "ustawione ręcznie" })]), pocz]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: "Saldo na koniec roku" }), el("small", { text: d.saldoKoniec === null ? "domyślnie równe początkowemu" : "ustawione ręcznie" })]), koniec])
    ]));

    var zm = listaZmian(y, o);
    if (zm.length) { kont.appendChild(komunikatZmian(y, zm)); }

    kont.appendChild(podgladWydatkow(y));

    var tab = el("div", { class: "karta" }, [el("h2", { text: "Wpłaty" })]);
    for (var m = 0; m < 12; m++) {
      (function (m) {
        var w = d.wplaty[m];
        var st = statusEl(o.status[m]);
        var propozycja = o.wyliczona[m] !== null ? o.wyliczona[m] : null;
        tab.appendChild(el("div", { class: "plan-wiersz", "data-miesiac": String(m) }, [
          el("div", { class: "wiersz" }, [
            el("div", { class: "nazwa" }, [el("span", { text: MIESIACE[m] }), el("small", { text: "wydatki " + zl(o.e[m]) + (propozycja !== null ? " · wyliczona " + zl(propozycja) : "") })]),
            poleKwoty(o.wplata[m], function (v) { ustawWplate(y, m, v); }, "Wpłata " + MIESIACE[m]),
            el("button", { class: "usun", "aria-label": (w.zabl ? "Odblokuj " : "Zablokuj ") + MIESIACE[m], text: w.zabl ? "🔒" : "🔓", onclick: function () { przelaczKlodke(y, m); } })
          ]),
          el("div", { class: "wiersz podwiersz" }, [el("div", { class: "nazwa", text: "Saldo na końcu: " + zl(o.saldo[m]) }), st])
        ]));
      })(m);
    }
    kont.appendChild(tab);

    var brakZatw = d.wplaty.some(function (w) { return w.wplacona === null && !w.zabl && w.zatw === null; });
    kont.appendChild(el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", id: "zatwierdz-wplaty", text: "Zatwierdź wpłaty", onclick: function () { zatwierdzWplaty(y); } }),
      el("button", { class: "przycisk cichy", id: "wyrownaj", text: "Wyrównaj wpłaty", onclick: function () {
        for (var i = 0; i < 12; i++) { var w = d.wplaty[i]; if (!w.wplacona && w.wplacona !== 0) { w.zabl = false; } }
        zatwierdzWplaty(y);
      } })
    ]));
    kont.appendChild(el("p", { class: "notka", text: brakZatw ? "Wpłaty są na razie tylko podpowiedzią. „Zatwierdź wpłaty” zapisuje plan." : "Zmiana kwoty wpłaty blokuje miesiąc (🔒), a pozostałe są przeliczane. „Wyrównaj wpłaty” odblokowuje wszystkie niewpłacone miesiące i liczy od nowa." }));
    return kont;
  }

  /* ---------- archiwum ---------- */

  function widokArchiwum() {
    var kont = el("div");
    var arch = stan.wydatki.filter(function (w) { return w.archiwum; });
    var karta = el("div", { class: "karta" }, [el("h2", { text: "Archiwum" })]);
    if (!arch.length) { karta.appendChild(el("div", { class: "puste", text: "Archiwum jest puste." })); }
    arch.forEach(function (w) {
      var plan = 0; var rzecz = 0; var wykonano = false;
      w.wyst.forEach(function (o) { plan += o.kwota; if (o.wyk !== null) { rzecz += o.wyk; wykonano = true; } });
      var roz = zaokragl(rzecz - plan);
      var opis = "plan " + zl(plan) + (wykonano ? " · rzeczywiście " + zl(rzecz) + (roz > 0 ? " · przekroczono o " + zl(roz) : "") : "");
      karta.appendChild(el("div", { class: "wiersz pozycja wpis", "data-archiwum": w.nazwa }, [
        el("div", { class: "nazwa" }, [el("span", { text: (w.must ? "★ " : "") + w.nazwa }), el("small", { text: nazwaKategorii(w.kat) + " · " + opis })]),
        el("button", { class: "przycisk cichy", text: "Przywróć", "aria-label": "Przywróć " + w.nazwa, onclick: function () {
          var pierwsza = w.wyst.length ? w.wyst[0].kwota : null;
          ui.wartosciForm = { nazwa: w.nazwa, kwota: pierwsza, kat: w.kat, must: w.must, notatka: w.notatka, info: "Poprzednio: " + opis + ". Kwota nie zmienia się automatycznie." };
          ui.tryb = "plan"; ui.widok = "dodaj"; ui.formularz = { tryb: "nowy" };
          if (zewnetrznyTryb && window.F360.przejdzDo) { window.F360.przejdzDo("zaplanowane", "plan"); } else { przerysuj(); }
        } }),
        el("button", { class: "usun", "aria-label": "Usuń z archiwum " + w.nazwa, text: "✕", onclick: function () {
          if (window.confirm("Usunąć „" + w.nazwa + "” z archiwum na stałe? Historia tego wydatku zniknie.")) { stan.wydatki = stan.wydatki.filter(function (x) { return x.id !== w.id; }); zapisz(); przerysuj(); }
        } })
      ]));
    });
    kont.appendChild(karta);
    return kont;
  }

  window.F360 = window.F360 || {};
  /* Zaplanowane dzieci (1.7): wydatki z kategorii „…konta dzieci”, tylko od podanego roku. */
  function katDzieci() { return stan.kategorie.filter(function (k) { return k.nazwa.toLowerCase().indexOf("konta dzieci") >= 0; }); }
  function kategorieDzieci(odRoku) {
    var ids = katDzieci().map(function (k) { return k.id; });
    var l = [];
    stan.wydatki.forEach(function (w) {
      if (w.archiwum || ids.indexOf(w.kat) < 0) { return; }
      var o = w.wyst.filter(function (x) { return x.rok >= odRoku; });
      if (!o.length) { return; }
      l.push({ nazwa: w.nazwa, kategoria: nazwaKategorii(w.kat), ile: o.length, suma: zaokragl(o.reduce(function (s, x) { return s + x.kwota; }, 0)) });
    });
    return l;
  }
  function wyjmijDzieci(odRoku) {
    var ids = katDzieci().map(function (k) { return k.id; });
    var wynik = { kategorie: katDzieci().map(function (k) { return { id: k.id, nazwa: k.nazwa }; }), wydatki: [] };
    var zostaja = [];
    stan.wydatki.forEach(function (w) {
      if (w.archiwum || ids.indexOf(w.kat) < 0) { zostaja.push(w); return; }
      var ida = w.wyst.filter(function (x) { return x.rok >= odRoku; });
      if (!ida.length) { zostaja.push(w); return; }
      wynik.wydatki.push({ id: w.id, nazwa: w.nazwa, kat: w.kat, must: !!w.must, notatka: w.notatka || "", wyst: ida });
      w.wyst = w.wyst.filter(function (x) { return x.rok < odRoku; });
      if (w.wyst.length) { zostaja.push(w); }
    });
    stan.wydatki = zostaja;
    zapisz();
    return wynik;
  }
  function oddajDzieci(lista, kategorie) {
    lista.forEach(function (w) {
      if (w.kat && !stan.kategorie.some(function (k) { return k.id === w.kat; })) {
        var k = kategorie.filter(function (x) { return x.id === w.kat; })[0];
        if (k) { stan.kategorie.push({ id: k.id, nazwa: k.nazwa }); }
      }
      var jest = stan.wydatki.filter(function (x) { return x.id === w.id; })[0];
      if (jest) { jest.wyst = jest.wyst.concat(w.wyst); }
      else { stan.wydatki.push({ id: w.id, nazwa: w.nazwa, kat: w.kat || "inne", must: !!w.must, notatka: w.notatka || "", archiwum: false, wyst: w.wyst }); }
    });
    zapisz();
  }

  window.F360.zaplanowane = {
    /* Dla Bank/konta (tylko odczyt): faktyczne ruchy konta w miesiącu. */
    przeplyw: function (y, m) {
      var r = { wplaty: 0, korekty: 0, wydatki: 0, niezatwierdzona: false };
      if (!maDane(y)) { return r; }
      var byly = Object.keys(stan.lata);
      var w = stan.lata[y] && stan.lata[y].wplaty[m];
      r.wplaty = w && w.wplacona !== null && w.wplacona !== undefined ? w.wplacona : 0;
      r.niezatwierdzona = (!w || w.wplacona === null) && oblicz(y).wplata[m] > 0;
      r.korekty = korektyMiesiaca(y, m);
      wystapienia(y, m).forEach(function (x) { if (x.o.wyk !== null) { r.wydatki += x.o.wyk; } });
      r.wydatki = zaokragl(r.wydatki);
      Object.keys(stan.lata).forEach(function (k) { if (byly.indexOf(k) < 0) { delete stan.lata[k]; } });
      return r;
    },
    /* Dla Podsumowania: wpłata planowana i faktyczna oraz zapis jednej z nich (jak w oknie Zaplanowane). */
    wplataMiesiaca: function (y, m) {
      if (!maDane(y)) { return { plan: 0, fakt: null }; }
      var byly = Object.keys(stan.lata);
      var obow = oblicz(y).wplata[m];
      var w = stan.lata[y].wplaty[m];
      var r = { plan: w.zatw !== null ? w.zatw : obow, fakt: w.wplacona };
      Object.keys(stan.lata).forEach(function (k) { if (byly.indexOf(k) < 0) { delete stan.lata[k]; } });
      return r;
    },
    ustawKwote: function (y, m, tryb, v) {
      var w = rokDane(y).wplaty[m];
      if (tryb !== "plan") { w.wplacona = v; }
      else if (v === null) { w.zatw = null; w.zabl = false; }
      else { w.zatw = v; w.zabl = true; }
      zapisz();
    },
    kategorieDzieci: kategorieDzieci, wyjmijDzieci: wyjmijDzieci, oddajDzieci: oddajDzieci,
    montuj: function (k, opcje) {
      kontener = k;
      zewnetrznyTryb = !!(opcje && opcje.tryb);
      if (zewnetrznyTryb && opcje.tryb !== ui.tryb) { ustawTryb(opcje.tryb); }
      wczytajCzas();
      przerysuj();
    },
    _licz: liczWplaty,
    /* Dla Analiz (tylko odczyt): wykonane wydatki roku – plan i kwota rzeczywista. */
    porownanie: function (y) {
      var r = { planRok: 0, planOplaconych: 0, wyszlo: 0 };
      for (var m = 0; m < 12; m++) {
        wystapienia(y, m).forEach(function (x) { r.planRok += x.o.kwota; if (x.o.wyk !== null) { r.planOplaconych += x.o.kwota; r.wyszlo += x.o.wyk; } });
      }
      return r;
    },
    /* Dla Analiz (tylko odczyt): wydatki czekające w miesiącu i saldo funduszu na jego koniec. */
    nadchodzace: function (y, m) {
      var lista = wystapienia(y, m).filter(function (x) { return x.o.wyk === null; }).map(function (x) { return { nazwa: x.w.nazwa, kwota: x.o.kwota }; });
      var saldo = null;
      if (maDane(y)) {
        var byly = Object.keys(stan.lata);
        saldo = oblicz(y).saldo[m];
        Object.keys(stan.lata).forEach(function (r) { if (byly.indexOf(r) < 0) { delete stan.lata[r]; } });
      }
      return { lista: lista, saldo: saldo };
    },
    /* Kwota faktycznie wpłacona na fundusz w miesiącu (0, gdy nie zapisano). Tylko odczyt. */
    wplacono: function (y, m) { var r = stan.lata[y]; var w = r && r.wplaty[m]; return w && w.wplacona !== null && w.wplacona !== undefined ? w.wplacona : 0; },
    /* Dla ekranu Start: suma wydatków miesiąca jeszcze niewykonanych. Tylko odczyt. */
    doWykonania: function (y, m) {
      var s = 0;
      wystapienia(y, m).forEach(function (x) { if (x.o.wyk === null) { s += x.o.kwota; } });
      return zaokragl(s);
    },
    /* Wpłata obowiązująca w miesiącu. Tylko odczyt: dla roku bez żadnych danych zwraca 0 i niczego nie tworzy. */
    wplata: function (y, m) {
      if (!maDane(y)) { return 0; }
      var byly = Object.keys(stan.lata);
      var w = oblicz(y).wplata[m];
      Object.keys(stan.lata).forEach(function (r) { if (byly.indexOf(r) < 0) { delete stan.lata[r]; } });
      return w;
    }
  };
})();
