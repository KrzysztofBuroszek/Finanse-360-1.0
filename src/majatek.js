(function () {
  "use strict";

  /* Majątek (1.10): osobny rejestr wartościowych przedmiotów. Nie wpływa na żadne inne wyliczenia. */
  var KLUCZ = "f360_majatek_v1";
  var DNI_GWARANCJI = 60;
  var POMIESZCZENIA = ["Salon", "Kuchnia", "Sypialnia", "Pokój Heli", "Pokój Wojtka", "Łazienka góra", "Łazienka dół", "Przedpokój", "Gospodarczy", "Pralnia", "Siłownia", "Ogród", "Inne"];
  /* spadek: % rocznie od wartości z poprzedniego roku; min: dolna granica jako % ceny zakupu */
  var KATEGORIE = [
    ["tel", "Telefony, komputery, tablety", 30, 10], ["rtv", "RTV i foto", 25, 10], ["agdd", "AGD duże", 20, 10], ["agdm", "AGD małe", 25, 10],
    ["meble", "Meble i wyposażenie", 15, 15], ["narz", "Narzędzia i ogród", 15, 20], ["sport", "Sport i rowery", 20, 20],
    ["bizu", "Biżuteria i zegarki", 5, 0], ["kol", "Kolekcje i sztuka", 5, 0], ["inne", "Inne", 20, 10]
  ];

  var stan = wczytaj();
  var kontener = null;
  var ui = { widok: "lista", grupy: "pom", szukaj: "", otwarte: {}, edycja: null };
  var licznik = 0;

  function domyslny() {
    return {
      przedmioty: [], pomieszczenia: POMIESZCZENIA.slice(),
      kategorie: KATEGORIE.map(function (k) { return { id: k[0], nazwa: k[1], spadek: k[2], min: k[3] }; })
    };
  }
  function wczytaj() {
    try {
      var t = window.localStorage.getItem(KLUCZ);
      if (t) { var o = JSON.parse(t); if (o && o.przedmioty && o.pomieszczenia && o.kategorie) { return o; } }
    } catch (e) { /* brak dostępu */ }
    return domyslny();
  }
  function zapisz() {
    try { window.localStorage.setItem(KLUCZ, JSON.stringify(stan)); return true; }
    catch (e) { window.alert("Nie udało się zapisać (brak miejsca w pamięci urządzenia)."); return false; }
  }
  function noweId() { licznik++; return "m" + Date.now().toString(36) + licznik.toString(36); }

  /* ---------- wartości i daty ---------- */

  function liczba(t) {
    var x = String(t).replace(/\s/g, "").replace(",", ".");
    if (x === "") { return null; }
    var n = Number(x);
    return isFinite(n) && n >= 0 ? n : NaN;
  }
  function zl(n) { return Math.round(n).toLocaleString("pl-PL") + " zł"; }
  function zlDokl(n) { return (Math.round(n * 100) / 100).toLocaleString("pl-PL", { maximumFractionDigits: 2 }) + " zł"; }
  function dzisiaj() {
    var d = new Date();
    function dw(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + dw(d.getMonth() + 1) + "-" + dw(d.getDate());
  }
  /* data „RRRR-MM-DD” albo sam rok „RRRR” (wtedy liczymy od połowy roku) */
  function pelnaData(s) { return /^\d{4}$/.test(s || "") ? s + "-07-01" : (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s : null); }
  function dataPl(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s.slice(8, 10) + "." + s.slice(5, 7) + "." + s.slice(0, 4) : (s || ""); }
  /* „12.03.2024”, „2024-03-12” albo „2024”; null = puste, false = błędne */
  function czytajDate(t) {
    var x = String(t).trim();
    if (x === "") { return null; }
    if (/^(19|20)\d\d$/.test(x)) { return x; }
    var m = /^(\d{1,2})[.\/ -](\d{1,2})[.\/ -](\d{4})$/.exec(x), r;
    if (m) { r = [+m[3], +m[2], +m[1]]; }
    else { m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(x); if (!m) { return false; } r = [+m[1], +m[2], +m[3]]; }
    var d = new Date(r[0], r[1] - 1, r[2]);
    if (d.getFullYear() !== r[0] || d.getMonth() !== r[1] - 1 || d.getDate() !== r[2]) { return false; }
    return r[0] + "-" + (r[1] < 10 ? "0" : "") + r[1] + "-" + (r[2] < 10 ? "0" : "") + r[2];
  }
  function pelneLata(od) {
    var a = pelnaData(od), b = dzisiaj();
    var n = +b.slice(0, 4) - +a.slice(0, 4) - (b.slice(5) < a.slice(5) ? 1 : 0);
    return Math.max(0, n);
  }
  function kategoria(id) {
    return stan.kategorie.filter(function (k) { return k.id === id; })[0] || stan.kategorie[stan.kategorie.length - 1];
  }
  /* Szacowana wartość sprzedaży albo null („brak wyceny”). Kwota wpisana ręcznie ma pierwszeństwo i dalej spada co rok. */
  function wartosc(p) {
    var k = kategoria(p.kat);
    var baza = null, od = null;
    if (p.wart !== null && p.wart !== undefined) { baza = p.wart; od = p.wartData; }
    else if (p.cena !== null && p.cena !== undefined && pelnaData(p.data)) { baza = p.cena; od = p.data; }
    if (baza === null || !pelnaData(od)) { return null; }
    var w = baza * Math.pow(1 - k.spadek / 100, pelneLata(od));
    var dol = p.cena ? p.cena * k.min / 100 : 0;
    return Math.round(Math.max(w, Math.min(dol, baza)));
  }
  function dniDoKonca(p) {
    if (!p.gwar) { return null; }
    var a = dzisiaj();
    return Math.round((Date.UTC(+p.gwar.slice(0, 4), +p.gwar.slice(5, 7) - 1, +p.gwar.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000);
  }
  function wArchiwum(p) { return p.status === "sprzedany" || p.status === "wyrzucony"; }
  function konczaceSie() {
    return stan.przedmioty.filter(function (p) { var d = dniDoKonca(p); return !wArchiwum(p) && d !== null && d >= 0 && d <= DNI_GWARANCJI; })
      .map(function (p) { return { id: p.id, nazwa: p.nazwa, data: dataPl(p.gwar), dni: dniDoKonca(p) }; })
      .sort(function (a, b) { return a.dni - b.dni; });
  }
  function idZdjec() {
    var l = [];
    stan.przedmioty.forEach(function (p) { if (p.foto) { l.push(p.foto); } if (p.paragon) { l.push(p.paragon); } });
    return l;
  }
  /* Usuwa zdjęcie z urządzenia i zgłasza je do usunięcia z chmury. */
  function skasujZdjecie(id) {
    if (!id) { return; }
    window.F360.zdjecia.usun(id);
    try {
      var l = JSON.parse(window.localStorage.getItem("f360_foto_usun")) || [];
      l.push(id);
      window.localStorage.setItem("f360_foto_usun", JSON.stringify(l));
    } catch (e) { /* zostanie w chmurze */ }
  }

  /* ---------- elementy ---------- */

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
  function powieksz(id) {
    var dane = window.F360.zdjecia.daj(id);
    if (!dane) { return; }
    var tlo = el("div", { class: "info-tlo", id: "maj-podglad", onclick: function () { tlo.parentNode.removeChild(tlo); } }, [
      el("div", { class: "maj-duze" }, [el("img", { src: dane, alt: "Zdjęcie" }), el("button", { class: "przycisk info-zamknij", type: "button", text: "Zamknij" })])
    ]);
    document.body.appendChild(tlo);
  }

  /* ---------- widok ---------- */

  function rysuj() {
    if (!kontener || !kontener.isConnected) { return; }
    kontener.innerHTML = "";
    /* niedokończony formularz przetrwa obrót iPada i przejście do innej zakładki */
    if (ui.edycja) { ui.edycja.wezel = ui.edycja.wezel || formularz(); kontener.appendChild(ui.edycja.wezel); return; }
    kontener.appendChild(el("div", { class: "zakladki" }, [["lista", "Przedmioty"], ["archiwum", "Archiwum"]].map(function (w) {
      return el("button", { class: ui.widok === w[0] ? "aktywna" : "", "data-maj-widok": w[0], text: w[1], onclick: function () { ui.widok = w[0]; ui.szukaj = ""; rysuj(); } });
    })));
    if (ui.widok === "archiwum") { archiwum(); return; }

    var mam = stan.przedmioty.filter(function (p) { return !wArchiwum(p); });
    var cena = 0, wart = 0, bez = 0;
    mam.forEach(function (p) { cena += p.cena || 0; var w = wartosc(p); if (w === null) { bez++; } else { wart += w; } });
    kontener.appendChild(el("div", { class: "karta", id: "maj-sumy" }, [
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: "Przedmioty" })]), el("strong", { id: "maj-ile", text: String(mam.length) })]),
      el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: "Ceny zakupu" })]), el("strong", { id: "maj-cena", text: zl(cena) })]),
      el("div", { class: "wiersz" }, [
        el("div", { class: "nazwa" }, [el("span", { text: "Szacowana wartość " }), window.F360.info("Szacowana wartość", "Wartość spada co roku o procent z kategorii, liczony od wartości z poprzedniego roku, po każdym pełnym roku od zakupu. Przy samym roku liczymy od połowy roku. Kwota wpisana ręcznie ma pierwszeństwo i od dnia wpisania spada tak samo. Przedmioty bez wyceny nie są liczone. Majątek nie wpływa na inne wyliczenia.")]),
        el("strong", { id: "maj-wartosc", text: zl(wart) })
      ]),
      bez ? el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: "Bez wyceny" })]), el("span", { id: "maj-bez", text: String(bez) })]) : null
    ]));
    kontener.appendChild(el("div", { class: "pasek maly" }, [
      el("button", { class: "przycisk", id: "maj-dodaj", text: "+ Dodaj przedmiot", onclick: function () { edytuj(null); } })
    ]));
    kontener.appendChild(el("div", { class: "zakladki" }, [["pom", "Pomieszczenia"], ["kat", "Kategorie"]].map(function (g) {
      return el("button", { class: ui.grupy === g[0] ? "aktywna" : "", "data-maj-grupy": g[0], text: g[1], onclick: function () { ui.grupy = g[0]; rysuj(); } });
    })));
    var lista = el("div", { id: "maj-lista" });
    var szukaj = el("input", { type: "search", id: "maj-szukaj", class: "maj-szukaj", placeholder: "Szukaj", "aria-label": "Szukaj przedmiotu", oninput: function () { ui.szukaj = szukaj.value; rysujListe(lista); } });
    szukaj.value = ui.szukaj;
    kontener.appendChild(szukaj);
    kontener.appendChild(lista);
    rysujListe(lista);
    kontener.appendChild(ustawieniaListy());
  }

  function pasuje(p) {
    var s = ui.szukaj.trim().toLowerCase();
    return !s || [p.nazwa, p.pom, kategoria(p.kat).nazwa, p.serial, p.notatka].join(" ").toLowerCase().indexOf(s) >= 0;
  }

  function rysujListe(lista) {
    lista.innerHTML = "";
    var mam = stan.przedmioty.filter(function (p) { return !wArchiwum(p) && pasuje(p); });
    if (!mam.length) { lista.appendChild(el("p", { class: "puste", text: ui.szukaj ? "Nic nie znaleziono." : "Brak przedmiotów." })); return; }
    var grupy = ui.grupy === "pom"
      ? stan.pomieszczenia.map(function (n) { return { klucz: n, nazwa: n, ma: function (p) { return p.pom === n; } }; })
        .concat([{ klucz: "-", nazwa: "Bez pomieszczenia", ma: function (p) { return stan.pomieszczenia.indexOf(p.pom) < 0; } }])
      : stan.kategorie.map(function (k) { return { klucz: k.id, nazwa: k.nazwa, ma: function (p) { return kategoria(p.kat).id === k.id; } }; });
    grupy.forEach(function (g) {
      var rzeczy = mam.filter(g.ma).sort(function (a, b) { return a.nazwa.localeCompare(b.nazwa, "pl"); });
      if (!rzeczy.length) { return; }
      var suma = 0;
      rzeczy.forEach(function (p) { suma += wartosc(p) || 0; });
      var klucz = ui.grupy + ":" + g.klucz;
      var d = el("details", { class: "kategoria", "data-grupa": g.klucz }, [
        el("summary", null, [el("span", { class: "kat-nazwa", text: g.nazwa + " (" + rzeczy.length + ")" }), el("span", { class: "kat-suma", text: zl(suma) })]),
        el("div", { class: "kat-tresc" }, rzeczy.map(wiersz))
      ]);
      if (ui.otwarte[klucz] || ui.szukaj) { d.open = true; }
      d.addEventListener("toggle", function () { if (!ui.szukaj) { ui.otwarte[klucz] = d.open; } });
      lista.appendChild(d);
    });
  }

  function wiersz(p) {
    var foto = window.F360.zdjecia.daj(p.foto);
    var w = wartosc(p);
    var dni = dniDoKonca(p);
    var opis = [ui.grupy === "pom" ? kategoria(p.kat).nazwa : p.pom, p.data ? "zakup " + dataPl(p.data) : "", p.cena !== null ? zlDokl(p.cena) : "", p.gwar ? "gwarancja do " + dataPl(p.gwar) : ""].filter(Boolean).join(" · ");
    var archiwalny = wArchiwum(p);
    if (archiwalny) {
      opis = [p.status, p.dataSprz ? dataPl(p.dataSprz) : "", p.status === "sprzedany" && p.cenaSprz !== null ? "za " + zlDokl(p.cenaSprz) : "", p.cena !== null ? "kupiony za " + zlDokl(p.cena) : ""].filter(Boolean).join(" · ");
    }
    return el("div", { class: "wiersz maj-wiersz", "data-przedmiot": p.id }, [
      foto ? el("button", { class: "maj-mini", type: "button", "aria-label": "Powiększ zdjęcie: " + p.nazwa, onclick: function () { powieksz(p.foto); } }, [el("img", { src: foto, alt: "" })])
        : el("div", { class: "maj-mini pusta", text: p.foto ? "…" : "" }),
      el("button", { class: "maj-otworz", type: "button", "aria-label": "Edytuj: " + p.nazwa, onclick: function () { edytuj(p.id); } }, [
        el("span", { class: "nazwa" }, [
          el("span", { text: p.nazwa }),
          el("small", { text: opis }),
          !archiwalny && dni !== null && dni >= 0 && dni <= DNI_GWARANCJI ? el("small", { class: "przekroczono", text: dni === 0 ? "gwarancja kończy się dziś" : "gwarancja kończy się za " + dni + " dni" }) : null
        ]),
        archiwalny ? null : el("span", { class: w === null ? "maj-brak" : "maj-wart", text: w === null ? "brak wyceny" : zl(w) })
      ])
    ]);
  }

  function archiwum() {
    var l = stan.przedmioty.filter(wArchiwum).sort(function (a, b) { return String(b.dataSprz || "").localeCompare(String(a.dataSprz || "")); });
    if (!l.length) { kontener.appendChild(el("p", { class: "puste", text: "Archiwum jest puste." })); return; }
    var suma = 0;
    l.forEach(function (p) { if (p.status === "sprzedany") { suma += p.cenaSprz || 0; } });
    kontener.appendChild(el("div", { class: "karta" }, [el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: "Ze sprzedaży" })]), el("strong", { id: "maj-sprzedaz", text: zlDokl(suma) })])]));
    kontener.appendChild(el("div", { class: "karta" }, l.map(wiersz)));
  }

  /* ---------- formularz przedmiotu ---------- */

  function edytuj(id) {
    var p = id ? stan.przedmioty.filter(function (x) { return x.id === id; })[0] : null;
    ui.edycja = { id: id, nowe: {}, p: p ? JSON.parse(JSON.stringify(p)) : { nazwa: "", kat: "inne", pom: "", data: "", cena: null, gwar: "", wart: null, wartData: "", serial: "", notatka: "", status: "mam", cenaSprz: null, dataSprz: "", foto: null, paragon: null } };
    rysuj();
    window.scrollTo(0, 0);
  }

  function formularz() {
    var E = ui.edycja, p = E.p;
    function pole(id, etykieta, wart, atr) {
      var a = { type: "text", id: id, "aria-label": etykieta };
      Object.keys(atr || {}).forEach(function (k) { a[k] = atr[k]; });
      var i = el("input", a);
      i.value = wart === null || wart === undefined ? "" : String(wart);
      return i;
    }
    function blok(etykieta, element, klasa, dodatek) {
      return el("div", { class: klasa || "" }, [el("span", { class: "etykieta" }, [document.createTextNode(etykieta + " "), dodatek || null]), element]);
    }
    function wybor(id, etykieta, opcje, wart) {
      var s = el("select", { id: id, "aria-label": etykieta }, opcje.map(function (o) { return el("option", { value: o[0], text: o[1] }); }));
      s.value = wart;
      return s;
    }
    var nazwa = pole("maj-nazwa", "Nazwa", p.nazwa);
    var kat = wybor("maj-kat", "Kategoria", stan.kategorie.map(function (k) { return [k.id, k.nazwa]; }), kategoria(p.kat).id);
    var pomieszczenia = stan.pomieszczenia.slice();
    if (p.pom && pomieszczenia.indexOf(p.pom) < 0) { pomieszczenia.push(p.pom); }
    var pom = wybor("maj-pom", "Pomieszczenie", [["", "— wybierz —"]].concat(pomieszczenia.map(function (n) { return [n, n]; })), p.pom || "");
    var data = pole("maj-data", "Data zakupu", dataPl(p.data), { placeholder: "dd.mm.rrrr lub rok" });
    var cena = pole("maj-cena-pole", "Cena zakupu", p.cena === null ? "" : String(p.cena).replace(".", ","), { inputmode: "decimal" });
    var gwar = pole("maj-gwar", "Gwarancja do", p.gwar, { type: "date" });
    var byloWart = p.wart === null ? "" : String(p.wart);
    var wart = pole("maj-wart-pole", "Wartość dziś (ręcznie)", byloWart, { inputmode: "decimal", placeholder: "puste = ze wzoru" });
    var serial = pole("maj-serial", "Numer seryjny", p.serial);
    var notatka = el("textarea", { id: "maj-notatka", rows: "2", "aria-label": "Notatka" });
    notatka.value = p.notatka || "";
    var status = wybor("maj-status", "Status", [["mam", "Mam"], ["sprzedany", "Sprzedany"], ["wyrzucony", "Wyrzucony"]], p.status || "mam");
    var cenaSprz = pole("maj-cena-sprz", "Cena sprzedaży", p.cenaSprz === null ? "" : String(p.cenaSprz).replace(".", ","), { inputmode: "decimal" });
    var dataSprz = pole("maj-data-sprz", "Data sprzedaży lub wyrzucenia", p.dataSprz, { type: "date" });
    var blokCeny = blok("Cena sprzedaży", cenaSprz);
    var blokDaty = blok("Data", dataSprz);
    function pokazStatus() {
      blokCeny.style.display = status.value === "sprzedany" ? "" : "none";
      blokDaty.style.display = status.value === "mam" ? "none" : "";
    }
    status.addEventListener("change", pokazStatus);
    pokazStatus();
    var blad = el("p", { class: "notka przekroczono", id: "maj-blad" });
    var zapisGuzik = el("button", { class: "przycisk", id: "maj-zapisz", text: "Zapisz", onclick: zapiszPrzedmiot });

    function zdjecie(klucz, etykieta, bok, jakosc) {
      var box = el("div", { class: "maj-zdjecie pelny" });
      function pokaz() {
        box.innerHTML = "";
        var dane = E.nowe[klucz] || (p[klucz] ? window.F360.zdjecia.daj(p[klucz]) : null);
        var jest = !!(E.nowe[klucz] || p[klucz]);
        var plik = el("input", { type: "file", accept: "image/*", id: "maj-plik-" + klucz, style: "display:none" });
        plik.addEventListener("change", function () {
          if (!plik.files || !plik.files[0]) { return; }
          zapisGuzik.disabled = true;
          window.F360.zdjecia.zmniejsz(plik.files[0], bok, jakosc).then(function (d) { E.nowe[klucz] = d; blad.textContent = ""; pokaz(); },
            function () { blad.textContent = "Nie udało się odczytać zdjęcia."; }).then(function () { zapisGuzik.disabled = false; });
        });
        box.appendChild(el("span", { class: "etykieta", text: etykieta }));
        box.appendChild(el("div", { class: "pasek maly" }, [
          dane ? el("button", { class: "maj-mini", type: "button", "aria-label": "Powiększ: " + etykieta, onclick: function () {
            if (E.nowe[klucz]) { var t = el("div", { class: "info-tlo", onclick: function () { t.parentNode.removeChild(t); } }, [el("div", { class: "maj-duze" }, [el("img", { src: dane, alt: etykieta })])]); document.body.appendChild(t); }
            else { powieksz(p[klucz]); }
          } }, [el("img", { src: dane, alt: "" })]) : (jest ? el("span", { class: "notka", text: "Zdjęcie jeszcze się nie pobrało." }) : null),
          el("button", { class: "przycisk cichy", type: "button", text: jest ? "Zmień" : "Dodaj zdjęcie", onclick: function () { plik.click(); } }),
          jest ? el("button", { class: "przycisk cichy", type: "button", "data-usun-foto": klucz, text: "Usuń", onclick: function () { delete E.nowe[klucz]; p[klucz] = null; pokaz(); } }) : null,
          plik
        ]));
      }
      pokaz();
      return box;
    }

    function zapiszPrzedmiot() {
      var n = nazwa.value.trim();
      if (!n) { blad.textContent = "Wpisz nazwę."; nazwa.focus(); return; }
      var d = czytajDate(data.value);
      if (d === false) { blad.textContent = "Data zakupu: wpisz dd.mm.rrrr albo sam rok."; data.focus(); return; }
      var c = liczba(cena.value), w = liczba(wart.value), cs = liczba(cenaSprz.value);
      if (Number.isNaN(c) || Number.isNaN(w) || Number.isNaN(cs)) { blad.textContent = "Kwoty muszą być liczbami (albo puste)."; return; }
      zapisGuzik.disabled = true;
      var stare = E.id ? stan.przedmioty.filter(function (x) { return x.id === E.id; })[0] : null;
      var zapisy = Object.keys(E.nowe).map(function (k) {
        return window.F360.zdjecia.zapisz(window.F360.zdjecia.noweId(), E.nowe[k]).then(function (id) { p[k] = id; });
      });
      Promise.all(zapisy).then(function () {
        var zmienionaWart = wart.value.trim() !== byloWart.trim();
        p.nazwa = n; p.kat = kat.value; p.pom = pom.value; p.data = d || ""; p.cena = c; p.gwar = gwar.value || "";
        if (zmienionaWart) { p.wart = w; p.wartData = w === null ? "" : dzisiaj(); }
        p.serial = serial.value.trim(); p.notatka = notatka.value.trim(); p.status = status.value;
        p.cenaSprz = status.value === "sprzedany" ? cs : null;
        p.dataSprz = status.value === "mam" ? "" : (dataSprz.value || dzisiaj());
        if (E.id) {
          for (var i = 0; i < stan.przedmioty.length; i++) { if (stan.przedmioty[i].id === E.id) { stan.przedmioty[i] = p; } }
        } else { p.id = noweId(); stan.przedmioty.push(p); }
        if (!zapisz()) { stan = wczytaj(); zapisGuzik.disabled = false; return; }
        if (stare) { ["foto", "paragon"].forEach(function (k) { if (stare[k] && stare[k] !== p[k]) { skasujZdjecie(stare[k]); } }); }
        ui.otwarte["pom:" + (p.pom || "-")] = true;
        ui.otwarte["kat:" + p.kat] = true;
        ui.edycja = null;
        rysuj();
      }).catch(function () { blad.textContent = "Nie udało się zapisać zdjęcia (brak miejsca?). Przedmiot nie został zapisany."; zapisGuzik.disabled = false; });
    }

    return el("div", { class: "karta maj-formularz", id: "maj-formularz" }, [
      el("h2", { text: E.id ? "Edycja przedmiotu" : "Nowy przedmiot" }),
      el("div", { class: "formularz" }, [
        blok("Nazwa", nazwa, "pelny"),
        zdjecie("foto", "Zdjęcie przedmiotu", 480, 0.72),
        blok("Kategoria", kat), blok("Pomieszczenie", pom),
        blok("Data zakupu", data), blok("Cena zakupu", cena),
        blok("Gwarancja do", gwar),
        blok("Wartość dziś", wart, "", window.F360.info("Wartość dziś", "Zostaw puste, jeśli przedmiot ma cenę i datę zakupu: wartość policzy się sama. Wpisz kwotę, gdy ich nie znasz albo chcesz poprawić wyliczenie. Od dnia wpisania kwota spada co roku jak w kategorii.")),
        zdjecie("paragon", "Paragon lub faktura", 1400, 0.7),
        blok("Numer seryjny", serial, "pelny"),
        blok("Notatka", notatka, "pelny"),
        blok("Status", status), blokCeny, blokDaty
      ]),
      blad,
      el("div", { class: "pasek" }, [
        zapisGuzik,
        el("button", { class: "przycisk cichy", id: "maj-anuluj", text: "Anuluj", onclick: function () { ui.edycja = null; rysuj(); } }),
        E.id ? el("button", { class: "przycisk cichy", id: "maj-usun", text: "Usuń z listy", onclick: function () {
          if (!window.confirm("Usunąć „" + p.nazwa + "” na stałe, razem ze zdjęciami? Sprzedane i wyrzucone rzeczy można zamiast tego przenieść do archiwum (pole Status).")) { return; }
          var s = stan.przedmioty.filter(function (x) { return x.id === E.id; })[0];
          stan.przedmioty = stan.przedmioty.filter(function (x) { return x.id !== E.id; });
          if (zapisz() && s) { skasujZdjecie(s.foto); skasujZdjecie(s.paragon); }
          ui.edycja = null;
          rysuj();
        } }) : null
      ])
    ]);
  }

  /* ---------- kategorie i pomieszczenia ---------- */

  function ustawieniaListy() {
    var tresc = el("div", { class: "kat-tresc" });
    tresc.appendChild(el("h2", null, [document.createTextNode("Spadek wartości "), window.F360.info("Spadek wartości", "Pierwsza liczba: o ile procent rocznie spada wartość. Druga: poniżej jakiej części ceny zakupu wartość nie spada (0 = bez granicy).")]));
    stan.kategorie.forEach(function (k) {
      function proc(klucz, etykieta, max) {
        var i = el("input", { type: "text", inputmode: "decimal", class: "maj-procent", "data-kat": k.id, "data-pole": klucz, "aria-label": k.nazwa + ": " + etykieta });
        i.value = String(k[klucz]).replace(".", ",");
        i.addEventListener("change", function () {
          var n = liczba(i.value);
          if (n === null || Number.isNaN(n) || n > max) { i.value = String(k[klucz]).replace(".", ","); return; }
          k[klucz] = n; zapisz(); rysuj();
        });
        return i;
      }
      tresc.appendChild(el("div", { class: "wiersz" }, [el("div", { class: "nazwa" }, [el("span", { text: k.nazwa })]), proc("spadek", "spadek % rocznie", 99), el("span", { text: "%" }), proc("min", "dolna granica % ceny", 100), el("span", { text: "%" })]));
    });
    tresc.appendChild(el("h2", { class: "maj-odstep", text: "Pomieszczenia" }));
    stan.pomieszczenia.forEach(function (n, idx) {
      var i = el("input", { type: "text", class: "nazwa-pozycji", "aria-label": "Nazwa pomieszczenia", "data-pom": n });
      i.value = n;
      i.addEventListener("change", function () {
        var v = i.value.trim();
        if (!v || stan.pomieszczenia.indexOf(v) >= 0) { i.value = n; return; }
        stan.pomieszczenia[idx] = v;
        stan.przedmioty.forEach(function (p) { if (p.pom === n) { p.pom = v; } });
        zapisz(); rysuj();
      });
      tresc.appendChild(el("div", { class: "wiersz" }, [i, el("button", { class: "usun", "aria-label": "Usuń pomieszczenie " + n, text: "×", onclick: function () {
        if (!window.confirm("Usunąć pomieszczenie „" + n + "”? Przedmioty zostaną, bez pomieszczenia.")) { return; }
        stan.pomieszczenia.splice(idx, 1);
        stan.przedmioty.forEach(function (p) { if (p.pom === n) { p.pom = ""; } });
        zapisz(); rysuj();
      } })]));
    });
    var nowe = el("input", { type: "text", id: "maj-nowe-pom", placeholder: "Nowe pomieszczenie", "aria-label": "Nowe pomieszczenie" });
    tresc.appendChild(el("div", { class: "pasek" }, [nowe, el("button", { class: "przycisk", id: "maj-dodaj-pom", text: "Dodaj", onclick: function () {
      var v = nowe.value.trim();
      if (!v || stan.pomieszczenia.indexOf(v) >= 0) { nowe.focus(); return; }
      stan.pomieszczenia.push(v); zapisz(); rysuj();
    } })]));
    var d = el("details", { class: "kategoria", id: "maj-ustawienia" }, [el("summary", null, [el("span", { class: "kat-nazwa", text: "Kategorie i pomieszczenia" })]), tresc]);
    if (ui.otwarte.ustawienia) { d.open = true; }
    d.addEventListener("toggle", function () { ui.otwarte.ustawienia = d.open; });
    return d;
  }

  window.F360 = window.F360 || {};
  window.F360.majatek = {
    montuj: function (k) {
      kontener = k; ui.szukaj = "";
      if (!ui.edycja) { stan = wczytaj(); }
      rysuj();
      window.F360.zdjecia.gotowe.then(function () { if (!ui.edycja) { rysuj(); } });
    },
    /* po pobraniu zdjęć z chmury; nie przerywa edycji */
    odswiez: function () { if (!ui.edycja) { rysuj(); } },
    idZdjec: function () { stan = ui.edycja ? stan : wczytaj(); return idZdjec(); },
    konczaceSie: konczaceSie
  };
})();
