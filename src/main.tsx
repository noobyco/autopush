import { useRef, useId, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Sparkles,
  Layers3,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Archive,
  ArchiveRestore,
  UsersRound,
  Check,
  Unlink,
  Clapperboard,
  Library,
  Shuffle,
  Bookmark,
  BookmarkCheck,
  Trash2,
  FolderOpen,
  Play,
  Pause,
  RotateCw,
  Upload,
  ExternalLink,
  Clock3,
  Ratio,
  ScanLine,
  Plus,
  ArrowRight,
  AudioLines,
  X,
  ListVideo,
  KeyRound,
  ImagePlus,
  Settings,
  ArrowUp,
  BookOpen,
  ChevronUp,
  Cloud,
  LogOut,
  Eye,
  EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Empty, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import "./index.css";
import "./studio.css";
import mark from "./assets/logo.png";

const ideas = [
  "A glowing crystal rocket launching from Mars, trailing a plume of golden fire into a star-filled sky. Cinematic wide shot, slow upward camera tilt.",
  "A tiny glass greenhouse floats above a waterfall at dawn. The camera pushes through its door into a forest of luminous orchids. End on a sparkling drop of dew.",
  "A paper boat sails across a rain puddle. As the camera drops to water level the puddle becomes a vast ocean with folded paper whales. Seamless loop.",
  "A baker cracks a chocolate planet with a silver spoon. A galaxy of tiny glowing stars pours out. Macro lens, soft studio light, crisp ASMR sound.",
  "A glowing koi swims through the reflections on a neon city street at midnight. Low tracking shot, dreamy blue hour, return to the opening frame.",
];
const model = "grok-imagine-video-1.5";
const initial = {
  prompt: "",
  model,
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
type Form = typeof initial;
type Job = Omit<Form, "kids"> & {
  image?: string;
  id: string;
  state: string;
  local?: boolean;
  video?: string;
  created: number;
  error?: string;
  channelName?: string;
  chatId?: string;
  grokName?: string;
  resuming?: boolean;
  uploadStarted?: boolean;
};
type ChatRecord = {
  id: string;
  title?: string;
  archived?: boolean;
  draft?: Form;
  updated: number;
};
type Snapshot = {
  jobs: Job[];
  paused: boolean;
  secure: boolean;
  googleReady: boolean;
  grok: {
    id: string;
    name: string;
    suffix: string;
    external?: boolean;
    expiresAt?: number | null;
  }[];
  youtube: {
    id: string;
    name: string;
    expiresAt?: number | null;
    external?: boolean;
  }[];
  grokId?: string;
  youtubeId?: string;
  cloudReady?: boolean;
  mailReady?: boolean;
  syncing?: boolean;
  syncError?: string;
  chats?: ChatRecord[];
  saved?: string[];
  activeChat?: string;
  cloud?: { email: string; name: string } | null;
};
declare global {
  interface Window {
    studio: {
      call: (action: string, value?: unknown) => Promise<Snapshot>;
      subscribe: (fn: (s: Snapshot) => void) => () => void;
    };
  }
}
function Youtube() {
  return (
    <svg viewBox="0 0 28 20" aria-hidden="true" className="youtube">
      <rect width="28" height="20" rx="6" fill="#ff3347" />
      <path d="M11 5.7v8.6l7.5-4.3z" fill="white" />
    </svg>
  );
}
function Select({
  label,
  value,
  options,
  onChange,
  icon,
}: {
  label: string;
  value: string | number;
  options: string[][];
  onChange: (v: string) => void;
  icon?: ReactNode;
}) {
  const inputId = useId();
  return (
    <Field>
      <FieldLabel htmlFor={inputId}>
        {icon}
        {label}
      </FieldLabel>
      <NativeSelect
        id={inputId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </NativeSelect>
    </Field>
  );
}
function load<T>(key: string, defaultValue: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? defaultValue;
  } catch {
    return defaultValue;
  }
}
function Clip({ job }: { job: Job }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (!video.hasAttribute("src"))
          video.src = "clip://" + job.id + "/video.mp4";
      } else {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [job.id]);
  return (
    <video
      ref={ref}
      controls
      loop
      playsInline
      preload="metadata"
      aria-label={job.title}
      onPlay={(e) =>
        document.querySelectorAll("video").forEach((v) => {
          if (v !== e.currentTarget) v.pause();
        })
      }
    />
  );
}
function SecretField({
  id,
  label,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupInput
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}
function App() {
  const [frame, setFrame] = useState<{
    file: File;
    url: string;
    ratio: string;
  }>();
  useEffect(
    () => () => {
      if (frame) URL.revokeObjectURL(frame.url);
    },
    [frame],
  );
  async function chooseFrame(file?: File) {
    if (!file) return;
    setError("");
    if (
      !["image/jpeg", "image/png"].includes(file.type) ||
      file.size > 4194304
    ) {
      setError("Select a JPEG or PNG up to 4 MB.");
      return;
    }
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try {
      await img.decode();
      const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
      const d = gcd(img.width, img.height);
      setFrame({
        file,
        url: img.src,
        ratio: img.width / d + ":" + img.height / d,
      });
    } catch {
      URL.revokeObjectURL(img.src);
      setError("Could not read that image.");
    }
  }
  const [data, setData] = useState<Snapshot>({
    jobs: [],
    paused: false,
    grok: [],
    youtube: [],
    secure: false,
    googleReady: false,
    cloudReady: false,
    cloud: null,
  });
  const [tab, setTab] = useState("Studio"),
    [modal, setModal] = useState(""),
    [error, setError] = useState(""),
    [secret, setSecret] = useState(""),
    [nickname, setNickname] = useState(""),
    [removing, setRemoving] = useState(""),
    [adding, setAdding] = useState(false),
    [term, setTerm] = useState("never"),
    [connecting, setConnecting] = useState(false),
    [busy, setBusy] = useState(false);
  type Chat = ChatRecord;
  const [activeId, setActiveId] = useState(
    () => localStorage.getItem("activeChat") || "legacy",
  );
  const [records, setRecords] = useState<Chat[]>(() => load("chatRecords", []));
  const [password, setPassword] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [authPage, setAuthPage] = useState<
    "signin" | "signup" | "forgot" | "reset"
  >("signin");
  const [panel, setPanel] = useState(true);
  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState("");
  const [rename, setRename] = useState("");
  const [form, setForm] = useState<Form>(() => ({
    ...initial,
    ...(records.find((c) => c.id === activeId)?.draft ??
      (activeId === "legacy" ? load("draft", {}) : {})),
    auto: false,
  }));
  const groups = new Map<string, Job[]>();
  for (const j of data.jobs) {
    const id = j.chatId || "legacy";
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(j);
  }
  const thread = [...(groups.get(activeId) || [])].reverse();
  const chats = new Map(records.map((c) => [c.id, c]));
  for (const [id, jobs] of groups)
    if (!chats.has(id)) chats.set(id, { id, updated: jobs[0].created });
  if (!chats.has(activeId))
    chats.set(activeId, { id: activeId, updated: Date.now() });
  function titleOf(c: Chat) {
    return (
      c.title ||
      groups.get(c.id)?.at(-1)?.prompt.slice(0, 80) ||
      c.draft?.prompt.trim().slice(0, 80) ||
      "New chat"
    );
  }
  function persistWorkspace(
    next: Chat[],
    nextSaved = saved,
    nextActive = activeId,
  ) {
    localStorage.setItem("chatRecords", JSON.stringify(next));
    localStorage.setItem("saved", JSON.stringify(nextSaved));
    localStorage.setItem("activeChat", nextActive);
    void window.studio.call("workspace", {
      chats: next,
      saved: nextSaved,
      activeChat: nextActive,
    });
  }
  function saveChat(id: string, patch: Partial<Chat>) {
    setRecords((prev) => {
      const current = prev.find((r) => r.id === id) ||
        chats.get(id) || { id, updated: Date.now() };
      const next = [
        ...prev.filter((r) => r.id !== id),
        { ...current, ...patch },
      ];
      persistWorkspace(next);
      return next;
    });
  }
  function selectChat(id: string) {
    if (id !== activeId) {
      saveChat(activeId, {
        draft: { ...form, auto: false },
        updated: Date.now(),
      });
      setActiveId(id);
      localStorage.setItem("activeChat", id);
      setForm({ ...initial, ...chats.get(id)?.draft, auto: false });
      setFrame(undefined);
    }
    setEditing("");
    setSearch("");
    setArchived(false);
    show();
  }
  function newChat() {
    if (
      !thread.length &&
      !form.prompt.trim() &&
      !chats.get(activeId)?.title &&
      !frame
    ) {
      selectChat(activeId);
      return;
    }
    selectChat(crypto.randomUUID());
  }
  const visibleChats = [...chats.values()]
    .filter(
      (c) =>
        !!c.archived === archived &&
        [titleOf(c), ...(groups.get(c.id) || []).map((j) => j.prompt)].some(
          (t) => t.toLowerCase().includes(search.toLowerCase()),
        ),
    )
    .sort(
      (a, b) =>
        Math.max(b.updated, groups.get(b.id)?.[0]?.created || 0) -
        Math.max(a.updated, groups.get(a.id)?.[0]?.created || 0),
    );
  function closeSidebar() {
    if (modal === "Chat history") show();
    else setPanel(false);
  }
  const sidebar = (
    <div className="history">
      <div className="row">
        <Button variant="outline" aria-label="Start new chat" onClick={newChat}>
          <Plus />
          New chat
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Close chat sidebar"
          onClick={closeSidebar}
        >
          <PanelLeftClose />
        </Button>
      </div>
      <Input
        aria-label="Search chats"
        placeholder="Search chats"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="row">
        <strong>{archived ? "Archived" : "Chats"}</strong>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setArchived(!archived);
            setEditing("");
          }}
        >
          {archived ? "Back" : "Archived"}
        </Button>
      </div>
      <div className="history-list">
        {!visibleChats.length && <p>No chats found</p>}
        {visibleChats.map((c) =>
          editing === c.id ? (
            <form
              key={c.id}
              onSubmit={(e) => {
                e.preventDefault();
                saveChat(c.id, { title: rename.trim() });
                setEditing("");
              }}
            >
              <Input
                autoFocus
                aria-label="Chat name"
                maxLength={80}
                value={rename}
                onChange={(e) => setRename(e.target.value)}
              />
              <Button size="sm" type="submit">
                Save
              </Button>
              <Button
                size="sm"
                type="button"
                variant="ghost"
                onClick={() => setEditing("")}
              >
                Cancel
              </Button>
            </form>
          ) : (
            <div
              className="chat-item"
              key={c.id}
              data-active={activeId === c.id}
            >
              <button
                title={titleOf(c)}
                className="chat-name"
                onClick={() => {
                  if (c.archived) saveChat(c.id, { archived: false });
                  selectChat(c.id);
                }}
              >
                {titleOf(c)}
              </button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Rename chat"
                onClick={() => {
                  setEditing(c.id);
                  setRename(titleOf(c));
                }}
              >
                <Pencil />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={archived ? "Restore chat" : "Archive chat"}
                onClick={() => {
                  saveChat(c.id, { archived: !archived });
                  if (c.id === activeId && !archived)
                    selectChat(crypto.randomUUID());
                }}
              >
                {archived ? <ArchiveRestore /> : <Archive />}
              </Button>
            </div>
          ),
        )}
      </div>
      <div className="account-dock">
        <Button variant="ghost" onClick={() => go("Settings")}>
          <Settings />
          My settings
        </Button>
        <button
          type="button"
          className="account-chip"
          onClick={() => show("AutoPush account")}
        >
          <span className="avatar" aria-hidden="true">
            {(data.cloud?.name || "A").slice(0, 1).toUpperCase()}
          </span>
          <span className="who">
            <strong>{data.cloud?.name || "Sign in"}</strong>
            <small>
              {data.syncing
                ? "Saving to cloud…"
                : data.cloud
                  ? "Cloud backup"
                  : "Save your library"}
            </small>
          </span>
          <ChevronUp />
        </button>
      </div>
    </div>
  );
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [tab, thread.at(-1)?.id, thread.at(-1)?.state]);
  const [saved, setSaved] = useState<string[]>(() => load("saved", []));
  const [limit, setLimit] = useState(30);
  const [query, setQuery] = useState(""),
    [selected, setSelected] = useState<Job>();
  const update = (v: Partial<Form>) => setForm((prev) => ({ ...prev, ...v }));
  const show = (name = "") => {
    setError("");
    setSecret("");
    setNickname("");
    setPassword("");
    setAccountEmail("");
    setResetCode("");
    setAuthPage("signin");
    setRemoving("");
    setAdding(false);
    setTerm("never");
    setModal(name);
  };
  const go = (name: string) => {
    if (name === "Library" && tab === "Library") return;
    show();
    setLimit(30);
    setTab(name);
    setQuery("");
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const off = window.studio.subscribe(setData);
    window.studio.call("load").then((state) => {
      setData(state);
      const chats = state.chats?.length ? state.chats : load("chatRecords", []);
      const prompts = state.saved?.length ? state.saved : load("saved", []);
      const active =
        state.activeChat || localStorage.getItem("activeChat") || "legacy";
      setRecords(chats);
      setSaved(prompts);
      setActiveId(active);
      void window.studio.call("workspace", {
        chats,
        saved: prompts,
        activeChat: active,
      });
      if (!localStorage.getItem("onboarded")) {
        localStorage.setItem("onboarded", "1");
        if (!state.grok.length && !state.youtube.length) show("Accounts");
      }
    });
    return off;
  }, []);
  const cloudId = data.cloud?.email || "";
  useEffect(() => {
    if (!cloudId) return;
    setRecords(data.chats || []);
    setSaved(data.saved || []);
    if (data.activeChat) {
      setActiveId(data.activeChat);
      localStorage.setItem("activeChat", data.activeChat);
    }
    if (data.chats)
      localStorage.setItem("chatRecords", JSON.stringify(data.chats));
    if (data.saved) localStorage.setItem("saved", JSON.stringify(data.saved));
  }, [cloudId, data.jobs.length, data.chats?.length, data.saved?.length]);
  useEffect(() => {
    const id = setTimeout(
      () =>
        saveChat(activeId, {
          draft: { ...form, auto: false },
          updated: Date.now(),
        }),
      250,
    );
    return () => clearTimeout(id);
  }, [activeId, form]);
  async function call(action: string, value?: unknown, done?: () => void) {
    setBusy(true);
    if (action === "connect") setConnecting(true);
    setError("");
    try {
      const next = await window.studio.call(action, value);
      if (next) setData(next);
      if (
        next &&
        (action === "login" ||
          action === "register" ||
          action === "sync" ||
          action === "logout")
      ) {
        setRecords(next.chats || []);
        setSaved(next.saved || []);
        setActiveId(next.activeChat || "legacy");
        localStorage.setItem("chatRecords", JSON.stringify(next.chats || []));
        localStorage.setItem("saved", JSON.stringify(next.saved || []));
        localStorage.setItem("activeChat", next.activeChat || "legacy");
      }
      done?.();
    } catch (e) {
      setError(String(e).split("Error: ").pop()!);
    } finally {
      setBusy(false);
      if (action === "connect") setConnecting(false);
    }
  }
  const count = form.prompt.split(/\n\s*\n/).filter((s) => s.trim()).length;
  const price = (
    count *
    form.duration *
    ((form.model === model
      ? { "480p": 0.08, "720p": 0.14, "1080p": 0.25 }
      : { "480p": 0.02, "720p": 0.03, "1080p": 0.14 })[form.resolution] || 0)
  ).toFixed(2);
  const pending = data.jobs.filter((j) =>
    ["Generating", "Queued", "Uploading"].includes(j.state),
  );
  const library = tab === "Library";
  const results = data.jobs.filter(
    (j) =>
      (library ? j.local : !["Uploaded", "Ready"].includes(j.state)) &&
      [j.prompt, j.state, j.title]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const isSaved = saved.includes(form.prompt);
  function toggleSave(p: string) {
    const next = saved.includes(p)
      ? saved.filter((item) => item !== p)
      : [p, ...saved];
    setSaved(next);
    persistWorkspace(records, next);
  }
  const ratio = frame?.ratio || form.aspect_ratio;
  async function enqueue() {
    const image = frame && {
      bytes: new Uint8Array(await frame.file.arrayBuffer()),
      type: frame.file.type,
      ratio,
    };
    await call(
      "enqueue",
      { ...payload, chatId: activeId, frame: image },
      () => {
        show();
        update({ prompt: "" });
        setFrame(undefined);
      },
    );
  }
  const notice = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );
  const grok = data.grok.find((p) => p.id === data.grokId);
  const channel = data.youtube.find((p) => p.id === data.youtubeId);
  const profileLabel = (
    p: { name: string; id: string; suffix?: string },
    provider: string,
  ) =>
    p.name +
    (provider === "youtube"
      ? " · " + p.id.slice(-6)
      : p.suffix
        ? " · ••••" + p.suffix
        : "");
  function accountPicker(provider: "grok" | "youtube") {
    const items = data[provider];
    const active = provider === "grok" ? grok : channel;
    if (!active) return null;
    const label = provider === "grok" ? "Grok account" : "YouTube channel";

    return (
      <div className="picker">
        <Select
          label={label}
          icon={provider === "grok" ? <KeyRound /> : <Youtube />}
          value={active.id}
          options={items.map((p) => [p.id, profileLabel(p, provider)])}
          onChange={(id) => {
            setRemoving("");
            void call("switch", { provider, id });
          }}
        />
      </div>
    );
  }
  const durationField = (
    <Select
      label="Auto sign-out for new accounts"
      value={term}
      options={[
        ["1", "After 1 day"],
        ["3", "After 3 days"],
        ["7", "After 1 week"],
        ["14", "After 2 weeks"],
        ["month", "After 1 month"],
        ["never", "Never"],
      ]}
      onChange={setTerm}
    />
  );
  function begin(view: boolean) {
    setError("");
    setRemoving("");
    setSecret("");
    setNickname("");
    setAdding(view);
  }
  const accountPanel = adding ? (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void call("key", { name: nickname, key: secret, term }, () =>
          begin(false),
        );
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="key">xAI API key</FieldLabel>
          <Input
            id="key"
            autoFocus
            type="password"
            autoComplete="off"
            placeholder="xai-…"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="nickname">Account name (optional)</FieldLabel>
          <Input
            id="nickname"
            placeholder="Use the name from xAI"
            value={nickname}
            maxLength={48}
            onChange={(e) => setNickname(e.target.value)}
          />
        </Field>
        {durationField}
        <div className="actions wrap">
          <Button
            type="button"
            disabled={busy}
            variant="ghost"
            onClick={() => begin(false)}
          >
            Back
          </Button>
          <Button type="submit" disabled={busy || !secret.trim()}>
            {busy ? "Connecting…" : "Connect Grok"}
          </Button>
        </div>
      </FieldGroup>
    </form>
  ) : (
    <>
      <div className="add-accounts">
        <Button
          disabled={busy || !data.secure}
          variant="outline"
          onClick={() => begin(true)}
        >
          <KeyRound />
          Add Grok
        </Button>
        <Button
          disabled={busy || !data.secure || !data.googleReady}
          variant="outline"
          onClick={() => call("connect", { term })}
        >
          <Youtube />
          Add YouTube
        </Button>
      </div>
      {durationField}
      {!data.secure && (
        <p role="alert">
          Unlock your system keyring and restart AutoPush to save accounts.
        </p>
      )}
      {!data.googleReady && (
        <small>YouTube sign-in is unavailable in this build.</small>
      )}
      {connecting && (
        <p role="status">
          Choose a channel in your browser to finish signing in.
        </p>
      )}
      {(["grok", "youtube"] as const).map(
        (provider) =>
          data[provider].length > 0 && (
            <section key={provider} className="connections">
              <h3>{provider === "grok" ? "Grok" : "YouTube"}</h3>
              {data[provider].map((item) => {
                const active =
                  item.id ===
                  (provider === "grok" ? data.grokId : data.youtubeId);
                const current = { provider, id: item.id };
                return (
                  <div className="connection" key={item.id}>
                    <button
                      type="button"
                      className="identity"
                      disabled={busy}
                      aria-pressed={active}
                      onClick={() => {
                        setRemoving("");
                        void call("switch", current);
                      }}
                    >
                      <span>
                        <strong>{profileLabel(item, provider)}</strong>
                        <small>
                          {item.external
                            ? "From XAI_API_KEY"
                            : item.expiresAt
                              ? "Until " +
                                new Date(item.expiresAt).toLocaleString(
                                  undefined,
                                  { dateStyle: "medium", timeStyle: "short" },
                                )
                              : "No expiry"}
                        </small>
                      </span>
                      {active && <Check aria-label="Selected" />}
                    </button>
                    {!item.external && (
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        aria-label={"Disconnect " + item.name}
                        onClick={() =>
                          setRemoving(removing === item.id ? "" : item.id)
                        }
                      >
                        <Unlink />
                      </Button>
                    )}
                    {removing === item.id && (
                      <div className="row removal">
                        <Button variant="ghost" onClick={() => setRemoving("")}>
                          Cancel
                        </Button>
                        <Button
                          variant="destructive"
                          disabled={busy}
                          onClick={() =>
                            call("disconnect", current, () => {
                              setRemoving("");
                              if (
                                provider === "youtube" &&
                                data.youtube.length === 1
                              )
                                update({ auto: false });
                            })
                          }
                        >
                          Confirm removal
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          ),
      )}
    </>
  );
  const publishing = (
    <FieldGroup>
      {!channel ? (
        <>
          {durationField}
          <Button
            disabled={busy || !data.googleReady || !data.secure}
            variant="outline"
            onClick={() => call("connect", { term })}
          >
            <Youtube />
            {connecting ? "Waiting for Google…" : "Connect YouTube"}
          </Button>
          {!data.googleReady && (
            <small>YouTube sign-in is unavailable in this build.</small>
          )}
        </>
      ) : (
        <>
          {accountPicker("youtube")}
          <small>AI disclosure included</small>
          <Field>
            <FieldLabel htmlFor="title">Video title</FieldLabel>
            <Input
              id="title"
              maxLength={100}
              placeholder="Use prompt or add {n} for numbering"
              value={form.title}
              onChange={(e) => update({ title: e.target.value })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="desc">Description & hashtags</FieldLabel>
            <Textarea
              id="desc"
              value={form.description}
              onChange={(e) => update({ description: e.target.value })}
            />
          </Field>
          <div className="pair">
            <Select
              label="Visibility"
              value={form.visibility}
              options={["private", "unlisted", "public", "scheduled"].map(
                (v) => [v, v[0].toUpperCase() + v.slice(1)],
              )}
              onChange={(visibility) => update({ visibility })}
            />
            <Select
              label="Made for kids?"
              value={form.kids}
              options={[
                ["", "Choose audience"],
                ["yes", "Yes"],
                ["no", "No"],
              ]}
              onChange={(kids) => update({ kids })}
            />
          </div>
          {form.visibility === "scheduled" && (
            <>
              <Field>
                <FieldLabel htmlFor="publish">
                  Publish publicly at (local time)
                </FieldLabel>
                <Input
                  id="publish"
                  type="datetime-local"
                  value={form.when}
                  onChange={(e) => update({ when: e.target.value })}
                />
              </Field>
              {count > 1 && modal !== "Upload video" && (
                <Select
                  label="Space uploads by"
                  value={form.interval}
                  options={[
                    [60, "1 hour"],
                    [180, "3 hours"],
                    [720, "12 hours"],
                    [1440, "1 day"],
                  ].map(([v, l]) => [String(v), String(l)])}
                  onChange={(v) => update({ interval: +v })}
                />
              )}
            </>
          )}
        </>
      )}
    </FieldGroup>
  );
  const payload = {
    ...form,
    channel: data.youtubeId,
    grokId: data.grokId,
    kids: form.kids ? form.kids === "yes" : null,
  };
  const savedList = !saved.length ? (
    <p>Use the bookmark button in the prompt editor to save a favorite.</p>
  ) : (
    saved.map((p) => (
      <div className="row" key={p}>
        <button
          className="saved"
          onClick={() => {
            update({ prompt: p });
            go("Studio");
          }}
        >
          {p}
        </button>
        <Button
          variant="ghost"
          aria-label="Remove prompt"
          onClick={() => toggleSave(p)}
        >
          <Trash2 />
        </Button>
      </div>
    ))
  );
  const review = modal === "Confirm generation";
  const output = selected && (
    <video
      controls
      playsInline
      preload="metadata"
      src={"clip://" + selected.id + "/video.mp4"}
    />
  );
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <img src={mark} width={34} height={34} alt="" />
            AutoPush
          </div>
          <nav>
            {[
              ["Studio", Clapperboard],
              ["Queue", Layers3],
              ["Library", Library],
            ].map(([name, Icon]) => (
              <Button
                variant="ghost"
                key={String(name)}
                aria-current={tab === name ? "page" : undefined}
                onClick={() => go(String(name))}
              >
                <Icon />
                {String(name)}
                {name === "Queue" && pending.length > 0 && (
                  <Badge>{pending.length}</Badge>
                )}
              </Button>
            ))}
          </nav>
          <div className="actions">
            <Button
              className="profile"
              aria-label="Accounts"
              title={grok?.name || "Accounts"}
              variant="outline"
              onClick={() => show("Accounts")}
            >
              <UsersRound />
              <span>{grok?.name || "Accounts"}</span>
            </Button>
          </div>
        </div>
      </header>
      <main
        className={tab === "Studio" ? "workspace" : library ? "library" : ""}
      >
        {tab === "Settings" ? (
          <section className="settings">
            <h1>Settings</h1>
            <div className="row">
              <h2>
                <UsersRound />
                Accounts
              </h2>
              <Button variant="outline" onClick={() => show("Accounts")}>
                Manage accounts
              </Button>
            </div>
            {grok && accountPicker("grok")}
            {channel && accountPicker("youtube")}
            <h2>
              <Bookmark />
              Saved prompts
            </h2>
            {savedList}
          </section>
        ) : tab === "Studio" ? (
          <>
            <div className={panel ? "rail" : "rail collapsed"}>
              {panel ? (
                sidebar
              ) : (
                <>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Open chat sidebar"
                    onClick={() => setPanel(true)}
                  >
                    <PanelLeftOpen />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Start new chat"
                    onClick={newChat}
                  >
                    <Plus />
                  </Button>
                  <div className="rail-end">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Settings"
                      onClick={() => go("Settings")}
                    >
                      <Settings />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="AutoPush account"
                      onClick={() => show("AutoPush account")}
                    >
                      <Cloud />
                    </Button>
                  </div>
                </>
              )}
            </div>
            <div className="chat">
              <div className="row chat-header">
                <Button
                  className="chat-toggle"
                  variant="ghost"
                  size="icon"
                  aria-label="Chat history"
                  onClick={() => show("Chat history")}
                >
                  <PanelLeft />
                </Button>
                <strong>{titleOf(chats.get(activeId)!)}</strong>
              </div>
              <div className="messages" ref={scroll}>
                <div className="thread">
                  {thread.length === 0 ? (
                    <div className="welcome">
                      <Sparkles />
                      <h1>What would you like to create?</h1>
                      <p>Describe a scene or start with an idea.</p>
                      <div className="inspire">
                        {[
                          "Mars launch",
                          "Floating greenhouse",
                          "Paper ocean",
                        ].map((label, i) => (
                          <Button
                            key={label}
                            variant="outline"
                            onClick={() => update({ prompt: ideas[i] })}
                          >
                            {label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {thread.map((j) => (
                        <div className="exchange" key={j.id}>
                          <div className="bubble">{j.prompt}</div>
                          <div className="reply">
                            <Sparkles />
                            <strong>
                              {j.model.endsWith("lite")
                                ? "Grok Imagine 1.5 Lite"
                                : "Grok Imagine 1.5"}
                            </strong>
                            <Badge variant="secondary">{j.state}</Badge>
                          </div>
                          {j.local && <Clip job={j} />}
                          <small>
                            {j.aspect_ratio} · {j.duration}s · {j.resolution}
                          </small>
                          {j.error && <p className="error">{j.error}</p>}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => go(j.local ? "Library" : "Queue")}
                          >
                            {j.local ? "Open library" : "View queue"}
                            <ArrowRight />
                          </Button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
              <div className="dock">
                <div className="composer">
                  {frame && (
                    <div className="row">
                      <button onClick={() => show("First frame")}>
                        <img width="48" src={frame.url} alt="First frame" />
                      </button>
                      <Button
                        variant="ghost"
                        onClick={() => setFrame(undefined)}
                      >
                        Remove image
                      </Button>
                    </div>
                  )}
                  <Textarea
                    id="prompt"
                    aria-label="Video prompt"
                    placeholder="Describe the video you want to create…"
                    value={form.prompt}
                    onChange={(e) => update({ prompt: e.target.value })}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        document
                          .querySelector<HTMLButtonElement>(".generate")
                          ?.click();
                      }
                    }}
                  />
                  <div className="toolrow">
                    {" "}
                    <input
                      hidden
                      id="frame"
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={(e) => {
                        void chooseFrame(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Add first frame"
                      aria-label="Add first frame"
                      onClick={() => document.getElementById("frame")?.click()}
                    >
                      <ImagePlus />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={!form.prompt.trim()}
                      aria-label={isSaved ? "Unsave prompt" : "Save prompt"}
                      onClick={() => toggleSave(form.prompt)}
                    >
                      {isSaved ? <BookmarkCheck /> : <Bookmark />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => show("Saved prompts")}
                    >
                      <BookOpen />
                      Saved prompts
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Surprise me"
                      title="Surprise me"
                      onClick={() =>
                        update({
                          prompt:
                            ideas[
                              (ideas.indexOf(form.prompt) + 1) % ideas.length
                            ],
                        })
                      }
                    >
                      <Shuffle />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Add another prompt"
                      aria-label="Add another prompt"
                      onClick={() => {
                        update({ prompt: form.prompt.trimEnd() + "\n\n" });
                        document.getElementById("prompt")?.focus();
                      }}
                    >
                      <Plus />
                    </Button>
                    <Button
                      size="sm"
                      variant={form.auto ? "secondary" : "ghost"}
                      onClick={() => show("Publishing")}
                    >
                      <Youtube />
                      {form.auto ? "Auto-upload on" : "Publish"}
                    </Button>
                    <Button
                      aria-label="Generate video"
                      className="generate"
                      disabled={busy || !count || count > 20}
                      onClick={() =>
                        show(grok ? "Confirm generation" : "Accounts")
                      }
                    >
                      <ArrowUp />
                    </Button>
                  </div>
                  <div className="specs">
                    {" "}
                    <Select
                      label="Model"
                      icon={<AudioLines />}
                      value={form.model}
                      options={[
                        [model, "Grok Imagine Video 1.5"],
                        [model + "-lite", "Grok Imagine Video 1.5 Lite"],
                      ]}
                      onChange={(model) => update({ model })}
                    />
                    {frame ? (
                      <Field>
                        <FieldLabel htmlFor="ratio">From image</FieldLabel>
                        <Input id="ratio" value={ratio} readOnly />
                      </Field>
                    ) : (
                      <Select
                        label="Aspect ratio"
                        icon={<Ratio />}
                        value={form.aspect_ratio}
                        options={[
                          ["9:16", "9:16 · Shorts"],
                          ["1:1", "1:1 · Square"],
                          ["16:9", "16:9 · Wide"],
                        ]}
                        onChange={(aspect_ratio) => update({ aspect_ratio })}
                      />
                    )}
                    <Select
                      label="Duration"
                      icon={<Clock3 />}
                      value={form.duration}
                      options={Array.from({ length: 15 }, (_, i) => [
                        String(i + 1),
                        i + 1 + " sec",
                      ])}
                      onChange={(v) => update({ duration: +v })}
                    />
                    <Select
                      label="Resolution"
                      icon={<ScanLine />}
                      value={form.resolution}
                      options={["480p", "720p", "1080p"].map((v) => [v, v])}
                      onChange={(resolution) => update({ resolution })}
                    />
                  </div>
                </div>
                <small className="estimate">
                  {count > 20
                    ? "Maximum 20 prompts"
                    : count
                      ? count +
                        " video" +
                        (count > 1 ? "s" : "") +
                        " · ≈ $" +
                        price
                      : "Enter to send · Shift + Enter for a new line"}
                  {form.auto && " · " + (channel?.name || "Connect YouTube")}
                  {Number(ratio.split(":")[0]) > Number(ratio.split(":")[1]) &&
                    " · Widescreen"}
                </small>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="row">
              <h1>{tab}</h1>
              {library ? (
                <Button onClick={() => go("Studio")}>
                  <Plus />
                  Create video
                </Button>
              ) : (
                <Button variant="outline" onClick={() => call("pause")}>
                  {data.paused ? <Play /> : <Pause />}
                  {data.paused ? "Resume" : "Pause"} queue
                </Button>
              )}
            </div>
            <p>
              {library
                ? "Your locally saved videos."
                : data.paused
                  ? "Paused. Check your API key and channel before resuming."
                  : "One video at a time. Finished videos move to Library."}
            </p>
            <Input
              className="my-6"
              placeholder="Search by title, prompt or status"
              aria-label="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {!results.length && (
              <Empty>
                <ListVideo />
                <EmptyTitle>
                  {query
                    ? "No matches"
                    : library
                      ? "No videos yet"
                      : "Your queue is empty"}
                </EmptyTitle>
                <EmptyDescription>
                  {query
                    ? "Try another search."
                    : "Start with a prompt in Studio."}
                </EmptyDescription>
                <Button variant="outline" onClick={() => go("Studio")}>
                  Open Studio
                  <ArrowRight />
                </Button>
              </Empty>
            )}
            <div className={library ? "reels" : ""}>
              {results.slice(0, limit).map((j) => (
                <article key={j.id}>
                  {library && <Clip job={j} />}
                  <div className="details">
                    <div className="row">
                      <h2>
                        {j.prompt.startsWith(j.title)
                          ? library
                            ? "Generated video"
                            : "Video"
                          : j.title}
                      </h2>
                      <Badge variant="secondary">{j.state}</Badge>
                    </div>
                    <p>{j.prompt}</p>
                    {j.description && j.description !== "#Shorts" && (
                      <p>{j.description}</p>
                    )}
                    <small>
                      {new Date(j.created).toLocaleString()} · {j.aspect_ratio}{" "}
                      · {j.duration}s · {j.resolution}{" "}
                      {j.grokName && " · " + j.grokName}
                      {j.channelName &&
                        " · " + j.channelName + " · " + j.visibility}{" "}
                      {j.when && new Date(j.when).toLocaleString()}
                    </small>
                    {j.error && <p className="error">{j.error}</p>}
                    <div className="actions wrap">
                      {j.local && (
                        <>
                          {!library && (
                            <Button
                              onClick={() => {
                                setSelected(j);
                                show("Video preview");
                              }}
                            >
                              <Play />
                              Play
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            onClick={() => call("show", { id: j.id })}
                          >
                            <FolderOpen />
                            Show file
                          </Button>
                        </>
                      )}
                      {j.video && (
                        <Button
                          variant="outline"
                          onClick={() => call("watch", { id: j.id })}
                        >
                          <ExternalLink />
                          YouTube
                        </Button>
                      )}
                      {j.local &&
                        !j.video &&
                        !j.uploadStarted &&
                        ["Ready", "Failed"].includes(j.state) && (
                          <Button
                            variant="outline"
                            onClick={() => {
                              setSelected(j);
                              update({
                                title: j.title,
                                description: j.description || "#Shorts",
                                visibility: "private",
                                kids: "",
                                auto: false,
                              });
                              show("Upload video");
                            }}
                          >
                            <Upload />
                            Upload
                          </Button>
                        )}
                      {j.state === "Failed" && (j.resuming || j.local) && (
                        <Button
                          variant="outline"
                          onClick={() => call("retry", { id: j.id })}
                        >
                          <RotateCw />
                          Resume
                        </Button>
                      )}
                      {j.state === "Queued" && !j.uploadStarted && (
                        <Button
                          variant="outline"
                          onClick={() => call("cancel", { id: j.id })}
                        >
                          <X />
                          Cancel
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setFrame(undefined);
                          update({
                            prompt: j.prompt,
                            duration: j.duration,
                            model: j.model,
                            aspect_ratio: j.image ? "9:16" : j.aspect_ratio,
                            resolution: j.resolution,
                            auto: false,
                            title: "",
                          });
                          go("Studio");
                        }}
                      >
                        Reuse prompt
                      </Button>
                      {["Ready", "Cancelled", "Failed", "Uploaded"].includes(
                        j.state,
                      ) && (
                        <Button
                          variant="ghost"
                          aria-label="Delete job"
                          onClick={() => {
                            setSelected(j);
                            show("Delete local job?");
                          }}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {results.length > limit && (
              <Button variant="outline" onClick={() => setLimit(limit + 30)}>
                Show more
              </Button>
            )}
          </>
        )}
        {!modal && notice}
      </main>
      <Dialog
        open={!!modal}
        onOpenChange={(v) => {
          if (!v) show();
        }}
      >
        <DialogContent
          showCloseButton={modal !== "Chat history"}
          className={
            modal === "Chat history"
              ? "history-drawer"
              : modal === "Accounts"
                ? "accounts"
                : modal === "AutoPush account"
                  ? "auth"
                  : undefined
          }
        >
          <DialogHeader
            className={
              modal === "AutoPush account"
                ? "items-center text-center"
                : undefined
            }
          >
            <DialogTitle>
              {modal === "Accounts" && adding
                ? "Add Grok"
                : modal === "AutoPush account"
                  ? data.cloud
                    ? "Your account"
                    : {
                        signin: "Sign in",
                        signup: "Create AutoPush account",
                        forgot: "Forgot password",
                        reset: "Reset password",
                      }[authPage]
                  : modal}
            </DialogTitle>
            <DialogDescription
              className={
                modal === "Accounts" ||
                modal === "Chat history" ||
                modal === "AutoPush account"
                  ? "sr-only"
                  : undefined
              }
            >
              {modal === "Accounts"
                ? "Choose how long to keep new accounts signed in. Select a connected account to use it."
                : modal === "Chat history"
                  ? "Open, rename, or archive previous conversations."
                  : modal === "AutoPush account"
                    ? "Sign in with email and password, create an account, or reset a forgotten password."
                    : modal === "Saved prompts"
                      ? "Select a prompt to load it into Studio."
                      : review
                        ? "This submits paid requests to xAI."
                        : selected?.title}
            </DialogDescription>
          </DialogHeader>
          {modal === "Chat history" && sidebar}
          {modal === "Accounts" && accountPanel}
          {modal === "AutoPush account" && (
            <FieldGroup className="auth-form">
              {data.cloud ? (
                <>
                  <p>
                    Signed in as {data.cloud.name} ({data.cloud.email}). Videos,
                    chats and saved prompts sync to UploadThing. Grok keys and
                    YouTube sign-in stay on this computer.
                  </p>
                  {data.syncing && <p>Saving to cloud…</p>}
                  <Button
                    variant="outline"
                    disabled={busy || data.syncing}
                    onClick={() => call("sync")}
                  >
                    <Cloud />
                    Restore from cloud
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      call("logout", undefined, () => {
                        localStorage.removeItem("chatRecords");
                        localStorage.removeItem("saved");
                        localStorage.removeItem("activeChat");
                        localStorage.removeItem("draft");
                        setRecords([]);
                        setSaved([]);
                        setActiveId("legacy");
                        setForm({ ...initial, auto: false });
                        show();
                      })
                    }
                  >
                    <LogOut />
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <div className="auth-hero">
                    <img src={mark} width={56} height={56} alt="" />
                    <p>
                      {authPage === "signin"
                        ? "Welcome back. Sign in to restore your library."
                        : authPage === "signup"
                          ? "Create an AutoPush account to keep videos and chats in the cloud."
                          : authPage === "forgot"
                            ? "Enter the email for your AutoPush account. We will send reset steps."
                            : "Enter the code from your email and choose a new password."}
                    </p>
                    {error && (
                      <p className="error auth-error" role="alert">
                        {error}
                      </p>
                    )}
                  </div>
                  {authPage === "signup" && (
                    <Field>
                      <FieldLabel htmlFor="autopush-name">Name</FieldLabel>
                      <Input
                        id="autopush-name"
                        autoComplete="nickname"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                      />
                    </Field>
                  )}
                  <Field>
                    <FieldLabel htmlFor="autopush-email">Email</FieldLabel>
                    <Input
                      id="autopush-email"
                      type="email"
                      autoComplete="username"
                      value={accountEmail}
                      onChange={(e) => setAccountEmail(e.target.value)}
                    />
                  </Field>
                  {authPage === "reset" && (
                    <Field>
                      <FieldLabel htmlFor="autopush-code">
                        Reset code
                      </FieldLabel>
                      <Input
                        id="autopush-code"
                        autoComplete="one-time-code"
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                      />
                    </Field>
                  )}
                  {authPage !== "forgot" && (
                    <SecretField
                      id="autopush-password"
                      label={authPage === "reset" ? "New password" : "Password"}
                      autoComplete={
                        authPage === "signin"
                          ? "current-password"
                          : "new-password"
                      }
                      value={password}
                      onChange={setPassword}
                    />
                  )}
                  {authPage === "signin" && (
                    <>
                      <Button
                        disabled={busy || !data.cloudReady}
                        onClick={() =>
                          call("login", { email: accountEmail, password }, () =>
                            show(),
                          )
                        }
                      >
                        Sign in
                      </Button>
                      <Separator />
                      <div className="auth-links">
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setError("");
                            setAuthPage("forgot");
                          }}
                        >
                          Forgot password
                        </Button>
                        <Button
                          variant="outline"
                          disabled={!data.cloudReady}
                          onClick={() => {
                            setError("");
                            setAuthPage("signup");
                          }}
                        >
                          Create AutoPush account
                        </Button>
                      </div>
                    </>
                  )}
                  {authPage === "signup" && (
                    <>
                      <Button
                        disabled={busy || !data.cloudReady}
                        onClick={() =>
                          call(
                            "register",
                            {
                              email: accountEmail,
                              password,
                              name: nickname,
                            },
                            () => show(),
                          )
                        }
                      >
                        Create AutoPush account
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setError("");
                          setAuthPage("signin");
                        }}
                      >
                        Back to sign in
                      </Button>
                    </>
                  )}
                  {authPage === "forgot" && (
                    <>
                      <Button
                        disabled={busy || !data.cloudReady}
                        onClick={() =>
                          call("recover", { email: accountEmail }, () => {
                            setError("");
                            setAuthPage("reset");
                          })
                        }
                      >
                        Email reset steps
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setError("");
                          setAuthPage("signin");
                        }}
                      >
                        Back to sign in
                      </Button>
                    </>
                  )}
                  {authPage === "reset" && (
                    <>
                      <Button
                        disabled={busy || !data.cloudReady}
                        onClick={() =>
                          call(
                            "reset",
                            {
                              email: accountEmail,
                              code: resetCode,
                              password,
                            },
                            () => show(),
                          )
                        }
                      >
                        Set new password
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setError("");
                          setAuthPage("signin");
                        }}
                      >
                        Back to sign in
                      </Button>
                    </>
                  )}
                </>
              )}
            </FieldGroup>
          )}
          {modal === "Saved prompts" && savedList}
          {modal === "Publishing" && (
            <>
              {" "}
              <div className="publish">
                <div className="row">
                  <label htmlFor="auto">
                    <Youtube />
                    <span>
                      Auto-upload to YouTube
                      <small>
                        {form.auto
                          ? "Upload each finished video"
                          : "Keep videos in your library for review"}
                      </small>
                    </span>
                  </label>
                  <Switch
                    id="auto"
                    checked={form.auto}
                    onCheckedChange={(auto) => update({ auto })}
                  />
                </div>
                {form.auto && publishing}
              </div>
              <Button onClick={() => show()}>Done</Button>
            </>
          )}
          {modal === "First frame" && (
            <img className="example" src={frame?.url} alt="First frame" />
          )}
          {modal === "Video preview" && output}
          {modal === "Upload video" && (
            <>
              {publishing}
              <Button
                disabled={busy || !channel || !form.kids}
                onClick={() =>
                  call("publish", { ...payload, id: selected?.id }, () =>
                    go("Queue"),
                  )
                }
              >
                Upload · {form.visibility}
              </Button>
            </>
          )}
          {modal === "Delete local job?" && (
            <>
              <p>
                This removes the job and local video permanently. YouTube
                uploads will stay online.
              </p>
              <Button
                variant="destructive"
                onClick={() =>
                  call("delete", { id: selected?.id }, () => show())
                }
              >
                Delete locally
              </Button>
            </>
          )}
          {review && (
            <>
              {grok && <p>Grok account · {profileLabel(grok, "grok")}</p>}
              <strong>
                {count} × {form.duration}s · {form.resolution} · {ratio} · ≈ $
                {price}
              </strong>
              {frame && (
                <p>
                  Send {frame.file.name} to xAI as the first frame of each
                  video.
                </p>
              )}
              <p>
                Estimated output cost. Provider pricing and additional charges
                may vary.
              </p>
              <p>
                {form.auto
                  ? "Auto-upload to " +
                    (channel
                      ? profileLabel(channel, "youtube")
                      : "unconnected channel") +
                    " · " +
                    form.visibility +
                    (form.visibility === "scheduled" ? " " + form.when : "")
                  : "Save locally for review"}
              </p>
              {form.auto && (!form.kids || !channel) && (
                <p className="error">
                  Connect a channel and select an audience first.
                </p>
              )}
              <Button
                disabled={busy || (form.auto && (!channel || !form.kids))}
                onClick={enqueue}
              >
                Confirm & queue
              </Button>
            </>
          )}
          {modal && modal !== "AutoPush account" && notice}
        </DialogContent>
      </Dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
