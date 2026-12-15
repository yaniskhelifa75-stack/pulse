// Checks the widget's timetable logic on the Mac against Pulse's real prayer-times.json (no Xcode needed):
//   swiftc -parse-as-library ios/Shared/PrayerTimetable.swift ios/tools/TimetableChecks.swift -o /tmp/checks && /tmp/checks src/data/prayer-times.json
// Run it again with another time zone to check travelling:  TZ=America/New_York /tmp/checks src/data/prayer-times.json

import Foundation

@main
struct TimetableChecks {
    static var failures = 0

    static func check(_ ok: Bool, _ what: String) {
        print(ok ? "PASS  \(what)" : "FAIL  \(what)")
        if !ok { failures += 1 }
    }

    static func utc(_ s: String) -> Date {
        let f = ISO8601DateFormatter()
        return f.date(from: s)!
    }

    static func main() throws {
        let path = CommandLine.arguments.dropFirst().first ?? "src/data/prayer-times.json"
        let t = try PrayerTimetable(data: Data(contentsOf: URL(fileURLWithPath: path)))
        print("Phone time zone for this run: \(TimeZone.current.identifier); timetable ends \(t.lastDayText)\n")

        // 1. Mid-afternoon on 15 Dec 2026: next is Asr, today has six times in order.
        let afternoon = t.instant("2026-12-15", "13:00")!
        let s1 = t.snapshot(at: afternoon)!
        check(s1.today.times.count == 6 && s1.today.times.map(\.date) == s1.today.times.map(\.date).sorted(), "15 Dec: six times in order (\(s1.today.times.map(\.clock).joined(separator: " ")))")
        check(s1.next.prayer == .asr && !s1.nextIsTomorrow, "15 Dec 13:00 London: next is Asr at \(s1.next.clock)")
        check(s1.previous.prayer == .dhuhr, "15 Dec 13:00: the bar starts at Dhuhr")

        // 2. After Isha: tomorrow's Fajr.
        let night = t.instant("2026-12-15", "21:30")!
        let s2 = t.snapshot(at: night)!
        check(s2.next.prayer == .fajr && s2.nextIsTomorrow && t.dayKey(for: s2.next.date) == "2026-12-16", "15 Dec 21:30: next is tomorrow's Fajr (\(s2.next.clock), 16 Dec)")
        check(s2.previous.prayer == .isha, "after Isha: the bar starts at Isha")

        // 3. Before Fajr: today's Fajr, the bar starting at yesterday's Isha.
        let early = t.instant("2026-12-15", "02:00")!
        let s3 = t.snapshot(at: early)!
        check(s3.next.prayer == .fajr && !s3.nextIsTomorrow, "15 Dec 02:00: next is today's Fajr")
        check(s3.previous.prayer == .isha && t.dayKey(for: s3.previous.date) == "2026-12-14", "before Fajr: the bar starts at yesterday's Isha")

        // 4. Across the new year: the 2027 file follows on.
        let newYearsEve = t.instant("2026-12-31", "22:00")!
        let s4 = t.snapshot(at: newYearsEve)!
        check(s4.next.prayer == .fajr && t.dayKey(for: s4.next.date) == "2027-01-01", "31 Dec 2026 22:00: next is Fajr on 1 Jan 2027 (\(s4.next.clock))")

        // 5. Clock changes (GMT/BST): the same London clock time is a different UTC moment.
        func utcHour(_ d: Date) -> Int { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!; return c.component(.hour, from: d) }
        for (before, after) in [("2026-03-28", "2026-03-29"), ("2026-10-24", "2026-10-25"), ("2027-03-27", "2027-03-28"), ("2027-10-30", "2027-10-31")] {
            let a = t.day(before)!.times[2], b = t.day(after)!.times[2] // Dhuhr
            let ha = Int(a.clock.prefix(2))! - utcHour(a.date), hb = Int(b.clock.prefix(2))! - utcHour(b.date)
            check(abs(ha - hb) == 1, "clock change \(before) → \(after): Dhuhr \(a.clock) is UTC+\(ha), \(b.clock) is UTC+\(hb)")
        }
        // The day the clocks go forward: a whole day of prayers, nothing in the missing hour.
        let spring = t.day("2026-03-29")!
        check(spring.times.map(\.date) == spring.times.map(\.date).sorted(), "29 Mar 2026 (clocks forward): times still in order")

        // 6. Data missing: no snapshot, so the widget shows "update needed" instead of wrong times.
        check(t.snapshot(at: utc("2028-01-02T12:00:00Z")) == nil, "2 Jan 2028 (not in the file): no times, the widget asks for an update")
        check(t.snapshot(at: t.instant("2027-12-31", "12:00")!) != nil, "31 Dec 2027 midday: still shown")

        // 7. Travelling: the moments don't depend on the phone's zone; the caption notices.
        check(t.dayKey(for: s1.next.date) == "2026-12-15" && t.instant("2026-12-15", s1.next.clock) == s1.next.date, "Asr is the same exact moment whatever the phone's zone")
        let elsewhere = TimeZone.current.secondsFromGMT(for: afternoon) != PrayerTimetable.london.secondsFromGMT(for: afternoon)
        check(s1.phoneIsNotOnLondonTime == elsewhere, "phone \(elsewhere ? "is not" : "is") on London time, and the widget says so: \(s1.phoneIsNotOnLondonTime)")

        // 8. The timeline: sorted, starts now, a change at each prayer time and at London midnight, within 36 hours.
        let changes = t.changes(from: afternoon)
        let midnight = t.startOfDay("2026-12-16")!
        check(changes.first == afternoon && changes == changes.sorted() && Set(changes).count == changes.count, "timeline: \(changes.count) entries, sorted, starting now")
        check(changes.contains(midnight), "timeline: an entry at London midnight (new day's list)")
        check(changes.contains(s1.next.date), "timeline: an entry exactly when Asr starts (the countdown moves on to Maghrib)")
        check(changes.allSatisfy { $0.timeIntervalSince(afternoon) <= 36 * 3600 }, "timeline: nothing past 36 hours")
        // Every entry has a future prayer to count down to, and a valid bar.
        let all = changes.compactMap(t.snapshot(at:))
        check(all.count == changes.count && all.allSatisfy { $0.next.date > $0.now && $0.interval.lowerBound <= $0.interval.upperBound }, "every entry counts down to a later prayer")

        print(failures == 0 ? "\nAll checks passed." : "\n\(failures) check(s) failed.")
        exit(failures == 0 ? 0 : 1)
    }
}
