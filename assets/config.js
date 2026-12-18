/* ============================================================
   Antique Auction — public configuration
   ------------------------------------------------------------
   1. Create a Supabase project (https://supabase.com).
   2. Replace the two values below with your project’s URL and
      anon (public) key: Project Settings -> API.
   3. The anon key is meant to be public. Never put the
      service_role key in this file or anywhere in the browser.
   ============================================================ */
window.AUCTION_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY',

  /* Shown in the header, page titles and share cards */
  SITE_NAME: 'Antique Auction',
  SITE_NAME_AR: 'Antique Auction',

  /* PayPal is a UI placeholder until you connect a live account */
  PAYPAL: { mode: 'pending_activation', clientIdConfigured: false },

  /* Platform fees (informational only) */
  FEES: { buyerInsuranceMin: 10, buyerInsuranceMax: 100, accountSwitch: 5, currency: 'USD' }
};
