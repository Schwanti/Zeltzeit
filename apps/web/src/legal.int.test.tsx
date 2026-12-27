/** Impressum und Datenschutzerklärung (FA-APP-08). Kontaktdaten erfunden. */
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryAuth } from '@zeltzeit/core/testing';
import { describe, expect, it } from 'vitest';
import { insertContact, missingContact } from '../legalContact.ts';
import { LoginPage } from './features/konto/LoginPage.tsx';
import { renderApp } from './test/renderApp.tsx';

const CONTACT = {
  name: 'Mara Muster & Co <x>',
  street: 'Musterweg 1',
  city: '00000 Musterstadt',
  email: 'kontakt@example.com',
  updated: '01.01.2026',
};
const page = (name: string) => readFileSync(join(import.meta.dirname, '..', name), 'utf8');

describe('[FA-APP-08] Impressum und Datenschutz', () => {
  it.each(['impressum.html', 'datenschutz.html'])('%s nennt den Anbieter', (name) => {
    const html = insertContact(page(name), CONTACT);
    for (const text of ['Mara Muster &amp; Co &lt;x&gt;', 'Musterweg 1', 'mailto:kontakt@']) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain('{{');
    expect(html).not.toContain('<script');
  });

  it('verlinkt eine E-Mail-Adresse, einen Platzhalter nicht', () => {
    const html = insertContact(page('impressum.html'), { ...CONTACT, email: '[E-Mail-Adresse]' });
    expect(html).toContain('[E-Mail-Adresse]');
    expect(html).not.toContain('mailto:');
  });

  it('unbekannte Angaben brechen ab, fehlende werden genannt', () => {
    expect(() => insertContact('{{telefon}}', CONTACT)).toThrow(/telefon/);
    expect(missingContact(CONTACT)).toEqual([]);
    expect(missingContact({ ...CONTACT, name: '[Name]', email: ' ' })).toEqual(['name', 'email']);
  });

  it('ist ohne Anmeldung und in den Einstellungen verlinkt', async () => {
    const { unmount } = render(<LoginPage auth={new MemoryAuth()} />);
    const expectLinks = async () => {
      expect(await screen.findByRole('link', { name: 'Datenschutz' })).toHaveAttribute(
        'href',
        'datenschutz.html',
      );
      expect(screen.getByRole('link', { name: 'Impressum' })).toHaveAttribute(
        'href',
        'impressum.html',
      );
    };
    await expectLinks();
    unmount();
    renderApp('/einstellungen');
    await expectLinks();
  });
});
