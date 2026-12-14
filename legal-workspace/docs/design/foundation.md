# Design foundation

For contributors: developers, reviewers and coding agents. This page records the Legal Workspaces visual foundation approved by the user on December 13, 2026, and how the code implements it. The approved source is the user's private "Legal Workspaces design system" artifact; this page is the copy that ships with the code.

## Principles

- **Calm and established.** Navy on cream, like letterhead; at night, cream on midnight blue. Serif headings, a plain sans for everything else, generous space and soft corners.
- **One orange spark.** Brand orange (`brand-orange`) marks what is live: the logo's fourth module, the active navigation item and the dot on new work. It is never used for text and never for warnings.
- **The promise.** "Your matters, contracts and deadlines, as you left them. New work logged as it arrives, finished work cleared away." Signed-out pages show it in the brand panel.
- **Never colour alone.** Every status has its own icon and words. Notice and info alerts are both blue, so their fill and their icon (! or i) tell them apart.
- **Removing things starts quiet, then confirms.** See [Confirm step](#confirm-step).

## Colour tokens

Components use semantic tokens only, never a hex value. They are defined once in `app/globals.css` as `--lw-*` custom properties, switch with `prefers-color-scheme`, and are exposed to Tailwind as colours (`bg-surface`, `text-ink`, `border-line-strong`).

| Token                                              | Light                                | Dark                                 | Use                                                |
| -------------------------------------------------- | ------------------------------------ | ------------------------------------ | -------------------------------------------------- |
| `paper`                                            | #f5ece4                              | #131d2c                              | Page background                                    |
| `surface`                                          | #fffbf7                              | #1c2839                              | Panels, cards, fields                              |
| `ink`                                              | #0f2b46                              | #f5ece4                              | Text                                               |
| `ink-muted`                                        | #5c5a57                              | #a9b4c3                              | Hints, metadata                                    |
| `line` / `line-strong`                             | #e5d9cd / #847e78                    | #2c3a4f / #6c7d94                    | Rules; control edges                               |
| `accent` / `accent-hover` / `on-accent`            | #0f2b46 / #1c3d5f / #ffffff          | #a9c4e6 / #c0d4ee / #0b1422          | Primary buttons, links, focus ring                 |
| `accent-soft` / `-ink` / `-line`                   | #e2e8ef / #1c3d5f / #b8c6d6          | #1f3350 / #a9c4e6 / #3f5a7c          | Pending primary button                             |
| `brand` / `on-brand` / `on-brand-muted`            | #0f2b46 / #f5ece4 / #b4c0cc          | #0c1421 / #f5ece4 / #a9b4c3          | Header and signed-out brand panel                  |
| `brand-orange` / `on-brand-orange`                 | #da5e2a / #0b1422                    | #da5e2a / #0b1422                    | Logo module, active nav, live dot                  |
| `brand-orange-light`                               | #e8916a                              | #f0a079                              | Callout badge ring on `brand` only                 |
| `danger`, `danger-ink`, `danger-bg`, `danger-line` | #761c26, #5f161e, #f8efee, #dcc1c1   | #f2a39b, #f6c8c3, #3a1a24, #7a3040   | Claret: error text and alerts                      |
| `danger-fill` / `-hover` / `-edge`, `on-danger`    | #761c26 / #5f161e / #761c26, #ffffff | #761c26 / #5f161e / #c45a66, #ffffff | The confirm button that removes something          |
| `success`, `success-bg`, `success-line`            | #1b6435, #e6f4ea, #a9d5b5            | #85d6a0, #133328, #2f6b52            | Success alerts                                     |
| `notice-ink`, `notice-bg`, `notice-line`           | #0f2b46, #e4ecf5, #b3c5da            | #f5ece4, #1f3350, #3f5a7c            | Notice alerts: text and icon match the text colour |

## Contrast (WCAG 2.2 AA)

Text needs 4.5:1 and control edges and meaningful graphics 3:1. Measured on the values above on December 13, 2026; all pass in both themes.

| Pair                                   | Light | Dark |
| -------------------------------------- | ----- | ---- |
| `ink` on `paper`                       | 12.4  | 14.5 |
| `ink` on `surface`                     | 14.0  | 12.7 |
| `ink-muted` on `paper`                 | 5.9   | 8.1  |
| `ink-muted` on `surface`               | 6.7   | 7.1  |
| `accent` on `paper`                    | 12.4  | 9.5  |
| `accent` on `surface`                  | 14.0  | 8.3  |
| `on-accent` on `accent`                | 14.4  | 10.3 |
| `accent-soft-ink` on `accent-soft`     | 9.0   | 7.1  |
| `danger-ink` on `danger-bg`            | 11.5  | 10.3 |
| `danger` on `surface`                  | 10.4  | 7.4  |
| `on-danger` on `danger-fill`           | 10.7  | 10.7 |
| `success` on `success-bg`              | 6.3   | 7.9  |
| `ink` on `notice-bg`                   | 12.1  | 10.9 |
| `on-brand` on `brand`                  | 12.4  | 15.8 |
| `on-brand-muted` on `brand`            | 7.8   | 8.8  |
| `on-brand-orange` on `brand-orange`    | 4.9   | 4.9  |
| `line-strong` on `surface` (edge)      | 3.9   | 3.5  |
| `line-strong` on `paper` (edge)        | 3.4   | 4.0  |
| `danger-fill-edge` on `surface` (edge) | 10.4  | 3.5  |
| `brand-orange` on `surface` (live dot) | 3.6   | 4.0  |

White text on brand orange is 3.7:1 and fails, which is why `on-brand-orange` exists.

## Type

- **Serif:** Source Serif 4, bundled from the `@fontsource-variable/source-serif-4` package (SIL Open Font License) and imported in `app/layout.tsx`. No font is fetched from a third party at build or run time. `h1` and `h2` are serif by default (`app/globals.css`).
- **Sans and mono:** the system stacks, unchanged.

| Style                              | Font  | Size / line height                | Weight   |
| ---------------------------------- | ----- | --------------------------------- | -------- |
| Page title (`h1`)                  | Serif | 32px / 1.2                        | 500      |
| Section title (`h2`)               | Serif | 22px / 30px                       | 500      |
| Statement (signed-out brand panel) | Serif | 24px, 28px from `sm` / 1.3        | 400      |
| Confirm question                   | Serif | 20px / 28px                       | 500      |
| Body                               | Sans  | 16px / 24px                       | 400      |
| Label, small                       | Sans  | 14px / 20px                       | 500, 400 |
| Button                             | Sans  | 16px / 24px                       | 600      |
| Codes                              | Mono  | 16px / 24px, letter-spacing 0.1em | 400      |

## Space, corners and focus

- Spacing uses Tailwind's 4px scale. Controls are 44px tall (`h-11`), page content is at most 1024px wide and forms 448px.
- Corners: `rounded-md` 14px for fields, `rounded-lg` 18px for alerts, `rounded-xl` 24px for panels, `rounded-full` for buttons. The radius tokens are overridden in `@theme`.
- Focus: a 3px `accent` outline with a 2px offset on every focusable element (`:focus-visible`).
- Motion: the pending spinner stops under `prefers-reduced-motion`.

## Components

All live in `components/ui/`.

- **SubmitButton** (`submit-button.tsx`): variants `primary` (navy pill), `secondary` (outlined pill), `danger` (claret pill, only inside a confirm step) and `quiet` (ink underlined text). Optional `icon`. While its form submits it is disabled, shows a spinner and its `pendingLabel`, and the primary turns to a soft navy tint instead of fading.
- **Field** (`field.tsx`): visible label, hint and error tied to the input.
- **Alert** (`alert.tsx`): `error` (claret, announced as an alert), `success` (green), `notice` (navy text and icon on light blue; cream on deep blue in dark) and `info` (navy outline and text on `surface`). Each tone has its own icon.
- **Logo** (`logo.tsx`): three modules and one orange. On the page the squares use `ink`: navy in light mode, cream in dark mode. They don't use `brand`, which in dark mode is the dark panel colour, almost the page's own (1.09:1). With `onBrand` they use `on-brand`, cream in both themes. tests/unit/logo-contrast.test.ts renders the logo and requires 3:1 or more for every part on its ground in both themes. That is the WCAG non-text minimum, applied as our own floor because logos are exempt.
- **Icon** (`icon.tsx`): decorative line icons, always hidden from screen readers.
- **AuthShell, AppShell** (`shells.tsx`): signed-out brand panel beside one task; signed-in header.
- <a id="confirm-step"></a>**ConfirmStep** (`confirm-step.tsx`) and **CancelConfirm** (`cancel-confirm.tsx`): the row shows a quiet ink action (with a bin when it removes something). Choosing it opens a panel with a serif question naming who or what, what will happen, a claret danger button and **Cancel**. Built on `<details>`, so it works without JavaScript; **Cancel** closes it and returns focus to the action.
- **DayLog** (`day-log.tsx`): the attorney home's ledger of what is still open today. Not on any screen yet; the application shell and home will use it. Rules:
  - Scheduled work first, by calendar time; then **No set time**, whose left column shows when it's due ("Today", "By Fri") or nothing; then **New since you signed in**, appended below and never inserted above what the person has read.
  - The left column only ever means when something is due. Arrival time goes after the title ("arrived 10:42").
  - New rows carry the orange live dot and a hidden "New:", in a polite live region.
  - Finishing shows a check, the title struck through, "Done" and **Undo**; the consumer then moves the item to the **Done today** record, which opens with **Show**. Work finished by someone else gets the same treatment.

## Not yet covered

Tables and modal dialogs are still page-level patterns, not shared components; LW-007 will add them. No browser-based keyboard, screen-reader or zoom test has been run on these components; the LW-042 test plan covers that, and nothing here claims it.
