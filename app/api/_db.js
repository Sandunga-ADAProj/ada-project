import { neon } from "@neondatabase/serverless";

let schemaPromise = null;

/**
 * Returns a Neon SQL tagged-template client, or null if DATABASE_URL is not set.
 */
export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return neon(url);
}

/**
 * Ensures required relational & state tables exist in Neon (idempotent, runs once per cold start).
 */
export async function ensureSchema(sql) {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS access_roles (
          role_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          permissions JSONB NOT NULL DEFAULT '[]'::jsonb
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS users (
          user_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          role_id TEXT REFERENCES access_roles(role_id),
          title TEXT,
          active BOOLEAN NOT NULL DEFAULT TRUE
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS billing_plans (
          plan_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          base_price_cents INTEGER NOT NULL,
          min_price_cents INTEGER NOT NULL DEFAULT 0,
          max_price_cents INTEGER NOT NULL DEFAULT 0,
          rev_range TEXT,
          scope TEXT,
          tax_code TEXT,
          recommended BOOLEAN NOT NULL DEFAULT FALSE
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS customers (
          customer_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          trading_name TEXT,
          legal_name TEXT NOT NULL,
          tax_id TEXT,
          tax_verified BOOLEAN NOT NULL DEFAULT FALSE,
          company_email TEXT,
          address TEXT,
          city TEXT,
          country TEXT,
          currency TEXT NOT NULL DEFAULT 'USD',
          sector TEXT,
          tags JSONB NOT NULL DEFAULT '[]'::jsonb,
          plan_id TEXT REFERENCES billing_plans(plan_id),
          price_cents INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'ACTIVE',
          standing TEXT NOT NULL DEFAULT 'UP_TO_DATE',
          owner_user_id TEXT REFERENCES users(user_id),
          calendar_region TEXT NOT NULL DEFAULT 'US',
          balance_cents INTEGER NOT NULL DEFAULT 0,
          flagged BOOLEAN NOT NULL DEFAULT FALSE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS contacts (
          contact_id TEXT PRIMARY KEY,
          customer_id TEXT NOT NULL REFERENCES customers(customer_id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone TEXT,
          role_label TEXT,
          title TEXT,
          is_billing_contact BOOLEAN NOT NULL DEFAULT FALSE,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          consent TEXT
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS subscriptions (
          subscription_id TEXT PRIMARY KEY,
          customer_id TEXT NOT NULL REFERENCES customers(customer_id) ON DELETE CASCADE,
          plan_id TEXT REFERENCES billing_plans(plan_id),
          start_date TEXT,
          billing_anchor_day INTEGER NOT NULL DEFAULT 1,
          payment_terms_days INTEGER NOT NULL DEFAULT 30,
          price_cents INTEGER NOT NULL DEFAULT 0,
          active BOOLEAN NOT NULL DEFAULT TRUE
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS financial_periods (
          period_id TEXT PRIMARY KEY,
          start_date TEXT,
          end_date TEXT,
          locked BOOLEAN NOT NULL DEFAULT FALSE
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS invoices (
          invoice_id TEXT PRIMARY KEY,
          invoice_number TEXT NOT NULL,
          customer_id TEXT NOT NULL REFERENCES customers(customer_id),
          subscription_id TEXT,
          period_id TEXT,
          currency TEXT NOT NULL DEFAULT 'USD',
          type TEXT NOT NULL DEFAULT 'ONE_OFF',
          status TEXT NOT NULL DEFAULT 'DRAFT',
          issue_date TEXT,
          due_date TEXT,
          billing_cycle_start TEXT,
          billing_cycle_end TEXT,
          payment_method TEXT,
          tax_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
          subtotal_cents INTEGER NOT NULL DEFAULT 0,
          vat_amount_cents INTEGER NOT NULL DEFAULT 0,
          total_cents INTEGER NOT NULL DEFAULT 0,
          allocated_cents INTEGER NOT NULL DEFAULT 0,
          attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS invoice_lines (
          line_id SERIAL PRIMARY KEY,
          invoice_id TEXT NOT NULL REFERENCES invoices(invoice_id) ON DELETE CASCADE,
          description TEXT NOT NULL,
          quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
          unit_price_cents INTEGER NOT NULL DEFAULT 0,
          tax_rate NUMERIC(6,2) NOT NULL DEFAULT 0
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS bank_transactions (
          tx_id TEXT PRIMARY KEY,
          reference TEXT,
          amount_cents INTEGER NOT NULL DEFAULT 0,
          value_date TEXT,
          reconciled BOOLEAN NOT NULL DEFAULT FALSE
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS payment_allocations (
          allocation_id TEXT PRIMARY KEY,
          tx_id TEXT NOT NULL REFERENCES bank_transactions(tx_id),
          invoice_id TEXT NOT NULL REFERENCES invoices(invoice_id),
          amount_cents INTEGER NOT NULL DEFAULT 0,
          allocation_date TEXT
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS notification_rules (
          rule_id TEXT PRIMARY KEY,
          trigger_type TEXT NOT NULL,
          delay_days INTEGER NOT NULL DEFAULT 0,
          overdue_interval_days INTEGER NOT NULL DEFAULT 0,
          threshold_amount_cents INTEGER,
          threshold_currency TEXT,
          target_account_standing TEXT,
          enabled BOOLEAN NOT NULL DEFAULT TRUE
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS notifications (
          notification_id TEXT PRIMARY KEY,
          invoice_id TEXT,
          recipient_user_id TEXT,
          recipient_email TEXT NOT NULL,
          scheduled_date TEXT,
          sent_at TIMESTAMPTZ,
          status TEXT NOT NULL DEFAULT 'SCHEDULED'
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS accounting_export_packages (
          export_id TEXT PRIMARY KEY,
          period_id TEXT NOT NULL,
          version INTEGER NOT NULL DEFAULT 1,
          format TEXT NOT NULL,
          generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          file_path TEXT
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS sandunga_state (
          key TEXT PRIMARY KEY,
          value JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS sandunga_audit_log (
          id SERIAL PRIMARY KEY,
          actor_role TEXT,
          key_name TEXT NOT NULL,
          action TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        INSERT INTO access_roles (role_id, name, permissions) VALUES
          ('readonly', 'Base User / Account Manager', '["view","comment","proposeException","requestCancellation"]'::jsonb),
          ('admin', 'Administrator', '["view","comment","proposeException","requestCancellation","manageCustomers","manageInvoices","approve25","export","reconcile"]'::jsonb),
          ('superadmin', 'Super-Administrator', '["view","comment","proposeException","requestCancellation","manageCustomers","manageInvoices","approve50","export","reconcile","override","system"]'::jsonb)
        ON CONFLICT (role_id) DO NOTHING
      `;
      await sql`
        INSERT INTO users (user_id, name, email, role_id, title, active) VALUES
          ('u1', 'Marcus Vance', 'marcus.vance@sandunga.io', 'readonly', 'Account Manager', TRUE),
          ('u2', 'Alex Morgan', 'alex.morgan@sandunga.io', 'admin', 'Administrator', TRUE),
          ('u3', 'Elena Rostova', 'elena.rostova@sandunga.io', 'superadmin', 'Super-Administrator', TRUE),
          ('u4', 'Sarah Chen', 'sarah.chen@sandunga.io', 'readonly', 'Finance Lead', TRUE),
          ('u5', 'Liam Gallagher', 'liam.gallagher@sandunga.io', 'admin', 'Billing Ops', TRUE),
          ('u6', 'David Jenkins', 'david.jenkins@sandunga.io', 'readonly', 'Account Manager', TRUE),
          ('u7', 'Maria Santos', 'maria.santos@sandunga.io', 'readonly', 'Account Manager', TRUE),
          ('u8', 'Sarah Lin', 'sarah.lin@sandunga.io', 'admin', 'Approver', TRUE),
          ('u9', 'Dave Kim', 'dave.kim@sandunga.io', 'readonly', 'Account Manager', TRUE),
          ('u10', 'Tom Becker', 'tom.becker@sandunga.io', 'readonly', 'Account Manager (left)', FALSE)
        ON CONFLICT (user_id) DO NOTHING
      `;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

/**
 * Parses JSON body safely in Vercel Node.js serverless functions.
 */
export async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
