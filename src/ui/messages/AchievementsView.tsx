import { useEffect, useRef, useState } from 'react';
import { REPORT_ICONS, SCORE_ICONS } from '../ui-icons.ts';
import './achievements-view.css';

export type AchievementStatus = 'earned' | 'in-progress' | 'not-started';
export type AchievementStatusFilter = 'all' | AchievementStatus;
export type AchievementRarityKey = 'bronze' | 'silver' | 'gold' | 'legend';

export interface AchievementViewItem {
  id: string;
  title: string;
  condition: string;
  group: { id: string; label: string };
  typeLabel?: string | null;
  status: AchievementStatus;
  progress?: {
    current: number;
    target: number;
    currentLabel: string;
    targetLabel: string;
  } | null;
  points: number;
  rarity?: { key: AchievementRarityKey; label: string } | null;
  /** Section icon (128 px slot) or the medallion of a legendary award (256 px slot). */
  iconSrc?: string | null;
  /** «Раунд 2», shown in the row and in the detail panel. */
  earnedRound?: string | null;
  /** «14 октября 2026». */
  earnedDate?: string | null;
  /** True for an award received a moment ago: the row flies in once. */
  justEarned?: boolean;
}

export interface AchievementsViewProps {
  summary: {
    /** Earned in total, all rounds. */
    points: number;
    /** Earned minus spent: what the shop will be able to take. */
    balance: number;
    /** Size of the whole catalogue from the concept (71), even while only part of it exists. */
    totalCount: number;
    rank: {
      name: string;
      thresholdStart: number;
      next: { name: string; threshold: number } | null;
    };
  };
  achievements: readonly AchievementViewItem[];
  /** Set when the chronicle file could not be read: the screen shows the «unavailable» state. */
  unavailableMessage?: string | null;
}

const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });

const statusNames: Record<AchievementStatus, string> = {
  earned: 'Получено',
  'in-progress': 'Близко к цели',
  'not-started': 'Не начато',
};

const filterNames: Record<AchievementStatusFilter, string> = {
  all: 'Все',
  earned: 'Получены',
  'in-progress': 'Близко к цели',
  'not-started': 'Не начаты',
};

function formatNumber(value: number): string {
  return numberFormat.format(value);
}

function progressPercent(item: AchievementViewItem): number | null {
  const progress = item.progress;
  if (!progress || !Number.isFinite(progress.current) || !Number.isFinite(progress.target) || progress.target <= 0) return null;
  return Math.max(0, Math.min(100, (progress.current / progress.target) * 100));
}

function rankProgress(points: number, rank: AchievementsViewProps['summary']['rank']): number {
  if (!rank.next) return 100;
  const span = rank.next.threshold - rank.thresholdStart;
  if (span <= 0) return 100;
  return Math.max(0, Math.min(100, ((points - rank.thresholdStart) / span) * 100));
}

function visibleItems(
  achievements: readonly AchievementViewItem[],
  groupFilter: string,
  statusFilter: AchievementStatusFilter,
): AchievementViewItem[] {
  const list = achievements.filter((achievement) =>
    (groupFilter === 'all' || achievement.group.id === groupFilter)
    && (statusFilter === 'all' || achievement.status === statusFilter));
  // «Близко к цели»: the nearest goal first.
  if (statusFilter === 'in-progress') list.sort((a, b) => (progressPercent(b) ?? 0) - (progressPercent(a) ?? 0));
  return list;
}

function earnedRowText(item: AchievementViewItem): string {
  const where = item.earnedRound?.toLowerCase() ?? item.earnedDate;
  return where ? `${statusNames.earned} · ${where}` : statusNames.earned;
}

/** Counts the points up when they grow while the screen is open; the first paint and reduced motion are instant. */
function useCountUp(value: number): number {
  const [shown, setShown] = useState(value);
  const previous = useRef(value);
  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || value <= from) { setShown(value); return undefined; }
    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / 700);
      setShown(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

function Medal({ item, className }: { item: AchievementViewItem; className: string }) {
  return (
    <span className={`${className} achievement-medal--${item.rarity?.key ?? 'plain'} ${item.status === 'earned' ? '' : 'is-locked'}`} aria-hidden="true">
      <img src={item.iconSrc || REPORT_ICONS.achievements} alt="" draggable={false} />
    </span>
  );
}

export function AchievementsView({ summary, achievements, unavailableMessage }: AchievementsViewProps) {
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<AchievementStatusFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(() => achievements[0]?.id ?? null);
  const shownPoints = useCountUp(summary.points);

  if (unavailableMessage) {
    return (
      <div className="achievement-screen achievement-screen--unavailable" data-qa-achievements-view>
        <section className="achievement-workspace" aria-label="Список достижений">
          <div className="achievement-empty" data-qa-achievement-store-error role="alert">
            <img src={REPORT_ICONS.achievements} alt="" aria-hidden="true" draggable={false} />
            <strong>Летопись недоступна</strong>
            <span>{unavailableMessage}</span>
          </div>
        </section>
        <aside className="achievement-detail" aria-label="Подробности достижения" data-qa-achievement-detail data-qa-achievement-selected="">
          <div className="achievement-detail__empty">
            <img src={REPORT_ICONS.achievements} alt="" aria-hidden="true" draggable={false} />
            <strong>Подробности недоступны</strong>
            <span>Они появятся, когда летопись снова откроется.</span>
          </div>
        </aside>
      </div>
    );
  }

  const groups = Array.from(new Map(achievements.map(({ group }) => [group.id, group])).values());
  const filtered = visibleItems(achievements, groupFilter, statusFilter);
  const selected = filtered.find((achievement) => achievement.id === selectedId) ?? filtered[0] ?? null;
  const earnedCount = achievements.filter((achievement) => achievement.status === 'earned').length;
  const hasActiveFilters = groupFilter !== 'all' || statusFilter !== 'all';
  const rankPct = rankProgress(summary.points, summary.rank);
  const rankRemaining = summary.rank.next ? Math.max(0, summary.rank.next.threshold - summary.points) : null;
  const rankDescription = summary.rank.next
    ? `${formatNumber(summary.points)} очков · ещё ${formatNumber(rankRemaining ?? 0)} до ранга «${summary.rank.next.name}»`
    : `Максимальный ранг «${summary.rank.name}»`;
  const nextGoals = achievements
    .filter((achievement) => achievement.status === 'in-progress')
    .sort((a, b) => (progressPercent(b) ?? 0) - (progressPercent(a) ?? 0))
    .slice(0, 2);

  const chooseGroup = (nextGroup: string) => {
    setGroupFilter(nextGroup);
    setSelectedId(visibleItems(achievements, nextGroup, statusFilter)[0]?.id ?? null);
  };

  const chooseStatus = (nextStatus: AchievementStatusFilter) => {
    setStatusFilter(nextStatus);
    setSelectedId(visibleItems(achievements, groupFilter, nextStatus)[0]?.id ?? null);
  };

  const resetFilters = () => {
    setGroupFilter('all');
    setStatusFilter('all');
    setSelectedId(achievements[0]?.id ?? null);
  };

  const showGoal = (id: string) => {
    setGroupFilter('all');
    setStatusFilter('all');
    setSelectedId(id);
  };

  return (
    <div className="achievement-screen" data-qa-achievements-view>
      <section className="achievement-workspace" aria-label="Список достижений">
        <header
          className="achievement-summary"
          data-qa-achievement-summary
          data-achievement-points={summary.points}
          data-achievement-balance={summary.balance}
          data-achievement-rank={summary.rank.name}
        >
          <div className="achievement-summary__profile">
            <span className="achievement-summary__medal">
              <img src={SCORE_ICONS.totalPoints} alt="" aria-hidden="true" draggable={false} />
            </span>
            <div className="achievement-summary__copy">
              <h1 className="achievement-summary__eyebrow">Летопись командира</h1>
              <strong className="achievement-summary__points">{formatNumber(shownPoints)}</strong>
              <span className="achievement-summary__meta">
                {formatNumber(earnedCount)} из {formatNumber(Math.max(summary.totalCount, achievements.length))} · ранг <b>{summary.rank.name}</b>
              </span>
            </div>
          </div>

          <div className="achievement-summary__main">
            <div className="achievement-rank">
              <div className="achievement-rank__heading">
                <span>
                  {summary.rank.next
                    ? <>Ранг за все заработанные очки: до «{summary.rank.next.name}»</>
                    : <>Максимальный ранг <b>{summary.rank.name}</b></>}
                </span>
                <strong>{rankRemaining === null ? 'максимум' : `ещё ${formatNumber(rankRemaining)}`}</strong>
              </div>
              <div
                className="achievement-rank__track"
                role="progressbar"
                aria-label={summary.rank.next ? 'Прогресс до следующего ранга' : `Достигнут максимальный ранг: ${summary.rank.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(rankPct)}
                aria-valuetext={rankDescription}
                data-qa-achievement-rank-progress
              >
                <span style={{ transform: `scaleX(${rankPct / 100})` }} />
              </div>
            </div>
            <div className="achievement-goals" data-qa-achievement-goals>
              {nextGoals.length === 0 ? (
                <p className="achievement-goals__none">Ближайших целей нет: начните любое достижение.</p>
              ) : nextGoals.map((goal) => (
                <button type="button" className="achievement-goal" key={goal.id} data-qa-achievement-goal={goal.id} onClick={() => showGoal(goal.id)}>
                  <Medal item={goal} className="achievement-medal achievement-medal--small" />
                  <span className="achievement-goal__copy">
                    <strong>{goal.title} · +{formatNumber(goal.points)}</strong>
                    <span>{goal.progress ? `${goal.progress.currentLabel} из ${goal.progress.targetLabel}` : statusNames[goal.status]}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="achievement-summary__actions">
            <button type="button" className="achievement-action achievement-action--primary" data-qa-achievement-show-all onClick={resetFilters}>
              Все достижения
            </button>
            <button type="button" className="achievement-action" disabled aria-describedby="achievement-shop-hint" data-qa-achievement-shop>
              Облик · магазин
            </button>
            <span className="achievement-summary__hint" id="achievement-shop-hint">скоро</span>
            <span className="achievement-summary__balance" data-qa-achievement-balance>
              на счету <b>{formatNumber(summary.balance)}</b> · всего <b>{formatNumber(summary.points)}</b>
            </span>
          </div>
        </header>

        <div className="achievement-filters">
          <div className="achievement-filter-row" role="group" aria-label="Фильтр по разделу" data-qa-achievement-group-filters>
            <button
              type="button"
              className="achievement-filter"
              aria-pressed={groupFilter === 'all'}
              data-qa-achievement-group-filter="all"
              onClick={() => chooseGroup('all')}
            >
              Все разделы
            </button>
            {groups.map((group) => {
              const itemsInGroup = achievements.filter((achievement) => achievement.group.id === group.id);
              const earnedInGroup = itemsInGroup.filter((achievement) => achievement.status === 'earned').length;
              return (
                <button
                  key={group.id}
                  type="button"
                  className="achievement-filter"
                  aria-pressed={groupFilter === group.id}
                  data-qa-achievement-group-filter={group.id}
                  onClick={() => chooseGroup(group.id)}
                >
                  {group.label} <span>{formatNumber(earnedInGroup)}/{formatNumber(itemsInGroup.length)}</span>
                </button>
              );
            })}
          </div>
          <div className="achievement-filter-row achievement-filter-row--status" role="group" aria-label="Фильтр по статусу" data-qa-achievement-status-filters>
            {(Object.keys(filterNames) as AchievementStatusFilter[]).map((status) => (
              <button
                key={status}
                type="button"
                className="achievement-filter"
                aria-pressed={statusFilter === status}
                data-qa-achievement-status-filter={status}
                onClick={() => chooseStatus(status)}
              >
                {filterNames[status]}
              </button>
            ))}
          </div>
        </div>

        <div className="achievement-list" data-qa-achievement-list>
          {earnedCount === 0 && achievements.length > 0 && !hasActiveFilters ? (
            <div className="achievement-notice" data-qa-achievement-none-earned role="status">
              <strong>Наград пока нет</strong>
              <span>Стройте, исследуйте и воюйте: каждая награда приносит очки в летопись.</span>
            </div>
          ) : null}
          {filtered.length === 0 ? (
            <div className="achievement-empty" data-qa-achievement-empty role="status">
              <img src={REPORT_ICONS.achievements} alt="" aria-hidden="true" draggable={false} />
              <strong>{hasActiveFilters ? 'По этим фильтрам ничего нет' : 'Список достижений пуст'}</strong>
              <span>{hasActiveFilters ? 'Попробуйте другой раздел или покажите все достижения.' : 'Награды появятся здесь, когда начнёте играть.'}</span>
              {hasActiveFilters ? (
                <button type="button" className="achievement-reset" data-qa-achievement-filter-reset onClick={resetFilters}>
                  Сбросить фильтры
                </button>
              ) : null}
            </div>
          ) : (
            groups
              .filter((group) => groupFilter === 'all' || group.id === groupFilter)
              .map((group) => {
                const groupItems = filtered.filter((achievement) => achievement.group.id === group.id);
                if (groupItems.length === 0) return null;
                const allGroupItems = achievements.filter((achievement) => achievement.group.id === group.id);
                const groupEarned = allGroupItems.filter((achievement) => achievement.status === 'earned').length;
                return (
                  <section className="achievement-group" key={group.id} aria-label={group.label}>
                    <header className="achievement-group__heading">
                      <h2>{group.label}</h2>
                      <span>{formatNumber(groupEarned)} из {formatNumber(allGroupItems.length)}</span>
                    </header>
                    <ul className="achievement-group__list">
                      {groupItems.map((achievement) => {
                        const selectedRow = selected?.id === achievement.id;
                        const pct = progressPercent(achievement);
                        const progressText = achievement.progress
                          ? `${achievement.progress.currentLabel} из ${achievement.progress.targetLabel}`
                          : null;
                        return (
                          <li key={achievement.id}>
                            <button
                              type="button"
                              className={`achievement-row ${selectedRow ? 'is-selected' : ''} ${achievement.status === 'earned' ? 'is-earned' : 'is-unearned'} ${achievement.justEarned ? 'is-new' : ''}`}
                              aria-pressed={selectedRow}
                              data-qa-achievement-row={achievement.id}
                              data-achievement-status={achievement.status}
                              onClick={() => setSelectedId(achievement.id)}
                            >
                              <Medal item={achievement} className="achievement-medal" />
                              <span className="achievement-row__name">
                                <strong>{achievement.title}</strong>
                                <span>{achievement.condition}</span>
                              </span>
                              <span className={`achievement-row__progress achievement-row__progress--${achievement.status}`}>
                                {achievement.status === 'earned' ? (
                                  <span className="achievement-row__earned">{earnedRowText(achievement)}</span>
                                ) : (
                                  <>
                                    {pct !== null ? (
                                      <span
                                        className="achievement-row__track"
                                        role="progressbar"
                                        aria-label={`Прогресс: ${achievement.title}`}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        aria-valuenow={Math.round(pct)}
                                        aria-valuetext={progressText ?? statusNames[achievement.status]}
                                        data-qa-achievement-progress={achievement.id}
                                      >
                                        <span style={{ transform: `scaleX(${pct / 100})` }} />
                                      </span>
                                    ) : null}
                                    <span className="achievement-row__progress-copy">
                                      {progressText ? <span>{progressText}</span> : <b>{statusNames[achievement.status]}</b>}
                                    </span>
                                  </>
                                )}
                              </span>
                              <span className="achievement-row__points">
                                <strong>+{formatNumber(achievement.points)}</strong>
                                {achievement.rarity ? <span className={`achievement-rarity achievement-rarity--${achievement.rarity.key}`}>{achievement.rarity.label}</span> : null}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })
          )}
        </div>
      </section>

      <aside className="achievement-detail" aria-label="Подробности достижения" data-qa-achievement-detail data-qa-achievement-selected={selected?.id ?? ''}>
        {selected ? (
          <>
            <div className="achievement-detail__content">
              <Medal item={selected} className="achievement-detail__medal" />
              <span className={`achievement-detail__kind achievement-detail__kind--${selected.rarity?.key ?? 'plain'}`}>
                {[selected.rarity?.label, selected.typeLabel].filter(Boolean).join(' · ') || selected.group.label}
              </span>
              <h2>{selected.title}</h2>
              <p className="achievement-detail__condition">{selected.condition}</p>
              <div className="achievement-detail__points">
                +{formatNumber(selected.points)} <span>очков в летопись</span>
              </div>

              <dl className="achievement-detail__facts">
                {selected.status === 'earned' ? (
                  <div data-qa-achievement-earned-fact>
                    <dt>Получено</dt>
                    <dd>{[selected.earnedRound, selected.earnedDate].filter(Boolean).join(' · ') || 'Получено'}</dd>
                  </div>
                ) : (
                  <div className={`achievement-detail__progress achievement-detail__progress--${selected.status}`}>
                    <dt>{statusNames[selected.status]}</dt>
                    <dd>
                      {selected.progress ? (
                        <>
                          {progressPercent(selected) !== null ? (
                            <span
                              className="achievement-detail__track"
                              role="progressbar"
                              aria-label={`Прогресс: ${selected.title}`}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={Math.round(progressPercent(selected) ?? 0)}
                              aria-valuetext={`${selected.progress.currentLabel} из ${selected.progress.targetLabel}`}
                              data-qa-achievement-detail-progress
                            >
                              <span style={{ transform: `scaleX(${(progressPercent(selected) ?? 0) / 100})` }} />
                            </span>
                          ) : null}
                          <span>{selected.progress.currentLabel} из {selected.progress.targetLabel}</span>
                        </>
                      ) : null}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Раздел</dt>
                  <dd>{selected.group.label}</dd>
                </div>
              </dl>
            </div>
            <footer className="achievement-detail__actions">
              <div className="achievement-detail__action">
                <button type="button" className="achievement-action" disabled aria-describedby="achievement-profile-hint" data-qa-achievement-show-profile>
                  Показать в профиле
                </button>
                <span className="achievement-detail__hint" id="achievement-profile-hint">профиль — скоро</span>
              </div>
              <div className="achievement-detail__action">
                <button type="button" className="achievement-action achievement-action--primary" disabled aria-describedby="achievement-title-hint" data-qa-achievement-make-title>
                  Сделать титулом
                </button>
                <span className="achievement-detail__hint" id="achievement-title-hint">титулы — скоро</span>
              </div>
            </footer>
          </>
        ) : (
          <div className="achievement-detail__empty">
            <img src={REPORT_ICONS.achievements} alt="" aria-hidden="true" draggable={false} />
            <strong>{achievements.length === 0 ? 'Нет достижений' : 'Выберите достижение'}</strong>
            <span>{achievements.length === 0 ? 'Список достижений пуст.' : 'Подробности появятся после выбора записи.'}</span>
          </div>
        )}
      </aside>
    </div>
  );
}
