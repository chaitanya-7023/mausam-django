import { PERSONAS } from '../lib/personas.jsx';
import { Icon } from './Icon.jsx';
import { PlacePicker } from './PlacePicker.jsx';

export function Onboarding({ t, prefs, step, setStep, onSetPref, onTogglePersona, onAddLocation }) {
  return (
    <div className="onboarding">
      <div className="ob-brand">
        <Icon name="partly" />
        <span>Mausam</span>
      </div>
      <p className="ob-step">{t('ob.step', { n: step + 1 })}</p>

      <div className="ob-content">
        {step === 0 && (
          <>
            <h1>{t('ob.welcome.title')}</h1>
            <p className="ob-body">{t('ob.welcome.body')}</p>
            <p className="field"><span>{t('settings.language')}</span></p>
            <div className="segmented">
              {[
                { value: 'en', label: 'English' },
                { value: 'hi', label: 'हिन्दी' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={prefs.lang === opt.value}
                  onClick={() => onSetPref('lang', opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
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
          </>
        )}

        {step === 1 && (
          <>
            <h1>{t('ob.interests.title')}</h1>
            <p className="ob-body">{t('ob.interests.body')}</p>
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
          </>
        )}

        {step === 2 && (
          <>
            <h1>{t('ob.location.title')}</h1>
            <p className="ob-body">{t('ob.location.body')}</p>
            <PlacePicker t={t} showPopular onAddLocation={onAddLocation} />
          </>
        )}
      </div>

      <div className="ob-actions">
        {step > 0 ? (
          <button type="button" className="text-button" onClick={() => setStep(step - 1)}>
            {t('action.back')}
          </button>
        ) : <span />}
        {step < 2 && (
          <button type="button" className="primary-button" onClick={() => setStep(step + 1)}>
            {t('action.next')}
          </button>
        )}
      </div>
    </div>
  );
}
