import { lineChart, ring } from '../lib/charts.jsx';
import { aqiBand, dateOf, fmtHour, fmtTemp, formatParams } from '../lib/format.jsx';
import {
  CONDITIONS, bestOutdoorHour, conditionAdvice, heatBand, heatIndex, mainPollutant, pollutantLevels,
  safeHours, uvWindow,
} from '../lib/health.jsx';
import { Icon, SvgMarkup } from '../components/Icon.jsx';
import { ScreenHead } from '../components/ScreenHead.jsx';
import { AQI_COLOR } from './HomeScreen.jsx';

const everySix = (hours, lang) => hours.flatMap((h, index) => (index % 6 === 0 ? [{ index, text: fmtHour(h.time, lang) }] : []));

export function HealthScreen({ ctx, location, onOpenSheet, onToggleCondition }) {
  const { t, wx, prefs, lang, units } = ctx;

  if (!wx) {
    return (
      <>
        <ScreenHead t={t} location={location} titleKey="health.title" onOpenSheet={onOpenSheet} />
        <p className="screen-loading">{t('status.loading')}</p>
      </>
    );
  }

  const today = dateOf(wx.current.time);
  const fullCtx = { ...ctx, today };
  const tips = conditionAdvice(wx, prefs.health.conditions);
  const slots = safeHours(wx, prefs.health.conditions);
  const best = bestOutdoorHour(slots);
  const aqiHours = wx.air?.hourly?.slice(0, 48) ?? [];
  const pollutants = wx.air ? pollutantLevels(wx.air) : [];
  const uvHours = wx.hourly.slice(0, 24);
  const sunWindow = uvWindow(wx.hourly);
  const index = heatIndex(wx.current.temp, wx.current.humidity);

  return (
    <>
      <ScreenHead t={t} location={location} titleKey="health.title" onOpenSheet={onOpenSheet} />
      <div className="screen-controls">
        <p className="field-label">{t('health.who')}</p>
        <div className="chips chips-flow">
          {CONDITIONS.map(({ id, icon }) => (
            <button
              key={id}
              type="button"
              className="chip"
              aria-pressed={prefs.health.conditions.includes(id)}
              onClick={() => onToggleCondition(id)}
            >
              <Icon name={icon} className="icon-sm" />
              {t(`cond.${id}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="cards">
        <section className="card">
          <h2>{t('card.air')}</h2>
          {!wx.air ? (
            <p className="sub">{t('air.unavailable')}</p>
          ) : (() => {
            const band = aqiBand(wx.air.aqi);
            const main = mainPollutant(wx.air);
            return (
              <div className="metric-row">
                <SvgMarkup
                  html={ring({ value: wx.air.aqi, max: 300, size: 92, stroke: 9, color: AQI_COLOR[band], label: String(wx.air.aqi) })}
                />
                <div>
                  <p className="lead">{t(`aqi.${band}`)}</p>
                  <p className="sub">{t('air.scale')}</p>
                  {main && <p className="sub">{t('health.main', { name: main.label })}</p>}
                </div>
              </div>
            );
          })()}
        </section>

        <section className="card">
          <h2>{t('health.advice')}</h2>
          <ul className="insights">
            {tips.map((tip, idx) => (
              <li key={`${tip.id}-${idx}`} className="insight" data-severity={tip.severity}>
                <span className="insight-icon"><Icon name="heart" /></span>
                <div><p>{t(`tip.${tip.id}`, formatParams(tip.params, fullCtx))}</p></div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>{t('health.safe')}</h2>
          <p className="lead">
            {best ? t('health.safeBest', formatParams({ fromAt: best.from, toAt: best.to }, fullCtx)) : t('health.safeNone')}
          </p>
          <div className="safe-strip" role="img" aria-label={t('health.safe')}>
            {slots.map((slot, i) => (
              <span
                key={slot.time}
                className="safe"
                data-status={slot.status}
                title={`${fmtHour(slot.time, lang)}: ${t(`safe.${slot.status}`)}`}
              >
                {i % 6 === 0 && <small>{fmtHour(slot.time, lang)}</small>}
              </span>
            ))}
          </div>
          <div className="legend">
            <span><i data-status="good" />{t('safe.good')}</span>
            <span><i data-status="caution" />{t('safe.caution')}</span>
            <span><i data-status="avoid" />{t('safe.avoid')}</span>
          </div>
        </section>

        {aqiHours.length >= 6 && (
          <section className="card">
            <h2>{t('health.aqiChart')}</h2>
            <SvgMarkup
              html={lineChart({
                id: 'aqi',
                series: [{ values: aqiHours.map((h) => h.aqi), color: 'var(--accent)', fill: true }],
                labels: aqiHours.flatMap((h, i) => (i % 12 === 0 ? [{ index: i, text: fmtHour(h.time, lang) }] : [])),
                min: 0,
                ariaLabel: t('health.aqiChart'),
              })}
            />
          </section>
        )}

        {pollutants.length > 0 && (
          <section className="card">
            <h2>{t('health.pollutants')}</h2>
            <ul className="pollutants">
              {pollutants.map((p) => (
                <li key={p.label}>
                  <div><strong>{p.label}</strong><span className="sub">{p.value} µg/m³</span></div>
                  <span className="meter">
                    <span data-level={p.level} style={{ width: `${Math.min(p.ratio / 3, 1) * 100}%` }} />
                  </span>
                  <small className="sub">{t('health.ofGuide', { pct: Math.round(p.ratio * 100) })}</small>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card">
          <h2>{t('health.uvHeat')}</h2>
          <p className="lead">
            {sunWindow ? t('health.uvNeed', formatParams({ fromAt: sunWindow.from, toAt: sunWindow.to }, fullCtx)) : t('health.uvNone')}
          </p>
          <SvgMarkup
            html={lineChart({
              id: 'uv',
              series: [{ values: uvHours.map((h) => h.uv), color: 'var(--c-sun)', fill: true }],
              labels: everySix(uvHours, lang),
              min: 0,
              max: Math.max(11, ...uvHours.map((h) => h.uv)),
              height: 120,
              ariaLabel: t('health.uvChart'),
            })}
          />
          <dl className="tiles">
            <div><dt>{t('health.heatIndex')}</dt><dd>{fmtTemp(index, units.temp)}</dd></div>
            <div><dt>&nbsp;</dt><dd>{t(`heat.${heatBand(index)}`)}</dd></div>
          </dl>
        </section>
      </div>
      <p className="screen-note">{t('health.note')}</p>
    </>
  );
}
