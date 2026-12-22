import { useRef, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUp, WandSparkles } from "lucide-react";
import { Clip } from "./clip-player";
import { isSendKey } from "./general-settings";
import { ratioStyle, type Job } from "./video-job";
import { models } from "../desktop/models.mjs";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import "./editor-view.css";

const RECENT_COUNT = 8;
const editModels = Object.entries(models).flatMap(([id, { name, editSeconds }]) =>
  editSeconds ? [[id, name]] : [],
);

function lengthProblem(source: Job, model: string) {
  const maxSeconds = models[model].editSeconds!;
  if (!source.duration) {
    return "Duration unavailable. Choose a different clip.";
  }
  if (source.duration > maxSeconds) {
    return (
      "This video is too long. Choose a clip up to " + maxSeconds + " seconds."
    );
  }
  return "";
}

function VideoPicker({
  clips,
  onPick,
}: {
  clips: Job[];
  onPick: (id: string) => void;
}) {
  return (
    <div className="editor-picker">
      <h2>Choose a video to edit</h2>
      <p>
        The edit is a new version in Studio and Library. Your original stays
        unchanged.
      </p>
      <div className="editor-recent">
        {clips.slice(0, RECENT_COUNT).map((j) => (
          <Button key={j.id} variant="ghost" onClick={() => onPick(j.id)}>
            <video
              src={"clip://" + j.id + "/video.mp4"}
              preload="metadata"
              muted
              playsInline
              tabIndex={-1}
              aria-hidden="true"
            />
            <span>{j.title}</span>
            <small>
              {[j.duration ? j.duration + "s" : "Unknown length", j.aspect_ratio]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </Button>
        ))}
      </div>
      {clips.length > RECENT_COUNT && (
        <small>Find older videos in the source list below.</small>
      )}
    </div>
  );
}

export function EditorView({
  clips,
  source,
  onSource,
  instruction,
  onInstruction,
  grok,
  busy,
  send,
  time,
  notice,
  onGenerate,
  onConnect,
  onOpenStudio,
}: {
  clips: Job[];
  source?: Job;
  onSource: (id: string) => void;
  instruction: string;
  onInstruction: (value: string) => void;
  grok?: { name: string };
  busy: boolean;
  send: string;
  time: (value: string | number) => string;
  notice: ReactNode;
  onGenerate: (model: string) => void;
  onConnect: () => void;
  onOpenStudio: () => void;
}) {
  const [model, setModel] = useState(editModels[0][0]);
  const change = useRef<HTMLTextAreaElement>(null);
  const problem = source ? lengthProblem(source, model) : "";
  const ready =
    !!grok && !!source && !problem && !busy && !!instruction.trim();
  return (
    <>
      <div className="messages">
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
            <Button variant="outline" onClick={onOpenStudio}>
              Open Studio
              <ArrowRight />
            </Button>
          </Empty>
        ) : source ? (
          <div
            className="editor-stage"
            style={ratioStyle(source.aspect_ratio)}
          >
            <Clip key={source.id} job={source} />
            <small>
              {[
                source.aspect_ratio,
                source.duration && source.duration + "s",
                source.resolution,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
        ) : (
          <VideoPicker
            clips={clips}
            onPick={(id) => {
              onSource(id);
              change.current?.focus();
            }}
          />
        )}
      </div>
      <div className="dock">
        {notice}
        {clips.length > 0 && (
          <>
            <div className="composer">
              <Textarea
                ref={change}
                id="change"
                aria-label="What should change?"
                placeholder="What should change? Turn the sky into a sunset. Keep the camera movement and subject unchanged."
                value={instruction}
                onChange={(e) => onInstruction(e.target.value)}
                onKeyDown={(e) => {
                  if (isSendKey(e, send)) {
                    e.preventDefault();
                    if (ready) {
                      onGenerate(model);
                    }
                  }
                }}
              />
              <div className="toolrow">
                <div className="editor-source">
                  <Select
                    label="Source video"
                    value={source?.id || ""}
                    options={[
                      ["", "Choose a video"],
                      ...clips.map((j) => [
                        j.id,
                        (j.duration ? j.duration + "s · " : "") +
                          j.title +
                          " · " +
                          time(j.created),
                      ]),
                    ]}
                    onValueChange={onSource}
                  />
                </div>
                <div className="model-actions">
                  {grok ? (
                    <Select
                      label="Editing model"
                      value={model}
                      options={editModels}
                      onValueChange={setModel}
                    />
                  ) : (
                    <Button size="sm" variant="outline" onClick={onConnect}>
                      Connect Grok
                    </Button>
                  )}
                  <Button
                    className="generate"
                    disabled={!ready}
                    onClick={() => onGenerate(model)}
                  >
                    <ArrowUp />
                    <span className="sr-only">Generate edit</span>
                  </Button>
                </div>
              </div>
            </div>
            <small
              className={"estimate editor-note" + (problem ? " error" : "")}
              role="status"
            >
              {problem ||
                "Keeps the original length and framing, up to 720p." +
                  (grok
                    ? " Sends this clip to Grok using " +
                      grok.name +
                      ". API charges apply."
                    : "")}
            </small>
          </>
        )}
      </div>
    </>
  );
}
