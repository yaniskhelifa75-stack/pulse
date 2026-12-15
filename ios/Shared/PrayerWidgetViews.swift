// The widget's faces, one per size, in Pulse's look: near-black surface, Pulse's gold for prayer (--color-prayer),
// soft grey text. A light version follows the phone's Light mode. Shared by the widget, the app and the preview
// renderer (tools/RenderPreviews.swift), so all three show the same thing.
//
// The countdown is SwiftUI's self-updating timer text (Text(timerInterval:)) and the bar is ProgressView(timerInterval:):
// the system ticks them, so the widget never has to wake up to count down. Times are London's (see PrayerTimetable).

import SwiftUI
import WidgetKit

// MARK: - Look

struct PulsePalette {
    let background: Color
    let surface: Color
    let line: Color
    let ink: Color
    let muted: Color
    let gold: Color

    static func of(_ scheme: ColorScheme) -> PulsePalette {
        scheme == .dark
            ? PulsePalette(
                background: Color(red: 0.020, green: 0.024, blue: 0.043), // #05060b
                surface: Color(red: 0.071, green: 0.086, blue: 0.141), // #121624
                line: Color(red: 0.169, green: 0.200, blue: 0.286), // #2b3349
                ink: Color(red: 0.933, green: 0.945, blue: 0.973), // #eef1f8
                muted: Color(red: 0.651, green: 0.682, blue: 0.761), // #a6aec2
                gold: Color(red: 1.0, green: 0.827, blue: 0.420)) // #ffd36b
            : PulsePalette(
                background: Color(red: 0.984, green: 0.973, blue: 0.945), // warm paper
                surface: Color(red: 0.949, green: 0.929, blue: 0.886),
                line: Color(red: 0.871, green: 0.839, blue: 0.773),
                ink: Color(red: 0.090, green: 0.098, blue: 0.137),
                muted: Color(red: 0.400, green: 0.412, blue: 0.459),
                gold: Color(red: 0.663, green: 0.471, blue: 0.035)) // deeper gold, readable on light
    }
}

/// The widget's background: Pulse's dark surface with a faint gold glow in the corner (plain paper in Light mode).
struct PulseBackground: View {
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let p = PulsePalette.of(scheme)
        ZStack {
            p.background
            RadialGradient(colors: [p.gold.opacity(scheme == .dark ? 0.16 : 0.10), .clear], center: .topTrailing, startRadius: 0, endRadius: 190)
        }
    }
}

private extension Font {
    static func pulse(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .rounded)
    }
}

/// "Next · tomorrow", "London time" when the phone is elsewhere.
private func nextCaption(_ s: PrayerSnapshot) -> String {
    var parts = [s.nextIsTomorrow ? "Tomorrow" : "Next"]
    if s.phoneIsNotOnLondonTime { parts.append("London time") }
    return parts.joined(separator: " · ")
}

// MARK: - Progress bar

private struct PrayerBarsFrozenKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// Draws the countdown, bars and ring as a still frame instead of the self-updating timer ones. Only the Mac preview
    /// renderer (tools/RenderPreviews.swift) sets it: SwiftUI's image renderer can't draw timer bars; widgets can.
    var prayerBarsFrozen: Bool {
        get { self[PrayerBarsFrozenKey.self] }
        set { self[PrayerBarsFrozenKey.self] = newValue }
    }
}

extension PrayerSnapshot {
    /// How far from the last prayer to the next, 0 to 1, at `now` (for the still frame).
    var progress: Double {
        let span = interval.upperBound.timeIntervalSince(interval.lowerBound)
        return span > 0 ? min(1, max(0, now.timeIntervalSince(interval.lowerBound) / span)) : 0
    }
}

/// A bar that fills from the last prayer to the next, ticking by itself (no timeline entries needed).
struct PrayerProgressBar: View {
    let snapshot: PrayerSnapshot
    let tint: Color
    @Environment(\.prayerBarsFrozen) private var frozen

    var body: some View {
        if frozen {
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(tint.opacity(0.22))
                    Capsule().fill(tint).frame(width: g.size.width * snapshot.progress)
                }
            }
            .frame(height: 4)
        } else {
            ProgressView(timerInterval: snapshot.interval, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
                .progressViewStyle(.linear)
                .tint(tint)
        }
    }
}


/// The countdown to the next prayer: SwiftUI's timer text, which the system keeps ticking (1:23:45, then 23:45). In the
/// still frame, the same text fixed at the snapshot's moment.
func prayerCountdown(_ s: PrayerSnapshot, frozen: Bool) -> Text {
    guard frozen else { return Text(timerInterval: s.now...s.next.date, countsDown: true) }
    let left = max(0, Int(s.next.date.timeIntervalSince(s.now)))
    let h = left / 3600, m = (left % 3600) / 60, sec = left % 60
    return Text(h > 0 ? String(format: "%d:%02d:%02d", h, m, sec) : String(format: "%d:%02d", m, sec))
}

// MARK: - Home Screen, small

struct SmallPrayerView: View {
    let snapshot: PrayerSnapshot
    @Environment(\.prayerBarsFrozen) private var frozen
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let p = PulsePalette.of(scheme)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(nextCaption(snapshot).uppercased())
                    .font(.pulse(10, .semibold))
                    .tracking(0.8)
                    .foregroundStyle(p.muted)
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
            Spacer(minLength: 4)
            Text(snapshot.next.prayer.arabic)
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(p.gold)
                .widgetAccentable()
            Text(snapshot.next.prayer.english)
                .font(.pulse(22, .bold))
                .foregroundStyle(p.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            Text(snapshot.next.clock)
                .font(.pulse(15, .medium))
                .monospacedDigit()
                .foregroundStyle(p.muted)
            Spacer(minLength: 6)
            prayerCountdown(snapshot, frozen: frozen)
                .font(.pulse(24, .semibold))
                .monospacedDigit()
                .foregroundStyle(p.gold)
                .widgetAccentable()
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            PrayerProgressBar(snapshot: snapshot, tint: p.gold)
                .padding(.top, 5)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: - Home Screen, medium

struct MediumPrayerView: View {
    let snapshot: PrayerSnapshot
    @Environment(\.prayerBarsFrozen) private var frozen
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let p = PulsePalette.of(scheme)
        HStack(spacing: 14) {
            // Left: the next prayer and the countdown.
            VStack(alignment: .leading, spacing: 0) {
                Text(nextCaption(snapshot).uppercased())
                    .font(.pulse(10, .semibold))
                    .tracking(0.8)
                    .foregroundStyle(p.muted)
                    .lineLimit(1)
                Spacer(minLength: 2)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(snapshot.next.prayer.english)
                        .font(.pulse(22, .bold))
                        .foregroundStyle(p.ink)
                    Text(snapshot.next.prayer.arabic)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(p.gold)
                        .widgetAccentable()
                }
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                Text("at \(snapshot.next.clock)")
                    .font(.pulse(13, .medium))
                    .monospacedDigit()
                    .foregroundStyle(p.muted)
                Spacer(minLength: 4)
                prayerCountdown(snapshot, frozen: frozen)
                    .font(.pulse(26, .semibold))
                    .monospacedDigit()
                    .foregroundStyle(p.gold)
                    .widgetAccentable()
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                PrayerProgressBar(snapshot: snapshot, tint: p.gold)
                    .padding(.top, 5)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            // Right: today's six times; the next one glows, past ones fade.
            VStack(spacing: 3) {
                ForEach(snapshot.today.times, id: \.prayer) { t in
                    let isNext = !snapshot.nextIsTomorrow && t.prayer == snapshot.next.prayer
                    let isPast = t.date <= snapshot.now
                    HStack {
                        Text(t.prayer.english)
                            .font(.pulse(12.5, isNext ? .bold : .medium))
                        Spacer(minLength: 6)
                        Text(t.clock)
                            .font(.pulse(12.5, isNext ? .bold : .medium))
                            .monospacedDigit()
                    }
                    .foregroundStyle(isNext ? p.gold : (isPast ? p.muted.opacity(0.55) : p.ink))
                    .padding(.horizontal, 7)
                    .padding(.vertical, 1.5)
                    .background(
                        RoundedRectangle(cornerRadius: 6, style: .continuous)
                            .fill(isNext ? p.gold.opacity(scheme == .dark ? 0.14 : 0.12) : .clear)
                    )
                }
            }
            .frame(width: 128)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

// MARK: - Lock Screen

/// Rectangular: "Asr · 13:46" over the countdown.
struct RectangularPrayerView: View {
    let snapshot: PrayerSnapshot
    @Environment(\.prayerBarsFrozen) private var frozen

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("\(snapshot.next.prayer.english) · \(snapshot.next.clock)")
                .font(.pulse(15, .semibold))
                .widgetAccentable()
                .lineLimit(1)
            prayerCountdown(snapshot, frozen: frozen)
                .font(.pulse(22, .semibold))
                .monospacedDigit()
                .lineLimit(1)
            Text(snapshot.nextIsTomorrow ? "Tomorrow · London" : "Next prayer · London")
                .font(.pulse(11, .medium))
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Circular: a ring that fills towards the next prayer, its name inside.
struct CircularPrayerView: View {
    let snapshot: PrayerSnapshot
    @Environment(\.prayerBarsFrozen) private var frozen

    private var label: some View {
        VStack(spacing: -1) {
            Text(snapshot.next.prayer.english)
                .font(.pulse(10.5, .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text(snapshot.next.clock)
                .font(.pulse(11, .medium))
                .monospacedDigit()
        }
    }

    var body: some View {
        Group {
            if frozen {
                Gauge(value: snapshot.progress) { EmptyView() } currentValueLabel: { label }
                    .gaugeStyle(.accessoryCircularCapacity)
            } else {
                ProgressView(timerInterval: snapshot.interval, countsDown: false) { EmptyView() } currentValueLabel: { label }
                    .progressViewStyle(.circular)
            }
        }
        .widgetAccentable()
    }
}

/// Inline, above the clock: "Asr in 1:23:45".
struct InlinePrayerView: View {
    let snapshot: PrayerSnapshot
    @Environment(\.prayerBarsFrozen) private var frozen

    var body: some View {
        Text("\(snapshot.next.prayer.english) in ") + prayerCountdown(snapshot, frozen: frozen)
    }
}

// MARK: - No data

/// Shown when the timetable has no row for today (the file ran out, or it's missing).
struct MissingTimetableView: View {
    let lastDayText: String
    var compact = false
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let p = PulsePalette.of(scheme)
        VStack(alignment: .leading, spacing: 4) {
            Text("Prayer times")
                .font(.pulse(compact ? 13 : 15, .bold))
                .foregroundStyle(p.ink)
            Text(lastDayText.isEmpty
                 ? "The timetable is missing. Reinstall Pulse Prayer from Xcode."
                 : "The timetable ended on \(lastDayText). Rebuild it in Pulse, then reinstall.")
                .font(.pulse(compact ? 11 : 12.5))
                .foregroundStyle(p.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}
