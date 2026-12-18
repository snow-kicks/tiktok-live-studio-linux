'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { safeAppealUrl, parseAvisos, fetchScript, SYSTEM_GROUP } = require('../src/avisos-parse');

const APPEAL = 'https://www.tiktok.com/restrictions/punish_detail?punish_id=1&record_id=2&anchor_id=3';

const body = (items) => ({ notice_lists: [{ group: SYSTEM_GROUP, notice_list: items }] });

test('safeAppealUrl accepts only the tiktok.com restriction page', () => {
  assert.equal(safeAppealUrl(APPEAL), APPEAL);
  assert.equal(safeAppealUrl('http://www.tiktok.com/restrictions/punish_detail'), '');
  assert.equal(safeAppealUrl('https://evil.example/restrictions/punish_detail'), '');
  assert.equal(safeAppealUrl('https://www.tiktok.com.evil.example/restrictions/punish_detail'), '');
  assert.equal(safeAppealUrl('https://www.tiktok.com/other/page'), '');
  assert.equal(safeAppealUrl('snssdk1233://restrictions/punish_detail'), '');
  assert.equal(safeAppealUrl(undefined), '');
});

test('parseAvisos flags restriction notices with an appeal link and sorts newest first', () => {
  const out = parseAvisos(body([
    { nid_str: '1', create_time: 100, display_type: 1, has_read: true, template_notice: { notice: { title: { title: 'Welcome' }, content: 'Hi' } } },
    { nid_str: '2', create_time: 300, display_type: 3, template_notice: { notice: { title: { title: 'Recurso não aprovado' }, content: 'viola nossas Diretrizes da Comunidade' }, schema_url: APPEAL } },
    { nid_str: '3', create_time: 200, display_type: 1, template_notice: { notice: { title: { title: '1 ponto descontado' }, content: 'Devido a uma violação recente, sua pontuação é de 99.' } } },
  ]));
  assert.deepEqual(out.map((n) => n.id), ['2', '3', '1']);
  assert.equal(out[0].violation, true);
  assert.equal(out[0].appealUrl, APPEAL);
  assert.equal(out[1].violation, true);
  assert.equal(out[1].appealUrl, '');
  assert.equal(out[2].violation, false);
  assert.equal(out[2].read, true);
  assert.equal(out[0].at, 300_000);
});

test('parseAvisos tolerates an empty or odd response', () => {
  assert.deepEqual(parseAvisos(null), []);
  assert.deepEqual(parseAvisos({}), []);
  assert.deepEqual(parseAvisos({ notice_lists: [{ notice_list: null }] }), []);
  assert.equal(parseAvisos(body([{ nid: 7, create_time: 1 }]))[0].id, '7');
});

test('fetchScript reads the system group without marking notices as read', () => {
  const s = fetchScript(20);
  assert.match(s, /\/api\/inbox\/notice_list\//);
  assert.match(s, /661/);
  // The group list is embedded as an escaped JSON string inside the script.
  assert.match(s, /is_mark_read\\+":0/);
  assert.doesNotMatch(s, /is_mark_read\\+":1/);
});
