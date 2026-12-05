# Angular + Ionic binding (illustrative)

These files show how the framework-free core plugs into an Angular + Ionic app.
They are not compiled by this repo (they need `@angular/*` and `@ionic/angular`),
so treat them as a reference implementation to copy and adapt.

| File | Role |
|---|---|
| `scope.ts` | `SCOPE` token + per-module providers (config and strategies) |
| `components.ts` | Lazy loaders for every screen and sheet, checked for completeness with `satisfies` |
| `routes.ts` | Generates Angular routes per module, `canMatch` guards, `/l/**` public links |
| `sheet-nav.service.ts` | URL ⇄ sheet stack, typed `open()` / `close()`, canonicalization |
| `sheet-host.service.ts` | Keeps the open `ion-modal`s equal to the stack |
| `sheet-frame.component.ts` | Wrapper that gives modals the right scoped injector |
| `guards.ts` | Guard implementations reading the shared query cache |
| `search.page.ts` | A shared page that behaves differently per module through DI |
| `queries.ts` | The data layer pattern: ids in the URL, data in one shared cache |

`AuthStore`, `Region`, page components and API clients are app-specific and omitted.
