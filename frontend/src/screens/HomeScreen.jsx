import { daylightMinutes, goldenHourStart, moonPhase } from '../lib/astro.jsx';
import { moonSvg, ring } from '../lib/charts.jsx';
import {
  aqiBand, compassPoint, dateOf, fmtClock, fmtHour, fmtLongDate, fmtRelativeDay, fmtTemp,
  fmtVisibility, fmtWeekday, fmtWind, formatParams, hourOf, minutesOf, toUnitTemp, uvBand,
} from '../lib/format.jsx';
import { buildAlerts, buildInsights, firstRain, sprayWindow } from '../lib/insights.jsx';
import { dayParts, headline, rateActivities, wearAdvice } from '../lib/lifestyle.jsx';
import { rankCards } from '../lib/personas.jsx';
import { describeCode } from '../lib/weather-codes.jsx';
import { AlertRows } from '../components/AlertRows.jsx';
import { Icon, SvgMarkup } from '../components/Icon.jsx';
import { ReportRow, ageLabel } from '../components/ReportRow.jsx';

const IMD_WARNINGS_URL = 'https://mausam.imd.gov.in/';
const MAX_INSIGHTS = 4;

export const LEVEL_COLOR = {
  great: 'var(--good)',
  good: 'var(--accent)',
  fair: 'var(--watch)',
  poor: 'var(--warn)',
};

export const AQI_COLOR = {
  good: '#37c47d',
  moderate: '#e8c22e',
  sensitive: '#ee8a2c',
  unhealthy: '#e5534b',
  veryUnhealthy: '#a35fc7',
  hazardous: '#8b2f4b',
};

const HOURLY_METRICS = {
  temp: { value: (h) => h.temp, label: (h, units) => `${toUnitTemp(h.temp, units.temp)}°` },
  rain: { value: (h) => h.pop, label: (h) => `${h.pop}%` },
  wind: { value: (h) => h.windKmh, label: (h) => String(Math.round(h.windKmh)) },
  humidity: { value: (h) => h.humidity ?? 0, label: (h) => `${Math.round(h.humidity ?? 0)}%` },
};

function greetingKey(hour) {
  if (hour >= 5 && hour < 12) return 'greeting.morning';
  if (hour >= 12 && hour < 17) return 'greeting.afternoon';
  if (hour >= 17 && hour < 22) return 'greeting.evening';
  return 'greeting.night';
}

export function HomeScreen({
  ctx,
  location,
  ui,
  setUi,
  speaking,
  refreshing,
  onOpenSheet,
  onSelectLocation,
  onSpeak,
  onShare,
  onRetry,
  onOpenDay,
  onConfirmReport,
  onNavigate,
}) {
  const { wx, t, prefs, lang, units, status, reports } = ctx;

  function renderTopBar(alertCount = 0) {
    return (
      <div className="hero-top">
        <button
          type="button"
          className="place-button"
          onClick={() => onOpenSheet('locations')}
          aria-label={t('hero.changeLocation', { name: location.name })}
        >
          <Icon name="pin" />
          <span>{location.name}</span>
          <Icon name="chevron" className="icon-sm" />
        </button>
        <div className="top-actions">
          <button
            type="button"
            className={`icon-button${refreshing ? ' is-spinning' : ''}`}
            onClick={onRetry}
            disabled={refreshing}
            aria-label={t('action.retry')}
            title={t('action.retry')}
          >
            <Icon name="refresh" />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => onOpenSheet('alerts')}
            aria-label={t('hero.alerts')}
          >
            <Icon name="bell" />
            {alertCount > 0 && <span className="dot">{alertCount}</span>}
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => onOpenSheet('settings')}
            aria-label={t('hero.settings')}
          >
            <Icon name="gear" />
          </button>
        </div>
      </div>
    );
  }

  if (!wx) {
    return (
      <>
        <header className="hero">
          {renderTopBar(0)}
          <p className="hero-loading" role="status">{t('status.loading')}</p>
        </header>
        <div className="skeleton-cards" aria-hidden="true">
          <div className="skeleton-card tall" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
      </>
    );
  }

  const today = dateOf(wx.current.time);
  const fullCtx = { ...ctx, today };
  const alerts = buildAlerts(wx, prefs.thresholds);
  const insights = buildInsights(wx, prefs.personas, prefs.thresholds);
  const { current, daily, air } = wx;
  const condition = describeCode(current.code, current.isDay);
  const greeting = t(greetingKey(hourOf(current.time)));
  const name = prefs.name.trim();
  const summary = headline(wx, prefs.thresholds);

  const quickStats = [
    { label: t('stat.rain'), value: `${wx.hourly[0].pop}%`, icon: 'drop' },
    { label: t('stat.humidity'), value: `${Math.round(current.humidity)}%`, icon: 'drop' },
    { label: t('stat.wind'), value: fmtWind(current.windKmh, units.wind), icon: 'wind' },
    { label: t('stat.uv'), value: String(Math.round(daily[0].uvMax)), icon: 'sun' },
  ];
  if (air) quickStats.push({ label: t('stat.aqi'), value: String(air.aqi), icon: 'lungs' });

  function renderCardBody(id) {
    if (id === 'forYou') {
      return (
        <ul className="insights">
          {insights.slice(0, MAX_INSIGHTS).map((item, idx) => (
            <li key={`${item.titleKey}-${idx}`} className="insight" data-severity={item.severity}>
              <span className="insight-icon"><Icon name={item.icon} /></span>
              <div>
                <h3>{t(item.titleKey)}</h3>
                <p>{t(item.bodyKey, formatParams(item.params, fullCtx))}</p>
              </div>
            </li>
          ))}
        </ul>
      );
    }

    if (id === 'wear') {
      const items = wearAdvice(wx);
      if (!items.length) return <p className="sub">{t('wear.none')}</p>;
      return (
        <ul className="wear">
          {items.map((item) => (
            <li key={item.id}>
              <Icon name={item.icon} />
              <span>{t(`wear.${item.id}`)}</span>
            </li>
          ))}
        </ul>
      );
    }

    if (id === 'hourly') {
      const metricId = ui.metric ?? 'temp';
      const metric = HOURLY_METRICS[metricId];
      const hours = wx.hourly.slice(0, 24);
      const column = 62;
      const height = 74;
      const values = hours.map(metric.value);
      const low = Math.min(...values);
      const span = Math.max(Math.max(...values) - low, 1);
      const point = (value, i) => ({
        x: i * column + column / 2,
        y: height - 12 - ((value - low) / span) * (height - 38),
      });
      const line = hours.map((_, i) => {
        const { x, y } = point(values[i], i);
        return `${x},${y.toFixed(1)}`;
      }).join(' ');

      return (
        <>
          <div className="pills">
            {Object.keys(HOURLY_METRICS).map((mId) => (
              <button
                key={mId}
                type="button"
                aria-pressed={mId === metricId}
                onClick={() => setUi((prev) => ({ ...prev, metric: mId }))}
              >
                {t(`metric.${mId}`)}
              </button>
            ))}
          </div>
          <div className="hourly-scroll" tabIndex={0} role="group" aria-label={t('card.hourly')}>
            <div className="hourly-track" style={{ width: `${column * hours.length}px` }}>
              <div className="hour-row">
                {hours.map((h, i) => (
                  <div key={h.time} className="hour">
                    <span className="hour-time">{i === 0 ? t('hour.now') : fmtHour(h.time, lang)}</span>
                    <Icon name={describeCode(h.code, h.isDay).icon} />
                  </div>
                ))}
              </div>
              <svg
                className="hourly-curve"
                viewBox={`0 0 ${column * hours.length} ${height}`}
                width={column * hours.length}
                height={height}
                aria-hidden="true"
              >
                <polyline points={line} />
                {hours.map((h, i) => {
                  const { x, y } = point(values[i], i);
                  return (
                    <g key={h.time}>
                      <circle cx={x} cy={y.toFixed(1)} r="3" />
                      <text x={x} y={(y - 10).toFixed(1)}>{metric.label(h, units)}</text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
          <ul className="parts">
            {dayParts(wx).map((part) => (
              <li key={part.id}>
                <span className="sub">{t(`part.${part.id}`)}</span>
                <Icon name={describeCode(part.code, part.isDay).icon} />
                <strong>{fmtTemp(part.temp, units.temp)}</strong>
                <span className="part-pop">{part.pop >= 20 ? `${part.pop}%` : ''}</span>
              </li>
            ))}
          </ul>
        </>
      );
    }

    if (id === 'daily') {
      const showAll = ui.allDays;
      const days = wx.daily.slice(0, showAll ? 14 : 7);
      const low = Math.min(...days.map((d) => d.min));
      const span = Math.max(Math.max(...days.map((d) => d.max)) - low, 1);

      return (
        <>
          <ul className="days">
            {days.map((day) => {
              const left = ((day.min - low) / span) * 100;
              const width = Math.max(((day.max - day.min) / span) * 100, 4);
              const label = day.date === today ? t('day.today') : fmtWeekday(day.date, lang);
              return (
                <li key={day.date}>
                  <button type="button" className="day" onClick={() => onOpenDay(day.date)}>
                    <span className="day-name">{label}</span>
                    <Icon name={describeCode(day.code).icon} />
                    <span className="day-pop">{day.pop >= 20 ? `${day.pop}%` : ''}</span>
                    <span className="day-low">{fmtTemp(day.min, units.temp)}</span>
                    <span className="range">
                      <span style={{ left: `${left.toFixed(1)}%`, width: `${width.toFixed(1)}%` }} />
                    </span>
                    <span className="day-high">{fmtTemp(day.max, units.temp)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {wx.daily.length > 7 && (
            <button
              type="button"
              className="link-button"
              onClick={() => setUi((prev) => ({ ...prev, allDays: !prev.allDays }))}
            >
              {t(showAll ? 'daily.less' : 'daily.more')}
            </button>
          )}
        </>
      );
    }

    if (id === 'activities') {
      return (
        <ul className="activities">
          {rateActivities(wx).map((item) => (
            <li key={item.id}>
              <SvgMarkup
                html={ring({ value: item.score, size: 54, stroke: 6, color: LEVEL_COLOR[item.level], label: String(item.score) })}
              />
              <div>
                <strong>{t(`act.${item.id}`)}</strong>
                <small>{item.time ? t('act.bestAt', { at: fmtHour(item.time, lang) }) : t('act.none')}</small>
              </div>
            </li>
          ))}
        </ul>
      );
    }

    if (id === 'rain') {
      const hours = wx.hourly.slice(0, 24);
      const start = firstRain(wx.hourly, prefs.thresholds.rain);
      const total = Math.round(hours.reduce((mm, h) => mm + h.precipMm, 0));
      return (
        <>
          <p className="lead">{start ? t('rain.from', { at: fmtHour(start.time, lang) }) : t('rain.none')}</p>
          {total > 0 && <p className="sub">{t('rain.total', { mm: total })}</p>}
          <div className="bars" role="img" aria-label={t('rain.chart')}>
            {hours.map((h) => (
              <span key={h.time} className="bar" style={{ height: `${Math.max(h.pop, 3)}%` }} data-wet={h.pop >= 50} />
            ))}
          </div>
          <div className="bar-ticks" aria-hidden="true">
            {[0, 6, 12, 18].map((i) => (
              <span key={i}>{i === 0 ? t('hour.now') : fmtHour(hours[i]?.time ?? hours[0].time, lang)}</span>
            ))}
          </div>
        </>
      );
    }

    if (id === 'air') {
      if (!wx.air) return <p className="sub">{t('air.unavailable')}</p>;
      const { aqi, pm25, pm10 } = wx.air;
      const band = aqiBand(aqi);
      return (
        <div className="metric-row">
          <SvgMarkup
            html={ring({ value: aqi, max: 300, size: 76, stroke: 8, color: AQI_COLOR[band], label: String(aqi) })}
          />
          <div>
            <p className="lead">{t(`aqi.${band}`)}</p>
            <p className="sub">{t('air.scale')} · PM2.5 {Math.round(pm25)} · PM10 {Math.round(pm10)}</p>
          </div>
        </div>
      );
    }

    if (id === 'sun') {
      const { sunrise, sunset, uvMax } = wx.daily[0];
      const now = minutesOf(wx.current.time);
      const rise = minutesOf(sunrise);
      const set = minutesOf(sunset);
      const progress = Math.min(Math.max((now - rise) / (set - rise), 0), 1);
      const isUp = now >= rise && now <= set;
      const angle = Math.PI * (1 - progress);
      const x = 100 + 90 * Math.cos(angle);
      const y = 80 - 70 * Math.sin(angle);
      return (
        <>
          <svg className="sun-arc" viewBox="0 0 200 92" aria-hidden="true">
            <path className="sun-track" d="M10 80A90 70 0 0 1 190 80" />
            {progress > 0 && (
              <path
                className="sun-done"
                pathLength="100"
                strokeDasharray={`${(progress * 100).toFixed(1)} 100`}
                d="M10 80A90 70 0 0 1 190 80"
              />
            )}
            <path className="sun-horizon" d="M0 80H200" />
            {isUp && <circle className="sun-dot" cx={x.toFixed(1)} cy={y.toFixed(1)} r="7" />}
          </svg>
          <dl className="pairs pairs-3">
            <div><dt>{t('sun.sunrise')}</dt><dd>{fmtClock(sunrise, lang)}</dd></div>
            <div><dt>{t('sun.sunset')}</dt><dd>{fmtClock(sunset, lang)}</dd></div>
            <div><dt>{t('sun.uvToday')}</dt><dd>{Math.round(uvMax)} · {t(`uv.${uvBand(uvMax)}`)}</dd></div>
          </dl>
        </>
      );
    }

    if (id === 'moon') {
      const moon = moonPhase(today);
      const { sunrise, sunset } = wx.daily[0];
      const minutes = daylightMinutes(sunrise, sunset);
      return (
        <>
          <div className="moon-row">
            <SvgMarkup html={moonSvg(moon.fraction)} />
            <div>
              <p className="lead">{t(`moon.${moon.name}`)}</p>
              <p className="sub">{t('moon.lit', { pct: moon.illumination })}</p>
            </div>
          </div>
          <dl className="pairs">
            <div><dt>{t('moon.daylight')}</dt><dd>{t('moon.daylightValue', { h: Math.floor(minutes / 60), m: minutes % 60 })}</dd></div>
            <div><dt>{t('moon.golden')}</dt><dd>{fmtClock(goldenHourStart(sunset), lang)}</dd></div>
          </dl>
        </>
      );
    }

    if (id === 'wind') {
      const { windKmh, gustKmh, windDir } = wx.current;
      const direction = t(`dir.${compassPoint(windDir)}`);
      return (
        <div className="wind">
          <svg className="compass" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="44" />
            <text x="50" y="18">N</text>
            <path className="needle" transform={`rotate(${(windDir + 180) % 360} 50 50)`} d="M50 22l10 20H54v34h-8V42h-6z" />
          </svg>
          <div>
            <p className="metric">{fmtWind(windKmh, units.wind)}</p>
            <p className="sub">{t('wind.from', { dir: direction })}</p>
            <p className="sub">{t('wind.gusts', { wind: fmtWind(gustKmh, units.wind) })}</p>
          </div>
        </div>
      );
    }

    if (id === 'details') {
      const { humidity, pressure, cloud } = wx.current;
      return (
        <dl className="tiles">
          <div><dt>{t('details.humidity')}</dt><dd>{Math.round(humidity)}%</dd></div>
          <div><dt>{t('details.pressure')}</dt><dd>{Math.round(pressure)} hPa</dd></div>
          <div><dt>{t('details.visibility')}</dt><dd>{fmtVisibility(wx.hourly[0].visibility)}</dd></div>
          <div><dt>{t('details.cloud')}</dt><dd>{Math.round(cloud)}%</dd></div>
        </dl>
      );
    }

    if (id === 'farm') {
      const nextDays = wx.daily.slice(0, 3);
      const rain = Math.round(nextDays.reduce((mm, d) => mm + d.precipMm, 0));
      const loss = Math.round(nextDays.reduce((mm, d) => mm + d.et0, 0));
      const soil = wx.hourly[0].soil;
      const spray = sprayWindow(wx.hourly);
      const sprayText = spray
        ? `${fmtRelativeDay(dateOf(spray.from), today, t, lang)}, ${fmtHour(spray.from, lang)}–${fmtHour(spray.to, lang)}`
        : t('farm.noWindow');
      return (
        <>
          <dl className="tiles">
            <div><dt>{t('farm.soil')}</dt><dd>{soil == null ? '–' : `${Math.round(soil * 100)}%`}</dd></div>
            <div><dt>{t('farm.rain3')}</dt><dd>{rain} mm</dd></div>
            <div><dt>{t('farm.loss')}</dt><dd>{loss} mm</dd></div>
            <div><dt>{t('farm.spray')}</dt><dd>{sprayText}</dd></div>
          </dl>
          <button type="button" className="link-button" onClick={() => onNavigate('farm')}>
            {t('link.openFarm')}
            <Icon name="arrow" className="icon-sm" />
          </button>
        </>
      );
    }

    if (id === 'community') {
      const list = reports?.list ?? [];
      return (
        <>
          {list.length > 0 ? (
            <ul className="reports">
              {list.slice(0, 3).map((report) => (
                <ReportRow key={report.id} t={t} prefs={prefs} report={report} onConfirm={onConfirmReport} />
              ))}
            </ul>
          ) : (
            <p className="sub">{t(reports?.failed ? 'people.failed' : 'people.empty')}</p>
          )}
          <button type="button" className="link-button" onClick={() => onNavigate('community')}>
            {t('link.openPeople')}
            <Icon name="arrow" className="icon-sm" />
          </button>
        </>
      );
    }

    return null;
  }

  return (
    <>
      <header className="hero">
        {renderTopBar(alerts.length)}
        {prefs.locations.length >= 2 && (
          <div className="chips">
            {prefs.locations.map((place) => (
              <button
                key={place.id}
                type="button"
                className="chip"
                aria-pressed={place.id === prefs.activeLocationId}
                onClick={() => onSelectLocation(place.id)}
              >
                {place.name}
              </button>
            ))}
          </div>
        )}
        <p className="hero-greeting">{name ? `${greeting}, ${name}` : greeting}</p>
        <p className="hero-date">{fmtLongDate(current.time, lang)}</p>
        <div className="hero-main">
          <p className="hero-temp">{fmtTemp(current.temp, units.temp)}</p>
          <Icon name={condition.icon} className="hero-icon" />
        </div>
        <p className="hero-condition">{t(`wx.${condition.key}`)}</p>
        <p className="hero-meta">
          <span>{t('hero.feels', { temp: fmtTemp(current.feels, units.temp) })}</span>
          <span>{t('hero.high', { temp: fmtTemp(daily[0].max, units.temp) })}</span>
          <span>{t('hero.low', { temp: fmtTemp(daily[0].min, units.temp) })}</span>
        </p>
        <p className="hero-summary">{t(summary.key, formatParams(summary.params, fullCtx))}</p>
        <dl className="stats">
          {quickStats.map((stat) => (
            <div key={stat.label}>
              <Icon name={stat.icon} />
              <dd>{stat.value}</dd>
              <dt>{stat.label}</dt>
            </div>
          ))}
        </dl>
        <div className="hero-actions">
          <button type="button" onClick={onSpeak}>
            <Icon name={speaking ? 'stop' : 'speaker'} />
            <span>{t(speaking ? 'hero.stop' : 'hero.listen')}</span>
          </button>
          <button type="button" onClick={onShare}>
            <Icon name="share" />
            <span>{t('hero.share')}</span>
          </button>
          <button type="button" onClick={() => onOpenSheet('report')}>
            <Icon name="megaphone" />
            <span>{t('hero.report')}</span>
          </button>
        </div>
        <p className="hero-updated">
          {t('status.updated', { age: ageLabel(wx.fetchedAt, t) })}
          {wx.models > 1 ? ` · ${t('status.blended', { n: wx.models })}` : ''}
        </p>
      </header>

      {(status === 'demo' || status === 'offline') && (
        <div className="notice" role="status">
          <p>{status === 'demo' ? t('status.demo') : t('status.offline', { age: ageLabel(wx.fetchedAt, t) })}</p>
          <button type="button" className="text-button" onClick={onRetry}>{t('action.retry')}</button>
        </div>
      )}

      {alerts.length > 0 && (
        <section className="alerts" aria-label={t('settings.alerts')}>
          <ul><AlertRows ctx={fullCtx} alerts={alerts} /></ul>
          <p className="alerts-note">
            {t('alerts.note')}{' '}
            <a href={IMD_WARNINGS_URL} target="_blank" rel="noopener noreferrer">{t('alerts.official')}</a>
          </p>
        </section>
      )}

      <div className="cards">
        {rankCards(prefs, wx).visible.map(({ id, why }) => (
          <section key={id} className="card" data-card={id} aria-labelledby={`card-${id}`}>
            <h2 id={`card-${id}`}>{t(`card.${id}`)}</h2>
            {why && <p className="why">{t(why)}</p>}
            {renderCardBody(id)}
          </section>
        ))}
      </div>

      <footer className="footer">
        <button type="button" className="wide-button" onClick={() => onOpenSheet('customize')}>
          {t('action.customize')}
        </button>
        <p>{t('footer.source')}</p>
        <p>{t('footer.note')}</p>
      </footer>
    </>
  );
}
