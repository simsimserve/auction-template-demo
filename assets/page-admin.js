(function () {
  const A = window.Auction, SB = A.SB;

  const money = function (v, c) { return A.fmtMoney(v, c || 'EGP'); };
  const when = function (iso) { try { return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return iso; } };

  function kpi(label, value, hint) {
    return '<div class="card" style="padding:18px">' +
      '<div class="card-cat">' + A.esc(label) + '</div>' +
      '<div style="font-family:var(--display);font-size:32px;line-height:1.1;margin:6px 0 2px">' + A.esc(String(value)) + '</div>' +
      '<div class="small muted">' + A.esc(hint || '') + '</div></div>';
  }

  function bars(map) {
    const keys = Object.keys(map || {});
    if (!keys.length) return '<div class="empty">No data yet.</div>';
    const top = Math.max.apply(null, keys.map(function (k) { return map[k]; })) || 1;
    return keys.map(function (k) {
      const w = Math.max(4, Math.round(map[k] / top * 100));
      return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:9px">' +
        '<span style="min-width:110px;font-size:13px;color:#4b3f2f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + A.esc(k) + '</span>' +
        '<span style="flex:1;height:9px;border-radius:999px;background:var(--ivory-2);overflow:hidden"><span style="display:block;height:100%;width:' + w + '%;background:linear-gradient(90deg,var(--gold-2),var(--gold))"></span></span>' +
        '<b style="min-width:40px;text-align:left;font-size:13px">' + map[k] + '</b></div>';
    }).join('');
  }

  const ACTIONS = {
    close_sold: 'Close auction with a winner',
    close_unsold: 'Close auction without a sale',
    cancel_bid: 'Cancel a bid'
  };

  function logHTML(rows) {
    if (!rows || !rows.length) return '<div class="empty">No admin actions recorded yet.</div>';
    return rows.map(function (r) {
      const det = r.detail || {};
      const bits = [];
      if (det.winner) bits.push('Winner: ' + A.esc(det.winner));
      if (det.amount) bits.push(A.esc(String(det.amount)) + ' ' + A.esc(det.currency || ''));
      if (det.bidder) bits.push('Bidder: ' + A.esc(det.bidder));
      if (det.closed_as === 'admin') bits.push('by admin');
      if (det.closed_as === 'seller') bits.push('by seller');
      if (det.reason) bits.push('Reason: ' + A.esc(det.reason));
      return '<div class="feed-item"><div><span class="who">' + A.esc(ACTIONS[r.action] || r.action) + '</span> — ' + A.esc(r.title || '') +
        '<div class="small muted">' + (r.actor_email ? A.esc(r.actor_email) : '—') +
        (bits.length ? ' · ' + bits.join(' · ') : '') + '</div></div>' +
        '<time>' + A.esc(when(r.created_at)) + '</time></div>';
    }).join('');
  }

  function statusPill(s) {
    const map = { live: ['live', 'Open'], accepted: ['accepted', 'Closed — has a winner'], closed: ['closed', 'Closed'] };
    const m = map[s] || ['pending_activation', s];
    return '<span class="status ' + m[0] + '">' + A.esc(m[1]) + '</span>';
  }

  function render(d) {
    const k = d.kpis || {};
    const per = d.per_auction || [];
    const bids = d.bids || [];
    const orders = d.orders || [];
    const days = {};
    (d.by_day || []).forEach(function (x) { days[x.day] = x.views; });

    const ordersHTML = orders.length ? orders.map(function (o) {
      return '<div class="panel" style="margin-bottom:12px;padding:16px">' +
        '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">' +
        '<b style="font-size:16px">' + A.esc(o.full_name) + '</b>' +
        '<span class="small muted">' + A.esc(when(o.created_at)) + '</span></div>' +
        '<div class="small muted" style="margin:4px 0 10px">' + A.esc(o.auction || '') + ' · ' + money(o.amount, o.currency) + '</div>' +
        '<div class="kv"><span>Mobile</span><b><a href="tel:' + A.esc(o.phone) + '">' + A.esc(o.phone) + '</a></b></div>' +
        '<div class="kv"><span>Address</span><b style="max-width:65%;text-align:left">' + A.esc(o.address) + '</b></div>' +
        (o.notes ? '<div class="kv"><span>Notes</span><b style="max-width:65%;text-align:left">' + A.esc(o.notes) + '</b></div>' : '') +
        '</div>';
    }).join('') : '<div class="empty">No delivery details from any buyer yet.</div>';

    const auctionsHTML = per.length ? per.map(function (a) {
      const bits = [statusPill(a.status), 'Page views ' + (a.views || 0), 'bids ' + (a.bids || 0)];
      if (a.highest_bid) bits.push('Highest bid ' + money(a.highest_bid, a.currency));
      if (a.top_bidder) bits.push(A.esc(a.top_bidder));
      if (a.winner) bits.push('Winner: ' + A.esc(a.winner));
      if (a.order_id) bits.push('<b style="color:var(--sage)">Delivery details on file</b>');
      return '<div class="row-card" style="grid-template-columns:1fr auto">' +
        '<div><div style="font-weight:800">' + A.esc(a.title) + '</div>' +
        '<div class="small muted" style="margin-top:3px">' + bits.join(' · ') + '</div></div>' +
        '<a class="btn btn-outline btn-sm" href="auction.html?id=' + encodeURIComponent(a.id) + '">Open</a></div>';
    }).join('') : '<div class="empty">No auctions.</div>';

    const bidsHTML = bids.length ? bids.slice(0, 60).map(function (b) {
      return '<div class="feed-item"><div><span class="who">' + A.esc(b.bidder) + '</span> Outbid by ' +
        '<span class="amt">' + money(b.amount, b.currency) + '</span>' +
        '<div class="small muted">' + A.esc(b.auction || '') + '</div></div>' +
        '<time>' + A.esc(when(b.created_at)) + '</time></div>';
    }).join('') : '<div class="empty">No bids.</div>';

    document.getElementById('stamp').textContent = 'Last updated: ' + when(d.generated_at);
    document.getElementById('dash').innerHTML =
      '<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px">' +
        kpi('Page views', k.pageviews || 0, 'excluding our own visits') +
        kpi('Browsers', k.visitors || 0, 'different devices, excluding staff') +
        kpi('Today', k.today_pageviews || 0, (k.today_visitors || 0) + ' browsers') +
        kpi('Bounced visitors', k.single_page_sessions || 0, 'without any further page views') +
        kpi('Accounts', k.signups || 0, 'Seller + Buyer') +
        kpi('Open auctions', k.live_auctions || 0, 'from ' + (k.auctions || 0)) +
        kpi('bids', k.bids || 0, '') +
        kpi('Delivery details', k.orders || 0, (k.new_orders || 0) + ' New') +
      '</div>' +
      '<div class="panel" style="margin-top:20px"><h3 style="margin-bottom:12px">Buyer details (delivery and order)</h3>' + ordersHTML + '</div>' +
      '<div class="panel" style="margin-top:18px"><h3 style="margin-bottom:12px">Auctions: views, bids and winners</h3><div class="stack">' + auctionsHTML + '</div></div>' +
      '<div class="panel" style="margin-top:18px"><h3 style="margin-bottom:12px">Latest bids (who bid what)</h3><div class="feed">' + bidsHTML + '</div></div>' +
      '<div class="panel" style="margin-top:18px"><h3 style="margin-bottom:12px">Admin log (who closed what and when)</h3><div class="feed">' + logHTML(d.log) + '</div></div>' +
      '<div class="panel" style="margin-top:18px"><h3 style="margin-bottom:12px">Last 14 days</h3>' + bars(days) + '</div>' +
      '<div class="panel" style="margin-top:18px"><h3 style="margin-bottom:12px">Traffic sources</h3>' + bars(d.by_source) + '</div>' +
      '<div class="panel" style="margin-top:18px"><h3 style="margin-bottom:12px">Most visited pages</h3>' + bars(d.by_path) + '</div>' +
      '<p class="hint" style="margin-top:16px">Every number here comes straight from the database: page views from the site events table, bids, prices and winners from the auction tables, and the delivery details the buyer enters themselves. Nothing here is estimated or placeholder data. Our own visits are excluded from the traffic numbers: any browser signed in with an admin account is tagged automatically and is not counted in views or browsers.</p>';
  }

  async function load() {
    const box = document.getElementById('dash');
    box.innerHTML = '<div class="loading">Loading numbers…</div>';
    const both = await Promise.all([SB.rpc('admin_dashboard'), SB.rpc('admin_log', { p_limit: 30 })]);
    const res = both[0], logRes = both[1];
    if (res.error) {
      const msg = (res.error.message || '') + (res.error.details || '');
      box.innerHTML = msg.indexOf('NOT_ADMIN') >= 0
        ? '<div class="notice warn"><span>🔒</span><div>This page is for the site owner only. Sign in with the admin account.</div></div>'
        : '<div class="notice err"><div>We can't load the data right now.</div></div>';
      return;
    }
    const data = res.data || {};
    if (logRes && !logRes.error && Array.isArray(logRes.data)) data.log = logRes.data;
    render(data);
  }

  document.addEventListener('DOMContentLoaded', async function () {
    await A.renderChrome();
    const sess = await A.requireAuth();
    if (!sess) return;
    document.getElementById('reload').onclick = load;
    document.getElementById('logout').onclick = async function () { await SB.auth.signOut(); location.href = 'index.html'; };
    load();
  });
})();
