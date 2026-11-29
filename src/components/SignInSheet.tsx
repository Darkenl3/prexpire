import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheet } from './BottomSheet';
import { PressScale } from './Press';
import { makeStyles, useTheme, LIGHT } from '../theme';
import { MIN_PASSWORD, appleSignInAvailable, googleSignInAvailable, useAuth, type Outcome } from '../auth';
import { TurnstileFrame } from './TurnstileFrame';
import { useSync } from '../sync';
import { canRevokeApple, signsInWithApple } from '../appleRevoke';

import { tr, dirIcon, dateLocale } from '../i18n';
import { LegalDetail, type LegalDoc } from '../screens/SettingsScreen';
import legal from '../legal.json';
// Signing in, creating an account, and resetting a password, in one sheet.
// Every email carries a 6-digit code the person types here:
//
//   Create account   email + password  -> code ("confirm your email")  -> in
//   Sign in          email + password                                   -> in
//                    (unconfirmed account -> the confirm code step)
//   Forgot password  email -> code -> new password                      -> in
//   Email me a code  email -> code (passwordless, existing accounts)    -> in
//
// Apple and Google sign-in join the top of this sheet in the native build.

const EMAIL_OK = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const RESEND_AFTER = 30;

type Mode = 'signin' | 'signup';
type Step = 'start' | 'code' | 'forgot' | 'newpass' | 'login';
type Purpose = 'signup' | 'reset' | 'login';

// intro: replaces the opening line and title (the "keep your items safe"
// prompt after setup, the backup card on Home). Closing it is the usual
// swipe down or tap outside.
type Props = { visible: boolean; onClose: () => void; onSignedIn?: () => void; initialMode?: Mode; intro?: { title: string; text: string } };

const TITLES: Record<Step, string> = {
  start: '',
  code: tr("Check your email"),
  forgot: tr("Reset your password"),
  newpass: tr("Choose a new password"),
  login: tr("Sign in with a code"),
};

export function SignInSheet({ visible, onClose, onSignedIn, initialMode = 'signin', intro }: Props) {
  const c = useTheme();
  const s = useStyles();
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  // Terms or Privacy opened from the sign-up line: shown inside this sheet.
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [step, setStep] = useState<Step>('start');
  const [purpose, setPurpose] = useState<Purpose>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const codeRef = useRef<TextInput>(null);
  // Turnstile: a token is needed for every request that emails a code or
  // signs in, and each token is spent by one request.
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [captchaBroken, setCaptchaBroken] = useState(false);
  // The check only starts once the person goes for email (taps or fills a
  // field, or opens a code/reset step): Apple and Google sign-in never use a
  // token, so starting it on open only made checks that nobody verified.
  const [emailChosen, setEmailChosen] = useState(false);
  const chooseEmail = () => setEmailChosen(true);

  // Every opening starts fresh.
  useEffect(() => {
    if (!visible) return;
    setMode(initialMode);
    setStep('start');
    setEmailChosen(false);
    setPassword('');
    setCode('');
    setError(null);
    setBusy(false);
  }, [visible, initialMode]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const run = async (work: () => Promise<Outcome>): Promise<Outcome> => {
    setBusy(true);
    setError(null);
    const out = await work();
    setBusy(false);
    if (out.error) setError(out.error);
    return out;
  };
  // The same, for requests Turnstile protects: waits for a passed check,
  // spends the token, and asks the widget for the next one.
  const guarded = async (work: (token: string) => Promise<Outcome>): Promise<Outcome | null> => {
    if (!captcha) {
      setError(captchaBroken ? tr("The security check couldn't load. Check your connection, then try again.") : tr("One moment: the security check is still running."));
      return null;
    }
    const token = captcha;
    const out = await run(() => work(token));
    setResetKey((k) => k + 1);
    return out;
  };
  const goCode = (p: Purpose) => {
    setPurpose(p);
    setStep('code');
    setCode('');
    setWait(RESEND_AFTER);
    setTimeout(() => codeRef.current?.focus(), 250);
  };
  const done = () => {
    onSignedIn?.();
    onClose();
  };
  const emailOk = () => {
    if (EMAIL_OK.test(email.trim())) return true;
    setError(tr("Enter an email address like name@example.com."));
    return false;
  };

  const submitStart = async () => {
    if (!emailOk()) return;
    if (mode === 'signup') {
      if (password.length < MIN_PASSWORD) return setError(tr("Use at least {0} characters for your password.", [MIN_PASSWORD]));
      const out = await guarded((t) => auth.signUp(email, password, t));
      if (!out) return;
      if (!out.error) goCode('signup');
      else if (out.exists) setMode('signin');
      return;
    }
    if (!password) return setError(tr("Enter your password."));
    const out = await guarded((t) => auth.signIn(email, password, t));
    if (!out) return;
    if (!out.error) return done();
    if (out.unconfirmed) {
      // The account exists but was never confirmed: the code step, with a
      // new code one tap away (it needs a fresh security check).
      goCode('signup');
      setWait(0);
      setError(tr("This account isn't confirmed yet. Enter the code from your email, or send a new one."));
    }
  };

  const submitCode = async (value = code) => {
    if (!/^\d{6}$/.test(value)) return setError(tr("Enter the 6-digit code from the email."));
    if (purpose === 'signup') {
      const out = await run(() => auth.confirmSignUp(email, value));
      if (!out.error) done();
    } else if (purpose === 'reset') {
      const out = await run(() => auth.verifyResetCode(email, value));
      if (!out.error) {
        setPassword('');
        setStep('newpass');
      }
    } else {
      const out = await run(() => auth.verifyLoginCode(email, value));
      if (!out.error) done();
    }
  };

  const resend = async () => {
    if (wait > 0 || busy) return;
    const out = await guarded((t) =>
      purpose === 'signup' ? auth.resendConfirmation(email, t) : purpose === 'reset' ? auth.sendResetCode(email, t) : auth.sendLoginCode(email, t),
    );
    if (out && !out.error) setWait(RESEND_AFTER);
  };

  const submitForgot = async () => {
    if (!emailOk()) return;
    const out = await guarded((t) => auth.sendResetCode(email, t));
    if (out && !out.error) goCode('reset');
  };

  const submitLogin = async () => {
    if (!emailOk()) return;
    const out = await guarded((t) => auth.sendLoginCode(email, t));
    if (out && !out.error) goCode('login');
  };

  const submitNewPassword = async () => {
    if (password.length < MIN_PASSWORD) return setError(tr("Use at least {0} characters for your password.", [MIN_PASSWORD]));
    const out = await run(() => auth.setPassword(password));
    if (!out.error) done();
  };

  const clear = () => error && setError(null);

  const emailField = (onSubmit: () => void) => (
    <TextInput
      value={email}
      onChangeText={(v) => {
        setEmail(v);
        chooseEmail();
        clear();
      }}
      onFocus={chooseEmail}
      onSubmitEditing={onSubmit}
      placeholder="you@example.com"
      placeholderTextColor={c.textMuted}
      keyboardType="email-address"
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="email"
      textContentType={mode === 'signup' ? 'emailAddress' : 'username'}
      inputMode="email"
      returnKeyType="next"
      accessibilityLabel={tr("Email address")}
      style={[s.input, error && !password ? s.inputBad : null]}
    />
  );

  const passwordField = (onSubmit: () => void, isNew: boolean) => (
    <View>
      <TextInput
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          chooseEmail();
          clear();
        }}
        onFocus={chooseEmail}
        onSubmitEditing={onSubmit}
        placeholder={isNew ? tr("New password, {0}+ characters", [MIN_PASSWORD]) : tr("Password")}
        placeholderTextColor={c.textMuted}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        textContentType={isNew ? 'newPassword' : 'password'}
        returnKeyType="go"
        accessibilityLabel={isNew ? tr("New password") : tr("Password")}
        style={[s.input, { paddingRight: 52 }]}
      />
      <PressScale
        onPress={() => setShowPassword((v) => !v)}
        scaleTo={0.9}
        accessibilityRole="button"
        accessibilityLabel={showPassword ? tr("Hide password") : tr("Show password")}
        style={s.eye}
      >
        <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.textMuted} />
      </PressScale>
    </View>
  );

  const primary = (label: string, onPress: () => void) => (
    <PressScale onPress={busy ? () => {} : onPress} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={label} style={[s.primary, busy && { opacity: 0.7 }]}>
      {busy ? <ActivityIndicator color={c.scanInk} /> : <Text style={s.primaryText}>{label}</Text>}
    </PressScale>
  );

  // Pasting the code from the email. The six boxes sit over an invisible
  // field, so iOS's own long-press Paste is hard to reach: this reads the
  // clipboard directly (iOS shows its small "Paste" bubble to allow it).
  const pasteCode = async () => {
    let text = '';
    try {
      text = (await navigator.clipboard?.readText?.()) ?? '';
    } catch {
      text = '';
    }
    const digits = (text.match(/d{6}/)?.[0] ?? text.replace(/D/g, '')).slice(0, 6);
    if (digits.length !== 6) {
      setError(tr("There's no 6-digit code to paste. Copy the code from the email, then tap Paste code."));
      codeRef.current?.focus();
      return;
    }
    setCode(digits);
    clear();
    submitCode(digits);
  };

  const link = (label: string, onPress: () => void, strong = false) => (
    <PressScale onPress={onPress} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={label} style={s.linkBtn}>
      <Text style={[s.link, strong && { color: c.green, fontWeight: '600' }]}>{label}</Text>
    </PressScale>
  );

  const errorLine = error ? (
    <Text style={s.error} accessibilityLiveRegion="polite">
      {error}
    </Text>
  ) : null;

  const back = (to: Step) => (
    <PressScale onPress={() => (setError(null), setStep(to))} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={tr("Back")} style={[s.linkBtn, { alignSelf: 'flex-start' }]}>
      <Ionicons name={dirIcon('arrow-back')} size={15} color={c.textMuted} />
      <Text style={s.link}>{tr("Back")}</Text>
    </PressScale>
  );

  // The security check sits right above the button it protects, so the
  // sheet reads top to bottom: details, check, action.
  const check = visible && (emailChosen || step !== 'start') ? (
    <TurnstileFrame
      resetKey={resetKey}
      onToken={(t) => {
        setCaptcha(t);
        if (t) setCaptchaBroken(false);
      }}
      onError={() => setCaptchaBroken(true)}
    />
  ) : null;

  // Sign in with Apple and Google (inside the iPhone app), first, as Apple
  // asks: the same buttons whether signing in or creating an account. Each
  // shows only in builds that support it.
  const viaProvider = async (run: () => Promise<Outcome>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const out = await run();
    setBusy(false);
    if (!out.error) return done();
    if (out.error !== 'canceled') setError(out.error);
  };
  const hasApple = appleSignInAvailable();
  const hasGoogle = googleSignInAvailable();
  const apple = hasApple || hasGoogle ? (
    <>
      {hasApple ? (
        <PressScale
          onPress={() => viaProvider(auth.signInWithApple)}
          scaleTo={0.97}
          accessibilityRole="button"
          accessibilityLabel={tr("Continue with Apple")}
          style={[s.apple, { backgroundColor: c === LIGHT ? '#000' : '#fff' }]}
        >
          <Ionicons name="logo-apple" size={20} color={c === LIGHT ? '#fff' : '#000'} />
          <Text style={[s.appleText, { color: c === LIGHT ? '#fff' : '#000' }]}>{tr("Continue with Apple")}</Text>
        </PressScale>
      ) : null}
      {hasGoogle ? (
        <PressScale
          onPress={() => viaProvider(auth.signInWithGoogle)}
          scaleTo={0.97}
          accessibilityRole="button"
          accessibilityLabel={tr("Continue with Google")}
          style={[s.apple, s.google]}
        >
          <Ionicons name="logo-google" size={18} color={c.text} />
          <Text style={[s.appleText, { color: c.text }]}>{tr("Continue with Google")}</Text>
        </PressScale>
      ) : null}
      <View style={s.orRow}>
        <View style={s.orLine} />
        <Text style={s.orText}>{tr("or with email")}</Text>
        <View style={s.orLine} />
      </View>
    </>
  ) : null;

  let body: ReactNode;
  if (step === 'start') {
    body = (
      <View style={s.body}>
        {apple}
        <Text style={s.lede}>
          {intro && mode === 'signup' ? intro.text : mode === 'signup' ? tr("Optional. An account keeps a copy of your items. We'll email you a code to confirm it.") : tr("Your items stay on this phone either way.")}
        </Text>
        {emailField(submitStart)}
        {passwordField(submitStart, mode === 'signup')}
        {mode === 'signin' ? (
          <View style={[s.row, { marginTop: -4 }]}>
            {link(tr("Forgot password?"), () => (setError(null), setStep('forgot')))}
            {link(tr("Email me a code instead"), () => (setError(null), setStep('login')))}
          </View>
        ) : null}
        {errorLine}
        {check}
        {primary(mode === 'signup' ? tr("Create account") : tr("Sign in"), submitStart)}
        {mode === 'signup' ? <AgreeLine onOpen={setLegalDoc} /> : null}
        <View style={s.switchRow}>
          <Text style={s.switchText}>{mode === 'signin' ? tr("New to Prexpire?") : tr("Already have an account?")}</Text>
          {link(mode === 'signin' ? tr("Create an account") : tr("Sign in"), () => (setError(null), setPassword(''), setMode(mode === 'signin' ? 'signup' : 'signin')), true)}
        </View>
      </View>
    );
  } else if (step === 'code') {
    const what = purpose === 'signup' ? tr("to confirm your account") : purpose === 'reset' ? tr("to reset your password") : tr("to sign in");
    body = (
      <View style={s.body}>
        <Text style={s.lede}>
          {tr("Enter the 6-digit code we sent to")}{' '}<Text style={{ color: c.text, fontWeight: '600' }}>{email.trim()}</Text> {what}.
        </Text>
        {/* Six boxes over one invisible field: typing, pasting and iOS's
            "from Mail" code suggestion all go into the field, and the boxes
            show it digit by digit. */}
        <PressScale onPress={() => codeRef.current?.focus()} scaleTo={1} accessibilityRole="none" style={s.boxes}>
          {Array.from({ length: 6 }, (_, i) => {
            const active = i === Math.min(code.length, 5) && !busy;
            return (
              <View key={i} style={[s.box, active && s.boxActive, error ? s.boxBad : null, code[i] ? s.boxFilled : null]}>
                <Text style={s.boxDigit}>{code[i] ?? ''}</Text>
              </View>
            );
          })}
          <TextInput
            ref={codeRef}
            value={code}
            onChangeText={(v) => {
              const digits = v.replace(/\D/g, '').slice(0, 6);
              setCode(digits);
              clear();
              if (digits.length === 6) submitCode(digits);
            }}
            keyboardType="number-pad"
            inputMode="numeric"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            caretHidden
            accessibilityLabel={tr("6-digit code")}
            style={s.hiddenInput}
          />
        </PressScale>
        <PressScale onPress={pasteCode} scaleTo={0.94} accessibilityRole="button" accessibilityLabel={tr("Paste code")} style={[s.linkBtn, { alignSelf: 'center', marginTop: -4 }]}>
          <Ionicons name="clipboard-outline" size={15} color={c.green} />
          <Text style={[s.link, { color: c.green, fontWeight: '600' }]}>{tr("Paste code")}</Text>
        </PressScale>
        {errorLine}
        {primary(purpose === 'reset' ? tr("Check code") : purpose === 'signup' ? tr("Confirm account") : tr("Sign in"), () => submitCode())}
        <View style={s.row}>
          {back(purpose === 'reset' ? 'forgot' : purpose === 'login' ? 'login' : 'start')}
          {link(wait > 0 ? tr("New code in {0}s", [wait]) : tr("Send a new code"), resend, wait <= 0)}
        </View>
        {wait <= 0 ? check : null}
        <Text style={s.fine}>{tr("Can't find it? Check your spam folder.")}</Text>
      </View>
    );
  } else if (step === 'forgot') {
    body = (
      <View style={s.body}>
        <Text style={s.lede}>{tr("Enter your account's email. We'll send a code so you can choose a new password.")}</Text>
        {emailField(submitForgot)}
        {errorLine}
        {check}
        {primary(tr("Email me a reset code"), submitForgot)}
        {back('start')}
      </View>
    );
  } else if (step === 'login') {
    body = (
      <View style={s.body}>
        <Text style={s.lede}>{tr("No password needed. We'll email you a code to sign in to your account.")}</Text>
        {emailField(submitLogin)}
        {errorLine}
        {check}
        {primary(tr("Email me a code"), submitLogin)}
        {back('start')}
      </View>
    );
  } else {
    body = (
      <View style={s.body}>
        <Text style={s.lede}>{tr("Code accepted. Choose the new password for")}{' '}{email.trim()}.</Text>
        {passwordField(submitNewPassword, true)}
        {errorLine}
        {primary(tr("Save new password"), submitNewPassword)}
      </View>
    );
  }

  const title = legalDoc
    ? legalDoc === 'privacy'
      ? tr("Privacy Policy")
      : tr("Terms of Use")
    : step === 'start'
      ? mode === 'signup'
        ? (intro?.title ?? tr("Create your account"))
        : tr("Welcome back")
      : TITLES[step];
  return (
    <BottomSheet visible={visible} onClose={legalDoc ? () => setLegalDoc(null) : onClose} title={title} scrollable maxWidth={460}>
      {legalDoc ? (
        <View>
          <PressScale onPress={() => setLegalDoc(null)} scaleTo={0.96} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr("Go back")} style={s.legalBack}>
            <Ionicons name={dirIcon('chevron-back')} size={18} color={c.green} />
            <Text style={[s.legalBackText, { color: c.green }]}>{tr("Back")}</Text>
          </PressScale>
          <LegalDetail doc={(legalDoc === 'privacy' ? legal.privacy : legal.terms) as LegalDoc} />
        </View>
      ) : (
        body
      )}
    </BottomSheet>
  );
}

// "By creating an account you agree to the Terms and Privacy Policy." with
// both names tappable. The names are found inside the translated sentence
// (each language keeps its own grammar); if a language bends them out of
// recognition, two small links follow the sentence instead.
function AgreeLine({ onOpen }: { onOpen: (doc: 'terms' | 'privacy') => void }) {
  const c = useTheme();
  const s = useStyles();
  const sentence = tr("By creating an account you agree to the Terms and Privacy Policy.");
  const names: { doc: 'terms' | 'privacy'; word: string }[] = [
    { doc: 'terms', word: tr("Terms") },
    { doc: 'privacy', word: tr("Privacy Policy") },
  ];
  const found = names
    .map((n) => ({ ...n, at: sentence.toLocaleLowerCase().indexOf(n.word.toLocaleLowerCase()) }))
    .filter((n) => n.at >= 0)
    .sort((a, b) => a.at - b.at);
  const link = { color: c.green, fontWeight: '600' as const };
  if (found.length === 2 && found[0].at + found[0].word.length <= found[1].at) {
    const parts: ReactNode[] = [];
    let i = 0;
    found.forEach((n) => {
      parts.push(sentence.slice(i, n.at));
      parts.push(
        <Text key={n.doc} style={link} onPress={() => onOpen(n.doc)} accessibilityRole="link">
          {sentence.slice(n.at, n.at + n.word.length)}
        </Text>,
      );
      i = n.at + n.word.length;
    });
    parts.push(sentence.slice(i));
    return <Text style={s.fine}>{parts}</Text>;
  }
  return (
    <Text style={s.fine}>
      {sentence}{' '}
      <Text style={link} onPress={() => onOpen('terms')} accessibilityRole="link">
        {tr("Terms of Use")}
      </Text>
      {' · '}
      <Text style={link} onPress={() => onOpen('privacy')} accessibilityRole="link">
        {tr("Privacy Policy")}
      </Text>
    </Text>
  );
}

// Deleting the account (Settings → Account). Apple requires that an app which
// creates accounts lets people delete them inside the app. The items on this
// phone stay; the account and its online copy are removed for good.
export function DeleteAccountSheet({ visible, onClose, onDeleted }: { visible: boolean; onClose: () => void; onDeleted: () => void }) {
  const c = useTheme();
  const s = useStyles();
  const { deleteAccount } = useSync();
  const { session } = useAuth();
  const apple = signsInWithApple(session) && canRevokeApple();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (visible) setError(null);
  }, [visible]);
  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const problem = await deleteAccount();
    setBusy(false);
    if (problem) return setError(problem);
    onClose();
    onDeleted();
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={tr("Delete your account?")} scrollable={false} maxWidth={460}>
      <View style={s.body}>
        <Text style={s.lede}>
          {tr("Your account and everything saved in it (items, shopping list, categories) will be deleted for good after 30 days.")}</Text>
        <Text style={s.lede}>
          {tr("You'll be signed out and your items are removed from this phone. Changed your mind? Sign back in within 30 days to restore it.")}</Text>
        {apple ? <Text style={s.lede}>{tr("Apple asks you to confirm once, so Prexpire is also removed from the apps using your Apple ID.")}</Text> : null}
        {error ? <Text style={s.error}>{error}</Text> : null}
        <PressScale onPress={remove} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={tr("Delete account")} style={[s.primary, { backgroundColor: c.red }, busy && { opacity: 0.7 }]}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={[s.primaryText, { color: '#fff' }]}>{tr("Delete account")}</Text>}
        </PressScale>
        <PressScale onPress={onClose} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={tr("Keep my account")} style={[s.linkBtn, { alignSelf: 'center' }]}>
          <Text style={[s.link, { fontWeight: '600', color: c.text }]}>{tr("Keep my account")}</Text>
        </PressScale>
      </View>
    </BottomSheet>
  );
}

// Shown on signing in to an account that is scheduled for deletion (from the
// app or from app.prexpire.com/delete-account). It can't be swiped away: the
// person restores the account or leaves it to be deleted (and is signed out).
export function DeletionPendingSheet() {
  const c = useTheme();
  const s = useStyles();
  const { pendingDeletion, restoreAccount, keepDeleted } = useSync();
  const [busy, setBusy] = useState<'restore' | 'keep' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const when = pendingDeletion ? new Date(pendingDeletion) : null;
  const days = when ? Math.max(0, Math.ceil((when.getTime() - Date.now()) / 86_400_000)) : 0;
  const date = when ? when.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const restore = async () => {
    if (busy) return;
    setBusy('restore');
    setError(null);
    const problem = await restoreAccount();
    setBusy(null);
    if (problem) setError(problem);
  };
  const keep = async () => {
    if (busy) return;
    setBusy('keep');
    await keepDeleted();
    setBusy(null);
  };
  return (
    <BottomSheet visible={!!pendingDeletion} onClose={() => {}} locked title={tr("Your account is being deleted")} scrollable={false} maxWidth={460}>
      <View style={s.body}>
        <Text style={s.lede}>
          {days <= 1 ? tr("It will be deleted for good tomorrow") : tr("It will be deleted for good in {0} days", [days])}{tr(", on")}{' '}{date}{tr(", with everything saved in it.")}</Text>
        <Text style={s.lede}>{tr("Restore it to keep using your account and get your items back.")}</Text>
        {error ? <Text style={s.error}>{error}</Text> : null}
        <PressScale onPress={restore} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={tr("Restore my account")} style={[s.primary, busy === 'restore' && { opacity: 0.7 }]}>
          {busy === 'restore' ? <ActivityIndicator color={c.scanInk} /> : <Text style={s.primaryText}>{tr("Restore my account")}</Text>}
        </PressScale>
        <PressScale onPress={keep} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={tr("Keep it deleted and sign out")} style={[s.linkBtn, { alignSelf: 'center' }]}>
          {busy === 'keep' ? <ActivityIndicator color={c.textMuted} /> : <Text style={[s.link, { fontWeight: '600', color: c.text }]}>{tr("Keep it deleted and sign out")}</Text>}
        </PressScale>
      </View>
    </BottomSheet>
  );
}

// The confirmation after deleting the account on this phone: it is signed
// out, and this says when the account goes for good and how to undo it.
export function AccountDeletedSheet() {
  const c = useTheme();
  const s = useStyles();
  const { deletedNotice, dismissDeletedNotice } = useSync();
  const date = deletedNotice ? new Date(deletedNotice).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return (
    <BottomSheet visible={!!deletedNotice} onClose={dismissDeletedNotice} title={tr("Account deleted")} scrollable={false} maxWidth={460}>
      <View style={s.body}>
        <View style={{ alignItems: 'center', paddingVertical: 4 }}>
          <Ionicons name="checkmark-circle" size={44} color={c.green} />
        </View>
        <Text style={[s.lede, { textAlign: 'center' }]}>
          {tr("You're signed out. Your account and everything in it will be deleted for good on")}{' '}
          <Text style={{ color: c.text, fontWeight: '600' }}>{date}</Text>.
        </Text>
        <Text style={[s.lede, { textAlign: 'center' }]}>{tr("Changed your mind? Sign in before then and choose Restore my account.")}</Text>
        <PressScale onPress={dismissDeletedNotice} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={tr("Back to Prexpire")} style={s.primary}>
          <Text style={s.primaryText}>{tr("Back to Prexpire")}</Text>
        </PressScale>
      </View>
    </BottomSheet>
  );
}

// Changing the password of the signed-in account (Settings → Account).
export function ChangePasswordSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useTheme();
  const s = useStyles();
  const { setPassword } = useAuth();
  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setValue('');
    setError(null);
    setSaved(false);
  }, [visible]);
  const save = async () => {
    if (value.length < MIN_PASSWORD) return setError(tr("Use at least {0} characters for your password.", [MIN_PASSWORD]));
    setBusy(true);
    setError(null);
    const out = await setPassword(value);
    setBusy(false);
    if (out.error) return setError(out.error);
    setSaved(true);
    setTimeout(onClose, 900);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={tr("Change password")} scrollable={false} maxWidth={460}>
      <View style={s.body}>
        <View>
          <TextInput
            value={value}
            onChangeText={(v) => {
              setValue(v);
              if (error) setError(null);
            }}
            onSubmitEditing={save}
            placeholder={tr("New password, {0}+ characters", [MIN_PASSWORD])}
            placeholderTextColor={c.textMuted}
            secureTextEntry={!show}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            accessibilityLabel={tr("New password")}
            style={[s.input, { paddingRight: 52 }, error ? s.inputBad : null]}
          />
          <PressScale onPress={() => setShow((v) => !v)} scaleTo={0.9} accessibilityRole="button" accessibilityLabel={show ? tr("Hide password") : tr("Show password")} style={s.eye}>
            <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.textMuted} />
          </PressScale>
        </View>
        {error ? <Text style={s.error}>{error}</Text> : null}
        <PressScale onPress={busy || saved ? () => {} : save} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={tr("Save new password")} style={[s.primary, busy && { opacity: 0.7 }]}>
          {busy ? <ActivityIndicator color={c.scanInk} /> : <Text style={s.primaryText}>{saved ? tr("Password changed") : tr("Save new password")}</Text>}
        </PressScale>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((c) => ({
  body: { gap: 12, paddingTop: 4, paddingBottom: 8 },
  apple: { height: 54, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  appleText: { fontSize: 17, fontWeight: '600' },
  google: { backgroundColor: c.cardAlt, borderWidth: 1.5, borderColor: c.surfaceBorder },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  orLine: { flex: 1, height: 1, backgroundColor: c.surfaceBorder },
  orText: { color: c.textMuted, fontSize: 13 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, marginTop: 2 },
  switchText: { color: c.textMuted, fontSize: 14.5 },
  boxes: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, position: 'relative' },
  box: { flex: 1, height: 60, maxWidth: 56, borderRadius: 12, backgroundColor: c.cardAlt, borderWidth: 1.5, borderColor: c.surfaceBorder, alignItems: 'center', justifyContent: 'center' },
  boxFilled: { borderColor: c.textMuted },
  boxActive: { borderColor: c.mint, borderWidth: 2 },
  boxBad: { borderColor: c.red },
  boxDigit: { color: c.text, fontSize: 26, fontWeight: '600', fontVariant: ['tabular-nums'] },
  // 16 pt at least: iOS zooms the page into any field with smaller text when
  // it's tapped. The field is invisible anyway; the boxes show the digits.
  hiddenInput: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0.011, color: 'transparent', fontSize: 16 },
  lede: { color: c.textBody, fontSize: 15, lineHeight: 21 },
  input: {
    height: 54,
    borderRadius: 16,
    paddingHorizontal: 16,
    fontSize: 17,
    color: c.text,
    backgroundColor: c.cardAlt,
    borderWidth: 1.5,
    borderColor: c.surfaceBorder,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
  },
  eye: { position: 'absolute', right: 6, top: 7, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  codeInput: { fontSize: 26, letterSpacing: 10, textAlign: 'center', fontWeight: '600' },
  inputBad: { borderColor: c.red },
  error: { color: c.red, fontSize: 14, lineHeight: 19 },
  primary: { height: 54, borderRadius: 16, backgroundColor: c.mint, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: c.scanInk, fontSize: 16.5, fontWeight: '600' },
  fine: { color: c.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 18 },
  legalBack: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 8, marginBottom: 4 },
  legalBackText: { fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 40, paddingHorizontal: 4 },
  link: { color: c.textMuted, fontSize: 14.5 },
}));
