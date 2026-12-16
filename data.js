(() => {
  const R = window.R;
  const { esc, icon, format } = R;
  const tabs = { requests: 'Data Request', submissions: 'Submission Bin', bank: 'Data Bank' };
  const name = (id) => R.users.find((u) => u.id === id)?.name || '';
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
    !!row && (!row.due || row.due >= R.manilaDay() || row.owner === R.user?.id);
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
   ${R.user ? `<button id="reg-add" class="btn primary">${icon('plus', 18)} ${tab === 'requests' ? 'Add request' : 'New submission'}</button>` : ''}</div>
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
      'New submission',
      `<form class="submission-form">
     <label>Data request<select name="request" required>${available.map((r) => `<option value="${r.id}" ${r === preset ? 'selected' : ''}>${esc(r.title)}</option>`).join('')}</select></label>
     <label>Submission title<input name="title" maxlength="160" required pattern=".*\\S.*"></label>
     <label>Google link<input name="link" type="url" maxlength="300" placeholder="https://drive.google.com/…" required></label>
     <p>Share the file with the requesting project in Google Drive before submitting.</p>
     <button class="btn primary">Submit for review</button></form>`,
    );
    const form = dialog.querySelector('form');
    const { request, title, link } = form.elements;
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
      row.submissions ??= [];
      row.submissions.push({
        title: title.value.trim(),
        link: link.value.trim(),
        user: R.user.id,
        date: R.manilaDay(),
        approved: false,
      });
      save('Submitted for review');
      R.go('submissions');
    };
  };
  function renderLibrary(tab) {
    const bank = tab === 'bank';
    R.main.innerHTML =
      R.dataHeader(tab) +
      `<div id="drive-register"></div><section class="panel register library">
     <div class="library-head"><h2>${tabs[tab]}</h2><input type="search" aria-label="Search ${tabs[tab]}" placeholder="Search titles or projects…"></div>
     <div class="library-list"></div><div class="library-footer"></div></section>`;
    const search = R.main.querySelector('.library-head input');
    const list = R.main.querySelector('.library-list');
    const footer = R.main.querySelector('.library-footer');
    let page = 0;
    function draw() {
      const matches = [];
      for (const row of R.state.requests.filter(R.canViewRequest)) {
        for (const item of row.submissions || []) {
          if (item.approved !== bank || !googleLink(item.link)) continue;
          if (
            [item.title, row.title, name(row.owner), name(item.user)]
              .join(' ')
              .toLowerCase()
              .includes(search.value.trim().toLowerCase())
          )
            matches.push({ row, item });
        }
      }
      matches.reverse().sort((a, b) => b.item.date.localeCompare(a.item.date));
      const pages = Math.ceil(matches.length / 6);
      page = Math.max(0, Math.min(page, pages - 1));
      const slice = matches.slice(page * 6, page * 6 + 6);
      list.innerHTML =
        slice
          .map(
            ({ row, item }, index) => `<article class="resource">
       <div><h3>${esc(item.title)}</h3><p>${esc(row.title)} · ${name(row.owner)}</p><small>Submitted by ${name(item.user)} · ${format(item.date)}</small></div>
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
    if (R.user) R.main.querySelector('#reg-add').onclick = () => R.submitTo();
    R.refreshRequests = draw;
    draw();
    R.drive.mount();
  }
  for (const tab of ['submissions', 'bank']) R.views[tab] = () => renderLibrary(tab);
})();
