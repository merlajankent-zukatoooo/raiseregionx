(() => {
  'use strict';
  const R = window.R;
  const { esc, icon, addDays, dateKey, format } = R;
  const types = { meeting: 'Meeting', workshop: 'Workshop', visit: 'Field visit' };
  const monday = (day) => addDays(day, -((day.getDay() + 6) % 7));
  const localDay = (key) => new Date(key + 'T00:00:00');
  const fullDate = (day) =>
    format(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const shortDay = (day) => format(day, { weekday: 'short', day: 'numeric', month: 'short' });
  const timeLabel = (clock) =>
    new Date('2000-01-01T' + clock).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  let selected = R.today;

  // Anchor sample dates to this week, retaining edits when navigating or reloading.
  const samples = [
    [
      -10,
      '10:00',
      'Technology transfer roundtable',
      'meeting',
      'iptbm',
      'DOST Region X',
      '',
      'Discuss licensing terms for university technologies.',
    ],
    [
      -5,
      '08:30',
      'Enterprise assessment',
      'visit',
      'abh',
      'Manolo Fortich',
      'Ramon Te',
      'Review production records with the local growers’ association.',
    ],
    [
      0,
      '09:00',
      'Regional coordination meeting',
      'meeting',
      'km',
      'RAISE Conference Room',
      '',
      'Review milestones and confirm partner commitments for the week.',
    ],
    [
      1,
      '13:30',
      'Patent mapping workshop',
      'workshop',
      'iptbm',
      'USTP, Cagayan de Oro',
      '',
      'Bring a list of technologies and recent disclosure forms.',
    ],
    [
      2,
      '08:00',
      'Incubator site visit',
      'visit',
      'atbi',
      'CMU, Bukidnon',
      'Liza Santos',
      'Walk through the pilot processing facility and meet the incubatees.',
    ],
    [
      3,
      '10:00',
      'Enterprise mentoring clinic',
      'workshop',
      'abh',
      'MSU-IIT, Iligan City',
      'Marco Reyes',
      'Review pricing strategies and product packaging with partner enterprises.',
    ],
    [
      4,
      '14:00',
      'Project progress review',
      'meeting',
      'km',
      'Online via Google Meet',
      '',
      'Consolidate updates from all four focal teams.',
    ],
    [
      5,
      '09:30',
      'Farmers’ market field visit',
      'visit',
      'abh',
      'Malaybalay City',
      'Ana Cruz',
      'Gather feedback on product displays and market demand.',
    ],
    [
      7,
      '10:00',
      'Partner onboarding',
      'meeting',
      'atbi',
      'RAISE Conference Room',
      '',
      'Welcome new incubatees and assign mentors.',
    ],
    [
      10,
      '09:00',
      'Research communication forum',
      'workshop',
      'km',
      'Bukidnon State University',
      'Ana Cruz',
      'Practice translating research findings into accessible stories.',
    ],
    [
      15,
      '13:00',
      'IP portfolio review',
      'meeting',
      'iptbm',
      'Online via Google Meet',
      '',
      'Review upcoming patent filing deadlines.',
    ],
    [
      22,
      '10:30',
      'Prototype assessment',
      'visit',
      'atbi',
      'CMU, Bukidnon',
      'Liza Santos',
      'Review pilot manufacturing trials.',
    ],
  ];
  const events = (R.state.activities ??= []);
  const weekKey = dateKey(monday(R.today));
  if (R.state.sampleWeek !== weekKey) {
    for (const [offset, clock, title, type, owner, location, traveler, notes] of samples) {
      const date = dateKey(addDays(monday(R.today), offset));
      const id = 'sample-' + date;
      if (!events.some((e) => e.id === id)) {
        events.push({
          id,
          date,
          clock,
          time: timeLabel(clock),
          title,
          type,
          owner,
          location,
          traveler,
          notes,
        });
      }
    }
    R.state.sampleWeek = weekKey;
    R.save();
  }

  function weekEvents(day = R.today) {
    const start = monday(day);
    const from = dateKey(start),
      to = dateKey(addDays(start, 6));
    return events
      .filter((e) => e.date >= from && e.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date) || a.clock.localeCompare(b.clock));
  }
  R.weekEvents = weekEvents;

  function editActivity(event) {
    if (!R.user || (event && !R.canEdit(event.owner))) return;
    const owner = event?.owner || R.user.id;
    const options = (items, current) =>
      Object.entries(items)
        .map(
          ([id, name]) =>
            `<option value="${id}" ${id === current ? 'selected' : ''}>${esc(name)}</option>`,
        )
        .join('');
    const owners = Object.fromEntries(
      R.users.filter((user) => R.canEdit(user.id)).map((user) => [user.id, user.name]),
    );
    const modal = R.modal(
      event ? 'Edit activity' : 'Add activity',
      `
      <form class="act-form">
        <label>Activity title<input name="title" required pattern=".*\\S.*" maxlength="100" value="${esc(event?.title || '')}"></label>
        <div class="act-fields">
          <label>Date<input name="date" type="date" required min="1900-01-01" max="9999-12-31" value="${event?.date || dateKey(selected)}"></label>
          <label>Start time<input name="clock" type="time" required value="${event?.clock || '09:00'}"></label>
          <label>Activity type<select name="type">${options(types, event?.type)}</select></label>
          <label>Focal person<select name="owner">${options(owners, owner)}</select></label>
        </div>
        <label>Location<input name="location" required pattern=".*\\S.*" maxlength="100" value="${esc(event?.location || '')}"></label>
        <label>Traveling staff member (optional)<input name="traveler" maxlength="70" value="${esc(event?.traveler || '')}"></label>
        <label>Notes (optional)<textarea name="notes" maxlength="800" rows="2">${esc(event?.notes || '')}</textarea></label>
        <button class="btn primary" type="submit">${event ? 'Save changes' : 'Add activity'}</button>
      </form>`,
      530,
    );
    modal.querySelector('.act-form').onsubmit = (action) => {
      action.preventDefault();
      const data = Object.fromEntries(new FormData(action.target));
      if (!R.user || (event && !R.canEdit(event.owner)) || !R.canEdit(data.owner) || !owners[data.owner])
        return;
      for (const key of Object.keys(data)) data[key] = data[key].trim();
      if (!data.title || !data.location || !Object.hasOwn(types, data.type)) return;
      data.time = timeLabel(data.clock);
      if (event) Object.assign(event, data);
      else events.push({ ...data, id: 'activity-' + Date.now() });
      selected = localDay(data.date);
      R.save();
      R.close();
      R.render();
      R.toast(event ? 'Activity updated' : 'Activity added');
    };
  }

  function typeTag(type) {
    return `<span class="act-type act-${type}">${types[type] || 'Travel'}</span>`;
  }

  R.eventDetail = (event) => {
    const owner = R.users.find((user) => user.id === event.owner);
    const canEdit = R.canEdit(event.owner);
    const modal = R.modal(
      'Activity details',
      `
      <div class="act-detail">
        ${typeTag(event.type)}
        <h3>${esc(event.title)}</h3>
        <p>${icon('calendar-days', 18)} ${fullDate(event.date)} · ${event.time}</p>
        <p>${icon('map-pin', 18)} ${esc(event.location)}</p>
        <p>${icon('user', 18)} ${esc(owner.name)}</p>
        ${event.traveler ? `<p class="act-travel">${icon('plane', 18)} Traveling · ${esc(event.traveler)}</p>` : ''}
        ${event.notes ? `<div>${esc(event.notes)}</div>` : ''}
        ${canEdit ? `<button class="btn primary">${icon('pencil', 16)} Edit activity</button>` : ''}
      </div>`,
    );
    if (canEdit) modal.querySelector('.act-detail button').onclick = () => editActivity(event);
  };

  const controls = (unit) =>
    ['Previous', 'Next']
      .map(
        (direction, i) =>
          `<button class="icon-btn" aria-label="${direction} ${unit}" data-step="${unit}" data-dir="${i ? 1 : -1}">${icon(i ? 'chevron-right' : 'chevron-left', 18)}</button>`,
      )
      .join('');

  function monthGrid() {
    const first = new Date(selected.getFullYear(), selected.getMonth(), 1);
    const last = new Date(selected.getFullYear(), selected.getMonth() + 1, 0);
    const start = monday(first);
    const end = addDays(monday(last), 6);
    const weekStart = dateKey(monday(selected));
    let cells = '';
    for (let day = start; day <= end; day = addDays(day, 1)) {
      const key = dateKey(day);
      const items = events.filter((e) => e.date === key);
      const active = key === dateKey(selected);
      const classes = [
        'act-day',
        day.getMonth() === first.getMonth() ? '' : 'is-out',
        dateKey(monday(day)) === weekStart ? 'is-week' : '',
      ].join(' ');
      const markers = [...new Set(items.map((e) => e.type))];
      if (items.some((e) => e.traveler)) markers.push('travel');
      cells += `<button class="${classes}" data-day="${key}" aria-pressed="${active}" tabindex="${active ? 0 : -1}"
        ${key === dateKey(R.today) ? 'aria-current="date"' : ''}
        aria-label="${fullDate(day)}, ${items.length} ${items.length === 1 ? 'activity' : 'activities'}">
          <span class="act-date">${day.getDate()}</span>
          <span class="act-markers" aria-hidden="true">${markers
            .map(
              (type) =>
                `<span class="act-marker act-${type}">${type === 'travel' ? icon('plane', 13) : types[type]}</span>`,
            )
            .join('')}</span>
        </button>`;
    }
    return `<div class="act-toolbar">
        <h2>${format(first, { month: 'long', year: 'numeric' })}</h2>
        <div class="act-controls"><button class="btn" data-today>Today</button>${controls('month')}</div>
      </div>
      <div class="act-grid">
        ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="act-weekday">${d}</div>`).join('')}
        ${cells}
      </div>
      <div class="act-legend">${[...Object.keys(types), 'travel'].map(typeTag).join('')}</div>`;
  }

  function eventRow(e) {
    return `<button class="act-event act-${e.type}" data-event="${e.id}">
      <span class="act-stamp">${format(e.date, { weekday: 'short' })}<b>${localDay(e.date).getDate()}</b></span>
      <span class="act-copy"><strong>${esc(e.title)}</strong>
        <span>${e.time} · ${esc(e.location)}</span>
      </span>${icon('chevron-right', 16)}
    </button>`;
  }

  function weeklyPanel(week) {
    const start = monday(selected),
      end = addDays(start, 6);
    const travelers = week.filter((e) => e.traveler);
    const travelerCount = new Set(travelers.map((e) => e.traveler)).size;
    return `<section class="panel">
      <div class="act-toolbar">
        <h2>${format(start, { month: 'short', day: 'numeric' })} – ${format(end)}</h2>
        <div class="act-controls">${controls('week')}</div>
      </div>
      <p class="act-summary">${week.length} ${week.length === 1 ? 'activity' : 'activities'} this week · ${travelerCount} ${travelerCount === 1 ? 'person' : 'people'} traveling</p>
      ${week.map(eventRow).join('') || '<p class="act-empty">No activities scheduled this week.</p>'}
    </section>
    <section class="panel">
      <div class="act-toolbar"><h2>${icon('plane', 20)} Traveling this week</h2></div>
      ${
        travelers
          .map(
            (e) => `<button class="act-person" data-event="${e.id}">
        <span class="act-copy"><strong>${esc(e.traveler)}</strong><span>${esc(e.location)}</span></span>
        <span>${shortDay(e.date)}</span>
      </button>`,
          )
          .join('') || '<p class="act-empty">No travel planned this week.</p>'
      }
    </section>`;
  }

  R.views.activities = () => {
    R.main.innerHTML = `<div class="page-head"><div><h1>Activities</h1><p>Regional calendar and team travel</p></div>
      ${R.user ? `<button class="btn primary" data-add>${icon('plus', 18)} Add activity</button>` : ''}</div>
      <div class="act-layout"></div>`;
    const layout = R.main.querySelector('.act-layout');
    const add = R.main.querySelector('[data-add]');
    if (add) add.onclick = () => editActivity();
    function draw(focus) {
      const week = weekEvents(selected);
      const day = week.filter((e) => e.date === dateKey(selected));
      layout.innerHTML = `<section class="panel act-month">
          ${monthGrid()}
          <h3 class="act-selected" aria-live="polite">${fullDate(selected)}</h3>
          ${day.map(eventRow).join('') || '<p class="act-empty">No activities on this day.</p>'}
        </section>
        <div class="act-side">${weeklyPanel(week)}</div>`;
      if (focus) layout.querySelector(focus)?.focus({ preventScroll: true });
    }
    draw();
    layout.onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const { step, dir, day, event: id } = button.dataset;
      if (id) return R.eventDetail(events.find((e) => e.id === id));
      if (day) selected = localDay(day);
      else if (step === 'week') selected = addDays(selected, Number(dir) * 7);
      else if (step === 'month')
        selected = new Date(selected.getFullYear(), selected.getMonth() + Number(dir), 1);
      else selected = R.today;
      draw(
        step ? `[data-step="${step}"][data-dir="${dir}"]` : day ? '[aria-pressed=true]' : '[data-today]',
      );
      if (step)
        layout.querySelector(step === 'month' ? '.act-grid' : '.act-side').classList.add('act-reveal');
    };
    layout.onkeydown = (event) => {
      const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (!offset || !event.target.matches('[data-day]')) return;
      event.preventDefault();
      selected = addDays(selected, offset);
      draw('[aria-pressed=true]');
    };
  };
})();
