import { useEffect, useRef, useState } from 'react';
import { fetchCities, fetchReports } from '../lib/api.jsx';
import { aqiBand, esc, fmtTemp, fmtWind } from '../lib/format.jsx';
import { icon } from '../lib/icons.jsx';
import { describeCode } from '../lib/weather-codes.jsx';
import { Icon } from '../components/Icon.jsx';
import { ScreenHead } from '../components/ScreenHead.jsx';
import { AQI_COLOR } from './HomeScreen.jsx';

const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const RADAR_INDEX = 'https://api.rainviewer.com/public/weather-maps.json';
const FRAME_MS = 700;
const CITY_CACHE_MS = 15 * 60 * 1000;
const LAYERS = ['rain', 'temp', 'air', 'wind', 'reports'];

const CITIES = [
  ['Delhi', 28.61, 77.21], ['Mumbai', 19.08, 72.88], ['Bengaluru', 12.97, 77.59], ['Hyderabad', 17.39, 78.49],
  ['Chennai', 13.08, 80.27], ['Kolkata', 22.57, 88.36], ['Ahmedabad', 23.03, 72.59], ['Pune', 18.52, 73.86],
  ['Jaipur', 26.91, 75.79], ['Lucknow', 26.85, 80.95], ['Bhopal', 23.26, 77.41], ['Nagpur', 21.15, 79.09],
  ['Patna', 25.59, 85.14], ['Bhubaneswar', 20.3, 85.82], ['Guwahati', 26.14, 91.74], ['Chandigarh', 30.73, 76.78],
  ['Srinagar', 34.08, 74.8], ['Shimla', 31.1, 77.17], ['Dehradun', 30.32, 78.03], ['Ranchi', 23.34, 85.31],
  ['Raipur', 21.25, 81.63], ['Visakhapatnam', 17.69, 83.22], ['Vijayawada', 16.51, 80.65], ['Kochi', 9.93, 76.27],
  ['Thiruvananthapuram', 8.52, 76.94], ['Coimbatore', 11.02, 76.96], ['Mangaluru', 12.91, 74.86], ['Goa', 15.5, 73.83],
  ['Jodhpur', 26.24, 73.02], ['Imphal', 24.82, 93.94], ['Port Blair', 11.62, 92.73], ['Leh', 34.16, 77.58],
].map(([name, lat, lon]) => ({ name, lat, lon }));

function loadLeaflet() {
  if (globalThis.L) return Promise.resolve(globalThis.L);
  return new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = LEAFLET_CSS;
    document.head.append(css);
    const script = document.createElement('script');
    script.src = LEAFLET_JS;
    script.onload = () => resolve(globalThis.L);
    script.onerror = reject;
    document.head.append(script);
  });
}

function tempColor(celsius) {
  if (celsius >= 38) return '#d7301f';
  if (celsius >= 32) return '#ef6c2f';
  if (celsius >= 26) return '#f2a93b';
  if (celsius >= 18) return '#3fae6a';
  if (celsius >= 8) return '#2f8fce';
  return '#6a5acd';
}

const pad = (n) => String(n).padStart(2, '0');

export function MapScreen({ ctx, location, onOpenSheet, onSavePlace }) {
  const { t, prefs, units } = ctx;
  const [layer, setLayer] = useState('rain');
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [panelHint, setPanelHint] = useState('');
  const [radarState, setRadarState] = useState({ frames: [], index: 0, playing: false });

  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const leafletRef = useRef(null);
  const overlayRef = useRef(null);
  const radarLayersRef = useRef([]);
  const radarTimerRef = useRef(0);
  const cityCacheRef = useRef({ data: null, at: 0 });
  const viewRef = useRef({ center: null, zoom: 5 });

  function clearOverlay() {
    clearInterval(radarTimerRef.current);
    radarTimerRef.current = 0;
    radarLayersRef.current.forEach((l) => l.remove());
    radarLayersRef.current = [];
    overlayRef.current?.remove();
    overlayRef.current = null;
  }

  function showRadarFrame(idx) {
    radarLayersRef.current.forEach((l, i) => l.setOpacity(i === idx ? 0.75 : 0));
    setRadarState((prev) => ({ ...prev, index: idx }));
  }

  function toggleRadar() {
    if (radarTimerRef.current) {
      clearInterval(radarTimerRef.current);
      radarTimerRef.current = 0;
      setRadarState((prev) => ({ ...prev, playing: false }));
      return;
    }
    if (!radarState.frames.length) return;
    radarTimerRef.current = setInterval(() => {
      setRadarState((prev) => {
        const next = (prev.index + 1) % prev.frames.length;
        radarLayersRef.current.forEach((l, i) => l.setOpacity(i === next ? 0.75 : 0));
        return { ...prev, index: next };
      });
    }, FRAME_MS);
    setRadarState((prev) => ({ ...prev, playing: true }));
  }

  function seekRadar(idx) {
    if (radarTimerRef.current) {
      clearInterval(radarTimerRef.current);
      radarTimerRef.current = 0;
    }
    showRadarFrame(idx);
    setRadarState((prev) => ({ ...prev, index: idx, playing: false }));
  }

  function pointPopupHtml(data, name) {
    const condition = describeCode(data.code, data.isDay);
    return `
      <div class="map-popup">
        <strong>${esc(name ?? t('map.pin'))}</strong>
        <span class="map-popup-main">${icon(condition.icon)}<b>${fmtTemp(data.temp, units.temp)}</b></span>
        <span>${esc(t(`wx.${condition.key}`))}</span>
        <small>${esc(fmtWind(data.windKmh, units.wind))}${data.aqi != null ? ` · ${esc(t('stat.aqi'))} ${data.aqi}` : ''}</small>
        <button class="link-button map-save-btn" data-lat="${data.lat}" data-lon="${data.lon}" data-name="${esc(name ?? '')}">${esc(t('map.save'))}</button>
      </div>`;
  }

  async function pointForecast(lat, lon, name) {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    const popup = L.popup().setLatLng([lat, lon]).setContent(esc(t('map.tapLoading'))).openOn(map);
    try {
      const [data] = await fetchCities([{ lat, lon }]);
      popup.setContent(pointPopupHtml(data, name));
      setTimeout(() => {
        const btn = document.querySelector('.map-save-btn');
        if (btn) {
          btn.onclick = () => onSavePlace({
            name: btn.dataset.name || t('map.pin'),
            lat: Number(btn.dataset.lat),
            lon: Number(btn.dataset.lon),
          });
        }
      }, 0);
    } catch {
      popup.setContent(esc(t('map.tapFailed')));
    }
  }

  useEffect(() => {
    let active = true;
    loadLeaflet()
      .then((L) => {
        if (!active || !containerRef.current) return;
        leafletRef.current = L;
        const map = L.map(containerRef.current, { zoomControl: false, attributionControl: true, worldCopyJump: true });
        map.setView(viewRef.current.center ?? [location.lat, location.lon], viewRef.current.zoom);
        L.control.zoom({ position: 'bottomright' }).addTo(map);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 12,
          className: 'base-tiles',
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        }).addTo(map);
        L.circleMarker([location.lat, location.lon], {
          radius: 7, color: '#fff', weight: 2, fillColor: '#2f8fce', fillOpacity: 1,
        }).addTo(map);

        map.on('click', ({ latlng }) => pointForecast(latlng.lat, latlng.lng));
        map.on('moveend', () => {
          viewRef.current.center = map.getCenter();
          viewRef.current.zoom = map.getZoom();
        });
        mapRef.current = map;
        setMapReady(true);
      })
      .catch(() => {
        if (active) setMapError(true);
      });

    return () => {
      active = false;
      clearOverlay();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [location?.id]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !leafletRef.current) return;
    const L = leafletRef.current;
    const map = mapRef.current;
    let cancelled = false;

    clearOverlay();
    setRadarState({ frames: [], index: 0, playing: false });

    function bubble(html, color) {
      return L.divIcon({
        className: '',
        html: `<span class="map-bubble" style="background:${color}">${html}</span>`,
        iconSize: [46, 28],
        iconAnchor: [23, 14],
      });
    }

    if (layer === 'rain') {
      setPanelHint('');
      fetch(RADAR_INDEX, { signal: AbortSignal.timeout(10000) })
        .then((r) => r.json())
        .then((data) => {
          if (cancelled) return;
          const frames = data.radar.past;
          radarLayersRef.current = frames.map((frame) =>
            L.tileLayer(`${data.host}${frame.path}/256/{z}/{x}/{y}/4/1_1.png`, {
              opacity: 0,
              maxNativeZoom: 7,
              zIndex: 5,
              attribution: '<a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>',
            }).addTo(map)
          );
          const lastIdx = frames.length - 1;
          radarLayersRef.current[lastIdx]?.setOpacity(0.75);
          setRadarState({ frames, index: lastIdx, playing: true });
          radarTimerRef.current = setInterval(() => {
            setRadarState((prev) => {
              const next = (prev.index + 1) % prev.frames.length;
              radarLayersRef.current.forEach((l, i) => l.setOpacity(i === next ? 0.75 : 0));
              return { ...prev, index: next };
            });
          }, FRAME_MS);
        })
        .catch(() => {
          if (!cancelled) setPanelHint(t('map.radarFailed'));
        });
    } else if (layer === 'reports') {
      setPanelHint(t('people.note'));
      fetchReports(location, 3000)
        .then((reports) => {
          if (cancelled) return;
          overlayRef.current = L.layerGroup(
            reports.map((report) =>
              L.marker([report.lat, report.lon], {
                icon: bubble(esc(t(`report.${report.type}`)).slice(0, 12), '#0b6577'),
              }).bindPopup(`<strong>${esc(t(`report.${report.type}`))}</strong><br>${esc(report.place)}<br>${esc(report.note)}`)
            )
          ).addTo(map);
        })
        .catch(() => {
          if (!cancelled) setPanelHint(t('people.failed'));
        });
    } else {
      setPanelHint(t('map.loading'));
      const saved = prefs.locations.map(({ name, lat, lon }) => ({ name, lat, lon }));
      const cache = cityCacheRef.current;
      const fresh = cache.data && Date.now() - cache.at < CITY_CACHE_MS && cache.data.length >= CITIES.length + saved.length;
      const promise = fresh ? Promise.resolve(cache.data) : fetchCities([...CITIES, ...saved]).then((d) => {
        cityCacheRef.current = { data: d, at: Date.now() };
        return d;
      });

      promise
        .then((cities) => {
          if (cancelled) return;
          overlayRef.current = L.layerGroup(
            cities.flatMap((city) => {
              let content;
              let color;
              if (layer === 'temp') {
                content = fmtTemp(city.temp, units.temp);
                color = tempColor(city.temp);
              } else if (layer === 'air') {
                if (city.aqi == null) return [];
                content = String(city.aqi);
                color = AQI_COLOR[aqiBand(city.aqi)];
              } else {
                const arrow = `<i class="wind-arrow" style="transform:rotate(${(city.windDir + 180) % 360}deg)">↑</i>`;
                content = `${arrow}${Math.round(city.windKmh)}`;
                color = '#25527a';
              }
              const marker = L.marker([city.lat, city.lon], { icon: bubble(content, color), title: city.name });
              marker.on('click', (event) => {
                L.DomEvent.stopPropagation(event);
                pointForecast(city.lat, city.lon, city.name);
              });
              return [marker];
            })
          ).addTo(map);
          setPanelHint(t('map.tap'));
        })
        .catch(() => {
          if (!cancelled) setPanelHint(t('map.tapFailed'));
        });
    }

    return () => {
      cancelled = true;
    };
  }, [layer, mapReady, units.temp, units.wind]);

  const currentFrame = radarState.frames[radarState.index];
  const frameTime = currentFrame
    ? `${pad(new Date(currentFrame.time * 1000).getHours())}:${pad(new Date(currentFrame.time * 1000).getMinutes())}`
    : '';

  return (
    <div className="map-screen">
      <ScreenHead t={t} location={location} titleKey="nav.map" onOpenSheet={onOpenSheet} />
      <div className="pills map-layers">
        {LAYERS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === layer}
            onClick={() => setLayer(id)}
          >
            {t(`map.${id}`)}
          </button>
        ))}
      </div>
      <div ref={containerRef} id="map" className="map" role="application" aria-label={t('nav.map')}>
        {!mapReady && !mapError && <p className="screen-loading">{t('map.loading')}</p>}
        {mapError && <p className="screen-loading">{t('map.failed')}</p>}
      </div>
      <div id="map-panel" className="map-panel">
        {layer === 'rain' && radarState.frames.length > 0 ? (
          <>
            <button
              type="button"
              className="icon-button round"
              onClick={toggleRadar}
              aria-label={t(radarState.playing ? 'map.pause' : 'map.play')}
            >
              <Icon name={radarState.playing ? 'pause' : 'play'} />
            </button>
            <input
              id="radar-slider"
              type="range"
              min="0"
              max={radarState.frames.length - 1}
              value={radarState.index}
              onChange={(e) => seekRadar(Number(e.target.value))}
              aria-label={t('map.rain')}
            />
            <span id="radar-time" className="radar-time">{frameTime}</span>
            <small className="sub map-hint">{t('map.past')} · {t('map.tap')}</small>
          </>
        ) : (
          panelHint && <small className="sub map-hint">{panelHint}</small>
        )}
      </div>
    </div>
  );
}
