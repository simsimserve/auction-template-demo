/* ============================================================
   Antique Auction — shared core
   ============================================================ */
(function () {
  const CFG = window.AUCTION_CONFIG;
  /* ---------- setup guard ---------- */
  /* Shows a banner (and skips backend calls) until assets/config.js has real values. */
  const NOT_CONFIGURED = !CFG || /YOUR-PROJECT-REF|YOUR_SUPABASE_ANON_KEY/.test(String(CFG.SUPABASE_URL) + String(CFG.SUPABASE_ANON_KEY));
  if (NOT_CONFIGURED) {
    document.addEventListener('DOMContentLoaded', function () {
      const bar = document.createElement('div');
      bar.dir = 'ltr';
      bar.style.cssText = 'position:sticky;top:0;z-index:99999;background:#c9a227;color:#14100d;font:14px/1.6 system-ui,sans-serif;padding:10px 16px;text-align:center';
      bar.innerHTML = '<b>SETUP REQUIRED</b> — set <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code> in <code>assets/config.js</code>. See README.md.';
      document.body.insertBefore(bar, document.body.firstChild);
    });
    return;
  }

  const SB = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
  window.SB = SB;

  /* ---------- helpers ---------- */
  const AR = {
    EGP: 'EGP', USD: '$'
  };
  function fmtMoney(amount, currency) {
    if (amount === null || amount === undefined || amount === '') return '—';
    const n = Number(amount);
    const s = n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return currency === 'USD' ? `${s} $` : `${s} EGP`;
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function initials(name) {
    const t = String(name || '?').trim();
    return esc(t.slice(0, 1));
  }
  function timeLeft(endsAt) {
    const ms = new Date(endsAt).getTime() - Date.now();
    if (ms <= 0) return { text: 'The auction has ended', over: true, urgent: true };
    const d = Math.floor(ms / 86400000);
    const h = Math.floor((ms % 86400000) / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    let text;
    if (d > 0) text = `${d} day and ${h} hour`;
    else if (h > 0) text = `${h} hour and ${m} minute`;
    else if (m > 0) text = `${m} minute and ${s} second`;
    else text = `${s} second`;
    return { text, over: false, urgent: ms < 3600000 };
  }
  function timeAgo(iso) {
    const ms = Date.now() - new Date(iso).getTime();
    const m = Math.floor(ms / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `before ${m} minute`;
    const h = Math.floor(m / 60);
    if (h < 24) return `before ${h} hour`;
    const d = Math.floor(h / 24);
    return `before ${d} day`;
  }
  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) { return iso; }
  }

  /* ---------- errors ---------- */
  const ERR = {
    AUTH_REQUIRED: 'You need to sign in first.',
    SELLER_ONLY: 'Creating auctions is only available to seller accounts.',
    SELLER_CANNOT_BID: 'You can’t bid on your own item.',
    AUCTION_CLOSED: 'This auction is closed.',
    AUCTION_ENDED: 'The auction time is up.',
    AUCTION_NOT_FOUND: 'The auction does not exist.',
    NOT_OWNER: 'Only the auction owner can do this.',
    ALREADY_CLOSED: 'This auction is already closed.',
    NOT_WINNER: 'Only the auction winner can do this.',
    INVALID_NAME: 'The name must be between 2 and 80 characters.',
    INVALID_PHONE: 'That mobile number is not valid.',
    INVALID_ADDRESS: 'The address must be at least 10 characters.',
    INVALID_NOTES: 'The notes are longer than allowed.',
    INVALID_TITLE: 'The item title must be between 3 and 120 characters.',
    INVALID_DESCRIPTION: 'The description must be between 10 and 5000 characters.',
    INVALID_START_PRICE: 'The starting price is not valid.',
    INVALID_INCREMENT: 'The minimum increment is not valid.',
    INVALID_CURRENCY: 'That currency is not supported.',
    INVALID_DURATION: 'The auction length must be between one hour and 30 days.',
    IMAGES_REQUIRED: 'Upload at least one photo (6 at most).',
    INVALID_IMAGE_PATH: 'The image path is not valid. Upload the photos from the auction page itself.',
    INVALID_AMOUNT: 'The amount is not valid.',
    INVALID_AMOUNT_PRECISION: 'The amount must be to the nearest cent (two decimals).',
    INSURANCE_RANGE_10_100: 'The deposit is 10 to 100 USD.',
    PROFILE_MISSING: 'Your profile is incomplete; sign out and sign in again.',
    INVALID_KIND: 'Unknown action type.'
  };
  function mapError(err) {
    if (!err) return 'Something unexpected went wrong.';
    const raw = err.message || String(err);
    if (raw.startsWith('BID_TOO_LOW')) {
      const v = raw.split(':')[1];
      return `The price must be ${v} or more.`;
    }
    for (const k in ERR) if (raw.includes(k)) return ERR[k];
    if (raw.includes('Invalid login credentials')) return 'Wrong email or password.';
    if (raw.includes('already registered')) return 'That email is already registered. Try signing in.';
    if (raw.includes('Password should be')) return 'The password must be at least 6 characters.';
    if (raw.includes('rate limit') || raw.includes('over_email_send_rate_limit')) return 'Too many attempts, wait a moment and try again.';
    if (raw.includes('permission denied')) return 'This action is not allowed.';
    return raw;
  }

  /* ---------- toast ---------- */
  function toast(msg, kind) {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 5200);
  }

  /* ---------- scroll reveal ---------- */
  let revealObs = null;
  function reveal() {
    const els = document.querySelectorAll('.reveal:not(.in)');
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    if (!revealObs) {
      revealObs = new IntersectionObserver((entries) => {
        entries.forEach(en => {
          if (en.isIntersecting) { en.target.classList.add('in'); revealObs.unobserve(en.target); }
        });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    }
    els.forEach(e => revealObs.observe(e));
  }

  /* ---------- 3D tilt ---------- */
  const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  function tilt() {
    if (REDUCE || !FINE) return;
    document.querySelectorAll('[data-tilt]:not(.tilt-ready)').forEach(function (card) {
      card.classList.add('tilt-ready');
      const MAX = 7;
      card.addEventListener('pointermove', function (e) {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - .5;
        const py = (e.clientY - r.top) / r.height - .5;
        card.style.transform = 'perspective(1000px) rotateY(' + (px * MAX).toFixed(2) + 'deg) rotateX(' + (-py * MAX).toFixed(2) + 'deg) translateY(-6px) scale(1.012)';
      });
      card.addEventListener('pointerleave', function () { card.style.transform = ''; });
    });
    document.querySelectorAll('[data-parallax]:not(.plx-ready)').forEach(function (box) {
      box.classList.add('plx-ready');
      const img = box.querySelector('img');
      if (!img) return;
      box.addEventListener('pointermove', function (e) {
        const r = box.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - .5;
        const py = (e.clientY - r.top) / r.height - .5;
        img.style.transform = 'scale(1.08) translate3d(' + (px * -14).toFixed(1) + 'px,' + (py * -14).toFixed(1) + 'px,0)';
      });
      box.addEventListener('pointerleave', function () { img.style.transform = ''; });
    });
  }

  /* ---------- sound ---------- */
  const SND = (function () {
    let ctx = null;
    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    function enabled() {
      try { return localStorage.getItem('antique_sound') !== 'off'; } catch (e) { return true; }
    }
    function chime() {
      if (!enabled() || REDUCE) return;
      const c = ensure(); if (!c) return;
      const t = c.currentTime;
      [[880, 0], [1318.5, .13]].forEach(function (pair) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = pair[0];
        g.gain.setValueAtTime(0.0001, t + pair[1]);
        g.gain.linearRampToValueAtTime(.14, t + pair[1] + .015);
        g.gain.exponentialRampToValueAtTime(.0001, t + pair[1] + .40);
        o.connect(g); g.connect(c.destination);
        o.start(t + pair[1]); o.stop(t + pair[1] + .44);
      });
    }
    return {
      chime: chime, ensure: ensure, enabled: enabled,
      toggle: function () {
        const on = !enabled();
        try { localStorage.setItem('antique_sound', on ? 'on' : 'off'); } catch (e) {}
        if (on) { ensure(); chime(); }
        return on;
      }
    };
  })();

  /* ---------- number counters ---------- */
  function countTo(el, to) {
    if (!el) return;
    const target = Number(to) || 0;
    if (REDUCE) { el.textContent = target; return; }
    const dur = 700, t0 = performance.now();
    function step(t) {
      const k = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(target * eased);
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------- privacy-friendly analytics ---------- */
  function track(kind, extra) {
    try {
      if (navigator.doNotTrack === '1') return;
      try {
        if (new URLSearchParams(location.search).get('int') === '1') {
          localStorage.setItem('antique_int', '1');
          return;
        }
      } catch (e) {}
      let sid = null;
      try { sid = localStorage.getItem('antique_sid'); } catch (e) {}
      if (!sid) {
        sid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
        try { localStorage.setItem('antique_sid', sid); } catch (e) {}
      }
      let src = 'direct';
      try { if (document.referrer) src = new URL(document.referrer).hostname; } catch (e) {}
      let tag = null;
      try { if (localStorage.getItem('antique_int') === '1') tag = 'internal'; } catch (e) {}
      SB.from('site_events').insert({
        kind: kind,
        path: (location.pathname.split('/').pop() || 'index.html'),
        auction_id: (extra && extra.auction_id) || null,
        session_id: sid,
        source: src,
        device: window.matchMedia('(max-width:700px)').matches ? 'mobile' : 'desktop',
        client_tag: tag
      }).then(function () {});
    } catch (e) {}
  }

  /* ---------- layout ---------- */
  function headerHTML() {
    return `
    <header class="site-header">
      <div class="container header-inner">
        <a class="brand" href="index.html">
          <div class="brand-mark">A</div>
          <div class="brand-text"><b>Antique Auction</b><span>Antiques auction</span></div>
        </a>
        <nav class="nav">
          <a href="index.html" data-nav="home">Auctions</a>
          <a href="how.html" data-nav="how">How the auction works</a>
          <a href="dashboard.html" data-nav="dashboard">Dashboard</a>
          <a href="account.html" data-nav="account">My account</a>
        </nav>
        <div class="header-actions" id="headerActions"></div>
      </div>
    </header>`;
  }
  function footerHTML() {
    return `
    <footer class="site-footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <div class="brand" style="margin-bottom:12px">
              <div class="brand-mark">A</div>
              <div class="brand-text"><b>Antique Auction</b><span>Antiques auction</span></div>
            </div>
            <p class="small" style="max-width:38ch">An auction house for antiques and collectibles: the seller lists the piece, buyers bid, and the highest bid wins when the seller closes the auction.</p>
          </div>
          <div>
            <h4>Links</h4>
            <a href="index.html">Open auctions</a>
            <a href="how.html">How the auction works</a>
            <a href="dashboard.html">Dashboard</a>
            <a href="account.html">Account and payment</a>
            <a href="analytics.html">Traffic and analytics</a>
          </div>
          <div>
            <h4>Notes</h4>
            <a href="account.html#payments">Payment methods</a>
            <a href="SECURITY.html">Security and privacy</a>
            <p class="small" style="margin-top:10px">Online payment (PayPal) Pending activation. No money is collected at the moment.</p>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} Antique Auction — all rights reserved</span>
          <span>Encrypted connection HTTPS · Data protected by Row Level Security</span>
        </div>
      </div>
    </footer>`;
  }
  async function fixSellerCtas() {
    const links = document.querySelectorAll('a[href="dashboard.html?tab=new"]');
    if (!links.length) return;
    const { data: s } = await SB.auth.getSession();
    if (s && s.session) return;
    const target = 'auth.html?mode=register&role=seller&next=' + encodeURIComponent('dashboard.html?tab=new');
    links.forEach(function (a) { a.setAttribute('href', target); });
  }

  async function renderChrome() {
    const h = document.getElementById('site-header');
    const f = document.getElementById('site-footer');
    if (h) h.innerHTML = headerHTML();
    if (f) f.innerHTML = footerHTML();
    const path = location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('[data-nav]').forEach(a => {
      if (a.getAttribute('href').startsWith(path)) a.classList.add('active');
    });
    await refreshHeaderActions();
    await fixSellerCtas();
    reveal();
    track('page_view', { auction_id: new URLSearchParams(location.search).get('id') });
  }

  let cachedProfile = null;
  async function getProfile(force) {
    if (cachedProfile && !force) return cachedProfile;
    const { data: s } = await SB.auth.getSession();
    if (!s || !s.session) return null;
    const { data, error } = await SB.from('profiles').select('id,full_name,role,phone,email').eq('id', s.session.user.id).maybeSingle();
    if (error) { console.warn(error); return null; }
    cachedProfile = data;
    return data;
  }
  async function refreshHeaderActions() {
    const box = document.getElementById('headerActions');
    if (!box) return;
    const { data: s } = await SB.auth.getSession();
    if (!s || !s.session) {
      box.innerHTML = `
        <button class="btn btn-ghost btn-sm" id="soundToggle" title="Bid sound" aria-label="Bid sound">${SND.enabled() ? '🔊' : '🔇'}</button>
        <a class="btn btn-ghost btn-sm" href="auth.html">Sign in</a>
        <a class="btn btn-gold btn-sm" href="auth.html?mode=register">New account</a>`;
      bindSound();
      return;
    }
    let unread = 0;
    try {
      const { count } = await SB.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
      unread = count || 0;
    } catch (e) {}
    box.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="soundToggle" title="Bid sound" aria-label="Bid sound">${SND.enabled() ? '🔊' : '🔇'}</button>
      <a class="btn btn-ghost btn-sm" href="dashboard.html">My dashboard${unread ? `<span class="badge-dot">${unread}</span>` : ''}</a>
      <button class="btn btn-outline btn-sm" id="btnLogout">Sign out</button>`;
    bindSound();
    document.getElementById('btnLogout').onclick = async () => {
      await SB.auth.signOut();
      location.href = 'index.html';
    };
  }

  function bindSound() {
    const b = document.getElementById('soundToggle');
    if (!b) return;
    b.onclick = function () {
      const on = SND.toggle();
      b.textContent = on ? '🔊' : '🔇';
      toast(on ? 'Bid sound turned on' : 'Bid sound muted');
    };
  }

  async function requireAuth() {
    let s = (await SB.auth.getSession()).data;
    if (!s || !s.session) {
      await new Promise(function (r) { setTimeout(r, 500); });
      s = (await SB.auth.getSession()).data;
    }
    if (!s || !s.session) {
      var here = location.pathname.split('/').pop() + location.search;
      var seller = here.indexOf('dashboard.html') === 0;
      location.href = 'auth.html?' + (seller ? 'mode=register&role=seller&next=' : 'next=') + encodeURIComponent(here);
      return null;
    }
    return s.session;
  }

  /* ---------- notifications ---------- */
  async function loadNotifications(limit) {
    const { data, error } = await SB.from('notifications')
      .select('id,kind,title,body,auction_id,read_at,created_at')
      .order('created_at', { ascending: false })
      .limit(limit || 30);
    if (error) throw error;
    return data || [];
  }

  window.Auction = {
    CFG, SB, fmtMoney, esc, initials, timeLeft, timeAgo, fmtDate, toast, mapError,
    renderChrome, refreshHeaderActions, fixSellerCtas, getProfile, requireAuth, loadNotifications, reveal, tilt, countTo, track, sound: SND
  };
})();
(function(){var A=window.Auction;if(!A)return;var g=function(){var p='';try{p=new URLSearchParams(location.search).get('u')||'';}catch(e){}var m=document.querySelector('main')||document.body;m.innerHTML='<div class="container section" style="max-width:520px;margin:0 auto"><div class="panel" style="padding:22px"><h1 style="font-size:26px;margin:0 0 6px">Admin sign-in</h1><p class="muted small" style="margin:0 0 16px">Enter your email and password and you are straight in.</p><div class="field"><label>Email</label><input class="input" id="gate_email" type="email" autocomplete="username" value="'+A.esc(p)+'"></div><div class="field"><label>Password</label><input class="input" id="gate_pass" type="password" autocomplete="current-password"></div><button class="btn btn-gold" id="gate_btn" style="width:100%">Sign in</button><div id="gate_msg" style="margin-top:12px"></div></div></div>';var b=document.getElementById('gate_btn');b.onclick=async function(){var e=document.getElementById('gate_email').value.trim();var ww=document.getElementById('gate_pass').value;var msg=document.getElementById('gate_msg');if(!e||!ww){msg.innerHTML='<div class="notice err"><div>Enter your email and password.</div></div>';return;}b.disabled=true;b.textContent='Visitors…';var res=await A.SB.auth.signInWithPassword({email:e,password:ww});if(res.error){b.disabled=false;b.textContent='Sign in';msg.innerHTML='<div class="notice err"><div>'+A.esc(A.mapError(res.error))+'</div></div>';return;}location.reload();};};A.requireAuth=async function(){var s2=await A.SB.auth.getSession();var x=(s2&&s2.data&&s2.data.session)||null;if(!x){var pg=(location.pathname.split("/").pop()||"");if(pg.indexOf("admin")===0||pg.indexOf("analytics")===0){g();}else{var here=pg+location.search;var seller=pg.indexOf("dashboard")===0;location.href="auth.html?"+(seller?"mode=register&role=seller&next=":"next=")+encodeURIComponent(here);}return null;}return x;};})();

/* ---- support chat ---- */
(function(){
  var A=window.Auction; if(!A||!A.SB) return;
  var KEY='antique_support_sid';
  var sid=localStorage.getItem(KEY);
  if(!sid){ sid=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():('xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){var r=Math.random()*16|0;return (c==='x'?r:(r&0x3|0x8)).toString(16);})); localStorage.setItem(KEY,sid); }
  var open=false, timer=null;
  var btn=document.createElement('button');
  btn.id='supportBtn'; btn.type='button'; btn.textContent='Support';
  btn.style.cssText='position:fixed;bottom:18px;left:18px;z-index:9998;background:linear-gradient(180deg,#c9a227,#a8841b);color:#1a1207;border:0;border-radius:999px;padding:12px 20px;font:700 15px Tajawal,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);cursor:pointer';
  var panel=document.createElement('div');
  panel.id='supportPanel';
  panel.style.cssText='position:fixed;bottom:76px;left:18px;width:min(340px,calc(100vw - 36px));max-height:70vh;background:#fbf6ea;color:#241c10;border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.45);display:none;flex-direction:column;overflow:hidden;z-index:9999;font-family:Tajawal,sans-serif';
  panel.innerHTML='<div style="background:#1a1207;color:#f6e9c9;padding:12px 14px;font-weight:800">Support</div><div id="supMsgs" style="flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:14px;line-height:1.6;background:#fbf6ea"></div><div style="padding:10px;border-top:1px solid #e6dcc2;display:flex;gap:6px;background:#fff"><input id="supInput" placeholder="Write your message" style="flex:1;border:1px solid #e0d6bd;border-radius:10px;padding:10px;font-family:inherit;font-size:14px"><button id="supSend" style="background:#c9a227;color:#1a1207;border:0;border-radius:10px;padding:0 14px;font-weight:800;cursor:pointer">Send</button></div>';
  document.body.appendChild(btn); document.body.appendChild(panel);
  var fabStyle=document.createElement('style');
  fabStyle.textContent='#supportBtn{font-family:Tajawal,sans-serif;font-weight:700;cursor:pointer;box-shadow:0 8px 22px rgba(0,0,0,.28)}'
    + '@media(max-width:900px){#supportBtn{bottom:12px!important;left:12px!important;width:40px!important;height:40px!important;padding:0!important;border-radius:50%!important;font-size:0!important;opacity:.88}'
    + '@media(max-width:900px){#supportBtn::after{content:"?";font-size:18px;font-weight:800;line-height:1}'
    + '@media(max-width:900px){main{padding-bottom:56px}}';
  document.head.appendChild(fabStyle);
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function render(list){
    var box=document.getElementById('supMsgs');
    if(!list||!list.length){ box.innerHTML='<div style="color:#8a7b5e">Welcome to Antique Auction support. Ask about bidding, delivery or payment and someone from the team will answer you here.</div>'; return; }
    box.innerHTML=list.map(function(m){ return '<div style="align-self:'+(m.from_staff?'flex-start':'flex-end')+';max-width:85%;background:'+(m.from_staff?'#fff':'#1a1207')+';color:'+(m.from_staff?'#241c10':'#f6e9c9')+';padding:8px 11px;border-radius:12px;border:1px solid '+(m.from_staff?'#e6dcc2':'#1a1207')+'">'+esc(m.body)+'</div>'; }).join('');
    box.scrollTop=box.scrollHeight;
  }
  async function load(){ try{ var r=await A.SB.rpc('support_fetch',{p_session:sid}); if(!r.error && Array.isArray(r.data)) render(r.data); }catch(e){} }
  async function send(){
    var inp=document.getElementById('supInput'); var t=(inp.value||'').trim(); if(!t) return;
    inp.value='';
    var box=document.getElementById('supMsgs');
    box.innerHTML+='<div style="align-self:flex-end;max-width:85%;background:#1a1207;color:#f6e9c9;padding:8px 11px;border-radius:12px;opacity:.6">'+esc(t)+'</div>';
    box.scrollTop=box.scrollHeight;
    var r=await A.SB.rpc('support_send',{p_session:sid,p_name:'',p_body:t});
    if(r.error && A.toast) A.toast('We can’t send the message right now');
    load();
  }
  btn.onclick=function(){ open=!open; panel.style.display=open?'flex':'none'; if(open){ load(); timer=setInterval(load,15000); } else if(timer){ clearInterval(timer); timer=null; } };
  document.getElementById('supSend').onclick=send;
  document.getElementById('supInput').addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); send(); } });
})();
