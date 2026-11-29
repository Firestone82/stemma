import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, input, output, signal } from '@angular/core';

/**
 * A menu asked for with a right click on the print page (a card's, a line's, the families' names' box's, ...):
 * fixed where it was asked for, kept on the screen, with its items projected into it (`.menu-item` buttons,
 * `.menu-label`, `.menu-note`, `.menu-sep`). A press anywhere outside it or Escape asks for it to be closed.
 *
 *     <stemma-context-menu [x]="m.x" [y]="m.y" [heading]="m.name" (closed)="menu.set(null)">
 *       <button type="button" class="menu-item" role="menuitem" (click)="...">...</button>
 *     </stemma-context-menu>
 */
@Component({
  selector: 'stemma-context-menu',
  template: `
    @if (heading()) {
      <p class="menu-title">{{ heading() }}</p>
    }
    <ng-content />
  `,
  styles: `
    :host(.card-menu) {
      position: fixed;
      width: 280px;
    }
    .menu-title,
    :host ::ng-deep .menu-title {
      margin: 4px 10px 6px;
      overflow: hidden;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    :host ::ng-deep .menu-label {
      margin: 2px 10px 4px;
      color: var(--ink-3);
      font-size: var(--text-xs);
    }
    :host ::ng-deep .menu-note {
      margin: 4px 10px 6px;
      color: var(--ink-3);
      font-size: var(--text-xs);
      line-height: 1.4;
    }
    :host ::ng-deep .tick {
      margin-left: auto;
      color: var(--focus);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'menu card-menu',
    role: 'menu',
    '[attr.aria-label]': 'heading() || label()',
    '[style.left.px]': 'at().x',
    '[style.top.px]': 'at().y',
    '(document:pointerdown)': 'onOutside($event)',
    '(document:keydown.escape)': 'closed.emit()',
    '(contextmenu)': '$event.preventDefault()',
  },
})
export class ContextMenu {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Where it was asked for, in the window's pixels. */
  readonly x = input.required<number>();
  readonly y = input.required<number>();
  /** Shown at the top of it: whose or what menu it is. */
  readonly heading = input('');
  /** For a screen reader, when there is no heading. */
  readonly label = input('');
  /** A press outside it, or Escape. */
  readonly closed = output<void>();

  /** Where it stands: where it was asked for, moved in as far as it takes to stay on the screen. */
  protected readonly at = signal({ x: 0, y: 0 });

  constructor() {
    afterRenderEffect(() => {
      const el = this.host.nativeElement;
      const pad = 8;
      const w = el.offsetWidth || 280;
      const h = el.offsetHeight || 200;
      const x = Math.max(pad, Math.min(this.x(), window.innerWidth - w - pad));
      const y = Math.max(pad, Math.min(this.y(), window.innerHeight - h - pad));
      const now = this.at();
      if (now.x !== x || now.y !== y) this.at.set({ x, y });
    });
  }

  protected onOutside(event: PointerEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node | null)) this.closed.emit();
  }
}
