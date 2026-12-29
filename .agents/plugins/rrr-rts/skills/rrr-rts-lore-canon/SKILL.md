---
name: rrr-rts-lore-canon
description: Authoritative FuyukiVerse 1935 ("The Promise of Heartland") alternate-history lore, all 54 playable nations mapped to 3-letter ISO-style faction codes, 6 alliance blocs, historical leaders/characters, 1935 world events, Shinsekai HOI4 mod canon alignment, and EN/TH localization rules for RRR-RTS. Use when writing events, briefings, nation descriptions, character dossiers, doctrines, or verifying canonical 1935 borders, capitals, regimes, and ISO codes. Don't use for exporting raw spreadsheet numbers (use rrr-rts-data-sync) or mechanical combat formulas (use rrr-rts-gameplay-iso).
---

# RRR-RTS: FuyukiVerse 1935 Lore & ISO Canon

Use this skill to keep every piece of writing, nation tag, capital, regime, alliance, event, character, and Thai translation 100% faithful to **FuyukiVerse A003 Season 6 (1935: The Promise of Heartland)** and the companion **Shinsekai** lore repository.

Read [`references/iso-nations-and-blocs.md`](references/iso-nations-and-blocs.md) for the complete 54-nation ISO-3 roster, capitals, regimes, power tiers, and bloc memberships.

## 1. Worldbuilding Pillars (1935 Alternate History)

- **Setting**: January 1935 in the **FuyukiVerse A003 Season 6** timeline — a multipolar world where interwar coalitions have crystallized into five major geopolitical blocs plus powerful non-aligned empires.
- **No Modern Borders**: Never introduce post-1945 or 21st-century borders/country names. Follow the canonical 1935 map and regimes:
  - **Russia (`RUS`)**: *Russian Federation* (Federal Presidential Republic) headquartered in **Petrograd**, leading the **Eurasian Union (`EURASIAN_UNION`)**.
  - **Britain (`GBR`)**: *United Kingdom of Great Britain and Ireland* (London), anchored in both **ATO** and as Imperial Head of the **Imperial Federation of Nations (`IFN`)** alongside `IND`, `AUS`, `ZAF`, `MMR`, `MYS`, `PAL`, `NZL`.
  - **Germany (`DEU`)**: *German Reich* (Parliamentary Republic, Berlin), aligned with **ATO** alongside `GBR`, `FRA`, `CAN`, `NOR`, `PRT`.
  - **Italy (`ITA`)**: *Kingdom of Italy* (Rome), leading the **Treaty of Rome (`TREATY_OF_ROME` / Imperium Secundum)** with `ESP`, `HUN`, `BIH`, `SRB`.
  - **Japan (`JPN`)**: *Empire of Japan* (Military Dictatorship, Tokyo/Hiroshima), spearheading the **Asian United Front (`AUF` / 大東亜共栄圏)** with `MNG`.
  - **China (`CHI`)**: *Chinese Empire* (Semi-Constitutional Monarchy, **Nanjing**), non-aligned industrial/armored titan (`2,080` tanks, `67.9M` max reserves).
  - **Turkey (`TUR`)**: *Republic of Turkey* with capital at **Constantinople** (`EURASIAN_UNION`).
  - **Other Notable 1935 Polities**: `BNL` (*United Kingdom of Belgian and the Netherlands*, Antwerp), `MEX` (*Mexican Empire*, Absolute Monarchy), `INC` (*Indochina Union*, Hue), `HEJ` (*United Kingdom of Hejaz and Nejd*, Jeddah), `IRQ` (*Republic of Mesopotamia*, Baghdad), `CHL` (*Republic of Chile*, Corporation State), `PRY` (*Autonomous Communities of Paraguay*).
- **Day-1 Active Flashpoint Wars (1935)**:
  - **Levant / Arabia**: `PAL` (Federal Republic of Palestine) vs `HEJ` (Hejaz and Nejd)
  - **Steppe Frontier**: `RUS` (Russian Federation) vs `MNG` (Mongolian State)

## 2. Canonical Data Files & Cross-References

| Domain | Source of Truth |
| :--- | :--- |
| 54 ISO-3 nations, capitals, regimes, stats | `src/data/sheetNations.ts` |
| Blocs, Great Power National Ideas, abilities | `src/data/factions.ts` |
| Bilingual Thai nation & capital names | `src/data/thaiNationNames.ts` |
| Historical commanders & special characters | `src/data/characters.ts` |
| 1935 geopolitical narrative events | `src/data/events.ts` |
| Hard & Soft technology doctrines | `src/data/techTree.ts` |
| Annihilation Story Campaigns (Imperial / Eurasian / Japanese) | `src/data/annihilationCampaigns.ts` |
| Companion HOI4 mod lore (`Shinsekai`) | `/home/antigravity/fuyukawa-mitsuki/Shinsekai/common/` (`events/legacy_of_the_sun.txt`, `ideas/mfm_ideas.txt`) |

## 3. Authoring Guardrails

1. **Always Use Canonical 3-Letter ISO-Style Tags**: Never invent duplicate tags (e.g., use `DEU` not `GER`, `GBR` not `UK`, `BRZ` not `BRA`, `BNL` not `BEL`/`NLD`, `HEJ` not `SAU`, `INC` not `VNM`).
2. **Respect 1935 Capitals & Regimes**: Verify capital names (`Petrograd`, `Nanjing`, `Constantinople`, `Antwerp`, `Hue`, `Malacca`) against `src/data/sheetNations.ts` before writing event or briefing copy.
3. **Bilingual Tone (EN + TH)**: Keep English in crisp 1935 diplomatic/military dispatch prose and Thai in formal royal/military editorial register (ราชาศัพท์/ศัพท์การทหารที่เหมาะสม, e.g., `สหพันธ์ประชาชาติจักรวรรดิ`, `กองบัญชาการเปโตรกราด`, `จักรวรรดิญี่ปุ่น`).
4. **Never Contradict Active Flashpoints or Bloc Alliances**: Check `createInitialStrategicState()` in `src/engine/strategic/strategicEngine.ts` and `BLOCS` in `src/data/factions.ts` when authoring cross-faction storylines.
