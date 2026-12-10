import { pairedBars } from '../lib/charts.jsx';
import { CROPS, STAGES, cropById, cropRisks, dryWindow, growingDegreeDays, sprayCalendar, waterBalance } from '../lib/farm.jsx';
import { dateOf, fmtRelativeDay, fmtTemp, fmtWeekday, formatParams } from '../lib/format.jsx';
import { Icon, SvgMarkup } from '../components/Icon.jsx';
import { ScreenHead } from '../components/ScreenHead.jsx';

export function FarmScreen({ ctx, location, onOpenSheet, onSetCrop, onSetStage }) {
  const { t, wx, prefs, lang, units } = ctx;

  if (!wx) {
    return (
      <>
        <ScreenHead t={t} location={location} titleKey="farm.title" onOpenSheet={onOpenSheet} />
        <p className="screen-loading">{t('status.loading')}</p>
      </>
    );
  }

  const today = dateOf(wx.current.time);
  const fullCtx = { ...ctx, today };
  const crop = cropById(prefs.farm.crop);
  const balance = waterBalance(wx.daily, crop, prefs.farm.stage);
  const risks = cropRisks(wx, crop);
  const sprayDays = sprayCalendar(wx.hourly);
  const { soil, soilTemp } = wx.hourly[0];
  const dry = dryWindow(wx.daily);
  const dryText = dry
    ? t('soil.dryValue', { days: dry.length, day: fmtRelativeDay(dry.from, today, t, lang) })
    : t('soil.dryNone');

  const waterMsg = balance.status === 'deficit'
    ? t('water.deficit', { mm: balance.irrigate })
    : t(`water.${balance.status}`);

  const waterChart = pairedBars({
    groups: balance.rows.map((row) => ({ label: fmtWeekday(row.date, lang), a: row.rain, b: row.need })),
    colorA: 'var(--c-rain)',
    colorB: 'var(--c-sun)',
    ariaLabel: t('water.chart'),
  });

  return (
    <>
      <ScreenHead t={t} location={location} titleKey="farm.title" onOpenSheet={onOpenSheet} />
      <div className="screen-controls">
        <p className="field-label">{t('farm.crop')}</p>
        <div className="chips chips-flow">
          {CROPS.map(({ id }) => (
            <button
              key={id}
              type="button"
              className="chip"
              aria-pressed={id === crop.id}
              onClick={() => onSetCrop(id)}
            >
              {t(`crop.${id}`)}
            </button>
          ))}
        </div>
        <p className="field-label">{t('farm.stage')}</p>
        <div className="segmented">
          {STAGES.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === prefs.farm.stage}
              onClick={() => onSetStage(id)}
            >
              {t(`stage.${id}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="cards">
        <section className="card">
          <h2>{t('water.title')}</h2>
          <p className="lead">{waterMsg}</p>
          <dl className="tiles tiles-3">
            <div><dt>{t('water.need')}</dt><dd>{Math.round(balance.need)} mm</dd></div>
            <div><dt>{t('water.rain')}</dt><dd>{Math.round(balance.rain)} mm</dd></div>
            <div><dt>{t('water.irrigate')}</dt><dd>{balance.irrigate} mm</dd></div>
          </dl>
          <SvgMarkup html={waterChart} />
          <div className="legend">
            <span><i style={{ background: 'var(--c-rain)' }} />{t('water.rain')}</span>
            <span><i style={{ background: 'var(--c-sun)' }} />{t('water.need')}</span>
          </div>
        </section>

        <section className="card">
          <h2>{t('risk.title')}</h2>
          {risks.length ? (
            <ul>
              {risks.map((risk, idx) => (
                <li key={`${risk.id}-${idx}`} className="alert" data-severity={risk.severity}>
                  <Icon name={risk.icon} />
                  <span>{t(`risk.${risk.id}`, formatParams(risk.params, fullCtx))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="all-clear"><Icon name="check" /><span>{t('risk.none')}</span></p>
          )}
        </section>

        <section className="card">
          <h2>{t('spray.title')}</h2>
          <div className="spray-grid">
            <div className="spray-row spray-head">
              <span />
              <span>{t('spray.morning')}</span>
              <span>{t('spray.midday')}</span>
              <span>{t('spray.evening')}</span>
            </div>
            {sprayDays.map((day) => (
              <div key={day.date} className="spray-row">
                <strong>{fmtRelativeDay(day.date, today, t, lang)}</strong>
                {day.slots.map((slot, idx) => (
                  <span key={idx} className="spray" data-rating={slot.rating}>{t(`spray.${slot.rating}`)}</span>
                ))}
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <h2>{t('soil.title')}</h2>
          <dl className="tiles">
            <div><dt>{t('soil.moisture')}</dt><dd>{soil == null ? '–' : `${Math.round(soil * 100)}%`}</dd></div>
            <div><dt>{t('soil.temp')}</dt><dd>{soilTemp == null ? '–' : fmtTemp(soilTemp, units.temp)}</dd></div>
            <div><dt>{t('soil.gdd')}</dt><dd>{growingDegreeDays(wx.daily)}</dd></div>
            <div><dt>{t('soil.dry')}</dt><dd>{dryText}</dd></div>
          </dl>
        </section>
      </div>
      <p className="screen-note">{t('farm.note')}</p>
    </>
  );
}
