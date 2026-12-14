import SwiftUI
import WidgetKit

struct CatEntry: TimelineEntry {
    let date: Date
}

struct CatProvider: TimelineProvider {
    func placeholder(in context: Context) -> CatEntry {
        CatEntry(date: .now)
    }

    func getSnapshot(in context: Context, completion: @escaping (CatEntry) -> Void) {
        completion(CatEntry(date: .now))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CatEntry>) -> Void) {
        completion(Timeline(entries: [CatEntry(date: .now)], policy: .never))
    }
}

@main
struct KlockStandBy: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "KlockStandBy", provider: CatProvider()) { _ in
            Image("StandByCat", bundle: .main)
                .resizable()
                .scaledToFit()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityLabel("호박색 눈의 검은 고양이")
                .containerBackground(Color(red: 0.10, green: 0.11, blue: 0.12), for: .widget)
        }
        .configurationDisplayName("Klock 고양이")
        .description("스탠바이에서 시계 옆을 지키는 검은 고양이예요.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

#Preview(as: .systemSmall) {
    KlockStandBy()
} timeline: {
    CatEntry(date: .now)
}
