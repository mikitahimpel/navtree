# 2. Binding the tree to the browser

There is no perfect 1:1 binding between a tree of stacks and a linear history. The
approach that works: **the in-memory tree is the source of truth; history is an
input device.**

## URL shape

```
/{scope}/{page path}?s={sheet},{sheet}&v={schema version}

/podcasts/show/deep-space?s=podcasts.show:deep-space,podcasts.episode:deep-space:12&v=3
```

- **Path = active page.** It is shareable, crawlable, and handled by the router's
  normal page stack (e.g. `ion-router-outlet`).
- **`s` query param = sheet stack.** Changing only query params does not re-activate
  the route, so the page under the sheets stays mounted. Sheet args are
  percent-encoded, so `:` and `,` stay unambiguous separators.
- **`v` = schema version**, so old URLs can be migrated (see [deep links](./05-deep-links.md)).

## Rules

| Action | History operation |
|---|---|
| open a page or sheet | `pushState` |
| close via in-app button, entry was pushed by us | `history.back()` |
| close, but the entry came from a cold deep link | `replaceState` to the parent |
| switch tabs | `replaceState` (otherwise Back jumps between tabs) |
| deep link with synthesized parents | parents exist **in memory only**: Back at the bottom leaves the site |

Mark entries you push (`history.state.sheetPush = true`), so `close()` knows whether
a real parent entry exists behind the current one.

## What gets ugly

- **Mixed histories after tab switches.** If entries from tab A sit below entries
  from tab B, Back will eventually land on them. Either accept it and resolve them
  into the right tab, or unwind with `go(-n)` before switching, which is async and
  can flicker. Using `replace` for tab switches avoids most of it.
- **iOS Safari edge swipe** plays its own snapshot animation. If your app also
  animates the pop you get a double animation. Skip your transition when the change
  came from `popstate` on iOS.
- **Chromium's history-manipulation intervention:** entries pushed without a user
  gesture may be skipped by the Back button. Do not synthesize parent entries with
  `pushState` on load.
- **Forward button:** popping your own stack while the browser keeps a forward entry
  gives odd forward behaviour. Most apps tolerate it.
- **"Sentinel" tricks** (keeping history artificially shallow) give full control but
  break forward and feel hacky. Use them only for things like "Back closes the menu".

## The Navigation API

`navigation.entries()` lets you read the history list, `navigation.traverseTo(key)`
jumps to a specific entry, and `navigate` events with `intercept()` replace the
`popstate` guesswork. It is available in all major engines now (Baseline 2026), but
older iOS versions and in-app webviews still need a History API fallback, so
feature-detect with `'navigation' in window`.

## Keep pages mounted

Ionic's approach is worth copying: a stack outlet keeps previous pages in the DOM
(hidden) instead of unmounting them. Scroll position and component state survive
Back, and push/pop animations run between two live pages. The cost is memory, so
keep stacks shallow.
