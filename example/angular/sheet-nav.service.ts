import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { parseSheets, rawQueryParam, sheetKey, type ScopedSheetKind, type SheetValue } from '../../src/core';
import { nav, type AppNav, type Sheet, type SheetArgs, type SheetKind } from '../nav/nav';
import type { ModuleId } from './scope';

/**
 * The URL is the source of truth for the sheet stack:
 *   /books/home?s=item:dune,review:dune&v=3
 *
 * open()  → push a history entry
 * close() → history.back() if we pushed the entry, otherwise replace (cold deep link)
 * Browser back, Android back and iOS swipe all arrive as URL changes.
 */
@Injectable({ providedIn: 'root' })
export class SheetNav {
  private router = inject(Router);

  private url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly stack = computed(() => {
    const search = this.url().split('?')[1] ?? '';
    return parseSheets(nav, rawQueryParam(search, 's')) as Sheet[];
  });

  open<K extends SheetKind>(kind: K, args: SheetArgs<K>): void {
    this.go([...this.stack(), { kind, args } as SheetValue], false);
  }

  /** Replace the top sheet (e.g. switch tabs inside a sheet) without growing history. */
  replaceTop<K extends SheetKind>(kind: K, args: SheetArgs<K>): void {
    this.go([...this.stack().slice(0, -1), { kind, args } as SheetValue], true);
  }

  close(): void {
    if (history.state?.sheetPush) history.back();
    else this.go(this.stack().slice(0, -1), true);
  }

  closeAll(): void {
    this.go([], true);
  }

  private go(stack: SheetValue[], replace: boolean): void {
    const s = stack.map((sheet) => sheetKey(nav, sheet)).join(',');
    const base = this.router.url.split('?')[0];
    // Built by hand so `:` and `,` stay unencoded, matching the core serializer.
    void this.router.navigateByUrl(`${base}?${s ? `s=${s}&` : ''}v=${nav.version}`, {
      replaceUrl: replace,
      state: { sheetPush: !replace },
    });
  }
}

/** A scoped view of SheetNav: a module can open shared sheets and its own, never another module's. */
export const injectSheetNav = <M extends ModuleId>() =>
  inject(SheetNav) as Omit<SheetNav, 'open'> & {
    open<K extends ScopedSheetKind<AppNav, M>>(kind: K, args: SheetArgs<K>): void;
  };
