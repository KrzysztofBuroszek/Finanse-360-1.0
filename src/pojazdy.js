(function () {
  "use strict";
  var tabelaRoku = window.F360.tabela;

  var KLUCZ = "f360_pojazdy_v1";
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var WSZ = "wszystkie";
  var RODZAJE = ["OC/AC", "Paliwo", "Serwis", "Opony", "Koszt zakupu", "Dodatkowe wyposażenie", "Inne"];

  var teraz = new Date();
  var ui = {
    widok: "miesiac", rok: teraz.getFullYear(), miesiac: teraz.getMonth(), poj: null,
    otwarte: {}, dziennikOtwarty: false, formularz: null, edRodzaj: null, nowyRodzaj: false, edPoj: null, nowyPoj: false
  };
  var stan = wczytaj();
  var kontener = null;
  var tylkoMiesiac = false; /* w oknie Miesiąc: bez widoku roku i dziennika */
  var licznik = 0;

  /* ---------- dane ---------- */

  function domyslny() {
    var st = { pojazdy: [], rodzaje: [], wydatki: [], plany: {} };
    st.pojazdy.push({ id: "pj1", nazwa: "MG", leasing: true });
    st.pojazdy.push({ id: "pj2", nazwa: "Vectra", leasing: false });
    RODZAJE.forEach(function (n, i) { st.rodzaje.push({ id: "r" + (i + 1), nazwa: n, paliwo: n === "Paliwo" }); });
    return st;
  }

  function wczytaj() {
    try {
      var t = window.localStorage.getItem(KLUCZ);
      if (t) {
        var o = JSON.parse(t);
        if (o && o.pojazdy && o.rodzaje && o.wydatki && o.plany) { return o; }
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

  function aktualnyPojazd() {
    for (var i = 0; i < stan.pojazdy.length; i++) { if (stan.pojazdy[i].id === ui.poj) { return stan.pojazdy[i]; } }
    if (stan.pojazdy.length) { ui.poj = stan.pojazdy[0].id; return stan.pojazdy[0]; }
    return null;
  }

  /* Lista rodzajów do wyboru w formularzu: paliwo na początku, reszta w dotychczasowej kolejności. */
  function rodzajeDoWyboru() {
    var paliwo = stan.rodzaje.filter(function (r) { return r.paliwo; });
    var inne = stan.rodzaje.filter(function (r) { return !r.paliwo; });
    return paliwo.concat(inne);
  }

  function rodzajPoId(id) {
    for (var i = 0; i < stan.rodzaje.length; i++) { if (stan.rodzaje[i].id === id) { return stan.rodzaje[i]; } }
    return null;
  }

  function rokWydatku(w) { return parseInt(w.data.slice(0, 4), 10); }
  function miesiacWydatku(w) { return parseInt(w.data.slice(5, 7), 10) - 1; }

  /* Wydatki pojazdu w roku (m = null: cały rok), opcjonalnie dla jednego rodzaju. */
  function wydatkiPojazdu(poj, y, m, rodzajId) {
    return stan.wydatki.filter(function (w) {
      return w.poj === poj.id && rokWydatku(w) === y && (m === null || miesiacWydatku(w) === m) && (!rodzajId || w.rodzaj === rodzajId);
    }).sort(function (a, b) { return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0); });
  }

  function suma(lista) {
    var s = 0;
    lista.forEach(function (w) { s += w.kwota; });
    return zaokragl(s);
  }

  /* Plan miesięczny (1.6): osobne pole planyMies. Kwota roczna w „plany” zostaje bez zmian
     i obowiązuje, dopóki nie wpisano żadnego miesiąca. */
  function planMiesiecy(poj, rodzajId, y) {
    var r = stan.planyMies && stan.planyMies[y];
    var t = r ? r[poj.id + "|" + rodzajId] : null;
    return t && t.some(function (v) { return v !== null && v !== undefined; }) ? t : null;
  }

  function ustawPlanMiesiaca(poj, rodzajId, y, m, v) {
    if (!stan.planyMies) { stan.planyMies = {}; }
    if (!stan.planyMies[y]) { stan.planyMies[y] = {}; }
    var k = poj.id + "|" + rodzajId;
    if (!stan.planyMies[y][k]) { stan.planyMies[y][k] = [null, null, null, null, null, null, null, null, null, null, null, null]; }
    stan.planyMies[y][k][m] = v;
  }

  function sumaMiesiecy(t) {
    return zaokragl(t.reduce(function (s, v) { return s + (v || 0); }, 0));
  }

  function planRoku(poj, rodzajId, y) {
    var t = planMiesiecy(poj, rodzajId, y);
    if (t) { return sumaMiesiecy(t); }
    return planRocznyWpisany(poj, rodzajId, y);
  }

  function planRocznyWpisany(poj, rodzajId, y) {
    var r = stan.plany[y];
    var v = r ? r[poj.id + "|" + rodzajId] : undefined;
    return v === undefined || v === null ? 0 : v;
  }

  function ustawPlan(poj, rodzajId, y, v) {
    if (!stan.plany[y]) { stan.plany[y] = {}; }
    stan.plany[y][poj.id + "|" + rodzajId] = v;
  }

  function leasing(poj, y, m) {
    if (!poj.leasing) { return 0; }
    var ws = window.F360 && window.F360.wydatkiStale;
    if (!ws || !ws.planPoNazwie) { return 0; }
    var v = ws.planPoNazwie(poj.nazwa, y, m);
    return v === null ? 0 : v;
  }

  function leasingRoku(poj, y) {
    var s = 0;
    for (var m = 0; m < 12; m++) { s += leasing(poj, y, m); }
    return zaokragl(s);
  }

  /* ---------- spalanie ---------- */

  /* Dla każdego tankowania z przebiegiem liczy spalanie względem poprzedniego tankowania z przebiegiem.
     Wynik: mapa id -> { km, litry, l100, przyblizone }. */
  function spalanieTankowan(poj) {
    var wynik = {};
    var paliwa = stan.wydatki.filter(function (w) {
      var r = rodzajPoId(w.rodzaj);
      return w.poj === poj.id && r && r.paliwo && w.przebieg !== null && w.przebieg !== undefined;
    }).sort(function (a, b) {
      if (a.data !== b.data) { return a.data < b.data ? -1 : 1; }
      return a.przebieg - b.przebieg;
    });
    for (var i = 1; i < paliwa.length; i++) {
      var w = paliwa[i];
      var pop = paliwa[i - 1];
      var km = w.przebieg - pop.przebieg;
      if (km > 0 && w.litry > 0) {
        wynik[w.id] = { km: km, litry: w.litry, l100: w.litry / km * 100, przyblizone: !(w.pelny && pop.pelny) };
      }
    }
    return wynik;
  }

  /* Średnie spalanie ważone dla listy wydatków (suma litrów / suma km). */
  function srednieSpalanie(poj, lista) {
    var sp = spalanieTankowan(poj);
    var l = 0;
    var km = 0;
    var przyb = false;
    lista.forEach(function (w) {
      if (sp[w.id]) { l += sp[w.id].litry; km += sp[w.id].km; if (sp[w.id].przyblizone) { przyb = true; } }
    });
    if (km <= 0) { return null; }
    return { l100: l / km * 100, przyblizone: przyb };
  }

  function litrySuma(lista) {
    var s = 0;
    lista.forEach(function (w) { if (w.litry) { s += w.litry; } });
    return s;
  }

  /* ---------- liczby i DOM ---------- */

  function liczba(tekst) {
    var t = String(tekst).replace(/\s/g, "").replace(",", ".");
    if (t === "") { return null; }
    var n = parseFloat(t);
    return isNaN(n) ? null : n;
  }

  function zaokragl(n) { return Math.round(n * 100) / 100; }

  function zl(n) {
    var r = zaokragl(n);
    var ulamek = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: ulamek, maximumFractionDigits: 2 }) + " zł";
  }

  function l100(sp) {
    return (sp.przyblizone ? "~" : "") + (Math.round(sp.l100 * 10) / 10).toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " l/100 km";
  }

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
    kontener.appendChild(el("h1", { text: "Koszty pojazdu" }));
    var wszystkie = ui.poj === WSZ && stan.pojazdy.length > 1;
    if (tylkoMiesiac) { ui.widok = "miesiac"; }
    var poj = wszystkie ? null : aktualnyPojazd();
    if (!wszystkie && ui.poj === WSZ) { ui.poj = poj ? poj.id : null; }
    kontener.appendChild(wyborPojazdu());
    if (wszystkie) {
      if (!tylkoMiesiac) { kontener.appendChild(zakladki()); }
      kontener.appendChild(ui.widok === "miesiac" ? widokWszystkichMiesiac() : widokWszystkichRok());
      if (!tylkoMiesiac) { kontener.appendChild(dziennik(null)); }
      return;
    }
    if (!poj) {
      kontener.appendChild(el("p", { class: "notka", text: "Brak pojazdów. Dodaj pojazd." }));
      return;
    }
    if (!tylkoMiesiac) { kontener.appendChild(zakladki()); }
    kontener.appendChild(ui.widok === "miesiac" ? widokMiesiaca(poj) : widokRoku(poj));
    if (!tylkoMiesiac) { kontener.appendChild(dziennik(poj)); }
  }

  /* Dziennik pojazdu: cała historia wydatków pojazdu ze wszystkich lat, od najnowszych, razem z notatkami. */
  function dziennik(poj) {
    var wszystkie = stan.wydatki.filter(function (w) { return poj ? w.poj === poj.id : pojazdPoId(w.poj) !== null; }).sort(function (a, b) {
      return a.data < b.data ? 1 : (a.data > b.data ? -1 : 0);
    });
    var sp = {};
    (poj ? [poj] : stan.pojazdy).forEach(function (p) {
      var m = spalanieTankowan(p);
      Object.keys(m).forEach(function (k) { sp[k] = m[k]; });
    });
    var d = el("details", { class: "kategoria", id: "dziennik-pojazdu" });
    if (ui.dziennikOtwarty) { d.open = true; }
    d.addEventListener("toggle", function () { ui.dziennikOtwarty = d.open; });
    d.appendChild(el("summary", null, [
      el("span", { class: "kat-nazwa", text: poj ? "Dziennik pojazdu – " + poj.nazwa : "Dziennik pojazdów – wszystkie" }),
      el("span", { class: "kat-suma", text: wszystkie.length + " " + (wszystkie.length === 1 ? "wpis" : "wpisów") })
    ]));
    var tresc = el("div", { class: "kat-tresc" });
    if (!wszystkie.length) { tresc.appendChild(el("div", { class: "puste", text: "Brak wpisów." })); }
    var rokBiezacy = null;
    wszystkie.forEach(function (w) {
      var rok = rokWydatku(w);
      if (rok !== rokBiezacy) {
        rokBiezacy = rok;
        var sumaR = suma(wszystkie.filter(function (x) { return rokWydatku(x) === rok; }));
        tresc.appendChild(el("div", { class: "dziennik-rok", text: rok + " · razem " + zl(sumaR) }));
      }
      var r = rodzajPoId(w.rodzaj);
      var opis = [];
      if (!poj) { var pj = pojazdPoId(w.poj); opis.push(pj ? pj.nazwa : "?"); }
      opis.push(r ? r.nazwa : "Inne");
      if (r && r.paliwo) {
        if (w.litry) { opis.push((Math.round(w.litry * 100) / 100).toLocaleString("pl-PL") + " l"); }
        if (w.przebieg !== null && w.przebieg !== undefined) { opis.push(w.przebieg.toLocaleString("pl-PL") + " km"); }
        if (sp[w.id]) { opis.push(l100(sp[w.id])); }
      }
      var nazwa = [el("span", { text: dataPl(w.data) }), el("small", { text: opis.join(" · ") })];
      if (w.notatka) { nazwa.push(el("small", { class: "notatka-dziennika", text: w.notatka })); }
      tresc.appendChild(el("div", { class: "wiersz pozycja wpis-dziennika" }, [
        el("div", { class: "nazwa" }, nazwa),
        el("strong", { text: zl(w.kwota) }),
        el("button", { class: "usun", "aria-label": "Edytuj wydatek z " + dataPl(w.data), text: "✎", onclick: function () {
          ui.poj = w.poj; ui.rok = rokWydatku(w); ui.miesiac = miesiacWydatku(w); ui.widok = "miesiac";
          ui.formularz = { tryb: "edycja", id: w.id }; ui.otwarte[w.rodzaj] = true; przerysuj();
        } })
      ]));
    });
    d.appendChild(tresc);
    return d;
  }

  function wyborPojazdu() {
    var kont = el("div");
    var pasek = el("div", { class: "pojazdy" });
    stan.pojazdy.forEach(function (p) {
      pasek.appendChild(el("button", {
        class: p.id === ui.poj ? "aktywny" : "", "data-poj": p.nazwa, text: p.nazwa,
        onclick: function () { ui.poj = p.id; ui.formularz = null; przerysuj(); }
      }));
    });
    if (stan.pojazdy.length > 1) {
      pasek.appendChild(el("button", {
        class: ui.poj === WSZ ? "aktywny" : "", "data-poj": "Wszystkie", id: "poj-wszystkie", text: "Wszystkie",
        onclick: function () { ui.poj = WSZ; ui.formularz = null; przerysuj(); }
      }));
    }
    pasek.appendChild(el("button", { class: "dodaj", "aria-label": "Dodaj pojazd", text: "+", onclick: function () { ui.nowyPoj = true; przerysuj(); } }));
    kont.appendChild(pasek);
    if (ui.nowyPoj) { kont.appendChild(edytorPojazdu(null)); }
    return kont;
  }

  function zakladki() {
    function przycisk(klucz, tekst) {
      return el("button", { class: ui.widok === klucz ? "aktywna" : "", text: tekst, onclick: function () { ui.widok = klucz; ui.formularz = null; przerysuj(); } });
    }
    return el("div", { class: "zakladki" }, [przycisk("miesiac", "Miesiąc"), przycisk("rok", "Rok")]);
  }

  function nawigacja(tytul, wstecz, dalej) {
    return el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni", text: "‹", onclick: wstecz }),
      el("div", { class: "tytul", text: tytul }),
      el("button", { "aria-label": "Następny", text: "›", onclick: dalej })
    ]);
  }

  /* ---------- pojazdy i rodzaje: edytory ---------- */

  function edytorPojazdu(p) {
    var nazwa = poleTekstu(p ? p.nazwa : "", "Nazwa pojazdu");
    var cb = el("input", { type: "checkbox", class: "ptaszek", "aria-label": "Pojazd na leasingu" });
    cb.checked = p ? !!p.leasing : false;
    var komunikat = el("p", { class: "notka", text: "Rata leasingu jest pobierana z Wydatków stałych: pozycja o takiej samej nazwie jak pojazd." });
    var pasek = el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", text: p ? "Zapisz" : "Dodaj pojazd", onclick: function () {
        var n = nazwa.value.trim();
        if (!n) { nazwa.focus(); return; }
        if (p) { p.nazwa = n; p.leasing = cb.checked; ui.edPoj = null; }
        else {
          var np = { id: noweId("pj"), nazwa: n, leasing: cb.checked };
          stan.pojazdy.push(np); ui.poj = np.id; ui.nowyPoj = false;
        }
        zapisz(); przerysuj();
      } }),
      el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.edPoj = null; ui.nowyPoj = false; przerysuj(); } })
    ]);
    if (p) {
      pasek.appendChild(el("button", { class: "przycisk cichy", text: "Usuń pojazd", onclick: function () {
        if (window.confirm("Usunąć pojazd „" + p.nazwa + "” razem ze wszystkimi jego wydatkami i planami?")) {
          stan.pojazdy = stan.pojazdy.filter(function (x) { return x.id !== p.id; });
          stan.wydatki = stan.wydatki.filter(function (w) { return w.poj !== p.id; });
          Object.keys(stan.plany).forEach(function (r) {
            Object.keys(stan.plany[r]).forEach(function (k) { if (k.indexOf(p.id + "|") === 0) { delete stan.plany[r][k]; } });
          });
          Object.keys(stan.planyMies || {}).forEach(function (r) {
            Object.keys(stan.planyMies[r]).forEach(function (k) { if (k.indexOf(p.id + "|") === 0) { delete stan.planyMies[r][k]; } });
          });
          ui.edPoj = null; ui.poj = null; zapisz(); przerysuj();
        }
      } }));
    }
    return el("div", { class: "edytor" }, [
      el("div", { class: "formularz" }, [
        el("div", { class: "pelny" }, [nazwa]),
        el("label", { class: "wiersz-cb pelny" }, [cb, el("span", { text: "Pojazd na leasingu (pokaż ratę z Wydatków stałych)" })])
      ]),
      komunikat, pasek
    ]);
  }

  function edytorRodzaju(r) {
    var nazwa = poleTekstu(r ? r.nazwa : "", "Nazwa rodzaju kosztu");
    var cb = el("input", { type: "checkbox", class: "ptaszek", "aria-label": "To paliwo" });
    cb.checked = r ? !!r.paliwo : false;
    var komunikat = el("p", { class: "notka" });
    var pasek = el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", text: r ? "Zapisz" : "Dodaj rodzaj", onclick: function () {
        var n = nazwa.value.trim();
        if (!n) { nazwa.focus(); return; }
        if (r) { r.nazwa = n; r.paliwo = cb.checked; ui.edRodzaj = null; }
        else { stan.rodzaje.push({ id: noweId("r"), nazwa: n, paliwo: cb.checked }); ui.nowyRodzaj = false; }
        zapisz(); przerysuj();
      } }),
      el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.edRodzaj = null; ui.nowyRodzaj = false; przerysuj(); } })
    ]);
    if (r) {
      pasek.appendChild(el("button", { class: "przycisk cichy", text: "Usuń rodzaj", onclick: function () {
        var uzyte = stan.wydatki.some(function (w) { return w.rodzaj === r.id; });
        if (uzyte) { komunikat.textContent = "Rodzaj ma wpisane wydatki. Najpierw je usuń lub zmień ich rodzaj."; return; }
        if (window.confirm("Usunąć rodzaj kosztu „" + r.nazwa + "”?")) {
          stan.rodzaje = stan.rodzaje.filter(function (x) { return x.id !== r.id; });
          ui.edRodzaj = null; zapisz(); przerysuj();
        }
      } }));
    }
    return el("div", { class: "edytor" }, [
      el("div", { class: "formularz" }, [
        el("div", { class: "pelny" }, [nazwa]),
        el("label", { class: "wiersz-cb pelny" }, [cb, el("span", { text: "To paliwo (litry, cena za litr, przebieg, spalanie)" })])
      ]),
      komunikat, pasek
    ]);
  }

  function pojazdPoId(id) {
    for (var i = 0; i < stan.pojazdy.length; i++) { if (stan.pojazdy[i].id === id) { return stan.pojazdy[i]; } }
    return null;
  }

  /* ---------- wszystkie pojazdy (sumy) ---------- */

  /* Koszt pojazdu w miesiącu (m = null: cały rok): wydatki + rata leasingu z Wydatków stałych. */
  function kosztPojazdu(p, y, m) {
    var w = suma(wydatkiPojazdu(p, y, m, null));
    var l = m === null ? leasingRoku(p, y) : leasing(p, y, m);
    return { wydatki: w, leasing: l, razem: zaokragl(w + l) };
  }

  function kartaSum(y, m) {
    var wiersze = [];
    var razem = 0;
    stan.pojazdy.forEach(function (p) {
      var k = kosztPojazdu(p, y, m);
      razem += k.razem;
      wiersze.push(el("div", { class: "wiersz wiersz-poj", "data-poj": p.nazwa }, [
        el("div", { class: "nazwa" }, [el("span", { text: p.nazwa }), k.leasing > 0 ? el("small", { text: "w tym leasing " + zl(k.leasing) }) : null]),
        el("strong", { text: zl(k.razem) })
      ]));
    });
    wiersze.push(el("div", { class: "wynik" }, [el("span", { text: "Razem wszystkie pojazdy" }), el("strong", { class: "w-razem", text: zl(razem) })]));
    return el("div", { class: "karta" }, wiersze);
  }

  /* Wydatki wszystkich pojazdów w roku (m = null: cały rok), dla jednego rodzaju lub (rodzajId = null) wszystkich. */
  function wydatkiWszystkich(y, m, rodzajId) {
    var wynik = [];
    stan.pojazdy.forEach(function (p) { wynik = wynik.concat(wydatkiPojazdu(p, y, m, rodzajId)); });
    return wynik.sort(function (a, b) { return a.data < b.data ? -1 : (a.data > b.data ? 1 : 0); });
  }

  /* Blok rodzaju kosztu dla widoku „Wszystkie” (miesiąc): suma, wpisy z nazwą pojazdu i notatką. */
  function blokRodzajuWszystkie(r, y, m) {
    var lista = wydatkiWszystkich(y, m, r.id);
    var d = el("details", { class: "kategoria", "data-rodzaj": r.nazwa });
    if (ui.otwarte[r.id]) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte[r.id] = d.open; });
    d.appendChild(el("summary", null, [el("span", { class: "kat-nazwa", text: r.nazwa }), el("span", { class: "kat-suma", text: zl(suma(lista)) })]));
    var tresc = el("div", { class: "kat-tresc" });
    if (r.paliwo && litrySuma(lista) > 0) {
      tresc.appendChild(el("div", { class: "wiersz podwiersz" }, [el("div", { class: "nazwa", text: "W miesiącu: " + (Math.round(litrySuma(lista) * 100) / 100).toLocaleString("pl-PL") + " l" })]));
    }
    lista.forEach(function (w) {
      var pj = pojazdPoId(w.poj);
      var opis = [pj ? pj.nazwa : "?"];
      if (w.notatka) { opis.push(w.notatka); }
      tresc.appendChild(el("div", { class: "wiersz pozycja wpis" }, [
        el("div", { class: "nazwa" }, [el("span", { text: dataPl(w.data) }), el("small", { text: opis.join(" — ") })]),
        el("strong", { class: "wpis-kwota", text: zl(w.kwota) }),
        el("button", { class: "usun", "aria-label": "Edytuj wydatek z " + dataPl(w.data), text: "✎", onclick: function () {
          ui.poj = w.poj; ui.formularz = { tryb: "edycja", id: w.id }; ui.otwarte[r.id] = true; przerysuj();
        } })
      ]));
    });
    if (!lista.length) { tresc.appendChild(el("div", { class: "puste", text: "Brak wydatków w tym miesiącu." })); }
    d.appendChild(tresc);
    return d;
  }

  function widokWszystkichMiesiac() {
    var y = ui.rok; var m = ui.miesiac;
    var kont = el("div");
    kont.appendChild(nawigacja(MIESIACE[m] + " " + y,
      function () { if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; } przerysuj(); },
      function () { if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; } przerysuj(); }));
    kont.appendChild(kartaSum(y, m));
    stan.rodzaje.forEach(function (r) { kont.appendChild(blokRodzajuWszystkie(r, y, m)); });
    var lm = 0;
    stan.pojazdy.forEach(function (p) { lm += leasing(p, y, m); });
    if (lm > 0) {
      kont.appendChild(el("div", { class: "karta" }, [el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Raty leasingu (z Wydatków stałych)" }), el("strong", { class: "s-leasing", text: zl(zaokragl(lm)) })])]));
    }
    kont.appendChild(el("p", { class: "notka", text: "Wybierz pojazd powyżej, aby dodać lub edytować wydatki." }));
    return kont;
  }

  function widokWszystkichRok() {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));
    kont.appendChild(kartaSum(y, null));
    var siatka = el("div", { class: "kafelki" });
    for (var m = 0; m < 12; m++) {
      (function (m) {
        var s = 0;
        stan.pojazdy.forEach(function (p) { s += kosztPojazdu(p, y, m).razem; });
        siatka.appendChild(el("button", { class: "kafelek", onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); } }, [
          el("span", { class: "mies", text: MIESIACE[m] }),
          el("span", { class: "kw", text: zl(s) })
        ]));
      })(m);
    }
    siatka.className += " tylko-waski";
    kont.appendChild(siatka);
    var wiersze = [];
    var razem = []; for (var a = 0; a < 12; a++) { razem.push(0); }
    stan.pojazdy.forEach(function (p) {
      var v = []; for (var b = 0; b < 12; b++) { var k = kosztPojazdu(p, y, b).razem; v.push(k); razem[b] += k; }
      wiersze.push({ nazwa: p.nazwa + (p.leasing ? " (z leasingiem)" : ""), wart: v, wciecie: true, klasa: "t-poz" });
    });
    wiersze.push({ nazwa: "Razem wszystkie pojazdy", wart: razem, klasa: "t-wynik" });
    var tab = tabelaRoku(wiersze, function (m2) { ui.miesiac = m2; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    kont.appendChild(tab);

    /* Podział na rodzaje kosztów: tabela (szeroki ekran) i karta z planem roku (suma planów pojazdów). */
    var wiersze2 = [];
    var razem2 = []; for (var a2 = 0; a2 < 12; a2++) { razem2.push(0); }
    stan.rodzaje.forEach(function (rd) {
      var v2 = []; for (var b2 = 0; b2 < 12; b2++) { var s3 = suma(wydatkiWszystkich(y, b2, rd.id)); v2.push(s3); razem2[b2] += s3; }
      wiersze2.push({ nazwa: rd.nazwa, wart: v2, wciecie: true, klasa: "t-poz" });
    });
    var lv2 = []; var maLeasing = false;
    for (var c2 = 0; c2 < 12; c2++) { var l2 = 0; stan.pojazdy.forEach(function (p) { l2 += leasing(p, y, c2); }); lv2.push(zaokragl(l2)); razem2[c2] += l2; if (l2 > 0) { maLeasing = true; } }
    if (maLeasing) { wiersze2.push({ nazwa: "Raty leasingu (Wydatki stałe)", wart: lv2, wciecie: true, klasa: "t-poz" }); }
    wiersze2.push({ nazwa: "Razem wszystkie pojazdy", wart: razem2.map(zaokragl), klasa: "t-wynik" });
    var tab2 = tabelaRoku(wiersze2, function (m2) { ui.miesiac = m2; ui.widok = "miesiac"; przerysuj(); });
    tab2.className += " tylko-szeroki";
    kont.appendChild(el("h2", { class: "tylko-szeroki", text: "Według rodzaju kosztu" }));
    kont.appendChild(tab2);

    var rodz = el("div", { class: "karta" }, [el("h2", { text: "Rodzaje kosztów w roku" })]);
    stan.rodzaje.forEach(function (r) {
      var sr = suma(wydatkiWszystkich(y, null, r.id));
      var pl = 0; stan.pojazdy.forEach(function (p) { pl += planRoku(p, r.id, y); });
      pl = zaokragl(pl);
      var przekroczone = pl > 0 && sr > pl;
      rodz.appendChild(el("div", { class: "wiersz rodzaj-roku", "data-rodzaj": r.nazwa }, [
        el("div", { class: "nazwa" }, [
          el("span", { text: r.nazwa }),
          pl > 0 ? el("small", { class: przekroczone ? "przekroczono" : "", text: "plan " + zl(pl) + (przekroczone ? " · przekroczono o " + zl(sr - pl) : "") }) : null
        ]),
        el("strong", { text: zl(sr) })
      ]));
    });
    kont.appendChild(rodz);
    return kont;
  }

  /* ---------- formularz wydatku ---------- */

  function formularzWydatku(poj, w) {
    var F = ui.formularz;
    var data = el("input", { type: "date", "aria-label": "Data" });
    data.value = w ? w.data : dzisiaj();
    var rodzaj = el("select", { "aria-label": "Rodzaj kosztu" });
    rodzajeDoWyboru().forEach(function (r) {
      var o = el("option", { value: r.id, text: r.nazwa });
      if ((w && w.rodzaj === r.id) || (!w && F.rodzaj === r.id)) { o.selected = true; }
      rodzaj.appendChild(o);
    });
    var kwota = poleLiczby(w ? w.kwota : null, "Kwota (zł)");
    var notatka = poleTekstu(w ? w.notatka : "", "Notatka (opcjonalnie)");
    var litry = poleLiczby(w && w.litry ? w.litry : null, "Litry");
    var cena = poleLiczby(w && w.cena ? w.cena : null, "Cena za litr");
    var przebieg = poleLiczby(w && w.przebieg !== undefined ? w.przebieg : null, "Przebieg (km)");
    var cb = el("input", { type: "checkbox", class: "ptaszek", "aria-label": "Tankowanie do pełna" });
    cb.checked = w ? !!w.pelny : true;
    var kwotaReczna = !!w;

    var paliwoBlok = el("div", { class: "pelny formularz wew" }, [
      litry, cena, el("div", { class: "pelny" }, [przebieg]),
      el("label", { class: "wiersz-cb pelny" }, [cb, el("span", { text: "Tankowanie do pełna" })])
    ]);

    function przelicz() {
      if (kwotaReczna) { return; }
      var l = liczba(litry.value);
      var c = liczba(cena.value);
      if (l !== null && c !== null) { kwota.value = String(zaokragl(l * c)).replace(".", ","); }
    }
    function pokazPaliwo() {
      var r = rodzajPoId(rodzaj.value);
      paliwoBlok.style.display = r && r.paliwo ? "" : "none";
    }
    litry.addEventListener("input", przelicz);
    cena.addEventListener("input", przelicz);
    kwota.addEventListener("input", function () { kwotaReczna = true; });
    rodzaj.addEventListener("change", pokazPaliwo);
    pokazPaliwo();

    return el("div", { class: "edytor", id: "formularz-wydatku" }, [
      el("div", { class: "formularz" }, [data, rodzaj, kwota, notatka, paliwoBlok]),
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", text: w ? "Zapisz" : "Dodaj wydatek", onclick: function () {
          var k = liczba(kwota.value);
          if (!data.value) { data.focus(); return; }
          if (k === null) { kwota.focus(); return; }
          var r = rodzajPoId(rodzaj.value);
          var rekord = w || { id: noweId("w"), poj: poj.id };
          rekord.data = data.value; rekord.rodzaj = rodzaj.value; rekord.kwota = k; rekord.notatka = notatka.value.trim();
          if (r && r.paliwo) {
            rekord.litry = liczba(litry.value); rekord.cena = liczba(cena.value);
            rekord.przebieg = liczba(przebieg.value); rekord.pelny = cb.checked;
          } else { delete rekord.litry; delete rekord.cena; delete rekord.przebieg; delete rekord.pelny; }
          if (!w) { stan.wydatki.push(rekord); }
          ui.rok = rokWydatku(rekord); ui.miesiac = miesiacWydatku(rekord);
          ui.otwarte[rekord.rodzaj] = true;
          ui.formularz = null; zapisz(); przerysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { ui.formularz = null; przerysuj(); } }),
        w ? el("button", { class: "przycisk cichy", text: "Usuń wydatek", onclick: function () {
          if (window.confirm("Usunąć ten wydatek?")) {
            stan.wydatki = stan.wydatki.filter(function (x) { return x.id !== w.id; });
            ui.formularz = null; zapisz(); przerysuj();
          }
        } }) : null
      ])
    ]);
  }

  /* ---------- widok miesiąca ---------- */

  function widokMiesiaca(poj) {
    var y = ui.rok;
    var m = ui.miesiac;
    var kont = el("div");

    kont.appendChild(nawigacja(MIESIACE[m] + " " + y,
      function () { if (ui.miesiac === 0) { ui.miesiac = 11; ui.rok--; } else { ui.miesiac--; } przerysuj(); },
      function () { if (ui.miesiac === 11) { ui.miesiac = 0; ui.rok++; } else { ui.miesiac++; } przerysuj(); }));

    var lista = wydatkiPojazdu(poj, y, m, null);
    var wiersze = [el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Wydatki w miesiącu" }), el("strong", { class: "s-wydatki", text: zl(suma(lista)) })])];
    if (poj.leasing) {
      wiersze.push(el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Rata leasingu (z Wydatków stałych)" }), el("strong", { class: "s-leasing", text: zl(leasing(poj, y, m)) })]));
    }
    kont.appendChild(el("div", { class: "karta" }, wiersze));

    var pasekGora = el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", id: "dodaj-wydatek", text: "+ Dodaj wydatek", onclick: function () { ui.formularz = { tryb: "nowy", rodzaj: rodzajeDoWyboru().length ? rodzajeDoWyboru()[0].id : null }; przerysuj(); } })
    ]);
    kont.appendChild(pasekGora);
    if (ui.formularz && ui.formularz.tryb === "nowy") { kont.appendChild(formularzWydatku(poj, null)); }

    stan.rodzaje.forEach(function (r) { kont.appendChild(blokRodzaju(poj, r, y, m)); });

    var dol = el("div", { class: "pasek" }, [
      el("button", { class: "przycisk cichy", text: "+ Rodzaj kosztu", onclick: function () { ui.nowyRodzaj = true; przerysuj(); } }),
      el("button", { class: "przycisk cichy", text: "Edytuj pojazd", onclick: function () { ui.edPoj = poj.id; przerysuj(); } })
    ]);
    kont.appendChild(dol);
    if (ui.nowyRodzaj) { kont.appendChild(edytorRodzaju(null)); }
    if (ui.edPoj === poj.id) { kont.appendChild(edytorPojazdu(poj)); }
    return kont;
  }

  function blokRodzaju(poj, r, y, m) {
    var wMies = wydatkiPojazdu(poj, y, m, r.id);
    var sumaMies = suma(wMies);
    var d = el("details", { class: "kategoria", "data-rodzaj": r.nazwa });
    if (ui.otwarte[r.id]) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte[r.id] = d.open; });
    d.appendChild(el("summary", null, [el("span", { class: "kat-nazwa", text: r.nazwa }), el("span", { class: "kat-suma", text: zl(sumaMies) })]));

    var tresc = el("div", { class: "kat-tresc" });

    if (r.paliwo) { wierszPlanuPaliwa(tresc, poj, r, y, m, sumaMies); }
    else {
      var wRoku = wydatkiPojazdu(poj, y, null, r.id);
      var plan = planRoku(poj, r.id, y);
      var zostalo = zaokragl(plan - suma(wRoku));
      tresc.appendChild(el("div", { class: "wiersz podwiersz plan" }, [
        el("div", { class: "nazwa" }, [
          el("span", { text: "Plan roku " + y }),
          plan > 0 ? el("small", { class: zostalo < 0 ? "przekroczono" : "", text: zostalo < 0 ? "przekroczono o " + zl(-zostalo) : "pozostało " + zl(zostalo) }) : null
        ]),
        poleKwoty(plan === 0 ? null : plan, function (v) { ustawPlan(poj, r.id, y, v === null ? 0 : v); zapisz(); przerysuj(); }, "Plan roku: " + r.nazwa)
      ]));
    }

    if (r.paliwo) {
      var sr = srednieSpalanie(poj, wMies);
      if (sr || litrySuma(wMies) > 0) {
        tresc.appendChild(el("div", { class: "wiersz podwiersz" }, [
          el("div", { class: "nazwa", text: "W miesiącu: " + (Math.round(litrySuma(wMies) * 100) / 100).toLocaleString("pl-PL") + " l" }),
          el("strong", { class: "spalanie-mies", text: sr ? l100(sr) : "brak danych o spalaniu" })
        ]));
      }
    }

    var sp = r.paliwo ? spalanieTankowan(poj) : {};
    wMies.forEach(function (w) {
      if (ui.formularz && ui.formularz.tryb === "edycja" && ui.formularz.id === w.id) { tresc.appendChild(formularzWydatku(poj, w)); return; }
      var opis = [];
      if (w.notatka) { opis.push(w.notatka); }
      if (r.paliwo) {
        var czesci = [];
        if (w.litry) { czesci.push((Math.round(w.litry * 100) / 100).toLocaleString("pl-PL") + " l"); }
        if (w.cena) { czesci.push(w.cena.toLocaleString("pl-PL") + " zł/l"); }
        if (w.przebieg !== null && w.przebieg !== undefined) { czesci.push(w.przebieg.toLocaleString("pl-PL") + " km"); }
        if (sp[w.id]) { czesci.push(l100(sp[w.id])); }
        if (czesci.length) { opis.push(czesci.join(" · ")); }
      }
      tresc.appendChild(el("div", { class: "wiersz pozycja wpis" }, [
        el("div", { class: "nazwa" }, [
          el("span", { text: dataPl(w.data) }),
          opis.length ? el("small", { text: opis.join(" — ") }) : null
        ]),
        el("strong", { class: "wpis-kwota", text: zl(w.kwota) }),
        el("button", { class: "usun", "aria-label": "Edytuj wydatek z " + dataPl(w.data), text: "✎", onclick: function () { ui.formularz = { tryb: "edycja", id: w.id }; ui.otwarte[r.id] = true; przerysuj(); } })
      ]));
    });
    if (!wMies.length) { tresc.appendChild(el("div", { class: "puste", text: "Brak wydatków w tym miesiącu." })); }

    if (ui.edRodzaj === r.id) { tresc.appendChild(edytorRodzaju(r)); }
    else {
      tresc.appendChild(el("div", { class: "pasek" }, [
        el("button", { class: "przycisk cichy", text: "Edytuj rodzaj", onclick: function () { ui.edRodzaj = r.id; ui.otwarte[r.id] = true; przerysuj(); } })
      ]));
    }
    d.appendChild(tresc);
    return d;
  }

  function zostaloTekst(plan, wydano) {
    var z = zaokragl(plan - wydano);
    return z < 0 ? "przekroczono o " + zl(-z) : "zostało " + zl(z);
  }

  /* Pojazdy: plan paliwa tylko do odczytu; wpisuje się go w Plan roku → Paliwo. */
  function wierszPlanuPaliwa(tresc, poj, r, y, m, sumaMies) {
    var t = planMiesiecy(poj, r.id, y);
    var plan = t ? (t[m] || 0) : planRocznyWpisany(poj, r.id, y);
    var wydano = t ? sumaMies : suma(wydatkiPojazdu(poj, y, null, r.id));
    tresc.appendChild(el("div", { class: "wiersz podwiersz plan plan-paliwa" }, [
      el("div", { class: "nazwa" }, [
        el("span", { text: t ? "Plan: " + MIESIACE[m] + " " + y : "Plan roku " + y }),
        plan > 0 ? el("small", { class: wydano > plan ? "przekroczono" : "", text: zostaloTekst(plan, wydano) }) : null
      ]),
      el("strong", { text: zl(plan) })
    ]));
    if (!tylkoMiesiac && window.F360.przejdzDo) {
      tresc.appendChild(el("div", { class: "pasek" }, [
        el("button", { class: "przycisk cichy ustaw-plan", text: "Ustaw w Plan roku → Paliwo", onclick: function () { window.F360.przejdzDo("paliwo", "plan"); } })
      ]));
    }
  }

  /* ---------- Plan roku → Paliwo ---------- */

  var planKontener = null;
  var taSama = {};

  /* Po zmianie jednego miesiąca tylko przelicza sumy – pola zostają, więc kursor nie znika. */
  function odswiezSumy(karta, p, r, y) {
    karta.querySelector(".suma-paliwa").textContent = zl(planRoku(p, r.id, y));
    var nota = karta.querySelector(".notka.roczna");
    if (nota) { nota.hidden = !!planMiesiecy(p, r.id, y); }
    var razem = 0;
    stan.pojazdy.forEach(function (x) {
      stan.rodzaje.filter(function (z) { return z.paliwo; }).forEach(function (z) { razem = zaokragl(razem + planRoku(x, z.id, y)); });
    });
    var pole = planKontener.querySelector(".paliwo-razem");
    if (pole) { pole.textContent = zl(razem); }
  }

  function rysujPlanPaliwa() {
    zapamietajCzas();
    var y = ui.rok;
    var k = planKontener;
    k.innerHTML = "";
    k.appendChild(el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni rok", text: "‹", onclick: function () { ui.rok--; rysujPlanPaliwa(); } }),
      el("div", { class: "tytul", text: "Rok " + y }),
      el("button", { "aria-label": "Następny rok", text: "›", onclick: function () { ui.rok++; rysujPlanPaliwa(); } })
    ]));
    var paliwa = stan.rodzaje.filter(function (r) { return r.paliwo; });
    var razem = 0;
    stan.pojazdy.forEach(function (p) {
      paliwa.forEach(function (r) {
        var t = planMiesiecy(p, r.id, y);
        var reczny = planRocznyWpisany(p, r.id, y);
        var rocznie = planRoku(p, r.id, y);
        razem = zaokragl(razem + rocznie);
        var klucz = p.id + "|" + r.id;
        var pole = poleKwoty(taSama[klucz], null, "Kwota na każdy miesiąc: " + p.nazwa);
        var karta = el("div", { class: "karta plan-paliwo", "data-pojazd": p.nazwa }, [
          el("h2", { text: p.nazwa + (paliwa.length > 1 ? " · " + r.nazwa : "") }),
          !t && reczny > 0 ? el("p", { class: "notka roczna", text: "Dotychczasowa kwota roczna: " + zl(reczny) + ". Obowiązuje, dopóki nie wpiszesz miesięcy." }) : null,
          el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Ta sama kwota co miesiąc" }), pole]),
          el("div", { class: "pasek" }, [el("button", { class: "przycisk cichy wszystkie-mies", text: "Wpisz we wszystkie miesiące", onclick: function () {
            var v = liczba(pole.value);
            if (v === null || v < 0) { pole.focus(); return; }
            if (planMiesiecy(p, r.id, y) && !window.confirm("Zastąpić wpisane już miesiące (" + p.nazwa + ", " + y + ") kwotą " + zl(v) + "?")) { return; }
            for (var m = 0; m < 12; m++) { ustawPlanMiesiaca(p, r.id, y, m, v); }
            taSama[klucz] = v; zapisz(); rysujPlanPaliwa();
          } })])
        ]);
        MIESIACE.forEach(function (n, m) {
          karta.appendChild(el("div", { class: "wiersz" }, [
            el("div", { class: "nazwa", text: n }),
            poleKwoty(t ? t[m] : null, function (v) { ustawPlanMiesiaca(p, r.id, y, m, v); zapisz(); odswiezSumy(karta, p, r, y); }, p.nazwa + " " + n)
          ]));
        });
        karta.appendChild(el("div", { class: "suma wiersz-sum" }, [el("span", { class: "nazwa", text: "Suma roczna" }), el("strong", { class: "suma-paliwa", text: zl(rocznie) })]));
        k.appendChild(karta);
      });
    });
    if (!stan.pojazdy.length || !paliwa.length) { k.appendChild(el("p", { class: "notka", text: "Brak pojazdu lub rodzaju kosztu oznaczonego jako paliwo (okno Pojazdy)." })); }
    else { k.appendChild(el("div", { class: "karta" }, [el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Paliwo razem w roku " + y }), el("strong", { class: "paliwo-razem", text: zl(razem) })])])); }
  }

  /* ---------- widok roczny ---------- */

  function widokRoku(poj) {
    var y = ui.rok;
    var kont = el("div");
    kont.appendChild(nawigacja("Rok " + y, function () { ui.rok--; przerysuj(); }, function () { ui.rok++; przerysuj(); }));

    var wRoku = wydatkiPojazdu(poj, y, null, null);
    var sumaRoku = suma(wRoku);
    var planRazem = 0;
    stan.rodzaje.forEach(function (r) { planRazem += planRoku(poj, r.id, y); });
    var wiersze = [
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Wydatki w roku" }), el("strong", { class: "r-wydatki", text: zl(sumaRoku) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Plan roku razem" }), el("strong", { class: "r-plan", text: zl(planRazem) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Pozostało z planu" }), el("strong", { class: "r-pozostalo", text: zl(planRazem - sumaRoku) })])
    ];
    if (poj.leasing) {
      var lr = leasingRoku(poj, y);
      wiersze.push(el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Rata leasingu w roku (z Wydatków stałych)" }), el("strong", { class: "r-leasing", text: zl(lr) })]));
      wiersze.push(el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Pełny koszt roku z leasingiem" }), el("strong", { class: "r-razem", text: zl(sumaRoku + lr) })]));
    }
    kont.appendChild(el("div", { class: "karta" }, wiersze));

    var siatka = el("div", { class: "kafelki" });
    for (var m = 0; m < 12; m++) {
      (function (m) {
        var s = suma(wydatkiPojazdu(poj, y, m, null));
        siatka.appendChild(el("button", {
          class: "kafelek", onclick: function () { ui.miesiac = m; ui.widok = "miesiac"; przerysuj(); }
        }, [
          el("span", { class: "mies", text: MIESIACE[m] }),
          el("span", { class: "kw", text: zl(s) })
        ]));
      })(m);
    }
    siatka.className += " tylko-waski";
    kont.appendChild(siatka);
    var wiersze = [];
    var razemP = []; for (var a = 0; a < 12; a++) { razemP.push(0); }
    stan.rodzaje.forEach(function (rd) {
      var v = []; for (var b = 0; b < 12; b++) { var s2 = suma(wydatkiPojazdu(poj, y, b, rd.id)); v.push(s2); razemP[b] += s2; }
      wiersze.push({ nazwa: rd.nazwa, wart: v, wciecie: true, klasa: "t-poz" });
    });
    if (poj.leasing) {
      var lv = []; for (var c = 0; c < 12; c++) { var l = leasing(poj, y, c); lv.push(l); razemP[c] += l; }
      wiersze.push({ nazwa: "Rata leasingu (Wydatki stałe)", wart: lv, wciecie: true, klasa: "t-poz" });
    }
    wiersze.push({ nazwa: "Razem " + poj.nazwa + (poj.leasing ? " (z leasingiem)" : ""), wart: razemP, klasa: "t-wynik" });
    var tab = tabelaRoku(wiersze, function (m2) { ui.miesiac = m2; ui.widok = "miesiac"; przerysuj(); });
    tab.className += " tylko-szeroki";
    kont.appendChild(tab);
    

    var rodz = el("div", { class: "karta" }, [el("h2", { text: "Rodzaje kosztów w roku" })]);
    stan.rodzaje.forEach(function (r) {
      var s = suma(wydatkiPojazdu(poj, y, null, r.id));
      var pl = planRoku(poj, r.id, y);
      var przekroczone = pl > 0 && s > pl;
      rodz.appendChild(el("div", { class: "wiersz rodzaj-roku", "data-rodzaj": r.nazwa }, [
        el("div", { class: "nazwa" }, [
          el("span", { text: r.nazwa }),
          pl > 0 ? el("small", { class: przekroczone ? "przekroczono" : "", text: "plan " + zl(pl) + (przekroczone ? " · przekroczono o " + zl(s - pl) : "") }) : null
        ]),
        el("strong", { text: zl(s) })
      ]));
    });
    kont.appendChild(rodz);

    var paliwa = wRoku.filter(function (w) { var r = rodzajPoId(w.rodzaj); return r && r.paliwo; });
    if (paliwa.length) {
      var sr = srednieSpalanie(poj, paliwa);
      kont.appendChild(el("div", { class: "karta" }, [
        el("h2", { text: "Paliwo w roku" }),
        el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Zatankowano" }), el("strong", { class: "r-litry", text: (Math.round(litrySuma(paliwa) * 100) / 100).toLocaleString("pl-PL") + " l" })]),
        el("div", { class: "wiersz" }, [el("div", { class: "nazwa", text: "Średnie spalanie" }), el("strong", { class: "r-spalanie", text: sr ? l100(sr) : "brak danych" })])
      ]));
    }
    return kont;
  }

  window.F360 = window.F360 || {};
  /* Dla okna Podsumowanie: wydatki z datą (bez raty leasingu, bo ta jest w Wydatkach stałych). */
  function podsumowanie(y, m) {
    var wynik = { suma: 0, pojazdy: [] };
    stan.pojazdy.forEach(function (p) {
      var s = suma(wydatkiPojazdu(p, y, m, null));
      wynik.suma += s;
      wynik.pojazdy.push({ nazwa: p.nazwa, suma: s });
    });
    return wynik;
  }

  /* Ekran Start: szybkie tankowanie z dzisiejszą datą. Tylko dopisuje nowy wpis. */
  function dodajPaliwo(pojId, kwota, litry, przebieg, pelny) {
    var p = pojazdPoId(pojId);
    var r = stan.rodzaje.filter(function (x) { return x.paliwo; })[0];
    if (!p || !r) { return false; }
    stan.wydatki.push({ id: noweId("w"), poj: p.id, data: dzisiaj(), rodzaj: r.id, kwota: kwota, notatka: "", litry: litry, cena: litry ? zaokragl(kwota / litry) : null, przebieg: przebieg, pelny: pelny });
    zapisz();
    return true;
  }
  function lista() { return stan.pojazdy.map(function (p) { return { id: p.id, nazwa: p.nazwa }; }); }

  window.F360.paliwoPlan = { montuj: function (k) { planKontener = k; wczytajCzas(); rysujPlanPaliwa(); } };
  /* Dla Podsumowania: na pojazd miesięczny plan paliwa i poniesione koszty. */
  function pojazdyMiesiaca(y, m) {
    var paliwa = stan.rodzaje.filter(function (r) { return r.paliwo; });
    return stan.pojazdy.map(function (p) {
      return { id: p.id, nazwa: p.nazwa, fakt: suma(wydatkiPojazdu(p, y, m, null)), paliwa: paliwa.map(function (r) {
        var t = planMiesiecy(p, r.id, y);
        return { id: r.id, nazwa: r.nazwa, plan: t ? t[m] : null };
      }) };
    });
  }
  function ustawPlanPaliwa(y, m, pojId, rodzajId, v) {
    var p = stan.pojazdy.filter(function (x) { return x.id === pojId; })[0];
    if (p) { ustawPlanMiesiaca(p, rodzajId, y, m, v); zapisz(); }
  }

  window.F360.pojazdy = { pojazdyMiesiaca: pojazdyMiesiaca, ustawPlanPaliwa: ustawPlanPaliwa, dodajPaliwo: dodajPaliwo, lista: lista, montuj: function (k, opcje) { kontener = k; tylkoMiesiac = !!(opcje && opcje.tylkoMiesiac); wczytajCzas(); przerysuj(); }, podsumowanie: podsumowanie };
})();
