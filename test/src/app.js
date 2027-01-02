(function () {
  "use strict";

  /* Numer wersji: 0.<etap>.<kolejna paczka>. Zwiększany z każdą paczką z kodem. */
  var WERSJA = "1.12-test2";
  var DATA_WERSJI = "2.01.2027";

  /* Nawigacja 1.4: jeden poziom według tematu; „Plan roku” osobno na dole. Zapamiętywane są tylko podzakładki (f360_nav_v2). */
  var KLUCZ_NAW = "f360_nav_v2";
  var STALE_I_DOCHODY = [{ id: "dochody", nazwa: "Dochody" }, { id: "wydatki-stale", nazwa: "Wydatki stałe" }, { id: "zaplanowane", nazwa: "Zaplanowane" }];
  var NAW = [
    { id: "start", nazwa: "Start", pod: null },
    { id: "dochody", nazwa: "Dochody", pod: null },
    { id: "wydatki-stale", nazwa: "Wydatki stałe", pod: null },
    { id: "zaplanowane", nazwa: "Zaplanowane", pod: null },
    { id: "dzieci", nazwa: "Zaplanowane dzieci", pod: null },
    { id: "pojazdy", nazwa: "Pojazdy", pod: null },
    { id: "oszczednosci", nazwa: "Oszczędności", pod: [{ id: "inwestycje", nazwa: "Inwestycje" }, { id: "poduszka", nazwa: "Poduszka" }] },
    { id: "konta", nazwa: "Bank/konta", pod: null },
    { id: "podsumowanie", nazwa: "Podsumowanie", pod: null },
    { id: "analizy", nazwa: "Analizy", pod: null, szeroki: true },
    { id: "majatek", nazwa: "Majątek", pod: null },
    { id: "plan", nazwa: "Plan roku", pod: STALE_I_DOCHODY.concat([{ id: "paliwo", nazwa: "Paliwo" }]) }
  ];
  var menuOtwarte = false;
  var MODULY = { "start": "start", "miesiac": "miesiac", "dochody": "dochody", "wydatki-stale": "wydatkiStale", "zaplanowane": "zaplanowane", "pojazdy": "pojazdy", "inwestycje": "inwestycje", "poduszka": "poduszka", "podsumowanie": "podsumowanie", "analizy": "analizy", "paliwo": "paliwoPlan", "dzieci": "dzieci", "konta": "konta", "majatek": "majatek" };
  var nav = wczytajNaw();

  function pozycja(id) {
    for (var i = 0; i < NAW.length; i++) { if (NAW[i].id === id) { return NAW[i]; } }
    return null;
  }

  function poprawnePod(top, pod) {
    var p = pozycja(top);
    if (!p || !p.pod) { return null; }
    for (var i = 0; i < p.pod.length; i++) { if (p.pod[i].id === pod) { return pod; } }
    return p.pod[0].id;
  }

  function wczytajNaw() {
    var zapis = {};
    try { zapis = JSON.parse(window.localStorage.getItem(KLUCZ_NAW)) || {}; } catch (e) { zapis = {}; }
    var n = { top: "start", pod: {} };
    ["plan", "oszczednosci"].forEach(function (t) { n.pod[t] = poprawnePod(t, zapis[t]); });
    return n;
  }

  function lisc() { return pozycja(nav.top).pod ? nav.pod[nav.top] : nav.top; }

  function zapiszNaw() {
    try { window.localStorage.setItem(KLUCZ_NAW, JSON.stringify(nav.pod)); } catch (e) { /* tryb prywatny */ }
  }

  /* Przejście do części aplikacji i (opcjonalnie) jej zakładki. */
  function idz(top, pod) {
    nav.top = top; menuOtwarte = false;
    if (pod) { nav.pod[top] = poprawnePod(top, pod); }
    zapiszNaw(); window.scrollTo(0, 0); rysuj();
  }

  function el(tag, atrybuty) {
    var e = document.createElement(tag);
    Object.keys(atrybuty || {}).forEach(function (k) {
      if (k === "class") { e.className = atrybuty[k]; }
      else if (k === "text") { e.textContent = atrybuty[k]; }
      else if (k.indexOf("on") === 0) { e.addEventListener(k.slice(2), atrybuty[k]); }
      else { e.setAttribute(k, atrybuty[k]); }
    });
    return e;
  }

  var SZEROKI = window.matchMedia("(min-width:700px)");
  var DWIE = window.matchMedia("(min-width:1000px) and (orientation:landscape)");
  [SZEROKI, DWIE].forEach(function (q) { if (q.addEventListener) { q.addEventListener("change", function () { menuOtwarte = false; rysuj(); }); } });
  /* iPhone: kolejność listy – najpierw strony bez kafelka na Starcie. */
  var LISTA_TEL = ["dochody", "plan", "-", "wydatki-stale", "zaplanowane", "dzieci", "pojazdy", "oszczednosci", "konta", "podsumowanie", "majatek"];

  /* iPad poziomo: widok miesiąca w dwóch kolumnach. Zmienia tylko ułożenie elementów. */
  function kolumny(widok, pierwszyZPrawej) {
    if (!DWIE.matches || !pierwszyZPrawej) { return; }
    var lewa = el("div", { class: "kol" });
    var prawa = el("div", { class: "kol" });
    var cel = lewa;
    Array.prototype.slice.call(widok.children).forEach(function (d) {
      if (d.classList.contains("nawig") || d.classList.contains("zakladki")) { return; }
      if (d === pierwszyZPrawej) { cel = prawa; }
      cel.appendChild(d);
    });
    var dwie = el("div", { class: "dwie-kolumny" });
    dwie.appendChild(lewa);
    dwie.appendChild(prawa);
    widok.appendChild(dwie);
  }
  window.F360 = window.F360 || {};
  window.F360.kolumny = kolumny;

  function rysuj() {
    var app = document.getElementById("app");
    app.innerHTML = "";
    if (nav.top === "analizy" && !SZEROKI.matches) { nav.top = "start"; }
    app.className = "t-" + nav.top;
    var p = pozycja(nav.top);
    var naglowek = el("div", { class: "naglowek" + (menuOtwarte ? " otwarte" : ""), id: "naglowek" });
    app.appendChild(naglowek);
    naglowek.appendChild(el("div", { class: "baner-test", id: "baner-test", text: "WERSJA TESTOWA · osobne dane · chmura wyłączona" }));
    function ustawienia() {
      var b = el("button", { class: "przycisk cichy ustawienia", id: "ustawienia", onclick: function () { window.F360.ustawienia(); } });
      var ok = !!(window.F360.chmuraOk && window.F360.chmuraOk());
      b.appendChild(el("span", { class: "ust-nazwa", text: "Ustawienia" }));
      var dol = el("span", { class: "ust-dol" });
      b.appendChild(dol);
      dol.appendChild(el("span", { text: "v" + WERSJA.split("-")[0] }));
      dol.appendChild(el("span", { class: "dioda dioda-przycisk" + (ok ? " ok" : ""), role: "img", "aria-label": ok ? "Dane zsynchronizowane z chmurą" : "Brak synchronizacji z chmurą" }));
      return b;
    }
    function pozycjaMenu(o) {
      return el("button", {
        class: (o.id === nav.top ? "aktywne" : "") + (o.id === "plan" ? " menu-plan" : ""), "data-okno": o.id, text: o.nazwa,
        onclick: function () { idz(o.id); }
      });
    }
    var menu = el("nav", { class: "menu", id: "pasek-glowny" });
    if (SZEROKI.matches) {
      menu.appendChild(ustawienia());
      NAW.forEach(function (o) { menu.appendChild(pozycjaMenu(o)); });
    } else {
      var pasekTel = el("div", { class: "pasek-tel" });
      pasekTel.appendChild(el("button", { class: "tel-start" + (nav.top === "start" ? " aktywne" : ""), id: "tel-start", text: "⌂ Start", onclick: function () { idz("start"); } }));
      pasekTel.appendChild(el("button", { class: "menu-guzik", id: "menu-guzik", "aria-expanded": String(menuOtwarte), text: (nav.top === "start" ? "Menu" : p.nazwa) + "  ▾", onclick: function () { menuOtwarte = !menuOtwarte; rysuj(); } }));
      pasekTel.appendChild(ustawienia());
      naglowek.appendChild(pasekTel);
      LISTA_TEL.forEach(function (id) { menu.appendChild(id === "-" ? el("hr", { class: "menu-kreska" }) : pozycjaMenu(pozycja(id))); });
    }
    naglowek.appendChild(menu);
    var strona = el("div", { class: "strona" });
    app.appendChild(strona);
    if (nav.top === "plan") { strona.appendChild(el("div", { class: "baner-plan", id: "baner-plan", text: "PLANUJESZ" })); }
    if (p.pod) {
      var pod = el("div", { class: "podmenu", id: "pasek-pod" });
      p.pod.forEach(function (o) {
        pod.appendChild(el("button", {
          class: o.id === nav.pod[nav.top] ? "aktywne" : "", "data-pod": o.id, text: o.nazwa,
          onclick: function () { nav.pod[nav.top] = o.id; zapiszNaw(); rysuj(); }
        }));
      });
      strona.appendChild(pod);
    } else if (nav.top !== "start") {
      strona.appendChild(el("h1", { class: "tytul-strony", text: p.nazwa }));
    }
    var tresc = el("div", { class: "tresc tresc-pod" });
    strona.appendChild(tresc);
    var id = lisc();
    var opcje;
    if (nav.top === "plan") { opcje = id === "zaplanowane" ? { tryb: "plan" } : { tryb: "plan", widoki: ["plan"] }; }
    else if (id === "zaplanowane") { opcje = { tryb: "real" }; }
    else if (id === "dochody" || id === "wydatki-stale") { opcje = { tryb: "real", widoki: ["miesiac", "rok"] }; }
    window.F360[MODULY[id]].montuj(tresc, opcje);
    strona.appendChild(el("div", { class: "wersja", id: "wersja", text: "Finanse 360 · wersja " + WERSJA + " · " + DATA_WERSJI }));
  }

  window.F360 = window.F360 || {};
  window.F360.idz = idz;
  /* Pozwala jednemu oknu przełączyć aplikację na inne (np. z Dochodów do Wydatków stałych). */
  window.F360.przejdzDo = function (id, tryb) {
    if (tryb === "plan") { idz("plan", id); }
    else if (id === "inwestycje" || id === "poduszka") { idz("oszczednosci", id); }
    else { idz(pozycja(id) ? id : "start"); }
  };

  /* ---------- 1.2: wybór miesiąca z listy i przycisk „Dziś” (tylko widok, dane się nie zmieniają) ---------- */
  var MIES = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  var MIES_KROTKO = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

  function ustawCzas(rok, miesiac) {
    window.F360.czas = { rok: rok, miesiac: miesiac };
    rysuj();
  }

  function otworzWybor(nawigEl, rok, idx) {
    var stary = document.getElementById("wybor-mies");
    if (stary) { var byl = stary.parentNode; stary.parentNode.removeChild(stary); if (byl && nawigEl.getAttribute("data-otwarty") === "1") { nawigEl.setAttribute("data-otwarty", "0"); return; } }
    nawigEl.setAttribute("data-otwarty", "1");
    var rokPanelu = rok;
    var panel = el("div", { class: "wybor-mies", id: "wybor-mies" });
    function rysujPanel() {
      panel.innerHTML = "";
      var gora = el("div", { class: "rok" });
      gora.appendChild(el("button", { "aria-label": "Poprzedni rok", text: "‹", onclick: function () { rokPanelu--; rysujPanel(); } }));
      gora.appendChild(el("span", { text: String(rokPanelu) }));
      gora.appendChild(el("button", { "aria-label": "Następny rok", text: "›", onclick: function () { rokPanelu++; rysujPanel(); } }));
      panel.appendChild(gora);
      var siatka = el("div", { class: "siatka" });
      MIES_KROTKO.forEach(function (nazwa, i) {
        siatka.appendChild(el("button", {
          class: (rokPanelu === rok && i === idx) ? "aktywne" : "", "data-mies": String(i), text: nazwa,
          onclick: function () { ustawCzas(rokPanelu, i); }
        }));
      });
      panel.appendChild(siatka);
    }
    rysujPanel();
    var pasekMies = nawigEl.parentNode; /* element .nawig z tytułem */
    pasekMies.parentNode.insertBefore(panel, pasekMies.nextSibling);
  }

  function dekoruj() {
    var app = document.getElementById("app");
    if (!app) { return; }
    var bp = document.getElementById("baner-plan");
    if (bp && window.F360.czas && bp.textContent !== "PLANUJESZ " + window.F360.czas.rok) { bp.textContent = "PLANUJESZ " + window.F360.czas.rok; }
    var d = new Date();
    Array.prototype.forEach.call(app.querySelectorAll(".nawig .tytul"), function (t) {
      if (t.getAttribute("data-wybor")) { return; }
      var m = /^(\S+) (\d{4})$/.exec(t.textContent.trim());
      if (!m) { return; }
      var idx = MIES.indexOf(m[1].toLowerCase());
      if (idx < 0) { return; }
      var rok = parseInt(m[2], 10);
      var nawigEl = t.parentNode;
      t.setAttribute("data-wybor", "1");
      t.className += " wybor";
      t.setAttribute("role", "button");
      t.setAttribute("tabindex", "0");
      t.setAttribute("aria-label", "Wybierz miesiąc: " + t.textContent.trim());
      t.addEventListener("click", function () { otworzWybor(t, rok, idx); });
      t.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); otworzWybor(t, rok, idx); } });
      if (rok !== d.getFullYear() || idx !== d.getMonth()) {
        var dzis = el("div", { class: "dzis" });
        dzis.appendChild(el("button", { id: "przycisk-dzis", text: "Dziś", "aria-label": "Wróć do bieżącego miesiąca", onclick: function () { ustawCzas(d.getFullYear(), d.getMonth()); } }));
        nawigEl.parentNode.insertBefore(dzis, nawigEl.nextSibling);
      }
    });
  }
  if (window.MutationObserver) {
    new MutationObserver(function () { dekoruj(); }).observe(document.getElementById("app"), { childList: true, subtree: true });
  }

  if (window.F360.tryb === "test") { rysuj(); }
  else { document.getElementById("app").textContent = "Wersja testowa nie uruchomiła się bezpiecznie (nie można oddzielić danych). Twoje dane nie zostały zmienione."; }
})();
