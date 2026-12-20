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
