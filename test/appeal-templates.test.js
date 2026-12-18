'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  TEMPLATES,
  getTemplate,
  renderTemplate,
  listTemplates,
  parseDurationMins,
  shouldAutoAppeal,
  MIN_APPEAL_MINS,
} = require('../src/appeal-templates');

// --- parseDurationMins ---

test('parseDurationMins: minutes', () => {
  assert.equal(parseDurationMins('5 minutes'), 5);
  assert.equal(parseDurationMins('30 min'), 30);
  assert.equal(parseDurationMins('1 minute'), 1);
});

test('parseDurationMins: hours', () => {
  assert.equal(parseDurationMins('2 hours'), 120);
  assert.equal(parseDurationMins('1 hr'), 60);
  assert.equal(parseDurationMins('3h'), 180);
});

test('parseDurationMins: days', () => {
  assert.equal(parseDurationMins('7 days'), 7 * 1440);
  assert.equal(parseDurationMins('1 day'), 1440);
  assert.equal(parseDurationMins('30d'), 30 * 1440);
});

test('parseDurationMins: weeks', () => {
  assert.equal(parseDurationMins('2 weeks'), 2 * 10080);
  assert.equal(parseDurationMins('1 week'), 10080);
  assert.equal(parseDurationMins('1w'), 10080);
});

test('parseDurationMins: months', () => {
  assert.equal(parseDurationMins('1 month'), 43200);
  assert.equal(parseDurationMins('2m'), 2 * 43200);
});

test('parseDurationMins: mixed durations', () => {
  assert.equal(parseDurationMins('1 hour 30 minutes'), 90);
  assert.equal(parseDurationMins('2 days 3 hours'), 2 * 1440 + 180);
});

test('parseDurationMins: no match returns 0', () => {
  assert.equal(parseDurationMins('no duration here'), 0);
  assert.equal(parseDurationMins(''), 0);
  assert.equal(parseDurationMins(undefined), 0);
  assert.equal(parseDurationMins(null), 0);
  assert.equal(parseDurationMins(123), 0);
});

test('parseDurationMins: case insensitive', () => {
  assert.equal(parseDurationMins('5 Minutes'), 5);
  assert.equal(parseDurationMins('2 HOURS'), 120);
  assert.equal(parseDurationMins('1 Day'), 1440);
});

// --- shouldAutoAppeal ---

test('shouldAutoAppeal: returns true for >10 min restriction', () => {
  assert.equal(shouldAutoAppeal('Restriction', 'Your LIVE was restricted for 30 days'), true);
  assert.equal(shouldAutoAppeal('Restricted for 1 hour', ''), true);
  assert.equal(shouldAutoAppeal('', '15 minutes suspension'), true);
});

test('shouldAutoAppeal: returns true for 0 (unknown duration)', () => {
  assert.equal(shouldAutoAppeal('Violation', 'You violated our guidelines'), true);
  assert.equal(shouldAutoAppeal('', ''), true);
});

test('shouldAutoAppeal: returns false for <=10 min restriction', () => {
  assert.equal(shouldAutoAppeal('', '5 minutes'), false);
  assert.equal(shouldAutoAppeal('10 min cooldown', ''), false);
  assert.equal(shouldAutoAppeal('', '1 minute warning'), false);
});

test('MIN_APPEAL_MINS is 10', () => {
  assert.equal(MIN_APPEAL_MINS, 10);
});

// --- TEMPLATES ---

test('TEMPLATES has 4 entries with correct ids', () => {
  assert.equal(TEMPLATES.length, 4);
  assert.deepEqual(TEMPLATES.map((t) => t.id), [
    'reddit-factual',
    'reddit-integrity',
    'terms-authorization',
    'terms-ownership',
  ]);
});

test('each template has id, name, and fn', () => {
  for (const t of TEMPLATES) {
    assert.equal(typeof t.id, 'string');
    assert.equal(typeof t.name, 'string');
    assert.equal(typeof t.fn, 'function');
  }
});

// --- getTemplate ---

test('getTemplate returns matching template', () => {
  assert.equal(getTemplate('reddit-integrity').id, 'reddit-integrity');
  assert.equal(getTemplate('terms-authorization').id, 'terms-authorization');
  assert.equal(getTemplate('terms-ownership').id, 'terms-ownership');
});

test('getTemplate falls back to first template for unknown id', () => {
  assert.equal(getTemplate('nonexistent').id, 'reddit-factual');
  assert.equal(getTemplate(undefined).id, 'reddit-factual');
});

// --- listTemplates ---

test('listTemplates returns id and name only', () => {
  const list = listTemplates();
  assert.equal(list.length, 4);
  for (const t of list) {
    assert.ok(t.id);
    assert.ok(t.name);
    assert.equal(Object.keys(t).length, 2);
  }
});

// --- renderTemplate ---

test('renderTemplate: reddit-factual with full context', () => {
  const text = renderTemplate('reddit-factual', {
    title: 'Integrity and Authenticity',
    streamDate: '2026-12-18',
    streamTime: '14:30:00',
    accountHandle: 'my_handle',
  });
  assert.ok(text.includes('2026-12-18'));
  assert.ok(text.includes('14:30:00'));
  assert.ok(text.includes('my_handle'));
  assert.ok(text.includes('Integrity and Authenticity'));
  assert.ok(text.includes('manual review'));
});

test('renderTemplate: reddit-factual with empty context uses placeholders', () => {
  const text = renderTemplate('reddit-factual', {});
  assert.ok(text.includes('[date]'));
  assert.ok(text.includes('[time]'));
  assert.ok(text.includes('[handle]'));
  assert.ok(text.includes('Community Guidelines violation'));
});

test('renderTemplate: reddit-integrity with full context', () => {
  const text = renderTemplate('reddit-integrity', {
    title: 'Duplicate ban',
    streamDate: '2026-12-18',
    streamTime: '15:00:00',
    accountHandle: 'test_user',
  });
  assert.ok(text.includes('Duplicate ban'));
  assert.ok(text.includes('test_user'));
  assert.ok(text.includes('duplicate flags'));
});

test('renderTemplate: reddit-integrity with empty context', () => {
  const text = renderTemplate('reddit-integrity', {});
  assert.ok(text.includes('[handle]'));
  assert.ok(text.includes('Integrity and Authenticity violation'));
});

test('renderTemplate: terms-authorization with full context', () => {
  const text = renderTemplate('terms-authorization', {
    title: 'Community Guidelines',
    streamDate: '2026-12-18',
    streamTime: '16:00:00',
    accountHandle: 'streamer1',
  });
  assert.ok(text.includes('test broadcast'));
  assert.ok(text.includes('authorization'));
  assert.ok(text.includes('same network'));
  assert.ok(text.includes('content change'));
  assert.ok(text.includes('chance'));
});

test('renderTemplate: terms-authorization with empty context', () => {
  const text = renderTemplate('terms-authorization', {});
  assert.ok(text.includes('[handle]'));
});

test('renderTemplate: terms-ownership with full context', () => {
  const text = renderTemplate('terms-ownership', {
    title: 'Integrity and Authenticity',
    streamDate: '2026-12-18',
    streamTime: '17:00:00',
    accountHandle: 'owner_acct',
  });
  assert.ok(text.includes('personal account'));
  assert.ok(text.includes('same network'));
  assert.ok(text.includes('known to me'));
  assert.ok(text.includes('content change'));
  assert.ok(text.includes('obviously'));
  assert.ok(text.includes('chance'));
});

test('renderTemplate: terms-ownership with empty context', () => {
  const text = renderTemplate('terms-ownership', {});
  assert.ok(text.includes('[handle]'));
  assert.ok(text.includes('Integrity and Authenticity'));
});

test('renderTemplate falls back to reddit-factual for unknown id', () => {
  const text = renderTemplate('unknown', { title: 'Test' });
  assert.ok(text.includes('Dear TikTok Review Team'));
});

// --- Template content validation ---

test('reddit-factual mentions key Reddit-sourced advice', () => {
  const text = renderTemplate('reddit-factual', { title: 'T' });
  assert.ok(text.includes('manual review'));
  assert.ok(text.includes('original'));
  assert.ok(text.includes('Community Guidelines'));
});

test('reddit-integrity mentions duplicate flags and manual review', () => {
  const text = renderTemplate('reddit-integrity', { title: 'T' });
  assert.ok(text.includes('duplicate'));
  assert.ok(text.includes('manual review'));
});

test('terms-authorization uses requested terms', () => {
  const text = renderTemplate('terms-authorization', { title: 'T' });
  const lower = text.toLowerCase();
  assert.ok(lower.includes('test'));
  assert.ok(lower.includes('authorization'));
  assert.ok(lower.includes('network'));
  assert.ok(lower.includes('content change') || lower.includes('content'));
  assert.ok(lower.includes('chance'));
});

test('terms-ownership uses requested terms', () => {
  const text = renderTemplate('terms-ownership', { title: 'T' });
  const lower = text.toLowerCase();
  assert.ok(lower.includes('known'));
  assert.ok(lower.includes('network'));
  assert.ok(lower.includes('obviously') || lower.includes('intentional'));
  assert.ok(lower.includes('ownership'));
  assert.ok(lower.includes('chance'));
  assert.ok(lower.includes('content change') || lower.includes('content'));
});
