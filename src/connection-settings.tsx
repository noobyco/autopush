import { useState, type ReactNode } from "react";
import { Plus, RefreshCw, Monitor, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
type Entry = {
  name: string;
  icon: ReactNode;
  summary: string;
  connected: boolean;
  description: string;
  content: ReactNode;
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
    [adding, setAdding] = useState(false),
    [refreshing, setRefreshing] = useState(false);
  const current = entries[index];
  function pick(i: number) {
    onSelect();
    select(i);
    setAdding(false);
  }
  return (
    <div className="connection-manager">
      <div className="manager-bar">
        <span>
          <Monitor />
          Local device
        </span>
        <Popover open={adding} onOpenChange={setAdding}>
          <PopoverTrigger asChild>
            <Button size="sm" variant="outline">
              <Plus />
              Add {kind}
              <ChevronDown />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56 gap-1 p-1">
            {entries.map((item, i) => (
              <Button
                key={item.name}
                variant="ghost"
                className="justify-start"
                onClick={() => {
                  pick(i);
                  item.add?.();
                }}
              >
                {item.icon}
                {item.name}
              </Button>
            ))}
          </PopoverContent>
        </Popover>
        <Button
          variant="ghost"
          size="icon-sm"
          title={"Refresh " + kind + " status"}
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
        </Button>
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
            <small>
              <i data-connected={current.connected} />
              {current.connected ? "Connected" : "Not connected"}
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
