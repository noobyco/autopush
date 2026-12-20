import { Select } from "@/components/ui/select";
import { Tooltip } from "radix-ui";
import grokIcon from "./assets/providers/grok.svg";
import synthesiaIcon from "./assets/providers/synthesia.svg";
import ltxIcon from "./assets/providers/ltx.svg";
import { useState } from "react";
import {
  Check,
  ChevronUp,
  Search,
  Star,
  Plus,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { TooltipButton } from "@/components/ui/tooltip-button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";

export const grokModel = "grok-imagine-video-1.5";
export const synthesiaModel = "synthesia-video";
export const ltxModel = "ltx-video";
const grokNames: Record<string, string> = {
  [grokModel]: "Grok Imagine Video 1.5",
  [grokModel + "-lite"]: "Grok Imagine Video 1.5 Lite",
};
const providerNames: Record<string, string> = {
  [synthesiaModel]: "Synthesia",
  [ltxModel]: "LTX Video",
};
const allNames: Record<string, string> = {
  ...grokNames,
  ...providerNames,
};
export type ProviderId = "grok" | "synthesia" | "ltx";
export const modelProvider = (id: string): ProviderId =>
  id === synthesiaModel ? "synthesia" : id === ltxModel ? "ltx" : "grok";
export const providerIcon = (provider: ProviderId) =>
  provider === "synthesia"
    ? synthesiaIcon
    : provider === "ltx"
      ? ltxIcon
      : grokIcon;
export const providerTitle = (provider: ProviderId) =>
  provider === "synthesia"
    ? "Synthesia"
    : provider === "ltx"
      ? "LTX"
      : "Grok";
export const modelName = (id: string) => allNames[id] ?? id;
type Settings = {
  model: string;
  duration: number;
  aspect_ratio: string;
  resolution: string;
};
const resolutionMeta: Record<string, { title: string; desc: string }> = {
  "480p": {
    title: "480p Standard",
    desc: "Compact quality with the lowest cost per second.",
  },
  "720p": {
    title: "720p HD",
    desc: "Balanced quality for YouTube Shorts. Recommended.",
  },
  "1080p": {
    title: "1080p Full HD",
    desc: "Sharpest detail and clarity. Highest cost per second.",
  },
};
function choices(_id: string) {
  return {
    duration: Array.from({ length: 15 }, (_, i) => i + 1),
    aspect_ratio: ["9:16", "16:9", "1:1"],
    resolution: ["480p", "720p", "1080p"],
  };
}

export function ModelPicker({
  value,
  update,
  frame,
  accounts,
  grokConnected,
  synthesiaConnected = false,
  ltxConnected = false,
}: {
  value: Settings;
  update: (s: Settings) => void;
  frame: boolean;
  accounts: () => void;
  grokConnected: boolean;
  synthesiaConnected?: boolean;
  ltxConnected?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState(() =>
    Object.keys(allNames).filter(
      (id) => localStorage.getItem("favorite:" + id) === "1",
    ),
  );
  const starred = favorites.includes(value.model);
  const [search, setSearch] = useState("");
  const connectedMap: Record<ProviderId, boolean> = {
    grok: grokConnected,
    synthesia: synthesiaConnected,
    ltx: ltxConnected,
  };
  const activeProvider = modelProvider(value.model);
  const options = choices(value.model);
  function choose(id: string) {
    const opts = choices(id);
    update({
      model: id,
      duration: opts.duration.includes(value.duration) ? value.duration : 8,
      aspect_ratio: opts.aspect_ratio.includes(value.aspect_ratio)
        ? value.aspect_ratio
        : "9:16",
      resolution: opts.resolution.includes(value.resolution)
        ? value.resolution
        : "720p",
    });
  }
  const models = Object.keys(allNames).filter((id) => {
    const prov = modelProvider(id);
    return (
      connectedMap[prov] &&
      (favoritesOnly ? favorites.includes(id) : prov === activeProvider) &&
      allNames[id].toLowerCase().includes(search.trim().toLowerCase())
    );
  });
  const providers: { id: ProviderId; label: string; defaultModel: string }[] = [
    { id: "grok", label: "Grok", defaultModel: grokModel },
    { id: "synthesia", label: "Synthesia", defaultModel: synthesiaModel },
    { id: "ltx", label: "LTX", defaultModel: ltxModel },
  ];
  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setSearch("");
        setFavoritesOnly(false);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Choose provider and model"
          className="model-trigger"
        >
          <img
            src={providerIcon(activeProvider)}
            width="14"
            height="14"
            alt=""
            className={activeProvider === "grok" ? "grok-logo" : undefined}
          />
          <span>{modelName(value.model)}</span>
          <ChevronUp />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && /^[1-9]$/.test(e.key)) {
            const id = models[Number(e.key) - 1];
            if (id) {
              e.preventDefault();
              choose(id);
            }
          }
        }}
        side="top"
        align="end"
        sideOffset={12}
        collisionPadding={10}
        className="model-menu"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          document
            .querySelector<HTMLInputElement>(".model-menu input")
            ?.focus();
        }}
        aria-label="Video model and settings"
      >
        <Tooltip.Provider delayDuration={250}>
          <div className="provider-list" role="group" aria-label="Providers">
            <TooltipButton
              variant="ghost"
              size="icon"
              tooltip="Favorites"
              aria-label="Favorites"
              aria-pressed={favoritesOnly}
              onClick={() => {
                setFavoritesOnly(true);
                setSearch("");
              }}
            >
              <Star fill="currentColor" />
            </TooltipButton>
            {providers
              .filter((p) => connectedMap[p.id])
              .map(({ id, label, defaultModel }) => (
                <Tooltip.Root key={id}>
                  <Tooltip.Trigger asChild>
                    <Button
                      size="icon"
                      aria-label={label}
                      variant="ghost"
                      aria-pressed={!favoritesOnly && activeProvider === id}
                      onClick={() => {
                        setFavoritesOnly(false);
                        setSearch("");
                        choose(activeProvider === id ? value.model : defaultModel);
                      }}
                    >
                      <img
                        src={providerIcon(id)}
                        width="18"
                        height="18"
                        alt=""
                        className={id === "grok" ? "grok-logo" : undefined}
                      />
                    </Button>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="right"
                      sideOffset={7}
                      className="app-tooltip pointer-events-none z-[100] rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md ring-1 ring-border"
                    >
                      {label}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              ))}
            <TooltipButton
              variant="ghost"
              size="icon"
              tooltip="Add provider"
              tooltipSide="right"
              aria-label="Add provider"
              onClick={() => {
                setOpen(false);
                accounts();
              }}
            >
              <Plus />
            </TooltipButton>
          </div>
        </Tooltip.Provider>
        <div className="model-list">
          <InputGroup>
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              aria-label="Search models"
              placeholder="Search models…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </InputGroup>
          {models.map((id, i) => {
            const prov = modelProvider(id);
            return (
              <Button
                key={id}
                variant="ghost"
                aria-pressed={value.model === id}
                onClick={() => choose(id)}
              >
                <img
                  className={prov === "grok" ? "grok-logo" : undefined}
                  src={providerIcon(prov)}
                  alt=""
                  width="16"
                  height="16"
                />
                <span>
                  {modelName(id).replace("Grok Imagine Video", "Imagine Video")}
                </span>
                {value.model === id && <Check />}
                <kbd>Ctrl+{i + 1}</kbd>
              </Button>
            );
          })}
          {!models.length && (
            <p>
              {favoritesOnly && !favorites.length
                ? "Star a model below to find it here."
                : "No matching models"}
            </p>
          )}
          <Button
            className="favorite-action"
            variant="ghost"
            onClick={() => {
              localStorage.setItem(
                "favorite:" + value.model,
                starred ? "0" : "1",
              );
              setFavorites(
                starred
                  ? favorites.filter((id) => id !== value.model)
                  : [...favorites, value.model],
              );
            }}
          >
            {starred ? "Remove from favorites" : "Add to favorites"}
          </Button>
        </div>
        <div className="video-options">
          <div className="duration-title">
            Duration <small>{value.duration} sec</small>
          </div>
          <div role="group" aria-label="Duration" className="duration-choices">
            {options.duration.map((sec) => (
              <Button
                key={sec}
                variant="ghost"
                aria-pressed={value.duration === sec}
                onClick={() => update({ ...value, duration: sec })}
              >
                {sec} sec{value.duration === sec && <Check />}
              </Button>
            ))}
          </div>
          <div className="resolution-choice">
            <span>Resolution</span>
            <Select
              label="Resolution"
              value={value.resolution}
              options={options.resolution.map((key) => [
                key, resolutionMeta[key].title, resolutionMeta[key].desc,
              ])}
              onValueChange={(resolution) => update({ ...value, resolution })}
            />
          </div>
        </div>
        <footer>
          <div role="group" aria-label="Aspect ratio">
            {frame ? (
              <small>From image</small>
            ) : (
              options.aspect_ratio.map((v) => (
                <Button
                  variant="ghost"
                  key={v}
                  aria-pressed={value.aspect_ratio === v}
                  onClick={() => update({ ...value, aspect_ratio: v })}
                >
                  {v}
                </Button>
              ))
            )}
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              setOpen(false);
              accounts();
            }}
          >
            {providerTitle(activeProvider)} API <ChevronUp />
          </Button>
        </footer>
      </PopoverContent>
    </Popover>
  );
}
