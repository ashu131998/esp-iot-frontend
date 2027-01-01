# FloorBeat on Google Play

Everything the Play Console asks for, ready to paste. Developer account: personal, created 2026-12-22, verified
2026-12-24.

| File | What |
|---|---|
| `listing/<language>/` | Title (30), short description (80), full description (4000): en-IN, hi-IN, gu |
| `graphics/` | Icon 512 × 512, feature graphic 1024 × 500 |
| `screenshots/phone/` | Phone screenshots, 1080 × 1920, English; `phone-hi/` in Hindi |
| `app-content.md` | Every App content form, store settings, countries, release track, signing |
| `data-safety.md` | The Data safety form, and what the privacy policy must say first |
| `render/` | The HTML the graphics are drawn from (headless Chrome) |

Order in Play Console: Create app → Store listing → App content forms → Closed testing release (upload the bundle,
choose signing with our key) → testers → 14 days → apply for Production.

Screenshots come from the stage demo plant (machines named CNC Lathe, CNC Mill, Hydraulic Press: any machine, never
"loom" in our own words) with the phone's status bar in demo mode.

Left out of the images on purpose (2026-12-24):
- An opened alert: every factory's default stop reasons start with "Yarn breakage", which looks wrong on a CNC
  machine. Retake once the default list is machine-neutral.
- Team: stage has no fingerprint punches; a live factory's screen would show real workers' names.
- Dashboard Overview: stage has no count sensors, so Units Produced and Performance show "—".
