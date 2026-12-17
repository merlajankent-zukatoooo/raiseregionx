(() => {
  'use strict';
  const R = window.R;
  const { icon, esc, format, today } = R;
  const pages = {
    home: ['Home', 'house'],
    requests: ['Data', 'clipboard-list'],
    scoreboard: ['Scoreboard', 'clipboard-list'],
    activities: ['Activities', 'calendar-days'],
    communications: ['Communications', 'mail'],
    chat: ['Chat', 'messages-square'],
    announcements: ['Announcements', 'megaphone'],
    accounts: ['User Access', 'users'],
  };
  const tools = document.querySelector('#tools');
  const nav = document.querySelector('.site-header nav');
  const allowedPage=page=>R.auth.canPage(page);
  const visiblePages=()=>Object.entries(pages).filter(([key])=>allowedPage(key));
  const drawer=document.querySelector('#mobile-nav-dialog'), drawerToggle=document.querySelector('#mobile-menu'), drawerLinks=drawer.querySelector('.drawer-links');
  function drawNavigation(){const entries=visiblePages();nav.innerHTML=entries.map(([key,[label,name]])=>`<a href="#${key}">${icon(name,19)}${label}</a>`).join('');drawerLinks.innerHTML=entries.map(([key,[label,name]])=>`<a href="#${key}">${icon(name,21)}<span>${label}</span>${icon('chevron-right',16)}</a>`).join('');drawerToggle.classList.toggle('guest-menu',!R.user);}
  function closeDrawer(){if(drawer.open)drawer.close()}
  drawerToggle.onclick=()=>{if(!drawer.open){drawer.showModal();drawerToggle.setAttribute('aria-expanded','true')}};
  drawer.querySelector('[data-close-drawer]').onclick=closeDrawer;
  drawer.addEventListener('close',()=>drawerToggle.setAttribute('aria-expanded','false'));
  drawer.addEventListener('click',e=>{if(e.target===drawer){const b=drawer.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDrawer()}else if(e.target.closest('a[href^="#"]'))closeDrawer()});
  window.matchMedia('(min-width: 901px)').addEventListener('change',e=>{if(e.matches)closeDrawer()});
  document.addEventListener('keydown',e=>{if(e.key!=='/'||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||document.querySelector('dialog[open]')||e.target.closest?.('input,textarea,select,button,[contenteditable]:not([contenteditable=false])'))return;const search=R.main.querySelector('input[type=search]');if(search){e.preventDefault();search.focus()}});
  let previousPage;
  R.go = (page) => {
    location.hash = page;
  };
  R.render = () => {
    const hash = location.hash.slice(1);
    const requested = Object.hasOwn(pages, hash) || ['submissions', 'bank', 'trainings'].includes(hash) ? hash : 'home';
    const page=allowedPage(requested)?requested:'home';
    if(page!==requested)history.replaceState(null,'',location.pathname+location.search+'#home');
    if(!R.isAdmin())R.clearAnnouncementSession?.();
    drawNavigation();
    const section = ['submissions', 'bank', 'trainings'].includes(page) ? 'requests' : page;
    document.title = pages[section][0] + ' | RAISE Region X';
    for (const a of nav.children) {
      if (a.hash === '#' + section) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    for(const a of drawerLinks.children){if(a.hash==='#'+section)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
    closeDrawer();
    drawTools();
    R.views[page]();
    if(page==='communications'&&R.pendingCommunication!=null){const id=R.pendingCommunication;R.pendingCommunication=null;R.openCommunication?.(id)}
    if (previousPage !== page) {
      R.main.classList.remove('enter');
      window.scrollTo(0, 0);
      void R.main.offsetWidth;
      R.main.classList.add('enter');
    }
    previousPage = page;
  };
  window.addEventListener('hashchange', () => {
    R.close();
    R.render();
  });

  // Keep the sample bulletin current, including on the first few days of a month.
  const month = format(today, { month: 'long', year: 'numeric' });
  const samples = [
    [
      0,
      '9:00 AM',
      'Submission of monthly accomplishment reports',
      'All focal persons are requested to submit their consolidated reports by the last working day of the month.',
      'km',
    ],
    [
      1,
      '2:30 PM',
      'Regional coordination meeting',
      'Please prepare updates on project milestones and issues for discussion at our next regional meeting.',
      'iptbm',
    ],
    [
      3,
      '10:00 AM',
      'Call for agribusiness incubator applications',
      'Share the application forms with farmer groups and enterprises interested in joining the next incubation cycle.',
      'atbi',
    ],
    [
      5,
      '8:30 AM',
      'Market linkage field visits',
      'Confirm the list of participating enterprises and transport arrangements with the Bukidnon team.',
      'abh',
    ],
    [
      8,
      '3:00 PM',
      'Technology licensing orientation',
      'The IP team will hold a virtual orientation for research partners. Please send participant names to the secretariat.',
      'iptbm',
    ],
  ].map(([offset, time, title, text, owner]) => ({
    date: R.dateKey(
      new Date(today.getFullYear(), today.getMonth(), Math.max(1, today.getDate() - offset)),
    ),
    time,
    title,
    text,
    owner,
  }));
  R.state.bulletins ??= {};
  const announcements = (R.state.bulletins[month] ??= samples);
  R.announcementGroups=[['Program',[{id:'program',name:'Program-wide'}]],['CMU',[...R.dataProjects.filter(p=>!R.isCMIProject(p.id)),{id:'cmu-insti-iptbm',name:'CMU Institutional IPTBM'},{id:'cmu-insti-atbi',name:'CMU Institutional ATBI'}]],['CMI',R.dataProjects.filter(p=>R.isCMIProject(p.id))]];
  const allUnits=R.announcementGroups.flatMap(([,units])=>units);
  const team=id=>allUnits.find(p=>p.id===id)?.name||R.users.find(u=>u.id===id)?.name||id||'Program';
  R.announcementUnitName=team;
  const audienceMatches=(a,id)=>!id||a.owner===id||a.audience?.includes(id)||a.audience?.includes('program');
  const audienceLabel=a=>a.audience?.length?a.audience.map(team).join(', '):team(a.owner);
  R.publishCoordinatorNotice=(entry)=>{if(!R.isAdmin())return 'Only Superadmin may publish a coordinator announcement.';const now=new Date(),key=format(now,{month:'long',year:'numeric'}),list=R.state.bulletins[key]??(R.state.bulletins[key]=[]);if(list.some(a=>a.distributionId===entry.id))return null;const notice={owner:'program',audience:entry.audience.slice(),title:entry.title,text:entry.text,date:R.manilaDay(),time:new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit'}).format(now),sender:'Program Coordinator · CMU-IPTBM',distributionId:entry.id};const seen=R.state.seen;list.unshift(notice);R.state.seen={};if(!R.save()){list.shift();R.state.seen=seen;return 'Website announcement was not saved.'}return null;};
  function announcementDetail(a) {
    const editable = R.canEdit(a.owner)&&(!a.distributionId||R.isAdmin());
    const modal = R.modal(
      a.title,
      `<p class="meta">${icon('calendar-days', 16)} ${format(a.date)} · ${esc(a.time)}</p>
       <p class="notice-detail">${esc(a.text)}</p>
       <div class="meta">${icon('user', 16)} ${a.sender?esc(a.sender):'Responsible focal unit · '+esc(team(a.owner))}</div><div class="meta">Audience · ${esc(audienceLabel(a))}</div>
       ${editable ? '<button class="btn primary edit-notice">Edit announcement</button>' : ''}`,
    );
    if (editable) modal.querySelector('.edit-notice').onclick = () => compose(a);
  }
  function compose(item) {
    if (!R.user || (item && !R.canEdit(item.owner))) return;
    const choices = allUnits.filter(u=>R.canEdit(u.id));
    const modal = R.modal(
      item ? 'Edit announcement' : 'New announcement',
      `
      <form class="notice-form">
        <label>Activity title<input required maxlength="110" name="title" value="${esc(item?.title)}"></label>
        <label>Announcement<textarea required name="text" rows="5" maxlength="800">${esc(item?.text)}</textarea></label>
        <label>Focal unit / project<select name="owner" ${R.isAdmin() ? '' : 'disabled'}>
        ${R.announcementGroups.map(([group,units])=>`<optgroup label="${esc(group)}">${units.filter(u=>choices.some(c=>c.id===u.id)).map(u=>`<option value="${esc(u.id)}" ${u.id===item?.owner?'selected':''}>${esc(u.name)}</option>`).join('')}</optgroup>`).join('')}
        </select></label>
        <button class="btn primary">${item ? 'Save changes' : 'Post announcement'}</button>
      </form>`,
    );
    const form = modal.querySelector('.notice-form');
    form.oninput = (e) => e.target.setCustomValidity('');
    form.onsubmit = (e) => {
      e.preventDefault();
      const { owner, title, text } = form.elements;
      if (
        !R.canEdit(owner.value) ||
        !choices.some((u) => u.id === owner.value) ||
        (item && !R.canEdit(item.owner))
      )
        return;
      for (const field of [title, text]) {
        if (!field.value.trim()) {
          field.setCustomValidity('Please enter text.');
          field.reportValidity();
          return;
        }
      }
      const data = { owner: owner.value, title: title.value.trim(), text: text.value.trim() };
      if (item) Object.assign(item, data);
      else {
        const now = new Date();
        announcements.unshift({
          ...data,
          date: R.dateKey(now),
          time: format(now, { hour: 'numeric', minute: '2-digit' }),
        });
        R.state.seen = {};
      }
      if (filter !== data.owner) filter = '';
      R.save();
      R.close();
      R.render();
      R.toast(item ? 'Announcement updated' : 'Announcement posted');
    };
  }

  // Shared disclosure behavior for account, notifications and the bulletin filter.
  let openMenu;
  function dismiss(restore = false) {
    if (!openMenu) return;
    const { trigger, panel } = openMenu;
    openMenu = null;
    trigger.setAttribute('aria-expanded', 'false');
    panel.remove();
    if (restore) trigger.focus();
  }
  function menu(trigger, html, onChoose, extra = '') {
    trigger.setAttribute('aria-expanded', 'false');
    trigger.onclick = () => {
      const opened = openMenu?.trigger === trigger;
      dismiss();
      if (opened) return;
      const panel = document.createElement('div');
      panel.className = 'panel submenu ' + extra;
      panel.innerHTML = html();
      trigger.setAttribute('aria-expanded', 'true');
      trigger.after(panel);
      // Keep the filter clear of the fixed bottom bar, even in landscape.
      if (trigger.closest('.filters')) {
        const frame = trigger.getBoundingClientRect();
        const above = frame.top - document.querySelector('.site-header').offsetHeight - 20;
        const below = innerHeight - frame.bottom - (matchMedia('(max-width:900px)').matches ? 96 : 20);
        if (below < panel.offsetHeight && above > below) {
          panel.style.top = 'auto';
          panel.style.bottom = 'calc(100% + 10px)';
        }
        panel.style.maxHeight = Math.max(96, above, below) + 'px';
      }
      openMenu = { trigger, panel };
      panel.onclick = (e) => {
        const btn = e.target.closest('[data-choice]');
        if (btn) {
          dismiss(true);
          onChoose(btn.dataset.choice);
        }
      };
    };
  }
  document.addEventListener('pointerdown', (e) => {
    if (openMenu && !openMenu.trigger.contains(e.target) && !openMenu.panel.contains(e.target))
      dismiss();
  });
  document.addEventListener('focusin', (e) => {
    if (openMenu && !openMenu.trigger.contains(e.target) && !openMenu.panel.contains(e.target))
      dismiss();
  });
  document.addEventListener('keydown', (e) => {
    if (!openMenu) return;
    if (e.key === 'Escape') {
      dismiss(true);
      return;
    }
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const buttons = Array.from(openMenu.panel.querySelectorAll('button'));
      const index = buttons.indexOf(document.activeElement);
      buttons[
        (index + (e.key === 'ArrowDown' ? 1 : index < 0 ? 0 : -1) + buttons.length) % buttons.length
      ]?.focus();
    }
  });
  R.refreshTools = drawTools;
  function drawTools() {
    dismiss();
    if(!R.user){tools.innerHTML=`<button id="sign-in" class="btn primary">${icon('log-in',18)} Sign in</button>`;tools.firstElementChild.onclick=R.login;return;}
    const pending = R.isAdmin()
      ? ['requests', 'communications'].filter((k) =>
          R.state[k].some((r) => r.pending && (k !== 'requests' || R.canViewRequest(r))),
        )
      : [];
    const noticeId = R.dateKey(today) + ':' + (R.user?.id || 'guest');
    const commAttention=allowedPage('communications')?(R.communicationAttention?.()||[]):[];
    const unread = !R.state.seen?.[noticeId] || pending.length || commAttention.length;
    tools.innerHTML =
      `<button class="icon-btn ${unread ? 'unread' : ''}" aria-label="Notifications">${icon('bell', 22)}</button>` +
      (R.user
        ? `<button class="profile" aria-label="Account menu"><span class="avatar">${R.user.initials}</span>${icon('chevron-down', 16)}</button>`
        : `<button id="sign-in" class="btn primary">${icon('log-in', 18)} Sign in</button>`);
    const bell = tools.firstElementChild;
    menu(
      bell,
      () => {
        R.state.seen ??= {};
        R.state.seen[noticeId] = true;
        R.save();
        if (!pending.length&&!commAttention.length) bell.classList.remove('unread');
        return (
          '<h3>Notifications</h3>' +
          (commAttention.length?`<h3 class="comm-notif-title">Actions needing attention · ${commAttention.length}</h3>`+commAttention.map(r=>`<button data-choice="comm:${Number(r.id)}">${icon('bell',18)}<span>${esc(r.subject)}<small>${esc(r.control)} · ${esc(R.projectName(r.owner))}</small></span></button>`).join(''):'') +
          pending
            .map(
              (key) =>
                `<button data-choice="${key}">${icon('trash-2')} Review pending deletions in ${pages[key][0]}</button>`,
            )
            .join('') +
          announcements
            .slice(0, 3)
            .map(
              (a, i) =>
                `<button data-choice="${i}">${icon('megaphone', 18)}<span>${esc(a.title)}<small>${format(a.date)} · ${esc(a.time)}</small></span></button>`,
            )
            .join('')
        );
      },
      (choice) => {
        if(choice.startsWith('comm:')){const id=Number(choice.slice(5));if(location.hash==='#communications')R.openCommunication?.(id);else{R.pendingCommunication=id;R.go('communications')}return}
        if (!pending.includes(choice)) return announcementDetail(announcements[choice]);
        R.reviewPending = choice;
        if (location.hash === '#' + choice) R.render();
        else R.go(choice);
      },
    );
    if (!R.user) {
      tools.lastElementChild.onclick = R.login;
      return;
    }
    menu(
      tools.lastElementChild,
      () =>
        `<div class="who">${icon('circle-user-round', 26)}<span>${esc(R.user.name)}<small>${R.isAdmin() ? 'Administrator' : R.user.role==='viewer'?'Viewer':'Focal Person'}</small>${R.auth.enabled?`<small class="auth-profile-email">${esc(R.user.email)}</small>`:''}</span></div><button data-choice="switch">${icon('users', 18)} Switch account</button><button data-choice="out">${icon('log-out', 18)} Sign out</button>`,
      (choice) => {
        if (choice === 'switch') R.login();
        else {
          if(R.auth.enabled){R.auth.logout();return}
          if (!R.setUser(null)) return;
          R.toast('Signed out · Viewing as guest');
        }
      },
      'account',
    );
  }
  R.login = () => {
    if(R.auth.enabled)return R.auth.login();
    const modal = R.modal(
      'Sign in to RAISE Region X',
      `
 <form class="login-form">
 <label>Username<input required autocomplete="username" name="username" placeholder="Enter username" autofocus autocapitalize="none"></label>
 <label>Password<span class="pass-wrap"><input id="password" required type="password" autocomplete="current-password" name="password" placeholder="Enter password"><button type="button" class="icon-btn" aria-label="Show password">${icon('eye', 18)}</button></span></label>
 <p role="alert"></p>
 <button class="btn primary" type="submit">Sign in ${icon('arrow-right', 17)}</button>
 </form>
 <div class="demo-users"><p><strong>Demo accounts</strong> · Password <strong>12345</strong></p>
 <small class="login-note">Select a role to fill in the username.</small>
 ${R.users.map((u) => `<button data-id="${u.id}">${u.name}<b>${u.id} ${icon('arrow-up-right', 14)}</b></button>`).join('')}</div>`,
      430,
    );
    const form = modal.querySelector('form');
    const toggle = form.querySelector('.icon-btn');
    toggle.onclick = () => {
      const show = form.password.type === 'password';
      form.password.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggle.innerHTML = icon(show ? 'eye-off' : 'eye', 18);
    };
    modal.querySelectorAll('[data-id]').forEach(
      (btn) =>
        (btn.onclick = () => {
          form.username.value = btn.dataset.id;
          form.password.focus();
        }),
    );
    form.onsubmit = (e) => {
      e.preventDefault();
      const account = R.users.find((u) => u.id === form.username.value.trim().toLowerCase());
      if (!account || form.password.value !== '12345') {
        form.querySelector('[role=alert]').textContent = 'Incorrect username or password.';
        return;
      }
      if (!R.setUser(account)) return;
      R.toast('Signed in as ' + account.name);
    };
  };

  let filter = '';
  function drawBulletin() {
    const list = R.main.querySelector('.bulletin');
    const visible = announcements.filter(a=>audienceMatches(a,filter));
    list.innerHTML = visible
      .map(
        (a) => `<button class="notice">
 <span class="date-tile">${format(a.date, { month: 'short' })}<b>${a.date.slice(-2)}</b></span>
 <span class="notice-copy"><strong>${esc(a.title)}</strong>
 <span class="notice-text">${esc(a.text)}</span>
 <span class="meta">${icon('clock-3', 14)} ${esc(a.time)} <i></i> ${icon('user',15)} ${esc(audienceLabel(a))}${a.sender?' · '+esc(a.sender):''}</span></span>
 </button>`,
      )
      .join('');
    if (!visible.length) {
      list.innerHTML = '<p class="nothing">No announcements for this component project.</p>';
      return;
    }
    Array.from(list.children).forEach((btn, i) => (btn.onclick = () => announcementDetail(visible[i])));
  }
  R.views.home = () => {
    const week = R.weekEvents();
    const now = new Date();
    const upcoming = week.filter((e) => new Date(e.date + 'T' + e.clock) >= now);
    const monday = R.addDays(today, -((today.getDay() + 6) % 7));
    const sunday = R.addDays(monday, 6);
    const shortDate = { month: 'short', day: 'numeric' };
    const range =
      format(monday, shortDate) +
      ' – ' +
      format(sunday, monday.getMonth() === sunday.getMonth() ? { day: 'numeric' } : shortDate);
    const stats = [
      ['requests', R.openCount(), 'Open data requests'],
      ['activities', upcoming.length, 'Upcoming activities this week'],
      ['communications', R.awaitingCount(), 'Communications awaiting action'],
    ];
    R.main.innerHTML = `
 <section class="welcome">
 <div>${icon('calendar-days', 17)} ${format(today, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</div>
 <h1>Welcome, ${esc(R.user?.name || 'Guest')}!</h1>
 <p>Here’s what’s happening in RAISE Region X.</p>
 </section>
 <section class="overview" aria-label="Overview">${stats
   .map(
     ([key, count, label]) => `
 <${allowedPage(key)?'a href="#'+key+'"':'div'} class="panel metric"><span class="metric-icon">${icon(pages[key][1],28)}</span><span><b>${count}</b>${label}</span>${allowedPage(key)?icon('arrow-up-right',19):''}</${allowedPage(key)?'a':'div'}>`,
   )
   .join('')}</section>
 <div class="home-columns">
 <section class="panel news">
 <div class="block-title"><h2>${icon('megaphone', 23)} Announcements</h2>
 <div class="filters"><button class="month-btn" title="Filter this month by component project">${icon('list-filter', 16)} <span>${filter ? team(filter) : month}</span>${icon('chevron-down', 15)}</button></div></div>
 ${R.user && (R.isAdmin()||R.canEdit(R.user.id)) ? `<button class="new-notice">${icon('plus',16)} ${R.isAdmin()?'Announcement distributor':'New announcement'}</button>` : ''}
 <div class="bulletin"></div></section>
 <section class="panel schedule">
 <div class="block-title"><h2>${icon('calendar-days', 22)} This Week</h2><span>${range}</span></div>
 <div class="agenda">${
   week
     .map(
       (e) => `
 <${allowedPage('activities')?'button':'div'} class="agenda-row ${e.type} ${e.date === R.dateKey(today) ? 'today' : ''}">
 <span class="weekday">${format(e.date, { weekday: 'short' })}<b>${e.date.slice(-2)}</b></span>
 <span class="activity-info"><strong>${esc(e.title)}</strong><span class="meta">${icon('clock-3', 14)} ${esc(e.time)} ${e.traveler ? `<span class="trip">${icon('plane', 13)} Travel</span>` : ''}</span></span>
 ${allowedPage('activities')?icon('chevron-right',17):''}</${allowedPage('activities')?'button':'div'}>`,
     )
     .join('') || '<p class="nothing">No activities scheduled this week.</p>'
 }</div>
 <div class="guest-travel"><div class="block-title"><h2>${icon('plane',20)} People on Travel</h2><span>This week</span></div><p class="travel-disclaimer">Scheduled travel from the activity register, not confirmed live whereabouts.</p>${week.filter(e=>e.traveler).map(e=>`<div class="travel-summary"><span class="travel-person-icon">${icon('user',17)}</span><div><strong>${esc(e.traveler)}</strong><small>${esc(team(e.owner))} · ${esc(format(e.date,shortDate))} · ${esc(e.time)}</small><span>${esc(e.title)}</span></div><span class="travel-schedule-label">${e.date===R.dateKey(today)?'Scheduled today':e.date<R.dateKey(today)?'Earlier this week':'Upcoming'}</span></div>`).join('')||'<p class="nothing">No travel scheduled this week.</p>'}</div>
 ${allowedPage('activities')?`<a href="#activities" class="full-calendar">View full calendar ${icon('arrow-right',16)}</a>`:''}
 </section></div>`;
    drawBulletin();
    const newNotice=R.main.querySelector('.new-notice');if(newNotice)newNotice.onclick=()=>R.isAdmin()?R.go('announcements'):compose();
    const filterButton = R.main.querySelector('.month-btn');
    menu(
      filterButton,
      () =>
        `<h3>${month}</h3>` +
        `<button data-choice="">All component projects ${!filter?icon('check',16):''}</button>`+R.announcementGroups.map(([group,units])=>`<h3 class="announcement-filter-heading">${esc(group)}</h3>`+units.map(u=>`<button data-choice="${esc(u.id)}">${esc(u.name)} ${u.id===filter?icon('check',16):''}</button>`).join('')).join(''),
      (choice) => {
        filter = choice;
        filterButton.querySelector('span').textContent = filter ? team(filter) : month;
        drawBulletin();
      },
      'account',
    );
    R.main
      .querySelectorAll('.agenda-row')
      .forEach((btn, i) => {if(allowedPage('activities'))btn.onclick=()=>R.eventDetail(week[i])});
  };
  const contexts={
    home:['Consortium overview','Announcements, upcoming activities and regional coordination.'],
    activities:['Planning & travel','Track regional activities, schedules and travel across focal units.'],
    communications:['Correspondence register','Monitor incoming and outgoing communications, scanned copies and follow-ups.'],
    chat:['Team communication','Find conversations and coordinate with project focal persons.']
  };
  for(const [page,[title,description]] of Object.entries(contexts)){
    const view=R.views[page];
    R.views[page]=(...args)=>{const result=view(...args);R.main.insertAdjacentHTML('afterbegin',`<aside class="module-banner" aria-label="${esc(pages[page][0])} workspace context"><span class="module-symbol">${icon(pages[page][1],23)}</span><div><span class="module-kicker">RAISE Region X · ${esc(pages[page][0])}</span><strong>${esc(title)}</strong><p>${esc(description)}</p></div>${allowedPage('requests')?`<a href="#requests" class="btn">Data workspace ${icon('chevron-right',15)}</a>`:''} </aside>`);return result};
  }
  R.save();
  if(R.auth.enabled){R.main.innerHTML='<section class="panel auth-panel" role="status">Checking Google account session…</section>';R.auth.start()}else R.render();
})();
