# RRR-RTS Swiss-Editorial Tokens & Layout Reference

Authoritative visual tokens from `src/index.css` and layout contracts verified at `1024×600` and Android edge-to-edge viewports.

## 1. CSS Custom Properties (`src/index.css`)

| Token | Hex Value | Usage |
| :--- | :--- | :--- |
| `--swiss-paper` | `#F4F2EC` | Primary archival paper canvas background |
| `--swiss-white` | `#FAFAF7` | Elevated cards, dossier panels, modal surfaces |
| `--swiss-muted` | `#E8E4DA` | Secondary wells, scrollbar track, inactive tabs |
| `--swiss-ink` | `#111111` | Primary text, structural rules, 1px/2px borders |
| `--swiss-ink-2` | `#525252` | Secondary captions, metadata labels |
| `--swiss-red` | `#D92B2B` | Primary CTA, war/alert states, active focus, scrollbar hover |
| `--swiss-blue` | `#1B3B6F` | Strategic/diplomatic headers, coalition tags |

## 2. Typography Classes

- **Display / Body**: `'Helvetica Neue', 'Inter', 'Noto Sans Thai', Arial, sans-serif` (`.font-display` adds `letter-spacing: -0.03em`).
- **Tabular Numerals**: `.font-mono-num` (`'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums;`) — mandatory on all counters, dates, VP scores, FPS, and military OOB numbers.

## 3. Safe-Area & Scroll Utilities

Defined in `src/index.css` for Capacitor Android notch / navigation bar support:
- `.pt-safe`, `.pb-safe`, `.pl-safe`, `.pr-safe`, `.px-safe`, `.py-safe`, `.p-safe`
- `.scroll-editorial`: `height: 100dvh; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; overscroll-behavior-y: contain;`

## 4. Screen Inventory (`src/components/`)

| Component | Purpose | Layout Contract |
| :--- | :--- | :--- |
| `HomePage.tsx` | Editorial showcase landing page with FuyukiVerse logo & live Web/APK links | `.scroll-editorial`, zero heavy map JSON imports |
| `TitleScreen.tsx` | Mode 01 (Grand Strategy) & Mode 02 (Annihilation Hub) entry | Compact 100dvh hero, visible CTA above fold at `1024×600` |
| `NationSelect.tsx` | 54-nation roster with 1935 OOB badges (Rank, Divs, Tanks, Ships, Air, Corps) | Filterable by Power Tier & Bloc; sticky Launch bar in `.pb-safe` |
| `SkirmishSetup.tsx` | Mode 02 Annihilation Hub: Story Campaigns (3×5) + Skirmish (Victory Tower / Annihilation) | Two-tab Swiss dossier; clear objective card & immediate Start CTA |
| `StrategicView.tsx` | Full-viewport 1,787-province SVG map + top telemetry bar + bottom drawer/inspector | Bottom dock MUST stay fully clickable inside `600px` height |
| `TacticalView.tsx` | Full-viewport PixiJS 8 isometric canvas + top VP/Mission HUD + bottom command/build deck | Dynamic HUD adapts to `victory_tower`, `annihilation`, `destroy_hq`, `hold_the_line`, `destroy_structures` |
| `BattlePromptModal.tsx` | Mode 01 pre-battle OOB comparison (Corps strength, Reserve/Supply/Naval modifiers, Auto-Resolve vs Command) | Shows exact asymmetrical wave/REQ scaling & coastal gunfire bonus |
| `AfterActionModal.tsx` | Post-battle casualty ledger, proportional carryback summary, Next Mission button in Campaign | Clear return-to-map or Next Mission transition |

## 5. Anti-Patterns to Reject

- Never use `backdrop-blur` dark neon cards, rainbow gradients, or rounded-3xl pill spam.
- Never place fixed `bottom-0` controls without `pb-safe` or height budgeting for `600px`-tall viewports.
- Never hardcode English-only strings in JSX when `lang` (`'en' | 'th'`) is available from `useGameStore`.
