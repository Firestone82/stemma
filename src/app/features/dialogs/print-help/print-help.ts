import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { I18n } from '../../../i18n/i18n';
import { MessageKey } from '../../../i18n/locales';

interface Section {
  title: MessageKey;
  points: readonly MessageKey[];
}

/** What can be done in the print preview, a section for each kind of thing on the page. */
const SECTIONS: readonly Section[] = [
  { title: 'print.help.select.title', points: ['print.help.select.click', 'print.help.select.add', 'print.help.select.box', 'print.help.select.clear'] },
  {
    title: 'print.help.move.title',
    points: ['print.help.move.drag', 'print.help.move.together', 'print.help.move.alone', 'print.help.move.nudge', 'print.help.move.back'],
  },
  { title: 'print.help.snap.title', points: ['print.help.snap.what', 'print.help.snap.gaps', 'print.help.snap.alt'] },
  { title: 'print.help.lines.title', points: ['print.help.lines.drag', 'print.help.lines.end', 'print.help.lines.nudge', 'print.help.lines.menu'] },
  { title: 'print.help.menus.title', points: ['print.help.menus.card', 'print.help.menus.gap', 'print.help.menus.page'] },
  { title: 'print.help.boxes.title', points: ['print.help.boxes.drag', 'print.help.boxes.keys', 'print.help.boxes.apply'] },
  {
    title: 'print.help.decorations.title',
    points: [
      'print.help.decorations.add',
      'print.help.decorations.drag',
      'print.help.decorations.keys',
      'print.help.decorations.overlap',
      'print.help.decorations.menu',
    ],
  },
  { title: 'print.help.view.title', points: ['print.help.view.zoom', 'print.help.view.pan'] },
];

/** Keyboard and mouse shortcuts: the keys as written on the keyboard, and what they do. */
const SHORTCUTS: readonly { keys: readonly string[]; what: MessageKey }[] = [
  { keys: ['Ctrl', 'Z'], what: 'print.help.key.undo' },
  { keys: ['Ctrl', 'Y'], what: 'print.help.key.redo' },
  { keys: ['Ctrl', 'S'], what: 'print.help.key.save' },
  { keys: ['arrows'], what: 'print.help.key.arrows' },
  { keys: ['Shift', 'arrows'], what: 'print.help.key.shiftArrows' },
  { keys: ['Ctrl', 'arrows'], what: 'print.help.key.ctrlArrows' },
  { keys: ['Ctrl', 'click'], what: 'print.help.key.ctrlClick' },
  { keys: ['Ctrl', 'drag'], what: 'print.help.key.ctrlDrag' },
  { keys: ['Alt'], what: 'print.help.key.alt' },
  { keys: ['Delete'], what: 'print.help.key.delete' },
  { keys: ['Enter'], what: 'print.help.key.enter' },
  { keys: ['Esc'], what: 'print.help.key.escape' },
];

/** How to use the print studio's preview: selecting, moving, snapping, menus and the keys. */
@Component({
  selector: 'stemma-print-help',
  templateUrl: './print-help.html',
  styleUrl: './print-help.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrintHelp {
  protected readonly t = inject(I18n).t;
  protected readonly sections = SECTIONS;
  protected readonly shortcuts = SHORTCUTS;

  readonly done = output<void>();

  /** "click", "drag" and "arrows" are words, said in the app's language; the rest are keys. */
  protected keyName(key: string): string {
    if (key === 'click') return this.t('print.help.key.click');
    if (key === 'drag') return this.t('print.help.key.drag');
    if (key === 'arrows') return this.t('print.help.key.arrowKeys');
    return key;
  }
}
