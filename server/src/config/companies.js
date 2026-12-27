// Editable list of verified public career feeds (Greenhouse, Lever, Ashby).
// All enabled entries below were live-tested and returned HTTP 200 JSON.
// Set enabled: false to temporarily skip a company without deleting it.

export const COMPANIES = [
  // Greenhouse: https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true
  { ats: 'greenhouse', name: 'Razorpay', slug: 'razorpaysoftwareprivatelimited', enabled: true },
  { ats: 'greenhouse', name: 'Okta', slug: 'okta', enabled: true },
  { ats: 'greenhouse', name: 'Databricks', slug: 'databricks', enabled: true },
  { ats: 'greenhouse', name: 'Stripe', slug: 'stripe', enabled: true },
  { ats: 'greenhouse', name: 'Rubrik', slug: 'rubrik', enabled: true },
  { ats: 'greenhouse', name: 'GitLab', slug: 'gitlab', enabled: true },
  { ats: 'greenhouse', name: 'Twilio', slug: 'twilio', enabled: true },

  // Lever: https://api.lever.co/v0/postings/{slug}?mode=json
  { ats: 'lever', name: 'Paytm', slug: 'paytm', enabled: true },
  { ats: 'lever', name: 'Meesho', slug: 'meesho', enabled: true },
  { ats: 'lever', name: 'Hevo Data', slug: 'hevodata', enabled: true },
  { ats: 'lever', name: 'Zeta', slug: 'zeta', enabled: true },
  { ats: 'lever', name: 'Mindtickle', slug: 'mindtickle', enabled: true },
  { ats: 'lever', name: 'CRED', slug: 'cred', enabled: true },
  { ats: 'lever', name: 'FamPay', slug: 'fampay', enabled: true },

  // Ashby: https://api.ashbyhq.com/posting-api/job-board/{slug}
  { ats: 'ashby', name: 'Sarvam AI', slug: 'sarvam', enabled: true },
  { ats: 'ashby', name: 'Plane', slug: 'plane', enabled: true },
  { ats: 'ashby', name: 'OpenAI', slug: 'openai', enabled: true },
  { ats: 'ashby', name: 'Notion', slug: 'notion', enabled: true },
  { ats: 'ashby', name: 'Supabase', slug: 'supabase', enabled: true },
  { ats: 'ashby', name: 'Linear', slug: 'linear', enabled: true },
];
