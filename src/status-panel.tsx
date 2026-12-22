import { useEffect, useState } from "react";
import {
  ChevronRight,
  CircleCheck,
  CircleDashed,
  Film,
  Monitor,
  Plus,
  Settings2,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import {
  grokModel,
  modelName,
  modelProvider,
  providerIcon,
  providerTitle,
} from "./model-picker";
import {
  cloudFullNote,
  fmtBytes,
  storageLevel,
  type StorageUsage,
} from "./storage-usage";

type StatusJob = {
  id: string;
  model: string;
  duration: number;
  resolution: string;
  state: string;
  local?: boolean;
  created: number;
};

type SysStats = {
  cpu: number;
  memUsed: number;
  memTotal: number;
  diskUsed: number;
  diskTotal: number;
};

const modelRates: Record<string, Record<string, number>> = {
  [grokModel]: { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
  [grokModel + "-lite"]: { "480p": 0.02, "720p": 0.03, "1080p": 0.14 },
  "grok-imagine-video": { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
};

function estimateCost(j: StatusJob) {
  const rate =
    modelRates[j.model]?.[j.resolution] ?? modelRates[grokModel]["720p"];
  return (j.duration || 0) * rate;
}

export function StatusPanel({
  model,
  duration,
  resolution,
  aspectRatio,
  frame,
  autoUpload,
  grokConnected,
  grokLabel,
  synthesiaConnected = false,
  synthesiaLabel,
  ltxConnected = false,
  ltxLabel,
  channelName,
  storage,
  unsaved = 0,
  cloudFull = false,
  jobs,
  onOpenProviders,
  onOpenAccounts,
  onOpenLibrary,
  fetchStats,
}: {
  model: string;
  duration: number;
  resolution: string;
  aspectRatio: string;
  frame: boolean;
  autoUpload: boolean;
  grokConnected: boolean;
  grokLabel?: string;
  synthesiaConnected?: boolean;
  synthesiaLabel?: string;
  ltxConnected?: boolean;
  ltxLabel?: string;
  channelName?: string;
  storage?: StorageUsage | null;
  unsaved?: number;
  cloudFull?: boolean;
  jobs: StatusJob[];
  onOpenProviders: () => void;
  onOpenAccounts: () => void;
  onOpenLibrary: () => void;
  fetchStats: () => Promise<SysStats | null>;
}) {
  const [stats, setStats] = useState<SysStats | null>(null);

  useEffect(() => {
    let active = true;
    const poll = () => {
      fetchStats()
        .then((s) => {
          if (active && s) setStats(s);
        })
        .catch(() => {});
    };
    poll();
    const timer = window.setInterval(poll, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [fetchStats]);

  const activeProvider = modelProvider(model);
  const connectedByProvider = {
    grok: grokConnected,
    synthesia: synthesiaConnected,
    ltx: ltxConnected,
  };
  const labelByProvider = {
    grok: grokLabel,
    synthesia: synthesiaLabel,
    ltx: ltxLabel,
  };
  const activeConnected = connectedByProvider[activeProvider];
  const providerLabel = activeConnected
    ? providerTitle(activeProvider)
    : grokConnected || synthesiaConnected || ltxConnected
      ? providerTitle(activeProvider)
      : "No provider";
  const accountLabel = labelByProvider[activeProvider];
  const shortModel = modelName(model).replace("Grok Imagine Video", "Imagine Video");

  // Generations / tasks summary (scoped to active chat)
  const totalJobs = jobs.length;
  const activeJobs = jobs.filter(
    (j) =>
      j.state === "Queued" ||
      j.state === "Generating" ||
      j.state === "Uploading",
  ).length;
  const failedJobs = jobs.filter((j) => j.state === "Failed").length;
  const doneJobs = totalJobs - activeJobs - failedJobs;

  // Selected model usage in the active chat
  const usageJobs = jobs.filter((j) => j.model === model);
  const totalSeconds = usageJobs.reduce((sum, j) => sum + (j.duration || 0), 0);
  const spent = usageJobs.reduce((sum, j) => sum + estimateCost(j), 0);
  const nextCost = estimateCost({
    id: "",
    model,
    duration,
    resolution,
    state: "",
    created: 0,
  });
  const budgetRef = 10; // Soft reference scale for the progress bar
  const usagePct = Math.min(100, Math.round((spent / budgetRef) * 100));
  const hasUsage = usageJobs.length > 0;

  const level = storage && storageLevel(storage);
  const storageText =
    storage && `${fmtBytes(storage.used)} / ${fmtBytes(storage.limit)}`;

  const memPct = stats?.memTotal
    ? Math.min(100, Math.round((stats.memUsed / stats.memTotal) * 100))
    : 0;
  const diskPct = stats?.diskTotal
    ? Math.min(100, Math.round((stats.diskUsed / stats.diskTotal) * 100))
    : 0;

  return (
    <aside className="status-rail" aria-label="Provider status and model usage">
      <div className="status-card">
        {/* Section 1: Provider & Account Status */}
        <div className="status-section">
          <div className="status-row">
            <Monitor className="status-icon" />
            <span className="status-main">{providerLabel}</span>
            <span
              className="status-dot"
              data-connected={activeConnected ? "true" : "false"}
            />
            <span className="sr-only">{activeConnected ? "Connected" : "Not connected"}</span>
          </div>
          {activeConnected && (
            <div className="status-row muted">
              <CircleCheck className="status-icon ok" />
              <span className="status-main">{accountLabel || "Connected"}</span>
            </div>
          )}
          {!activeConnected && (
            <div className="status-row muted">
              <CircleDashed className="status-icon" />
              <span className="status-main">Not connected</span>
            </div>
          )}
          <button
            type="button"
            className="status-row status-link"
            onClick={onOpenAccounts}
          >
            <Upload className="status-icon" />
            <span className="status-main">{channelName || "Connect YouTube"}</span>
            <ChevronRight className="status-chevron" />
          </button>
          <button
            type="button"
            className="status-row status-link muted"
            onClick={onOpenProviders}
          >
            <Plus className="status-icon" />
            <span className="status-main">Manage providers</span>
          </button>
        </div>

        {/* Section 2: Active Provider Config */}
        {activeConnected && (
          <div className="status-section">
            <div className="status-row">
              <SlidersHorizontal className="status-icon" />
              <span className="status-main">{shortModel}</span>
              <span className="status-meta">API</span>
            </div>
            <div className="status-row muted">
              <Film className="status-icon" />
              <span className="status-main">
                {aspectRatio} · {duration}s · {resolution}
              </span>
            </div>
            <div className="status-row muted">
              <Settings2 className="status-icon" />
              <span className="status-main">
                Auto-upload: {autoUpload ? "On" : "Off"}
                {frame ? " · Frame" : ""}
              </span>
            </div>
          </div>
        )}

        {/* Section 3: Generations / Tasks */}
        {totalJobs > 0 && (
          <button
            type="button"
            className="status-section status-link-block"
            onClick={onOpenLibrary}
          >
            <div className="status-row spread">
              <span className="status-label">Generations</span>
              <span className="status-value ok">
                {doneJobs}/{totalJobs}
                <ChevronRight className="status-chevron" />
              </span>
            </div>
            <span className="status-sub">
              {activeJobs > 0
                ? `${activeJobs} in progress`
                : failedJobs > 0
                  ? `${failedJobs} failed`
                  : "All done"}
            </span>
          </button>
        )}

        {/* Section 4: Selected Model Usage Header */}
        {hasUsage && activeConnected && (
          <button
            type="button"
            className="status-section status-link-block"
            onClick={onOpenProviders}
          >
            <div className="status-row spread">
              <span className="status-row-inner">
                <img
                  src={providerIcon(activeProvider)}
                  alt=""
                  width={14}
                  height={14}
                  className={
                    activeProvider === "grok"
                      ? "status-provider-img grok-logo"
                      : "status-provider-img"
                  }
                />
                <span className="status-main">
                  {shortModel.replace("Imagine Video ", "Grok ")}
                </span>
              </span>
              <span
                className="status-value"
                data-tone={
                  usagePct >= 85 ? "warn" : usagePct > 0 ? "accent" : "ok"
                }
              >
                ${spent.toFixed(2)}
                <ChevronRight className="status-chevron" />
              </span>
            </div>
          </button>
        )}

        {/* Section 5: Model Usage Progress Bar */}
        {hasUsage && (
          <div className="status-section">
            <div className="status-bar-row">
              <span className="status-bar-label">Usage</span>
              <span className="status-track" aria-hidden="true">
                <span
                  className="status-fill"
                  data-tone={
                    usagePct >= 90
                      ? "danger"
                      : usagePct >= 70
                        ? "warn"
                        : "normal"
                  }
                  style={{ width: `${usagePct}%` }}
                />
              </span>
              <span className="status-bar-value">
                {usageJobs.length} clip{usageJobs.length === 1 ? "" : "s"} ·{" "}
                {totalSeconds}s
              </span>
            </div>
            <span className="status-sub">
              Next clip ≈ ${nextCost.toFixed(2)} est.
            </span>
          </div>
        )}

        {/* Section 6: Cloud Storage */}
        {level && storageText && (
          <div className="status-section">
            <div className="status-bar-row">
              <span className="status-bar-label">Storage</span>
              <span
                className="status-track"
                role="meter"
                aria-label="Cloud storage used"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(level.percent)}
                aria-valuetext={storageText}
              >
                <span
                  className="status-fill"
                  data-tone={level.tone}
                  style={{ width: `${level.percent}%` }}
                />
              </span>
              <span className="status-bar-value">{storageText}</span>
            </div>
            <span className="status-sub">
              {cloudFull ? cloudFullNote(unsaved) : `${fmtBytes(level.left)} left`}
            </span>
          </div>
        )}

        {/* Section 7: System Resources */}
        {stats && (
          <div className="status-section status-sys">
            <div className="status-bar-row">
              <span className="status-bar-label">CPU</span>
              <span className="status-track" aria-hidden="true">
                <span
                  className="status-fill"
                  data-tone={stats.cpu >= 90 ? "danger" : "normal"}
                  style={{ width: `${stats.cpu}%` }}
                />
              </span>
              <span className="status-bar-value">{stats.cpu}%</span>
            </div>
            <div className="status-bar-row">
              <span className="status-bar-label">Memory</span>
              <span className="status-track" aria-hidden="true">
                <span
                  className="status-fill"
                  data-tone={memPct >= 90 ? "danger" : "normal"}
                  style={{ width: `${memPct}%` }}
                />
              </span>
              <span className="status-bar-value">
                {fmtBytes(stats.memUsed)} / {fmtBytes(stats.memTotal)}
              </span>
            </div>
            {stats.diskTotal > 0 && (
              <div className="status-bar-row">
                <span className="status-bar-label">Disk</span>
                <span className="status-track" aria-hidden="true">
                  <span
                    className="status-fill"
                    data-tone={diskPct >= 90 ? "danger" : "normal"}
                    style={{ width: `${diskPct}%` }}
                  />
                </span>
                <span
                  className="status-bar-value"
                  data-tone={diskPct >= 90 ? "danger" : undefined}
                >
                  {fmtBytes(stats.diskUsed)} / {fmtBytes(stats.diskTotal)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
