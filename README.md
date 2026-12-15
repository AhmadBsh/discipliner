# Discipliner

A personal Android app that plans each day around the five daily prayers and keeps work (by company), study, freelancing (by client), personal life and 2ta 🧸🧡 in one place.

## What's in version 1

- **Today:** a slim prayer bar with status dots (green prayed, orange due now, red missed), a Currently and Up next card, the day laid out between prayers, tasks not planned yet, and daily habits. Sun or moon button switches light and dark.
- **Prayer times** for Damascus, calculated on the phone (Egyptian method, Shafi'i Asr). Ticking a prayer shows a hadith or verse matched to that prayer for 3 seconds; switch it off on the Prayers screen.
- **Tasks** with area, company or client, start time or automatic placement, length, priority, due date and a reminder bell. Tap a task to edit or delete it.
- **Suggest my plan** fills today with open tasks: most urgent first, each area in the part of the day that suits it, leaving slack in every block.
- **Notifications:** before each prayer, at the adhan, before a prayer turns red, morning plan, task starts, habit nudges, a check-in with 2ta 🧸🧡 and an evening review. Each kind can be switched off.
- **Home screen widget:** next prayer, status dots, score and today's tasks. Tap a task to tick it, or the orange bar to mark the current prayer prayed.
- **Review:** score by day, all-five-prayers streak and focus time by area.

Everything is stored on the phone in SQLite.

## Getting the app

Every push to `main` builds an APK on GitHub Actions and publishes it under **Releases**. Open the latest release on your phone, download the APK and open it. The first time, Android asks you to allow installs from your browser: tap Settings, turn on "Allow from this source", go back and tap Install. After installing, allow notifications when the app asks, then add the "Discipliner today" widget from your home screen's widget list.

Every build is signed with the same key (`signing/discipliner.keystore`), so a new APK installs over the old one and keeps your data. The repository is public so GitHub builds are free; only install APKs from this repository's own Releases page.

## Developing

```bash
npm ci
npm run typecheck
npm test                     # domain logic: prayer status, layout, planner, score, notifications
npx expo prebuild -p android # generates android/ (not committed)
```

Code layout: `src/domain` is pure logic with tests, `src/data` is SQLite, `src/services` schedules notifications, `src/widget` is the home screen widget, `src/screens` and `src/ui` are the app.
