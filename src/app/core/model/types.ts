/**
 * Domain model for a family tree.
 *
 * The model mirrors the structure of the XML file format (see schema/stemma-1.xsd):
 * people, and families that join up to two partners with their children. A family
 * can have zero partners (siblings whose parents are unknown) or one partner
 * (a single known parent).
 */

export type Sex = 'female' | 'male' | 'transgender' | 'other' | 'unknown';

/** The gender a transgender person lives as (Person.gender). */
export type Gender = 'female' | 'male';

export type DateQualifier = 'about' | 'before' | 'after' | 'estimated' | 'calculated';

/**
 * A genealogical date. Dates are often partial or approximate, so the value is an
 * ISO-8601 calendar date that may be truncated to a month or a year.
 * When the date cannot be expressed that way, `text` keeps the original wording.
 */
export interface GenDate {
  /** 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD'. Empty when only `text` is known. */
  value: string;
  qualifier?: DateQualifier;
  /** Free-form date wording, e.g. "Easter 1902". Used when `value` is empty. */
  text?: string;
}

export interface LifeEvent {
  date?: GenDate;
  /** Nobody knows when it was (format 1.7): a missing date is not a gap to fill in. */
  dateUnknown?: boolean;
  place?: string;
  ext?: Extensions;
}

export type FamilyEndReason = 'divorce' | 'separation' | 'annulment' | 'death' | 'other';

export interface FamilyEnd extends LifeEvent {
  reason?: FamilyEndReason;
}

export interface PersonName {
  given: string;
  surname: string;
  /** Nobody knows the given name (format 1.7): an empty `given` is then not a gap to fill in. */
  givenUnknown?: boolean;
  /** Surname at birth, when different from the current surname ("née"). */
  birthSurname?: string;
  /** A transgender person's original given name, shown smaller after the current one (format 1.9). */
  formerGiven?: string;
  /**
   * The surname is not recorded but taken from the husband's (see
   * married-surnames.ts): shown and used like any other, left out of the file.
   */
  derived?: boolean;
  /**
   * For a woman married more than once (format 1.9): the marriage, by family id, whose husband's surname she
   * bears, chosen from a list. Without it, a surname taken from a husband is her current husband's.
   */
  surnameFrom?: string;
  /** "Known as". No longer shown or edited; kept from files and saved back. */
  nickname?: string;
  ext?: Extensions;
}

/**
 * XML content the app does not understand, kept so that files written by newer
 * versions survive a round trip through an older version without losing data.
 */
export interface Extensions {
  /** Unknown attributes by qualified name. */
  attrs?: Record<string, string>;
  /** Unknown child elements, serialised as XML. */
  elements?: string[];
}

export interface Person {
  id: string;
  sex: Sex;
  name: PersonName;
  birth?: LifeEvent;
  /** Present when the person has died, even if no date or place is known. */
  death?: LifeEvent;
  /** No longer shown or edited; kept from files and saved back. */
  occupation?: string;
  notes?: string;
  /** Portrait as a data: URL (kept small, see photo resizing in the editor). */
  photo?: string;
  /** Left out of prints (format 1.6): still on the chart, never on paper. */
  hiddenFromPrint?: boolean;
  /**
   * A transgender person's gender now (format 1.9): a print can show them simply as that
   * (PrintSettings.transAsGender). Not used for anyone else.
   */
  gender?: Gender;
  ext?: Extensions;
}

export type FamilyKind = 'marriage' | 'partnership' | 'unknown';

export type ChildRelation = 'biological' | 'adopted' | 'foster' | 'step' | 'unknown';

export interface FamilyChild {
  personId: string;
  relation: ChildRelation;
  /**
   * Children of one family with the same value were born together: twins,
   * triplets and so on (format 1.3). They share the date and place of birth.
   */
  birthGroup?: string;
  ext?: Extensions;
}

export interface Family {
  id: string;
  kind: FamilyKind;
  /** Zero, one or two person ids. */
  partners: string[];
  /** In birth order. */
  children: FamilyChild[];
  /**
   * When the couple got engaged (format 1.1). A couple who are engaged but not
   * married yet is a partnership with an engagement.
   */
  engagement?: LifeEvent;
  /** The wedding, or the start of the partnership. */
  start?: LifeEvent;
  end?: FamilyEnd;
  // The dates and places of these three events are no longer shown or edited; they are kept from files and saved back.
  notes?: string;
  /**
   * The day the family's data was confirmed as right in the review (YYYY-MM-DD), when it was. Cleared by
   * asking for the review again.
   */
  checked?: string;
  ext?: Extensions;
}

export interface TreeMeta {
  title: string;
  description?: string;
  /** ISO timestamps. */
  created?: string;
  modified?: string;
  /** The person the chart is drawn around; also listed first. */
  homePersonId?: string;
  ext?: Extensions;
}

/** How dates are written on the cards: not at all, years only, or in full where the day or month is known and the card has room. */
export type DateStyle = 'none' | 'years' | 'full';

/**
 * What the cards show. Every part can be switched off; the chart and the prints each have their own set,
 * saved in the file so a tree reopens looking the same.
 */
export interface CardSettings {
  /** The shield with the person's initials, in their family's colour. */
  showEmblems: boolean;
  /** The surname at birth under the surname ("née Barlow"). */
  showBirthNames: boolean;
  /**
   * With the surnames at birth: "née Unknown" for a married woman who bears her husband's name and whose own
   * nobody has entered (nor her father, whose name it would be).
   */
  unknownBirthNames: boolean;
  dates: DateStyle;
  /** Where the shield stands on the card: level with the given names at the top, or in the middle of the card's height. */
  emblemAlign: EmblemAlign;
  /** The sex as an accent: a band down the card's edge and a slight tint, blue for men, rose for women. */
  sexColors: boolean;
  /** A black ribbon across the corner of someone who has died; a white one for a child who died at birth. */
  showRibbons: boolean;
}

/** Where the shield stands on a card (CardSettings.emblemAlign). */
export type EmblemAlign = 'top' | 'center';
export const EMBLEM_ALIGN_VALUES: readonly EmblemAlign[] = ['top', 'center'];

/** How far a print or the chart reaches: a number of generations or steps, or everything. */
export type Reach = number | 'all';

/** How the chart is drawn. Saved in the file. Settings of earlier versions are not read and not written back. */
export interface ViewSettings extends CardSettings {
  /**
   * The language of the words on the chart when the tree was saved, as a BCP 47 tag ('en', 'cs'). The app
   * has one language, a setting of the browser, and writes it here when it saves.
   */
  language: string;
  /**
   * How far out to the sides the chart reaches from the direct line of the person in the middle: 0 is the
   * direct line only, 1 adds siblings, aunts, uncles, nieces and nephews, 2 first cousins, 3 second cousins.
   */
  branches: Reach;
  /** With `branches` at 'all': whether the families of those who married in are shown too (see PrintSettings). */
  inLawFamilies: boolean;
  /** With `branches` 1: brothers and sisters only, without aunts, uncles, nieces and nephews. */
  siblingsOnly: boolean;
  /**
   * The Polish and the Czech spelling of a surname count as one family (Nowak and Novák; see surnameKey): one
   * colour, one entry among the family names, one group in the list of people. On the chart and in prints.
   */
  uniteSpellings: boolean;
  /**
   * The German and the Czech spelling of a surname count as one family too (Schmidt and Šmíd, Schwarz and Švarc,
   * Müller and Mueller; see unitedKey). Letters with and without their marks are one family always.
   */
  uniteForeign: boolean;
  /**
   * On the chart (not in prints): a soft background in the family's colour behind its cards, so that the cards
   * of one family that stand together read as one patch.
   */
  familyBackgrounds: boolean;
  /**
   * On the chart (not in prints): how each person is related to the one the tree is centred on ("Aunt",
   * "Cousin"), on a line at the top of their card. Centring on someone else changes these and moves nobody.
   */
  showRelationships: boolean;
  ext?: Extensions;
}

export type Orientation = 'auto' | 'portrait' | 'landscape';

/** Line height to letter size: a line of text is this many times as high as its letters (PrintSettings.titleSize). */
export const LINE_HEIGHT = 1.2;
/** The line heights the title and the families' names may be given, in centimetres (PrintSettings.titleSize). */
export const LETTERING_CM = { min: 0.3, max: 12 } as const;
/** Between the title and the families' names held under it (PrintSettings.legendGap), in centimetres: as it comes, and the most. */
export const LEGEND_GAP_CM = 0.5;
export const LEGEND_GAP_MAX = 20;

/** How the tree is printed and exported. Saved in the file. Settings of earlier versions are not read and not written back. */
/** The gaps between cards and round lines that can be asked for (PrintSettings.cardGap, lineGap), in hundredths of a card's width. */
export const GAP_PERCENT = { min: 1, max: 40 } as const;

export const HEAD_ALIGN_VALUES = ['left', 'center', 'right'] as const;
export type HeadAlign = (typeof HEAD_ALIGN_VALUES)[number];

/**
 * How far a card was moved by hand, in the layout's units: `x`, `y` with what hangs under it (its partner, their
 * children), and `sx`, `sy` on its own (dragged with Ctrl), nothing else following.
 */
export interface CardMove {
  x: number;
  y: number;
  sx?: number;
  sy?: number;
}

/** The sides of a card a line from the parents can come into (see LineEnd). */
export const LINE_END_SIDES = ['top', 'left', 'right', 'bottom'] as const;
export type LineEndSide = (typeof LINE_END_SIDES)[number];

/**
 * Where a line comes into its child's card, put there by hand: the side of the card, and how far along it as a
 * share of the side (from the left on the top and the foot, from the top on the left and the right; 0.5 is the
 * middle).
 */
export interface LineEnd {
  side: LineEndSide;
  at: number;
}

/** The couple a print's layout is shared from (PrintSettings.layoutOf): as their saved print names them. */
export interface LayoutCouple {
  centerId: string;
  /** Their partner beside them; chosen automatically when undefined, nobody when null. */
  partnerId?: string | null;
}

/** How a family's children stand on a print when arranged by hand (PrintSettings.siblingPlans). */
export type SiblingPlan = 'row' | 'column';
export const SIBLING_PLANS: readonly SiblingPlan[] = ['row', 'column'];

export interface PrintSettings extends CardSettings {
  /** 'A4', 'A3', 'A2', 'A1', 'A0', 'letter', 'tabloid', or 'fit' for a page the size of the tree. */
  paper: string;
  orientation: Orientation;
  /** The person the page is drawn around. The home person when not set; null for nobody, the whole family on the page. */
  centerId?: string | null;
  /** The couple the target-family print is arranged around, by family id. */
  targetCoupleId?: string;
  /** Their partner beside them. Chosen automatically when undefined; null for nobody. */
  partnerId?: string | null;
  /**
   * The layout of another couple's saved print, shared with this couple (see `sharedWith`): the page reaches as far
   * and is laid out around them, with their cards moved and lines led by hand, and only the frame and the coloured
   * lines are this couple's (centerId, partnerId). Their own layout when not set.
   */
  layoutOf?: LayoutCouple;
  /**
   * Only in a saved print (TreeDocument.savedPrints) of a couple: the other couples, by family id, who use its layout,
   * each highlighted on it in turn (see `layoutOf`). Saving the print of any of them saves this one.
   */
  sharedWith?: readonly string[];
  /** Families as close together as they go, with the least room between cards and lines: bigger cards, a busier page. */
  tight: boolean;
  /**
   * The gap between cards side by side, in hundredths of a card's width (as `tight` has it when not set). Between
   * families it is two and a half times that; between partners as much, and never less than their marker needs.
   */
  cardGap?: number;
  /** How far lines keep from the cards they pass and come out of, in hundredths of a card's width (as `tight` has it when not set). */
  lineGap?: number;
  /**
   * A much longer search for the arrangement of the families that leaves the least of the page empty: families
   * are spread out of their columns into room that would stay white, wherever that makes the cards bigger.
   */
  fill: boolean;
  /**
   * In a column of children, a couple with nobody under them stands one over the other (and the oldest couple of
   * a line may too). Off, every couple stands side by side.
   */
  stackCouples: boolean;
  /** Someone with several partners stands between them. Off, their partners all stand on one side where the family hangs at the side of a line. */
  amidPartners: boolean;
  /** The words on the cards a size bigger: the cards are taller for it, and as wide as ever. */
  largeText: boolean;
  /** The lines between the cards heavier and the marks between partners (married, divorced…) bigger. */
  strongLines: boolean;
  /**
   * A card whose names do not fit it is made as wide as they need (up to half as wide again); every other card
   * keeps the one width, and all keep the one height. Off, every card is the same size and long names are cut short.
   */
  freeWidths: boolean;
  /** Generations of parents above the couple. */
  ancestors: Reach;
  /** Generations of children below the couple. */
  descendants: Reach;
  /** Side branches (see ViewSettings.branches). */
  branches: Reach;
  /**
   * With `branches` at 'all': whether the families of those who married in are shown too. When false, only
   * people the chart has a relationship name for are shown (mother, cousin, sister-in-law, niece's fiancé),
   * with their partners; a sister-in-law's parents or a fiancé's grandparents are left out.
   */
  inLawFamilies: boolean;
  /** With `branches` 1: brothers and sisters only. */
  siblingsOnly: boolean;
  /** Overrides the tree's title on the page. */
  title?: string;
  /** Overrides the line under the title. */
  subtitle?: string;
  /** A line of one's own under that one, across from the years (none when not set). */
  titleNote?: string;
  /** The title across the top of the page, with the counts and the date beside it. */
  showTitle: boolean;
  /** The families' names with their shields. */
  showLegend: boolean;
  /** A heading with an ornament over the families' names. */
  legendHeading: boolean;
  /** Where the heading stands over the names: at their left, in the middle (when not set) or at their right. */
  legendHeadAlign?: HeadAlign;
  /** How wide the heading and its rule are, in centimetres (the whole width of the names' box when not set); never wider than that box. */
  legendHeadWidth?: number;
  /**
   * The families' names (and the title) keep a place of their own that no card may stand on: the tree is fitted
   * round them. Off, the tree is fitted to the whole page and they go into room left over, over the margin or a
   * gap, as the cards allow.
   */
  legendBlocks: boolean;
  /** A second page after the print that lists these settings (and where the title and the families' names stand), so the same print can be made again. */
  settingsPage: boolean;
  /** Which of the arrangements offered when several fit about as well is taken (0, the biggest cards, when not set). */
  layoutChoice?: number;
  /** The frame round the page with its corner flourishes. */
  showFrame: boolean;
  /** Botanical ornaments in the open areas of the printed page. */
  showDecorations: boolean;
  /**
   * The ornaments placed by hand (moved, mirrored, removed or added from the page's menu), in place of the ones the
   * page finds room for by itself. An empty list: none at all. Placed by the page when not set.
   */
  decorations?: readonly DecorationPlace[];
  /** How strongly the ornaments are drawn: their lines heavier and darker. Light when not set. */
  decorationInk?: DecorationInk;
  /** How many ornaments the page places automatically. */
  decorationDensity?: DecorationDensity;
  /**
   * The page places its ornaments from the first set, as it did before the chronicle set (December 2026): set on
   * prints saved before then, so that they open as they were. Not set, it places the chronicle set's.
   */
  classicDecorations?: boolean;
  /** People hidden from prints are printed all the same. */
  showHidden: boolean;
  /**
   * Transgender people are printed simply as their gender now (Person.gender): no transgender colour or mark, and
   * without their original name. The chart still shows both.
   */
  transAsGender: boolean;
  /**
   * Where the families' names (the legend) go when placed by hand: a box on the page, as shares of its width
   * and height, which the names are fitted into. Under the tree when not set.
   */
  legendBox?: LegendBox;
  /**
   * The families' names held at a place on the page inside its margin: a corner, the middle of a side, the
   * middle. They stay there whatever size they are. With `legendBox` set too, that box (its size; where it
   * was does not matter) is held there; without, the names stand as a block just big enough for them.
   */
  legendAnchor?: Anchor;
  /** Where the names stand in a box bigger than they need (`legendBox`): in a corner of it, along a side, in the middle (when not set). */
  legendAlign?: Anchor;
  /**
   * On a page with a frame, names in a corner keep a little in from the margin, clear of the frame's flourish
   * there. Off (the usual), they stand on the margin itself, as the title does at its anchor.
   */
  legendFrameClear: boolean;
  /**
   * How far the names held at the top of the page (or at its foot) keep from the title when the two would meet
   * there, in centimetres on paper: the names then stand under the title (or over it). LEGEND_GAP_CM when not set.
   */
  legendGap?: number;
  /** Where the title is, when it has been moved by hand: the middle of it across and its top, as shares of the page. */
  titleAt?: { x: number; y: number };
  /** The title held at a place on the page inside its margin (and `titleAt` not used): it stays there whatever size it is. Top middle when neither is set. */
  titleAnchor?: Anchor;
  /**
   * Cards moved by hand, by person id: how far from where the layout put them, in the layout's units (a card
   * is 188 wide). The lines to a moved card follow it.
   */
  moves?: Readonly<Record<string, CardMove>>;
  /**
   * Lines led by hand, by line (`family|child`): their points in the layout's units, start to end. The two ends
   * stay with the marker and the card wherever they go; the bends in between stay where they were put.
   */
  lineBends?: Readonly<Record<string, readonly { x: number; y: number }[]>>;
  /**
   * Where lines come into their child's card when moved there by hand, by line (`family|child`): the side of
   * the card and how far along it (see LineEnd). In the middle of the card's top when not set.
   */
  lineEnds?: Readonly<Record<string, LineEnd>>;
  /**
   * Gaps between two cards made wider by hand, by the two people (`left|right`, or `upper|lower`; see gapKey):
   * how much wider, in the layout's units. The arrangement stays; the cards beyond the gap (and what hangs under
   * them) stand further off, and the tree is fitted to the page again. A gap whose two cards no longer stand
   * next to each other is left as the layout has it.
   */
  gaps?: Readonly<Record<string, number>>;
  /**
   * People brought onto the print by hand, by id, from a card's menu (its parents, brothers and sisters, whole
   * family), whatever the reach above leaves out: the parents of a former partner, say.
   */
  added?: readonly string[];
  /**
   * People left out of the print by a click on their card or a line, by id. Only kept with the settings saved for a
   * couple or set of target families (TreeDocument.savedPrints): the print at hand holds them in the studio's state until it is saved.
   */
  omitted?: readonly string[];
  /**
   * With nobody in the middle (centerId null): the families to print, by key (everyone born with that surname, see
   * familyKeyMap, and their partners). The whole tree when not set. People in `added` come on top.
   */
  families?: readonly string[];
  /** People whose partners stand on the other side of them, by id (see LayoutOptions.flipped); asked from a card's menu. */
  flipped?: readonly string[];
  /**
   * Brothers and sisters arranged by hand, by their parents' family id, from a card's menu: one over the other in a
   * column ('column') or side by side in a row ('row'), whatever suits the page better (see Shape.plans). As the
   * page arranges them when not set.
   */
  siblingPlans?: Readonly<Record<string, SiblingPlan>>;
  /** How each couple stands, as a word at their marker: "married", "divorced". */
  unionText: boolean;
  /**
   * The PDF in pieces on sheets of this paper (an id from PAPERS), to be glued together into one, as two A3
   * make an A2 (see tileGrid). One sheet when not set.
   */
  tiles?: string;
  /** With `tiles`: the printer prints to the edge of the paper, so the sheets join edge to edge at full size. */
  tilesBorderless?: boolean;
  /**
   * The title's line height on paper, in centimetres (its letters are a fifth smaller, see LINE_HEIGHT); the
   * rest of the page's lettering in proportion. Sized to the page and the cards when not set.
   */
  titleSize?: number;
  /** The families' names' line height on paper, in centimetres. Sized to the page and the cards when not set. */
  legendSize?: number;
  ext?: Extensions;
}

/** A place on the page, or in a box: a corner, the middle of a side, or the middle. */
export type Anchor = 'top-left' | 'top' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';

/** The anchors row by row, as they lie on a page. */
export const ANCHOR_VALUES: readonly Anchor[] = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];

/** An anchor as shares across and down: 0 at the left or the top, 0.5 in the middle, 1 at the right or the foot. */
export function anchorShares(anchor: Anchor): { x: number; y: number } {
  return {
    x: anchor.endsWith('left') ? 0 : anchor.endsWith('right') ? 1 : 0.5,
    y: anchor.startsWith('top') ? 0 : anchor.startsWith('bottom') ? 1 : 0.5,
  };
}

/** The drawings of the first set of ornaments: no longer offered, still drawn on prints saved with them. */
export type LegacyDecorationKind =
  | 'bough'
  | 'trail'
  | 'sprig'
  | 'fern'
  | 'meadow'
  | 'vine'
  | 'bud'
  | 'garland'
  | 'willow'
  | 'laurel'
  | 'tendril'
  | 'spray'
  | 'ivy'
  | 'rose'
  | 'blossom'
  | 'frond';

/** The drawings of the chronicle set (see core/poster/chronicle-motifs.ts), the ones offered. */
export type ChronicleDecorationKind = 'branch' | 'climber' | 'briar' | 'wildflowers' | 'bracken' | 'shoot' | 'festoon' | 'weeping' | 'wreath' | 'posy';

/** The drawings a page can be decorated with (see core/poster/decoration-motifs.ts). */
export type DecorationKind = LegacyDecorationKind | ChronicleDecorationKind;

export const DECORATION_DENSITIES = ['sparse', 'normal', 'dense'] as const;
export type DecorationDensity = (typeof DECORATION_DENSITIES)[number];

/** How strongly the ornaments are drawn (see PrintSettings.decorationInk). */
export type DecorationInk = 'light' | 'medium' | 'strong';

export const DECORATION_INKS: readonly DecorationInk[] = ['light', 'medium', 'strong'];

/** The chronicle set's drawings, in the order they are offered. */
export const CHRONICLE_DECORATION_KINDS: readonly ChronicleDecorationKind[] = [
  'branch',
  'climber',
  'briar',
  'wildflowers',
  'bracken',
  'shoot',
  'festoon',
  'weeping',
  'wreath',
  'posy',
];

export const LEGACY_DECORATION_KINDS: readonly LegacyDecorationKind[] = [
  'bough',
  'trail',
  'sprig',
  'fern',
  'meadow',
  'vine',
  'bud',
  'garland',
  'willow',
  'laurel',
  'tendril',
  'spray',
  'ivy',
  'rose',
  'blossom',
  'frond',
];

/** Every drawing a saved print may name. */
export const DECORATION_KINDS: readonly DecorationKind[] = [...CHRONICLE_DECORATION_KINDS, ...LEGACY_DECORATION_KINDS];

/**
 * An ornament on the printed page: its top left corner as shares of the page's width and height, and its height
 * as a share of the page's shorter side (its width follows from the drawing).
 */
export interface DecorationPlace {
  kind: DecorationKind;
  x: number;
  y: number;
  size: number;
  /** Drawn the other way round, left for right: a bough then grows from the right-hand border. */
  flip?: boolean;
  /** Which of its kind's drawings it is drawn with (see VARIANTS): the first when not set. */
  variant?: number;
  /** Drawn so many times as wide as its drawing has it, as tall as ever (only drawings that can be: a meadow, a garland, a vine). */
  stretch?: number;
  /**
   * It grows out of the border (the frame, or the margin without one): the side it grows from stands on the
   * border wherever the border is, whatever the paper; `x` or `y` across that side is then not used.
   */
  rooted?: boolean;
}

/** A box on the printed page, its corner and size as shares (0 to 1) of the page's width and height. */
export interface LegendBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A family as it was when its part of the tree was taken out (see PartInfo): the fingerprints of its fields, and who was in it. */
export interface PartFamilyBase {
  fields: string;
  partners: string[];
  children: string[];
}

/**
 * What a file holding a part of a tree records of how the part was taken out (see core/part), so that merging
 * it back can tell what was changed in the file from what was changed in the tree since.
 */
export interface PartInfo {
  /** The title of the tree it was taken from. */
  source: string;
  /** When it was taken out (ISO timestamp). */
  exported: string;
  /** The person it was taken around. */
  rootId?: string;
  /** By person id: the fingerprints of the person's fields as they were (see personFingerprints). */
  people: Record<string, string>;
  families: Record<string, PartFamilyBase>;
}

export interface TreeDocument {
  meta: TreeMeta;
  view: ViewSettings;
  people: Person[];
  families: Family[];
  /** Print and export settings; defaults apply until someone prints. */
  print?: PrintSettings;
  /**
   * Print presets kept for a couple or a set of target families. Choosing the same couple or families in the
   * print studio brings the preset back.
   */
  savedPrints?: PrintSettings[];
  /** Set in a file that holds a part of a tree, taken out to be filled in and merged back (format 1.9). */
  part?: PartInfo;
  /** Unknown root attributes and top-level sections. */
  ext?: Extensions;
  /** Unknown attributes and elements inside <people> and <families>. */
  sectionExt?: { people?: Extensions; families?: Extensions };
}

export const DEFAULT_CARDS: CardSettings = {
  showEmblems: true,
  showBirthNames: true,
  unknownBirthNames: true,
  dates: 'years',
  emblemAlign: 'center',
  sexColors: true,
  showRibbons: true,
};

/** View settings for attributes missing from a file. */
export const DEFAULT_VIEW: ViewSettings = {
  ...DEFAULT_CARDS,
  language: 'en',
  branches: 'all',
  inLawFamilies: true,
  siblingsOnly: false,
  uniteSpellings: true,
  uniteForeign: true,
  familyBackgrounds: false,
  showRelationships: true,
};

/** View settings for a tree started in this version. */
export const NEW_TREE_VIEW: ViewSettings = { ...DEFAULT_VIEW };

export const DEFAULT_PRINT: PrintSettings = {
  ...DEFAULT_CARDS,
  paper: 'A3',
  orientation: 'auto',
  tight: false,
  fill: false,
  stackCouples: false,
  amidPartners: true,
  largeText: false,
  strongLines: false,
  freeWidths: false,
  unionText: false,
  ancestors: 'all',
  descendants: 'all',
  branches: 'all',
  inLawFamilies: true,
  siblingsOnly: false,
  showTitle: true,
  showLegend: true,
  legendHeading: true,
  legendBlocks: false,
  legendFrameClear: false,
  settingsPage: true,
  showFrame: true,
  showDecorations: false,
  showHidden: false,
  transAsGender: false,
};

/** Print settings before anything was chosen: the cards and the relatives shown are those of the chart. */
export function printDefaults(view: ViewSettings): PrintSettings {
  return {
    ...DEFAULT_PRINT,
    branches: view.branches,
    inLawFamilies: view.inLawFamilies,
    siblingsOnly: view.siblingsOnly,
    showEmblems: view.showEmblems,
    showBirthNames: view.showBirthNames,
    unknownBirthNames: view.unknownBirthNames,
    dates: view.dates,
    emblemAlign: view.emblemAlign,
    sexColors: view.sexColors,
    showRibbons: view.showRibbons,
  };
}

/** The print settings in effect for a document. */
export function effectivePrint(doc: Pick<TreeDocument, 'print' | 'view'>): PrintSettings {
  return doc.print ?? printDefaults(doc.view);
}

export function emptyDocument(title = 'My family tree', now = new Date()): TreeDocument {
  const stamp = now.toISOString();
  return {
    meta: { title, created: stamp, modified: stamp },
    view: { ...NEW_TREE_VIEW },
    people: [],
    families: [],
  };
}

export const SEX_VALUES: readonly Sex[] = ['female', 'male', 'transgender', 'other', 'unknown'];
export const GENDER_VALUES: readonly Gender[] = ['female', 'male'];
export const QUALIFIER_VALUES: readonly DateQualifier[] = ['about', 'before', 'after', 'estimated', 'calculated'];
export const FAMILY_KIND_VALUES: readonly FamilyKind[] = ['marriage', 'partnership', 'unknown'];
export const CHILD_RELATION_VALUES: readonly ChildRelation[] = ['biological', 'adopted', 'foster', 'step', 'unknown'];
export const END_REASON_VALUES: readonly FamilyEndReason[] = ['divorce', 'separation', 'annulment', 'death', 'other'];
export const DATE_STYLE_VALUES: readonly DateStyle[] = ['none', 'years', 'full'];
export const ORIENTATION_VALUES: readonly Orientation[] = ['auto', 'portrait', 'landscape'];
