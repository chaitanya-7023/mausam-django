import { Icon } from './Icon.jsx';

export function ageLabel(fetchedAt, t, now = Date.now()) {
  const minutes = Math.floor((now - fetchedAt) / 60000);
  if (minutes < 1) return t('status.justNow');
  if (minutes < 60) return t('status.minsAgo', { n: minutes });
  return t('status.hoursAgo', { n: Math.floor(minutes / 60) });
}

export function ReportRow({ t, prefs, report, onConfirm }) {
  const confirmed = prefs.confirmed.includes(report.id);
  const age = ageLabel(report.at, t);
  return (
    <li className="report" data-type={report.type}>
      <div className="report-main">
        <strong>{t(`report.${report.type}`)}</strong>
        <small>{report.name || t('people.anon')} · {t('people.ago', { age, km: report.km ?? 0 })}</small>
        {report.note && <p>{report.note}</p>}
      </div>
      <button
        type="button"
        className="confirm"
        disabled={confirmed}
        onClick={() => onConfirm(report.id)}
        aria-label={t(confirmed ? 'people.confirmed' : 'people.confirm')}
      >
        <Icon name="thumb" className="icon-sm" />
        <span>{report.confirms}</span>
      </button>
    </li>
  );
}
