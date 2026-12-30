// ---------- EDIT THIS PART FOR EACH CLIENT ----------
const CLINIC = {
  name: 'Clinic Name',
  // Country code and number, digits only, e.g. 923XXXXXXXXX.
  // While empty, WhatsApp asks the visitor to pick a contact.
  whatsapp: '',
  // Google Sheet that holds the services and prices: the long code in its address, between /d/ and /edit.
  // The sheet must be shared as "Anyone with the link: Viewer". Leave empty to use the list below.
  sheet: '1ccIVgwSq9w0sm5bqOIGMkW6w1axAG2Hohlb0YWlBaNw',
  timeZone: 'Asia/Karachi',
  // Sunday to Saturday. [opening hour, closing hour], or null when closed.
  hours: [null, [10,20], [10,20], [10,20], [10,20], [15,20], [10,18]]
};
// Backup list. It is used when there is no sheet, or when the sheet cannot be reached.
let SERVICES = [
  { name:'Check-up and X-ray', type:'Routine',  price:2500,  unit:'visit',  info:'A full look at teeth and gums, with one small X-ray.', home:true },
  { name:'Scaling and polish', type:'Routine',  price:6000,  unit:'visit',  info:'Removes hardened plaque and surface stains.', home:true },
  { name:'White filling',      type:'Repair',   price:5000,  unit:'tooth',  info:'Tooth-coloured filling for a cavity or small chip.', home:true },
  { name:'Root canal',         type:'Repair',   price:18000, unit:'tooth',  info:'Treats an infected tooth so that it can be kept.', home:true },
  { name:'Ceramic crown',      type:'Repair',   price:25000, unit:'tooth',  info:'A full cover for a weak or broken tooth.' },
  { name:'Simple extraction',  type:'Repair',   price:4000,  unit:'tooth',  info:'Removes a tooth that cannot be saved.' },
  { name:'Teeth whitening',    type:'Cosmetic', price:22000, unit:'course', info:'In-clinic whitening, after a check-up.' },
  { name:'Porcelain veneer',   type:'Cosmetic', price:35000, unit:'tooth',  info:'A thin front layer that changes shape or colour.' }
];
// "What brings you in?" on the home page. service must match a service name. If the service is removed, the question hides.
let PICKS = [
  { ask:'A tooth hurts',          service:'Check-up and X-ray', why:'Pain has several possible causes, so the dentist needs to look first. An X-ray helps to find the source.' },
  { ask:'My gums bleed',          service:'Check-up and X-ray', why:'The dentist checks your gums first, then tells you whether a cleaning or something else would help.' },
  { ask:'A tooth is chipped',     service:'Check-up and X-ray', why:'A small chip may only need a filling. A larger one may need more. The dentist can tell you which.' },
  { ask:'I just want a cleaning', service:'Scaling and polish', why:'Scaling removes hardened plaque, and polishing lifts surface stains.' },
  { ask:'I want whiter teeth',    service:'Teeth whitening',    why:'Whitening does not suit everyone, so the visit starts with a quick check.' }
];
// ----------------------------------------------------

const $ = id => document.getElementById(id);
const rs = n => 'Rs ' + n.toLocaleString('en-PK');
// Text from the sheet is shown as text, never run as code
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const priceText = s => s.price === null ? 'Price on request' : `${rs(s.price)}${s.unit ? ' per ' + s.unit : ''}`;

// Reads CSV text into rows, including quoted cells with commas and line breaks
function readCsv(text){
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell.replace(/\r$/, ''));
  return rows;
}
// Turns the sheet into the same shape as SERVICES. Columns are found by their heading, in any order.
function readServices(text){
  const [head, ...rows] = readCsv(text), at = {};
  head.forEach((h,i) => { at[h.trim().toLowerCase().split(' ')[0]] = i; });
  if (at.service === undefined || at.price === undefined) throw new Error('The sheet needs Service and Price headings');
  const seen = new Set(), out = [];
  for (const r of rows) {
    const get = (k,max) => (r[at[k]] ?? '').trim().slice(0, max);
    const name = get('service', 60), key = name.toLowerCase();
    if (!name || seen.has(key) || /^no?$/i.test(get('show', 5))) continue;
    seen.add(key);
    const digits = get('price', 20).replace(/,/g, '').match(/\d+(\.\d+)?/);
    out.push({ name, type:get('type', 30) || 'Other', price:digits ? Math.round(+digits[0]) : null, unit:get('per', 20), info:get('description', 200), home:/^y/i.test(get('home', 5)) });
    if (out.length === 80) break;
  }
  if (!out.length) throw new Error('The sheet has no services');
  return out;
}
let fromSheet = true;
async function loadServices(){
  if (!CLINIC.sheet) return;
  document.documentElement.classList.add('loading');
  try {
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(CLINIC.sheet)}/export?format=csv&gid=0`, { credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(6000) });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('csv')) throw new Error('The sheet is not shared');
    SERVICES = readServices(await r.text());
  } catch (e) { fromSheet = false; console.warn('Using the backup price list:', e.message); }
  document.documentElement.classList.remove('loading');
}

const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const clock = h => (h % 12 || 12) + (h < 12 ? ' am' : ' pm');
// Remembers choices between pages, in this browser tab only.
const store = {
  get(k){ try { return JSON.parse(sessionStorage.getItem(k)) || {}; } catch { return {}; } },
  set(k,v){ try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
// Phone menu
$('menu').onclick = () => {
  const open = $('nav').classList.toggle('open');
  $('menu').setAttribute('aria-expanded', open);
};
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !$('nav').classList.contains('open')) return;
  $('nav').classList.remove('open'); $('menu').setAttribute('aria-expanded', false); $('menu').focus();
});

loadServices().then(() => {
for (const s of SERVICES) s.id = s.name.toLowerCase();
if (!fromSheet) for (const el of document.querySelectorAll('.stale')) el.hidden = false;
// Keep only whole numbers from 0 to 10, whatever was stored
const saved = store.get('estimate'), cart = {};
for (const s of SERVICES) if (s.price !== null) cart[s.id] = Math.max(0, Math.min(10, Math.trunc(Number(saved[s.id])) || 0));
const chosen = () => SERVICES.filter(s => cart[s.id] > 0);
const total = () => chosen().reduce((sum,s) => sum + s.price * cart[s.id], 0);


// Home page: the services marked "Home" in the sheet
if ($('main-prices')) $('main-prices').innerHTML = SERVICES.filter(s => s.home).slice(0, 8).map(s =>
  `<div><h3>${esc(s.name)}</h3><div class="big">${s.price === null ? 'Ask us' : rs(s.price)}</div><p>${s.price !== null && s.unit ? `Per ${esc(s.unit)}. ` : ''}${esc(s.info)}</p></div>`).join('');

// Home page: problem picker
PICKS = PICKS.filter(p => SERVICES.some(s => s.id === p.service.toLowerCase()));
if ($('asks') && !PICKS.length) $('asks').closest('section').hidden = true;
else if ($('asks')) {
  let at = 0;
  $('asks').innerHTML = PICKS.map((p,i) => `<button type="button" data-i="${i}">${p.ask}</button>`).join('');
  const show = () => {
    const p = PICKS[at], s = SERVICES.find(x => x.id === p.service.toLowerCase());
    for (const b of $('asks').children) b.setAttribute('aria-pressed', +b.dataset.i === at);
    $('a-name').textContent = 'Start with: ' + s.name; $('a-why').textContent = p.why;
    $('a-price').textContent = priceText(s);
  };
  $('asks').onclick = e => { if (e.target.dataset.i) { at = +e.target.dataset.i; show(); } };
  $('a-book').onclick = () => store.set('booking', { ...store.get('booking'), treat:SERVICES.find(x => x.id === PICKS[at].service.toLowerCase()).name });
  show();
}

// Time at the clinic, wherever the visitor is
function clinicNow(){
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone:CLINIC.timeZone, weekday:'long', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', hourCycle:'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { day:DAYS.indexOf(p.weekday), hour:+p.hour, date:`${p.year}-${p.month}-${p.day}` };
}
const now = clinicNow();

if ($('status')) {
  const h = CLINIC.hours[now.day], open = h && now.hour >= h[0] && now.hour < h[1];
  $('status').classList.toggle('open', !!open);
  if (open) $('status').textContent = `Open now until ${clock(h[1])}`;
  else if (h && now.hour < h[0]) $('status').textContent = `Closed now, opens today at ${clock(h[0])}`;
  else {
    let d = 1; while (!CLINIC.hours[(now.day + d) % 7]) d++;
    const n = (now.day + d) % 7;
    $('status').textContent = `Closed now, opens ${d === 1 ? 'tomorrow' : DAYS[n]} at ${clock(CLINIC.hours[n][0])}`;
  }
}

if ($('hours')) $('hours').innerHTML = [1,2,3,4,5,6,0].map(d => {
  const h = CLINIC.hours[d];
  return `<tr class="${d === now.day ? 'today' : ''}"><td>${DAYS[d]}</td><td>${h ? clock(h[0]) + ' to ' + clock(h[1]) : 'Closed'}</td></tr>`;
}).join('');

// Services page: filter and cost estimator
if ($('list')) {
  let type = 'All';
  const drawList = () => {
    $('chips').innerHTML = ['All', ...new Set(SERVICES.map(s => s.type))].map(t => `<button type="button" data-type="${esc(t)}" aria-pressed="${t === type}">${esc(t)}</button>`).join('');
    $('list').innerHTML = SERVICES.filter(s => type === 'All' || s.type === type).map(s => {
      const n = cart[s.id] || 0;
      return `<div class="item"><div><h3>${esc(s.name)}</h3><p>${esc(s.info)}</p><b>${esc(priceText(s))}</b></div>` + (s.price === null ? '<div></div></div>' : `
      <div class="step"><button type="button" data-id="${esc(s.id)}" data-by="-1" aria-label="Remove one ${esc(s.name)}" ${n ? '' : 'disabled'}>−</button><output>${n}</output><button type="button" data-id="${esc(s.id)}" data-by="1" aria-label="Add one ${esc(s.name)}" ${n > 9 ? 'disabled' : ''}>+</button></div></div>`);
    }).join('');
  };
  const drawTotal = () => {
    $('lines').innerHTML = chosen().map(s => `<li><span>${esc(s.name)} × ${cart[s.id]}</span><span>${rs(s.price * cart[s.id])}</span></li>`).join('') || '<li>Tap + beside a treatment to start.</li>';
    $('sum').textContent = rs(total());
    $('clear').hidden = !chosen().length;
    store.set('estimate', cart);
  };
  $('chips').onclick = e => {
    const t = e.target.dataset.type; if (!t) return;
    type = t; drawList(); [...$('chips').children].find(b => b.dataset.type === t).focus();
  };
  $('list').onclick = e => {
    const { id, by } = e.target.dataset; if (!id) return;
    cart[id] = Math.max(0, Math.min(10, (cart[id] || 0) + +by));
    drawList(); drawTotal();
    const [less, more] = [...$('list').querySelectorAll('button')].filter(b => b.dataset.id === id);
    (by > 0 ? (more.disabled ? less : more) : (less.disabled ? more : less)).focus();
  };
  $('clear').onclick = () => { for (const k in cart) cart[k] = 0; drawList(); drawTotal(); };
  drawList(); drawTotal();
}

// Booking page: builds a WhatsApp message
if ($('booking')) {
  const draft = store.get('booking');
  $('treat').innerHTML = (chosen().length ? '<option>My estimate</option>' : '') + '<option>Not sure, I need a check-up</option>' + SERVICES.map(s => `<option>${esc(s.name)}</option>`).join('');
  $('name').value = String(draft.name || '').slice(0, 80);
  $('note').value = String(draft.note || '').slice(0, 400);
  if ([...$('treat').options].some(o => o.value === draft.treat)) $('treat').value = draft.treat;
  $('date').min = now.date;
  if (draft.date >= now.date) $('date').value = draft.date;
  let slot = draft.slot || '';

  // Weekday of a yyyy-mm-dd date, without time zone surprises
  const weekday = v => { const [y,m,d] = v.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
  const freeSlots = () => {
    const v = $('date').value, h = v && v >= now.date && CLINIC.hours[weekday(v)];
    if (!h) return [];
    const out = [];
    for (let x = h[0]; x < h[1]; x++) if (v > now.date || x > now.hour) out.push(clock(x));
    return out;
  };
  const drawSlots = () => {
    const list = freeSlots(), v = $('date').value;
    if (!list.includes(slot)) slot = '';
    $('slots').innerHTML = list.map(t => `<button type="button" data-t="${t}" aria-pressed="${t === slot}">${t}</button>`).join('')
      || (!v ? 'Choose a date to see times.' : v < now.date ? 'That date has passed. Please choose another.' : CLINIC.hours[weekday(v)] ? 'No times left that day. Please choose another date.' : `We are closed on ${DAYS[weekday(v)]}s. Please choose another date.`);
  };
  const message = () => {
    const v = $('date').value;
    const day = v ? DAYS[weekday(v)] + ' ' + v.split('-').reverse().join('/') : '(choose a date)';
    const est = $('treat').value === 'My estimate';
    return [
      `Hello ${CLINIC.name}, I would like to book an appointment.`, '',
      `Name: ${$('name').value.trim() || '(your name)'}`,
      `Treatment: ${est ? chosen().map(s => `${s.name} × ${cart[s.id]}`).join(', ') : $('treat').value}`,
      ...(est ? [`Website estimate: ${rs(total())}`] : []),
      `Preferred time: ${day}, ${slot || '(choose a time)'}`,
      ...($('note').value.trim() ? [`Note: ${$('note').value.trim()}`] : [])
    ].join('\n');
  };
  const update = () => {
    $('preview').textContent = message();
    $('send').href = `https://wa.me/${CLINIC.whatsapp}?text=${encodeURIComponent(message())}`;
    store.set('booking', { name:$('name').value, note:$('note').value, treat:$('treat').value, date:$('date').value, slot });
  };
  const valid = () => {
    $('e-name').textContent = $('name').value.trim() ? '' : 'Please enter your name.';
    $('e-date').textContent = freeSlots().length ? '' : 'Please choose a day when we are open.';
    $('e-slot').textContent = slot || !freeSlots().length ? '' : 'Please choose a time.';
    const bad = $('e-name').textContent ? $('name') : $('e-date').textContent ? $('date') : $('e-slot').textContent ? $('slots').querySelector('button') : null;
    if (bad) bad.focus();
    return !bad;
  };
  $('booking').onsubmit = e => e.preventDefault();
  $('booking').oninput = e => {
    if (e.target.id === 'date') { drawSlots(); $('e-date').textContent = ''; }
    if (e.target.id === 'name') $('e-name').textContent = '';
    update();
  };
  $('slots').onclick = e => {
    if (!e.target.dataset.t) return;
    slot = e.target.dataset.t; $('e-slot').textContent = ''; drawSlots(); update();
    $('slots').querySelector('[aria-pressed=true]').focus();
  };
  $('send').onclick = e => { if (!valid()) e.preventDefault(); };
  $('copy').onclick = async () => {
    if (!valid()) return;
    try { await navigator.clipboard.writeText(message()); $('copy').textContent = 'Copied'; }
    catch { $('copy').textContent = 'Select the text to copy'; }
    setTimeout(() => $('copy').textContent = 'Copy message', 2000);
  };
  drawSlots(); update();
}

});
