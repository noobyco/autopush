import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Plus, RotateCcw } from "lucide-react";
import { useState, useEffect, type ReactNode, type CSSProperties } from "react";
import {
  ArrowLeft,
  Bookmark,
  Check,
  FlaskConical,
  Info,
  ChevronRight,
  Palette,
  Plug,
  Search,
  Settings2,
  UsersRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipButton } from "@/components/ui/tooltip-button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import palettes from "./themes.json";
import "./preferences.css";

type Mode = "light" | "dark";
type Colors = typeof palettes.Default.light;
// Paired surface and accent colors keep text readable in both modes.
function luxury(
  dark: string,
  raised: string,
  gold: string,
  light: string,
  ink: string,
) {
  function variant(
    mode: Mode,
    canvas: string,
    surface: string,
    accent: string,
  ): Colors {
    const light = mode === "light",
      text = light ? dark : "#fbf6ec";
    const mix = (color: string, pct: number) =>
      `color-mix(in srgb, ${color} ${pct}%, ${canvas})`;
    const muted = mix(text, light ? 68 : 70),
      border = mix(text, 17),
      selected = mix(accent, light ? 13 : 19);
    return {
      ...palettes.Default[mode],
      canvas,
      chrome: surface,
      surface,
      surfaceOverlay: surface,
      surfaceRaised: surface,
      text,
      textMuted: muted,
      border,
      input: mix(text, 29),
      focus: accent,
      accent,
      accentForeground: light ? "#ffffff" : dark,
      secondary: selected,
      secondaryForeground: text,
      muted: mix(text, 8),
      mutedForeground: muted,
      sidebar: surface,
      sidebarForeground: text,
      sidebarMutedForeground: muted,
      sidebarRowSelected: selected,
      sidebarBorder: border,
      messageSurface: selected,
      messageForeground: text,
    };
  }
  return {
    dark: variant("dark", dark, raised, gold),
    light: variant("light", light, "#fffdf9", ink),
  };
}
const themes: Record<string, Partial<Record<Mode, Colors>>> = {
  ...palettes,
  "Onyx & Gold": luxury("#100f0e", "#1d1a16", "#e6c184", "#faf5ea", "#815716"),
  "Emerald Club": luxury("#071914", "#102a22", "#9de2be", "#eef7f0", "#136249"),
  "Royal Sapphire": luxury(
    "#080f22",
    "#111e38",
    "#9bbfff",
    "#eff3fc",
    "#254d97",
  ),
  Bordeaux: luxury("#1c0c14", "#311521", "#f1b1ac", "#fbefef", "#902e48"),
  "Imperial Amethyst": luxury(
    "#150e22",
    "#271b38",
    "#d8b6fa",
    "#f6f1fb",
    "#663c8c",
  ),
  "Copper Silk": luxury("#1a110d", "#302018", "#f1ae80", "#fcf2e9", "#91411e"),
};
const media = window.matchMedia("(prefers-color-scheme: dark)");
const appFonts: Record<string, { label: string; desc: string; stack: string }> = {
  "JetBrains Mono": {
    label: "JetBrains Mono",
    desc: "T3 Code default",
    stack: "'JetBrains Mono Variable', 'JetBrainsMono Nerd Font', ui-monospace, monospace",
  },
  Geist: {
    label: "Geist",
    desc: "Clean minimal sans",
    stack: "'Geist Variable', system-ui, sans-serif",
  },
  Inter: {
    label: "Inter",
    desc: "Balanced UI sans",
    stack: "'Inter Variable', system-ui, sans-serif",
  },
  "Plus Jakarta Sans": {
    label: "Plus Jakarta Sans",
    desc: "Modern geometric sans",
    stack: "'Plus Jakarta Sans Variable', system-ui, sans-serif",
  },
  "Space Grotesk": {
    label: "Space Grotesk",
    desc: "Sharp tech editorial sans",
    stack: "'Space Grotesk Variable', system-ui, sans-serif",
  },
};
const themeFonts: Record<string, string> = {
  Default: "JetBrains Mono",
  Omarchy: "JetBrains Mono",
  "C Matrix": "JetBrains Mono",
  "T3 Chat": "Geist",
  Grove: "Plus Jakarta Sans",
  Ocean: "Inter",
  Ember: "Space Grotesk",
  Iris: "Plus Jakarta Sans",
  "Onyx & Gold": "Space Grotesk",
  "Emerald Club": "Inter",
  "Royal Sapphire": "Geist",
  Bordeaux: "Plus Jakarta Sans",
  "Imperial Amethyst": "Space Grotesk",
  "Copper Silk": "Inter",
};
const initial = {
  mode: "dark",
  light: "Default",
  dark: "Default",
  width: "Comfortable",
  font: "JetBrains Mono",
  motion: false,
  contrast: 0,
  glass: 100,
  fullscreenBlur: 65,
};
function read() {
  try {
    const parsed = {
      ...initial,
      ...JSON.parse(localStorage.getItem("appearance") || "{}"),
    } as typeof initial;
    if (!(parsed.dark in themes)) parsed.dark = "Default";
    if (!(parsed.light in themes)) parsed.light = "Default";
    return parsed;
  } catch {
    return initial;
  }
}
function resolve(p: typeof initial): Mode {
  return p.mode === "system"
    ? media.matches
      ? "dark"
      : "light"
    : p.mode === "light"
      ? "light"
      : "dark";
}
const roles: Record<string, keyof Colors> = {
  background: "canvas",
  chrome: "chrome",
  foreground: "text",
  card: "surface",
  "card-foreground": "text",
  popover: "surface",
  "popover-foreground": "text",
  primary: "accent",
  "primary-foreground": "accentForeground",
  secondary: "secondary",
  "secondary-foreground": "secondaryForeground",
  muted: "muted",
  "muted-foreground": "textMuted",
  accent: "sidebarRowSelected",
  "accent-foreground": "sidebarForeground",
  border: "border",
  input: "input",
  ring: "focus",
  lavender: "focus",
  sidebar: "sidebar",
  "sidebar-foreground": "sidebarForeground",
  "sidebar-border": "sidebarBorder",
  "sidebar-active": "sidebarRowSelected",
  "sidebar-muted": "sidebarMutedForeground",
  bubble: "messageSurface",
  "bubble-text": "messageForeground",
  destructive: "error",
};
type CustomTheme = {
  name: string;
  appearance: Mode;
  canvas: string;
  accent: string;
  font?: string;
};
const custom: CustomTheme[] = [];
function addTheme(t: CustomTheme) {
  if (
    !t ||
    typeof t.name !== "string" ||
    !t.name.trim() ||
    t.name.length > 40 ||
    t.name in themes ||
    !["dark", "light"].includes(t.appearance) ||
    ![t.canvas, t.accent].every(
      (c) => typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c),
    )
  )
    return false;
  const dark = t.appearance === "dark";
  const colors = dark
    ? luxury(
        t.canvas,
        `color-mix(in srgb,${t.canvas} 94%,white)`,
        t.accent,
        "#ffffff",
        "#000000",
      ).dark
    : luxury("#19191f", "#292933", "#ffffff", t.canvas, t.accent).light;
  const luminance = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => {
      const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
      return (
        sum + w * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
  const bg = luminance(t.canvas),
    fg = luminance(t.accent);
  if (
    (dark ? bg > 0.22 : bg < 0.48) ||
    (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) < 3
  )
    return false;
  colors.accentForeground = fg > 0.179 ? "#000000" : "#ffffff";
  const font =
    t.font && t.font in appFonts ? t.font : "JetBrains Mono";
  themes[t.name] = { [t.appearance]: colors };
  themeFonts[t.name] = font;
  custom.push({
    name: t.name,
    appearance: t.appearance,
    canvas: t.canvas,
    accent: t.accent,
    font,
  });
  return true;
}
try {
  for (const item of JSON.parse(localStorage.getItem("userThemes") || "[]"))
    addTheme(item);
} catch {
  localStorage.removeItem("userThemes");
}
function apply(p: typeof initial) {
  const el = document.documentElement,
    mode = resolve(p),
    name = p[mode],
    colors = themes[name]?.[mode] ?? palettes.Default[mode];
  el.classList.toggle("dark", mode === "dark");
  el.style.colorScheme = mode;
  el.style.setProperty("--fullscreen-blur", p.fullscreenBlur * 0.32 + "px");
  el.style.setProperty("--glass", p.glass + "%");
  el.dataset.theme = name;
  el.dataset.motion = p.motion ? "reduced" : "auto";
  el.toggleAttribute("data-glass", p.glass < 100);
  el.style.setProperty(
    "--chat-width",
    p.width === "Full" ? "100%" : p.width === "Wide" ? "1120px" : "880px",
  );
  const chosenFont = appFonts[p.font] ?? appFonts["JetBrains Mono"];
  el.style.setProperty("--app-font", chosenFont.stack);
  el.style.setProperty("--font-sans", chosenFont.stack);
  el.dataset.font = chosenFont.label;
  for (const [token, key] of Object.entries(roles)) {
    el.style.setProperty("--" + token, colors[key]);
  }
  if (p.contrast) {
    const style = getComputedStyle(el);
    for (const token of [
      "border",
      "input",
      "muted-foreground",
      "sidebar-border",
    ]) {
      const v = style.getPropertyValue("--" + token);
      el.style.setProperty(
        "--" + token,
        `color-mix(in srgb, ${v}, var(--foreground) ${p.contrast}%)`,
      );
    }
  }
}
apply(read());
media.addEventListener("change", () => apply(read()));

const sections = [
  [
    "General",
    Settings2,
    "preferences studio send shortcut notifications archive confirmations clock time updates suggestions",
    "Application",
  ],
  [
    "Appearance",
    Palette,
    "colors themes dark light system width motion interface font typography video fullscreen blur",
    "Application",
  ],
  ["Providers", Plug, "grok synthesia ltx api models", "Connections"],
  ["Accounts", UsersRound, "youtube sign in channel cloud", "Connections"],
  ["Saved prompts", Bookmark, "favorites bookmarks", "Workspace"],
  [
    "Lab",
    FlaskConical,
    "experimental experiments beta labs pets cat turtle crocodile hamster panda rabbit",
    "System",
  ],
  [
    "About AutoPush",
    Info,
    "version updates metadata release notes download",
    "System",
  ],
] as const;
export function isSettings(page: string) {
  return page === "Settings" || sections.some(([label]) => label === page);
}
export function Preferences({
  page,
  go,
  children,
  modal,
  hasUpdate,
}: {
  page: string;
  go: (page: string) => void;
  children: ReactNode;
  modal: string;
  hasUpdate: boolean;
}) {
  const [search, setSearch] = useState("");
  const current = page === "Settings" ? "General" : page;
  const matches = sections.filter(([name, , keywords]) =>
    (name + " " + keywords).toLowerCase().includes(search.toLowerCase().trim()),
  );
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        document.querySelector('[role="dialog"]') ||
        e.key !== "Escape" ||
        modal ||
        e.defaultPrevented
      )
        return;
      if (search) setSearch("");
      else go("Studio");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [modal, search, go]);
  return (
    <div className="preferences">
      <div className="pref-sidebar">
        <Button
          variant="ghost"
          className="pref-back"
          onClick={() => go("Studio")}
        >
          <ArrowLeft />
          Back to Studio
        </Button>
        <InputGroup>
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Search settings"
            placeholder="Search settings"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches.length) {
                go(matches[0][0]);
                setSearch("");
              }
            }}
          />
        </InputGroup>
        <div role="navigation" aria-label="Settings sections">
          {[...new Set(matches.map((item) => item[3]))].map((group) => (
            <section key={group} aria-label={group}>
              <h2>{group}</h2>
              {matches
                .filter((item) => item[3] === group)
                .map(([name, Icon]) => (
                  <Button
                    key={name}
                    variant="ghost"
                    aria-current={current === name ? "page" : undefined}
                    onClick={() => {
                      go(name);
                      setSearch("");
                    }}
                  >
                    <Icon />
                    {name}
                    {name === "About AutoPush" && hasUpdate && (
                      <>
                        <span className="status-dot ml-auto" data-connected="true" aria-hidden="true" />
                        <span className="sr-only">Update available</span>
                      </>
                    )}
                  </Button>
                ))}
            </section>
          ))}
          {!matches.length && <small>No settings found</small>}
        </div>
      </div>
      <div className="pref-page">
        <div className="pref-crumb">
          <span>Settings</span>
          <ChevronRight />
          <strong>{current}</strong>
          <TooltipButton
            variant="ghost"
            size="icon"
            tooltip="Close settings (Esc)"
            aria-label="Close settings"
            onClick={() => go("Studio")}
          >
            <X />
          </TooltipButton>
        </div>
        <div className="pref-scroll" key={current}>
          <div className="pref-inner" data-section={current}>
            <h1>{current}</h1>
            {current === "Appearance" ? <Appearance /> : children}
          </div>
        </div>
      </div>
    </div>
  );
}
function Preview({ c }: { c: Colors }) {
  return (
    <span
      className="theme-preview"
      aria-hidden="true"
      style={
        {
          "--canvas": c.canvas,
          "--side": c.sidebar,
          "--ink": c.text,
          "--reply": c.messageSurface,
          "--action": c.accent,
          "--line": c.border,
          "--surface": c.surface,
        } as CSSProperties
      }
    >
      <span className="mini-side">
        <i />
        <i />
        <i />
      </span>
      <span className="mini-chat">
        <i />
        <i />
        <i />
        <span>
          <b />
        </span>
      </span>
    </span>
  );
}
function Appearance() {
  const [prefs, set] = useState(read);
  const [, refresh] = useState(0);
  useEffect(() => {
    const changed = () => refresh((v) => v + 1);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  function change(patch: Partial<typeof initial>) {
    const next = { ...prefs, ...patch };
    apply(next);
    set(next);
    localStorage.setItem("appearance", JSON.stringify(next));
  }
  const mode = resolve(prefs);
  const [editor, setEditor] = useState<CustomTheme>();
  const [error, setError] = useState("");
  function saveTheme(t: CustomTheme) {
    if (!addTheme(t)) {
      setError(
        "Use a unique name, six-digit hex colors, and a contrasting accent on a suitable light or dark background.",
      );
      return;
    }
    localStorage.setItem("userThemes", JSON.stringify(custom));
    change({
      mode: t.appearance,
      [t.appearance]: t.name,
      font: t.font && t.font in appFonts ? t.font : "JetBrains Mono",
    });
    setError("");
    setEditor(undefined);
  }
  return (
    <>
      <h2>Colors &amp; themes</h2>
      <div
        className="appearance-modes"
        role="group"
        aria-label="Appearance mode"
      >
        {(["system", "light", "dark"] as const).map((id) => (
          <Button
            key={id}
            variant="ghost"
            aria-pressed={prefs.mode === id}
            onClick={() => change({ mode: id })}
          >
            <span className="mode-preview">
              {id !== "dark" && (
                <Preview
                  c={themes[prefs.light]?.light ?? palettes.Default.light}
                />
              )}
              {id !== "light" && (
                <Preview
                  c={themes[prefs.dark]?.dark ?? palettes.Default.dark}
                />
              )}
            </span>
            {id[0].toUpperCase() + id.slice(1)}
          </Button>
        ))}
      </div>
      <div className="theme-heading">
        <strong>{mode === "dark" ? "Dark" : "Light"} theme</strong>
        <div className="actions wrap">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setError("");
              setEditor({
                name: "",
                appearance: mode,
                canvas: mode === "dark" ? "#15121c" : "#fffaf3",
                accent: mode === "dark" ? "#e3b976" : "#82521a",
                font: prefs.font in appFonts ? prefs.font : "JetBrains Mono",
              });
            }}
          >
            <Palette />
            Create theme
          </Button>
          <input
            hidden
            id="theme-file"
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 500000) throw Error();
                const t = JSON.parse(await file.text());
                saveTheme({
                  name: t.name,
                  appearance: t.appearance,
                  accent: t.accent ?? t.colors?.accent,
                  canvas: t.canvas ?? t.colors?.canvas,
                  font: t.font ?? t.fonts?.sans,
                });
              } catch {
                setError("Choose a theme JSON file under 500 KB.");
              }
            }}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => document.getElementById("theme-file")?.click()}
          >
            <Plus />
            Add theme
          </Button>
        </div>
      </div>
      {!editor && error && <p role="alert">{error}</p>}
      <Dialog
        open={!!editor}
        onOpenChange={() => {
          setError("");
          setEditor(undefined);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create theme</DialogTitle>
            <DialogDescription>
              Choose colors for your {mode} theme. Saved on this device.
            </DialogDescription>
          </DialogHeader>
          {editor && (
            <form
              className="theme-form"
              onSubmit={(e) => {
                e.preventDefault();
                saveTheme({ ...editor, name: editor.name.trim() });
              }}
            >
              <label>
                Theme name
                <Input
                  required
                  maxLength={40}
                  value={editor.name}
                  onChange={(e) =>
                    setEditor({ ...editor, name: e.target.value })
                  }
                />
              </label>
              {(["canvas", "accent"] as const).map((k) => (
                <label key={k}>
                  {k === "canvas" ? "Background" : "Accent"}
                  <Input
                    type="color"
                    value={editor[k]}
                    onChange={(e) =>
                      setEditor({ ...editor, [k]: e.target.value })
                    }
                  />
                </label>
              ))}
              <label>
                Font
                <Select
                  label="Theme font"
                  value={editor.font || "JetBrains Mono"}
                  options={Object.keys(appFonts).map((font) => [font, font])}
                  onValueChange={(font) => setEditor({ ...editor, font })}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <Button type="submit">Save theme</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <div className="theme-grid">
        {Object.entries(themes).map(([name, options]) => {
          const c = options[mode];
          if (!c) return null;
          const selected = name === prefs[mode];
          return (
            <Button
              key={name}
              variant="ghost"
              className="theme-tile"
              aria-pressed={selected}
              aria-label={name}
              onClick={() =>
                change({
                  [mode]: name,
                  font: themeFonts[name] ?? "JetBrains Mono",
                })
              }
            >
              <Preview c={c} />{" "}
              <span className="theme-tile-meta">
                <span>
                  {name}
                  {selected && <Check />}
                </span>
                <small>{themeFonts[name] ?? "JetBrains Mono"}</small>
              </span>
            </Button>
          );
        })}
      </div>
      {custom.some((t) => t.name === prefs[mode]) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const name = prefs[mode];
            custom.splice(
              custom.findIndex((t) => t.name === name),
              1,
            );
            delete themes[name];
            delete themeFonts[name];
            localStorage.setItem("userThemes", JSON.stringify(custom));
            change({
              [mode]: initial[mode],
              font: themeFonts[initial[mode]] ?? "JetBrains Mono",
            });
          }}
        >
          Remove {prefs[mode]}
        </Button>
      )}
      <h2>Font</h2>
      <div className="font-grid" role="group" aria-label="App font">
        {Object.entries(appFonts).map(([id, meta]) => {
          const selected = (prefs.font in appFonts ? prefs.font : "JetBrains Mono") === id;
          return (
            <Button
              key={id}
              type="button"
              variant="ghost"
              className="font-tile"
              aria-pressed={selected}
              onClick={() => change({ font: id })}
              style={{ fontFamily: meta.stack }}
            >
              <span className="font-tile-top">
                <strong>{meta.label}</strong>
                {selected && <Check />}
              </span>
              <span className="font-tile-sample">Aa Bb 01 · 1080p 9:16</span>
              <small>{meta.desc}</small>
            </Button>
          );
        })}
      </div>
      <h2>Interface</h2>
      {(["contrast", "glass", "fullscreenBlur"] as const).map((k) => {
        const label = { contrast: "Contrast", glass: "Glass opacity", fullscreenBlur: "Fullscreen video blur" }[k];
        return (
          <div key={k} className="pref-row">
            <div>
              <strong>{label}</strong>
              <p>
                {k === "contrast"
                  ? "Adjust the contrast of borders and secondary text."
                  : k === "glass" ? "Change the opacity of menus and dialogs."
                  : "Blur the workspace behind a fullscreen video."}
              </p>
            </div>
            <div className="actions">
              <input
                aria-label={label}
                type="range"
                min={k === "glass" ? 55 : 0}
                max={k === "contrast" ? 40 : 100}
                value={prefs[k]}
                onChange={(e) => change({ [k]: +e.target.value })}
              />
              <output>{prefs[k]}%</output>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={"Reset " + label}
                onClick={() => change({ [k]: initial[k] })}
              >
                <RotateCcw />
              </Button>
            </div>
          </div>
        );
      })}
      <div className="pref-row">
        <div>
          <strong>Chat width</strong>
          <p>Set the width of messages and the composer in Studio.</p>
        </div>
        <Select
          label="Chat width"
          value={prefs.width}
          options={[
            ["Comfortable", "Comfortable (default)"],
            ["Wide", "Wide"],
            ["Full", "Full"],
          ]}
          onValueChange={(width) => change({ width })}
        />
      </div>
      <div className="pref-row">
        <div>
          <strong>Reduce motion</strong>
          <p>Minimize animations and transitions.</p>
        </div>
        <Switch
          aria-label="Reduce motion"
          checked={prefs.motion}
          onCheckedChange={(motion) => change({ motion })}
        />
      </div>
      <Button variant="outline" size="sm" onClick={() => change(initial)}>
        Restore appearance defaults
      </Button>
    </>
  );
}
