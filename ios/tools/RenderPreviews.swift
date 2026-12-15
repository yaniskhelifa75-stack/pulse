// Renders the widget's faces to PNG files on the Mac, without Xcode, with SwiftUI's ImageRenderer: each Home Screen
// size in dark and light mode, and the Lock Screen styles, at three moments (before Fajr, mid-afternoon, after Isha).
// The sizes are an iPhone 15/16 Pro's (small 170×170, medium 364×170, Lock Screen 172×76 and 76×76 points). Lock
// Screen faces are drawn white on a dark glass, roughly as iOS tints them. Xcode's Canvas remains the real preview.
//
//   swiftc -parse-as-library -sdk /Library/Developer/CommandLineTools/SDKs/MacOSX15.5.sdk \
//     ios/Shared/*.swift ios/tools/RenderPreviews.swift -o /tmp/render && /tmp/render src/data/prayer-times.json out/

import AppKit
import SwiftUI

@main
struct RenderPreviews {
    @MainActor
    static func save<V: View>(_ view: V, size: CGSize, to url: URL) {
        let renderer = ImageRenderer(content: view.frame(width: size.width, height: size.height))
        renderer.scale = 3
        guard let image = renderer.nsImage, let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
              let png = rep.representation(using: .png, properties: [:]) else { print("could not render \(url.lastPathComponent)"); return }
        try? png.write(to: url)
        print("wrote \(url.path)")
    }

    @MainActor
    static func main() throws {
        let args = CommandLine.arguments.dropFirst()
        let data = try Data(contentsOf: URL(fileURLWithPath: args.first ?? "src/data/prayer-times.json"))
        let out = URL(fileURLWithPath: args.dropFirst().first ?? "previews")
        try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
        let t = try PrayerTimetable(data: data)

        for (name, clock) in [("before-fajr", "05:10"), ("afternoon", "13:00"), ("after-isha", "21:30")] {
            let now = t.instant("2026-12-15", clock)!
            guard let s = t.snapshot(at: now) else { continue }

            for scheme in [ColorScheme.dark, .light] {
                let mode = scheme == .dark ? "dark" : "light"
                let home = { (content: AnyView, size: CGSize) in
                    content
                        .padding(16)
                        .frame(width: size.width, height: size.height)
                        .background(PulseBackground())
                        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                        .environment(\.colorScheme, scheme)
                        .environment(\.prayerBarsFrozen, true)
                }
                save(home(AnyView(SmallPrayerView(snapshot: s)), CGSize(width: 170, height: 170)), size: CGSize(width: 170, height: 170), to: out.appending(path: "small-\(mode)-\(name).png"))
                save(home(AnyView(MediumPrayerView(snapshot: s)), CGSize(width: 364, height: 170)), size: CGSize(width: 364, height: 170), to: out.appending(path: "medium-\(mode)-\(name).png"))
            }

            let glass = Color(white: 0.18)
            save(RectangularPrayerView(snapshot: s).environment(\.prayerBarsFrozen, true).padding(6).frame(width: 172, height: 76).background(glass).foregroundStyle(.white).environment(\.colorScheme, .dark).clipShape(RoundedRectangle(cornerRadius: 12)),
                 size: CGSize(width: 172, height: 76), to: out.appending(path: "lock-rectangular-\(name).png"))
            save(CircularPrayerView(snapshot: s).environment(\.prayerBarsFrozen, true).padding(4).frame(width: 76, height: 76).background(glass).foregroundStyle(.white).tint(.white).environment(\.colorScheme, .dark).clipShape(Circle()),
                 size: CGSize(width: 76, height: 76), to: out.appending(path: "lock-circular-\(name).png"))
            save(InlinePrayerView(snapshot: s).environment(\.prayerBarsFrozen, true).font(.system(size: 15, weight: .semibold)).foregroundStyle(.white).frame(width: 260, height: 24).background(glass),
                 size: CGSize(width: 260, height: 24), to: out.appending(path: "lock-inline-\(name).png"))
        }

        // The "no timetable" face (a date the file doesn't cover).
        save(MissingTimetableView(lastDayText: t.lastDayText, compact: true).padding(16).frame(width: 170, height: 170).background(PulseBackground()).clipShape(RoundedRectangle(cornerRadius: 22)).environment(\.colorScheme, .dark),
             size: CGSize(width: 170, height: 170), to: out.appending(path: "small-dark-missing.png"))
    }
}
