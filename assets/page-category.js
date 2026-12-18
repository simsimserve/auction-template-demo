/* Category page — loads the auctions in the category and renders them + Structured data Product/Offer */
(function () {
  const A = window.Auction, SB = A.SB;
  const cat = (document.body.getAttribute('data-cat') || '').trim();

  function cardHTML(a, i) {
    const t = A.timeLeft(a.ends_at);
    const img = (a.images && a.images[0]) || '';
    const cur = a.highest_bid || a.start_price;
    const pill = a.status === 'live'
      ? (t.over ? '<span class="pill">Time is up</span>' : '<span class="pill live">Auction live</span>')
      : a.status === 'accepted' ? '<span class="pill done">Closed — has a winner</span>' : '<span class="pill">Closed</span>';
    const n = a.bid_count || 0;
    const bidTag = n ? `<span class="bid-tag">${n === 1 ? 'one bid' : n + ' bid'}</span>` : '';
    return `
    <a class="card reveal" data-tilt style="transition-delay:${Math.min(i, 8) * 45}ms" href="auction.html?id=${encodeURIComponent(a.id)}">
      <div class="card-media">
        ${img ? `<img src="${A.esc(img)}" alt="${A.esc(a.title)}" loading="lazy" decoding="async">` : ''}
        ${pill}${bidTag}
      </div>
      <div class="card-body">
        <div class="card-cat">${A.esc(a.category || 'Rare piece')}</div>
        <div class="card-title">${A.esc(a.title)}</div>
        <div class="card-meta"><span class="avatar">${A.initials(a.seller_name)}</span><span>${A.esc(a.seller_name)}</span></div>
        <div class="card-foot">
          <div class="price">${A.fmtMoney(cur, a.currency)}<small>${a.highest_bid ? 'Highest bid — ' + A.esc(a.highest_bidder_name || '') : 'Starting price'}</small></div>
          <div class="countdown ${t.urgent && !t.over ? 'urgent' : ''}">${t.over ? 'Ended' : 'Remaining ' + t.text}</div>
        </div>
      </div>
    </a>`;
  }

  function itemListLD(list) {
    const items = list.slice(0, 20).map((a, i) => ({
      '@type': 'ListItem', 'position': i + 1,
      'item': {
        '@type': 'Product', 'name': a.title, 'category': a.category || 'Antiques and collectibles',
        'image': (a.images && a.images[0]) || undefined,
        'offers': {
          '@type': 'Offer', 'price': Number(a.highest_bid || a.start_price || 0),
          'priceCurrency': a.currency || 'EGP',
          'availability': a.status === 'live' ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
          'url': location.origin + location.pathname.replace(/[^/]+$/, '') + 'auction.html?id=' + a.id
        }
      }
    }));
    const old = document.getElementById('ld-itemlist');
    if (old) old.remove();
    if (!items.length) return;
    const s = document.createElement('script');
    s.type = 'application/ld+json'; s.id = 'ld-itemlist';
    s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList', 'itemListElement': items });
    document.head.appendChild(s);
  }

  async function load() {
    const grid = document.getElementById('grid');
    if (!grid) return;
    let q = SB.from('auctions')
      .select('id,title,category,seller_name,currency,start_price,highest_bid,highest_bidder_name,images,status,ends_at,created_at')
      .order('created_at', { ascending: false })
      .limit(24);
    if (cat) q = q.eq('category', cat);
    const { data, error } = await q;
    if (error) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1">We can’t load the auctions right now. Try refreshing the page.</div>';
      return;
    }
    const list = data || [];
    const ids = list.map(a => a.id);
    if (ids.length) {
      const { data: bs } = await SB.from('bids').select('auction_id').in('auction_id', ids);
      const counts = {};
      (bs || []).forEach(b => { counts[b.auction_id] = (counts[b.auction_id] || 0) + 1; });
      list.forEach(a => { a.bid_count = counts[a.id] || 0; });
    }
    if (!list.length) {
      grid.innerHTML = `<div class="empty" style="grid-column:1/-1">
        <h3>No auctions ${cat ? 'in category ' + A.esc(cat) : ''} just now</h3>
        <p>The category is still empty. If you have a piece of this kind, list it and be the first.</p>
        <a class="btn btn-gold" href="dashboard.html?tab=new">List your piece</a></div>`;
      return;
    }
    grid.innerHTML = list.map(cardHTML).join('');
    A.reveal(); A.tilt();
    if (A.fixSellerCtas) A.fixSellerCtas();
    itemListLD(list);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    await A.renderChrome();
    load();
  });
})();
