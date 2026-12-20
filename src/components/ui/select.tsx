import { ChevronDown } from "lucide-react";
import { Select as Primitive } from "radix-ui";
import "./select.css";

type Props = {
  id?: string;
  label: string;
  value: string | number;
  options: string[][];
  onValueChange: (value: string) => void;
};

// Radix reserves the empty string for clearing. AutoPush uses it as a
// selectable value for audience and source video.
export function Select({ id, label, value, options, onValueChange }: Props) {
  return (
    <Primitive.Root
      value={"v:" + value}
      onValueChange={(next) => onValueChange(next.slice(2))}
    >
      <Primitive.Trigger id={id} aria-label={label} data-slot="select-trigger">
        <Primitive.Value />
        <Primitive.Icon asChild>
          <ChevronDown aria-hidden="true" />
        </Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          data-slot="select-popup"
          position="popper"
          align="end"
          sideOffset={4}
          collisionPadding={8}
          aria-label={label}
        >
          <Primitive.Viewport>
            {options.map(([key, text]) => (
              <Primitive.Item
                data-slot="select-item"
                key={key}
                value={"v:" + key}
                textValue={text}
              >
                <Primitive.ItemText>{text}</Primitive.ItemText>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
