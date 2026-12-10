import { useEffect, useRef } from 'react';
import { BADGES, earnedBadges } from '../lib/achievements.jsx';
import { lineChart } from '../lib/charts.jsx';
import {
  dateOf, fmtClock, fmtHour, fmtLongDate, fmtTemp, fmtWeekday, fmtWind, formatParams, toUnitTemp,
} from '../lib/format.jsx';
import { buildAlerts } from '../lib/insights.jsx';
import { PERSONAS, hiddenCards, rankCards } from '../lib/personas.jsx';
import { describeCode } from '../lib/weather-codes.jsx';
import { AlertRows } from './AlertRows.jsx';
import { Icon, SvgMarkup } from './Icon.jsx';
import { PlacePicker } from './PlacePicker.jsx';

const THRESHOLDS = [
  { id: 'rain', label: 'settings.alertRain', min: 30, max: 90, step: 10 },
  { id: 'heat', label: 'settings.alertHeat', min: 30, max: 48, step: 1 },
  { id: 'wind', label: 'settings.alertWind', min: 20, max: 80, step: 5 },
  { id: 'aqi', label: 'settings.alertAqi', min: 50, max: 300, step: 25 },
];

const REPORT_TYPES = [
  { id: 'clear', icon: 'sun' },
  { id: 'rain', icon: 'rain' },
  { id: 'heavyRain', icon: 'rain' },
  { id: 'waterlogging', icon: 'drop' },
  { id: 'storm', icon: 'storm' },
  { id: 'fog', icon: 'fog' },
  { id: 'heat', icon: 'heat' },
  { id: 'dust', icon: 'wind' },
];

function thresholdLabel(id, value, units) {
  if (id === 'rain') return `${value}%`;
  if (id === 'heat') return fmtTemp(value, units.temp);
  if (id === 'wind') return fmtWind(value, units.wind);
  return String(value);
}

function Segmented({ options, selected, onSelect }) {
  return (
    <div className="segmented">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={opt.value === selected}
          onClick={() => onSelect(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function SheetModal({
  openSheet,
  sheetDate,
  ctx,
  draft,
  setDraft,
  notifyBlocked,
  onClose,
  onSelectLocation,
  onAddLocation,
  onRemoveLocation,
  onSetPref,
  onSetThreshold,
  onTogglePersona,
  onToggleBigText,
  onToggleNotify,
  onToggleCard,
  onMoveCard,
  onResetLayout,
  onResetAll,
  onLogout,
  onPostReport,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (openSheet) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [openSheet]);

  const { t, prefs, wx, lang, units } = ctx;

  function renderTitleKey() {
    if (openSheet === 'locations') return 'locations.title';
    if (openSheet === 'settings') return 'settings.title';
    if (openSheet === 'customize') return 'customize.title';
    if (openSheet === 'alerts') return 'alerts.title';
    if (openSheet === 'report') return 'people.sheet';
    return null;
  }

  function renderDayTitle() {
    if (!wx || !sheetDate) return '';
    const today = dateOf(wx.current.time);
    return sheetDate === today ? t('day.today') : fmtLongDate(sheetDate, lang);
  }

  function renderBody() {
    if (openSheet === 'locations') {
      return (
        <>
          <ul className="results">
            {prefs.locations.map((place) => (
              <li key={place.id} className="saved-place">
                <button
                  type="button"
                  className="result"
                  aria-current={place.id === prefs.activeLocationId}
                  onClick={() => {
                    onSelectLocation(place.id);
                    onClose();
                  }}
                >
                  <strong>{place.name}</strong>
                  <small>{place.region ?? ''}</small>
                </button>
                {prefs.locations.length > 1 && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={t('locations.remove', { name: place.name })}
                    onClick={() => onRemoveLocation(place.id)}
                  >
                    <Icon name="close" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <PlacePicker
            t={t}
            showPopular={false}
            onAddLocation={(place) => {
              onAddLocation(place);
              onClose();
            }}
          />
        </>
      );
    }

    if (openSheet === 'settings') {
      const earned = earnedBadges(prefs.stats);
      return (
        <>
          {ctx.auth?.user && (
            <div className="account-pill">
              <div>
                <strong>{ctx.auth.user.name}</strong>
                <small>{ctx.auth.user.email}</small>
              </div>
              <button type="button" className="text-button" onClick={onLogout}>
                Log Out
              </button>
            </div>
          )}
          <h3>{t('settings.profile')}</h3>
          <label className="field">
            <span>{t('settings.name')}</span>
            <input
              type="text"
              maxLength={30}
              autoComplete="given-name"
              value={prefs.name}
              onChange={(e) => onSetPref('name', e.target.value)}
            />
          </label>
          <p className="field"><span>{t('settings.language')}</span></p>
          <Segmented
            selected={prefs.lang}
            options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिन्दी' }]}
            onSelect={(val) => onSetPref('lang', val)}
          />

          <h3>{t('settings.interests')}</h3>
          <div className="personas">
            {PERSONAS.map(({ id, icon }) => {
              const selected = prefs.personas.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  className="persona"
                  aria-pressed={selected}
                  onClick={() => onTogglePersona(id)}
                >
                  <span className="persona-icon"><Icon name={icon} /></span>
                  <span>
                    <strong>{t(`persona.${id}.name`)}</strong>
                    <small>{t(`persona.${id}.desc`)}</small>
                  </span>
                  <span className="persona-check">{selected ? <Icon name="check" /> : null}</span>
                </button>
              );
            })}
          </div>

          <h3>{t('settings.alerts')}</h3>
          {THRESHOLDS.map(({ id, label, min, max, step }) => (
            <label key={id} className="slider">
              <span>
                {t(label)} <output>{thresholdLabel(id, prefs.thresholds[id], units)}</output>
              </span>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={prefs.thresholds[id]}
                onChange={(e) => onSetThreshold(id, Number(e.target.value))}
              />
            </label>
          ))}
          <p className="sub">{t('alerts.note')}</p>

          <h3>{t('settings.theme')}</h3>
          <Segmented
            selected={prefs.theme}
            options={[
              { value: 'auto', label: t('settings.themeAuto') },
              { value: 'light', label: t('settings.themeLight') },
              { value: 'dark', label: t('settings.themeDark') },
            ]}
            onSelect={(val) => onSetPref('theme', val)}
          />
          <p className="field"><span>{t('settings.tempUnit')}</span></p>
          <Segmented
            selected={units.temp}
            options={[{ value: 'c', label: '°C' }, { value: 'f', label: '°F' }]}
            onSelect={(val) => onSetPref('units.temp', val)}
          />
          <p className="field"><span>{t('settings.windUnit')}</span></p>
          <Segmented
            selected={units.wind}
            options={[{ value: 'kmh', label: 'km/h' }, { value: 'mph', label: 'mph' }]}
            onSelect={(val) => onSetPref('units.wind', val)}
          />

          <label className="switch-row">
            <span>
              <strong>{t('settings.bigText')}</strong>
              <small className="sub">{t('settings.bigTextHint')}</small>
            </span>
            <input type="checkbox" checked={Boolean(prefs.bigText)} onChange={onToggleBigText} />
          </label>

          <h3>{t('settings.badges')}</h3>
          <p className="streak">
            <Icon name="flame" />
            <strong>{t('settings.streak', { n: prefs.stats.streak })}</strong>
            <span className="sub">{t('settings.bestStreak', { n: prefs.stats.best })}</span>
          </p>
          <ul className="badges">
            {BADGES.map(({ id, icon }) => (
              <li key={id} className="badge" data-earned={earned.includes(id)}>
                <Icon name={icon} />
                <span>{t(`badge.${id}`)}</span>
              </li>
            ))}
          </ul>

          <button type="button" className="wide-button danger" onClick={onResetAll}>
            {t('settings.reset')}
          </button>
        </>
      );
    }

    if (openSheet === 'customize') {
      const { order } = rankCards(prefs, wx);
      const hidden = hiddenCards(prefs);
      return (
        <>
          <p className="sub">{t(prefs.layout.order ? 'customize.manual' : 'customize.smart')}</p>
          <ul className="layout-list">
            {order.map((id, index) => {
              const card = t(`card.${id}`);
              return (
                <li key={id} className="layout-row">
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={!hidden.includes(id)}
                      onChange={() => onToggleCard(id)}
                      aria-label={t('customize.toggle', { card })}
                    />
                    <span>{card}</span>
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={index === 0}
                    aria-label={t('customize.up', { card })}
                    onClick={() => onMoveCard(id, -1)}
                  >
                    <Icon name="up" />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={index === order.length - 1}
                    aria-label={t('customize.down', { card })}
                    onClick={() => onMoveCard(id, 1)}
                  >
                    <Icon name="down" />
                  </button>
                </li>
              );
            })}
          </ul>
          {(prefs.layout.order || prefs.layout.hidden) && (
            <button type="button" className="wide-button" onClick={onResetLayout}>
              {t('customize.reset')}
            </button>
          )}
        </>
      );
    }

    if (openSheet === 'day' && wx && sheetDate) {
      const day = wx.daily.find((d) => d.date === sheetDate);
      if (!day) return null;
      const hours = wx.hourly.filter((h) => dateOf(h.time) === sheetDate);
      const condition = describeCode(day.code);
      const chartSvg = hours.length > 2
        ? lineChart({
          id: 'day-temp',
          series: [{ values: hours.map((h) => toUnitTemp(h.temp, units.temp)), color: 'var(--accent)', fill: true }],
          labels: hours.flatMap((h, index) => (index % 6 === 0 ? [{ index, text: fmtHour(h.time, lang) }] : [])),
          ariaLabel: t('day.tempChart'),
          format: (v) => `${Math.round(v)}°`,
        })
        : null;

      return (
        <>
          <div className="metric-row">
            <Icon name={condition.icon} className="icon-lg" />
            <div>
              <p className="lead">{t(`wx.${condition.key}`)}</p>
              <p className="sub">{fmtTemp(day.min, units.temp)} – {fmtTemp(day.max, units.temp)}</p>
            </div>
          </div>
          <dl className="tiles">
            <div><dt>{t('day.rainTotal')}</dt><dd>{Math.round(day.precipMm)} mm · {day.pop}%</dd></div>
            <div><dt>{t('day.windMax')}</dt><dd>{fmtWind(day.windMax, units.wind)}</dd></div>
            <div><dt>{t('sun.sunrise')}</dt><dd>{fmtClock(day.sunrise, lang)}</dd></div>
            <div><dt>{t('sun.sunset')}</dt><dd>{fmtClock(day.sunset, lang)}</dd></div>
          </dl>
          <h3>{t('day.title')}</h3>
          {chartSvg ? <SvgMarkup html={chartSvg} /> : <p className="sub">{t('day.noHours')}</p>}
          <ul className="hour-list">
            {hours.filter((_, i) => i % 2 === 0).map((h) => (
              <li key={h.time}>
                <span>{fmtHour(h.time, lang)}</span>
                <Icon name={describeCode(h.code, h.isDay).icon} />
                <strong>{fmtTemp(h.temp, units.temp)}</strong>
                <span className="day-pop">{h.pop}%</span>
                <span className="sub">{fmtWind(h.windKmh, units.wind)}</span>
              </li>
            ))}
          </ul>
        </>
      );
    }

    if (openSheet === 'alerts') {
      const alerts = wx ? buildAlerts(wx, prefs.thresholds) : [];
      const todayCtx = wx ? { ...ctx, today: wx.current.time.slice(0, 10) } : ctx;
      return (
        <>
          <h3>{t('alerts.now')}</h3>
          {alerts.length ? (
            <ul><AlertRows ctx={todayCtx} alerts={alerts} /></ul>
          ) : (
            <p className="all-clear"><Icon name="check" /><span>{t('alerts.noneNow')}</span></p>
          )}
          <p className="sub">{t('alerts.note')}</p>
          <label className="switch-row">
            <span>
              <strong>{t('alerts.notify')}</strong>
              <small className="sub">{t(notifyBlocked ? 'alerts.notifyBlocked' : 'alerts.notifyHint')}</small>
            </span>
            <input type="checkbox" checked={Boolean(prefs.notifications)} onChange={onToggleNotify} />
          </label>
          <h3>{t('alerts.history')}</h3>
          {Array.isArray(prefs.alertLog) && prefs.alertLog.length ? (
            <ul>
              {prefs.alertLog.map((entry, idx) => (
                <li key={`${entry.id}-${entry.date}-${idx}`} className="alert-log" data-severity={entry.severity}>
                  <Icon name={entry.icon} className="icon-sm" />
                  <div>
                    <span>{t(`alert.${entry.id}`, formatParams(entry.params, { ...ctx, today: entry.date }))}</span>
                    <small className="sub">{entry.place} · {fmtWeekday(entry.date, lang)} {entry.date.slice(8)}</small>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="sub">{t('alerts.noHistory')}</p>
          )}
        </>
      );
    }

    if (openSheet === 'report') {
      return (
        <>
          <div className="report-types">
            {REPORT_TYPES.map((rt) => (
              <button
                key={rt.id}
                type="button"
                className="report-type"
                aria-pressed={draft.type === rt.id}
                onClick={() => setDraft((d) => ({ ...d, type: rt.id, message: '' }))}
              >
                <Icon name={rt.icon} />
                <span>{t(`report.${rt.id}`)}</span>
              </button>
            ))}
          </div>
          <label className="field">
            <span>{t('people.noteField')}</span>
            <input
              type="text"
              maxLength={140}
              autoComplete="off"
              value={draft.note}
              onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
            />
          </label>
          <label className="field">
            <span>{t('people.nameField')}</span>
            <input
              type="text"
              maxLength={24}
              autoComplete="off"
              value={prefs.displayName}
              onChange={(e) => onSetPref('displayName', e.target.value)}
            />
          </label>
          <button
            type="button"
            className="primary-button wide"
            disabled={draft.posting}
            onClick={onPostReport}
          >
            {t('people.post')}
          </button>
          <p className="sub" role="status">{draft.message ?? ''}</p>
          <p className="sub">{t('people.note')}</p>
        </>
      );
    }

    return null;
  }

  const titleKey = renderTitleKey();
  const title = titleKey ? t(titleKey) : renderDayTitle();

  return (
    <dialog
      ref={dialogRef}
      id="sheet"
      className="sheet"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      {openSheet && (
        <>
          <div className="sheet-head">
            <h2>{title}</h2>
            <button type="button" className="icon-button" onClick={onClose} aria-label={t('action.close')}>
              <Icon name="close" />
            </button>
          </div>
          <div className="sheet-body">{renderBody()}</div>
        </>
      )}
    </dialog>
  );
}
