import { describe, expect, it } from 'vitest';
import { applyKey, keyFromKeyboard, type KeypadKey } from './keypad.ts';

const type = (keys: readonly KeypadKey[], start = '') =>
  keys.reduce((input, key) => applyKey(input, key), start);

describe('[FA-BUC-09] Zahlentastatur', () => {
  it('tippt Beträge', () => {
    expect(type(['4', '8', '0'])).toBe('480');
    expect(type(['4', '8', '0', ',', '5'])).toBe('480,5');
    expect(type([',', '5'])).toBe('0,5');
  });

  it('erlaubt höchstens zwei Nachkommastellen und ein Komma', () => {
    expect(type(['1', ',', '2', '3', '4'])).toBe('1,23');
    expect(type(['1', ',', ','])).toBe('1,');
  });

  it('erlaubt höchstens fünf Stellen vor dem Komma', () => {
    expect(type(['9', '9', '9', '9', '9', '9'])).toBe('99999');
  });

  it('ersetzt eine führende Null', () => {
    expect(type(['0', '7'])).toBe('7');
    expect(type(['0', ',', '0', '1'])).toBe('0,01');
  });

  it('löscht die letzte Stelle', () => {
    expect(type(['5', '9', 'delete'])).toBe('5');
    expect(type(['delete'])).toBe('');
  });

  it('übersetzt Tasten der physischen Tastatur', () => {
    expect(keyFromKeyboard('7')).toBe('7');
    expect(keyFromKeyboard(',')).toBe(',');
    expect(keyFromKeyboard('.')).toBe(',');
    expect(keyFromKeyboard('Backspace')).toBe('delete');
    expect(keyFromKeyboard('a')).toBeUndefined();
    expect(keyFromKeyboard('Enter')).toBeUndefined();
  });
});
