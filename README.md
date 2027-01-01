# HabitWrap

App that lets you track habits, add reminders, keep track of your meetings and calendar, and gives you a monthly review.

**Open the app:** https://habitwrap.github.io/Habit-Tracker-App/

## What it does

- **Calendar:** meetings with a link to join, and the to-dos of each day
- **To-do:** tasks for one or many days, with reminders. When you finish one, you can pick the days to do it again
- **Habits:** a week sheet with your own categories, weekly goals, rest days and period days
- **Timer:** start and stop an activity, or add past time by hand. A timer can tick a habit for you
- **Review:** monthly check-ins for every habit, and the time spent on every activity
- **Monthly wrap:** the story of your month, compared with the month before, and what to improve next
- **Sleep:** hours only, in its own Review tab, so it never hides your other activities
- **Daily quote:** a new line every day, written for this app
- **Themes:** five to choose from

## Install it

- **Android (Chrome):** open the link, tap the menu, then *Add to Home screen* or *Install app*
- **iPhone (Safari):** open the link, tap *Share*, then *Add to Home Screen*
- **Windows (Edge or Chrome):** open the link, then click the install icon in the address bar

## Your data

Without signing in, everything you enter stays on your own device. Nothing personal is in this repository. Use *Profile > Save a backup* to keep a copy.

The app can also keep several devices the same through *Continue with Google*. This is off until `js/config.js` is filled in. Signed-in data is kept in a Firebase database, where `firestore.rules` lets each person open only their own records. Period days stay on the device unless the person chooses to copy them.

Reminders show while the app is open. To be reminded when it is closed, use *Add to Google Calendar* on a meeting or to-do.

## For developers

No build step. The only library is Firebase, in `vendor/`, which loads only after someone signs in. `npm start` serves the app on http://localhost:8080 and `npm test` runs the tests (Node 20 or later).

| File | What is in it |
|---|---|
| `js/core.js` | Dates, weeks, totals, reviews and reminders, as pure functions |
| `js/store.js` | Saving, loading and checking data |
| `js/views.js` | The five screens, Profile and sign-up |
| `js/forms.js` | The sheets that add and edit things |
| `js/wrap.js` | The monthly wrap and comparisons |
| `js/quotes.js` | The daily lines |
| `js/cloud.js` | Google sign-in and sending and receiving changes |
| `js/records.js` | Splits the data into small records, so two devices can be joined |
| `js/config.js` | The Firebase project to use |
| `firestore.rules` | Who can open what in the database |
| `js/app.js` | Taps, timer and start-up |
| `sw.js` | Offline use |
