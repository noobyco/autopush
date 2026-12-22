import { useEffect, useRef, useState } from "react";
import { pets, type PetName } from "./pet-bodies";
import { createPetView, VIEW } from "./pet-view";
import "./pets.css";

// Size of one pet unit on the screen, in CSS pixels.
const UNIT = 66;
const PREVIEW_UNIT = 116;
const MAX_STEP = 0.05;
const NOTICES = 260;
const PET_AGAIN = 5000;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const isReduced = () =>
  document.documentElement.dataset.motion === "reduced" ||
  reducedMotion.matches;

// Runs `draw` on every frame while the window is visible. With reduced motion it
// runs once, so the pet stays in place.
function animate(draw: (dt: number) => void) {
  let frame = 0;
  let last = 0;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, MAX_STEP);
    last = now;
    if (dt > 0) {
      draw(dt);
    }
  };
  const sync = () => {
    cancelAnimationFrame(frame);
    if (isReduced()) {
      draw(0);
    } else if (!document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const settings = new MutationObserver(sync);
  settings.observe(document.documentElement, {
    attributeFilter: ["data-motion"],
  });
  reducedMotion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
  return () => {
    cancelAnimationFrame(frame);
    settings.disconnect();
    reducedMotion.removeEventListener("change", sync);
    document.removeEventListener("visibilitychange", sync);
  };
}

// Walks along the bottom of the window. It never takes clicks from the app.
export function WalkingPet({ name }: { name: PetName }) {
  const host = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = host.current!;
    const view = createPetView(name);
    const { life } = view;
    const margin = 0.8 * UNIT;
    let petted = 0;
    const measure = () => {
      life.width = Math.max(1, (innerWidth - 2 * margin) / UNIT);
    };
    const move = (event: PointerEvent) => {
      if (isReduced()) {
        return;
      }
      const x = event.clientX - margin - life.x * UNIT;
      const y = event.clientY - (innerHeight - UNIT * 0.55);
      const now = performance.now();
      const touching = Math.hypot(x, y) < UNIT * 0.45;
      if (touching && !life.move && now - petted > PET_AGAIN) {
        petted = now;
        life.play("love");
      } else if (Math.hypot(x, y) < NOTICES) {
        life.lookAt(x / 130, -y / 130);
      }
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("pointermove", move, { passive: true });
    const stop = animate((dt) => {
      if (dt) {
        view.advance(dt);
      }
      const left = margin + (life.x - VIEW.width / 2) * UNIT;
      canvas.style.translate = `${left}px 0`;
      canvas.hidden = !view.paint(canvas, UNIT * devicePixelRatio);
    });
    return () => {
      stop();
      window.removeEventListener("resize", measure);
      window.removeEventListener("pointermove", move);
      view.destroy();
    };
  }, [name]);

  return (
    <canvas
      ref={host}
      className="walking-pet"
      aria-hidden="true"
      style={{ width: VIEW.width * UNIT, height: VIEW.height * UNIT }}
    />
  );
}

// Shows a pet in place. While `active`, it plays its moves one after another.
export function PetPreview({
  name,
  active,
}: {
  name: PetName;
  active: boolean;
}) {
  const host = useRef<HTMLCanvasElement>(null);
  const view = useRef<ReturnType<typeof createPetView> | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const created = createPetView(name, true);
    view.current = created;
    if (!created.paint(host.current!, PREVIEW_UNIT * devicePixelRatio)) {
      setFailed(true);
    }
    return () => {
      created.destroy();
      view.current = undefined;
    };
  }, [name]);

  useEffect(() => {
    if (!active || failed) {
      return;
    }
    const { moves } = pets[name];
    let next = 0;
    let wait = 0.15;
    return animate((dt) => {
      const { life } = view.current!;
      if (dt) {
        if (!life.move) {
          wait -= dt;
          if (wait < 0) {
            life.play(moves[next % moves.length]);
            next++;
            wait = 0.7;
          }
        }
        view.current!.advance(dt);
      }
      view.current!.paint(host.current!, PREVIEW_UNIT * devicePixelRatio);
    });
  }, [name, active, failed]);

  return (
    <span className="pet-preview" aria-hidden="true">
      <canvas ref={host} />
    </span>
  );
}
