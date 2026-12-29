# RRR-RTS Canonical 1935 Blocs & 54-Nation ISO-3 Directory

Verified directly against `src/data/factions.ts`, `src/data/sheetNations.ts`, and `src/data/worldStats.ts`.

## 1. The 6 Canonical Alliance Blocs (`BlocId`)

| BlocId | Name | HQ | Color | Core Members |
| :--- | :--- | :--- | :---: | :--- |
| `ATO` | Atlantic Treaty Organization | London / Antwerp | `#2563EB` | `GBR`, `FRA`, `DEU`, `CAN`, `NOR`, `PRT` |
| `IFN` | Imperial Federation of Nations | London (`GBR` allied head) | `#DC2626` | `IND`, `AUS`, `ZAF`, `MMR`, `MYS`, `PAL`, `NZL` |
| `EURASIAN_UNION` | Eurasian Union (Евразийский союз) | Petrograd | `#15803D` | `RUS`, `POL`, `TUR`, `GRC`, `BGR`, `ROU`, `FIN`, `IRQ`, `AFG` |
| `TREATY_OF_ROME` | Treaty of Rome (Imperium Secundum) | Rome | `#65A30D` | `ITA`, `ESP`, `HUN`, `BIH`, `SRB` |
| `AUF` | Asian United Front (大東亜共栄圏) | Tokyo / Hiroshima | `#EA580C` | `JPN`, `MNG` |
| `NON_ALIGNED` | Non-Aligned / Independent | Independent | `#64748B` | `USA`, `CHI`, `BNL`, `MEX`, `BRZ`, `BOL`, `THA`, `SWE`, `CHE`, `INC`, `HEJ`, `IRN`, `UCA`, `CAR`, `NPL`, `BTN`, `CRI`, `PAN`, `COL`, `VEN`, `ECU`, `CHL`, `ARG`, `URY`, `PRY` |

## 2. All 54 Playable Nations by Power Tier

### Great Powers (8 — Bespoke Art Kits)
| ISO | Canonical 1935 Name | Capital | Bloc | Rank | Provinces |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `RUS` | Russian Federation | Petrograd | `EURASIAN_UNION` | #1 | 178 |
| `GBR` | United Kingdom of Great Britain and Ireland | London | `ATO` (+`IFN`) | #2 | 122 |
| `JPN` | Empire of Japan | Tokyo | `AUF` | #3 | 52 |
| `USA` | United States of America | Washington D.C. | `NON_ALIGNED` | #4 | 171 |
| `CHI` | Chinese Empire | Nanjing | `NON_ALIGNED` | #5 | 195 |
| `DEU` | German Reich | Berlin | `ATO` | #6 | 76 |
| `FRA` | French Republic | Paris | `ATO` | #7 | 89 |
| `ITA` | Kingdom of Italy | Rome | `TREATY_OF_ROME` | #9 | 52 |

### Secondary Powers (12)
| ISO | Canonical 1935 Name | Capital | Bloc | Rank | Provinces |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `IND` | Federal Republic of India | Delhi | `IFN` | #8 | 106 |
| `CAN` | Dominion of Canada | Ottawa | `ATO` | #10 | 74 |
| `MEX` | Mexican Empire | Mexico City | `NON_ALIGNED` | #11 | 31 |
| `POL` | Republic of Poland | Warsaw | `EURASIAN_UNION` | #12 | 26 |
| `BOL` | State of Bolivia | La Paz | `NON_ALIGNED` | #13 | 19 |
| `AUS` | Commonwealth of Australia | Canberra | `IFN` | #14 | 62 |
| `BRZ` | Republic of the United States of Brazil | Brazilia | `NON_ALIGNED` | #15 | 76 |
| `BNL` | United Kingdom of Belgian and the Netherlands | Antwerp | `NON_ALIGNED` | #16 | 27 |
| `ZAF` | Union of South Africa | Cape Town | `IFN` | #17 | 30 |
| `TUR` | Republic of Turkey | Constantinople | `EURASIAN_UNION` | #18 | 29 |
| `ESP` | Spanish State | Madrid | `TREATY_OF_ROME` | #19 | 25 |
| `THA` | Kingdom of Thailand | Bangkok | `NON_ALIGNED` | #19 | 16 |

### Major Powers (21)
`HUN` (#21, Budapest, `TREATY_OF_ROME`), `NOR` (#22, Oslo, `ATO`), `SWE` (#23, Stockholm, `NON_ALIGNED`), `FIN` (#24, Helsinki, `EURASIAN_UNION`), `IRN` (#25, Tehran, `NON_ALIGNED`), `INC` (#26, Hue, `NON_ALIGNED`), `ROU` (#28, Bucharest, `EURASIAN_UNION`), `CHE` (#29, Bern, `NON_ALIGNED`), `PRT` (#30, Lisbon, `ATO`), `UCA` (#31, Tegucigalpa, `NON_ALIGNED`), `MYS` (#32, Malacca, `IFN`), `MMR` (#33, Yangon, `IFN`), `CAR` (#34, Santo Domingo, `NON_ALIGNED`), `PAL` (#35, Jerusalem, `IFN`), `IRQ` (#36, Baghdad, `EURASIAN_UNION`), `GRC` (#37, Athens, `EURASIAN_UNION`), `BGR` (#37, Sofia, `EURASIAN_UNION`), `HEJ` (#43, Jeddah, `NON_ALIGNED`), `BIH` (#45, Sarajevo, `TREATY_OF_ROME`), `SRB` (#45, Belgrade, `TREATY_OF_ROME`), `MNG` (#47, Ulaanbaatar, `AUF`).

### Minor Powers (13)
`CHL` (#27, Santiago), `COL` (#39, Bogota), `NPL` (#40, Kathmandu — 24k Gurkha specialized force), `AFG` (#41, Kabul, `EURASIAN_UNION`), `NZL` (#42, Wellington, `IFN`), `VEN` (#44, Caracas), `ARG` (#48, Buenos Aires), `URY` (#49, Montevideo), `PAN` (#50, Panama City), `CRI` (#51, San Jose), `BTN` (#52, Thimphu), `ECU` (#53, Quito — 1-militia floor), `PRY` (#54, Asuncion — 1-militia floor).
