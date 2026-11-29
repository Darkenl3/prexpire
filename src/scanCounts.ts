import { supabase } from './auth';

// Counts scanner use for the admin panel (007_scan_counts.sql): 'started'
// when the scanner opens, 'saved' when a scan ends in a saved product. Only
// for signed-in people, counts only, fire and forget: a lost count never
// matters to the person using the app.
export function noteScan(kind: 'started' | 'saved') {
  supabase.auth
    .getSession()
    .then(({ data }) => {
      if (!data.session) return;
      return supabase.rpc('add_scan_event', { kind });
    })
    .then(
      () => {},
      () => {},
    );
}
