(() => {
  const key = 'raise-x-v1';
  const pad = (n) => String(n).padStart(2, '0');
  const users = [
    { id: 'admin', name: 'Superadmin', initials: 'SA' },
    ...['iptbm', 'abh', 'atbi', 'km'].map((id) => ({
      id,
      name: 'Regional ' + id.toUpperCase(),
      initials: id.slice(0, 2).toUpperCase(),
    })),
  ];
  const googleMode=window.RAISE_GOOGLE_AUTH===true;
  if(googleMode){for(const [id,name] of [['cmu-insti-iptbm','CMU Institutional IPTBM'],['cmu-insti-atbi','CMU Institutional ATBI'],['msu-naawan-iptbm','MSU NAAWAN-IPTBM'],['msu-naawan-atbi','MSU NAAWAN-ATBI'],['msu-iit-iptbm','MSU-IIT-IPTBM'],['ustp-claveria-iptbm','USTP-CLAVERIA IPTBM']])users.push({id,name,initials:name.includes('ATBI')?'AT':'IP'});}
  let state = {},
    user = null,
    toastTimer;
  try {
    state = JSON.parse(localStorage.getItem(key)) || {};
    if(googleMode)sessionStorage.removeItem('raise-user');
    else user = users.find((u) => u.id === sessionStorage.getItem('raise-user')) || null;
  } catch {
    /* allow in-memory sessions with storage disabled */
  }
  const dialog = document.querySelector('#modal');
  const R = (window.R = {
    main: document.querySelector('#main'),
    views: {},
    state,
    users,
    user,
    isAdmin: () => R.user?.id === 'admin' && (!googleMode||R.user.role==='superadmin'),
    canEdit: (owner) => !!R.user && (R.isAdmin() || (R.user.id === owner && (!googleMode||R.user.role==='editor'))),
    setUser(account) {
      if(googleMode)return false;
      if (R.drive && !R.drive.disconnect()) return false;
      R.user = account;
      try {
        if (account) sessionStorage.setItem('raise-user', account.id);
        else sessionStorage.removeItem('raise-user');
      } catch {}
      R.close();
      R.render();
      return true;
    },
    save() {
      try {
        localStorage.setItem(
          key,
          JSON.stringify(R.drive?.connected ? { ...state, requests: R.drive.localRequests } : state),
        );
        return true;
      } catch {
        R.toast('Storage unavailable. Changes may only last on this page.');
        return false;
      }
    },
    esc: (value) =>
      String(value ?? '').replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
      ),
    icon: (name, size = 20) =>
      `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${window.raiseIcons[name] || ''}</svg>`,
    today: new Date(new Date().setHours(0, 0, 0, 0)),
    addDays(date, n) {
      const d = new Date(date);
      d.setDate(d.getDate() + n);
      return d;
    },
    dateKey: (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-'),
    format(date, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
      const d =
        typeof date === 'string' && date.length === 10 ? new Date(date + 'T00:00:00') : new Date(date);
      return new Intl.DateTimeFormat('en-US', options).format(d);
    },
    modal(title, body, width = 490) {
      dialog.style.width = width + 'px';
      dialog.innerHTML = `<div class="modal-top"><h2 id="modal-title">${R.esc(title)}</h2><button class="icon-btn" aria-label="Close dialog">${R.icon('x')}</button></div><div class="modal-body">${body}</div>`;
      dialog.querySelector('button').onclick = R.close;
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      return dialog;
    },
    close: () => dialog.close(),
    toast(message) {
      const t = document.querySelector('#toast');
      t.textContent = message;
      t.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
    },
  });
  dialog.addEventListener('click', (e) => {
    const b = dialog.getBoundingClientRect();
    if (
      e.target === dialog &&
      (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
    )
      R.close();
  });
})();
