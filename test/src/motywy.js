(function () {
  "use strict";

  /* Motywy (etap 5): tylko wygląd. Wybór zapisywany w osobnym kluczu f360_motyw, dane finansowe bez zmian.
     Classic = dotychczasowy wygląd (bez atrybutu data-motyw). */
  var KLUCZ = "f360_motyw";
  var MOTYWY = [
    { id: "classic", nazwa: "Classic", pasek: "#eef1f5", probka: ["#eef1f5", "#5b7fa6"] },
    { id: "seansik", nazwa: "Seansik", pasek: "#121212", probka: ["#121212", "#ffb000"] },
    { id: "miejski", nazwa: "Miejski seans", pasek: "#F6F8FB", probka: ["#F6F8FB", "#0F2942"] },
    { id: "stone", nazwa: "Stone", pasek: "#F4F1EA", probka: ["#F4F1EA", "#B4553B"] },
    { id: "cityrt", nazwa: "CityRT", pasek: "#F3EDE0", probka: ["#F3EDE0", "#C8431D"] }
  ];

  function poId(id) {
    for (var i = 0; i < MOTYWY.length; i++) { if (MOTYWY[i].id === id) { return MOTYWY[i]; } }
    return MOTYWY[0];
  }
  var wybrany = "classic";
  try { wybrany = poId(window.localStorage.getItem(KLUCZ)).id; } catch (e) { /* tryb prywatny */ }

  function ustaw() {
    var r = document.documentElement;
    if (wybrany === "classic") { r.removeAttribute("data-motyw"); } else { r.setAttribute("data-motyw", wybrany); }
    var m = document.querySelector("meta[name='theme-color']");
    if (m) { m.setAttribute("content", poId(wybrany).pasek); }
  }

  function el(tag, klasa, tekst) {
    var e = document.createElement(tag);
    e.className = klasa;
    if (tekst) { e.textContent = tekst; }
    return e;
  }

  function otworz() {
    var tlo = el("div", "info-tlo");
    tlo.id = "ustawienia-okno";
    var okno = el("div", "info-okno");
    okno.setAttribute("role", "dialog");
    okno.setAttribute("aria-label", "Ustawienia");
    okno.appendChild(el("strong", "info-tytul", "Ustawienia"));
    /* Kopia danych i chmura: ten sam element co dotąd (chmura.js), tylko pokazywany w Ustawieniach. */
    var kopie = document.getElementById("chmura");
    if (kopie) { okno.appendChild(kopie); }
    okno.appendChild(el("strong", "info-tytul", "Motyw"));
    var guziki = MOTYWY.map(function (m) {
      var b = el("button", "motyw-wybor");
      b.type = "button";
      b.setAttribute("data-motyw-wybor", m.id);
      var p = el("i", "probka");
      p.style.background = "linear-gradient(135deg," + m.probka[0] + " 50%," + m.probka[1] + " 50%)";
      b.appendChild(p);
      b.appendChild(document.createTextNode(m.nazwa));
      b.addEventListener("click", function () {
        wybrany = m.id;
        try { window.localStorage.setItem(KLUCZ, m.id); } catch (e) { /* tryb prywatny */ }
        ustaw();
        zaznacz();
      });
      okno.appendChild(b);
      return b;
    });
    function zaznacz() {
      guziki.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-motyw-wybor") === wybrany)); });
    }
    zaznacz();
    function zamknij() {
      if (kopie) { document.body.appendChild(kopie); }
      tlo.parentNode.removeChild(tlo);
    }
    var ok = el("button", "przycisk info-zamknij", "Zamknij");
    ok.type = "button";
    ok.addEventListener("click", zamknij);
    okno.appendChild(ok);
    tlo.appendChild(okno);
    tlo.addEventListener("click", function (e) { if (e.target === tlo) { zamknij(); } });
    document.body.appendChild(tlo);
  }

  ustaw();
  window.F360 = window.F360 || {};
  window.F360.ustawienia = otworz;
})();
