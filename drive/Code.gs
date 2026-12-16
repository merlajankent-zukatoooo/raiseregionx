// Standalone Apps Script. Run setup once as the owner before deploying doPost.
const FOLDER_ID = '1AqcqVqkVDENY8TAihe4WNWZPX1x1p9b6';
const TAB = 'Data Requests';
const PROJECTS = ['iptbm', 'atbi', 'abh', 'km'];
const USERS = ['admin', ...PROJECTS];
const HEADERS = ['ID', 'Project', 'Title', 'Description', 'Remarks', 'Date added', 'Google link',
  'Status', 'Deletion requested by', 'Purpose of deletion'];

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
      tab.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
        .setBackground('#116046').setFontColor('#ffffff').setFontWeight('bold');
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
    const data = tab.getDataRange().getValues();
    if (JSON.stringify(data.shift()) !== JSON.stringify(HEADERS)) {
      return { ok: false, error: 'unavailable' };
    }
    while (data.length && data[data.length - 1].every(value => value === '')) data.pop();
    // Sheets may retain formatting on cleared rows after approval.
    while (data.length && data[data.length - 1].every(cell => cell === '')) data.pop();
    const rows = data.map(([id, owner, title, description, notes, date, link, status, user, reason]) => {
      const row = { id: Number(id), owner, title, description, notes, date, link, status };
      if (user || reason) row.pending = { user, reason };
      return row;
    });
    if (!valid_(rows)) return { ok: false, error: 'unavailable' };
    const current = snapshot_(rows);
    if (action === 'read') return current;
    if (request.version !== current.version) return { ok: false, error: 'conflict' };
    if (!valid_(request.rows)) return { ok: false, error: 'invalid' };
    if (!allowed_(user, rows, request.rows)) return { ok: false, error: 'forbidden' };

    // Literal rich text prevents user input from being evaluated as a spreadsheet formula.
    // Clear removed trailing rows in the very same write.
    const values = request.rows.map(cells_);
    while (values.length < rows.length) values.push(Array(HEADERS.length).fill(''));
    if (values.length) {
      const extra = values.length + 1 - tab.getMaxRows();
      if (extra > 0) tab.insertRowsAfter(tab.getMaxRows(), extra);
      const literal = text => SpreadsheetApp.newRichTextValue().setText(String(text)).build();
      tab.getRange(2, 1, values.length, HEADERS.length)
        .setRichTextValues(values.map(row => row.map(literal)));
      SpreadsheetApp.flush();
    }
    return snapshot_(request.rows);
  } finally {
    lock.releaseLock();
  }
}

function cells_(r) {
  return [r.id, r.owner, r.title, r.description, r.notes, r.date, r.link, r.status,
    r.pending ? r.pending.user : '', r.pending ? r.pending.reason : ''];
}

function snapshot_(rows) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify(rows.map(cells_)), Utilities.Charset.UTF_8);
  return { ok: true, version: Utilities.base64EncodeWebSafe(digest), rows };
}

function valid_(rows) {
  const seen = new Set();
  const text = (v, max, optional = false) =>
    typeof v === 'string' && v.length <= max && (optional || !!v.trim());
  const google = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*google\.com(?:[/?#][^\s\\]*)?$/i;
  return Array.isArray(rows) && rows.every(row => {
    if (!row || !Number.isSafeInteger(row.id) || row.id < 1 || seen.has(row.id)) return false;
    seen.add(row.id);
    if (!PROJECTS.includes(row.owner) || !['Open', 'Closed'].includes(row.status)
        || !text(row.title, 300) || !text(row.description, 1200, true)
        || !text(row.notes, 1200, true) || !text(row.link, 300) || !google.test(row.link)) return false;
    if (typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return false;
    const parsed = new Date(row.date + 'T00:00:00Z');
    if (isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== row.date) return false;
    return row.pending === undefined ||
      (row.pending && USERS.includes(row.pending.user) && text(row.pending.reason, 500));
  });
}

function allowed_(user, before, after) {
  const admin = user === 'admin';
  const remaining = new Map(before.map(row => [row.id, row]));
  for (const row of after) {
    const old = remaining.get(row.id);
    remaining.delete(row.id);
    if (old && JSON.stringify(cells_(old)) === JSON.stringify(cells_(row))) continue;
    if (!admin && (row.owner !== user || (old && old.owner !== user))) return false;
    if (old && old.pending) {
      if (!row.pending && !admin) return false;
      if (row.pending && (old.pending.user !== row.pending.user ||
          old.pending.reason !== row.pending.reason)) return false;
    } else if (row.pending && (!old || row.pending.user !== user)) return false;
  }
  // Missing rows are approvals, possible only after a separate deletion request.
  return [...remaining.values()].every(row => admin && !!row.pending);
}
