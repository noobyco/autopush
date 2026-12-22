// Downloads backed-up videos one at a time. A run ends as soon as it is no
// longer the current one, so nothing is written after signing out or once a
// newer run has started.
export function createDownloads({
  fetchClip,
  isNeeded,
  write,
  onError,
  onChange,
}) {
  const states = new Map();
  let current;
  return {
    state: (id) => states.get(id),
    stop() {
      current = undefined;
      states.clear();
    },
    async start(ids) {
      const run = {};
      current = run;
      states.clear();
      for (const id of ids) {
        states.set(id, "pending");
      }
      for (const id of ids) {
        let failed = false;
        try {
          const bytes = isNeeded(id) ? await fetchClip(id) : null;
          if (current !== run) {
            return;
          }
          // The video may have been deleted during the download.
          if (isNeeded(id)) {
            if (bytes) {
              write(id, bytes);
            } else {
              failed = true;
            }
          }
        } catch (error) {
          if (current !== run) {
            return;
          }
          failed = true;
          // An expired session stops this run.
          onError(error);
          if (current !== run) {
            return;
          }
        }
        if (failed) {
          states.set(id, "failed");
        } else {
          states.delete(id);
        }
        onChange();
      }
    },
  };
}
