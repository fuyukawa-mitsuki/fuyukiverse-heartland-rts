# Known Issues — FuyukiVerse 1935: The Promise of Heartland

**Last Updated**: 2027-01-02 (UTC)
**Release-Blocking Critical Defects**: **0**

---

## Active Non-Blocking / External Items

### 1. Stage 2 Bespoke 2K Faction Art Waves 3–8 (`BLOCKED` — External Image Generation Quota)
- **Impact**: Cosmetic upgrade only. All 54 playable nations already have distinct, working Stage 1 faction sprites with zero broken images (`factionSprites.test.ts` & `tier1/07-faction-sprites.e2e.ts` PASS).
- **Current Progress**: Waves 1 (`DEU`) and 2 (`GBR`) are live at 2K (`24/96`). Wave 3 (`RUS`) has `11/12` raw renders staged in `/tmp/wave_raw/RUS/` and backed up in artifacts (missing only `bld_foundry`).
- **Resolution**: Automated scheduled trigger (`c2460787-50ca-57ff-b9d4-0a17bd3f98f9`) resumes automatically on `2027-01-04T00:30:00Z` after the weekly `gemini-nano-banana-3` quota resets.

### 2. Headless VM Software WebGL (`SwiftShader`) vs. Hardware GPU Verification (`NOT TESTED` on physical GPU)
- **Impact**: None on production players with hardware GPUs; headless Linux VM Chromium falls back to CPU SwiftShader WebGL (`~12–14 FPS` software rasterization vs. `0.81 ms` p50 simulation engine on `512×512` 8-player bridge battles and `2.16 ms` p50 at 120 units).
- **Resolution**: Verify `>= 60 FPS` on a physical Desktop GPU browser and `>= 30 FPS` on an Android tablet using the CI-published GitHub Pages URL and signed `FuyukiVerse-1935-latest.apk`.

### 3. Vite Large Lazy-Chunk Advisory (`pixi-vendor`, `world-data`)
- **Impact**: None on initial load (`index-CUTjzWE1.js` is `205.15 kB` raw / `56.77 kB` gzip, strictly under the `< 300 KB` budget). `pixi-vendor` (`618 kB`) and `world-data` (`812 kB`) are lazy-loaded only when entering Tactical Battle or Grand Strategy.
- **Resolution**: Acceptable by architecture; verified by `tier1/02-build-bundle-ci.e2e.ts`.
