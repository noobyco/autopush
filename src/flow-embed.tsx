import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, RotateCw, X } from "lucide-react";
import googleIcon from "./assets/providers/google-color.svg";
import { Button } from "@/components/ui/button";

export function FlowEmbed({
  job,
  hidden,
  onCancel,
}: {
  job: { id: string; prompt: string; flowStatus?: string };
  hidden?: boolean;
  onCancel: () => void;
}) {
  const slotRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = slotRef.current;
    if (!el) return;
    let raf = 0;

    const sendBounds = () => {
      if (hidden) {
        void window.studio
          .call("flowBounds", { id: job.id, visible: false })
          .catch(() => {});
        return;
      }
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const left = Math.max(0, r.left);
      const top = Math.max(0, r.top);
      const right = Math.min(vw, r.right);
      const bottom = Math.min(vh, r.bottom);
      const width = right - left;
      const height = bottom - top;
      const visible = width >= 80 && height >= 80;
      void window.studio
        .call("flowBounds", {
          id: job.id,
          visible,
          bounds: visible
            ? {
                x: Math.round(left),
                y: Math.round(top),
                width: Math.round(width),
                height: Math.round(height),
              }
            : undefined,
        })
        .catch(() => {});
    };

    const schedule = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(sendBounds);
    };

    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      void window.studio
        .call("flowBounds", { id: job.id, visible: false })
        .catch(() => {});
    };
  }, [job.id, hidden]);

  async function copyPrompt() {
    await window.studio
      .call("flowCopy", { id: job.id, text: job.prompt })
      .catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="flow-embed" role="region" aria-label="Google Flow">
      <div className="flow-embed-bar">
        <div className="flow-embed-title">
          <img src={googleIcon} width="14" height="14" alt="" />
          <span>Google Flow</span>
          <small className="flow-embed-status">
            {job.flowStatus || "Prompt copied · Ctrl+V → Generate → Download"}
          </small>
        </div>
        <div className="flow-embed-actions">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="flow-embed-btn"
            onClick={() => void copyPrompt()}
            title="Copy prompt"
          >
            {copied ? <Check /> : <Copy />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="flow-embed-btn"
            aria-label="Reload Flow"
            title="Reload Flow"
            onClick={() =>
              void window.studio.call("flowReload", { id: job.id }).catch(() => {})
            }
          >
            <RotateCw />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="flow-embed-btn"
            aria-label="Open in browser"
            title="Open this Flow page in your browser"
            onClick={() =>
              void window.studio
                .call("flowOpenExternal", { id: job.id })
                .catch(() => {})
            }
          >
            <ExternalLink />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="flow-embed-btn flow-embed-close"
            aria-label="Close Flow"
            title="Cancel and close Flow"
            onClick={onCancel}
          >
            <X />
          </Button>
        </div>
      </div>
      <div className="flow-embed-viewport" ref={slotRef}>
        <div className="flow-embed-fallback">
          <span>
            {hidden
              ? "Flow paused while dialog is open."
              : "Loading Google Flow…"}
          </span>
        </div>
      </div>
    </div>
  );
}
