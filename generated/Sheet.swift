// GENERATED from nav.schema. Do not edit.
// Schema version 3

import Foundation

public enum Sheet: Hashable, Sendable {
    case item(id: ItemId)
    case review(id: ItemId, rating: Int?)
    case filters(sort: FiltersSort?)
    case books(BooksSheet)
    case podcasts(PodcastsSheet)
}

public enum BooksSheet: Hashable, Sendable {
    case chapter(id: ItemId, chapter: Int)
}

public enum PodcastsSheet: Hashable, Sendable {
    case show(showId: ShowId)
    case episode(showId: ShowId, n: Int)
}

public struct ItemId: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init?(rawValue: String) {
        guard rawValue.range(of: #"^[a-z0-9-]{1,64}$"#, options: .regularExpression) != nil else { return nil }
        self.rawValue = rawValue
    }
}

public struct ShowId: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init?(rawValue: String) {
        guard rawValue.range(of: #"^[a-z0-9-]{1,64}$"#, options: .regularExpression) != nil else { return nil }
        self.rawValue = rawValue
    }
}

public enum FiltersSort: String, Hashable, Sendable {
    case popular = "popular"
    case recent = "recent"
    case title = "title"
}

/// Guards the app must implement. Adding a guard to the schema breaks the build until it is implemented.
public protocol NavGuards {
    func auth() async -> GuardResult
    func itemAvailable(id: ItemId) async -> GuardResult
    func regionPodcasts() async -> GuardResult
}

public enum GuardResult { case allow, drop, login, redirect([Sheet]) }
