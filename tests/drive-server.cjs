// Run with node --test tests/drive-server.cjs. No Google credentials or network required.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../drive/Code.gs'), 'utf8');

function fixture(access = 'PRIVATE') {
  const properties = new Map();
  const cells = [];
  let locked = false;
  let instant = '2028-03-01T02:00:00Z';
  const lock = {
    waitLock() { assert.equal(locked, false); locked = true; },
    tryLock() { this.waitLock(); return true; },
    releaseLock() { locked = false; },
  };
  const sheet = {
    setName() {},
    setFrozenRows() {},
    setColumnWidths() {},
    getMaxRows: () => 1000,
    getDataRange: () => ({ getValues: () => cells.slice() }),
    getRange: (start, _, height, width) => ({
      setValues([headers]) { assert.equal(start, 1); cells[0] = [...headers]; return this; },
      setBackground() { return this; },
      setFontColor() { return this; },
      setFontWeight() {},
      setRichTextValues(rows) {
        assert.equal(rows.length, height);
        for (const [index, row] of rows.entries()) {
          assert.equal(row.length, width);
          cells[start + index - 1] = row.map(item => item.text);
        }
      },
    }),
  };
  const book = {
    getId: () => 'test-sheet',
    getSheets: () => [sheet],
    getSheetByName: name => name === 'Data Requests' && sheet,
  };
  const sandbox = vm.createContext({
    LockService: { getScriptLock: () => lock },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: id => properties.get(id),
      setProperty: (id, value) => properties.set(id, value),
    }) },
    DriveApp: {
      Access: { ANYONE: 'ANYONE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      getFolderById: id => ({ id, getSharingAccess: () => access }),
      getFileById: () => ({ moveTo: folder => assert.equal(folder.id, '1AqcqVqkVDENY8TAihe4WNWZPX1x1p9b6') }),
    },
    SpreadsheetApp: {
      create: () => book,
      openById: id => id === 'test-sheet' && book,
      newRichTextValue: () => ({ setText: text => ({ build: () => ({ text }) }) }),
      flush() {},
    },
    Utilities: {
      getUuid: crypto.randomUUID,
      formatDate: (_, zone, format) => {
        assert.equal(zone, 'Asia/Manila');
        assert.equal(format, 'yyyy-MM-dd');
        return new Date(Date.parse(instant) + 8 * 3600 * 1000).toISOString().slice(0, 10);
      },
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, data, enc) => crypto.createHash(alg).update(data, enc).digest(),
      base64EncodeWebSafe: value => value.toString('base64url'),
    },
    ContentService: {
      createTextOutput: text => ({ setMimeType: () => text }),
      MimeType: { JSON: 'application/json' },
    },
  });
  vm.runInContext(source, sandbox);
  sandbox.setup();
  function post(user, args = {}) {
    const payload = { user, key: properties.get('KEY_' + user), action: 'read', ...args };
    const response = sandbox.doPost({postData: {contents: JSON.stringify(payload)}});
    assert.equal(locked, false);
    return JSON.parse(response);
  }
  const write = (user, version, rows) => post(user, { action: 'write', version, rows });
  return { setup: sandbox.setup, post, write, properties, cells, setTime: iso => { instant = iso; } };
}

const row = {
  id: 1, owner: 'iptbm', title: '=1+2', notes: "'Summary", description: 'Partners\nAttendees',
  date: '2028-02-29', due: '2028-03-01', status: 'Open', link: 'https://drive.google.com/file/d/demo',
};

test('setup is idempotent, checks sharing, and requires the correct user key', () => {
  assert.throws(() => fixture('ANYONE_WITH_LINK'), /Restrict/);
  const { post, setup, properties, cells } = fixture();
  const before = new Map(properties);
  setup();
  assert.deepEqual(properties, before);
  assert.equal(cells.length, 1);
  for (const account of ['admin', 'iptbm', 'abh', 'atbi', 'km']) {
    assert.match(properties.get('KEY_' + account), /^[a-f0-9]{64}$/);
    assert.deepEqual(post(account).rows, []);
  }
  assert.equal(post('guest').error, 'unauthorized');
  assert.equal(post('admin', { key: properties.get('KEY_km') }).error, 'unauthorized');
});

test('round trips literal cells, detects stale writes and protects other projects', () => {
  const { post, write, cells } = fixture();
  const first = post('iptbm');
  const saved = write('iptbm', first.version, [row]);
  assert.equal(saved.ok, true);
  assert.deepEqual(post('km'), saved);
  assert.equal(cells[1][2], '=1+2');
  assert.equal(write('admin', first.version, []).error, 'conflict');
  assert.equal(write('km', saved.version, [{ ...row, title: 'Edited' }]).error, 'forbidden');
  assert.equal(write('km', saved.version, [{ ...row, owner: 'km' }]).error, 'forbidden');
  assert.equal(write('km', saved.version, [row, { ...row, id: 2 }]).error, 'forbidden');
  cells[1][2] = 'Sheet edit';
  assert.equal(write('iptbm', saved.version, [row]).error, 'conflict');
});

test('only an administrator can approve or decline an existing request', () => {
  const { post, write } = fixture();
  const saved = write('admin', post('admin').version, [row]);
  const pending = { ...row, pending: { user: 'iptbm', reason: 'Duplicate' } };
  assert.equal(write('admin', saved.version, []).error, 'forbidden');
  assert.equal(write('admin', saved.version, [pending]).error, 'forbidden');
  const requested = write('iptbm', saved.version, [pending]);
  assert.deepEqual(post('admin'), requested);
  assert.equal(write('iptbm', requested.version, [row]).error, 'forbidden');
  assert.equal(write('iptbm', requested.version, []).error, 'forbidden');
  const declined = write('admin', requested.version, [row]);
  assert.deepEqual(declined.rows, [row]);
  const retry = write('iptbm', declined.version, [pending]);
  assert.deepEqual(write('admin', retry.version, []).rows, []);
  assert.deepEqual(post('admin').rows, []);
});

test('rejects invalid dates, links, duplicate IDs and blank reasons without writes', () => {
  const { post, write } = fixture();
  const before = post('admin');
  for (const patch of [
    { date: '2027-02-29' }, { link: 'https://drive.google.com.example.org/' },
    { link: 'https://google.com@evil.example' }, { title: ' ' },
    { pending: { user: 'admin', reason: ' ' } }, { owner: 'guest' },
  ]) assert.equal(write('admin', before.version, [{ ...row, ...patch }]).error, 'invalid');
  assert.equal(write('admin', before.version, [row, row]).error, 'invalid');
  assert.deepEqual(post('admin'), before);
});

const submission = {
  title: 'Evidence', link: 'https://docs.google.com/document/d/abc', user: 'km',
  date: '2028-03-01', approved: false,
};

test('legacy headers migrate on access and an undated request requires a deadline on edit', () => {
  const { post, write, cells } = fixture();
  cells[0] = cells[0].slice(0, 10);
  cells.push([1, 'iptbm', 'Legacy', 'Description', '', '2028-02-29', row.link, 'Open', '', '']);
  const original = [...cells[1]];
  const first = post('admin');
  assert.equal(first.schema, 2);
  assert.equal(first.nextId, 2);
  assert.equal(first.rows[0].title, 'Legacy');
  assert.equal(first.rows[0].due, undefined);
  assert.equal(cells[0].length, 12);
  assert.deepEqual(cells[1], original);
  const edited = { ...first.rows[0], title: 'New title' };
  assert.equal(write('admin', first.version, [edited]).error, 'invalid');
  const added = { ...edited, id: 2 };
  assert.equal(write('admin', first.version, [added, ...first.rows]).error, 'invalid');
  for (const due of ['', '2028-02-28', '2028-02-30', 'yesterday']) {
    assert.equal(write('admin', first.version, [{ ...edited, due }]).error, 'invalid');
  }
  assert.equal(write('iptbm', first.version, [{ ...edited, due: row.due }]).ok, true);
});

test('only the project sees expired requests and submissions, including across concurrent writes', () => {
  const { post, write, setTime } = fixture();
  setTime('2028-03-01T15:59:59Z');
  const saved = write('iptbm', post('iptbm').version, [row]);
  const submitted = { ...row, submissions: [submission] };
  const first = write('km', saved.version, [submitted]);
  assert.deepEqual(first.rows, [submitted]);
  assert.deepEqual(post('admin').rows, [submitted]);
  setTime('2028-03-01T16:00:00Z');
  const stale = { ...submitted, submissions: [submission, submission] };
  assert.equal(write('km', first.version, [stale]).error, 'conflict');
  for (const user of ['admin', 'km', 'abh', 'atbi']) {
    const view = post(user);
    assert.deepEqual(view.rows, []);
    assert.equal(view.nextId, 2);
    assert.equal(write(user, view.version, [{ ...row, owner: 'km' }]).error, 'forbidden');
    assert.deepEqual(post('iptbm').rows, [submitted]);
  }
  const other = { ...row, id: 2, owner: 'km', due: '2028-03-02' };
  const created = write('km', post('km').version, [other]);
  assert.deepEqual(created.rows, [other]);
  assert.equal(created.nextId, 3);
  assert.deepEqual(post('iptbm').rows, [other, submitted]);
  const approved = { ...submitted, submissions: [{ ...submission, approved: true }] };
  assert.equal(write('iptbm', post('iptbm').version, [other, approved]).ok, true);
  const closed = { ...other, status: 'Closed' };
  assert.deepEqual(write('admin', created.version, [closed]).rows, [closed]);
  assert.deepEqual(post('iptbm').rows, [closed, approved]);
});

test('an admin write which sets an expired deadline returns a filtered response', () => {
  const { post, write } = fixture();
  const expired = { ...row, due: row.date };
  const result = write('admin', post('admin').version, [expired]);
  assert.deepEqual(result.rows, []);
  assert.equal(result.nextId, 2);
  assert.deepEqual(post('iptbm').rows, [expired]);
});

test('one attributed submission at a time, with immutable evidence and owner/admin approval', () => {
  for (const approver of ['admin', 'iptbm']) {
    const { post, write } = fixture();
    const saved = write('iptbm', post('iptbm').version, [row]);
    const approved = { ...submission, approved: true };
    const submit = (user, current, ...submissions) => write(user, current.version, [{ ...row, submissions }]);
    for (const patch of [
      { title: 'A'.repeat(161) }, { date: '2031-02-29' }, { approved: 'false' },
      { link: 'https://google.com@evil.example' }, { user: 'guest' },
    ]) assert.equal(submit('km', saved, { ...submission, ...patch }).error, 'invalid');
    assert.equal(submit('km', saved, submission, submission).error, 'forbidden');
    assert.equal(submit('km', saved, approved).error, 'forbidden');
    assert.equal(submit('abh', saved, submission).error, 'forbidden');
    const sent = submit('km', saved, submission);
    assert.equal(sent.ok, true);
    assert.deepEqual(post('admin'), sent);
    assert.equal(submit('km', sent, approved).error, 'forbidden');
    assert.equal(submit(approver, sent).error, 'forbidden');
    assert.equal(submit(approver, sent, { ...approved, title: 'Changed' }).error, 'forbidden');
    const approvedRequest = submit(approver, sent, approved);
    assert.deepEqual(post('km').rows[0].submissions, [approved]);
    assert.equal(submit(approver, approvedRequest, submission).error, 'forbidden');
  }
});

test('closed and pending requests reject submissions', () => {
  const { post, write } = fixture();
  const closed = { ...row, status: 'Closed' };
  const saved = write('admin', post('admin').version, [closed]);
  const submit = (current, record) => write('km', current.version, [{ ...record, submissions: [submission] }]);
  assert.equal(submit(saved, closed).error, 'forbidden');
  const pending = { ...row, pending: { user: 'iptbm', reason: 'Duplicate' } };
  const next = write('iptbm', saved.version, [pending]);
  assert.equal(next.ok, true);
  assert.equal(submit(next, pending).error, 'forbidden');
});
