# Native binding (illustrative)

The types in `generated/Sheet.swift` and `generated/Sheet.kt` come from the same
schema as the web. These sketches show how an app consumes them. The resolver
logic (link matching, parents, guards) is ported once per platform and kept
honest by running `example/fixtures/nav.fixtures.json` in each platform's CI.

| Abstract state | iOS (SwiftUI) | Android (Compose) |
|---|---|---|
| scope + tab | `TabView(selection:)` | bottom bar + multiple back stacks |
| page stack per tab | `NavigationStack(path:)` | `NavHost` back stack |
| sheet stack | stacked `.sheet` presentations | stacked `ModalBottomSheet`s |
| deep link | `onOpenURL` → `LinkResolver` | intent data → `LinkResolver` |
