import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowRight, Check, ChevronDown } from "lucide-react";
import { DotField } from "./dot-field";
import { Button } from "@/components/ui/button";
import { Mascot } from "./mascot";
import mark from "./assets/logo.png";
import "./setup-flow.css";

const steps = ["account", "providers", "youtube", "ready"] as const;
export type SetupStep = (typeof steps)[number];
const stepNames: Partial<Record<SetupStep, string>> = {
  account: "Account",
  providers: "Video provider",
  youtube: "YouTube",
};
const progressKey = "setupStep";

export function savedSetupStep() {
  return steps.find((step) => step === localStorage.getItem(progressKey));
}

export function saveSetupStep(step?: SetupStep) {
  if (step) {
    localStorage.setItem(progressKey, step);
  } else {
    localStorage.removeItem(progressKey);
    localStorage.setItem("onboarded", "1");
  }
}

export function isEarlier(step: SetupStep, than: SetupStep) {
  return steps.indexOf(step) < steps.indexOf(than);
}

export function animateSetup(update: () => void) {
  const reduced =
    document.documentElement.dataset.motion === "reduced" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    update();
    return;
  }
  const transition = document.startViewTransition(() => flushSync(update));
  // Rejects when the browser skips the animation. The update still happens.
  transition.ready.catch(() => {});
}

type Provider = {
  id: string;
  name: string;
  icon: ReactNode;
  description: string;
  connected?: string;
  form: ReactNode;
};

function Tile({ children, done }: { children: ReactNode; done?: boolean }) {
  return (
    <span className="setup-tile" data-done={done}>
      <span>{children}</span>
      {done && (
        <i>
          <Check />
        </i>
      )}
    </span>
  );
}

function ProviderList({
  providers,
  onChange,
}: {
  providers: Provider[];
  onChange: () => void;
}) {
  const [open, setOpen] = useState(
    () => providers.find((provider) => !provider.connected)?.id,
  );
  return (
    <div className="setup-providers">
      {providers.map((provider) => {
        const expanded = open === provider.id && !provider.connected;
        return (
          <section key={provider.id} data-open={expanded}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={"setup-" + provider.id}
              disabled={!!provider.connected}
              onClick={() => {
                onChange();
                setOpen(expanded ? undefined : provider.id);
              }}
            >
              {provider.icon}
              <span>
                <strong>{provider.name}</strong>
                <small>{provider.connected || provider.description}</small>
              </span>
              {provider.connected ? (
                <span className="setup-connected">
                  <Check /> Connected
                </span>
              ) : (
                <ChevronDown />
              )}
            </button>
            <div id={"setup-" + provider.id} className="setup-key">
              {expanded && <div>{provider.form}</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function hello(page: string, name?: string) {
  if (name) {
    return "Hi, " + name + "! Good to see you.";
  }
  if (page === "signup") {
    return "Hi! Welcome to AutoPush. Let's get you set up.";
  }
  return page === "signin"
    ? "Hi again! Good to see you."
    : "No worries, we'll get you back in.";
}

export function SetupFlow({
  step,
  back,
  onStep,
  onFinish,
  onProviderChange,
  notice,
  account,
  providers,
  youtube,
}: {
  step: SetupStep;
  back: boolean;
  onStep: (step: SetupStep) => void;
  onFinish: () => void;
  onProviderChange: () => void;
  notice: ReactNode;
  account: {
    page: string;
    title: string;
    description: string;
    form: ReactNode;
    connected?: string;
    name?: string;
    summary: ReactNode;
  };
  providers: Provider[];
  youtube: {
    icon: ReactNode;
    connected?: string;
    description: string;
    action: ReactNode;
  };
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const position = steps.indexOf(step);
  const firstName = account.name?.trim().split(/\s+/)[0];
  const provider = providers
    .filter((item) => item.connected)
    .map((item) => item.name)
    .join(", ");
  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  function proceed(done: boolean, hint: string) {
    return (
      <div className="setup-next">
        <Button
          type="button"
          variant={done ? "default" : "ghost"}
          onClick={() => onStep(steps[position + 1])}
        >
          {done ? "Continue" : "Skip for now"}
          {done && <ArrowRight />}
        </Button>
        {!done && <small>{hint}</small>}
      </div>
    );
  }

  const screens: Record<
    SetupStep,
    { title: string; description: string; body: ReactNode; emblem: ReactNode }
  > = {
    account: {
      title: account.connected ? "You are signed in" : account.title,
      description: account.connected
        ? "Your videos, chats and saved prompts stay backed up."
        : account.description,
      body: (
        <>
          {account.connected ? account.summary : account.form}
          {proceed(
            !!account.connected,
            "To do this later, choose Sign in at the bottom of the sidebar.",
          )}
        </>
      ),
      emblem: <Mascot greeting={hello(account.page, firstName)} />,
    },
    providers: {
      title: "Connect a video provider",
      description:
        "AutoPush creates videos with your own API key. It is encrypted and stays on this computer.",
      body: (
        <>
          <ProviderList providers={providers} onChange={onProviderChange} />
          {proceed(
            !!provider,
            "You need one to create videos. Add it later in My settings, Providers.",
          )}
        </>
      ),
      emblem: providers.map((item) => (
        <Tile key={item.id} done={!!item.connected}>
          {item.icon}
        </Tile>
      )),
    },
    youtube: {
      title: youtube.connected ? "YouTube is connected" : "Publish to YouTube",
      description: youtube.connected
        ? "You can upload finished videos to " + youtube.connected + "."
        : youtube.description,
      body: (
        <>
          {!youtube.connected && youtube.action}
          {proceed(
            !!youtube.connected,
            "Connect it later in My settings, Accounts.",
          )}
        </>
      ),
      emblem: (
        <>
          <Tile>
            <img src={mark} alt="" />
          </Tile>
          <span className="setup-link">
            <i />
            <i />
            <i />
          </span>
          <Tile done={!!youtube.connected}>{youtube.icon}</Tile>
        </>
      ),
    },
    ready: {
      title: provider ? "You are ready to create" : "Setup is done",
      description: provider
        ? "You can change any of this later."
        : "Look around first. To create a video, connect a video provider.",
      body: (
        <>
          <ul className="setup-summary">
            {[
              [
                "AutoPush account",
                account.connected,
                "Choose Sign in at the bottom of the sidebar.",
              ],
              [
                "Video provider",
                provider,
                "Add one in My settings, Providers.",
              ],
              [
                "YouTube",
                youtube.connected,
                "Connect it in My settings, Accounts.",
              ],
            ].map(([name, connected, hint]) => (
              <li key={name} data-done={!!connected}>
                <i>{connected && <Check />}</i>
                <span>
                  <strong>{name}</strong>
                  <small>{connected || hint}</small>
                </span>
              </li>
            ))}
          </ul>
          <Button type="button" onClick={onFinish}>
            Open Studio
            <ArrowRight />
          </Button>
        </>
      ),
      emblem: (
        <Mascot
          greeting={
            (provider ? "All set" : "Come on in") +
            (firstName ? ", " + firstName : "") +
            (provider ? "! Let's make something." : "! Take a look around.")
          }
        />
      ),
    },
  };
  const screen = screens[step];
  return (
    <main className="setup" data-back={back}>
      <div className="setup-bar">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Back"
          disabled={!position}
          onClick={() => onStep(steps[position - 1])}
        >
          <ArrowLeft />
        </Button>
        <ol>
          {steps
            .filter((item) => stepNames[item])
            .map((item, index) => (
              <li
                key={item}
                data-reached={index <= position}
                aria-current={item === step ? "step" : undefined}
              >
                <span className="sr-only">{stepNames[item]}</span>
              </li>
            ))}
        </ol>
        {step !== "ready" && (
          <Button type="button" variant="outline" size="sm" onClick={onFinish}>
            Skip to Studio
          </Button>
        )}
      </div>
      <div className="setup-panel">
        <div className="setup-body" key={step + account.page}>
          <h1 ref={heading} tabIndex={-1}>
            {screen.title}
          </h1>
          <p>{screen.description}</p>
          {notice}
          {screen.body}
        </div>
      </div>
      <div className="setup-stage">
        <DotField seed="setup" />
        <div className="setup-emblem" key={step}>
          {screen.emblem}
        </div>
      </div>
    </main>
  );
}
