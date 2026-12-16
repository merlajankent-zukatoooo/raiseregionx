(() => {
  'use strict';
  const R = window.R;
  const { icon, esc } = R;
  const rows = R.state.requests;
  const folder = 'https://drive.google.com/drive/folders/1AqcqVqkVDENY8TAihe4WNWZPX1x1p9b6';
  const guide = 'https://github.com/merlajankent-zukatoooo/raiseregionx/blob/main/drive/README.md';
  const errors = {
    unauthorized: 'Check your access key and signed-in account.',
    conflict: 'Another user updated the sheet. Review your changes before reloading.',
    forbidden: 'Your project cannot make this change.',
    outdated: 'Update the Apps Script web app using the setup guide to enable deadlines.',
    invalid: 'The register contains invalid data. Check the fields and dates.',
    unavailable: 'Could not reach the register. Check the deployment URL and connection.',
  };

  // The credentials and shared rows only exist in the current page's memory.
  let session = null;
  let busy = false;
  let error = '';
  let pending = '';
  function validRows(records) {
    const projects = R.dataProjects.map((u) => u.id);
    return (
      Array.isArray(records) &&
      records.every(
        (row) =>
          row &&
          Number.isSafeInteger(row.id) &&
          row.id > 0 &&
          projects.includes(row.owner) &&
          ['title', 'description', 'link', 'notes', 'date'].every((k) => typeof row[k] === 'string') &&
          /^\d{4}-\d\d-\d\d$/.test(row.date) &&
          Number.isFinite(Date.parse(row.date)) &&
          ['Open', 'Closed'].includes(row.status) &&
          (!row.pending ||
            (typeof row.pending.reason === 'string' &&
              [...projects, 'admin'].includes(row.pending.user))),
      ) &&
      new Set(records.map((row) => row.id)).size === records.length
    );
  }
  async function exchange(connection, action) {
    const { url, key, user, version } = connection;
    const payload = { action, key, user };
    if (action === 'write') Object.assign(payload, { version, rows });
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('unavailable');
    const result = await response.json();
    if (!result.ok) throw new Error(result.error);
    if (result.schema !== 2 || !Number.isSafeInteger(result.nextId)) throw new Error('outdated');
    if (typeof result.version !== 'string' || !result.version || !validRows(result.rows))
      throw new Error('invalid');
    return result;
  }
  function replaceRows(next) {
    rows.length = 0;
    for (const row of next) rows.push(row);
    if (document.querySelector('#drive-register')) R.refreshRequests();
    else if (document.querySelector('.overview')) R.views.home();
    R.refreshTools();
  }
  function messageFor(err) {
    return Object.hasOwn(errors, err.message) ? errors[err.message] : errors.unavailable;
  }
  function connect() {
    if (!R.user || session) return;
    const account = R.user;
    const dialog = R.modal(
      'Connect to Google Drive',
      `
      <form class="drive-form">
        <p>Open the shared Data Requests sheet as <strong>${account.name}</strong>. Your local demo records will stay separate.</p>
        <label>Apps Script web app URL
          <input required name="endpoint" type="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off">
        </label>
        <label>Access key for ${account.name}
          <input required name="access" type="password" autocomplete="off" placeholder="Register key from your administrator">
        </label>
        <p>Access ends when you reload the page, switch accounts or sign out.</p>
        <div class="drive-links">
          <a href="${folder}" target="_blank" rel="noopener noreferrer">Drive folder ${icon('external-link', 14)}</a>
          <a href="${guide}" target="_blank" rel="noopener noreferrer">Setup guide ${icon('external-link', 14)}</a>
        </div>
        <div role="alert"></div>
        <button class="btn primary" type="submit">${icon('cloud', 18)} Connect</button>
      </form>`,
    );
    const form = dialog.querySelector('form');
    const alert = form.querySelector('[role=alert]');
    const button = form.querySelector('button');
    const access = form.elements.access;
    // A dismissed login must not complete in the background.
    let cancelled = false;
    dialog.addEventListener(
      'close',
      () => {
        cancelled = true;
        access.value = '';
      },
      { once: true },
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      const url = form.elements.endpoint.value.trim();
      const key = access.value.trim();
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
        alert.textContent = 'Use the deployed script.google.com web app URL ending in /exec.';
        return;
      }
      if (!/^[0-9a-f]{64}$/i.test(key)) {
        alert.textContent = 'Enter your 64-character register access key.';
        return;
      }
      const connection = { url, key, user: account.id };
      alert.textContent = '';
      button.disabled = true;
      button.textContent = 'Connecting…';
      try {
        const result = await exchange(connection, 'read');
        if (cancelled || !dialog.open || !form.isConnected || account !== R.user) return;
        session = { ...connection, nextId: result.nextId, version: result.version, groupedProjects: result.groupedProjects === true, local: rows.slice() };
        access.value = '';
        R.close();
        replaceRows(result.rows);
        R.render();
        R.toast('Connected to the shared register');
      } catch (err) {
        alert.textContent = messageFor(err);
        button.disabled = false;
        button.textContent = 'Connect';
      }
    };
  }

  function discardAllowed() {
    return (
      !pending || confirm('Your changes have not been confirmed by Drive. Discard the unsaved copy?')
    );
  }
  function disconnect() {
    if (!session) return true;
    if (!discardAllowed()) return false;
    const local = session.local;
    session = null;
    busy = false;
    pending = '';
    error = '';
    replaceRows(local);
    return true;
  }
  async function sync(action) {
    if (!session || busy || session.user !== R.user?.id) return;
    if (action === 'read' && !discardAllowed()) return;
    const active = session;
    busy = true;
    error = '';
    mount();
    try {
      const result = await exchange(active, action);
      if (session !== active) return;
      session.version = result.version;
      session.nextId = result.nextId;
      session.groupedProjects = result.groupedProjects === true;
      const message = action === 'write' ? pending : 'Shared register refreshed';
      pending = '';
      replaceRows(result.rows);
      R.toast(message);
    } catch (err) {
      if (session !== active) return;
      error = messageFor(err);
      R.toast(pending ? 'Drive save unconfirmed. Check Data Requests.' : error);
    } finally {
      if (session === active) {
        busy = false;
        mount();
      }
    }
  }
  function mount() {
    const bar = document.querySelector('#drive-register');
    if (!bar || !R.user) return;
    const locked = busy || !!pending;
    R.main.querySelector('.register').inert = locked;
    R.main.querySelector('#reg-add').disabled = locked;
    bar.className = 'drive-bar';
    if (!session) {
      bar.innerHTML = `<span>${icon('database', 16)} Local demo</span><button>${icon('cloud', 17)} Connect Google Drive</button>`;
      bar.querySelector('button').onclick = connect;
      return;
    }
    const label = busy
      ? pending
        ? 'Saving…'
        : 'Refreshing…'
      : pending
        ? 'Save unconfirmed'
        : 'Shared register';
    bar.innerHTML = `
      <span role="status">${icon(error ? 'cloud-off' : 'cloud-check', 17)} ${label}</span>
      <div class="drive-links">
        ${pending ? `<button data-retry ${busy ? 'disabled' : ''}>Retry save</button>` : ''}
        <button data-read ${busy ? 'disabled' : ''}>${icon('refresh-cw', 15)} ${pending ? 'Reload' : 'Refresh'}</button>
        <button data-stop ${busy ? 'disabled' : ''}>Disconnect</button>
      </div>
      ${error ? `<p role="alert">${esc(error)} ${pending ? 'Reload to discard your local change.' : ''}</p>` : ''}`;
    bar.querySelector('[data-read]').onclick = () => sync('read');
    bar.querySelector('[data-stop]').onclick = () => {
      if (disconnect()) R.render();
    };
    if (pending) bar.querySelector('[data-retry]').onclick = () => sync('write');
  }
  window.addEventListener('beforeunload', (e) => {
    if (pending) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  R.drive = {
    mount,
    disconnect,
    get nextId() {
      return session?.nextId;
    },
    get groupedProjects() { return session?.groupedProjects === true; },
    get connected() {
      return !!session;
    },
    get localRequests() {
      return session?.local || rows;
    },
    changed(message) {
      if (!session) return;
      pending = message || 'Saved to Drive';
      sync('write');
    },
  };
})();
