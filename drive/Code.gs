// Standalone Apps Script. Run setup once as the owner before deploying doPost.
const FOLDER_ID = '1AqcqVqkVDENY8TAihe4WNWZPX1x1p9b6';
const TAB = 'Data Requests';
const CMU = ['iptbm', 'atbi', 'abh', 'km'];
const CMI = ['msu-naawan-iptbm', 'msu-naawan-atbi', 'msu-iit-iptbm', 'ustp-claveria-iptbm'];
const PROJECTS = [...CMU, ...CMI];
const USERS = ['admin', ...CMU];
const PREVIOUS_HEADERS = ['ID', 'Project', 'Title', 'Description', 'Remarks', 'Date added', 'Google link',
  'Status', 'Deletion requested by', 'Purpose of deletion'];
const HEADERS = [...PREVIOUS_HEADERS, 'Due date', 'Submissions'];

function setup() {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const properties = PropertiesService.getScriptProperties();
    if (!properties.getProperty('SHEET_ID')) {
      const folder = DriveApp.getFolderById(FOLDER_ID);
      const access = folder.getSharingAccess();
      if (access === DriveApp.Access.ANYONE || access === DriveApp.Access.ANYONE_WITH_LINK) {
        throw new Error('Restrict public access to the destination folder before setup.');
      }
      const book = SpreadsheetApp.create('RAISE Region X – Data Requests');
      const tab = book.getSheets()[0];
      tab.setName(TAB);
      tab.setFrozenRows(1);
      writeHeader_(tab);
      tab.setColumnWidths(3, 3, 240);
      DriveApp.getFileById(book.getId()).moveTo(folder);
      properties.setProperty('SHEET_ID', book.getId());
    }
    for (const user of USERS) {
      const key = 'KEY_' + user;
      if (!properties.getProperty(key)) {
        properties.setProperty(key, (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
      }
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function writeHeader_(tab) {
  tab.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
    .setBackground('#116046').setFontColor('#ffffff').setFontWeight('bold');
}

function doPost(event) {
  let result;
  try {
    const request = JSON.parse(event.postData.contents);
    result = serve_(request);
  } catch (error) {
    result = { ok: false, error: error instanceof SyntaxError ? 'invalid' : 'unavailable' };
  }
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function serve_(request) {
  const properties = PropertiesService.getScriptProperties();
  const { user, key, action } = request || {};
  if (!USERS.includes(user) || typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)
      || properties.getProperty('KEY_' + user) !== key) {
    return { ok: false, error: 'unauthorized' };
  }
  if (action !== 'read' && action !== 'write') return { ok: false, error: 'invalid' };

  // Version the actual spreadsheet contents so edits since a client's last read are detected.
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, error: 'unavailable' };
  try {
    const book = SpreadsheetApp.openById(properties.getProperty('SHEET_ID'));
    const tab = book.getSheetByName(TAB);
    const rows = readRows_(tab);
    if (!rows) return { ok: false, error: 'unavailable' };
    const today = Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM-dd');
    const current = snapshot_(rows, user, today);
    if (action === 'read') return current;
    if (request.version !== current.version) return { ok: false, error: 'conflict' };
    if (!valid_(request.rows)) return { ok: false, error: 'invalid' };

    // Clients only see their projection. Their omission of hidden rows can never delete them.
    const error = checkChanges_(user, current, request.rows);
    if (error) return { ok: false, error };
    const changes = new Map(request.rows.map(row => [row.id, row]));
    const merged = rows.map(row => visible_(row, user, today) ? changes.get(row.id) : row).filter(Boolean);
    if (changes.has(current.nextId)) merged.unshift(changes.get(current.nextId));

    // Literal rich text prevents user input from being evaluated as a spreadsheet formula.
    // Clear removed trailing rows in the very same write.
    const values = merged.map(cells_);
    while (values.length < rows.length) values.push(Array(HEADERS.length).fill(''));
    if (values.length) {
      const extra = values.length + 1 - tab.getMaxRows();
      if (extra > 0) tab.insertRowsAfter(tab.getMaxRows(), extra);
      const literal = text => SpreadsheetApp.newRichTextValue().setText(String(text)).build();
      tab.getRange(2, 1, values.length, HEADERS.length)
        .setRichTextValues(values.map(row => row.map(literal)));
      SpreadsheetApp.flush();
    }
    return snapshot_(merged, user, today);
  } finally {
    lock.releaseLock();
  }
}

function readRows_(tab) {
  const data = tab.getDataRange().getValues();
  const header = JSON.stringify(data.shift());
  const legacy = header === JSON.stringify(PREVIOUS_HEADERS);
  if (!legacy && header !== JSON.stringify(HEADERS)) return null;
  // Sheets may retain formatting on cleared rows after deletion approval.
  while (data.length && data[data.length - 1].every(cell => cell === '')) data.pop();
  const rows = data.map(([id, owner, title, description, notes, date, link, status, user, reason, due, submissions]) => {
    const row = { id: Number(id), owner, title, description, notes, date, link, status };
    if (user || reason) row.pending = { user, reason };
    if (due) row.due = due;
    if (submissions) row.submissions = JSON.parse(submissions);
    return row;
  });
  if (!valid_(rows)) return null;
  if (legacy) {
    // Add columns to the right without rewriting existing records or inventing deadlines.
    writeHeader_(tab);
    SpreadsheetApp.flush();
  }
  return rows;
}

function cells_(r) {
  return [r.id, r.owner, r.title, r.description, r.notes, r.date, r.link, r.status,
    r.pending ? r.pending.user : '', r.pending ? r.pending.reason : '',
    r.due || '', r.submissions ? JSON.stringify(r.submissions) : ''];
}

function visible_(row, user, today) {
  return row.owner === user || (user === 'admin' && CMI.includes(row.owner)) || !row.due || row.due >= today;
}

function snapshot_(allRows, user, today) {
  const rows = allRows.filter(row => visible_(row, user, today));
  const nextId = allRows.reduce((id, row) => Math.max(id, row.id + 1), 1);
  // The version changes if a visible request expires between reading and writing.
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify([nextId, rows.map(cells_)]), Utilities.Charset.UTF_8);
  return { ok: true, schema: 2, groupedProjects: true, nextId, version: Utilities.base64EncodeWebSafe(digest), rows };
}

function date_(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function valid_(rows) {
  const seen = new Set();
  const text = (v, max, optional = false) =>
    typeof v === 'string' && v.length <= max && (optional || !!v.trim());
  const google = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*google\.com(?:[/?#][^\s\\]*)?$/i;
  const link = value => text(value, 300) && google.test(value);
  const submission = item => item && (Object.keys(item).length === 5 || (Object.keys(item).length === 6 && PROJECTS.includes(item.project))) && text(item.title, 160)
    && link(item.link) && USERS.includes(item.user) && date_(item.date) && typeof item.approved === 'boolean'
    && (item.project === undefined || PROJECTS.includes(item.project));
  return Array.isArray(rows) && rows.every(row => {
    if (!row || !Number.isSafeInteger(row.id) || row.id < 1 || seen.has(row.id)) return false;
    seen.add(row.id);
    if (!PROJECTS.includes(row.owner) || !['Open', 'Closed'].includes(row.status)
        || !text(row.title, 300) || !text(row.description, 1200, true)
        || !text(row.notes, 1200, true) || !link(row.link) || !date_(row.date)) return false;
    if (row.due !== undefined && row.due !== '' && (!date_(row.due) || row.due < row.date)) return false;
    if (row.submissions !== undefined && (!Array.isArray(row.submissions)
        || !row.submissions.every(submission) || JSON.stringify(row.submissions).length > 50000)) return false;
    return row.pending === undefined ||
      (row.pending && USERS.includes(row.pending.user) && text(row.pending.reason, 500));
  });
}

function submissionsAllowed_(user, old, row) {
  const before = old.submissions || [];
  const after = row.submissions || [];
  const added = after.length - before.length;
  if (added < 0 || added > 1) return false;
  if (added && (old.status !== 'Open' || row.status !== 'Open' || old.pending || row.pending
      || after[before.length].user !== user || after[before.length].approved
      || (after[before.length].project !== undefined && user !== 'admin' && after[before.length].project !== user))) return false;
  return before.every((item, index) => {
    const next = after[index];
    if (item.user !== next.user || item.date !== next.date || item.title !== next.title
        || item.link !== next.link || item.project !== next.project) return false;
    return item.approved === next.approved ||
      (!added && !item.approved && (old.owner === user || user === 'admin'));
  });
}

function checkChanges_(user, current, after) {
  const admin = user === 'admin';
  const remaining = new Map(current.rows.map(row => [row.id, row]));
  for (const row of after) {
    const old = remaining.get(row.id);
    if (!old) {
      // Reject attempts to overwrite hidden IDs, including by the administrator.
      if (row.id !== current.nextId || (!admin && row.owner !== user)
          || row.pending || (row.submissions && row.submissions.length)) return 'forbidden';
      if (!row.due) return 'invalid';
      continue;
    }
    remaining.delete(row.id);
    if (!submissionsAllowed_(user, old, row)) return 'forbidden';
    const edited = ['owner', 'date', 'title', 'description', 'notes', 'status', 'link', 'due']
      .some(field => (old[field] || '') !== (row[field] || ''));
    if (edited && !admin && (old.owner !== user || row.owner !== user)) return 'forbidden';
    if (edited && !row.due) return 'invalid';
    if (old.pending) {
      if (!row.pending && !admin) return 'forbidden';
      if (row.pending && (old.pending.user !== row.pending.user ||
          old.pending.reason !== row.pending.reason)) return 'forbidden';
    } else if (row.pending && (row.pending.user !== user || (!admin && old.owner !== user))) return 'forbidden';
  }
  // Missing visible rows are approvals, possible only after a separate deletion request.
  if ([...remaining.values()].some(row => !admin || !row.pending)) return 'forbidden';
  return null;
}
