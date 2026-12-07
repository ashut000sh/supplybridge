-- SupplyBridge database schema (PostgreSQL 13+)
-- Shared-table multi-tenant design: every tenant-owned row carries an organization id.

CREATE SEQUENCE IF NOT EXISTS pr_ref_seq START 1001;
CREATE SEQUENCE IF NOT EXISTS qt_ref_seq START 1001;
CREATE SEQUENCE IF NOT EXISTS po_ref_seq START 1001;

CREATE TABLE IF NOT EXISTS organizations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text NOT NULL,
  org_type        text NOT NULL CHECK (org_type IN ('buyer', 'supplier', 'both')),
  industry        text,
  description     text,
  address         text,
  city            text,
  email           text,
  phone           text,
  pan_number      text,
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  weight_price    numeric(5,2) NOT NULL DEFAULT 40,
  weight_quality  numeric(5,2) NOT NULL DEFAULT 35,
  weight_delivery numeric(5,2) NOT NULL DEFAULT 25,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT weights_sum_100 CHECK (weight_price + weight_quality + weight_delivery = 100),
  CONSTRAINT weights_non_negative CHECK (weight_price >= 0 AND weight_quality >= 0 AND weight_delivery >= 0)
);

CREATE TABLE IF NOT EXISTS users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name         text NOT NULL,
  email             text NOT NULL,
  password_hash     text NOT NULL,
  phone             text,
  is_platform_admin boolean NOT NULL DEFAULT false,
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  last_login_at     timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (lower(email));

CREATE TABLE IF NOT EXISTS memberships (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            text NOT NULL CHECK (role IN ('owner', 'procurement_officer', 'supplier_staff')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS product_categories (
  id          serial PRIMARY KEY,
  name        text NOT NULL UNIQUE,
  description text
);

CREATE TABLE IF NOT EXISTS supplier_categories (
  supplier_organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category_id              int  NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (supplier_organization_id, category_id)
);

CREATE TABLE IF NOT EXISTS products (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category_id     int REFERENCES product_categories(id),
  name            text NOT NULL,
  description     text,
  unit            text NOT NULL DEFAULT 'pcs',
  reference_price numeric(14,2) CHECK (reference_price >= 0),
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS supplier_relationships (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_organization_id    uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  supplier_organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  status                   text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'declined', 'ended')),
  message                  text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  UNIQUE (buyer_organization_id, supplier_organization_id),
  CHECK (buyer_organization_id <> supplier_organization_id)
);

CREATE TABLE IF NOT EXISTS purchase_requests (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference             text NOT NULL UNIQUE DEFAULT ('PR-' || nextval('pr_ref_seq')),
  buyer_organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by            uuid REFERENCES users(id) ON DELETE SET NULL,
  category_id           int REFERENCES product_categories(id),
  title                 text NOT NULL,
  description           text,
  delivery_location     text,
  deadline              timestamptz NOT NULL,
  needed_by             date,
  status                text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed', 'awarded', 'cancelled')),
  published_at          timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS purchase_requests_buyer_idx ON purchase_requests (buyer_organization_id);

CREATE TABLE IF NOT EXISTS purchase_request_items (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id     uuid NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
  product_name   text NOT NULL,
  specifications text,
  quantity       numeric(12,2) NOT NULL CHECK (quantity > 0),
  unit           text NOT NULL DEFAULT 'pcs',
  position       int NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS request_invitations (
  request_id               uuid NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
  supplier_organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invited_at               timestamptz NOT NULL DEFAULT now(),
  viewed_at                timestamptz,
  PRIMARY KEY (request_id, supplier_organization_id)
);

CREATE TABLE IF NOT EXISTS quotations (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference                text NOT NULL UNIQUE DEFAULT ('QT-' || nextval('qt_ref_seq')),
  request_id               uuid NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
  supplier_organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  submitted_by             uuid REFERENCES users(id) ON DELETE SET NULL,
  status                   text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'withdrawn', 'accepted', 'rejected')),
  delivery_days            int NOT NULL CHECK (delivery_days >= 0),
  valid_until              date,
  payment_terms            text,
  notes                    text,
  total_amount             numeric(14,2) NOT NULL DEFAULT 0,
  submitted_at             timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, supplier_organization_id)
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id    uuid NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  request_item_id uuid NOT NULL REFERENCES purchase_request_items(id) ON DELETE CASCADE,
  unit_price      numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  quantity        numeric(12,2) NOT NULL CHECK (quantity > 0),
  notes           text,
  UNIQUE (quotation_id, request_item_id)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference                text NOT NULL UNIQUE DEFAULT ('PO-' || nextval('po_ref_seq')),
  buyer_organization_id    uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  supplier_organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  request_id               uuid REFERENCES purchase_requests(id) ON DELETE SET NULL,
  quotation_id             uuid UNIQUE REFERENCES quotations(id) ON DELETE SET NULL,
  created_by               uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_by              uuid REFERENCES users(id) ON DELETE SET NULL,
  status                   text NOT NULL DEFAULT 'pending_approval'
                           CHECK (status IN ('pending_approval', 'approved', 'dispatched', 'received', 'completed', 'cancelled')),
  order_date               date NOT NULL DEFAULT current_date,
  expected_delivery_date   date,
  approved_at              timestamptz,
  dispatched_at            timestamptz,
  received_date            date,
  total_amount             numeric(14,2) NOT NULL DEFAULT 0,
  price_score              numeric(5,2),
  notes                    text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS purchase_orders_buyer_idx ON purchase_orders (buyer_organization_id);
CREATE INDEX IF NOT EXISTS purchase_orders_supplier_idx ON purchase_orders (supplier_organization_id);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  request_item_id     uuid REFERENCES purchase_request_items(id) ON DELETE SET NULL,
  product_description text NOT NULL,
  quantity            numeric(12,2) NOT NULL CHECK (quantity > 0),
  unit                text NOT NULL DEFAULT 'pcs',
  unit_price          numeric(14,2) NOT NULL CHECK (unit_price >= 0),
  received_quantity   numeric(12,2)
);

CREATE TABLE IF NOT EXISTS supplier_evaluations (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_organization_id    uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  supplier_organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  order_id                 uuid UNIQUE REFERENCES purchase_orders(id) ON DELETE SET NULL,
  evaluated_by             uuid REFERENCES users(id) ON DELETE SET NULL,
  price_score              numeric(5,2) NOT NULL CHECK (price_score BETWEEN 0 AND 100),
  quality_score            numeric(5,2) NOT NULL CHECK (quality_score BETWEEN 0 AND 100),
  delivery_score           numeric(5,2) NOT NULL CHECK (delivery_score BETWEEN 0 AND 100),
  total_score              numeric(5,2) NOT NULL CHECK (total_score BETWEEN 0 AND 100),
  comments                 text,
  created_at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_evaluations_supplier_idx ON supplier_evaluations (supplier_organization_id);

CREATE TABLE IF NOT EXISTS notifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id   uuid REFERENCES organizations(id) ON DELETE CASCADE,
  notification_type text NOT NULL,
  title             text NOT NULL,
  message           text NOT NULL,
  link              text,
  is_read           boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, is_read);

CREATE TABLE IF NOT EXISTS audit_logs (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         uuid REFERENCES users(id) ON DELETE SET NULL,
  action          text NOT NULL,
  record_type     text,
  record_id       text,
  details         jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_org_idx ON audit_logs (organization_id, created_at DESC);
