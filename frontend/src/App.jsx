import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BADGES, checkIn, earnedBadges, logAlerts } from './lib/achievements.jsx';
import {
  confirmReportOnServer, fetchArchive, fetchReports, fetchRoute, fetchWeather, postReport,
} from './lib/api.jsx';
import { demoForecast } from './lib/demo.jsx';
import { dateOf, fmtLongDate, fmtTemp, formatParams } from './lib/format.jsx';
import { createT } from './lib/i18n.jsx';
import { buildAlerts, buildInsights } from './lib/insights.jsx';
import { dayParts, headline, wearAdvice } from './lib/lifestyle.jsx';
import { hiddenCards, rankCards } from './lib/personas.jsx';
import { shareCard } from './lib/share.jsx';
import { eraseAll, loadPrefs, readForecast, saveForecast, savePrefs } from './lib/store.jsx';
import { assessTrip, bestDeparture, roadEstimate, waypoints } from './lib/trip.jsx';
import { canSpeak, speak, stopSpeaking } from './lib/voice.jsx';
import { describeCode, skyFor } from './lib/weather-codes.jsx';
import { AuthScreen } from './components/AuthScreen.jsx';
import { Icon } from './components/Icon.jsx';
import { Onboarding } from './components/Onboarding.jsx';
import { SheetModal } from './components/SheetModal.jsx';
import { SkyCanvas } from './components/SkyCanvas.jsx';
import { CommunityScreen } from './screens/CommunityScreen.jsx';
import { FarmScreen } from './screens/FarmScreen.jsx';
import { HealthScreen } from './screens/HealthScreen.jsx';
import { HomeScreen } from './screens/HomeScreen.jsx';
import { MapScreen } from './screens/MapScreen.jsx';
import { PlanScreen } from './screens/PlanScreen.jsx';

const REFRESH_AFTER_MS = 30 * 60 * 1000;
const FORCE_DEMO = new URLSearchParams(window.location.search).has('demo');
const AUTH_KEY = 'mausam_auth';

function loadAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const TABS = [
  { id: 'home', icon: 'home' },
  { id: 'map', icon: 'map' },
  { id: 'farm', icon: 'leaf' },
  { id: 'health', icon: 'heart' },
  { id: 'plan', icon: 'calendar' },
  { id: 'community', icon: 'people' },
];

function greetingKey(hour) {
  if (hour >= 5 && hour < 12) return 'greeting.morning';
  if (hour >= 12 && hour < 17) return 'greeting.afternoon';
  if (hour >= 17 && hour < 22) return 'greeting.evening';
  return 'greeting.night';
}

function buildBriefingText(ctx, location) {
  const { wx, t, units, prefs, lang } = ctx;
  const full = { ...ctx, today: dateOf(wx.current.time) };
  const condition = describeCode(wx.current.code, wx.current.isDay);
  const insights = buildInsights(wx, prefs.personas, prefs.thresholds);
  const summary = headline(wx, prefs.thresholds);
  const hour = Number(wx.current.time.slice(11, 13));
  const greeting = t(greetingKey(hour));
  const name = prefs.name.trim();
  const items = wearAdvice(wx).map((item) => t(`wear.${item.id}`));
  const parts = [
    t('voice.intro', {
      greeting: name ? `${greeting}, ${name}` : greeting,
      place: location.name,
      temp: fmtTemp(wx.current.temp, units.temp),
      cond: t(`wx.${condition.key}`),
    }),
    t('voice.range', { high: fmtTemp(wx.daily[0].max, units.temp), low: fmtTemp(wx.daily[0].min, units.temp) }),
    t(summary.key, formatParams(summary.params, full)),
    ...insights.slice(0, 2).map((item) => t(item.bodyKey, formatParams(item.params, full))),
  ];
  if (items.length) parts.push(t('voice.carry', { items: items.slice(0, 4).join(', ') }));
  return parts.join(' ');
}

export function App() {
  const [auth, setAuth] = useState(() => loadAuth());
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [wx, setWx] = useState(null);
  const [status, setStatus] = useState('loading');
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState('home');
  const [openSheet, setOpenSheet] = useState(null);
  const [sheetDate, setSheetDate] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notifyBlocked, setNotifyBlocked] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [showToast, setShowToast] = useState(false);

  const [ui, setUi] = useState({ metric: 'temp', allDays: false, planSegment: 'best', planActivity: 'event' });
  const [reports, setReports] = useState({ list: [], loading: false, failed: false });
  const [draft, setDraft] = useState({ type: null, note: '', posting: false, message: '' });
  const [trip, setTrip] = useState({ to: null, date: null, hour: 8, loading: false, failed: false, needsTo: false, result: null });
  const [compare, setCompare] = useState({ loading: false, data: {} });
  const [climate, setClimate] = useState({ loading: false, failed: false, archive: null, placeId: null });

  const toastTimerRef = useRef(0);
  const loadIdRef = useRef(0);

  const t = useMemo(() => createT(prefs.lang), [prefs.lang]);
  const activeLocation = useMemo(
    () => prefs.locations.find((p) => p.id === prefs.activeLocationId) ?? null,
    [prefs.locations, prefs.activeLocationId]
  );

  const toast = useCallback((message) => {
    setToastMsg(message);
    setShowToast(true);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setShowToast(false), 3200);
  }, []);

  const updatePrefs = useCallback((updater) => {
    setPrefs((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      savePrefs(next);
      return next;
    });
  }, []);

  const updateStats = useCallback((change) => {
    setPrefs((prev) => {
      const before = earnedBadges(prev.stats);
      const nextStats = change(prev.stats);
      const next = { ...prev, stats: nextStats };
      savePrefs(next);
      const after = earnedBadges(nextStats);
      const localT = createT(prev.lang);
      for (const id of after) {
        if (!before.includes(id)) {
          toast(localT('badge.unlocked', { name: localT(`badge.${id}`) }));
        }
      }
      return next;
    });
  }, [toast]);

  // Apply theme, bigText, language, and active tab to document
  useEffect(() => {
    let theme = prefs.theme;
    if (theme === 'auto' && wx) theme = wx.current.isDay ? 'light' : 'dark';
    if (theme === 'auto') theme = 'dark';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.bigText = String(Boolean(prefs.bigText));
    document.documentElement.lang = prefs.lang;
    document.body.dataset.tab = !auth ? 'setup' : activeLocation ? tab : 'setup';
  }, [prefs.theme, prefs.bigText, prefs.lang, wx, activeLocation, tab, auth]);

  const loadReportsFor = useCallback(async (location) => {
    if (!location) return;
    setReports((prev) => ({ ...prev, loading: true, failed: false }));
    try {
      const list = await fetchReports(location);
      setReports({ list, loading: false, failed: false });
    } catch {
      setReports({ list: [], loading: false, failed: true });
    }
  }, []);

  const loadLocationWeather = useCallback(async (location, force = false) => {
    if (!location) return;
    const id = ++loadIdRef.current;

    if (FORCE_DEMO) {
      setWx(demoForecast());
      setStatus('demo');
      return;
    }

    const cached = force ? null : readForecast(location.id);
    if (cached) {
      setWx(cached);
      setStatus('live');
      if (Date.now() - cached.fetchedAt < REFRESH_AFTER_MS) {
        loadReportsFor(location);
        return;
      }
    } else if (!force) {
      setWx(null);
      setStatus('loading');
    }

    if (force) setRefreshing(true);
    try {
      const fresh = await fetchWeather(location);
      if (id !== loadIdRef.current) return;
      saveForecast(location.id, fresh);
      setWx(fresh);
      setStatus('live');
      loadReportsFor(location);
    } catch {
      if (id !== loadIdRef.current) return;
      if (cached) {
        setStatus('offline');
      } else if (!wx) {
        setWx(demoForecast());
        setStatus('demo');
      } else {
        setStatus('offline');
      }
    } finally {
      if (id === loadIdRef.current) setRefreshing(false);
    }
  }, [loadReportsFor]);

  useEffect(() => {
    if (activeLocation) {
      loadLocationWeather(activeLocation);
    }
  }, [activeLocation?.id]);

  // Check-in streak on weather load
  useEffect(() => {
    if (!wx || !activeLocation) return;
    const today = dateOf(wx.current.time);
    updateStats((stats) => checkIn(stats, today));
  }, [wx?.fetchedAt, activeLocation?.id]);

  // Alert logging
  useEffect(() => {
    if (!wx || !activeLocation) return;
    const alerts = buildAlerts(wx, prefs.thresholds);
    if (!alerts.length) return;
    const today = dateOf(wx.current.time);
    const currentLog = Array.isArray(prefs.alertLog) ? prefs.alertLog : [];
    const { log: nextLog, fresh } = logAlerts(currentLog, alerts, activeLocation.name, today);
    if (fresh.length) {
      updatePrefs((prev) => ({ ...prev, alertLog: nextLog }));
    }
  }, [wx, activeLocation?.id, prefs.thresholds]);

  // Tab navigation effects
  function handleNavigate(nextTab) {
    setTab(nextTab);
    if (nextTab === 'community' && activeLocation) loadReportsFor(activeLocation);
    if (nextTab === 'farm') updateStats((s) => ({ ...s, farm: true }));
    if (nextTab === 'health') updateStats((s) => ({ ...s, health: true }));
    if (nextTab === 'plan') updateStats((s) => ({ ...s, plan: true }));
    if (nextTab === 'map') updateStats((s) => ({ ...s, map: true }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAddLocation(place) {
    const newLoc = {
      id: `${place.name.toLowerCase().replace(/\W+/g, '-')}-${Date.now().toString(36)}`,
      name: place.name,
      region: place.region ?? '',
      lat: place.lat,
      lon: place.lon,
    };
    updatePrefs((prev) => ({
      ...prev,
      locations: [...prev.locations, newLoc],
      activeLocationId: newLoc.id,
    }));
  }

  function handleSelectLocation(id) {
    updatePrefs((prev) => ({ ...prev, activeLocationId: id }));
    setTrip((prev) => ({ ...prev, result: null, failed: false }));
    setClimate({ loading: false, failed: false, archive: null, placeId: null });
  }

  function handleRemoveLocation(id) {
    updatePrefs((prev) => {
      const remaining = prev.locations.filter((p) => p.id !== id);
      return {
        ...prev,
        locations: remaining,
        activeLocationId: prev.activeLocationId === id ? remaining[0]?.id ?? null : prev.activeLocationId,
      };
    });
  }

  function handleSetPref(key, value) {
    if (key === 'units.temp') {
      updatePrefs((prev) => ({ ...prev, units: { ...prev.units, temp: value } }));
    } else if (key === 'units.wind') {
      updatePrefs((prev) => ({ ...prev, units: { ...prev.units, wind: value } }));
    } else {
      updatePrefs((prev) => ({ ...prev, [key]: value }));
    }
  }

  function handleTogglePersona(id) {
    updatePrefs((prev) => {
      const exists = prev.personas.includes(id);
      const personas = exists ? prev.personas.filter((p) => p !== id) : [...prev.personas, id];
      return { ...prev, personas };
    });
  }

  function handleToggleCard(id) {
    updatePrefs((prev) => {
      const currentHidden = hiddenCards(prev);
      const exists = currentHidden.includes(id);
      const nextHidden = exists ? currentHidden.filter((c) => c !== id) : [...currentHidden, id];
      return { ...prev, layout: { ...prev.layout, hidden: nextHidden } };
    });
  }

  function handleMoveCard(id, delta) {
    updatePrefs((prev) => {
      const order = [...rankCards(prev, wx).order];
      const idx = order.indexOf(id);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= order.length) return prev;
      [order[idx], order[target]] = [order[target], order[idx]];
      return { ...prev, layout: { ...prev.layout, order } };
    });
  }

  function handleSpeak() {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    if (!canSpeak() || !wx || !activeLocation) {
      toast(t('voice.unavailable'));
      return;
    }
    const text = buildBriefingText(ctx, activeLocation);
    setSpeaking(true);
    speak(text, prefs.lang, {
      onEnd: () => setSpeaking(false),
      onError: () => {
        setSpeaking(false);
        toast(t('voice.unavailable'));
      },
    });
  }

  async function handleShare() {
    if (!wx || !activeLocation) return;
    const full = { ...ctx, today: dateOf(wx.current.time) };
    const condition = describeCode(wx.current.code, wx.current.isDay);
    const summary = headline(wx, prefs.thresholds);
    const data = {
      sky: skyFor(wx),
      place: activeLocation.name,
      temp: fmtTemp(wx.current.temp, prefs.units.temp),
      condition: t(`wx.${condition.key}`),
      range: `${t('hero.high', { temp: fmtTemp(wx.daily[0].max, prefs.units.temp) })}  ${t('hero.low', { temp: fmtTemp(wx.daily[0].min, prefs.units.temp) })}`,
      summary: t(summary.key, formatParams(summary.params, full)),
      date: fmtLongDate(wx.current.time, prefs.lang),
    };
    try {
      const outcome = await shareCard(data);
      updateStats((s) => ({ ...s, share: true }));
      if (outcome === 'downloaded') toast(t('share.saved'));
    } catch {
      toast(t('share.failed'));
    }
  }

  async function handlePostReport() {
    if (!draft.type) {
      setDraft((d) => ({ ...d, message: t('people.pickType') }));
      return;
    }
    if (!activeLocation) return;
    setDraft((d) => ({ ...d, posting: true, message: '' }));
    try {
      const res = await postReport({
        type: draft.type,
        note: draft.note,
        name: prefs.displayName,
        place: activeLocation.name,
        lat: activeLocation.lat,
        lon: activeLocation.lon,
      });
      setReports((prev) => ({ ...prev, list: [res.report, ...prev.list] }));
      setDraft({ type: null, note: '', posting: false, message: '' });
      updateStats((s) => ({ ...s, reports: (s.reports ?? 0) + 1 }));
      setOpenSheet(null);
      toast(t('people.posted'));
    } catch {
      setDraft((d) => ({ ...d, posting: false, message: t('people.postFailed') }));
    }
  }

  async function handleConfirmReport(id) {
    if (prefs.confirmed.includes(id)) return;
    updatePrefs((prev) => ({ ...prev, confirmed: [...prev.confirmed, id] }));
    try {
      const res = await confirmReportOnServer(id);
      setReports((prev) => ({
        ...prev,
        list: prev.list.map((r) => (r.id === id ? res.report : r)),
      }));
    } catch {
      // Ignore network error on optimistic confirm
    }
  }

  async function handleCheckTrip() {
    if (!trip.to) {
      setTrip((prev) => ({ ...prev, needsTo: true }));
      return;
    }
    if (!activeLocation || !wx) return;
    const date = trip.date ?? dateOf(wx.current.time);
    setTrip((prev) => ({ ...prev, loading: true, failed: false, needsTo: false }));
    try {
      const points = waypoints(activeLocation, trip.to);
      const { km, hours } = roadEstimate(activeLocation, trip.to);
      const route = await fetchRoute(points);
      const departure = `${date}T${String(trip.hour).padStart(2, '0')}:00`;
      const assessment = assessTrip(route, departure, hours);
      const best = bestDeparture(route, date, hours);
      setTrip((prev) => ({
        ...prev,
        loading: false,
        result: {
          assessment,
          best,
          km: Math.round(km),
          hours,
          names: { from: activeLocation.name, to: trip.to.name },
        },
      }));
    } catch {
      setTrip((prev) => ({ ...prev, loading: false, failed: true }));
    }
  }

  const handleLoadCompare = useCallback(async () => {
    const places = prefs.locations.slice(0, 4);
    if (places.length < 2) return;
    setCompare((prev) => ({ ...prev, loading: true }));
    const entries = await Promise.all(
      places.map(async (p) => {
        try {
          const data = p.id === activeLocation?.id && wx ? wx : await fetchWeather(p);
          return [p.id, data];
        } catch {
          return [p.id, null];
        }
      })
    );
    const data = {};
    for (const [id, val] of entries) {
      if (val) data[id] = val;
    }
    setCompare({ loading: false, data });
  }, [prefs.locations, activeLocation?.id, wx]);

  const handleLoadClimate = useCallback(async () => {
    if (!activeLocation || !wx) return;
    if (climate.archive && climate.placeId === activeLocation.id) return;
    setClimate({ loading: true, failed: false, archive: null, placeId: activeLocation.id });
    try {
      const archive = await fetchArchive(activeLocation, dateOf(wx.current.time));
      setClimate({ loading: false, failed: false, archive, placeId: activeLocation.id });
    } catch {
      setClimate({ loading: false, failed: true, archive: null, placeId: activeLocation.id });
    }
  }, [activeLocation?.id, wx, climate.archive, climate.placeId]);

  function handleToggleNotify() {
    if (!('Notification' in window)) {
      setNotifyBlocked(true);
      return;
    }
    if (!prefs.notifications && Notification.permission !== 'granted') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          updatePrefs((p) => ({ ...p, notifications: true }));
          setNotifyBlocked(false);
        } else {
          setNotifyBlocked(true);
        }
      });
      return;
    }
    updatePrefs((p) => ({ ...p, notifications: !p.notifications }));
  }

  function handleAuthenticated(authData) {
    localStorage.setItem(AUTH_KEY, JSON.stringify(authData));
    setAuth(authData);
    if (authData?.user?.name && !prefs.name) {
      updatePrefs((prev) => ({ ...prev, name: authData.user.name }));
    }
  }

  function handleLogout() {
    localStorage.removeItem(AUTH_KEY);
    setAuth(null);
    setOpenSheet(null);
    setTab('home');
  }

  const ctx = {
    t,
    lang: prefs.lang,
    units: prefs.units,
    prefs,
    auth,
    wx,
    status,
    ui,
    reports,
    draft,
    trip,
    compare,
    climate,
    speaking,
    notifyBlocked,
  };

  return (
    <>
      <SkyCanvas wx={wx} theme={prefs.theme} />

      <div className="shell">
        {!auth ? (
          <AuthScreen onAuthenticated={handleAuthenticated} />
        ) : (
          <>
            {activeLocation && (
              <nav id="tabs" className="tabs" aria-label="Main">
                <div className="tabs-brand">
                  <Icon name="partly" />
                  <span>Mausam</span>
                </div>
                {TABS.map(({ id, icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-current={tab === id ? 'page' : undefined}
                    onClick={() => handleNavigate(id)}
                  >
                    <Icon name={icon} />
                    <span>{t(`nav.${id}`)}</span>
                  </button>
                ))}
              </nav>
            )}

            <main id="app" className="app">
              {!activeLocation ? (
                <Onboarding
                  t={t}
                  prefs={prefs}
                  step={step}
                  setStep={setStep}
                  onSetPref={handleSetPref}
                  onTogglePersona={handleTogglePersona}
                  onAddLocation={handleAddLocation}
                />
              ) : (
                <>
                  {tab === 'home' && (
                    <HomeScreen
                      ctx={ctx}
                      location={activeLocation}
                      ui={ui}
                      setUi={setUi}
                      speaking={speaking}
                      refreshing={refreshing}
                      onOpenSheet={(name) => setOpenSheet(name)}
                      onSelectLocation={handleSelectLocation}
                      onSpeak={handleSpeak}
                      onShare={handleShare}
                      onRetry={() => loadLocationWeather(activeLocation, true)}
                      onOpenDay={(date) => {
                        setSheetDate(date);
                        setOpenSheet('day');
                      }}
                      onConfirmReport={handleConfirmReport}
                      onNavigate={handleNavigate}
                    />
                  )}
                  {tab === 'map' && (
                    <MapScreen
                      ctx={ctx}
                      location={activeLocation}
                      onOpenSheet={(name) => setOpenSheet(name)}
                      onSavePlace={(place) => {
                        handleAddLocation(place);
                        toast(t('map.saved', { name: place.name }));
                      }}
                    />
                  )}
                  {tab === 'farm' && (
                    <FarmScreen
                      ctx={ctx}
                      location={activeLocation}
                      onOpenSheet={(name) => setOpenSheet(name)}
                      onSetCrop={(crop) => updatePrefs((p) => ({ ...p, farm: { ...p.farm, crop } }))}
                      onSetStage={(stage) => updatePrefs((p) => ({ ...p, farm: { ...p.farm, stage } }))}
                    />
                  )}
                  {tab === 'health' && (
                    <HealthScreen
                      ctx={ctx}
                      location={activeLocation}
                      onOpenSheet={(name) => setOpenSheet(name)}
                      onToggleCondition={(id) =>
                        updatePrefs((p) => {
                          const list = p.health.conditions;
                          const next = list.includes(id) ? list.filter((c) => c !== id) : [...list, id];
                          return { ...p, health: { ...p.health, conditions: next } };
                        })
                      }
                    />
                  )}
                  {tab === 'plan' && (
                    <PlanScreen
                      ctx={ctx}
                      location={activeLocation}
                      ui={ui}
                      setUi={setUi}
                      trip={trip}
                      setTrip={setTrip}
                      compare={compare}
                      climate={climate}
                      onOpenSheet={(name) => setOpenSheet(name)}
                      onCheckTrip={handleCheckTrip}
                      onLoadCompare={handleLoadCompare}
                      onLoadClimate={handleLoadClimate}
                    />
                  )}
                  {tab === 'community' && (
                    <CommunityScreen
                      ctx={ctx}
                      location={activeLocation}
                      onOpenSheet={(name) => setOpenSheet(name)}
                      onConfirmReport={handleConfirmReport}
                    />
                  )}
                </>
              )}
            </main>
          </>
        )}
      </div>

      <SheetModal
        openSheet={openSheet}
        sheetDate={sheetDate}
        ctx={ctx}
        draft={draft}
        setDraft={setDraft}
        notifyBlocked={notifyBlocked}
        onClose={() => setOpenSheet(null)}
        onSelectLocation={handleSelectLocation}
        onAddLocation={handleAddLocation}
        onRemoveLocation={handleRemoveLocation}
        onSetPref={handleSetPref}
        onSetThreshold={(id, val) =>
          updatePrefs((p) => ({ ...p, thresholds: { ...p.thresholds, [id]: val } }))
        }
        onTogglePersona={handleTogglePersona}
        onToggleBigText={() => updatePrefs((p) => ({ ...p, bigText: !p.bigText }))}
        onToggleNotify={handleToggleNotify}
        onToggleCard={handleToggleCard}
        onMoveCard={handleMoveCard}
        onResetLayout={() => updatePrefs((p) => ({ ...p, layout: { order: null, hidden: null } }))}
        onResetAll={() => {
          eraseAll();
          setOpenSheet(null);
          setStep(0);
          setPrefs(loadPrefs());
        }}
        onLogout={handleLogout}
        onPostReport={handlePostReport}
      />

      <div id="toast" className="toast" role="status" aria-live="polite" data-show={showToast}>
        {toastMsg}
      </div>
    </>
  );
}
