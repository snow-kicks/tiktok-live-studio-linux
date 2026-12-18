'use strict';

// Reads TikTok's system notices (inbox group 661) and picks out the ones about
// restrictions and violations. Pure functions, no Electron, so `node --test`
// covers them.

const SYSTEM_GROUP = 661;

// Words TikTok uses in violation / restriction / appeal notices (pt, en, de).
const VIOLATION_RE = /diretriz|viola[çc]|restri[çc]|recurso n|punish|appeal|violation|guideline|restrict|verstoß|widerspruch|community-richtlinien/i;

// The appeal link TikTok puts on restriction notices is a page on tiktok.com.
// Only that exact page is accepted, so nothing else can be opened from a notice.
function safeAppealUrl(schemaUrl) {
  if (typeof schemaUrl !== 'string') return '';
  let u;
  try {
    u = new URL(schemaUrl);
  } catch {
    return '';
  }
  if (u.protocol !== 'https:') return '';
  if (!/(^|\.)tiktok\.com$/.test(u.hostname)) return '';
  if (u.pathname !== '/restrictions/punish_detail') return '';
  return u.toString();
}

function parseAvisos(body) {
  const lists = body?.notice_lists || [];
  const raw = lists.flatMap((l) => l.notice_list || []);
  return raw.map((n) => {
    const notice = n.template_notice?.notice || {};
    const title = notice.title?.title || '';
    const text = notice.content || '';
    const appealUrl = safeAppealUrl(n.template_notice?.schema_url);
    return {
      id: String(n.nid_str || n.nid),
      at: (n.create_time || 0) * 1000,
      title,
      text,
      displayType: n.display_type,
      read: Boolean(n.has_read),
      appealUrl,
      // Restriction notices carry the appeal link; the keyword check also
      // catches score deductions ("due to a recent violation").
      violation: Boolean(appealUrl) || VIOLATION_RE.test(`${title} ${text}`),
    };
  }).sort((a, b) => b.at - a.at);
}

// In-page fetch: runs inside a tiktok.com page, which signs the request itself.
// is_mark_read:0 so watching never marks the user's notices as read.
function fetchScript(count = 20) {
  const groupList = JSON.stringify([{ count, is_mark_read: 0, group: SYSTEM_GROUP, max_time: 0, min_time: 0 }]);
  return `(async () => {
    const r = await fetch('/api/inbox/notice_list/?aid=1988&app_name=tiktok_web&device_platform=web_pc&group_list='
      + encodeURIComponent(${JSON.stringify(groupList)}), { credentials: 'include' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  })()`;
}

module.exports = { SYSTEM_GROUP, VIOLATION_RE, safeAppealUrl, parseAvisos, fetchScript };
