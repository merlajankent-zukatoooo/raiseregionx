(() => {
  const R = window.R;
  const { esc, icon, format } = R;
  const tabs = { requests: 'Data Request', submissions: 'Submission Bin', bank: 'Data Bank' };
  (function installReportWorkspace(R, storage, root) {
  const {esc,icon,format}=R;
  const groups=[
    ['CMU',[['iptbm','Regional IPTBM'],['abh','Regional ABH'],['atbi','Regional ATBI'],['km','Regional KM']]],
    ['CMI',[['msu-naawan-iptbm','MSU NAAWAN-IPTBM'],['msu-naawan-atbi','MSU NAAWAN-ATBI'],['msu-iit-iptbm','MSU-IIT-IPTBM'],['ustp-claveria-iptbm','USTP-CLAVERIA IPTBM']]],
  ];
  const projects=groups.flatMap(([,entries])=>entries.map(([id,name])=>({id,name})));
  const cmi=new Set(groups[1][1].map(([id])=>id));
  const ids=new Set(projects.map(p=>p.id));
  R.dataProjects=projects;
  R.isCMIProject=id=>cmi.has(id);
  R.projectName=id=>projects.find(p=>p.id===id)?.name||R.users.find(u=>u.id===id)?.name||id||'Unknown project';
  R.projectOptions=(selected='',disabled=()=>false)=>groups.map(([label,entries])=>`<optgroup label="${label}">${entries.map(([id,name])=>`<option value="${id}"${selected===id?' selected':''}${disabled(id)?' disabled':''}>${esc(name)}</option>`).join('')}</optgroup>`).join('');
  R.canAssignDataProject=id=>ids.has(id)&&R.canEdit(id)&&(!R.drive?.connected||R.drive.groupedProjects||!cmi.has(id));
  const periods=[['Y1','y1',[['Semi-Annual','semi'],['Annual','annual']]],['Year 2','y2',[['Semi-Annual','semi'],['Annual','annual']]],['Terminal','terminal',[['Terminal','final']]]];
  const slots=periods.flatMap(([stage,stageId,parts])=>parts.flatMap(([period,periodId])=>['Financial Report','Technical Report'].map((title,i)=>({id:`${stageId}-${periodId}-${i?'technical':'financial'}`,stage,stageId,period,title}))));
  const slotById=id=>slots.find(s=>s.id===id);
  const KEY='raise-x-report-checklist-v1';
  const reportLink=value=>{try{const u=new URL(value);return value.length<=1000&&u.protocol==='https:'&&['drive.google.com','docs.google.com'].includes(u.hostname)&&!u.username&&!u.password&&(!u.port||u.port==='443')}catch{return false}};
  let project='iptbm', stage='all';
  let storeError='';
  function read(){
    try{
      const value=JSON.parse(storage().getItem(KEY)||'[]');
      const seen=new Set();
      if(!Array.isArray(value)||value.length>80||value.some(r=>{
        if(!r||!ids.has(r.project)||!slotById(r.slot)||typeof r.link!=='string'||!reportLink(r.link)||typeof r.notes!=='string'||r.notes.length>2000||typeof r.user!=='string'||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||typeof r.approved!=='boolean'||typeof r.revision!=='string'||seen.has(r.project+'|'+r.slot))return true;
        seen.add(r.project+'|'+r.slot);return false;
      }))throw Error('Invalid saved report records.');
      storeError='';return value;
    }catch(e){storeError='Report storage is unavailable or invalid. Existing data was not overwritten.';return []}
  }
  function write(records){
    try{storage().setItem(KEY,JSON.stringify(records));return true}
    catch{R.toast('Report was not saved. Browser storage is unavailable or full.');return false}
  }
  function progress(records,p){return slots.filter(s=>records.some(r=>r.project===p&&r.slot===s.id)).length}
  function saveRecord(p,slot,link,notes,revision=null){
    if(!ids.has(p)||!slotById(slot)||!R.canEdit(p)||!R.user)return 'You are not authorized to submit for this project.';
    if(typeof link!=='string'||!reportLink(link))return 'Enter a valid HTTPS Google Drive or Docs URL.';
    if(typeof notes!=='string'||notes.length>2000)return 'Transmittal notes must not exceed 2,000 characters.';
    const rows=read();if(storeError)return storeError;
    const index=rows.findIndex(r=>r.project===p&&r.slot===slot),old=rows[index];
    if(old&&(old.approved||old.revision!==revision)||!old&&revision!==null)return 'This report has changed or was already submitted. Reopen the checklist.';
    const item={project:p,slot,link,notes,user:old?.user||R.user.id,date:R.manilaDay(),approved:false,revision:String(Date.now())+'-'+Math.random().toString(36).slice(2)};
    if(old)rows[index]=item;else rows.push(item);
    return write(rows)?null:'Report was not saved.';
  }
  function approveReport(p,slot,revision){
    if(!R.isAdmin())return 'Only the administrator may approve reports.';
    const rows=read();if(storeError)return storeError;
    const item=rows.find(r=>r.project===p&&r.slot===slot);
    if(!item||item.revision!==revision||item.approved)return 'This report has changed. Refresh the checklist.';
    item.approved=true;
    return write(rows)?null:'Approval was not saved.';
  }
  function slotLabel(s){return `${s.stage}${s.stageId==='terminal'?'':' · '+s.period} · ${s.title}`}
  function setProject(p){if(ids.has(p))project=p}
  function modal(p=project,slotId='',revision=null){
    if(!R.user)return R.toast('Sign in to submit a report.');
    if(!R.canEdit(p))p=R.isAdmin()?project:R.user.id;
    const records=read();if(storeError)return R.toast(storeError);
    const current=records.find(r=>r.project===p&&r.slot===slotId);
    const editing=revision!==null;
    if(editing&&(!current||current.approved||current.revision!==revision||!R.canEdit(p)))return R.toast('This report is no longer editable.');
    const d=R.modal(editing?'Edit Report':'Submit Report',`<form class="submission-form report-form">
      <label>Consortium project<select name="project" required ${editing?'disabled':''}>${R.projectOptions(p,id=>!R.canEdit(id))}</select></label>
      <label>Reporting requirement<select name="slot" required ${editing?'disabled':''}></select></label>
      <label>Google Drive URL<input type="url" name="link" maxlength="1000" required placeholder="https://drive.google.com/…" value="${esc(editing?current.link:'')}"></label>
      <label>Transmittal notes (optional)<textarea name="notes" rows="4" maxlength="2000" placeholder="Transmittal reference, date or remarks">${esc(editing?current.notes:'')}</textarea></label>
      <p>Share the report in Google Drive with authorized reviewers. This checklist saves links and notes in this browser only.</p><p class="report-error" role="alert"></p>
      <div class="report-actions"><button type="button" class="btn" data-cancel-report>Cancel</button><button class="btn primary" type="submit">${editing?'Save Report':'Submit Report'}</button></div></form>`,570);
    const form=d.querySelector('form'),controls=form.elements;
    const refreshSlots=()=>{const rows=read();const chosen=controls.slot.value||slotId;controls.slot.innerHTML=slots.filter(s=>editing?s.id===slotId:!rows.some(r=>r.project===controls.project.value&&r.slot===s.id)).map(s=>`<option value="${s.id}"${s.id===chosen?' selected':''}>${esc(slotLabel(s))}</option>`).join('');if(!controls.slot.options.length)controls.slot.innerHTML='<option value="">All ten reports already submitted</option>';form.querySelector('[type=submit]').disabled=!controls.slot.value||!!storeError};
    refreshSlots();controls.project.onchange=refreshSlots;controls.slot.onchange=()=>{form.querySelector('[type=submit]').disabled=!controls.slot.value};
    form.querySelector('[data-cancel-report]').onclick=R.close;
    form.onsubmit=e=>{e.preventDefault();const error=saveRecord(controls.project.value,controls.slot.value,controls.link.value.trim(),controls.notes.value.trim(),revision);if(error){form.querySelector('[role=alert]').textContent=error;return}project=controls.project.value;stage='all';R.close();R.render();R.toast(editing?'Report updated':'Report submitted');R.go('submissions')};
  }
  function renderChecklist(){
    const records=read(),error=storeError;
    const count=progress(records,project);
    const reportCard=s=>{
      const item=records.find(r=>r.project===project&&r.slot===s.id),editable=R.canEdit(project);
      const status=item?(item.approved?'Approved':'Submitted'):'Not submitted';
      return `<article class="report-slot"><div class="report-slot-title"><span class="report-status-icon ${item?'complete':''}" aria-hidden="true">${icon(item?'circle-check':'file-clock',19)}</span><div><h4>${esc(s.title)}</h4><span class="report-status ${item?'complete':''}">${status}</span>${item?`<small class="report-meta">${esc(R.users.find(u=>u.id===item.user)?.name||item.user)} · ${esc(item.date)}</small>${item.notes?`<p class="report-notes">${esc(item.notes)}</p>`:''}`:''}</div></div><div class="report-actions">${item?`<a class="btn" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">View report ${icon('external-link',15)}</a>${editable&&!item.approved?`<button class="btn" data-report-edit="${s.id}">Edit</button>`:''}${R.isAdmin()&&!item.approved?`<button class="btn primary" data-report-approve="${s.id}">Approve</button>`:''}`:editable&&!error?`<button class="btn primary" data-report-submit="${s.id}">Submit Report</button>`:''}</div></article>`;
    };
    return `<section class="panel report-checklist" aria-label="Project reporting checklist"><div class="report-header"><div><h2>Project reporting checklist</h2><p>Track ten required reports for each consortium project.</p></div><label>Consortium project<select id="report-project">${R.projectOptions(project)}</select></label></div><div class="report-progress"><div><strong>${count} / 10 Deliverables Submitted</strong><span>${count*10}%</span></div><progress value="${count}" max="10" aria-label="Deliverables submitted">${count} of 10</progress><p>Includes reports submitted for review and approved reports. Saved in this browser only.</p></div><div class="report-stages" role="group" aria-label="Filter reporting periods">${[['all','All Periods'],['y1','Y1'],['y2','Year 2'],['terminal','Terminal']].map(([id,label])=>`<button type="button" class="btn" data-report-stage="${id}" aria-pressed="${stage===id}">${label}</button>`).join('')}</div>${error?`<p class="report-error" role="alert">${esc(error)}</p>`:''}${!R.user?'<p class="report-hint">Sign in to submit or approve reports.</p>':!R.canEdit(project)?'<p class="report-hint">View only. The assigned regional account or administrator submits reports. CMI submissions are managed by the administrator.</p>':''}<div class="report-timeline">${periods.filter(([,id])=>stage==='all'||id===stage).map(([label,id,parts])=>`<section class="report-period"><div class="report-period-heading"><h3>${label}</h3><span>${slots.filter(s=>s.stageId===id&&records.some(r=>r.project===project&&r.slot===s.id)).length} / ${slots.filter(s=>s.stageId===id).length} submitted</span></div>${parts.map(([part,partId])=>`<div class="report-subperiod">${id==='terminal'?'':`<h4 class="report-subheading">${part}</h4>`}${slots.filter(s=>s.id.startsWith(id+'-'+partId+'-')).map(reportCard).join('')}</div>`).join('')}</section>`).join('')}</div></section>`;
  }
  function mountChecklist(){
    const panel=R.main.querySelector('.report-checklist');if(!panel)return;
    function redraw(){panel.outerHTML=renderChecklist();mountChecklist()}
    panel.querySelector('#report-project').onchange=e=>{setProject(e.target.value);redraw();R.main.querySelector('#report-project')?.focus()};
    panel.querySelectorAll('[data-report-stage]').forEach(b=>b.onclick=()=>{stage=b.dataset.reportStage;redraw();R.main.querySelector(`[data-report-stage="${stage}"]`)?.focus()});
    panel.querySelectorAll('[data-report-submit]').forEach(b=>b.onclick=()=>modal(project,b.dataset.reportSubmit));
    panel.querySelectorAll('[data-report-edit]').forEach(b=>b.onclick=()=>{const r=read().find(x=>x.project===project&&x.slot===b.dataset.reportEdit);if(r)modal(project,r.slot,r.revision)});
    panel.querySelectorAll('[data-report-approve]').forEach(b=>b.onclick=()=>{const r=read().find(x=>x.project===project&&x.slot===b.dataset.reportApprove);if(!r)return;const error=approveReport(project,r.slot,r.revision);if(error)R.toast(error);else{redraw();R.toast('Report approved and added to Data Bank')}});
  }
  root?.addEventListener?.('storage',e=>{if(e.key===KEY&&['#submissions','#bank'].includes(root.location.hash)&&!root.document.querySelector('#modal').open)R.render()});
  R.reportChecklist={slots,read,progress,saveRecord,approveReport,reportLink,slotLabel,slotById,render:renderChecklist,mount:mountChecklist,open:modal};
})(R, () => window.localStorage, window);
  const name = (id) => R.projectName(id);
  const calendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  R.manilaDay = () => {
    const parts = Object.fromEntries(calendar.formatToParts(new Date()).map((p) => [p.type, p.value]));
    return [parts.year, parts.month, parts.day].join('-');
  };
  R.canViewRequest = (row) =>
    !!row && (!row.due || row.due >= R.manilaDay() || row.owner === R.user?.id || (R.isAdmin() && R.isCMIProject(row.owner)));
  // Expire open views and dialogs even when the page stays open overnight.
  let lastDay = R.manilaDay();
  function checkDate() {
    if (lastDay === R.manilaDay()) return;
    lastDay = R.manilaDay();
    if (Object.hasOwn(tabs, location.hash.slice(1))) R.close();
    if (!document.querySelector('#modal').open) R.render();
    else R.refreshTools();
  }
  setInterval(checkDate, 1000);
  document.addEventListener('visibilitychange', checkDate);
  R.dataHeader = (tab) => `
   <div class="page-head"><div><h1>Data</h1><p>Manage requests, review submissions and find approved resources.</p></div>
   ${R.user ? `<button id="reg-add" class="btn primary">${icon('plus', 18)} ${tab === 'requests' ? 'Add request' : tab === 'submissions' ? 'Submit Deliverable' : 'New submission'}</button>` : ''}</div>
   <div class="data-tabs" role="group" aria-label="Data sections">${Object.entries(tabs)
     .map(([key, label]) => `<a href="#${key}" ${tab === key ? 'aria-current="page"' : ''}>${label}</a>`)
     .join('')}</div>`;

  const eligible = (row) => R.user && R.canViewRequest(row) && !row.pending && row.status === 'Open';
  function save(message) {
    R.close();
    const saved = R.save();
    R.render();
    if (R.drive.connected) R.drive.changed(message);
    else if (saved) R.toast(message);
  }
  function googleLink(link) {
    try {
      const url = new URL(link);
      return (
        url.protocol === 'https:' &&
        /(^|\.)google\.com$/.test(url.hostname) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }
  R.submitTo = (preset) => {
    if (!R.user) return;
    const available = R.state.requests.filter(eligible);
    if (!available.length) return R.toast('There are no open requests.');
    if (preset && !available.includes(preset)) return;
    const dialog = R.modal(
      'Submit Deliverable',
      `<form class="submission-form">
     <label>Data request<select name="request" required>${available.map((r) => `<option value="${r.id}" ${r === preset ? 'selected' : ''}>${esc(r.title)}</option>`).join('')}</select></label>
     <label>Submitting project<select name="project" required>${R.projectOptions(R.isAdmin() ? (preset?.owner || available[0].owner) : R.user.id, id => !R.canEdit(id) || (R.drive.connected && !R.drive.groupedProjects && id !== (R.isAdmin() ? (preset?.owner || available[0].owner) : R.user.id)))}</select></label>
     <label>Submission title<input name="title" maxlength="160" required pattern=".*\\S.*"></label>
     <label>Google link<input name="link" type="url" maxlength="300" placeholder="https://drive.google.com/…" required></label>
     <p>Share the file with the requesting project in Google Drive before submitting.</p>
     <button class="btn primary">Submit for review</button></form>`,
    );
    const form = dialog.querySelector('form');
    const { request, title, link, project } = form.elements;
    link.oninput = () => link.setCustomValidity('');
    form.onsubmit = (e) => {
      e.preventDefault();
      const row = available.find((r) => r.id === Number(request.value));
      if (!eligible(row) || !R.state.requests.includes(row)) return R.close();
      if (!googleLink(link.value)) {
        link.setCustomValidity('Enter a secure Google Drive or Docs link.');
        link.reportValidity();
        return;
      }
      if (!R.dataProjects.some(p => p.id === project.value) || !R.canEdit(project.value)) return R.toast('Choose an authorized submitting project.');
      row.submissions ??= [];
      row.submissions.push({
        title: title.value.trim(),
        link: link.value.trim(),
        user: R.user.id,
        date: R.manilaDay(),
        approved: false,
        ...(!R.drive.connected || R.drive.groupedProjects ? { project: project.value } : {}),
      });
      save('Submitted for review');
      R.go('submissions');
    };
  };
  function renderLibrary(tab) {
    const bank = tab === 'bank';
    R.main.innerHTML =
      R.dataHeader(tab) +
      `<div id="drive-register"></div>${bank ? '' : R.reportChecklist.render()}<section class="panel register library">
     <div class="library-head"><h2>${tabs[tab]}</h2><div class="report-library-filters"><select id="library-project" aria-label="Filter submissions by project"><option value="">All projects</option>${R.projectOptions()}</select><input type="search" aria-label="Search ${tabs[tab]}" placeholder="Search titles or projects…">${!bank && R.user ? '<button id="request-submit" class="btn">Submit to data request</button>' : ''}</div></div>${bank ? '<p class="report-library-note">Approved request submissions and approved project reports. Project checklist reports are local to this browser.</p>' : '<p class="report-library-note">Request-linked submissions awaiting review.</p>'}
     <div class="library-list"></div><div class="library-footer"></div></section>`;
    const search = R.main.querySelector('.library-head input');
    const list = R.main.querySelector('.library-list');
    const footer = R.main.querySelector('.library-footer');
    const projectFilter = R.main.querySelector('#library-project');
    const filterText = (values) => values.join(' ').toLowerCase().includes(search.value.trim().toLowerCase());
    let page = 0;
    function draw() {
      const matches = [];
      for (const row of R.state.requests.filter(R.canViewRequest)) {
        for (const item of row.submissions || []) {
          if (item.approved !== bank || !googleLink(item.link)) continue;
          const project = item.project || (item.user === 'admin' ? row.owner : item.user);
          if ((!projectFilter.value || projectFilter.value === project) && filterText([item.title, row.title, name(row.owner), name(item.user), name(project)])) matches.push({ row, item, project });
        }
      }
      if (bank) for (const report of R.reportChecklist.read().filter(r => r.approved)) {
        const slot = R.reportChecklist.slotById(report.slot);
        const title = R.reportChecklist.slotLabel(slot);
        if ((!projectFilter.value || projectFilter.value === report.project) && filterText([title, name(report.project), report.notes, name(report.user)])) matches.push({ report, item: {...report, title}, project: report.project });
      }
      matches.reverse().sort((a, b) => b.item.date.localeCompare(a.item.date));
      const pages = Math.ceil(matches.length / 6);
      page = Math.max(0, Math.min(page, pages - 1));
      const slice = matches.slice(page * 6, page * 6 + 6);
      list.innerHTML =
        slice
          .map(
            ({ row, item, report, project }, index) => report ? `<article class="resource"><div><h3>${esc(item.title)}</h3><p>${esc(name(project))} · Approved project report</p><small>Submitted by ${esc(name(item.user))} · ${esc(item.date)}</small>${item.notes ? `<p class="report-notes">${esc(item.notes)}</p>` : ''}</div><div><a href="${esc(item.link)}" class="btn" target="_blank" rel="noopener noreferrer">View file ${icon('external-link',15)}</a></div></article>` : `<article class="resource">
       <div><h3>${esc(item.title)}</h3><p>${esc(row.title)} · ${esc(name(row.owner))}</p><small>${esc(name(project))} · Submitted by ${esc(name(item.user))} · ${format(item.date)}</small></div>
       <div><a href="${esc(item.link)}" class="btn" target="_blank" rel="noopener noreferrer">View file ${icon('external-link', 15)}</a>
       ${!bank && R.canEdit(row.owner) ? `<button class="btn primary" data-approve="${index}">Approve</button>` : ''}</div></article>`,
          )
          .join('') ||
        `<p class="library-empty">${search.value ? 'No matching submissions.' : bank ? 'Approved submissions will appear here.' : 'No submissions awaiting review.'}</p>`;
      list.querySelectorAll('[data-approve]').forEach(
        (btn) =>
          (btn.onclick = () => {
            const { row, item } = slice[btn.dataset.approve];
            if (!R.canViewRequest(row) || !R.canEdit(row.owner) || item.approved) return;
            item.approved = true;
            save('Approved and moved to Data Bank');
            R.go('bank');
          }),
      );
      footer.hidden = pages < 2;
      footer.innerHTML = `<button class="btn" ${page === 0 ? 'disabled' : ''}>Previous</button> Page ${page + 1} of ${pages} <button class="btn" ${page + 1 >= pages ? 'disabled' : ''}>Next</button>`;
      footer.firstElementChild.onclick = () => {
        page--;
        draw();
      };
      footer.lastElementChild.onclick = () => {
        page++;
        draw();
      };
    }
    search.oninput = () => {
      page = 0;
      draw();
    };
    projectFilter.onchange = () => { page = 0; draw(); };
    if (R.user) R.main.querySelector('#reg-add').onclick = () => bank ? R.submitTo() : R.reportChecklist.open();
    const requestSubmit = R.main.querySelector('#request-submit');
    if (requestSubmit) requestSubmit.onclick = () => R.submitTo();
    if (!bank) R.reportChecklist.mount();
    R.refreshRequests = draw;
    draw();
    R.drive.mount();
  }
  for (const tab of ['submissions', 'bank']) R.views[tab] = () => renderLibrary(tab);
})();
