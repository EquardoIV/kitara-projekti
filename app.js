'use strict';

/* =========================================================
   Perustiedot
   ========================================================= */

// Kielet paksuimmasta ohuimpaan (vakioviritys). midi = sävelen numero.
const KIELET = [
  { nimi: 'E', midi: 40 },
  { nimi: 'A', midi: 45 },
  { nimi: 'D', midi: 50 },
  { nimi: 'G', midi: 55 },
  { nimi: 'H', midi: 59 },
  { nimi: 'e', midi: 64 },
];

// Suomalaiset sävelnimet (B = Bb, H = B)
const NUOTIT = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'B', 'H'];

// Otteet: nauha jokaiselle kielelle (E A D G H e), -1 = ei soiteta, 0 = vapaa kieli
const SOINNUT = [
  { nimi: 'C', ryhma: 'Duurit', otteet: [-1, 3, 2, 0, 1, 0] },
  { nimi: 'D', ryhma: 'Duurit', otteet: [-1, -1, 0, 2, 3, 2] },
  { nimi: 'E', ryhma: 'Duurit', otteet: [0, 2, 2, 1, 0, 0] },
  { nimi: 'F', ryhma: 'Duurit', otteet: [1, 3, 3, 2, 1, 1], barre: { nauha: 1, alku: 0, loppu: 5 } },
  { nimi: 'G', ryhma: 'Duurit', otteet: [3, 2, 0, 0, 0, 3] },
  { nimi: 'A', ryhma: 'Duurit', otteet: [-1, 0, 2, 2, 2, 0] },

  { nimi: 'Am', ryhma: 'Mollit', otteet: [-1, 0, 2, 2, 1, 0] },
  { nimi: 'Dm', ryhma: 'Mollit', otteet: [-1, -1, 0, 2, 3, 1] },
  { nimi: 'Em', ryhma: 'Mollit', otteet: [0, 2, 2, 0, 0, 0] },
  { nimi: 'Hm', ryhma: 'Mollit', otteet: [-1, 2, 4, 4, 3, 2], barre: { nauha: 2, alku: 1, loppu: 5 } },

  { nimi: 'A7', ryhma: 'Septimisoinnut', otteet: [-1, 0, 2, 0, 2, 0] },
  { nimi: 'C7', ryhma: 'Septimisoinnut', otteet: [-1, 3, 2, 3, 1, 0] },
  { nimi: 'D7', ryhma: 'Septimisoinnut', otteet: [-1, -1, 0, 2, 1, 2] },
  { nimi: 'E7', ryhma: 'Septimisoinnut', otteet: [0, 2, 0, 1, 0, 0] },
  { nimi: 'G7', ryhma: 'Septimisoinnut', otteet: [3, 2, 0, 0, 0, 1] },
  { nimi: 'H7', ryhma: 'Septimisoinnut', otteet: [-1, 2, 1, 2, 0, 2] },

  { nimi: 'Cmaj7', ryhma: 'Muut', otteet: [-1, 3, 2, 0, 0, 0] },
  { nimi: 'Fmaj7', ryhma: 'Muut', otteet: [-1, -1, 3, 2, 1, 0] },
  { nimi: 'Am7', ryhma: 'Muut', otteet: [-1, 0, 2, 0, 1, 0] },
  { nimi: 'Em7', ryhma: 'Muut', otteet: [0, 2, 0, 0, 0, 0] },
  { nimi: 'Asus2', ryhma: 'Muut', otteet: [-1, 0, 2, 2, 0, 0] },
  { nimi: 'Dsus4', ryhma: 'Muut', otteet: [-1, -1, 0, 2, 3, 3] },
  { nimi: 'Cadd9', ryhma: 'Muut', otteet: [-1, 3, 2, 0, 3, 0] },
];

const VAPAAT = { nimi: 'Vapaat kielet', otteet: [0, 0, 0, 0, 0, 0] };

const midiTaajuudeksi = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/* =========================================================
   Ääni: kitaran kielen ääni syntetisoidaan (Karplus–Strong)
   ========================================================= */

let ctx = null;
let paavahvistin = null;
const aanipuskurit = new Map();

function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const kompressori = ctx.createDynamicsCompressor();
    kompressori.threshold.value = -12;
    kompressori.ratio.value = 4;
    paavahvistin = ctx.createGain();
    paavahvistin.gain.value = 0.8;
    paavahvistin.connect(kompressori);
    kompressori.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Tehdään yhden näppäyksen ääni. Tulos muistetaan, jotta sama ääni on nopea soittaa uudestaan.
function nappaysPuskuri(taajuus) {
  const avain = taajuus.toFixed(2);
  if (aanipuskurit.has(avain)) return aanipuskurit.get(avain);

  const sr = ctx.sampleRate;
  const pituus = Math.floor(sr * 3);
  const puskuri = ctx.createBuffer(1, pituus, sr);
  const data = puskuri.getChannelData(0);

  // Kielen "pituus" näytteinä. Keskiarvosuodin lisää puolen näytteen viiveen.
  const N = Math.max(2, Math.round(sr / taajuus - 0.5));
  const rengas = new Float32Array(N);
  for (let i = 0; i < N; i++) rengas[i] = Math.random() * 2 - 1;
  // Pehmennetään alkuääntä vähän
  for (let i = 1; i < N; i++) rengas[i] = 0.5 * (rengas[i] + rengas[i - 1]);

  const vaimennus = taajuus < 150 ? 0.998 : 0.996;
  let k = 0;
  for (let i = 0; i < pituus; i++) {
    const seuraava = (k + 1) % N;
    const arvo = rengas[k];
    rengas[k] = vaimennus * 0.5 * (arvo + rengas[seuraava]);
    data[i] = arvo;
    k = seuraava;
  }

  // Korjataan pieni vireheitto toistonopeudella
  const todellinen = sr / (N + 0.5);
  const tulos = { puskuri, nopeus: taajuus / todellinen };
  aanipuskurit.set(avain, tulos);
  return tulos;
}

function soitaTaajuus(taajuus, milloin = 0, voimakkuus = 0.45) {
  audio();
  const { puskuri, nopeus } = nappaysPuskuri(taajuus);
  const lahde = ctx.createBufferSource();
  lahde.buffer = puskuri;
  lahde.playbackRate.value = nopeus;
  const vahvistus = ctx.createGain();
  vahvistus.gain.value = voimakkuus;
  lahde.connect(vahvistus).connect(paavahvistin);
  lahde.start(milloin || ctx.currentTime);
}

/* =========================================================
   Soita-näkymä
   ========================================================= */

let nykyinen = VAPAAT;
const kieletEl = document.getElementById('kielet');
const kieliElementit = [];

// Kieliä painetaan kuin kitaran kaulaa: vasen reuna = vapaa kieli, oikealle mentäessä nauha kasvaa
const NAUHOJA = 12;
const ALUEITA = NAUHOJA + 1; // vapaa kieli + 12 nauhaa

function rakennaKielet() {
  for (let n = 1; n < ALUEITA; n++) {
    const viiva = document.createElement('div');
    viiva.className = 'nauhaviiva' + (n === 1 ? ' satula' : '');
    viiva.style.left = (n / ALUEITA) * 100 + '%';
    kieletEl.appendChild(viiva);
  }
  [3, 5, 7, 9, 12].forEach((n) => {
    const piste = document.createElement('div');
    piste.className = 'merkki' + (n === 12 ? ' tupla' : '');
    piste.style.left = ((n + 0.5) / ALUEITA) * 100 + '%';
    kieletEl.appendChild(piste);
  });

  KIELET.forEach((k, i) => {
    const el = document.createElement('div');
    el.className = 'kieli';
    el.innerHTML = `<div class="lanka" style="height:${1.5 + (5 - i) * 0.7}px"></div>
      <span class="nimi">${k.nimi}</span><span class="nauha"></span>`;
    kieletEl.appendChild(el);
    kieliElementit.push(el);
  });
}

function varise(kieli) {
  const el = kieliElementit[kieli];
  el.classList.remove('soi');
  void el.offsetWidth; // käynnistää animaation uudelleen
  el.classList.add('soi');
}

function naytaKosketus(kieli, nauha) {
  const piste = document.createElement('div');
  piste.className = 'kosketus';
  piste.style.left = ((nauha + 0.5) / ALUEITA) * 100 + '%';
  piste.style.top = ((kieli + 0.5) / KIELET.length) * 100 + '%';
  kieletEl.appendChild(piste);
  setTimeout(() => piste.remove(), 450);
}

// Soittaa yhden kielen tietyltä nauhalta
function nappaa(kieli, nauha) {
  const midi = KIELET[kieli].midi + nauha;
  soitaTaajuus(midiTaajuudeksi(midi));
  varise(kieli);
  naytaKosketus(kieli, nauha);
  kieliElementit[kieli].querySelector('.nauha').textContent = NUOTIT[midi % 12];
}

// Soittaa valitun soinnun kaikki kielet
function lyonti(alas = true) {
  audio();
  const jarjestys = alas ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
  const alku = ctx.currentTime + 0.01;
  jarjestys.forEach((kieli, n) => {
    const viive = n * 0.018;
    const nauha = nykyinen.otteet[kieli];
    if (nauha < 0) return;
    soitaTaajuus(midiTaajuudeksi(KIELET[kieli].midi + nauha), alku + viive);
    setTimeout(() => varise(kieli), viive * 1000);
  });
}

// Kosketus ja pyyhkäisy
let viimeisin = null;

function kohta(e) {
  const r = kieletEl.getBoundingClientRect();
  const kieli = Math.floor(((e.clientY - r.top) / r.height) * KIELET.length);
  const nauha = Math.floor(((e.clientX - r.left) / r.width) * ALUEITA);
  return {
    kieli: Math.max(0, Math.min(KIELET.length - 1, kieli)),
    nauha: Math.max(0, Math.min(NAUHOJA, nauha)),
  };
}

kieletEl.addEventListener('pointerdown', (e) => {
  audio();
  kieletEl.setPointerCapture(e.pointerId);
  viimeisin = kohta(e);
  nappaa(viimeisin.kieli, viimeisin.nauha);
});

kieletEl.addEventListener('pointermove', (e) => {
  if (!viimeisin) return;
  const k = kohta(e);
  if (k.kieli !== viimeisin.kieli) {
    // Pyyhkäisy kielten yli: soitetaan jokainen ylitetty kieli
    const suunta = k.kieli > viimeisin.kieli ? 1 : -1;
    for (let i = viimeisin.kieli + suunta; ; i += suunta) {
      nappaa(i, k.nauha);
      if (i === k.kieli) break;
    }
  } else if (k.nauha !== viimeisin.nauha) {
    // Liu'utus kieltä pitkin: uusi nauha soi
    nappaa(k.kieli, k.nauha);
  }
  viimeisin = k;
});

const lopetaPainallus = () => { viimeisin = null; };
kieletEl.addEventListener('pointerup', lopetaPainallus);
kieletEl.addEventListener('pointercancel', lopetaPainallus);

document.getElementById('lyo-alas').addEventListener('click', () => lyonti(true));
document.getElementById('lyo-ylos').addEventListener('click', () => lyonti(false));

document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || aktiivinenNakyma !== 'soita') return;
  e.preventDefault();
  if (!e.repeat) lyonti(!e.shiftKey);
});

/* =========================================================
   Sointukaaviot (SVG)
   ========================================================= */

function sointukaavio(sointu) {
  const x = (i) => 15 + i * 14;
  const nauhaY = (n) => 25 + n * 22;
  let s = `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">`;
  // satula
  s += `<rect x="13" y="22" width="74" height="4" rx="1" fill="#f5ead8"/>`;
  // nauhat
  for (let n = 1; n <= 4; n++) {
    s += `<line x1="15" x2="85" y1="${nauhaY(n)}" y2="${nauhaY(n)}" stroke="#8a7560" stroke-width="1.5"/>`;
  }
  // kielet
  for (let i = 0; i < 6; i++) {
    s += `<line x1="${x(i)}" x2="${x(i)}" y1="25" y2="${nauhaY(4)}" stroke="#d8c8b0" stroke-width="${1 + (5 - i) * 0.2}"/>`;
  }
  // barre
  if (sointu.barre) {
    const b = sointu.barre;
    const y = nauhaY(b.nauha - 0.5);
    s += `<rect x="${x(b.alku) - 6}" y="${y - 6}" width="${x(b.loppu) - x(b.alku) + 12}" height="12" rx="6" fill="#e8b04a"/>`;
  }
  // otteet
  sointu.otteet.forEach((n, i) => {
    if (n < 0) {
      s += `<text x="${x(i)}" y="17" text-anchor="middle" font-size="12" font-weight="700" fill="#ff6b5b">×</text>`;
    } else if (n === 0) {
      s += `<circle cx="${x(i)}" cy="13" r="4" fill="none" stroke="#f5ead8" stroke-width="1.5"/>`;
    } else if (!(sointu.barre && sointu.barre.nauha === n)) {
      s += `<circle cx="${x(i)}" cy="${nauhaY(n - 0.5)}" r="6" fill="#e8b04a"/>`;
    }
  });
  return s + '</svg>';
}

// Näyttää soinnun otteen kaulalla: pisteet painettaviin kohtiin, soimattomat kielet himmeinä
function naytaOtteet(sointu) {
  kieletEl.querySelectorAll('.ote').forEach((el) => el.remove());
  sointu.otteet.forEach((nauha, kieli) => {
    kieliElementit[kieli].classList.toggle('mykistetty', nauha < 0);
    if (nauha <= 0) return;
    const piste = document.createElement('div');
    piste.className = 'ote';
    piste.style.left = ((nauha + 0.5) / ALUEITA) * 100 + '%';
    piste.style.top = ((kieli + 0.5) / KIELET.length) * 100 + '%';
    kieletEl.appendChild(piste);
  });
}

function valitseSointu(sointu, soita = true, otsake = 'Valittu sointu') {
  nykyinen = sointu;
  document.getElementById('sointu-otsake').textContent = otsake;
  document.getElementById('sointu-nimi').textContent = sointu.nimi;
  naytaOtteet(sointu);
  document.getElementById('sointu-kaavio').innerHTML = sointu === VAPAAT ? '' : sointukaavio(sointu);
  document.querySelectorAll('[data-sointu]').forEach((b) => {
    b.classList.toggle('valittu', b.dataset.sointu === sointu.nimi);
  });
  if (soita) lyonti(true);
}

function rakennaSointuvalikot() {
  const valikko = document.getElementById('sointuvalikko');
  [VAPAAT, ...SOINNUT].forEach((s) => {
    const b = document.createElement('button');
    b.textContent = s === VAPAAT ? 'Vapaat' : s.nimi;
    b.dataset.sointu = s.nimi;
    b.addEventListener('click', () => valitseSointu(s));
    valikko.appendChild(b);
  });

  const kirjasto = document.getElementById('sointukirjasto');
  const ryhmat = [...new Set(SOINNUT.map((s) => s.ryhma))];
  ryhmat.forEach((ryhma) => {
    const osio = document.createElement('div');
    osio.className = 'ryhma';
    osio.innerHTML = `<h3>${ryhma}</h3><div class="sointuruudukko"></div>`;
    const ruudukko = osio.querySelector('.sointuruudukko');
    SOINNUT.filter((s) => s.ryhma === ryhma).forEach((s) => {
      const b = document.createElement('button');
      b.className = 'sointukortti';
      b.dataset.sointu = s.nimi;
      b.innerHTML = `<b>${s.nimi}</b>${sointukaavio(s)}`;
      b.addEventListener('click', () => valitseSointu(s));
      ruudukko.appendChild(b);
    });
    kirjasto.appendChild(osio);
  });
}

/* =========================================================
   Viritin
   ========================================================= */

let viritinVirta = null;
let analysoija = null;
let viritinAnimaatio = 0;
const viimeisetLukemat = [];

const nuottiEl = document.getElementById('nuotti');
const taajuusEl = document.getElementById('taajuus');
const neulaEl = document.getElementById('neula');
const ohjeEl = document.getElementById('ohje');
const viritinNappi = document.getElementById('viritin-nappi');

function rakennaViritinKielet() {
  const kontti = document.getElementById('viritin-kielet');
  KIELET.forEach((k) => {
    const b = document.createElement('button');
    b.textContent = k.nimi;
    b.addEventListener('click', () => soitaTaajuus(midiTaajuudeksi(k.midi), 0, 0.6));
    kontti.appendChild(b);
  });
}

// Etsii äänen perustaajuuden autokorrelaatiolla
function tunnistaTaajuus(data, sr) {
  let rms = 0;
  for (let i = 0; i < data.length; i++) rms += data[i] * data[i];
  rms = Math.sqrt(rms / data.length);
  if (rms < 0.01) return -1; // liian hiljaista

  const maxViive = Math.min(Math.floor(sr / 60), Math.floor(data.length / 2));
  const n = data.length - maxViive;
  const c = new Float32Array(maxViive);
  for (let viive = 0; viive < maxViive; viive++) {
    let summa = 0;
    for (let j = 0; j < n; j++) summa += data[j] * data[j + viive];
    c[viive] = summa;
  }

  // Ohitetaan alun laskeva osa
  let d = 0;
  while (d < maxViive - 1 && c[d] > c[d + 1]) d++;

  let suurin = -Infinity;
  for (let i = d; i < maxViive; i++) if (c[i] > suurin) suurin = c[i];
  if (suurin < c[0] * 0.5) return -1; // ei selvää säveltä

  // Ensimmäinen huippu, joka on lähes yhtä korkea kuin suurin (välttää oktaavivirheet)
  let T = -1;
  for (let i = d + 1; i < maxViive - 1; i++) {
    if (c[i] >= suurin * 0.9 && c[i] >= c[i - 1] && c[i] >= c[i + 1]) { T = i; break; }
  }
  if (T < 1) return -1;

  // Tarkennus paraabelilla
  const a = c[T - 1], b = c[T], cc = c[T + 1];
  const nimittaja = a - 2 * b + cc;
  const siirto = nimittaja !== 0 ? (0.5 * (a - cc)) / nimittaja : 0;
  return sr / (T + siirto);
}

function viritinSilmukka() {
  const data = new Float32Array(analysoija.fftSize);
  analysoija.getFloatTimeDomainData(data);
  const f = tunnistaTaajuus(data, ctx.sampleRate);

  if (f > 60 && f < 1400) {
    viimeisetLukemat.push(f);
    if (viimeisetLukemat.length > 5) viimeisetLukemat.shift();
    const jarj = [...viimeisetLukemat].sort((x, y) => x - y);
    naytaTaajuus(jarj[Math.floor(jarj.length / 2)]);
  }
  viritinAnimaatio = requestAnimationFrame(viritinSilmukka);
}

function naytaTaajuus(f) {
  const midiTarkka = 12 * Math.log2(f / 440) + 69;
  const midi = Math.round(midiTarkka);
  const sentit = Math.round((midiTarkka - midi) * 100);
  const nimi = NUOTIT[((midi % 12) + 12) % 12];

  nuottiEl.textContent = nimi;
  taajuusEl.textContent = `${f.toFixed(1)} Hz · ${sentit > 0 ? '+' : ''}${sentit} senttiä`;
  neulaEl.style.transform = `rotate(${Math.max(-50, Math.min(50, sentit)) * 0.9}deg)`;

  const vireessa = Math.abs(sentit) <= 5;
  nuottiEl.classList.toggle('vireessa', vireessa);
  neulaEl.classList.toggle('vireessa', vireessa);
  neulaEl.classList.toggle('ohi', Math.abs(sentit) > 25);
  ohjeEl.textContent = vireessa ? 'Vireessä ✓' : sentit < 0 ? 'Liian matala – kiristä ↑' : 'Liian korkea – löysää ↓';

  // Korostetaan lähin kieli
  let lahin = 0;
  KIELET.forEach((k, i) => {
    if (Math.abs(midiTarkka - k.midi) < Math.abs(midiTarkka - KIELET[lahin].midi)) lahin = i;
  });
  document.querySelectorAll('#viritin-kielet button').forEach((b, i) => b.classList.toggle('lahin', i === lahin));
}

async function kaynnistaViritin() {
  audio();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    ohjeEl.textContent = 'Tämä selain ei tue mikrofonia.';
    return;
  }
  try {
    viritinVirta = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (err) {
    ohjeEl.textContent = 'Mikrofonin käyttö estettiin.';
    return;
  }
  const lahde = ctx.createMediaStreamSource(viritinVirta);
  analysoija = ctx.createAnalyser();
  analysoija.fftSize = 2048;
  lahde.connect(analysoija);
  viritinNappi.textContent = 'Pysäytä viritin';
  taajuusEl.textContent = 'Soita yksi kieli…';
  viritinSilmukka();
}

function pysaytaViritin() {
  if (!viritinVirta) return;
  cancelAnimationFrame(viritinAnimaatio);
  viritinVirta.getTracks().forEach((t) => t.stop());
  viritinVirta = null;
  analysoija = null;
  viimeisetLukemat.length = 0;
  viritinNappi.textContent = 'Käynnistä viritin';
  nuottiEl.textContent = '–';
  nuottiEl.classList.remove('vireessa');
  taajuusEl.textContent = 'Käynnistä viritin';
  ohjeEl.innerHTML = '&nbsp;';
  neulaEl.style.transform = 'rotate(0deg)';
  neulaEl.className = 'neula';
  document.querySelectorAll('#viritin-kielet button').forEach((b) => b.classList.remove('lahin'));
}

viritinNappi.addEventListener('click', () => (viritinVirta ? pysaytaViritin() : kaynnistaViritin()));

/* =========================================================
   Metronomi
   ========================================================= */

let bpm = 90;
let tahti = 4;
let metroKaynnissa = false;
let seuraavaIsku = 0;
let iskuNro = 0;
let metroAjastin = 0;
const napautukset = [];

const bpmArvo = document.getElementById('bpm-arvo');
const bpmLiuku = document.getElementById('bpm-liuku');
const metroNappi = document.getElementById('metro-nappi');
const iskutEl = document.getElementById('iskut');

function asetaBpm(uusi) {
  bpm = Math.max(40, Math.min(220, Math.round(uusi)));
  bpmArvo.textContent = bpm;
  bpmLiuku.value = bpm;
}

function rakennaIskut() {
  iskutEl.innerHTML = '';
  for (let i = 0; i < tahti; i++) {
    const d = document.createElement('div');
    d.className = 'isku' + (i === 0 ? ' eka' : '');
    iskutEl.appendChild(d);
  }
}

function klikkaus(aika, korostus) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.value = korostus ? 1600 : 1000;
  g.gain.setValueAtTime(korostus ? 0.7 : 0.45, aika);
  g.gain.exponentialRampToValueAtTime(0.001, aika + 0.05);
  osc.connect(g).connect(paavahvistin);
  osc.start(aika);
  osc.stop(aika + 0.06);
}

function naytaIsku(nro) {
  [...iskutEl.children].forEach((el, i) => el.classList.toggle('paalla', i === nro));
}

function ajoita() {
  while (seuraavaIsku < ctx.currentTime + 0.1) {
    const nro = iskuNro;
    klikkaus(seuraavaIsku, nro === 0);
    setTimeout(() => metroKaynnissa && naytaIsku(nro), Math.max(0, (seuraavaIsku - ctx.currentTime) * 1000));
    seuraavaIsku += 60 / bpm;
    iskuNro = (iskuNro + 1) % tahti;
  }
}

function kaynnistaMetronomi() {
  audio();
  metroKaynnissa = true;
  iskuNro = 0;
  seuraavaIsku = ctx.currentTime + 0.05;
  ajoita();
  metroAjastin = setInterval(ajoita, 25);
  metroNappi.textContent = 'Pysäytä';
}

function pysaytaMetronomi() {
  metroKaynnissa = false;
  clearInterval(metroAjastin);
  naytaIsku(-1);
  metroNappi.textContent = 'Käynnistä';
}

metroNappi.addEventListener('click', () => (metroKaynnissa ? pysaytaMetronomi() : kaynnistaMetronomi()));
bpmLiuku.addEventListener('input', () => asetaBpm(+bpmLiuku.value));
document.getElementById('bpm-miinus').addEventListener('click', () => asetaBpm(bpm - 1));
document.getElementById('bpm-plus').addEventListener('click', () => asetaBpm(bpm + 1));

document.querySelectorAll('[data-tahti]').forEach((b) => {
  b.addEventListener('click', () => {
    tahti = +b.dataset.tahti;
    iskuNro = 0;
    document.querySelectorAll('[data-tahti]').forEach((x) => x.classList.toggle('valittu', x === b));
    rakennaIskut();
  });
});

document.getElementById('tap').addEventListener('click', () => {
  const nyt = performance.now();
  if (napautukset.length && nyt - napautukset[napautukset.length - 1] > 2000) napautukset.length = 0;
  napautukset.push(nyt);
  if (napautukset.length > 5) napautukset.shift();
  if (napautukset.length >= 2) {
    const valit = (napautukset[napautukset.length - 1] - napautukset[0]) / (napautukset.length - 1);
    asetaBpm(60000 / valit);
  }
});

/* =========================================================
   Sointujen tunnistus mikrofonilla
   ---------------------------------------------------------
   Kuunnellaan ääntä, lasketaan kuinka voimakkaasti kukin
   sävelestä soi, ja verrataan tulosta siihen, miltä
   kirjaston kunkin soinnun pitäisi kuulostaa.
   ========================================================= */

// Tarkastellaan säveliä matalasta C:stä (midi 36) korkeaan C:hen (midi 96)
const MIDI_ALKU = 36;
const MIDI_LOPPU = 96;
// Soiva kieli tuottaa perussävelen lisäksi yläsäveliä (2x, 3x, 4x ... taajuus)
const YLASAVELET = [1, 0.8, 0.6, 0.45, 0.35, 0.25];

// Jokaisen soinnun "sormenjälki": sävelet yläsävelineen sellaisina kuin kitara ne soittaa
const SOINTUMALLIT = SOINNUT.map((sointu) => {
  const malli = new Float32Array(MIDI_LOPPU - MIDI_ALKU + 1);
  sointu.otteet.forEach((nauha, kieli) => {
    if (nauha < 0) return;
    const midi = KIELET[kieli].midi + nauha;
    YLASAVELET.forEach((paino, h) => {
      const kohta = Math.round(midi + 12 * Math.log2(h + 1)) - MIDI_ALKU;
      if (kohta < malli.length) malli[kohta] += paino;
    });
  });
  const pituus = Math.hypot(...malli);
  return { sointu, malli: malli.map((x) => x / pituus) };
});

let tunnistusVirta = null;
let tunnistusAnalysoija = null;
let tunnistusAjastin = 0;
let spektri = null;
let aaniaalto = null;
const tunnistusHistoria = [];
const kertyma = new Float32Array(MIDI_LOPPU - MIDI_ALKU + 1); // viimeisimmät mittaukset yhdessä

const kuunteleNappi = document.getElementById('kuuntele-nappi');
const kuunteleTila = document.getElementById('kuuntele-tila');

function savelVoimakkuudet() {
  const sr = ctx.sampleRate;
  const binLeveys = sr / tunnistusAnalysoija.fftSize;
  const alku = Math.floor(75 / binLeveys);
  const loppu = Math.min(spektri.length - 2, Math.floor(2000 / binLeveys));

  let huippu = -Infinity;
  for (let k = alku; k <= loppu; k++) if (spektri[k] > huippu) huippu = spektri[k];

  const voimakkuus = new Float32Array(MIDI_LOPPU - MIDI_ALKU + 1);
  for (let k = alku; k <= loppu; k++) {
    const db = spektri[k];
    // Vain spektrin huiput, jotka ovat tarpeeksi lähellä voimakkainta ääntä
    if (db < huippu - 40 || db < spektri[k - 1] || db < spektri[k + 1]) continue;
    const kohta = Math.round(12 * Math.log2((k * binLeveys) / 440) + 69) - MIDI_ALKU;
    if (kohta >= 0 && kohta < voimakkuus.length) voimakkuus[kohta] += Math.pow(10, db / 40); // neliöjuuri tasoittaa voimakkaimpia säveliä
  }
  return voimakkuus;
}

function tunnistaSointu() {
  tunnistusAnalysoija.getFloatTimeDomainData(aaniaalto);
  let rms = 0;
  for (let i = 0; i < aaniaalto.length; i++) rms += aaniaalto[i] * aaniaalto[i];
  rms = Math.sqrt(rms / aaniaalto.length);

  if (rms <= 0.01) kertyma.fill(0); // hiljaisuus nollaa kertymän
  let tulos = null;
  if (rms > 0.01) {
    tunnistusAnalysoija.getFloatFrequencyData(spektri);
    const uusi = savelVoimakkuudet();
    for (let i = 0; i < kertyma.length; i++) kertyma[i] = 0.6 * kertyma[i] + uusi[i];
    const v = kertyma;
    const pituus = Math.hypot(...v);
    if (pituus > 0) {
      let paras = null;
      let parasPisteet = 0;
      SOINTUMALLIT.forEach(({ sointu, malli }) => {
        let pisteet = 0;
        for (let i = 0; i < malli.length; i++) pisteet += (v[i] / pituus) * malli[i];
        if (pisteet > parasPisteet) { parasPisteet = pisteet; paras = sointu; }
      });
      if (parasPisteet > 0.52) tulos = paras;
    }
  }

  // Sointu näytetään vasta, kun se on kuultu useamman kerran peräkkäin
  tunnistusHistoria.push(tulos);
  if (tunnistusHistoria.length > 8) tunnistusHistoria.shift();
  const laskuri = new Map();
  tunnistusHistoria.forEach((s) => s && laskuri.set(s, (laskuri.get(s) || 0) + 1));
  let yleisin = null;
  let maara = 0;
  laskuri.forEach((n, s) => { if (n > maara) { maara = n; yleisin = s; } });

  if (yleisin && maara >= 4 && yleisin !== nykyinen) {
    valitseSointu(yleisin, false, 'Kuultu sointu');
  }
  kuunteleTila.textContent = rms > 0.01 ? 'Kuuntelen…' : 'Soita sointu kitaralla';
}

async function kaynnistaTunnistus() {
  audio();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    kuunteleTila.textContent = 'Tämä selain ei tue mikrofonia.';
    return;
  }
  try {
    tunnistusVirta = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (err) {
    kuunteleTila.textContent = 'Mikrofonin käyttö estettiin.';
    return;
  }
  const lahde = ctx.createMediaStreamSource(tunnistusVirta);
  tunnistusAnalysoija = ctx.createAnalyser();
  tunnistusAnalysoija.fftSize = 16384; // tarkka taajuuserottelu myös matalille sävelille
  tunnistusAnalysoija.smoothingTimeConstant = 0.6;
  lahde.connect(tunnistusAnalysoija);
  spektri = new Float32Array(tunnistusAnalysoija.frequencyBinCount);
  aaniaalto = new Float32Array(tunnistusAnalysoija.fftSize);
  tunnistusHistoria.length = 0;
  kertyma.fill(0);
  tunnistusAjastin = setInterval(tunnistaSointu, 100);
  kuunteleNappi.textContent = 'Lopeta kuuntelu';
  kuunteleNappi.classList.add('paalla');
  kuunteleTila.textContent = 'Soita sointu kitaralla';
}

function pysaytaTunnistus() {
  if (!tunnistusVirta) return;
  clearInterval(tunnistusAjastin);
  tunnistusVirta.getTracks().forEach((t) => t.stop());
  tunnistusVirta = null;
  tunnistusAnalysoija = null;
  kuunteleNappi.textContent = 'Tunnista soinnut mikrofonilla';
  kuunteleNappi.classList.remove('paalla');
  kuunteleTila.textContent = '';
}

kuunteleNappi.addEventListener('click', () => (tunnistusVirta ? pysaytaTunnistus() : kaynnistaTunnistus()));

/* =========================================================
   Välilehdet
   ========================================================= */

let aktiivinenNakyma = 'soita';

document.querySelectorAll('.valilehdet button').forEach((b) => {
  b.addEventListener('click', () => {
    aktiivinenNakyma = b.dataset.nakyma;
    document.querySelectorAll('.valilehdet button').forEach((x) => x.classList.toggle('valittu', x === b));
    document.querySelectorAll('.nakyma').forEach((n) => n.classList.toggle('aktiivinen', n.id === aktiivinenNakyma));
    if (aktiivinenNakyma !== 'viritin') pysaytaViritin();
    if (aktiivinenNakyma !== 'soita') pysaytaTunnistus();
    window.scrollTo(0, 0);
  });
});

/* =========================================================
   Käynnistys
   ========================================================= */

rakennaKielet();
rakennaSointuvalikot();
rakennaViritinKielet();
rakennaIskut();
valitseSointu(VAPAAT, false);
