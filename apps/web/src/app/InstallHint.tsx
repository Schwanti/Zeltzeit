/**
 * Hinweis „Als App installieren“ (FA-APP-07): erscheint im Browser, solange Zeltzeit
 * nicht installiert ist und du ihn nicht weggeklickt hast. Wo der Browser es kann,
 * öffnet ein Tipp direkt den Installationsdialog; sonst steht da, wo es geht.
 * Dauerhaft erreichbar bleibt das in den Einstellungen ({@link InstallSection}).
 */
import { useSyncExternalStore } from 'react';
import { t, type MessageKey } from '../i18n/index.ts';
import { Button } from '../ui/Button.tsx';
import { installStore, type InstallState, type InstallStore, type InstallWay } from './install.ts';
import styles from './InstallHint.module.css';

const NO_STORE: InstallState = { installed: false, way: 'none', dismissed: false };
const noop = () => () => undefined;

export function useInstall(store: InstallStore | null): InstallState {
  return useSyncExternalStore(
    (listener) => (store ? store.subscribe(listener) : noop()),
    () => (store ? store.getSnapshot() : NO_STORE),
  );
}

const HOW_TO: Record<Exclude<InstallWay, 'prompt'>, MessageKey> = {
  ios: 'install.howIos',
  macSafari: 'install.howMacSafari',
  none: 'install.howOther',
};

interface InstallProps {
  readonly store?: InstallStore | null;
  readonly className?: string | undefined;
}

/** Hinweis oben in der App und auf der Anmeldeseite. */
export function InstallHint({ store = installStore, className }: InstallProps) {
  const state = useInstall(store);
  if (!store || state.installed || state.dismissed || state.way === 'none') return null;
  return (
    <section
      className={[styles['hint'], className].filter(Boolean).join(' ')}
      aria-labelledby="install-hint-title"
    >
      <p id="install-hint-title" className={styles['title']}>
        {t('install.title')}
      </p>
      <p className={styles['text']}>
        {state.way === 'prompt' ? t('install.why') : t(HOW_TO[state.way])}
      </p>
      <div className={styles['actions']}>
        {state.way === 'prompt' ? (
          <Button onClick={() => void store.install()}>{t('install.button')}</Button>
        ) : null}
        <Button
          onClick={() => {
            store.dismiss();
          }}
        >
          {state.way === 'prompt' ? t('install.later') : t('install.understood')}
        </Button>
      </div>
    </section>
  );
}

/** Inhalt des Abschnitts „App installieren“ in den Einstellungen; immer erreichbar. */
export function InstallSection({ store = installStore }: Pick<InstallProps, 'store'>) {
  const state = useInstall(store);
  if (state.installed) return <p className={styles['text']}>{t('install.installed')}</p>;
  if (state.way === 'prompt' && store) {
    return (
      <>
        <p className={styles['text']}>{t('install.why')}</p>
        <Button fullWidth onClick={() => void store.install()}>
          {t('install.button')}
        </Button>
      </>
    );
  }
  return <p className={styles['text']}>{t(HOW_TO[state.way === 'prompt' ? 'none' : state.way])}</p>;
}
