/**
 * Startbildschirm „Heute“ (Konzept, Abschnitt 6a; FA-FEST-09, FA-APP-05, FA-ABR-04).
 * Zeigt das laufende Fest mit dem jüngsten Eintrag; andere laufende Feste lassen sich
 * mit einem Tap wählen (`?fest=<id>`). Ohne laufendes Fest bleibt oben nur eine schmale
 * Karte, damit „Dein Jahr“ gleich sichtbar ist.
 */
import type { Fest, FestDetails, Id } from '@zeltzeit/core';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useUseCases } from '../../app/UseCasesContext.tsx';
import { t } from '../../i18n/index.ts';
import { Button } from '../../ui/Button.tsx';
import { formatDay, formatMoney } from '../../ui/format.ts';
import { Chevron, EntryActionBar, Section, listStyles } from '../../ui/List.tsx';
import { LoadState } from '../../ui/LoadState.tsx';
import { EndFestDialog } from '../feste/EndFestDialog.tsx';
import styles from './HeutePage.module.css';
import { useJustSaved } from './savedState.ts';
import { YearDashboard } from './YearDashboard.tsx';

const RECENT_DAYS = 3;

export function HeutePage() {
  const [searchParams] = useSearchParams();
  const preferred = searchParams.get('fest') ?? undefined;
  const query = useLiveQuery((uc) => uc.getToday(preferred as Id | undefined), preferred, {
    cacheAs: `today:${preferred ?? ''}`,
    // Nach dem Speichern geht es zu `?fest=<id>`: Für das gezeigte Fest ist das dieselbe Ansicht.
    alsoAs: ({ current }) => (current ? `today:${current.fest.id}` : null),
  });

  if (query.status !== 'ready') return <LoadState query={query} />;
  const { current, otherRunning, endSuggestion } = query.data;

  return (
    <>
      {current ? <CurrentFest details={current} idleDays={endSuggestion} /> : <NoRunningFest />}

      {otherRunning.length > 0 ? (
        <Section id="other-running" title={t('today.otherRunning')}>
          <ul className={listStyles['group']}>
            {otherRunning.map((fest) => (
              <li key={fest.id}>
                <Link to={`/?fest=${fest.id}`} className={listStyles['row']}>
                  <span className={listStyles['rowText']}>{fest.name}</span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <YearDashboard />

      {current ? <EntryActionBar festId={current.fest.id} /> : null}
    </>
  );
}

/** Schmale Karte statt eines großen Blocks: neues Fest anlegen, letztes Fest öffnen. */
function NoRunningFest() {
  const overview = useLiveQuery((uc) => uc.getOverview(), '', { cacheAs: 'overview' });
  const last =
    overview.status === 'ready'
      ? overview.data.fests.find((item) => item.fest.status !== 'running')
      : undefined;

  return (
    <ul className={listStyles['group']} aria-label={t('today.festCard')}>
      <li>
        <Link
          to="/feste/neu"
          className={`${String(listStyles['row'])} ${String(styles['newFest'])}`}
        >
          <Plus size={20} strokeWidth={2.2} aria-hidden="true" />
          <span className={listStyles['rowText']}>
            <span>{t('today.newFest')}</span>
            <span className={listStyles['sub']}>{t('today.empty')}</span>
          </span>
        </Link>
      </li>
      {last ? (
        <li>
          <Link to={`/feste/${last.fest.id}`} className={listStyles['row']}>
            <span className={listStyles['rowText']}>
              <span className={listStyles['sub']}>{t('today.lastFest')}</span>
              <span>{last.fest.name}</span>
            </span>
            <span className={listStyles['value']}>
              {formatMoney(last.figures.net, last.figures.hasEstimates)}
            </span>
            <Chevron />
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

function CurrentFest({
  details,
  idleDays,
}: {
  readonly details: FestDetails;
  readonly idleDays: number | null;
}) {
  const useCases = useUseCases();
  const { fest, figures, days } = details;
  const saved = useJustSaved();
  const workday = useCases.currentWorkday();
  const firstDay = days[0];
  const recent = days.slice(-RECENT_DAYS).reverse();
  const todayOpen = !days.some((day) => day.date === workday);
  const base = `/feste/${fest.id}`;

  return (
    <>
      <section className={styles['card']} aria-label={t('today.runningFest')}>
        <div className={styles['cardHead']}>
          <div className={styles['cardTitle']}>
            <span className={styles['since']}>
              {firstDay ? t('today.since', { date: formatDay(firstDay.date) }) : t('today.running')}
            </span>
            <h2 className={styles['festName']}>{fest.name}</h2>
          </div>
          <Link
            to={base}
            className={styles['details']}
            aria-label={t('today.detailsFor', { name: fest.name })}
          >
            {t('today.details')}
          </Link>
        </div>

        <div className={styles['heroBlock']}>
          <p className={styles['label']}>{t('figures.grossSoFar')}</p>
          <p
            className={styles['hero']}
            data-testid="gross"
            data-changed={saved === 'income' ? 'true' : undefined}
          >
            {formatMoney(figures.gross, figures.hasEstimates)}
          </p>
          {figures.hasEstimates ? (
            <p className={styles['label']}>{t('common.hasEstimates')}</p>
          ) : null}
        </div>

        <dl className={styles['tiles']}>
          <div>
            <dt>{t('today.days')}</dt>
            <dd data-testid="workdays">{String(figures.workdays)}</dd>
          </div>
          <div>
            <dt>{t('figures.grossPerDay')}</dt>
            <dd>
              {figures.grossPerDay === null ? t('common.none') : formatMoney(figures.grossPerDay)}
            </dd>
          </div>
          <div>
            <dt>{t('figures.net')}</dt>
            <dd data-testid="today-net" data-changed={saved === 'expense' ? 'true' : undefined}>
              {formatMoney(figures.net, figures.hasEstimates)}
            </dd>
          </div>
        </dl>
      </section>

      {idleDays === null ? null : <EndSuggestion fest={fest} idleDays={idleDays} />}

      <Section id="fest-days" title={t('today.festDays')}>
        <ul className={listStyles['group']}>
          {todayOpen ? (
            <li>
              <Link to={`${base}/eintragen`} className={listStyles['row']}>
                <span className={listStyles['rowText']}>
                  <span>{t('today.todayRow', { date: formatDay(workday) })}</span>
                  <span className={listStyles['sub']}>{t('today.nothingYet')}</span>
                </span>
                <span className={`${String(listStyles['value'])} ${String(listStyles['action'])}`}>
                  {t('today.enter')}
                </span>
              </Link>
            </li>
          ) : null}
          {recent.map((day) => (
            <li key={day.shiftId}>
              <Link to={`${base}/tage/${day.shiftId}`} className={listStyles['row']}>
                <span className={listStyles['rowText']}>
                  <span>
                    {day.date === workday
                      ? t('today.todayRow', { date: formatDay(day.date) })
                      : formatDay(day.date)}
                  </span>
                  {day.hasEstimates ? (
                    <span className={listStyles['sub']}>{t('today.estimated')}</span>
                  ) : null}
                </span>
                <span className={listStyles['value']}>
                  {formatMoney(day.income, day.hasEstimates)}
                </span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/**
 * Vorschlag „Fest beenden“ nach mehr als 3 Tagen ohne Eintrag (FA-FEST-07, Regel 21).
 * „Läuft noch“ blendet ihn aus, bis wieder etwas eingetragen wird.
 */
function EndSuggestion({ fest, idleDays }: { readonly fest: Fest; readonly idleDays: number }) {
  const useCases = useUseCases();
  const [ending, setEnding] = useState(false);
  return (
    <section className={styles['suggestion']} aria-labelledby="end-suggestion">
      <p id="end-suggestion" className={styles['suggestionText']}>
        {t('today.idle', { days: idleDays })}
      </p>
      <p className={styles['label']}>{t('today.idleQuestion')}</p>
      <div className={styles['suggestionActions']}>
        <Button
          className={styles['suggestionButton']}
          onClick={() => {
            setEnding(true);
          }}
        >
          {t('festDetail.end')}
        </Button>
        <Button
          className={styles['suggestionButton']}
          onClick={() => {
            void useCases.dismissEndSuggestion(fest.id);
          }}
        >
          {t('today.stillRunning')}
        </Button>
      </div>
      {ending ? (
        <EndFestDialog
          fest={fest}
          onClose={() => {
            setEnding(false);
          }}
        />
      ) : null}
    </section>
  );
}
