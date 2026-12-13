# Sandunga — Subscription Management & Invoicing (UI prototype)

These HTML/CSS/JS screens were built from the 30 UI sketches and the 28 use-case specifications (UC-01 to UC-28). There is no backend: every screen runs on mock data in the browser.

## Folder structure

```
sandunga/
├── index.html            ← landing page: pick a role
├── readonly/             ← Base User UI (7 screens)
├── admin/                ← Administrator UI (26 screens)
└── superadmin/           ← Super-Administrator UI (31 screens)
     each folder:
     ├── index.html       ← login (UC-01)
     ├── *.html           ← one file per screen
     ├── css/styles.css   ← shared design system (identical in every folder)
     └── js/
         ├── data.js      ← mock data (replace with API calls)
         └── app.js       ← UI logic (identical in every folder; adapts to data-role)
```

Each role folder is self-contained, so it can be deployed or handed off on its own. A screen a role isn't allowed to use is **not shipped** in that role's folder. Actions inside a shared screen are hidden or disabled according to the role.

## Running it

Open `index.html` in a browser, or serve the folder with any static server (for example `npx serve sandunga` or `python -m http.server`). Serving all folders from the same origin lets the roles share state: a proposal submitted in **readonly** appears in the **admin** approval queue.

Demo accounts (password `Sandunga#2026` for all of them):

| Folder | Email | Role |
|---|---|---|
| readonly | marcus.vance@sandunga.io | Base User / Account Manager |
| admin | alex.morgan@sandunga.io | Administrator |
| superadmin | elena.rostova@sandunga.io | Super-Administrator |

To reset the prototype, clear site data (localStorage) in the browser.

## Screen map

| Use case | Screen | readonly | admin | superadmin |
|---|---|:-:|:-:|:-:|
| UC-01 Log in | index.html | ✓ | ✓ | ✓ |
| UC-02 Personal preferences | preferences.html | ✓ | ✓ | ✓ |
| UC-03 Dashboard & search | dashboard.html, customer.html | ✓ (assigned accounts only) | ✓ | ✓ |
| UC-04 Invoices & comments | invoice.html | ✓ | ✓ + reminder / edit / issue | ✓ |
| UC-05 Register customer | customer-new.html | – | ✓ | ✓ |
| UC-06 Manage contacts | customer.html → Contacts tab | view only | ✓ | ✓ |
| UC-07 Anonymize contact | anonymize.html | – | ✓ | ✓ |
| UC-08 Set up subscription | subscription-setup.html | – | ✓ | ✓ |
| UC-09 Propose exception | propose-exception.html | ✓ | ✓ | ✓ |
| UC-10 Approve exception | approvals.html, approval-exception.html | – | ✓ (≤ 25 %, escalate above) | ✓ (≤ 50 %) |
| UC-11 Standard pricing & targets | pricing.html, pricing-plans.html | – | – | ✓ |
| UC-12 Flagged prices / annual tiers | price-review.html (+ price-request.html) | – | ✓ | ✓ (+ non-standard price review) |
| UC-13 Recurring invoices (automated) | jobs-billing.html | – | ✓ | ✓ |
| UC-14 Ad-hoc & test invoices | invoice-new.html | – | ✓ | ✓ |
| UC-15 Issue & send | invoice-issue.html | – | ✓ | ✓ |
| UC-16 Lock period | periods.html | – | ✓ (+ request override) | ✓ |
| UC-17 Override locked period | override.html | – | – | ✓ |
| UC-18 Accounting export | exports.html | – | ✓ | ✓ |
| UC-19 Non-working days | calendar.html | – | view & simulate | ✓ + edit |
| UC-20 Reconcile payments | reconciliation.html | – | ✓ | ✓ |
| UC-21 Fetch bank transactions | bank-sync.html | – | ✓ | ✓ + settings link |
| UC-22 Unmatched payment | unmatched.html | – | ✓ | ✓ |
| UC-23 Automated notifications | jobs-notifications.html | – | ✓ | ✓ |
| UC-24 Notification triggers | notification-rules.html | – | ✓ | ✓ |
| UC-25 Request cancellation | request-cancellation.html | ✓ | ✓ | ✓ |
| UC-26 Process cancellation | cancellation-process.html | – | ✓ | ✓ |
| UC-27 Permissions & guests | permissions.html | – | ✓ (cannot exceed own level) | ✓ |
| UC-28 Roles & system rules | system-admin.html | – | – | ✓ |

## Design decisions & assumptions

- **readOnly = Base User.** The specs give the Base User three actions that change data: comments on invoices (UC-04), proposing exceptions (UC-09) and requesting cancellation (UC-25). These are kept. Everything else in that folder is view-only.
- **Branding.** The sketches use three names (SubFlow, SubScale, Billflow). Every screen is now branded **Sandunga**.
- **Spec over sketch.** Where the two disagree, the spec wins. For example, the login sketch says accounts lock after 5 failed attempts, but UC-01 says 3 failed attempts lock the account for 5 minutes, so that's what is implemented. The numbers come from config, so the Super-Administrator can change them in UC-28.
- **Navigation.** About 30 screens don't fit the sketches' top nav, so the app uses a left sidebar. It is filtered by role and grouped into Workspace / Queues / Finance & Automation / Settings.
- **Fixed "today".** The mock data is coherent with **12 December 2026**, the date shown in the sketches. That date is used for every date calculation.
- **Money** is stored in integer cents to keep exact decimal precision (NFR-2.5).
- **Automated use cases** (UC-13, 19, 20, 21, 23) appear as monitoring screens with manual triggers. These simulate the background jobs.
- **PDF download** opens a print-ready view; choose "Save as PDF" in the print dialog. **Exports** download a sample UTF-8 CSV.
- **Prototype toggles** such as "simulate delivery failure" and "simulate API timeout" let you see the error paths in the specs.

## What's implemented

- Validation messages on every form, using the specs' extension paths (e.g. 4a, 5a).
- Confirmation dialogs before irreversible actions.
- Toasts that separate "created" from "sent" outcomes (NFR-1.6).
- Draft auto-save for new customers and invoices (NFR-1.5).
- Reload-safe issuance: an invoice is never issued twice.
- Simulated malware scan on uploads (NFR-5.5).
- Permission scoping: a readonly user opening another user's customer URL gets "Access denied", and the attempt is recorded.
- An inactivity timeout that logs the user out.
- Dark mode, high contrast and font-size preferences.
- Responsive layout.

## Wiring a backend

Replace the getters in `js/app.js` (`customers()`, `invoices()`, `exceptions()`, …) and the `shared.set(...)` calls with API requests. The page modules are grouped by use case under the `S.pages[...]` keys.
