/**
 * Easter egg: the `~/go-bananas $` prompt in the home hero is a real (tiny)
 * terminal. Click it and type `help`.
 *
 * The banana bomb lives in its own module and is only fetched when someone
 * actually types `go-bananas`.
 */
import { SITE, WALLPAPER_CHOICES, type Theme, type WallpaperPref } from "@/config";
import {
  currentTheme,
  currentWallpaper,
  currentPref,
  daveosWallpaper,
  setTheme,
  setWallpaper,
} from "@/scripts/desktop";


type Post = { title: string; href: string };
type Line = string | Node;
type Print = (cls: string, ...parts: Line[]) => void;

const link = (href: string, text: string) => {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = text;
  return a;
};

const HELP: [string, string][] = [
  ["go-bananas", "arm the banana. you have been warned"],
  ["ls", "latest posts"],
  ["whoami", "existential questions"],
  ["theme", "dark | light"],
  ["wallpaper", `${WALLPAPER_CHOICES.length} flavours, try: ember`],
  ["daveos", "jump to the desktop next door"],
  ["clear", "tidy up"],
  ["exit", "pretend this never happened"],
];

const COMMANDS = [
  ...HELP.map(([c]) => c),
  "help",
  "sudo",
  "rm",
  "cd",
  "bananas",
];

let bombing = false;
let docListeners: AbortController | undefined;

const init = () => {
  const term = document.querySelector<HTMLElement>("[data-term]");
  if (!term || term.dataset.ready) return;
  term.dataset.ready = "true";

  const form = term.querySelector<HTMLFormElement>("[data-term-form]")!;
  const input = term.querySelector<HTMLInputElement>("[data-term-input]")!;
  const log = term.querySelector<HTMLElement>("[data-term-log]")!;
  const posts: Post[] = JSON.parse(term.dataset.posts ?? "[]");
  const history: string[] = [];
  let cursor = 0;

  // Mono font, so 1ch is exactly one character: the block caret follows the text.
  const resize = () => {
    input.style.width = `${input.value.length}ch`;
  };

  const print: Print = (cls, ...parts) => {
    const p = document.createElement("p");
    if (cls) p.className = cls;
    parts.forEach((part) => p.append(part));
    log.append(p);
    log.hidden = false;
    log.scrollTop = log.scrollHeight;
  };

  const close = () => {
    log.replaceChildren();
    log.hidden = true;
    input.value = "";
    resize();
    input.blur();
  };

  const run = async (raw: string) => {
    const [cmd = "", ...args] = raw.trim().split(/\s+/);
    const arg = args.join(" ");

    switch (cmd.toLowerCase()) {
      case "":
        return;
      case "help":
        print("", "the monkey understands:");
        HELP.forEach(([c, d]) => {
          const key = document.createElement("span");
          key.className = "term-key";
          key.textContent = c;
          print("", key, d);
        });
        return;
      case "go-bananas":
      case "bananas": {
        if (bombing)
          return print(
            "term-err",
            "easy, the last banana is still in the air.",
          );
        const banana =
          document.querySelector<HTMLImageElement>(".hero__banana");
        if (!banana)
          return print("term-err", "no banana found. somebody ate it.");
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          return print(
            "",
            "your system asked for less motion, so the banana stays put.\nimagine a very big explosion. bigger. there you go.",
          );
        }
        bombing = true;
        print("", "pulling the stem... throw it, throw it!");
        try {
          const { launchBananaBomb } = await import("@/scripts/bananaBomb");
          const count = await launchBananaBomb(banana);
          print(
            "term-ok",
            `boom. ${count} bananas detonated, 0 monkeys harmed.`,
          );
        } finally {
          bombing = false;
        }
        return;
      }
      case "ls":
        if (!posts.length)
          return print("", "empty. the monkeys are still typing.");
        posts.forEach((p) => print("", "- ", link(p.href, p.title)));
        return;
      case "whoami":
        print(
          "",
          "visitor@monkeyproof: curious, probably a developer, definitely procrastinating.",
        );
        print(
          "",
          "the one who writes here: ",
          link("/about/", "Davide"),
          ", system architect, banana enthusiast.",
        );
        return;
      case "theme": {
        const next = (arg ||
          (currentTheme() === "dark" ? "light" : "dark")) as Theme;
        if (next !== "dark" && next !== "light")
          return print("term-err", "theme: dark or light. no beige.");
        setTheme(next);
        return print("term-ok", `theme -> ${next}`);
      }
      case "wallpaper": {
        if (!arg) {
          const now =
            currentPref() === "seasonal" ? `seasonal (${currentWallpaper()})` : currentWallpaper();
          return print("", `now: ${now}. options: ${WALLPAPER_CHOICES.join(", ")}`);
        }
        if (!WALLPAPER_CHOICES.includes(arg as WallpaperPref))
          return print(
            "term-err",
            `wallpaper: no "${arg}" in the drawer. try ${WALLPAPER_CHOICES.join(", ")}`,
          );
        setWallpaper(arg as WallpaperPref);
        return print("term-ok", `wallpaper -> ${arg}`);
      }
      case "daveos": {
        print("", "booting DaveOS...");
        const url = new URL(SITE.daveos.url);
        url.searchParams.set("theme", currentTheme());
        url.searchParams.set("wallpaper", daveosWallpaper());
        window.setTimeout(() => window.location.assign(url), 450);
        return;
      }
      case "sudo":
        return print(
          "term-err",
          "nice try. this incident will be reported to the head monkey.",
        );
      case "rm":
        return print(
          "term-err",
          "permission denied. this blog is MonkeyProof, not you-proof.",
        );
      case "cd":
        return print("", "there are no directories here. only bananas.");
      case "clear":
        log.replaceChildren();
        log.hidden = true;
        return;
      case "exit":
        close();
        return;
      default:
        print(
          "term-err",
          `command not found: ${cmd.slice(0, 40)}. try help, or just go-bananas.`,
        );
    }
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const raw = input.value;
    input.value = "";
    resize();
    if (raw.trim()) {
      history.push(raw);
      cursor = history.length;
      print("term-cmd", `$ ${raw}`);
    }
    void run(raw);
  });

  input.addEventListener("input", resize);

  // Clicking anywhere else folds the log away (the terminal keeps its history).
  docListeners?.abort();
  docListeners = new AbortController();
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!log.hidden && !term.contains(event.target as Node)) {
        log.replaceChildren();
        log.hidden = true;
      }
    },
    { signal: docListeners.signal },
  );

  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowUp" && history.length) {
      event.preventDefault();
      cursor = Math.max(0, cursor - 1);
      input.value = history[cursor];
      resize();
    } else if (event.key === "ArrowDown" && history.length) {
      event.preventDefault();
      cursor = Math.min(history.length, cursor + 1);
      input.value = history[cursor] ?? "";
      resize();
    } else if (
      event.key === "Tab" &&
      input.value &&
      !input.value.includes(" ")
    ) {
      const match = COMMANDS.filter((c) =>
        c.startsWith(input.value.toLowerCase()),
      );
      if (match.length === 1) {
        event.preventDefault();
        input.value = `${match[0]} `;
        resize();
      }
    }
  });
};

document.addEventListener("astro:page-load", init);
