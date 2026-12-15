// Pulse Prayer: the small iPhone app that carries the prayer-times widget (an iPhone widget has to live inside an app).
// It shows today's London times with the same faces as the widget, and how to add the widget. The times come from the
// same bundled London Unified timetable as Pulse and the widget (Shared/PrayerTimetable.swift).

import SwiftUI
import WidgetKit

@main
struct PulsePrayerApp: App {
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            TodayScreen()
                .onChange(of: phase) { _, now in
                    // Opening the app refreshes the widget straight away (e.g. after installing a new timetable).
                    if now == .active { WidgetCenter.shared.reloadAllTimelines() }
                }
        }
    }
}

struct TodayScreen: View {
    private let timetable = PrayerTimetable.bundled()
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let p = PulsePalette.of(scheme)
        // Re-reads once a minute, so the highlighted prayer moves on while the app stays open.
        TimelineView(.everyMinute) { context in
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Prayer times")
                            .font(.system(size: 32, weight: .bold, design: .rounded))
                            .foregroundStyle(p.ink)
                        Text("London Unified Prayer Timetable · London time")
                            .font(.system(size: 14, design: .rounded))
                            .foregroundStyle(p.muted)
                    }

                    if let timetable, let s = timetable.snapshot(at: context.date) {
                        card(p) { MediumPrayerView(snapshot: s) }
                            .frame(height: 190)
                        HStack(spacing: 14) {
                            card(p) { SmallPrayerView(snapshot: s) }
                                .frame(width: 170, height: 170)
                            Text("The same as the widget, which also comes in two Lock Screen styles and a line above the clock.")
                                .font(.system(size: 13, design: .rounded))
                                .foregroundStyle(p.muted)
                        }
                    } else {
                        card(p) { MissingTimetableView(lastDayText: timetable?.lastDayText ?? "") }
                            .frame(height: 120)
                    }

                    VStack(alignment: .leading, spacing: 8) {
                        Text("Add the widget")
                            .font(.system(size: 17, weight: .semibold, design: .rounded))
                            .foregroundStyle(p.ink)
                        Group {
                            Text("Home Screen: touch and hold an empty spot, tap Edit → Add Widget, search \"Pulse Prayer\", pick small or medium.")
                            Text("Lock Screen: touch and hold the Lock Screen, tap Customise → Lock Screen, tap the widget area and choose Pulse Prayer.")
                        }
                        .font(.system(size: 14, design: .rounded))
                        .foregroundStyle(p.muted)
                    }
                }
                .padding(20)
            }
            .background(p.background.ignoresSafeArea())
        }
    }

    private func card<Content: View>(_ p: PulsePalette, @ViewBuilder _ content: () -> Content) -> some View {
        content()
            .padding(16)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(PulseBackground())
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(p.line, lineWidth: 1))
    }
}

#if DEBUG
#Preview {
    TodayScreen()
}
#endif
