# Habesha Tender — Phase 11: Payment & Commission System (Telebirr + CBE)

**Version:** 1.5  
**Focus:** Ethiopian payment methods, Rake models, Deposit/Withdrawal, Accounting

---

## 1. Supported Payment Methods

| Method     | Best For                  | Speed     | Verification Style              | Notes |
|------------|---------------------------|-----------|----------------------------------|-------|
| **Telebirr** | Low & Mid tiers, fast deposits/withdrawals | Very Fast | Transaction ID / Reference + Amount | Mobile-first, high volume |
| **CBE**      | Mid & High/VIP tiers     | Medium    | FT Reference + Amount + Sender  | More formal, higher amounts |

**Admin Configurable:**
- Enable/Disable each method independently
- Set different min/max limits per method
- Set different auto-approval thresholds per method

---

## 2. Commission (Rake) Models

### 2.1 Core Concept

```
Total Pot     = EntryFee × 2
Platform Fee  = calculated according to room rules
Winner Payout = Total Pot − Platform Fee
```

### 2.2 Supported Models (per Room Template)

```typescript
type FeeModel = 
  | { type: "percentage"; value: number }           // e.g. 10%
  | { type: "flat"; value: number }                 // fixed amount
  | { type: "percentage_capped"; value: number; maxFee: number; minFee?: number };
```

**Recommended Defaults:**

| Tier          | Entry Fee Range | Recommended Fee     | Reason |
|---------------|-----------------|---------------------|--------|
| Starter       | 10 – 50         | 5% – 8%             | Attract new users |
| Standard      | 50 – 200        | 10%                 | Balanced |
| High / VIP    | 200+            | 10% – 12% + Cap     | Higher operational cost + risk |

**Example Calculation (10%):**
```
User A deposits 100
User B deposits 100
Total Pot      = 200
Platform Fee   = 20
Winner receives = 180
```

### 2.3 Important Rules

- Fee is calculated **at match creation** and stored in `config_snapshot` + `matches.platform_fee`
- Fee is only taken when the match reaches a **valid finished state**
- On **Void / Technical Cancel / Both disconnect** → full refund, **no fee** taken
- On **Bankruptcy / Normal win** → fee is taken

---

## 3. Deposit Flow (Telebirr & CBE)

### 3.1 High-level Flow

```
User chooses amount + method
        ↓
System generates unique Deposit Request (pending)
        ↓
User pays via Telebirr / CBE to platform account
        ↓
User submits Transaction Reference + Screenshot (optional)
        ↓
System / Admin verifies
        ↓
Wallet credited + Transaction marked completed
```

### 3.2 Data Model Addition

```prisma
model DepositRequest {
  id              String            @id @default(uuid())
  userId          String
  method          PaymentMethod     // telebirr | cbe
  amount          Decimal
  status          DepositStatus     // pending | approved | rejected | expired
  
  // User submitted
  referenceNumber String?           // Telebirr Txn ID or CBE FT...
  screenshotUrl   String?
  submittedAt     DateTime?
  
  // Verification
  verifiedBy      String?           // adminId or "system"
  verifiedAt      DateTime?
  rejectionReason String?
  
  // Accounting
  walletTxId      String?           // linked WalletTransaction
  
  expiresAt       DateTime          // e.g. 30–60 minutes
  createdAt       DateTime          @default(now())
  
  @@index([userId, status])
  @@index([referenceNumber])
  @@index([status, createdAt])
}

enum PaymentMethod {
  telebirr
  cbe
}

enum DepositStatus {
  pending
  approved
  rejected
  expired
}
```

### 3.3 Verification Rules (Critical for Fraud Prevention)

**Telebirr:**
- Reference Number must be unique (never used before)
- Amount must match exactly
- Preferably check against Telebirr merchant callback / statement if available
- Auto-approve if amount ≤ autoApprovalThreshold and reference format is valid

**CBE:**
- FT Reference must be unique
- Amount must match
- Sender account name / number can be optionally stored for audit
- Higher amounts → force Manual Review

**Duplicate Protection:**
```sql
-- referenceNumber must be unique across all approved deposits
CREATE UNIQUE INDEX idx_deposit_reference_unique 
ON deposit_requests (reference_number) 
WHERE status = 'approved' AND reference_number IS NOT NULL;
```

---

## 4. Withdrawal Flow

```
User requests withdrawal (amount + method + account details)
        ↓
System checks:
  - Balance sufficient
  - Daily limit not exceeded
  - Min/Max limits
  - Wallet not frozen
        ↓
If amount ≤ autoApprovalThreshold → Auto process
Else → Manual Review queue
        ↓
Admin / System sends money via Telebirr or CBE
        ↓
Admin marks as completed + enters outgoing reference
```

### 4.1 Withdrawal Request Model

```prisma
model WithdrawalRequest {
  id                String              @id @default(uuid())
  userId            String
  method            PaymentMethod
  amount            Decimal
  status            WithdrawalStatus    // pending | processing | completed | rejected | cancelled
  
  // Destination
  accountNumber     String              // Telebirr phone or CBE account
  accountName       String?
  
  // Processing
  processedBy       String?
  processedAt       DateTime?
  outgoingReference String?             // the reference we used when sending
  rejectionReason   String?
  
  walletTxId        String?
  
  createdAt         DateTime            @default(now())
  
  @@index([userId, status])
  @@index([status, createdAt])
}

enum WithdrawalStatus {
  pending
  processing
  completed
  rejected
  cancelled
}
```

### 4.2 Limits (Global Config)

```json
{
  "minWithdrawal": 50,
  "maxWithdrawal": 5000,
  "dailyWithdrawalAmountCap": 10000,
  "dailyWithdrawalCountCap": 5,
  "autoApprovalThreshold": {
    "telebirr": 300,
    "cbe": 500
  }
}
```

---

## 5. Match Accounting (Per Finished Match)

Every finished match must record:

```typescript
interface MatchFinancials {
  matchId: string;
  totalPot: number;
  platformFee: number;
  winnerPayout: number;
  winnerId: string;
  feeModel: string;               // "10%" or "flat 20"
  paymentMethodSummary: string;   // how the entry fees were paid (for audit)
}
```

**Stored in:**
- `matches.platform_fee`
- `matches.prize_pool`
- Linked `WalletTransaction` records (type = `prize` and `platform_fee`)

---

## 6. Void / Refund / Tie Rules

| Situation                        | Fee Taken? | Action                                      |
|----------------------------------|------------|---------------------------------------------|
| Technical Void / Server crash    | No         | Full refund to both players                 |
| Both players disconnect          | No         | Full refund                                 |
| One player disconnect (after grace) | Yes     | Opponent wins, fee taken, prize paid        |
| Normal win / Bankruptcy          | Yes        | Fee taken, winner paid                      |
| True Tie (after all tie-breakers)| Configurable | Usually Split pot (fee may still be taken) or full refund |

**Recommendation:** On true tie → `Split` (each gets back entry fee, platform still takes fee) or full refund. Make it configurable per room.

---

## 7. Admin Tools Required

From the Admin Panel (Phase 7) these pages become critical:

1. **Pending Deposits** — list + Approve / Reject with reason
2. **Pending Withdrawals** — list + Process / Reject
3. **Payment Method Settings** — enable/disable + limits
4. **Match Financial Report** — filter by date, room, fee collected
5. **Duplicate Reference Alerts** — fraud flag when same reference is submitted again

---

## 8. Security & Fraud Checklist

- [ ] Reference Number uniqueness (approved deposits)
- [ ] Amount exact match
- [ ] Rate limit on deposit/withdrawal requests
- [ ] Wallet freeze capability
- [ ] Daily withdrawal caps
- [ ] Manual review threshold
- [ ] Full audit trail (who approved what, when)
- [ ] Kill switches for deposits & withdrawals (already designed)
- [ ] Screenshot optional but recommended for high amounts

---

## 9. Recommended Implementation Order for Payments

1. Wallet + WalletTransaction tables (already in schema)
2. DepositRequest + WithdrawalRequest models
3. Admin Deposit / Withdrawal review pages
4. Telebirr / CBE reference validation logic
5. Auto-approval rules
6. Match financial finalization (prize + fee)
7. Reporting dashboard

---

## 10. Example Fee Configuration in RoomTemplate

```json
{
  "entryFee": 100,
  "feeType": "percentage",
  "feeValue": 10,
  "platformSharePercent": 100
}
```

Or with cap:

```json
{
  "entryFee": 500,
  "feeType": "percentage_capped",
  "feeValue": 12,
  "maxFee": 80,
  "minFee": 20
}
```

---

ይህ ሰነድ የኢትዮጵያ የክፍያ ዘዴዎችን (Telebirr + CBE) እና የኮሚሽን ሞዴሎችን በተግባራዊነት ያስቀምጣል።

ቀጥሎ የምትፈልገው ካለ (Deposit/Withdrawal service code, Admin payment pages, ወይም accounting queries) ንገረኝ።
