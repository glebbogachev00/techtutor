// Trial forms: save the family's details, then send them on to pick a time.
//
// Each submission goes to two places at once. The admin app saves the lead and
// emails the family; Web3Forms emails the team. Either one is enough for us to
// reach them, so the form only fails when both do.
(function () {
  'use strict';

  const ADMIN_BOOKING_ENDPOINT = 'https://admin.techtutor.academy/api/schedule/book';
  const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
  // js/trial-times.js reads this on the next page. It stays in this browser
  // tab, so nothing about the family ever goes into a URL.
  const LEAD_KEY = 'tt_lead';

  const vi = (document.documentElement.lang || '').toLowerCase().startsWith('vi');
  const TEXT = vi
    ? {
        sending: 'Đang gửi…',
        failed: 'Chưa gửi được. Bạn vui lòng thử lại, hoặc nhắn Zalo cho chúng tôi: 0902 776 753.',
      }
    : {
        sending: 'Sending…',
        failed: 'That did not go through. Please try again, or message us on Zalo or WhatsApp.',
      };

  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // True when the server says it has it. Never rejects.
  async function post(url, options, timeoutMs, accepted) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const response = await fetch(url, { method: 'POST', signal: abort.signal, ...options });
      const data = await response.json();
      if (response.ok && accepted(data)) return true;
      console.error('Form not accepted by', url, data);
    } catch (error) {
      console.error('Form not sent to', url, error);
    } finally {
      clearTimeout(timer);
    }
    return false;
  }

  function referralCode(data) {
    if (data.get('referral_code')) return data.get('referral_code');
    try {
      const kept = sessionStorage.getItem('tt_ref');
      if (kept) return kept;
    } catch (e) { /* storage blocked */ }
    return window.TechTutorReferral ? window.TechTutorReferral.get() : null;
  }

  function saveLead(data, leadId) {
    return post(ADMIN_BOOKING_ENDPOINT, {
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        bookingType: 'lead',
        leadId,
        lang: vi ? 'vn' : 'en',
        parentName: data.get('parent_name'),
        contact: data.get('contact'),
        email: data.get('email'),
        childAge: data.get('child_age'),
        source: data.get('source_page') || window.location.pathname,
        referralCode: referralCode(data),
      }),
    }, 8000, (d) => d.ok);
  }

  function emailTeam(data) {
    // Web3Forms uses a field named `email` as the reply-to and rejects anything
    // else in it, so a phone number stays in `contact` only.
    const contact = String(data.get('contact') || '').trim();
    if (!data.get('email') && EMAIL.test(contact)) data.append('email', contact);
    return post(WEB3FORMS_ENDPOINT, { body: data }, 15000, (d) => d.success);
  }

  function rememberLead(leadId) {
    try {
      if (leadId) sessionStorage.setItem(LEAD_KEY, JSON.stringify({ id: leadId }));
      else sessionStorage.removeItem(LEAD_KEY);
    } catch (e) { /* storage blocked: they still have the link in the email */ }
  }

  function nextPage(target) {
    const page = target || 'thank-you.html';
    if (page.startsWith('/')) return page;
    const locale = window.location.pathname.split('/').filter(Boolean)[0];
    return `/${locale}/${page}`;
  }

  function wire(form) {
    const button = form.querySelector('[type="submit"]');
    const label = button.textContent;
    let leadId = newId();
    let error = null;

    const busy = (on) => {
      button.disabled = on;
      button.textContent = on ? TEXT.sending : label;
      button.classList.toggle('opacity-70', on);
      button.classList.toggle('cursor-not-allowed', on);
    };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      busy(true);
      if (error) error.remove();

      const data = new FormData(form);
      const saving = saveLead(data, leadId);
      const [saved, emailed] = await Promise.all([saving, emailTeam(data)]);

      if (!saved && !emailed) {
        busy(false);
        error = document.createElement('p');
        error.setAttribute('role', 'alert');
        error.className = 'mt-3 text-sm text-center text-red-700';
        error.textContent = TEXT.failed;
        button.insertAdjacentElement('afterend', error);
        return;
      }

      // The offer popup promises the free courses, so those come first there.
      // Its time picker arrives by email instead.
      const offer = data.get('source_page') === 'index-promo-popup';
      rememberLead(saved && !offer ? leadId : null);
      leadId = newId();
      window.location.href = nextPage(data.get('redirect'));
    });

    // Coming back with the browser's Back button restores the page as it was
    // left, which would be a dead "Sending…" button.
    window.addEventListener('pageshow', (event) => { if (event.persisted) busy(false); });
  }

  function start() {
    document.querySelectorAll('form[action*="web3forms.com"]').forEach(wire);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
