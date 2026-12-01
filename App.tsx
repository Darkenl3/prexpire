import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeScreen } from './src/screens/HomeScreen';
import { ItemsScreen } from './src/screens/ItemsScreen';
import { RemindersScreen } from './src/screens/RemindersScreen';
import { ScannerScreen } from './src/screens/ScannerScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import WelcomeScreen, { AllSetScreen, TryItScreen, type AllSetProduct } from './src/screens/WelcomeScreen';
import { AccountDeletedSheet, DeletionPendingSheet, SignInSheet } from './src/components/SignInSheet';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomNav, type TabId } from './src/components/HomeComponents';
import { ExpiryAlertLayer } from './src/components/ExpiryAlert';
import { CategoriesProvider, presetIcon, readCustomCategories, useCategories } from './src/categories';
import { CATEGORY_IDS, ItemsProvider, useItems, type CategoryId, type Item } from './src/items';
import { SettingsProvider, useSettings } from './src/settings';
import { AuthProvider, useAuth } from './src/auth';
import { planReminders, wasteRisk } from './src/reminderPlan';
import { nativeReminders, notificationStatus, requestNotificationPermission, scheduleReminders } from './src/platform/notifications';
import { SyncProvider } from './src/sync';
import { ProProvider, takeWelcomeOffer, useMonthlyAdds, usePro, useProLimits } from './src/pro';
import { Paywall } from './src/components/Paywall';
import { UpdateNotice, checkForUpdate, maybeAskForRating, noteAppUsed } from './src/appStore';
import { ShoppingProvider } from './src/shopping';
import { LIGHT, ThemeProvider, useTheme } from './src/theme';
import { noteScan } from './src/scanCounts';
import { scanOpens } from './src/scanOpens';
import { needingAttention, dayOrderForFormat, warningFor } from './src/preferences';
import { daysUntil } from './src/scanner/dateParser';
import { categoryArt } from './src/components/ResultSheet';
import { buildWidgetReport } from './src/widgetReport';
import { useLayout } from './src/layout';
import { dayOrderForRegion, parseExpiry } from './src/scanner/dateParser';
import type { Detection } from './src/scanner/useExpiryScanner';

import { currentTable, intlLocale, isRTL, tr } from './src/i18n';
import shellStrings from './src/locales/shell-strings.json';
type Route = { tab: TabId; category?: CategoryId; shopping?: boolean; settingsPage?: 'categories' | 'signin' } | { tab: 'scan'; manual?: boolean };

const TABS: TabId[] = ['home', 'items', 'reminders', 'settings'];
const WEB = Platform.OS === 'web';

// iOS zooms the page into a text field when it's tapped (and leaves it
// zoomed). maximum-scale=1 stops that focus zoom; iOS still lets people pinch
// to zoom, so it costs no accessibility.
if (WEB && typeof document !== 'undefined') {
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta && !/maximum-scale/.test(meta.getAttribute('content') ?? '')) {
    meta.setAttribute('content', `${meta.getAttribute('content')}, maximum-scale=1, viewport-fit=cover`);
  }
}

// Set once the get-started screen has been answered (or skipped because the
// person already had items), so it shows on a fresh install only.
const WELCOME_KEY = 'prexpire.welcomed.v1';

// On the web the open tab is kept in the address (#settings), so a refresh stays on it.
// The Shopping List is a VIEW of the Lists tab (#items/shopping), and the
// retired #shop tab still lands there so old bookmarks keep working.
function routeFromHash(): Route {
  if (!WEB || typeof window === 'undefined') return { tab: 'home' };
  const [tab, second] = window.location.hash.replace(/^#\/?/, '').split('/');
  if (tab === 'shop') return { tab: 'items', shopping: true };
  if (!TABS.includes(tab as TabId)) return { tab: 'home' };
  if (tab === 'items' && second === 'shopping') return { tab: 'items', shopping: true };
  // Custom categories are read synchronously here: the hash is parsed in a
  // state initialiser, before any context exists.
  const known = CATEGORY_IDS.includes(second) || readCustomCategories().some((c) => c.id === second);
  return { tab: tab as TabId, category: known ? (second as CategoryId) : undefined };
}

function writeHash(route: Route) {
  if (!WEB || typeof window === 'undefined' || route.tab === 'scan') return;
  let hash = route.tab === 'home' ? '' : `#${route.tab}`;
  if (route.tab === 'items' && route.shopping) hash = '#items/shopping';
  else if ('category' in route && route.category) hash += `/${route.category}`;
  try {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
  } catch {
    // Sandboxed frames can refuse history changes; the tab still opens.
  }
}

// Keyboard focus rings for the web build (react-native-web leaves them to the
// browser). The ring follows the active theme: the bright lime on the dark
// page, the deep readable green on the light one. Text fields are NOT ringed:
// each one sits inside its own rounded box, which turns lime itself while the
// field is active — a browser ring on top drew a second, inner box.
function useFocusStyles() {
  const t = useTheme();
  useEffect(() => {
    if (!WEB || typeof document === 'undefined') return;
    const ring = t === LIGHT ? t.green : t.mint;
    const style = document.createElement('style');
    style.textContent =
      '[role=button]:focus-visible,[role=radio]:focus-visible,[role=switch]:focus-visible,[role=tab]:focus-visible,[role=link]:focus-visible{outline:2px solid ' +
      ring +
      ';outline-offset:2px;border-radius:10px}' +
      'input,input:focus,input:focus-visible,textarea,textarea:focus,textarea:focus-visible{outline:none}';
    document.head.appendChild(style);
    return () => style.remove();
  }, [t]);
}

function Shell() {
  const insets = useSafeAreaInsets();
  const layout = useLayout();
  const { items, ready: itemsReady, defaultCategory, addItem, history } = useItems();
  // The App Store: remember the days the app is used (for a well-timed rating
  // request) and check for a newer version once a day.
  useEffect(() => {
    noteAppUsed();
    checkForUpdate();
  }, []);
  const { settings, formatDate } = useSettings();
  // The get-started screen: 'show' on a fresh install, 'done' once answered,
  // 'unknown' for the moment it takes to read storage. Anyone who already has
  // items is an existing user: marked done without ever seeing it.
  const [welcome, setWelcome] = useState<'unknown' | 'show' | 'try' | 'done'>('unknown');
  const [welcomeSignIn, setWelcomeSignIn] = useState(false);
  useEffect(() => {
    if (!itemsReady || welcome !== 'unknown') return;
    let cancelled = false;
    AsyncStorage.getItem(WELCOME_KEY)
      .then((seen) => {
        if (cancelled) return;
        if (seen || items.length > 0) {
          if (!seen) AsyncStorage.setItem(WELCOME_KEY, '1').catch(() => {});
          setWelcome('done');
        } else setWelcome('show');
      })
      .catch(() => !cancelled && setWelcome('done'));
    return () => {
      cancelled = true;
    };
  }, [itemsReady, items.length, welcome]);
  const { ids: categoryIds, all: allCategories, custom: customCategories, lookOf, nameOf: nameOfCategory } = useCategories();
  const { openPaywall, paywall } = usePro();
  const addedThisMonth = useMonthlyAdds();
  const { itemsLocked } = useProLimits(addedThisMonth, customCategories.length);
  // askNotifications false: the person chose to scan right away, so the
  // camera comes first; notifications are asked after their first product is
  // saved (the first-item effect below), when "we'll remind you" means
  // something.
  const finishWelcome = useCallback((askNotifications = true) => {
    setWelcome('done');
    AsyncStorage.setItem(WELCOME_KEY, '1').catch(() => {});
    return (async () => {
      // Reminders are the point of the app: iPhone's "Allow notifications?"
      // comes right as setup ends. Its answer is awaited, so nothing opens
      // underneath it.
      if (askNotifications && nativeReminders() && notificationStatus() === 'default') {
        try {
          localStorage.setItem('prexpire.notifAsked.v1', '1');
        } catch {}
        await new Promise((r) => setTimeout(r, 400));
        await requestNotificationPermission();
      }
      // Nothing else at setup: the Pro offer waits until they have a few
      // items (below), and the account invitation is the quiet "Back up your
      // items" card on Home, once there is something to back up.
    })();
  }, []);
  // The free plan is full: the shell's scan button opens the offer instead.
  useEffect(() => {
    const shell = WEB && typeof window !== 'undefined' ? (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView : undefined;
    try {
      shell?.postMessage?.(JSON.stringify({ type: 'scan-lock', locked: itemsLocked }));
    } catch {}
  }, [itemsLocked]);
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [lastTab, setLastTab] = useState<TabId>(route.tab === 'scan' ? 'home' : route.tab);
  // The Pro offer, once ever, at the end of onboarding (soft: it closes). A
  // person who skips the try-it step sees it right away; one who scans sees it
  // after their first product is saved, once the app has shown what it does.
  // After that the paywall only appears at the free limit or from Settings.
  const offerAfterFirstItem = useRef(false);
  // Skip path: the offer opens over the try-it screen (still onboarding, not
  // Home); closing it ends onboarding, then the account sheet once.
  const endOnboardingAfterPaywall = useRef(false);
  // The onboarding's last screen ("Your first reminder is set" after a scan,
  // "You're all set" otherwise). null: not showing.
  const [allSet, setAllSet] = useState<{ product: AllSetProduct | null } | null>(null);
  const allSetPending = useRef(false);
  // Last step of onboarding: once the offer is closed (or when none shows),
  // the account sheet opens once, so a new person doesn't forget to back up.
  // It closes with a swipe; the quiet Back up card on Home stays after.
  const { session } = useAuth();
  const signedIn = useRef(!!session);
  signedIn.current = !!session;
  const [askSignup, setAskSignup] = useState(false);
  const signupAfterOffer = useRef(false);
  const offerOnce = useCallback(() => {
    takeWelcomeOffer().then((offer) => {
      if (offer) {
        signupAfterOffer.current = true;
        setTimeout(() => openPaywall('welcome'), 350);
      } else if (!signedIn.current) setTimeout(() => setAskSignup(true), 500);
    });
  }, [openPaywall]);
  // Onboarding by scanning, but the camera was closed without saving: carry
  // on as if they had skipped (notifications, the offer, the account sheet).
  const itemCount = useRef(items.length);
  itemCount.current = items.length;
  const scannerClosedEmpty = useCallback(() => {
    if (!offerAfterFirstItem.current || itemCount.current > 0) return;
    offerAfterFirstItem.current = false;
    allSetPending.current = true;
    setAllSet({ product: null });
  }, [offerOnce]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const on = () => setTimeout(scannerClosedEmpty, 300);
    window.addEventListener('prexpire:scanner-closed', on);
    return () => window.removeEventListener('prexpire:scanner-closed', on);
  }, [scannerClosedEmpty]);
  useEffect(() => {
    if (paywall) return;
    if (endOnboardingAfterPaywall.current) {
      endOnboardingAfterPaywall.current = false;
      void finishWelcome(false);
      setAllSet(null);
      allSetPending.current = false;
    }
    if (!signupAfterOffer.current) return;
    signupAfterOffer.current = false;
    if (signedIn.current) return;
    const t = setTimeout(() => setAskSignup(true), 450);
    return () => clearTimeout(t);
  }, [paywall]);
  useEffect(() => {
    if (!offerAfterFirstItem.current || items.length === 0 || route.tab === 'scan' || paywall) return;
    offerAfterFirstItem.current = false;
    // Onboarding by scanning: the first product is in. End on its own screen.
    const first = [...items].sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? ''))[0];
    const days = daysUntil(first.expiresOn, new Date());
    allSetPending.current = true;
    const t = setTimeout(
      () =>
        setAllSet({
          product: {
            name: first.name,
            meta: `${nameOfCategory(first.category)} · ${formatDate(first.expiresOn, first.datePrecision)}`,
            days: days <= 0 ? tr("Today") : days === 1 ? tr("1 day") : tr("{0} days", [days]),
            image: first.image,
            art: categoryArt(first.category, 30),
          },
        }),
      700,
    );
    return () => clearTimeout(t);
  }, [items.length, route.tab, paywall]); // eslint-disable-line react-hooks/exhaustive-deps
  // The admin panel's count of scanner opens (see src/scanOpens.ts). Its own
  // listener, so nothing else the scanner's messages do can affect the count.
  const opens = useRef(scanOpens(() => noteScan('started'))).current;
  useEffect(() => {
    if (!WEB || typeof window === 'undefined') return;
    const left = () => opens.left();
    // Only the app sends these: 'manual' from the scanner's own button, and
    // the Pro offer in place of the scanner.
    const onShellNavigate = (event: Event) => {
      const to = (event as CustomEvent<{ to?: unknown }>).detail?.to;
      if (to === 'manual') opens.left();
      if (to === 'paywall:limit') opens.refused();
    };
    window.addEventListener('prexpire:scanner-closed', left);
    window.addEventListener('prexpire:native-scan', left);
    window.addEventListener('prexpire:navigate', onShellNavigate);
    return () => {
      window.removeEventListener('prexpire:scanner-closed', left);
      window.removeEventListener('prexpire:native-scan', left);
      window.removeEventListener('prexpire:navigate', onShellNavigate);
    };
  }, [opens]);
  const [notice, setNotice] = useState<string | null>(null);
  // A detection handed in by a native wrapper (see docs/native-shell.md).
  const [nativeScan, setNativeScan] = useState<Detection | null>(null);
  useFocusStyles();
  // Inside the Expo WebView shell, the website hides its own bottom nav: the shell
  // renders a native liquid-glass tab bar instead (the same look, real glass) and
  // drives this app's navigation through the 'prexpire:navigate' bridge below.
  const inShell = WEB && typeof window !== 'undefined' && !!(window as { ReactNativeWebView?: unknown }).ReactNativeWebView;

  // Native bridge: when this app runs inside a React Native WebView shell, the shell can
  // scan a label with its own native camera + OCR (Apple Vision / ML Kit - far stronger
  // than the in-browser reader) and hand us the text lines. We parse them with the same
  // date parser the camera path uses and open the save sheet pre-filled.
  //
  // The parser's preferred day/month order comes from the user's Date format
  // setting (dayOrderForFormat), so a shell scan reads ambiguous dates exactly
  // like the in-app scanner does. The listener re-subscribes when the setting
  // changes, so it never parses with a stale format.
  useEffect(() => {
    if (!WEB || typeof window === 'undefined') return;
    const onNativeScan = (event: Event) => {
      const detail = (event as CustomEvent<{ lines?: unknown }>).detail;
      const lines = Array.isArray(detail?.lines) ? detail.lines.filter((l): l is string => typeof l === 'string') : [];
      if (!lines.length) return;
      const region = typeof navigator !== 'undefined' ? navigator.language.split('-')[1] : undefined;
      const result = parseExpiry(lines, { today: new Date(), preferredOrder: dayOrderForFormat(settings.dateFormat, dayOrderForRegion(region)) });
      if (result.kind !== 'found') return;
      setNativeScan(result);
      setRoute({ tab: 'scan' });
    };
    window.addEventListener('prexpire:native-scan', onNativeScan);
    return () => window.removeEventListener('prexpire:native-scan', onNativeScan);
  }, [settings.dateFormat]);

  // The live category list, reported to the native shell so its scanner result
  // panel shows the same folders this app uses (the built-ins the user keeps,
  // plus custom folders with their Ionicons glyph for the panel's chips).
  const shellCategories = useMemo(() => {
    const iconById = new Map(customCategories.map((c) => [c.id, c.icon] as const));
    // The iPhone scanner's chips draw outline glyphs: picture-only names
    // (apple, capsule, pump, jar) leave it to the scanner's own glyph.
    const glyph = (icon?: string) => (icon && icon.endsWith('-outline') ? icon : undefined);
    return allCategories.map((c) => ({ id: c.id, name: c.name, icon: glyph(iconById.get(c.id) ?? lookOf(c.id).icon) }));
  }, [allCategories, customCategories, lookOf]);
  useEffect(() => {
    if (!inShell || typeof window === 'undefined') return;
    const shell = (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView;
    if (!shell?.postMessage) return;
    try {
      shell.postMessage(JSON.stringify({ type: 'categories', categories: shellCategories }));
    } catch {
      // The shell went away; the next change reports again.
    }
  }, [inShell, shellCategories]);

  // The iPhone home-screen widgets: the shell gets the raw facts whenever
  // items, history or categories change (src/widgetReport.ts).
  useEffect(() => {
    if (!inShell || !itemsReady || typeof window === 'undefined') return;
    const w = window as { __prexpireWidgets?: number; ReactNativeWebView?: { postMessage?: (data: string) => void } };
    if (!w.__prexpireWidgets || !w.ReactNativeWebView?.postMessage) return;
    const t = setTimeout(() => {
      const iconById = new Map(customCategories.map((c) => [c.id, c.icon] as const));
      const report = buildWidgetReport(
        items,
        history,
        (category) => warningFor(settings, category),
        (category) => iconById.get(category) ?? lookOf(category).icon ?? presetIcon(category) ?? 'folder-outline',
        new Date(),
      );
      try {
        w.ReactNativeWebView?.postMessage?.(JSON.stringify({ type: 'widgets', report }));
      } catch {
        // The shell went away; the next change reports again.
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [inShell, itemsReady, items, history, settings, customCategories, lookOf]);

  // The Date format setting, reported so the shell's scanner reads ambiguous
  // numeric dates (03/04/2026) in the order the user chose — and its result
  // panel preselects that reading instead of asking which day/month order it
  // is. Sent on mount (as soon as settings load) and on every change.
  useEffect(() => {
    if (!inShell || typeof window === 'undefined') return;
    const shell = (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView;
    if (!shell?.postMessage) return;
    try {
      shell.postMessage(JSON.stringify({ type: 'date-format', format: settings.dateFormat }));
    } catch {
      // The shell went away; the next change reports again.
    }
  }, [inShell, settings.dateFormat]);

  // The app's language, reported once so the shell's native scanner speaks it
  // too: only the scanner's own texts (src/locales/shell-strings.json), in
  // the chosen language. Changing the language reloads the page, which sends
  // it again.
  useEffect(() => {
    if (!inShell || typeof window === 'undefined') return;
    const shell = (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView;
    if (!shell?.postMessage) return;
    const all = currentTable();
    const table: Record<string, string> = {};
    for (const k of shellStrings as string[]) if (all[k] != null) table[k] = all[k];
    try {
      shell.postMessage(JSON.stringify({ type: 'language', rtl: isRTL(), locale: intlLocale(), table }));
    } catch {
      // The shell went away; the next load reports again.
    }
  }, [inShell]);

  // The Scanning Line Animation setting, reported so the shell's native
  // scanner hides or shows its moving sweep line exactly like the website's
  // own scanner does. Sent on mount and on every change; cosmetic only — the
  // shell's camera, barcode reading and date OCR are never affected by it.
  useEffect(() => {
    if (!inShell || typeof window === 'undefined') return;
    const shell = (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView;
    if (!shell?.postMessage) return;
    try {
      shell.postMessage(JSON.stringify({ type: 'scan-line', on: settings.scanLineAnimation !== false }));
    } catch {
      // The shell went away; the next change reports again.
    }
  }, [inShell, settings.scanLineAnimation]);

  // Native bridge, save path: the shell's scanner result panel saves directly
  // through this app's real pipeline (docs/native-shell.md). The shell
  // dispatches a prexpire:save event carrying a structured item plus a
  // requestId; this handler validates it, saves it, and replies over the
  // bridge so the panel can show "Added" or keep the user's edits after a
  // failure. RequestIds are idempotent, so a re-send can never double-save.
  const fallbackCategory = categoryIds.includes(defaultCategory) ? defaultCategory : (categoryIds[0] ?? defaultCategory);
  // Mirrors onSaved (with its 650 ms "Added" beat, so the home toast runs
  // its full length exactly like the app's own save flow): the notice and
  // route the app's own save flow shows, so a bridge save feels identical.
  const savedFromShell = useCallback(
    (item: Item) => {
      maybeAskForRating(items.length + 1 + history.length);
      setNativeScan(null);
      setTimeout(
        () => {
          setNotice(tr("{0} added · expires {1}", [item.name, formatDate(item.expiresOn, item.datePrecision)]));
          setRoute({ tab: 'home' });
          setLastTab('home');
        },
        650,
      );
    },
    [formatDate, items.length, history.length],
  );
  // Completed save request ids, kept across listener re-subscriptions so a
  // re-delivered event can never save twice.
  const handledSaves = useRef(new Set<string>());
  useEffect(() => {
    if (!WEB || typeof window === 'undefined') return;
    const handled = handledSaves.current;
    const onSave = (event: Event) => {
      const detail = (event as CustomEvent<{ requestId?: unknown; name?: unknown; category?: unknown; barcode?: unknown; image?: unknown; dateIso?: unknown; datePrecision?: unknown }>).detail ?? {};
      if (typeof detail.requestId !== 'string') return;
      const requestId = detail.requestId;
      const reply = (ok: boolean, error?: string) => {
        const shell = (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView;
        if (!shell?.postMessage) return;
        try {
          shell.postMessage(JSON.stringify({ type: 'save-result', requestId, ok, error }));
        } catch {
          // The shell went away; nothing to answer.
        }
      };
      if (handled.has(requestId)) return reply(true); // already completed: confirm, never duplicate
      const name = typeof detail.name === 'string' ? detail.name.trim().slice(0, 80) : '';
      const dateIso = typeof detail.dateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(detail.dateIso) ? detail.dateIso : null;
      const datePrecision = detail.datePrecision === 'month' ? ('month' as const) : ('day' as const);
      const barcode = typeof detail.barcode === 'string' && /^\d{6,14}$/.test(detail.barcode) ? detail.barcode : undefined;
      // The product photo the shell's scanner retrieved (an https URL from the
      // barcode databases; a data URI would be fine too). Accepted only in the
      // forms items.tsx itself trusts, so nothing else can ride in as an image.
      const image =
        typeof detail.image === 'string' && detail.image.length <= 300000 && (/^data:image\//.test(detail.image) || /^https:\/\//.test(detail.image))
          ? detail.image
          : undefined;
      if (!name) return reply(false, tr("The product needs a name."));
      if (!dateIso) return reply(false, tr("The expiry date could not be read."));
      const wanted = typeof detail.category === 'string' && detail.category ? (detail.category as CategoryId) : null;
      const category = wanted && categoryIds.includes(wanted) ? wanted : fallbackCategory;
      handled.add(requestId);
      addItem({ name, category, expiresOn: dateIso, datePrecision, source: 'scan', ...(barcode ? { barcode } : {}), ...(image ? { image } : {}) })
        .then((item) => {
          noteScan('saved');
          savedFromShell(item);
          reply(true);
        })
        .catch(() => {
          handled.delete(requestId);
          reply(false, tr("Couldn't save the item. Please try again."));
        });
    };
    window.addEventListener('prexpire:save', onSave);
    return () => window.removeEventListener('prexpire:save', onSave);
  }, [addItem, categoryIds, fallbackCategory, savedFromShell]);

  useEffect(() => writeHash(route), [route]);

  // Expiry reminders, automatically: whenever items or reminder settings
  // change (and every time the app opens), the iPhone app gets the full plan
  // and reschedules. Permission is asked when setup ends (finishWelcome);
  // anyone who set up before that is asked once at their first item.
  // Categories you often throw away get an earlier heads-up (Waste stats).
  const risk = useMemo(() => {
    const nameById = new Map(allCategories.map((c) => [c.id, c.name] as const));
    return wasteRisk(history, items, (id) => nameById.get(id) ?? 'items');
  }, [history, items, allCategories]);
  useEffect(() => {
    if (!nativeReminders()) return;
    const t = setTimeout(() => scheduleReminders(planReminders(items, settings, new Date(), risk)), 800);
    return () => clearTimeout(t);
  }, [items, settings, risk]);
  useEffect(() => {
    if (!nativeReminders() || items.length === 0 || allSetPending.current) return;
    let asked = false;
    try {
      asked = localStorage.getItem('prexpire.notifAsked.v1') === '1';
      if (!asked) localStorage.setItem('prexpire.notifAsked.v1', '1');
    } catch {}
    if (asked || notificationStatus() !== 'default') return;
    // A moment after the save confirmation, then reschedule with permission.
    const t = setTimeout(() => {
      requestNotificationPermission().then((s) => {
        if (s === 'granted') scheduleReminders(planReminders(items, settings, new Date(), risk));
        // Onboarding by scanning: the one-time Pro offer follows the answer.
        if (offerAfterFirstItem.current) {
          offerAfterFirstItem.current = false;
          offerOnce();
        }
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [items.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const badge = useMemo(
    () => (settings.reminders ? needingAttention(items, settings).length : 0),
    [items, settings.reminders, settings.warningDays, settings.categoryWarning],
  );

  const onNavigate = useCallback(
    (to: string) => {
      // Settings -> Show the intro again: the welcome and Try-it screens
      // replay; nothing is deleted.
      if (to === 'onboarding') return setWelcome('show');
      if (to === 'paywall' || to.startsWith('paywall:')) return openPaywall(to === 'paywall:limit' ? 'limit' : 'settings');
      if ((to === 'scan' || to === 'manual') && itemsLocked) return openPaywall('limit');
      if (to === 'scan') {
        // Inside a native WebView shell (docs/native-shell.md) let the shell scan with its
        // native camera + OCR (Apple Vision / ML Kit). The shell hands the reading back
        // via the 'prexpire:native-scan' event; outside a shell this is a no-op.
        const shell = WEB && typeof window !== 'undefined' ? (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView : undefined;
        if (shell?.postMessage) {
          try {
            shell.postMessage(JSON.stringify({ type: 'scan' }));
            opens.asked();
            return;
          } catch {
            // Fall through to the in-app scanner.
          }
        }
        noteScan('started');
        return setRoute({ tab: 'scan' });
      }
      if (to === 'manual') {
        // Manual product entry: the save form without the camera (the user
        // types the product and its date instead of scanning a label).
        setNativeScan(null);
        return setRoute({ tab: 'scan', manual: true });
      }
      if (to.startsWith('tab:')) {
        const tab = to.slice(4);
        // The Shopping List is a view of the Lists tab: the tab:shop string
        // (the segmented control, the alert banner's button) opens it there.
        if (tab === 'shop') {
          setRoute({ tab: 'items', shopping: true });
          setLastTab('items');
          return;
        }
        if (TABS.includes(tab as TabId)) {
          setRoute({ tab: tab as TabId });
          setLastTab(tab as TabId);
        }
        return;
      }
      if (to.startsWith('settings:')) {
        // Home's Add-category tile opens Settings straight onto its category
        // page, so the user lands where the category list lives.
        if (to === 'settings:categories') {
          setRoute({ tab: 'settings', settingsPage: 'categories' });
          setLastTab('settings');
        }
        return;
      }
      if (to.startsWith('category:')) {
        const category = to.slice(9) as CategoryId;
        // Includes the user's custom categories (ids from the context).
        if (categoryIds.includes(category)) {
          setRoute({ tab: 'items', category });
          setLastTab('items');
        }
      }
    },
    [categoryIds, itemsLocked, openPaywall],
  );
  const closeScanner = useCallback(() => {
    setNativeScan(null);
    setRoute({ tab: lastTab });
    setTimeout(scannerClosedEmpty, 300);
  }, [lastTab, scannerClosedEmpty]);
  const onSaved = useCallback(
    (item: Item) => {
      maybeAskForRating(items.length + 1 + history.length);
      setNativeScan(null);
      setNotice(tr("{0} added · expires {1}", [item.name, formatDate(item.expiresOn, item.datePrecision)]));
      setRoute({ tab: 'home' });
      setLastTab('home');
    },
    [formatDate, items.length, history.length],
  );
  const clearNotice = useCallback(() => setNotice(null), []);

  // Native bridge: the shell's liquid-glass tab bar navigates this app exactly like
  // the web bottom nav does - it dispatches 'prexpire:navigate' events carrying
  // { to: 'tab:home' | 'tab:items' | 'scan' | ... }, which reuse onNavigate verbatim.
  useEffect(() => {
    if (!WEB || typeof window === 'undefined') return;
    const onShellNavigate = (event: Event) => {
      const detail = (event as CustomEvent<{ to?: unknown }>).detail;
      if (typeof detail?.to !== 'string') return;
      onNavigate(detail.to);
    };
    window.addEventListener('prexpire:navigate', onShellNavigate);
    return () => window.removeEventListener('prexpire:navigate', onShellNavigate);
  }, [onNavigate]);

  // Keep the shell's tab bar in sync: report the active tab whenever it
  // changes, so the shell can highlight its active tab. Counts are
  // deliberately NOT reported — the shell's bar shows no badges; the reminder
  // counter lives on the website's own header bell (visible in the WebView).
  // The shell hides its bar only while the scanner screen is open
  // (tab === 'scan'); scrolling never affects it, matching the web bottom nav.
  useEffect(() => {
    if (!WEB || typeof window === 'undefined') return;
    const shell = (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView;
    if (!shell?.postMessage) return;
    try {
      // While the get-started screen is up it reports the scanner route: the
      // one route on which the shell hides its glass tab bar and switches the
      // status bar to light text (the screen is dark green in both themes).
      // The Pro paywall does the same: it's full screen and dark in both
      // themes, so the shell's tab bar steps aside (any app build).
      shell.postMessage(JSON.stringify({ type: 'route', tab: welcome === 'show' || welcome === 'try' || allSet || paywall ? 'scan' : route.tab }));
    } catch {
      // The shell went away; navigation still works locally.
    }
  }, [route, welcome, allSet, paywall]);

  // First launch: one get-started screen, then straight into the app. Until
  // storage answers, a plain page (no flash of Home before it).
  if (welcome === 'unknown') return <View style={{ flex: 1 }} />;
  if (welcome === 'show')
    return (
      <>
        <WelcomeScreen onStart={() => setWelcome('try')} onSignIn={() => setWelcomeSignIn(true)} />
        {/* Sign-in opens ON the get-started screen: backing out (or cancelling
            Apple/Google) returns here; only a finished sign-in goes in. */}
        <SignInSheet
          visible={welcomeSignIn}
          onClose={() => setWelcomeSignIn(false)}
          onSignedIn={() => {
            setWelcomeSignIn(false);
            finishWelcome();
          }}
        />
      </>
    );

  // The second onboarding step: scan one real product now, or skip. The
  // notifications question comes first either way (finishWelcome), then the
  // scanner opens.
  if (allSet)
    return (
      <AllSetScreen
        product={allSet.product}
        onContinue={() => {
          void (async () => {
            // After a scan, the reminder is real: iPhone's notifications
            // question comes now, in context, from the person's own tap.
            if (allSet.product && nativeReminders() && notificationStatus() === 'default') {
              try {
                localStorage.setItem('prexpire.notifAsked.v1', '1');
              } catch {}
              await requestNotificationPermission();
            }
            const offer = await takeWelcomeOffer();
            if (offer) {
              // The offer closes the onboarding: it opens over this screen,
              // and closing it lands on Home with the account sheet.
              endOnboardingAfterPaywall.current = true;
              signupAfterOffer.current = true;
              openPaywall('welcome');
            } else {
              setAllSet(null);
              allSetPending.current = false;
              if (!signedIn.current) setTimeout(() => setAskSignup(true), 500);
            }
          })();
        }}
      />
    );

  if (welcome === 'try')
    return (
      <TryItScreen
        onScan={() => {
          offerAfterFirstItem.current = true;
          // Notifications first, asked right here on the try-it screen (the
          // app doesn't jump to Home underneath), then straight to the camera.
          // Straight to the camera. Notifications are asked in context, right
          // after the first product is saved (Apple's guidance: ask when the
          // need is obvious), then the offer and the account sheet follow.
          void finishWelcome(false);
          onNavigate('scan');
        }}
        onSkip={() => {
          void finishWelcome(false);
          allSetPending.current = true;
          setAllSet({ product: null });
        }}
      />
    );

  // The scanner replaces the tabs (and the bottom nav) while open, so the camera
  // is only mounted, and only running, while the user is scanning. The manual
  // entry route opens the same screen with the form instead of the camera. The
  // key forces a fresh mount when the entry mode changes, so a scan route can
  // never reuse an instance whose props it should have picked up.
  if (route.tab === 'scan')
    return (
      <ScannerScreen
        key={route.manual ? 'manual' : 'scan'}
        onClose={closeScanner}
        onSaved={onSaved}
        initialDetection={nativeScan}
        initialManual={route.manual}
      />
    );

  const screen =
    route.tab === 'items' ? (
      // key: the shopping view and every category get a fresh mount, so a
      // view switch never reuses an instance whose props it should have
      // picked up (the filter starts on the arriving category, shopping
      // starts clean).
      <ItemsScreen key={route.shopping ? 'shopping' : (route.category ?? 'all')} badge={badge} category={route.category} shopping={route.shopping} onNavigate={onNavigate} />
    ) : route.tab === 'reminders' ? (
      <RemindersScreen badge={badge} onNavigate={onNavigate} />
    ) : route.tab === 'settings' ? (
      // key: arriving through settings:categories (Home's Add tile) remounts
      // Settings onto its category page; plain tab:settings opens the root.
      <SettingsScreen key={route.settingsPage ?? 'root'} initialPage={route.settingsPage} badge={badge} onNavigate={onNavigate} />
    ) : (
      <HomeScreen badge={badge} onNavigate={onNavigate} notice={notice} onNoticeDone={clearNotice} />
    );

  return (
    <>
      {/* The in-app expiry alert sits above whichever tab is open (and waits
          while the scanner covers the screen). Each screen reserves space for
          it, so it pushes content instead of covering it. */}
      <ExpiryAlertLayer onNavigate={onNavigate}>{screen}</ExpiryAlertLayer>
      <SignInSheet visible={askSignup && !session} onClose={() => setAskSignup(false)} onSignedIn={() => setAskSignup(false)} initialMode="signup" intro={KEEP_SAFE} />
      {!inShell && (
        <BottomNav
          active={route.tab}
          insets={insets}
          maxWidth={layout.mode === 'phone' ? 560 : 520}
          onTab={(id) => onNavigate(`tab:${id}`)}
          onScan={() => onNavigate('scan')}
        />
      )}
    </>
  );
}


const KEEP_SAFE = {
  title: tr("Keep your items safe"),
  text: tr("Without an account, your items live only on this phone. Create a free account and a lost, broken or new phone never loses them."),
};

// Themed chrome: the page background and the status-bar style follow the theme.
function ThemedApp() {
  const c = useTheme();
  const light = c === LIGHT;
  // The shell AROUND the app follows the theme too: on native, the root view
  // behind the app (what shows at launch and behind translucent areas) is
  // re-tinted through expo-system-ui, so Light mode never flashes dark and
  // Dark mode never flashes light; on the web, the page body and the browser's
  // theme-color bar wear the active page colour. Both themes' backgrounds are
  // covered: #030709 on dark, #F8FCFB on light.
  useEffect(() => {
    if (WEB) {
      if (typeof document === 'undefined') return;
      document.body.style.backgroundColor = c.bg;
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'theme-color');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', c.bg);
      return;
    }
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {
      // Not every device supports root background changes; the app still sets
      // its own View background below.
    });
  }, [c]);
  // Native bridge: report the resolved theme (the Dark/Light/System setting,
  // with 'system' already resolved by ThemeProvider) to the Expo shell. Inside
  // the shell's WebView the <StatusBar> below renders nothing — the shell owns
  // the REAL status bar — so this is what tells it to switch: dark text over
  // the light page, light text over the dark one. Sent on mount and on every
  // change; outside a shell there is nothing to report to.
  useEffect(() => {
    if (!WEB || typeof window === 'undefined') return;
    const shell = (window as { ReactNativeWebView?: { postMessage?: (data: string) => void } }).ReactNativeWebView;
    if (!shell?.postMessage) return;
    try {
      shell.postMessage(JSON.stringify({ type: 'theme', theme: light ? 'light' : 'dark' }));
    } catch {
      // The shell went away; the next change reports again.
    }
  }, [light]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* expo-status-bar's "style" is the CONTENT colour: light text on the
          dark theme, dark text on the light one. */}
      <StatusBar style={light ? 'dark' : 'light'} />
      <Shell />
      {/* Signed in to an account scheduled for deletion: restore it or leave. */}
      <DeletionPendingSheet />
      <AccountDeletedSheet />
      <UpdateNotice />
      <Paywall />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      {/* The account sits above the data: sync reads and writes the same
          storage the providers below use, and when changes from another
          phone arrive it bumps `generation`, so they reload from storage. */}
      <AuthProvider>
        <ProProvider>
        <SyncProvider>
          {(generation) => (
            <CategoriesProvider key={generation}>
              <SettingsProvider>
                <ItemsProvider>
                  <ShoppingProvider>
                    <ThemeProvider>
                      <ThemedApp />
                    </ThemeProvider>
                  </ShoppingProvider>
                </ItemsProvider>
              </SettingsProvider>
            </CategoriesProvider>
          )}
        </SyncProvider>
        </ProProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
