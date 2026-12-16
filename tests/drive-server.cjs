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
      setValues([headers]) { assert.equal(start, 1); cells.push(headers); return this; },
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
  return { setup: sandbox.setup, post, write, properties, cells };
}

const row = {
  id: 1, owner: 'iptbm', title: '=1+2', notes: "'Summary", description: 'Partners\nAttendees',
  date: '2028-02-29', status: 'Open', link: 'https://drive.google.com/file/d/demo',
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
