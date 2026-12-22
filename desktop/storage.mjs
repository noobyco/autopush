import { existsSync } from "node:fs";

// What is known about the cloud storage of one account. Each account gets a new
// one, so a late response can never change the numbers of another account.
export function createStorage() {
  return {
    // { used, limit } in bytes from the latest response, null if not reported.
    usage: null,
    // Job IDs of videos recorded in the vault and present in the cloud.
    backedUp: new Set(),
    // Job IDs of videos that did not fit, with the most space they failed with.
    waiting: new Map(),
  };
}

function spaceLeft({ usage }) {
  return usage ? usage.limit - usage.used : Infinity;
}

// A video that did not fit is tried again only once there is more space, whether
// something was deleted or the limit was raised.
export function hasRoom(storage, jobId, bytes) {
  const left = spaceLeft(storage);
  return left >= bytes && !(left <= storage.waiting.get(jobId));
}

export function keepWaiting(storage, jobId) {
  const left = spaceLeft(storage);
  const previous = storage.waiting.get(jobId) ?? left;
  storage.waiting.set(jobId, Math.max(left, previous));
}

// A video on this computer without a confirmed copy in the cloud.
export function isUnsaved(storage, job, clipPath) {
  return (
    !!job.local && !storage.backedUp.has(job.id) && existsSync(clipPath(job))
  );
}

// How many videos signing out would destroy without the user having accepted
// that many, or 0 if it can go ahead.
export function signOutLoss(storage, jobs, clipPath, accepted) {
  const lost = jobs.filter((job) => isUnsaved(storage, job, clipPath)).length;
  return lost > (Number.isInteger(accepted) ? accepted : 0) ? lost : 0;
}
