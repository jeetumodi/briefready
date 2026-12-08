# BriefReady — Design System v2 (Flat Editorial / Utilitarian)

Keeps your v1 palette and flat philosophy. Adds the missing tokens, accessibility fixes, component specs, and the screens the new features need.

## 1. Principles
1. **Quote-first**: the client's words are the primary object. Everything links back to a quote.
2. **Flat**: no gradients, shadows, or blur. 1px borders. Radius 4px (`rounded`), 2px for inline highlights.
3. **Never color alone**: every status uses icon + text label + a distinct underline *style*.
4. **Honest wording**: "To be confirmed", never "TBD" or a guess. The brief header says it contains only client-stated details.
5. **Calm density**: this is a work tool. No decorative motion.

## 2. Tokens (v1 values kept, additions marked NEW)

| Token | Hex | Use |
|---|---|---|
| canvas | #F8F9FA | page background |
| surface | #FFFFFF | cards, panes |
| subtle | #F1F3F5 | table headers, code, inputs |
| border | #D0D7DE | default 1px borders |
| border-strong | #6B7280 | input borders, UI component edges (NEW: darker than v1 #8C959F to guarantee 3:1 on white) |
| ink | #111827 | primary text |
| ink-2 | #4B5563 | secondary text (>= 7:1 on canvas) |
| primary | #1D4ED8 | primary buttons, links |
| primary-hover | #1E40AF | hover |
| focus | #111827 | NEW: 2px outline + 2px offset on every focusable element |
| disabled-bg / text | #E5E7EB / #6B7280 | NEW |
| danger | #B91C1C | NEW: errors, destructive |
| info bg / border / text | #EFF6FF / #93C5FD / #1E3A8A | NEW: "From client reply" tag, mode banners |

### Status tokens (dual-coded)

| Status | Icon | Text | Bg | Border | Underline (source) |
|---|---|---|---|---|---|
| Confirmed | CheckCircle2 | #14532D | #DCFCE7 | #86EFAC | **solid** 2px #15803D (NEW: darker than #16A34A to reach ~3:1+) |
| Unclear | AlertTriangle | #78350F | #FEF3C7 | #FCD34D | **dashed** 2px #B45309 (NEW: darker than #D97706) |
| Missing | CircleDashed | #7F1D1D | #FEE2E2 | #FCA5A5 | no highlight (nothing to quote) |

Run every pair through a contrast checker before submission and record results in `docs/a11y-audit.md`. Targets: text >= 4.5:1, icons/borders/underlines >= 3:1.

## 3. Type scale
Sans: Inter / system-ui. Mono: JetBrains Mono / ui-monospace (quotes, offsets, source tags).

| Role | Size / line | Weight |
|---|---|---|
| H1 app title | 20/28 | 600 |
| H2 pane title | 16/24 | 600 |
| Body | 14/22 (16/24 on mobile) | 400 |
| Small / meta | 12/16 | 500 |
| Quote (mono) | 13/20 | 400 |

Spacing scale: 4, 8, 12, 16, 24, 32. Pane padding 16. Max reading width 72ch inside panes.

## 4. Layout

**Desktop (>= 1024px): 3 columns**

```
| Header: logo | Samples ▾ | Mode badge (Gemini/Groq/Offline) | Sign in |
| Trust strip: "14 of 14 quotes verified · 0 discarded · 5/8 domains confirmed · 4 P1 questions open" |
| Source (40%)      | Audit (30%)         | Output tabs (30%): Brief | Questions | Change log |
```

**Tablet/mobile (< 1024px)**: a tab bar (Source | Audit | Brief | Questions). The pasted text is always one tap away. Keep the selected highlight when switching tabs.

**Empty state**: big paste box, counter (`1,240 / 8,000`), privacy note, three sample buttons ("Vague website", "Mobile app", "Marketing campaign"), Analyze button.

## 5. Components

- **StatusBadge**: icon (16px) + label + optional count. `role="status"` not needed. Plain text label is enough.
- **SourcePane**: text rendered with `<mark>` spans as `<button>` elements (keyboard focusable). `aria-label="Confirmed: deliverables, quote: …"`. Active = 2px ink ring. Tabs for Request | Reply (Improvement 3). Hidden-characters notice when something was stripped.
- **TrustStrip**: single line of facts, no gamification. Shows verified, discarded, and domain counts. Info icon opens "What does verified mean?" popover.
- **AuditPanel**: filter chips (All / Confirmed / Unclear / Missing) with counts. Item row = badge, domain, decision label, quote (mono), reason, smell tags, "Reclassify" menu. Missing rows show "Nothing in your text settles this."
- **BriefEditor**: 8 domain sections. Confirmed = editable text with a source tag chip `[A:123–145]`. Unclear/Missing = amber/red **To be confirmed** line, not editable into "fact" without the user explicitly marking it confirmed (confirm dialog: "This detail isn't in the client's text. Mark as confirmed by you?" Tag it **"User-added"**). Header disclaimer. Copy buttons: Markdown, Plain text.
- **DeliverablesChecklist**: checkbox list (real `<input type="checkbox">`), "(TBC)" prefix for unclear.
- **QuestionsPanel**: grouped P1 / P2, each question has a checkbox "Include", edit-in-place, and Copy as Email / Chat / Markdown. Toast "Copied" via `aria-live="polite"`.
- **ReplyBox** (Improvement 3): "Paste the client's reply" -> Re-analyze. Result shows the change log with from -> to status.
- **ModeBanner**: if offline mode: info banner "Offline mode: AI quota reached. Results are simpler but still verified."
- **PrivacyBanner**: "Free AI tier: don't paste confidential or personal client data." Dismissible, remembered per session.

## 6. Interaction & accessibility
- Full keyboard path: paste -> Analyze -> Tab through highlights -> Enter selects -> audit row scrolls into view and is focused. `J/K` next/prev item (optional, documented).
- Focus visible on everything. No focus traps. Skip link to the main content.
- Status changes (analysis done, copy done) announced via `aria-live="polite"`. Loading uses `aria-busy` and text "Analyzing…" (no spinner-only).
- Respect `prefers-reduced-motion` (no animations anyway). Support 200% zoom and 320px reflow. Targets >= 24x24px (WCAG 2.2 target size).
- Don't put text under 12px. Use `lang="en"`. Labels on all inputs. Error messages say what happened and what to do.
- Dark mode: out of scope. Say so in limitations.

## 7. Copy (microcopy)
- Header disclaimer: "Draft brief: built only from details the client stated. Anything unresolved says **To be confirmed**."
- Missing: "Not stated in the request."
- Unclear: "Wording is open to interpretation — ask the client."
- Discarded: "{n} AI suggestion(s) were removed because they could not be found in your text."
- Never say "AI-powered insights", "smart", or "magic".

## 8. Tailwind config snippet

```ts
// tailwind.config / @theme
colors: {
  canvas: "#F8F9FA", surface: "#FFFFFF", subtle: "#F1F3F5",
  line: "#D0D7DE", "line-strong": "#6B7280",
  ink: "#111827", "ink-2": "#4B5563",
  primary: "#1D4ED8", "primary-hover": "#1E40AF",
  ok: { bg: "#DCFCE7", border: "#86EFAC", text: "#14532D", line: "#15803D" },
  warn: { bg: "#FEF3C7", border: "#FCD34D", text: "#78350F", line: "#B45309" },
  miss: { bg: "#FEE2E2", border: "#FCA5A5", text: "#7F1D1D" },
  info: { bg: "#EFF6FF", border: "#93C5FD", text: "#1E3A8A" },
}
```

Source highlight classes:
- Confirmed: `bg-ok-bg border-b-2 border-ok-line`
- Unclear: `bg-warn-bg border-b-2 border-dashed border-warn-line`
- Active: `ring-2 ring-ink rounded-sm`
