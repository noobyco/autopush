import { Select } from "@/components/ui/select";
import { Tooltip } from "radix-ui";
import grokIcon from "./assets/providers/grok.svg";
import synthesiaIcon from "./assets/providers/synthesia.svg";
import ltxIcon from "./assets/providers/ltx.svg";
import {
  fitSettings,
  modelInfo,
  models as allModels,
  providerModels,
  providers,
  secondsFor,
} from "../desktop/models.mjs";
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

export type ProviderId = keyof typeof providers;
const providerIcons: Record<ProviderId, string> = {
  grok: grokIcon,
  synthesia: synthesiaIcon,
  ltx: ltxIcon,
};
const providerIds = Object.keys(providers) as ProviderId[];
export const defaultModel = (provider: ProviderId) =>
  providerModels(provider)[0];
export const modelProvider = (id: string) =>
  (modelInfo(id)?.provider ?? "grok") as ProviderId;
export const modelName = (id: string) => modelInfo(id)?.name ?? id;
export function ProviderIcon({
  provider,
  size,
}: {
  provider: ProviderId;
  size: number;
}) {
  return (
    <img
      src={providerIcons[provider]}
      width={size}
      height={size}
      alt=""
      className={provider === "grok" ? "grok-logo" : undefined}
    />
  );
}
type Settings = {
  model: string;
  duration: number;
  aspect_ratio: string;
  resolution: string;
};
const resolutionNames: Record<string, string> = {
  "720p": "720p HD",
  "1080p": "1080p Full HD",
};
function resolutionOptions(id: string) {
  return Object.entries(modelInfo(id)?.resolutions ?? {}).map(
    ([key, { upscaled }]) => [
      key,
      upscaled ? key + " upscaled" : (resolutionNames[key] ?? key),
    ],
  );
}

export function ModelPicker({
  value,
  update,
  frame,
  accounts,
  connected,
}: {
  value: Settings;
  update: (s: Settings) => void;
  frame: boolean;
  accounts: () => void;
  connected: Record<ProviderId, boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState(() =>
    Object.keys(allModels).filter(
      (id) => localStorage.getItem("favorite:" + id) === "1",
    ),
  );
  const starred = favorites.includes(value.model);
  const [search, setSearch] = useState("");
  const activeProvider = modelProvider(value.model);
  const ratios = modelInfo(value.model)?.ratios ?? [];
  const resolutions = resolutionOptions(value.model);
  const seconds = secondsFor(value.model, value.resolution);
  const longest = Math.max(
    ...resolutions.flatMap(([key]) => secondsFor(value.model, key)),
  );
  function choose(id: string) {
    update(fitSettings({ ...value, model: id }));
  }
  const models = Object.keys(allModels).filter((id) => {
    const prov = modelProvider(id);
    return (
      connected[prov] &&
      (favoritesOnly ? favorites.includes(id) : prov === activeProvider) &&
      modelName(id).toLowerCase().includes(search.trim().toLowerCase())
    );
  });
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
          <ProviderIcon provider={activeProvider} size={14} />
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
            {providerIds
              .filter((id) => connected[id])
              .map((id) => (
                <Tooltip.Root key={id}>
                  <Tooltip.Trigger asChild>
                    <Button
                      size="icon"
                      aria-label={providers[id].title}
                      variant="ghost"
                      aria-pressed={!favoritesOnly && activeProvider === id}
                      onClick={() => {
                        setFavoritesOnly(false);
                        setSearch("");
                        choose(
                          activeProvider === id
                            ? value.model
                            : defaultModel(id),
                        );
                      }}
                    >
                      <ProviderIcon provider={id} size={18} />
                    </Button>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="right"
                      sideOffset={7}
                      className="app-tooltip pointer-events-none z-[100] rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md ring-1 ring-border"
                    >
                      {providers[id].title}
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
            return (
              <Button
                key={id}
                variant="ghost"
                aria-pressed={value.model === id}
                onClick={() => choose(id)}
              >
                <ProviderIcon provider={modelProvider(id)} size={16} />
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
          {resolutions.length ? (
            <>
              <div className="duration-title">
                Duration <small>{value.duration} sec</small>
              </div>
              <div role="group" aria-label="Duration" className="duration-choices">
                {seconds.map((sec) => (
                  <Button
                    key={sec}
                    variant="ghost"
                    aria-pressed={value.duration === sec}
                    onClick={() => update({ ...value, duration: sec })}
                  >
                    {sec} sec{value.duration === sec && <Check />}
                  </Button>
                ))}
                {seconds.at(-1)! < longest && (
                  <small>
                    Lower resolutions allow up to {longest} sec.
                  </small>
                )}
              </div>
              <div className="resolution-choice">
                <span>Resolution</span>
                <Select
                  label="Resolution"
                  value={value.resolution}
                  options={resolutions}
                  onValueChange={(resolution) =>
                    update(fitSettings({ ...value, resolution }))
                  }
                />
              </div>
            </>
          ) : (
            <p className="fixed-options">
              The length follows your script.{" "}
              {providers[activeProvider].title} sets the resolution.
            </p>
          )}
        </div>
        <footer>
          <div role="group" aria-label="Aspect ratio">
            {frame ? (
              <small>From image</small>
            ) : (
              ratios.map((v) => (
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
            {providers[activeProvider].title} API <ChevronUp />
          </Button>
        </footer>
      </PopoverContent>
    </Popover>
  );
}
