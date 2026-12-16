(() => {
  'use strict';
  const R = window.R;

  // Keep the actual scanned copies in the browser, outside the JSON row data.
  function scans(operation, key, file) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('raise-scans', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const tx = database.transaction('files', operation === 'get' ? 'readonly' : 'readwrite');
        const files = tx.objectStore('files');
        const action = operation === 'put' ? files.put(file, key) : files[operation](key);
        tx.oncomplete = () => resolve(action.result);
        tx.onabort = () => reject(tx.error);
        database.close();
      };
    });
  }

  function validLink(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && /(^|\.)google\.com$/.test(url.hostname);
    } catch {
      return false;
    }
  }

  const requestSamples = [
    [
      'IP portfolio inventory',
      'List active patents and utility models by campus.',
      'Include filing dates.',
    ],
    [
      'Enterprise profiles',
      'Consolidate profiles for partner cooperatives.',
      'Use one row per enterprise.',
    ],
    [
      'Incubation pipeline',
      'Update the status of incubatees for the quarterly review.',
      'Highlight new graduates.',
    ],
    ['Knowledge products', 'List extension materials released this month.', 'Add publication links.'],
    ['Licensing agreements', 'Verify agreements with industry partners.', 'For legal review.'],
    ['Market linkage report', 'Summarize buyer meetings and confirmed orders.', 'Include order values.'],
    ['Mentor directory', 'Confirm current mentors and areas of expertise.', 'Directory verified.'],
    [
      'Training attendance',
      'Submit participant counts for each partner institution.',
      'Received and archived.',
    ],
    ['Patent search updates', 'Record prior art searches and results.', 'Include references.'],
    [
      'Producer cooperative directory',
      'Refresh the active membership list.',
      'Verify contact information.',
    ],
    ['Product prototypes', 'Consolidate pilot production data.', 'Note testing dates.'],
    ['Campus media features', 'Collect regional press mentions.', 'Include article links.'],
    ['Invention disclosures', 'Summarize disclosures by agency.', 'Include review status.'],
    [
      'Business development workshops',
      'Collect attendance and session feedback.',
      'Include workshop dates.',
    ],
  ];
  const letterSamples = [
    ['Invitation', 'DOST Region X', 'Technology transfer roundtable', 'Liza Go'],
    ['Letter', 'Central Mindanao University', 'Strategic planning workshop', 'Ramon Te', 'Outgoing'],
    ['Letter', 'LGU Malaybalay', 'Incubator site visit', 'Leo Cruz'],
    ['Invitation', 'Bukidnon State University', 'Research communication forum', 'Pia Tan', 'Outgoing'],
    [
      'Memorandum',
      'University of Science and Technology of Southern Philippines',
      'Patent mapping workshop',
      'Eric Sy',
    ],
    ['Letter', 'DTI Misamis Oriental', 'Regional trade fair', 'Ella Lim'],
    ['Invitation', 'USTP', 'Startup mentoring clinic', 'Ian Lee', 'Outgoing'],
    ['Memorandum', 'DOST-PCAARRD', 'Reporting guidelines', 'Rita Yu'],
  ];

  const { esc, icon, format } = R;
  const teams = R.users.filter((u) => u.id !== 'admin');
  const userName = (id) => R.projectName(id);
  const day = (n) => R.dateKey(R.addDays(R.today, n));
  const time = (date, clock) =>
    new Date(date + 'T' + clock).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const ownerAt = (i) => teams[i % teams.length].id;
  const requests = (R.state.requests ??= requestSamples.map(([title, description, notes], i) => ({
    id: i + 1,
    owner: ownerAt(i),
    title,
    description,
    notes,
    date: day(-i),
    due: day(i === 6 || i === 7 ? -1 : i + 3),
    link: 'https://drive.google.com/drive/u/0/search?q=' + encodeURIComponent(title),
    status: i === 6 || i === 7 ? 'Closed' : 'Open',
  })));
  const letters = (R.state.communications ??= letterSamples.map(
    ([type, partner, subject, name, direction = 'Incoming'], i) => {
      const date = day(-i);
      const logged = ['08:30', '11:05', '14:15', '09:50'][i % 4];
      return {
        id: i + 1,
        owner: ownerAt(i),
        type,
        direction,
        from: direction === 'Outgoing' ? 'RAISE Region X' : partner,
        remarks:
          ['Awaiting speaker list', 'Follow up on venue availability', 'Site inspection requested'][i] ||
          '',
        subject,
        logged,
        date,
        control: 'RX-' + date.slice(0, 4) + '-0' + (46 - i),
        mode: i % 3 ? 'Email' : 'Courier',
        activity: day(10 - i),
        confirm: day(8 - i),
        contact: name + ' • ' + name.toLowerCase().replace(' ', '.') + '@example.org',
        to: direction === 'Outgoing' ? partner : userName(ownerAt(i)),
        received: date + 'T' + logged,
        status: i < 5 ? 'Awaiting action' : 'Completed',
        action: ['Confirmed booth booking', 'Assigned two mentors', 'Circulated to team'][i - 5] || '',
        acted: i < 5 ? '' : day(1 - i) + 'T11:00',
      };
    },
  ));
  // Preserve saved correspondence from before the direction field was introduced.
  letters.forEach((row) => {
    row.direction ??= /^\s*RAISE\b/i.test(row.from) ? 'Outgoing' : 'Incoming';
  });
  R.openCount = () => requests.filter((r) => R.canViewRequest(r) && r.status === 'Open').length;
  (function installCommsRules(R){
 const states=['Awaiting action','Pending','Action Required','For Confirmation','Completed'];
 const types=['Invitation','Letter','Memorandum','Endorsement','Advisory','Agreement / MOA','Notice of Meeting','Request for Quotation','Transmittal','Voucher / Liquidation'];
 const modes=['Courier','Email','Hand-delivered'];
 const label=s=>s==='Awaiting action'?'Pending':s;
 const applied=r=>!!(r.status==='Completed'||r.actionApplied||String(r.remarks||'').trim()||String(r.action||'').trim());
 const needs=r=>!applied(r)&&states.includes(r.status);
 const overdue=(r,date,today=R.manilaDay())=>!!date&&date<today&&!applied(r);
 const matchesStatus=(r,status)=>status==='Pending'||status==='Awaiting action'?['Pending','Awaiting action'].includes(r.status):r.status===status;
 const dateMatches=(r,field,min,max)=>{if(!min&&!max)return true;if(min&&max&&min>max)return false;const values=field==='any'?[r.date,r.activity,r.confirm]:[r[field]||''];return values.some(d=>!!d&&(!min||d>=min)&&(!max||d<=max))};
 const stamp=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(v=>[v.type,v.value]));return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`};
 const nextCode=rows=>{const year=R.manilaDay().slice(0,4),used=new Set(rows.map(r=>r.control));let n=1;while(used.has(`RX-${year}-${String(n).padStart(3,'0')}`))n++;return `RX-${year}-${String(n).padStart(3,'0')}`};
 R.comms={states,types,modes,label,applied,needs,overdue,matchesStatus,dateMatches,stamp,nextCode};
 R.communicationAttention=()=>R.state.communications.filter(needs);
})(R);
  const C=R.comms;
  let scanTip=null,scanAnchor=null,scanVersion=0,scanURL='';
  function hideScanTip(){scanVersion++;scanAnchor?.removeAttribute('aria-describedby');scanAnchor=null;if(scanURL){URL.revokeObjectURL(scanURL);scanURL=''}scanTip?.remove();scanTip=null}
  function placeScanTip(){if(!scanTip||!scanAnchor)return;const a=scanAnchor.getBoundingClientRect(),b=scanTip.getBoundingClientRect();scanTip.style.left=Math.max(8,Math.min(a.left,innerWidth-b.width-8))+'px';scanTip.style.top=Math.max(8,a.bottom+b.height+10<innerHeight?a.bottom+6:a.top-b.height-6)+'px'}
  async function showScanTip(row,anchor){if(!row?.scan||scanAnchor===anchor)return;hideScanTip();scanAnchor=anchor;const ticket=scanVersion,scan=row.scan;scanTip=document.createElement('aside');scanTip.className='comm-scan-tip';scanTip.setAttribute('role','tooltip');scanTip.id='comm-scan-tip';anchor.setAttribute('aria-describedby','comm-scan-tip');scanTip.innerHTML=`<strong>Scanned Copy Preview</strong><p>${esc(scan.name)}</p><small>${esc(row.control||'')} · ${esc(userName(row.owner))}</small><div class="comm-tip-content">Loading local scan…</div>`;document.body.append(scanTip);placeScanTip();try{const file=await scans('get',scan.id);if(ticket!==scanVersion||!scanTip||!anchor.isConnected)return;if(!file)throw Error();const body=scanTip.querySelector('.comm-tip-content');body.textContent='';if(/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(file.type)){scanURL=URL.createObjectURL(file);const img=document.createElement('img');img.alt=scan.name;img.src=scanURL;img.onload=placeScanTip;img.onerror=()=>{if(ticket===scanVersion)body.textContent='Image preview unavailable.'};body.append(img)}else body.textContent=file.type==='application/pdf'?'PDF attached. Open preview or download to view.':'Document attached. Download original to view.';const meta=document.createElement('small');meta.textContent=Math.ceil(file.size/1024)+' KB'+(scan.uploadedAt?' · '+scan.uploadedAt.replace('T',' ')+' PHT':'');body.append(meta);placeScanTip()}catch{if(ticket===scanVersion&&scanTip){scanTip.querySelector('.comm-tip-content').textContent='Local file unavailable.';placeScanTip()}}}
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hideScanTip()});window.addEventListener('scroll',hideScanTip,true);window.addEventListener('resize',hideScanTip);window.addEventListener('hashchange',hideScanTip);
  R.awaitingCount = () => letters.filter(r => r.status !== 'Completed').length;

  // One schema drives the table headers, detail view and edit forms.
  const fields = {
    requests: [
      ['id', 'No.'],
      ['title', 'Title / Description'],
      ['link', 'Google Link', 'url'],
      ['owner', 'Focal Person'],
      ['date', 'Date Added', 'date'],
      ['due', 'Date to be accomplished', 'date'],
      ['notes', 'Notes / Remarks', 'textarea'],
    ],
    communications: [
      ['id', 'No.'],
      ['direction', 'Direction'],
      ['subject', 'Subject'],
      ['control', 'Control No.'],
      ['date', 'Date', 'date'],
      ['scan', 'Scanned Copy'],
      ['logged', 'Time Logged', 'time'],
      ['mode', 'Mode'],
      ['type', 'Type of Document'],
      ['from', 'From'],
      ['activity', 'Date of Activity/Submission', 'date'],
      ['contact', 'Contact Person with # / Email'],
      ['confirm', 'Date to Confirm', 'date'],
      ['to', 'To'],
      ['received', 'Logged timestamp', 'datetime-local'],
      ['action', 'Actions Taken', 'textarea'],
      ['remarks', 'Remarks', 'textarea'],
      ['acted', 'Action timestamp', 'datetime-local'],
      ['owner', 'Focal Person'],
    ],
  };
  const options = (choices, selected) =>
    choices
      .map(
        ([v, label]) =>
          `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(label)}</option>`,
      )
      .join('');
  const owners = teams.map((t) => [t.id, t.name]);
  const actionButton = (action, label, symbol) =>
    `<button class="icon-btn" title="${label}" aria-label="${label}" data-op="${action}">${icon(symbol, 17)}</button>`;

  for (const key of Object.keys(fields)) {
    const isRequest = key === 'requests';
    const title = isRequest ? 'Data Requests' : 'Communications';
    const item = isRequest ? 'request' : 'communication';
    const rows = R.state[key];
    const canView = (row) => !isRequest || R.canViewRequest(row);
    const canManage = (row) => canView(row) && R.canEdit(row.owner);
    const canSubmit = (row) =>
      isRequest && R.user && canView(row) && row.status === 'Open' && !row.pending;
    const name = (row) => (isRequest ? row.title : row.subject);
    const statuses = isRequest ? ['Open', 'Closed'] : C.states;
    const columns = fields[key];
    const summary = isRequest
      ? columns
          .filter(([field]) => field !== 'due')
          .map((col) => (col[0] === 'date' ? ['date', 'Dates'] : col))
      : [
          ['subject', 'Subject & Counterparty'],
          ['owner', 'Project & Type'],
          ['date', 'Dates & Status'],
          ['scan', 'Scanned Copy'],
          ['remarks', 'Remarks & Action Status'],
        ];
    const directions = ['Incoming', 'Outgoing'];

    function value(row, [field, label, type]) {
      const v = row[field];
      switch (field) {
        case 'owner':
          return esc(userName(row.owner));
        case 'logged':
          return time(row.date, v);
        case 'link':
          return validLink(v)
            ? `<a class="reg-link" href="${esc(v)}" target="_blank" rel="noopener noreferrer">Google Drive ${icon('external-link', 14)}</a>${R.copyLinkButton(v)}`
            : '—';
        case 'scan':
          return `<div class="reg-attachment">
          ${v ? `<button class="reg-link comm-scan-preview" data-op="preview">${icon('eye', 15)} ${esc(v.name)}</button><button class="reg-link" data-op="download">${icon('download', 15)} Download</button>` : ''}
          ${R.canEdit(row.owner) ? `<label class="reg-upload">${icon('upload', 15)} ${v ? 'Replace' : 'Upload'}<input type="file" aria-label="Upload scanned copy for ${esc(name(row))}"></label>` : v ? '' : '—'}
          </div>`;
      }
      if (!v) return '—';
      if (!isRequest && field === 'status') return esc(C.label(v));
      if (type === 'date') return format(v);
      if (type === 'datetime-local') return format(new Date(v)) + ' · ' + time(...v.split('T'));
      return esc(v);
    }

    function tableRow(row) {
      const manage = canManage(row);
      if(!isRequest){const done=C.applied(row),out=row.direction==='Outgoing';const dateLine=(key,label)=>`<div class="comm-date-line ${C.overdue(row,row[key])?'comm-overdue':''}"><span>${label}</span> ${row[key]?format(row[key]):'—'}</div>`;return `<tr data-id="${Number(row.id)}"><td class="col-subject" data-label="Subject"><span class="comm-reference">${esc(row.control)}</span><span class="reg-direction ${out?'outgoing':''}">${icon(out?'send':'inbox',14)} ${esc(row.direction)} · ${esc(row.mode)}</span><button class="reg-title" data-op="detail">${esc(row.subject)}</button><p>${out?'To':'From'} ${esc(out?row.to:row.from)}</p>${row.pending?'<span class="reg-tag pending">Pending deletion</span>':''}</td><td class="col-owner" data-label="Project"><strong>${esc(userName(row.owner))}</strong><span class="reg-secondary">${esc(row.type)}</span></td><td class="col-date" data-label="Dates">${dateLine('date','Logged')}${dateLine('activity','Activity')}${dateLine('confirm','Confirm by')}<span class="comm-status ${row.status==='Completed'?'complete':row.status==='Action Required'?'required':row.status==='For Confirmation'?'confirmation':'pending'}">${esc(C.label(row.status))}</span></td><td class="col-scan" data-label="Scanned copy">${value(row,['scan'])}</td><td class="col-remarks" data-label="Remarks & action"><div class="comm-remarks ${done?'applied':'needed'}"><div class="comm-remarks-head"><strong>${done?'Action / Remarks Applied':'Action Needed'}</strong>${manage?`<button class="filter-clear" data-op="${done?'edit':'apply'}">${done?'Edit':'Apply Action'}</button>`:''}</div><p>${esc(row.remarks||'No remarks recorded yet.')}</p>${row.action?`<p>Action: ${esc(row.action)}</p>`:''}${row.remarksUpdatedAt?`<small>Remarks updated: ${esc(row.remarksUpdatedAt.replace('T',' '))} PHT</small>`:''}${row.acted?`<small>Action time: ${esc(row.acted.replace('T',' '))}</small>`:''}</div></td><td class="col-buttons">${actionButton('detail','View details','eye')}${manage?actionButton('edit','Edit communication','pencil'):''}${manage&&!row.pending?actionButton('delete','Request deletion','trash-2'):''}${row.pending&&R.isAdmin()?actionButton('review','Review deletion','check'):''}</td></tr>`;}
      const cells = summary
        .map((col) => {
          const [field, label] = col;
          if (field === 'direction') {
            const outgoing = row.direction === 'Outgoing';
            return `<td class="col-direction">
              <span class="reg-direction ${outgoing ? 'outgoing' : ''}">${icon(outgoing ? 'send' : 'inbox', 14)} ${esc(row.direction)}</span>
              <div>${outgoing ? 'To' : 'From'} ${esc(outgoing ? row.to : row.from)}</div>
            </td>`;
          }
          if (field === 'date') {
            const dateLine = (key, label, date = row[key]) =>
              `<div class="col-${key}"><span>${label}</span> ${date ? format(date) : '—'}</div>`;
            return `<td class="col-date">
              ${
                isRequest
                  ? dateLine('added', 'Date added', row.date) +
                    dateLine('due', 'Date to be accomplished')
                  : dateLine('logged', 'Logged', row.date) +
                    dateLine('activity', 'Activity') +
                    dateLine('confirm', 'Confirm by')
              }
            </td>`;
          }
          const main = field === 'title' || field === 'subject';
          const text = main
            ? `
          <button class="reg-title" data-op="detail">${esc(name(row))}</button>
          ${!isRequest ? `<span class="reg-secondary">${esc(row.type)} · ${esc(row.mode)} · ${esc(row.control)}</span>` : ''}
          ${row.description ? `<p>${esc(row.description)}</p>` : ''}
          <span class="reg-tag ${row.status === statuses[1] ? 'done' : ''}">${esc(row.status)}</span>
          ${row.pending ? '<span class="reg-tag pending">Pending deletion</span>' : ''}
          ${canSubmit(row) ? `<button class="reg-submit" data-op="submit">${icon('send', 14)} Submit</button>` : ''}
          ${!isRequest ? `<p class="reg-remarks">Remarks · ${esc(row.remarks || '—')}</p>` : ''}`
            : value(row, col);
          return `<td class="col-${field}" data-label="${label}">${text}</td>`;
        })
        .join('');
      return `<tr data-id="${Number(row.id)}">${cells}<td class="col-buttons">
        ${actionButton('detail', 'View details', 'eye')}
        ${manage ? actionButton('edit', 'Edit ' + item, 'pencil') : ''}
        ${manage && !row.pending ? actionButton('delete', 'Request deletion', 'trash-2') : ''}
        ${row.pending && R.isAdmin() ? actionButton('review', 'Review deletion', 'check') : ''}
        </td></tr>`;
    }

    R.views[key] = () => {
      const statusesList = [...(isRequest?statuses:statuses.filter(s=>s!=='Pending')), 'Pending deletion'];
      const choices = (values) => options(values.map((v) => [v, !isRequest?C.label(v):v]));
      const metrics = [
        ['total','Total Logged','inbox',{}],
        ['awaiting','Pending','file-clock',{status:'Awaiting action'}],
        ['required','Action Required','bell',{status:'Action Required'}],
        ['confirmation','For Confirmation','file-clock',{status:'For Confirmation'}],
        ['completed','Completed','circle-check',{status:'Completed'}],
      ];
      R.main.innerHTML = `
        ${
          isRequest
            ? R.dataHeader('requests') + '<div id="drive-register"></div>'
            : `<div class="page-head">
                 <div><h1>${title}</h1><p>Track incoming and outgoing correspondence, remarks timestamps, scanned copies and follow-up actions across CMU &amp; CMI projects.</p></div>
                 ${R.user ? `<button class="btn primary" id="reg-add">${icon('plus', 18)} Log Communication</button>` : ''}
               </div>
               <section id="comm-attention" class="comm-attention" aria-label="Actions needing attention"></section>
               <section class="reg-kpis comm-kpis" aria-label="Filter by communication totals">
            ${metrics
              .map(
                ([id, label, symbol]) => `<button class="panel" data-kpi="${id}" aria-pressed="false">
              <span class="reg-kpi-icon">${icon(symbol, 22)}</span><span><b></b>${label}</span>
            </button>`,
              )
              .join('')}
          </section>`
        }
        <section class="panel register ${isRequest?'':'comm-register'}">
          ${
            isRequest
              ? ''
              : `<div class="reg-tabs" role="group" aria-label="Direction">
            ${['', ...directions].map((d) => `<button data-direction="${d}">${d || 'All'} <span></span></button>`).join('')}
          </div>`
          }
          <form class="reg-filters" autocomplete="off">
            <div class="reg-search">
              ${icon('search', 18)}
              <input name="query" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="reg-results" aria-label="Search ${title}" placeholder="Search ${title.toLowerCase()}…">
              <div id="reg-results" class="reg-suggestions panel" role="listbox" aria-label="Matching records" hidden></div>
            </div>
            <select name="project" aria-label="Filter by project"><option value="">All projects</option>${R.projectOptions()}</select>
            <select name="status" aria-label="Filter by status"><option value="">All statuses</option>${choices(statusesList)}</select>
            ${
              isRequest
                ? ''
                : `
              <select name="mode" aria-label="Filter by mode"></select>
              <select name="type" aria-label="Filter by document type"></select><select name="dateTarget" aria-label="Date field to match"><option value="any">Any date (logged / activity / confirm)</option><option value="date">Date logged</option><option value="activity">Activity date</option><option value="confirm">Confirm by date</option></select>`
            }
            <select name="period" aria-label="Filter by date">
              <option value="">All dates</option>
              <option value="date">Specific date</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="range">Custom range</option>
            </select>
            <button type="button" class="reg-reset">${icon('rotate-ccw', 15)} Reset</button>
            <div class="reg-dates" hidden>
              <label><span></span><input type="date" name="start"></label>
              <label>To<input type="date" name="end"></label>
            </div>
          </form>
          <div class="reg-scroll" role="region" aria-label="${title}">
            <table><thead><tr>${summary.map(([field, label]) => `<th class="col-${field}" scope="col">${label}</th>`).join('')}<th class="col-buttons" scope="col">Actions</th></tr></thead>
            <tbody></tbody></table>
          </div>
          <div class="reg-footer">
            <div class="reg-count-wrap"><div class="reg-count" role="status" aria-live="polite"></div><button type="button" class="filter-clear reg-clear" hidden>Clear filters</button></div>
            <div class="reg-pages" role="group" aria-label="${title} pages">
              ${actionButton('previous', 'Previous page', 'chevron-left')}
              <span></span>
              ${actionButton('next', 'Next page', 'chevron-right')}
            </div>
          </div>
        </section>`;
      const panel = R.main.querySelector('.register');
      const scroller = panel.querySelector('.reg-scroll');
      const filters = panel.querySelector('.reg-filters');
      const { project, status, period, start, end, mode, type, query, dateTarget } = filters.elements;
      const dates = panel.querySelector('.reg-dates');
      const suggestions = panel.querySelector('.reg-suggestions');
      const cards = R.main.querySelectorAll('[data-kpi]');
      let direction = '';
      const pageSize = 6;
      let page = 1;
      const pagination = panel.querySelector('.reg-pages');
      const previous = pagination.querySelector('[data-op=previous]');
      const next = pagination.querySelector('[data-op=next]');
      pagination.onclick = (e) => {
        const button = e.target.closest('button');
        if (!button || button.disabled) return;
        refresh(page + (button === next ? 1 : -1));
        scroller.scrollIntoView({ block: 'start' });
      };
      if (R.reviewPending === key) {
        status.value = 'Pending deletion';
        R.reviewPending = null;
      }

      function dateRange() {
        if (!period.value) return ['', ''];
        if (period.value === 'range') return [start.value, end.value];
        if (!start.value) return ['', ''];
        if (period.value === 'week') {
          const date = new Date(start.value + 'T00:00:00');
          const monday = R.addDays(date, -((date.getDay() + 6) % 7));
          return [R.dateKey(monday), R.dateKey(R.addDays(monday, 6))];
        }
        if (period.value === 'month') {
          const date = new Date(start.value.slice(0, 7) + '-01T00:00:00');
          date.setMonth(date.getMonth() + 1, 0);
          return [start.value.slice(0, 7) + '-01', R.dateKey(date)];
        }
        return [start.value, start.value];
      }

      function changePeriod() {
        dates.hidden = !period.value;
        const custom = period.value === 'range';
        end.parentElement.hidden = !custom;
        start.type = period.value === 'month' ? 'month' : 'date';
        if (start.type === 'text') start.type = 'date';
        dates.querySelector('span').textContent =
          {
            date: 'Date',
            week: 'Week of',
            month: start.type === 'month' ? 'Month' : 'Month of',
            range: 'From',
          }[period.value] || '';
        start.value = custom || !period.value ? '' : day(0).slice(0, start.type === 'month' ? 7 : 10);
        end.value = '';
      }

      function clearFilters() {
        filters.reset();
        direction = '';
        changePeriod();
        hideSuggestions();
      }

      function updateOptions(control, label) {
        const previous = control.value;
        const values = [...new Set([...(control.name==='type'?C.types:control.name==='mode'?C.modes:[]),...rows.map((row) => row[control.name])])].filter(Boolean).sort();
        control.innerHTML = `<option value="">${label}</option>` + choices(values);
        if (values.includes(previous)) control.value = previous;
      }

      function filterRows() {
        const [min, max] = dateRange();
        const q = query.value.trim().toLowerCase();
        return rows.filter(
          (row) =>
            canView(row) &&
            (!direction || direction === row.direction) &&
            (!project.value || project.value === row.owner) &&
            (!status.value ||
              (status.value === 'Pending deletion' ? row.pending : isRequest?status.value === row.status:C.matchesStatus(row,status.value))) &&
            (!mode?.value || mode.value === row.mode) &&
            (!type?.value || type.value === row.type) &&
            (isRequest?(!min||row.date>=min)&&(!max||row.date<=max):C.dateMatches(row,dateTarget.value,min,max)) &&
            [userName(row.owner), row.scan?.name, ...Object.values(row)]
              .join(' ')
              .toLowerCase()
              .includes(q),
        );
      }

      function refresh(targetPage = 1) {
        if (!isRequest) {
          updateOptions(mode, 'All modes');
          updateOptions(type, 'All types');
          drawAttention();
          const month = day(0).slice(0, 7);
          cards.forEach((button, i) => {
            const preset = metrics[i][3];
            const count = rows.filter((row) =>
              !preset.status || C.matchesStatus(row,preset.status),
            ).length;
            button.querySelector('b').textContent = count;
            const active =
              direction === (preset.direction || '') &&
              status.value === (preset.status || '') &&
              period.value === (preset.period || '') &&
              (!preset.period || start.value.startsWith(month)) &&
              !project.value &&
              !mode.value &&
              !type.value &&
              !query.value;
            button.setAttribute('aria-pressed', active);
          });
          panel.querySelectorAll('[data-direction]').forEach((button) => {
            const value = button.dataset.direction;
            button.setAttribute('aria-pressed', direction === value);
            button.querySelector('span').textContent = rows.filter(
              (row) => !value || row.direction === value,
            ).length;
          });
        }
        const matches = filterRows();
        panel.querySelector('.reg-clear').hidden = !query.value && !project.value && !status.value && !period.value && !direction && !mode?.value && !type?.value && (!dateTarget||dateTarget.value==='any');
        const pages = Math.max(1, Math.ceil(matches.length / pageSize));
        page = Math.max(1, Math.min(targetPage, pages));
        previous.disabled = page === 1;
        next.disabled = page === pages;
        pagination.hidden = pages === 1;
        pagination.querySelector('span').textContent = `Page ${page} of ${pages}`;
        const offset = (page - 1) * pageSize;
        const pageRows = matches.slice(offset, offset + pageSize);
        if(!isRequest)hideScanTip();
        panel.querySelector('tbody').innerHTML = pageRows.map(tableRow).join('');
        panel.querySelector('.reg-count').textContent =
          start.value && end.value && start.value > end.value
            ? 'Choose an end date on or after the start date.'
            : matches.length
              ? `Showing ${offset + 1}–${offset + pageRows.length} of ${matches.length} matching ${item}${matches.length === 1 ? '' : 's'} · ${rows.filter(canView).length} total`
              : `0 of ${rows.filter(canView).length} records match`;
        return matches;
      }

      panel.querySelectorAll('[data-direction]').forEach((button) => {
        button.onclick = () => {
          direction = button.dataset.direction;
          refresh();
        };
      });
      cards.forEach((button, i) => {
        button.onclick = () => {
          const active = button.getAttribute('aria-pressed') === 'true';
          clearFilters();
          if (!active) {
            const preset = metrics[i][3];
            direction = preset.direction || '';
            status.value = preset.status || '';
            period.value = preset.period || '';
            changePeriod();
          }
          refresh();
        };
      });
      filters.onchange = (e) => {
        if (e.target === period) changePeriod();
        if (e.target !== query) refresh();
      };
      filters.querySelector('.reg-reset').onclick = () => {
        clearFilters();
        refresh();
      };
      panel.querySelector('.reg-clear').onclick = () => { clearFilters(); refresh(); query.focus(); };
      filters.onsubmit = (e) => {
        e.preventDefault();
        hideSuggestions();
      };

      let active = -1;
      function hideSuggestions() {
        active = -1;
        query.removeAttribute('aria-activedescendant');
        query.setAttribute('aria-expanded', 'false');
        suggestions.hidden = true;
        suggestions.replaceChildren();
      }
      function suggest(matches) {
        hideSuggestions();
        if (!matches.length || !query.value.trim()) return;
        suggestions.innerHTML = matches
          .slice(0, 6)
          .map(
            (row, i) =>
              `<div role="option" aria-selected="false" id="reg-match-${i}">
            <b>${esc(name(row))}</b><span>${esc(userName(row.owner))} · ${format(row.date)}</span>
          </div>`,
          )
          .join('');
        suggestions.hidden = false;
        query.setAttribute('aria-expanded', 'true');
      }
      function choose(option) {
        query.value = option.querySelector('b').textContent;
        hideSuggestions();
        refresh();
      }
      suggestions.onmousedown = (e) => e.preventDefault();
      suggestions.onclick = (e) => {
        const option = e.target.closest('[role=option]');
        if (option) choose(option);
      };
      query.onblur = hideSuggestions;
      query.onfocus = () => suggest(filterRows());
      query.oninput = () => suggest(refresh());
      query.onkeydown = (e) => {
        if (suggestions.hidden) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          hideSuggestions();
        } else if (e.key === 'Enter' && active >= 0) {
          e.preventDefault();
          choose(suggestions.children[active]);
        } else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
          e.preventDefault();
          const items = suggestions.children;
          if (active >= 0) items[active].setAttribute('aria-selected', 'false');
          const down = e.key === 'ArrowDown';
          active =
            active < 0
              ? down
                ? 0
                : items.length - 1
              : (active + (down ? 1 : -1) + items.length) % items.length;
          items[active].setAttribute('aria-selected', 'true');
          items[active].scrollIntoView({ block: 'nearest' });
          query.setAttribute('aria-activedescendant', items[active].id);
        }
      };

      function drawAttention(){const box=R.main.querySelector('#comm-attention');if(!box)return;const pending=rows.filter(C.needs);box.classList.toggle('all-clear',!pending.length);box.innerHTML=`<div class="comm-attention-head"><span class="comm-alert-symbol">${icon(pending.length?'bell':'circle-check',22)}</span><div><strong>Actions Needing Attention</strong> <span class="comm-alert-count">${pending.length} pending</span><p>${pending.length?'Record remarks or follow-up action to clear alerts and overdue highlighting.':'All correspondence has remarks, action or completed status.'}</p></div></div><div class="comm-alert-list">${pending.slice(0,4).map(r=>`<button type="button" class="btn" data-comm-alert="${Number(r.id)}"><span class="comm-reference">${esc(r.control)}</span><span>${esc(r.subject)}</span><strong>${canManage(r)?'Apply':'View'}</strong></button>`).join('')}${pending.length>4?`<span class="comm-more">+${pending.length-4} more</span>`:''}</div>`;box.querySelectorAll('[data-comm-alert]').forEach(b=>b.onclick=()=>{const r=rows.find(r=>r.id===Number(b.dataset.commAlert));if(r){if(canManage(r))edit(r,true);else detail(r)}})}
      function bindRows(container) {
        const rowOf = (el) =>
          rows.find((row) => canView(row) && row.id === Number(el.closest('[data-id]')?.dataset.id));
        container.onclick = (e) => {
          const btn = e.target.closest('[data-op]');
          const row = btn && rowOf(btn);
          if (!row) return;
          switch (btn.dataset.op) {
            case 'detail':
              detail(row);
              break;
            case 'submit':
              if (canSubmit(row)) R.submitTo(row);
              break;
            case 'apply':
              if(!isRequest&&canManage(row))edit(row,true);
              break;
            case 'preview':
              hideScanTip();
              if(!isRequest)preview(row);
              break;
            case 'edit':
              edit(row);
              break;
            case 'delete':
              deletion(row);
              break;
            case 'review':
              deletion(row);
              break;
            case 'download':
              download(row);
              break;
          }
        };
        if(!isRequest){const show=e=>{const b=e.target.closest('.comm-scan-preview');if(b&&container.contains(b))showScanTip(rowOf(b),b)};const hide=e=>{if(scanAnchor&&container.contains(scanAnchor)&&!scanAnchor.contains(e.relatedTarget))hideScanTip()};container.addEventListener('pointerover',e=>{if(e.pointerType!=='touch')show(e)});container.addEventListener('pointerout',hide);container.addEventListener('focusin',show);container.addEventListener('focusout',hide);}
        container.onchange = (e) => {
          if (e.target.type === 'file' && e.target.files.length) upload(rowOf(e.target), e.target);
        };
      }
      bindRows(scroller);
      if(!isRequest)R.openCommunication=id=>{const row=rows.find(r=>r.id===Number(id));if(row){if(canManage(row))edit(row,true);else detail(row)}};
      const add = R.main.querySelector('#reg-add');
      if (add) add.onclick = () => edit();
      refresh();
      if (isRequest) {
        R.refreshRequests = () => refresh(page);
        R.drive?.mount();
      }

      function detail(row) {
        if (!canView(row)) return;
        const dialog = R.modal(
          name(row),
          `<div class="reg-detail" data-id="${Number(row.id)}">
          <span class="reg-tag">${esc(isRequest?row.status:C.label(row.status))}</span>
          ${row.pending ? `<p class="reg-purpose">Pending deletion · ${esc(row.pending.reason)}</p>` : ''}
          <dl>${columns.map((col) => `<dt>${col[1]}</dt><dd>${value(row, col)}</dd>`).join('')}${!isRequest&&row.remarksUpdatedAt?`<dt>Remarks updated</dt><dd>${esc(row.remarksUpdatedAt.replace('T',' '))} PHT</dd>`:''}
          ${row.description ? `<dt>Description</dt><dd>${esc(row.description)}</dd>` : ''}</dl>
          ${
            canManage(row)
              ? `<div class="reg-actions">
            ${
              row.pending
                ? R.isAdmin()
                  ? '<button class="btn" data-op="review">Review deletion</button>'
                  : ''
                : '<button class="btn" data-op="delete">Request deletion</button>'
            }
            <button class="btn primary" data-op="edit">Edit ${item}</button></div>`
              : ''
          }
          </div>`,
          600,
        );
        bindRows(dialog.querySelector('.reg-detail'));
      }

      function edit(row,apply=false) {
        if (!R.user || (row && !canManage(row))) return;
        const now = new Date();
        const stamp=C.stamp();
        const clock = isRequest?now.toTimeString().slice(0,5):stamp.slice(11);
        const obj = row || {
          date: isRequest?R.dateKey(now):stamp.slice(0,10),
          logged: clock,
          received: isRequest?R.dateKey(now)+'T'+clock:stamp,
          control: isRequest?'':C.nextCode(rows),
          owner: R.isAdmin() ? teams[0].id : R.user.id,
          status: statuses[0],
          direction: direction || 'Incoming',
          from: direction === 'Outgoing' ? 'RAISE Region X' : '',
          to: direction === 'Outgoing' ? '' : 'RAISE Region X',
        };
        const formFields = [
          ['owner', 'Focal unit / project'],
          ['status', 'Status'],
          ...columns.filter(([f]) => !['id', 'scan', 'owner'].includes(f)),
        ];
        if (isRequest) {
          formFields[2] = ['title', 'Title'];
          formFields.splice(3, 0, ['description', 'Description', 'textarea']);
        }
        if(!isRequest){formFields.splice(0,formFields.length,...['control','subject','direction','mode','type','owner','from','to','contact','date','logged','received','activity','confirm','status','remarks','action','acted'].map(f=>f==='status'?['status','Status']:f==='owner'?['owner','Focal unit / project']:columns.find(c=>c[0]===f)));}
        const renderField = ([field, label, type = 'text']) => {
          if (['owner', 'status', 'direction'].includes(field)) {
            const choices =
              field === 'owner'
                ? owners
                : (field === 'direction' ? directions : statuses.filter(s=>isRequest||s!=='Pending')).map((s) => [s,isRequest?s:C.label(s)]);
            return `<label>${label}<select name="${field}" ${field === 'owner' && !R.isAdmin() ? 'disabled' : ''}>
              ${field==='owner'?R.projectOptions(obj[field],id=>isRequest?!R.canAssignDataProject(id):!R.canEdit(id)):options(choices,!isRequest&&field==='status'&&obj[field]==='Pending'?'Awaiting action':obj[field])}</select>${isRequest && field === 'owner' && R.drive?.connected && !R.drive.groupedProjects ? '<small>CMI editing requires the updated shared register. Disconnect to use local CMI requests.</small>' : ''}</label>`;
          }
          if(!isRequest&&['type','mode'].includes(field)){const choices=[...new Set([...(field==='type'?C.types:C.modes),...rows.map(r=>r[field])])].filter(Boolean);return `<label>${label}<input name="${field}" list="comm-${field}-choices" maxlength="100" required value="${esc(obj[field]|| (field==='type'?'Letter':'Email'))}"><datalist id="comm-${field}-choices">${options(choices.map(v=>[v,v]))}</datalist></label>`}
          const optional = [
            'description',
            'notes',
            'activity',
            'contact',
            'confirm',
            'received',
            'action',
            'acted',
            'remarks',
          ].includes(field);
          const attr = `name="${field}" ${optional ? '' : 'required'}`;
          const full = ['title', 'subject', 'link', 'contact'].includes(field) || type === 'textarea';
          const val = esc(obj[field] || '');
          return `<label ${full ? 'class="reg-wide"' : ''}>${label}${optional ? ' (optional)' : ''}
            ${
              type === 'textarea'
                ? `<textarea ${attr} maxlength="1200" rows="2">${val}</textarea>`
                : `<input type="${type}" ${attr} value="${val}" maxlength="300">`
            }</label>`;
        };
        const dialog = R.modal(
          isRequest?(row?'Edit ':'Add ')+item:apply?'Apply Action':row?'Edit Communication':'Log Communication',
          `
          <form class="reg-form ${isRequest?'':'comm-form'}">${isRequest?formFields.map(renderField).join(''): [ ['Reference & subject',['control','subject']],['Routing, type & counterparty',['direction','mode','type','owner','from','to','contact']],['Dates, status & remarks',['date','logged','received','activity','confirm','status','remarks','action','acted']]].map(([label,keys],i)=>`<fieldset class="comm-form-section reg-wide"><legend>${i+1}. ${label}</legend><div class="comm-fields">${formFields.filter(([f])=>keys.includes(f)).map(renderField).join('')}${i===0&&!row?'<button type="button" class="btn" data-new-code>New reference #</button>':''}${i===2?`<label class="reg-wide comm-action-check"><input type="checkbox" name="actionApplied" ${obj.actionApplied?'checked':''}> Action / follow-up has been applied</label><div class="reg-wide comm-form-preview" role="status"></div>`:''}</div></fieldset>`).join('')}
            <div class="reg-actions reg-wide">
              <button type="button" class="btn">Cancel</button>
              <button class="btn primary">${row ? 'Save changes' : 'Add ' + item}</button>
            </div>
          </form>`,
          isRequest?670:760,
        );
        const form = dialog.querySelector('.reg-form');
        form.querySelector('.reg-actions [type=button]').onclick = () => R.close();
        if (isRequest) {
          const { date, due } = form.elements;
          date.oninput = () => {
            due.min = date.value;
          };
          due.min = date.value;
        } else {
          const { from,to,direction,control,remarks,action,status,actionApplied }=form.elements;
          direction.onchange=()=>{[from.value,to.value]=[to.value,from.value]};
          const codeButton=form.querySelector('[data-new-code]');if(codeButton)codeButton.onclick=()=>{control.value=C.nextCode([...rows,{control:control.value}]);control.setCustomValidity('')};
          const live=()=>{const draft={status:status.value,remarks:remarks.value,action:action.value,actionApplied:actionApplied.checked};const due=form.elements.confirm.value;const el=form.querySelector('.comm-form-preview');el.textContent=C.applied(draft)?'Action / Remarks Applied · overdue dates will not be highlighted.':C.overdue(draft,due)?'Action Needed · confirm-by date is past due.':'Action Needed · this record will appear in the attention list.';el.classList.toggle('applied',C.applied(draft));};
          form.addEventListener('input',live);form.addEventListener('change',live);live();if(apply)remarks.focus();
        }
        form.oninput = (e) => e.target.setCustomValidity('');
        form.onsubmit = (e) => {
          e.preventDefault();
          if (!R.user || (row && (!rows.includes(row) || !canManage(row)))) return;
          const data = {};
          for (const [field] of formFields) {
            const control = form.elements[field];
            data[field] = control.value.trim();
            if (control.required && !data[field]) control.setCustomValidity('Enter a value.');
          }
          if (isRequest && !validLink(data.link)) {
            form.elements.link.setCustomValidity(
              'Enter a secure Google URL such as https://drive.google.com/…',
            );
          }
          if (isRequest && !canView(data)) {
            form.elements.due.setCustomValidity(
              'Only the assigned focal person can save a request with a past deadline.',
            );
          }
          if(!isRequest){const control=form.elements.control;if(rows.some(r=>r!==row&&r.control===data.control))control.setCustomValidity('Reference number is already in use.');data.actionApplied=form.elements.actionApplied.checked;const changed=!row||String(row.remarks||'')!==data.remarks||String(row.action||'')!==data.action||Boolean(row.actionApplied)!==data.actionApplied;if(changed&&(data.remarks||data.action||data.actionApplied))data.remarksUpdatedAt=C.stamp();else if(row?.remarksUpdatedAt)data.remarksUpdatedAt=row.remarksUpdatedAt;if(changed&&data.actionApplied&&!data.acted)data.acted=C.stamp();}
          if (
            !form.reportValidity() ||
            !(isRequest ? R.canAssignDataProject(data.owner) : R.dataProjects.some((u) => u.id === data.owner)) ||
            !R.canEdit(data.owner) ||
            (isRequest && (!data.due || data.due < data.date || !canView(data))) ||
            !statuses.includes(data.status) ||
            (!isRequest && !directions.includes(data.direction))
          )
            return;
          const oldRecord=!isRequest&&row?{...row}:null;
          if (row) Object.assign(row, data);
          else {
            const id = (isRequest && R.drive?.nextId) || Math.max(0, ...rows.map((r) => r.id)) + 1;
            rows.unshift({ id, ...data });
            page = 1;
            clearFilters();
          }
          if(!isRequest){if(!R.save()){if(row){for(const k of Object.keys(row))if(!(k in oldRecord))delete row[k];Object.assign(row,oldRecord)}else rows.shift();return}R.refreshTools();R.close();refresh(page);R.toast(row?'Changes saved':'Communication logged');return}
          finish(row ? 'Changes saved' : 'Record added');
        };
      }

      function deletion(row) {
        if (!canManage(row)) return;
        const pending = row.pending;
        if (pending && !R.isAdmin()) return;
        const dialog = R.modal(
          pending ? 'Review deletion' : 'Request deletion',
          `
          <form class="reg-delete">
            <strong>${esc(name(row))}</strong>
            ${
              pending
                ? `<p>Requested by ${esc(userName(pending.user))}</p>
              <p class="reg-purpose">${esc(pending.reason)}</p>
              <p>Approval permanently removes this ${item}.</p>`
                : `<p>This ${item} will remain visible until the Superadmin approves the request.</p>
              <label>Purpose of deletion<textarea required name="reason" rows="3" maxlength="500"></textarea></label>`
            }
            <div class="reg-actions">
              <button class="btn" type="button">${pending ? 'Decline' : 'Cancel'}</button>
              <button class="btn danger">${pending ? 'Approve deletion' : 'Request deletion'}</button>
            </div>
          </form>`,
        );
        const form = dialog.querySelector('.reg-delete');
        form.querySelector('[type=button]').onclick = () => {
          if (!pending) return R.close();
          if (!rows.includes(row) || !canView(row) || !R.isAdmin() || row.pending !== pending) return;
          delete row.pending;
          finish('Deletion declined');
        };
        form.oninput = (e) => e.target.setCustomValidity('');
        form.onsubmit = (e) => {
          e.preventDefault();
          if (!rows.includes(row) || !canManage(row) || row.pending !== pending) return;
          if (pending) {
            if (!R.isAdmin()) return;
            rows.splice(rows.indexOf(row), 1);
            const saved = finish('Deletion approved');
            if (saved && row.scan)
              scans('delete', row.scan.id).catch(() => R.toast('Could not remove the local scan.'));
          } else {
            const reason = form.elements.reason;
            if (!reason.value.trim()) {
              reason.setCustomValidity('Please explain the purpose of deletion.');
              reason.reportValidity();
              return;
            }
            row.pending = { reason: reason.value.trim(), user: R.user.id };
            finish('Deletion requested');
          }
        };
      }

      function finish(message) {
        const saved = R.save();
        R.refreshTools();
        R.close();
        refresh(page);
        if (isRequest) R.drive?.changed(message);
        if (saved && (!isRequest || !R.drive?.connected)) R.toast(message);
        return saved;
      }

      async function upload(row, input) {
        if (isRequest || !row || !R.canEdit(row.owner)) return;
        const user = R.user;
        const previous = row.scan;
        const file = input.files[0];
        input.value = '';
        const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
        input.disabled = true;
        try {
          await scans('put', id, file);
          if (R.user !== user || !R.canEdit(row.owner) || !rows.includes(row) || previous !== row.scan) {
            await scans('delete', id);
            return;
          }
          row.scan = { id, name: file.name, mimeType:file.type, uploadedAt:C.stamp() };
          if (!R.save()) {
            row.scan = previous;
            await scans('delete', id);
            return;
          }
          refresh(page);
          if (input.isConnected) detail(row);
          R.toast('Scanned copy attached');
          if (previous) await scans('delete', previous.id);
        } catch {
          R.toast('Could not update local file storage.');
        } finally {
          input.disabled = false;
        }
      }
      async function preview(row){if(!row.scan)return;const scan=row.scan;const dialog=R.modal('Scanned Copy Preview',`<p class="comm-reference">${esc(row.control)} · ${esc(row.subject)}</p><p class="comm-preview-name">${esc(scan.name)}</p><div class="comm-preview-content" role="status">Loading local scan…</div><div class="reg-actions"><button class="btn" type="button" data-preview-download>Download original</button></div>`,680);const body=dialog.querySelector('.comm-preview-content');dialog.querySelector('[data-preview-download]').onclick=()=>download(row);try{const file=await scans('get',scan.id);if(!file)throw Error();if(!body.isConnected||!dialog.open)return;body.textContent='';const type=file.type||'';if(/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(type)){const url=URL.createObjectURL(file),img=document.createElement('img');img.alt=scan.name;img.src=url;img.onload=()=>URL.revokeObjectURL(url);img.onerror=()=>{URL.revokeObjectURL(url);body.textContent='Image preview unavailable. Download the original.'};body.append(img)}else if(type==='application/pdf'){body.textContent='PDF document attached. Download the original to view its contents.'}else body.textContent='Preview unavailable for this file type. Download the original.';const meta=document.createElement('small');meta.textContent=`${Math.ceil(file.size/1024)} KB · ${type||'Document'}`;body.append(meta)}catch{if(body.isConnected)body.textContent='The scanned copy is unavailable in this browser.'}}
      async function download(row) {
        if (!row.scan) return;
        try {
          const file = await scans('get', row.scan.id);
          if (!file) throw Error();
          const a = document.createElement('a');
          a.href = URL.createObjectURL(file);
          a.download = file.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        } catch {
          R.toast('The scanned copy is unavailable in this browser.');
        }
      }
    };
  }
})();
