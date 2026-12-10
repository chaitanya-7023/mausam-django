import { useEffect, useRef, useState } from 'react';
import { searchPlaces } from '../lib/api.jsx';
import { Icon } from './Icon.jsx';

export const CITIES_POPULAR = [
  { name: 'Delhi', lat: 28.61, lon: 77.21 },
  { name: 'Mumbai', lat: 19.08, lon: 72.88 },
  { name: 'Bengaluru', lat: 12.97, lon: 77.59 },
  { name: 'Hyderabad', lat: 17.39, lon: 78.49 },
  { name: 'Chennai', lat: 13.08, lon: 80.27 },
  { name: 'Kolkata', lat: 22.57, lon: 88.36 },
];

export function PlacePicker({ t, showPopular = true, onAddLocation }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const searchIdRef = useRef(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setSearchFailed(false);
      return;
    }
    const id = ++searchIdRef.current;
    const timer = setTimeout(async () => {
      try {
        const list = await searchPlaces(trimmed);
        if (id === searchIdRef.current) {
          setResults(list);
          setSearchFailed(false);
        }
      } catch {
        if (id === searchIdRef.current) {
          setResults([]);
          setSearchFailed(true);
        }
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  function handleGps() {
    if (!navigator.geolocation) {
      setGpsStatus(t('locations.gpsDenied'));
      return;
    }
    setGpsStatus(t('locations.gpsWait'));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsStatus('');
        onAddLocation({
          name: t('locations.myLocation'),
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
      },
      () => setGpsStatus(t('locations.gpsDenied')),
      { enableHighAccuracy: false, timeout: 10000 }
    );
  }

  return (
    <>
      <label className="search">
        <Icon name="search" />
        <input
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('locations.search')}
          aria-label={t('locations.search')}
        />
      </label>

      <div aria-live="polite">
        {searchFailed && <p className="sub">{t('locations.searchFailed')}</p>}
        {!searchFailed && results && results.length === 0 && (
          <p className="sub">{t('locations.noResults')}</p>
        )}
        {!searchFailed && results && results.length > 0 && (
          <ul className="results">
            {results.map((place, index) => (
              <li key={`${place.name}-${place.lat}-${index}`}>
                <button
                  type="button"
                  className="result"
                  onClick={() => {
                    onAddLocation({ name: place.name, lat: place.lat, lon: place.lon });
                    setQuery('');
                    setResults(null);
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

      <button type="button" className="wide-button" onClick={handleGps}>
        <Icon name="locate" />
        {t('locations.gps')}
      </button>
      {gpsStatus && <p className="sub" role="status">{gpsStatus}</p>}

      {showPopular && (
        <>
          <h3>{t('locations.popular')}</h3>
          <div className="chips chips-wrap">
            {CITIES_POPULAR.map((city) => (
              <button
                key={city.name}
                type="button"
                className="chip chip-plain"
                onClick={() => onAddLocation(city)}
              >
                {city.name}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
