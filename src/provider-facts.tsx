import { ExternalLink } from "lucide-react";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { providers } from "../desktop/models.mjs";
import type { ProviderId } from "./model-picker";
import "./provider-facts.css";

export type ProviderCheck = {
  authenticated?: boolean;
  pending?: boolean;
  error?: string;
  // The provider refused the key, unlike a check that could not finish.
  rejected?: boolean;
  details?: Record<string, string | undefined>;
};

// Stands in for a fact the provider's API does not return.
export function NotShared({
  label,
  provider,
  fact,
}: {
  label: string;
  provider: ProviderId;
  fact: "credits" | "cost";
}) {
  const { title, hidden } = providers[provider];
  const text = "Not shared by " + title;
  return (
    <div className="not-shared">
      <span>{label}</span>
      <TooltipButton
        variant="ghost"
        size="xs"
        tooltip={(hidden as Record<string, string>)[fact]}
        aria-label={`${label}: ${text}. Open ${title} billing.`}
        onClick={() => void window.studio.call("openBilling", { provider })}
      >
        {text}
        <ExternalLink />
      </TooltipButton>
    </div>
  );
}

export function ProviderDetails({
  provider,
  check,
}: {
  provider: ProviderId;
  check?: ProviderCheck;
}) {
  const { title, facts } = providers[provider];
  const details = check?.details;
  // Until the first answer, only a provider that never tells is certain.
  const unshared = details ? !details.credits : !("credits" in facts);
  const known = Object.entries(facts).filter(([key]) => details?.[key]);
  if (!known.length && !unshared) {
    return null;
  }
  return (
    <div className="provider-facts">
      {known.length > 0 && (
        <dl aria-label={"From " + title}>
          {known.map(([key, label]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{details![key]}</dd>
            </div>
          ))}
        </dl>
      )}
      {unshared && (
        <NotShared label="Credits" provider={provider} fact="credits" />
      )}
    </div>
  );
}
