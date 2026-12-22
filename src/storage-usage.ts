export type StorageUsage = { used: number; limit: number };

const videos = (count: number) => (count === 1 ? "1 video" : `${count} videos`);

export function fmtBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 MB";
  }
  const text = (value: number, digits: number) => Number(value.toFixed(digits));
  const mb = bytes / 1024 ** 2;
  const gb = mb / 1024;
  if (gb >= 1) {
    return `${text(gb, gb >= 100 ? 0 : gb >= 10 ? 1 : 2)} GB`;
  }
  return mb >= 1
    ? `${text(mb, 1)} MB`
    : `${Math.max(1, Math.round(mb * 1024))} KB`;
}

// The limit is set by the backend and can drop below what is already used.
export function storageLevel({ used, limit }: StorageUsage) {
  const percent = used < limit ? (used * 100) / limit : 100;
  return {
    percent,
    tone: percent >= 90 ? "danger" : percent >= 70 ? "warn" : "normal",
    left: Math.max(0, limit - used),
  };
}

export function cloudFullNote(unsaved: number) {
  const verb = unsaved === 1 ? "is" : "are";
  return `Cloud full. ${videos(unsaved)} ${verb} only on this computer.`;
}

export function backupNote(unsaved = 0, cloudFull = false) {
  if (cloudFull) {
    return cloudFullNote(unsaved);
  }
  return unsaved
    ? `${videos(unsaved)} not confirmed in the cloud yet`
    : "Cloud sync on · API keys stay local";
}

export function signOutWarning(lost: number) {
  const one = lost === 1;
  return `${videos(lost)} on this computer ${one ? "has" : "have"} no confirmed copy in the cloud. Signing out deletes ${one ? "it" : "them"} permanently.`;
}

export function replaceWarning(owner: string, lost: number) {
  const removal = `This computer holds the library of ${owner}. Signing in with another account removes that library, its API keys and its YouTube connections from this computer.`;
  return lost
    ? `${removal} ${videos(lost)} ${lost === 1 ? "has" : "have"} no confirmed copy in the cloud and will be deleted permanently.`
    : removal;
}

export const signOutAction = (lost: number) =>
  `Delete ${videos(lost)} and sign out`;
