# Google Sites Launch Blueprint — FuyukiVerse 1935: The Promise of Heartland

> [!NOTE]
> **New Google Sites (`sites.google.com`) does not offer a public API** for programmatic site creation or editing. Use any of the 3 turnkey methods below to publish your official **FuyukiVerse 1935** Google Site in **30 seconds to 3 minutes**.

---

## Method 1 — 30-Second Auto-Updating Google Site (Recommended)
Embed our live, auto-updated Swiss Editorial Homepage directly inside Google Sites so every future `git push` automatically updates your Google Site too:

1. Open [sites.google.com/new](https://sites.google.com/new) and name the site **`FuyukiVerse 1935`**.
2. Set the **Site Logo & Favicon** (Gear `⚙` → **Brand images**):
   - **Logo**: `public/icons/icon-192.png` (or `public/brand/fv-logo.svg`)
   - **Favicon**: `public/favicon-32x32.png`
3. Open the **Pages** tab → click **`+`** → choose **Full page embed**.
4. Name the page **`Home`**, choose **By URL**, and paste:
   ```text
   https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/
   ```
5. Set this page as your **Homepage** (three dots `⋮` → **Make homepage**), delete the blank default page, and click **Publish**!

---

## Method 2 — 1-Minute Dedicated Marketing Landing Page (Embed Code)
If you prefer a dedicated marketing page where every **Play Now** / **Download Android APK** button opens cleanly in a full browser tab (breaking out of Google Sites' iframe):

1. Open [sites.google.com/new](https://sites.google.com/new) → **Pages** → **`+`** → **Full page embed**.
2. Switch to **Embed code** and paste the entire contents of [embed-landing-page.html](file:///home/antigravity/fuyukawa-mitsuki/fuyukiverse-heartland-rts/docs/google-sites/embed-landing-page.html) (previewed live in the `google_sites_landing.html` artifact).
3. Click **Next → Insert → Publish**.
4. Includes the inline **FuyukiVerse Black Double-Headed Eagle SVG**, built-in **EN / ไทย** toggle, 5 Ideological Blocs, 1919–1935 Lore Timeline, Controls grid, and direct **Play Web** + **Download Android APK** buttons.

---

## Method 3 — Native Google Sites Drag-and-Drop Blocks

### Brand Theme Settings (`Themes` → `Create theme`)
| Setting | Value |
| --- | --- |
| **Theme Name** | `FuyukiVerse Swiss 1935` |
| **Logo** | `public/icons/icon-192.png` (Black Eagle on `#F4F2EC`) |
| **Favicon** | `public/favicon-32x32.png` |
| **Header Banner** | `public/og-card.png` (`1200×630`) |
| **Primary / Accent Color** | `#D92B2B` (Signal Red) |
| **Secondary Accent** | `#1B3B6F` (Blueprint Blue) |
| **Background / Surface** | `#F4F2EC` (Swiss Paper) / `#FAFAF7` (Editorial White) |
| **Text / Ink** | `#111111` |
| **Headings Font** | `Oswald` or `Anton` (Uppercase Bold) |
| **Body Font** | `Inter` or `Noto Sans Thai` |

### Key Links for Native Google Sites Buttons (`Insert` → `Button`)
- **Button 1 — Play Free in Browser**:
  `https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/`
- **Button 2 — Download Offline Android APK (Latest)**:
  `https://github.com/fuyukawa-mitsuki/fuyukiverse-heartland-rts/releases/latest/download/FuyukiVerse-1935-latest.apk`
- **Button 3 — Instant Tactical Skirmish**:
  `https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/#skirmish`
- **Button 4 — Select from 54 Nations (1935 Campaign)**:
  `https://fuyukawa-mitsuki.github.io/fuyukiverse-heartland-rts/#campaign`

### Ready-to-Paste Section Copy (English & Thai)

#### Hero Title & Lead
- **EN**: **FUYUKIVERSE 1935: THE PROMISE OF HEARTLAND** — *Command any of 54 canonical 1935 nations across 1,787 razor-sharp Voronoi SVG provinces, manage global diplomacy and supply lines, then drop straight into Company of Heroes–inspired 2D isometric tactical battles. Free on Web & Offline Android APK.*
- **TH**: **ฟุยุกิเวิร์ส 1935: คำสัญญาแห่งฮาร์ทแลนด์** — *บัญชาการชาติใดก็ได้จากทั้งหมด 54 ชาติในจักรวาลปี 1935 บนแผนที่เวกเตอร์ SVG 1,787 จังหวัด คุมการทูตและเส้นทางส่งกำลังบำรุง แล้วซูมเข้าสู่สมรภูมิไอโซเมตริกสไตล์ Company of Heroes แบบเรียลไทม์ เล่นฟรีทั้งบนเว็บและไฟล์ Android APK ออฟไลน์*

#### 3 Feature Columns (`Insert` → `Content Blocks` → 3-column layout)
1. **Grand Strategy (`1,787 SVG Provinces`)**: Zero modern borders, dense European Heartland theaters, sea-lane island bridges, multi-hop BFS marches, Supply Lines & Encirclement (`-35%`), and pulsing Signal Red war frontlines.
2. **Tactical RTS (`40×40 Isometric Battlefield`)**: Build HQs, Barracks, Armor Foundries, Artillery Parks & Bunkers across 7 painterly biomes with fordable rivers, Cover (`+30%`), Suppression (`-45%`), Tank Flank Armor (`+40%`), 3-Rank Veterancy, and Atomic Strike.
3. **Dual-Platform (`Web + Offline Android APK`)**: Pooled zero-leak 60 FPS PixiJS v8 engine, `<235 KB` instant Web load, procedural 1935 Web Audio, full `EN / ไทย` parity, and a signed offline Android APK (`com.fuyukiverse.heartland1935`) that updates automatically.
