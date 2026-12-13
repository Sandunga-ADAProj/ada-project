/* ==========================================================================
   Sandunga — mock data
   Replace this file with real API calls when wiring up a backend.
   All amounts are stored in cents to keep exact decimal precision (NFR-2.5).
   ========================================================================== */
window.SANDUNGA_DATA = (function () {
  const users = [
    { id: "u1", name: "Marcus Vance", email: "marcus.vance@sandunga.io", role: "readonly", title: "Account Manager", active: true },
    { id: "u2", name: "Alex Morgan", email: "alex.morgan@sandunga.io", role: "admin", title: "Administrator", active: true },
    { id: "u3", name: "Elena Rostova", email: "elena.rostova@sandunga.io", role: "superadmin", title: "Super-Administrator", active: true },
    { id: "u4", name: "Sarah Chen", email: "sarah.chen@sandunga.io", role: "readonly", title: "Finance Lead", active: true },
    { id: "u5", name: "Liam Gallagher", email: "liam.gallagher@sandunga.io", role: "admin", title: "Billing Ops", active: true },
    { id: "u6", name: "David Jenkins", email: "david.jenkins@sandunga.io", role: "readonly", title: "Account Manager", active: true },
    { id: "u7", name: "Maria Santos", email: "maria.santos@sandunga.io", role: "readonly", title: "Account Manager", active: true },
    { id: "u8", name: "Sarah Lin", email: "sarah.lin@sandunga.io", role: "admin", title: "Approver", active: true },
    { id: "u9", name: "Dave Kim", email: "dave.kim@sandunga.io", role: "readonly", title: "Account Manager", active: true },
    { id: "u10", name: "Tom Becker", email: "tom.becker@sandunga.io", role: "readonly", title: "Account Manager (left)", active: false }
  ];

  /* Demo credentials — one per role folder. Password for all: Sandunga#2026 */
  const credentials = {
    readonly: { email: "marcus.vance@sandunga.io", userId: "u1" },
    admin: { email: "alex.morgan@sandunga.io", userId: "u2" },
    superadmin: { email: "elena.rostova@sandunga.io", userId: "u3" }
  };
  const demoPassword = "Sandunga#2026";

  const plans = [
    { id: "PLAN-STD-001", name: "Standard / Growth", price: 49900, min: 40000, max: 60000, revRange: "Up to $1M ARR", subs: 320,
      scope: "Up to 50 users, 2M API requests, standard support", users: 50, api: "2,000,000", storage: "100 GB", overUser: "$12.00/user/mo", overApi: "$0.08/1k req", tax: "TAX-SaaS-STD" },
    { id: "PLAN-ENT-002", name: "Enterprise Tier", price: 185000, min: 150000, max: 250000, revRange: "$1M – $10M ARR", subs: 148,
      scope: "Unlimited users, 20M API requests, dedicated account manager, custom SLA", users: 100, api: "20,000,000", storage: "500 GB", overUser: "$15.00/user/mo", overApi: "$0.05/1k req", tax: "TAX-SaaS-ENT", recommended: true },
    { id: "PLAN-SCL-003", name: "Scale / High-Volume", price: 380000, min: 320000, max: 450000, revRange: "Over $10M ARR", subs: 42,
      scope: "Multi-tenant, 100M API requests, white-glove onboarding", users: 500, api: "100,000,000", storage: "2 TB", overUser: "$10.00/user/mo", overApi: "$0.03/1k req", tax: "TAX-SaaS-SCL" }
  ];

  const customers = [
    { id: "CUST-8942", name: "Acme Global Solutions", trading: "Acme Global", legal: "Acme Global Solutions Inc.", taxId: "US-123456789-B", taxVerified: true,
      address: "100 Innovation Way, Suite 400", city: "San Francisco, CA 94107", country: "United States", currency: "USD", sector: "Technology",
      tags: ["B2B SaaS", "Enterprise", "Tech Sector"], plan: "PLAN-ENT-002", price: 185000, status: "Active", standing: "Up-to-Date", owner: "u1",
      anchor: "Day 01", terms: "Net 30", arr: 2220000, balance: 500000, lastActivity: "2 hours ago", calendar: "US" },
    { id: "CUST-4102", name: "Apex Logistics Inc.", trading: "Apex Logistics", legal: "Apex Logistics Incorporated", taxId: "US-554210981-A", taxVerified: true,
      address: "2200 Harbor Blvd", city: "Long Beach, CA 90813", country: "United States", currency: "USD", sector: "Logistics",
      tags: ["Logistics", "Enterprise"], plan: "PLAN-ENT-002", price: 135000, status: "Active", standing: "Pending Payment", owner: "u1",
      anchor: "Day 01", terms: "Net 30", arr: 1620000, balance: 135000, lastActivity: "Yesterday", calendar: "US", flagged: true },
    { id: "CUST-3211", name: "Vertex Solutions", trading: "Vertex Labs", legal: "Vertex Solutions LLC", taxId: "US-778201445-C", taxVerified: true,
      address: "45 Market Street", city: "Austin, TX 78701", country: "United States", currency: "USD", sector: "Analytics",
      tags: ["Growth", "Analytics"], plan: "PLAN-STD-001", price: 49900, status: "Active", standing: "Overdue", owner: "u1",
      anchor: "Day 15", terms: "Net 15", arr: 598800, balance: 845000, lastActivity: "4 days ago", calendar: "US" },
    { id: "CUST-7310", name: "BlueSky SaaS", trading: "BlueSky", legal: "BlueSky Software Ltd", taxId: "GB-298114763", taxVerified: true,
      address: "12 Finsbury Square", city: "London EC2A 1AS", country: "United Kingdom", currency: "GBP", sector: "Software",
      tags: ["Enterprise", "EU"], plan: "PLAN-ENT-002", price: 190000, status: "Active", standing: "Up-to-Date", owner: "u1",
      anchor: "Day 28", terms: "Net 30", arr: 2280000, balance: 0, lastActivity: "1 week ago", calendar: "EU" },
    { id: "CUST-1102", name: "Horizon Media", trading: "Horizon Media", legal: "Horizon Media Group Inc.", taxId: "US-660912773-D", taxVerified: true,
      address: "800 Sunset Blvd", city: "Los Angeles, CA 90028", country: "United States", currency: "USD", sector: "Media",
      tags: ["Media", "Enterprise"], plan: "PLAN-ENT-002", price: 185000, status: "Active", standing: "Partially Paid", owner: "u9",
      anchor: "Day 01", terms: "Net 30", arr: 2220000, balance: 1295000, lastActivity: "3 days ago", calendar: "US" },
    { id: "CUST-5290", name: "Starlight Media", trading: "Starlight Inc", legal: "Starlight Media Inc.", taxId: "US-441200987-E", taxVerified: true,
      address: "77 Bay Street", city: "Miami, FL 33131", country: "United States", currency: "USD", sector: "Media",
      tags: ["Growth"], plan: "PLAN-STD-001", price: 42415, status: "Trialing", standing: "Up-to-Date", owner: "u6",
      anchor: "Day 12", terms: "Net 15", arr: 288000, balance: 0, lastActivity: "1 week ago", calendar: "US" },
    { id: "CUST-2401", name: "Nova Labs Ltd", trading: "Nova Labs", legal: "Nova Labs Limited", taxId: "", taxVerified: false,
      address: "9 Rue de la Paix", city: "75002 Paris", country: "France", currency: "EUR", sector: "Biotech",
      tags: ["Enterprise", "EU"], plan: "PLAN-ENT-002", price: 185000, status: "Active", standing: "Missing Data", owner: "u3",
      anchor: "Day 12", terms: "Net 30", arr: 2220000, balance: 185000, lastActivity: "Today", calendar: "EU" },
    { id: "CUST-6104", name: "Zenith Tech", trading: "Zenith Tech", legal: "Zenith Technologies GmbH", taxId: "DE-811907362", taxVerified: true,
      address: "Friedrichstraße 68", city: "10117 Berlin", country: "Germany", currency: "EUR", sector: "Hardware",
      tags: ["Scale"], plan: "PLAN-SCL-003", price: 380000, status: "Active", standing: "Overdue", owner: "u9",
      anchor: "Day 05", terms: "Net 30", arr: 4560000, balance: 760000, lastActivity: "2 days ago", calendar: "EU" },
    { id: "CUST-5521", name: "Nova Corp", trading: "Nova Corp", legal: "Nova Corporation", taxId: "US-300122981-F", taxVerified: true,
      address: "1 Liberty Plaza", city: "New York, NY 10006", country: "United States", currency: "USD", sector: "Finance",
      tags: ["Scale", "Finance"], plan: "PLAN-SCL-003", price: 380000, status: "Active", standing: "Up-to-Date", owner: "u7",
      anchor: "Day 01", terms: "Net 45", arr: 4560000, balance: 0, lastActivity: "5 days ago", calendar: "US" },
    { id: "CUST-3390", name: "Global Tech Inc", trading: "Global Tech", legal: "Global Tech Incorporated", taxId: "US-912880331-G", taxVerified: true,
      address: "500 Tech Park Dr", city: "Seattle, WA 98109", country: "United States", currency: "USD", sector: "Technology",
      tags: ["Scale", "Tier 1"], plan: "PLAN-SCL-003", price: 380000, status: "Pending Activation", standing: "Up-to-Date", owner: "u6",
      anchor: "Day 01", terms: "Net 30", arr: 4560000, balance: 0, lastActivity: "6 days ago", calendar: "US" }
  ];

  const contacts = [
    { id: "C-101", customer: "CUST-8942", name: "Sarah Jenkins", email: "sjenkins@acmeglobalsolutions.com", phone: "+1 (555) 019-2834", role: "Billing & Accounts Payable", title: "Head of Accounts Payable", primaryBilling: true, active: true, invoices: 14, consent: "Billing Notices, Operational Alerts" },
    { id: "C-102", customer: "CUST-8942", name: "Marcus Vance", email: "mvance@acmeglobalsolutions.com", phone: "+1 (555) 019-5520", role: "Operational & Procurement Manager", title: "Procurement Manager", primaryBilling: false, active: true, invoices: 4, consent: "Operational Alerts" },
    { id: "C-103", customer: "CUST-8942", name: "David K. Miller", email: "dmiller@acmeglobalsolutions.com", phone: "+1 555-019-7431", role: "Technical Contact / IT Ops", title: "Technical Contact / IT Ops", primaryBilling: false, active: false, invoices: 0, consent: "None" },
    { id: "C-201", customer: "CUST-4102", name: "David Vance", email: "ap@apexlogistics.com", phone: "+1 (562) 400-1100", role: "Billing & Accounts Payable", title: "AP Manager", primaryBilling: true, active: true, invoices: 11, consent: "Billing Notices" },
    { id: "C-301", customer: "CUST-3211", name: "Marcus Chen", email: "marcus@vertex.io", phone: "+1 (512) 555-0101", role: "Billing & Accounts Payable", title: "Controller", primaryBilling: true, active: true, invoices: 9, consent: "Billing Notices" },
    { id: "C-302", customer: "CUST-3211", name: "Elena Ruiz", email: "elena@vertex.io", phone: "+1 (512) 555-0102", role: "Operational", title: "COO", primaryBilling: false, active: true, invoices: 0, consent: "Operational Alerts" },
    { id: "C-701", customer: "CUST-7310", name: "Oliver Grant", email: "finance@bluesky.co.uk", phone: "+44 20 7946 0958", role: "Billing & Accounts Payable", title: "Finance Director", primaryBilling: true, active: true, invoices: 12, consent: "Billing Notices" },
    { id: "C-111", customer: "CUST-1102", name: "Priya Shah", email: "billing@horizons.com", phone: "+1 (213) 555-0144", role: "Billing & Accounts Payable", title: "AP Lead", primaryBilling: true, active: true, invoices: 12, consent: "Billing Notices" },
    { id: "C-521", customer: "CUST-5290", name: "Sam Chen", email: "s.chen@starlight.com", phone: "+1 (305) 555-0177", role: "Billing & Accounts Payable", title: "Finance Manager", primaryBilling: true, active: true, invoices: 3, consent: "Billing Notices" },
    { id: "C-241", customer: "CUST-2401", name: "Claire Dubois", email: "billing@novalabs.com", phone: "+33 1 42 68 53 00", role: "Billing & Accounts Payable", title: "DAF", primaryBilling: true, active: true, invoices: 10, consent: "Billing Notices" },
    { id: "C-551", customer: "CUST-5521", name: "James Ortiz", email: "ap@novacorp.com", phone: "+1 (212) 555-0190", role: "Billing & Accounts Payable", title: "AP Director", primaryBilling: true, active: true, invoices: 18, consent: "Billing Notices" },
    { id: "C-339", customer: "CUST-3390", name: "Hannah Lee", email: "ap@globaltech.com", phone: "+1 (206) 555-0123", role: "Billing & Accounts Payable", title: "AP Lead", primaryBilling: true, active: true, invoices: 0, consent: "Billing Notices" },
    { id: "C-610", customer: "CUST-6104", name: "Jonas Weber", email: "accounts@zenithtech.com", phone: "+49 30 555 0101", role: "Technical", title: "CTO", primaryBilling: false, active: true, invoices: 7, consent: "Operational Alerts" }
  ];

  /* status: draft | ready to issue | issued | sent | overdue | paid | partially reconciled */
  const invoices = [
    { id: "INV-2026-4892", customer: "CUST-8942", type: "Recurring", status: "paid", issue: "2026-11-30", due: "2026-12-15", period: "Nov 01 – Nov 30, 2026",
      subscription: "Enterprise Plan (Monthly)", payment: "Visa ending in 4242", taxRate: 8.5,
      lines: [["Enterprise Subscription – Base Tier (100 users)", 1, 120000], ["Add-on: Advanced Security & Audit Logs", 1, 35000], ["API Overages (12.4M requests over 10M base)", 1, 12400], ["Dedicated Account Management Support", 1, 25000]],
      attachments: ["Usage_Report_Nov_2026.pdf"] },
    { id: "INV-2026-5101", customer: "CUST-8942", type: "Recurring", status: "paid", issue: "2026-12-01", due: "2026-12-31", period: "Dec 01 – Dec 31, 2026", subscription: "Enterprise Plan (Monthly)", payment: "Bank transfer", taxRate: 0,
      lines: [["Enterprise Subscription – Base Tier", 1, 185000]], attachments: [] },
    { id: "INV-2026-4920", customer: "CUST-8942", type: "One-off", status: "overdue", issue: "2026-11-15", due: "2026-11-30", period: "Nov 2026", subscription: "—", payment: "Bank transfer", taxRate: 0,
      lines: [["Enterprise Subscription Base – migration add-on", 1, 250000]], attachments: [] },
    { id: "INV-2026-5122", customer: "CUST-8942", type: "One-off", status: "sent", issue: "2026-12-01", due: "2026-12-31", period: "Nov 2026", subscription: "—", payment: "Bank transfer", taxRate: 0,
      lines: [["Consulting SOW Nov Adjustment", 1, 250000]], attachments: ["SOW-2026-11.pdf"] },
    { id: "INV-2026-5088", customer: "CUST-8942", type: "One-off", status: "partially reconciled", issue: "2026-11-10", due: "2026-12-10", period: "Nov 2026", subscription: "—", payment: "Bank transfer", taxRate: 0,
      lines: [["Training workshop (2 sessions)", 2, 62500]], attachments: [] },
    { id: "INV-2026-DRAFT-8942", customer: "CUST-8942", type: "One-off", status: "ready to issue", issue: "2026-12-12", due: "2027-01-11", period: "Dec 2026", subscription: "Enterprise Plan (Monthly)", payment: "Bank transfer", taxRate: 8.5,
      lines: [["Enterprise Subscription Base (Dec 2026)", 1, 185000], ["Custom API Workshop", 1, 85000]], attachments: [] },
    { id: "INV-2026-5104", customer: "CUST-4102", type: "Recurring", status: "sent", issue: "2026-12-01", due: "2026-12-28", period: "Dec 2026", subscription: "Enterprise Plan (Monthly)", payment: "Bank transfer", taxRate: 0,
      lines: [["Enterprise Subscription Base", 1, 135000]], attachments: [] },
    { id: "INV-2026-5089", customer: "CUST-3211", type: "Recurring", status: "paid", issue: "2026-11-15", due: "2026-11-30", period: "Nov 2026", subscription: "Growth Plan (Monthly)", payment: "Card", taxRate: 0,
      lines: [["Growth Plan", 1, 49900], ["SOW-2026 services", 1, 100100]], attachments: [] },
    { id: "INV-2026-5210", customer: "CUST-3211", type: "One-off", status: "overdue", issue: "2026-11-20", due: "2026-12-05", period: "Nov 2026", subscription: "—", payment: "Bank transfer", taxRate: 0,
      lines: [["Data migration services", 1, 845000]], attachments: [] },
    { id: "INV-2026-5150", customer: "CUST-7310", type: "Recurring", status: "paid", issue: "2026-11-28", due: "2026-12-28", period: "Nov 28 – Dec 27", subscription: "Enterprise Plan (Monthly)", payment: "Direct debit", taxRate: 20,
      lines: [["Enterprise Subscription Base", 1, 190000]], attachments: [] },
    { id: "INV-2026-5092", customer: "CUST-1102", type: "Recurring", status: "partially reconciled", issue: "2026-12-01", due: "2026-12-31", period: "Dec 2026", subscription: "Enterprise Plan (Monthly)", payment: "Bank transfer", taxRate: 0,
      lines: [["Enterprise Subscription Base", 1, 185000]], attachments: [] },
    { id: "INV-2026-5209", customer: "CUST-1102", type: "One-off", status: "overdue", issue: "2026-11-05", due: "2026-11-20", period: "Nov 2026", subscription: "—", payment: "Bank transfer", taxRate: 0,
      lines: [["Campaign analytics package", 1, 1230000]], attachments: [] },
    { id: "INV-2026-5103", customer: "CUST-5290", type: "Recurring", status: "paid", issue: "2026-12-12", due: "2026-12-27", period: "Dec 2026", subscription: "Growth Plan (Monthly)", payment: "Card", taxRate: 0,
      lines: [["Growth Plan (promo -15%)", 1, 42415]], attachments: [] },
    { id: "INV-2026-5098", customer: "CUST-2401", type: "Recurring", status: "sent", issue: "2026-11-12", due: "2026-12-14", period: "Nov 2026", subscription: "Enterprise Plan (Monthly)", payment: "SEPA transfer", taxRate: 20,
      lines: [["Enterprise Subscription Base", 1, 185000]], attachments: [] },
    { id: "INV-2026-5077", customer: "CUST-6104", type: "Recurring", status: "overdue", issue: "2026-11-05", due: "2026-12-05", period: "Nov 2026", subscription: "Scale Plan (Monthly)", payment: "SEPA transfer", taxRate: 19,
      lines: [["Scale / High-Volume Plan", 1, 380000]], attachments: [] },
    { id: "INV-2026-5140", customer: "CUST-5521", type: "Recurring", status: "paid", issue: "2026-12-01", due: "2027-01-15", period: "Dec 2026", subscription: "Scale Plan (Monthly)", payment: "ACH", taxRate: 0,
      lines: [["Scale / High-Volume Plan", 1, 380000]], attachments: [] }
  ];

  const comments = {
    "INV-2026-4892": [
      { by: "u4", when: "2 hours ago", text: "Confirmed receipt of wire transfer. Applied payment code TXN-89301. @Marcus Vance please verify before closing the ticket." },
      { by: "u1", when: "1 hour ago", text: "@Sarah Chen Verified. Customer was credited for the early-bird promotional rate. This matches the master service agreement." },
      { by: "u5", when: "30 mins ago", text: "Updating status to Paid. PDF generated and dispatched to client billing portal." }
    ]
  };

  const timelines = {
    "CUST-8942": [
      ["Dec 12, 2026", "Commercial exception EXP-2026-402 proposed (20% for 6 months)", "warning"],
      ["Dec 01, 2026", "Invoice INV-2026-5101 issued and paid", "success"],
      ["Nov 15, 2026", "Contact David K. Miller marked inactive", "info"],
      ["Jun 02, 2025", "Master agreement signed — Enterprise Tier", "info"],
      ["May 20, 2025", "Subscription activated — Enterprise Tier ($1,850/mo)", "success"],
      ["May 18, 2025", "Registration — customer profile created", "info"]
    ],
    "CUST-4102": [
      ["Dec 12, 2026", "Cancellation requested by Marcus Vance (effective Dec 31, 2026)", "danger"],
      ["Dec 01, 2026", "Price flagged out of range after pricing config v4.3", "warning"],
      ["Dec 01, 2026", "Invoice INV-2026-5104 issued", "info"],
      ["Jan 01, 2026", "Rate change $1,300 → $1,350/mo (annual review)", "info"],
      ["Mar 10, 2024", "Registration — customer profile created", "info"]
    ]
  };

  const exceptions = [
    { id: "EXP-2026-402", customer: "CUST-8942", type: "Temporary Volume Discount", pct: 20, months: 6, start: "2027-01-01", end: "2027-06-30", by: "u1", submitted: "Dec 12, 2026, 11:15 AM", status: "Pending Approval",
      justification: "Customer requested a 20% discount for the first 6 months as part of their multi-year commitment negotiation. Enterprise account expanding from 50 to 120 seats in Q3. Necessary to secure the initial contract." },
    { id: "EXP-2026-405", customer: "CUST-7310", type: "Temporary Volume Discount", pct: 35, months: 3, start: "2027-01-28", end: "2027-04-27", by: "u1", submitted: "Dec 11, 2026, 4:02 PM", status: "Pending Approval",
      justification: "Competitive displacement offer; customer evaluating a cheaper competitor. 35% for one quarter while they migrate EU workloads." },
    { id: "EXP-2026-399", customer: "CUST-3211", type: "Free Period / Trial", pct: 100, months: 1, start: "2027-01-15", end: "2027-02-14", by: "u1", submitted: "Dec 10, 2026, 9:40 AM", status: "Pending Approval",
      justification: "One free month to compensate for the API outage on Nov 22 (SLA credit)." }
  ];

  const priceReviews = [
    { customer: "CUST-4102", reason: "Flagged: Out of Range (UC-11)", reasonShort: "Out of Range", dev: -15000, priority: "High", current: 135000, reportedArr: "$1,420,000", tier: "Enterprise, $1M – $10M",
      sources: "Q3 Fiscal Declaration (Form 1120-S) uploaded Nov 20, 2026; Master Agreement signed June 2025.", history: "$1,300/mo (2025) → $1,350/mo (2026)" },
    { customer: "CUST-5521", reason: "Annual Revenue Review", reasonShort: "Annual Revenue Review", dev: 0, priority: "Normal", current: 380000, reportedArr: "$14,900,000", tier: "Scale, over $10M",
      sources: "FY2025 annual report; CRM contract record.", history: "$3,600/mo (2025) → $3,800/mo (2026)", inRange: true },
    { customer: "CUST-3211", reason: "Flagged: Under-tier", reasonShort: "Under-tier", dev: 2000, priority: "Medium", current: 49900, reportedArr: "$1,150,000", tier: "Growth → Enterprise candidate",
      sources: "Stripe billing volume; CRM opportunity notes.", history: "$449/mo (2025) → $499/mo (2026)" },
    { customer: "CUST-7310", reason: "Scheduled Annual Review", reasonShort: "Scheduled Annual Review", dev: 0, priority: "Normal", current: 190000, reportedArr: "Not verified", tier: "Enterprise",
      sources: "No verified data", history: "$1,900/mo since onboarding", noData: true }
  ];

  const priceRequests = [
    { id: "PR-2026-089", customer: "CUST-8942", plan: "PLAN-ENT-002", price: 135000, months: 12, start: "Jan 01, 2027", end: "Dec 31, 2027", by: "u2", submitted: "Dec 12, 2026, 11:30 AM",
      justification: "Customer commits to a 3-year agreement for our Enterprise Tier with an immediate 200-seat minimum expansion in year 2. Although below the configured minimum range of $1,500, the 3-year term and seat commitment offset the per-month margin drop. Requires Super-Admin override." }
  ];

  const periods = [
    { id: "2026-12", name: "December 2026", range: "December 1 – December 31, 2026", status: "Open", issued: 1476, drafts: 3, total: 84245000, closedBy: "" },
    { id: "2026-11", name: "November 2026", range: "November 1 – November 30, 2026", status: "Locked", issued: 1483, drafts: 0, total: 124825000, closedBy: "Alex Morgan (Nov 30)" },
    { id: "2026-10", name: "October 2026", range: "October 1 – October 31, 2026", status: "Locked", issued: 1420, drafts: 0, total: 119040000, closedBy: "Alex Morgan (Nov 05)" },
    { id: "2026-Q3", name: "Q3 2026 (Quarterly)", range: "July 1 – September 30, 2026", status: "Locked", issued: 4180, drafts: 0, total: 351220000, closedBy: "Alex Morgan (Oct 04)" }
  ];

  const overrides = [
    { id: "REQ-2026-042", period: "November 2026", periodNote: "Locked Nov 30, 2026 by Alex Morgan", operation: "Create & Issue Delayed Ad-Hoc Invoice", customer: "CUST-8942",
      invoice: "INV-2026-5122", value: 245000, valueNote: "Consulting SOW adjustment", by: "u2", requested: "Dec 12, 2026, 11:10 AM", status: "Pending",
      reason: "Invoice for November consulting deliverables was missed due to late client sign-off on SOW-2026-11. Client requires invoice dated November 28, 2026 to fit their fiscal year budget cycle. Period is currently locked." }
  ];

  const exportsHist = [
    { id: "PKG-2026-11-V1", period: "November 2026", format: "ZIP (CSV + VeriFactu)", version: "Original - V1", outdated: true, date: "Nov 30, 2026 18:00", by: "System Automated", count: 1482, total: 124580000, size: "14.1 MB", status: "Replaced" },
    { id: "PKG-2026-10-V1", period: "October 2026", format: "ZIP (CSV)", version: "Original - V1", date: "Oct 31, 2026 18:00", by: "System Automated", count: 1420, total: 119040000, size: "13.6 MB", status: "Ready" }
  ];

  const transactions = [
    { id: "TXN-2026-9840", date: "Dec 12 10:15", ref: "Acme Global - INV-2026-5101", amount: 185000, invoice: "INV-2026-5101", status: "Paid", conf: "100%", confNote: "Exact Reference" },
    { id: "TXN-2026-9841", date: "Dec 12 10:22", ref: "Vertex Labs SOW-2026", amount: 150000, invoice: "INV-2026-5089", status: "Paid", conf: "98%", confNote: "Match (Ref + Amount)" },
    { id: "TXN-2026-9842", date: "Dec 12 10:35", ref: "Horizon Media payment", amount: 120000, invoice: "INV-2026-5092 ($1,850)", status: "Partially Reconciled", conf: "$650", confNote: "outstanding balance" },
    { id: "TXN-2026-9843", date: "Dec 12 10:48", ref: "Starlight Inc INV-5103", amount: 42415, invoice: "INV-2026-5103", status: "Paid", conf: "100%", confNote: "Exact Match" },
    { id: "TXN-2026-9844", date: "Dec 12 11:02", ref: "Transfer 8940291", amount: 250000, invoice: "Multiple Potential", status: "Ambiguous", conf: "Flagged", confNote: "No Ref, multiple open" }
  ];

  const unmatched = [
    { id: "TXN-2026-9844", amount: 250000, received: "Dec 12, 2026, 11:02 AM", payer: "Transfer 8940291 — ACME GLOBAL", bankRef: "WIRE TRSF ACME GLOBAL 8940291",
      reason: "Ambiguous: Customer name matches Acme Global Solutions, but no invoice reference was provided. Multiple open invoices exist for $2,500.00.",
      meta: "Source: Citibank ACH Feed | Routing: ******1234", summary: "Transfer 8940291 → Matches 2 invoices for Acme Global ($2,500 each)",
      candidates: [["INV-2026-4920", 95, "Exact Amount & Customer"], ["INV-2026-5122", 95, "Exact Amount & Customer"], ["INV-2026-5088", 40, "Amount partial match"]] },
    { id: "TXN-2026-9845", amount: 85000, received: "Dec 12, 2026, 11:20 AM", payer: "M. Vance", bankRef: "PAYMENT MVANCE",
      reason: "Name matches a contact, but no invoice reference and no open invoice for $850.00.", meta: "Source: Citibank ACH Feed", summary: "M. Vance → Name matches contact, no invoice reference",
      candidates: [["INV-2026-5104", 35, "Customer contact match"], ["INV-2026-5210", 20, "Customer match"]] },
    { id: "TXN-2026-9846", amount: 15000, received: "Dec 12, 2026, 11:41 AM", payer: "Unknown sender", bankRef: "DEPOSIT 00912",
      reason: "Unknown sender; amount does not match any open record.", meta: "Source: Stripe test environment", summary: "Deposit → Unknown sender, amount doesn't match open records",
      candidates: [] }
  ];

  const fetchLog = [
    ["12:45:10 PM", "STRIPE-TX-9840", "Acme Global Solutions", 185000],
    ["12:45:12 PM", "STRIPE-TX-9839", "Vertex Labs - INV-2026-5089", 150000],
    ["12:45:15 PM", "STRIPE-TX-9838", "Horizon Media - SOW", 120000],
    ["12:45:18 PM", "BANK-WIRE-4102", "David Vance (Apex)", 135000],
    ["12:45:22 PM", "STRIPE-TX-9837", "Starlight Inc - INV-5103", 42415],
    ["12:45:30 PM", "STRIPE-TX-9836", "Transfer 8940291", 250000]
  ];

  const billingRun = [
    ["01:00:03 AM", "Acme Global (CUST-8942)", "Enterprise", "Generated Invoice", "Success", "INV-2026-5101", 185000],
    ["01:00:05 AM", "Vertex Labs (CUST-3211)", "Growth", "Applied Promo Exception (-15%)", "Success", "INV-2026-5102", 42415],
    ["01:00:12 AM", "Horizon Media (CUST-1102)", "Enterprise", "Generated Invoice", "Success", "INV-2026-5103", 185000],
    ["01:00:18 AM", "Starlight Inc (CUST-5290)", "Growth", "Skip: Invoice already exists for cycle", "Skipped", "—", 0],
    ["01:00:24 AM", "Apex Logistics (CUST-4102)", "Enterprise", "Moved due date to working day (UC-19)", "Success", "INV-2026-5104", 155000],
    ["01:00:31 AM", "Nova Labs Ltd (CUST-2401)", "Enterprise", "Error: Missing Tax / VAT ID (FR-2.9)", "Failed", "—", 0],
    ["01:00:36 AM", "Zenith Tech (CUST-6104)", "Scale", "Error: Missing billing contact (FR-1.6)", "Failed", "—", 0]
  ];

  const dispatchLog = [
    ["08:00:02 AM", "Sarah Jenkins <billing@acmeglobalsolutions.com>", "Acme Global", "New Invoice Delivery (FR-4.1.1)", "INV-2026-5101", "Email", "Sent / Delivered"],
    ["08:00:05 AM", "Marcus Chen <marcus@vertex.io>", "Vertex Labs", "3-Day Follow-Up Reminder (FR-4.1.2)", "INV-2026-5089", "Email", "Sent / Delivered"],
    ["08:00:08 AM", "billing@horizons.com", "Horizon Media", "5-Day Follow-Up Reminder (FR-4.1.2)", "INV-2026-5082", "Email", "Sent / Delivered"],
    ["08:00:15 AM", "Elena Rostova (Admin)", "Apex Logistics", "Admin Alert: New Invoice Issued (FR-4.2.1)", "INV-2026-5104", "Email", "Delivered"],
    ["08:00:20 AM", "s.chen@starlight.com", "Starlight Media", "Skip: Invoice marked paid (Rule FR-4.1.3)", "INV-2026-5103", "Email", "Skipped"],
    ["08:00:28 AM", "billing@novalabs.com", "Nova Labs Ltd", "Postponed to Mon Dec 14 (UC-19 weekend)", "INV-2026-5098", "Email", "Postponed"],
    ["08:00:35 AM", "accounts@zenithtech.com", "Zenith Tech", "Failed: Gateway Timeout - Queued for Retry", "INV-2026-5077", "Email", "Retrying (1/8)"]
  ];

  const rules = [
    { id: "R-1", name: "Invoice Delivery (FR-4.1.1)", core: true, enabled: true, desc: "<b>Trigger:</b> On invoice issuance → Send PDF to billing contact." },
    { id: "R-2", name: "3-Day & 5-Day Follow-Up (FR-4.1.2)", core: true, enabled: true, desc: "<b>Trigger:</b> 3 & 5 days after issuance on unpaid invoices." },
    { id: "R-3", name: "Severe Overdue Escalation (>30 Days)", core: false, enabled: true, desc: "<b>Condition:</b> Invoice > 30 days overdue, send warning to Finance Lead.<br><b>Trigger:</b> Email, daily." },
    { id: "R-4", name: "Cancelled Account Debt Monitor (FR-5.2)", core: false, enabled: true, desc: "<b>Condition:</b> Cancelled account with outstanding balance > $0.<br><b>Trigger:</b> Monthly reminder." },
    { id: "R-5", name: "Large Invoice Alert (> $10k)", core: false, enabled: false, desc: "<b>Condition:</b> Single invoice > $10,000 issued." }
  ];

  const cancellations = [
    { id: "REQ-CAN-4102", customer: "CUST-4102", by: "u1", date: "Dec 12, 2026", effective: "2026-12-31", reason: "Consolidated operations",
      details: "Customer acquired by logistics parent company. Operations and invoicing being merged into parent entity. Requested termination at end of December 2026. Account team has confirmed transition of historical data.",
      retention: "Offered 15% renewal discount, but merger consolidation is mandatory from corporate parent.", status: "Pending Review" }
  ];

  const delegations = [
    { from: "Alex Morgan", fromRole: "Admin", to: "Marcus Vance", toRole: "Base User", scope: "Apex Logistics", scopeSub: "CUST-4102", period: "Dec 15 – Dec 31, 2026", status: "Active", kind: "Delegation" },
    { from: "Sarah Lin", fromRole: "Approver", to: "Elena Rostova", toRole: "Sub Approver", scope: "All Commercial Exceptions", scopeSub: "", period: "Dec 20 – Jan 05, 2027", status: "Scheduled", kind: "Substitute" },
    { from: "David Jenkins", fromRole: "Base User", to: "Maria Santos", toRole: "Base User", scope: "Acme Global", scopeSub: "CUST-8942", period: "Nov 10 – Nov 20, 2026", status: "Expired", kind: "Delegation" }
  ];

  const guests = [
    { email: "audit@kpmg-partner.com", name: "Laura Fischer", profile: "External Accountant — Read-Only Reports & Invoices", scope: "All customers", expires: "2026-12-31", status: "Active" }
  ];

  const roles = {
    superadmin: ["view", "comment", "propose", "cancelreq", "cust", "adhoc", "issue", "lock", "override", "approve50", "export", "delegate", "pricing", "system"],
    admin: ["view", "comment", "propose", "cancelreq", "cust", "adhoc", "issue", "lock", "approve25", "export", "delegate"],
    readonly: ["view", "comment", "propose", "cancelreq"],
    guest: ["viewReports"]
  };
  const permissionCatalog = [
    ["view", "View dashboard, records & invoices (UC-03, UC-04)"],
    ["comment", "Comment on invoices with @mentions (UC-04)"],
    ["propose", "Propose commercial exceptions (UC-09)"],
    ["cancelreq", "Request account cancellation (UC-25)"],
    ["cust", "Register & manage customers (UC-05 – UC-07)"],
    ["adhoc", "Create ad-hoc invoices & drafts (UC-14)"],
    ["issue", "Issue & send invoices (UC-15)"],
    ["lock", "Lock financial periods (UC-16)"],
    ["approve25", "Approve commercial exceptions up to 25% (UC-10)"],
    ["approve50", "Approve commercial exceptions up to 50% (UC-10)"],
    ["export", "Export accounting packages (UC-18)"],
    ["delegate", "Delegate permissions & guest access (UC-27)"],
    ["override", "Override locked periods (UC-17) — Super-Admin only"],
    ["pricing", "Configure standard pricing & targets (UC-11) — Super-Admin only"],
    ["system", "Manage roles & system rules (UC-28) — Super-Admin only"],
    ["viewReports", "View reports & issued invoices (guest)"]
  ];

  const config = {
    version: "v5.1",
    pricingVersion: "v4.2",
    thresholds: { base: 10, admin: 25, super: 50 },
    sessionTimeoutMin: 15,
    maxFailedLogins: 3,
    lockoutMin: 5,
    targets: { mrr: 150000000, invoiced: 175000000, collection: 96.5, reconciliation: 98.0 },
    holidays: {
      US: ["2026-01-01", "2026-07-04", "2026-11-26", "2026-12-25", "2027-01-01"],
      EU: ["2026-01-01", "2026-12-25", "2026-12-26", "2027-01-01"]
    }
  };

  const notifications = {
    readonly: [
      ["@Sarah Chen mentioned you on INV-2026-4892", "invoice.html?id=INV-2026-4892", "2 hours ago"],
      ["Exception EXP-2026-402 is awaiting Administrator approval", "customer.html?id=CUST-8942", "Today"],
      ["Invoice INV-2026-5210 (Vertex Solutions) is overdue", "invoice.html?id=INV-2026-5210", "Yesterday"]
    ],
    admin: [
      ["New commercial exception EXP-2026-402 to review", "approval-exception.html?id=EXP-2026-402", "12 min ago"],
      ["Cancellation request REQ-CAN-4102 (Apex Logistics)", "cancellation-process.html", "1 hour ago"],
      ["3 ambiguous bank transactions need review", "unmatched.html", "2 hours ago"],
      ["Recurring billing: 2 accounts failed (missing data)", "jobs-billing.html", "Today 01:00"]
    ],
    superadmin: [
      ["Override request REQ-2026-042 awaiting authorization", "override.html", "1 hour ago"],
      ["Non-standard price PR-2026-089 needs Super-Admin review", "price-request.html", "1 hour ago"],
      ["Exception EXP-2026-405 escalated (35% > Admin limit)", "approval-exception.html?id=EXP-2026-405", "Yesterday"],
      ["3 subscriptions outside new pricing ranges", "price-review.html", "Dec 01"]
    ]
  };

  return { users, credentials, demoPassword, plans, customers, contacts, invoices, comments, timelines, exceptions, priceReviews, priceRequests,
    periods, overrides, exportsHist, transactions, unmatched, fetchLog, billingRun, dispatchLog, rules, cancellations, delegations, guests,
    roles, permissionCatalog, config, notifications };
})();
