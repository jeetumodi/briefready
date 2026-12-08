# BriefReady — Light & Dark Theme WCAG 2.2 AA Accessibility & Contrast Audit

All colors are defined semantically in `src/app/globals.css` (`:root` for Light and `html.dark` for Dark) and mapped via `@theme inline` so components contain zero hard-coded hex values. Ratios below are computed directly via WCAG sRGB relative luminance in `tests/verifier.test.ts` (Test 36).

## 1. Text Contrast Pairs (Requirement: >= 4.5:1)

| Token / UI Surface Pair | Light Hexes | Light Ratio | Dark Hexes | Dark Ratio | Result |
|---|---|---|---|---|---|
| Body text on Canvas (`ink` on `canvas`) | `#111827` on `#F8F9FA` | **16.83:1** | `#E6EDF3` on `#0D1117` | **16.02:1** | PASS |
| Primary text on Card/Input (`ink` on `surface`) | `#111827` on `#FFFFFF` | **17.74:1** | `#E6EDF3` on `#161B22` | **14.64:1** | PASS |
| Primary text on Subtle chip (`ink` on `subtle`) | `#111827` on `#F1F3F5` | **15.95:1** | `#E6EDF3` on `#21262D` | **12.88:1** | PASS |
| Secondary text on Canvas (`ink-2` on `canvas`) | `#4B5563` on `#F8F9FA` | **7.17:1** | `#9DA7B3` on `#0D1117` | **7.76:1** | PASS |
| Secondary text on Card/Input (`ink-2` on `surface`) | `#4B5563` on `#FFFFFF` | **7.56:1** | `#9DA7B3` on `#161B22` | **7.09:1** | PASS |
| Secondary text on Subtle (`ink-2` on `subtle`) | `#4B5563` on `#F1F3F5` | **6.79:1** | `#9DA7B3` on `#21262D` | **6.24:1** | PASS |
| Primary CTA label (`on-primary` on `primary`) | `#FFFFFF` on `#1D4ED8` | **6.70:1** | `#FFFFFF` on `#2563EB` | **5.17:1** | PASS |
| Primary CTA hover (`on-primary` on `primary-hover`) | `#FFFFFF` on `#1E40AF` | **8.72:1** | `#FFFFFF` on `#1D4ED8` | **6.70:1** | PASS |
| Link / Source citation text (`link` on `surface`) | `#1D4ED8` on `#FFFFFF` | **6.70:1** | `#60A5FA` on `#161B22` | **6.80:1** | PASS |
| Link text on Canvas (`link` on `canvas`) | `#1D4ED8` on `#F8F9FA` | **6.35:1** | `#60A5FA` on `#0D1117` | **7.44:1** | PASS |
| Active filter pill (`surface` on `ink`) | `#FFFFFF` on `#111827` | **17.74:1** | `#161B22` on `#E6EDF3` | **14.64:1** | PASS |
| Confirmed badge / Toast (`ok-text` on `ok-bg`) | `#14532D` on `#DCFCE7` | **8.30:1** | `#86EFAC` on `#0F2E1A` | **10.49:1** | PASS |
| Confirmed Source highlight (`ink` on `ok-bg`) | `#111827` on `#DCFCE7` | **16.15:1** | `#E6EDF3` on `#0F2E1A` | **12.46:1** | PASS |
| Unclear badge / Banner (`warn-text` on `warn-bg`) | `#78350F` on `#FEF3C7` | **8.15:1** | `#FCD34D` on `#3A2A06` | **9.62:1** | PASS |
| Unclear Source highlight (`ink` on `warn-bg`) | `#111827` on `#FEF3C7` | **15.93:1** | `#E6EDF3` on `#3A2A06` | **11.74:1** | PASS |
| Privacy icon on Subtle (`warn-text` on `subtle`) | `#78350F` on `#F1F3F5` | **8.16:1** | `#FCD34D` on `#21262D` | **10.56:1** | PASS |
| Missing badge / Error alert (`miss-text` on `miss-bg`) | `#7F1D1D` on `#FEE2E2` | **8.20:1** | `#FCA5A5` on `#3B1212` | **8.64:1** | PASS |
| Over-limit warning (`miss-text` on `surface`) | `#7F1D1D` on `#FFFFFF` | **10.17:1** | `#FCA5A5` on `#161B22` | **9.11:1** | PASS |
| Mode / Info banner (`info-text` on `info-bg`) | `#1E3A8A` on `#EFF6FF` | **9.52:1** | `#93C5FD` on `#0C2A4D` | **8.01:1** | PASS |

## 2. Borders, Underlines, Icons & Focus Contrast (Requirement: >= 3.0:1)

| Non-Text Control / Indicator Pair | Light Hexes | Light Ratio | Dark Hexes | Dark Ratio | Result |
|---|---|---|---|---|---|
| Input/Textarea/Select border (`line-strong` on `surface`) | `#6B7280` on `#FFFFFF` | **4.83:1** | `#6E7681` on `#161B22` | **3.77:1** | PASS |
| Input border on Canvas (`line-strong` on `canvas`) | `#6B7280` on `#F8F9FA` | **4.59:1** | `#6E7681` on `#0D1117` | **4.12:1** | PASS |
| Confirmed solid underline (`ok-line` on `ok-bg`) | `#15803D` on `#DCFCE7` | **4.57:1** | `#4ADE80` on `#0F2E1A` | **8.45:1** | PASS |
| Unclear dashed underline (`warn-line` on `warn-bg`) | `#B45309` on `#FEF3C7` | **4.51:1** | `#F59E0B` on `#3A2A06` | **6.46:1** | PASS |
| Confirmed icon on Card (`ok-line` on `surface`) | `#15803D` on `#FFFFFF` | **5.13:1** | `#4ADE80` on `#161B22` | **9.96:1** | PASS |
| Keyboard focus ring (`focus` on `surface`) | `#111827` on `#FFFFFF` | **17.74:1** | `#E6EDF3` on `#161B22` | **14.64:1** | PASS |
| Dark-mode status container borders (`ok/warn/miss/info` on `surface`) | *(fill distinguishes container in Light)* | N/A | `#15803D`, `#B45309`, `#DC2626`, `#2563EB` on `#161B22` | **3.45 / 3.44 / 3.58 / 3.35:1** | PASS |

## 3. Adjustments Made From Spec Starting Point

1. **Dark `--primary-hover`:** Updated from `#3B82F6` (`3.68:1` with white text — below AA) to `#1D4ED8` (**6.70:1** with white text).
2. **Dark link/citation `--link` token:** Separated text links (`[A:start–end]` and info icons) from solid `--primary` button fills (`#2563EB` is only `3.35:1` on `#161B22`), using `#60A5FA` (**6.80:1** on `#161B22`) in Dark mode and `#1D4ED8` (**6.70:1** on `#FFFFFF`) in Light mode.
3. **Dark status container borders:** Adjusted `--ok-border` (`#15803D`), `--warn-border` (`#B45309`), `--miss-border` (`#DC2626`), and `--info-border` (`#2563EB`) so all status borders also meet `>= 3.0:1` against Dark `--surface` (`#161B22`).
4. **Dual-coding preserved in both themes:** Confirmed (solid `border-solid` `--ok-line` underline + `CheckCircle2` icon + `"Confirmed"` label), Unclear (dashed `border-dashed` `--warn-line` underline + `AlertTriangle` icon + `"Unclear"` label), Missing (`CircleDashed` icon + `"Missing"` label).
