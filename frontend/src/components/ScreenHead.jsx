import { Icon } from './Icon.jsx';

export function ScreenHead({ t, location, titleKey, onOpenSheet }) {
  return (
    <header className="screen-head">
      <div>
        <h1>{t(titleKey)}</h1>
        <button
          type="button"
          className="place-link"
          onClick={() => onOpenSheet('locations')}
          aria-label={t('hero.changeLocation', { name: location.name })}
        >
          <Icon name="pin" className="icon-sm" />
          <span>{location.name}</span>
          <Icon name="chevron" className="icon-sm" />
        </button>
      </div>
      <button
        type="button"
        className="icon-button"
        onClick={() => onOpenSheet('settings')}
        aria-label={t('hero.settings')}
      >
        <Icon name="gear" />
      </button>
    </header>
  );
}
