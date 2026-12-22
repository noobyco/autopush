import { useEffect, useRef } from "react";

const SPACING = 13;
const MIN_RADIUS = 0.4;
const MAX_RADIUS = 3.5;
// Just under 1000 / 30, so a 60 Hz screen draws on every second refresh.
const FRAME_MS = 30;
const MAX_STEP_MS = 100;

function blob(x: number, y: number, t: number) {
  const dx = x - 0.5 - 0.3 * Math.sin(t * 0.31) - 0.2 * Math.sin(t * 0.173 + 1);
  const dy = y - 0.5 - 0.3 * Math.cos(t * 0.23) - 0.2 * Math.sin(t * 0.137 + 2);
  const angle = t * 0.11;
  const u = dx * Math.cos(angle) + dy * Math.sin(angle);
  const v = dy * Math.cos(angle) - dx * Math.sin(angle);
  const length = 0.5 + 0.12 * Math.sin(t * 0.37);
  const breadth = 0.32 + 0.08 * Math.sin(t * 0.29 + 3);
  return Math.exp(-((u / length) ** 2) - (v / breadth) ** 2);
}

function dotSize(x: number, y: number, seconds: number) {
  const first = blob(x, y, seconds);
  const second = blob(x, y, seconds * 0.83 + 50);
  return 1 - (1 - first) * (1 - second);
}

function startTime(seed: string) {
  let hash = 0;
  for (const char of seed) {
    hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  }
  return hash;
}

export function DotField({ seed }: { seed: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext("2d")!;
    const root = document.documentElement;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let seconds = startTime(seed);
    let onScreen = false;
    let frame = 0;
    let last = 0;

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const columns = Math.floor(width / SPACING);
      const rows = Math.floor(height / SPACING);
      const left = (width - (columns - 1) * SPACING) / 2;
      const top = (height - (rows - 1) * SPACING) / 2;
      // Setting the size also clears the canvas and resets its scale.
      canvas.width = Math.round(width * devicePixelRatio);
      canvas.height = Math.round(height * devicePixelRatio);
      context.scale(devicePixelRatio, devicePixelRatio);
      context.fillStyle = getComputedStyle(canvas).color;
      context.beginPath();
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const x = left + column * SPACING;
          const y = top + row * SPACING;
          const size = dotSize(x / width, y / height, seconds);
          const radius = MIN_RADIUS + (MAX_RADIUS - MIN_RADIUS) * size;
          context.moveTo(x + radius, y);
          context.arc(x, y, radius, 0, Math.PI * 2);
        }
      }
      context.fill();
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) {
        return;
      }
      seconds += Math.min(now - last, MAX_STEP_MS) / 1000;
      last = now;
      draw();
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      draw();
      const reduced =
        root.dataset.motion === "reduced" || reducedMotion.matches;
      if (onScreen && !document.hidden && !reduced) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    // Device pixels also change when the window moves to another screen.
    const resize = new ResizeObserver(draw);
    resize.observe(canvas, { box: "device-pixel-content-box" });
    const visibility = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      sync();
    });
    visibility.observe(canvas);
    const settings = new MutationObserver(sync);
    settings.observe(root, { attributes: true });
    reducedMotion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      settings.disconnect();
      reducedMotion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [seed]);
  return <canvas ref={ref} aria-hidden="true" />;
}
