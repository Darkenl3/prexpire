import { Children, Fragment, useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Switch, Text, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { accents, makeStyles, useTheme, LIGHT, CARD_SHADOW, CARD_SHADOW_LIFTED, type Accent } from '../theme';
import { FadeIn, PressScale } from './Press';
import { BottomSheet } from './BottomSheet';

import { tr, dirIcon, isRTL } from '../i18n';
// Building blocks of the Settings page, styled after the reference's grouped
// card design: white cards on a cool-white page, fine #E5EDF3 hairlines, soft
// pastel icon tiles, crisp SF-style typography and gentle press feedback.

export type { Accent };

type IconName = keyof typeof Ionicons.glyphMap;

// Each accent's soft pastel tile (light theme). Dark keeps a whisper of the
// accent colour on its own surfaces.
const LIGHT_GLYPH: Record<Accent, string> = {
  amber: '#9A6410',
  purple: '#6D44D6',
  mint: '#3F7F24',
  blue: '#2563C9',
  teal: '#22746B',
  pink: '#B83A7E',
  red: '#B8362F',
};
const TILE_BG: Record<Accent, string> = {
  amber: '#FCF0D6',
  purple: '#EFEAFB',
  mint: '#E2F5D2',
  blue: '#E3EEFB',
  teal: '#E0F5F4',
  pink: '#FDEAF3',
  red: '#FBE7E5',
};

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

// Groups rows in one card with fine separators between them (aligned with the
// text column, never under the icons, and none after the last row).
//
// Shadow architecture (the part that makes the reference's floating look
// actually render): the soft blue-gray shadow, the corner radius and the
// Android elevation sit on the OUTER wrapper, which never sets
// overflow: 'hidden' - iOS clips a view's own shadow the moment it masks its
// bounds, so the two must never meet. The white background rides on that same
// outer wrapper (an opaque layer gives iOS and Android the shape to lift),
// while the hairline border and the rounded clipping of row content live on
// the inner container. No parent in the hierarchy clips the wrapper, so the
// shadow stays soft and whole whether the card is short or tall.
export function SettingsCard({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  const c = useTheme();
  const s = useStyles();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={[s.cardOuter, danger && { backgroundColor: c.dangerBg }, ...(c === LIGHT ? [CARD_SHADOW] : [])]}>
      <View style={[s.cardInner, danger && { borderColor: c.dangerBorder }]}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <View style={s.separator} />}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

// A crisp outline icon in its softly coloured rounded-square tile, like
// iOS Settings: the colour helps find a row at a glance.
export function IconTile({ icon, accent, size = 52 }: { icon: IconName; accent: Accent; size?: number }) {
  const c = useTheme();
  const s = useStyles();
  const light = c === LIGHT;
  // On the light page the glyph takes a deeper shade of its colour, so it
  // stands out from its pale tile (at least 3:1).
  const hex = light ? LIGHT_GLYPH[accent] : accents[accent];
  const bg = light ? TILE_BG[accent] : `${accents[accent]}26`;
  return (
    <View style={[s.icon, { width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: bg }]}>
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={hex} />
    </View>
  );
}

type RowProps = {
  icon: IconName;
  accent: Accent;
  title: string;
  description?: string;
  // A short value shown before the chevron, e.g. "3 days".
  value?: string;
  // Control on the right: a toggle, a badge, a button.
  right?: ReactNode;
  // Content under the row (detail pages), e.g. a set of options or a note.
  below?: ReactNode;
  // Makes the whole row a button with a chevron.
  onPress?: () => void;
  titleColor?: string;
  // Lines the description may use before it is cut (default 2).
  descriptionLines?: number;
  // The content under the row uses the card's full width instead of lining
  // up under the title (for lists, like the category manager).
  belowFullWidth?: boolean;
};

export function SettingRow({ icon, accent, title, description, value, right, below, onPress, titleColor, descriptionLines = 2, belowFullWidth = false }: RowProps) {
  const c = useTheme();
  const s = useStyles();
  const rtlAlign = isRTL() ? ({ textAlign: 'right' } as const) : null;
  // A row with a value ("1 day before", "9:00 AM") keeps the value and the
  // chevron on the title line, so the description underneath runs the full
  // width instead of being squeezed into the middle and cut off. Rows with a
  // control (a switch, a badge) keep it centred, with room for one more line.
  const inlineValue = !!value && !right;
  const chevron = onPress ? <Ionicons name={dirIcon('chevron-forward')} size={18} color={c.textMuted} style={s.chevron} /> : null;
  const titleText = (
    <Text style={[s.rowTitle, inlineValue && s.rowTitleInline, titleColor ? { color: titleColor } : null, rtlAlign]} numberOfLines={2}>
      {title}
    </Text>
  );
  const body = (
    <View style={s.row}>
      <IconTile icon={icon} accent={accent} />
      <View style={s.rowText}>
        {inlineValue ? (
          <View style={s.rowHead}>
            {titleText}
            <Text style={s.rowValue} numberOfLines={1}>
              {value}
            </Text>
            {chevron}
          </View>
        ) : (
          titleText
        )}
        {/* An email or web address keeps the reading edge in Hebrew too. */}
        {!!description && <Text style={[s.rowDesc, rtlAlign]} numberOfLines={right ? Math.max(descriptionLines, 3) : descriptionLines}>
          {description}
        </Text>}
      </View>
      {right}
      {!inlineValue && chevron}
    </View>
  );
  return (
    <View style={s.rowWrap}>
      {onPress ? (
        <PressScale
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={description}
          style={s.pressable}
          pressedStyle={s.rowPressed}
        >
          {body}
        </PressScale>
      ) : (
        body
      )}
      {below && <View style={[s.below, belowFullWidth && s.belowFull]}>{below}</View>}
    </View>
  );
}

export function Toggle({ value, onChange, label, disabled = false }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const c = useTheme();
  const sw = c.switchColors;
  // The switch itself is small; the whole 44 pt slot around it toggles it.
  return (
    <Pressable
      onPress={() => !disabled && onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      style={{ minHeight: 44, minWidth: 52, alignItems: 'center', justifyContent: 'center', marginVertical: -12 }}
    >
      {/* react-native-web places the knob with a mix of physical and logical
          offsets, which pushes it out of the track in right-to-left, so the
          switch itself always lays out left-to-right. */}
      <View pointerEvents="none" {...(isRTL() ? { dir: 'ltr' } : null)}>
        <Switch
          value={value}
          disabled={disabled}
          trackColor={{ false: sw.track, true: sw.trackOn }}
          thumbColor={value ? sw.thumbOn : sw.thumb}
          {...({ activeThumbColor: sw.thumbOn } as object)}
        />
      </View>
    </Pressable>
  );
}

// The free plan at a glance: the plan name with an upgrade button beside it,
// then a usage bar spanning the text column with the count on one side and
// the reset date on the other, so neither has to squeeze past the button.
export function PlanUsageRow({ icon, accent, title, used, limit, countLabel, resetLabel, cta, onPress }: {
  icon: IconName;
  accent: Accent;
  title: string;
  used: number;
  limit: number;
  countLabel: string;
  resetLabel: string;
  cta: string;
  onPress: () => void;
}) {
  const c = useTheme();
  const s = useStyles();
  const share = limit > 0 ? Math.min(1, used / limit) : 0;
  // Green while there is room, amber once the month's allowance runs low.
  const fill = share >= 0.8 ? c.amber : c.green;
  return (
    <View style={s.rowWrap}>
      <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${countLabel}. ${resetLabel}`} accessibilityHint={cta} style={s.pressable} pressedStyle={s.rowPressed}>
        <View style={s.row}>
          <IconTile icon={icon} accent={accent} />
          <View style={s.rowText}>
            <View style={s.planHead}>
              <Text style={[s.rowTitle, { flexShrink: 1 }]} numberOfLines={1}>{title}</Text>
              <View style={[s.planCta, { backgroundColor: c.mint }]}>
                <Text style={[s.planCtaText, { color: c.scanInk }]} numberOfLines={1}>{cta}</Text>
              </View>
            </View>
            <View style={s.planTrack} accessibilityRole="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}>
              <View style={[s.planFill, { width: `${Math.max(share * 100, used > 0 ? 4 : 0)}%`, backgroundColor: fill }]} />
            </View>
            <View style={s.planFoot}>
              <Text style={s.planCount} numberOfLines={1}>{countLabel}</Text>
              <Text style={s.planReset} numberOfLines={1}>{resetLabel}</Text>
            </View>
          </View>
        </View>
      </PressScale>
    </View>
  );
}

// A compact rounded status badge, e.g. "Off" or "Up to date". Remount it with
// a fresh key when its meaning changes and the new badge fades in softly.
export function StatusBadge({ label, tone = 'muted', check = false }: { label: string; tone?: 'green' | 'amber' | 'muted'; check?: boolean }) {
  const s = useStyles();
  return (
    <FadeIn
      style={[s.badge, tone === 'green' && s.badgeGreen, tone === 'amber' && s.badgeAmber]}
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      {check && tone === 'green' && <Ionicons name="checkmark" size={13} color="#4E9B2E" />}
      <Text style={[s.badgeText, tone === 'green' && s.badgeTextGreen, tone === 'amber' && s.badgeTextAmber]}>{label}</Text>
    </FadeIn>
  );
}

type Option<T> = { value: T; label: string; sub?: string; disabled?: boolean };

// A set of choices shown as chips: one is selected, like radio buttons.
export function Options<T extends string | number>({ label, options, value, onChange }: { label: string; options: Option<T>[]; value: T; onChange: (v: T) => void }) {
  const c = useTheme();
  const s = useStyles();
  return (
    <View style={s.options} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressScale
            key={String(o.value)}
            onPress={() => !o.disabled && onChange(o.value)}
            disabled={o.disabled}
            accessibilityRole="radio"
            aria-checked={on}
            aria-disabled={!!o.disabled}
            accessibilityLabel={o.label}
            style={[s.chip, on && { borderColor: c.chipOnBorder, backgroundColor: c.chipOnBg }, o.disabled && s.chipDisabled]}
          >
            {on && (
              <FadeIn>
                <Ionicons name="checkmark" size={14} color={c.scanInk} />
              </FadeIn>
            )}
            <Text style={[s.chipText, on && s.chipTextOn, o.disabled && s.chipTextDisabled]}>{o.label}</Text>
          </PressScale>
        );
      })}
    </View>
  );
}

// A list of choices as full-width rows with a green checkmark on the selected
// one - the iOS-style picker used inside Settings detail pages.
export function OptionList<T extends string | number>({ label, options, value, onChange }: { label: string; options: Option<T>[]; value: T; onChange: (v: T) => void }) {
  const c = useTheme();
  const s = useStyles();
  return (
    <View style={s.optionList} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressScale
            key={String(o.value)}
            onPress={() => !o.disabled && onChange(o.value)}
            disabled={o.disabled}
            accessibilityRole="radio"
            aria-checked={on}
            aria-disabled={!!o.disabled}
            accessibilityLabel={o.label}
            style={[s.optionRow, o.disabled && s.chipDisabled]}
            pressedStyle={s.rowPressed}
          >
            <Text style={[s.optionText, o.disabled && s.chipTextDisabled]}>{o.label}</Text>
            {on && (
              <FadeIn>
                <Ionicons name="checkmark" size={19} color={c.green} />
              </FadeIn>
            )}
          </PressScale>
        );
      })}
    </View>
  );
}

// The iOS-style value picker: a bottom sheet that slides up with the choices,
// each as a full-width row with a checkmark on the selected one. Tapping a
// choice applies it and closes the sheet; the backdrop, the Cancel row or a
// swipe down on the header dismiss it. Used instead of always-expanded
// option lists, so pages stay glanceable. The frame (safe areas, navigation
// clearance, max height, scrolling, swipe-to-close, the rise/settle
// animation) is the shared BottomSheet component.
export function OptionSheet<T extends string | number>({
  visible,
  title,
  value,
  options,
  onChange,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  onClose: () => void;
}) {
  const c = useTheme();
  const s = useStyles();
  // Every line follows the reading direction, even a name in another script
  // (an English language name in Hebrew), so the list keeps one edge.
  const align = { textAlign: isRTL() ? 'right' : 'left' } as const;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      scrollable={options.length > 6}
      footer={
        <PressScale onPress={onClose} accessibilityRole="button" accessibilityLabel={tr("Cancel")} style={s.sheetCancel} pressedStyle={s.rowPressed}>
          <Text style={s.sheetCancelText}>{tr("Cancel")}</Text>
        </PressScale>
      }
    >
      <View style={s.sheetOptions} accessibilityRole="radiogroup" accessibilityLabel={title}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <PressScale
              key={String(o.value)}
              onPress={() => {
                if (o.disabled) return;
                onChange(o.value);
                onClose();
              }}
              disabled={o.disabled}
              accessibilityRole="radio"
              aria-checked={on}
              aria-disabled={!!o.disabled}
              accessibilityLabel={o.label}
              style={[s.sheetOption, o.disabled && s.chipDisabled]}
              pressedStyle={s.rowPressed}
            >
              {o.sub ? (
                <View style={{ flex: 1, paddingVertical: 8 }}>
                  <Text style={[s.sheetOptionText, on && s.sheetOptionTextOn, o.disabled && s.chipTextDisabled, align]}>{o.label}</Text>
                  <Text style={[s.sheetOptionSub, align]}>{o.sub}</Text>
                </View>
              ) : (
                <Text style={[s.sheetOptionText, on && s.sheetOptionTextOn, o.disabled && s.chipTextDisabled, align]}>{o.label}</Text>
              )}
              {on && (
                <FadeIn>
                  <Ionicons name="checkmark" size={19} color={c.green} />
                </FadeIn>
              )}
            </PressScale>
          );
        })}
      </View>
    </BottomSheet>
  );
}

// A settings row whose value opens the picker sheet: shows the current value
// with a chevron, and tapping it slides up the choices.
export function PickerRow<T extends string | number>({
  icon,
  accent,
  title,
  description,
  label,
  value,
  options,
  onChange,
  below,
}: {
  icon: IconName;
  accent: Accent;
  title: string;
  description?: string;
  // The picker sheet's title (also its accessibility label).
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  below?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <>
      <SettingRow icon={icon} accent={accent} title={title} description={description} value={current?.label} below={below} onPress={() => setOpen(true)} />
      <OptionSheet visible={open} title={label} value={value} options={options} onChange={onChange} onClose={() => setOpen(false)} />
    </>
  );
}

// A short status line under a row: neutral, positive or a warning.
export function Note({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'ok' | 'warn' }) {
  const c = useTheme();
  const s = useStyles();
  const color = tone === 'ok' ? c.green : tone === 'warn' ? c.amberText : c.textMuted;
  const icon: IconName = tone === 'ok' ? 'checkmark-circle' : tone === 'warn' ? 'alert-circle' : 'information-circle-outline';
  return (
    <View style={s.note}>
      <Ionicons name={icon} size={15} color={color} style={{ marginTop: 1 }} />
      <Text style={[s.noteText, { color: tone === 'muted' ? c.textMuted : color }]}>{children}</Text>
    </View>
  );
}

// wide: a dialog's action. The buttons share the row equally at a full
// 50 pt height, so a dialog's choices read as real buttons in any language
// and either reading direction.
export function SmallButton({ label, onPress, icon, tone = 'neutral', disabled = false, accessibilityLabel, wide = false }: { label: string; onPress: () => void; icon?: IconName; tone?: 'neutral' | 'mint' | 'danger'; disabled?: boolean; accessibilityLabel?: string; wide?: boolean }) {
  const c = useTheme();
  const s = useStyles();
  // The mint tone speaks the app's green accent at its mid, readable grade
  // (accents.mint), like the lime era's quiet green buttons.
  const color = tone === 'mint' ? accents.mint : tone === 'danger' ? c.red : c.text;
  return (
    <PressScale
      onPress={onPress}
      disabled={disabled}
      // A clear press: the button dips (6%) and dims while held, like the
      // app's other buttons, so a tap always visibly registers.
      scaleTo={0.94}
      pressedStyle={{ opacity: 0.8 }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      aria-disabled={disabled}
      style={[
        s.button,
        wide && s.buttonWide,
        tone === 'mint' && { borderColor: c.btnMintBorder, backgroundColor: c.btnMintBg },
        tone === 'danger' && { borderColor: c.btnDangerBorder, backgroundColor: c.btnDangerBg },
        disabled && s.chipDisabled,
      ]}
    >
      {/* A dialog's half-width action gives its words the room: no icon, and
          a long label (Russian, Romanian) may take a second line. */}
      {icon && !wide && <Ionicons name={icon} size={16} color={color} />}
      <Text style={[s.buttonText, wide && s.buttonTextWide, { color }]} numberOfLines={wide ? 2 : 1}>{label}</Text>
    </PressScale>
  );
}

const useStyles = makeStyles((c) => ({
  section: { marginBottom: 24 },
  // Section headings sit just above their card, slightly inset from its edge.
  sectionTitle: { color: c.textMuted, fontSize: 16, fontWeight: '600', letterSpacing: 0.1, marginBottom: 8, marginLeft: 6 },
  // The accordion's outer wrapper: opaque background, corner radius and (on
  // light) the soft floating shadow + Android elevation. NO overflow clipping
  // here - clipping belongs to the inner container, or the shadow is lost.
  cardOuter: {
    backgroundColor: c.surface,
    borderRadius: 20,
  },
  // The inner container: hairline border and rounded clipping of the rows,
  // presses and separators inside. Transparent - the outer holds the fill.
  cardInner: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.surfaceBorder,
    overflow: 'hidden',
  },
  // Separators start after the icon tile, aligned with the title text.
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: c.separator, marginLeft: 82 },
  rowWrap: { paddingHorizontal: 16, paddingVertical: 12 },
  pressable: { borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitleInline: { flex: 1, minWidth: 0 },
  rowTitle: { color: c.text, fontSize: 16.5, fontWeight: '600' },
  // Subtexts carry a breath of cyan (theme.textSub) instead of pure gray, so
  // the secondary line reads as part of the app's teal world.
  rowDesc: { color: c.textBody, fontSize: 14, marginTop: 2, lineHeight: 19 },
  // Capped so a long value (some languages run long) never squeezes the title.
  rowValue: { color: c.textMuted, fontSize: 15, fontWeight: '500', flexShrink: 1, maxWidth: '55%' },
  chevron: { marginLeft: 2, opacity: 0.75 },
  planHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  planCta: { height: 30, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  planCtaText: { fontSize: 13.5, fontWeight: '600' },
  planTrack: { height: 6, borderRadius: 3, backgroundColor: c.separator, overflow: 'hidden', marginTop: 12 },
  planFill: { height: 6, borderRadius: 3 },
  planFoot: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 8 },
  planCount: { color: c.textBody, fontSize: 13, fontWeight: '500', flexShrink: 1 },
  planReset: { color: c.textMuted, fontSize: 13, flexShrink: 0 },
  // Gentle press feedback: a whisper of tint behind the row (the scale-down
  // and opacity settle come from PressScale, timed like the rest).
  rowPressed: { backgroundColor: c === LIGHT ? 'rgba(102,135,125,0.10)' : 'rgba(255,255,255,0.05)' },
  below: { marginTop: 12, marginLeft: 66, gap: 10 },
  belowFull: { marginLeft: 0 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: c.surfaceBorder,
    backgroundColor: c.cardAlt,
  },
  chipDisabled: { opacity: 0.45 },
  chipText: { color: c.textMuted, fontSize: 13.5, fontWeight: '500' },
  // The selected chip is the solid selected-category lime, so its text (and
  // checkmark) carry the deep selected ink.
  chipTextOn: { color: c.scanInk, fontWeight: '600' },
  chipTextDisabled: { color: c.textMuted },
  optionList: { borderRadius: 16, borderWidth: 1, borderColor: c.surfaceBorder, backgroundColor: c.surface, overflow: 'hidden' },
  optionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: 16, gap: 12 },
  optionText: { color: c.text, fontSize: 15.5, fontWeight: '500', flex: 1 },
  // The picker sheet: a floating card anchored to the bottom of the screen.
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(3,7,9,0.5)' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 10,
    paddingTop: 6,
    ...(c === LIGHT ? CARD_SHADOW_LIFTED : null),
  },
  grabber: { width: 36, height: 4, borderRadius: 2, backgroundColor: c.separator, alignSelf: 'center', marginTop: 6 },
  sheetTitle: { color: c.textMuted, fontSize: 15, fontWeight: '600', textAlign: 'center', paddingVertical: 12 },
  sheetOptions: { borderRadius: 16, overflow: 'hidden' },
  sheetOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54, paddingHorizontal: 16, gap: 12 },
  sheetOptionText: { color: c.text, fontSize: 16.5, fontWeight: '500', flex: 1 },
  sheetOptionTextOn: { color: c.green, fontWeight: '600' },
  sheetOptionSub: { color: c.textMuted, fontSize: 13.5, marginTop: 2 },
  sheetCancel: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.surfaceBorder,
    backgroundColor: c.cardAlt,
    marginTop: 10,
    marginHorizontal: 6,
    marginBottom: 4,
  },
  sheetCancelText: { color: c.text, fontSize: 16, fontWeight: '600' },
  badge: { paddingHorizontal: 12, height: 27, borderRadius: 999, borderWidth: 1, borderColor: c.surfaceBorder, backgroundColor: c.cardAlt, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  badgeGreen: { borderColor: 'rgba(78,155,46,0.4)', backgroundColor: '#E2F5D2' },
  badgeAmber: { borderColor: 'rgba(222,154,43,0.4)', backgroundColor: '#FCF0D6' },
  badgeText: { color: c.textMuted, fontSize: 12.5, fontWeight: '600' },
  badgeTextGreen: { color: '#478A26' },
  badgeTextAmber: { color: '#8F6217' },
  note: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.surfaceBorder,
    backgroundColor: c.surface,
    ...(c === LIGHT ? { shadowColor: '#6B8073', shadowOpacity: 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } } : null),
  },
  buttonText: { fontSize: 14, fontWeight: '600' },
  buttonWide: { flex: 1, minHeight: 50, borderRadius: 14, justifyContent: 'center', paddingHorizontal: 12 },
  buttonTextWide: { fontSize: 16, lineHeight: 19, flexShrink: 1, textAlign: 'center' },
}));
