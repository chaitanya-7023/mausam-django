import { formatParams } from '../lib/format.jsx';
import { Icon } from './Icon.jsx';

export function AlertRows({ ctx, alerts }) {
  const { t } = ctx;
  return (
    <>
      {alerts.map((alert) => (
        <li key={alert.id} className="alert" data-severity={alert.severity}>
          <Icon name={alert.icon} />
          <span>{t(`alert.${alert.id}`, formatParams(alert.params, ctx))}</span>
        </li>
      ))}
    </>
  );
}
