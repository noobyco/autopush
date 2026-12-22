export const SYNC_DELAY = 1200;
export const DRAFT_SYNC_DELAY = 30000;

// Real changes sync shortly after the last one. Draft edits wait for a slower
// tick and never postpone a sync that is already scheduled.
export function createSyncTimer(run) {
  let timer;
  function cancel() {
    clearTimeout(timer);
    timer = undefined;
  }
  return {
    cancel,
    pending: () => timer !== undefined,
    schedule(delay = SYNC_DELAY) {
      if (delay > SYNC_DELAY && timer !== undefined) {
        return;
      }
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        run();
      }, delay);
    },
  };
}

// Everything in the workspace except draft text and its timestamp.
export function workspaceOutline({ chats, saved, activeChat }) {
  return JSON.stringify([
    chats.map(({ draft, updated, ...chat }) => chat),
    saved,
    activeChat,
  ]);
}
