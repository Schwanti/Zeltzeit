/**
 * Rollen und Schichtarten als Tags wählen (FA-SCH-06): bekannte Tags an- und abwählen,
 * neue direkt eintippen. Vorschläge sind alle bisher benutzten Tags, die häufigsten
 * zuerst; am Anfang ein paar übliche.
 */
import { MAX_TAGS, MAX_TAG_LENGTH, normalizeTags } from '@zeltzeit/core';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { t } from '../../i18n/index.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import styles from './TagPicker.module.css';

/** Übliche Rollen, solange noch keine eigenen benutzt wurden. */
const STARTER_TAGS = () => [
  t('tags.starter.server'),
  t('tags.starter.busser'),
  t('tags.starter.bar'),
];

interface TagPickerProps {
  readonly value: readonly string[];
  readonly onChange: (tags: string[]) => void;
  /** Bisher benutzte Tags, die häufigsten zuerst. */
  readonly suggestions: readonly string[];
  readonly onClose: () => void;
}

export function TagPicker({ value, onChange, suggestions, onClose }: TagPickerProps) {
  const [draft, setDraft] = useState('');
  const inputId = useId();
  const selected = new Set(value.map((tag) => tag.toLocaleLowerCase('de-DE')));
  const options = normalizeTags([
    ...value,
    ...suggestions,
    ...(suggestions.length === 0 ? STARTER_TAGS() : []),
  ]);
  const full = value.length >= MAX_TAGS;

  const toggle = (tag: string) => {
    const on = selected.has(tag.toLocaleLowerCase('de-DE'));
    onChange(
      on
        ? value.filter((item) => item.toLocaleLowerCase('de-DE') !== tag.toLocaleLowerCase('de-DE'))
        : normalizeTags([...value, tag]),
    );
  };

  const add = () => {
    const [tag] = normalizeTags([draft]);
    if (!tag || full) return;
    onChange(normalizeTags([...value, tag]));
    setDraft('');
  };

  return (
    <Sheet title={t('tags.title')} onClose={onClose}>
      <p className={styles['hint']}>{t('tags.hint')}</p>
      <fieldset className={styles['chips']}>
        <legend className="visually-hidden">{t('tags.title')}</legend>
        {options.map((tag) => {
          const on = selected.has(tag.toLocaleLowerCase('de-DE'));
          return (
            <label key={tag} className={styles['chip']}>
              <input
                type="checkbox"
                className="visually-hidden"
                checked={on}
                disabled={!on && full}
                onChange={() => {
                  toggle(tag);
                }}
              />
              {tag}
            </label>
          );
        })}
      </fieldset>
      {/* Kein eigenes <form>: Die Auswahl liegt im Formular der Tag-Ansicht. */}
      <div className={styles['add']}>
        <label htmlFor={inputId} className="visually-hidden">
          {t('tags.new')}
        </label>
        <input
          id={inputId}
          className={styles['input']}
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={MAX_TAG_LENGTH}
          placeholder={t('tags.newPlaceholder')}
          value={draft}
          disabled={full}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          onKeyDown={(event) => {
            // Enter fügt den Tag hinzu, statt die Tag-Ansicht zu speichern.
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          onClick={add}
          className={styles['addButton']}
          disabled={full || draft.trim() === ''}
        >
          <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
          {t('tags.add')}
        </button>
      </div>
      {full ? <p className={styles['hint']}>{t('tags.full', { max: MAX_TAGS })}</p> : null}
    </Sheet>
  );
}
