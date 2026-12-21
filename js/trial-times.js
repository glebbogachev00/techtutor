// Lets a family pick times for their free trial, right after the form or later
// from the link in their email. It asks for times; it never books one. The team
// confirms, so nothing here may say "booked".
//
// Needs <section id="trial-times">. Anything marked data-after-times waits until
// the family has answered. If times cannot be loaded the page simply stays as it
// was written, which already says we will be in touch.
(function () {
  'use strict';

  const ADMIN = 'https://admin.techtutor.academy/api/schedule';
  const LEAD_KEY = 'tt_lead';
  const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const MAX_TIMES = 3;
  const DAYS_SHOWN = 8;
  const HOUR = 60 * 60 * 1000;
  // A person confirms each request, so nothing sooner than this is realistic.
  const NOTICE = 12 * HOUR;

  const vi = (document.documentElement.lang || '').toLowerCase().startsWith('vi');
  const T = vi
    ? {
        intro: 'Chúng tôi đã nhận được thông tin của bạn. Giờ bạn chọn giờ học phù hợp nhé.',
        loading: 'Đang tìm giờ trống…',
        title: 'Giờ nào phù hợp với bạn?',
        hint: (zone) => `Chọn tối đa ba khung giờ. Đây là giờ tại nơi bạn ở (${zone}).`,
        later: 'Xem các ngày sau',
        chosen: 'Đã chọn:',
        send: 'Gửi giờ đã chọn',
        sending: 'Đang gửi…',
        none: 'Không có giờ nào phù hợp',
        failed: 'Chưa gửi được. Bạn vui lòng thử lại.',
        sentTitle: 'Đã gửi yêu cầu giờ học',
        sent: 'Chúng tôi sẽ xác nhận một khung giờ trong vòng 24 giờ, qua email hoặc Zalo/WhatsApp.',
        noneTitle: 'Không sao cả',
        noneSent: 'Chúng tôi sẽ nhắn cho bạn trong vòng 24 giờ để cùng tìm giờ phù hợp.',
        alreadyTitle: 'Chúng tôi đã nhận được giờ của bạn',
        ask: 'Con thích làm gì nhất? (không bắt buộc)',
        interests: { games: 'Làm game', apps: 'Ứng dụng và web', ai: 'AI', design: 'Thiết kế 3D', unsure: 'Chưa chắc' },
        thanks: 'Cảm ơn bạn. Vậy là xong rồi.',
        expiredTitle: 'Liên kết này không còn dùng được',
        expired: 'Bạn nhắn Zalo cho chúng tôi theo số 0902 776 753, hoặc gửi email đến hello@techtutor.academy, chúng tôi sẽ tìm giờ cho bạn.',
      }
    : {
        intro: 'We have your details. Now pick a time that suits you.',
        loading: 'Finding open times…',
        title: 'When suits you?',
        hint: (zone) => `Choose up to three times. They are shown in your time zone (${zone}).`,
        later: 'Later dates',
        chosen: 'Chosen:',
        send: 'Send my times',
        sending: 'Sending…',
        none: 'None of these work',
        failed: 'That did not go through. Please try again.',
        sentTitle: 'Time requested',
        sent: 'We will confirm one within 24 hours, by email or Zalo/WhatsApp.',
        noneTitle: 'No problem',
        noneSent: 'We will message you within 24 hours to find a time together.',
        alreadyTitle: 'We already have your times',
        ask: 'What is your child most into? (optional)',
        interests: { games: 'Making games', apps: 'Apps and websites', ai: 'AI', design: '3D design', unsure: 'Not sure yet' },
        thanks: 'Thank you. That is everything.',
        expiredTitle: 'This link no longer works',
        expired: 'Message us on Zalo or WhatsApp at +84 902 776 753, or email hello@techtutor.academy, and we will find you a time.',
      };

  const locale = vi ? 'vi-VN' : 'en-GB';
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const dayKey = (ms) => new Date(ms).toLocaleDateString('en-CA');
  const weekday = (ms) => new Date(ms).toLocaleDateString(locale, { weekday: 'short' });
  const date = (ms) => new Date(ms).toLocaleDateString(locale, { day: 'numeric', month: vi ? 'numeric' : 'short' });
  const time = (ms) => new Date(ms).toLocaleTimeString(vi ? 'vi-VN' : 'en-US', { hour: 'numeric', minute: '2-digit' });
  const full = (ms) => `${weekday(ms)} ${date(ms)}, ${time(ms)}`;

  function zoneName() {
    if (/^Asia\/(Ho_Chi_Minh|Saigon)$/.test(timeZone)) return vi ? 'giờ Việt Nam' : 'Vietnam time';
    try {
      return new Intl.DateTimeFormat(locale, { timeZoneName: 'longGeneric' })
        .formatToParts(new Date()).find((p) => p.type === 'timeZoneName').value;
    } catch (e) {
      return timeZone;
    }
  }

  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    if (tag === 'button') node.type = 'button';
    return node;
  }

  function readLead() {
    // From the email the id sits after the #. Take it off the address at once,
    // so it is not left in the history or copied along with the link.
    const fromLink = location.hash.slice(1);
    if (UUID.test(fromLink)) {
      history.replaceState(null, '', location.pathname);
      return { id: fromLink };
    }
    try {
      const lead = JSON.parse(sessionStorage.getItem(LEAD_KEY));
      return lead && UUID.test(lead.id) ? lead : null;
    } catch (e) {
      return null;
    }
  }

  function keepLead(lead) {
    try { sessionStorage.setItem(LEAD_KEY, JSON.stringify(lead)); } catch (e) { /* storage blocked */ }
  }

  async function save(body) {
    const response = await fetch(`${ADMIN}/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }

  // One start per hour is plenty to choose from, at hours a child is awake.
  function byDay(slots) {
    const days = new Map();
    const earliest = Date.now() + NOTICE;
    let last = -Infinity;
    slots.map((s) => Date.parse(s.start)).sort((a, b) => a - b).forEach((ms) => {
      const hour = new Date(ms).getHours();
      if (ms < earliest || ms - last < HOUR || hour < 7 || hour > 20) return;
      last = ms;
      const key = dayKey(ms);
      if (!days.has(key)) days.set(key, []);
      days.get(key).push(ms);
    });
    return [...days.values()];
  }

  async function loadDays() {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 12000);
    try {
      const response = await fetch(`${ADMIN}/slots?days=28`, { signal: abort.signal });
      if (!response.ok) return [];
      return byDay((await response.json()).slots || []);
    } catch (e) {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  const CHIP = 'rounded-2xl py-3 text-sm font-semibold transition disabled:opacity-40 disabled:cursor-default ';
  const chipStyle = (on, wide) => CHIP + (wide ? 'px-5 ' : 'px-2 ') + (on ? 'bg-primary text-white' : 'bg-slate-100 text-ink hover:bg-slate-200');

  function start() {
    const root = document.getElementById('trial-times');
    if (!root) return;
    const intro = document.getElementById('trial-intro');
    const later = document.querySelectorAll('[data-after-times]');
    const introWas = intro && intro.textContent;
    const lead = readLead();

    const waiting = (on) => {
      later.forEach((n) => { n.style.display = on ? 'none' : ''; });
      if (intro) intro.textContent = on ? T.intro : introWas;
    };

    function show(...nodes) {
      root.hidden = false;
      root.replaceChildren(...nodes);
    }

    function message(title, body) {
      const h = el('h2', 'text-2xl font-black text-ink', title);
      h.tabIndex = -1;
      h.style.outline = 'none';
      return [h, el('p', 'mx-auto mt-3 max-w-md text-base leading-relaxed text-slate-600', body)];
    }

    function expired() {
      waiting(false);
      if (intro) intro.hidden = true;
      show(...message(T.expiredTitle, T.expired));
    }

    function answered() {
      const { none, already, times = [] } = lead.answer;
      waiting(false);
      if (intro) intro.hidden = true;
      const nodes = message(none ? T.noneTitle : already ? T.alreadyTitle : T.sentTitle, none ? T.noneSent : T.sent);
      if (times.length) {
        const list = el('p', 'mt-3 text-base font-semibold text-primary');
        list.append(...times.flatMap((ms, i) => (i ? [el('br'), full(ms)] : [full(ms)])));
        nodes.splice(1, 0, list);
      }
      nodes.push(lead.interest ? el('p', 'mt-8 text-sm text-slate-600', T.thanks) : interestQuestion());
      show(...nodes);
      nodes[0].focus({ preventScroll: true });
      // Clear of the sticky header.
      root.style.scrollMarginTop = '6rem';
      root.scrollIntoView({ block: 'start' });
    }

    function interestQuestion() {
      const box = el('div', 'mt-8');
      const question = el('p', 'text-sm font-semibold text-ink', T.ask);
      question.id = 'trial-interest';
      const row = el('div', 'mt-3 flex flex-wrap justify-center gap-2');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-labelledby', question.id);
      Object.entries(T.interests).forEach(([key, label]) => {
        const b = el('button', chipStyle(false, true), label);
        b.onclick = async () => {
          row.querySelectorAll('button').forEach((x) => { x.disabled = true; });
          // Optional, so a failure here is ours to live with, not theirs to fix.
          try {
            await save({ bookingType: 'lead_interest', leadId: lead.id, interest: key });
          } catch (e) {
            console.error('Interest not saved:', e);
          }
          lead.interest = key;
          keepLead(lead);
          const done = el('p', 'text-sm text-slate-600', T.thanks);
          done.setAttribute('role', 'status');
          box.replaceChildren(done);
        };
        row.append(b);
      });
      box.append(question, row);
      return box;
    }

    function picker(days) {
      const chosen = new Set();
      let shown = DAYS_SHOWN;
      let open = 0;

      const heading = el('h2', 'text-2xl font-black text-ink', T.title);
      const hint = el('p', 'mt-2 text-sm text-slate-600', T.hint(zoneName()));
      const dayRow = el('div', 'mt-6 grid grid-cols-4 gap-2');
      const moreRow = el('div', 'mt-2');
      const timeRow = el('div', 'mt-6 grid grid-cols-3 gap-2 sm:grid-cols-4');
      const summary = el('p', 'mt-6 text-sm text-slate-600');
      summary.setAttribute('aria-live', 'polite');
      const sendButton = el('button', 'btn-primary mt-4 w-full disabled:opacity-40 disabled:cursor-default', T.send);
      const noneButton = el('button', 'mt-3 px-4 py-3 text-sm font-semibold text-slate-600 underline', T.none);
      const error = el('p', 'mt-3 text-sm text-red-700');
      error.setAttribute('role', 'alert');

      function draw() {
        dayRow.replaceChildren(...days.slice(0, shown).map((times, i) => {
          const b = el('button', chipStyle(i === open));
          b.setAttribute('aria-pressed', String(i === open));
          b.append(el('span', 'block text-xs font-medium opacity-80', weekday(times[0])), date(times[0]));
          b.onclick = () => { open = i; draw(); dayRow.children[i].focus(); };
          return b;
        }));
        moreRow.replaceChildren();
        if (shown < days.length) {
          const more = el('button', 'px-4 py-3 text-sm font-semibold text-primary', T.later);
          more.onclick = () => { open = shown; shown += DAYS_SHOWN; draw(); dayRow.children[open].focus(); };
          moreRow.append(more);
        }
        timeRow.replaceChildren(...days[open].map((ms, i) => {
          const on = chosen.has(ms);
          const b = el('button', chipStyle(on), time(ms));
          b.setAttribute('aria-pressed', String(on));
          b.disabled = !on && chosen.size >= MAX_TIMES;
          b.onclick = () => { if (on) chosen.delete(ms); else chosen.add(ms); draw(); timeRow.children[i].focus(); };
          return b;
        }));
        summary.textContent = chosen.size ? `${T.chosen} ${[...chosen].sort((a, b) => a - b).map(full).join(' · ')}` : '';
        sendButton.disabled = !chosen.size;
      }

      async function send(none) {
        const times = none ? [] : [...chosen].sort((a, b) => a - b);
        error.textContent = '';
        sendButton.disabled = noneButton.disabled = true;
        sendButton.textContent = T.sending;
        try {
          const reply = await save({
            bookingType: 'lead_times', leadId: lead.id, timeZone, noneWork: none,
            slots: times.map((ms) => new Date(ms).toISOString()),
          });
          lead.answer = reply.already ? { already: true } : { none, times };
          keepLead(lead);
          answered();
        } catch (e) {
          if (e.message === 'lead_not_found') return expired();
          noneButton.disabled = false;
          sendButton.textContent = T.send;
          sendButton.disabled = !chosen.size;
          error.textContent = T.failed;
        }
      }

      sendButton.onclick = () => send(false);
      noneButton.onclick = () => send(true);
      draw();
      show(heading, hint, dayRow, moreRow, timeRow, summary, sendButton, noneButton, error);
    }

    if (!lead) {
      if (root.dataset.needsLead !== undefined) expired();
      return;
    }
    if (lead.answer) return answered();

    waiting(true);
    const loading = el('p', 'py-6 text-sm text-slate-600', T.loading);
    loading.setAttribute('role', 'status');
    show(loading);
    loadDays().then((days) => {
      if (days.length) return picker(days);
      waiting(false);
      // From the email there is no other page underneath, so ask us directly.
      if (root.dataset.needsLead !== undefined) {
        if (intro) intro.hidden = true;
        show(...message(T.noneTitle, T.noneSent));
        save({ bookingType: 'lead_times', leadId: lead.id, timeZone, noneWork: true }).catch(expired);
      } else {
        root.hidden = true;
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
