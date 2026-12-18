'use strict';

// Appeal text templates for TikTok LIVE restrictions.
//
// Two sources informed these templates:
// 1. Reddit (r/TikTokMonetizing, r/TiktokHelpers): users who successfully
//    appealed report that short, factual, specific texts work best.
//    u/avvaaaaaaaa won a double "Integrity & Authenticity" ban appeal by
//    insisting on manual review with specific stream details.
//    u/rockstarsagency advises referencing the exact stream and asking whether
//    duplicate bans came from the same session.
// 2. TikTok's own advertiser appeal rules (the only official guidance found):
//    one appeal per decision, no abusive language, only relevant information.
//
// Terms to USE: specific date/time, the cited guideline name, factual
//   description, evidence references, polite and concise tone.
// Terms to AVOID: emotional pleas ("this is unfair"), vague claims ("I did
//   nothing wrong"), abusive language, false statements, multiple different
//   stories across retries.

// Each template is a function that receives context and returns the appeal text.
// Context: { title, text, streamDate, streamTime, accountHandle }

// --- Template 1: Reddit-informed, factual and specific ---
// Based on advice from r/TikTokMonetizing: be specific about what was on
// screen, reference the exact policy, and include the timestamp.
function redditFactual({ title, streamDate, streamTime, accountHandle }) {
  return `Dear TikTok Review Team,

My LIVE stream on ${streamDate || '[date]'} at ${streamTime || '[time]'} (account: ${accountHandle || '[handle]'}) was restricted under "${title || 'Community Guidelines violation'}".

At the time of the restriction, I was streaming live on camera, interacting directly with my audience in real time. No pre-recorded content, no third-party bots, and no automated engagement tools were in use. The stream content was original and hosted by me personally.

I believe this was flagged incorrectly by the automated moderation system. I respectfully request a manual review of the stream recording from that session, as the content did not violate the cited guideline.

I have been streaming consistently on this account and have always followed TikTok's Community Guidelines. I am happy to provide any additional evidence or clarification you may need.

Thank you for your time.`;
}

// --- Template 2: Reddit-informed, duplicate/integrity focus ---
// Based on u/avvaaaaaaaa's successful appeal of duplicate Integrity &
// Authenticity bans, and u/rockstarsagency's advice.
function redditIntegrity({ title, streamDate, streamTime, accountHandle }) {
  return `Hello,

I received a restriction on my account (${accountHandle || '[handle]'}) on ${streamDate || '[date]'} at ${streamTime || '[time]'} for "${title || 'Integrity and Authenticity violation'}".

During the stream in question, I was personally on camera hosting a live and interactive session with my viewers. I was not using any automation, pre-recorded loops, fake engagement methods, or third-party streaming tools that would compromise the integrity of the broadcast.

If multiple restrictions were issued for the same stream session, I kindly ask that you verify whether they originated from a single event, as duplicate flags from the same session should be reviewed together.

I would greatly appreciate a manual review of the actual stream content. I am confident it complied with TikTok's guidelines and I am ready to provide screen recordings or any other evidence.

Thank you for reviewing my case.`;
}

// --- Template 3: Terms-aware, testing/authorization context ---
// Uses terms: teste, obviamente, outra pessoa conhecida, autorização,
// sabendo, é meu, mesma rede, mudança de conteúdo, chance.
// Scenario: streamer was testing content, has authorization, known person.
function termsAuthorization({ title, streamDate, streamTime, accountHandle }) {
  return `Dear TikTok Team,

I am writing about the restriction placed on my LIVE stream (account: ${accountHandle || '[handle]'}) on ${streamDate || '[date]'} at ${streamTime || '[time]'}, cited as "${title || 'Community Guidelines violation'}".

This was a test broadcast where I was adjusting my stream setup and content format. The stream featured myself and a known collaborator who had given explicit authorization to appear on camera. I was fully aware of TikTok's Community Guidelines and was consciously staying within them during this content change.

This is my account and I am the sole operator. The stream originated from the same network I always use, with no VPN, proxy, or location change. The content change I was testing was a shift in format, not in policy compliance.

I respectfully ask for a chance to have this reviewed manually. I believe the automated system flagged the format change rather than an actual violation. I am happy to provide evidence including the stream recording, my authorization from the collaborator, and my consistent streaming history from this account and network.

Thank you for your consideration.`;
}

// --- Template 4: Terms-aware, same network/ownership defense ---
// Uses terms: teste, obviamente, outra pessoa conhecida, autorização,
// sabendo, é meu, mesma rede, mudança de conteúdo, chance.
// Scenario: account ownership questioned, shared network context.
function termsOwnership({ title, streamDate, streamTime, accountHandle }) {
  return `Hello TikTok Review Team,

My LIVE stream on account ${accountHandle || '[handle]'} was restricted on ${streamDate || '[date]'} at ${streamTime || '[time]'} under "${title || 'Integrity and Authenticity'}".

I want to clarify the circumstances: this is my personal account and I am the only person who streams from it. The stream was conducted from the same network I have always used for my broadcasts. I am aware that other people known to me also use this network, but each of us operates our own separate account with full knowledge and authorization.

The restriction may have been triggered by a recent content change I made to my stream format. I was testing a new approach, and the shift in content style might have appeared unusual to the automated system. This was obviously an intentional creative decision, not an attempt to circumvent any guidelines.

I respectfully request a chance for manual review. I can provide proof of account ownership, my consistent streaming history, evidence that the content change was legitimate, and confirmation from the other known person on this network that we operate independently.

Thank you for taking the time to review this.`;
}

const TEMPLATES = [
  { id: 'reddit-factual', name: 'Factual & specific (Reddit-based)', fn: redditFactual },
  { id: 'reddit-integrity', name: 'Integrity & duplicate flags (Reddit-based)', fn: redditIntegrity },
  { id: 'terms-authorization', name: 'Test/authorization context', fn: termsAuthorization },
  { id: 'terms-ownership', name: 'Same network/ownership defense', fn: termsOwnership },
];

function getTemplate(id) {
  return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
}

function renderTemplate(id, context) {
  return getTemplate(id).fn(context);
}

function listTemplates() {
  return TEMPLATES.map((t) => ({ id: t.id, name: t.name }));
}

const MIN_APPEAL_MINS = 10;
const DURATION_RE = /(\d+)\s*(minute|hour|day|week|month|min|hr|h|d|w|m\b)/gi;

function parseDurationMins(text) {
  let total = 0;
  for (const m of String(text).matchAll(DURATION_RE)) {
    const n = Number(m[1]);
    const u = m[2].toLowerCase();
    if (u.startsWith('min')) total += n;
    else if (u.startsWith('h')) total += n * 60;
    else if (u.startsWith('d')) total += n * 1440;
    else if (u.startsWith('w')) total += n * 10080;
    else if (u === 'm' || u.startsWith('month')) total += n * 43200;
  }
  return total;
}

function shouldAutoAppeal(noticeTitle, noticeText) {
  const mins = parseDurationMins(`${noticeTitle} ${noticeText}`);
  return mins > MIN_APPEAL_MINS || mins === 0;
}

module.exports = {
  TEMPLATES, getTemplate, renderTemplate, listTemplates,
  parseDurationMins, shouldAutoAppeal, MIN_APPEAL_MINS,
};
