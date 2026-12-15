// The Pulse Prayer widget: the next prayer, its time and a live countdown, from the same London Unified timetable as
// Pulse (bundled, see Shared/PrayerTimetable.swift).
//
// Battery: the timeline holds one entry per change (each prayer time, sunrise, and London midnight) for the next 36
// hours; between them the countdown and the bar tick on their own (timer text and timer progress views). WidgetKit asks
// for a new timeline when the last entry is reached (.atEnd), and also by itself after the clock or time zone changes.
// Nothing is fetched: it works with no internet and when the app hasn't been opened for months.

import SwiftUI
import WidgetKit

struct PrayerEntry: TimelineEntry {
    let date: Date
    let snapshot: PrayerSnapshot?
    /// "31 Dec 2027": shown when the timetable has run out.
    let lastDayText: String
}

struct PrayerProvider: TimelineProvider {
    private let timetable = PrayerTimetable.bundled()

    private func entry(at date: Date) -> PrayerEntry {
        PrayerEntry(date: date, snapshot: timetable?.snapshot(at: date), lastDayText: timetable?.lastDayText ?? "")
    }

    func placeholder(in context: Context) -> PrayerEntry {
        entry(at: .now)
    }

    func getSnapshot(in context: Context, completion: @escaping (PrayerEntry) -> Void) {
        completion(entry(at: .now))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PrayerEntry>) -> Void) {
        let now = Date.now
        guard let timetable, timetable.snapshot(at: now) != nil else {
            // No times for today: say so, and look again tomorrow (an updated app reloads it at once anyway).
            completion(Timeline(entries: [entry(at: now)], policy: .after(now.addingTimeInterval(24 * 3600))))
            return
        }
        let entries = timetable.changes(from: now).map(entry(at:))
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

struct PulsePrayerWidgetView: View {
    let entry: PrayerEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        content
            .containerBackground(for: .widget) {
                switch family {
                case .systemSmall, .systemMedium: PulseBackground()
                default: Color.clear // the Lock Screen draws its own
                }
            }
    }

    @ViewBuilder private var content: some View {
        if let s = entry.snapshot {
            switch family {
            case .systemMedium: MediumPrayerView(snapshot: s)
            case .accessoryRectangular: RectangularPrayerView(snapshot: s)
            case .accessoryCircular: CircularPrayerView(snapshot: s)
            case .accessoryInline: InlinePrayerView(snapshot: s)
            default: SmallPrayerView(snapshot: s)
            }
        } else {
            switch family {
            case .accessoryInline: Text("Prayer times: update needed")
            case .accessoryCircular: Image(systemName: "moon.stars")
            default: MissingTimetableView(lastDayText: entry.lastDayText, compact: family != .systemMedium)
            }
        }
    }
}

struct PulsePrayerWidget: Widget {
    let kind = "PulsePrayerWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: PrayerProvider()) { entry in
            PulsePrayerWidgetView(entry: entry)
        }
        .configurationDisplayName("Prayer times")
        .description("The next prayer and a countdown, from the London Unified timetable, like Pulse.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

@main
struct PulsePrayerWidgetBundle: WidgetBundle {
    var body: some Widget {
        PulsePrayerWidget()
    }
}

// MARK: - Xcode previews (Canvas): each size, before Fajr, mid-afternoon and after Isha

#if DEBUG
private enum PreviewEntries {
    static let timetable = PrayerTimetable.bundled()

    /// London clock times on 15 Dec 2026.
    static func at(_ clock: String) -> PrayerEntry {
        let date = timetable?.instant("2026-12-15", clock) ?? .now
        return PrayerEntry(date: date, snapshot: timetable?.snapshot(at: date), lastDayText: timetable?.lastDayText ?? "")
    }
}

#Preview("Small", as: .systemSmall) { PulsePrayerWidget() } timeline: { PreviewEntries.at("05:10"); PreviewEntries.at("13:00"); PreviewEntries.at("21:30") }
#Preview("Medium", as: .systemMedium) { PulsePrayerWidget() } timeline: { PreviewEntries.at("05:10"); PreviewEntries.at("13:00"); PreviewEntries.at("21:30") }
#Preview("Lock: rectangular", as: .accessoryRectangular) { PulsePrayerWidget() } timeline: { PreviewEntries.at("05:10"); PreviewEntries.at("13:00"); PreviewEntries.at("21:30") }
#Preview("Lock: circular", as: .accessoryCircular) { PulsePrayerWidget() } timeline: { PreviewEntries.at("05:10"); PreviewEntries.at("13:00"); PreviewEntries.at("21:30") }
#Preview("Lock: inline", as: .accessoryInline) { PulsePrayerWidget() } timeline: { PreviewEntries.at("05:10"); PreviewEntries.at("13:00"); PreviewEntries.at("21:30") }
#endif
