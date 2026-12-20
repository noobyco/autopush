import { useState, type ReactNode } from "react";
import { Plus, RefreshCw, Monitor, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { DropdownMenu } from "radix-ui";
type Entry = {
  name: string;
  icon: ReactNode;
  summary: string;
  connected: boolean;
  description: string;
  content: ReactNode;
  status?: string;
  canAdd?: boolean;
  add?: () => void;
};
export function ConnectionSettings({
  kind,
  entries,
  refresh,
  busy,
  onSelect,
  notice,
}: {
  kind: "provider" | "account";
  entries: Entry[];
  refresh: () => Promise<void>;
  busy: boolean;
  onSelect: () => void;
  notice: ReactNode;
}) {
  const [index, select] = useState(0),
    [refreshing, setRefreshing] = useState(false);
  const current = entries[index];
  const addable = entries.filter((entry) => entry.canAdd !== false);
  function pick(i: number) {
    onSelect();
    select(i);
  }
  return (
    <div className="connection-manager">
      <div className="manager-bar">
        <span>
          <Monitor />
          Local device
        </span>
        {addable.length > 0 && <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button size="sm" variant="outline">
              <Plus />
              Add {kind}
              <ChevronDown />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content data-slot="menu-popup" align="end" sideOffset={4} collisionPadding={8}>
              {addable.map((item) => (
                <DropdownMenu.Item
                  data-slot="menu-item"
                  key={item.name}
                  onSelect={() => {
                    pick(entries.indexOf(item));
                    item.add?.();
                  }}
                >
                  {item.icon}
                  {item.name}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>}
        <TooltipButton
          variant="ghost"
          size="icon-sm"
          tooltip={"Refresh " + kind + " status"}
          aria-label={"Refresh " + kind + " status"}
          disabled={busy || refreshing}
          onClick={async () => {
            setRefreshing(true);
            try {
              await refresh();
            } finally {
              setRefreshing(false);
            }
          }}
        >
          <RefreshCw className={refreshing ? "animate-spin" : ""} />
        </TooltipButton>
      </div>
      <div className="manager-box">
        <div className="manager-list">
          {entries.map((entry, i) => (
            <Button
              variant="ghost"
              key={entry.name}
              aria-pressed={index === i}
              onClick={() => pick(i)}
            >
              {entry.icon}
              <span>
                <strong>{entry.name}</strong>
                <small>{entry.summary}</small>
              </span>
              <i data-connected={entry.connected} />
            </Button>
          ))}
        </div>
        <div className="manager-detail" key={current.name}>
          <div className="manager-name">
            {current.icon}
            <h2>{current.name}</h2>
            <small role="status" data-authenticated={current.connected}>
              <i data-connected={current.connected} />
              {current.status ?? (current.connected ? "Connected" : "Not connected")}
            </small>
          </div>
          <p>{current.description}</p>
          {notice}
          {current.content}
        </div>
      </div>
    </div>
  );
}
