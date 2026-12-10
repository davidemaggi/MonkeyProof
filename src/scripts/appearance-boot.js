/*
 * Appearance boot. Inlined in <head> by Layout.astro (?raw), so it runs before
 * first paint and must stay a classic script: no imports, no exports.
 * Config comes from globalThis.__mpBoot (see Layout.astro); calendar data
 * comes from src/seasons.ts. Unit tests load this file with node:vm.
 */
(function () {
  var cfg = globalThis.__mpBoot;

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function mmdd(date) {
    return pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function inRange(md, range) {
    return range.from <= range.to
      ? md >= range.from && md <= range.to
      : md >= range.from || md <= range.to;
  }

  function rangeFor(date) {
    var md = mmdd(date);
    for (var i = 0; i < cfg.seasons.length; i++) {
      if (inRange(md, cfg.seasons[i])) return cfg.seasons[i];
    }
    return cfg.seasons[0];
  }

  function seasonFor(date) {
    return rangeFor(date).id;
  }

  // The year a period started: 03/01/2027 still belongs to "xmas-2026".
  function periodKey(date) {
    var range = rangeFor(date);
    var year = date.getFullYear();
    if (range.from > range.to && mmdd(date) <= range.to) year -= 1;
    return range.id + "-" + year;
  }

  function isBirthday(date) {
    return mmdd(date) === cfg.birthday;
  }

  function isSeason(id) {
    return cfg.seasonIds.indexOf(id) !== -1;
  }

  /*
   * pref: stored mp.wallpaper (or null); period: current period key;
   * storedPeriod: stored mp.period (or null); date: today;
   * forcedSeason: dev override; viewDate: the date picked from the menu bar
   * clock (easter egg), honored only while following the seasons.
   * A new period, no preference or an unknown one means "seasonal".
   */
  function resolve(pref, period, storedPeriod, date, forcedSeason, viewDate) {
    var known = pref === "seasonal" || cfg.wallpapers.indexOf(pref) !== -1;
    var nextPref = storedPeriod !== period || !known ? "seasonal" : pref;
    var seasonal = nextPref === "seasonal";
    var shown = seasonal && viewDate ? viewDate : date;
    var wallpaper = seasonal ? forcedSeason || seasonFor(shown) : nextPref;
    return {
      pref: nextPref,
      wallpaper: wallpaper,
      season: isSeason(wallpaper) ? wallpaper : null,
      birthday: isBirthday(shown),
    };
  }

  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      /* storage unavailable */
    }
  }

  // Dev builds only: ?date=YYYY-MM-DD and ?season=<id> preview any theme.
  function devParam(name) {
    if (!cfg.dev || typeof location === "undefined") return null;
    return new URLSearchParams(location.search).get(name);
  }

  function parseDate(value) {
    var m = value && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }

  function today() {
    return parseDate(devParam("date")) || new Date();
  }

  // Easter egg: a date picked from the menu bar clock, kept for this tab only.
  function viewDate() {
    try {
      return parseDate(sessionStorage.getItem("mp.date"));
    } catch (e) {
      return null;
    }
  }

  function forcedSeason() {
    var s = devParam("season");
    return s && isSeason(s) ? s : null;
  }

  function syncFavicons(doc, variant) {
    var links = doc.querySelectorAll('link[rel="icon"]');
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      if (!link.dataset.defaultHref) link.dataset.defaultHref = link.getAttribute("href");
      if (!link.dataset.defaultType) link.dataset.defaultType = link.getAttribute("type") || "";
      if (variant) {
        link.setAttribute("href", "/favicons/" + variant + ".png");
        link.setAttribute("type", "image/png");
      } else {
        link.setAttribute("href", link.dataset.defaultHref);
        if (link.dataset.defaultType) link.setAttribute("type", link.dataset.defaultType);
        else link.removeAttribute("type");
      }
    }
  }

  function apply(doc) {
    var el = doc.documentElement;
    var now = today();
    var period = periodKey(now);
    var view = viewDate();
    var r = resolve(read("mp.wallpaper"), period, read("mp.period"), now, forcedSeason(), view);
    write("mp.period", period);
    write("mp.wallpaper", r.pref);

    var t = read("mp.theme") || read("theme");
    el.dataset.theme = t === "light" || t === "dark" ? t : cfg.theme;
    el.dataset.wallpaper = r.wallpaper;
    el.dataset.wallpaperPref = r.pref === "seasonal" ? "seasonal" : r.wallpaper;
    if (r.season) el.dataset.season = r.season;
    else delete el.dataset.season;
    if (r.birthday) el.dataset.birthday = "true";
    else delete el.dataset.birthday;
    if (view && r.pref === "seasonal") {
      el.dataset.viewDate = view.getFullYear() + "-" + mmdd(view);
    } else delete el.dataset.viewDate;
    el.dataset.focus = read("mp.focus") === "true" ? "true" : "false";
    syncFavicons(doc, r.birthday ? "birthday" : r.season);
  }

  /*
   * Values handed over by DaveOS (?theme=&wallpaper=) win and are remembered.
   * The wallpaper is a preference ("seasonal" or a shared preset); presets
   * that exist only in DaveOS are ignored. Writing mp.period keeps the
   * period reset from wiping a handover on a first visit.
   * Returns true when something was taken (the caller strips the params).
   */
  function takeHandoff(search) {
    var params = new URLSearchParams(search);
    var handed = false;
    var theme = params.get("theme");
    if (theme === "dark" || theme === "light") {
      write("mp.theme", theme);
      handed = true;
    }
    var wallpaper = params.get("wallpaper");
    if (wallpaper === "seasonal" || cfg.wallpapers.indexOf(wallpaper) !== -1) {
      write("mp.wallpaper", wallpaper);
      write("mp.period", periodKey(today()));
      handed = true;
    }
    return handed;
  }

  globalThis.mpAppearance = {
    mmdd: mmdd,
    seasonFor: seasonFor,
    periodKey: periodKey,
    isBirthday: isBirthday,
    resolve: resolve,
    today: today,
    viewDate: viewDate,
    takeHandoff: takeHandoff,
    apply: apply,
  };

  if (typeof document === "undefined") return;

  if (takeHandoff(location.search)) {
    var params = new URLSearchParams(location.search);
    params.delete("theme");
    params.delete("wallpaper");
    var query = params.toString();
    history.replaceState(
      history.state,
      "",
      location.pathname + (query ? "?" + query : "") + location.hash
    );
  }

  apply(document);
  // Apply to the incoming page before it is swapped in, so there is no flash.
  document.addEventListener("astro:before-swap", function (event) {
    apply(event.newDocument);
  });
})();
