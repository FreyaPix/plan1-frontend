const API_URL = "https://plan1-backend-3.onrender.com";
let TOKEN = localStorage.getItem('token')||'';
let CURRENT_USER = JSON.parse(localStorage.getItem('user')||'null');

const $ = sel => document.querySelector(sel);
const view = $('#view');
const nav = $('#nav');

async function api(path, opts={}){
  const res = await fetch(API+path, {
    ...opts,
    headers:{
      'Content-Type':'application/json',
      ...(opts.headers||{}),
      ...(TOKEN? {Authorization:'Bearer '+TOKEN}:{})
    }
  });
  if(!res.ok){
    const t = await res.text().catch(()=> 'Fehler');
    throw new Error(t);
  }
  if (res.headers.get('content-type')?.includes('application/json')) return res.json();
  return res;
}

function setSession(token, user){
  TOKEN = token; CURRENT_USER = user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
  render();
}
function logout(){
  TOKEN=''; CURRENT_USER=null;
  localStorage.removeItem('token'); localStorage.removeItem('user');
  render();
}

function navLink(name, id){
  return `<a href="#${id}" data-id="${id}">${name}</a>`;
}
function buildNav(){
  let links = [];
  if (!CURRENT_USER){
    links = [ navLink('Login','login') ];
  } else {
    links = [
      navLink('Kalender','calendar'),
      navLink('Mitarbeiter','employees'),
      navLink('Urlaube','vacations'),
      navLink('Auswertung','report'),
      navLink('Dateien','files'),
      `<a href="#logout" data-id="logout">Logout (${CURRENT_USER.name} – ${CURRENT_USER.role})</a>`
    ];
  }
  nav.innerHTML = links.join('');
  [...nav.querySelectorAll('a')].forEach(a=>{
    a.onclick = (e)=>{ e.preventDefault(); route(a.dataset.id); };
  });
}
function route(id){
  window.location.hash = '#'+id;
  render();
}

function monthDays(year, month){
  const first = new Date(year,month,1);
  const start = new Date(first); start.setDate(first.getDate()-((first.getDay()+6)%7));
  const days = [];
  for(let i=0;i<42;i++){ const d = new Date(start); d.setDate(start.getDate()+i); days.push(d); }
  return days;
}

// ------- Views -------
function loginView(){
  view.innerHTML = `
    <div class="card" style="max-width:420px">
      <h2>Login</h2>
      <input id="fUser" class="input" placeholder="Benutzername" value="lisa">
      <br>
      <input id="fPass" class="input" type="password" placeholder="Passwort" value="test123">
      <br>
      <button id="bLogin" class="btn">Anmelden</button>
      <div class="small">Demo-User: <span class="badge">admin/test123</span>
      <span class="badge">planer/test123</span>
      <span class="badge">lisa/test123</span></div>
    </div>
  `;
  $('#bLogin').onclick = async ()=>{
    try{
      const r = await api('/api/login', {method:'POST', body: JSON.stringify({
        username: $('#fUser').value.trim(),
        password: $('#fPass').value.trim()
      })});
      setSession(r.token, r.user);
    }catch(e){ alert('Login fehlgeschlagen'); }
  };
}

async function calendarView(){
  const now = new Date();
  let Y = now.getFullYear(), M = now.getMonth();
  const me = CURRENT_USER;

  async function renderCal(){
    const ym = `${Y}-${String(M+1).padStart(2,'0')}`;
    const employees = await api('/api/employees');
    const shifts = await api(`/api/shifts?month=${ym}`);
    const byDate = {};
    shifts.forEach(s=> (byDate[s.date]=byDate[s.date]||[]).push(s) );

    const canAll = (me.role!=='mitarbeiter');

    let html = `
      <div class="card">
        <div class="actions">
          <button id="prev" class="btn-ghost">«</button>
          <div class="badge">${ym}</div>
          <button id="next" class="btn-ghost">»</button>
          <button id="add" class="btn">+ Neuer Eintrag</button>
        </div>
        <div class="calendar">`;

    const days = monthDays(Y,M);
    days.forEach(d=>{
      const iso = d.toISOString().slice(0,10);
      const inMonth = (d.getMonth()===M);
      html += `<div class="day" style="opacity:${inMonth?1:.45}">
        <div class="dhead">${iso}</div>`;
      const entries = (byDate[iso]||[]).filter(s=>{
        if (canAll) return true;
        // Mitarbeiter nur eigene:
        const myEmp = employees.find(e=> e.userId && e.userId === me._id);
        return myEmp && s.employeeId === myEmp._id;
      });
      if (entries.length===0) html += `<div class="small">—</div>`;
      entries.forEach(s=>{
        const emp = employees.find(e=> e._id===s.employeeId);
        const who = canAll ? (emp? emp.name+': ' : '') : '';
        const time = (s.typ==='Arbeit' || s.typ==='Feiertag') ? `${s.start}-${s.end}` : s.typ;
        html += `<div class="tag">${who}${time}</div>`;
      });
      html += `</div>`;
    });

    html += `</div></div>
      <div class="panel" id="formPane" style="display:none"></div>`;
    view.innerHTML = html;

    $('#prev').onclick = ()=>{ M--; if(M<0){M=11;Y--;} renderCal(); };
    $('#next').onclick = ()=>{ M++; if(M>11){M=0;Y++;} renderCal(); };
    $('#add').onclick = ()=> showEntryForm(employees, Y, M);
  }
  function showEntryForm(employees, Y, M){
    const canAll = (CURRENT_USER.role!=='mitarbeiter');
    const pane = $('#formPane');
    const empOptions = employees.map(e=> `<option value="${e._id}">${e.name}</option>`).join('');
    pane.innerHTML = `
      <h3>Neuer Eintrag</h3>
      <div class="row">
        <div>
          <label>Datum</label>
          <input id="fDate" class="input" type="date" value="${new Date(Y,M,1).toISOString().slice(0,10)}">
        </div>
        <div>
          <label>Typ</label>
          <select id="fTyp" class="input">
            <option>Arbeit</option>
            <option>Urlaub</option>
            <option>Krank</option>
            <option>Mutterschutz</option>
            <option>Beschäftigungsverbot</option>
            <option>Frei</option>
            <option>Feiertag</option>
          </select>
        </div>
      </div>
      ${ canAll ? `
        <label>Mitarbeiter</label>
        <select id="fEmp" class="input">${empOptions}</select>
      ` : `<div class="small">Eigene Schicht wird gespeichert</div>` }
      <div class="row" id="timeRow">
        <div>
          <label>Start</label>
          <input id="fStart" class="input" type="time" value="08:00">
        </div>
        <div>
          <label>Ende</label>
          <input id="fEnd" class="input" type="time" value="16:00">
        </div>
      </div>
      <label>Kommentar</label>
      <input id="fNote" class="input" placeholder="optional">
      <div class="actions" style="margin-top:10px">
        <button id="save" class="btn">Speichern</button>
        <button id="cancel" class="btn-ghost">Schließen</button>
      </div>
    `;
    pane.style.display = '';
    $('#fTyp').addEventListener('change', ()=>{
      const t = $('#fTyp').value;
      $('#timeRow').style.display = (t==='Arbeit' || t==='Feiertag') ? '' : 'none';
    });
    $('#cancel').onclick = ()=> { pane.style.display='none'; };
    $('#save').onclick = async ()=>{
      try{
        const empId = canAll ? $('#fEmp').value : undefined;
        await api('/api/shifts', {
          method:'POST',
          body: JSON.stringify({
            employeeId: empId,
            date: $('#fDate').value,
            typ: $('#fTyp').value,
            start: ($('#fStart')?.value)||'00:00',
            end: ($('#fEnd')?.value)||'00:00',
            kommentar: $('#fNote').value
          })
        });
        alert('Gespeichert.');
        pane.style.display='none';
        calendarView();
      }catch(e){ alert('Fehler beim Speichern'); }
    };
  }

  renderCal();
}

async function employeesView(){
  const me = CURRENT_USER;
  const canAll = (me.role!=='mitarbeiter');
  const list = await api('/api/employees');
  let html = `
    <div class="card">
      <h2>Mitarbeiter</h2>
      <table class="table">
        <thead><tr><th>Name</th><th>Abteilung</th><th>Rolle</th>
        <th>€/h</th><th>Nacht%</th><th>WE%</th><th>FT%</th>${canAll?'<th>Aktion</th>':''}</tr></thead>
        <tbody>
          ${ list.map(m=>`
            <tr>
              <td>${m.name}</td><td>${m.abteilung||''}</td><td>${m.rolle}</td>
              <td>${m.stundenlohn}</td><td>${m.zuschlag_nacht}</td><td>${m.zuschlag_wochenende}</td><td>${m.zuschlag_feiertag}</td>
              ${canAll?`<td><button data-id="${m._id}" class="btn-ghost bEdit">Bearb.</button></td>`:''}
            </tr>
          `).join('') }
        </tbody>
      </table>
    </div>
  `;
  if (canAll){
    html += `
      <div class="card">
        <h3>Neu / Bearbeiten</h3>
        <div class="row">
          <div><input id="eName" class="input" placeholder="Name"></div>
          <div><input id="eAbt"  class="input" placeholder="Abteilung"></div>
        </div>
        <div class="row">
          <div>
            <label>Rolle</label>
            <select id="eRolle" class="input">
              <option>mitarbeiter</option><option>planer</option><option>admin</option>
            </select>
          </div>
          <div><input id="eLohn" class="input" type="number" placeholder="€/h" value="22"></div>
        </div>
        <div class="row">
          <div><input id="eNacht" class="input" type="number" placeholder="Nacht %" value="25"></div>
          <div><input id="eWE" class="input" type="number" placeholder="WE %" value="20"></div>
        </div>
        <div class="row">
          <div><input id="eFT" class="input" type="number" placeholder="FT %" value="35"></div>
          <div><input id="eId" class="input" placeholder="(intern) ID für Bearbeitung" readonly></div>
        </div>
        <div class="actions">
          <button id="bSaveEmp" class="btn">Speichern</button>
        </div>
      </div>
    `;
  }
  view.innerHTML = html;
  if (canAll){
    document.querySelectorAll('.bEdit').forEach(btn=>{
      btn.onclick = ()=>{
        const m = list.find(x=>x._id===btn.dataset.id);
        $('#eId').value = m._id;
        $('#eName').value = m.name||'';
        $('#eAbt').value = m.abteilung||'';
        $('#eRolle').value = m.rolle||'mitarbeiter';
        $('#eLohn').value = m.stundenlohn||0;
        $('#eNacht').value = m.zuschlag_nacht||0;
        $('#eWE').value = m.zuschlag_wochenende||0;
        $('#eFT').value = m.zuschlag_feiertag||0;
      };
    });
    $('#bSaveEmp').onclick = async ()=>{
      const payload = {
        name: $('#eName').value.trim(),
        abteilung: $('#eAbt').value.trim(),
        rolle: $('#eRolle').value,
        stundenlohn: +$('#eLohn').value,
        zuschlag_nacht: +$('#eNacht').value,
        zuschlag_wochenende: +$('#eWE').value,
        zuschlag_feiertag: +$('#eFT').value
      };
      const id = $('#eId').value.trim();
      if (id){
        await api('/api/employees/'+id, { method:'PUT', body: JSON.stringify(payload) });
      } else {
        await api('/api/employees', { method:'POST', body: JSON.stringify(payload) });
      }
      alert('Gespeichert.');
      employeesView();
    };
  }
}

async function reportView(){
  const list = await api('/api/employees');
  const me = CURRENT_USER;
  const canAll = (me.role!=='mitarbeiter');
  const selList = canAll ? list : list.filter(x=> x.userId===me._id);

  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;

  view.innerHTML = `
    <div class="card">
      <h2>Auswertung</h2>
      <div class="row">
        <div>
          <label>Mitarbeiter</label>
          <select id="selEmp" class="input">
            ${ selList.map(x=> `<option value="${x._id}">${x.name}</option>`).join('') }
          </select>
        </div>
        <div>
          <label>Monat</label>
          <input id="selMonth" class="input" type="month" value="${ym}">
        </div>
      </div>
      <div class="actions" style="margin-top:8px">
        <button id="bCalc" class="btn">Berechnen</button>
      </div>
      <div id="res"></div>
    </div>
  `;
  $('#bCalc').onclick = async ()=>{
    const id = $('#selEmp').value;
    const [y,m] = $('#selMonth').value.split('-');
    const r = await api(`/api/employees/${id}/report?year=${y}&month=${m}`);
    $('#res').innerHTML = `
      <div class="card">
        <h3>${r.employee.name} – ${r.period}</h3>
        <p><b>Basis-Stunden:</b> ${r.basisStunden} |
           <b>Nacht:</b> ${r.nachtStunden} |
           <b>WE:</b> ${r.wochenendStunden} |
           <b>FT:</b> ${r.feiertagStunden}</p>
        <p><b>Lohn Basis:</b> ${r.lohn_basis} €</p>
        <p><b>Zuschläge:</b> Nacht ${r.zuschlag_nacht} € | WE ${r.zuschlag_wochenende} € | FT ${r.zuschlag_feiertag} €</p>
        <p><b>Brutto gesamt:</b> ${r.brutto} €</p>
        <p><a href="${API}/api/employees/${id}/export?year=${y}&month=${m}" target="_blank">Export (XLSX)</a></p>
      </div>
    `;
  };
}

async function vacationsView(){
  const me = CURRENT_USER;
  const canAll = (me.role!=='mitarbeiter');
  const list = await api('/api/vacations');
  const employees = await api('/api/employees');

  view.innerHTML = `
    <div class="card">
      <h2>Urlaube</h2>
      <div class="row">
        <div><label>Start</label><input id="vStart" class="input" type="date"></div>
        <div><label>Ende</label><input id="vEnd" class="input" type="date"></div>
      </div>
      ${ canAll ? `<label>Mitarbeiter</label>
      <select id="vEmp" class="input">
        ${employees.map(e=>`<option value="${e._id}">${e.name}</option>`).join('')}
      </select>` : `<div class="small">Antrag für mich</div>`}
      <div class="actions" style="margin-top:8px">
        <button id="bVSave" class="btn">Antrag stellen</button>
      </div>
    </div>
    <div class="card">
      <table class="table">
        <thead><tr><th>Mitarbeiter</th><th>Start</th><th>Ende</th><th>Status</th>${canAll?'<th>Aktion</th>':''}</tr></thead>
        <tbody>
          ${ list.map(v=>{
              const emp = employees.find(e=> e._id===v.employeeId);
              return `<tr>
                <td>${emp?emp.name:'—'}</td>
                <td>${v.startDate}</td>
                <td>${v.endDate}</td>
                <td><span class="badge">${v.status}</span></td>
                ${ canAll ? `<td>
                  <button class="btn-ghost act" data-id="${v._id}" data-s="genehmigt">Genehmigen</button>
                  <button class="btn-ghost act" data-id="${v._id}" data-s="abgelehnt">Ablehnen</button>
                </td>` : '<td></td>'}
              </tr>`;
            }).join('') }
        </tbody>
      </table>
    </div>
  `;
  $('#bVSave').onclick = async ()=>{
    const payload = {
      startDate: $('#vStart').value,
      endDate: $('#vEnd').value
    };
    if (canAll) payload.employeeId = $('#vEmp').value;
    await api('/api/vacations', { method:'POST', body: JSON.stringify(payload) });
    alert('Antrag gespeichert.');
    vacationsView();
  };
  if (canAll){
    document.querySelectorAll('.act').forEach(b=>{
      b.onclick = async ()=>{
        await api(`/api/vacations/${b.dataset.id}/status`, { method:'PATCH', body: JSON.stringify({ status: b.dataset.s }) });
        vacationsView();
      };
    });
  }
}

async function filesView(){
  const list = await api('/api/employees');
  view.innerHTML = `
    <div class="card">
      <h2>Dateien</h2>
      <label>Mitarbeiter</label>
      <select id="fEmp" class="input">
        ${list.map(e=>`<option value="${e._id}">${e.name}</option>`).join('')}
      </select>
      <input id="fFile" class="input" type="file" style="margin-top:8px">
      <div class="actions" style="margin-top:8px">
        <button id="bUp" class="btn">Hochladen</button>
        <button id="bLoad" class="btn-ghost">Liste laden</button>
      </div>
      <div id="fRes"></div>
    </div>
  `;
  $('#bUp').onclick = async ()=>{
    const empId = $('#fEmp').value;
    const f = $('#fFile').files[0];
    if(!f) return alert('Bitte Datei wählen');
    const fd = new FormData();
    fd.append('file', f);
    const res = await fetch(`${API}/api/files/upload/${empId}`, {
      method:'POST', body: fd, headers: { ...(TOKEN? {Authorization:'Bearer '+TOKEN}:{}) }
    });
    if(!res.ok) return alert('Fehler beim Upload');
    alert('Hochgeladen');
  };
  $('#bLoad').onclick = async ()=>{
    const empId = $('#fEmp').value;
    const list = await api(`/api/files/${empId}`);
    $('#fRes').innerHTML = `
      <div class="card">
        ${ list.map(x=> `<div>
          <a href="${API}/api/files/download/${x._id}" target="_blank">${x.originalname}</a>
          <span class="small">(${Math.round(x.size/1024)} KB)</span>
        </div>`).join('') || '<div class="small">Keine Dateien</div>' }
      </div>
    `;
  };
}

function render(){
  buildNav();
  const hash = window.location.hash.replace('#','') || (CURRENT_USER?'calendar':'login');
  [...nav.querySelectorAll('a')].forEach(a=> a.classList.toggle('active', a.dataset.id===hash));
  if (!CURRENT_USER) { loginView(); return; }
  if (hash==='logout'){ logout(); return; }
  if (hash==='calendar') return calendarView();
  if (hash==='employees') return employeesView();
  if (hash==='report') return reportView();
  if (hash==='vacations') return vacationsView();
  if (hash==='files') return filesView();
  loginView();
}

render();
