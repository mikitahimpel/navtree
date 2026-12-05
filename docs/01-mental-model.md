# 1. Mental model: a tree of stacks

## The browser gives you one line

Browser history is a **single linear list**. You can push an entry, replace the
current one, or move with `go(n)`. You cannot read entries behind you (without the
Navigation API) or rewrite them. A URL describes **one location**.

## Native apps keep a tree

Native apps hold navigation as a **tree of stacks** in memory:

```
root stack
├─ Tabs
│  ├─ home      stack: [Home, Author(frank-herbert)]
│  ├─ search    stack: [Search]
│  └─ saved     stack: [Saved]
└─ sheets (overlay stack): [Item(dune), Review(dune)]
```

- Each tab owns its own stack. Switching tabs only changes which branch is active,
  so coming back to a tab restores exactly where you were.
- Modals and full-screen flows sit **above** the tabs, not inside them.
- The state is the nested structure of all stacks. It is kept in memory and
  serialized only for state restoration.

How the platforms express it:

| Platform | Tabs | Stack | Overlays |
|---|---|---|---|
| UIKit | `UITabBarController` | `UINavigationController.viewControllers` | `present(_:)` |
| SwiftUI | `TabView(selection:)` | `NavigationStack(path:)`: an array you own | `.sheet` / `.fullScreenCover` |
| Jetpack / Compose | bottom nav + multiple back stacks | `NavHost` back stack | dialogs / bottom sheets |
| React Navigation | tab navigator | `{ routes: [...], index }` per navigator | modal stack at the root |

React Navigation's state is the most literal version of the idea:

```js
{
  type: 'tab', index: 0,
  routes: [
    { name: 'home', state: { type: 'stack', index: 1, routes: [{ name: 'Home' }, { name: 'Author' }] } },
    { name: 'search', state: { type: 'stack', index: 0, routes: [{ name: 'Search' }] } },
  ],
}
```

## How this maps to a URL

A URL can only encode **one path through the tree**: the active branch. The other
tabs' stacks are extra state that the URL cannot express. So on the web:

- the **URL encodes the active branch** (scope, current page, sheet stack on top)
- **inactive branches live in memory** (and optionally `sessionStorage`)
- browser history is treated as an **input device** (back/forward events), not as storage

## Deep links build a synthetic stack

A deep link has no history behind it. A link to a review should not open a lonely
review sheet whose Back button leaves the app. Instead, the app **synthesizes** the
stack it would have had:

```
/l/review/dune  →  [Item(dune), Review(dune)]
```

Android's Navigation component does this automatically from each graph's start
destination; React Navigation uses `initialRouteName` in its linking config. In this
repo it comes from a declared `parent` on each sheet or screen.
