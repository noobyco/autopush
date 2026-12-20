import { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  Check,
  Copy,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  RotateCw,
  FolderOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipButton } from "@/components/ui/tooltip-button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import mark from "./assets/logo.png";

type Action = "status" | "check" | "download" | "install" | "notes" | "reveal";
type Status = {
  phase:
    | "idle"
    | "checking"
    | "current"
    | "available"
    | "downloading"
    | "ready"
    | "installing"
    | "error";
  current: string;
  platform: string;
  arch: string;
  electron: string;
  chrome: string;
  node: string;
  manual: boolean;
  version?: string;
  notes?: string;
  checked?: number;
  date?: string;
  size?: number;
  progress: number;
  error?: string;
};
declare global {
  interface Window {
    appUpdates: {
      request(action: Action): Promise<Status>;
      subscribe(callback: (status: Status) => void): () => void;
    };
  }
}

export function useUpdates(automatic: boolean) {
  const [status, setStatus] = useState<Status>();
  useEffect(() => {
    const off = window.appUpdates.subscribe(setStatus);
    void window.appUpdates.request("status").then(setStatus);
    return off;
  }, []);
  useEffect(() => {
    if (!automatic) return;
    const check = () => void window.appUpdates.request("check");
    const start = window.setTimeout(check, 3000);
    const interval = window.setInterval(check, 6 * 3600_000);
    return () => {
      clearTimeout(start);
      clearInterval(interval);
    };
  }, [automatic]);
  return status;
}

function Release({ status: s }: { status: Status }) {
  const busy = ["checking", "downloading", "installing"].includes(s.phase);
  const action =
    s.phase === "ready"
      ? "install"
      : s.phase === "available"
        ? "download"
        : "check";
  const Icon = busy
    ? LoaderCircle
    : action === "install"
      ? s.manual
        ? FolderOpen
        : RotateCw
      : action === "download"
        ? ArrowDownToLine
        : RefreshCw;
  const label = {
    checking: "Checking…",
    current: "Check again",
    idle: "Check for updates",
    error: "Try again",
    downloading: "Downloading " + s.progress + "%",
    installing: "Preparing update…",
    ready: s.manual ? "Show installer" : "Restart to update",
    available: "Download update",
  }[s.phase];
  return (
    <div className="release-details" aria-live="polite">
      {s.version ? (
        <>
          <strong>AutoPush {s.version}</strong>
          <small>
            {s.date && new Date(s.date).toLocaleDateString()} ·{" "}
            {((s.size || 0) / 1048576).toFixed(1)} MB
          </small>
          <div className="release-notes" tabIndex={0}>
            {s.notes?.split("\n").map((line, index) => {
              const heading = line.match(/^#{1,6}\s+(.+)/);
              return heading ? (
                <strong key={index} className="block">
                  {heading[1]}
                </strong>
              ) : (
                <div key={index}>
                  {line
                    .replace(/^[-*]\s+/, "• ")
                    .replace(/\*\*(.+?)\*\*/g, "$1") || <br />}
                </div>
              );
            }) || "No release notes were provided."}
          </div>
          {s.manual && (
            <small>
              This build needs a manual install. Open the downloaded file to
              finish.
            </small>
          )}
        </>
      ) : (
        <span>
          {s.phase === "current"
            ? "AutoPush is up to date."
            : "Stable releases"}
        </span>
      )}
      {s.phase === "downloading" && (
        <progress aria-label="Update download" value={s.progress} max={100} />
      )}
      {s.error && <p role="alert">{s.error}</p>}
      {s.error && s.phase === "ready" && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => void window.appUpdates.request("reveal")}
        >
          <FolderOpen /> Show installer
        </Button>
      )}
      <div className="actions wrap">
        <Button
          size="sm"
          variant={s.version ? "default" : "outline"}
          disabled={busy}
          onClick={() => void window.appUpdates.request(action)}
        >
          <Icon className={busy ? "motion-safe:animate-spin" : undefined} />
          {label}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void window.appUpdates.request("notes")}
        >
          GitHub <ExternalLink />
        </Button>
      </div>
    </div>
  );
}

export function UpdateBadge({ status }: { status?: Status }) {
  if (!status) return null;
  const downloading = status.phase === "downloading";
  const busy = status.phase === "checking" || status.phase === "installing";
  const Icon = busy
    ? LoaderCircle
    : status.phase === "ready"
      ? status.manual ? FolderOpen : RotateCw
      : status.version ? ArrowDownToLine : RefreshCw;
  const label = {
    idle: "App updates",
    current: "AutoPush is up to date",
    checking: "Checking for updates…",
    error: "Update check failed",
    available: "Update available",
    downloading: "Downloading " + status.progress + "%",
    ready: status.manual ? "Installer ready" : "Restart to update",
    installing: "Installing…",
  }[status.phase];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <TooltipButton
          variant="ghost"
          size="icon"
          tooltip={label}
          data-available={!!status.version}
          className="update-badge"
          aria-label={label}
        >
          <Icon className={busy ? "motion-safe:animate-spin" : undefined} />
          {downloading && (
            <progress aria-label="Download" value={status.progress} max={100} />
          )}
        </TooltipButton>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        collisionPadding={10}
        className="update-popup"
      >
        <PopoverTitle>AutoPush {status.current}</PopoverTitle>
        <Release status={status} />
      </PopoverContent>
    </Popover>
  );
}

export function About({ status: s }: { status?: Status }) {
  const [copied, setCopied] = useState(false);
  if (!s) return <p>Loading version…</p>;
  const os =
    (
      { linux: "Linux", win32: "Windows", darwin: "macOS" } as Record<
        string,
        string
      >
    )[s.platform] || s.platform;
  const details = [
    ["Version", s.current],
    ["Platform", os + " · " + s.arch],
    ["Electron", s.electron],
    ["Chromium", s.chrome],
    ["Node.js", s.node],
  ];
  return (
    <>
      <div className="pref-row">
        <img src={mark} alt="" width="42" />
        <div className="grow">
          <strong>AutoPush {s.current}</strong>
          <p>
            {os} · {s.arch} · Stable
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await window.studio.call(
              "copyAppDetails",
              "AutoPush\n" + details.map((row) => row.join(" ")).join("\n"),
            );
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy details"}
        </Button>
      </div>
      <h2>Updates</h2>
      <Release status={s} />
      {s.checked && (
        <small>Last checked {new Date(s.checked).toLocaleString()}</small>
      )}
      <h2>App details</h2>
      {details.map(([name, value]) => (
        <div className="pref-row" key={name}>
          <strong>{name}</strong>
          <code>{value}</code>
        </div>
      ))}
    </>
  );
}
