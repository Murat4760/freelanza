\# Freelanza — Claude Code Project Instructions



\## Dev environment

\- This is an Expo (React Native) app, SDK 54.

\- Primary testing method: Android Emulator, not Expo Go on physical device.

\- Emulator name: \[FILL IN YOUR AVD NAME — check with `emulator -list-avds`]



\## Behavior after code changes

Whenever you finish implementing or editing a screen/feature in this project:

1\. Check if the Android emulator is already running (`adb devices`).

2\. If not running, launch it: `emulator -avd \[YOUR\_AVD\_NAME] \&` (background process), then wait for boot before proceeding.

3\. Run `npx expo start` if not already running, then press `a` to open the app in the emulator (or use `npx expo run:android` for a dev build if Expo Go compatibility issues come up again).

4\. Tell me explicitly: "Opening emulator to show \[feature/screen name]" before doing this, so I know to look at the screen.

5\. After the app loads, briefly describe what changed and what I should check/tap to verify it.



Do this proactively after meaningful changes — don't wait for me to ask "can I see it."

