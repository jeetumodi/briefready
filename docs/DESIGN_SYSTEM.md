# BriefReady — Design System (Flat Editorial / Utilitarian)

## 1. Visual Philosophy
BriefReady should look like a crisp, trustworthy legal/engineering document reviewer.

- Strictly flat: no gradients, glowing buttons, or blur effects.
- Use crisp 1px solid #D0D7DE borders.
- WCAG 2.2 AA compliant: body text contrast >= 4.5:1.

## 2. Color Palette

| Role | Hex | Tailwind Class |
|---|---|---|
| Page Canvas | #F8F9FA | bg-[#F8F9FA] |
| Surface / Card | #FFFFFF | bg-white |
| Subtle Surface | #F1F3F5 | bg-[#F1F3F5] |
| Border Default | #D0D7DE | border-[#D0D7DE] |
| Border Strong | #8C959F | border-[#8C959F] |
| Ink Primary | #111827 | text-[#111827] |
| Ink Secondary | #4B5563 | text-[#4B5563] |
| Primary Action | #1D4ED8 | bg-[#1D4ED8] |
| Primary Hover | #1E40AF | hover:bg-[#1E40AF] |

## 3. Semantic Status Badges

| Status | Icon | Text | Background | Border |
|---|---|---|---|---|
| Confirmed | CheckCircle2 | #14532D | #DCFCE7 | #86EFAC |
| Unclear | AlertTriangle | #78350F | #FEF3C7 | #FCD34D |
| Missing | CircleDashed | #7F1D1D | #FEE2E2 | #FCA5A5 |

## 4. Source Text Highlighting

- Confirmed: bg-[#DCFCE7] border-b-2 border-[#16A34A] text-[#111827]
- Unclear: bg-[#FEF3C7] border-b-2 border-[#D97706] text-[#111827]
- Active quote: ring-2 ring-[#111827] rounded-xs

## 5. Typography

- UI and brief prose: Inter or system sans.
- Quotes, offsets and badges: JetBrains Mono or ui-monospace.
- Use monospace for technical formatting and source references.
