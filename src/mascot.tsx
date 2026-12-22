import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createMotion, type Motion } from "./mascot-motion";
import { createScene, FOOT, GROUND, VIEW } from "./mascot-scene";
import artwork from "./assets/mascot-body.webp?inline";
import mark from "./assets/logo.png";
import "./mascot.css";

const MAX_PIXELS = 1600;
const MAX_STEP = 0.05;
// Matches the time per letter in mascot.css.
const LETTER_SECONDS = 0.035;
// Long enough to read. The first trick starts after this.
const READING_SECONDS = 3;
const HELLO_DELAY = 0.9;
const WAVE_DELAY = 0.15;

// Drawn on a canvas that is larger than the logo, so jumps and sparks have room.
export function Mascot({ greeting }: { greeting?: string }) {
  const host = useRef<HTMLButtonElement>(null);
  const motion = useRef<Motion | undefined>(undefined);
  const greeted = useRef(false);
  const [failed, setFailed] = useState(false);
  const [first, setFirst] = useState(true);

  useEffect(() => {
    const button = host.current!;
    const root = document.documentElement;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    let scene: ReturnType<typeof createScene>;
    const life = createMotion((effect, pose) => scene?.emit(effect, pose));
    motion.current = life;
    let frame = 0;
    let last = 0;
    let onScreen = false;
    let removed = false;

    const reduced = () =>
      root.dataset.motion === "reduced" || reducedMotion.matches;
    const draw = (dt: number) => scene?.draw(life.pose, dt, life.trailing);
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, MAX_STEP);
      last = now;
      if (dt > 0) {
        life.advance(dt);
        draw(dt);
      }
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (!scene) {
        return;
      }
      if (reduced()) {
        life.rest();
        draw(0);
      } else if (onScreen && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    const resize = new ResizeObserver(() => {
      const pixels = canvas.clientWidth * devicePixelRatio;
      canvas.width = canvas.height = Math.min(MAX_PIXELS, Math.round(pixels));
      draw(0);
    });
    const visibility = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      sync();
    });
    const settings = new MutationObserver(sync);
    const look = (event: PointerEvent) => {
      const box = button.getBoundingClientRect();
      life.lookAt(
        (event.clientX - box.left - box.width * 0.7) / 260,
        (event.clientY - box.top - box.height * 0.5) / 200,
      );
    };
    const fail = (event?: Event) => {
      event?.preventDefault();
      if (!removed) {
        setFailed(true);
      }
    };

    const image = new Image();
    image.src = artwork;
    image
      .decode()
      .then(() => {
        if (removed) {
          return;
        }
        scene = createScene(canvas, image);
        if (!scene) {
          fail();
          return;
        }
        button.append(canvas);
        resize.observe(canvas, { box: "device-pixel-content-box" });
        visibility.observe(button);
        sync();
      })
      .catch(() => fail());
    canvas.addEventListener("webglcontextlost", fail);
    settings.observe(root, { attributeFilter: ["data-motion"] });
    reducedMotion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pointermove", look, { passive: true });
    return () => {
      removed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      settings.disconnect();
      reducedMotion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", look);
      canvas.remove();
      scene?.destroy();
    };
  }, []);

  useEffect(() => {
    if (greeted.current) {
      setFirst(false);
      motion.current!.play("wave");
    } else {
      motion.current!.play("enter", "wave");
    }
    if (greeting) {
      motion.current!.say(
        greeting.length * LETTER_SECONDS,
        greeted.current ? WAVE_DELAY : HELLO_DELAY,
      );
    }
    greeted.current = true;
  }, [greeting]);

  return (
    <button
      ref={host}
      type="button"
      className="mascot"
      aria-label="AutoPush mascot"
      onClick={() => motion.current!.trick()}
      style={
        {
          "--mascot-view": VIEW,
          "--mascot-left": FOOT.x - VIEW / 2,
          "--mascot-top": FOOT.y + GROUND - VIEW,
          "--letter": LETTER_SECONDS + "s",
          "--said":
            (greeting ?? "").length * LETTER_SECONDS + READING_SECONDS + "s",
          "--hello": (first ? HELLO_DELAY : WAVE_DELAY) + "s",
        } as CSSProperties
      }
    >
      {failed && <img src={mark} alt="" />}
      {greeting && (
        <span className="mascot-says" key={greeting}>
          <span className="sr-only">{greeting}</span>
          <span aria-hidden="true">
            {greeting.split(" ").map((word, index, words) => (
              <span className="mascot-word" key={index}>
                {[...word].map((letter, at) => (
                  <i
                    key={at}
                    style={
                      {
                        "--at": words.slice(0, index).join(" ").length + at,
                      } as CSSProperties
                    }
                  >
                    {letter}
                  </i>
                ))}{" "}
              </span>
            ))}
          </span>
        </span>
      )}
    </button>
  );
}
