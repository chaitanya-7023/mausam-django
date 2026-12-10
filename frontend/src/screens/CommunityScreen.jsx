import { Icon } from '../components/Icon.jsx';
import { ReportRow } from '../components/ReportRow.jsx';
import { ScreenHead } from '../components/ScreenHead.jsx';

const REPORT_ICONS = {
  clear: 'sun',
  rain: 'rain',
  heavyRain: 'rain',
  waterlogging: 'drop',
  storm: 'storm',
  fog: 'fog',
  heat: 'heat',
  dust: 'wind',
};

export function CommunityScreen({ ctx, location, onOpenSheet, onConfirmReport }) {
  const { t, prefs, reports } = ctx;
  const list = reports.list;

  const counts = {};
  for (const report of list) counts[report.type] = (counts[report.type] ?? 0) + 1;
  const summary = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  return (
    <>
      <ScreenHead t={t} location={location} titleKey="people.title" onOpenSheet={onOpenSheet} />
      <div className="screen-controls">
        <button
          type="button"
          className="primary-button wide"
          onClick={() => onOpenSheet('report')}
        >
          <Icon name="megaphone" />
          {t('people.new')}
        </button>
      </div>

      <div className="cards">
        {summary.length > 0 && (
          <section className="card">
            <ul className="report-summary">
              {summary.map(([type, count]) => (
                <li key={type}>
                  <Icon name={REPORT_ICONS[type] ?? 'cloud'} className="icon-sm" />
                  <span>{t(`report.${type}`)}</span>
                  <strong>{count}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card">
          <h2>{t('people.lead')}</h2>
          {reports.failed ? (
            <p className="sub">{t('people.failed')}</p>
          ) : reports.loading && !list.length ? (
            <p className="sub" role="status">{t('people.loading')}</p>
          ) : !list.length ? (
            <p className="sub">{t('people.empty')}</p>
          ) : (
            <ul className="reports">
              {list.map((report) => (
                <ReportRow key={report.id} t={t} prefs={prefs} report={report} onConfirm={onConfirmReport} />
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="screen-note">{t('people.note')}</p>
    </>
  );
}
