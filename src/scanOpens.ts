// Counts each opening of the iPhone app's own scanner once.
//
// An open asked for by this page is counted right away (asked). The app's own
// Scan button opens the scanner without telling the page, so that open is only
// noticed when the scanner is left (left), and counted then. App builds before
// 149 don't report a plain close, so some of their opens stay uncounted.
export function scanOpens(count: () => void) {
  let counted = false;
  return {
    // This page asked the app to open its scanner.
    asked() {
      count();
      counted = true;
    },
    // The scanner was left: closed, or left for the page's own form.
    left() {
      if (!counted) count();
      counted = false;
    },
    // The app showed the Pro offer instead: no scanner will be left.
    refused() {
      counted = false;
    },
  };
}
