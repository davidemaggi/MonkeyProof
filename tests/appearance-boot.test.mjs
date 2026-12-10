import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { SEASON_IDS, SEASON_RANGES, BIRTHDAY } from "../src/seasons.ts";

const code = readFileSync(new URL("../src/scripts/appearance-boot.js", import.meta.url), "utf8");

function load(storage) {
  const context = vm.createContext({
    URLSearchParams,
    localStorage: storage,
    __mpBoot: {
      theme: "dark",
      wallpaper: "aurora",
      wallpapers: ["aurora", "cobalt"],
      seasonIds: [...SEASON_IDS],
      seasons: SEASON_RANGES,
      birthday: BIRTHDAY,
      dev: false,
    },
  });
  vm.runInContext(code, context);
  return context.mpAppearance;
}

const d = (y, m, day) => new Date(y, m - 1, day);

test("seasonFor covers every boundary", () => {
  const { seasonFor } = load();
  const cases = [
    [d(2027, 3, 19), "winter"],
    [d(2027, 3, 20), "spring"],
    [d(2027, 6, 20), "spring"],
    [d(2027, 6, 21), "summer"],
    [d(2027, 9, 22), "summer"],
    [d(2027, 9, 23), "autumn"],
    [d(2027, 12, 20), "autumn"],
    [d(2027, 12, 21), "xmas"],
    [d(2027, 12, 31), "xmas"],
    [d(2028, 1, 1), "xmas"],
    [d(2028, 1, 6), "xmas"],
    [d(2028, 1, 7), "winter"],
    [d(2027, 4, 28), "spring"],
  ];
  for (const [date, expected] of cases) {
    assert.equal(seasonFor(date), expected, date.toDateString());
  }
});

test("periodKey keeps the Christmas period in the year it started", () => {
  const { periodKey } = load();
  assert.equal(periodKey(d(2026, 12, 31)), "xmas-2026");
  assert.equal(periodKey(d(2027, 1, 3)), "xmas-2026");
  assert.equal(periodKey(d(2027, 1, 7)), "winter-2027");
  assert.equal(periodKey(d(2027, 7, 1)), "summer-2027");
});

test("isBirthday is true only on 28/04", () => {
  const { isBirthday } = load();
  assert.equal(isBirthday(d(2027, 4, 28)), true);
  assert.equal(isBirthday(d(2027, 4, 27)), false);
  assert.equal(isBirthday(d(2027, 4, 29)), false);
});

test("resolve: first visit in a new period switches to seasonal", () => {
  const { resolve } = load();
  const r = resolve("cobalt", "summer-2027", "spring-2027", d(2027, 6, 21), null);
  assert.equal(r.pref, "seasonal");
  assert.equal(r.wallpaper, "summer");
  assert.equal(r.season, "summer");
});

test("resolve: a manual pick sticks inside the same period", () => {
  const { resolve } = load();
  const r = resolve("cobalt", "summer-2027", "summer-2027", d(2027, 7, 1), null);
  assert.equal(r.pref, "cobalt");
  assert.equal(r.wallpaper, "cobalt");
  assert.equal(r.season, null);
});

test("resolve: a season stored as a manual pick (old versions) becomes seasonal", () => {
  const { resolve } = load();
  const r = resolve("winter", "summer-2027", "summer-2027", d(2027, 7, 1), null);
  assert.equal(r.pref, "seasonal");
  assert.equal(r.wallpaper, "summer");
  assert.equal(r.season, "summer");
});

test("resolve: unknown preference falls back to seasonal", () => {
  const { resolve } = load();
  const r = resolve("nope", "summer-2027", "summer-2027", d(2027, 7, 1), null);
  assert.equal(r.pref, "seasonal");
  assert.equal(r.wallpaper, "summer");
});

test("resolve: a new visitor gets seasonal", () => {
  const { resolve } = load();
  const r = resolve(null, "xmas-2026", null, d(2026, 12, 24), null);
  assert.equal(r.pref, "seasonal");
  assert.equal(r.wallpaper, "xmas");
});

test("resolve: the clock date drives the seasonal theme", () => {
  const { resolve } = load();
  const r = resolve("seasonal", "summer-2027", "summer-2027", d(2027, 7, 1), null, d(2027, 4, 28));
  assert.equal(r.pref, "seasonal");
  assert.equal(r.wallpaper, "spring");
  assert.equal(r.birthday, true);
});

test("resolve: the clock date is ignored for a manual pick", () => {
  const { resolve } = load();
  const r = resolve("cobalt", "summer-2027", "summer-2027", d(2027, 7, 1), null, d(2027, 12, 25));
  assert.equal(r.wallpaper, "cobalt");
  assert.equal(r.birthday, false);
});

test("resolve: forced season (dev) wins over the date", () => {
  const { resolve } = load();
  const r = resolve("seasonal", "summer-2027", "summer-2027", d(2027, 7, 1), "xmas");
  assert.equal(r.wallpaper, "xmas");
});

test("resolve: birthday flag on 28/04", () => {
  const { resolve } = load();
  assert.equal(resolve("seasonal", "spring-2027", "spring-2027", d(2027, 4, 28), null).birthday, true);
  assert.equal(resolve("seasonal", "spring-2027", "spring-2027", d(2027, 4, 29), null).birthday, false);
});

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
  };
}

test("takeHandoff: a first visit from DaveOS keeps the handed wallpaper", () => {
  const storage = memoryStorage();
  const app = load(storage);
  assert.equal(app.takeHandoff("?theme=light&wallpaper=cobalt"), true);
  assert.equal(storage.data["mp.theme"], "light");
  const now = app.today();
  const r = app.resolve(
    storage.data["mp.wallpaper"],
    app.periodKey(now),
    storage.data["mp.period"],
    now,
    null
  );
  assert.equal(r.pref, "cobalt");
  assert.equal(r.wallpaper, "cobalt");
});

test("takeHandoff: accepts the seasonal preference", () => {
  const storage = memoryStorage({ "mp.wallpaper": "cobalt" });
  const app = load(storage);
  assert.equal(app.takeHandoff("?wallpaper=seasonal"), true);
  assert.equal(storage.data["mp.wallpaper"], "seasonal");
});

test("takeHandoff: ignores DaveOS-only presets and bad themes", () => {
  const storage = memoryStorage({ "mp.wallpaper": "aurora" });
  const app = load(storage);
  assert.equal(app.takeHandoff("?wallpaper=matrix&theme=sepia"), false);
  assert.equal(storage.data["mp.wallpaper"], "aurora");
  assert.equal(storage.data["mp.theme"], undefined);
});
