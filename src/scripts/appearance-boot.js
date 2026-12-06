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
   * storedPeriod: stored mp.period (or null); forcedSeason: dev override.
   * A new period (or no preference at all) resets the choice to "seasonal".
   */
  function resolve(pref, period, storedPeriod, date, forcedSeason) {
    var nextPref = storedPeriod !== period || !pref ? "seasonal" : pref;
    var wallpaper =
      nextPref === "seasonal"
        ? forcedSeason || seasonFor(date)
        : cfg.wallpapers.indexOf(nextPref) !== -1
          ? nextPref
          : cfg.wallpaper;
    return {
      pref: nextPref,
      wallpaper: wallpaper,
      season: isSeason(wallpaper) ? wallpaper : null,
      birthday: isBirthday(date),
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

  function today() {
    var forced = devParam("date");
    var m = forced && /^(\d{4})-(\d{2})-(\d{2})$/.exec(forced);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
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
    var r = resolve(read("mp.wallpaper"), period, read("mp.period"), now, forcedSeason());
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
    el.dataset.focus = read("mp.focus") === "true" ? "true" : "false";
    syncFavicons(doc, r.birthday ? "birthday" : r.season);
  }

  globalThis.mpAppearance = {
    mmdd: mmdd,
    seasonFor: seasonFor,
    periodKey: periodKey,
    isBirthday: isBirthday,
    resolve: resolve,
    today: today,
    apply: apply,
  };

  if (typeof document === "undefined") return;

  // Values handed over by DaveOS (?theme=&wallpaper=) win and are remembered.
  var params = new URLSearchParams(location.search);
  var handed = false;
  var theme = params.get("theme");
  if (theme === "dark" || theme === "light") {
    write("mp.theme", theme);
    handed = true;
  }
  var wallpaper = params.get("wallpaper");
  if (wallpaper && cfg.wallpapers.indexOf(wallpaper) !== -1) {
    write("mp.wallpaper", wallpaper);
    handed = true;
  }
  if (handed) {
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
