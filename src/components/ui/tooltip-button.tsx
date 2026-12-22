import { Tooltip } from "radix-ui";
import { Button, type ButtonProps } from "@/components/ui/button";

export function TooltipButton({
  tooltip,
  tooltipSide = "top",
  children,
  ...props
}: ButtonProps & { tooltip: string; tooltipSide?: "top" | "right" | "bottom" | "left" }) {
  return (
    <Tooltip.Provider delayDuration={250}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <Button {...props} aria-label={props["aria-label"] ?? tooltip}>
            {children}
          </Button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side={tooltipSide}
            sideOffset={6}
            className="app-tooltip pointer-events-none z-[100] max-w-72 rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md ring-1 ring-border"
          >
            {tooltip}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
