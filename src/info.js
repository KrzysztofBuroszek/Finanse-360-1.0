(function () {
  "use strict";

  /* Przycisk ⓘ przy liczbach, które można pomylić. Działa dotykiem; niczego nie zapisuje.
     Użycie: el.appendChild(window.F360.info("Tytuł", "Krótkie wyjaśnienie")) */
  function zamknij() {
    var o = document.getElementById("info-okno");
    if (o) { o.parentNode.removeChild(o); }
  }

  function element(tag, klasa, tekst) {
    var e = document.createElement(tag);
    e.className = klasa;
    if (tekst) { e.textContent = tekst; }
    return e;
  }

  function pokaz(tytul, tekst) {
    zamknij();
    var tlo = element("div", "info-tlo");
    tlo.id = "info-okno";
    var okno = element("div", "info-okno");
    okno.setAttribute("role", "dialog");
    okno.setAttribute("aria-label", tytul);
    okno.appendChild(element("strong", "info-tytul", tytul));
    okno.appendChild(element("p", "info-tekst", tekst));
    var ok = element("button", "przycisk info-zamknij", "Zamknij");
    ok.type = "button";
    ok.addEventListener("click", zamknij);
    okno.appendChild(ok);
    tlo.appendChild(okno);
    tlo.addEventListener("click", function (e) { if (e.target === tlo) { zamknij(); } });
    document.body.appendChild(tlo);
  }

  window.F360 = window.F360 || {};
  window.F360.info = function (tytul, tekst) {
    var b = element("button", "info-i", "i");
    b.type = "button";
    b.setAttribute("aria-label", "Wyjaśnienie: " + tytul);
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); pokaz(tytul, tekst); });
    return b;
  };
})();
