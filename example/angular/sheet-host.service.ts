import { Injectable, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ModalController } from '@ionic/angular/standalone';
import { sheetKey } from '../../src/core';
import { nav, type Sheet } from '../nav/nav';
import { loadSheet } from './components';
import { SCOPE_CONFIGS } from './scope';
import { SheetFrame } from './sheet-frame.component';
import { SheetNav } from './sheet-nav.service';

/**
 * Keeps the open ion-modals identical to SheetNav.stack():
 * keep the common prefix, dismiss the extra modals from the top, present the missing ones.
 */
@Injectable({ providedIn: 'root' })
export class SheetHost {
  private modals = inject(ModalController);
  private nav = inject(SheetNav);
  private router = inject(Router);
  private open: { key: string; el: HTMLIonModalElement }[] = [];
  private queue = Promise.resolve();

  constructor() {
    effect(() => {
      const target = this.nav.stack();
      // present/dismiss are async: serialize so fast taps or back presses can't interleave.
      this.queue = this.queue.then(() => this.sync(target)).catch((e) => console.error('[sheets]', e));
    });
  }

  private async sync(target: Sheet[]): Promise<void> {
    let i = 0;
    while (i < this.open.length && i < target.length && this.open[i]!.key === sheetKey(nav, target[i]!)) i++;

    for (const m of this.open.splice(i).reverse()) await m.el.dismiss(null, 'sync');

    const missing = target.slice(i);
    // Deep link with several sheets: download all chunks in parallel.
    const components = await Promise.all(missing.map((s) => loadSheet(s.kind)));
    const scope = SCOPE_CONFIGS[this.router.url.split('/')[1] as keyof typeof SCOPE_CONFIGS];

    for (const [n, sheet] of missing.entries()) {
      const el = await this.modals.create({
        component: SheetFrame,
        componentProps: { component: components[n], props: sheet.args, scope },
        presentingElement: this.open.at(-1)?.el ?? document.querySelector('ion-router-outlet') ?? undefined,
      });
      const entry = { key: sheetKey(nav, sheet), el };
      void el.onWillDismiss().then(({ role }) => {
        if (role === 'sync') return; // we closed it
        this.open = this.open.filter((o) => o !== entry); // user swiped or tapped close
        this.nav.close(); // the URL catches up
      });
      this.open.push(entry);
      await el.present();
    }
  }
}
