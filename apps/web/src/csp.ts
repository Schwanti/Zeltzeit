/**
 * Content Security Policy (NFA-SIC-01, NFA-SIC-03): Skripte, Stile und Bilder nur von
 * der App selbst; Verbindungen nur zur App und zur eigenen Supabase-Adresse. Die
 * Google-Anmeldung ist eine Weiterleitung und braucht keine Ausnahme. Nur im Build,
 * weil der Entwicklungsserver eingebettete Skripte nutzt.
 */
export function contentSecurityPolicy(supabaseUrl: string | undefined): string {
  const connect = ["'self'", ...(supabaseUrl ? [new URL(supabaseUrl).origin] : [])];
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
