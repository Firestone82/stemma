import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { TreeStore } from './core/store/tree-store';
import { I18n } from './i18n/i18n';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('stemma.prefs.v1', JSON.stringify({ language: 'en' }));
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('opens with the example family drawn on the chart', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('g.card').length).toBe(29);
    expect(el.querySelector('stemma-sample-note')?.textContent).toContain('example family');
    expect(el.querySelector('stemma-overview-panel input#tree-title')).toBeTruthy();
  });

  it('shows a person in the panel when selected', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    TestBed.inject(TreeStore).selectPerson('I11');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('stemma-person-panel h2')?.textContent).toContain('Simon Ashworth');
    expect((el.querySelector('#person-given') as HTMLInputElement).value).toBe('Simon');
  });

  it('opens a menu of actions on a right click on a person', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector<SVGGElement>('g.card[data-person="I11"]')!;
    card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 200 }));
    await fixture.whenStable();
    const menu = el.querySelector('stemma-context-menu')!;
    expect(menu).toBeTruthy();
    expect(menu.querySelector('.menu-title')?.textContent).toContain('Simon Ashworth');
    const labels = [...menu.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(labels).toContain('Add a child');
    expect(labels).toContain('Delete person');
    // The person is selected as the menu opens; Delete asks before anything happens.
    expect(TestBed.inject(TreeStore).selection()).toEqual({ kind: 'person', id: 'I11' });
    // The test browser has no modal dialogs; opening one is enough here.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    [...menu.querySelectorAll('button')].find((b) => b.textContent?.includes('Delete person'))!.click();
    await fixture.whenStable();
    expect(el.querySelector('stemma-context-menu')).toBeNull();
    expect(el.querySelector('stemma-confirm-delete')).toBeTruthy();
  });

  it('previews a family export with all generations in both directions', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector<SVGGElement>('g.card[data-person="I11"]')!;
    card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    const menu = el.querySelector('stemma-context-menu')!;
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    [...menu.querySelectorAll('button')].find((b) => b.textContent?.includes('Export this family as XML'))!.click();
    await fixture.whenStable();

    expect(el.querySelector<HTMLSelectElement>('#part-up')?.value).toBe('all');
    expect(el.querySelector<HTMLSelectElement>('#part-down')?.value).toBe('all');
    const preview = el.querySelector('.export-preview');
    expect(preview?.textContent).toContain('Simon');
    expect(preview?.querySelectorAll('li').length).toBeLessThan(29);
  });

  it('opens the menu on a right click that does not drag', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const stage = el.querySelector('.stage')!;
    const pointer = (type: string) =>
      stage.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 2, clientX: 10, clientY: 10 }));
    // Asked for at the press (macOS, Linux): it opens on release.
    pointer('pointerdown');
    stage.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 10, clientY: 10 }));
    await fixture.whenStable();
    expect(el.querySelector('stemma-context-menu')).toBeNull();
    pointer('pointerup');
    await fixture.whenStable();
    expect(el.querySelector('stemma-context-menu')).not.toBeNull();
  });

  it('selects a box of cards and bulk deletes them in one undo step', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const stage = el.querySelector('.stage')!;
    const pointer = (type: string, clientX: number, clientY: number, button = 2) => {
      stage.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', button, clientX, clientY }));
    };
    const store = TestBed.inject(TreeStore);
    // A left drag moves the chart and selects nothing.
    pointer('pointerdown', 0, 0, 0);
    pointer('pointermove', 60, 60, 0);
    pointer('pointerup', 60, 60, 0);
    await fixture.whenStable();
    expect(store.selection()?.kind).not.toBe('people');
    // A right drag draws a box, and the menu the browser asks for on release is not opened.
    pointer('pointerdown', -100000, -100000);
    pointer('pointermove', 100000, 100000);
    pointer('pointerup', 100000, 100000);
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 100000, clientY: 100000 });
    stage.dispatchEvent(menu);
    await fixture.whenStable();
    expect(menu.defaultPrevented).toBe(true);
    expect(el.querySelector('stemma-context-menu')).toBeNull();
    expect(store.selection()?.kind).toBe('people');
    const selected = el.querySelectorAll('g.card[aria-pressed="true"]');
    expect(selected.length).toBeGreaterThan(1);
    const size = store.doc().people.length;
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    el.querySelector<HTMLButtonElement>('.tools .btn')?.click();
    await fixture.whenStable();
    expect(el.querySelector('stemma-confirm-delete h2')?.textContent).toContain(`Delete ${selected.length} people?`);
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    el.querySelector<HTMLButtonElement>('stemma-confirm-delete .primary')!.click();
    expect(store.doc().people.length).toBe(size - selected.length);
    store.undo();
    expect(store.doc().people.length).toBe(size);
  });

  it('goes to the home page from the Stemma brand and resumes the open tree', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TreeStore);
    const doc = store.doc();
    el.querySelector<HTMLButtonElement>('.brand')!.click();
    await fixture.whenStable();
    expect(el.querySelector('stemma-empty-state')).toBeTruthy();
    expect(el.querySelector('stemma-chart')).toBeNull();
    el.querySelector<HTMLButtonElement>('stemma-empty-state .primary')!.click();
    await fixture.whenStable();
    expect(el.querySelector('stemma-chart')).toBeTruthy();
    expect(store.doc()).toBe(doc);
  });

  it('keeps a copy of the tree in the browser', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const store = TestBed.inject(TreeStore);
    store.selectPerson('I11');
    store.update((doc) => ({ ...doc, meta: { ...doc.meta, title: 'Renamed' } }));
    await new Promise((r) => setTimeout(r, 700));
    expect(localStorage.getItem('stemma.tree.v1')).toContain('<title>Renamed</title>');
  });

  it('says how every couple on the chart stands, on their marker', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const notes = [...el.querySelectorAll('stemma-chart g.union title')].map((t) => t.textContent?.trim() ?? '');
    expect(notes.some((n) => n.startsWith('Married'))).toBe(true);
    expect(notes.some((n) => n.startsWith('Divorced'))).toBe(true);
    expect(notes.some((n) => n.startsWith('Engaged'))).toBe(true);
  });

  it('draws everyone on the one card: shield, name, dates, sex and ribbon', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const cards = el.querySelectorAll('stemma-chart g.card');
    expect(cards.length).toBe(29);
    const thomas = el.querySelector('stemma-chart g.card[data-person="I1"]')!;
    expect(thomas.querySelector('.shield-initials')?.textContent?.trim()).toBe('TA');
    expect(thomas.querySelector('.given')?.textContent?.trim()).toBe('Thomas');
    expect(thomas.querySelector('.dates')?.textContent).toContain('1898');
    expect(thomas.querySelector('.accent')).not.toBeNull();
    // The sex is told by the accent and the card's edge; no symbol.
    expect(thomas.querySelector('.sex-mark')).toBeNull();
    expect(thomas.querySelector('.mourning')).not.toBeNull();
    // Someone alive has no ribbon.
    expect(el.querySelector('stemma-chart g.card[data-person="I29"] .mourning')).toBeNull();
  });

  it('speaks the language chosen for the app, on the chart too', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    TestBed.inject(I18n).setLanguage('cs');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('stemma-sample-note')?.textContent).toContain('ukázková rodina');
    expect(document.documentElement.lang).toBe('cs');
    // The example tree was saved with English words on the chart; the chart follows the app.
    const births = [...el.querySelectorAll('stemma-chart text.birth')].map((t) => t.textContent?.trim() ?? '');
    expect(births.some((b) => b.startsWith('roz.'))).toBe(true);
    expect([...el.querySelectorAll('stemma-chart g.union title')].some((t) => t.textContent?.startsWith('Manželství'))).toBe(true);
  });
});
