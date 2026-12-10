import { useEffect, useRef, useState } from 'react';
import { searchPlaces } from '../lib/api.jsx';
import { lineChart, ring } from '../lib/charts.jsx';
import { compareLastYear, monsoonCompare, sameDayHistory } from '../lib/climate.jsx';
import { addDays, dateOf, fmtHour, fmtLongDate, fmtMonth, fmtRelativeDay, fmtTemp, fmtWeekday, fmtWind, toUnitTemp } from '../lib/format.jsx';
import { PLAN_ACTIVITIES, discomfort, rankDays } from '../lib/lifestyle.jsx';
import { describeCode } from '../lib/weather-codes.jsx';
import { Icon, SvgMarkup } from '../components/Icon.jsx';
import { ScreenHead } from '../components/ScreenHead.jsx';
import { LEVEL_COLOR } from './HomeScreen.jsx';

const SEGMENTS = ['best', 'trip', 'compare', 'climate'];

export function PlanScreen({
  ctx,
  location,
  ui,
  setUi,
  trip,
  setTrip,
  compare,
  climate,
  onOpenSheet,
  onCheckTrip,
  onLoadCompare,
  onLoadClimate,
}) {
  const { t, wx, lang, units, prefs } = ctx;
  const [tripQuery, setTripQuery] = useState('');
  const [tripResults, setTripResults] = useState(null);
  const [tripSearchFailed, setTripSearchFailed] = useState(false);
  const searchIdRef = useRef(0);

  useEffect(() => {
    if (ui.planSegment === 'compare') onLoadCompare();
    if (ui.planSegment === 'climate') onLoadClimate();
  }, [ui.planSegment, location?.id]);

  useEffect(() => {
    const trimmed = tripQuery.trim();
    if (trimmed.length < 2) {
      setTripResults(null);
      setTripSearchFailed(false);
      return;
    }
    const id = ++searchIdRef.current;
    const timer = setTimeout(async () => {
      try {
        const list = await searchPlaces(trimmed);
        if (id === searchIdRef.current) {
          setTripResults(list);
          setTripSearchFailed(false);
        }
      } catch {
        if (id === searchIdRef.current) {
          setTripResults([]);
          setTripSearchFailed(true);
        }
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [tripQuery]);

  if (!wx) {
    return (
      <>
        <ScreenHead t={t} location={location} titleKey="plan.title" onOpenSheet={onOpenSheet} />
        <p className="screen-loading">{t('status.loading')}</p>
      </>
    );
  }

  const today = dateOf(wx.current.time);
  const segment = ui.planSegment;

  function renderBestDay() {
    const activity = PLAN_ACTIVITIES.find((a) => a.id === ui.planActivity) ?? PLAN_ACTIVITIES[0];
    const { days, best } = rankDays(wx, activity);
    return (
      <>
        <div className="screen-controls">
          <p className="field-label">{t('best.pick')}</p>
          <div className="chips chips-flow">
            {PLAN_ACTIVITIES.map(({ id, icon }) => (
              <button
                key={id}
                type="button"
                className="chip"
                aria-pressed={id === activity.id}
                onClick={() => setUi((prev) => ({ ...prev, planActivity: id }))}
              >
                <Icon name={icon} className="icon-sm" />
                {t(`act.${id}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="cards">
          {best && (
            <section className="card best-card">
              <SvgMarkup
                html={ring({ value: best.score, size: 88, stroke: 9, color: LEVEL_COLOR[best.level], label: String(best.score) })}
              />
              <div>
                <p className="lead">{t('best.top', { day: fmtRelativeDay(best.date, today, t, lang) })}</p>
                <p className="sub">{fmtLongDate(best.date, lang)}</p>
                <p className="sub">
                  {t(`wx.${describeCode(best.code).key}`)}, {fmtTemp(best.min, units.temp)}–{fmtTemp(best.max, units.temp)}, {best.pop}%
                </p>
              </div>
            </section>
          )}
          <section className="card">
            <h2>{t('best.calendar')}</h2>
            <ul className="score-grid">
              {days.map((day) => (
                <li
                  key={day.date}
                  className="score-day"
                  data-level={day.level}
                  data-best={day.date === best?.date ? 'true' : undefined}
                >
                  <small>{day.date === today ? t('day.today') : fmtWeekday(day.date, lang)}</small>
                  <span className="sub">{day.date.slice(8)}</span>
                  <Icon name={describeCode(day.code).icon} />
                  <strong>{day.score}</strong>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </>
    );
  }

  function renderTrip() {
    const tripDate = trip.date ?? today;
    const stopName = (stop, last, names) => {
      if (stop.index === 0) return `${t('trip.stopStart')}: ${names.from}`;
      if (stop.index === last) return `${t('trip.stopEnd')}: ${names.to}`;
      return t('trip.stopMid', { pct: Math.round((stop.index / last) * 100) });
    };

    return (
      <>
        <div className="cards">
          <section className="card">
            <p className="field-label">{t('trip.from')}</p>
            <p className="trip-from"><Icon name="pin" className="icon-sm" />{location.name}</p>
            <p className="field-label">{t('trip.to')}</p>
            {trip.to ? (
              <button
                type="button"
                className="trip-to"
                onClick={() => setTrip((prev) => ({ ...prev, to: null, result: null, failed: false }))}
              >
                <Icon name="pin" className="icon-sm" />
                <span>{trip.to.name}</span>
                <Icon name="close" className="icon-sm" />
              </button>
            ) : (
              <>
                <label className="search">
                  <Icon name="search" />
                  <input
                    type="search"
                    autoComplete="off"
                    value={tripQuery}
                    onChange={(e) => setTripQuery(e.target.value)}
                    placeholder={t('trip.search')}
                    aria-label={t('trip.search')}
                  />
                </label>
                <div aria-live="polite">
                  {tripSearchFailed && <p className="sub">{t('locations.searchFailed')}</p>}
                  {!tripSearchFailed && tripResults && tripResults.length === 0 && (
                    <p className="sub">{t('locations.noResults')}</p>
                  )}
                  {!tripSearchFailed && tripResults && tripResults.length > 0 && (
                    <ul className="results">
                      {tripResults.map((place, idx) => (
                        <li key={`${place.name}-${place.lat}-${idx}`}>
                          <button
                            type="button"
                            className="result"
                            onClick={() => {
                              setTrip((prev) => ({ ...prev, to: place, needsTo: false, result: null, failed: false }));
                              setTripQuery('');
                              setTripResults(null);
                            }}
                          >
                            <strong>{place.name}</strong>
                            <small>{place.region}</small>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}

            <div className="trip-when">
              <label>
                <span className="field-label">{t('trip.day')}</span>
                <select
                  value={tripDate}
                  onChange={(e) => setTrip((prev) => ({ ...prev, date: e.target.value }))}
                >
                  {Array.from({ length: 5 }, (_, i) => {
                    const date = addDays(today, i);
                    return <option key={date} value={date}>{fmtRelativeDay(date, today, t, lang)}</option>;
                  })}
                </select>
              </label>
              <label>
                <span className="field-label">{t('trip.hour')}</span>
                <select
                  value={trip.hour}
                  onChange={(e) => setTrip((prev) => ({ ...prev, hour: Number(e.target.value) }))}
                >
                  {Array.from({ length: 24 }, (_, hour) => {
                    const iso = `${today}T${String(hour).padStart(2, '0')}:00`;
                    return <option key={hour} value={hour}>{fmtHour(iso, lang)}</option>;
                  })}
                </select>
              </label>
            </div>
            <button type="button" className="primary-button wide" onClick={onCheckTrip}>
              {t('trip.check')}
            </button>
            {trip.needsTo && <p className="sub" role="status">{t('trip.pickTo')}</p>}
          </section>

          {trip.loading && <p className="screen-loading" role="status">{t('trip.checking')}</p>}
          {trip.failed && <p className="notice">{t('trip.failed')}</p>}
          {!trip.loading && !trip.failed && trip.result && (() => {
            const { assessment, best, km, hours, names } = trip.result;
            const last = assessment.stops.length - 1;
            return (
              <>
                <section className="card verdict" data-verdict={assessment.verdict}>
                  <p className="lead">{t(`trip.${assessment.verdict}`)}</p>
                  <p>{t(`trip.${assessment.verdict}Body`)}</p>
                  <p className="sub">{t('trip.estimate', { km, hours: Math.round(hours * 10) / 10 })}</p>
                  {best && (
                    <p className="best-leave">
                      <Icon name="calendar" className="icon-sm" />
                      {t('trip.bestLeave', {
                        day: fmtRelativeDay(best.departure.slice(0, 10), today, t, lang),
                        atAt: fmtHour(best.departure, lang),
                      })}
                    </p>
                  )}
                </section>
                <section className="card">
                  <ol className="stops">
                    {assessment.stops.map((stop) => {
                      const h = stop.hour;
                      return (
                        <li
                          key={stop.index}
                          className="stop"
                          data-risk={stop.risk >= 3 ? 'high' : stop.risk >= 1 ? 'some' : 'none'}
                        >
                          <span className="stop-dot" />
                          <div className="stop-main">
                            <strong>{stopName(stop, last, names)}</strong>
                            <small>{fmtRelativeDay(stop.eta.slice(0, 10), today, t, lang)}, {fmtHour(stop.eta, lang)}</small>
                          </div>
                          {h ? (
                            <>
                              <Icon name={describeCode(h.code, h.isDay).icon} />
                              <span className="stop-values">
                                <strong>{fmtTemp(h.temp, units.temp)}</strong>
                                <small>{h.pop}% · {fmtWind(h.windKmh, units.wind)}</small>
                              </span>
                            </>
                          ) : (
                            <small className="sub">{t('trip.noData')}</small>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              </>
            );
          })()}
        </div>
        <p className="screen-note">{t('trip.note')}</p>
      </>
    );
  }

  function renderCompare() {
    if (prefs.locations.length < 2) {
      return (
        <div className="cards">
          <section className="card">
            <p className="lead">{t('compare.needMore')}</p>
            <button type="button" className="primary-button wide" onClick={() => onOpenSheet('locations')}>
              {t('compare.add')}
            </button>
          </section>
        </div>
      );
    }
    if (compare.loading) return <p className="screen-loading" role="status">{t('compare.loading')}</p>;

    const places = prefs.locations.slice(0, 4).filter((place) => compare.data[place.id]);
    const best = places.length
      ? places.reduce((a, b) => (discomfort(compare.data[b.id]) < discomfort(compare.data[a.id]) ? b : a))
      : null;

    return (
      <div className="cards">
        {best && (
          <section className="card">
            <p className="lead">{t('compare.best', { name: best.name })}</p>
          </section>
        )}
        <section className="card">
          <h2>{t('compare.title')}</h2>
          <div className="table-scroll" tabIndex={0}>
            <table className="compare">
              <thead>
                <tr>
                  <td />
                  {places.map((p) => <th key={p.id} scope="col">{p.name}</th>)}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t('compare.now')}</th>
                  {places.map((p) => {
                    const pwx = compare.data[p.id];
                    return (
                      <td key={p.id}>
                        <Icon name={describeCode(pwx.current.code, pwx.current.isDay).icon} />
                        <strong>{fmtTemp(pwx.current.temp, units.temp)}</strong>
                      </td>
                    );
                  })}
                </tr>
                <tr><th scope="row">{t('compare.feels')}</th>{places.map((p) => <td key={p.id}>{fmtTemp(compare.data[p.id].current.feels, units.temp)}</td>)}</tr>
                <tr><th scope="row">{t('compare.range')}</th>{places.map((p) => <td key={p.id}>{fmtTemp(compare.data[p.id].daily[0].min, units.temp)}–{fmtTemp(compare.data[p.id].daily[0].max, units.temp)}</td>)}</tr>
                <tr><th scope="row">{t('compare.rain')}</th>{places.map((p) => <td key={p.id}>{compare.data[p.id].daily[0].pop}%</td>)}</tr>
                <tr><th scope="row">{t('compare.wind')}</th>{places.map((p) => <td key={p.id}>{fmtWind(compare.data[p.id].current.windKmh, units.wind)}</td>)}</tr>
                <tr><th scope="row">{t('compare.aqi')}</th>{places.map((p) => <td key={p.id}>{compare.data[p.id].air?.aqi ?? '–'}</td>)}</tr>
                <tr><th scope="row">{t('compare.uv')}</th>{places.map((p) => <td key={p.id}>{Math.round(compare.data[p.id].daily[0].uvMax)}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  function renderClimate() {
    if (climate.loading) return <p className="screen-loading" role="status">{t('climate.loading')}</p>;
    if (climate.failed || !climate.archive) {
      return (
        <div className="notice">
          <p>{t('climate.failed')}</p>
          <button type="button" className="text-button" onClick={onLoadClimate}>{t('action.retry')}</button>
        </div>
      );
    }

    const year = compareLastYear(climate.archive);
    const monsoon = monsoonCompare(climate.archive);
    const history = sameDayHistory(climate.archive);
    const yearLabels = year ? year.rows.flatMap((row, index) => (index % 10 === 0 ? [{ index, text: `${row.date.slice(8)}/${row.date.slice(5, 7)}` }] : [])) : [];

    let difference = 'climate.same';
    if (year?.warmer >= 0.5) difference = 'climate.warmer';
    else if (year?.warmer <= -0.5) difference = 'climate.cooler';

    const monsoonKey = monsoon
      ? `climate.monsoon${monsoon.finished ? 'Done' : ''}${monsoon.change >= 0 ? 'Up' : 'Down'}`
      : null;

    return (
      <>
        <div className="cards">
          {year && (
            <section className="card">
              <h2>{t('climate.vsLastYear')}</h2>
              <p className="lead">{t(difference, { deg: Math.abs(year.warmer) })}</p>
              <SvgMarkup
                html={lineChart({
                  id: 'year',
                  series: [
                    { values: year.rows.map((r) => toUnitTemp(r.max, units.temp)), color: 'var(--c-sun)', fill: true },
                    { values: year.previous.map((r) => toUnitTemp(r.max, units.temp)), color: 'var(--muted)', dashed: true },
                  ],
                  labels: yearLabels,
                  ariaLabel: t('climate.chart'),
                  format: (v) => `${Math.round(v)}°`,
                })}
              />
              <div className="legend">
                <span><i style={{ background: 'var(--c-sun)' }} />{t('climate.thisYear')}</span>
                <span><i style={{ background: 'var(--muted)' }} />{t('climate.lastYear')}</span>
              </div>
              <dl className="tiles">
                <div><dt>{t('climate.rainTotal')}</dt><dd>{year.thisYear.rain} / {year.lastYear.rain} mm</dd></div>
                <div><dt>{t('climate.wetDays')}</dt><dd>{year.thisYear.wetDays} / {year.lastYear.wetDays}</dd></div>
              </dl>
            </section>
          )}
          {monsoon && (
            <section className="card">
              <h2>{t('climate.monsoon', { year: monsoon.year })}</h2>
              <p className="lead">{t(monsoonKey, { mm: monsoon.total, pct: Math.abs(monsoon.change) })}</p>
              <SvgMarkup
                html={lineChart({
                  id: 'monsoon',
                  series: [
                    { values: monsoon.current.map((r) => r.total), color: 'var(--c-rain)', fill: true },
                    { values: monsoon.previous.map((r) => r.total), color: 'var(--muted)', dashed: true },
                  ],
                  labels: [0, 30, 61, 92]
                    .filter((index) => index < monsoon.current.length)
                    .map((index) => ({ index, text: fmtMonth(monsoon.current[index].date, lang) })),
                  min: 0,
                  ariaLabel: t('climate.monsoonChart'),
                })}
              />
              <div className="legend">
                <span><i style={{ background: 'var(--c-rain)' }} />{monsoon.year}</span>
                <span><i style={{ background: 'var(--muted)' }} />{monsoon.year - 1}</span>
              </div>
            </section>
          )}
          {history.length > 0 && (
            <section className="card">
              <h2>{t('climate.sameDay')}</h2>
              <ul className="history">
                {history.map((row) => (
                  <li key={row.date}>
                    <span>{row.date.slice(0, 4)}</span>
                    <span className="sub">{fmtLongDate(row.date, lang)}</span>
                    <strong>{fmtTemp(row.min, units.temp)}–{fmtTemp(row.max, units.temp)}</strong>
                    <span className="day-pop">{row.rain} mm</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <p className="screen-note">{t('climate.note')}</p>
      </>
    );
  }

  return (
    <>
      <ScreenHead t={t} location={location} titleKey="plan.title" onOpenSheet={onOpenSheet} />
      <div className="pills">
        {SEGMENTS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === segment}
            onClick={() => setUi((prev) => ({ ...prev, planSegment: id }))}
          >
            {t(`seg.${id}`)}
          </button>
        ))}
      </div>
      {segment === 'best' && renderBestDay()}
      {segment === 'trip' && renderTrip()}
      {segment === 'compare' && renderCompare()}
      {segment === 'climate' && renderClimate()}
    </>
  );
}
