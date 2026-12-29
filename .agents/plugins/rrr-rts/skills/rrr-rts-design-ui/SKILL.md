---
name: rrr-rts-design-ui
description: Swiss-Editorial UI design system, typography, responsive desktop/tablet (1024x600) & touch ergonomics, EN/TH bilingual i18n, and Game Design Document (GDD) synchronization for FuyukiVerse 1935 (RRR-RTS). Use when creating or styling React UI components, fixing mobile/tablet layout clipping, adding bilingual copy, or updating docs/GAME_DESIGN_DOCUMENT.md. Don't use for backend simulation math (use rrr-rts-gameplay-iso) or sprite generation (use rrr-rts-art-pipeline).
---

# RRR-RTS: Swiss-Editorial UI & UX Design

Use this skill whenever designing, restyling, or auditing screens, HUDs, modals, typography, touch controls, or GDD specifications in **FuyukiVerse 1935**.

Read [`references/swiss-tokens-and-layout.md`](references/swiss-tokens-and-layout.md) before modifying layout geometry, color tokens, or responsive breakpoints.

## 1. Visual Philosophy — International Typographic (Swiss) Style

**FuyukiVerse 1935** uses a strict **1935 Archival Cartography + Swiss-Editorial** interface — NEVER generic dark-mode sci-fi, neon glow, purple gradients, or blurred glassmorphism ("AI slop").

- **Paper & Ink Hierarchy**: Warm archival paper (`#F4F2EC`), crisp card surface (`#FAFAF7`), hairline dividers (`#E8E4DA` / `#111111`), stark ink typography (`#111111`), signal red (`#D92B2B`) for combat/alerts/primary calls-to-action, strategic navy (`#1B3B6F`) for diplomatic/coalition chrome.
- **Sharp Architectural Geometry**: `0px` or `2px` crisp corners, `1px` or `2px` solid borders (`border-[#111111]`), hard offset shadows only where tactile elevation is needed, tabular monospace figures (`.font-mono-num`) for every resource, division count, VP ticker, and date.
- **Information Density Without Clutter**: Show Order of Battle (OOB) badges, military ranks (`#1`–`#54`), resource rates, and Victory Tower gauges clearly using Swiss grid cells and uppercase tracked micro-labels (`tracking-widest text-[10px] font-bold uppercase`).

## 2. Responsive & Touch-First Ergonomics (`1024×600` & Android)

Every screen MUST remain 100% playable on:
- **Desktop**: `1280×720`+
- **Landscape Tablet / Small Laptop (Primary QA Target)**: `1024×600`
- **Mobile Touch / Android APK (Edge-to-Edge)**: `390×844` / `844×390` with system cutout safe-area insets.

Mandatory rules:
1. Root viewport uses `height: 100dvh; overflow: hidden;` (`src/index.css`) for full-screen map/tactical canvases, and `.scroll-editorial` for scrollable editorial surfaces (`HomePage.tsx`, `NationSelect.tsx`, `SkirmishSetup.tsx`, modals).
2. **Playable Bottom Dock Clearance**: Bottom command bars, unit/building production docks, and strategic action panels MUST NEVER clip below the viewport fold or overlap Android gesture bars. Always apply `.pb-safe` / `.px-safe` utilities and test at `1024×600`.
3. **Touch Controls Parity**:
   - Strategic Map: One-finger pan, two-finger pinch zoom, tap-to-select province/corps, explicit touch action buttons (Move / Attack / Build / Recruit) so nothing requires right-click.
   - Tactical RTS: Touch mode toggle (Select / Box-Drag / Move / Attack-Move / Build) with `>= 44px` tap targets.

## 3. Bilingual EN / TH Parity

Every user-facing label MUST exist in both English (`en`) and Thai (`th`) via `BilingualText`:
- Core & menu copy: `src/data/i18n.ts`
- Grand Strategy HUD & OOB strings: `src/data/strategicI18n.ts`
- Tactical HUD, Victory Towers & Annihilation strings: `src/data/tacticalI18n.ts`
- All 54 nation names & capitals: `src/data/thaiNationNames.ts`
- Ensure `'Noto Sans Thai'` stays in the font stack so Thai diacritics never clip line-height.

## 4. GDD & Homepage Synchronization

Whenever shipping a major feature or game mode:
- Update `docs/GAME_DESIGN_DOCUMENT.md` to remain the single long-term design record.
- Update `src/components/HomePage.tsx` (using the canonical FuyukiVerse logo icon) if headline stats, playable modes, or release links change.
