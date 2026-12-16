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
  const projects = R.users.filter((user) => user.id !== 'admin');
  let selected = R.today;
  let period = 'week';
  let customRange;
  let project = '';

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

  function dateRange(day, unit) {
    if (unit === 'day') return [day, day];
    if (unit === 'week') return [monday(day), addDays(monday(day), 6)];
    return [
      new Date(day.getFullYear(), day.getMonth(), 1),
      new Date(day.getFullYear(), day.getMonth() + 1, 0),
    ];
  }

  function activeRange() {
    return period === 'range' ? customRange : dateRange(selected, period);
  }

  // Treat exact calendar boundaries like their corresponding preset.
  function setRange(start, end) {
    selected = start;
    customRange = [start, end];
    period =
      ['day', 'week', 'month'].find((unit) => {
        const [first, last] = dateRange(start, unit);
        return first.getTime() === start.getTime() && last.getTime() === end.getTime();
      }) || 'range';
  }

  function eventsBetween(start, end, owner) {
    const from = dateKey(start),
      to = dateKey(end);
    return events
      .filter((e) => e.date >= from && e.date <= to && (!owner || e.owner === owner))
      .sort((a, b) => a.date.localeCompare(b.date) || a.clock.localeCompare(b.clock));
  }
  // Filters on Activities never affect the full team overview on Home.
  R.weekEvents = (day = R.today) => eventsBetween(...dateRange(day, 'week'));

  function editActivity(event) {
    if (!R.user || (event && !R.canEdit(event.owner))) return;
    const owner = event?.owner || (R.isAdmin() ? project || projects[0].id : R.user.id);
    const options = (items, current) =>
      Object.entries(items)
        .map(
          ([id, name]) =>
            `<option value="${id}" ${id === current ? 'selected' : ''}>${esc(name)}</option>`,
        )
        .join('');
    const owners = Object.fromEntries(
      projects.filter((user) => R.canEdit(user.id)).map((user) => [user.id, user.name]),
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
          <label>Project<select name="owner">${options(owners, owner)}</select></label>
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
      if (period === 'range' && (selected < customRange[0] || selected > customRange[1])) period = 'day';
      if (project) project = data.owner;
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

  const controls = (unit, suffix = '') =>
    ['Previous', 'Next']
      .map(
        (direction, i) =>
          `<button class="icon-btn" aria-label="${direction} ${unit}${suffix}" data-step="${unit}" data-dir="${i ? 1 : -1}">${icon(i ? 'chevron-right' : 'chevron-left', 18)}</button>`,
      )
      .join('');

  function monthGrid(itemsByDate) {
    const [first, last] = dateRange(selected, 'month');
    const start = monday(first);
    const end = addDays(monday(last), 6);
    const [from, to] = activeRange();
    let cells = '';
    for (let day = start; day <= end; day = addDays(day, 1)) {
      const key = dateKey(day);
      const items = itemsByDate.get(key) || [];
      const active = key === dateKey(selected);
      const classes = [
        'act-day',
        day.getMonth() === first.getMonth() ? '' : 'is-out',
        day >= from && day <= to ? 'is-range' : '',
        period === 'range' && (day.getTime() === from.getTime() || day.getTime() === to.getTime())
          ? 'is-endpoint'
          : '',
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
        <span>${period === 'range' ? format(e.date) + ' · ' : ''}${e.time} · ${esc(e.location)}</span>
      </span>${icon('chevron-right', 16)}
    </button>`;
  }

  function agendaPanel(start, end) {
    const items = eventsBetween(start, end, project);
    const travelers = items.filter((e) => e.traveler);
    const startLabel =
      start.getFullYear() === end.getFullYear()
        ? format(start, { month: 'short', day: 'numeric' })
        : format(start);
    const heading = {
      day: shortDay(start),
      week: `${startLabel} – ${format(end)}`,
      range: `${startLabel} – ${format(end)}`,
      month: format(start, { month: 'long', year: 'numeric' }),
    }[period];
    const when = period === 'range' ? 'in this range' : `this ${period}`;
    const travelerCount = new Set(travelers.map((e) => e.traveler)).size;
    return `<section class="panel">
      <div class="act-toolbar">
        <h2>${heading}</h2>
        <div class="act-controls">${controls(period, period === 'month' ? ' of activities' : '')}</div>
      </div>
      <p class="act-summary" aria-live="polite">${items.length} ${items.length === 1 ? 'activity' : 'activities'} ${when} · ${travelerCount} ${travelerCount === 1 ? 'person' : 'people'} traveling</p>
      ${items.map(eventRow).join('') || `<p class="act-empty">No activities scheduled ${when}.</p>`}
    </section>
    <section class="panel">
      <div class="act-toolbar"><h2>${icon('plane', 20)} Traveling ${when}</h2></div>
      ${
        travelers
          .map(
            (e) => `<button class="act-person" data-event="${e.id}">
        <span class="act-copy"><strong>${esc(e.traveler)}</strong><span>${esc(e.location)}</span></span>
        <span>${shortDay(e.date)}</span>
      </button>`,
          )
          .join('') || `<p class="act-empty">No travel planned ${when}.</p>`
      }
    </section>`;
  }

  // The same sorted list feeds the day markers, preview and touch-accessible details.
  function bindPreviews(layout, itemsByDate) {
    const preview = layout.querySelector('.act-preview');
    let anchor;
    function hide() {
      anchor?.removeAttribute('aria-describedby');
      preview.hidden = true;
      anchor = null;
    }
    function show(button) {
      if (anchor === button && !preview.hidden) return;
      hide();
      anchor = button;
      const day = button.dataset.day;
      const items = itemsByDate.get(day) || [];
      preview.innerHTML = `<strong>${shortDay(day)}</strong>
        ${
          items.length
            ? `<ul>${items
                .map((e) => `<li class="act-${e.type}"><time>${esc(e.time)}</time> ${esc(e.title)}</li>`)
                .join('')}</ul>`
            : '<p>No activities on this day.</p>'
        }`;
      preview.hidden = false;
      preview.scrollTop = 0;
      // Short previews should not block the dates underneath. Long ones can be scrolled.
      preview.style.pointerEvents = preview.scrollHeight > preview.clientHeight ? 'auto' : 'none';
      button.setAttribute('aria-describedby', preview.id);
      const rect = button.getBoundingClientRect();
      const bounds = layout.getBoundingClientRect();
      const left = rect.left + (rect.width - preview.offsetWidth) / 2;
      const above = rect.top - preview.offsetHeight;
      const top = above > document.querySelector('.site-header').offsetHeight ? above : rect.bottom;
      preview.style.left =
        Math.max(0, Math.min(left - bounds.left, bounds.width - preview.offsetWidth)) + 'px';
      preview.style.top = top - bounds.top + 'px';
    }
    for (const button of layout.querySelectorAll('[data-day]')) {
      button.onpointerenter = (e) => {
        if (e.pointerType !== 'touch') show(button);
      };
      button.onpointerleave = (e) => {
        if (anchor === button && !preview.contains(e.relatedTarget)) hide();
      };
      button.onfocus = () => {
        if (button.matches(':focus-visible')) show(button);
      };
      button.onblur = () => {
        if (anchor === button) hide();
      };
    }
    preview.onpointerleave = hide;
  }
  // A pointer-triggered preview can open while keyboard focus is outside the calendar.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const preview = R.main.querySelector('.act-preview:not([hidden])');
    if (preview) {
      preview.hidden = true;
      R.main.querySelector('[aria-describedby="act-preview"]')?.removeAttribute('aria-describedby');
    }
  });

  R.views.activities = () => {
    R.main.innerHTML = `<div class="page-head"><div><h1>Activities</h1><p>Regional calendar and team travel</p></div>
      ${R.user ? `<button class="btn primary" data-add>${icon('plus', 18)} Add activity</button>` : ''}</div>
      <div class="panel act-filters" role="group" aria-label="Activity filters">
        <div class="act-period" role="group" aria-label="Date range">
          <button data-period="day">Day</button><button data-period="week">Week</button><button data-period="month">Month</button>
        </div>
        <label class="act-from">From<input name="from" type="date" min="1900-01-01" max="9999-12-31" required></label>
        <label class="act-to">To<input name="to" type="date" min="1900-01-01" max="9999-12-31" required></label>
        <select name="project" aria-label="Project">
          <option value="">All projects</option>
          ${projects.map((user) => `<option value="${user.id}">${esc(user.name)}</option>`).join('')}
        </select>
        <button class="btn" data-reset>Reset</button>
      </div>
      <div class="act-layout"></div>`;
    const layout = R.main.querySelector('.act-layout');
    const filters = R.main.querySelector('.act-filters');
    const from = filters.querySelector('[name=from]');
    const to = filters.querySelector('[name=to]');
    const projectSelect = filters.querySelector('select');
    const periods = filters.querySelectorAll('[data-period]');
    const add = R.main.querySelector('[data-add]');
    if (add) add.onclick = () => editActivity();

    function draw(focus) {
      const bounds = activeRange();
      from.value = dateKey(bounds[0]);
      to.value = dateKey(bounds[1]);
      projectSelect.value = project;
      for (const button of periods)
        button.setAttribute('aria-pressed', button.dataset.period === period);
      const [first, last] = dateRange(selected, 'month');
      const itemsByDate = new Map();
      for (const event of eventsBetween(monday(first), addDays(monday(last), 6), project)) {
        if (!itemsByDate.has(event.date)) itemsByDate.set(event.date, []);
        itemsByDate.get(event.date).push(event);
      }
      const day = itemsByDate.get(dateKey(selected)) || [];
      layout.innerHTML = `<section class="panel act-month">
          ${monthGrid(itemsByDate)}
          ${
            period === 'day'
              ? ''
              : `<h3 class="act-selected" aria-live="polite">${fullDate(selected)}</h3>
            ${day.map(eventRow).join('') || '<p class="act-empty">No activities on this day.</p>'}`
          }
        </section>
        <div class="act-side">${agendaPanel(...bounds)}</div>
        <div id="act-preview" class="act-preview" role="tooltip" hidden></div>`;
      bindPreviews(layout, itemsByDate);
      if (focus) layout.querySelector(focus)?.focus({ preventScroll: true });
    }
    draw();
    for (const button of periods) {
      button.onclick = () => {
        period = button.dataset.period;
        draw();
        layout.querySelector('.act-side').classList.add('act-reveal');
      };
    }
    for (const [index, field] of [from, to].entries()) {
      field.onchange = () => {
        if (!field.validity.valid) return;
        // Keep the edited endpoint when it crosses the opposite boundary.
        if (from.value > to.value) {
          if (field === from) to.value = from.value;
          else from.value = to.value;
        }
        setRange(localDay(from.value), localDay(to.value));
        draw();
      };
      field.onblur = () => {
        if (!field.validity.valid) field.value = dateKey(activeRange()[index]);
      };
    }
    projectSelect.onchange = () => {
      project = projectSelect.value;
      draw();
    };
    filters.querySelector('[data-reset]').onclick = () => {
      selected = R.today;
      project = '';
      period = 'week';
      draw();
    };
    layout.onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const { step, dir, day, event: id } = button.dataset;
      if (id) return R.eventDetail(events.find((e) => e.id === id));
      if (day) selected = localDay(day);
      else if (step === 'month') {
        const next = new Date(selected.getFullYear(), selected.getMonth() + Number(dir), 1);
        next.setDate(Math.min(selected.getDate(), dateRange(next, 'month')[1].getDate()));
        selected = next;
      } else if (step === 'range') {
        const [start, end] = customRange;
        // Round elapsed days because daylight saving can change a local day's length.
        const days = Math.round((end - start) / 86400000) + 1;
        const offset = Number(dir) * days;
        setRange(addDays(start, offset), addDays(end, offset));
      } else if (step) selected = addDays(selected, Number(dir) * (step === 'week' ? 7 : 1));
      else {
        selected = R.today;
        if (period === 'range') period = 'week';
      }
      draw(
        step
          ? `[aria-label="${button.getAttribute('aria-label')}"]`
          : day
            ? '[aria-pressed=true]'
            : '[data-today]',
      );
      if (step)
        layout.querySelector(step === 'month' ? '.act-grid' : '.act-side').classList.add('act-reveal');
      if (day && window.matchMedia('(max-width: 900px)').matches) {
        const target = layout.querySelector(
          '.act-month .act-event, .act-month .act-empty, .act-side .act-event, .act-side .act-empty',
        );
        target.scrollIntoView({ block: 'nearest' });
      }
    };
    layout.onkeydown = (event) => {
      const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (!offset || !event.target.matches('[data-day]')) return;
      event.preventDefault();
      selected = addDays(localDay(event.target.dataset.day), offset);
      draw('[aria-pressed=true]');
    };
  };
})();
