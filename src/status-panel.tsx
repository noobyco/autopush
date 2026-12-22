import { useId, type ReactNode } from "react";
import { ChevronRight, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listPrice, providers, secondsFor } from "../desktop/models.mjs";
import { modelName, modelProvider, ProviderIcon } from "./model-picker";
import { NotShared, type ProviderCheck } from "./provider-facts";
import { spending, usd } from "./spending";
import {
  cloudFullNote,
  fmtBytes,
  storageLevel,
  type StorageUsage,
} from "./storage-usage";
import type { Form, Job } from "./video-job";
import "./status-panel.css";

function Section({
  title,
  link,
  children,
}: {
  title: string;
  link?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="status-section" aria-labelledby={id}>
      <header>
        <h2 id={id}>{title}</h2>
        {link}
      </header>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="status-row">
      <span>{label}</span>
      <strong>{children}</strong>
    </div>
  );
}

function Alert({
  tone,
  children,
}: {
  tone: "warn" | "danger";
  children: ReactNode;
}) {
  return (
    <div className="status-alert" data-tone={tone}>
      <TriangleAlert aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

const activeStates = ["Uploading", "Generating", "Queued"];

function Now({
  jobs,
  others,
  paused,
}: {
  jobs: Job[];
  others: number;
  paused: boolean;
}) {
  const counts = [
    ["Uploading", "uploading"],
    ["Generating", "generating"],
    ["Queued", paused ? "paused" : "waiting"],
    ["Failed", "failed"],
  ]
    .map(([state, label]) => ({
      state,
      label,
      count: jobs.filter((job) => job.state === state).length,
    }))
    .filter(({ count }) => count);
  return (
    <>
      {counts.map(({ state, label, count }) => (
        <div className="status-count" key={state} data-state={state}>
          <i aria-hidden="true" />
          {count} {label}
        </div>
      ))}
      {others > 0 && <p>{others} unfinished in other chats</p>}
      {!counts.length && !others && <p>Nothing running</p>}
    </>
  );
}

export function StatusPanel({
  form,
  ratio,
  fromImage,
  account,
  check,
  channel,
  storage,
  unsaved = 0,
  cloudFull = false,
  lowDisk,
  jobs,
  chatJobs,
  paused,
  onOpenProviders,
  onOpenLibrary,
}: {
  form: Form;
  ratio: string;
  fromImage: boolean;
  account?: string;
  check?: ProviderCheck;
  channel?: string;
  storage?: StorageUsage | null;
  unsaved?: number;
  cloudFull?: boolean;
  lowDisk?: number;
  jobs: Job[];
  chatJobs: Job[];
  paused: boolean;
  onOpenProviders: () => void;
  onOpenLibrary: () => void;
}) {
  const provider = modelProvider(form.model);
  const { title, hidden } = providers[provider];
  const hasLength = secondsFor(form.model, form.resolution).length > 0;
  const price = listPrice(form);
  const others = jobs.filter(
    (job) => activeStates.includes(job.state) && !chatJobs.includes(job),
  ).length;

  const chat = spending(chatJobs);
  const total = spending(jobs).charged ?? 0;
  const credits = check?.details?.credits;
  const unshared = !!account && !credits && "cost" in hidden;
  const money = [
    chat.charged !== undefined && (
      <Row key="chat" label="This chat">
        {usd(chat.charged)}
      </Row>
    ),
    chat.estimatedVideos > 0 && (
      <Row
        key="estimated"
        label={
          chat.estimatedVideos +
          (chat.estimatedVideos === 1 ? " video" : " videos") +
          " at list price"
        }
      >
        ≈ {usd(chat.estimated)}
      </Row>
    ),
    total > (chat.charged ?? 0) && (
      <Row key="total" label="All chats">
        {usd(total)}
      </Row>
    ),
    account && credits && (
      <Row key="credits" label={title}>
        {credits}
      </Row>
    ),
    unshared && (
      <NotShared key="unshared" label="Cost" provider={provider} fact="cost" />
    ),
  ].filter(Boolean);

  const level = storage && storageLevel(storage);
  const storageText =
    storage && `${fmtBytes(storage.used)} / ${fmtBytes(storage.limit)}`;

  return (
    <aside className="status-rail" aria-label="Status">
      <div className="status-card">
        <Section
          title="Now"
          link={
            <Button size="xs" variant="ghost" onClick={onOpenLibrary}>
              Library
              <ChevronRight />
            </Button>
          }
        >
          <Now jobs={chatJobs} others={others} paused={paused} />
        </Section>

        <Section title="Next video">
          {(!account || check?.rejected) && (
            <Alert tone={account ? "danger" : "warn"}>
              {account
                ? check?.error
                : "Connect a video provider to make videos."}
              <Button size="xs" variant="outline" onClick={onOpenProviders}>
                {account ? "Check key" : "Connect"}
              </Button>
            </Alert>
          )}
          {account && (
            <>
              <div className="status-model">
                <ProviderIcon provider={provider} size={14} />
                <strong>{modelName(form.model)}</strong>
              </div>
              <Row label="Length">
                {hasLength ? form.duration + " sec" : "Set by your script"}
              </Row>
              <Row label="Format">
                {ratio + (fromImage ? " from image" : "")}
                {hasLength && " · " + form.resolution}
              </Row>
              {price !== null && (
                <Row label="List price">≈ {usd(price)}</Row>
              )}
              <Row label={title}>{account === title ? "Connected" : account}</Row>
              <Row label="YouTube">{channel ?? "Not connected"}</Row>
            </>
          )}
        </Section>

        {(account || money.length > 0) && (
          <Section title="Spending">
            {money.length ? money : <p>No cost reported yet</p>}
          </Section>
        )}

        {(level || lowDisk !== undefined) && (
          <Section title="Storage">
            {level && storageText && (
              <>
                <Row label="Cloud">{storageText}</Row>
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
                {cloudFull ? (
                  <Alert tone="danger">{cloudFullNote(unsaved)}</Alert>
                ) : (
                  <p>{fmtBytes(level.left)} left</p>
                )}
              </>
            )}
            {lowDisk !== undefined && (
              <Alert tone="danger">
                This computer has only {fmtBytes(lowDisk)} free. New videos may
                not be saved.
              </Alert>
            )}
          </Section>
        )}
      </div>
    </aside>
  );
}
