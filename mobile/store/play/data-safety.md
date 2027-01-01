# Play Console: Data safety answers

For FloorBeat 4.0.x (`in.floorbeat.alerts`), checked against the code on 2026-12-24. Play counts everything the app
sends off the phone, including what its built-in FloorBeat web pages send. "Shared" in Play's sense means given to
another company for its own use; companies that only work for us (servers, email, push delivery) are not sharing.

## Overview questions

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | Yes |
| Is all of the user data collected by your app encrypted in transit? | Yes (HTTPS only; the app allows no plain HTTP) |
| Which account creation methods does your app support? | Username and password, and Other (mobile number with a one-time code). Accounts are created by the factory's administrator or by FloorBeat, not by public sign-up |
| Delete account URL | https://floorbeat.in/privacy#rights (write to support@floorbeat.in; answered within 30 days) |
| Can users request that some data be deleted without deleting their account? | Yes (same address) |

## Data types collected (none is shared)

| Play data type | What it is in FloorBeat | Required or optional | Purposes |
|---|---|---|---|
| Personal info → Name | The account's name or username; names of a factory's workers entered by its admin | Required | App functionality, Account management |
| Personal info → Email address | Email sign-in, report recipients | Required | App functionality, Account management |
| Personal info → Phone number | Mobile-number sign-in, workers' numbers entered by the admin | Required | App functionality, Account management, Fraud prevention / security |
| Personal info → User IDs | The FloorBeat account ID | Required | App functionality, Account management |
| Personal info → Other info | Workers' attendance: punch times at the factory's fingerprint terminal, shift and department (the fingerprint itself stays in the terminal) | Required where the Team app is on | App functionality |
| Photos and videos → Photos | Photos of stock items taken in the Stock pages | Optional | App functionality |
| Messages → Other in-app messages | What a person writes on the Support page | Optional | App functionality, Developer communications |
| App activity → App interactions | Alerts read, answers to alerts, stop reasons, stock entries | Required | App functionality |
| App info and performance → Crash logs | Fault reports the app's pages send when they go wrong (error, page, app version) | Required | Analytics (finding and fixing faults) |
| App info and performance → Diagnostics | The same reports, and the app version and phone model on sign-in sessions | Required | Analytics, Fraud prevention / security |
| Device or other IDs → Device or other IDs | The phone's push ID (Firebase installation ID), so alerts reach it | Required | App functionality |

For each type: **Collected: yes · Shared: no · Processed ephemerally: no · Users can request deletion: yes**.

## Not collected
Location (precise or approximate), contacts, calendar, files and documents, audio, videos, health, financial info,
web browsing history, installed apps, advertising ID, SMS or call logs.

## Before submitting: the privacy policy must agree with this form
Google compares the two. https://floorbeat.in/privacy (18 December 2026) says "We do not collect … photographs or
video" and does not mention the app's fault reports or push ID. It needs, before the app is sent for review:

1. Photos: stock-item photos taken in the app; pictures and live video from a factory's own cameras (camera alerts).
2. The app's fault reports (what they contain, kept 30 days).
3. The phone's push ID (to deliver alerts to that phone).
4. Attendance: workers' punch times, shifts and departments recorded by the fingerprint terminal, and that a
   finger's template stays in the terminal. The policy also says "FloorBeat monitors machines, not people"; with
   the Team app that line needs rewording.

The owner decides the wording; the page is `marketing/` (legal pages: never invent a legal entity or officer).
