import { Injectable, inject } from '@angular/core';
import { queryOptions } from '@tanstack/angular-query-experimental';

/**
 * Data layer: one definition per query, many consumers.
 *
 *   URL      = identity (ids)
 *   cache    = server data      ← guards, prefetch and components all read this
 *   stream   = live data        ← websocket/SSE stores, merged in components
 *   component = UI state
 *
 * Never pass resolved data through componentProps: it becomes a stale snapshot
 * that invalidation cannot reach and that is lost on reload.
 */
declare class ItemsApi {
  get(id: string): Promise<{ id: string; title: string; available: boolean }>;
}

@Injectable({ providedIn: 'root' })
export class ItemQueries {
  private api = inject(ItemsApi);

  detail = (id: string) =>
    queryOptions({
      queryKey: ['item', id],
      queryFn: () => this.api.get(id),
      staleTime: 5 * 60_000,
    });
}

/*
 * In a sheet:
 *
 *   export class ItemSheet {
 *     id = input.required<ItemId>();
 *     item = injectQuery(() => inject(ItemQueries).detail(this.id()));   // already warm
 *   }
 *
 * On a list row:
 *
 *   (pointerdown)="qc.prefetchQuery(items.detail(row.id)); prefetchSheet('item')"
 */
