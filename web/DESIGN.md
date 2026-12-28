# quick-ejari design guardrail

Adapted from the Mercury DESIGN.md in [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) (MIT). Mercury's structure is borrowed; its indigo and violet palette is not. quick-ejari keeps its own slate and gold identity so the tool reads as a compliance utility, not a bank.

## Tone

Quiet, precise, low-drama. The user is checking government-bound paperwork, so the interface stays flat and legible: no gradients, no decorative shadows, no motion beyond short state transitions.

## Colour

| Token | Value | Use |
|---|---|---|
| `background` | `#ffffff` | Page canvas |
| `muted` | `#f8fafc` | Section fills, table headers, quiet panels |
| `border` | `#e2e8f0` | 1px hairlines; cards separate by fill first, border second |
| `foreground` | `#0f172a` | Primary text |
| `muted-foreground` | `#64748b` | Secondary text, captions |
| `primary` | `#0f172a` | The single main action per view |
| `accent` | `#c9a227` | Brand gold: header Sign in, the logo mark, focus ring. Never used as a large fill |
| `destructive` | `#b91c1c` | Errors only |
| `warning` | `#b45309` | Warnings, trial limit reached |

Rules:

- One solid `primary` button per group. Secondary actions use outline or ghost.
- Status colours (emerald pass, amber warning, red error) belong to validation results only, never to chrome.
- Gold marks identity and focus. It is not a success colour and not a CTA fill on body content.
- Text contrast must hold at 4.5:1. Gold buttons carry dark text (`#0f172a`), never white.

## Type

- System UI stack, no web fonts (the app must run air-gapped).
- Headings: `font-semibold`, tracking tight at large sizes. Body: 400.
- Eyebrows: 12px uppercase, tracking wide, muted.
- Tabular numerals for counts, dates and money (`tabular-nums`).
- No em dashes in copy. Use commas, colons or the word "to".

## Layout

- 8px base spacing. Content column max 1024px on marketing pages, 720px on prose pages, 448px on auth.
- Controls 36 to 40px tall (44px minimum touch target on mobile nav).
- Radius: 6px controls, 8px inputs and small surfaces, 12px cards.
- Elevation is tonal. Cards use fill and a hairline border; no drop shadows beyond a whisper if a floating element needs it.

## Components

- `Button` (default/secondary/outline/ghost/destructive, sm/default/lg/icon).
- `Card` with `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`.
- `Input`, `Label`, `Badge`, `Alert`, `Progress`, `Table`, `InputOTP`.
- Tables: header row muted, no vertical rules, one hairline between rows, numbers right or tabular.

## Do not

- No heavy drop shadows, gradient chrome, glassmorphism or animated page transitions.
- No font weight above 600.
- No marketing-style hero inside the signed-in tool.
- No invented data: empty states say what is missing and how to fill it.
