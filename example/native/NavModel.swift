import SwiftUI

/// The whole navigation tree as plain data. Restorable, testable, and identical in
/// shape to the web's NavState.
@Observable
final class NavModel {
    var scope: Scope = .books
    var tab: String = "home"
    var pages: [String: [Page]] = [:]   // one stack per tab
    var sheets: [Sheet] = []            // generated type

    func open(_ sheet: Sheet) { sheets.append(sheet) }
    func close() { _ = sheets.popLast() }

    /// Universal link → same pipeline as the web: migrate → match → parents → guards.
    func handle(_ url: URL, resolver: LinkResolver, guards: some NavGuards) async {
        let state = await resolver.resolve(url, guards: guards)   // ported core, fixture-tested
        scope = state.scope
        tab = state.screen
        pages[tab] = state.pages
        sheets = state.sheets                                     // cold start: replace everything
    }
}

struct RootView: View {
    @State private var model = NavModel()
    let resolver: LinkResolver
    let guards: AppGuards

    var body: some View {
        TabView(selection: $model.tab) { /* tabs from the module config */ }
            .sheetStack($model.sheets) { sheet in SheetView(sheet: sheet) }   // recursive .sheet helper
            .onOpenURL { url in Task { await model.handle(url, resolver: resolver, guards: guards) } }
    }
}

struct SheetView: View {
    let sheet: Sheet
    var body: some View {
        switch sheet {                       // exhaustive: a new sheet in the schema breaks the build here
        case .item(let id): ItemScreen(id: id)
        case .review(let id, let rating): ReviewScreen(id: id, rating: rating)
        case .filters(let sort): FiltersScreen(sort: sort)
        case .books(.chapter(let id, let chapter)): ChapterScreen(id: id, chapter: chapter)
        case .podcasts(.show(let showId)): ShowScreen(showId: showId)
        case .podcasts(.episode(let showId, let n)): EpisodeScreen(showId: showId, n: n)
        }
    }
}
