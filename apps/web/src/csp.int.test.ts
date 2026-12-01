import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from './csp.ts';

describe('[NFA-SIC-01] [NFA-SIC-03] Content Security Policy', () => {
  it('erlaubt Verbindungen nur zur App und zur eigenen Supabase-Adresse', () => {
    const policy = contentSecurityPolicy('https://beispiel.supabase.co/');
    expect(policy).toContain("connect-src 'self' https://beispiel.supabase.co;");
    expect(policy).toContain("script-src 'self';");
    expect(policy).toContain("object-src 'none'");
    expect(policy).not.toContain('unsafe');
  });

  it('erlaubt ohne Server nur die App selbst', () => {
    expect(contentSecurityPolicy(undefined)).toContain("connect-src 'self';");
  });
});
