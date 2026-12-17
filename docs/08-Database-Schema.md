# Habesha Tender — Phase 8: PostgreSQL Database Schema

**Version:** 1.2  
**Focus:** Rooms, Matches, Players, Users, Economy, Audit, Kill Switches

---

## 1. Extensions & Enums

```sql
-- Useful extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE user_status AS ENUM ('active', 'suspended', 'banned');
CREATE TYPE match_status AS ENUM (
  'waiting_for_opponent',
  'auction_active',
  'player_sold',
  'bankruptcy_loss',
  'final_scoring',
  'finished',
  'cancelled',
  'voided'
);
CREATE TYPE position_type AS ENUM ('GK', 'DEF', 'MID', 'FWD');
CREATE TYPE scoring_method AS ENUM ('total_sum', 'weighted_sum', 'average');
CREATE TYPE timeout_behavior AS ENUM ('award_to_highest', 'unsold_skip');
CREATE TYPE bid_increment_type AS ENUM ('fixed', 'percentage', 'any');
CREATE TYPE fee_type AS ENUM ('percentage', 'flat');
CREATE TYPE draw_order_type AS ENUM ('random', 'position_block', 'alternating');
CREATE TYPE transaction_type AS ENUM (
  'deposit', 'withdrawal', 'entry_fee', 'prize', 
  'refund', 'manual_credit', 'manual_debit', 'platform_fee'
);
CREATE TYPE transaction_status AS ENUM ('pending', 'completed', 'failed', 'cancelled', 'manual_review');
CREATE TYPE kill_switch_type AS ENUM (
  'pause_new_matches',
  'pause_deposits',
  'pause_withdrawals',
  'full_maintenance'
);
CREATE TYPE fraud_flag_type AS ENUM (
  'collusion',
  'duplicate_txn',
  'rate_limit',
  'abnormal_bidding',
  'multi_account'
);
CREATE TYPE fraud_severity AS ENUM ('low', 'medium', 'high');
CREATE TYPE fraud_status AS ENUM ('open', 'reviewed_safe', 'action_taken');
```

---

## 2. Core Tables

### 2.1 Users & Wallet

```sql
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  telegram_id     BIGINT UNIQUE NOT NULL,
  username        TEXT,
  first_name      TEXT,
  last_name       TEXT,
  photo_url       TEXT,
  language_code   TEXT DEFAULT 'en',
  
  status          user_status NOT NULL DEFAULT 'active',
  is_wallet_frozen BOOLEAN NOT NULL DEFAULT false,
  
  -- Stats (denormalized for speed)
  total_matches   INT NOT NULL DEFAULT 0,
  wins            INT NOT NULL DEFAULT 0,
  losses          INT NOT NULL DEFAULT 0,
  
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at  TIMESTAMPTZ
);

CREATE TABLE wallets (
  user_id         UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance         NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  locked_balance  NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (locked_balance >= 0), -- for active matches
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wallet_transactions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id),
  type            transaction_type NOT NULL,
  amount          NUMERIC(18, 2) NOT NULL,
  balance_before  NUMERIC(18, 2) NOT NULL,
  balance_after   NUMERIC(18, 2) NOT NULL,
  status          transaction_status NOT NULL DEFAULT 'pending',
  
  reference_id    TEXT,                     -- Telegram payment charge_id etc.
  match_id        UUID,                     -- if related to a match
  admin_id        UUID,                     -- if manual adjustment
  reason          TEXT,
  metadata        JSONB DEFAULT '{}',
  
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at    TIMESTAMPTZ
);

CREATE INDEX idx_wallet_tx_user ON wallet_transactions(user_id);
CREATE INDEX idx_wallet_tx_status ON wallet_transactions(status);
CREATE INDEX idx_wallet_tx_reference ON wallet_transactions(reference_id);
```

---

### 2.2 Room Templates (Admin Configurable)

```sql
CREATE TABLE room_templates (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                  TEXT NOT NULL,
  slug                  TEXT UNIQUE NOT NULL,          -- "basic", "pro", "vip"
  description           TEXT,
  is_active             BOOLEAN NOT NULL DEFAULT true,
  sort_order            INT NOT NULL DEFAULT 0,
  
  -- Formation
  formation             JSONB NOT NULL,
  -- Example: {"GK": 0, "DEF": 3, "MID": 2, "FWD": 1}
  
  position_multipliers  JSONB NOT NULL DEFAULT '{"GK":1,"DEF":1,"MID":1,"FWD":1}',
  
  total_players         INT NOT NULL,                  -- computed / validated
  
  -- Auction Rules
  starting_budget       NUMERIC(12, 2) NOT NULL,
  min_opening_bid       NUMERIC(12, 2) NOT NULL DEFAULT 1,
  bid_increment_type    bid_increment_type NOT NULL DEFAULT 'fixed',
  fixed_increment       NUMERIC(12, 2) DEFAULT 1,
  min_reserve_enabled   BOOLEAN NOT NULL DEFAULT true,
  
  -- Timer
  bid_timer_seconds     INT NOT NULL DEFAULT 15,
  anti_sniping_enabled  BOOLEAN NOT NULL DEFAULT true,
  anti_sniping_threshold_seconds INT NOT NULL DEFAULT 5,
  anti_sniping_reset_to_seconds  INT NOT NULL DEFAULT 8,
  timeout_behavior      timeout_behavior NOT NULL DEFAULT 'award_to_highest',
  
  -- Scoring & Win
  scoring_method        scoring_method NOT NULL DEFAULT 'total_sum',
  bankruptcy_loss_enabled BOOLEAN NOT NULL DEFAULT true,
  tie_breaker_order     JSONB NOT NULL,
  -- Example: ["remaining_budget", "highest_single_player", "most_bids_won"]
  
  -- Economy
  entry_fee             NUMERIC(12, 2) NOT NULL,
  fee_type              fee_type NOT NULL DEFAULT 'percentage',
  fee_value             NUMERIC(8, 2) NOT NULL,         -- 10 or flat amount
  platform_share_percent NUMERIC(5, 2) NOT NULL DEFAULT 100,
  
  -- Pool
  draw_pool_size        INT NOT NULL DEFAULT 12,
  draw_order            draw_order_type NOT NULL DEFAULT 'random',
  
  -- Meta
  created_by            UUID REFERENCES users(id),
  updated_by            UUID REFERENCES users(id),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_room_templates_active ON room_templates(is_active);
```

---

### 2.3 Players Pool

```sql
CREATE TABLE players (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name            TEXT NOT NULL,
  position        position_type NOT NULL,
  rating          NUMERIC(5, 2) NOT NULL CHECK (rating >= 0 AND rating <= 100),
  image_url       TEXT,
  club            TEXT,
  league          TEXT,
  nationality     TEXT,
  
  is_active       BOOLEAN NOT NULL DEFAULT true,
  excluded_until  TIMESTAMPTZ,               -- temporary pool exclusion
  
  metadata        JSONB DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_players_position ON players(position);
CREATE INDEX idx_players_active ON players(is_active);
CREATE INDEX idx_players_rating ON players(rating);
```

---

### 2.4 Matches

```sql
CREATE TABLE matches (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_template_id    UUID REFERENCES room_templates(id),
  
  -- Snapshot of rules at match creation (immutable)
  config_snapshot     JSONB NOT NULL,
  
  status              match_status NOT NULL DEFAULT 'waiting_for_opponent',
  
  player1_id          UUID NOT NULL REFERENCES users(id),
  player2_id          UUID REFERENCES users(id),
  
  winner_id           UUID REFERENCES users(id),
  finished_reason     TEXT,                  -- bankruptcy, higher_rating, etc.
  
  entry_fee           NUMERIC(12, 2) NOT NULL,
  prize_pool          NUMERIC(12, 2) NOT NULL,
  platform_fee        NUMERIC(12, 2) NOT NULL DEFAULT 0,
  
  -- Live state (also kept in Redis for speed)
  current_player_id   UUID REFERENCES players(id),
  current_bid         NUMERIC(12, 2) DEFAULT 0,
  highest_bidder_id   UUID REFERENCES users(id),
  bid_timer_ends_at   TIMESTAMPTZ,
  
  started_at          TIMESTAMPTZ,
  finished_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_matches_status ON matches(status);
CREATE INDEX idx_matches_player1 ON matches(player1_id);
CREATE INDEX idx_matches_player2 ON matches(player2_id);
CREATE INDEX idx_matches_created ON matches(created_at DESC);
```

### Match Players (Team composition + budget)

```sql
CREATE TABLE match_players (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id        UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id),
  
  starting_budget NUMERIC(12, 2) NOT NULL,
  current_budget  NUMERIC(12, 2) NOT NULL,
  
  -- Final calculated
  total_rating    NUMERIC(10, 2),
  
  is_ready        BOOLEAN NOT NULL DEFAULT false,
  disconnected_at TIMESTAMPTZ,
  
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(match_id, user_id)
);

CREATE TABLE match_team_players (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_player_id UUID NOT NULL REFERENCES match_players(id) ON DELETE CASCADE,
  player_id       UUID NOT NULL REFERENCES players(id),
  position        position_type NOT NULL,
  purchase_price  NUMERIC(12, 2) NOT NULL,
  purchased_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(match_player_id, player_id)
);
```

### Bid History (Audit trail of every bid)

```sql
CREATE TABLE match_bids (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id        UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id       UUID NOT NULL REFERENCES players(id),  -- the football player being auctioned
  bidder_id       UUID NOT NULL REFERENCES users(id),
  amount          NUMERIC(12, 2) NOT NULL,
  is_winning_bid  BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_match_bids_match ON match_bids(match_id);
```

---

## 3. Admin & Operations Tables

### 3.1 Kill Switches

```sql
CREATE TABLE kill_switches (
  type            kill_switch_type PRIMARY KEY,
  is_active       BOOLEAN NOT NULL DEFAULT false,
  reason          TEXT,
  activated_by    UUID REFERENCES users(id),
  activated_at    TIMESTAMPTZ,
  deactivated_by  UUID REFERENCES users(id),
  deactivated_at  TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed the four switches
INSERT INTO kill_switches (type) VALUES
  ('pause_new_matches'),
  ('pause_deposits'),
  ('pause_withdrawals'),
  ('full_maintenance');
```

### 3.2 Admin Audit Logs

```sql
CREATE TABLE admin_audit_logs (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  admin_id        UUID NOT NULL REFERENCES users(id),
  action          TEXT NOT NULL,                 -- "UPDATE_ROOM", "BAN_USER", "ACTIVATE_KILL_SWITCH"...
  target_type     TEXT NOT NULL,                 -- "room", "user", "match", "global", "player"
  target_id       TEXT,
  
  old_value       JSONB,
  new_value       JSONB,
  reason          TEXT,
  
  ip_address      INET,
  user_agent      TEXT,
  
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_admin ON admin_audit_logs(admin_id);
CREATE INDEX idx_audit_action ON admin_audit_logs(action);
CREATE INDEX idx_audit_created ON admin_audit_logs(created_at DESC);
CREATE INDEX idx_audit_target ON admin_audit_logs(target_type, target_id);
```

### 3.3 Fraud Flags

```sql
CREATE TABLE fraud_flags (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  type            fraud_flag_type NOT NULL,
  severity        fraud_severity NOT NULL DEFAULT 'medium',
  status          fraud_status NOT NULL DEFAULT 'open',
  
  user_ids        UUID[] NOT NULL,               -- involved users
  match_id        UUID REFERENCES matches(id),
  
  details         JSONB NOT NULL DEFAULT '{}',
  detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  reviewed_by     UUID REFERENCES users(id),
  reviewed_at     TIMESTAMPTZ,
  review_note     TEXT
);

CREATE INDEX idx_fraud_status ON fraud_flags(status);
CREATE INDEX idx_fraud_detected ON fraud_flags(detected_at DESC);
```

### 3.4 Global Economy Config (Key-Value or single row)

```sql
CREATE TABLE global_config (
  key             TEXT PRIMARY KEY,
  value           JSONB NOT NULL,
  updated_by      UUID REFERENCES users(id),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Example keys:
-- 'economy' → {"min_deposit":10, "max_deposit":5000, "min_withdrawal":50, ...}
-- 'matchmaking' → {"mode":"fifo", "max_wait_seconds":120, ...}
```

---

## 4. Recommended Indexes & Performance Notes

```sql
-- Additional useful indexes
CREATE INDEX idx_matches_live ON matches(status) WHERE status IN ('waiting_for_opponent', 'auction_active', 'player_sold');
CREATE INDEX idx_users_telegram ON users(telegram_id);
CREATE INDEX idx_players_pool ON players(position, is_active) WHERE is_active = true AND (excluded_until IS NULL OR excluded_until < NOW());
```

**Redis Usage (recommended alongside Postgres):**
- Live `AuctionState` for each active match
- Kill switch flags (instant read)
- Online presence / matchmaking queues
- Rate limiting counters

Postgres remains the **source of truth**. Redis is for speed + ephemeral state.

---

## 5. Example: Creating a Match (Snapshot Pattern)

```sql
-- When creating a match, copy the current room_template into config_snapshot
INSERT INTO matches (
  room_template_id,
  config_snapshot,
  player1_id,
  entry_fee,
  prize_pool,
  platform_fee,
  status
)
SELECT 
  rt.id,
  to_jsonb(rt),                          -- full snapshot
  $1,                                    -- player1
  rt.entry_fee,
  (rt.entry_fee * 2) * (1 - rt.fee_value/100),
  (rt.entry_fee * 2) * (rt.fee_value/100),
  'waiting_for_opponent'
FROM room_templates rt
WHERE rt.id = $2 AND rt.is_active = true;
```

This guarantees that even if an admin changes the room later, the running match keeps the original rules.

---

## 6. Migration Order Suggestion

1. users + wallets + wallet_transactions
2. room_templates
3. players
4. matches + match_players + match_team_players + match_bids
5. kill_switches (seed data)
6. admin_audit_logs
7. fraud_flags
8. global_config

---

ይህ schema ከ Phase 6 (Admin Controls) እና Phase 7 (UI) ጋር ሙሉ በሙሉ የተጣጣመ ነው።  
ቀጥሎ Prisma schema / TypeORM entities ወይም የተወሰኑ queries እንድጽፍልህ ትፈልጋለህ?
