// The London Unified Prayer Timetable, the same one Pulse uses (src/data/prayer-times.json, built by
// scripts/build-prayer-times.mjs). Both the app and the widget carry that very file in their bundle, so they always
// show exactly what Pulse shows, with no internet, no sign-in and nothing shared at run time (so no App Group).
//
// Every time in the file is a London clock time ("13:46"). It is turned into an exact moment with the Europe/London
// time zone, so the change between GMT and BST is handled by the calendar, and the countdown is right whatever time
// zone the phone is in (travelling, or the phone's clock set to another zone).

import Foundation

enum Prayer: Int, CaseIterable, Sendable {
    case fajr, sunrise, dhuhr, asr, maghrib, isha

    var english: String {
        switch self {
        case .fajr: "Fajr"
        case .sunrise: "Sunrise"
        case .dhuhr: "Dhuhr"
        case .asr: "Asr"
        case .maghrib: "Maghrib"
        case .isha: "Isha"
        }
    }

    var arabic: String {
        switch self {
        case .fajr: "الفجر"
        case .sunrise: "الشروق"
        case .dhuhr: "الظهر"
        case .asr: "العصر"
        case .maghrib: "المغرب"
        case .isha: "العشاء"
        }
    }

    /// Sunrise is shown in the day's list, but it isn't a prayer, so the countdown never points at it.
    var isPrayer: Bool { self != .sunrise }
}

struct PrayerTime: Hashable, Sendable {
    let prayer: Prayer
    /// The exact moment.
    let date: Date
    /// As the timetable writes it, London time: "13:46".
    let clock: String
}

struct PrayerDay: Hashable, Sendable {
    /// London's calendar date, "2026-12-15".
    let key: String
    /// Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha, in that order.
    let times: [PrayerTime]

    var prayers: [PrayerTime] { times.filter { $0.prayer.isPrayer } }
}

/// Everything a widget needs at one moment.
struct PrayerSnapshot: Hashable, Sendable {
    let now: Date
    let today: PrayerDay
    /// The prayer the countdown runs to. After Isha it's tomorrow's Fajr.
    let next: PrayerTime
    /// The prayer whose time has come and is still current (the last one before `next`), for the progress bar.
    let previous: PrayerTime
    let nextIsTomorrow: Bool

    /// From the last prayer to the next, for a bar that fills by itself.
    var interval: ClosedRange<Date> { min(previous.date, now)...max(next.date, now) }
}

final class PrayerTimetable: Sendable {
    static let london = TimeZone(identifier: "Europe/London")!

    /// "2026-01-01": [fajr, sunrise, dhuhr, asr, maghrib, isha]
    private let days: [String: [String]]
    let source: String
    /// The last date the file covers, e.g. "2027-12-31".
    let lastDay: String?

    private static let calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = london
        return c
    }()

    private struct File: Decodable {
        let source: String?
        let days: [String: [String]]
    }

    init(data: Data) throws {
        let file = try JSONDecoder().decode(File.self, from: data)
        days = file.days.filter { $0.value.count == Prayer.allCases.count }
        source = file.source ?? "London Unified Prayer Timetable"
        lastDay = days.keys.max()
    }

    /// The copy of Pulse's prayer-times.json inside the app or the widget. Nil if it's missing or unreadable.
    static func bundled(_ bundle: Bundle = .main) -> PrayerTimetable? {
        guard let url = bundle.url(forResource: "prayer-times", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? PrayerTimetable(data: data)
    }

    // MARK: London dates

    /// London's calendar date at a moment: "2026-12-15".
    func dayKey(for date: Date) -> String {
        let c = Self.calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    private func components(of key: String) -> DateComponents? {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return DateComponents(year: parts[0], month: parts[1], day: parts[2])
    }

    /// The London date `days` after `key`.
    func dayKey(_ key: String, plus days: Int) -> String? {
        guard let c = components(of: key), let noon = Self.calendar.date(from: DateComponents(year: c.year, month: c.month, day: c.day, hour: 12)),
              let moved = Self.calendar.date(byAdding: .day, value: days, to: noon) else { return nil }
        return dayKey(for: moved)
    }

    /// The moment London's clock shows `clock` on `key`. Uses the calendar's own GMT/BST rules.
    func instant(_ key: String, _ clock: String) -> Date? {
        let hm = clock.split(separator: ":").compactMap { Int($0) }
        guard hm.count == 2, let c = components(of: key) else { return nil }
        return Self.calendar.date(from: DateComponents(year: c.year, month: c.month, day: c.day, hour: hm[0], minute: hm[1]))
    }

    /// The moment London's day `key` starts (00:00 London).
    func startOfDay(_ key: String) -> Date? {
        guard let c = components(of: key) else { return nil }
        return Self.calendar.date(from: DateComponents(year: c.year, month: c.month, day: c.day))
    }

    // MARK: Days and snapshots

    func day(_ key: String) -> PrayerDay? {
        guard let row = days[key] else { return nil }
        var times: [PrayerTime] = []
        for (prayer, clock) in zip(Prayer.allCases, row) {
            guard let date = instant(key, clock) else { return nil }
            times.append(PrayerTime(prayer: prayer, date: date, clock: clock))
        }
        return PrayerDay(key: key, times: times)
    }

    /// What to show at `now`; nil when the timetable doesn't have today (or tomorrow, after Isha).
    func snapshot(at now: Date) -> PrayerSnapshot? {
        let key = dayKey(for: now)
        guard let today = day(key) else { return nil }
        let prayers = today.prayers

        if let next = prayers.first(where: { $0.date > now }) {
            let previous = prayers.last(where: { $0.date <= now })
                ?? dayKey(key, plus: -1).flatMap(day)?.prayers.last // before Fajr: yesterday's Isha
                ?? PrayerTime(prayer: .isha, date: startOfDay(key) ?? now, clock: "00:00")
            return PrayerSnapshot(now: now, today: today, next: next, previous: previous, nextIsTomorrow: false)
        }
        // After Isha: tomorrow's Fajr.
        guard let tomorrowKey = dayKey(key, plus: 1), let fajr = day(tomorrowKey)?.prayers.first,
              let isha = prayers.last else { return nil }
        return PrayerSnapshot(now: now, today: today, next: fajr, previous: isha, nextIsTomorrow: true)
    }

    /// When the widget should change, from `start` over `hours`: every prayer time (and sunrise, which dims Fajr in
    /// the day's list) and every London midnight (a new day's list). Sorted, `start` first.
    func changes(from start: Date, hours: Double = 36) -> [Date] {
        let end = start.addingTimeInterval(hours * 3600)
        var out: Set<Date> = [start]
        var key = dayKey(for: start)
        for _ in 0..<4 {
            if let d = day(key) { d.times.map(\.date).filter { $0 > start && $0 <= end }.forEach { out.insert($0) } }
            if let midnight = startOfDay(key), midnight > start, midnight <= end { out.insert(midnight) }
            guard let next = dayKey(key, plus: 1) else { break }
            key = next
        }
        return out.sorted()
    }

    /// "31 Dec 2027", for the note shown when the file has run out.
    var lastDayText: String {
        guard let lastDay, let c = components(of: lastDay), let date = Self.calendar.date(from: c) else { return "" }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB")
        f.timeZone = Self.london
        f.dateFormat = "d MMM yyyy"
        return f.string(from: date)
    }
}

extension PrayerSnapshot {
    /// True when the phone isn't on London time right now (travelling): the times shown stay London's.
    var phoneIsNotOnLondonTime: Bool {
        TimeZone.current.secondsFromGMT(for: now) != PrayerTimetable.london.secondsFromGMT(for: now)
    }
}
