(function () {
  "use strict";

  /* Ekran Start: kafelki z najważniejszą liczbą i skróty do wszystkich zakładek. Tylko odczyt danych. */
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var kontener = null;
  var paliwoOtwarte = false;
  var paliwoInfo = "";

  function zl(n) {
    var r = Math.round(n * 100) / 100;
    var ulamek = Math.abs(r - Math.round(r)) > 0.001 ? 2 : 0;
    return r.toLocaleString("pl-PL", { minimumFractionDigits: ulamek, maximumFractionDigits: 2 }) + " zł";
  }
  function znak(n) { return (n > 0.004 ? "+" : n < -0.004 ? "−" : "") + zl(Math.abs(n)); }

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
    return { rok: d.getFullYear(), miesiac: d.getMonth() };
  }

  function przesun(o) {
    var c = czas();
    var n = c.rok * 12 + c.miesiac + o;
    window.F360.czas = { rok: Math.floor(n / 12), miesiac: n % 12 };
    rysuj();
  }

  var WYJASNIENIA = {
    stale: "Suma wydatków stałych z tego miesiąca, których jeszcze nie odhaczono jako zapłacone.",
    zapl: "Suma wydatków zaplanowanych na ten miesiąc, jeszcze niewykonanych.",
    majatek: "Saldo Poduszki: saldo początkowe plus wpłaty minus wypłaty. To nie są pieniądze na bieżące wydatki.",
    pojazdy: "Suma kosztów wszystkich pojazdów w wybranym roku.",
    podsumowanie: "Dochody minus wydatki stałe, wpłaty, inwestycje, poduszka i pojazdy. „Prognoza” oznacza, że część kwot pochodzi z planu."
  };

  function kafel(id, tytul, cel, opis, liczba, klasa, linie, skroty) {
    return el("section", { class: "start-kafel" + (klasa ? " " + klasa : ""), id: "start-" + id }, [
      el("button", { class: "start-glowny", "aria-label": tytul + ": otwórz", onclick: function () { window.F360.idz(cel); } }, [
        el("span", { class: "start-tytul", text: tytul }),
        el("span", { class: "start-opis", text: opis }),
        el("span", { class: "start-liczba", id: "start-" + id + "-liczba", text: liczba })
      ].concat(linie.map(function (t) { return el("span", { class: "start-linia", text: t }); }))),
      window.F360.info(opis, WYJASNIENIA[id]),
      el("div", { class: "start-skroty" }, skroty.map(function (s) {
        return el("button", { "data-skrot": id + "-" + s[1], text: s[0], onclick: function () { window.F360.idz(cel, s[1]); } });
      }))
    ]);
  }

  function rysuj() {
    var F = window.F360;
    var c = czas();
    var y = c.rok, m = c.miesiac;
    kontener.innerHTML = "";
    kontener.appendChild(el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni miesiąc", text: "‹", onclick: function () { przesun(-1); } }),
      el("div", { class: "tytul", text: MIESIACE[m] + " " + y }),
      el("button", { "aria-label": "Następny miesiąc", text: "›", onclick: function () { przesun(1); } })
    ]));

    var stale = F.wydatkiStale.podsumowanie(y, m);
    var zapl = F.zaplanowane.doWykonania(y, m);
    var pd = F.poduszka.stanKonta();
    var pf = F.inwestycje.stanPortfela();
    var poj = 0;
    var rokWynik = 0;
    for (var i = 0; i < 12; i++) {
      poj += F.pojazdy.podsumowanie(y, i).suma;
      rokWynik += F.podsumowanie.dane(y, i).wynik;
    }
    var mies = F.podsumowanie.dane(y, m);

    var uklad = el("div", { class: "start-uklad" });
    var lewa = el("div", { class: "start-lewa" });
    uklad.appendChild(lewa);
    kontener.appendChild(uklad);
    F.miesiac.skrot(lewa, y, m);
    var gw = F.majatek.konczaceSie();
    if (gw.length) {
      lewa.appendChild(el("div", { class: "karta uwaga gwarancje", id: "start-gwarancje" }, [
        el("h2", { text: "Kończy się gwarancja" })
      ].concat(gw.map(function (g) {
        return el("button", { class: "przycisk cichy", text: g.nazwa + " – do " + g.data + (g.dni === 0 ? " (dziś)" : " (za " + g.dni + " dni)"), onclick: function () { F.idz("majatek"); } });
      }))));
    }
    lewa.appendChild(paliwo());
    lewa.appendChild(el("div", { class: "start" }, [
      kafel("stale", "Wydatki stałe", "wydatki-stale", "Do zapłaty", zl(stale.doZaplaty), "", [
        stale.niezaplacone ? "Niezapłacone pozycje: " + stale.niezaplacone : "Wszystko zapłacone"
      ], []),
      kafel("zapl", "Zaplanowane", "zaplanowane", "Do wykonania", zl(zapl), "", [], []),
      kafel("majatek", "Oszczędności", "oszczednosci", "Poduszka – uzbierano", zl(pd.uzbierano), "", [
        pd.cel > 0 ? (pd.uzbierano >= pd.cel ? "Cel " + zl(pd.cel) + " osiągnięty" : "Do celu brakuje " + zl(pd.cel - pd.uzbierano)) : "Cel nie jest ustawiony",
        "Inwestycje – wpłacono: " + zl(pf.wydano) + (pf.wartosc !== null ? " · wartość " + zl(pf.wartosc) : "")
      ], [["Inwestycje", "inwestycje"], ["Poduszka", "poduszka"]]),
      kafel("pojazdy", "Pojazdy", "pojazdy", "Koszty w " + y, zl(poj), "", [], []),
      kafel("podsumowanie", "Podsumowanie", "podsumowanie", "Wynik miesiąca" + (mies.prognoza ? " (prognoza)" : ""), znak(mies.wynik), mies.wynik < -0.004 ? "uwaga" : "", [
        "Wynik roku " + y + ": " + znak(rokWynik)
      ], [])
    ]));
    if (window.matchMedia("(min-width:700px)").matches) {
      var prawa = el("div", { class: "start-prawa", id: "start-panel" });
      uklad.appendChild(prawa);
      F.panel(prawa, y, m);
    }
  }

  /* Szybkie dodanie paliwa. Zapis robi moduł Pojazdy, w tym samym formacie co jego formularz. */
  function paliwo() {
    var P = window.F360.pojazdy;
    var box = el("div", { class: "paliwo" }, [
      el("button", { class: "przycisk paliwo-guzik", id: "paliwo-guzik", "aria-expanded": String(paliwoOtwarte), text: "⛽ + Paliwo", onclick: function () { paliwoOtwarte = !paliwoOtwarte; paliwoInfo = ""; rysuj(); } })
    ]);
    if (paliwoInfo) { box.appendChild(el("p", { class: "notka", id: "paliwo-info", text: paliwoInfo })); }
    if (!paliwoOtwarte) { return box; }
    var lista = P.lista();
    var ostatni = null;
    try { ostatni = window.localStorage.getItem("f360_paliwo_poj"); } catch (e) { /* tryb prywatny */ }
    var poj = el("select", { "aria-label": "Pojazd", id: "paliwo-poj" }, lista.map(function (p) { return el("option", { value: p.id, text: p.nazwa }); }));
    if (lista.some(function (p) { return p.id === ostatni; })) { poj.value = ostatni; }
    function pole(id, nazwa) { return el("input", { type: "text", inputmode: "decimal", id: id, placeholder: nazwa, "aria-label": nazwa }); }
    var kwota = pole("paliwo-kwota", "Kwota (zł)");
    var litry = pole("paliwo-litry", "Litry");
    var przebieg = pole("paliwo-przebieg", "Przebieg (km)");
    var pelny = el("input", { type: "checkbox", class: "ptaszek", id: "paliwo-pelny" });
    pelny.checked = true;
    function liczba(t) {
      var x = String(t).replace(/\s/g, "").replace(",", ".");
      if (x === "") { return null; }
      var n = Number(x);
      return isFinite(n) && n >= 0 ? n : NaN;
    }
    var blad = el("p", { class: "notka przekroczono" });
    box.appendChild(el("div", { class: "edytor", id: "formularz-paliwa" }, [
      el("div", { class: "formularz" }, [poj, kwota, litry, przebieg, el("label", { class: "wiersz-cb pelny" }, [pelny, el("span", { text: "Tankowanie do pełna" })])]),
      blad,
      el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", id: "paliwo-zapisz", text: "Zapisz", onclick: function () {
          var k = liczba(kwota.value), l = liczba(litry.value), km = liczba(przebieg.value);
          if (k === null || isNaN(k) || k <= 0) { blad.textContent = "Wpisz kwotę."; kwota.focus(); return; }
          if (isNaN(l) || isNaN(km)) { blad.textContent = "Litry i przebieg muszą być liczbami (albo puste)."; return; }
          if (!P.dodajPaliwo(poj.value, k, l, km, pelny.checked)) { blad.textContent = "Brak pojazdu lub rodzaju „Paliwo” w Pojazdach."; return; }
          try { window.localStorage.setItem("f360_paliwo_poj", poj.value); } catch (e) { /* tryb prywatny */ }
          var d = new Date();
          window.F360.czas = { rok: d.getFullYear(), miesiac: d.getMonth() };
          paliwoOtwarte = false;
          paliwoInfo = "Zapisano w Pojazdach: " + zl(k) + ".";
          rysuj();
        } }),
        el("button", { class: "przycisk cichy", text: "Anuluj", onclick: function () { paliwoOtwarte = false; rysuj(); } })
      ])
    ]));
    return box;
  }

  window.F360 = window.F360 || {};
  window.F360.start = { montuj: function (k) { kontener = k; paliwoInfo = ""; paliwoOtwarte = false; rysuj(); } };
})();
