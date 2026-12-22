import { useState, type KeyboardEvent } from "react";
import { Switch } from "@/components/ui/switch";
import { Select } from "@/components/ui/select";

const defaults = {
  automatic: true,
  notify: false,
  confirmArchive: true,
  suggestions: true,
  send: "enter",
  clock: "system",
};
type General = typeof defaults;
const key = "autopush.general";
export function useGeneral() {
  const [values, set] = useState<General>(() => {
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(key) || "{}") };
    } catch {
      return defaults;
    }
  });
  function change(patch: Partial<General>) {
    const next = { ...values, ...patch };
    localStorage.setItem(key, JSON.stringify(next));
    set(next);
  }
  return { values, change };
}
export const modifier = navigator.platform.startsWith("Mac") ? "⌘" : "Ctrl";
export function isSendKey(e: KeyboardEvent, send: string) {
  const modified = modifier === "⌘" ? e.metaKey : e.ctrlKey;
  return (
    e.key === "Enter" &&
    !e.shiftKey &&
    !e.altKey &&
    (send === "enter" ? !e.ctrlKey && !e.metaKey : modified) &&
    !e.nativeEvent.isComposing
  );
}
export function GeneralSettings({
  values,
  change,
}: ReturnType<typeof useGeneral>) {
  function toggle(
    field: "automatic" | "notify" | "confirmArchive" | "suggestions",
    label: string,
    hint: string,
  ) {
    return (
      <div className="pref-row">
        <div>
          <strong>{label}</strong>
          <p>{hint}</p>
        </div>
        <Switch
          aria-label={label}
          checked={values[field]}
          onCheckedChange={(value) => change({ [field]: value })}
        />
      </div>
    );
  }
  return (
    <>
      <h2>Studio</h2>
      <div className="pref-row">
        <div>
          <strong>Send shortcut</strong>
          <p>
            {values.send === "enter"
              ? "Use Shift + Enter for a new line."
              : "Enter adds a new line."}
          </p>
        </div>
        <Select
          label="Send shortcut"
          value={values.send}
          options={[["enter", "Enter"], ["modifier", modifier + " + Enter"]]}
          onValueChange={(send) => change({ send })}
        />
      </div>
      {toggle(
        "suggestions",
        "Prompt suggestions",
        "Show starter ideas in new chats.",
      )}
      <h2>Notifications</h2>
      {toggle(
        "notify",
        "Desktop notifications",
        "When AutoPush is in the background, notify me when a video is ready, uploaded or fails.",
      )}
      <h2>Confirmations</h2>
      {toggle(
        "confirmArchive",
        "Confirm chat archiving",
        "Require a second click to archive a chat from the sidebar.",
      )}
      <h2>Regional preferences</h2>
      <div className="pref-row">
        <div>
          <strong>Time format</strong>
          <p>Choose how video and scheduled upload times appear.</p>
        </div>
        <Select
          label="Time format"
          value={values.clock}
          options={[["system", "System default"], ["12", "12-hour"], ["24", "24-hour"]]}
          onValueChange={(clock) => change({ clock })}
        />
      </div>
      <h2>Updates</h2>
      {toggle(
        "automatic",
        "Check for updates automatically",
        "Check GitHub at startup and every six hours. You choose when to download and restart.",
      )}
    </>
  );
}
