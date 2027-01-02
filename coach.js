// Il coach: regole fisse, nessun servizio esterno. Riceve i dati dell'app e restituisce giudizi e testi.
const p2 = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const dt = s => { const [a, b, c] = s.split('-'); return new Date(+a, b - 1, +c); }, add = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); }, diff = (a, b) => Math.round((dt(b) - dt(a)) / 864e5), mon = s => add(s, -((dt(s).getDay() + 6) % 7));
const pace = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + p2(s % 60); }, num = (n, d = 1) => n.toLocaleString('it-IT', {maximumFractionDigits: d, minimumFractionDigits: 0}), fd = (s, o) => dt(s).toLocaleDateString('it-IT', o);
const media = a => a.reduce((x, y) => x + y, 0) / a.length, durata = s => s >= 90 ? `${Math.round(s / 60)} minuti` : `${Math.round(s)} secondi`;
const tempo = s => { s = Math.round(s); const h = Math.floor(s / 3600); return (h ? h + ':' : '') + p2(Math.floor(s % 3600 / 60)) + ':' + p2(s % 60); };
const quota = (hz, lim) => { const t = hz.reduce((a, x) => a + x[1], 0); return t ? hz.filter(x => x[0] > lim).reduce((a, x) => a + x[1], 0) / t : null; };
const oltre = (hz, lim) => hz.filter(x => x[0] > lim).reduce((a, x) => a + x[1], 0);

// Passo medio del tratto più veloce lungo n km.
function tratto(r, n) {
  if (r.ser?.length > 20 && r.pts.length) { const passo = r.km / (r.ser.length - 1), k = Math.round(n / passo), v = r.ser.map(x => x[1]); let b = null; for (let i = 0; i + k <= v.length; i++) { const f = v.slice(i, i + k); if (f.some(x => !x)) continue; const m = media(f); if (!b || m < b) b = m; } if (b) return b; }
  let b = null; for (let i = 0; i + n <= r.sp.length; i++) { const m = media(r.sp.slice(i, i + n).map(x => x.s)); if (!b || m < b) b = m; } return b;
}
// Ripetute: tratti continui sotto la soglia di passo, lunghi almeno 600 m.
function ripetute(r, soglia) {
  const o = []; let a = null; const s = r.ser || [];
  s.forEach((x, i) => { const v = x[1] && x[1] < soglia; if (v && a === null) a = i; if ((!v || i === s.length - 1) && a !== null) { const f = s.slice(a, v ? i + 1 : i), km = f.at(-1)[0] - f[0][0]; if (km >= .6) o.push({km, p: media((f.length > 4 ? f.slice(1, -1) : f).map(y => y[1]))}); a = null; } });
  return o;
}
// Quanto cala il rendimento (velocità per battito) tra prima e seconda metà, in %. Il primo km non conta.
function deriva(r) { const s = r.sp.slice(1).filter(x => x.h); if (s.length < 6 || r.up > r.km * 15) return null; const m = s.length >> 1, e = a => media(a.map(x => 1e5 / x.s / x.h)); return (1 - e(s.slice(-m)) / e(s.slice(0, m))) * 100; }

export function giudizio(r, S) {
  const p = S.plan.ses.find(x => x.date === r.date), ok = [], ko = [], z = S.zones, medio = r.s / r.km, hz = r.hz || [], haHr = hz.length > 0 || r.hr > 0; let v = 10, titolo = '';
  const via = (n, t) => { v -= n; ko.push(t); };
  const fine = () => {
    if (r.fb?.f >= 8 && /len|lun/.test(p?.t) && !/ritmo gara/.test(p.n)) via(1, `Hai segnato fatica ${r.fb.f} su 10 in un’uscita che doveva essere facile: riposa di più prima della prossima.`);
    if (r.fb?.d) { ko.unshift('Hai segnalato un dolore: fermati finché non passa. Se dura più di qualche giorno o ti fa zoppicare, fatti vedere.'); return {p, voto: null, titolo: 'Prima il dolore, poi il voto', ok, ko}; }
    v = Math.max(3, Math.min(10, Math.round(v * 2) / 2)); return {p, voto: v, titolo: titolo || (v >= 9 && !ko.length ? 'Fatta come serviva' : v >= 7.5 ? 'Buona, con un dettaglio da sistemare' : v >= 6 ? 'Sufficiente: da correggere' : 'Lontana da quello che serviva'), ok, ko};
  };
  if (!p) { const q = quota(hz, z[1]); return {p, voto: null, titolo: 'Uscita fuori programma', ok: [q === null ? `${num(r.km)} km a ${pace(medio)}/km.` : q < .25 ? 'Ritmo facile: non pesa sul recupero.' : `Impegnativa: ${Math.round(q * 100)}% del tempo sopra ${z[1]} bpm. Conta come un allenamento veloce.`], ko: r.fb?.d ? ['Hai segnalato un dolore: fermati finché non passa. Se dura più di qualche giorno, fatti vedere.'] : []}; }
  const rapporto = r.km / p.km;
  if (p.t === 'gara') { const t = S.plan.o.time, g = r.s * p.km / Math.max(r.km, p.km * .97) - t; titolo = g <= 0 ? 'Obiettivo raggiunto' : 'Gara finita'; (g <= 0 ? ok : ko).push(`${tempo(r.s)} contro ${tempo(t)} previsti.`); return {p, voto: null, titolo, ok, ko}; }
  if (rapporto < .8) via(2, `${num(r.km)} km invece di ${num(p.km, 0)}: se eri stanco va bene, altrimenti completa la distanza.`); else if (rapporto > 1.25) via(1.5, `${num(r.km)} km invece di ${num(p.km, 0)}: i km in più tolgono energie alle uscite importanti.`); else ok.push(`Distanza rispettata: ${num(r.km)} km.`);
  const gara = /ritmo gara/.test(p.n), facile = p.t === 'len' || p.t === 'lun' && !gara;
  if (facile) {
    const lim = p.hr || z[1], q = quota(hz, lim), basso = p.p - 20;
    if (q !== null) { const t = durata(oltre(hz, lim)); if (q <= .1) ok.push(`Battito sotto controllo: ${r.hr} di media, tetto ${lim}.`); else via(q > .6 ? 4 : q > .3 ? 3 : 1.5, `Sopra ${lim} bpm per ${t}, il ${Math.round(q * 100)}% del tempo: parti più piano e, se sale, rallenta.`); }
    else if (r.hr) { if (r.hr <= lim - 5) ok.push(`Battito medio ${r.hr}, sotto il tetto di ${lim}.`); else via(2, `Battito medio ${r.hr}: troppo vicino o sopra il tetto di ${lim}.`); }
    if (medio < basso) { if (haHr && (q ?? 1) <= .1) ok.push(`Passo ${pace(medio)}/km, più veloce del previsto ma col battito basso.`); else via(1, `Passo ${pace(medio)}/km: nei giorni lenti resta intorno a ${pace(p.p)}.`); }
    const d = deriva(r); if (d !== null && p.t === 'lun') { if (d < 5) ok.push('Hai tenuto bene fino in fondo: rendimento stabile tra prima e seconda metà.'); else via(d > 10 ? 2 : 1, `Nella seconda metà il rendimento è calato del ${Math.round(d)}%: parti più piano e cura colazione e acqua.`); }
  } else if (p.t === 'rip' || p.t === 'rg') {
    const n = +p.n[0], f = r.pts.length ? ripetute(r, p.p + (p.t === 'rg' ? 22 : 30)) : [];
    if (!f.length) { ko.push('Non riesco a riconoscere le ripetute in questa corsa: il voto non c’è.'); return {p, voto: null, titolo: 'Ripetute non leggibili', ok, ko}; }
    if (f.length >= n) ok.push(`${n} ripetute su ${n}.`); else via(Math.min(3, (n - f.length) * 1.5), `Riconosciute ${f.length} ripetute su ${n}.`);
    const g = media(f.map(x => x.p)) - p.p; if (Math.abs(g) <= 7) ok.push(`Passo medio ${pace(p.p + g)}/km, centrato.`); else if (g < 0) via(1.5, `Passo medio ${pace(p.p + g)}/km, troppo forte: l’obiettivo era ${pace(p.p)}.`); else via(g > 15 ? 3 : 1.5, `Passo medio ${pace(p.p + g)}/km, più lento dei ${pace(p.p)} previsti.`);
    if (f.length > 2) { const c = f.at(-1).p - f[0].p; if (c > 8) via(1, `L’ultima è stata ${Math.round(c)} secondi più lenta della prima: parti dal limite lento.`); else ok.push('Ritmo costante dalla prima all’ultima.'); }
  } else {
    const n = +(p.d.match(/(\d+) km a \d/)?.[1] || 0), m = n && tratto(r, n);
    if (!m) { ko.push('Senza parziali non posso controllare il tratto veloce.'); return {p, voto: null, titolo: 'Dati insufficienti per il voto', ok, ko}; }
    const g = m - p.p, nome = gara ? 'a ritmo gara' : 'del medio';
    if (Math.abs(g) <= 7) ok.push(`${n} km ${nome} a ${pace(m)}/km, centrati.`); else if (g < 0) via(1, `${n} km ${nome} a ${pace(m)}/km, più forte dei ${pace(p.p)} previsti: tieni quel margine per la gara.`); else via(g > 20 ? 3.5 : g > 12 ? 2.5 : 1.5, `${n} km ${nome} a ${pace(m)}/km, più lenti dei ${pace(p.p)} previsti.`);
    const q = oltre(hz, z[3]); if (q > 120) via(q > 600 ? 2 : 1, `Sopra ${z[3]} bpm per ${durata(q)}: a quel punto torna al passo lento.`); else if (hz.length) ok.push('Battito sotto la soglia massima.');
  }
  return fine();
}

// Una settimana: a = lunedì. Conta solo i giorni fino a oggi.
export function settimana(S, a, oggi) {
  const b = add(a, 7), R = S.runs.filter(r => r.date >= a && r.date < b && r.date <= oggi), P = S.plan.ses.filter(x => x.date >= a && x.date < b), scadute = P.filter(x => x.date < oggi || R.some(r => r.date === x.date) || x.ok), hz = R.flatMap(r => r.hz || []), q = quota(hz, S.zones[1]);
  const fatte = Math.min(scadute.length, new Set(R.map(r => r.date)).size + scadute.filter(x => x.ok && !R.some(r => r.date === x.date)).length), M = [...Array(7)].map((_, i) => add(a, i)).filter(d => d <= oggi && S.meals[d]?.done?.some(Boolean)), pasti = M.reduce((n, d) => n + S.meals[d].done.filter(Boolean).length, 0);
  return {a, km: R.reduce((n, r) => n + r.km, 0), corse: R.length, previste: scadute.length, fatte, facile: q === null ? null : 1 - q, giorni: M.length, pasti, dolore: R.some(r => r.fb?.d)};
}
// Variazione di peso in kg a settimana, solo se ci sono abbastanza pesate.
export function peso(S, oggi) { const W = S.w.filter(x => diff(x.d, oggi) <= 21 && x.d <= oggi); if (W.length < 4) return null; const g = diff(W[0].d, W.at(-1).d); if (g < 7) return null; const k = W.length >> 1, c = a => ({k: media(a.map(x => x.k)), d: media(a.map(x => diff(W[0].d, x.d)))}), i = c(W.slice(0, k)), f = c(W.slice(-k)); return (f.k - i.k) / (f.d - i.d) * 7; }
// Forma: passo nei km corsi a battito facile, ultime 2 settimane contro le 4 precedenti.
export function forma(S, oggi) {
  const km = (da, a) => S.runs.filter(r => { const g = diff(r.date, oggi); return g >= da && g < a && r.up < r.km * 15; }).flatMap(r => r.sp.slice(1)).filter(x => x.h >= S.zones[0] && x.h <= S.zones[1]).map(x => x.s);
  const n = km(0, 14), v = km(14, 42); return n.length < 6 ? null : {ora: media(n), prima: v.length < 6 ? null : media(v)};
}
export function priorita(S, oggi) {
  const w = settimana(S, mon(oggi), oggi), s = settimana(S, add(mon(oggi), -7), oggi), g = peso(S, oggi), gara = diff(oggi, S.plan.o.date), dom = S.plan.ses.find(x => x.date === add(oggi, 1)), ult = S.runs.filter(r => diff(r.date, oggi) >= 0 && diff(r.date, oggi) < 7 && r.fb).sort((a, b) => a.date < b.date ? 1 : -1)[0];
  if (ult?.fb.d) return ['Prima il dolore', 'Nell’ultima corsa hai segnalato un dolore. Salta la prossima uscita se lo senti ancora: meglio perdere un allenamento che la gara.'];
  if (g !== null && g < -.8) return ['Stai calando in fretta', `Circa ${num(-g)} kg a settimana. Mangia tutto quello che prevede il piano, soprattutto prima dei lunghi, e parlane col nutrizionista.`];
  if (dom && (dom.t === 'lun' && dom.km >= 14 || dom.t === 'gara')) return [dom.t === 'gara' ? 'Domani si gareggia' : `Domani lungo da ${num(dom.km, 0)} km`, 'A cena non saltare i carboidrati, colazione 2 o 3 ore prima e porta da bere.'];
  const rif = w.corse >= 2 ? w : s; if (rif.facile !== null && rif.facile < .65) return ['Rallenta nei giorni lenti', `${rif === w ? 'Questa settimana' : 'La settimana scorsa'} solo il ${Math.round(rif.facile * 100)}% del tempo è stato facile. L’obiettivo è circa 80%.`];
  if (w.previste - w.fatte >= 2) return ['Non recuperare le uscite perse', 'Hai saltato due allenamenti. Riprendi da quello di oggi o dal prossimo, senza sommarli.'];
  if (gara >= 0 && gara <= 10) return ['Ora conta arrivare freschi', 'Il lavoro è fatto: dormi, mangia secondo il piano e non aggiungere km.'];
  if (s.giorni + w.giorni > 0 && w.giorni >= 3 && w.pasti / (w.giorni * 4) < .6) return ['Torna sul piano dei pasti', `Questa settimana hai seguito ${w.pasti} pasti su ${w.giorni * 4}. Comincia dalla colazione.`];
  if (!S.w.some(x => diff(x.d, oggi) <= 7)) return ['Manca il peso', 'Nessuna pesata da oltre una settimana: bastano 2 o 3 mattine, prima di colazione.'];
  return ['Continua così', 'Settimana in linea con il piano. Tieni i giorni lenti davvero lenti.'];
}
// Riepilogo in testo da incollare nella chat con Claude.
export function riepilogo(S, oggi, menu) {
  const R = [...S.runs].sort((a, b) => a.id.slice(1) - b.id.slice(1)), r = R.filter(x => x.date <= oggi).at(-1), w = settimana(S, mon(oggi), oggi), s = settimana(S, add(mon(oggi), -7), oggi), f = forma(S, oggi), g = (d) => fd(d, {weekday: 'short', day: 'numeric', month: 'short'}), L = [`Fammi da coach. Riepilogo Bordostrada del ${fd(oggi, {day: 'numeric', month: 'long', year: 'numeric'})}.`, `Obiettivo: ${S.plan.o.name}, ${fd(S.plan.o.date, {day: 'numeric', month: 'long'})}, ${tempo(S.plan.o.time)}. Zone battito: ${S.zones.join('/')}.`];
  if (r) { const q = giudizio(r, S); L.push('', `ULTIMA CORSA, ${g(r.date)}: ${num(r.km, 2)} km in ${tempo(r.s)}, ${pace(r.s / r.km)}/km, ${r.hr || '–'} bpm medi, ${r.mh || '–'} massimi, ${r.up} m di salita.`, q.p ? `Previsto: ${q.p.n}, ${num(q.p.km, 1)} km. ${q.p.d}` : 'Non prevista dal piano.'); if (r.sp.length) L.push('Parziali (passo, bpm): ' + r.sp.map(x => `${pace(x.s)} ${x.h || '–'}`).join(' | ')); L.push(`Giudizio dell’app: ${q.voto ? 'voto ' + num(q.voto) + ', ' : ''}${q.titolo}. ${[...q.ok, ...q.ko].join(' ')}`); if (r.fb) L.push(`Fatica percepita: ${r.fb.f}/10. Dolore: ${r.fb.d ? 'sì' : 'no'}.`); }
  const sw = (n, x) => `${n}: ${num(x.km)} km, ${x.fatte} uscite su ${x.previste} previste, ${x.facile === null ? 'battito non disponibile' : Math.round(x.facile * 100) + '% facile'}, pasti ${x.giorni ? `${x.pasti}/${x.giorni * 4} in ${x.giorni} giorni` : 'non registrati'}.`;
  L.push('', sw('QUESTA SETTIMANA', w), sw('SETTIMANA SCORSA', s)); if (f) L.push(`Passo a battito facile, ultime 2 settimane: ${pace(f.ora)}/km${f.prima ? `, prima ${pace(f.prima)}/km` : ''}.`);
  if (S.w.length) L.push('Peso: ' + S.w.slice(-6).map(x => `${num(x.k)} kg (${g(x.d)})`).join(', ') + '.');
  L.push('', 'PROSSIMI 7 GIORNI: ' + (S.plan.ses.filter(x => x.date > oggi && x.date <= add(oggi, 7)).sort((a, b) => a.date < b.date ? -1 : 1).map(x => `${g(x.date)} ${x.n} ${num(x.km)} km`).join('; ') || 'nessuna uscita') + '.'); return L.join('\n');
}

// ---------- piano che si adatta: propone, decide sempre la persona
const dura = x => x && (/rip|sog|rg/.test(x.t) || x.t === 'lun' || x.t === 'gara');
const leggera = (S, x, km) => { const lim = S.zones[1]; return {...x, t: 'len', km, n: 'Corsa lenta', p: Math.round(S.plan.o.time / ({5: 5, 10: 10, 21: 21.0975}[S.plan.o.goal]) * 1.18), hr: lim, d: `Resta sotto ${lim} bpm, anche se ti sembra troppo piano.`}; };
export function proposta(S, oggi) {
  const P = S.plan.ses, R = S.runs.filter(r => r.date <= oggi && diff(r.date, oggi) < 4).sort((a, b) => b.id.slice(1) - a.id.slice(1)), ult = R[0], corso = d => S.runs.some(r => r.date === d), gara = diff(oggi, S.plan.o.date), no = S.prop || [];
  const pr = P.filter(x => x.date >= oggi && !x.ok && !corso(x.date) && x.t !== 'gara').sort((a, b) => a.date < b.date ? -1 : 1)[0], gg = pr ? diff(oggi, pr.date) : 99, quando = gg === 0 ? 'di oggi' : gg === 1 ? 'di domani' : pr ? 'di ' + fd(pr.date, {weekday: 'long'}) : '', g = (k, t, d, b, fai) => no.includes(k) ? null : {k, t, d, b, fai};
  if (gara < 0) return null;
  if (ult?.fb?.d && pr && gg <= 3) return g('dolore' + ult.id, 'Salta la prossima uscita', `Dopo il dolore segnalato, toglierei ${pr.n.toLowerCase()} ${quando}. Riprendi solo se cammini e corri senza sentirlo.`, 'Togli l’uscita', Z => { Z.plan.ses = Z.plan.ses.filter(x => x.id !== pr.id); });
  const stanco = S.come?.[oggi] === 1, fatica = ult?.fb?.f >= 8 && diff(ult.date, oggi) <= 1;
  if ((stanco || fatica) && pr && gg <= (stanco ? 0 : 1)) {
    const perche = stanco ? 'Stamattina hai segnato di essere stanco' : `Nell’ultima corsa hai segnato fatica ${ult.fb.f} su 10`;
    if (dura(pr)) { const km = pr.t === 'lun' ? Math.round(pr.km * .7) : Math.min(8, Math.round(pr.km * .75)); return g('stanco' + oggi + pr.id, 'Alleggerisci la prossima uscita', `${perche}. Al posto di ${pr.n.toLowerCase()} ${quando} farei ${km} km lenti.`, `Cambia in ${km} km lenti`, Z => { const i = Z.plan.ses.findIndex(x => x.id === pr.id); Z.plan.ses[i] = leggera(Z, Z.plan.ses[i], km); }); }
    if (stanco) return g('stanco' + oggi + pr.id, 'Oggi riposa', `${perche}: saltare una corsa lenta non ti fa perdere nulla.`, 'Togli l’uscita', Z => { Z.plan.ses = Z.plan.ses.filter(x => x.id !== pr.id); });
  }
  if (gara > 9) { // un allenamento importante saltato da poco, se c'è spazio per recuperarlo
    const giorni = [1, 2].map(i => add(oggi, -i)), cor = n => P.find(x => x.date === n);
    const persa = giorni.map(cor).find(x => x && dura(x) && !x.ok && !corso(x.date) && !R.some(r => r.date > x.date && r.km >= x.km * .8));
    if (persa) for (let i = 0; i <= 2; i++) { const d = add(oggi, i), c = cor(d), vicino = k => { const y = add(d, k); return dura(cor(y)) && cor(y).id !== persa.id && (y >= oggi || corso(y)); }; if (corso(d) || dura(c) || vicino(-1) || vicino(1)) continue;
      const nd = i === 0 ? 'oggi' : i === 1 ? 'domani' : fd(d, {weekday: 'long'}); return g('persa' + persa.id, 'Recupera l’allenamento saltato', `${persa.n}, ${num(persa.km, 0)} km: c’è spazio per farlo ${nd}${c ? ', al posto della corsa lenta' : ''}.`, `Sposta a ${nd}`, Z => { Z.plan.ses = Z.plan.ses.filter(x => x.date !== d || x.id === persa.id); Z.plan.ses.find(x => x.id === persa.id).date = d; }); }
    if (persa) return g('persa' + persa.id, 'Lascia andare l’allenamento saltato', `${persa.n} non si recupera senza mettere vicine due uscite impegnative. Riprendi dal piano.`, null, null);
  }
  return null;
}

// ---------- previsione della gara
// Da ogni corsa prende il tratto che vale di più, lo porta alla distanza di gara (Riegel, esponente 1,06) e, se il battito era
// più basso di quello di gara, ne tiene conto in parte. Poi media delle tre corse migliori degli ultimi 70 giorni.
export function previsione(S, oggi) {
  const L = {5: 5, 10: 10, 21: 21.0975}[S.plan.o.goal], HG = S.zones[3] - (S.plan.o.goal === 21 ? 6 : 0), rip = 55, min = S.plan.o.goal === 5 ? 3 : 5, E = [];
  for (const r of S.runs) { const g = diff(r.date, oggi); if (g < 0 || g >= 70 || r.up > r.km * 15) continue; let b = null;
    const prova = (n, t, h) => { const k = h ? Math.min(1, Math.max(.93, Math.sqrt((h - rip) / (HG - rip)))) : 1, v = t * Math.pow(L / n, 1.06) * k; if (!b || v < b.t) b = {t: v, n, h, d: r.date}; };
    for (let n = min; n <= r.sp.length; n++) for (let i = 0; i + n <= r.sp.length; i++) { const f = r.sp.slice(i, i + n), t = f.reduce((a, x) => a + x.s, 0), h = f.every(x => x.h) ? f.reduce((a, x) => a + x.h * x.s, 0) / t : 0; prova(n, t, h); }
    if (!r.sp.length && r.km >= min) prova(r.km, r.s, r.hr >= 90 ? r.hr : 0); if (b) E.push(b); }
  if (E.length < 3) return null; E.sort((a, b) => a.t - b.t); const T = E.slice(0, 3), t = media(T.map(x => x.t)), solida = T.some(x => x.n >= L * .45 && x.h >= HG - 12 && diff(x.d, oggi) < 35), m = solida ? .02 : .035;
  return {t, da: t * (1 - m), a: t * (1 + m), solida, base: T};
}
