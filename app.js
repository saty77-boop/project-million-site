// Desk v3 — auto-fetches brief JSON from a configured URL (saved locally).
// No servers; CORS must allow fetch of the JSON (GitHub raw / CDN / Worker).

const $ = s => document.querySelector(s);
const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };

const state = {
  brief: null,
  settings: { acctSize: 15000, riskPct: 1.0, maxPositions: 8 },
  sourceUrl: localStorage.getItem('pm_source_url') || '',
  theme: localStorage.getItem('theme') || 'dark'
};

function applyTheme(){ if(state.theme==='light')document.documentElement.classList.add('light'); else document.documentElement.classList.remove('light'); }
applyTheme();
$('#themeToggle').addEventListener('click',()=>{ state.theme = state.theme==='light'?'dark':'light'; localStorage.setItem('theme', state.theme); applyTheme(); });

// Source controls
$('#briefUrl').value = state.sourceUrl;
$('#saveSource').addEventListener('click', ()=>{
  state.sourceUrl = $('#briefUrl').value.trim();
  localStorage.setItem('pm_source_url', state.sourceUrl);
  if(state.sourceUrl) fetchBrief();
});
$('#refresh').addEventListener('click', fetchBrief);

// Settings
function loadSettings(){ const raw = localStorage.getItem('pm_settings_v3'); if(!raw) return; try{ Object.assign(state.settings, JSON.parse(raw)); }catch(e){} }
function saveSettings(){ localStorage.setItem('pm_settings_v3', JSON.stringify(state.settings)); }
loadSettings();
$('#acctSize').value = state.settings.acctSize;
$('#riskPct').value = state.settings.riskPct;
$('#maxPositions').value = state.settings.maxPositions;
$('#saveSettings').addEventListener('click', ()=>{
  state.settings.acctSize = parseFloat($('#acctSize').value||'0');
  state.settings.riskPct = parseFloat($('#riskPct').value||'0');
  state.settings.maxPositions = parseInt($('#maxPositions').value||'0',10);
  saveSettings();
  renderTickets();
});

// Export
$('#exportBtn').addEventListener('click', ()=>{
  const snapshot = { settings: state.settings, brief: state.brief, sourceUrl: state.sourceUrl };
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = `pm_desk_v3_${new Date().toISOString().slice(0,10)}.json`; document.body.appendChild(a);
  a.click(); URL.revokeObjectURL(url); a.remove();
});

// Fetch brief
async function fetchBrief(){
  if(!state.sourceUrl){ alert('Enter a Brief URL first.'); return; }
  try{
    const cacheBust = `cb=${Date.now()}`;
    const joiner = state.sourceUrl.includes('?') ? '&' : '?';
    const res = await fetch(state.sourceUrl + joiner + cacheBust, {cache:'no-store'});
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const obj = await res.json();
    state.brief = obj;
    hydrateFromBrief();
  }catch(err){
    alert('Failed to fetch brief. Check the URL or CORS settings.');
    console.error(err);
  }
}

// UI helpers
function setMood(status, note, asOf){
  const badge = $('#moodBadge'); badge.textContent = status==='riskon'?'Risk-On':status==='riskoff'?'Risk-Off':'Neutral';
  badge.classList.remove('riskon','riskoff'); if(status==='riskon') badge.classList.add('riskon'); if(status==='riskoff') badge.classList.add('riskoff');
  $('#moodText').textContent = note || '—'; $('#asOf').textContent = asOf?`As of ${asOf}`:'—';
}
function usd(n){ return n==null ? '—' : `$${(+n).toFixed(2)}`; }
function riskDollar(){ return state.settings.acctSize * (state.settings.riskPct/100); }
function textCell(txt){ const d = document.createElement('div'); d.textContent = txt; return d; }

function renderTickets(){
  const list = $('#ticketsList'); const empty = $('#ticketsEmpty'); list.innerHTML='';
  if(!state.brief || !state.brief.tickets || !state.brief.tickets.length){ empty.style.display='block'; return; }
  empty.style.display='none';
  const r$ = riskDollar();
  state.brief.tickets.forEach(t=>{
    const row = el('div','row');
    row.appendChild(textCell(t.ticker?.toUpperCase()||''));
    row.appendChild(textCell(t.action||''));
    row.appendChild(textCell(t.type ? `${t.type}${t.limit!=null?` @ ${(+t.limit).toFixed(2)}`:''}` : ''));
    row.appendChild(textCell(t.stop!=null?usd(t.stop):'—'));
    row.appendChild(textCell(t.target!=null?usd(t.target):'—'));
    row.appendChild(textCell((t.entry_low!=null && t.entry_high!=null)?`${usd(t.entry_low)} – ${usd(t.entry_high)}`:'—'));
    const entry = (t.limit!=null?t.limit:(t.entry_high!=null?t.entry_high:t.entry_low));
    const stop = t.stop; let shares = '—';
    if(entry!=null && stop!=null && entry>stop){ const dist = entry - stop; shares = Math.max(0, Math.floor(r$ / dist)); }
    row.appendChild(textCell(String(shares)));
    const btn = el('button','ghost copy'); btn.textContent = 'Copy IBKR';
    btn.addEventListener('click', ()=>{
      const lines = [
        `Ticker: ${t.ticker?.toUpperCase()}`,
        `Action: ${t.action}`,
        `Type: ${t.type}${t.limit!=null?` @ ${t.limit}`:''}`,
        (t.entry_low!=null && t.entry_high!=null) ? `Entry Zone: ${t.entry_low} – ${t.entry_high}` : null,
        t.stop!=null ? `Stop-Loss: ${t.stop}` : null,
        t.target!=null ? `Target: ${t.target}` : null,
        `Shares: ${shares}`,
        t.notes ? `Catalyst: ${t.notes}` : null
      ].filter(Boolean).join('\\n');
      navigator.clipboard.writeText(lines).then(()=>alert('Copied to clipboard.'));
    });
    const w = el('div'); w.appendChild(btn); row.appendChild(w);
    list.appendChild(row);
  });
}

function renderAlerts(){
  const list = $('#alertsList'); const empty = $('#alertsEmpty'); list.innerHTML='';
  if(!state.brief || !state.brief.alerts || !state.brief.alerts.length){ empty.style.display='block'; return; }
  empty.style.display='none';
  state.brief.alerts.forEach(a=>{
    const row = el('div','row');
    row.appendChild(textCell(a.ticker?.toUpperCase()||''));
    row.appendChild(textCell(a.action||''));
    row.appendChild(textCell(a.price!=null?usd(a.price):'—'));
    row.appendChild(textCell(a.note||''));
    list.appendChild(row);
  });
}

function renderPositions(){
  const list = $('#posList'); const empty = $('#posEmpty'); list.innerHTML='';
  if(!state.brief || !state.brief.open_positions || !state.brief.open_positions.length){ empty.style.display='block'; return; }
  empty.style.display='none';
  state.brief.open_positions.forEach(p=>{
    const row = el('div','row');
    row.appendChild(textCell(p.ticker?.toUpperCase()||''));
    row.appendChild(textCell(`Entry ${usd(p.entry)} / Stop ${usd(p.stop)}`));
    row.appendChild(textCell(`Last ${usd(p.last)}`));
    row.appendChild(textCell(`Shares ${p.shares||'—'}`));
    row.appendChild(textCell(`Unrealized ${usd(p.unrealized_pnl)}`));
    list.appendChild(row);
  });
}

function renderEquityCurve(){
  const cv = $('#eqChart'); const ctx = cv.getContext('2d');
  ctx.clearRect(0,0,cv.width,cv.height);
  if(!state.brief || !state.brief.equity_curve || !state.brief.equity_curve.length) return;
  const W = cv.width, H = cv.height, pad = 28;
  const data = state.brief.equity_curve.map(d=>({x:new Date(d.date), y:+d.equity})).sort((a,b)=>a.x-b.x);
  const xs = data.map(d=>d.x.getTime()), ys = data.map(d=>d.y);
  const minY = Math.min(...ys)*0.98, maxY = Math.max(...ys)*1.02;
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const X = t => pad + ((t-minX)/(maxX-minX||1))*(W-2*pad);
  const Y = v => (H-pad) - ((v-minY)/(maxY-minY||1))*(H-2*pad);
  // axes
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--border'); ctx.lineWidth=1;
  ctx.beginPath(); ctx.moveTo(pad, pad); ctx.lineTo(pad, H-pad); ctx.lineTo(W-pad, H-pad); ctx.stroke();
  // line
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent'); ctx.lineWidth=2;
  ctx.beginPath(); data.forEach((d,i)=>{ const x=X(d.x.getTime()), y=Y(d.y); if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); }); ctx.stroke();
  // last label
  const last = data[data.length-1]; ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text');
  ctx.fillText(`Last: $${last.y.toFixed(0)}`, W-120, pad+12);
}

function hydrateFromBrief(){
  const b = state.brief || {};
  setMood(b.market_mood?.status||'neutral', b.market_mood?.note||'', b.as_of||'');
  renderTickets(); renderAlerts(); renderPositions(); renderEquityCurve();
}

// Initial
setMood('neutral', 'Set a Brief URL to auto-fetch', '—');
if(state.sourceUrl){ fetchBrief(); }
