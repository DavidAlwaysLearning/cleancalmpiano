/* Phones: music store links open in the same tab, so the app launches without leaving a blank tab behind.
   Computers keep opening them in a new window. Runs on its own, before the menu code, and also catches
   links the menu adds later (checked again at tap time). */
(function () {
  var stores = ["open.spotify.com", "music.apple.com", "music.youtube.com", "soundcloud.com", "music.amazon.com"];
  var redirects = ["/spotify/", "/apple/", "/youtube-music/"];
  /* David's YouTube channel (not single videos): opens the app on phones like the stores. */
  var channels = ["/channel/ucdqz1e9ur4phyneylnmjdg", "/@melodicsubtlety", "/@relaxinginstrumentalvideos"];

  function isChannel(url) {
    var host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host !== "youtube.com") return false;
    var path = url.pathname.toLowerCase().replace(/_/g, "").replace(/\/+$/, "");
    for (var i = 0; i < channels.length; i++) {
      if (path === channels[i] || path.indexOf(channels[i] + "/") === 0) return true;
    }
    return false;
  }

  function isPhone() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true; /* iPadOS */
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function isMusicLink(a) {
    var raw = a.getAttribute("href");
    if (!raw) return false;
    var url;
    try { url = new URL(raw, location.href); } catch (err) { return false; }
    var host = url.hostname.toLowerCase();
    if (stores.indexOf(host) !== -1) return true;
    if (isChannel(url)) return true;
    if (url.origin !== location.origin) return false;
    var path = url.pathname.replace(/index\.html$/, "");
    if (path.charAt(path.length - 1) !== "/") path += "/";
    return redirects.indexOf(path) !== -1;
  }

  function sameTab(a) {
    if (a.getAttribute("target") === "_blank" && isMusicLink(a)) a.removeAttribute("target");
  }

  function sweep() {
    if (!isPhone()) return;
    var links = document.querySelectorAll("a[target=_blank]");
    for (var i = 0; i < links.length; i++) sameTab(links[i]);
  }

  /* Tap time, capture phase: runs before the browser follows the link and leaves other click handlers alone. */
  document.addEventListener("click", function (event) {
    if (!isPhone()) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (a) sameTab(a);
  }, true);

  /* After the menu code below has built its links (and on sites where it re-adds new-window targets). */
  setTimeout(sweep, 0);
  window.addEventListener("load", sweep);

  /* YouTube channel taps: Meta Pixel "YouTubeTap" (where the pixel is installed) and GoatCounter event "youtube". */
  document.addEventListener("click", function (event) {
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    if (!isChannel(url)) return;
    try { if (typeof window.fbq === "function") window.fbq("trackCustom", "YouTubeTap"); } catch (err) {}
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "youtube", title: "youtube", event: true });
      }
    } catch (err) {}
  }, true);

  /* Spotify, Apple Music, and Amazon Music taps. Capture phase; never preventDefault,
     so the store or app still opens. Names look like spotify-stormless-sea.
     Referrer is the current page path, matching score-download referrers. */
  function storePrefix(host) {
    if (host === "open.spotify.com") return "spotify";
    if (host === "music.apple.com") return "apple";
    if (host === "music.amazon.com") return "amazon";
    return "";
  }

  function kebabCase(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/['\u2019]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function genericStoreSlug(slug) {
    return !slug || /^(listen-on-)?(spotify|apple|amazon|apple-music|amazon-music)$/.test(slug);
  }

  function stripListenLabel(text) {
    return String(text || "").replace(/^\s*listen on\s+/i, "").replace(/\s+/g, " ").trim();
  }

  function trackListName(a) {
    if (!a.closest) return "";
    var list = a.closest(".tracks");
    var li = a.closest("li");
    if (!list || !li || !list.contains(li)) return "";
    var clone = li.cloneNode(true);
    var extras = clone.querySelectorAll(".stores");
    for (var i = 0; i < extras.length; i++) {
      if (extras[i].parentNode) extras[i].parentNode.removeChild(extras[i]);
    }
    return (clone.textContent || "").replace(/\s+/g, " ").replace(/\s*\d+:\d+\s*$/, "").trim();
  }

  function storeSlug(a, url) {
    var fromTrack = kebabCase(trackListName(a));
    if (fromTrack) return fromTrack;

    var fromAria = kebabCase(stripListenLabel(a.getAttribute("aria-label") || ""));
    if (fromAria && !genericStoreSlug(fromAria)) return fromAria;

    var path = (url.pathname || "").toLowerCase();
    if (/\/artists?\//.test(path)) return "artist";

    var fromText = kebabCase(stripListenLabel(a.textContent || ""));
    if (fromText && !genericStoreSlug(fromText)) return fromText;

    var img = a.querySelector ? a.querySelector("img[alt]") : null;
    var fromAlt = kebabCase(stripListenLabel(img ? img.getAttribute("alt") : ""));
    if (fromAlt && !genericStoreSlug(fromAlt)) return fromAlt;

    var appleName = path.match(/\/album\/([^\/]+)\//);
    if (appleName && appleName[1] && !/^\d+$/.test(appleName[1])) {
      var appleSlug = kebabCase(decodeURIComponent(appleName[1]));
      if (appleSlug) return appleSlug;
    }

    var heading = document.querySelector("h1");
    var fromHeading = kebabCase(heading ? heading.textContent : "");
    if (fromHeading) return fromHeading;

    return "album";
  }

  function countStoreTap(event) {
    if (event.type === "auxclick") {
      if (event.button !== 1) return;
    } else if (event.button !== 0) {
      return;
    }
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    var host = url.hostname.toLowerCase().replace(/^www\./, "");
    var prefix = storePrefix(host);
    if (!prefix) return;
    var slug = storeSlug(a, url);
    if (!slug) return;
    var name = prefix + "-" + slug;
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: name,
          title: name,
          referrer: window.location.pathname,
          event: true
        });
      }
    } catch (err) {}
  }

  document.addEventListener("click", countStoreTap, true);
  document.addEventListener("auxclick", countStoreTap, true);
})();

/* Site menu. Same destinations on every page: About, Scores, Subscribe, then the eight albums.
   On this album site those three open the canonical Lackadaisical Perfection pages in a new tab.
   The only page-specific mark is "You're here" on this album. */
(function () {
  var pages = [
    { href: "https://lackadaisicalperfection.com/about/", label: "About", blank: true },
    { href: "https://lackadaisicalperfection.com/scores/", label: "Scores", blank: true },
    { href: "https://lackadaisicalperfection.com/subscribe/", label: "Subscribe", blank: true }
  ];

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  var button = document.createElement("button");
  button.type = "button";
  button.className = "nav-toggle";
  button.setAttribute("aria-label", "Open menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "site-menu");

  var img = document.createElement("img");
  img.src = "/assets/david-with-lp.jpg";
  img.srcset = "/assets/david-with-lp.jpg 1x, /assets/david-with-lp@2x.jpg 2x";
  img.width = 160;
  img.height = 160;
  img.alt = "";
  img.decoding = "async";
  button.appendChild(img);

  var list = document.createElement("ul");
  list.setAttribute("role", "list");
  pages.forEach(function (page) {
    var item = document.createElement("li");
    var link = document.createElement("a");
    link.href = page.href;
    link.textContent = page.label;
    if (page.blank) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    item.appendChild(link);
    list.appendChild(item);
  });

  var menu = document.createElement("nav");
  menu.id = "site-menu";
  menu.className = "site-menu";
  menu.setAttribute("aria-label", "Pages");
  menu.hidden = true;
  menu.appendChild(list);

  var albums = [
    { title: "Lackadaisical Perfection", year: 2027, host: "lackadaisicalperfection.com", slug: "lackadaisical-perfection" },
    { title: "Piano Reveries and Phantasies", year: 2015, host: "pianoreveries.com", slug: "piano-reveries" },
    { title: "Smitten with the Muses", year: 2014, host: "smittenwiththemuses.com", slug: "smitten-with-the-muses" },
    { title: "Where In The World Is Diane", year: 2012, host: "whereintheworldisdiane.com", slug: "where-in-the-world-is-diane" },
    { title: "Clean Calm Piano", year: 2010, host: "cleancalmpiano.com", slug: "clean-calm-piano" },
    { title: "Tantalizing Proof", year: 2009, host: "tantalizingproof.com", slug: "tantalizing-proof" },
    { title: "Piano In Colors", year: 2007, host: "pianoincolors.com", slug: "piano-in-colors" },
    { title: "Melodic Subtlety", year: 2006, host: "melodicsubtlety.com", slug: "melodic-subtlety" }
  ];
  albums.sort(function (a, b) { return b.year - a.year; });

  function currentHost() {
    var host = (location.hostname || "").replace(/^www\./, "").toLowerCase();
    if (!host || host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0") {
      return "cleancalmpiano.com";
    }
    return host;
  }

  var hereHost = currentHost();

  function coverImg(album) {
    var image = document.createElement("img");
    var one = "/assets/albums/" + album.slug + ".jpg";
    var two = "/assets/albums/" + album.slug + "@2x.jpg";
    image.src = one;
    image.srcset = one + " 1x, " + two + " 2x";
    image.width = 48;
    image.height = 48;
    image.alt = album.title.split(" \u2013 ")[0].split(" – ")[0] + " album cover";
    image.decoding = "async";
    return image;
  }

  var albumsHeading = document.createElement("h2");
  albumsHeading.id = "menu-albums-label";
  albumsHeading.textContent = "Albums";

  var albumsList = document.createElement("ul");
  albumsList.setAttribute("role", "list");

  function isHomePage() {
    var path = (location.pathname || "/").replace(/index\.html$/i, "");
    return path === "/" || path === "";
  }

  albums.forEach(function (album) {
    var item = document.createElement("li");
    var onThisAlbum = album.host === hereHost;
    /* "You're here" only on this album's homepage. On a song page the same album is a link back to "/". */
    var here = onThisAlbum && isHomePage();
    var row = document.createElement(here ? "div" : "a");
    if (here) {
      row.className = "is-here";
      row.setAttribute("aria-current", "page");
    } else if (onThisAlbum) {
      row.href = "/";
    } else {
      row.href = "https://" + album.host + "/";
      row.target = "_blank";
      row.rel = "noopener";
    }
    row.appendChild(coverImg(album));
    var copy = document.createElement("span");
    copy.className = "album-copy";
    var title = document.createElement("span");
    title.className = "album-title";
    title.textContent = album.title;
    copy.appendChild(title);
    if (here) {
      var note = document.createElement("span");
      note.className = "album-here";
      note.textContent = "You're here";
      copy.appendChild(note);
    }
    row.appendChild(copy);
    item.appendChild(row);
    albumsList.appendChild(item);
  });

  var albumsSection = document.createElement("section");
  albumsSection.className = "menu-albums";
  albumsSection.setAttribute("aria-labelledby", "menu-albums-label");
  albumsSection.appendChild(albumsHeading);
  albumsSection.appendChild(albumsList);
  menu.appendChild(albumsSection);

  document.body.appendChild(button);
  document.body.appendChild(menu);

  var generation = 0;
  var open = false;

  function setOpenState(next) {
    open = next;
    button.setAttribute("aria-expanded", next ? "true" : "false");
    button.setAttribute("aria-label", next ? "Close menu" : "Open menu");
  }

  function finishClose(gen) {
    if (gen !== generation || open) return;
    menu.hidden = true;
    if ("inert" in menu) menu.inert = true;
  }

  function openMenu() {
    generation += 1;
    menu.hidden = false;
    if ("inert" in menu) menu.inert = false;
    if (reducedMotion()) {
      menu.classList.add("is-open");
    } else {
      menu.classList.remove("is-open");
      void menu.offsetWidth;
      menu.classList.add("is-open");
    }
    setOpenState(true);
  }

  function closeMenu(restoreFocus) {
    var gen = generation += 1;
    setOpenState(false);
    menu.classList.remove("is-open");
    if ("inert" in menu) menu.inert = true;
    if (reducedMotion()) {
      finishClose(gen);
    } else {
      var timer = setTimeout(function () { finishClose(gen); }, 400);
      menu.addEventListener("transitionend", function onEnd(event) {
        if (event.target !== menu || event.propertyName !== "opacity") return;
        menu.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
        finishClose(gen);
      });
    }
    if (restoreFocus) button.focus();
  }

  button.addEventListener("click", function (event) {
    event.stopPropagation();
    if (open) closeMenu(false);
    else openMenu();
  });

  document.addEventListener("click", function (event) {
    if (!open) return;
    if (menu.contains(event.target)) return;
    closeMenu(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    closeMenu(true);
  });
})();
