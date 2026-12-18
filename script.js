// =============================================
// PLOP — Landing Page
// =============================================

// ── Board finder (hero): find / claim your center's board ──────────────────
(function () {
  var q = document.getElementById('finder-q'), box = document.getElementById('finder-results');
  if (!q || !box) return;
  var API = 'https://app.useplop.com/api/boards';
  var t = null, last = '';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function emptyState(term) {
    return '<div class="finder-empty">No board for &ldquo;' + esc(term) + '&rdquo; yet. <a href="https://app.useplop.com">Create your board &rarr;</a> &mdash; it takes about two minutes and arrives stocked with current opportunities.</div>';
  }
  function render(boards, term) {
    if (!term) { box.hidden = true; box.innerHTML = ''; return; }
    if (!boards.length) { box.innerHTML = emptyState(term); box.hidden = false; return; }
    box.innerHTML = boards.map(function (b, i) {
      var action = b.claimable
        ? '<button type="button" class="primary" data-claim="' + i + '">Claim admin access</button>'
        : '<span class="muted">Has an admin team</span><a href="https://app.useplop.com/login">Sign in</a>';
      return '<div class="finder-wrap" data-i="' + i + '"><div class="finder-row">' +
        '<i class="finder-swatch" style="background:' + esc(b.primary_color || '#1A1A2E') + '"></i>' +
        '<b>' + esc(b.name) + '</b>' +
        '<span class="finder-actions"><a href="' + esc(b.url) + '" target="_blank" rel="noopener">Open board</a>' + action + '</span>' +
        '</div></div>';
    }).join('');
    box.hidden = false;
    box.querySelectorAll('button[data-claim]').forEach(function (btn) {
      btn.addEventListener('click', function () { openClaim(boards[+btn.getAttribute('data-claim')], btn.closest('.finder-wrap')); });
    });
  }
  function openClaim(b, wrap) {
    var existing = wrap.querySelector('.finder-claim'); if (existing) { existing.querySelector('input').focus(); return; }
    var el = document.createElement('div'); el.className = 'finder-claim';
    el.innerHTML = '<div class="hd">Claim admin access to ' + esc(b.name) + '</div>' +
      '<div class="grid"><input type="email" placeholder="you@university.edu" autocomplete="email">' +
      '<input type="text" placeholder="Your title (e.g. Director)" maxlength="120"><button type="button">Send my invite</button></div>' +
      '<div class="fine">Use your university email &mdash; we verify it matches ' + esc(b.name) + '. You&rsquo;ll get an invite to set your password.</div><div class="msg"></div>';
    wrap.appendChild(el);
    var inputs = el.querySelectorAll('input'), email = inputs[0], title = inputs[1], btn = el.querySelector('button'), msg = el.querySelector('.msg');
    email.focus();
    function submit() {
      msg.className = 'msg'; msg.textContent = '';
      if (!email.value.trim() || !title.value.trim()) { msg.className = 'msg err'; msg.textContent = 'Email and title are both needed.'; return; }
      btn.disabled = true; btn.textContent = 'Sending…';
      fetch(API + '/' + encodeURIComponent(b.slug) + '/claim', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.value.trim(), title: title.value.trim() })
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); }).then(function (res) {
        if (res.ok && res.d.status === 'invited') { msg.className = 'msg ok'; msg.textContent = '✓ Invite sent to ' + email.value.trim() + ' — open it to set your password and you’re in.'; btn.textContent = 'Sent'; return; }
        if (res.ok && res.d.status === 'pending') { msg.className = 'msg ok'; msg.textContent = '✓ Request received — we’ll confirm and send your invite shortly.'; btn.textContent = 'Requested'; return; }
        msg.className = 'msg err'; msg.textContent = (res.d && res.d.error) || 'Something went wrong — email mike@useplop.com.'; btn.disabled = false; btn.textContent = 'Send my invite';
      }).catch(function () { msg.className = 'msg err'; msg.textContent = 'Network error — try again or email mike@useplop.com.'; btn.disabled = false; btn.textContent = 'Send my invite'; });
    }
    btn.addEventListener('click', submit);
    [email, title].forEach(function (i) { i.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); });
  }
  q.addEventListener('input', function () {
    clearTimeout(t);
    var term = q.value.trim();
    if (term.length < 2) { render([], ''); return; }
    t = setTimeout(function () {
      last = term;
      fetch(API + '/search?q=' + encodeURIComponent(term)).then(function (r) { return r.json(); }).then(function (d) {
        if (term !== last) return;
        render(d.boards || [], term);
      }).catch(function () { render([], term); });
    }, 180);
  });
})();

// ── Live network table (hero) ───────────────────────────────────────────────
// The rows in index.html are a snapshot. This replaces them with the next
// opportunities to close from the public network feed, and updates the counts.
(function () {
  var tbody = document.getElementById('feed-rows'), tally = document.getElementById('feed-tally'), note = document.getElementById('feed-note');
  if (!tbody || !tally) return;
  var FEED = 'https://board.useplop.com/api/public/broadcasts', SHOW = 9;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var KINDS = [['competition', 'Competition', 'competitions'], ['grant', 'Grant', 'grants'], ['accelerator', 'Accelerator', 'accelerators'],
    ['job', 'Job', 'jobs'], ['internship', 'Internship', 'internships'], ['credits', 'Credits & perks', 'credits & perks']];
  var WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function short(iso) { var p = iso.split('-'); return p[2] + ' ' + MONTHS[+p[1] - 1]; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function kind(type) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === type) return KINDS[i]; return [type, type, type]; }
  var today = todayISO();

  // Until the feed answers (or if it never does), don't show snapshot rows whose deadline has passed.
  Array.prototype.forEach.call(tbody.querySelectorAll('tr[data-d]'), function (tr) { if (tr.getAttribute('data-d') < today) tr.remove(); });

  fetch(FEED).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    var all = d && d.broadcasts; if (!all || !all.length) return;
    var counts = {}; all.forEach(function (b) { counts[b.type] = (counts[b.type] || 0) + 1; });
    var next = all.filter(function (b) { return b.application_deadline && b.application_deadline >= today; })
      .sort(function (a, b) { return a.application_deadline < b.application_deadline ? -1 : a.application_deadline > b.application_deadline ? 1 : a.title < b.title ? -1 : 1; })
      .slice(0, SHOW);
    if (!next.length) return;

    tbody.textContent = '';
    next.forEach(function (b) {
      var k = kind(b.type), tr = el('tr');
      tr.appendChild(el('td', 'date mono', short(b.application_deadline)));
      var kd = el('td', 'kind'); kd.appendChild(el('span', 'dot ' + k[0])); kd.appendChild(document.createTextNode(k[1])); tr.appendChild(kd);
      var td = el('td', null, (b.title || '').trim()); if (b.company && b.company.trim()) td.appendChild(el('span', 'host', b.company.trim())); tr.appendChild(td);
      tbody.appendChild(tr);
    });

    tally.textContent = '';
    var total = el('span'); total.appendChild(el('b', 'mono', String(all.length))); total.appendChild(document.createTextNode(' open on the network')); tally.appendChild(total);
    KINDS.forEach(function (k) {
      if (!counts[k[0]]) return;
      var s = el('span'); s.appendChild(el('span', 'dot ' + k[0])); s.appendChild(el('b', 'mono', String(counts[k[0]]))); s.appendChild(document.createTextNode(' ' + k[2])); tally.appendChild(s);
    });
    var p = today.split('-'); tally.appendChild(el('span', 'asof mono', 'as of ' + (+p[2]) + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]));
    if (note) note.textContent = 'The next ' + (WORDS[next.length] || next.length) + ' to close, of ' + all.length + ' open.';
  }).catch(function () {});
})();
