import { Clip } from "./clip-player";
import { About, UpdateBadge, useUpdates } from "./app-updates";
import { GeneralSettings, modifier, useGeneral } from "./general-settings";
import { ConnectionSettings } from "./connection-settings";
import grokIcon from "./assets/providers/grok.svg";
import synthesiaIcon from "./assets/providers/synthesia.svg";
import ltxIcon from "./assets/providers/ltx.svg";
import {
  ModelPicker,
  modelName,
  grokModel,
  type ProviderId,
} from "./model-picker";
import { StatusPanel } from "./status-panel";
import {
  backupNote,
  signOutAction,
  signOutWarning,
  type StorageUsage,
} from "./storage-usage";
import { DotField } from "./dot-field";
import { useCallback, useMemo, useRef, useId, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Sparkles,
  WandSparkles,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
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
  Plus,
  ArrowRight,
  X,
  Search,
  KeyRound,
  Paperclip,
  CircleSlash,
  Settings,
  ArrowUp,
  BookOpen,
  ChevronUp,
  Cloud,
  LogOut,
  Eye,
  EyeOff,
  Orbit,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { Badge } from "@/components/ui/badge";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty";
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
import { Preferences, isSettings } from "./preferences";
import mark from "./assets/logo.png";

const ideas = [
  "A glowing crystal rocket launching from Mars, trailing a plume of golden fire into a star-filled sky. Cinematic wide shot, slow upward camera tilt.",
  "A tiny glass greenhouse floats above a waterfall at dawn. The camera pushes through its door into a forest of luminous orchids. End on a sparkling drop of dew.",
  "A paper boat sails across a rain puddle. As the camera drops to water level the puddle becomes a vast ocean with folded paper whales. Seamless loop.",
  "A baker cracks a chocolate planet with a silver spoon. A galaxy of tiny glowing stars pours out. Macro lens, soft studio light, crisp ASMR sound.",
  "A glowing koi swims through the reflections on a neon city street at midnight. Low tracking shot, dreamy blue hour, return to the opening frame.",
];
const welcomeMoves = [
  "double-jump",
  "laser",
  "blue-flame",
  "blink",
  "wiggle-tilt",
  "hop-float",
] as const;
function WelcomeLogo() {
  const [move, setMove] = useState<string>("hop-float");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setMove((prev) => {
        const pool = welcomeMoves.filter((m) => m !== prev);
        return pool[Math.floor(Math.random() * pool.length)];
      });
      setTick((n) => n + 1);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <button
      type="button"
      className={`welcome-logo move-${move}`}
      aria-label="AutoPush logo"
      onClick={() => {
        setMove((prev) => {
          const pool = welcomeMoves.filter((m) => m !== prev);
          return pool[Math.floor(Math.random() * pool.length)];
        });
        setTick((n) => n + 1);
      }}
    >
      <span className="welcome-logo-flame" aria-hidden="true" />
      <span className="welcome-ground-fire" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="welcome-logo-shadow" aria-hidden="true" />
      <span className="welcome-logo-burst" aria-hidden="true">
        <i />
        <i />
      </span>
      <span className="welcome-logo-ring" aria-hidden="true" />
      <span className="welcome-logo-rig" key={tick}>
        <img className="welcome-logo-body" src={mark} alt="AutoPush" />
        <span className="welcome-eye welcome-eye-left" aria-hidden="true" />
        <span className="welcome-eye welcome-eye-right" aria-hidden="true" />
        <span className="welcome-eye-glow welcome-eye-glow-left" aria-hidden="true" />
        <span className="welcome-eye-glow welcome-eye-glow-right" aria-hidden="true" />
        <span className="welcome-laser welcome-laser-left" aria-hidden="true" />
        <span className="welcome-laser welcome-laser-right" aria-hidden="true" />
      </span>
    </button>
  );
}
function pickGreeting(fullName?: string): [string, string] {
  const first = (fullName || "").trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const timeWord =
    hour >= 5 && hour < 12
      ? "Good morning"
      : hour >= 12 && hour < 17
        ? "Good afternoon"
        : hour >= 17 && hour < 21
          ? "Good evening"
          : "Working late";
  const general: [string, string][] = [
    [`${timeWord}.`, "What would you like to create?"],
    ["What would you like to create?", "Describe a scene or start with an idea."],
    ["Let's make your next Short.", "Write a prompt or pick a starter below."],
    ["Turn an idea into a Short.", "Keep it punchy — 8 seconds is plenty."],
    ["Where should we start today?", "Drop a scene, mood, or camera move."],
  ];
  if (!first) return general[Math.floor(Math.random() * general.length)];
  const personal: [string, string][] = [
    [`${timeWord}, ${first}.`, "What are we creating today?"],
    [`${timeWord}, ${first}.`, "Describe a scene or start with an idea."],
    [`Hey ${first}, ready to create?`, "Let's turn your next idea into a Short."],
    [`Welcome back, ${first}.`, "Drop a prompt or try a quick idea below."],
  ];
  const pool = [...personal, general[0]];
  return pool[Math.floor(Math.random() * pool.length)];
}
const model = grokModel;
const initial = {
  plan: "Free",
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
  googleRequiresSession?: boolean;
  grok: {
    id: string;
    name: string;
    suffix: string;
    external?: boolean;
    expiresAt?: number | null;
  }[];
  synthesia: { id: string; name: string; expiresAt?: number | null }[];
  ltx: { id: string; name: string; expiresAt?: number | null }[];
  synthesiaId?: string;
  ltxId?: string;
  youtube: {
    id: string;
    name: string;
    expiresAt?: number | null;
    external?: boolean;
  }[];
  hasEnvironmentKey?: boolean;
  grokId?: string;
  grokCheck?: {
    authenticated?: boolean;
    pending?: boolean;
    error?: string;
    details?: ProviderMeta;
    checkedAt?: number;
  };
  providerChecks?: Partial<
    Record<
      ProviderId,
      {
        authenticated?: boolean;
        pending?: boolean;
        error?: string;
        details?: ProviderMeta;
        checkedAt?: number;
      }
    >
  >;
  youtubeId?: string;
  cloudReady?: boolean;
  mailReady?: boolean;
  syncing?: boolean;
  syncError?: string;
  restoring?: boolean;
  restored?: number;
  storage?: StorageUsage | null;
  unsaved?: number;
  cloudFull?: boolean;
  // Set when signing out was refused: videos it would delete for good.
  discard?: number;
  chats?: ChatRecord[];
  saved?: string[];
  activeChat?: string;
  cloud?: { email: string; name: string; photo?: string | null } | null;
};
type ProviderMeta = Record<string, string | null | undefined>;
const providerDetailFields: [string, string][] = [
  ["name", "Name"],
  ["keyId", "Key / ID"],
  ["status", "Status"],
  ["plan", "Plan / Tier"],
  ["credits", "Credits"],
  ["workspace", "Workspace"],
  ["created", "Created"],
  ["scopes", "Permissions"],
  ["models", "Models"],
  ["videos", "Videos"],
];
function ProviderDetails({
  details,
}: {
  details?: ProviderMeta;
}) {
  return (
    <dl className="provider-meta" aria-label="Detected API details">
      {providerDetailFields.map(([key, label]) => {
        const value = details?.[key];
        return (
          <div className="provider-meta-row" key={key}>
            <dt>{label}</dt>
            <dd>
              {value ? (
                <span>{value}</span>
              ) : (
                <span
                  className="provider-meta-na"
                  title="N/A — not provided by this API plan"
                  aria-label="Not available"
                >
                  <CircleSlash size={13} />
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
declare global {
  interface Window {
    dragClip: (id: string) => void;
    studio: {
      call: (action: string, value?: unknown) => Promise<Snapshot>;
      subscribe: (fn: (s: Snapshot) => void) => () => void;
    };
  }
}
function ProfileAvatar({ cloud }: { cloud: Snapshot["cloud"] }) {
  return (
    <span className="avatar" aria-hidden="true">
      {cloud?.photo ? (
        <img src={cloud.photo} alt="" />
      ) : (
        (cloud?.name || "A").slice(0, 1).toUpperCase()
      )}
    </span>
  );
}
function Youtube() {
  return (
    <svg viewBox="0 0 28 20" aria-hidden="true" className="youtube">
      <rect width="28" height="20" rx="6" fill="#ff3347" />
      <path d="M11 5.7v8.6l7.5-4.3z" fill="white" />
    </svg>
  );
}
function SelectField({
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
      <Select
        id={inputId}
        label={label}
        value={value}
        options={options}
        onValueChange={onChange}
      />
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
// The form a chat opens with. Older drafts may lack newer fields.
function draftForm(draft?: Partial<Form>): Form {
  return { ...initial, ...draft, auto: false };
}
function sameDraft(a?: Partial<Form>, b?: Partial<Form>) {
  return JSON.stringify(draftForm(a)) === JSON.stringify(draftForm(b));
}
function RenderPreview({ job, children }: { job: Job; children: ReactNode }) {
  const ratio = (job.aspect_ratio || "9:16").replace(":", " / ");
  return (
    <div
      className="render-preview"
      role="status"
      style={{
        width: "min(100%, 370px, calc(38dvh * " + ratio + "))",
        aspectRatio: ratio,
      }}
    >
      <DotField seed={job.id} />
      <span className="sr-only">{children}</span>
    </div>
  );
}
// Stands in for the player while a backed-up video is not on this computer.
function ClipDownload({ job }: { job: Job }) {
  if (job.download === "failed") {
    return (
      <p className="clip-missing">
        This video could not be downloaded. Use Restore from cloud to try again.
      </p>
    );
  }
  return <RenderPreview job={job}>Downloading video…</RenderPreview>;
}
function SecretField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  autoFocus = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  autoFocus?: boolean;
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
          placeholder={placeholder}
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-sm"
            aria-controls={id}
            aria-label={
              (visible ? "Hide " : "Show ") +
              (id === "key" ? "API key" : "password")
            }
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
  const general = useGeneral();
  const preferences = general.values;
  const updates = useUpdates(preferences.automatic);
  const sendWithEnter = preferences.send === "enter";
  const sendHint = sendWithEnter
    ? "Enter to send · Shift + Enter for a new line"
    : modifier + " + Enter to send · Enter for a new line";
  const [pendingArchive, setPendingArchive] = useState("");
  function videoTime(value: string | number) {
    return new Date(value).toLocaleString(undefined, preferences.clock === "system" ? {} : { hour12: preferences.clock === "12" });
  }
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [frame, setFrame] = useState<{
    file: File;
    url: string;
    ratio: string;
    kind: "image" | "video";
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
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isImage && !isVideo) {
      setError("Select an image (PNG, JPEG, WebP) or video (MP4, WebM, MOV).");
      return;
    }
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    if (isVideo) {
      if (file.size > 100 * 1024 * 1024) {
        setError("Choose a reference video under 100 MB.");
        return;
      }
      const videoUrl = URL.createObjectURL(file);
      const vid = document.createElement("video");
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = "metadata";
      try {
        await new Promise<void>((resolve, reject) => {
          vid.onloadeddata = () => resolve();
          vid.onerror = () => reject(Error("Could not read that video."));
          vid.src = videoUrl;
        });
        const w = vid.videoWidth || 16;
        const h = vid.videoHeight || 9;
        const d = gcd(w, h);
        // Also capture the first frame as PNG so Grok image-to-video can use it seamlessly
        let frameFile = file;
        let previewUrl = videoUrl;
        let kind: "image" | "video" = "video";
        if (w > 0 && h > 0) {
          const scale = Math.min(1, 1280 / Math.max(w, h));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(h * scale);
          canvas.getContext("2d")?.drawImage(vid, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise<Blob | null>((res) =>
            canvas.toBlob(res, "image/jpeg", 0.9),
          );
          if (blob && blob.size <= 4194304) {
            frameFile = new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
              type: "image/jpeg",
            });
            URL.revokeObjectURL(videoUrl);
            previewUrl = URL.createObjectURL(frameFile);
            kind = "image";
          }
        }
        setFrame({
          file: frameFile,
          url: previewUrl,
          ratio: w / d + ":" + h / d,
          kind,
        });
      } catch {
        URL.revokeObjectURL(videoUrl);
        setError("Could not read that video.");
      }
      return;
    }
    const imgUrl = URL.createObjectURL(file);
    const img = new Image();
    img.src = imgUrl;
    try {
      await img.decode();
      const d = gcd(img.width, img.height);
      let finalFile = file;
      let finalUrl = imgUrl;
      if (
        !["image/jpeg", "image/png"].includes(file.type) ||
        file.size > 4194304
      ) {
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((res) =>
          canvas.toBlob(res, "image/jpeg", 0.88),
        );
        if (!blob || blob.size > 4194304) {
          throw Error("Image is too large even after compression (max 4 MB).");
        }
        finalFile = new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
          type: "image/jpeg",
        });
        URL.revokeObjectURL(imgUrl);
        finalUrl = URL.createObjectURL(finalFile);
      }
      setFrame({
        file: finalFile,
        url: finalUrl,
        ratio: img.width / d + ":" + img.height / d,
        kind: "image",
      });
    } catch (e) {
      URL.revokeObjectURL(imgUrl);
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Could not read that image.",
      );
    }
  }
  const [data, setData] = useState<Snapshot>({
    jobs: [],
    paused: false,
    grok: [],
    synthesia: [],
    ltx: [],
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
    [term, setTerm] = useState("never"),
    [connecting, setConnecting] = useState(false),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState("");
  type Chat = ChatRecord;
  const [activeId, setActiveId] = useState(
    () => localStorage.getItem("activeChat") || "legacy",
  );
  const [records, setRecords] = useState<Chat[]>(() => load("chatRecords", []));
  const [saved, setSaved] = useState<string[]>(() => load("saved", []));
  const [password, setPassword] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [authPage, setAuthPage] = useState<
    "signin" | "signup" | "forgot" | "reset"
  >("signin");
  const [panel, setPanel] = useState(true);
  const [railWidth, setRailWidth] = useState(() => {
    const saved = Number(localStorage.getItem("sidebarWidth"));
    return Number.isFinite(saved) && saved >= 200 && saved <= 440 ? saved : 264;
  });
  const [resizing, setResizing] = useState(false);
  function startResizeRail(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startW = railWidth;
    setResizing(true);
    let current = startW;
    const onMove = (ev: PointerEvent) => {
      current = Math.min(440, Math.max(200, startW + (ev.clientX - startX)));
      setRailWidth(current);
    };
    const onUp = () => {
      setResizing(false);
      localStorage.setItem("sidebarWidth", String(Math.round(current)));
      try {
        target.releasePointerCapture(e.pointerId);
      } catch {}
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }
  const [statusOpen, setStatusOpen] = useState(
    () => localStorage.getItem("statusPanel") !== "0",
  );
  const fetchStats = useCallback(
    () => window.studio.call("stats").then((s: any) => s ?? null),
    [],
  );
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
  // Timers and snapshots read this instead of the values of an older render.
  const latest = useRef({ data, records, saved, activeId, form, frame });
  latest.current = { data, records, saved, activeId, form, frame };
  // Last library revision taken from the main process, -1 until the first load.
  const adopted = useRef(-1);
  function adopt(state: Snapshot, first = false) {
    const { records, activeId, form, frame } = latest.current;
    const incoming =
      first && !state.chats?.length
        ? load<Chat[]>("chatRecords", [])
        : state.chats || [];
    const prompts =
      first && !state.saved?.length
        ? load<string[]>("saved", [])
        : state.saved || [];
    const signedOut = !first && !state.cloud && !incoming.length;
    // Chats saved too late to be part of this snapshot.
    const late = signedOut
      ? []
      : records.filter(
          (c) =>
            c.updated > (incoming.find((r) => r.id === c.id)?.updated || 0),
        );
    const chats = [
      ...incoming.filter((c) => !late.some((r) => r.id === c.id)),
      ...late,
    ];
    const unsaved =
      !signedOut &&
      !sameDraft(form, records.find((c) => c.id === activeId)?.draft);
    // Never move the user to another chat in the middle of a prompt.
    const active =
      !signedOut && (unsaved || frame || late.length)
        ? activeId
        : state.activeChat ||
          (first && localStorage.getItem("activeChat")) ||
          "legacy";
    const nextForm = unsaved
      ? form
      : draftForm(chats.find((c) => c.id === active)?.draft);
    adopted.current = state.restored ?? 0;
    Object.assign(latest.current, {
      records: chats,
      saved: prompts,
      activeId: active,
      form: nextForm,
    });
    setRecords(chats);
    setSaved(prompts);
    setActiveId(active);
    setForm(nextForm);
    if (signedOut) {
      setFrame(undefined);
      localStorage.removeItem("draft");
    }
    localStorage.setItem("chatRecords", JSON.stringify(chats));
    localStorage.setItem("saved", JSON.stringify(prompts));
    localStorage.setItem("activeChat", active);
    if (first || late.length) {
      persistWorkspace();
    }
  }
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
    next = latest.current.records,
    nextSaved = latest.current.saved,
    nextActive = latest.current.activeId,
  ) {
    localStorage.setItem("chatRecords", JSON.stringify(next));
    localStorage.setItem("saved", JSON.stringify(nextSaved));
    localStorage.setItem("activeChat", nextActive);
    void window.studio.call("workspace", {
      chats: next,
      saved: nextSaved,
      activeChat: nextActive,
      restored: adopted.current,
    });
  }
  function saveChat(id: string, patch: Partial<Chat>) {
    const prev = latest.current.records;
    const current = prev.find((r) => r.id === id) ||
      chats.get(id) || { id, updated: Date.now() };
    const next = [
      ...prev.filter((r) => r.id !== id),
      { ...current, ...patch },
    ];
    latest.current.records = next;
    setRecords(next);
    persistWorkspace(next);
  }
  function selectChat(id: string) {
    if (id !== activeId) {
      if (!sameDraft(form, chats.get(activeId)?.draft)) {
        saveChat(activeId, {
          draft: { ...form, auto: false },
          updated: Date.now(),
        });
      }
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
    setPanel(false);
  }
  const downloading = data.jobs.filter((j) => j.download === "pending").length;
  const cloudStatus = data.restoring
    ? "Restoring library…"
    : downloading
      ? "Downloading videos… (" + downloading + " left)"
      : data.syncing
        ? "Saving to cloud…"
        : "";
  const navTabs = (
    <nav className="icon-nav" aria-label="Workspace views">
      {[
        ["Studio", Clapperboard],
        ["Editor", WandSparkles],
        ["Library", Library],
      ].map(([name, Icon]) => (
        <Button
          variant="ghost"
          key={String(name)}
          className="icon-tab"
          aria-label={String(name)}
          aria-current={tab === name ? "page" : undefined}
          onClick={() => go(String(name))}
        >
          <Icon />
          <span className="icon-tab-label">{String(name)}</span>
        </Button>
      ))}
    </nav>
  );
  const sidebar = (
    <div className="history">
      <div className="rail-brand">
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Close chat sidebar"
          onClick={closeSidebar}
        >
          <PanelLeftClose />
        </Button>
        <div className="rail-logo">
          <img src={mark} width={22} height={22} alt="" />
          <span>AutoPush</span>
        </div>
      </div>
      <Button
        variant="outline"
        className="rail-new-chat"
        aria-label="Start new chat"
        onClick={newChat}
      >
        <Plus />
        New chat
      </Button>
      <InputGroup className="rail-search">
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Search chats"
          placeholder="Search chats…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label="Clear search"
              onClick={() => setSearch("")}
            >
              <X />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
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
              <TooltipButton
                variant="ghost"
                tooltip={titleOf(c)}
                className="chat-name"
                onClick={() => {
                  if (c.archived) saveChat(c.id, { archived: false });
                  selectChat(c.id);
                }}
              >
                <span className="truncate">{titleOf(c)}</span>
              </TooltipButton>
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                tooltip="Rename chat"
                aria-label="Rename chat"
                onClick={() => {
                  setEditing(c.id);
                  setRename(titleOf(c));
                }}
              >
                <Pencil />
              </TooltipButton>
              <TooltipButton
                size="icon-sm"
                variant="ghost"
                tooltip={pendingArchive === c.id ? "Click again to archive" : archived ? "Restore chat" : "Archive chat"}
                aria-label={archived ? "Restore chat" : pendingArchive === c.id ? "Confirm archive" : "Archive chat"}
                onBlur={() => setPendingArchive("")}
                onKeyDown={e => { if (e.key === "Escape") setPendingArchive(""); }}
                onClick={() => {
                  if (!archived && preferences.confirmArchive && pendingArchive !== c.id) {
                    setPendingArchive(c.id);
                    return;
                  }
                  setPendingArchive("");
                  saveChat(c.id, { archived: !archived });
                  if (c.id === activeId && !archived)
                    selectChat(crypto.randomUUID());
                }}
              >
                {archived ? <ArchiveRestore /> : pendingArchive === c.id ? <Check /> : <Archive />}
              </TooltipButton>
            </div>
          ),
        )}
      </div>
      <div className="account-dock">
        <Button variant="ghost" onClick={() => go("Settings")}>
          <Settings />
          My settings
        </Button>
        <div className="account-row">
          <Button
            variant="ghost"
            type="button"
            className="account-chip"
            onClick={() => show("AutoPush account")}
          >
            <ProfileAvatar cloud={data.cloud} />
            <span className="who">
              <strong>{data.cloud?.name || "Sign in"}</strong>
              <small>
                {cloudStatus ||
                  (data.cloud ? "Cloud backup" : "Save your library")}
              </small>
            </span>
            <ChevronUp />
          </Button>
          <UpdateBadge status={updates} />
        </div>
      </div>
    </div>
  );
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [tab, thread.at(-1)?.id, thread.at(-1)?.state]);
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
    setTerm("never");
    setModal(name);
  };
  const go = (name: string) => {
    if (name === "Library" && tab === "Library") {
      show();
      return;
    }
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
      adopt(state, true);
      if (!localStorage.getItem("onboarded")) {
        localStorage.setItem("onboarded", "1");
        if (
          !state.grok.length &&
          true &&
          !state.youtube.length
        )
          show("Get started");
      }
    });
    return off;
  }, []);
  const lastJobs = useRef(new Map<string, string>());
  useEffect(() => {
    if (preferences.notify) {
      for (const job of data.jobs) {
        const previous = lastJobs.current.get(job.id);
        if (previous && ["Queued", "Generating", "Uploading"].includes(previous) &&
            ["Ready", "Uploaded", "Failed"].includes(job.state)) {
          void window.studio.call("notifyJob", job.id);
        }
      }
    }
    lastJobs.current = new Map(data.jobs.map(job => [job.id, job.state]));
  }, [data.jobs, preferences.notify]);
  const cloudId = data.cloud?.email || "";
  const greeting = useMemo(
    () => pickGreeting(data.cloud?.name || data.cloud?.email?.split("@")[0]),
    [activeId, data.cloud?.name, cloudId],
  );
  useEffect(() => {
    if (adopted.current >= 0 && (data.restored ?? 0) !== adopted.current) {
      adopt(data);
    }
  }, [data.restored]);
  useEffect(() => {
    const id = setTimeout(() => {
      const { data, records, activeId, form } = latest.current;
      if (adopted.current < 0) {
        return;
      }
      if (!sameDraft(form, records.find((c) => c.id === activeId)?.draft)) {
        saveChat(activeId, {
          draft: { ...form, auto: false },
          updated: Date.now(),
        });
      } else if (data.activeChat !== activeId) {
        persistWorkspace();
      }
    }, 250);
    return () => clearTimeout(id);
  }, [activeId, form, records]);
  async function call(
    action: string,
    value?: unknown,
    done?: (next: Snapshot) => void,
  ) {
    setBusy(true);
    setPending(action);
    if (action === "connect") setConnecting(true);
    setError("");
    try {
      const next = await window.studio.call(action, value);
      if (next) setData(next);
      if (
        next &&
        !next.discard &&
        (action === "login" || action === "register" || action === "logout")
      ) {
        setSourceId("");
        setInstruction("");
      }
      done?.(next);
    } catch (e) {
      setError(String(e).split("Error: ").pop()!);
    } finally {
      setBusy(false);
      setPending("");
      if (action === "connect") setConnecting(false);
    }
  }
  const [discard, setDiscard] = useState(0);
  const signOut = (accepted?: number) =>
    call("logout", { discard: accepted }, (next) => {
      setDiscard(next.discard ?? 0);
      show(next.discard ? "Sign out?" : "");
    });
  const count = form.prompt.split(/\n\s*\n/).filter((s) => s.trim()).length;
  const rateMap: Record<string, Record<string, number>> = {
    [model]: { "480p": 0.08, "720p": 0.14, "1080p": 0.25 },
    [model + "-lite"]: { "480p": 0.02, "720p": 0.03, "1080p": 0.14 },
  };
  const price = (
    count *
    form.duration *
    (rateMap[form.model]?.[form.resolution] || 0)
  ).toFixed(2);
  const [sourceId, setSourceId] = useState("");
  const [instruction, setInstruction] = useState("");
  const [editModel, setEditModel] = useState("grok-imagine-video");
  const clips = data.jobs.filter((j) => j.local);
  const source = clips.find((j) => j.id === sourceId);
  function openEditor(j: Job) {
    setSourceId(j.id);
    setInstruction("");
    go("Editor");
  }
  const library = tab === "Library";
  const results = data.jobs.filter(
    (j) =>
      (j.local || j.download) &&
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
    persistWorkspace(undefined, next);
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
  const synthesia =
    data.synthesia.find((p) => p.id === data.synthesiaId) ?? data.synthesia[0];
  const ltx = data.ltx.find((p) => p.id === data.ltxId) ?? data.ltx[0];
  const grokCheck = data.providerChecks?.grok ?? data.grokCheck;
  const synthesiaCheck = data.providerChecks?.synthesia;
  const ltxCheck = data.providerChecks?.ltx;
  const grokAuthenticated = !!grok && !!grokCheck?.authenticated;
  const synthesiaAuthenticated = !!synthesia && !!synthesiaCheck?.authenticated;
  const ltxAuthenticated = !!ltx && !!ltxCheck?.authenticated;
  useEffect(() => {
    if (tab !== "Providers") return;
    let active = true;
    void window.studio.call("checkProviders").then((next) => {
      if (active) setData(next);
    }).catch(() => {
      if (active) setError("Could not check provider authentication.");
    });
    return () => { active = false; };
  }, [tab]);
  const selectedProvider: ProviderId =
    form.model === "synthesia-video"
      ? "synthesia"
      : form.model === "ltx-video"
        ? "ltx"
        : "grok";
  const providerAccount =
    selectedProvider === "grok"
      ? grok
      : selectedProvider === "synthesia"
        ? synthesia
        : ltx;
  const available = !!(grok || synthesia || ltx);
  useEffect(() => {
    if (providerAccount) return;
    if (grok || synthesia || ltx)
      update({
        model: grok ? model : synthesia ? "synthesia-video" : "ltx-video",
        resolution: "720p",
        duration: 8,
        aspect_ratio: "9:16",
        auto: false,
      });
  }, [!!providerAccount, !!grok, !!synthesia, !!ltx, activeId]);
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
        <SelectField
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
    <SelectField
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
  function resetConnectionForm() {
    setError("");
    setRemoving("");
    setSecret("");
  }
  const grokForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void call("key", { key: secret }, resetConnectionForm);
      }}
    >
      <FieldGroup>
        <SecretField
          id="key"
          label="xAI API key"
          autoComplete="off"
          placeholder="xai-…"
          value={secret}
          onChange={setSecret}
        />
        <div className="actions wrap">
          <Button type="submit" disabled={busy || !data.secure || !secret.trim()}>
            {busy ? "Verifying…" : "Connect Grok"}
          </Button>
          {data.hasEnvironmentKey && (
            <Button
              type="button"
              variant="outline"
              disabled={!data.secure || busy}
              onClick={() => call("connectEnvironment", undefined, resetConnectionForm)}
            >
              Verify environment key
            </Button>
          )}
        </div>
      </FieldGroup>
    </form>
  );
  function apiKeyForm(provider: "synthesia" | "ltx", label: string) {
    const list = data[provider];
    return list.length ? connections(provider) : (
      <form onSubmit={(e) => { e.preventDefault(); void call("key", { provider, key: secret }, resetConnectionForm); }}>
        <FieldGroup>
          <SecretField id={provider + "-key"} label={label + " API key"} autoComplete="off" value={secret} onChange={setSecret} />
          <div className="actions wrap"><Button type="submit" disabled={busy || !data.secure || !secret.trim()}>{busy ? "Connecting…" : "Connect " + label}</Button></div>
        </FieldGroup>
      </form>
    );
  }
  function connections(provider: "grok" | "youtube" | "synthesia" | "ltx") {
    return (
      data[provider].length > 0 && (
        <section key={provider} className="connections">
          <h3>{provider === "grok" ? "Grok" : provider === "youtube" ? "YouTube" : provider[0].toUpperCase() + provider.slice(1)}</h3>
          {data[provider].map((item) => {
            const active =
              item.id === (provider === "grok" ? data.grokId : provider === "youtube" ? data.youtubeId : provider === "synthesia" ? data.synthesiaId : data.ltxId);
            const current = { provider, id: item.id };
            return (
              <div className="connection" key={item.id}>
                <Button
                  variant="ghost"
                  type="button"
                  className="identity"
                  disabled={busy}
                  aria-pressed={active}
                  onClick={() => {
                    setRemoving("");
                    void call("switch", current, () => {
                      if (provider === "grok") void call("checkGrok");
                    });
                  }}
                >
                  <span>
                    <strong>{profileLabel(item, provider)}</strong>
                    <small>
                      {(item as { external?: boolean }).external
                        ? "From XAI_API_KEY"
                        : item.expiresAt
                          ? "Until " +
                            new Date(item.expiresAt).toLocaleString(undefined, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })
                          : provider === "grok" ? "Expiry managed by xAI" : "No expiry"}
                    </small>
                  </span>
                  {active && <Check aria-label="Selected" />}
                </Button>
                {!(item as { external?: boolean }).external && (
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
      )
    );
  }
  const googleUnavailable = !data.googleReady ? (
    <small>Google sign-in is unavailable in this build.</small>
  ) : data.googleRequiresSession && !data.cloud ? (
    <Button variant="outline" onClick={() => show("AutoPush account")}>
      Sign in to AutoPush
    </Button>
  ) : null;
  const connectionNotice = (
    <>
      {!data.secure && (
        <p role="alert">
          Unlock your system keyring and restart AutoPush to connect accounts.
        </p>
      )}
      {notice}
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
            <SelectField
              label="Visibility"
              value={form.visibility}
              options={["private", "unlisted", "public", "scheduled"].map(
                (v) => [v, v[0].toUpperCase() + v.slice(1)],
              )}
              onChange={(visibility) => update({ visibility })}
            />
            <SelectField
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
                <SelectField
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
    provider: selectedProvider,
    providerId: selectedProvider === "grok" ? data.grokId : selectedProvider === "synthesia" ? data.synthesiaId : data.ltxId,
    kids: form.kids ? form.kids === "yes" : null,
  };
  const savedList = !saved.length ? (
    <p>Use the bookmark button in the prompt editor to save a favorite.</p>
  ) : (
    saved.map((p) => (
      <div className="row" key={p}>
        <Button
          variant="ghost"
          className="saved"
          onClick={() => {
            update({ prompt: p });
            go("Studio");
          }}
        >
          {p}
        </Button>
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
  return (
    <>
      {!isSettings(tab) && tab !== "Studio" && (
        <header>
          <div className="bar">
            <div className="brand">
              <img src={mark} width={26} height={26} alt="" />
              AutoPush
            </div>
            {navTabs}
          </div>
        </header>
      )}
      <main
        data-status-open={tab === "Studio" && statusOpen ? "true" : undefined}
        className={
          isSettings(tab)
            ? "settings-main"
            : tab === "Studio"
              ? "workspace"
              : library
                ? "library"
                : ""
        }
      >
        {isSettings(tab) ? (
          <Preferences page={tab} go={go} modal={modal} hasUpdate={!!updates?.version}>
            {tab === "Providers" || tab === "Accounts" ? (
              <ConnectionSettings
                key={tab}
                busy={busy}
                onSelect={resetConnectionForm}
                notice={connectionNotice}
                refresh={async () => {
                  await call(tab === "Providers" ? "checkProviders" : "load");
                }}
                kind={tab === "Providers" ? "provider" : "account"}
                entries={
                  tab === "Providers"
                    ? [
                        {
                          name: "Grok",
                          icon: (
                            <img
                              src={grokIcon}
                              className="dark:invert"
                              alt=""
                              width="20"
                              height="20"
                            />
                          ),
                          summary: grok?.name || "xAI API key",
                          connected: grokAuthenticated,
                          status: grokAuthenticated
                            ? "Authenticated"
                            : grokCheck?.pending
                              ? "Verifying…"
                              : grok ? "Not verified" : "Not connected",
                          canAdd: !grok,
                          description: "Generate and edit videos directly in Studio using your xAI API key.",
                          content: grok ? (
                            <>
                              {grokCheck?.error && (
                                <p role="alert">{grokCheck.error}</p>
                              )}
                              {connections("grok")}
                              <ProviderDetails details={grokCheck?.details} />
                            </>
                          ) : grokForm,
                        },
                        {
                          name: "Synthesia",
                          icon: (
                            <img
                              src={synthesiaIcon}
                              alt=""
                              width="20"
                              height="20"
                            />
                          ),
                          summary: synthesia?.name || "Synthesia API key",
                          connected: synthesiaAuthenticated,
                          status: synthesiaAuthenticated
                            ? "Authenticated"
                            : synthesiaCheck?.pending
                              ? "Verifying…"
                              : synthesia ? "Not verified" : "Not connected",
                          canAdd: !synthesia,
                          description: "Generate avatar videos through the Synthesia Video API.",
                          content: synthesia ? (
                            <>
                              {synthesiaCheck?.error && (
                                <p role="alert">{synthesiaCheck.error}</p>
                              )}
                              {apiKeyForm("synthesia", "Synthesia")}
                              <ProviderDetails details={synthesiaCheck?.details} />
                            </>
                          ) : apiKeyForm("synthesia", "Synthesia"),
                        },
                        {
                          name: "LTX",
                          icon: (
                            <img
                              src={ltxIcon}
                              alt=""
                              width="20"
                              height="20"
                            />
                          ),
                          summary: ltx?.name || "LTX API key",
                          connected: ltxAuthenticated,
                          status: ltxAuthenticated
                            ? "Authenticated"
                            : ltxCheck?.pending
                              ? "Verifying…"
                              : ltx ? "Not verified" : "Not connected",
                          canAdd: !ltx,
                          description: "Generate text-to-video clips through the LTX API.",
                          content: ltx ? (
                            <>
                              {ltxCheck?.error && (
                                <p role="alert">{ltxCheck.error}</p>
                              )}
                              {apiKeyForm("ltx", "LTX")}
                              <ProviderDetails details={ltxCheck?.details} />
                            </>
                          ) : apiKeyForm("ltx", "LTX"),
                        },
                      ]
                    : [
                        {
                          name: "AutoPush",
                          icon: <img src={mark} width="20" alt="" />,
                          summary: data.cloud?.email || "Cloud account",
                          connected: !!data.cloud,
                          description:
                            "Back up your videos, chats and saved prompts across devices.",
                          add: () => show("AutoPush account"),
                          content: (
                            <>
                              {data.cloud && <strong>{data.cloud.name}</strong>}
                              <Button
                                variant="outline"
                                onClick={() => show("AutoPush account")}
                              >
                                {data.cloud ? "Manage account" : "Sign in"}
                              </Button>
                            </>
                          ),
                        },
                        {
                          name: "YouTube",
                          icon: <Youtube />,
                          summary: channel?.name || "Publishing",
                          connected: !!channel,
                          description:
                            "Connect a channel to publish videos. Choose the active channel for new uploads.",
                          content: (
                            <>
                              {connections("youtube")}
                              {googleUnavailable || (
                                <>
                                  {durationField}
                                  <Button
                                    disabled={busy || !data.secure}
                                    onClick={() => call("connect", { term })}
                                  >
                                    <Plus />
                                    {connecting
                                      ? "Waiting for Google…"
                                      : "Add YouTube"}
                                  </Button>
                                </>
                              )}
                            </>
                          ),
                        },
                      ]
                }
              />
            ) : tab === "Saved prompts" ? (
              <section className="settings">{savedList}</section>
            ) : tab === "About AutoPush" ? (
              <About status={updates} />
            ) : (
              <GeneralSettings {...general} />
            )}
            {!modal && tab !== "Providers" && tab !== "Accounts" && notice}
          </Preferences>
        ) : tab === "Studio" ? (
          <>
            <div
              className={panel ? "rail" : "rail collapsed"}
              data-resizing={resizing ? "true" : undefined}
              style={
                panel
                  ? ({ "--rail-w": `${railWidth}px` } as React.CSSProperties)
                  : undefined
              }
            >
              {panel ? (
                <>
                  {sidebar}
                  <div
                    className="rail-resizer"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize sidebar"
                    onPointerDown={startResizeRail}
                  />
                </>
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
                    <UpdateBadge status={updates} />
                    <TooltipButton
                      size="icon"
                      variant="ghost"
                      tooltip="Settings"
                      aria-label="Settings"
                      onClick={() => go("Settings")}
                    >
                      <Settings />
                    </TooltipButton>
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
            <div
              className="chat"
              data-empty={thread.length === 0 ? "true" : undefined}
            >
              <div className="row chat-header">
                <Button
                  className="chat-toggle"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Chat history"
                  aria-expanded={panel}
                  onClick={() => setPanel((v) => !v)}
                >
                  <PanelLeft />
                </Button>
                <strong>{titleOf(chats.get(activeId)!)}</strong>
                <div className="chat-header-right">
                  {(data.paused ||
                    data.jobs.some(
                      (j) => j.state === "Queued" || j.state === "Generating",
                    )) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => call("pause")}
                    >
                      {data.paused ? <Play /> : <Pause />}
                      {data.paused ? "Resume" : "Pause next"}
                    </Button>
                  )}
                  {navTabs}
                  <TooltipButton
                    className="status-toggle"
                    variant="ghost"
                    size="icon-sm"
                    tooltip={statusOpen ? "Hide status panel" : "Show status panel"}
                    aria-label={
                      statusOpen ? "Hide status panel" : "Show status panel"
                    }
                    aria-pressed={statusOpen}
                    onClick={() => {
                      const next = !statusOpen;
                      setStatusOpen(next);
                      localStorage.setItem("statusPanel", next ? "1" : "0");
                    }}
                  >
                    <PanelRight />
                  </TooltipButton>
                </div>
              </div>
              <div className="messages" ref={scroll}>
                <div className="thread">
                  {thread.length === 0 ? (
                    <div className="welcome">
                      <WelcomeLogo />
                      <h1>{greeting[0]}</h1>
                      <p>{greeting[1]}</p>
                      {preferences.suggestions && <div className="inspire">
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
                      </div>}
                    </div>
                  ) : (
                    <>
                      {thread.map((j) => (
                        <div className="exchange" key={j.id}>
                          <div className="bubble">{j.prompt}</div>
                          <div className="reply">
                            <Sparkles />
                            <strong>
                              {j.sourceId
                                  ? "Grok Imagine · Edit"
                                  : j.model === "synthesia-video" ? "Synthesia"
                                  : j.model === "ltx-video" ? "LTX Video"
                                  : j.model?.endsWith("lite")
                                    ? "Grok Imagine 1.5 Lite"
                                    : "Grok Imagine 1.5"}
                            </strong>
                            <Badge variant="secondary">
                              {j.state === "Queued"
                                  ? data.paused
                                    ? "Paused"
                                    : "Waiting"
                                  : j.state}
                            </Badge>
                          </div>
                          {!j.local &&
                            !j.download &&
                            ["Generating", "Queued"].includes(j.state) && (
                              <RenderPreview job={j}>
                                {j.state === "Queued"
                                  ? data.paused
                                    ? "Generation paused"
                                    : "Waiting to start"
                                  : j.sourceId
                                    ? "Editing video…"
                                    : "Generating video…"}
                              </RenderPreview>
                            )}
                          {j.local && <Clip job={j} />}
                          {j.download && <ClipDownload job={j} />}
                          {j.error && <p className="error">{j.error}</p>}
                          <div className="actions wrap">
                            {j.local && (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => go("Library")}
                                >
                                  Open library <ArrowRight />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openEditor(j)}
                                >
                                  <WandSparkles />
                                  Edit
                                </Button>
                              </>
                            )}
                            {j.state === "Queued" && !j.uploadStarted && (
                              <Button
                                variant="outline"
                                onClick={() => call("cancel", { id: j.id })}
                              >
                                Cancel
                              </Button>
                            )}
                            {!j.local &&
                              !j.download &&
                              j.state === "Failed" &&
                              (j.resuming ? (
                                <Button
                                  variant="outline"
                                  onClick={() => call("retry", { id: j.id })}
                                >
                                  Resume
                                </Button>
                              ) : j.sourceId ? (
                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setSourceId(j.sourceId!);
                                    setInstruction(j.prompt);
                                    go("Editor");
                                  }}
                                >
                                  Review edit
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  onClick={() => update({ prompt: j.prompt })}
                                >
                                  Reuse prompt
                                </Button>
                              ))}
                            {!j.local &&
                              !j.download &&
                              ["Cancelled", "Failed"].includes(j.state) && (
                                <Button
                                  variant="ghost"
                                  onClick={() => {
                                    setSelected(j);
                                    show("Delete local job?");
                                  }}
                                >
                                  Remove
                                </Button>
                              )}
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
              <div className="dock">
                {!modal && notice}
                <div className="composer">
                  {frame && (
                    <div className="frame-preview">
                      <div className="frame-chip">
                        <Button
                          variant="ghost"
                          className="frame-thumb"
                          aria-label={
                            frame.kind === "video"
                              ? "Attached video preview"
                              : "Preview first frame"
                          }
                          onClick={() =>
                            frame.kind === "image" && show("First frame")
                          }
                        >
                          {frame.kind === "video" ? (
                            <video
                              width="56"
                              src={frame.url}
                              muted
                              playsInline
                            />
                          ) : (
                            <img width="56" src={frame.url} alt="First frame" />
                          )}
                        </Button>
                        <TooltipButton
                          variant="ghost"
                          size="icon-sm"
                          type="button"
                          className="frame-remove"
                          tooltip="Remove attachment"
                          aria-label={
                            frame.kind === "video"
                              ? "Remove video"
                              : "Remove image"
                          }
                          onClick={() => setFrame(undefined)}
                        >
                          <X />
                        </TooltipButton>
                      </div>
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
                        !e.altKey &&
                        (sendWithEnter
                          ? !e.ctrlKey && !e.metaKey
                          : modifier === "⌘" ? e.metaKey : e.ctrlKey) &&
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
                      ref={fileInputRef}
                      className="sr-only"
                      id="frame"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                      onChange={(e) => {
                        void chooseFrame(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                    <TooltipButton
                      variant="ghost"
                      size="icon-sm"
                      tooltip="Attach reference image or video"
                      aria-label="Add first frame"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Paperclip />
                    </TooltipButton>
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
                    <TooltipButton
                      variant="ghost"
                      size="icon"
                      tooltip="Surprise me"
                      aria-label="Surprise me"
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
                    </TooltipButton>
                    <div className="model-actions">
                      {available ? (
                        <ModelPicker
                          grokConnected={!!grok}
                          synthesiaConnected={!!synthesia}
                          ltxConnected={!!ltx}
                          accounts={() => go("Providers")}
                          value={form}
                          frame={!!frame}
                          update={(settings) => update(settings)}
                        />
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => go("Providers")}
                        >
                          <Plus />
                          Add provider
                        </Button>
                      )}
                      <Button
                        aria-label="Generate video"
                        className="generate"
                        disabled={!available || busy || !count || count > 20}
                        onClick={() => {
                          if (!available) {
                            go("Providers");
                            return;
                          }
                          void enqueue();
                        }}
                      >
                        <ArrowUp />
                      </Button>
                    </div>
                  </div>
                </div>
                {available && (
                  <small className="estimate">
                    {count > 20
                        ? "Maximum 20 prompts"
                        : count
                          ? count + " video" + (count > 1 ? "s" : "") + " · ≈ $" + price
                          : sendHint}
                  </small>
                )}
              </div>
            </div>
            {statusOpen && (
              <StatusPanel
                model={form.model}
                duration={form.duration}
                resolution={form.resolution}
                aspectRatio={ratio}
                frame={!!frame}
                autoUpload={form.auto}
                grokConnected={!!grok}
                grokLabel={grok ? profileLabel(grok, "grok") : undefined}
                synthesiaConnected={!!synthesia}
                synthesiaLabel={synthesia ? profileLabel(synthesia, "synthesia") : undefined}
                ltxConnected={!!ltx}
                ltxLabel={ltx ? profileLabel(ltx, "ltx") : undefined}
                channelName={channel?.name}
                storage={data.storage}
                unsaved={data.unsaved}
                cloudFull={data.cloudFull}
                jobs={thread}
                onOpenProviders={() => go("Providers")}
                onOpenAccounts={() => go("Accounts")}
                onOpenLibrary={() => go("Library")}
                fetchStats={fetchStats}
              />
            )}
          </>
        ) : tab === "Editor" ? (
          <section className="video-editor">
            <h1>Editor</h1>
            <p>
              Make a new version of a Library video. Your original stays
              unchanged.
            </p>
            {!clips.length ? (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <WandSparkles />
                  </EmptyMedia>
                  <EmptyTitle>No videos to edit yet</EmptyTitle>
                  <EmptyDescription>
                    Generate a video up to 8 seconds long in Studio.
                  </EmptyDescription>
                </EmptyHeader>
                <Button onClick={() => go("Studio")}>
                  Open Studio
                  <ArrowRight />
                </Button>
              </Empty>
            ) : (
              <article className="edit-layout">
                <div className="edit-screen">
                  {source ? (
                    <Clip key={source.id} job={source} />
                  ) : (
                    "Choose a video"
                  )}
                </div>
                <div className="details">
                  <SelectField
                    label="Source video"
                    value={source?.id || ""}
                    options={[
                      ["", "Choose a video"],
                      ...clips.map((j) => [
                        j.id,
                        (j.duration ? j.duration + "s · " : "") +
                          j.title +
                          " · " +
                          videoTime(j.created),
                      ]),
                    ]}
                    onChange={setSourceId}
                  />
                  {source?.duration && (
                    <small>
                      {source.aspect_ratio} · {source.duration}s ·{" "}
                      {source.resolution}
                    </small>
                  )}
                  {grok && (
                    <SelectField
                      label="Editing model"
                      value={editModel}
                      options={[["grok-imagine-video", "Grok Imagine Video"]]}
                      onChange={setEditModel}
                    />
                  )}
                  <p>
                    {source && !source.duration
                      ? "Duration unavailable. Choose a different clip."
                      : source && source.duration > 8.7
                        ? "This video is too long. Choose a clip up to 8.7 seconds."
                        : "Keeps the original length and framing, up to 720p."}
                  </p>
                  <Field>
                    <FieldLabel htmlFor="change">
                      What should change?
                    </FieldLabel>
                    <Textarea
                      id="change"
                      rows={4}
                      value={instruction}
                      onChange={(e) => setInstruction(e.target.value)}
                      placeholder="Turn the sky into a sunset. Keep the camera movement and subject unchanged."
                    />
                  </Field>
                  {grok ? (
                    <>
                      <small>
                        Sends this clip to Grok using {grok.name}. API charges
                        apply. The new version will appear in Studio and
                        Library.
                      </small>
                      <Button
                        disabled={
                          busy ||
                          !source?.duration ||
                          source.duration > 8.7 ||
                          !instruction.trim()
                        }
                        onClick={() =>
                          call(
                            "enqueue",
                            {
                              sourceId: source?.id,
                              model: editModel,
                              prompt: instruction,
                              grokId: grok.id,
                              chatId: activeId,
                            },
                            () => {
                              setInstruction("");
                              go("Studio");
                            },
                          )
                        }
                      >
                        <WandSparkles />
                        Generate edit
                      </Button>
                    </>
                  ) : (
                    <Button onClick={() => go("Providers")}>
                      Connect Grok
                    </Button>
                  )}
                </div>
              </article>
            )}
          </section>
        ) : (
          <>
            <div className="row">
              <h1>Library</h1>
              <Button onClick={() => go("Studio")}>
                <Plus />
                Create video
              </Button>
            </div>
            <p>Your locally saved videos.</p>
            <InputGroup className="my-6">
              <InputGroupInput
                placeholder="Search title, prompt or status"
                aria-label="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
            </InputGroup>
            {!results.length && (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    {query ? <Search /> : <Library />}
                  </EmptyMedia>
                  <EmptyTitle>
                    {query
                      ? "No matches"
                      : data.restoring
                        ? "Restoring your library…"
                        : "No videos yet"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {query
                      ? "Try another search."
                      : data.restoring
                        ? "Your videos will appear here in a moment."
                        : "Start with a prompt in Studio."}
                  </EmptyDescription>
                </EmptyHeader>
                {query ? (
                  <Button variant="outline" onClick={() => setQuery("")}>
                    Clear search
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => go("Studio")}>
                    Open Studio
                    <ArrowRight />
                  </Button>
                )}
              </Empty>
            )}
            <div className="reels">
              {results.slice(0, limit).map((j) => (
                <article key={j.id}>
                  {j.download ? <ClipDownload job={j} /> : <Clip job={j} />}
                  <div className="details">
                    <div className="row">
                      <h2>
                        {j.prompt.startsWith(j.title)
                          ? "Generated video"
                          : j.title}
                      </h2>
                      <Badge variant="secondary">
                        {j.state === "Queued"
                          ? data.paused
                            ? "Paused"
                            : "Waiting"
                          : j.state}
                      </Badge>
                    </div>
                    <p>{j.prompt}</p>
                    {j.description && j.description !== "#Shorts" && (
                      <p>{j.description}</p>
                    )}
                    <small>
                      {[
                        videoTime(j.created),
                        j.aspect_ratio,
                        j.duration && j.duration + "s",
                        j.resolution,
                      ]
                        .filter(Boolean)
                        .join(" · ")}{" "}
                      {j.grokName && " · " + j.grokName}
                      {j.channelName &&
                        " · " + j.channelName + " · " + j.visibility}{" "}
                      {j.when && videoTime(j.when)}
                    </small>
                    {j.error && <p className="error">{j.error}</p>}
                    <div className="actions wrap">
                      {j.local && (
                        <>
                          <Button
                            variant="outline"
                            onClick={() => openEditor(j)}
                          >
                            <WandSparkles />
                            Edit
                          </Button>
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
                      {j.state === "Failed" && !j.download && (j.resuming || j.local) && (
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
                            duration: j.duration || initial.duration,
                            model: j.sourceId ? model : j.model || model,
                            aspect_ratio:
                              j.image || j.sourceId
                                ? "9:16"
                                : j.aspect_ratio || "9:16",
                            resolution: j.resolution || initial.resolution,
                            auto: false,
                            title: "",
                          });
                          go("Studio");
                        }}
                      >
                        Reuse prompt
                      </Button>
                      {j.download !== "pending" && ["Ready", "Cancelled", "Failed", "Uploaded"].includes(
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
        {!modal && tab !== "Studio" && !isSettings(tab) && notice}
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
              : modal === "Get started"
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
              {modal === "AutoPush account"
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
                modal === "Chat history" || modal === "AutoPush account"
                  ? "sr-only"
                  : undefined
              }
            >
              {modal === "Get started"
                ? "Connect a video provider to start creating, or add an account for cloud backup and publishing."
                : modal === "Chat history"
                  ? "Open, rename, or archive previous conversations."
                  : modal === "AutoPush account"
                    ? "Sign in with email and password, create an account, or reset a forgotten password."
                    : modal === "Saved prompts"
                      ? "Select a prompt to load it into Studio."
                      : modal === "Sign out?"
                        ? signOutWarning(discard)
                        : selected?.title}
            </DialogDescription>
          </DialogHeader>
          {modal === "Chat history" && sidebar}
          {modal === "Get started" && (
            <div className="add-accounts">
              <Button onClick={() => go("Providers")}>
                <Plus />
                Add provider
              </Button>
              <Button variant="outline" onClick={() => go("Accounts")}>
                <UsersRound />
                Add account
              </Button>
            </div>
          )}
          {modal === "AutoPush account" && (
            <FieldGroup className="auth-form">
              {data.cloud ? (
                <>
                  <div className="account-summary">
                    <ProfileAvatar cloud={data.cloud} />
                    <div className="account-summary-meta">
                      <strong>{data.cloud.name}</strong>
                      <small>{data.cloud.email}</small>
                    </div>
                  </div>
                  <div className="actions wrap photo-actions">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || data.syncing}
                      onClick={() => call("profilePhoto")}
                    >
                      <Upload />
                      {data.cloud.photo ? "Change photo" : "Upload photo"}
                    </Button>
                    {data.cloud.photo && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy || data.syncing}
                        onClick={() => call("profilePhoto", { remove: true })}
                      >
                        <Trash2 /> Remove photo
                      </Button>
                    )}
                  </div>
                  {(error || data.syncError) && (
                    <p role="alert" className="error">{error || data.syncError}</p>
                  )}
                  <p className="account-note">
                    {cloudStatus || backupNote(data.unsaved, data.cloudFull)}
                  </p>
                  <Button
                    variant="outline"
                    disabled={busy || data.syncing || data.restoring}
                    onClick={() => call("sync")}
                  >
                    <Cloud />
                    Restore from cloud
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => signOut()}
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
                      key={authPage}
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
                        {pending === "login" ? "Signing in…" : "Sign in"}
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
                        {pending === "register"
                          ? "Creating account…"
                          : "Create AutoPush account"}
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
          {modal === "First frame" && (
            <img className="example" src={frame?.url} alt="First frame" />
          )}

          {modal === "Upload video" && (
            <>
              {publishing}
              <Button
                disabled={busy || !channel || !form.kids}
                onClick={() =>
                  call("publish", { ...payload, id: selected?.id }, () =>
                    go("Library"),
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
                {selected?.download && " Its cloud copy is deleted too."}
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
          {modal === "Sign out?" && (
            <div className="row removal">
              <Button variant="ghost" onClick={() => show()}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => signOut(discard)}
              >
                {signOutAction(discard)}
              </Button>
            </div>
          )}
          {modal && modal !== "AutoPush account" && notice}
        </DialogContent>
      </Dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
