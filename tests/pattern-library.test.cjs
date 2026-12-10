const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const davisonManifest = JSON.parse(fs.readFileSync(path.join(root, 'tools/davison-manifest.json'), 'utf8'));
const context = vm.createContext({});
const html = fs.readFileSync(path.join(root, 'pattern-library.html'), 'utf8');
const catalogScripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)]
  .map(match => match[1].split('?')[0]).filter(source => source.startsWith('assets/patterns/'));
for (const source of catalogScripts) {
  vm.runInContext(fs.readFileSync(path.join(root, source), 'utf8'), context, { filename: source });
}
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
vm.runInContext(script.slice(0, script.indexOf('    buildPatternList();')), context);
const get = expression => JSON.parse(JSON.stringify(vm.runInContext(expression, context)));
const patterns = get('patterns');
const catalog = get('learningToWeaveCatalog');
const dixonCatalog = get('handweaversPatternDirectoryCatalog');
const davisonCatalog = get('handweaversPatternBookCatalog');
const handwovenCatalog = get('handwovenCatalog');
const families = get('patternFamilies');
const byId = id => patterns.find(p => p.id === `chandler-${id}`);
const raised = (draft, pick) => draft.tieup.flatMap((shed, treadle) =>
  draft.treadling[pick][treadle] ? shed.flatMap((active, shaft) => active ? [shaft + 1] : []) : []
).sort((a, b) => a - b);
const warpShafts = draft => Array.from({ length: draft.warp }, (_, i) =>
  draft.threading.findIndex(row => row[i]) + 1);

test('every Chandler entry is reachable exactly once and all IDs remain unique', () => {
  assert.equal(new Set(patterns.map(p => p.id)).size, patterns.length);
  const bookFamilies = families.filter(f => f.publicationId === 'learning-to-weave');
  assert.equal(bookFamilies.length, 11);
  assert.equal(catalog.patterns.length, 108);
  assert.equal(bookFamilies.flatMap(f => f.memberIds).length, catalog.patterns.length);
  for (const entry of catalog.patterns) {
    assert.equal(bookFamilies.filter(f => f.memberIds.includes(entry.id)).length, 1);
    assert.ok(entry.pages && entry.description);
  }
  assert.equal(get('resolveFamilyRoute("chandler-overshot-198-bottom").focusPattern.id'), 'chandler-overshot-198-bottom');
  assert.equal(get('resolveFamilyRoute("chandler-lesson-15").family.id'), 'chandler-lesson-15');
  assert.equal(get('resolveFamilyRoute("unknown").family.id'), 'plain-weave');
});

test('Chandler drafts have complete assignments and faithfully preserve source lift plans', () => {
  for (const entry of catalog.patterns) {
    const draft = patterns.find(p => p.id === entry.id).draft;
    const label = entry.id;
    const colors = new Set(draft.patternColors.map(c => c.id));
    assert.equal(draft.warp, entry.threading.length, label);
    assert.equal(draft.picks, entry.lifts.length * (entry.tabby ? 2 : 1), label);
    assert.deepEqual(warpShafts(draft), entry.threading, label);
    for (let col = 0; col < draft.warp; col++) {
      const active = draft.threading.map(row => row[col]).filter(Boolean);
      assert.equal(active.length, 1, label);
      assert.ok(colors.has(active[0]), label);
    }
    for (let pick = 0; pick < draft.picks; pick++) {
      const active = draft.treadling[pick].filter(Boolean);
      assert.equal(active.length, 1, label);
      assert.ok(colors.has(active[0]), label);
      const sourceIndex = entry.tabby ? Math.floor(pick / 2) : pick;
      const expected = entry.tabby && pick % 2 ? entry.tabby[sourceIndex % 2] : entry.lifts[sourceIndex];
      assert.deepEqual(raised(draft, pick), [...expected].sort((a, b) => a - b), `${label}, pick ${pick + 1}`);
      assert.ok(expected.length > 0 && expected.length < draft.shafts, `${label}: valid shed`);
    }
  }
});

test('tabby alone interlaces every other end in all overshot and summer/winter drafts', () => {
  for (const entry of catalog.patterns.filter(e => e.tabby)) {
    const first = entry.threading.map(s => entry.tabby[0].includes(s));
    const second = entry.threading.map(s => entry.tabby[1].includes(s));
    first.forEach((v, i) => {
      assert.notEqual(v, second[i], entry.id);
      if (i) assert.notEqual(v, first[i - 1], entry.id);
    });
  }
});

test('source spot checks: waffle, honeycomb, overshot and color ordering', () => {
  assert.deepEqual(raised(byId('waffle-four').draft, 3), [1, 2, 4]);
  const honey = byId('honeycomb').draft;
  assert.deepEqual(warpShafts(honey), [1,2,1,2,1,2,3,4,3,4,3,4]);
  assert.deepEqual(raised(honey, 6), [1,3]);
  assert.deepEqual(raised(honey, 13), [2,4]);
  assert.deepEqual(warpShafts(byId('overshot-blocks').draft), [1,2,1,2,3,2,3,4,3,4,1,2,3,4,3,2,1,4,3,4,3,2,3,2,1,2,1]);
  const log = byId('log-cabin').draft;
  assert.deepEqual(Array.from({length: 8}, (_, i) => log.threading.map(row => row[i]).find(Boolean)),
    [0,1,0,1,1,0,1,0].map(i => log.patternColors[i].id));
  assert.deepEqual(warpShafts(byId('twill-tabby').draft).slice(10,22), [3,4,5,6,3,4,5,6,3,4,5,6]);
});

test('balanced log cabin has matching block borders and alternating stripe directions', () => {
  const draft = patterns.find(entry => entry.id === 'log-cabin-balanced').draft;
  const warp = Array.from({ length: draft.warp }, (_, col) => draft.threading.map(row => row[col]).find(Boolean));
  const weft = draft.treadling.map(row => row.find(Boolean)), [dark, light] = draft.patternColors.map(color => color.id);
  assert.deepEqual([draft.warp, draft.picks], [36, 36]);
  for (const sequence of [warp, weft]) for (let start = 0; start < sequence.length; start += 9) {
    assert.equal(sequence[start], sequence[start + 8]);
    assert.deepEqual(sequence.slice(start, start + 9), [dark, light, dark, light, dark, light, dark, light, dark]);
  }
  const shafts = warpShafts(draft);
  const row = (pick, start) => Array.from({ length: 9 }, (_, offset) => {
    const col = start + offset;
    return raised(draft, pick).includes(shafts[col]) ? warp[col] : weft[pick];
  });
  assert.deepEqual(row(0, 0), Array(9).fill(dark));
  assert.deepEqual(row(1, 0), Array(9).fill(light));
  assert.deepEqual(row(0, 9), [dark, light, dark, light, dark, light, dark, light, dark]);
  assert.deepEqual(row(1, 9), row(0, 9));
  assert(families.find(family => family.id === 'log-cabin').memberIds.includes('log-cabin-balanced'));
});

test('opposite log cabin borders are dark for vertical stripes and light for horizontal stripes', () => {
  const draft = patterns.find(entry => entry.id === 'log-cabin-opposite-borders').draft;
  const shafts = warpShafts(draft), [dark, light] = draft.patternColors.map(color => color.id);
  assert.deepEqual([draft.warp, draft.picks], [36, 36]);
  const visible = (row, col) => raised(draft, row).includes(shafts[col])
    ? draft.threading[shafts[col] - 1][col] : draft.treadling[row].find(Boolean);
  for (let row = 0; row < 36; row += 9) for (let col = 0; col < 36; col += 9) {
    const vertical = (row / 9 + col / 9) % 2 === 0;
    for (let offset = 0; offset < 9; offset++) {
      if (vertical) {
        assert.equal(visible(row + offset, col), dark);
        assert.equal(visible(row + offset, col + 8), dark);
        assert.equal(visible(row + offset, col + 1), light);
      } else {
        assert.equal(visible(row, col + offset), light);
        assert.equal(visible(row + 8, col + offset), light);
        assert.equal(visible(row + 1, col + offset), dark);
      }
    }
  }
});

test('Petrini deflected double weave matches the complete source image', () => {
  const pattern = patterns.find(entry => entry.id === 'deflected-double-weave');
  assert.equal(families.find(family => family.id === pattern.id).category, 'Double & Bound');
  const draft = pattern.draft;
  assert.deepEqual([draft.shafts, draft.treadles, draft.warp, draft.picks], [8, 8, 66, 66]);
  assert.deepEqual(draft.patternColors.map(color => color.value), ['#a3bf6b', '#525c9d']);
  const shafts = warpShafts(draft), green = draft.patternColors[0].id;
  const drawdown = Array.from({ length: draft.picks }, (_, pick) => {
    const lift = raised(draft, pick), weft = draft.treadling[pick].find(Boolean);
    return shafts.map((shaft, col) =>
      (lift.includes(shaft) ? draft.threading[shaft - 1][col] : weft) === green ? 'G' : 'B').join('');
  }).join('');
  // SHA-256 of all 4,356 cell centers sampled from the supplied chart.
  assert.equal(createHash('sha256').update(drawdown).digest('hex'),
    '62f4a9d16882477756fc2ac5f886ea84b9a1724be1c6b05b1c90d416bb5f487f');
  assert.deepEqual(get('buildTransferPayload(getPatternById("deflected-double-weave")).draft'), draft);
});

test('four-shaft deflected double weave preserves Petrini\'s tabby-connected draft', () => {
  const pattern = patterns.find(entry => entry.id === 'deflected-double-weave-four');
  const draft = pattern.draft;
  assert.deepEqual([draft.shafts, draft.treadles, draft.warp, draft.picks], [4, 6, 36, 44]);
  const threadingUnit = [2, 1, 2, 1, 2, 1, 4, 3, 4, 3];
  assert.deepEqual(warpShafts(draft), [...Array(3).fill(threadingUnit).flat(), 2, 1, 2, 1, 2, 1]);
  const sheds = [[1, 3, 4], [2, 3, 4], [3], [4], [1, 3], [2, 4]];
  const pickUnit = [5, 6, 1, 2, 1, 2, 1, 2, 5, 6, 3, 4, 3, 4];
  [...Array(3).fill(pickUnit).flat(), 5, 6].forEach((treadle, pick) => {
    assert.deepEqual(raised(draft, pick), sheds[treadle - 1]);
    assert.equal(draft.treadling[pick].find(Boolean), draft.patternColors[treadle === 3 || treadle === 4 ? 1 : 0].id);
  });
  assert.deepEqual(families.find(family => family.id === 'deflected-double-weave').memberIds,
    ['deflected-double-weave-four', 'deflected-double-weave']);
  assert.deepEqual(get('buildTransferPayload(getPatternById("deflected-double-weave-four")).draft'), draft);
});

test('double-weave bottom picks hold up the complete top layer', () => {
  const draft = byId('separate').draft;
  assert.deepEqual([0,1,2,3].map(p => raised(draft,p)), [[1],[3],[1,2,3],[1,3,4]]);
  assert.deepEqual([0,1,2,3].map(p => raised(byId('doublewidth').draft,p)), [[1],[1,2,3],[1,3,4],[3]]);
});

test('editor transfer preserves Chandler drafts and avoids repeating edge-balanced excerpts', () => {
  for (const entry of catalog.patterns) {
    const payload = get(`buildTransferPayload(getPatternById(${JSON.stringify(entry.id)}))`);
    assert.equal(payload.format, 'weaving-draft-data');
    assert.equal(payload.version, 3);
    assert.equal(payload.preview.repeatX, 1);
    assert.equal(payload.preview.repeatY, 1);
    assert.match(payload.meta.source, /Learning to Weave/);
    assert.deepEqual(payload.draft, patterns.find(p => p.id === entry.id).draft);
  }
  assert.equal(get('buildTransferPayload(getPatternById("plain-weave")).preview.repeatX'), 4);
});

test('library sections separate basic categories from publications without losing families', () => {
  const sections = get('buildLibrarySections()');
  const basic = sections.filter(section => section.collection === 'basic');
  const published = sections.filter(section => section.collection === 'published');
  assert.equal(basic.length, new Set(families.filter(family => !family.book).map(family => family.category)).size);
  assert.equal(published.length, 4);
  const chandler = published.find(section => section.id === 'published-learning-to-weave');
  const dixon = published.find(section => section.id === 'published-handweavers-pattern-directory');
  const davison = published.find(section => section.id === 'published-handweavers-pattern-book');
  const handwoven = published.find(section => section.id === 'published-handwoven');
  assert.equal(chandler.title, 'Learning to Weave');
  assert.equal(chandler.families.length, 11);
  assert.equal(dixon.title, dixonCatalog.source.title);
  assert.equal(dixon.families.length, dixonCatalog.groups.length);
  assert.equal(davison.title, davisonCatalog.source.title);
  assert.equal(davison.families.length, davisonCatalog.groups.length);
  assert.equal(handwoven.title, 'Handwoven');
  assert.equal(handwoven.families.length, 43);
  assert.equal(new Set(sections.map(section => section.id)).size, sections.length);
  const sectionFamilies = sections.flatMap(section => section.families);
  assert.deepEqual(sectionFamilies.map(family => family.id).sort(), families.map(family => family.id).sort());
  for (const section of sections) {
    assert.ok(section.families.every(family => Boolean(family.book) === (section.collection === 'published')));
  }
});

test('separate publications retain separate sections even when their category labels match', () => {
  const sections = get(`(() => {
    const original = patternFamilies.find(family => family.book);
    const other = {
      ...original,
      id: 'other-publication-lesson',
      publicationId: 'weaving-quarterly',
      patterns: [],
      memberIds: []
    };
    return buildLibrarySections([original, other]).map(section => ({
      id: section.id,
      collection: section.collection,
      familyIds: section.families.map(family => family.id)
    }));
  })()`);
  assert.equal(sections.length, 2);
  assert.deepEqual(sections.map(section => section.id).sort(), ['published-learning-to-weave', 'published-weaving-quarterly']);
  assert.ok(sections.every(section => section.collection === 'published' && section.familyIds.length === 1));
});


test('every Dixon entry has a source and belongs to exactly one section of its publication', () => {
  const dixonFamilies = families.filter(family => family.publicationId === 'handweavers-pattern-directory');
  assert.ok(dixonCatalog.patterns.length > 0);
  assert.ok(dixonCatalog.groups.length > 0);
  assert.equal(dixonFamilies.length, dixonCatalog.groups.length);
  assert.equal(dixonFamilies.flatMap(family => family.memberIds).length, dixonCatalog.patterns.length);
  const groupIds = new Set(dixonCatalog.groups.map(group => group.id));
  assert.equal(groupIds.size, dixonCatalog.groups.length);
  for (const entry of dixonCatalog.patterns) {
    assert.ok(entry.title && entry.pages && entry.description, `${entry.id}: source context`);
    assert.ok(groupIds.has(entry.groupId), `${entry.id}: known group`);
    assert.equal(families.filter(family => family.memberIds.includes(entry.id)).length, 1, entry.id);
    const family = dixonFamilies.find(candidate => candidate.memberIds.includes(entry.id));
    assert.ok(family, `${entry.id}: belongs to Dixon`);
    const pattern = patterns.find(candidate => candidate.id === entry.id);
    assert.equal(pattern.publicationId, 'handweavers-pattern-directory');
    assert.match(pattern.source, /Anne Dixon/);
    assert.ok(pattern.source.includes(dixonCatalog.source.title));
    assert.equal(get(`resolveFamilyRoute(${JSON.stringify(entry.id)}).focusPattern.id`), entry.id);
    assert.equal(get(`resolveFamilyRoute(${JSON.stringify(entry.id)}).family.id`), family.id);
  }
});

test('Dixon contains patterns only, without PDF or source-image entries', () => {
  assert.equal(dixonCatalog.patterns.length, 571);
  assert.ok(!fs.existsSync(path.join(root, 'assets/patterns/dixon-pages')));
  for (const entry of dixonCatalog.patterns) {
    assert.ok(!entry.referenceOnly && !entry.referenceImage, entry.id);
    assert.ok(entry.threading.length && entry.lifts.length, entry.id);
    assert.ok(!entry.id.startsWith('dixon-page-'), entry.id);
  }
});

test('editable Dixon drafts preserve every source threading, lift, and color assignment through transfer', () => {
  const editable = dixonCatalog.patterns.filter(entry => !entry.referenceOnly);
  assert.ok(editable.length > 0);
  for (const entry of editable) {
    const pattern = patterns.find(candidate => candidate.id === entry.id);
    const draft = pattern.draft;
    const label = entry.id;
    assert.ok(Number.isInteger(entry.shafts) && entry.shafts > 0, label);
    assert.ok(entry.threading.length > 0 && entry.lifts.length > 0, label);
    assert.equal(draft.shafts, entry.shafts, label);
    assert.equal(draft.warp, entry.threading.length, label);
    assert.equal(draft.picks, entry.lifts.length * (entry.tabby ? 2 : 1), label);
    assert.deepEqual(warpShafts(draft), entry.threading, label);
    const palette = draft.patternColors;
    for (let warp = 0; warp < draft.warp; warp++) {
      assert.ok(Number.isInteger(entry.threading[warp]) && entry.threading[warp] >= 1 && entry.threading[warp] <= entry.shafts, label);
      const assigned = draft.threading.map(row => row[warp]).filter(Boolean);
      assert.equal(assigned.length, 1, label);
      const colorIndex = entry.warpColors?.[warp % entry.warpColors.length] ?? 0;
      assert.equal(assigned[0], palette[colorIndex].id, label);
    }
    for (let pick = 0; pick < draft.picks; pick++) {
      const sourceIndex = entry.tabby ? Math.floor(pick / 2) : pick;
      const isTabby = entry.tabby && pick % 2;
      const expected = isTabby ? entry.tabby[sourceIndex % entry.tabby.length] : entry.lifts[sourceIndex];
      assert.ok(expected.length <= entry.shafts && (expected.length > 0 || entry.manualTechnique), `${label}: valid shed`);
      assert.equal(new Set(expected).size, expected.length, `${label}: duplicate lifted shaft`);
      assert.ok(expected.every(shaft => Number.isInteger(shaft) && shaft >= 1 && shaft <= entry.shafts), label);
      assert.deepEqual(raised(draft, pick), [...expected].sort((a, b) => a - b), `${label}, pick ${pick + 1}`);
      const assigned = draft.treadling[pick].filter(Boolean);
      assert.equal(assigned.length, 1, label);
      const colorIndex = isTabby ? 0 : entry.weftColors?.[sourceIndex % entry.weftColors.length] ?? 1;
      assert.equal(assigned[0], palette[colorIndex].id, label);
    }
    if (entry.colors) assert.deepEqual(palette.map(color => color.value), entry.colors, label);
    const payload = get(`buildTransferPayload(getPatternById(${JSON.stringify(entry.id)}))`);
    assert.equal(payload.format, 'weaving-draft-data');
    assert.equal(payload.version, 3);
    assert.equal(payload.preview.repeatX, 1);
    assert.equal(payload.preview.repeatY, 1);
    assert.equal(payload.meta.source, pattern.source);
    assert.deepEqual(payload.draft, draft, label);
  }
});

test('Dixon retains source exceptions and expanded repeats', () => {
  const entry = id => dixonCatalog.patterns.find(pattern => pattern.id === id);
  assert.deepEqual(entry('dixon-p029-s01').lifts, [[1, 3], [2, 4]]);
  assert.equal(entry('dixon-p169-s01').threading.length, 42);
  assert.equal(entry('dixon-p185-s01').threading.length, 56);
  assert.equal(entry('dixon-p188-s03').lifts.length, 17);
  assert.equal(entry('dixon-p189-s03').lifts.length, 14);
  assert.match(entry('dixon-p189-s03').description, /caption/);
  assert.ok(entry('dixon-p037-s02'));
  assert.equal(entry('dixon-p153-s01'), undefined);
  assert.equal(entry('dixon-p155-s06'), undefined);
  assert.equal(entry('dixon-p176-s03').lifts.length, 46);
});

test('Davison covers every named source entry while keeping treadling variants together', () => {
  const sourceEntries = davisonManifest.chapters.flatMap(chapter =>
    chapter.entries.map(entry => ({ ...entry, groupId: chapter.id }))
  );
  const sourceById = new Map(sourceEntries.map(entry => [entry.id, entry]));
  assert.equal(davisonManifest.chapters.length, 21);
  assert.equal(sourceEntries.length, 417);
  assert.equal(sourceEntries.filter(entry => entry.kind === 'treadling').length, 40);
  assert.equal(sourceEntries.filter(entry => entry.kind === 'threading').length, 377);
  assert.equal(davisonCatalog.groups.length, 21);
  assert.deepEqual(davisonCatalog.groups.map(group => group.id), davisonManifest.chapters.map(chapter => chapter.id));
  assert.ok(davisonCatalog.patterns.length >= sourceEntries.length);
  assert.equal(new Set(davisonCatalog.patterns.map(entry => entry.id)).size, davisonCatalog.patterns.length);
  const represented = new Set();
  for (const entry of davisonCatalog.patterns) {
    const sourceBaseId = entry.sourceBaseId || entry.id;
    const sourceEntry = sourceById.get(sourceBaseId);
    assert.ok(sourceEntry, `${entry.id}: known named source entry`);
    assert.equal(entry.groupId, sourceEntry.groupId, entry.id);
    assert.ok(entry.title && entry.description && entry.pages, `${entry.id}: source context`);
    represented.add(sourceBaseId);
  }
  assert.deepEqual([...represented].sort(), [...sourceById.keys()].sort());
});

test('Davison preserves the source-labeled sampler series and shared threadings', () => {
  const expected = new Map([
    ['davison-ch02-n003', 21],
    ['davison-ch02-n004', 11],
    ['davison-ch05-n008', 7],
  ]);
  for (const [sourceBaseId, count] of expected) {
    const variants = davisonCatalog.patterns.filter(entry => entry.sourceBaseId === sourceBaseId);
    assert.equal(variants.length, count, sourceBaseId);
    assert.ok(variants.every(entry =>
      JSON.stringify(entry.threading) === JSON.stringify(variants[0].threading)
    ), `${sourceBaseId}: shared threading`);
  }
});

test('Davison preserves every Swedish Lace and Quaker Ladies version', () => {
  const expected = new Map([
    ['davison-ch11-n001', { variants: 3, ends: 34 }],
    ['davison-ch11-n003', { variants: 2, ends: 58 }],
    ['davison-ch13-n005', { variants: 9, ends: 26 }],
  ]);
  for (const [sourceBaseId, source] of expected) {
    const variants = davisonCatalog.patterns.filter(entry => entry.sourceBaseId === sourceBaseId);
    assert.equal(variants.length, source.variants, sourceBaseId);
    assert.ok(variants.every(entry => entry.threading.length === source.ends), sourceBaseId);
  }
  const quaker = davisonCatalog.patterns.filter(entry => entry.sourceBaseId === 'davison-ch13-n005');
  assert.equal(quaker.filter(entry => entry.tabby).length, 7);
  assert.notDeepEqual(quaker.at(-1).lifts, quaker.at(-2).lifts);
});

test('Davison alternate treadlings share one library choice and render together', () => {
  const groups = get(`patternFamilies
    .filter(family => family.publicationId === 'handweavers-pattern-book')
    .flatMap(family => getBookPatternGroups(family))
    .map(group => ({ id: group.id, title: group.title, ids: group.patterns.map(pattern => pattern.id) }))`);
  assert.equal(groups.length, 417);
  const birdseye = groups.find(group => group.id === 'davison-ch02-n003');
  assert.equal(birdseye.ids.length, 21);
  assert.equal(birdseye.title, 'Traditional Bird’s Eye');
  const linkedVariant = birdseye.ids.at(-1);
  const visible = get(`(() => {
    const route = resolveFamilyRoute(${JSON.stringify(linkedVariant)});
    selectedFamily = route.family;
    selectedBookPattern = route.focusPattern;
    return getVisiblePatterns().map(pattern => pattern.id);
  })()`);
  assert.deepEqual(visible, birdseye.ids);
  assert.equal(get(`resolveFamilyRoute(${JSON.stringify(linkedVariant)}).focusPattern.id`), linkedVariant);
  assert.ok(get(`patternFamilies.filter(family => family.book
    && family.publicationId !== 'handweavers-pattern-book')
    .every(family => getBookPatternGroups(family).length === family.patterns.length)`));
});

test('Davison keeps the full continued and multi-row threadings', () => {
  const expectedEnds = new Map([
    ['davison-ch11-n014', 209],
    ['davison-ch18-n002', 332],
    ['davison-ch18-n003', 340],
    ['davison-ch18-n014', 292],
    ['davison-ch19-n003', 480],
    ['davison-ch17-n001', 77],
    ['davison-ch17-n017', 82],
    ['davison-ch18-n005', 142],
    ['davison-ch21-n014', 90],
    ['davison-ch21-n021', 82],
  ]);
  for (const [sourceBaseId, ends] of expectedEnds) {
    const variants = davisonCatalog.patterns.filter(entry => entry.sourceBaseId === sourceBaseId);
    assert.ok(variants.length > 0, sourceBaseId);
    assert.ok(variants.every(entry => entry.threading.length === ends), sourceBaseId);
  }
});

test('every Davison variant is numeric, editable, and preserved through transfer', () => {
  for (const entry of davisonCatalog.patterns) {
    const label = entry.id;
    assert.ok(Number.isInteger(entry.shafts) && entry.shafts > 0, label);
    assert.ok(entry.threading.length > 0 && entry.lifts.length > 0, label);
    assert.ok(entry.threading.every(shaft => Number.isInteger(shaft) && shaft >= 1 && shaft <= entry.shafts), label);
    for (const lift of entry.lifts) {
      assert.ok(lift.length > 0 && lift.length < entry.shafts, `${label}: valid shed`);
      assert.equal(new Set(lift).size, lift.length, `${label}: duplicate lifted shaft`);
      assert.ok(lift.every(shaft => Number.isInteger(shaft) && shaft >= 1 && shaft <= entry.shafts), label);
    }
    const pattern = patterns.find(candidate => candidate.id === entry.id);
    assert.ok(pattern, label);
    assert.equal(pattern.publicationId, 'handweavers-pattern-book');
    assert.match(pattern.source, /Marguerite Porter Davison/);
    assert.equal(pattern.draft.warp, entry.threading.length, label);
    assert.equal(pattern.draft.picks, entry.lifts.length * (entry.tabby ? 2 : 1), label);
    assert.deepEqual(warpShafts(pattern.draft), entry.threading, label);
    const payload = get(`buildTransferPayload(getPatternById(${JSON.stringify(entry.id)}))`);
    assert.equal(payload.format, 'weaving-draft-data');
    assert.equal(payload.version, 3);
    assert.equal(payload.meta.source, pattern.source);
    assert.deepEqual(payload.draft, pattern.draft, label);
  }
});

test('search covers every draft and finds matching weaves across all collections', () => {
  const ids = get('buildPatternSearchIndex().map(entry => entry.pattern.id)');
  assert.deepEqual(ids.sort(), patterns.map(pattern => pattern.id).sort());
  assert.equal(new Set(ids).size, patterns.length);
  assert.ok(get('patterns.filter(pattern => pattern.publicationId).every(pattern => Number.isInteger(pattern.shafts))'));
  const results = query => get(`filterPatternSearchEntries(buildPatternSearchIndex(), ${JSON.stringify(query)}).map(entry => ({id: entry.pattern.id, collection: entry.collectionId}))`);
  assert.equal(results('   ').length, patterns.length);
  const twills = results('twill');
  const twillCollections = new Set(twills.map(entry => entry.collection));
  ['basic', 'handweavers-pattern-directory', 'handweavers-pattern-book', 'learning-to-weave', 'handwoven'].forEach(collection =>
    assert.ok(twillCollections.has(collection), collection)
  );
  assert.deepEqual(results('TWÍLL'), twills);
  const dixonTwills = results('Dixon twill');
  assert.ok(dixonTwills.length > 0 && dixonTwills.length < twills.length);
  assert.ok(dixonTwills.every(entry => entry.collection === 'handweavers-pattern-directory'));
  assert.ok(results("monk's belt").length > 0);
  assert.deepEqual(results('unfindableweavexyz'), []);
});

test('Handwoven is organized by issue and every entry is an editable credited draft', () => {
  assert.equal(handwovenCatalog.groups.length, 43);
  assert.ok(handwovenCatalog.patterns.length > 0);
  const correctedIssueCounts = {
    'handwoven-2023-05-06': 15,
    'handwoven-2024-i-winter': 19,
    'handwoven-2024-ii-spring': 14,
    'handwoven-2024-iii-summer': 9,
    'handwoven-2025-iii-summer': 19,
    'handwoven-2026-iii-summer': 26
  };
  for (const [groupId, count] of Object.entries(correctedIssueCounts)) {
    const entries = handwovenCatalog.patterns.filter(entry => entry.groupId === groupId);
    assert.equal(entries.length, count, groupId);
    assert.ok(entries.every(entry => entry.threading.length > 32), `${groupId}: usable threading sample`);
  }
  for (const [groupId, count] of Object.entries({
    'handwoven-2024-iv-fall': 37,
    'handwoven-2025-i-winter': 24,
    'handwoven-2025-ii-spring': 22,
    'handwoven-2025-iv-fall': 32
  })) {
    assert.equal(handwovenCatalog.patterns.filter(entry => entry.groupId === groupId).length, count, groupId);
  }
  for (const [id, ends, picks] of [
    ['hw-2023-05-06-p48-s01', 527, 821],
    ['hw-2023-05-06-p51-s01', 505, 579],
    ['hw-2023-05-06-p54-s01', 255, 1657],
    ['hw-2024-i-winter-p22-s01', 399, 895],
    ['hw-2024-i-winter-p60-s06', 432, 1512],
    ['hw-2024-ii-spring-p38-s01', 951, 2713],
    ['hw-2024-iii-summer-p24-s01', 121, 2049],
    ['hw-2025-iii-summer-p18-s01', 660, 852],
    ['hw-2026-iii-summer-p42-s01', 395, 910]
  ]) {
    const entry = handwovenCatalog.patterns.find(candidate => candidate.id === id);
    assert.deepEqual(entry.originalSize ? [entry.originalSize.warp, entry.originalSize.picks]
      : [entry.threading.length, entry.lifts.length], [ends, picks], id);
  }
  assert.equal(new Set(handwovenCatalog.patterns.map(entry => entry.id)).size, handwovenCatalog.patterns.length);
  const groupIds = new Set(handwovenCatalog.groups.map(group => group.id));
  for (const group of handwovenCatalog.groups) {
    assert.match(group.title, /20\d{2}$/);
    assert.ok(handwovenCatalog.patterns.some(entry => entry.groupId === group.id), group.id);
  }
  for (const entry of handwovenCatalog.patterns) {
    assert.ok(groupIds.has(entry.groupId), entry.id);
    assert.ok(entry.title && entry.pages && entry.description && entry.designer, `${entry.id}: context`);
    assert.ok(entry.threading.length && entry.lifts.length, entry.id);
    assert.ok(!entry.referenceOnly && !entry.referenceImage, entry.id);
    const pattern = patterns.find(candidate => candidate.id === entry.id);
    assert.match(pattern.source, /Handwoven/);
    assert.match(pattern.source, new RegExp(entry.designer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(get(`resolveFamilyRoute(${JSON.stringify(entry.id)}).focusPattern.id`), entry.id);
    const payload = get(`buildTransferPayload(getPatternById(${JSON.stringify(entry.id)}))`);
    assert.equal(payload.format, 'weaving-draft-data');
    assert.deepEqual(payload.draft, pattern.draft);
  }
  assert.equal(get(`filterPatternSearchEntries(buildPatternSearchIndex(), 'Handwoven').length`), handwovenCatalog.patterns.length);
  assert.ok(handwovenCatalog.patterns.every(entry => !entry.manualTechnique));
});

test('reduced drafts retain usable samples and notes with original dimensions', () => {
  const reduced = [...dixonCatalog.patterns, ...handwovenCatalog.patterns].filter(entry => entry.originalSize);
  assert.equal(reduced.length, 80);
  for (const entry of reduced) {
    const pattern = patterns.find(p => p.id === entry.id);
    const draft = pattern.draft;
    for (const axis of ['warp', 'picks']) {
      assert.ok(draft[axis] <= entry.originalSize[axis], entry.id);
      if (draft[axis] < entry.originalSize[axis]) assert.ok(draft[axis] >= 96, entry.id);
      assert.ok(pattern.repeatNote.includes(entry.originalSize[axis].toLocaleString('en-US')), entry.id);
    }
    const payload = get(`buildTransferPayload(getPatternById(${JSON.stringify(entry.id)}))`);
    assert.equal(payload.meta.notes, pattern.repeatNote);
    assert.deepEqual(payload.draft, draft);
  }
  const tropical = patterns.find(p => p.id === 'hw-2026-iii-summer-p50-s01');
  assert.deepEqual([tropical.draft.warp, tropical.draft.picks], [368, 96]);
  assert.match(tropical.repeatNote, /5,542 picks/);
  assert.match(tropical.repeatNote, /partway/);
});

test('repeat reduction preserves colors, tabby phase, partial repeats, and unique borders', async () => {
  const { reducePattern, repeatKeys } = await import('../tools/reduce-pattern-repeats.mjs');
  const original = {
    id: 'test', shafts: 4,
    threading: Array.from({ length: 601 }, (_, i) => i % 4 + 1),
    lifts: Array.from({ length: 501 }, (_, i) => [i % 3 + 1]),
    warpColors: [0, 0, 1, 1, 2, 2], weftColors: [0, 1, 2, 3, 4], tabby: [[1, 3], [2, 4]]
  };
  const reduced = reducePattern(original);
  assert.deepEqual(reduced.originalSize, { warp: 601, picks: 1002 });
  assert.equal(reduced.threading.length, 96);
  assert.equal(reduced.lifts.length, 60);
  const before = repeatKeys(original), after = repeatKeys(reduced);
  for (const axis of ['warp', 'picks']) {
    assert.deepEqual(before[axis], before[axis].map((_, i) => after[axis][i % after[axis].length]));
  }
  const bordered = structuredClone(original);
  bordered.threading[0] = 4;
  bordered.lifts[0] = [1, 2, 3];
  assert.equal(reducePattern(bordered), bordered);
  assert.equal(reducePattern(reduced), reduced);
});
