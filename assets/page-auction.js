(function () {
  const A = window.Auction, SB = A.SB;
  const id = new URLSearchParams(location.search).get('id');
  let auction = null, bids = [], me = null, myProfile = null, channel = null, prevPrice = null, prevTopId = null, myOrder = null;

  const el = (s) => document.querySelector(s);

  async function boot() {
    await A.renderChrome();
    if (!id) { el('#detail').innerHTML = `<div class="empty">The auction link is not valid.</div>`; return; }
    const { data: s } = await SB.auth.getSession();
    me = s && s.session ? s.session.user : null;
    if (me) myProfile = await A.getProfile();

    await load();
    subscribe();
    setInterval(tick, 1000);
  }

  async function load() {
    const { data: a, error } = await SB.from('auctions').select('*').eq('id', id).maybeSingle();
    if (error || !a) {
      el('#detail').innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>The auction does not exist</h3><p>It may have been deleted, or the link is wrong.</p><a class="btn btn-gold" href="index.html">Back to the auctions</a></div>`;
      return;
    }
    auction = a;
    const { data: b } = await SB.from('bids')
      .select('id,bidder_name,amount,created_at')
      .eq('auction_id', id).order('created_at', { ascending: false }).limit(40);
    if (me) {
      try { const r = await SB.rpc('my_order', { p_auction: id }); myOrder = r && r.data ? r.data : null; } catch (e) { myOrder = null; }
    }
    bids = b || [];
    const top = bids[0];
    const mine = me && myProfile && top && top.bidder_name === myProfile.full_name;
    if (prevTopId && top && top.id !== prevTopId && !mine) A.sound.chime();
    if (top) prevTopId = top.id;
    render();
  }

  function nextMin(a) {
    const base = a.highest_bid != null ? Number(a.highest_bid) : Number(a.start_price) - Number(a.min_increment);
    return base + Number(a.min_increment);
  }

  function render() {
    const a = auction;
    const t = A.timeLeft(a.ends_at);
    const isOwner = me && me.id === a.seller_id;
    const live = a.status === 'live' && !t.over;
    const cur = a.highest_bid != null ? a.highest_bid : a.start_price;
    const statusPill = a.status === 'accepted'
      ? `<span class="pill done">Closed — has a winner</span>`
      : a.status === 'closed'
        ? `<span class="pill">Closed without bids</span>`
        : t.over ? `<span class="pill">Time is up</span>` : `<span class="pill live">Auction live</span>`;

    let actionBlock = '';
    if (a.status === 'accepted') {
      actionBlock = `<div class="notice ok"><span>🏆</span><div>
        <b>The auction has closed.</b> Winner: <b>${A.esc(a.winner_name || '')}</b> at a price of <b>${A.fmtMoney(a.highest_bid, a.currency)}</b>.
      </div></div>`;
      if (me && a.winner_id === me.id) {
        const o = myOrder || {};
        actionBlock += `
        <div class="panel" style="margin-top:12px;padding:16px">
          <h3 style="margin-bottom:6px;font-size:17px">${myOrder ? 'Delivery details on file' : 'Congratulations! Enter your delivery details'}</h3>
          <p class="hint" style="margin-bottom:12px">These details go to site management only, and they are what delivery uses.</p>
          <form id="orderForm">
            <div class="field"><label>Full name</label><input class="input" id="o_name" maxlength="80" required value="${A.esc(o.full_name || '')}"></div>
            <div class="field"><label>Mobile</label><input class="input" id="o_phone" maxlength="30" required inputmode="tel" value="${A.esc(o.phone || '')}"></div>
            <div class="field"><label>Full address</label><textarea class="textarea" id="o_address" maxlength="400" required style="min-height:88px">${A.esc(o.address || '')}</textarea></div>
            <div class="field"><label>Notes (optional)</label><input class="input" id="o_notes" maxlength="1000" value="${A.esc(o.notes || '')}"></div>
            <button class="btn btn-gold btn-block" type="submit" id="o_btn">${myOrder ? 'Refresh data' : 'Save delivery details'}</button>
            <div id="o_msg" style="margin-top:10px"></div>
          </form>
        </div>`;
      }
    } else if (a.status === 'closed') {
      actionBlock = `<div class="notice warn"><div>The auction closed without any bids.</div></div>`;
    } else if (isOwner) {
      actionBlock = `<div class="notice info"><div>This is your own auction. You are not allowed to bid on it.</div></div>
        <button class="btn btn-dark btn-block" id="btnClose" style="margin-top:12px" ${t.over ? '' : ''}>
          Close the auction and accept the final bid${a.highest_bid ? ` (${A.fmtMoney(a.highest_bid, a.currency)})` : ''}
        </button>
        <p class="hint" style="margin-top:8px">If there are no bids, the auction closes without a winner.</p>`;
    } else if (!live) {
      actionBlock = `<div class="notice warn"><div>The auction time is up. The seller is still closing the auction and announcing the winner.</div></div>`;
    } else if (!me) {
      actionBlock = `<div class="notice info"><div>Sign in to bid on this piece.</div></div>
        <a class="btn btn-gold btn-block" style="margin-top:12px" href="auth.html?next=${encodeURIComponent('auction.html?id=' + a.id)}">Sign in / sign up</a>`;
    } else {
      actionBlock = `
        <div class="field" style="margin-top:4px">
          <label>Your bid (minimum ${A.fmtMoney(nextMin(a), a.currency)})</label>
          <input class="input" type="number" id="bidAmount" min="${nextMin(a)}" step="0.01" value="${nextMin(a)}" inputmode="decimal">
          <span class="hint">Smallest increment ${A.fmtMoney(a.min_increment, a.currency)} — The amount is validated on the server.</span>
        </div>
        <button class="btn btn-gold btn-block" id="btnBid">Bid now</button>
        <div id="bidMsg" style="margin-top:10px"></div>`;
    }

    const feed = bids.length ? bids.map((b, i) => `
      <div class="feed-item">
        <span class="avatar">${A.initials(b.bidder_name)}</span>
        <div>
          <div><span class="who">${A.esc(b.bidder_name)}</span>
            ${i === 0 ? ' placed the highest bid so far' : ' Outbid by'}
            <span class="amt">${A.fmtMoney(b.amount, a.currency)}</span></div>
        </div>
        <time>${A.timeAgo(b.created_at)}</time>
      </div>`).join('')
      : `<div class="empty" style="padding:24px">No bids yet. Be the first to bid.</div>`;

    const pageUrl = new URL('p/' + encodeURIComponent(a.id) + '.html', location.href).href;
    const priceLine = a.highest_bid != null
      ? 'Highest bid ' + A.fmtMoney(a.highest_bid, a.currency) + (a.highest_bidder_name ? ' from ' + a.highest_bidder_name : '')
      : 'Starting price ' + A.fmtMoney(a.start_price, a.currency);
    const shareText = '«' + a.title + '» on Antique Auction' + '\n' + priceLine +
      (a.status === 'live' && !t.over ? '\nThe auction ends ' + A.fmtDate(a.ends_at) : '') +
      '\nView the item: ' + pageUrl +
      '\nAny questions, ask through the site.';
    const waHref = 'https://wa.me/?text=' + encodeURIComponent(shareText);
    const fbHref = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(pageUrl);

    const stepsBlock = live ? `
        <div class="panel steps-panel">
          <h3 style="margin-bottom:10px">How to bid in 3 steps</h3>
          <ol style="margin:0;padding-inline-start:20px;font-size:14.5px;line-height:2">
            <li>Create a free account (buyer or seller) — one minute.</li>
            <li>Enter your amount above the minimum allowed; the smallest increment is ${A.fmtMoney(a.min_increment, a.currency)}.</li>
            <li>Your name and the highest bid are shown on the piece until the time runs out.</li>
          </ol>
          <button class="btn btn-outline btn-block" style="margin-top:12px" id="askBtn">Ask about the piece or request real photos</button>
        </div>` : '';

    const imgs = (a.images || []).filter(Boolean);
    const thumbs = imgs.map((src, i) =>
      `<button class="${i === 0 ? 'on' : ''}" data-src="${A.esc(src)}" data-idx="${i}"><img src="${A.esc(src)}" alt=""></button>`).join('');

    el('#detail').innerHTML = `
      <div>
        <div class="crumb small muted"><a href="index.html">Auctions</a> ← ${A.esc(a.title)}</div>
        <div class="gallery-main" id="galleryMain" data-parallax>
          <img id="mainImg" src="${A.esc(imgs[0] || '')}" alt="${A.esc(a.title)}">
          ${imgs.length > 1 ? `<span class="gallery-count" id="galleryCount">1 / ${imgs.length}</span>` : ''}
          <button class="gallery-zoom" id="zoomBtn" type="button" aria-label="Enlarge the image">⤢</button>
        </div>
        <div class="thumbs">${thumbs}</div>
        <div class="panel head-panel">
          <div class="card-cat" style="margin-bottom:8px">${A.esc(a.category || 'Rare piece')}${a.era ? ' · ' + A.esc(a.era) : ''}</div>
          <h1 style="margin-bottom:12px;font-size:clamp(26px,3.4vw,38px)">${A.esc(a.title)}</h1>
          <div class="card-meta" style="flex-wrap:wrap">
            ${statusPill}
            <span class="avatar">${A.initials(a.seller_name)}</span>
            <span>Seller: <b>${A.esc(a.seller_name)}</b></span>
          </div>
        </div>
        <div class="panel desc-panel">
          <p style="white-space:pre-wrap;font-size:16.5px;color:#2a2118">${A.esc(a.description)}</p>
          <div class="spec" style="margin-top:18px">
            <div><span>Starting price</span><b>${A.fmtMoney(a.start_price, a.currency)}</b></div>
            <div><span>Minimum increment</span><b>${A.fmtMoney(a.min_increment, a.currency)}</b></div>
            <div><span>Auction started</span><b>${A.fmtDate(a.starts_at)}</b></div>
            <div><span>Auction ends</span><b>${A.fmtDate(a.ends_at)}</b></div>
            <div><span>Number of photos</span><b>${(a.images || []).length}</b></div>
          </div>
          <div class="details-grid">
            <div class="detail-item">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v6c0 4.2-2.9 7.7-7 9-4.1-1.3-7-4.8-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>
              <div><span>Item condition</span><b>${A.esc(a.condition || 'Not specified')}</b></div>
            </div>
            <div class="detail-item">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 10-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>
              <div><span>Inspection location</span><b>Damanhour or Alexandria</b></div>
            </div>
            <div class="detail-item">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z"/><circle cx="7" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/></svg>
              <div><span>Delivery method</span><b>Agreed after the auction closes</b></div>
            </div>
            <div class="detail-item">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/></svg>
              <div><span>Payment status</span><b>PayPal Pending activation</b></div>
            </div>
          </div>
          <div class="seller-card">
            <span class="avatar">${A.initials(a.seller_name)}</span>
            <div class="seller-info">
              <b>${A.esc(a.seller_name)}</b>
              <span>Seller on Antique Auction · Contact details appear after the auction closes</span>
            </div>
            <button class="btn btn-outline btn-sm" type="button" id="askSeller">Ask about the piece</button>
          </div>
          <div class="notice info" style="margin-top:18px"><span>🔒</span><div>The price and every bid are validated on the server. Any attempt to change them from the browser is rejected.</div></div>
        </div>
      </div>
      <div>
        <div class="panel bid-panel">
          <div class="muted small">${a.highest_bid != null ? 'Highest bid so far' : 'Starting price'}</div>
          <div class="bid-now"><b id="curPrice">${A.fmtMoney(cur, a.currency)}</b>
            <span class="pill ${a.status === 'live' && !t.over ? 'live' : ''}" style="position:static">${a.status === 'live' && !t.over ? 'Open' : 'Closed'}</span>
          </div>
          ${a.highest_bidder_name ? `<div class="bidder-line"><span class="avatar">${A.initials(a.highest_bidder_name)}</span>
            <span><b>${A.esc(a.highest_bidder_name)}</b> is the highest bidder</span></div>` : ''}
          ${a.reserve_price ? `<div style="margin-top:10px;background:rgba(201,162,39,.10);border:1px solid var(--hair);border-radius:12px;padding:9px 12px;font-size:13px;line-height:1.75;color:#5b4a2a">Reserve price ${A.fmtMoney(a.reserve_price, a.currency)} — The seller is not obliged to accept any bid below it.</div>` : ''}
          <div class="kv" style="margin-top:12px"><span>Number of bids</span><b>${bids.length}</b></div>
          <div class="kv"><span>Time remaining</span><b id="clock" class="${t.urgent ? 'countdown urgent' : 'countdown'}">${t.over ? 'Ended' : t.text}</b></div>
          <div style="margin-top:16px">${actionBlock}</div>
          <div class="share-row" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px">
            <a class="btn btn-outline btn-sm" id="shareWa" target="_blank" rel="noopener" href="${waHref}" style="white-space:nowrap;font-size:12.5px">WhatsApp</a>
            <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${fbHref}" style="white-space:nowrap;font-size:12.5px">Facebook</a>
            <button class="btn btn-outline btn-sm" type="button" id="copyShare" style="white-space:nowrap;font-size:12.5px">Copy text</button>
          </div>
        </div>
        ${stepsBlock}
        <div class="panel feed-panel">
          <h3 style="margin-bottom:12px">Bid history</h3>
          <div class="feed" id="feed">${feed}</div>
        </div>
      </div>`;

    const oldBar = document.getElementById('bidbar');
    if (oldBar) oldBar.remove();
    document.body.classList.toggle('has-bidbar', !!live);
    if (live) {
      const bar = document.createElement('div');
      bar.id = 'bidbar';
      bar.className = 'bidbar';
      bar.innerHTML = '<button class="bidbar-ask" type="button" id="bidbarAsk" aria-label="Support">?</button>' +
        '<div class="bidbar-info"><span class="bidbar-price" id="bidbarPrice">' + A.fmtMoney(cur, a.currency) +
        '</span><span class="bidbar-clock" id="bidbarClock">' + (t.over ? 'Ended' : t.text) + '</span></div>' +
        '<button class="btn btn-gold" type="button" id="bidbarBtn">Bid now</button>';
      document.body.appendChild(bar);
      const ba = document.getElementById('bidbarAsk');
      if (ba) ba.onclick = function () {
        const sb = document.getElementById('supportBtn');
        const sp = document.getElementById('supportPanel');
        if (sb && (!sp || sp.style.display !== 'flex')) sb.click();
      };
      const bb = document.getElementById('bidbarBtn');
      if (bb) bb.onclick = function () {
        const amt = document.getElementById('bidAmount');
        const panel = document.querySelector('.bid-panel');
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (amt) setTimeout(function () { amt.focus(); }, 450);
      };
    }

    function openSupportForItem() {
      const sb = document.getElementById('supportBtn');
      const sp = document.getElementById('supportPanel');
      if (sb && (!sp || sp.style.display !== 'flex')) sb.click();
      const inp = document.getElementById('supInput');
      if (inp) { inp.value = 'I'd like to ask about "' + (auction ? auction.title : '') + '": '; inp.focus(); }
    }
    function copyByHand(text) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (e) { return false; }
    }
    async function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await Promise.race([
            navigator.clipboard.writeText(text),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1200))
          ]);
          return true;
        } catch (e) {}
      }
      return copyByHand(text);
    }
    function showShareFallback(text) {
      let box = document.getElementById('shareFallback');
      if (!box) {
        box = document.createElement('div');
        box.id = 'shareFallback';
        box.style.cssText = 'margin-top:10px;background:rgba(201,162,39,.08);border:1px solid var(--hair);border-radius:12px;padding:10px';
        box.innerHTML = '<div class="small" style="margin-bottom:6px">The text is ready below — select it and copy (Ctrl+C or long-press on mobile):</div>'
          + '<textarea id="shareFallbackText" class="textarea" readonly style="width:100%;min-height:96px;font-size:13px;line-height:1.7"></textarea>';
        const row = document.querySelector('.share-row');
        if (row && row.parentNode) row.parentNode.insertBefore(box, row.nextSibling);
        else document.body.appendChild(box);
      }
      const ta = document.getElementById('shareFallbackText');
      if (ta) { ta.value = text; ta.focus(); ta.select(); }
    }
    const copyBtn = document.getElementById('copyShare');
    if (copyBtn) copyBtn.onclick = async function () {
      const ok = await copyText(shareText);
      if (ok) {
        const box = document.getElementById('shareFallback');
        if (box) box.remove();
        A.toast('Share text and link copied', 'ok');
      } else {
        showShareFallback(shareText);
        A.toast('Automatic copying is not available here — the text below is ready to copy.', 'err');
      }
    };
    const askSellerBtn = document.getElementById('askSeller');
    if (askSellerBtn) askSellerBtn.onclick = openSupportForItem;
    const askBtn = document.getElementById('askBtn');
    if (askBtn) askBtn.onclick = function () {
      const sb = document.getElementById('supportBtn');
      const sp = document.getElementById('supportPanel');
      if (sb && (!sp || sp.style.display !== 'flex')) sb.click();
      const inp = document.getElementById('supInput');
      if (inp) { inp.value = 'I'd like to ask about "' + (auction ? auction.title : '') + '": '; inp.focus(); }
    };
    function openLightbox() {
      let lb = document.getElementById('lightbox');
      if (!lb) {
        lb = document.createElement('div');
        lb.id = 'lightbox';
        lb.className = 'lightbox';
        lb.innerHTML = '<button class="lightbox-close" type="button" aria-label="Close">✕</button><img id="lightboxImg" alt="">';
        document.body.appendChild(lb);
        lb.addEventListener('click', function (e) {
          if (e.target === lb || e.target.classList.contains('lightbox-close')) lb.classList.remove('on');
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') lb.classList.remove('on'); });
      }
      const main = document.getElementById('mainImg');
      if (main) document.getElementById('lightboxImg').src = main.getAttribute('src');
      lb.classList.add('on');
    }
    document.querySelectorAll('.thumbs button').forEach(b => b.onclick = () => {
      document.querySelectorAll('.thumbs button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      document.getElementById('mainImg').src = b.dataset.src;
      const c = document.getElementById('galleryCount');
      if (c && b.dataset.idx != null) c.textContent = (Number(b.dataset.idx) + 1) + ' / ' + document.querySelectorAll('.thumbs button').length;
    });
    const zoomBtn = document.getElementById('zoomBtn');
    if (zoomBtn) zoomBtn.onclick = function (e) { e.stopPropagation(); openLightbox(); };
    const mainImgEl = document.getElementById('mainImg');
    if (mainImgEl) mainImgEl.onclick = openLightbox;
    if (prevPrice !== null && String(prevPrice) !== String(cur)) {
      const cp = document.getElementById('curPrice');
      if (cp) { cp.classList.remove('price-pop'); void cp.offsetWidth; cp.classList.add('price-pop'); }
    }
    prevPrice = cur;
    A.tilt();
    const bb = document.getElementById('btnBid');
    if (bb) bb.onclick = placeBid;
    const bc = document.getElementById('btnClose');
    if (bc) bc.onclick = closeAuction;
    const of = document.getElementById('orderForm');
    if (of) of.onsubmit = submitOrder;
  }

  function tick() {
    if (!auction) return;
    const t = A.timeLeft(auction.ends_at);
    const c = document.getElementById('clock');
    if (c) { c.textContent = t.over ? 'Ended' : t.text; c.className = 'countdown' + (t.urgent ? ' urgent' : ''); }
    const bc = document.getElementById('bidbarClock');
    if (bc) bc.textContent = t.over ? 'Ended' : t.text;
  }

  async function submitOrder(e) {
    e.preventDefault();
    const btn = document.getElementById('o_btn');
    const box = document.getElementById('o_msg');
    const name = document.getElementById('o_name').value.trim();
    const phone = document.getElementById('o_phone').value.trim();
    const address = document.getElementById('o_address').value.trim();
    const notes = document.getElementById('o_notes').value.trim();
    btn.disabled = true; btn.textContent = 'Saving…';
    const { error } = await SB.rpc('submit_order', { p_auction: auction.id, p_name: name, p_phone: phone, p_address: address, p_notes: notes || null });
    btn.disabled = false; btn.textContent = myOrder ? 'Refresh data' : 'Save delivery details';
    if (error) {
      box.innerHTML = `<div class="notice err"><div>${A.esc(A.mapError(error))}</div></div>`;
      return;
    }
    A.toast('Delivery details saved', 'ok');
    await load();
  }

  async function placeBid() {
    const btn = document.getElementById('btnBid');
    const box = document.getElementById('bidMsg');
    const amount = Number(document.getElementById('bidAmount').value);
    if (!amount || amount <= 0) { A.toast('Enter a valid amount', 'err'); return; }
    btn.disabled = true; btn.textContent = 'Sending your bid…';
    const { data, error } = await SB.rpc('place_bid', { p_auction: auction.id, p_amount: amount });
    btn.disabled = false; btn.textContent = 'Bid now';
    if (error) {
      box.innerHTML = `<div class="notice err"><div>${A.esc(A.mapError(error))}</div></div>`;
      return;
    }
    box.innerHTML = `<div class="notice ok"><div>Done! You are the highest bidder now: <b>${A.fmtMoney(amount, auction.currency)}</b></div></div>`;
    A.track('bid', { auction_id: auction.id });
    A.toast('Your bid was placed', 'ok');
    await load();
  }

  async function closeAuction() {
    if (!confirm('Are you sure you want to close the auction and accept the final bid? This step is final.')) return;
    const btn = document.getElementById('btnClose');
    btn.disabled = true; btn.textContent = 'Closing the auction…';
    const { data, error } = await SB.rpc('close_auction', { p_auction: auction.id });
    if (error) {
      btn.disabled = false; btn.textContent = 'Close auction';
      A.toast(A.mapError(error), 'err');
      return;
    }
    A.track('auction_closed', { auction_id: auction.id });
    let mail = '';
    try {
      const { data: s } = await SB.auth.getSession();
      const res = await fetch(`${A.CFG.SUPABASE_URL}/functions/v1/notify-winner`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.session.access_token },
        body: JSON.stringify({ auction_id: auction.id })
      });
      const j = await res.json();
      mail = j && j.sent ? 'and an email went to the winner.' : 'The in-site notification was sent, and email is pending activation.';
    } catch (e) { mail = 'The in-site notification was sent.'; }
    A.toast(data && data.winner_name ? `Auction closed. Winner: ${data.winner_name}. ${mail}` : 'Auction closed without a winner.', 'ok');
    await load();
  }

  function subscribe() {
    channel = SB.channel('auction-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bids', filter: `auction_id=eq.${id}` }, () => load())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'auctions', filter: `id=eq.${id}` }, () => load())
      .subscribe();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
