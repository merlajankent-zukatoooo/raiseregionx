(() => {
  const R = window.R;
  const { esc, icon, format } = R;
  const tabs = { requests: 'Data Request', submissions: 'Submission Bin', bank: 'Data Bank', trainings: 'Trainings & Seminars' };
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
      return `<article class="report-slot"><div class="report-slot-title"><span class="report-status-icon ${item?'complete':''}" aria-hidden="true">${icon(item?'circle-check':'file-clock',19)}</span><div><h4>${esc(s.title)}</h4><span class="report-status ${item?'complete':''}">${status}</span>${item?`<small class="report-meta">${esc(R.users.find(u=>u.id===item.user)?.name||item.user)} · ${esc(item.date)}</small>${item.notes?`<p class="report-notes">${esc(item.notes)}</p>`:''}`:''}</div></div><div class="report-actions">${item?`<a class="btn" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">View report ${icon('external-link',15)}</a>${R.copyLinkButton(item.link)}${editable&&!item.approved?`<button class="btn" data-report-edit="${s.id}">Edit</button>`:''}${R.isAdmin()&&!item.approved?`<button class="btn primary" data-report-approve="${s.id}">Approve</button>`:''}`:editable&&!error?`<button class="btn primary" data-report-submit="${s.id}">Submit Report</button>`:''}</div></article>`;
    };
    return `<section class="panel report-checklist" aria-label="Project reporting checklist"><div class="report-header"><div><h2>Project reporting checklist</h2><p>Track ten required reports for each consortium project.</p></div><label>Consortium project<select id="report-project">${R.projectOptions(project)}</select></label></div><div class="report-progress"><div><strong>${count} / 10 Deliverables Submitted</strong><span>${count*10}%</span></div><progress value="${count}" max="10" aria-label="Deliverables submitted">${count} of 10</progress><p>Includes reports submitted for review and approved reports. Saved in this browser only.</p></div><div class="report-stage-summary" role="status">Showing ${stage==='all'?10:stage==='terminal'?2:4} of 10 reporting requirements ${stage!=='all'?'<button class="filter-clear" type="button" data-report-stage="all">Clear period filter</button>':''}</div><div class="report-stages" role="group" aria-label="Filter reporting periods">${[['all','All Periods'],['y1','Y1'],['y2','Year 2'],['terminal','Terminal']].map(([id,label])=>`<button type="button" class="btn" data-report-stage="${id}" aria-pressed="${stage===id}">${label}</button>`).join('')}</div>${error?`<p class="report-error" role="alert">${esc(error)}</p>`:''}${!R.user?'<p class="report-hint">Sign in to submit or approve reports.</p>':!R.canEdit(project)?'<p class="report-hint">View only. The assigned regional account or administrator submits reports. CMI submissions are managed by the administrator.</p>':''}<div class="report-timeline">${periods.filter(([,id])=>stage==='all'||id===stage).map(([label,id,parts])=>`<section class="report-period"><div class="report-period-heading"><h3>${label}</h3><span>${slots.filter(s=>s.stageId===id&&records.some(r=>r.project===project&&r.slot===s.id)).length} / ${slots.filter(s=>s.stageId===id).length} submitted</span></div>${parts.map(([part,partId])=>`<div class="report-subperiod">${id==='terminal'?'':`<h4 class="report-subheading">${part}</h4>`}${slots.filter(s=>s.id.startsWith(id+'-'+partId+'-')).map(reportCard).join('')}</div>`).join('')}</section>`).join('')}</div></section>`;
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
  (function installBank(R,storage,root){
  const {esc,icon}=R;
  const cats=[['technology-available','Technology Available (per CMI)'],['technology-portfolio','Technology Portfolio'],['technology-pitch','Technology Pitch Deck'],['atbi-profile','ATBI Profile'],['iec','IEC Materials'],['dost-forms','DOST Forms'],['cmu-forms','CMU Forms'],['media','Media'],['approved','Approved Submissions']];
  const labels=new Map(cats),key='raise-x-data-bank-resources-v1';
  const projectIds=new Set(R.dataProjects.map(p=>p.id));
  const validURL=value=>{try{const u=new URL(value);return typeof value==='string'&&value.length<=1000&&u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname}catch{return false}};
  const allowedProject=(category,project)=>category==='technology-available'?R.isCMIProject(project):project===''||projectIds.has(project);
  const canManage=project=>project===''?R.isAdmin():R.canEdit(project);
  let error='';
  function valid(r){
    return r&&typeof r.id==='string'&&r.id.length>0&&r.id.length<=100&&labels.has(r.category)&&r.category!=='approved'&&allowedProject(r.category,r.project)&&typeof r.title==='string'&&r.title.trim()&&r.title.length<=160&&typeof r.notes==='string'&&r.notes.length<=2000&&validURL(r.link)&&typeof r.user==='string'&&typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&Number.isFinite(Date.parse(r.date))&&typeof r.revision==='string';
  }
  function read(){
    try{const rows=JSON.parse(storage().getItem(key)||'[]');if(!Array.isArray(rows)||rows.length>2000||rows.some(r=>!valid(r))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid resources');error='';return rows}
    catch{error='Data Bank resource storage is unavailable or invalid. Existing data was not overwritten.';return []}
  }
  function store(input,expected=null){
    const rows=read();if(error)return error;
    if(!R.user)return 'Sign in to add resources.';
    if(!input||!allowedProject(input.category,input.project)||!canManage(input.project))return 'Select an authorized project for this category.';
    const old=expected===null?null:rows.find(r=>r.id===input.id);
    if(expected!==null&&(!old||old.revision!==expected||!canManage(old.project)))return 'This resource has changed. Reopen it before editing.';
    if(!old&&rows.length>=2000)return 'The local resource limit has been reached.';
    const revision=String(Date.now())+'-'+Math.random().toString(36).slice(2);
    const next={id:old?.id||revision,category:input.category,project:input.project,title:String(input.title??'').trim(),link:String(input.link??'').trim(),notes:String(input.notes??'').trim(),user:R.user.id,date:R.manilaDay(),revision};
    if(!valid(next))return 'Enter a title, valid HTTPS link, category and project.';
    if(rows.some(r=>r.id!==next.id&&r.category===next.category&&r.project===next.project&&r.link===next.link))return 'This link is already listed for the selected project and category.';
    try{storage().setItem(key,JSON.stringify(old?rows.map(r=>r.id===old.id?next:r):[next,...rows]));return null}
    catch{return 'Resource not saved. Browser storage is unavailable or full.'}
  }
  function open(id='',preferred='all',selected=''){
    if(!R.user)return R.toast('Sign in to add a resource.');
    const rows=read();if(error)return R.toast(error);
    const old=id?rows.find(r=>r.id===id):null;if(id&&(!old||!canManage(old.project)))return R.toast('This resource is not editable.');
    const category=old?.category||(labels.has(preferred)&&preferred!=='approved'?preferred:'technology-portfolio');
    const d=R.modal(old?'Edit Resource':'Add Resource',`<form class="submission-form bank-resource-form">
    <label>Category<select name="category" required>${cats.filter(([v])=>v!=='approved').map(([v,label])=>`<option value="${v}"${v===category?' selected':''}>${esc(label)}</option>`).join('')}</select></label>
    <label>Consortium project<select name="project" required></select></label>
    <label>Resource title<input name="title" required maxlength="160" value="${esc(old?.title||'')}"></label>
    <label>Resource URL<input name="link" type="url" required maxlength="1000" placeholder="https://drive.google.com/…" value="${esc(old?.link||'')}"></label>
    <label>Description / notes (optional)<textarea name="notes" rows="3" maxlength="2000">${esc(old?.notes||'')}</textarea></label>
    <p>Resources are saved in this browser. Use an authorized sharing link and avoid confidential information.</p><p role="alert" class="report-error"></p><div class="report-actions"><button type="button" class="btn" data-cancel-bank>Cancel</button><button class="btn primary" type="submit">${old?'Save Resource':'Add Resource'}</button></div></form>`,570);
    const form=d.querySelector('form'),c=form.elements,alert=form.querySelector('[role=alert]');
    function projects(preferred){
      const cat=c.category.value;
      const acceptable=p=>allowedProject(cat,p)&&canManage(p);
      const options=R.dataProjects.filter(p=>acceptable(p.id));
      const common=acceptable('');
      const chosen=acceptable(preferred)?preferred:options[0]?.id??'';
      c.project.innerHTML=(common?`<option value="__all__"${chosen===''?' selected':''}>Consortium-wide</option>`:'')+R.projectOptions(chosen,p=>!acceptable(p));
      if(!options.length&&!common)c.project.selectedIndex=-1;
      form.querySelector('[type=submit]').disabled=!options.length&&!common;
      alert.textContent=!options.length&&!common?'This category is managed by the administrator.':'';
    }
    projects(old?.project??(selected||(!R.isAdmin()?R.user.id:'')));
    c.category.onchange=()=>projects(c.project.value==='__all__'?'':c.project.value);
    form.querySelector('[data-cancel-bank]').onclick=R.close;
    form.onsubmit=e=>{e.preventDefault();const result=store({id,category:c.category.value,project:c.project.value==='__all__'?'':c.project.value,title:c.title.value,link:c.link.value,notes:c.notes.value},old?.revision??null);if(result){alert.textContent=result;return}R.close();R.bankRefresh?.();R.toast(old?'Resource updated':'Resource added')};
  }
  function matches(row,project,category,query){
    return (!project||row.project===project)&&(!category||category==='all'||row.category===category)&&[row.title,R.projectName(row.project),row.project===''?'Consortium-wide':'',labels.get(row.category),row.notes].join(' ').toLowerCase().includes(query.trim().toLowerCase());
  }
  root?.addEventListener?.('storage',e=>{if(e.key===key&&root.location.hash==='#bank'&&!root.document.querySelector('#modal').open)R.bankRefresh?.()});
  R.bank={categories:cats,labels,read,store,open,matches,canManage,validURL,get error(){return error}};
})(R, () => window.localStorage, window);
  (function installCopy(R,doc,win){
  R.copyLinkButton=(link)=>`<button type="button" class="btn link-copy" data-copy-link="${R.esc(link)}" aria-label="Copy link" title="Copy link"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg><span>Copy link</span></button>`;
  doc.addEventListener('click',async e=>{
    const b=e.target.closest?.('[data-copy-link]');if(!b)return;
    const value=b.dataset.copyLink;let ok=false;
    try{await win.navigator.clipboard.writeText(value);ok=true}catch{
      const input=doc.createElement('textarea');input.value=value;input.readOnly=true;input.style.cssText='position:fixed;left:-9999px;top:0';
      (b.closest('dialog[open]')||doc.body).append(input);input.select();
      try{ok=doc.execCommand('copy')}catch{}input.remove();b.focus({preventScroll:true});
    }
    if(ok)R.toast('Link copied');else R.toast('Copy unavailable in this browser. Open the link and copy its address.');
  });
})(R, document, window);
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
   <div class="page-head"><div><h1>Data</h1><p>Manage requests, review submissions, track trainings and find approved resources.</p></div>
   ${R.user ? `<button id="reg-add" class="btn primary">${icon('plus', 18)} ${tab === 'requests' ? 'Add request' : tab === 'submissions' ? 'Submit Deliverable' : tab === 'trainings' ? 'Add Training' : 'Add Resource'}</button>` : ''}</div>
   <div class="data-tabs" role="group" aria-label="Data sections">${Object.entries(tabs)
     .map(([key, label]) => `<a href="#${key}" ${tab === key ? 'aria-current="page"' : ''}>${esc(label)}${key==='trainings'?` <span class="training-tab-count">${R.trainings?.read().length??0}</span>`:''}</a>`)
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
     <div class="library-head"><div><h2>${tabs[tab]}</h2><p class="library-subtitle">${bank?'Consortium knowledge and approved resources':'Request-linked submissions awaiting review'}</p></div><div class="report-library-filters"><select id="library-project" aria-label="Filter submissions by project"><option value="">All projects</option>${R.projectOptions()}</select><div class="bank-search"><input type="search" aria-label="Search titles or projects" placeholder="Search titles or projects"><kbd aria-hidden="true">/</kbd></div>${!bank && R.user ? '<button id="request-submit" class="btn">Submit to data request</button>' : ''}</div></div>
     ${bank?'<div class="bank-categories" role="group" aria-label="Resource categories"></div><p class="report-library-note">Resources and project checklist reports are local to this browser. Approved request submissions follow the existing request register.</p>':''}
     <div class="filter-summary"><span class="library-count" role="status" aria-live="polite"></span><button type="button" class="filter-clear" id="library-clear" hidden>Clear filters</button></div>
     <div class="library-list"></div><div class="library-footer"></div></section>`;
    const search = R.main.querySelector('.library-head input');
    const list = R.main.querySelector('.library-list');
    const footer = R.main.querySelector('.library-footer');
    const projectFilter = R.main.querySelector('#library-project');
    const filterText = (values) => values.join(' ').toLowerCase().includes(search.value.trim().toLowerCase());
    let page = 0, category = 'all';
    const pills = R.main.querySelector('.bank-categories');
    const clear = R.main.querySelector('#library-clear');
    const count = R.main.querySelector('.library-count');
    function draw() {
      const all = [];
      for (const row of R.state.requests.filter(R.canViewRequest)) {
        for (const item of row.submissions || []) {
          if (item.approved !== bank || !googleLink(item.link)) continue;
          const project = item.project || (item.user === 'admin' ? row.owner : item.user);
          all.push({ row, item, project, category:'approved', searchValues:[item.title,row.title,name(row.owner),name(item.user),name(project)] });
        }
      }
      if (bank) for (const report of R.reportChecklist.read().filter(r => r.approved)) {
        const slot = R.reportChecklist.slotById(report.slot);
        const title = R.reportChecklist.slotLabel(slot);
        all.push({report,item:{...report,title},project:report.project,category:'approved',searchValues:[title,name(report.project),report.notes,name(report.user)]});
      }
      if (bank) for (const resource of R.bank.read()) all.push({resource,item:resource,project:resource.project,category:resource.category,searchValues:[resource.title,resource.notes,resource.project?name(resource.project):'Consortium-wide',R.bank.labels.get(resource.category)]});
      const scoped=all.filter(x=>(!projectFilter.value||projectFilter.value===x.project)&&filterText(x.searchValues));
      const matches=scoped.filter(x=>!bank||category==='all'||x.category===category);
      if(pills){
        pills.innerHTML=[['all','All categories'],...R.bank.categories].map(([id,label])=>`<button type="button" class="category-pill" data-bank-category="${id}" aria-pressed="${category===id}">${esc(label)} <span>${id==='all'?scoped.length:scoped.filter(x=>x.category===id).length}</span></button>`).join('');
        pills.querySelectorAll('[data-bank-category]').forEach(b=>b.onclick=()=>{category=b.dataset.bankCategory;page=0;draw();pills.querySelector('[aria-pressed=true]')?.focus()});
      }
      count.textContent=`${matches.length} of ${all.length} ${bank?'resources':'submissions'} · ${projectFilter.value?name(projectFilter.value):'All projects'}${bank&&category!=='all'?' · '+R.bank.labels.get(category):''}`;
      clear.hidden=!projectFilter.value&&!search.value.trim()&&category==='all';
      matches.reverse().sort((a, b) => b.item.date.localeCompare(a.item.date));
      const pages = Math.ceil(matches.length / 6);
      page = Math.max(0, Math.min(page, pages - 1));
      const slice = matches.slice(page * 6, page * 6 + 6);
      R.main.querySelector('.bank-store-error')?.remove();
      list.innerHTML =
        slice
          .map(
            ({ row, item, report, project, resource }, index) => resource ? `<article class="resource"><div><span class="resource-category">${esc(R.bank.labels.get(resource.category))}</span><h3>${esc(resource.title)}</h3><p>${esc(project?name(project):'Consortium-wide')}</p><small>Added by ${esc(name(resource.user))} · ${esc(resource.date)}</small>${resource.notes?`<p class="report-notes">${esc(resource.notes)}</p>`:''}</div><div><a href="${esc(resource.link)}" class="btn" target="_blank" rel="noopener noreferrer">View file ${icon('external-link',15)}</a>${R.copyLinkButton(resource.link)}${R.bank.canManage(project)?`<button class="btn" data-bank-edit="${esc(resource.id)}">Edit</button>`:''}</div></article>` : report ? `<article class="resource"><div><h3>${esc(item.title)}</h3><p>${esc(name(project))} · Approved project report</p><small>Submitted by ${esc(name(item.user))} · ${esc(item.date)}</small>${item.notes ? `<p class="report-notes">${esc(item.notes)}</p>` : ''}</div><div><a href="${esc(item.link)}" class="btn" target="_blank" rel="noopener noreferrer">View file ${icon('external-link',15)}</a>${R.copyLinkButton(item.link)}</div></article>` : `<article class="resource">
       <div><h3>${esc(item.title)}</h3><p>${esc(row.title)} · ${esc(name(row.owner))}</p><small>${esc(name(project))} · Submitted by ${esc(name(item.user))} · ${format(item.date)}</small></div>
       <div><a href="${esc(item.link)}" class="btn" target="_blank" rel="noopener noreferrer">View file ${icon('external-link', 15)}</a>${R.copyLinkButton(item.link)}
       ${!bank && R.canEdit(row.owner) ? `<button class="btn primary" data-approve="${index}">Approve</button>` : ''}</div></article>`,
          )
          .join('') ||
        `<p class="library-empty">${search.value || projectFilter.value || category!=='all' ? 'No matching records. Try clearing filters or adding a resource.' : bank ? 'No resources yet. Add a link or approve a submission to build the Data Bank.' : 'No submissions awaiting review.'}</p>`;
      if(bank && R.bank.error)list.insertAdjacentHTML('beforebegin','<p class="report-error bank-store-error" role="alert">'+esc(R.bank.error)+'</p>');
      list.querySelectorAll('[data-bank-edit]').forEach(b=>b.onclick=()=>R.bank.open(b.dataset.bankEdit));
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
    clear.onclick=()=>{search.value='';projectFilter.value='';category='all';page=0;draw();search.focus()};
    if (R.user) R.main.querySelector('#reg-add').onclick = () => bank ? R.bank.open('',category,projectFilter.value) : R.reportChecklist.open();
    const requestSubmit = R.main.querySelector('#request-submit');
    if (requestSubmit) requestSubmit.onclick = () => R.submitTo();
    if (!bank) R.reportChecklist.mount();
    R.refreshRequests = draw;
    R.bankRefresh = bank ? draw : null;
    draw();
    R.drive.mount();
  }
  for (const tab of ['submissions', 'bank']) R.views[tab] = () => renderLibrary(tab);
  (function installTrainingDirectory(R, storage, root){
  const {esc,icon}=R, KEY='raise-x-trainings-v1';
  const projects=[{id:'cmu',name:'CMU'},...R.dataProjects], ids=new Set(projects.map(p=>p.id));
  const titleFor=p=>projects.find(x=>x.id===p)?.name||p;
  const canManage=p=>p==='cmu'?R.isAdmin():R.canEdit(p);
  const types=['Conducted','Attended'];
  const selections={project:'',type:'',q:'',mode:'grouped',breakdown:true,collapsed:new Set()};
  let error='',undo=null;
  const safeURL=v=>{if(v==='')return true;try{const u=new URL(v);return v.length<=1000&&u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname}catch{return false}};
  const validDate=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v};
  const fields={title:160,venue:200,organizer:200,participants:200,notes:2000};
  function valid(r){return !!r&&typeof r.id==='string'&&r.id.length>0&&r.id.length<=100&&ids.has(r.project)&&types.includes(r.type)&&validDate(r.date)&&Object.entries(fields).every(([f,n])=>typeof r[f]==='string'&&r[f].length<=n)&&!!r.title.trim()&&(r.count===null||Number.isSafeInteger(r.count)&&r.count>=0&&r.count<=10000000)&&typeof r.link==='string'&&safeURL(r.link)&&typeof r.revision==='string'&&typeof r.user==='string'}
  function read(){try{const rows=JSON.parse(storage().getItem(KEY)||'[]');if(!Array.isArray(rows)||rows.length>5000||rows.some(r=>!valid(r))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error();error='';return rows}catch{error='Training storage is unavailable or invalid. Existing records were not overwritten.';return []}}
  function write(rows){try{storage().setItem(KEY,JSON.stringify(rows));return null}catch{return 'Unable to save. Browser storage is unavailable or full.'}}
  const revision=()=>Date.now()+'-'+Math.random().toString(36).slice(2);
  function save(input,expected=null){const rows=read();if(error)return error;if(!R.user||!canManage(input.project))return 'Choose an authorized project.';const old=expected===null?null:rows.find(r=>r.id===input.id);if(expected!==null&&(!old||old.revision!==expected||!canManage(old.project)))return 'This record has changed. Reopen it before editing.';if(!old&&rows.length>=5000)return 'The local training record limit has been reached.';const rev=revision();const row={id:old?.id||rev,revision:rev,user:old?.user||R.user.id,project:input.project,type:input.type,date:input.date,count:input.count,link:String(input.link??'').trim()};for(const f of Object.keys(fields))row[f]=String(input[f]??'').trim();if(!valid(row))return 'Enter valid training details, date, optional participant count and HTTPS link.';return write(old?rows.map(r=>r.id===old.id?row:r):[row,...rows])}
  function remove(id,expected){const rows=read();if(error)return error;const r=rows.find(r=>r.id===id);if(!r||!canManage(r.project)||r.revision!==expected)return 'Record changed or is not editable.';const result=write(rows.filter(x=>x.id!==id));if(!result)undo=r;return result}
  function restore(){const rows=read();if(error)return error;if(!undo||!canManage(undo.project)||rows.some(r=>r.id===undo.id))return 'Record is not available to restore.';const result=write([undo,...rows]);if(!result)undo=null;return result}
  function filter(rows,project='',type='',q=''){q=q.trim().toLowerCase();return rows.filter(r=>(!project||r.project===project)&&(!type||r.type===type)&&[titleFor(r.project),r.title,r.venue,r.organizer,r.participants,r.notes].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title))}
  function stats(rows){const total=rows.length,conducted=rows.filter(r=>r.type==='Conducted').length,attended=rows.filter(r=>r.type==='Attended').length,known=rows.filter(r=>r.count!==null),reach=known.reduce((s,r)=>s+r.count,0);return {total,conducted,attended,conductedPct:total?Math.round(conducted/total*100):0,attendedPct:total?Math.round(attended/total*100):0,reach,known:known.length,average:known.length?Math.round(reach/known.length):null,projects:new Set(rows.map(r=>r.project)).size,cmu:rows.filter(r=>!R.isCMIProject(r.project)).length,cmi:rows.filter(r=>R.isCMIProject(r.project)).length}}
  function csv(rows){const cell=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};return '\uFEFF'+[['Project','Title','Type','Date','Venue','Organizer','Participants / Role','Participant count','URL','Notes'],...rows.map(r=>[titleFor(r.project),r.title,r.type,r.date,r.venue,r.organizer,r.participants,r.count,r.link,r.notes])].map(r=>r.map(cell).join(',')).join('\r\n')}
  function options(selected='',editing=false){return R.projectOptions(selected,p=>editing&&!canManage(p)).replace('<optgroup label="CMU">','<optgroup label="CMU"><option value="cmu"'+(selected==='cmu'?' selected':'')+(editing&&!canManage('cmu')?' disabled':'')+'>CMU</option>')}
  function open(id='',preset=''){if(!R.user)return R.toast('Sign in to add a training record.');const rows=read();if(error)return R.toast(error);const old=id?rows.find(r=>r.id===id):null;if(id&&(!old||!canManage(old.project)))return R.toast('Record is not editable.');const p=old?.project||(canManage(preset)&&ids.has(preset)?preset:R.isAdmin()?'cmu':R.user.id);const d=R.modal(old?'Edit Training / Seminar':'Add Training / Seminar',`<form class="reg-form training-form"><label class="reg-wide">Training / seminar title<input name="title" required maxlength="160" value="${esc(old?.title||'')}" placeholder="Title of activity"></label><label>Project<select name="project" required>${options(p,true)}</select></label><label>Classification<select name="type">${types.map(t=>`<option${old?.type===t?' selected':''}>${t}</option>`).join('')}</select></label><label>Date<input type="date" name="date" required value="${esc(old?.date||R.manilaDay())}"></label><label>Venue / platform<input name="venue" maxlength="200" value="${esc(old?.venue||'')}"></label><label>Organizer / partner agency<input name="organizer" maxlength="200" value="${esc(old?.organizer||'')}"></label><label>Participants / role<input name="participants" maxlength="200" value="${esc(old?.participants||'')}" placeholder="e.g., Faculty delegates"></label><label>Participant count (optional)<input name="count" type="number" min="0" max="10000000" step="1" value="${esc(old?.count??'')}"><small>Enter a verified headcount. Leave blank if unknown.</small></label><label>Reference / certificate URL<input type="url" name="link" maxlength="1000" value="${esc(old?.link||'')}" placeholder="https://drive.google.com/…"></label><label class="reg-wide">Notes<textarea name="notes" rows="3" maxlength="2000">${esc(old?.notes||'')}</textarea></label><p class="reg-wide training-form-hint">Records are stored in this browser only. Participant reach counts attendance per activity, not unique people.</p><p role="alert" class="report-error reg-wide"></p><div class="reg-wide reg-actions"><button type="button" class="btn" data-cancel-training>Cancel</button><button class="btn primary" type="submit">${old?'Update Record':'Save Record'}</button></div></form>`,720);
    const f=d.querySelector('form'),c=f.elements;f.querySelector('[data-cancel-training]').onclick=R.close;f.onsubmit=e=>{e.preventDefault();const input={id,project:c.project.value,type:c.type.value,date:c.date.value,count:c.count.value===''?null:Number(c.count.value),link:c.link.value};for(const k of Object.keys(fields))input[k]=c[k].value;const result=save(input,old?.revision??null);if(result){f.querySelector('[role=alert]').textContent=result;return}R.close();if(root.location.hash!=='#trainings')R.go('trainings');else R.trainingRefresh?.();R.toast(old?'Training updated':'Training recorded')};
  }
  function confirmRemove(row){if(!canManage(row.project))return;const d=R.modal('Delete training record?',`<div class="reg-delete"><strong>${esc(row.title)}</strong><p>Remove this local training record? Restore is available until you leave or reload the page.</p><p role="alert" class="report-error"></p><div class="reg-actions"><button class="btn" data-cancel>Cancel</button><button class="btn danger" data-confirm>Delete record</button></div></div>`);d.querySelector('[data-cancel]').onclick=R.close;d.querySelector('[data-confirm]').onclick=()=>{const result=remove(row.id,row.revision);if(result){d.querySelector('[role=alert]').textContent=result;return}R.close();R.trainingRefresh?.();R.toast('Training deleted. Restore is available in the directory.')}}
  function render(){const s=selections;R.main.innerHTML=R.dataHeader('trainings')+`<div class="training-local"><span>${icon('database',16)} Local training register</span><span>Records and analytics are stored in this browser. Not synchronized to Google Drive.</span></div><section class="training-kpis" aria-label="Training analytics"></section><section class="panel training-breakdown"><div class="training-panel-head"><div><h2>Project Breakdown &amp; Quick Filter</h2><p>Select a project card to filter the directory.</p></div><button class="btn" id="training-breakdown-toggle" aria-expanded="${s.breakdown}">${s.breakdown?'Hide':'Show'}</button></div><div class="training-projects" ${s.breakdown?'':'hidden'}></div></section><section class="panel training-directory register"><div class="training-panel-head"><div><h2>Trainings &amp; Seminars Directory</h2><p>Manage conducted and attended activities by project.</p></div><div class="training-actions"><button class="btn" id="training-export">${icon('download',16)} Export CSV</button>${R.user?'<button class="btn primary" id="training-add">+ Add Training / Seminar</button>':''}</div></div><div class="training-filters"><div class="bank-search"><input type="search" aria-label="Search trainings" placeholder="Search title, venue, organizer or participants" value="${esc(s.q)}"><kbd aria-hidden="true">/</kbd></div><select id="training-project" aria-label="Filter trainings by project"><option value="">All projects</option>${options(s.project)}</select></div><div class="training-toolbar"><div class="training-types" role="group" aria-label="Classification"></div><div class="training-actions"><button class="btn" id="training-collapse">Collapse all</button><div class="training-view-toggle" role="group" aria-label="Directory view"><button class="btn" data-training-view="grouped" aria-pressed="${s.mode==='grouped'}">Grouped by Project</button><button class="btn" data-training-view="flat" aria-pressed="${s.mode==='flat'}">Flat Table</button></div></div></div><div class="filter-summary"><span id="training-summary" role="status" aria-live="polite"></span><div class="training-active"></div><button class="filter-clear" id="training-clear" hidden>Reset filters</button><button class="filter-clear" id="training-undo" hidden>Restore deleted record</button></div><div id="training-error" role="alert" class="report-error"></div><div id="training-list"></div></section>`;
    const main=R.main,search=main.querySelector('input[type=search]'),project=main.querySelector('#training-project');
    const focus=(selector)=>main.querySelector(selector)?.focus();
    const clear=()=>{s.project='';s.type='';s.q='';search.value='';project.value='';draw()};
    function draw(){const rows=read(),filtered=filter(rows,s.project,s.type,s.q),m=stats(filtered),scoped=filter(rows,s.project,'',s.q),visibleProjects=s.project?projects.filter(p=>p.id===s.project):projects;
      main.querySelector('#training-error').textContent=error;
      main.querySelector('.training-kpis').innerHTML=[['Total Activities',m.total,`${m.projects} of ${projects.length} projects · ${m.cmu} CMU / ${m.cmi} CMI`,'calendar-days',''],['Conducted',m.conducted,`${m.conductedPct}% of matching activities`,'circle-check','conducted'],['Attended',m.attended,`${m.attendedPct}% of matching activities`,'users','attended'],['Recorded Reach',m.known?m.reach.toLocaleString():'—',`${m.known} of ${m.total} headcounts recorded · ${m.average===null?'Average unknown':'Avg. '+m.average+' per recorded activity'}`,'users','reach']].map(([label,value,note,i,cls])=>`<article class="panel training-kpi ${cls}"><div><span>${label}</span><strong>${value}</strong></div><span class="training-kpi-icon">${icon(i,22)}</span><small>${esc(note)}</small></article>`).join('');
      const grid=main.querySelector('.training-projects');grid.hidden=!s.breakdown;grid.innerHTML=[['Core &amp; Regional (CMU)',projects.filter(p=>!R.isCMIProject(p.id))],['Consortium Member Institutions (CMI)',projects.filter(p=>R.isCMIProject(p.id))]].map(([label,ps])=>`<h3>${label}</h3><div class="training-project-grid">${ps.map(p=>{const a=stats(filter(rows,p.id,s.type,s.q));return `<button class="training-project-card" data-training-project="${p.id}" aria-pressed="${s.project===p.id}"><strong>${esc(p.name)}</strong><div><b>${a.total}</b><small>${a.conducted} Cond. · ${a.attended} Att.</small></div><div class="training-mini-bar" aria-hidden="true"><span style="width:${a.conductedPct}%"></span><i style="width:${a.attendedPct}%"></i></div></button>`}).join('')}</div>`).join('');
      grid.querySelectorAll('[data-training-project]').forEach(b=>b.onclick=()=>{s.project=s.project===b.dataset.trainingProject?'':b.dataset.trainingProject;project.value=s.project;draw();focus(`[data-training-project="${b.dataset.trainingProject}"]`)});
      const pills=main.querySelector('.training-types');pills.innerHTML=[['','All Activities'],...types.map(t=>[t,t])].map(([t,label])=>`<button class="category-pill" data-training-type="${t}" aria-pressed="${s.type===t}">${label} <span>${scoped.filter(r=>!t||r.type===t).length}</span></button>`).join('');pills.querySelectorAll('button').forEach(b=>b.onclick=()=>{s.type=b.dataset.trainingType;draw();focus(`[data-training-type="${s.type}"]`)});
      main.querySelector('#training-summary').textContent=`Showing ${filtered.length} of ${rows.length} records`;
      const tabCount=main.querySelector('.training-tab-count');if(tabCount)tabCount.textContent=String(rows.length);
      const active=main.querySelector('.training-active');active.innerHTML=[['project',s.project?titleFor(s.project):''],['type',s.type],['q',s.q.trim()]].filter(([,v])=>v).map(([k,v])=>`<button class="training-chip" data-clear-training="${k}" aria-label="Clear ${k} filter">${esc(v)} ×</button>`).join('');active.querySelectorAll('button').forEach(b=>b.onclick=()=>{s[b.dataset.clearTraining]='';search.value=s.q;project.value=s.project;draw();search.focus()});
      main.querySelector('#training-clear').hidden=!s.project&&!s.type&&!s.q.trim();
      main.querySelector('#training-undo').hidden=!undo||!canManage(undo.project);
      main.querySelector('#training-export').disabled=!filtered.length||!!error;
      main.querySelectorAll('[data-training-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.trainingView===s.mode));
      const collapse=main.querySelector('#training-collapse');collapse.hidden=s.mode!=='grouped'||!filtered.length;collapse.textContent=visibleProjects.every(p=>s.collapsed.has(p.id))?'Expand all':'Collapse all';
      const list=main.querySelector('#training-list');
      const row=r=>`<tr><td data-label="Training / seminar"><strong>${esc(r.title)}</strong>${s.mode==='flat'?`<span class="training-row-meta">${esc(titleFor(r.project))}</span>`:''}${r.organizer?`<small>Organizer: ${esc(r.organizer)}</small>`:''}${r.notes?`<p>${esc(r.notes)}</p>`:''}${r.link?`<div class="training-row-links"><a class="reg-link" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">Reference ${icon('external-link',14)}</a>${R.copyLinkButton(r.link)}</div>`:''}</td><td data-label="Classification"><span class="training-kind ${r.type.toLowerCase()}">${r.type}</span></td><td data-label="Date">${esc(R.format(r.date))}</td><td data-label="Venue">${esc(r.venue||'—')}</td><td data-label="Participants">${esc(r.participants||'—')}<small>${r.count===null?'Headcount unknown':r.count.toLocaleString()+' participants'}</small></td><td data-label="Actions">${canManage(r.project)?`<div class="training-actions"><button class="icon-btn" aria-label="Edit training" data-edit-training="${esc(r.id)}">${icon('pencil',17)}</button><button class="icon-btn" aria-label="Delete training" data-delete-training="${esc(r.id)}">${icon('trash-2',17)}</button></div>`:'—'}</td></tr>`;
      if(!filtered.length){list.innerHTML=`<div class="training-empty">${icon('calendar-days',32)}<h3>${rows.length?'No matching trainings or seminars':'No training or seminar records yet'}</h3><p>${rows.length?'Try clearing the filters.':'Add a verified activity to build the directory.'}</p>${rows.length?'<button class="btn" data-empty-reset>Reset filters</button>':R.user&&!error?'<button class="btn primary" data-empty-add>Add Training / Seminar</button>':''}</div>`}
      else {const header='<thead><tr><th scope="col">Training / Seminar</th><th scope="col">Type</th><th scope="col">Date</th><th scope="col">Venue / Mode</th><th scope="col">Participants / Role</th><th scope="col">Actions</th></tr></thead>';const table=items=>`<div class="training-table-wrap"><table>${header}<tbody>${items.map(row).join('')}</tbody></table></div>`;list.innerHTML=s.mode==='flat'?table(filtered):visibleProjects.map(p=>{const items=filtered.filter(r=>r.project===p.id),a=stats(items),collapsed=s.collapsed.has(p.id);return `<section class="training-group"><div class="training-group-head"><button class="training-group-toggle" data-toggle-training="${p.id}" aria-expanded="${!collapsed}">${icon(collapsed?'chevron-right':'chevron-down',16)}<strong>${esc(p.name)}</strong><small>${a.total} records</small></button><div class="training-actions"><span class="training-kind conducted">${a.conducted} Conducted</span><span class="training-kind attended">${a.attended} Attended</span>${canManage(p.id)?`<button class="btn" data-add-project="${p.id}">+ Add</button>`:''}</div></div>${collapsed?'':items.length?table(items):'<p class="training-group-empty">No matching records.</p>'}</section>`}).join('')}
      list.querySelectorAll('[data-toggle-training]').forEach(b=>b.onclick=()=>{const p=b.dataset.toggleTraining;s.collapsed.has(p)?s.collapsed.delete(p):s.collapsed.add(p);draw();focus(`[data-toggle-training="${p}"]`)});
      list.querySelectorAll('[data-add-project]').forEach(b=>b.onclick=()=>open('',b.dataset.addProject));
      list.querySelectorAll('[data-edit-training]').forEach(b=>b.onclick=()=>open(b.dataset.editTraining));
      list.querySelectorAll('[data-delete-training]').forEach(b=>b.onclick=()=>{const r=read().find(x=>x.id===b.dataset.deleteTraining);if(r)confirmRemove(r)});
      if(list.querySelector('[data-empty-reset]'))list.querySelector('[data-empty-reset]').onclick=clear;
      if(list.querySelector('[data-empty-add]'))list.querySelector('[data-empty-add]').onclick=()=>open('',s.project);
    }
    search.oninput=()=>{s.q=search.value;draw()};project.onchange=()=>{s.project=project.value;draw()};
    main.querySelector('#training-clear').onclick=()=>{clear();search.focus()};
    main.querySelector('#training-breakdown-toggle').onclick=e=>{s.breakdown=!s.breakdown;e.currentTarget.textContent=s.breakdown?'Hide':'Show';e.currentTarget.setAttribute('aria-expanded',s.breakdown);main.querySelector('.training-projects').hidden=!s.breakdown};
    main.querySelector('#training-collapse').onclick=()=>{const ps=s.project?[s.project]:projects.map(p=>p.id),all=ps.every(p=>s.collapsed.has(p));ps.forEach(p=>all?s.collapsed.delete(p):s.collapsed.add(p));draw()};
    main.querySelectorAll('[data-training-view]').forEach(b=>b.onclick=()=>{s.mode=b.dataset.trainingView;draw()});
    main.querySelector('#training-undo').onclick=()=>{const result=restore();if(result)return R.toast(result);draw();R.toast('Training restored')};
    main.querySelector('#training-export').onclick=()=>{const rows=filter(read(),s.project,s.type,s.q);if(error||!rows.length)return R.toast('No records to export');const url=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='trainings-seminars-'+R.manilaDay()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);R.toast('Exported '+rows.length+' matching records')};
    main.querySelector('#reg-add')?.addEventListener('click',()=>open('',s.project));main.querySelector('#training-add')?.addEventListener('click',()=>open('',s.project));R.trainingRefresh=draw;draw();
  }
  R.trainings={read,save,remove,restore,filter,stats,csv,open,projects,canManage};
  R.views.trainings=render;
  root?.addEventListener?.('storage',e=>{if(e.key===KEY&&root.location.hash==='#trainings'&&!root.document.querySelector('#modal').open)R.trainingRefresh?.()});
  root?.addEventListener?.('hashchange',()=>{if(root.location.hash!=='#trainings')undo=null});
})(R, () => window.localStorage, window);
})();
