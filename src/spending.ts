import { listPrice } from "../desktop/models.mjs";
import type { Job } from "./video-job";

export const usd = (value: number) =>
  value > 0 && value < 0.005
    ? "<$0.01"
    : value.toLocaleString("en-US", { style: "currency", currency: "USD" });

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

// Keeps what a provider charged apart from list prices, which are only a guess
// for videos whose cost was never reported.
export function spending(jobs: Job[]) {
  const charged = jobs.flatMap((job) => job.cost ?? []);
  const estimates = jobs
    .filter(
      (job) =>
        job.cost === undefined &&
        !job.sourceId &&
        (job.local || job.download),
    )
    .flatMap((job) => listPrice(job) ?? []);
  return {
    charged: charged.length ? sum(charged) : undefined,
    estimated: sum(estimates),
    estimatedVideos: estimates.length,
  };
}
