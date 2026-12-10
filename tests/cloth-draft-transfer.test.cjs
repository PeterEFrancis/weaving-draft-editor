const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('the simulator tab can claim its draft once when local storage is full', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'drafter.html'), 'utf8');
  const transfer = html.slice(html.indexOf('function createCrossEditorTransferToken()'),
    html.indexOf('function consumeCrossEditorTransferIntoDraft()'));
  const popup = {}, requests = new EventTarget(), received = [];
  const payload = { format: 'weaving-draft-data', meta: { draftName: 'Twill' } };
  const window = {
    location: new URL('https://example.org/drafter.html'),
    localStorage: { length: 0, setItem() { throw new Error('Storage quota exceeded'); } },
    crypto: { randomUUID: () => 'draft-id' },
    open(url) { assert.equal(url, 'simulation.html?draftChannel=draft-id'); return popup; },
    addEventListener: requests.addEventListener.bind(requests),
    removeEventListener: requests.removeEventListener.bind(requests),
    setTimeout() {}, clearTimeout() {}
  };
  vm.runInNewContext(transfer + '\nopenCurrentDraftInClothSimulator();', {
    window, buildDraftSaveData: () => payload, crossEditorTransferStoragePrefix: 'test.'
  });
  const port = { postMessage: data => received.push(data), close() {} };
  const claim = (source, origin, data) => requests.dispatchEvent(Object.assign(new Event('message'),
    { source, origin, data, ports: [port] }));
  claim({}, window.location.origin, 'draft-id');
  claim(popup, 'https://elsewhere.example', 'draft-id');
  claim(popup, window.location.origin, 'another-draft');
  assert.deepEqual(received, []);
  claim(popup, window.location.origin, 'draft-id');
  claim(popup, window.location.origin, 'draft-id');
  assert.deepEqual(received, [payload]);
});
