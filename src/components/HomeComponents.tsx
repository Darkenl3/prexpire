import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme, LIGHT, CARD_SHADOW, type Tint, type Tone } from '../theme';
import { useSettings } from '../settings';
import { PressScale } from './Press';
import { chromeId, nativeChrome, registerChrome, updateChrome, type ChromeButton } from '../platform/nativeChrome';

import { tr, dirIcon } from '../i18n';
// The brand wordmark: the user's own logo artwork, cut pixel-exact from
// their file (transparent PNGs): the solid filled four-leaf lime icon stays
// lime in both themes, with near-white ink for the dark page and deep
// forest-green ink for the light page.
const brandWhiteInk = require('../../assets/brand-white.png');
const brandDarkInk = require('../../assets/brand-ink.png');
// Artwork size: 1619 x 399.
const BRAND_ASPECT = 1619 / 399;

// Liquid-glass treatment for the round chrome buttons: the same visual
// language as the shell's glass tab bar AND its scanner-screen glass circles
// (46pt, hairline, frosted blur). React Native's style types don't know these
// two CSS properties, but react-native-web passes them straight through to
// the DOM - including the -webkit- spelling older iOS Safari needs.
export const GLASS_FX = {
  backdropFilter: 'blur(18px) saturate(160%)',
  WebkitBackdropFilter: 'blur(18px) saturate(160%)',
};

// The liquid-glass material for the header STRIP itself (AutohideHeader): a
// slightly deeper frosted blur than the circles, so the bar reads as one
// continuous piece of glass with the round buttons floating on it — the same
// layered-material look as the scanner's top chrome over the camera, and the
// bottom nav pill's blur. Without this the circles blur a flat opaque bar and
// the "liquid" never shows: there is nothing behind them to refract.
export const GLASS_STRIP_FX = {
  backdropFilter: 'blur(20px) saturate(160%)',
  WebkitBackdropFilter: 'blur(20px) saturate(160%)',
};

// The shared round chrome button: 46pt, matching the scanner screen's native
// GlassCircle controls one for one, behind the header's menu and bell buttons,
// Settings' back buttons and the New-category page's back button, so every
// round control in the app shares the exact same dimensions and press
// feedback. Its surface is the theme's quiet circular plateau - the dark
// page's raised surface, the light page's pale mint - with nothing but a
// hairline rim: flat and calm like the reference's ghost circles, never a
// lifted solid button.
// The round buttons' glass where the app cannot draw its native liquid glass
// (the open web, older app builds): kept as plain as the scanner's own
// fallback circle — a see-through fill, a hairline edge and the backdrop
// blur, nothing else.
// The top buttons' glass, matching the iPhone app's native ones: smoked
// dark in dark mode; a soft pale mint-white with deep green glyphs in light.
export function liquidGlass(c: ReturnType<typeof useTheme>): ViewStyle {
  const light = c === LIGHT;
  return {
    // The light page carries the same smoked dark glass as dark mode, so the
    // round buttons look alike in both themes.
    // Light mode shows the exact dark-mode button: the colour the dark glass
    // renders on the dark page (8% white over #030709), opaque here.
    backgroundColor: light ? '#171B1D' : 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    ...(GLASS_FX as ViewStyle),
  } as ViewStyle;
}

export const GLASS_BUTTON: ViewStyle = {
  width: 46,
  height: 46,
  borderRadius: 23,
  alignItems: 'center',
  justifyContent: 'center',
};

export function GlassIconButton({
  icon,
  iconSize = 24,
  label,
  onPress,
  children,
  style,
  size = 46,
  badge,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  iconSize?: number;
  label: string;
  onPress: () => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  // The glass circle's diameter: 46 (the chrome standard) by default, smaller
  // for compact placements like Settings' back button (38). Everything else —
  // the glass fill, hairline rim, blur, shadow and press feedback — is shared.
  size?: number;
  // A count shown on the button (the bell's reminders), for the app's
  // native glass version of the button.
  badge?: number;
}) {
  const c = useTheme();
  // Inside the iOS app the button is drawn natively in liquid glass (see
  // platform/nativeChrome): here it keeps its place, invisible, and reports
  // where it is.
  const { native, ref } = useNativeGlass({ icon: dirIcon(icon ?? 'chevron-back'), iconSize, badge, label, onPress });
  if (native) {
    return (
      // The app draws the button in the slot kept here: Home's menu and bell
      // at the full 46 pt, the quieter back and search circles at 40 pt.
      <View ref={ref} style={[GLASS_BUTTON, size !== 46 && { width: 40, height: 40, borderRadius: 20 }, style]}>
        <PressScale onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={[StyleSheet.absoluteFill, { opacity: 0 }]}>
          <View />
        </PressScale>
      </View>
    );
  }
  return (
    <PressScale
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      // 0.94 mirrors the native glass circles' press feedback exactly.
      scaleTo={0.94}
      style={[
        GLASS_BUTTON,
        size !== 46 && { width: size, height: size, borderRadius: size / 2 },
        liquidGlass(c),
        style,
      ]}
    >
      {children ?? <Ionicons name={dirIcon(icon ?? 'chevron-back')} size={iconSize} color={c === LIGHT ? '#F3F6F5' : c.text} />}
    </PressScale>
  );
}

// The Add-category tile's lined background, like the reference's empty slot:
// fine diagonal hairlines over a soft fill. React Native's style types don't
// know backgroundImage, but react-native-web passes it through to the DOM.
const hatchFx = (line: string): ViewStyle =>
  ({ backgroundImage: `repeating-linear-gradient(45deg, ${line} 0px, ${line} 2px, transparent 2px, transparent 9px)` } as ViewStyle);

// The brand wordmark: the user's own exact logo in every theme - deep green
// ink on the light page, near-white ink on the dark one, lime leaves in both.
export function Brandmark({ height }: { height: number }) {
  const c = useTheme();
  const source = c === LIGHT ? brandDarkInk : brandWhiteInk;
  const width = Math.round(height * BRAND_ASPECT);
  return <Image source={source} style={{ width, height }} resizeMode="contain" accessibilityLabel={tr("Prexpire")} />;
}

const noop = () => {};

export function Header({
  badge,
  gutter = 14,
  title,
  onMenu,
  onBell,
  onBack,
}: {
  badge: number;
  gutter?: number;
  title?: string;
  onMenu?: () => void;
  onBell?: () => void;
  // The Settings-style back circle: when a section's strip provides it, the
  // leading menu circle is REPLACED by the compact 38pt back button and the
  // bell stays off - the quiet back + title pair Settings' own header uses.
  onBack?: () => void;
}) {
  const c = useTheme();
  const s = useStyles();
  return (
    <View style={[s.header, { paddingHorizontal: gutter }]}>
      {/* The leading control: Home keeps the menu circle that opens Settings;
          every other section is a destination, not a hub, so its strip leads
          with the exact compact back circle Settings' header leads with. */}
      {onBack ? (
        <GlassIconButton icon="chevron-back" iconSize={20} size={38} label={tr("Go back")} onPress={onBack} />
      ) : (
        <GlassIconButton icon="menu" iconSize={24} label={tr("Menu")} onPress={onMenu ?? noop} />
      )}
      {/* The section's title lives in the header strip - the Settings
          structure: Home keeps the wordmark (its intentional title), every
          other section shows its name here in the exact typography Settings'
          own header title uses. The strip's height, glass, buttons and badge
          are untouched - only the centre swaps - and because the strip rides
          the tab transition WITH the content, the title and the body enter as
          one screen. */}
      {title ? (
        <Text style={s.headerTitle} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {title}
        </Text>
      ) : (
        <Brandmark height={33} />
      )}
      {/* The bell - and the reminder counter on it - lives ONLY on Home's
          strip: a section's header is the quiet back + title pair Settings
          uses, with no navigation onward on the right. (The bottom navigation
          still carries no counts of any kind - neither the reminder count nor
          the shopping count.) */}
      {onBell && (
        <GlassIconButton icon="notifications-outline" iconSize={22} badge={badge} label={tr("{0} notifications", [badge])} onPress={onBell}>
          <Ionicons name="notifications-outline" size={22} color={c === LIGHT ? '#F3F6F5' : c.text} />
          {badge > 0 && (
            <View style={[s.bellBadge, { borderColor: c.bg }]}>
              <Text style={s.bellBadgeText}>{badge > 99 ? '99+' : badge}</Text>
            </View>
          )}
        </GlassIconButton>
      )}
    </View>
  );
}

// Light mode's stronger grades for the Home cards: a deeper secondary text
// and a deeper status green than the page-wide tokens, so counts, labels and
// "All good" clear 4.5:1 on the pastel tiles. Dark mode keeps its tokens,
// with the upcoming rows' secondary text and chevrons a step brighter.
function homeInk(c: ReturnType<typeof useTheme>) {
  const light = c === LIGHT;
  return {
    sub: light ? '#3A524D' : '#B4C6C8',
    chevron: light ? '#2E4A44' : '#C2D2D4',
    status: light ? '#22600F' : c.green,
    amber: light ? '#734A08' : c.amberText,
  };
}

export function AttentionCard({
  title,
  subtitle,
  onPress,
  tone = 'red',
}: {
  title: string;
  subtitle: string[];
  onPress: () => void;
  // 'red' is the urgency card; 'green' is its calm counterpart for when
  // nothing needs attention ("All caught up").
  tone?: 'red' | 'green';
}) {
  const c = useTheme();
  const s = useStyles();
  const ok = tone === 'green';
  return (
    <PressScale onPress={onPress} accessibilityRole="button" style={[s.alert, ok && s.alertOk]} scaleTo={0.985}>
      {/* Red in both themes: urgency reads the same whatever the theme.
          The green twin speaks in the leaf-green family instead. */}
      <StatusMedallion tone={ok ? 'ok' : 'alert'} size={38} />
      <View style={{ flex: 1 }}>
        <Text style={[s.alertTitle, { color: c.text }]}>{title}</Text>
        <Text style={[s.alertSub, { color: c === LIGHT ? homeInk(c).sub : c.textMuted }]}>{subtitle.join('  •  ')}</Text>
      </View>
      <Ionicons name={dirIcon('chevron-forward')} size={20} color={c === LIGHT ? homeInk(c).chevron : c.textMuted} />
    </PressScale>
  );
}

// The round status badge: a quiet tinted disc with a thin glyph in the
// card's own colour (green check when all is well, red mark when something
// needs attention). Calm on purpose: it tells, it does not shout. Home's
// attention card and the Reminders "All caught up" card share it.
export function StatusMedallion({ tone, size }: { tone: 'ok' | 'alert'; size: number }) {
  const c = useTheme();
  const ok = tone === 'ok';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ok ? c.okIconBg : c.alertIconBg,
      }}
    >
      <Ionicons name={ok ? 'checkmark' : 'alert'} size={Math.round(size * 0.5)} color={ok ? c.green : c.red} />
    </View>
  );
}

// Registers a button the iOS app draws in native liquid glass (see
// platform/nativeChrome), returning whether it does and the ref of the slot
// the page keeps for it.
function useNativeGlass(button: Omit<ChromeButton, 'element'>) {
  const native = useMemo(nativeChrome, []);
  const ref = useRef<View>(null);
  const id = useMemo(chromeId, []);
  const latest: ChromeButton = { ...button, element: () => ref.current as unknown as HTMLElement | null };
  useEffect(() => {
    if (!native) return;
    return registerChrome(id, latest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, id]);
  useEffect(() => {
    if (native) updateChrome(id, latest);
  });
  return { native, ref };
}

// One small action button: a soft tinted fill (green-tinted for the first
// choice, neutral for the other), the icon and its label. Plain and clean on
// purpose: no glass, no outline, no shadow.
function ActionButton({ icon, text, onPress, primary }: { icon: keyof typeof Ionicons.glyphMap; text: string; onPress: () => void; primary?: boolean }) {
  const c = useTheme();
  const light = c === LIGHT;
  return (
    <PressScale
      onPress={onPress}
      scaleTo={0.96}
      accessibilityRole="button"
      accessibilityLabel={text}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        height: 40,
        paddingHorizontal: 16,
        borderRadius: 12,
        backgroundColor: primary ? (light ? "rgba(14,143,107,0.10)" : "rgba(166,223,107,0.12)") : light ? "rgba(16,35,30,0.05)" : "rgba(255,255,255,0.06)",
      }}
    >
      <Ionicons name={icon} size={17} color={primary ? c.green : c.textMuted} />
      <Text style={{ color: primary ? c.green : c.text, fontSize: 14, fontWeight: "700" }}>{text}</Text>
    </PressScale>
  );
}

// The two ways to add something, as a pair of small clean buttons (Scan a
// label first, in the app's green). Used by the empty states on Home and Lists.
export function AddActions({ onScan, onManual }: { onScan: () => void; onManual: () => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
      <ActionButton icon="scan-outline" text={tr("Scan a label")} onPress={onScan} primary />
      <ActionButton icon="create-outline" text={tr("Add manually")} onPress={onManual} />
    </View>
  );
}

type SectionHeaderProps = {
  title: string;
  // Optional action link beside the title (e.g. Home's category "View all").
  // Omitted when there is nothing useful to show, so no dead controls appear.
  action?: string;
  first?: boolean;
  // An explicit accessibility label for the action (defaults to its text).
  actionLabel?: string;
  onAction?: () => void;
};

export function SectionHeader({ title, action, first = false, actionLabel, onAction }: SectionHeaderProps) {
  const c = useTheme();
  const s = useStyles();
  return (
    <View style={[s.section, first && s.sectionFirst]}>
      <Text style={[s.sectionTitle, { color: c.text }]}>{title}</Text>
      {!!action && !!onAction && (
        <PressScale
          onPress={onAction}
          hitSlop={8}
          scaleTo={0.97}
          style={s.sectionAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel ?? action}
        >
          <Text style={[s.sectionLink, { color: c.green }]}>{action}</Text>
          <Ionicons name={dirIcon('chevron-forward')} size={17} color={c.green} />
        </PressScale>
      )}
    </View>
  );
}

type CategoryTileProps = {
  tint: Tint;
  art: ReactNode;
  name: string;
  sub?: string;
  status?: { label: string; tone: Tone };
  width: number;
  compact?: boolean;
  onPress: () => void;
};

// a + (b - a) * k for two #RRGGBB colours.
function mixHex(a: string, b: string, k: number) {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * k).toString(16).padStart(2, '0')).join('');
}

export function CategoryTile({ tint, art, name, sub, status, width, compact = false, onPress }: CategoryTileProps) {
  const c = useTheme();
  const s = useStyles();
  // Hover or press: the glass edge and glow lift a little (dark mode).
  const [lit, setLit] = useState(false);
  const t = c.tints[tint];
  // The Add-category tile is a ghost card: a borderless soft fill crossed by
  // fine diagonal lines, so it reads as an empty slot waiting for a new folder.
  const ghost = tint === 'add';
  const ink = homeInk(c);
  const light = c === LIGHT;
  // The Add-category tile: a plain green slot with a round plus badge (pale
  // mint with a deep plus on the light page; deep green with a lit green
  // badge and white plus in dark mode), its label in full ink.
  if (ghost) {
    return (
      <PressScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={name}
        scaleTo={0.98}
        style={[{ width, borderRadius: 16 }, light ? { backgroundColor: '#F2FAEE' } : null]}
      >
        <View style={[s.tile, compact && s.tileCompact, s.tileCentered, light ? s.addLight : s.addDark]}>
          <View style={[s.addBadge, compact && s.addBadgeCompact, { backgroundColor: light ? '#D9F2CB' : '#1D4D30' }]}>
            <Ionicons name="add" size={compact ? 26 : 30} color={light ? '#2F6F1A' : '#B6F48A'} />
          </View>
          <Text style={[s.addLabel, compact && s.tileNameCompact, { color: light ? '#2E4A44' : '#EEF5F2' }]} numberOfLines={2}>
            {name}
          </Text>
          <Text style={[s.addSub, compact && s.textCompact, { color: light ? '#5E7A72' : '#9DB3AD' }]} numberOfLines={2}>
            {tr("Create a new space")}
          </Text>
        </View>
      </PressScale>
    );
  }
  const body = (
    <>
      <View style={[s.tileArt, compact && s.tileArtCompact, !status && s.tileArtTight]}>{art}</View>
      {/* Tiles without a status line (Add category) have room for a two-line name on narrow tiles. */}
      <Text
        style={[s.tileName, { color: ghost ? c.textMuted : c.text }, compact && s.tileNameCompact]}
        numberOfLines={status ? 1 : 2}
        adjustsFontSizeToFit={!!status}
        minimumFontScale={0.85}
      >
        {name}
      </Text>
      {!!sub && (
        <Text style={[s.tileSub, { color: light ? ink.sub : c.textMuted }, compact && s.textCompact]} numberOfLines={1}>
          {sub}
        </Text>
      )}
      {status ? (
        <View style={s.status}>
          <View style={[s.dot, { backgroundColor: status.tone === 'amber' ? c.amber : ink.status }]} />
          <Text
            style={[s.statusText, compact && s.textCompact, { color: status.tone === 'amber' ? ink.amber : ink.status }, light && { fontWeight: '700' }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {status.label}
          </Text>
        </View>
      ) : sub ? (
        <View style={s.statusSpacer} />
      ) : null}
    </>
  );
  const tileStyle = [s.tile, compact && s.tileCompact, !sub && !status && s.tileCentered];
  // The tile's floating shadow sits on the OUTER pressable wrapper, which
  // never clips (iOS drops a view's own shadow when it masks its bounds);
  // the gradient/ghost fill and its rounded clipping stay on the inner view.
  // The opaque outer fill gives iOS and Android the shape to lift.
  const outerBg = ghost ? c.addTile.bg : t.top;
  // Dark mode: a quiet glass edge. A 1 pt translucent green border, a soft
  // green glow just past the edges and a fine light line along the top; the
  // border and glow lift a little on hover or press. Same on every colour.
  const glass = !light && !ghost;
  const glow = (on: boolean): ViewStyle => ({
    backgroundColor: t.bottom,
    shadowColor: '#8FE06A',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: on ? 0.3 : 0.14,
    shadowRadius: on ? 18 : 12,
  });
  return (
    <PressScale
      onPress={onPress}
      onHoverIn={glass ? () => setLit(true) : undefined}
      onHoverOut={glass ? () => setLit(false) : undefined}
      accessibilityRole="button"
      accessibilityLabel={name}
      scaleTo={0.98}
      style={[{ width, borderRadius: 16 }, ...(c === LIGHT ? [CARD_SHADOW, { backgroundColor: outerBg }] : []), glass ? glow(lit) : null]}
      pressedStyle={glass ? glow(true) : undefined}
    >
      {ghost ? (
        <View style={[...tileStyle, s.tileAdd, { backgroundColor: c.addTile.bg }, hatchFx(c.addTile.line)]}>{body}</View>
      ) : (
        <LinearGradient
          colors={light ? [t.top, t.bottom] : [t.top, mixHex(t.top, t.bottom, 0.6)]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[...tileStyle, glass && { borderWidth: 1, borderColor: lit ? 'rgba(170,230,120,0.5)' : 'rgba(170,230,120,0.24)' }]}
        >
          {glass && (
            <>
              {/* Glass sheen on the upper part, and a fine reflection on the top edge. */}
              <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)']} style={s.sheen} />
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(225,255,205,0)', 'rgba(225,255,205,0.42)', 'rgba(225,255,205,0)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={s.edgeLight}
              />
            </>
          )}
          {body}
        </LinearGradient>
      )}
    </PressScale>
  );
}

type ExpiryRowProps = {
  art: ReactNode;
  title: string;
  sub: string[];
  pill: string;
  tone: Tone;
  // Compact layout (Settings): shorter rows with a one-line subtitle.
  compact?: boolean;
  onPress?: () => void;
};

export function ExpiryRow({ art, title, sub, pill, tone, compact = false, onPress }: ExpiryRowProps) {
  const c = useTheme();
  const s = useStyles();
  const p = c.pills[tone];
  // Every row's icon sits in the SAME light square (the theme's neutral
  // tile), like the reference's Coming up next list - no per-category tints.
  const content = (
    <>
      <View style={[s.rowIcon, compact && s.rowIconCompact, { backgroundColor: c.iconTile }]}>{art}</View>
      <View style={{ flex: 1 }}>
        {/* One-line titles: the text ellipsizes with "…" when it cannot fit,
            so a long product never grows its row or squeezes the pill. */}
        <Text style={[s.rowTitle, { color: c.text }, compact && s.rowTitleCompact]} numberOfLines={1} ellipsizeMode="tail">
          {title}
        </Text>
        <Text style={[s.rowSub, { color: homeInk(c).sub }]} numberOfLines={compact ? 1 : 2}>
          {sub.join('  •  ')}
        </Text>
      </View>
      <View style={[s.pill, compact && s.pillCompact, { backgroundColor: p.bg }]}>
        <Text style={[s.pillText, compact && s.pillTextCompact, { color: p.text }]}>{pill}</Text>
      </View>
      {onPress && <Ionicons name={dirIcon('chevron-forward')} size={20} color={homeInk(c).chevron} style={{ marginLeft: 2 }} />}
    </>
  );
  // Rows without a destination are plain text, not buttons.
  if (!onPress) return <View style={[s.row, compact && s.rowCompact]}>{content}</View>;
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      style={[s.row, compact && s.rowCompact]}
      scaleTo={0.985}
    >
      {content}
    </PressScale>
  );
}

export type TabId = 'home' | 'items' | 'reminders' | 'settings';

const tabs: { id: TabId; label: string; icon: keyof typeof Ionicons.glyphMap; iconOn: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'home', label: tr("Home"), icon: 'home-outline', iconOn: 'home' },
  { id: 'items', label: tr("Lists"), icon: 'list', iconOn: 'list' },
  { id: 'reminders', label: tr("Reminders"), icon: 'notifications-outline', iconOn: 'notifications' },
  { id: 'settings', label: tr("Settings"), icon: 'settings-sharp', iconOn: 'settings-sharp' },
];

type BottomNavProps = {
  active: TabId;
  insets: { bottom: number; left: number; right: number };
  maxWidth?: number;
  onTab: (id: TabId) => void;
  onScan: () => void;
};

// Distance from the bottom edge to the nav pill, and the space content must leave for it.
export const navOffset = (bottomInset: number) => Math.max(bottomInset - 6, 12);
export const NAV_HEIGHT = 68;

// Inside the iPhone/iPad app, a wide screen held sideways (a foldable opened
// flat like iPhone Duo, an iPad on its side) carries the tab bar as a vertical
// rail on the trailing edge, so no button sits on a fold and navigation is on
// the side as the system's own apps do. The shell's GlassTabBar uses the same
// rule. Pages leave room for the rail on the right instead of at the bottom.
export const RAIL_ZONE = 100;
// Only a shell that draws the rail says so (window.__prexpireNavRail, set by
// the app since the build after 1.0.5): older builds keep their bottom bar,
// so their pages keep the bottom space.
const inShell = () => typeof window !== 'undefined' && !!(window as { __prexpireNavRail?: unknown }).__prexpireNavRail;
export function useNavSpace(bottomInset: number): { rail: boolean; right: number; bottom: number } {
  const { width, height } = useWindowDimensions();
  const rail = inShell() && width > height && Math.min(width, height) >= 600;
  return rail ? { rail, right: RAIL_ZONE, bottom: Math.max(bottomInset, 12) } : { rail, right: 0, bottom: NAV_HEIGHT + navOffset(bottomInset) };
}

// Slot layout inside the nav pill: [home, lists, SCAN, reminders, settings] —
// the scan button owns slot 2, so the four tabs live at 0, 1, 3 and 4. The
// tab-to-tab TRAVEL of the selected chip is measured in these slots.
const SLOT: Record<TabId, number> = { home: 0, items: 1, reminders: 3, settings: 4 };
const SLOT_COUNT = 5;
// The nav pill's horizontal padding (s.nav) — the slot width is derived from
// the measured nav width minus this.
const NAV_PAD = 6;

// One bottom-nav tab. The reference's active treatment — the icon + label
// on a solid lime chip with the deep selected ink — TRAVELS now instead of a
// hard swap: on a switch the newly selected tab's chip slides in from where
// the old one sat while the old chip slides out toward the new tab and
// dissolves, so the highlight reads as one continuous movement across the
// bar. The icon also pops up to ~1.08 and settles back. Inactive tabs stay
// exactly as they were: plain, stable, muted. Everything collapses to an
// instant swap only when the app's own Animations setting is off — the OS
// Reduce Motion flag no longer erases the switch (same rule as the shell's
// native glass bar and the screen transition): these are 190 ms transforms,
// nothing the flag needs to suppress. The press feedback, dimensions,
// icons, labels and order are untouched.
function NavTab({ tab, selected, narrow, travel, onTab }: { tab: (typeof tabs)[number]; selected: boolean; narrow: boolean; travel: number; onTab: (id: TabId) => void }) {
  const c = useTheme();
  const s = useStyles();
  const { settings } = useSettings();
  // The Animations setting as a ref so animation timings never retrigger a running animation.
  const animRef = useRef(settings.animations);
  animRef.current = settings.animations;
  const travelRef = useRef(travel);
  travelRef.current = travel;
  // 0 = the chip is fully gone, 1 = fully there. Drives its opacity, its scale
  // (a touch smaller while dissolving, so it never reads as a jump) and, with
  // pillX below, the glide between tab positions.
  const chip = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const pillX = useRef(new Animated.Value(0)).current;
  const iconScale = useRef(new Animated.Value(1)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const first = useRef(true);

  useEffect(() => {
    // The tab bar's initial state is already correct: nothing animates on load.
    if (first.current) {
      first.current = false;
      return;
    }
    // Rapid switching: stop whatever was running so animations never overlap.
    anim.current?.stop();
    const t = travelRef.current;
    if (!selected) {
      if (animRef.current && t !== 0) {
        // The chip leaves: it slides toward the newly selected tab and
        // dissolves as the new one arrives from the opposite side.
        chip.setValue(1);
        pillX.setValue(0);
        anim.current = Animated.parallel([
          Animated.timing(chip, { toValue: 0, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(pillX, { toValue: -t, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        ]);
        anim.current.start();
      } else {
        chip.setValue(0);
        pillX.setValue(0);
      }
      iconScale.setValue(1);
      return;
    }
    if (!animRef.current) {
      chip.setValue(1);
      pillX.setValue(0);
      iconScale.setValue(1);
      return;
    }
    // The chip arrives: it starts where the old tab's chip sat (offset by the
    // travel distance) and glides into place while the icon pops.
    chip.setValue(0);
    pillX.setValue(t);
    iconScale.setValue(1);
    anim.current = Animated.parallel([
      Animated.timing(chip, { toValue: 1, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(pillX, { toValue: 0, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      // The icon pops up to ~1.08 and settles back to 1 — one short breath,
      // never a bounce.
      Animated.sequence([
        Animated.timing(iconScale, { toValue: 1.08, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(iconScale, { toValue: 1, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
    ]);
    anim.current.start();
    return () => {
      anim.current?.stop();
    };
  }, [selected, chip, pillX, iconScale]);

  const chipScale = chip.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });
  return (
    <PressScale
      key={tab.id}
      onPress={() => onTab(tab.id)}
      style={s.tab}
      scaleTo={0.97}
      accessibilityRole="tab"
      aria-selected={selected}
      accessibilityLabel={tab.label}
    >
      <View style={s.tabChip}>
        {/* The selected chip's lime pill, drawn as an absolute layer BEHIND the
            icon and label so it can glide in and out on its own without ever
            touching the tab's layout. pointerEvents none because it is purely
            decorative: after a switch the departed chip rests INVISIBLE
            (opacity 0) over a neighbouring tab's button, and browsers still
            hit-test opacity-0 elements - without this the ghost pill would
            swallow that tab's clicks (and bubble them to the WRONG tab). */}
        <Animated.View
          pointerEvents="none"
          style={[s.tabChipPill, { opacity: chip, transform: [{ translateX: pillX }, { scale: chipScale }] }]}
        />
        <Animated.View style={{ transform: [{ scale: iconScale }] }}>
          <Ionicons name={selected ? tab.iconOn : tab.icon} size={24} color={selected ? c.scanInk : c.textMuted} />
        </Animated.View>
        <Text
          // Browsers ignore adjustsFontSizeToFit, so long labels (some languages
          // run long) step down a size themselves.
          style={[s.tabLabel, narrow && s.tabLabelNarrow, tab.label.length > 9 && s.tabLabelLong, { color: selected ? c.scanInk : c.textMuted }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {tab.label}
        </Text>
      </View>
    </PressScale>
  );
}

// The bottom navigation is PERMANENT: it never hides, fades, moves or changes
// with scrolling in any way (only the top header auto-hides - see
// navAutohide.tsx). Because it is an absolute overlay that never participates
// in layout, showing or hiding the header cannot move it or resize the
// scroller, and every screen pads its content bottom so the last item stays
// reachable above the bar.
export function BottomNav({ active, insets, maxWidth = 560, onTab, onScan }: BottomNavProps) {
  const c = useTheme();
  const s = useStyles();
  // Narrow phones give the four tabs a little more room so labels are not clipped.
  const narrow = useWindowDimensions().width < 360;
  const sideMargin = narrow ? 8 : 16;
  const { settings } = useSettings();
  const animRef = useRef(settings.animations);
  animRef.current = settings.animations;
  // The nav pill's measured width: the slot width (and so the chip's travel
  // distance between tabs) is derived from it.
  const [navW, setNavW] = useState(0);
  // The tab that was active on the previous render: a switch computes the
  // signed slot distance the chip travels (0 = first render or same tab).
  // Gated on the app's own Animations setting only — with it on, the chip
  // glides whatever the OS says about reduced motion (the same rule the
  // screen transition and the shell's glass bar follow).
  const prevTab = useRef<TabId | null>(null);
  const travel =
    prevTab.current && prevTab.current !== active && navW > 0 && animRef.current
      ? (SLOT[prevTab.current] - SLOT[active]) * ((navW - NAV_PAD * 2) / SLOT_COUNT)
      : 0;
  prevTab.current = active;
  const renderTab = (tab: (typeof tabs)[number]) => (
    <NavTab key={tab.id} tab={tab} selected={tab.id === active} narrow={narrow} travel={travel} onTab={onTab} />
  );

  return (
    <View
      pointerEvents="box-none"
      style={[s.navWrap, { bottom: navOffset(insets.bottom), left: sideMargin + insets.left, right: sideMargin + insets.right }]}
    >
      <View style={[s.navShadow, { maxWidth }]}>
        <View style={[s.nav, s.navFallback]} onLayout={(e) => setNavW(e.nativeEvent.layout.width)}>
          {/* Four tabs with the scan button dead-centre: the Shopping List
              lives inside the Lists tab (its segmented control), so the bar
              stays symmetric — home · lists · SCAN · reminders · settings. */}
          {renderTab(tabs[0])}
          {renderTab(tabs[1])}
          <View style={s.tab}>
            <PressScale onPress={onScan} accessibilityRole="button" accessibilityLabel={tr("Scan a label")} scaleTo={0.97} style={s.scan}>
              <Ionicons name="scan-outline" size={26} color={c.scanInk} />
              <View style={s.scanLine} />
            </PressScale>
          </View>
          {renderTab(tabs[2])}
          {renderTab(tabs[3])}
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  // A taller top bar gives the wordmark room to breathe (brand-forward,
  // like the reference) - keep HEADER_HEIGHT in navAutohide.tsx in sync.
  header: { height: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // A section title in the strip, in the exact typography Settings' own
  // header title uses (30 / 800 / -0.6): flex 1 seats it right after the
  // menu button the way Settings' title sits after its back button, and the
  // horizontal margins keep it clear of both glass circles without touching
  // the wordmark's centred layout on Home (the margins only exist when a
  // title is shown). Shrinks gracefully on the narrowest phones.
  headerTitle: { flex: 1, marginHorizontal: 12, color: c.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.6 },
  // The header bell's reminder counter — the one numbered badge in the app.
  // Red for urgency (the same red the expiry cards speak), edged with a
  // hairline of the page background so it reads as cut out of the glass
  // circle. Capped at 99+ so three digits can never burst the little pill.
  bellBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    backgroundColor: c.red,
  },
  bellBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  alert: {
    marginTop: 4,
    minHeight: 58,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.alertBorder,
    backgroundColor: c.alertBg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 9,
    paddingRight: 14,
    gap: 12,
    // The red card floats gently on the light page (hairline still on dark).
    ...(c === LIGHT ? CARD_SHADOW : null),
  },
  alertIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  // The calm green twin of the attention card.
  alertOk: { borderColor: c.okBorder, backgroundColor: c.okBg },
  alertTitle: { color: c.text, fontSize: 16, fontWeight: '700' },
  alertSub: { color: c.textMuted, fontSize: 13.5, fontWeight: '400', marginTop: 2 },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 9,
  },
  sectionFirst: { marginTop: 4 },
  sectionTitle: { color: c.text, fontSize: 19, fontWeight: '700', letterSpacing: -0.3, flexShrink: 1 },
  // 44 pt tall to tap, without moving the heading.
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 12, marginVertical: -12, paddingLeft: 8 },
  sectionLink: { color: c.mint, fontSize: 14.5, fontWeight: '600' },
  tile: {
    height: 156,
    borderRadius: 16,
    borderWidth: 0,
    overflow: 'hidden',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingTop: 12,
    // Borderless pastel cards that float on the light page: the shadow sits
    // on the outer PressScale wrapper (see CategoryTile), never here, because
    // this view clips its corners - and a view that clips cannot cast iOS's
    // soft shadow.
  },
  // The Add-category tile: a borderless soft card with diagonal lines.
  tileAdd: {},
  // A quiet slot, not a headline: the content tiles stay the loudest thing
  // on the grid, and this reads as the place to add one more.
  // A dashed edge marks it as an empty slot waiting for a new category.
  addLight: { backgroundColor: '#F2FAEE', borderWidth: 2, borderStyle: 'dashed', borderColor: '#8CCB72' },
  addDark: { backgroundColor: '#0D1E16', borderWidth: 2, borderStyle: 'dashed', borderColor: '#5FA86E' },
  addSub: { fontSize: 12.5, lineHeight: 16, fontWeight: '400', textAlign: 'center', marginTop: 3, paddingHorizontal: 6 },
  addBadge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  addBadgeCompact: { width: 48, height: 48, borderRadius: 24, marginBottom: 8 },
  addLabel: { fontSize: 15, fontWeight: '700', textAlign: 'center', lineHeight: 19 },
  sheen: { position: 'absolute', top: 0, left: 0, right: 0, height: '45%' },
  edgeLight: { position: 'absolute', top: 0, left: 16, right: 16, height: 1 },
  tileArt: { height: 68, width: '100%', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  tileCompact: { height: 146, paddingHorizontal: 6, paddingTop: 10 },
  tileArtCompact: { height: 58, marginBottom: 6 },
  tileArtTight: { marginBottom: 2 },
  // Tiles with only an icon and a name (Add category) centre them in the tile.
  tileCentered: { justifyContent: 'center', paddingTop: 0, paddingBottom: 4 },
  tileNameCompact: { fontSize: 14 },
  textCompact: { fontSize: 12.5 },
  tileName: { color: c.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  tileSub: { color: c.textMuted, fontSize: 13.5, fontWeight: '400', textAlign: 'center', marginTop: 2 },
  // Stays inside the tile in any language: the label shrinks a little, then ends in an ellipsis.
  status: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4, height: 18, alignSelf: 'stretch', paddingHorizontal: 8 },
  statusSpacer: { height: 18, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 13.5, fontWeight: '600', flexShrink: 1 },
  row: {
    minHeight: 58,
    paddingVertical: 8,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 9,
    paddingRight: 8,
    gap: 11,
    backgroundColor: c.surface,
    // A fine hairline on BOTH themes now: the light page's white cards need
    // the #DFECE5 edge to stay visible on the near-white page.
    borderWidth: 1,
    borderColor: c.surfaceBorder,
    ...(c === LIGHT ? CARD_SHADOW : null),
  },
  rowIcon: { width: 44, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowCompact: { minHeight: 48, paddingVertical: 5, gap: 9 },
  rowIconCompact: { width: 36, height: 32, borderRadius: 12 },
  rowTitle: { color: c.text, fontSize: 15.5, fontWeight: '600', lineHeight: 20 },
  rowTitleCompact: { fontSize: 14.5, lineHeight: 18 },
  rowSub: { color: c.textMuted, fontSize: 12.5, fontWeight: '400', marginTop: 1 },
  pill: { height: 30, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 14, fontWeight: '600' },
  pillCompact: { height: 26, paddingHorizontal: 9 },
  pillTextCompact: { fontSize: 13 },
  navWrap: { position: 'absolute', alignItems: 'center' },
  navShadow: {
    width: '100%',
    borderRadius: 34,
    shadowColor: '#000',
    // The white nav pill floats on a soft airy shadow on the light page;
    // the dark glass pill keeps its deeper anchor.
    shadowOpacity: c === LIGHT ? 0.13 : 0.45,
    shadowRadius: c === LIGHT ? 14 : 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  nav: {
    height: 68,
    borderRadius: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  // backdropFilter only applies on web; native gets the translucent fill.
  navFallback: { backgroundColor: c.navBg, borderColor: c.navBorder, backdropFilter: 'blur(22px) saturate(1.4)' } as ViewStyle,
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 68 },
  // The tab's chip: the layout container for the icon + label (the lime pill
  // below fills it). Always transparent itself - selection is the pill's job.
  tabChip: { alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 6, paddingHorizontal: 11 },
  // The selected chip's lime pill (the reference's active-tab green, the
  // theme's own selected surface): an absolute layer behind the icon + label,
  // so it can glide between tab positions without ever touching the layout.
  tabChipPill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 12, backgroundColor: c.selBg },
  tabLabel: { fontSize: 11.5, fontWeight: '500' },
  tabLabelNarrow: { fontSize: 10.5 },
  tabLabelLong: { fontSize: 9.5, letterSpacing: -0.2 },
  scan: { width: 50, height: 50, borderRadius: 25, backgroundColor: c.scan, alignItems: 'center', justifyContent: 'center' },
  scanLine: { position: 'absolute', width: 16, height: 2.5, borderRadius: 2, backgroundColor: c.scanInk },
}));
