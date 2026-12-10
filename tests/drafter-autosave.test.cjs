const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'drafter.html'), 'utf8');
const autosave = html.slice(html.indexOf('function showDraftAutosaveNotice('), html.indexOf('function getDraftSuggestedFilename('));
const restore = html.slice(html.indexOf('function restorePersistedDraftData('), html.indexOf('function flushScheduledDraftHistoryCommit('));

test('refresh prefers the latest tab copy and retires it after a successful named save', () => {
  const key = 'weaving-draft-editor.autosave.v2.twill';
  function storage() {
    const entries = new Map();
    return {
      full: false,
      setItem(key, value) {
        if (this.full) throw new DOMException('Full', 'QuotaExceededError');
        entries.set(key, value);
      },
      getItem: key => entries.get(key), removeItem: key => entries.delete(key)
    };
  }
  const localStorage = storage(), sessionStorage = storage(), notice = {};
  let draft = { picks: 16 };
  const context = vm.createContext({
    window: { localStorage, sessionStorage, clearTimeout }, document: { getElementById: () => notice },
    draftNeedsAutosave: true, draftAutosaveTimeoutId: null, draftHistoryEntries: [],
    isDraftAutosaveSuspended: false, isDraftHistorySuspended: false,
    persistActiveDraftName() {}, flushScheduledDraftHistoryCommit() {}, getDraftAutosaveStorageKey: () => key,
    buildDraftSaveData: () => draft, applyLoadedDraftData: data => { draft = data; }
  });
  vm.runInContext(autosave + restore, context);
  localStorage.setItem(key, JSON.stringify(draft));
  localStorage.full = true;
  draft = { picks: 44 };
  context.flushDraftAutosave();
  draft = {};
  assert.equal(context.restorePersistedDraftData(), true);
  assert.equal(draft.picks, 44);
  assert.equal(notice.hidden, false);

  // Both stores are full. Retain the last good snapshot and warn before leaving.
  sessionStorage.full = true;
  draft = { picks: 45 };
  context.draftNeedsAutosave = true;
  const unload = { type: 'beforeunload', preventDefault() { this.prevented = true; } };
  context.flushDraftAutosave(unload);
  assert.equal(unload.prevented, true);
  assert.equal(JSON.parse(sessionStorage.getItem(key)).picks, 44);
  localStorage.full = false;
  context.flushDraftAutosave();
  assert.equal(sessionStorage.getItem(key), undefined);
  assert.equal(JSON.parse(localStorage.getItem(key)).picks, 45);
  assert.equal(notice.hidden, true);
});
