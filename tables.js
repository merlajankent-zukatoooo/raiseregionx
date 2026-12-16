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
    ['Memorandum', 'Department of Agriculture X', 'Enterprise assessment schedule', 'Ramon Te'],
    ['Letter', 'Central Mindanao University', 'Incubator site visit', 'Leo Cruz'],
    ['Invitation', 'Bukidnon State University', 'Research communication forum', 'Pia Tan'],
    ['Memorandum', 'RAISE Secretariat', 'Patent mapping workshop', 'Eric Sy'],
    ['Letter', 'DTI Misamis Oriental', 'Regional trade fair', 'Ella Lim'],
    ['Invitation', 'USTP', 'Startup mentoring clinic', 'Ian Lee'],
    ['Memorandum', 'DOST-PCAARRD', 'Reporting guidelines', 'Rita Yu'],
  ];

  const { esc, icon, format } = R;
  const teams = R.users.filter((u) => u.id !== 'admin');
  const userName = (id) => R.users.find((u) => u.id === id)?.name;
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
    link: 'https://drive.google.com/drive/u/0/search?q=' + encodeURIComponent(title),
    status: i === 6 || i === 7 ? 'Closed' : 'Open',
  })));
  const letters = (R.state.communications ??= letterSamples.map(([type, from, subject, name], i) => {
    const date = day(-i);
    const logged = ['08:30', '11:05', '14:15', '09:50'][i % 4];
    return {
      id: i + 1,
      owner: ownerAt(i),
      type,
      from,
      subject,
      logged,
      date,
      control: 'RX-' + date.slice(0, 4) + '-0' + (46 - i),
      mode: i % 3 ? 'Email' : 'Courier',
      activity: day(10 - i),
      confirm: day(8 - i),
      contact: name + ' • ' + name.toLowerCase().replace(' ', '.') + '@example.org',
      to: userName(ownerAt(i)),
      received: date + 'T' + logged,
      status: i < 5 ? 'Awaiting action' : 'Completed',
      action: ['Confirmed booth booking', 'Assigned two mentors', 'Circulated to team'][i - 5] || '',
      acted: i < 5 ? '' : day(1 - i) + 'T11:00',
    };
  }));
  R.openCount = () => requests.filter((r) => r.status === 'Open').length;
  R.awaitingCount = () => letters.filter((r) => r.status === 'Awaiting action').length;

  // One schema drives the table headers, detail view and edit forms.
  const fields = {
    requests: [
      ['id', 'No.'],
      ['title', 'Title / Description'],
      ['link', 'Google Link', 'url'],
      ['owner', 'Focal Person'],
      ['date', 'Date Added', 'date'],
      ['notes', 'Notes/Remarks', 'textarea'],
    ],
    communications: [
      ['id', 'No.'],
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
      ['received', 'Timestamp', 'datetime-local'],
      ['action', 'Actions Taken', 'textarea'],
      ['acted', 'Timestamp', 'datetime-local'],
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
    const name = (row) => (isRequest ? row.title : row.subject);
    const statuses = isRequest ? ['Open', 'Closed'] : ['Awaiting action', 'Completed'];
    const columns = fields[key];

    function value(row, [field, label, type]) {
      const v = row[field];
      switch (field) {
        case 'owner':
          return esc(userName(row.owner));
        case 'logged':
          return time(row.date, v);
        case 'link':
          return validLink(v)
            ? `<a class="reg-link" href="${esc(v)}" target="_blank" rel="noopener noreferrer">Google Drive ${icon('external-link', 14)}</a>`
            : '—';
        case 'scan':
          return `<div class="reg-attachment">
          ${v ? `<button class="reg-link" data-op="download">${icon('download', 15)} ${esc(v.name)}</button>` : ''}
          ${R.canEdit(row.owner) ? `<label class="reg-upload">${icon('upload', 15)} ${v ? 'Replace' : 'Upload'}<input type="file" aria-label="Upload scanned copy for ${esc(name(row))}"></label>` : v ? '' : '—'}
          </div>`;
      }
      if (!v) return '—';
      if (type === 'date') return format(v);
      if (type === 'datetime-local') return format(new Date(v)) + ' · ' + time(...v.split('T'));
      return esc(v);
    }

    function tableRow(row) {
      const manage = R.canEdit(row.owner);
      const cells = columns
        .map((col) => {
          const [field, label] = col;
          const main = field === 'title' || field === 'subject';
          const text = main
            ? `
          <button class="reg-title" data-op="detail">${esc(name(row))}</button>
          ${row.description ? `<p>${esc(row.description)}</p>` : ''}
          <span class="reg-tag ${row.status === statuses[1] ? 'done' : ''}">${esc(row.status)}</span>
          ${row.pending ? '<span class="reg-tag pending">Pending deletion</span>' : ''}`
            : value(row, col);
          return `<td class="col-${field}" data-label="${label}">${text}</td>`;
        })
        .join('');
      return `<tr data-id="${row.id}">${cells}<td class="col-buttons">
        ${actionButton('detail', 'View details', 'eye')}
        ${manage ? actionButton('edit', 'Edit ' + item, 'pencil') : ''}
        ${manage && !row.pending ? actionButton('delete', 'Request deletion', 'trash-2') : ''}
        ${row.pending && R.isAdmin() ? actionButton('review', 'Review deletion', 'check') : ''}
        </td></tr>`;
    }

    R.views[key] = () => {
      const statusesList = [...statuses, 'Pending deletion'];
      R.main.innerHTML = `
        <div class="page-head">
          <div><h1>${title}</h1><p>${isRequest ? 'Track submissions and updates from each focal person.' : 'Monitor correspondence, scanned documents and follow-up actions.'}</p></div>
          ${R.user ? `<button class="btn primary" id="reg-add">${icon('plus', 18)} Add ${item}</button>` : ''}
        </div>
        <section class="panel register">
          <div class="reg-filters">
            <label>${icon('search', 18)}<input type="search" aria-label="Search ${title}" placeholder="Search ${title.toLowerCase()}…"></label>
            <select aria-label="Filter by focal person"><option value="">All focal persons</option>${options(owners)}</select>
            <select aria-label="Filter by status"><option value="">All statuses</option>${options(statusesList.map((s) => [s, s]))}</select>
            <div class="reg-scroll-buttons">
              ${actionButton('left', 'Scroll left', 'chevron-left')}${actionButton('right', 'Scroll right', 'chevron-right')}
            </div>
          </div>
          <div class="reg-scroll" tabindex="0" role="region" aria-label="${title}">
            <table><thead><tr>${columns.map(([field, label]) => `<th class="col-${field}" scope="col">${label}</th>`).join('')}<th class="col-buttons" scope="col">Actions</th></tr></thead>
            <tbody></tbody></table>
          </div>
          <div class="reg-count" role="status"></div>
        </section>`;
      const panel = R.main.querySelector('.register');
      const scroller = panel.querySelector('.reg-scroll');
      const [owner, status] = panel.querySelectorAll('select');
      if (R.reviewPending === key) {
        status.value = 'Pending deletion';
        R.reviewPending = null;
      }
      const search = panel.querySelector('input');
      const arrows = panel.querySelector('.reg-scroll-buttons');
      const updateScroll = () => {
        const overflow = scroller.scrollWidth - scroller.clientWidth;
        arrows.hidden = overflow < 2;
        arrows.firstElementChild.disabled = scroller.scrollLeft < 1;
        arrows.lastElementChild.disabled = scroller.scrollLeft >= overflow - 1;
      };
      function refresh() {
        const q = search.value.trim().toLowerCase();
        const filtered = rows.filter(
          (row) =>
            (!owner.value || owner.value === row.owner) &&
            (!status.value ||
              (status.value === 'Pending deletion' ? row.pending : status.value === row.status)) &&
            [userName(row.owner), row.scan?.name, ...Object.values(row)]
              .join(' ')
              .toLowerCase()
              .includes(q),
        );
        panel.querySelector('tbody').innerHTML = filtered.map(tableRow).join('');
        panel.querySelector('.reg-count').textContent = filtered.length
          ? `Showing ${filtered.length} of ${rows.length} ${item}${rows.length === 1 ? '' : 's'}`
          : 'No matching records';
        updateScroll();
      }
      search.oninput = owner.onchange = status.onchange = refresh;
      scroller.onscroll = updateScroll;
      const resize = new ResizeObserver(() => {
        if (panel.isConnected) updateScroll();
        else resize.disconnect();
      });
      resize.observe(scroller);
      arrows.onclick = (e) => {
        const btn = e.target.closest('button');
        if (btn)
          scroller.scrollBy({ left: (btn.dataset.op === 'left' ? -1 : 1) * scroller.clientWidth * 0.6 });
      };

      function bindRows(container) {
        const rowOf = (el) => rows.find((row) => row.id === Number(el.closest('[data-id]')?.dataset.id));
        container.onclick = (e) => {
          const btn = e.target.closest('[data-op]');
          const row = btn && rowOf(btn);
          if (!row) return;
          switch (btn.dataset.op) {
            case 'detail':
              detail(row);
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
        container.onchange = (e) => {
          if (e.target.type === 'file' && e.target.files.length) upload(rowOf(e.target), e.target);
        };
      }
      bindRows(scroller);
      const add = R.main.querySelector('#reg-add');
      if (add) add.onclick = () => edit();
      refresh();

      function detail(row) {
        const canManage = R.canEdit(row.owner);
        const dialog = R.modal(
          name(row),
          `<div class="reg-detail" data-id="${row.id}">
          <span class="reg-tag">${esc(row.status)}</span>
          ${row.pending ? `<p class="reg-purpose">Pending deletion · ${esc(row.pending.reason)}</p>` : ''}
          <dl>${columns.map((col) => `<dt>${col[1]}</dt><dd>${value(row, col)}</dd>`).join('')}
          ${row.description ? `<dt>Description</dt><dd>${esc(row.description)}</dd>` : ''}</dl>
          ${
            canManage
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

      function edit(row) {
        if (!R.user || (row && !R.canEdit(row.owner))) return;
        const now = new Date();
        const clock = now.toTimeString().slice(0, 5);
        const obj = row || {
          date: R.dateKey(now),
          logged: clock,
          received: R.dateKey(now) + 'T' + clock,
          owner: R.isAdmin() ? teams[0].id : R.user.id,
          status: statuses[0],
        };
        const formFields = [
          ['owner', 'Focal Person'],
          ['status', 'Status'],
          ...columns.filter(([f]) => !['id', 'scan', 'owner'].includes(f)),
        ];
        if (isRequest) {
          formFields[2] = ['title', 'Title'];
          formFields.splice(3, 0, ['description', 'Description', 'textarea']);
        }
        const renderField = ([field, label, type = 'text']) => {
          if (field === 'owner' || field === 'status') {
            const choices = field === 'owner' ? owners : statuses.map((s) => [s, s]);
            return `<label>${label}<select name="${field}" ${field === 'owner' && !R.isAdmin() ? 'disabled' : ''}>
              ${options(choices, obj[field])}</select></label>`;
          }
          const optional = [
            'description',
            'notes',
            'activity',
            'contact',
            'confirm',
            'received',
            'action',
            'acted',
          ].includes(field);
          const attr = `name="${field}" ${optional ? '' : 'required'}`;
          const full = ['title', 'subject', 'link', 'contact'].includes(field) || type === 'textarea';
          const val = esc(obj[field] || '');
          const prompt =
            field === 'received' ? 'Received timestamp' : field === 'acted' ? 'Action timestamp' : label;
          return `<label ${full ? 'class="reg-wide"' : ''}>${prompt}${optional ? ' (optional)' : ''}
            ${
              type === 'textarea'
                ? `<textarea ${attr} maxlength="1200" rows="2">${val}</textarea>`
                : `<input type="${type}" ${attr} value="${val}" maxlength="300">`
            }</label>`;
        };
        const dialog = R.modal(
          (row ? 'Edit ' : 'Add ') + item,
          `
          <form class="reg-form">${formFields.map(renderField).join('')}
            <div class="reg-actions reg-wide">
              <button type="button" class="btn">Cancel</button>
              <button class="btn primary">${row ? 'Save changes' : 'Add ' + item}</button>
            </div>
          </form>`,
          670,
        );
        const form = dialog.querySelector('.reg-form');
        form.querySelector('[type=button]').onclick = () => R.close();
        form.oninput = (e) => e.target.setCustomValidity('');
        form.onsubmit = (e) => {
          e.preventDefault();
          if (!R.user || (row && (!rows.includes(row) || !R.canEdit(row.owner)))) return;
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
          if (
            !form.reportValidity() ||
            !teams.some((u) => u.id === data.owner) ||
            !R.canEdit(data.owner) ||
            !statuses.includes(data.status)
          )
            return;
          if (row) Object.assign(row, data);
          else {
            rows.unshift({ id: Math.max(0, ...rows.map((r) => r.id)) + 1, ...data });
            search.value = status.value = owner.value = '';
          }
          finish(row ? 'Changes saved' : 'Record added');
        };
      }

      function deletion(row) {
        if (!R.canEdit(row.owner)) return;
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
          if (!R.isAdmin() || row.pending !== pending) return;
          delete row.pending;
          finish('Deletion declined');
        };
        form.oninput = (e) => e.target.setCustomValidity('');
        form.onsubmit = (e) => {
          e.preventDefault();
          if (!rows.includes(row) || !R.canEdit(row.owner) || row.pending !== pending) return;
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
        refresh();
        if (saved) R.toast(message);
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
          row.scan = { id, name: file.name };
          if (!R.save()) {
            row.scan = previous;
            await scans('delete', id);
            return;
          }
          refresh();
          if (input.isConnected) detail(row);
          R.toast('Scanned copy attached');
          if (previous) await scans('delete', previous.id);
        } catch {
          R.toast('Could not update local file storage.');
        } finally {
          input.disabled = false;
        }
      }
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
