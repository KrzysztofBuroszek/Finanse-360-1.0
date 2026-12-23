(function () {
  "use strict";

  /* Ekran Start: kafelki z najważniejszą liczbą i skróty do wszystkich zakładek. Tylko odczyt danych. */
  var MIESIACE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var kontener = null;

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
    miesiac: "Suma wydatków stałych z tego miesiąca, których jeszcze nie odhaczono jako zapłacone.",
    plan: "O ile kwoty z „Przeznaczenia dochodu” w tym miesiącu są większe niż dochód.",
    majatek: "Saldo Poduszki: saldo początkowe plus wpłaty minus wypłaty. To nie są pieniądze na bieżące wydatki.",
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
    var STALE = [["Dochody", "dochody"], ["Wydatki stałe", "wydatki-stale"], ["Zaplanowane", "zaplanowane"]];
    kontener.innerHTML = "";
    kontener.appendChild(el("div", { class: "nawig" }, [
      el("button", { "aria-label": "Poprzedni miesiąc", text: "‹", onclick: function () { przesun(-1); } }),
      el("div", { class: "tytul", text: MIESIACE[m] + " " + y }),
      el("button", { "aria-label": "Następny miesiąc", text: "›", onclick: function () { przesun(1); } })
    ]));

    var stale = F.wydatkiStale.podsumowanie(y, m);
    var zapl = F.zaplanowane.doWykonania(y, m);
    var niedobory = F.dochody.niedobory(y);
    var ileNiedoborow = niedobory.filter(function (v) { return v > 0.004; }).length;
    var pd = F.poduszka.stanKonta();
    var pf = F.inwestycje.stanPortfela();
    var poj = 0;
    var rokWynik = 0;
    for (var i = 0; i < 12; i++) {
      poj += F.pojazdy.podsumowanie(y, i).suma;
      rokWynik += F.podsumowanie.dane(y, i).wynik;
    }
    var mies = F.podsumowanie.dane(y, m);

    kontener.appendChild(el("div", { class: "start" }, [
      kafel("miesiac", "Miesiąc", "miesiac", "Do zapłaty (wydatki stałe)", zl(stale.doZaplaty), "", [
        stale.niezaplacone ? "Niezapłacone pozycje: " + stale.niezaplacone : "Wszystko zapłacone",
        "Zaplanowane do wykonania: " + zl(zapl)
      ], STALE.concat([["Oszczędności", "oszczednosci"], ["Pojazdy", "pojazdy"]])),
      kafel("plan", "Plan roku", "plan", "Niedobór w planie miesiąca", niedobory[m] > 0.004 ? zl(niedobory[m]) : "brak", niedobory[m] > 0.004 ? "uwaga" : "", [
        "Miesiące z niedoborem w " + y + ": " + ileNiedoborow
      ], STALE),
      kafel("majatek", "Majątek", "majatek", "Poduszka – uzbierano", zl(pd.uzbierano), "", [
        pd.cel > 0 ? (pd.uzbierano >= pd.cel ? "Cel " + zl(pd.cel) + " osiągnięty" : "Do celu brakuje " + zl(pd.cel - pd.uzbierano)) : "Cel nie jest ustawiony",
        "Inwestycje – wpłacono: " + zl(pf.wydano) + (pf.wartosc !== null ? " · wartość " + zl(pf.wartosc) : ""),
        "Koszty pojazdów w " + y + ": " + zl(poj)
      ], [["Inwestycje", "inwestycje"], ["Poduszka", "poduszka"], ["Pojazdy", "pojazdy"]]),
      kafel("podsumowanie", "Podsumowanie", "podsumowanie", "Wynik miesiąca" + (mies.prognoza ? " (prognoza)" : ""), znak(mies.wynik), mies.wynik < -0.004 ? "uwaga" : "", [
        "Wynik roku " + y + ": " + znak(rokWynik)
      ], [])
    ]));
  }

  window.F360 = window.F360 || {};
  window.F360.start = { montuj: function (k) { kontener = k; rysuj(); } };
})();
