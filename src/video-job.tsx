import type { CSSProperties, ReactNode } from "react";
import { DotField } from "./dot-field";
import { defaultModel } from "./model-picker";

export const initial = {
  prompt: "",
  // One video for each part of the prompt, with a blank line between them.
  several: false,
  model: defaultModel("grok"),
  duration: 8,
  aspect_ratio: "9:16",
  resolution: "720p",
  auto: false,
  title: "",
  description: "#Shorts",
  visibility: "private",
  kids: "",
  when: "",
  interval: 60,
};
export type Form = typeof initial;
export type Job = Omit<Form, "kids" | "duration" | "resolution"> & {
  // Missing when the provider sets them and does not report them.
  duration?: number;
  resolution?: string;
  // What the provider charged in USD, and who reported it.
  cost?: number;
  costSource?: string;
  sourceId?: string;
  image?: string;
  id: string;
  state: string;
  local?: boolean;
  download?: "pending" | "failed";
  video?: string;
  created: number;
  error?: string;
  channelName?: string;
  chatId?: string;
  grokName?: string;
  resuming?: boolean;
  uploadStarted?: boolean;
};

export function stateLabel(job: Job, paused: boolean) {
  if (job.state !== "Queued") {
    return job.state;
  }
  return paused ? "Paused" : "Waiting";
}

export function ratioStyle(ratio?: string) {
  return { "--ratio": (ratio || "9:16").replace(":", " / ") } as CSSProperties;
}

export function RenderPreview({
  job,
  children,
}: {
  job: Job;
  children: ReactNode;
}) {
  return (
    <div
      className="render-preview"
      role="status"
      style={ratioStyle(job.aspect_ratio)}
    >
      <DotField seed={job.id} />
      <span className="sr-only">{children}</span>
    </div>
  );
}

// Stands in for the player while a backed-up video is not on this computer.
export function ClipDownload({ job }: { job: Job }) {
  if (job.download === "failed") {
    return (
      <p className="clip-missing">
        This video could not be downloaded. Use Restore from cloud to try again.
      </p>
    );
  }
  return <RenderPreview job={job}>Downloading video…</RenderPreview>;
}
