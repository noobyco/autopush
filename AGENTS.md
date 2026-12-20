# AGENTS.md

Guidelines for agents working in the **AutoPush** repository.

## Mandatory UI Theme Rule

**On every UI modification (new component, edit, refactor, or fix), verify that every touched component strictly follows the user's selected theme.**

- Use semantic CSS theme tokens—never hardcoded hex/rgb colors for surfaces, text, borders, icons, overlays, or accents:
  - Surfaces: `var(--background)`, `var(--card)`, `var(--popover)`, `var(--sidebar, var(--card))`, `var(--chrome, var(--background))`, `var(--muted)`, `var(--secondary)`, `var(--accent)`
  - Text & icons: `var(--foreground)`, `var(--muted-foreground)`, `var(--card-foreground)`, `var(--popover-foreground)`, `var(--primary-foreground)`, `var(--sidebar-foreground, var(--foreground))`
  - Borders & focus rings: `var(--border)`, `var(--input)`, `var(--ring)`, `var(--sidebar-border, var(--border))`
  - Semantic statuses: `var(--primary)`, `var(--destructive)`, `var(--success)`, `var(--warning)`
- For translucent overlays, hover states, and menus, derive from theme tokens with `color-mix(in srgb, ...)` and respect `var(--glass, 100%)` on popovers/dialogs.
- Check both **dark** and **light** theme modes (plus custom themes like Omarchy and C Matrix) so text contrast and borders remain legible.
- Respect `html[data-motion="reduced"]` for any new CSS transitions or animations.
- Only keep hardcoded colors for fixed third-party brand logos or artwork backing that must not invert.

## Mandatory dropdown style — T3 Code Select

- Use the shared **Select** from `@/components/ui/select` for every single-value dropdown in AutoPush. The reference is T3 Code → Settings → Appearance → Chat width (“Wide”). Keep the `select-trigger`, `select-popup`, and `select-item` slots. Do not introduce native selects, NativeSelect, or per-screen dropdown implementations.
- Use the shared styling in `src/components/ui/select.css`. On desktop use a 28px trigger, small trailing chevron, right-aligned popup with a 4px gap and 4px inset, and 28px rows. Highlight the selected row with a subtle fill. Preserve keyboard navigation, typeahead, visible focus, collision handling, and larger touch targets.
- For action menus use Radix DropdownMenu with the shared `menu-popup` and `menu-item` slots. Keep multi-control panels such as the provider/model picker as popovers and use Select for individual dropdowns inside them. Always inherit the active theme, font and glass setting.

## Icon button hover style

- Keep icon-only ghost buttons consistent with the Grok and Google provider buttons in the model picker: use the shared muted hover surface, foreground icon color, rounded shape and visible keyboard focus. Do not add a one-off hover color or shape for an icon button. For controls over video or artwork, use a translucent mix of the same semantic theme tokens so the icon remains legible.
