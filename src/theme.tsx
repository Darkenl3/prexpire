import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { useSettings } from './settings';

// The app's design language: a near-black teal dark theme and an airy
// mint-white light theme, both anchored on the brand's bright LIME green (the
// wordmark's solid leaf green). The primary-action FILL (the Add item button,
// the scan button, the selected/active chips and tabs) is the lime in each
// theme; the green that READS (the "All good" status, links, checkmarks) is
// the calmer natural green — fills glow lime, text reads deep, and the ink on
// top of the fills is the deep selected ink (scanInk). Everything visual reads
// from the active palette through useTheme()/makeStyles, so the whole app (and
// the status bar) follows the Dark/Light/System setting.
//
// The two themes are versions of the same app: dark keeps the page and its
// cards very dark (#030709 / #091314) with the green reserved for primary
// actions, selected controls and important highlights; light is bright,
// clean and airy (white cards on #F8FCFB) with dark teal text, pale mint
// details and the deepened green accents. Status colours (expired red,
// expiring-soon amber, valid green) stay clearly distinguishable from the
// accent green in both themes.

export type Palette = {
  bg: string;
  surface: string;
  surfaceBorder: string;
  text: string;
  textMuted: string;
  // Paragraphs people read (intros, descriptions, empty states): brighter
  // than captions, so running text is never faint grey.
  textBody: string;
  // Settings subtexts and item-card meta rows: a teal-gray that sits in the
  // app's world rather than neutral slate — slightly lighter than the
  // muted secondary on dark, slightly deeper on light (contrast where the
  // finest type needs it).
  textSub: string;
  // The bright lime FILL (the Add item button, the scan button, the active
  // chips and tabs) — the primary-action green, the brand's leaf lime.
  mint: string;
  // Text- and icon-grade green for anything that must READ as text or an icon
  // ("All good", links, checkmarks): the calmer natural green, kept separate
  // from the lime fill so type never shouts.
  green: string;
  // The solid selected/active fill of the segmented control / tabs — the same
  // lime, with the deep selected ink (scanInk) on top in both themes.
  selBg: string;
  // The pressed register of the solid green buttons (a hair deeper).
  mintPressed: string;
  scan: string;
  scanInk: string;
  amber: string;
  amberText: string;
  red: string;
  navBg: string;
  navBorder: string;
  iconTile: string;
  // Secondary surfaces and tints that need their own light values.
  cardAlt: string; // chips and small buttons
  separator: string; // hairlines inside cards
  chipOnBg: string;
  chipOnBorder: string;
  btnMintBg: string;
  btnMintBorder: string;
  btnDangerBg: string;
  btnDangerBorder: string;
  // Category tile colours: rich gradients on dark, soft pastels on light.
  tints: Record<Tint, { top: string; bottom: string; border: string }>;
  // The "Add category" tile: a soft fill crossed by fine diagonal lines,
  // like the reference's empty slot.
  addTile: { bg: string; line: string };
  alertBg: string;
  alertBorder: string;
  alertIconBg: string;
  // The attention card's GREEN counterpart ("All caught up"): the same card
  // language in the green family, for when nothing needs attention.
  okBg: string;
  okBorder: string;
  okIconBg: string;
  dangerBg: string;
  dangerBorder: string;
  dialogBg: string;
  toastBg: string;
  toastBorder: string;
  // Text on the toast capsule: the toast is a deep green pill in BOTH
  // themes, so its ink is always the light mint-white (never the page ink,
  // which would vanish on the dark capsule in light mode).
  toastInk: string;
  statusOkBorder: string;
  statusOkBg: string;
  statusWarnBorder: string;
  statusWarnBg: string;
  // The header's round chrome buttons: a quiet circular surface — the dark
  // page's raised surface, the light page's pale mint — with a hairline rim.
  glassBg: string;
  glassBorder: string;
  // The header strip's RETIRED liquid-glass tint: the strip now wears the
  // page's exact `bg` colour (opaque) so the top navigation always matches
  // the screen in both themes (see AutohideHeader). The tint stays documented
  // here as part of the glass material family the scanner chrome still uses.
  glassHeaderBg: string;
  pills: Record<Tone, { bg: string; text: string }>;
  switchColors: { track: string; trackOn: string; thumb: string; thumbOn: string };
};

export const DARK: Palette = {
  // The dark page: near-black teal base, very dark cards a hair above it, and
  // the bright lime (#A6DF6B) on the primary actions and selected controls
  // while the natural green (#70B85B) stays the reading grade.
  bg: '#030709',
  surface: '#091314',
  surfaceBorder: '#1B3032',
  text: '#F3F6F5',
  textMuted: '#91A6A8',
  textBody: '#B9C8C9',
  textSub: '#9FB3B5',
  mint: '#A6DF6B',
  green: '#70B85B',
  selBg: '#A6DF6B',
  mintPressed: '#91CC59',
  scan: '#A6DF6B',
  scanInk: '#07110B',
  amber: '#FFB454',
  amberText: '#FFB454',
  red: '#FF6B6B',
  navBg: 'rgba(9,19,20,0.78)',
  navBorder: 'rgba(255,255,255,0.09)',
  iconTile: '#0D1B1D',
  cardAlt: '#0D1B1D',
  separator: '#1B3032',
  chipOnBg: '#96EB74',
  chipOnBorder: '#96EB74',
  btnMintBg: 'rgba(166,223,107,0.14)',
  btnMintBorder: 'rgba(166,223,107,0.45)',
  btnDangerBg: 'rgba(255,107,107,0.10)',
  btnDangerBorder: 'rgba(255,107,107,0.45)',
  // The "items need attention" card is RED in both themes - urgency reads
  // the same in light and dark, like a warning triangle on any dashboard.
  alertBg: '#251211',
  alertBorder: '#5A2A2C',
  alertIconBg: '#3E1D1B',
  okBg: '#0B2318',
  okBorder: '#204A30',
  okIconBg: '#123624',
  dangerBg: '#1C1110',
  dangerBorder: '#48251F',
  dialogBg: '#15282A',
  toastBg: '#0B2C1E',
  toastBorder: 'rgba(166,223,107,0.45)',
  toastInk: '#EAF6E3',
  statusOkBorder: 'rgba(112,184,91,0.5)',
  statusOkBg: 'rgba(112,184,91,0.14)',
  statusWarnBorder: '#7A5A26',
  statusWarnBg: '#3A2C14',
  // The round chrome buttons on the dark page: the raised surface as a
  // quiet circular plateau with its hairline edge — a subtle disc that
  // never competes with the wordmark between the two.
  glassBg: '#15282A',
  glassBorder: '#1B3032',
  // The dark page's glass header strip: the secondary background (#050C0E)
  // at 60% over a blur, so content flowing under the bar frosts through and
  // the round buttons on top have something real behind them instead of a
  // flat opaque bar.
  glassHeaderBg: 'rgba(5,12,14,0.60)',
  tints: {
    food: { top: '#1B5E34', bottom: '#0A1F15', border: '#2A6E42' },
    medicine: { top: '#0E4A5C', bottom: '#06181E', border: '#1B5F73' },
    household: { top: '#3E2E63', bottom: '#151A2A', border: '#4E3B78' },
    skincare: { top: '#5C2A4A', bottom: '#1A141B', border: '#6E3558' },
    pantry: { top: '#5A4322', bottom: '#1D1A10', border: '#6C532C' },
    // The extended palette: rich gradients in the same depth language.
    forest: { top: '#155C33', bottom: '#08190F', border: '#227040' },
    ocean: { top: '#0F4460', bottom: '#07202E', border: '#1D5A7A' },
    teal: { top: '#115257', bottom: '#07191D', border: '#1E6A70' },
    lavender: { top: '#453574', bottom: '#171526', border: '#554492' },
    rose: { top: '#62263F', bottom: '#1D1318', border: '#743250' },
    coral: { top: '#643323', bottom: '#1E1511', border: '#78402C' },
    sand: { top: '#52412A', bottom: '#191610', border: '#665238' },
    slate: { top: '#2C3830', bottom: '#121814', border: '#3B4A40' },
    sky: { top: '#164E78', bottom: '#081A28', border: '#22618F' },
    mint: { top: '#16594C', bottom: '#081B17', border: '#226D5E' },
    lime: { top: '#43561A', bottom: '#151B0A', border: '#556B24' },
    sunflower: { top: '#5E4C12', bottom: '#1E1907', border: '#74601C' },
    cherry: { top: '#6A1F28', bottom: '#1F0D10', border: '#802A34' },
    plum: { top: '#4F2357', bottom: '#1A0E1C', border: '#632E6C' },
    indigo: { top: '#2A3378', bottom: '#0E1128', border: '#36418F' },
    graphite: { top: '#30363D', bottom: '#111417', border: '#3F464E' },
    add: { top: '#223028', bottom: '#101813', border: '#2E4034' },
  },
  addTile: { bg: 'rgba(255,255,255,0.03)', line: 'rgba(255,255,255,0.09)' },
  // Pills carry no border: a soft filled capsule, lighter than the text it
  // sits next to ("1 day", "3 days"…). The green pill is the days-left
  // badge: a deep green capsule with bright lime-green text.
  pills: {
    amber: { bg: '#3A2C14', text: '#FFB454' },
    // The green days-left badge: a deep green capsule carrying the bright
    // lime (the fill grade) as its text, so the badge glows like the buttons.
    green: { bg: '#0B3A28', text: '#B6F48A' },
    // Expired items: the red family of the attention card, as a day pill.
    red: { bg: '#331613', text: '#FF8A8A' },
  },
  switchColors: { track: '#1B3032', trackOn: '#91CC59', thumb: '#9FB3B5', thumbOn: '#FFFFFF' },
};

export const LIGHT: Palette = {
  // The light reference's airy palette: a mint-white page where white cards
  // float on soft shadows and fine hairlines, dark teal ink, the lime accent
  // for FILLS (the Add item button, the scan button, active chips and tabs —
  // carried with the deep lime ink #103A20 so it never washes out on the airy
  // page) and the deepened natural green for green that READS.
  bg: '#F8FCFB',
  surface: '#FFFFFF',
  surfaceBorder: '#E1EFEC',
  text: '#123B36',
  // 4.8:1 on the page (was 3.6:1, under the 4.5:1 body-text minimum).
  textMuted: '#4D6B6B',
  textBody: '#33504D',
  textSub: '#547373',
  mint: '#A5E86B',
  // 5:1 on the light page (was 4:1): links like View all and green labels.
  green: '#3D7A20',
  // The selected side of the segmented control / tabs: the pale lime with
  // the deep lime ink (scanInk).
  selBg: '#B5EF8A',
  mintPressed: '#91D65C',
  scan: '#A5E86B',
  // The deep lime ink on the bright lime fills: dark enough to read clearly
  // on the airy page while the fill stays the brand's bright lime.
  scanInk: '#103A20',
  // Expiring-soon accents: strong enough to read clearly on pastel fills
  // (never washed-out).
  amber: '#FFB454',
  amberText: '#8F6217',
  // Light mode red: dark enough to read as text and icons on white (4.5:1).
  red: '#C8403A',
  navBg: 'rgba(255,255,255,0.94)',
  navBorder: '#E0EEEA',
  // Every product row's icon square: the reference's pale mint image tile.
  iconTile: '#E5F5EE',
  cardAlt: '#EAF6F2',
  separator: '#E1EFEC',
  chipOnBg: '#A5E86B',
  chipOnBorder: '#A5E86B',
  btnMintBg: 'rgba(165,232,107,0.18)',
  btnMintBorder: 'rgba(121,185,106,0.5)',
  btnDangerBg: 'rgba(255,107,107,0.08)',
  btnDangerBorder: 'rgba(214,69,69,0.45)',
  alertBg: '#FDECEC',
  alertBorder: '#F2CDCB',
  alertIconBg: '#F8DAD6',
  // Light mode: the calm green card, a soft tint with a quiet edge (the
  // strong outline read louder than the dark theme's version).
  okBg: '#EFF8EA',
  okBorder: '#D3E9C6',
  okIconBg: '#D8F2C4',
  dangerBg: '#FDF0EF',
  dangerBorder: '#F5CBCA',
  dialogBg: '#FFFFFF',
  // The toast is the deep green capsule in both themes — light mint ink.
  toastBg: '#0F3A28',
  toastBorder: 'rgba(121,185,106,0.5)',
  toastInk: '#EAF6E3',
  statusOkBorder: 'rgba(121,185,106,0.5)',
  statusOkBg: 'rgba(121,185,106,0.15)',
  statusWarnBorder: '#E8CD8E',
  statusWarnBg: '#FBF2DC',
  // The round chrome buttons on the light page: the pale mint surface as a
  // quiet ghost circle with its delicate hairline — dark enough to read
  // clearly against the airy page while staying soft, never a flat gray disc.
  glassBg: '#EAF6F2',
  glassBorder: '#E1EFEC',
  // The light page's glass header strip: the airy mint-white bg at 78% over
  // a blur — light glass stays brighter and more opaque than dark glass (the
  // 0.78 keeps dark text readable while content still frosts through).
  glassHeaderBg: 'rgba(248,252,251,0.78)',
  // Soft pastel tiles: mint, sky, lilac, blush and cream plus the extended
  // palette - the category cards read as gentle colour cards with no borders,
  // like the reference.
  tints: {
    food: { top: '#CEECD4', bottom: '#BCE5C3', border: '#95C89E' },
    medicine: { top: '#CDE1F1', bottom: '#B7D5EB', border: '#90B5D0' },
    household: { top: '#DFD7F2', bottom: '#D1C5EC', border: '#B0A2D2' },
    skincare: { top: '#F3D5E1', bottom: '#EDC3D5', border: '#D39FB4' },
    pantry: { top: '#F4E4C1', bottom: '#EDD9A9', border: '#D3B97C' },
    // The extended palette: the same soft-pastel treatment, one family each.
    forest: { top: '#D5EDDC', bottom: '#C5E5CE', border: '#A1C9AD' },
    ocean: { top: '#D2E3F1', bottom: '#C1D8EB', border: '#9BB9D0' },
    teal: { top: '#D3EDED', bottom: '#C1E6E6', border: '#9CCBCB' },
    lavender: { top: '#DFDDF5', bottom: '#D1D0EF', border: '#B1AFD5' },
    rose: { top: '#F2D7E3', bottom: '#ECC9D9', border: '#D2A6BA' },
    coral: { top: '#F8E2D5', bottom: '#F4D6C4', border: '#DCB79F' },
    sand: { top: '#F1E8D6', bottom: '#EADFC6', border: '#CFC1A2' },
    slate: { top: '#E1E9E1', bottom: '#D5E1D6', border: '#B4C3B6' },
    sky: { top: '#D3E9F9', bottom: '#C1E1F5', border: '#9BC3DE' },
    mint: { top: '#D1F1E7', bottom: '#BEEADD', border: '#98CFBE' },
    lime: { top: '#E4F1C7', bottom: '#D9ECB1', border: '#B9D187' },
    sunflower: { top: '#F9EEBD', bottom: '#F5E6A3', border: '#DECA76' },
    cherry: { top: '#F6D5D8', bottom: '#F2C4C9', border: '#D99FA5' },
    plum: { top: '#EBD6EE', bottom: '#E3C5E7', border: '#C6A1CB' },
    indigo: { top: '#D8DDF7', bottom: '#C9CFF2', border: '#A5ADDA' },
    graphite: { top: '#E3E6E9', bottom: '#D8DCE1', border: '#B8BEC3' },
    add: { top: '#F4F9F4', bottom: '#EDF4ED', border: '#D5E4D6' },
  },
  // The Add-category tile: a borderless soft card with fine diagonal lines.
  addTile: { bg: '#E6F0EA', line: 'rgba(80,120,110,0.22)' },
  pills: {
    // Day pills with real presence: a clearly-tinted fill and a deep-toned
    // ink, so "1 day" / "3 days" read at a glance. The green pill is the
    // days-left badge: a pale capsule of the one green with its deep ink.
    amber: { bg: '#F9E2AE', text: '#6B4507' },
    green: { bg: '#C9F3A7', text: '#174B28' },
    red: { bg: '#FBE5E3', text: '#C03A34' },
  },
  switchColors: { track: '#DFEAE6', trackOn: '#A5E86B', thumb: '#FFFFFF', thumbOn: '#FFFFFF' },
};

export type Tint =
  | 'food'
  | 'medicine'
  | 'household'
  | 'skincare'
  | 'pantry'
  | 'forest'
  | 'ocean'
  | 'teal'
  | 'lavender'
  | 'rose'
  | 'coral'
  | 'sand'
  | 'slate'
  | 'sky'
  | 'mint'
  | 'lime'
  | 'sunflower'
  | 'cherry'
  | 'plum'
  | 'indigo'
  | 'graphite'
  | 'add';

export type Tone = 'amber' | 'green' | 'red';

// The app's one corner scale: small 12 (icon tiles, thumbnails, small
// controls), medium 16 (buttons, fields, rows, cards, tiles), large 20
// (grouped cards, dialogs, menus). Circles and pills are fully round.
export const radii = { sm: 12, md: 16, lg: 20 } as const;
export const radius = { card: radii.md, row: radii.md, alert: radii.md, tile: radii.md, pill: 999 };

// The reference's airy depth: soft, diffuse teal-gray shadows that let white
// cards float gently above the mint-white page. Applied on the LIGHT theme
// only - the dark theme separates surfaces with hairlines instead.
// The shadow lives on an OUTER wrapper that never sets overflow: 'hidden'
// (iOS clips a view's own shadow as soon as it masks its bounds), with the
// white background and rounded clipping on an inner container.
export const CARD_SHADOW: ViewStyle = {
  shadowColor: '#708985',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  elevation: 2,
};

// Slightly more presence for the profile card and dialogs.
export const CARD_SHADOW_LIFTED: ViewStyle = {
  shadowColor: '#708985',
  shadowOffset: { width: 0, height: 5 },
  shadowOpacity: 0.09,
  shadowRadius: 16,
  elevation: 4,
};

// The dark theme's depth cue: on the near-black page a hairline alone leaves
// the cards reading flat, so they float on a soft black shadow instead -
// the dark register of the light theme's airy shadows.
export const CARD_SHADOW_DARK: ViewStyle = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 5 },
  shadowOpacity: 0.45,
  shadowRadius: 12,
  elevation: 8,
};

export const space = { gutter: 14, gridGap: 9 };

export const type = {
  title: { fontSize: 19, fontWeight: '600', letterSpacing: -0.3 },
  link: { fontSize: 14.5, fontWeight: '600' },
  alertTitle: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 13.5, fontWeight: '400' },
  tileName: { fontSize: 15, fontWeight: '600' },
  rowTitle: { fontSize: 15.5, fontWeight: '600' },
  rowSub: { fontSize: 13, fontWeight: '400' },
  pill: { fontSize: 14, fontWeight: '600' },
  tab: { fontSize: 11.5, fontWeight: '500' },
} as const;

// Icon accents used by Settings rows; mid-tone so they read on both themes.
// The green stays the light page's reading grade of the natural green.
export const accents = {
  amber: '#DE9A2B',
  purple: '#8B5CF6',
  mint: '#4E9B2E',
  blue: '#3B82F6',
  teal: '#3FA89E',
  pink: '#E255A0',
  red: '#F0524A',
} as const;

export type Accent = keyof typeof accents;

const ThemeCtx = createContext<Palette>(DARK);

// One subtree in a fixed palette whatever the Theme setting (the Pro
// paywall, dark green in both themes like the get-started screen).
export function ForcedTheme({ palette, children }: { palette: Palette; children: ReactNode }) {
  return <ThemeCtx.Provider value={palette}>{children}</ThemeCtx.Provider>;
}

export function useTheme(): Palette {
  return useContext(ThemeCtx);
}

// Builds a styles object per palette (cached: one build per active theme). The
// constraint mirrors StyleSheet.create's NamedStyles, so every property of the
// literal gets contextual typing - RN's literal types (flex alignment, font
// weights, …) survive without casts.
// Usage: const useStyles = makeStyles((c) => ({ root: { backgroundColor: c.bg } }));
export function makeStyles<S extends { [P in string]: ViewStyle | TextStyle | ImageStyle }>(build: (c: Palette) => S): () => S {
  const cache = new WeakMap<Palette, S>();
  return function useStyles(): S {
    const c = useContext(ThemeCtx);
    let s = cache.get(c);
    if (!s) {
      s = build(c);
      cache.set(c, s);
    }
    return s;
  };
}

// Follows the Theme setting (Dark/Light/System, from Settings) and drives the
// whole palette. Sits inside SettingsProvider.
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const scheme = useColorScheme();
  const palette = useMemo(() => {
    const mode = settings.theme === 'system' ? scheme ?? 'dark' : settings.theme;
    return mode === 'light' ? LIGHT : DARK;
  }, [settings.theme, scheme]);
  return <ThemeCtx.Provider value={palette}>{children}</ThemeCtx.Provider>;
}

// The camera screens keep the dark look in both themes (like every camera UI),
// so they read the dark palette directly — EXCEPT their green accents, which
// come from the ACTIVE theme's lime (t.mint with t.scanInk on top), so the
// scanner's frame, corners, sweep line, hints and buttons always agree with
// the app's active buttons: the bright lime against the near-black camera
// chrome in both themes (the dark theme's #A6DF6B, the light theme's #A5E86B).
export const SCANNER_COLORS = DARK;

// '#RRGGBB' → 'rgba(r,g,b,a)': derives the scanner's soft lime tints (focus
// rings, success fills, hairline rims) from the active theme's accent, which is
// only known at render time.
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
