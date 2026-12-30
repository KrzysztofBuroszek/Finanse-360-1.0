(function () {
  "use strict";

  /* Skrót miesiąca na ekranie Start. Tylko odczyt danych. */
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

  /* Liczby skrótu: tylko to, co faktycznie wpisano/zapłacono w miesiącu. */
  function liczby(y, m) {
    var F = window.F360;
    var ws = F.wydatkiStale.podsumowanie(y, m);
    var inw = F.inwestycje.podsumowanie(y, m);
    var poWszystkich = F.podsumowanie.dane(y, m).wynik;
    var wydane = ws.zaplacone + F.zaplanowane.wplacono(y, m) + inw.kupiono + F.poduszka.wplacono(y, m) + F.pojazdy.podsumowanie(y, m).suma + F.dzieci.przeplyw(y, m).doplata + F.konta.niezaplanowane(y, m);
    var dochod = F.dochody.podsumowanie(y, m).dochod;
    return { dochod: dochod, wydane: wydane, zostalo: dochod - wydane, po: poWszystkich, doZaplaty: ws.doZaplaty };
  }

  function skrot(cel, y, m) {
    function pole(id, nazwa, wyjasnienie) {
      var etykieta = el("span", { text: nazwa }, wyjasnienie ? [window.F360.info(nazwa, wyjasnienie)] : []);
      return el("div", { class: "skrot-pole" }, [etykieta, el("strong", { id: "mies-" + id })]);
    }
    var karta = (el("div", { class: "karta", id: "mies-skrot" }, [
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

    cel.appendChild(karta);
    var l = liczby(y, m);
    ["dochod", "wydane", "zostalo", "po"].forEach(function (k) {
      var e = karta.querySelector("#mies-" + k);
      e.textContent = zl(l[k]);
      e.className = l[k] < -0.004 ? "minus" : "";
    });
    karta.querySelector("#mies-dozaplaty").textContent = l.doZaplaty > 0 ? "Jeszcze do zapłaty (wydatki stałe): " + zl(l.doZaplaty) : "Wydatki stałe zapłacone.";
  }

  window.F360 = window.F360 || {};
  window.F360.miesiac = { skrot: skrot };
})();
