(() => {
  'use strict';
  const R = window.R;
  const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
  const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

  function dayLabel(time, compact = false) {
    const day = new Date(time).toDateString();
    const today = new Date();
    if (day === today.toDateString()) return compact ? clock.format(time) : 'Today';
    today.setDate(today.getDate() - 1);
    if (day === today.toDateString()) return 'Yesterday';
    return date.format(time);
  }

  const rooms = [
    { id: 'team', title: 'Regional Team', icon: 'users', unread: 0 },
    { id: 'travel', title: 'Field Visits', icon: 'map-pin', unread: 2 },
    { id: 'reports', title: 'Data & Reports', icon: 'files', unread: 1 },
    { id: 'events', title: 'Training & Events', icon: 'calendar-days', unread: 0 },
    { id: 'media', title: 'Publicity', icon: 'megaphone', unread: 0 },
  ];
  const messages = (R.state.messages ??= {
    team: [
      message('admin', 'Please send your unit highlights before Friday’s coordination meeting.', 1480),
      message('abh', 'Our team will share the Bukidnon field visit notes.', 1455),
      message('km', 'Could each unit include two photos with captions for the regional bulletin?', 80),
      message('iptbm', 'Yes, I’ll include photos from the technology transfer workshop.', 65),
      message('atbi', 'The incubator updates are in the shared folder now.', 28),
      message('admin', 'Thanks, everyone! Let’s review the draft together on Thursday.', 5),
    ],
    travel: [
      message('abh', 'Where do we meet for the field visit to Malaybalay?', 210),
      message('km', 'At the regional office, by the main gate.', 125),
      message('atbi', 'The van is booked for 6:30 AM. Please bring your travel orders.', 25),
    ],
    reports: [
      message('admin', 'Please use the revised template for this month’s report.', 1610),
      message('atbi', 'Do we count returning participants in the training totals?', 120),
      message('iptbm', 'Yes, but mark them as returning in the remarks column.', 55),
    ],
    events: [
      message('km', 'How many seats should we reserve for the mentoring session?', 1890),
      message('abh', 'We have 24 participants and two resource speakers.', 1720),
      message('km', 'Great, I’ve reserved a room for 30.', 1580),
    ],
    media: [
      message(
        'km',
        'The enterprise profile is ready for review. Could someone check the figures?',
        2880,
      ),
      message('abh', 'Checked against the latest sales report. All figures match.', 2600),
    ],
  });
  const receipts = (R.state.chatReads ??= {});
  const drafts = new Map();
  let active = rooms[0];

  function message(author, text, minutesAgo = 0) {
    return { author, text, time: Date.now() - minutesAgo * 60000 };
  }

  const member = (id) => R.users.find((user) => user.id === id);
  const reader = () => R.user?.id || 'guest';

  // Count unread messages separately for each reader, excluding their own posts.
  function unread(room) {
    const id = reader();
    return messages[room.id].slice(receipts[id][room.id]).filter((item) => item.author !== id).length;
  }
  for (const id of [...R.users.map((user) => user.id), 'guest']) {
    receipts[id] ??= Object.fromEntries(
      rooms.map((room) => [room.id, messages[room.id].length - room.unread]),
    );
  }

  function roomIcon(room) {
    return `<span class="chat-avatar chat-${room.id}">${R.icon(room.icon, 21)}</span>`;
  }

  function renderList(root, query = '') {
    const visible = rooms
      .filter((room) => room.title.toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a, b) => messages[b.id].at(-1).time - messages[a.id].at(-1).time);
    root.querySelector('.chat-rooms').innerHTML =
      visible
        .map((room) => {
          const last = messages[room.id].at(-1);
          const count = unread(room);
          const preview =
            last.author === R.user?.id ? 'You' : member(last.author).name.replace(/^Regional /, '');
          return `<button data-room="${room.id}" aria-current="${room === active}" class="chat-room">
        ${roomIcon(room)}
        <span class="chat-row"><strong>${room.title}</strong><time>${dayLabel(last.time, true)}</time></span>
        <span class="chat-row"><span>${preview}: ${R.esc(last.text)}</span>
          ${count ? `<b aria-label="${count} unread">${count}</b>` : ''}
        </span>
      </button>`;
        })
        .join('') || '<p>No conversations found.</p>';
  }

  function renderHistory(root, appendLatest = false) {
    const log = root.querySelector('.chat-log');
    const history = messages[active.id];
    const items = appendLatest ? history.slice(-1) : history;
    let previousDay = appendLatest ? dayLabel(history.at(-2).time) : null;
    const markup = items
      .map((item) => {
        const own = item.author === R.user?.id;
        const author = member(item.author);
        const day = dayLabel(item.time);
        const divider = previousDay === day ? '' : `<div class="chat-day">${day}</div>`;
        previousDay = day;
        return `${divider}<div class="chat-message ${own ? 'chat-own' : ''} ${appendLatest ? 'chat-new' : ''}">
        ${own ? '' : `<span aria-hidden="true" class="chat-avatar chat-${author.id}">${author.initials}</span>`}
        <div>
          <div class="chat-meta"><strong>${own ? 'You' : author.name}</strong><time>${clock.format(item.time)}</time></div>
          <p dir="auto">${R.esc(item.text)}</p>
        </div>
      </div>`;
      })
      .join('');
    log.insertAdjacentHTML('beforeend', markup);
    log.scrollTop = log.scrollHeight;
  }

  function bindComposer(root) {
    const form = root.querySelector('form');
    if (!form) {
      root.querySelector('.chat-login').onclick = () => R.login();
      return;
    }
    const author = R.user.id;
    const room = active.id;
    const key = author + ':' + room;
    const input = form.querySelector('textarea');
    input.value = drafts.get(key) || '';
    input.oninput = () => {
      drafts.set(key, input.value);
      form.querySelector('button').disabled = !input.value.trim();
      input.style.height = 'auto';
      input.style.height = input.scrollHeight + 2 + 'px';
    };
    input.oninput();
    input.onkeydown = (evt) => {
      if (evt.key === 'Enter' && !evt.shiftKey && !evt.isComposing) {
        evt.preventDefault();
        form.requestSubmit();
      }
    };
    form.onsubmit = (evt) => {
      evt.preventDefault();
      const text = input.value.trim();
      if (!form.isConnected || R.user?.id !== author || !member(author) || !text || text.length > 2000)
        return;
      messages[room].push(message(author, text));
      receipts[author][room] = messages[room].length;
      R.save();
      input.value = '';
      input.oninput();
      renderHistory(root, true);
      renderList(root, root.querySelector('input').value);
      input.focus();
    };
  }

  R.views.chat = () => {
    if (unread(active)) {
      receipts[reader()][active.id] = messages[active.id].length;
      R.save();
    }
    R.main.innerHTML = `
      <div class="page-head chat-heading"><h1>Chat</h1></div>
      <section class="panel chat-panel" aria-label="Team chat">
        <aside class="chat-sidebar">
          <h2>Conversations</h2>
          <label class="chat-search">${R.icon('search', 18)}
            <input type="search" placeholder="Search conversations" aria-label="Search conversations">
          </label>
          <div class="chat-rooms"></div>
        </aside>
        <div class="chat-thread">
          <div class="chat-title">
            <button class="icon-btn chat-back" aria-label="Back to conversations">${R.icon('arrow-left')}</button>
            ${roomIcon(active)}
            <div><h2>${active.title}</h2><p>${R.users.length} members</p></div>
          </div>
          <div class="chat-log" role="log" aria-label="Message history" tabindex="0"></div>
          ${
            R.user
              ? `
            <form class="chat-compose">
              <textarea rows="1" maxlength="2000" aria-label="Message" placeholder="Type a message…" enterkeyhint="send"></textarea>
              <button class="btn primary" type="submit" aria-label="Send message">${R.icon('send')}</button>
            </form>`
              : `
            <div class="chat-readonly">${R.icon('lock', 16)}<span>Sign in to send messages</span>
              <button class="btn primary chat-login">${R.icon('log-in', 17)} Sign in</button>
            </div>`
          }
        </div>
      </section>`;
    const root = R.main.querySelector('.chat-panel');
    const search = root.querySelector('input');
    renderList(root);
    bindComposer(root);
    renderHistory(root);
    search.oninput = () => renderList(root, search.value);
    root.querySelector('.chat-rooms').onclick = (evt) => {
      const button = evt.target.closest('[data-room]');
      if (!button) return;
      active = rooms.find((room) => room.id === button.dataset.room);
      R.views.chat();
      R.main.querySelector('.chat-log').focus({ preventScroll: true });
    };
    root.querySelector('.chat-back').onclick = () => {
      root.classList.add('chat-list-open');
      root.querySelector('[aria-current="true"]')?.focus({ preventScroll: true });
    };
  };
})();
