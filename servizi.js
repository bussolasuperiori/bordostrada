// Accesso, archivio, Google Health e Google Maps.
import {firebase as conf, chiaveMappe} from './config.js';
const V = 'https://www.gstatic.com/firebasejs/12.9.0/';
const attivo = !!conf.apiKey;
let A, F, auth, db, utente = null, token = null, scade = 0, stacca = [];

// ---------- archivio: Firestore se configurato, altrimenti questo browser
const LS = 'bordostrada-prova';
const locale = () => { try { return JSON.parse(localStorage.getItem(LS)) || {parti: {}, corse: {}}; } catch { return {parti: {}, corse: {}}; } };
const scriviLocale = f => { const d = locale(); f(d); try { localStorage.setItem(LS, JSON.stringify(d)); } catch { cb.errore('Spazio del browser pieno: modifica non salvata'); } };
let cb;
const rif = (tipo, id) => F.doc(db, 'utenti', utente.uid, tipo, id);
const fallita = e => cb.errore(e.code === 'permission-denied' ? 'Salvataggio rifiutato: controlla le regole di Firestore' : 'Salvataggio non riuscito: ' + (e.code || 'errore'));

export const archivio = {
  get email() { return utente?.email || ''; },
  async avvia(c) {
    cb = c;
    if (!attivo) { const d = locale(); return cb.pronto(d.parti, d.corse); }
    try {
      const [app, a, f] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(`${V}firebase-${m}.js`)));
      A = a; F = f;
      const istanza = app.initializeApp(conf);
      auth = A.getAuth(istanza); auth.languageCode = 'it';
      db = F.initializeFirestore(istanza, {localCache: F.persistentLocalCache({tabManager: F.persistentMultipleTabManager()})});
    } catch { return cb.errore('Collegamento non riuscito: controlla la rete e riapri l’app'); }
    A.onAuthStateChanged(auth, u => { stacca.forEach(f => f()); stacca = []; token = null; utente = u; u ? carica(u.uid) : cb.fuori(); });
  },
  entra() { return A.signInWithPopup(auth, new A.GoogleAuthProvider()); },
  esci() { return A.signOut(auth); },
  scrivi(k, j) { attivo ? F.setDoc(rif('stato', k), {j, t: F.serverTimestamp()}).catch(fallita) : scriviLocale(d => { d.parti[k] = j; }); },
  corsa(id, j) {
    if (!attivo) return scriviLocale(d => { j ? d.corse[id] = j : delete d.corse[id]; });
    (j ? F.setDoc(rif('corse', id), {j, t: F.serverTimestamp()}) : F.deleteDoc(rif('corse', id))).catch(fallita);
  },
  errore(e) {
    return {'auth/popup-closed-by-user': 'Accesso annullato', 'auth/cancelled-popup-request': 'Accesso annullato', 'auth/popup-blocked': 'Il browser ha bloccato la finestra di Google: consentila e riprova',
      'auth/unauthorized-domain': 'Questo indirizzo non è tra i domini autorizzati di Firebase', 'auth/user-mismatch': 'Hai scelto un account diverso da quello con cui sei entrato', 'auth/network-request-failed': 'Nessuna connessione'}[e.code] || 'Accesso non riuscito: ' + (e.code || e.message);
  },
};

async function carica(uid) {
  const col = t => F.collection(db, 'utenti', uid, t), mappa = s => Object.fromEntries(s.docs.map(d => [d.id, d.data().j]));
  try {
    // prima la copia sul telefono, poi il server solo se il telefono non ha nulla
    let [s, c] = await Promise.all([F.getDocsFromCache(col('stato')), F.getDocsFromCache(col('corse'))]);
    if (s.empty) [s, c] = await Promise.all([F.getDocsFromServer(col('stato')), F.getDocsFromServer(col('corse'))]);
    if (utente?.uid !== uid) return;
    cb.pronto(mappa(s), mappa(c));
  } catch (e) { return cb.errore(e.code === 'permission-denied' ? 'Lettura rifiutata: controlla le regole di Firestore' : 'Serve la rete per il primo accesso: riapri l’app quando sei connesso'); }
  const ascolta = (t, f) => stacca.push(F.onSnapshot(col(t), s => s.docChanges().forEach(x => { if (!x.doc.metadata.hasPendingWrites) f(x.doc.id, x.type === 'removed' ? null : x.doc.data().j); }), fallita));
  ascolta('stato', (k, j) => j && cb.parte(k, j));
  ascolta('corse', (id, j) => cb.corsa(id, j));
}

// ---------- Google Health: solo lettura, direttamente dal browser
const SCOPI = ['activity_and_fitness', 'location', 'health_metrics_and_measurements'].map(x => `https://www.googleapis.com/auth/googlehealth.${x}.readonly`);
const TIPI = ['RUNNING', 'TRAIL_RUN', 'TRACK_RUN', 'TREADMILL', 'INCLINE_RUN', 'SKYRUNNING', 'ULTRA_RUNNING', 'STROLLER_RUN'];
const H = 'https://health.googleapis.com/v4/';
const pausa = ms => new Promise(r => setTimeout(r, ms));
async function permesso() {
  if (token && Date.now() < scade) return;
  const p = new A.GoogleAuthProvider(); SCOPI.forEach(s => p.addScope(s)); p.setCustomParameters({login_hint: utente.email});
  const r = await A.reauthenticateWithPopup(auth.currentUser, p);
  token = A.GoogleAuthProvider.credentialFromResult(r)?.accessToken; scade = Date.now() + 50 * 6e4;
  if (!token) throw {code: 'senza-token'};
}
async function chiedi(url, prove = 3) {
  const r = await fetch(H + url, {headers: {Authorization: 'Bearer ' + token}});
  if (r.ok) return r;
  if ((r.status === 429 || r.status >= 500) && prove > 1) { await pausa(r.status === 429 ? 8000 : 1500); return chiedi(url, prove - 1); }
  if (r.status === 401) token = null;
  let m = ''; try { m = (await r.json()).error?.message || ''; } catch {}
  throw {stato: r.status, m};
}
function dalRiassunto(e, t) {
  const m = e.metricsSummary || {}, km = (m.distanceMillimeters || 0) / 1e6, s = parseFloat(e.activeDuration) || (Date.parse(e.interval.endTime) - t) / 1e3;
  if (km < .3 || !(s > 0)) return null;
  const d = new Date(t), h = +m.averageHeartRateBeatsPerMinute || 0;
  return {id: 't' + t, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, km: +km.toFixed(2), s, sp: [], pts: [], up: 0, hr: Math.round(h), hz: h ? [[Math.round(h), s]] : [], dev: '', n: 'Corsa'};
}
// Niente alt=media: Google non lo consente alle pagine web. Il JSON contiene lo stesso TCX, come testo o in base64.
const testoTcx = t => /^\s*</.test(t || '') ? t : new TextDecoder().decode(Uint8Array.from(atob((t || '').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const pauseDi = e => {
  const out = []; let da = 0;
  for (const x of [...(e.exerciseEvents || [])].sort((a, b) => Date.parse(a.eventTime) - Date.parse(b.eventTime))) {
    const t = Date.parse(x.eventTime);
    if (/PAUSE$/.test(x.exerciseEventType)) da ||= t;
    else if (/RESUME$|STOP$/.test(x.exerciseEventType) && da) { if (t > da) out.push([da, t]); da = 0; }
  }
  return out;
};
export const salute = {
  async corse({dal, gia, leggi, nota, una}) {
    await permesso();
    let pagina = '', saltate = 0, viste = 0;
    do {
      const q = new URLSearchParams({pageSize: 25}); if (dal) q.set('filter', `exercise.interval.civil_start_time >= "${dal}"`); if (pagina) q.set('pageToken', pagina);
      const j = await (await chiedi('users/me/dataTypes/exercise/dataPoints?' + q)).json();
      for (const p of j.dataPoints || []) {
        const e = p.exercise, t = Date.parse(e?.interval?.startTime);
        if (!t || !TIPI.includes(e.exerciseType) || gia(t)) continue;
        nota(`Leggo la corsa ${++viste}…`);
        let r = null;
        try { const risposta = await chiedi(`${p.name}:exportExerciseTcx?partialData=true`).catch(x => { throw x instanceof TypeError && navigator.onLine ? {blocco: 1} : x; });
          r = leggi(testoTcx((await risposta.json()).tcxData), {attivo: parseFloat(e.activeDuration) || 0, pause: pauseDi(e)}); }
        catch (x) { if (x?.stato === 401 || x?.stato === 403 || x?.blocco || x instanceof TypeError) throw x; r = dalRiassunto(e, t); }
        if (!r) { saltate++; continue; }
        // dove Google dà il totale, si usa il suo: così i numeri coincidono con Google Health
        const gm = e.metricsSummary || {}; if (+gm.averageHeartRateBeatsPerMinute > 0) r.hr = Math.round(gm.averageHeartRateBeatsPerMinute);
        if (r.hr && r.hr < 90) { r.hr = 0; r.hz = []; } // media impossibile correndo: sensore non a contatto
        r.pz = 2;
        const su = e.metricsSummary?.elevationGainMillimeters; if (su > 0) r.up = Math.round(su / 1e3);
        if (e.exerciseType === 'TRAIL_RUN') r.n = 'Trail'; if (e.exerciseType === 'TREADMILL') r.n = 'Tapis roulant';
        una(r);
      }
      pagina = j.nextPageToken || '';
    } while (pagina);
    return {saltate};
  },
  errore(e) {
    if (e?.code) return archivio.errore(e);
    if (e?.stato === 403) return 'Google Health ha rifiutato l’accesso: controlla che l’API sia attiva e di aver spuntato tutti i permessi';
    if (e?.stato === 401) return 'Permesso scaduto: tocca di nuovo Sincronizza';
    if (e?.stato) return `Google Health non risponde (errore ${e.stato}): riprova tra poco`;
    if (e?.blocco) return 'Google Health non ha consegnato il tracciato della corsa';
    return navigator.onLine ? `Sincronizzazione non riuscita: ${String(e?.message || e).slice(0, 90)}` : 'Nessuna connessione: riprova quando torna la rete';
  },
};

// ---------- Google Maps
let pronta, mappa, segni = [], tocca;
const libreria = () => pronta ||= new Promise((ok, no) => {
  window.mappePronte = ok; window.gm_authFailure = () => archivioErroreMappe();
  const s = document.createElement('script'); s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(chiaveMappe)}&v=weekly&loading=async&language=it&callback=mappePronte`;
  s.onerror = () => { pronta = null; no({mappe: 1}); }; document.head.append(s);
});
const archivioErroreMappe = () => cb?.errore('Google Maps ha rifiutato la chiave: controlla restrizioni e fatturazione');
const ll = p => ({lat: p[0], lng: p[1]}), OPZ = {disableDefaultUI: true, zoomControl: true, gestureHandling: 'greedy', clickableIcons: false};
const inquadra = (m, pts) => { const b = new google.maps.LatLngBounds(); pts.forEach(p => b.extend(p)); m.fitBounds(b, 28); };
const cerchio = (m, p, c) => new google.maps.Marker({map: m, position: p, icon: {path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: c, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3}});
const linea = (m, path) => new google.maps.Polyline({map: m, path, strokeColor: '#e8500f', strokeWeight: 5});
export const mappe = {
  attive: !!chiaveMappe,
  async corsa(el, pts) { await libreria(); if (!el.isConnected) return; const P = pts.map(ll), m = new google.maps.Map(el, OPZ); linea(m, P); cerchio(m, P.at(-1), '#1b1a17'); cerchio(m, P[0], '#1f9d55'); inquadra(m, P); },
  async disegna(el, P, giro, suTocco) {
    await libreria(); tocca = suTocco;
    if (!mappa) { mappa = new google.maps.Map(el, {...OPZ, center: {lat: 45.65, lng: 8.79}, zoom: 11}); mappa.addListener('click', e => tocca([e.latLng.lat(), e.latLng.lng()])); }
    segni.forEach(s => s.setMap(null)); segni = [];
    if (giro) { segni = [linea(mappa, giro.linea), cerchio(mappa, giro.linea[0], '#1f9d55')]; inquadra(mappa, giro.linea); }
    else if (P) { segni = [cerchio(mappa, ll(P[0]), '#1f9d55')]; mappa.setCenter(ll(P[0])); mappa.setZoom(13); }
  },
  // Chiede l'anello e lo allarga o stringe finché la distanza vera è entro il 5% (al massimo 4 richieste).
  async anello(punti, km, scala) {
    let f = 1, migliore = null;
    for (let i = 0; i < 4; i++) {
      scala(f); const P = punti().map(p => ({location: {latLng: {latitude: p[0], longitude: p[1]}}}));
      const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Goog-Api-Key': chiaveMappe, 'X-Goog-FieldMask': 'routes.distanceMeters,routes.polyline.geoJsonLinestring'},
        body: JSON.stringify({origin: P[0], destination: P[0], intermediates: P.slice(1).map(p => ({...p, via: true})), travelMode: 'WALK', polylineEncoding: 'GEO_JSON_LINESTRING', languageCode: 'it'})});
      if (!r.ok) throw {mappe: r.status};
      const x = (await r.json()).routes?.[0]; if (!x) throw {vuoto: 1};
      const g = {km: x.distanceMeters / 1e3, f, linea: x.polyline.geoJsonLinestring.coordinates.map(c => ({lat: c[1], lng: c[0]}))}, err = Math.abs(g.km - km) / km;
      if (!migliore || err < Math.abs(migliore.km - km) / km) migliore = g;
      if (err < .05) break;
      f = Math.min(3, Math.max(.2, f * km / g.km));
    }
    scala(migliore.f);
    try { await libreria(); const {results} = await new google.maps.ElevationService().getElevationAlongPath({path: migliore.linea.filter((_, i, a) => i % Math.ceil(a.length / 250) === 0), samples: 200}); let su = 0, rif = results[0].elevation; for (const {elevation: e} of results) { if (e - rif > 2) { su += e - rif; rif = e; } else if (e < rif) rif = e; } migliore.su = Math.round(su); } catch {}
    return migliore;
  },
  errore: e => e?.vuoto ? 'Nessuna strada trovata: cambia direzione o partenza' : e?.mappe === 403 ? 'Google Maps ha rifiutato la richiesta: controlla chiave e API attive' : 'Mappa non disponibile: controlla la rete',
};
