# Pulse Prayer: the iPhone prayer-times widget

A small iPhone app whose widget shows the next prayer, its time and a live countdown, from the **same London Unified
Prayer Timetable as Pulse** (`../src/data/prayer-times.json`). An iPhone widget has to live inside an app, so the app
shows today's times too.

![Every size, rendered on the Mac](widget-previews.png)

## What's here

| File | What it does |
| --- | --- |
| `Shared/PrayerTimetable.swift` | Reads Pulse's timetable, turns London clock times into exact moments (GMT/BST handled by the Europe/London calendar), finds the next prayer (after Isha: tomorrow's Fajr), and lists when the widget must change. |
| `Shared/PrayerWidgetViews.swift` | The faces, in Pulse's colours: small, medium, Lock Screen rectangular, circular and inline, and the "timetable ended" face. Light and dark. |
| `Widget/PulsePrayerWidget.swift` | The widget: timeline, sizes, and Xcode previews of every size at three moments. |
| `App/PulsePrayerApp.swift` | The app screen: today's times with the widget's faces, and how to add the widget. |
| `project.yml` | The Xcode project (XcodeGen). |
| `tools/TimetableChecks.swift` | 22 checks of the timetable logic, runnable on the Mac without Xcode. |
| `tools/RenderPreviews.swift` | Renders every face to PNG on the Mac without Xcode (`widget-previews.png`). |

## How it works

- **Data:** the app and the widget each carry Pulse's `prayer-times.json` (London Unified, 2026 and 2027). Nothing is
  fetched, nothing is shared between them at run time, so **no App Group is needed**, and the widget keeps working with
  no internet and if the app isn't opened for months.
- **Countdown without draining the battery:** the countdown and the bar are SwiftUI timer views that the system ticks on
  its own. The timeline only has an entry at each prayer time, sunrise and London midnight (about 12 over 36 hours);
  WidgetKit asks for the next timeline when it runs out, and by itself after a clock or time-zone change.
- **Travelling:** times are always London's (as in Pulse). The countdown is to the exact moment, so it's right in any
  time zone, and the widget adds "London time" when the phone is on another zone.
- **Timetable runs out** (after 31 Dec 2027, or if the file is missing): the widget says so instead of showing wrong
  times. Next December: `node scripts/build-prayer-times.mjs` in Pulse, then build and install the app again.

## Setting it up (needs a Mac with Xcode)

1. Install **Xcode** from the Mac App Store (free), open it once, and let it install the **iOS** platform.
2. Make the project, either way:
   - **Quickest:** `brew install xcodegen`, then in this `ios/` folder run `xcodegen`, and open `PulsePrayer.xcodeproj`.
   - **By hand:** in Xcode, File → New → Project → iOS App, name it `PulsePrayer`, interface SwiftUI, save it in
     `ios/`. Delete the generated `ContentView.swift` and app file, then drag in `App/PulsePrayerApp.swift` and the
     `Shared` folder. Then File → New → Target → **Widget Extension**, name it `PulsePrayerWidget`, untick "Include Live
     Activity" and "Include Configuration App Intent", and replace its generated Swift files with
     `Widget/PulsePrayerWidget.swift`. Tick **both targets** for the files in `Shared/`. Drag
     `../src/data/prayer-times.json` into the project (don't copy it, so it stays Pulse's file) and tick both targets.
     Set the iOS deployment target to 17.0 for both.
3. **Signing:** select each target → Signing & Capabilities → tick "Automatically manage signing" and pick your Apple ID
   as the Team. Use your own bundle IDs if Xcode says they're taken (keep the widget's as the app's ID + `.widget`).
   No App Groups and no other capabilities are needed.
4. Connect the iPhone, choose it at the top of Xcode, and press **Run** (⌘R). The first time, on the iPhone: Settings
   → General → VPN & Device Management → trust your developer certificate. On iOS 16 and later also turn on
   Settings → Privacy & Security → **Developer Mode**.
5. Add the widget: Home Screen → touch and hold → Edit → Add Widget → **Pulse Prayer** (small or medium). Lock Screen →
   touch and hold → Customise → Lock Screen → the widget area → Pulse Prayer.

**Free Apple ID:** an app installed this way stops opening after **7 days** and must be run from Xcode again. A paid
Apple Developer membership ($99 a year) lasts a year.

## Checking it on the Mac (no Xcode)

```bash
SDK=/Library/Developer/CommandLineTools/SDKs/MacOSX15.5.sdk
swiftc -sdk $SDK -parse-as-library ios/Shared/PrayerTimetable.swift ios/tools/TimetableChecks.swift -o /tmp/checks && /tmp/checks src/data/prayer-times.json
TZ=America/New_York /tmp/checks src/data/prayer-times.json   # a phone on another time zone
swiftc -sdk $SDK -parse-as-library ios/Shared/*.swift ios/tools/RenderPreviews.swift -o /tmp/render && /tmp/render src/data/prayer-times.json /tmp/previews
```

(Run from the Pulse folder. The newest macOS SDK there is newer than the Mac's Swift, hence the 15.5 SDK.)
