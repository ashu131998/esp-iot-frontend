# Play Console answers: App content, store settings, release

What to enter on each Play Console page for FloorBeat (package `in.floorbeat.alerts`). Checked against the app's code
and https://floorbeat.in/privacy on 2026-12-24. Change an answer here first when the app changes, then in Play Console.

## Create app

| Field | Answer |
|---|---|
| App name | FloorBeat: Machine Monitoring |
| Default language | English (India) – en-IN |
| App or game | App |
| Free or paid | Free (cannot be changed to paid later; customers pay for the service outside the app) |
| Declarations | Tick both (Developer Programme Policies, US export laws) |

## Main store listing

Texts: `listing/en-IN`, `listing/hi-IN` (Hindi – hi-IN), `listing/gu` (Gujarati – gu). Add the two translations under
"Manage translations → Add your own translations"; do not let Play machine-translate.

| Asset | File | Play's rule |
|---|---|---|
| App icon | `graphics/icon-512.png` | 512 × 512 PNG, full square (Play rounds it) |
| Feature graphic | `graphics/feature-1024x500.jpg` | 1024 × 500, JPEG or PNG without alpha |
| Phone screenshots | `screenshots/phone/*.png` | 2–8, 9:16, 1080 × 1920 |

Same graphics for the Hindi and Gujarati listings, or the Hindi screenshots in `screenshots/phone-hi/` for hi-IN.

## Store settings

| Field | Answer |
|---|---|
| App category | Business |
| Tags | Up to 5 that fit: business tools, productivity, notifications/alerts |
| Email | support@floorbeat.in |
| Phone | Optional. If given, it is public (and is the trader phone shown in the EU/UK) |
| Website | https://floorbeat.in |
| External marketing | Off |

## App content

### Privacy policy
https://floorbeat.in/privacy

### Ads
No, the app does not contain ads.

### App access
"All or some functionality is restricted" → add one set of instructions:

- Name: FloorBeat demo factory
- Username: `<the demo login's email>` · Password: `<its password>`
- Instructions: "FloorBeat accounts are given by a factory that uses the FloorBeat service; there is no public sign-up.
  On the sign-in screen choose 'Use email and password' and enter the details above. The account belongs to a demo
  factory with live machine data. The mobile-number sign-in sends a code on WhatsApp and is not needed for review."

The demo login does not exist yet: it must be an account on production in the demo factory, signed in by email and
password, that works without a WhatsApp code. Recommended: an ordinary (non-admin) account, so a reviewer cannot change
the demo factory's settings.

### Content rating (IARC questionnaire)
- Email for the rating: support@floorbeat.in
- Category: "All other app types" (utility, productivity, communication or other)
- Violence, fear, sexuality, nudity, language, controlled substances, crude humour, gambling: **No** to every question
- Do users interact or exchange content with other users (chat, voice, sharing images)? **No** (alert answers and
  stop reasons are records for the factory, not messages between users)
- Does the app share the user's current location with other users? **No**
- Does the app allow purchase of digital goods? **No**
- Is it a web browser or search engine, or give unrestricted internet access? **No** (its web pages are FloorBeat's own
  dashboard only)

Expected result: rated for everyone (3+ / Everyone).

### Target audience and content
- Target age groups: **18 and over** only
- Could the app appeal to children? **No**

### News app: No. COVID-19 app: No. Government app: No. Financial features: none. Health: none.

### Data safety
See `data-safety.md`.

### Advertising ID
The app does not use the advertising ID: **No**.

## Countries and pricing
India only (Production → Countries/regions). Free.

## Release
- Track: **Closed testing** (a personal account needs 12 testers opted in for 14 days before Production).
- Testers: an email list of at least 12 Google accounts (Gmail), each on an Android phone.
- App bundle: `esp-intro/keys/android/releases/floorbeat-4.0.0-play.aab` (version 4.0.0, code 5).
- Release name: 4.0.0
- Release notes (en-IN): "FloorBeat on Google Play: live machines, stop alerts you can answer, your factory's
  dashboard and stock, in English, Hindi and Gujarati."

## Signing (decide at the first upload; it cannot be undone simply)
Play App Signing with **our own key** (the key the floorbeat.in download is signed with, cert SHA-256
FD:AC:CD:6B…22:A8), so the Play copy and the website copy are one app: a phone can move from one to the other
without uninstalling, and notifications keep working. In Play Console at the first release: "Change app signing key"
→ "Export and upload a key from Java keystore" → download Google's `pepk.jar` and encryption public key → run pepk
on `esp-intro/keys/android/floorbeat-alerts.keystore` (alias `floorbeat-alerts`) → upload the zip it makes.
Never let Google make a new key for this app.
