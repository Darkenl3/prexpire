import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, space, useTheme, LIGHT, type Tint } from '../theme';
import { categories, type ArtKey } from '../data';
import { presetIcon, useCategories } from '../categories';
import { useItems } from '../items';
import { useSettings } from '../settings';
import { expiryStatus } from '../preferences';
import { AddActions, AttentionCard, CategoryTile, SectionHeader, useNavSpace } from '../components/HomeComponents';
import { AutohideHeader, HEADER_HEIGHT, NO_RUBBER_BAND, useNavAutohide } from '../components/navAutohide';
import { TabTransition } from '../components/TabTransition';
import { ItemRow } from '../components/ItemRow';
import { AlertSpacer } from '../components/ExpiryAlert';
import { gridFor, useLayout } from '../layout';
import { useDensity } from '../density';
import { TwoUpList } from '../components/TwoUp';
import { AddArt, AppleArt, CapsuleArt, HouseArt, JarArt, PumpBottleArt } from '../components/Art';
import { IconArt } from '../components/IconArt';
import { SmallButton } from '../components/SettingsRows';
import { FadeIn, PressScale } from '../components/Press';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../auth';
import { SignInSheet } from '../components/SignInSheet';

import { tr } from '../i18n';
function categoryArt(art: ArtKey, size: number) {
  switch (art) {
    case 'apple':
      return <AppleArt size={size} />;
    case 'capsule':
      return <CapsuleArt size={size} />;
    case 'house':
      return <HouseArt size={0.95 * size} />;
    case 'pump':
      return <PumpBottleArt size={size} />;
    case 'jar':
      return <JarArt size={size} />;
    default:
      return <AddArt size={0.82 * size} />;
  }
}

// How many rows of category tiles Home shows before collapsing: on a phone
// that is a 3-column, 2-row grid (the last slot of the second row is reserved
// for the Add-category tile). Beyond it, the folders wait behind the
// "View all" action beside the section heading.
const COLLAPSED_ROWS = 2;

// How many items "Coming up next" shows, soonest first.
const UPCOMING_COUNT = 4;

type HomeProps = {
  onNavigate?: (route: string) => void;
  // Reminders due, shown on the bell.
  badge: number;
  // A short confirmation, e.g. after an item was added from the scanner.
  notice?: string | null;
  onNoticeDone?: () => void;
};

export function HomeScreen({ onNavigate, badge, notice, onNoticeDone }: HomeProps) {
  const insets = useSafeAreaInsets();
  const nav = useNavSpace(insets.bottom);
  const layout = useLayout();
  const { items, saved, history } = useItems();
  // A brand-new user (nothing tracked, nothing ever used): Home shows one
  // invitation to scan the first product instead of empty tiles and lists.
  const fresh = items.length === 0 && history.length === 0;
  const { settings, motion, warning } = useSettings();
  const { all, custom, lookOf } = useCategories();
  const t = useTheme();
  const c = useStyles();
  const { showExpired } = settings;
  const density = useDensity();
  const basic = density.layout === 'basic';
  const detailed = density.layout === 'detailed';
  // Tall screens (iPad, either way up) have room for more of the list.
  // More rows on taller screens: a 13" iPad has room for 12 upright and 11
  // in landscape (the list has its own column there).
  const baseCount = layout.height >= 1300 ? 12 : layout.mode === 'split' && layout.height >= 1000 ? 11 : layout.height >= 1000 ? 8 : layout.mode === 'split' && layout.height >= 740 ? 6 : UPCOMING_COUNT;
  // Basic: the list is the whole screen (no categories above it), one column.
  // Detailed: shorter rows, and two columns of them when upright.
  const upcomingCount = basic ? baseCount + 4 : detailed ? Math.round(baseCount * 1.3) * (density.twoUp && layout.mode !== 'split' ? 2 : 1) : baseCount;
  const upcoming = useMemo(
    () =>
      items
        .filter((i) => showExpired || expiryStatus(i.expiresOn, warning(i.category)) !== 'expired')
        .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn))
        .slice(0, upcomingCount),
    [items, showExpired, warning, upcomingCount],
  );
  // Expired items, and items expiring within the warning period chosen in Settings.
  const attention = useMemo(() => {
    const statuses = items.map((i) => ({ category: i.category, status: expiryStatus(i.expiresOn, warning(i.category)) }));
    return {
      expired: statuses.filter((x) => x.status === 'expired').length,
      soon: statuses.filter((x) => x.status === 'soon').length,
      byCategory: (id: string) => statuses.filter((x) => x.category === id && x.status !== 'ok').length,
    };
  }, [items, warning]);

  const go = (route: string) => {
    onNavigate?.(route);
  };

  const { mode, gutter } = layout;
  const split = mode === 'split' && !basic;
  const gridGap = mode === 'phone' ? space.gridGap : 12;
  // Width of the content area after safe-area insets, max width and gutters.
  const usable = layout.width - insets.left - insets.right - nav.right;
  const bodyWidth = Math.min(usable, basic ? 760 : layout.maxContentWidth) - 2 * gutter;
  // A wide screen under 1000 pt (a foldable opened flat, like iPhone Duo at
  // 951 pt) folds down its middle: the columns meet there, with a gap the
  // width of the fold band, so nothing sits on the crease. Wider screens
  // (iPad) keep their own proportions.
  const FOLD_GAP = 28;
  const foldSplit = split && layout.width < 1000;
  const columnGap = foldSplit ? FOLD_GAP : layout.width >= 900 ? 28 : 18;
  const leftWidth = !split
    ? bodyWidth
    : foldSplit
      ? Math.max(200, Math.round(layout.width / 2 - FOLD_GAP / 2 - insets.left - gutter))
      : Math.min(Math.round((bodyWidth - columnGap) * layout.leftFraction), 560);

  // The grid is measured once laid out (split view, multitasking); the estimate covers the first frame.
  const [measuredGrid, setMeasuredGrid] = useState(0);
  const onGridLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== measuredGrid) setMeasuredGrid(w);
  };
  const gridWidth = measuredGrid || leftWidth;
  const { columns, tileWidth } = gridFor(gridWidth, gridGap, 100);
  const compact = tileWidth < 112 || layout.short;

  // The grid in the user's order (Settings > Categories), built-ins and their
  // own folders alike, and the Add-category tile always last (it opens
  // Settings' category page).
  const addTile = categories.find((x) => x.tint === 'add');

  // A long grid collapses to two full rows; the folders beyond them wait
  // behind the "View all" action in the section heading. Add always stays
  // visible (its slot is reserved), so it is reachable and last whatever the
  // user's folder count. Expanding never reorders or duplicates anything -
  // the same array is simply shown in full.
  const [gridExpanded, setGridExpanded] = useState(false);
  const catTiles = all.flatMap((cat) => {
    const builtin = categories.find((x) => x.id === cat.id && x.tint !== 'add');
    const folder = custom.find((x) => x.id === cat.id);
    if (!builtin && !folder) return [];
    return [
      {
        key: cat.id,
        tint: (builtin ? (lookOf(cat.id).tint ?? builtin.tint) : folder!.tint) as Tint,
        name: cat.name,
        sub: ((n) => (n === 1 ? tr("1 item") : tr("{0} items", [n])))(saved.filter((i) => i.category === cat.id).length),
        status: tileStatus(attention.byCategory(cat.id)),
        // A folder's illustration is in the built-ins' style (an unknown or
        // old icon identifier shows the folder picture, never a blank).
        art: builtin
          ? <IconArt icon={lookOf(cat.id).icon ?? presetIcon(cat.id) ?? 'folder-outline'} size={compact ? 56 : 64} />
          : <IconArt icon={folder!.icon} size={compact ? 56 : 64} />,
        onPress: () => go(`category:${cat.id}`),
      },
    ];
  });
  // When collapsed, the last visible category slot is reserved for Add, so
  // the collapsed grid is always exactly COLLAPSED_ROWS full rows.
  const cap = columns * COLLAPSED_ROWS;
  const overflow = catTiles.length + 1 > cap;
  const shownCats = gridExpanded || !overflow ? catTiles : catTiles.slice(0, cap - 1);

  const bottomClearance = nav.bottom + 16;

  const needAttention = attention.expired + attention.soon;
  const summary =
    needAttention > 0 ? (
      <AttentionCard
        title={needAttention === 1 ? tr("1 item needs attention") : tr("{0} items need attention", [needAttention])}
        subtitle={[
          ...(attention.expired ? [tr("{0} expired", [attention.expired])] : []),
          ...(attention.soon ? [tr("{0} expiring soon", [attention.soon])] : []),
        ]}
        onPress={() => go('tab:reminders')}
      />
    ) : (
      // Nothing urgent: the same card in its calm green register, so the
      // slot always tells the user where they stand.
      <AttentionCard
        tone="green"
        title={tr("All caught up")}
        subtitle={[items.length === 0 ? tr("Nothing to watch yet") : tr("Nothing needs attention  •  {0} tracked", [items.length])]}
        onPress={() => go('tab:reminders')}
      />
    );

  const categorySection = (
    <>
      {/* The expansion control lives in the heading itself: "View all" only
          appears when there are actually more categories than the collapsed
          grid shows, and becomes "Show less" once expanded. With few enough
          categories there is no control at all. */}
      <SectionHeader
        title={tr("Your categories")}
        action={overflow ? (gridExpanded ? tr("Show less") : tr("View all")) : undefined}
        actionLabel={overflow ? (gridExpanded ? tr("Show fewer categories") : tr("Show all {0} categories", [catTiles.length])) : undefined}
        onAction={
          overflow
            ? () => {
                setGridExpanded((e) => !e);
              }
            : undefined
        }
      />
      {catTiles.length === 0 ? (
        // Every category removed and none added: a helpful empty state with
        // the action to create the first one (no placeholder tiles).
        <View style={c.empty}>
          <Text style={c.emptyTitle}>{tr("No categories yet")}</Text>
          <Text style={c.emptyText}>{tr("Create your first folder to organise what you track.")}</Text>
          <SmallButton label={tr("Add category")} icon="add-circle-outline" tone="mint" onPress={() => go('settings:categories')} />
        </View>
      ) : (
        <View style={[c.grid, { rowGap: gridGap, columnGap: gridGap }]} onLayout={onGridLayout}>
          {shownCats.map((tile, i) => {
            const el = (
              <CategoryTile
                key={tile.key}
                tint={tile.tint}
                width={tileWidth}
                name={tile.name}
                sub={tile.sub}
                status={tile.status}
                art={tile.art}
                compact={compact}
                onPress={tile.onPress}
              />
            );
            // Tiles revealed by expanding fade in gently; the always-visible
            // ones (and a grid that never overflows) render as before.
            return overflow && gridExpanded && i >= cap - 1 ? <FadeIn key={tile.key}>{el}</FadeIn> : el;
          })}
          {/* Add category is always the last tile in the order. */}
          {addTile && (
            <CategoryTile
              key={addTile.id}
              tint={addTile.tint}
              width={tileWidth}
              name={tr(addTile.name)}
              art={categoryArt(addTile.art, compact ? 56 : 64)}
              compact={compact}
              onPress={() => go('settings:categories')}
            />
          )}
        </View>
      )}
    </>
  );

  const upcomingSection = (first: boolean) => (
    <>
      <SectionHeader title={tr("Coming up next")} action={tr("View all")} onAction={() => go('tab:items')} first={first} />
      <View style={[c.list, density.compactRows && c.listCompact]}>
        {detailed && !split ? (
          <TwoUpList gap={6} columnGap={16}>
            {upcoming.map((item) => (
              <ItemRow key={item.id} item={item} onPress={() => go('tab:items')} />
            ))}
          </TwoUpList>
        ) : (
          upcoming.map((item) => <ItemRow key={item.id} item={item} onPress={() => go('tab:items')} />)
        )}
        {upcoming.length === 0 && (
          <View style={c.empty}>
            <Text style={c.emptyTitle}>{tr("Nothing here yet")}</Text>
            <Text style={c.emptyText}>{tr("Scan a label or add a product by hand to start tracking.")}</Text>
            <AddActions onScan={() => go('scan')} onManual={() => go('manual')} />
          </View>
        )}
      </View>
    </>
  );

  // Basic keeps one readable column, centred.
  const maxWidth = basic ? 760 : layout.maxContentWidth;
  const frame = { maxWidth, paddingHorizontal: gutter };
  // YouTube-style: ONLY the header hides while scrolling down (the bottom
  // navigation is permanent).
  const { hidden, onScroll } = useNavAutohide();

  return (
    <View style={[c.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right + nav.right }]}>
      {/* The tab-switch transition wraps the header AND the scrolling body:
          Home's title IS the wordmark, so the header and the content enter as
          ONE screen - the same unified fade Settings has always had. The
          header still overlays the content (see navAutohide.tsx): hiding it
          never resizes the scroller, so the content never jumps and the
          scroll direction never oscillates while it slides. */}
      <TabTransition tab="home">
        <AutohideHeader hidden={hidden} badge={badge} gutter={gutter} maxWidth={maxWidth} onMenu={() => go('tab:settings')} onBell={() => go('tab:reminders')} />
        <ScrollView
          style={[c.scroll, NO_RUBBER_BAND]}
          onScroll={onScroll}
          contentContainerStyle={[c.scrollContent, { paddingTop: HEADER_HEIGHT, paddingBottom: bottomClearance }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[c.frame, frame]}>
            <AlertSpacer />
            {fresh ? (
              <FirstProduct onScan={() => go('scan')} onManual={() => go('manual')} />
            ) : split ? (
              <View style={[c.columns, { columnGap }]}>
                <View style={{ width: leftWidth }}>
                  {summary}
                  <BackupCard count={items.length} />
                  {categorySection}
                </View>
                <View style={c.rightColumn}>{upcomingSection(true)}</View>
              </View>
            ) : (
              <>
                {summary}
                <BackupCard count={items.length} />
                {!basic && categorySection}
                {upcomingSection(false)}
              </>
            )}
          </View>
        </ScrollView>
      </TabTransition>
      {notice && <Toast key={notice} text={notice} bottom={bottomClearance} motion={motion} onDone={onNoticeDone} />}
    </View>
  );
}

// The first-run card: what the app does in three small steps and one way in.
// Shown only until the first product is added.
function FirstProduct({ onScan, onManual }: { onScan: () => void; onManual: () => void }) {
  const t = useTheme();
  const c = useStyles();
  const steps: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [
    { icon: 'scan-outline', text: tr("Scan the date") },
    { icon: 'notifications-outline', text: tr("Get a reminder") },
    { icon: 'leaf-outline', text: tr("Use it in time") },
  ];
  return (
    <FadeIn>
      <View style={c.first}>
        {/* The one bright moment: the app's own category art, a little fanned. */}
        <View style={c.firstArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={{ transform: [{ rotate: '-10deg' }, { translateY: 6 }] }}>{categoryArt('capsule', 52)}</View>
          <View style={{ zIndex: 1 }}>{categoryArt('apple', 68)}</View>
          <View style={{ transform: [{ rotate: '10deg' }, { translateY: 6 }] }}>{categoryArt('jar', 52)}</View>
        </View>
        <Text style={c.firstTitle} accessibilityRole="header">
          {tr("Add your first product")}
        </Text>
        <Text style={c.firstText}>{tr("Point the camera at the expiry date on any product. Prexpire reads it and reminds you before it runs out.")}</Text>
        <View style={c.firstSteps}>
          {steps.map((st) => (
            <View key={st.icon} style={c.firstStep}>
              <View style={[c.firstStepIcon, { backgroundColor: t === LIGHT ? t.iconTile : 'rgba(166,223,107,0.12)' }]}>
                <Ionicons name={st.icon} size={20} color={t.green} />
              </View>
              <Text style={c.firstStepText} numberOfLines={2}>
                {st.text}
              </Text>
            </View>
          ))}
        </View>
        <PressScale onPress={onScan} scaleTo={0.97} style={[c.firstScan, { backgroundColor: t.mint }]} accessibilityRole="button" accessibilityLabel={tr("Scan a product")}>
          <Ionicons name="scan-outline" size={20} color={t.scanInk} />
          <Text style={[c.firstScanText, { color: t.scanInk }]}>{tr("Scan a product")}</Text>
        </PressScale>
        <PressScale onPress={onManual} scaleTo={0.97} hitSlop={8} style={c.firstManual} accessibilityRole="button" accessibilityLabel={tr("Add by hand")}>
          <Text style={[c.firstManualText, { color: t.green }]}>{tr("Add by hand")}</Text>
        </PressScale>
      </View>
    </FadeIn>
  );
}

function tileStatus(n: number) {
  return n > 0 ? { label: tr("{0} expiring", [n]), tone: 'amber' as const } : { label: tr("All good"), tone: 'green' as const };
}

function Toast({ text, bottom, motion, onDone }: { text: string; bottom: number; motion: boolean; onDone?: () => void }) {
  const t = useTheme();
  const c = useStyles();
  const opacity = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => {
    // With animations off the toast appears and disappears without fading.
    const fade = motion ? 200 : 0;
    const anim = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: fade, useNativeDriver: true }),
      Animated.delay(2600),
      Animated.timing(opacity, { toValue: 0, duration: fade, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => finished && onDone?.());
    return () => anim.stop();
  }, [opacity, motion, onDone]);
  return (
    <Animated.View pointerEvents="none" style={[c.toastWrap, { bottom, opacity }]} accessibilityLiveRegion="polite">
      <View style={[c.toast, { backgroundColor: t.toastBg, borderColor: t.toastBorder }]}>
        <Ionicons name="checkmark-circle" size={18} color={t.mint} />
        <Text style={[c.toastText, { color: t.toastInk }]} numberOfLines={2}>
          {text}
        </Text>
      </View>
    </Animated.View>
  );
}

// Once there's something worth keeping (BACKUP_AT items) and no account,
// one quiet card: the items live only on this phone. Tap to create a free
// account; the cross hides it for good.
const BACKUP_AT = 10;
const BACKUP_DISMISSED_KEY = 'prexpire.backupNudge.v1';

function BackupCard({ count }: { count: number }) {
  const t = useTheme();
  const c = useStyles();
  const { session } = useAuth();
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(BACKUP_DISMISSED_KEY)
      .then((v) => setDismissed(v === '1'))
      .catch(() => setDismissed(false));
  }, []);
  const show = !session && dismissed === false && count >= BACKUP_AT;
  const hide = () => {
    setDismissed(true);
    AsyncStorage.setItem(BACKUP_DISMISSED_KEY, '1').catch(() => {});
  };
  return (
    <>
      {show ? (
        <FadeIn>
          <PressScale onPress={() => setOpen(true)} scaleTo={0.985} accessibilityRole="button" accessibilityLabel={tr("Back up your {0} items", [count])} style={c.backup}>
            <View style={c.backupIcon}>
              <Ionicons name="cloud-upload-outline" size={20} color={t.mint} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={c.backupTitle}>{tr("Back up your")}{' '}{count} {' '}{tr("items")}</Text>
              <Text style={c.backupSub}>{tr("They're only on this phone. A free account keeps them safe.")}</Text>
            </View>
            <PressScale onPress={hide} scaleTo={0.9} accessibilityRole="button" accessibilityLabel={tr("Hide this")} hitSlop={10} style={c.backupClose}>
              <Ionicons name="close" size={16} color={t.textMuted} />
            </PressScale>
          </PressScale>
        </FadeIn>
      ) : null}
      <SignInSheet
        visible={open && !session}
        onClose={() => setOpen(false)}
        onSignedIn={() => setOpen(false)}
        initialMode="signup"
        intro={{ title: tr("Keep your items safe"), text: tr("Your {0} items live only on this phone. Create a free account and a lost, broken or new phone never loses them.", [count]) }}
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.bg },
  backup: {
    marginTop: 10,
    minHeight: 58,
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: t.surfaceBorder,
    backgroundColor: t.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backupIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: t.btnMintBg, borderWidth: 1, borderColor: t.btnMintBorder },
  backupTitle: { color: t.text, fontSize: 15.5, fontWeight: '600' },
  backupSub: { color: t.textBody, fontSize: 13, lineHeight: 18, marginTop: 2 },
  backupClose: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  frame: { width: '100%', alignSelf: 'center' },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  rightColumn: { flex: 1, minWidth: 0 },
  // A fixed gap between tiles, from the left: a last row that isn't full
  // (Skincare, Household, Add category) stays together instead of being
  // spread across the width. Whole-pixel tile widths leave at most a few
  // pixels at the right edge.
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' },
  // 8px between "Coming up next" rows.
  list: { gap: 8 },
  listCompact: { gap: 6 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 26 },
  firstArt: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 4, marginBottom: 16 },
  first: { marginTop: 24, padding: 24, borderRadius: 20, alignSelf: 'center', width: '100%', maxWidth: 560, backgroundColor: t.surface, borderWidth: 1, borderColor: t.surfaceBorder, alignItems: 'center' },
  firstTitle: { color: t.text, fontSize: 24, fontWeight: '600', textAlign: 'center' },
  firstText: { color: t.textBody, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8, maxWidth: 340 },
  firstSteps: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-between', gap: 8, marginTop: 24, marginBottom: 24 },
  firstStep: { flex: 1, alignItems: 'center', gap: 8 },
  firstStepIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  firstStepText: { color: t.textSub, fontSize: 13, textAlign: 'center' },
  firstScan: { alignSelf: 'stretch', height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  firstScanText: { fontSize: 17, fontWeight: '600' },
  firstManual: { marginTop: 16, paddingVertical: 4 },
  firstManualText: { fontSize: 15, fontWeight: '600' },
  emptyTitle: { color: t.text, fontSize: 16.5, fontWeight: '600' },
  emptyText: { color: t.textBody, fontSize: 14, marginBottom: 6, textAlign: 'center' },
  // Empty-state action pairs (scan + manual entry).
  emptyButtons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 460,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  toastText: { fontSize: 14, fontWeight: '500', flexShrink: 1 },
}));
