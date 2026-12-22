import { useId, useState, type ReactNode } from "react";
import { DropdownMenu } from "radix-ui";
import {
  ArrowRight,
  ChevronDown,
  Ellipsis,
  ExternalLink,
  FolderOpen,
  Library,
  Repeat2,
  RotateCw,
  Search,
  Trash2,
  Upload,
  WandSparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { Clip } from "./clip-player";
import { usd } from "./spending";
import { ClipDownload, stateLabel, type Job } from "./video-job";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Select } from "@/components/ui/select";
import { TooltipButton } from "@/components/ui/tooltip-button";
import "./library-view.css";

const PAGE_SIZE = 30;
const MAX_BUTTONS = 2;
const ALL = "All";
const stateOptions = [ALL, "Ready", "Uploaded", "Failed"].map((v) => [v, v]);

type Action = {
  label: string;
  icon: LucideIcon;
  run: () => void;
  menuOnly?: boolean;
};

function VideoCard({
  job,
  paused,
  time,
  actions,
}: {
  job: Job;
  paused: boolean;
  time: (value: string | number) => string;
  actions: Action[];
}) {
  const [expanded, setExpanded] = useState(false);
  const promptId = useId();
  const buttons = actions.filter((a) => !a.menuOnly).slice(0, MAX_BUTTONS);
  const more = actions.filter((a) => !buttons.includes(a));
  const summary = [
    job.aspect_ratio,
    job.duration && job.duration + "s",
    job.resolution,
  ];
  const details = [
    time(job.created),
    job.grokName,
    job.channelName,
    job.channelName && job.visibility,
    job.when && time(job.when),
    job.cost !== undefined && usd(job.cost) + " charged",
  ];
  return (
    <article className="video-card" data-expanded={expanded}>
      <div className="video-frame">
        {job.download ? <ClipDownload job={job} /> : <Clip job={job} />}
      </div>
      <div className="video-text">
        <div className="video-heading">
          <h2>
            {job.prompt.startsWith(job.title) ? "Generated video" : job.title}
          </h2>
          <TooltipButton
            variant="ghost"
            size="icon-xs"
            tooltip={expanded ? "Show less" : "Show full prompt and details"}
            aria-expanded={expanded}
            aria-controls={promptId}
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronDown />
          </TooltipButton>
        </div>
        <p
          id={promptId}
          className="video-prompt"
          onClick={expanded ? undefined : () => setExpanded(true)}
        >
          {job.prompt}
        </p>
        {expanded && job.description && job.description !== "#Shorts" && (
          <p>{job.description}</p>
        )}
        {job.error && <p className="error">{job.error}</p>}
        <div className="video-meta">
          <Badge variant={job.state === "Failed" ? "destructive" : "outline"}>
            {stateLabel(job, paused)}
          </Badge>
          <small>
            {[...summary, ...(expanded ? details : [])]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
      </div>
      <div className="video-actions">
        {buttons.map(({ label, run }) => (
          <Button key={label} size="sm" variant="outline" onClick={run}>
            {label}
          </Button>
        ))}
        {more.length > 0 && (
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                className="video-more"
                aria-label="More actions"
              >
                <Ellipsis />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                data-slot="menu-popup"
                align="end"
                sideOffset={4}
                collisionPadding={8}
              >
                {more.map(({ label, icon: Icon, run }) => (
                  <DropdownMenu.Item
                    key={label}
                    data-slot="menu-item"
                    onSelect={run}
                  >
                    <Icon />
                    {label}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
    </article>
  );
}

export function LibraryView({
  jobs,
  paused,
  restoring,
  time,
  notice,
  call,
  onEdit,
  onUpload,
  onReuse,
  onDelete,
  onOpenStudio,
}: {
  jobs: Job[];
  paused: boolean;
  restoring: boolean;
  time: (value: string | number) => string;
  notice: ReactNode;
  call: (action: string, value: { id: string }) => void;
  onEdit: (job: Job) => void;
  onUpload: (job: Job) => void;
  onReuse: (job: Job) => void;
  onDelete: (job: Job) => void;
  onOpenStudio: () => void;
}) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState(ALL);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const narrowed = !!query || state !== ALL;
  const results = jobs.filter(
    (j) =>
      (state === ALL || j.state === state) &&
      [j.prompt, j.state, j.title]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );

  // In order of importance. A card shows the first ones as buttons.
  function actionsFor(j: Job) {
    const actions: Action[] = [];
    if (j.state === "Queued" && !j.uploadStarted) {
      actions.push({
        label: "Cancel",
        icon: X,
        run: () => call("cancel", { id: j.id }),
      });
    }
    if (j.state === "Failed" && !j.download && (j.resuming || j.local)) {
      actions.push({
        label: "Resume",
        icon: RotateCw,
        run: () => call("retry", { id: j.id }),
      });
    }
    if (j.local) {
      actions.push({
        label: "Edit",
        icon: WandSparkles,
        run: () => onEdit(j),
      });
    }
    if (j.video) {
      actions.push({
        label: "YouTube",
        icon: ExternalLink,
        run: () => call("watch", { id: j.id }),
      });
    }
    if (
      j.local &&
      !j.video &&
      !j.uploadStarted &&
      ["Ready", "Failed"].includes(j.state)
    ) {
      actions.push({ label: "Upload", icon: Upload, run: () => onUpload(j) });
    }
    if (j.local) {
      actions.push({
        label: "Show file",
        icon: FolderOpen,
        run: () => call("show", { id: j.id }),
      });
    }
    actions.push({
      label: "Reuse prompt",
      icon: Repeat2,
      run: () => onReuse(j),
    });
    if (
      j.download !== "pending" &&
      ["Ready", "Cancelled", "Failed", "Uploaded"].includes(j.state)
    ) {
      actions.push({
        label: "Delete",
        icon: Trash2,
        run: () => onDelete(j),
        menuOnly: true,
      });
    }
    return actions;
  }

  return (
    <>
      <div className="library-head">
        <div className="library-bar">
          <InputGroup className="library-search">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              placeholder="Search title, prompt or status"
              aria-label="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <X />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
          <div className="library-filter">
            <Select
              label="Filter by state"
              value={state}
              options={stateOptions}
              onValueChange={setState}
            />
          </div>
        </div>
        {notice}
      </div>
      <div className="messages library">
        {results.length ? (
          <div className="library-grid">
            {results.slice(0, limit).map((j) => (
              <VideoCard
                key={j.id}
                job={j}
                paused={paused}
                time={time}
                actions={actionsFor(j)}
              />
            ))}
          </div>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {narrowed ? <Search /> : <Library />}
              </EmptyMedia>
              <EmptyTitle>
                {narrowed
                  ? "No matches"
                  : restoring
                    ? "Restoring your library…"
                    : "No videos yet"}
              </EmptyTitle>
              <EmptyDescription>
                {narrowed
                  ? "Try another search or state."
                  : restoring
                    ? "Your videos will appear here in a moment."
                    : "Start with a prompt in Studio."}
              </EmptyDescription>
            </EmptyHeader>
            {narrowed ? (
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setState(ALL);
                }}
              >
                Show all videos
              </Button>
            ) : (
              <Button variant="outline" onClick={onOpenStudio}>
                Open Studio
                <ArrowRight />
              </Button>
            )}
          </Empty>
        )}
        {results.length > limit && (
          <Button
            variant="outline"
            className="library-more"
            onClick={() => setLimit(limit + PAGE_SIZE)}
          >
            Show more
          </Button>
        )}
      </div>
    </>
  );
}
