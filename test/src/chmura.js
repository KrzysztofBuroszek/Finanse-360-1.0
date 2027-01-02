(function () {
  "use strict";

  /* Kopia danych: plik (zawsze) i synchronizacja z Firebase (po zalogowaniu).
     Dane zostają w pamięci urządzenia; chmura jest kopią i sposobem na przeniesienie danych na drugie urządzenie. */

  var KONFIG = {
    apiKey: "AIzaSyBSgBlOSKFJeZcc0Vvb_-i-jOMzWDdCoJE",
    authDomain: "finanse360-4d7d1.firebaseapp.com",
    projectId: "finanse360-4d7d1",
    storageBucket: "finanse360-4d7d1.firebasestorage.app",
    messagingSenderId: "1067106519667",
    appId: "1:1067106519667:web:f85a3618227476baab3806"
  };
  var SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  var KLUCZE = ["f360_dochody_v1", "f360_wydatki_stale_v1", "f360_zaplanowane_v1", "f360_pojazdy_v1", "f360_inwestycje_v1", "f360_poduszka_v1", "f360_dzieci_v1", "f360_konta_v1", "f360_majatek_v1"];
  var NOWE = ["f360_dzieci_v1", "f360_konta_v1", "f360_majatek_v1"]; /* klucze dodane później: brak w kopii nie może ich skasować */
  var K_SYNC = "f360_chmura_czas";
  var K_HASH = "f360_chmura_hash";

  var fb = null;          /* załadowane moduły Firebase */
  var uzytkownik = null;
  var zajety = false;
  var problem = false;
  var komunikat = "";
  var panel = null;
  var otwarty = true;

  function lget(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* tryb prywatny */ } }

  function migawka() {
    var o = {};
    KLUCZE.forEach(function (k) { var v = lget(k); if (v !== null) { o[k] = v; } });
    return o;
  }
  function pusta(o) { return Object.keys(o).length === 0; }
  function skrot(o) {
    /* nowy klucz liczy się dopiero, gdy istnieje – inaczej sama aktualizacja wyglądałaby na zmianę danych */
    var s = KLUCZE.filter(function (k) { return NOWE.indexOf(k) < 0 || o[k]; }).map(function (k) { return k + "=" + (o[k] || ""); }).join("\n");
    var h = 5381;
    for (var i = 0; i < s.length; i++) { h = ((h << 5) + h + s.charCodeAt(i)) | 0; }
    return String(h) + ":" + s.length;
  }
  function brudne() { return skrot(migawka()) !== lget(K_HASH); }

  /* ---------- plik ---------- */

  function dzisiaj() {
    var d = new Date();
    function dw(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + dw(d.getMonth() + 1) + "-" + dw(d.getDate());
  }

  function eksport() {
    var kopia = { aplikacja: "Finanse 360", data: dzisiaj(), dane: migawka() };
    var zdjecia = {}, brak = 0;
    window.F360.majatek.idZdjec().forEach(function (id) { var d = window.F360.zdjecia.daj(id); if (d) { zdjecia[id] = d; } else { brak++; } });
    if (brak && !window.confirm("Na tym urządzeniu brakuje zdjęć: " + brak + ". Nie trafią do kopii. Zapisać kopię mimo to?")) { return; }
    if (Object.keys(zdjecia).length) { kopia.zdjecia = zdjecia; }
    var tekst = JSON.stringify(kopia, null, 1);
    var blob = new Blob([tekst], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "finanse360-TEST-kopia-" + dzisiaj() + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    ustaw("Kopia zapisana do pliku. Na iPhonie: zapisz w „Pliki” albo prześlij do Obsidiana.");
  }

  function import_(plik) {
    var r = new FileReader();
    r.onload = function () {
      var o;
      try { o = JSON.parse(String(r.result)); } catch (e) { ustaw("To nie jest plik kopii Finanse 360."); return; }
      if (!o || o.aplikacja !== "Finanse 360" || !o.dane || typeof o.dane !== "object") { ustaw("To nie jest plik kopii Finanse 360."); return; }
      var klucze = Object.keys(o.dane).filter(function (k) { return KLUCZE.indexOf(k) >= 0 && typeof o.dane[k] === "string"; });
      if (!klucze.length) { ustaw("W pliku nie ma danych aplikacji."); return; }
      if (!window.confirm("Wczytać dane z pliku z dnia " + (o.data || "?") + "? Zastąpią dane WERSJI TESTOWEJ (Twoje prawdziwe dane zostaną bez zmian).")) { return; }
      KLUCZE.forEach(function (k) { if (NOWE.indexOf(k) >= 0 && !o.dane[k]) { return; } try { window.localStorage.removeItem(k); } catch (e) { /* brak dostępu */ } });
      klucze.forEach(function (k) { lset(k, o.dane[k]); });
      var zdjecia = o.zdjecia && typeof o.zdjecia === "object" ? o.zdjecia : {};
      Promise.all(Object.keys(zdjecia).filter(function (id) { return /^data:image\//.test(String(zdjecia[id])); })
        .map(function (id) { return window.F360.zdjecia.zapisz(id, zdjecia[id]); }))
        .catch(function () { window.alert("Dane wczytane, ale nie wszystkie zdjęcia udało się zapisać."); })
        .then(function () { window.location.reload(); });
    };
    r.readAsText(plik);
  }

  /* ---------- Firebase ---------- */

  function blad(e) {
    var k = e && e.code ? String(e.code) : "";
    if (k.indexOf("invalid-credential") >= 0 || k.indexOf("wrong-password") >= 0 || k.indexOf("user-not-found") >= 0 || k.indexOf("invalid-email") >= 0) { return "Błędny e-mail lub hasło."; }
    if (k.indexOf("too-many-requests") >= 0) { return "Za dużo prób. Spróbuj za chwilę."; }
    if (k.indexOf("network") >= 0) { return "Brak połączenia z internetem."; }
    if (k.indexOf("permission-denied") >= 0) { return "Brak dostępu do bazy (sprawdź reguły Firestore)."; }
    return "Błąd synchronizacji" + (k ? " (" + k + ")" : "") + ".";
  }

  function laduj() {
    if (window.F360.tryb === "test") { return Promise.reject(new Error("wersja testowa bez chmury")); }
    if (fb) { return Promise.resolve(fb); }
    return Promise.all([import(SDK + "firebase-app.js"), import(SDK + "firebase-auth.js"), import(SDK + "firebase-firestore.js")]).then(function (m) {
      var app = m[0].initializeApp(KONFIG);
      fb = { auth: m[1].getAuth(app), a: m[1], db: m[2].getFirestore(app), f: m[2] };
      fb.a.onAuthStateChanged(fb.auth, function (u) {
        uzytkownik = u;
        rysuj();
        if (u) { uzgodnij(); }
      });
      return fb;
    });
  }

  function dok() { return fb.f.doc(fb.db, "uzytkownicy", uzytkownik.uid, "dane", "migawka"); }

  function wyslij() {
    var czas = Date.now();
    var m = migawka();
    return fb.f.setDoc(dok(), { czas: czas, dane: m }).then(function () {
      lset(K_SYNC, String(czas));
      lset(K_HASH, skrot(m));
    });
  }

  function pobierz(dane, czas) {
    /* starsza kopia bez danych dzieci nie może ich skasować */
    KLUCZE.forEach(function (k) { if (NOWE.indexOf(k) >= 0 && !dane[k]) { return; } try { window.localStorage.removeItem(k); } catch (e) { /* brak dostępu */ } });
    Object.keys(dane).forEach(function (k) { if (KLUCZE.indexOf(k) >= 0) { lset(k, dane[k]); } });
    lset(K_SYNC, String(czas));
    lset(K_HASH, skrot(migawka()));
    window.location.reload();
  }

  /* Zdjęcia (1.10): każde w osobnym dokumencie, żeby nie zapełniły dokumentu z danymi (limit 1 MB).
     f360_foto_chmura i f360_foto_usun to notatki tego urządzenia, nie dane. */
  var zdjeciaTrwa = false;
  var zdjeciaBladCzas = 0;
  function lista(k) { try { return JSON.parse(lget(k)) || []; } catch (e) { return []; } }
  function dokZdjecia(id) { return fb.f.doc(fb.db, "uzytkownicy", uzytkownik.uid, "zdjecia", id); }

  function zdjeciaDoZrobienia() {
    var wChmurze = lista("f360_foto_chmura");
    var ids = window.F360.majatek.idZdjec();
    return {
      usun: lista("f360_foto_usun"),
      wyslij: ids.filter(function (id) { return window.F360.zdjecia.daj(id) && wChmurze.indexOf(id) < 0; }),
      pobierz: ids.filter(function (id) { return !window.F360.zdjecia.daj(id); })
    };
  }

  function uzgodnijZdjecia() {
    if (!fb || !uzytkownik || zdjeciaTrwa || Date.now() - zdjeciaBladCzas < 60000) { return Promise.resolve(); }
    zdjeciaTrwa = true;
    return window.F360.zdjecia.gotowe.then(function () {
      var z = zdjeciaDoZrobienia();
      var nowe = 0;
      var kolejka = Promise.resolve();
      function znane(id, jest) {
        var l = lista("f360_foto_chmura").filter(function (x) { return x !== id; });
        if (jest) { l.push(id); }
        lset("f360_foto_chmura", JSON.stringify(l));
      }
      z.usun.forEach(function (id) {
        kolejka = kolejka.then(function () { return fb.f.deleteDoc(dokZdjecia(id)); }).then(function () {
          znane(id, false);
          lset("f360_foto_usun", JSON.stringify(lista("f360_foto_usun").filter(function (x) { return x !== id; })));
        });
      });
      z.wyslij.forEach(function (id) {
        kolejka = kolejka.then(function () { return fb.f.setDoc(dokZdjecia(id), { d: window.F360.zdjecia.daj(id) }); }).then(function () { znane(id, true); });
      });
      z.pobierz.forEach(function (id) {
        kolejka = kolejka.then(function () { return fb.f.getDoc(dokZdjecia(id)); }).then(function (snap) {
          if (!snap.exists()) { return null; } /* jeszcze nie wysłane z drugiego urządzenia */
          return window.F360.zdjecia.zapisz(id, snap.data().d).then(function () { znane(id, true); nowe++; });
        });
      });
      return kolejka.then(function () { if (nowe) { window.F360.majatek.odswiez(); } });
    }).catch(function (e) { zdjeciaBladCzas = Date.now(); ustaw("Zdjęcia: " + blad(e)); }).then(function () { zdjeciaTrwa = false; });
  }

  /* Porównuje stan lokalny z chmurą i wysyła albo pobiera. */
  function uzgodnij() {
    if (!fb || !uzytkownik || zajety) { return Promise.resolve(); }
    zajety = true;
    return fb.f.getDoc(dok()).then(function (snap) {
      problem = false;
      var lokalne = migawka();
      var sync = lget(K_SYNC);
      if (!snap.exists()) {
        if (pusta(lokalne)) { ustaw("Połączono. W chmurze i na urządzeniu nie ma jeszcze danych."); return null; }
        return wyslij().then(function () { ustaw("Dane wysłane do chmury."); });
      }
      var zdalne = snap.data();
      var zmienioneZdalnie = String(zdalne.czas) !== sync;
      var lokalnieZmienione = brudne();
      if (!zmienioneZdalnie) {
        /* 1.11: starsza wersja aplikacji mogła pominąć albo nadpisać dane dodane później */
        var dane = zdalne.dane || {};
        var doPobrania = NOWE.filter(function (k) { return dane[k] && !lokalne[k]; });
        if (doPobrania.length) {
          doPobrania.forEach(function (k) { lset(k, dane[k]); });
          if (!lokalnieZmienione) { lset(K_HASH, skrot(migawka())); }
          window.location.reload();
          return null;
        }
        if (NOWE.some(function (k) { return lokalne[k] && !dane[k]; })) { lokalnieZmienione = true; }
        if (lokalnieZmienione) { return wyslij().then(function () { ustaw("Zapisano w chmurze."); }); }
        ustaw("Dane są zsynchronizowane.");
        return null;
      }
      if (!lokalnieZmienione || pusta(lokalne)) { pobierz(zdalne.dane || {}, zdalne.czas); return null; }
      if (window.confirm("Dane w chmurze różnią się od danych na tym urządzeniu.\n\nOK = wczytaj dane z chmury (zastąpią dane na tym urządzeniu).\nAnuluj = wyślij dane z tego urządzenia do chmury (zastąpią chmurę).")) {
        pobierz(zdalne.dane || {}, zdalne.czas);
        return null;
      }
      return wyslij().then(function () { ustaw("Dane z tego urządzenia wysłane do chmury."); });
    }).catch(function (e) { problem = true; ustaw(blad(e)); }).then(function () { zajety = false; rysuj(); if (!problem) { uzgodnijZdjecia(); } });
  }

  function zaloguj(email, haslo) {
    if (window.F360.tryb === "test") { return; }
    if (!email || !haslo) { ustaw("Wpisz e-mail i hasło."); return; }
    ustaw("Logowanie…");
    laduj().then(function () {
      return fb.a.signInWithEmailAndPassword(fb.auth, email, haslo);
    }).catch(function (e) { problem = true; ustaw(fb ? blad(e) : "Nie można połączyć z Firebase (brak internetu?)."); });
  }

  function wyloguj() {
    if (!fb) { return; }
    fb.a.signOut(fb.auth).then(function () { uzytkownik = null; ustaw("Wylogowano."); });
  }

  /* ---------- widok ---------- */

  function ustaw(t) { komunikat = t; rysuj(); }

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

  /* zielona dioda: zalogowano, brak błędu i brak niewysłanych zmian */
  function stanOk() { return !!uzytkownik && !problem && !brudne(); }

  window.F360.chmuraOk = stanOk;

  function odswiezDiode() {
    Array.prototype.forEach.call(document.querySelectorAll(".dioda-przycisk"), function (p) {
      p.classList.toggle("ok", stanOk());
      p.setAttribute("aria-label", stanOk() ? "Dane zsynchronizowane z chmurą" : "Brak synchronizacji z chmurą");
    });
    var dd = document.getElementById("chmura-dioda");
    if (!dd) { return; }
    var ok = stanOk();
    dd.className = "dioda" + (ok ? " ok" : "");
    dd.title = ok ? "Dane zsynchronizowane z chmurą" : "Brak synchronizacji z chmurą";
    dd.setAttribute("aria-label", dd.title);
    var st = document.getElementById("chmura-stan");
    if (st) { st.textContent = uzytkownik ? (ok ? "zsynchronizowano" : (problem ? "problem" : "oczekuje")) : "plik"; }
  }

  function rysuj() {
    if (!panel) { return; }
    /* nie przerysowuj, gdy użytkownik pisze w polu */
    var a = document.activeElement;
    if (a && panel.contains(a) && a.tagName === "INPUT" && a.type !== "file" && a.value) { return; }
    var email = panel.querySelector("#chmura-email");
    var emailWart = email ? email.value : "";
    panel.innerHTML = "";
    var d = el("details", { class: "kategoria", id: "chmura-szczegoly" });
    if (otwarty) { d.open = true; }
    d.addEventListener("toggle", function () { otwarty = d.open; });
    d.appendChild(el("summary", null, [
      el("span", { class: "kat-nazwa" }, [
        el("span", { class: "dioda" + (stanOk() ? " ok" : ""), id: "chmura-dioda", title: stanOk() ? "Dane zsynchronizowane z chmurą" : "Brak synchronizacji z chmurą", role: "img", "aria-label": stanOk() ? "Dane zsynchronizowane z chmurą" : "Brak synchronizacji z chmurą" }),
        document.createTextNode("Kopia danych i chmura")
      ]),
      el("span", { class: "kat-suma", id: "chmura-stan", text: uzytkownik ? (stanOk() ? "zsynchronizowano" : (problem ? "problem" : "oczekuje")) : "plik" })
    ]));
    var t = el("div", { class: "kat-tresc" });
    t.appendChild(el("p", { class: "notka", text: "Dane są w pamięci tego urządzenia. Plik kopii zapisuje wszystko, co masz w aplikacji; chmura (Firebase) synchronizuje iPhone i iPad." }));
    t.appendChild(el("div", { class: "pasek" }, [
      el("button", { class: "przycisk", id: "chmura-eksport", text: "Zapisz kopię do pliku", onclick: eksport }),
      el("button", { class: "przycisk cichy", id: "chmura-import", text: "Wczytaj z pliku", onclick: function () { panel.querySelector("#chmura-plik").click(); } })
    ]));
    var plik = el("input", { type: "file", id: "chmura-plik", accept: ".json,application/json", style: "display:none" });
    plik.addEventListener("change", function () { if (plik.files && plik.files[0]) { import_(plik.files[0]); } });
    t.appendChild(plik);
    if (window.F360.tryb === "test") {
      t.appendChild(el("p", { class: "notka", id: "chmura-test", text: "Wersja testowa: chmura jest wyłączona. Dane testowe są oddzielne od prawdziwych." }));
    } else if (uzytkownik) {
      t.appendChild(el("p", { class: "notka", id: "chmura-konto", text: "Konto: " + (uzytkownik.email || "") }));
      t.appendChild(el("div", { class: "pasek" }, [
        el("button", { class: "przycisk", id: "chmura-synchr", text: "Synchronizuj teraz", onclick: function () { uzgodnij(); } }),
        el("button", { class: "przycisk cichy", id: "chmura-wyloguj", text: "Wyloguj", onclick: wyloguj })
      ]));
    } else {
      var em = el("input", { type: "email", id: "chmura-email", placeholder: "E-mail", autocomplete: "username", "aria-label": "E-mail" });
      em.value = emailWart;
      var hs = el("input", { type: "password", id: "chmura-haslo", placeholder: "Hasło", autocomplete: "current-password", "aria-label": "Hasło" });
      t.appendChild(el("div", { class: "formularz" }, [em, hs]));
      t.appendChild(el("div", { class: "pasek" }, [el("button", { class: "przycisk", id: "chmura-zaloguj", text: "Zaloguj do chmury", onclick: function () { zaloguj(em.value.trim(), hs.value); } })]));
    }
    if (komunikat) { t.appendChild(el("p", { class: "notka", id: "chmura-komunikat", text: komunikat })); }
    d.appendChild(t);
    panel.appendChild(d);
    odswiezDiode();
  }

  function start() {
    panel = document.getElementById("chmura");
    if (!panel || !window.F360 || window.F360.tryb !== "test") { return; }
    rysuj();
    /* wcześniejsze logowanie zostaje pamiętane przez Firebase; ładujemy SDK tylko gdy wiemy, że było logowanie */
    if (window.F360.tryb !== "test" && lget(K_SYNC) !== null) { laduj().catch(function () { /* brak internetu: aplikacja działa dalej */ }); }
    window.setInterval(function () {
      if (uzytkownik && !zajety && brudne()) { uzgodnij(); }
      else if (uzytkownik && !zajety) { var z = zdjeciaDoZrobienia(); if (z.usun.length || z.wyslij.length) { uzgodnijZdjecia(); } }
      odswiezDiode();
    }, 3000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && uzytkownik) { uzgodnij(); } });
  }

  start();
})();
