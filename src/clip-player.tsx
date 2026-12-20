import { useEffect, useRef, useState, type ReactNode } from "react";
import { DropdownMenu as Menu } from "radix-ui";
import {
  Check,
  ChevronRight,
  Download,
  EllipsisVertical,
  FolderOpen,
  Gauge,
  GripVertical,
  Link2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Send,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import "./clip-player.css";

type ClipInfo = {
  id: string;
  title: string;
  video?: string;
  visibility: string;
};
const apps = ["WhatsApp", "Telegram", "Instagram", "Gmail"];
const clock = (seconds: number) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0");

function Submenu({
  title,
  icon,
  children,
  container,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  container?: HTMLElement;
}) {
  return (
    <Menu.Sub>
      <Menu.SubTrigger data-slot="menu-item">
        {icon}
        {title}
        <ChevronRight className="ml-auto" />
      </Menu.SubTrigger>
      <Menu.Portal container={container}>
        <Menu.SubContent
          data-slot="menu-popup"
          className="clip-menu"
          sideOffset={3}
          collisionPadding={8}
        >
          {children}
        </Menu.SubContent>
      </Menu.Portal>
    </Menu.Sub>
  );
}

export function Clip({ job }: { job: ClipInfo }) {
  const video = useRef<HTMLVideoElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const seeking = useRef(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [destination, setDestination] = useState("");
  const [error, setError] = useState("");
  const container = expanded ? dialog.current! : undefined;

  useEffect(() => {
    const media = video.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (!media.hasAttribute("src"))
          media.src = "clip://" + job.id + "/video.mp4";
      } else if (
        document.pictureInPictureElement !== media &&
        !dialog.current?.open
      ) {
        media.pause();
        media.removeAttribute("src");
        media.load();
      }
    });
    observer.observe(media);
    return () => observer.disconnect();
  }, [job.id]);

  function expand() {
    const box = slot.current!;
    const modal = dialog.current!;
    // A state-preserving move keeps playback and the original scroll position.
    box.style.height = box.offsetHeight + "px";
    modal.showModal();
    modal.moveBefore(player.current!, null);
    setExpanded(true);
  }
  function collapse() {
    if (!dialog.current?.open) return;
    slot.current!.moveBefore(player.current!, null);
    slot.current!.style.removeProperty("height");
    dialog.current.close();
    setExpanded(false);
  }
  useEffect(() => {
    if (!expanded) return;
    void window.studio.call("clipFullscreen", true);
    window.addEventListener("exit-clip", collapse);
    return () => {
      window.removeEventListener("exit-clip", collapse);
      void window.studio.call("clipFullscreen", false);
    };
  }, [expanded]);

  async function perform(task: () => Promise<unknown>) {
    setError("");
    try {
      await task();
    } catch (e) {
      setError(String(e).split("Error: ").pop() || "Action failed.");
    }
  }
  function toggle() {
    const media = video.current!;
    if (media.paused) void perform(() => media.play());
    else media.pause();
  }
  function send(app: string, link: boolean) {
    if (!link) {
      if (expanded) collapse();
      setDestination(app);
    }
    void perform(() =>
      window.studio.call("sendClip", { id: job.id, app, link }),
    );
  }

  return (
    <>
      <div className="clip-slot" ref={slot}>
        <div className="clip-player" ref={player} data-playing={playing}>
          <video
            ref={video}
            loop
            playsInline
            preload="metadata"
            aria-label={job.title}
            onClick={toggle}
            onDoubleClick={expanded ? collapse : expand}
            onLoadedMetadata={(e) => {
              const media = e.currentTarget;
              setDuration(Number.isFinite(media.duration) ? media.duration : 0);
              if (media.videoHeight)
                player.current?.style.setProperty(
                  "--clip-ratio",
                  String(media.videoWidth / media.videoHeight),
                );
              media.playbackRate = speed;
            }}
            onDurationChange={({ currentTarget: media }) => {
              if (Number.isFinite(media.duration)) setDuration(media.duration);
            }}
            onTimeUpdate={(e) => {
              if (!seeking.current) setTime(e.currentTarget.currentTime);
            }}
            onPlay={(e) => {
              setPlaying(true);
              document.querySelectorAll("video").forEach((v) => {
                if (v !== e.currentTarget) v.pause();
              });
            }}
            onPause={() => setPlaying(false)}
            onError={() => setError("Could not load this video.")}
          />
          <div className="clip-controls">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={playing ? "Pause video" : "Play video"}
              onClick={toggle}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
            <span>
              {clock(time)} / {clock(duration)}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={() => {
                video.current!.muted = !muted;
                setMuted(!muted);
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </Button>
            <input
              type="range"
              className="clip-volume"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.01}
              defaultValue={1}
              onChange={(e) => {
                const media = video.current!;
                media.volume = +e.target.value;
                media.muted = media.volume === 0;
                setMuted(media.muted);
              }}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={expanded ? "Exit fullscreen" : "Fullscreen"}
              onClick={expanded ? collapse : expand}
            >
              {expanded ? <Minimize /> : <Maximize />}
            </Button>
            <Menu.Root>
              <Menu.Trigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Video options"
                >
                  <EllipsisVertical />
                </Button>
              </Menu.Trigger>
              <Menu.Portal container={container}>
                <Menu.Content
                  data-slot="menu-popup"
                  className="clip-menu"
                  side="top"
                  align="end"
                  sideOffset={5}
                  collisionPadding={8}
                >
                  <Menu.Item
                    data-slot="menu-item"
                    onSelect={() =>
                      void perform(() =>
                        window.studio.call("saveClip", { id: job.id }),
                      )
                    }
                  >
                    <Download />
                    Download
                  </Menu.Item>
                  <Submenu
                    title="Send to"
                    icon={<Send />}
                    container={container}
                  >
                    <Menu.Label>Video file · drag to attach</Menu.Label>
                    {apps.map((app) => (
                      <Menu.Item
                        data-slot="menu-item"
                        key={app}
                        onSelect={() => send(app, false)}
                      >
                        {app}
                      </Menu.Item>
                    ))}
                    {job.video &&
                      ["public", "unlisted"].includes(job.visibility) && (
                        <>
                          <Menu.Label>
                            <Link2 /> YouTube link
                          </Menu.Label>
                          {apps
                            .filter((app) => app !== "Instagram")
                            .map((app) => (
                              <Menu.Item
                                data-slot="menu-item"
                                key={app}
                                onSelect={() => send(app, true)}
                              >
                                {app}
                              </Menu.Item>
                            ))}
                        </>
                      )}
                  </Submenu>
                  <Submenu
                    title="Playback speed"
                    icon={<Gauge />}
                    container={container}
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                      <Menu.Item
                        key={rate}
                        data-slot="menu-item"
                        onSelect={() => {
                          video.current!.playbackRate = rate;
                          setSpeed(rate);
                        }}
                      >
                        {rate === 1 ? "Normal" : rate + "×"}
                        {speed === rate && <Check className="ml-auto" />}
                      </Menu.Item>
                    ))}
                  </Submenu>
                  {document.pictureInPictureEnabled && (
                    <Menu.Item
                      data-slot="menu-item"
                      onSelect={() =>
                        void perform(async () => {
                          if (
                            document.pictureInPictureElement === video.current
                          )
                            await document.exitPictureInPicture();
                          else {
                            if (expanded) collapse();
                            await video.current!.requestPictureInPicture();
                          }
                        })
                      }
                    >
                      <PictureInPicture2 />
                      Picture in picture
                    </Menu.Item>
                  )}
                  <Menu.Item
                    data-slot="menu-item"
                    onSelect={() =>
                      void perform(() =>
                        window.studio.call("show", { id: job.id }),
                      )
                    }
                  >
                    <FolderOpen />
                    Show in folder
                  </Menu.Item>
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
            <input
              type="range"
              className="clip-seek"
              aria-label="Seek video"
              disabled={!duration}
              onPointerDown={() => { seeking.current = true; }}
              onLostPointerCapture={() => { seeking.current = false; }}
              onPointerUp={() => { seeking.current = false; }}
              onPointerCancel={() => { seeking.current = false; }}
              min={0}
              max={duration}
              step={0.01}
              value={Math.min(time, duration)}
              onChange={(e) => {
                video.current!.currentTime = +e.target.value;
                setTime(+e.target.value);
              }}
            />
          </div>
          {(destination || error) && (
            <div className="clip-message">
              {error ? (
                <span role="alert">{error}</span>
              ) : (
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.preventDefault();
                    window.dragClip(job.id);
                  }}
                  onClick={() =>
                    void perform(() =>
                      window.studio.call("show", { id: job.id }),
                    )
                  }
                >
                  <GripVertical />
                  Drag MP4 to {destination} or click to locate
                </button>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Dismiss"
                onClick={() => {
                  setDestination("");
                  setError("");
                }}
              >
                <X />
              </Button>
            </div>
          )}
        </div>
      </div>
      <dialog
        ref={dialog}
        className="clip-dialog"
        aria-label="Fullscreen video"
        onCancel={(e) => {
          e.preventDefault();
          collapse();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) collapse();
        }}
      >
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close fullscreen video"
          onClick={collapse}
        >
          <X />
        </Button>
      </dialog>
    </>
  );
}
