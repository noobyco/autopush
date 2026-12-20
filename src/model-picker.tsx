import { Tooltip } from "radix-ui";
import grokIcon from "./assets/providers/grok.svg";
import googleIcon from "./assets/providers/google-color.svg";
import { useState } from "react";
import {
  AudioLines,
  Check,
  ChevronUp,
  Orbit,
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";

export const grokModel = "grok-imagine-video-1.5";
export const flowModel = "google-flow";
const grokNames: Record<string, string> = {
  [grokModel]: "Grok Imagine Video 1.5",
  [grokModel + "-lite"]: "Grok Imagine Video 1.5 Lite",
};
const flowNames: Record<string, string> = {
  [flowModel]: "Google Flow",
};
const allNames: Record<string, string> = {
  ...grokNames,
  ...flowNames,
};
export const isFlow = (id: string) => id === flowModel;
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
}: {
  value: Settings;
  update: (s: Settings) => void;
  frame: boolean;
  accounts: () => void;
  grokConnected: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [resOpen, setResOpen] = useState(false);
  const [resHover, setResHover] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState(() =>
    Object.keys(allNames).filter(
      (id) => localStorage.getItem("favorite:" + id) === "1",
    ),
  );
  const starred = favorites.includes(value.model);
  const [search, setSearch] = useState("");
  const flow = isFlow(value.model);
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
  const models = Object.keys(allNames).filter(
    (id) =>
      (isFlow(id) ? true : grokConnected) &&
      (favoritesOnly ? favorites.includes(id) : isFlow(id) === flow) &&
      allNames[id].toLowerCase().includes(search.trim().toLowerCase()),
  );
  const Icon = flow ? Orbit : AudioLines;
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
          <Icon />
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
            <Button
              variant="ghost"
              size="icon"
              title="Favorites"
              aria-label="Favorites"
              aria-pressed={favoritesOnly}
              onClick={() => {
                setFavoritesOnly(true);
                setSearch("");
              }}
            >
              <Star fill="currentColor" />
            </Button>
            {["Grok", "Google"].map(
              (label, i) =>
                (i ? true : grokConnected) && (
                  <Tooltip.Root key={label}>
                    <Tooltip.Trigger asChild>
                      <Button
                        size="icon"
                        aria-label={label}
                        variant="ghost"
                        aria-pressed={!favoritesOnly && flow === !!i}
                        onClick={() => {
                          setFavoritesOnly(false);
                          setSearch("");
                          choose(
                            isFlow(value.model) === !!i
                              ? value.model
                              : i
                                ? flowModel
                                : grokModel,
                          );
                        }}
                      >
                        <img
                          src={i ? googleIcon : grokIcon}
                          width="18"
                          height="18"
                          alt=""
                        />
                      </Button>
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                      <Tooltip.Content
                        side="right"
                        sideOffset={7}
                        className="pointer-events-none z-[60] rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md ring-1 ring-border"
                      >
                        {label}
                      </Tooltip.Content>
                    </Tooltip.Portal>
                  </Tooltip.Root>
                ),
            )}
            <Button
              variant="ghost"
              size="icon"
              title="Add provider"
              aria-label="Add provider"
              onClick={() => {
                setOpen(false);
                accounts();
              }}
            >
              <Plus />
            </Button>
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
          {models.map((id, i) => (
            <Button
              key={id}
              variant="ghost"
              aria-pressed={value.model === id}
              onClick={() => choose(id)}
            >
              <img
                className={isFlow(id) ? "" : "grok-logo"}
                src={isFlow(id) ? googleIcon : grokIcon}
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
          ))}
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
          <Popover
            open={resOpen}
            onOpenChange={(v) => {
              setResOpen(v);
              if (!v) setResHover(null);
            }}
          >
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                className="resolution-trigger"
                aria-label="Resolution"
              >
                <span>Resolution</span>
                <strong>{value.resolution}</strong>
                <ChevronUp />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side="top"
              align="end"
              sideOffset={8}
              collisionPadding={10}
              className="resolution-popover"
              aria-label="Select video resolution"
            >
              <span className="res-title">Resolution</span>
              <div
                className="res-segments"
                role="group"
                aria-label="Resolution options"
                onMouseLeave={() => setResHover(null)}
              >
                {options.resolution.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="res-segment"
                    aria-pressed={value.resolution === v}
                    onMouseEnter={() => setResHover(v)}
                    onFocus={() => setResHover(v)}
                    onClick={() => update({ ...value, resolution: v })}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {(() => {
                const shown = resHover ?? value.resolution;
                const info = resolutionMeta[shown] ?? {
                  title: shown,
                  desc: "Output resolution for generated videos.",
                };
                return (
                  <div className="res-desc">
                    <strong>{info.title}</strong>
                    <p>{info.desc}</p>
                  </div>
                );
              })()}
            </PopoverContent>
          </Popover>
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
            {flow ? "Google Flow" : "Grok API"} <ChevronUp />
          </Button>
        </footer>
      </PopoverContent>
    </Popover>
  );
}
