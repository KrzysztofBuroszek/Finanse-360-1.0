(function () {
  "use strict";

  /* Okno Miesiąc (przebudowa, etap 2): jedna strona – skrót u góry i zwijane sekcje.
     Sekcje to dotychczasowe moduły, więc dane i sposób ich zapisu się nie zmieniają. */
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var KLUCZE = ["f360_dochody_v1", "f360_wydatki_stale_v1", "f360_zaplanowane_v1", "f360_pojazdy_v1", "f360_inwestycje_v1", "f360_poduszka_v1"];
  var SEKCJE = [
    { id: "dochody", nazwa: "Dochody", moduly: [["dochody", { tryb: "real", widoki: ["miesiac", "rok"] }]] },
    { id: "wydatki-stale", nazwa: "Wydatki stałe", moduly: [["wydatkiStale", { tryb: "real", widoki: ["miesiac", "rok"] }]] },
    { id: "zaplanowane", nazwa: "Zaplanowane", moduly: [["zaplanowane", { tryb: "real" }]] },
    { id: "oszczednosci", nazwa: "Oszczędności", moduly: [["inwestycje", { tylkoMiesiac: true }, "Inwestycje"], ["poduszka", { tylkoMiesiac: true }, "Poduszka"]] },
    { id: "pojazdy", nazwa: "Pojazdy", moduly: [["pojazdy", { tylkoMiesiac: true }]] }
  ];
  var otwarte = {};
  var doPokazania = null;
  var strona = null;
  var kontener = null;
  var pokazany = null;
  var ostatnie = "";

  function zl(n) {
    var r = Math.round(n * 100) / 100;
    var ulamek = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return (r < 0 ? "−" : "") + Math.abs(r).toLocaleString("pl-PL", { minimumFractionDigits: ulamek, maximumFractionDigits: 2 }) + " zł";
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

  function czas() {
    var c = window.F360.czas;
    if (c) { return c; }
    var d = new Date();
    window.F360.czas = { rok: d.getFullYear(), miesiac: d.getMonth() };
    return window.F360.czas;
  }

  function przesun(o) {
    var c = czas();
    var n = c.rok * 12 + c.miesiac + o;
    window.F360.czas = { rok: Math.floor(n / 12), miesiac: n % 12 };
    rysuj();
  }

  function migawka() {
    return KLUCZE.map(function (k) { try { return window.localStorage.getItem(k) || ""; } catch (e) { return ""; } }).join("\n");
  }

  /* Liczby skrótu: tylko to, co faktycznie wpisano/zapłacono w miesiącu. */
  function liczby(y, m) {
    var F = window.F360;
    var ws = F.wydatkiStale.podsumowanie(y, m);
    var inw = F.inwestycje.podsumowanie(y, m);
    var poWszystkich = F.podsumowanie.dane(y, m).wynik;
    var wydane = ws.zaplacone + F.zaplanowane.wplacono(y, m) + inw.kupiono + F.poduszka.wplacono(y, m) + F.pojazdy.podsumowanie(y, m).suma;
    var dochod = F.dochody.podsumowanie(y, m).dochod;
    return {
      dochod: dochod, wydane: wydane, zostalo: dochod - wydane, po: poWszystkich, doZaplaty: ws.doZaplaty,
      sekcje: {
        "dochody": zl(dochod),
        "wydatki-stale": ws.doZaplaty > 0 ? "do zapłaty " + zl(ws.doZaplaty) : "zapłacone " + zl(ws.zaplacone),
        "zaplanowane": "do wykonania " + zl(F.zaplanowane.doWykonania(y, m)),
        "oszczednosci": "wpłacono " + zl(inw.kupiono + F.poduszka.wplacono(y, m)),
        "pojazdy": zl(F.pojazdy.podsumowanie(y, m).suma)
      }
    };
  }

  function wstawLiczby() {
    var c = czas();
    var l = liczby(c.rok, c.miesiac);
    ["dochod", "wydane", "zostalo", "po"].forEach(function (k) {
      var e = document.getElementById("mies-" + k);
      e.textContent = zl(l[k]);
      e.className = l[k] < -0.004 ? "minus" : "";
    });
    document.getElementById("mies-dozaplaty").textContent = l.doZaplaty > 0 ? "Jeszcze do zapłaty (wydatki stałe): " + zl(l.doZaplaty) : "Wydatki stałe zapłacone.";
    Object.keys(l.sekcje).forEach(function (id) {
      var e = strona.querySelector("[data-sekcja-mies='" + id + "'] > summary .kat-suma");
      if (e) { e.textContent = l.sekcje[id]; }
    });
  }

  function montujModul(wpis) {
    var cel = strona.querySelector("[data-modul='" + wpis[0] + "']");
    window.F360[wpis[0]].montuj(cel, wpis[1]);
  }

  /* W sekcjach chowamy własne paski miesiąca (miesiąc wybiera się raz, u góry strony). */
  function schowajPaski() {
    Array.prototype.forEach.call(strona.querySelectorAll(".sekcja-mies .nawig"), function (n) {
      var t = n.querySelector(".tytul");
      var m = t && /^(\S+) \d{4}$/.exec(t.textContent.trim());
      if (m && MIESIACE.indexOf(m[1].toLowerCase()) >= 0) { n.classList.add("schowany"); }
    });
  }

  /* Po kliknięciu lub zmianie w sekcji: odśwież liczby i pozostałe sekcje (gdy zmieniły się dane). */
  function poZmianie(sekcjaId) {
    if (!strona || !strona.isConnected) { return; }
    var c = czas();
    if (c.rok !== pokazany.rok || c.miesiac !== pokazany.miesiac) {
      var y = window.scrollY; rysuj(); window.scrollTo(0, y); return;
    }
    var teraz = migawka();
    if (teraz !== ostatnie) {
      ostatnie = teraz;
      SEKCJE.forEach(function (s) { if (s.id !== sekcjaId) { s.moduly.forEach(montujModul); } });
      wstawLiczby();
    }
    schowajPaski();
  }

  function rysuj() {
    var c = czas();
    pokazany = { rok: c.rok, miesiac: c.miesiac };
    kontener.innerHTML = "";
    strona = el("div", { class: "miesiac-strona" });
    kontener.appendChild(strona);
    strona.appendChild(el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni miesiąc", text: "‹", onclick: function () { przesun(-1); } }),
      el("div", { class: "tytul", text: MIESIACE[c.miesiac] + " " + c.rok }),
      el("button", { "aria-label": "Następny miesiąc", text: "›", onclick: function () { przesun(1); } })
    ]));
    function pole(id, nazwa, wyjasnienie) {
      var etykieta = el("span", { text: nazwa }, wyjasnienie ? [window.F360.info(nazwa, wyjasnienie)] : []);
      return el("div", { class: "skrot-pole" }, [etykieta, el("strong", { id: "mies-" + id })]);
    }
    strona.appendChild(el("div", { class: "karta", id: "mies-skrot" }, [
      el("div", { class: "skrot" }, [
        pole("dochod", "Dochody"),
        pole("wydane", "Wydane", "To, co faktycznie zapłacono lub wpłacono w tym miesiącu: wydatki stałe, wpłata na Zaplanowane, inwestycje, poduszka i koszty pojazdów.")
      ]),
      el("div", { class: "skrot skrot-zostalo" }, [
        pole("zostalo", "Zostało teraz", "Dochody minus Wydane. Jeszcze niezapłacone płatności nie są tu odjęte. Gdy nie wpisano dochodu rzeczywistego, liczy się plan."),
        pole("po", "Po wszystkich płatnościach", "Ile zostanie po całym miesiącu: także niezapłacone wydatki stałe i planowane wpłaty. To ta sama liczba co wynik miesiąca w Podsumowaniu.")
      ]),
      el("p", { class: "notka", id: "mies-dozaplaty" })
    ]));

    SEKCJE.forEach(function (s) {
      var tresc = el("div", { class: "kat-tresc" });
      var d = el("details", { class: "kategoria sekcja-mies", "data-sekcja-mies": s.id }, [
        el("summary", {}, [el("span", { class: "kat-nazwa", text: s.nazwa }), el("span", { class: "kat-suma" })]),
        tresc
      ]);
      if (otwarte[s.id]) { d.open = true; }
      d.addEventListener("toggle", function () { otwarte[s.id] = d.open; });
      s.moduly.forEach(function (w) {
        if (w[2]) { tresc.appendChild(el("h3", { class: "pod-sekcja", text: w[2] })); }
        tresc.appendChild(el("div", { "data-modul": w[0] }));
      });
      function zmiana() { window.setTimeout(function () { poZmianie(s.id); }, 0); }
      d.addEventListener("click", zmiana);
      d.addEventListener("change", zmiana);
      strona.appendChild(d);
    });

    SEKCJE.forEach(function (s) { s.moduly.forEach(montujModul); });
    wstawLiczby();
    schowajPaski();
    ostatnie = migawka();

    if (doPokazania) {
      var cel = strona.querySelector("[data-sekcja-mies='" + doPokazania + "']");
      doPokazania = null;
      if (cel) { window.setTimeout(function () { cel.scrollIntoView(); }, 0); }
    }
  }

  window.F360 = window.F360 || {};
  window.F360.miesiac = {
    montuj: function (k) { kontener = k; rysuj(); },
    /* Otwiera wskazaną sekcję przy następnym rysowaniu. */
    otworz: function (id) { otwarte[id] = true; doPokazania = id; }
  };
})();
