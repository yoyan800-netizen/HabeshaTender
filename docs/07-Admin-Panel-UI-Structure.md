# Habesha Tender — Phase 7: Admin Panel UI Wireframes & Component Structure

**Version:** 1.1  
**Style Recommendation:** Clean, dense, professional (Ant Design / Shadcn UI + Tailwind)  
**Layout:** Collapsible Left Sidebar + Top Header + Main Content Area

---

## 1. Overall Layout Structure

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  [Logo] Habesha Tender Admin          [Search]     [Notifications] [Admin ▾] │  ← Top Header
├──────────────┬──────────────────────────────────────────────────────────────┤
│              │                                                              │
│  Dashboard   │                                                              │
│  Rooms       │                     MAIN CONTENT AREA                        │
│  Matches     │                                                              │
│  Players     │                                                              │
│  Users       │                                                              │
│  Economy     │                                                              │
│  Fraud       │                                                              │
│  Kill Switch │                                                              │
│  Audit Logs  │                                                              │
│  Settings    │                                                              │
│              │                                                              │
│  ──────────  │                                                              │
│  Logout      │                                                              │
└──────────────┴──────────────────────────────────────────────────────────────┘
     ↑
  Sidebar
  (collapsible)
```

**Responsive Behavior:**
- Desktop (≥1280px): Sidebar always visible
- Tablet: Sidebar collapsible
- Mobile: Sidebar becomes drawer

---

## 2. Page-by-Page Wireframes

### 2.1 Dashboard (Home)

```
┌─ Dashboard ──────────────────────────────────────────────────────────────┐
│  Live Overview                                            [Last 24h ▾]   │
│                                                                          │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐            │
│  │ Active     │ │ Matches    │ │ Online     │ │ Revenue    │            │
│  │ Matches    │ │ Today      │ │ Players    │ │ Today      │            │
│  │    14      │ │    186     │ │    312     │ │  4,820 ★   │            │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘            │
│                                                                          │
│  ┌─ Live Matches ─────────────────────────────┐  ┌─ Alerts ───────────┐ │
│  │ Match #A12  Basic   3-2-1   08:21 left     │  │ 🔴 2 Fraud flags   │ │
│  │ Match #B07  Pro     4-3-3   Bidding...     │  │ 🟡 5 Withdrawals   │ │
│  │ Match #C03  VIP     3-2-1   Final Scoring  │  │ 🟠 High wait time  │ │
│  └────────────────────────────────────────────┘  └────────────────────┘ │
│                                                                          │
│  ┌─ Recent Activity ──────────────────────────────────────────────────┐ │
│  │ 14:32  User @abebe banned by admin_sarah                           │ │
│  │ 14:28  Room "Night VIP" fee changed 10% → 8%                       │ │
│  │ 14:15  Kill Switch: PAUSE_NEW_MATCHES activated                    │ │
│  └────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────┘
```

---

### 2.2 Rooms Manager

```
┌─ Rooms ──────────────────────────────────────────────────────────────────┐
│  Room Templates                    [+ Create New Room]  [Filters ▾]     │
│                                                                          │
│  ┌─ Card: Basic ─────────────────────┐ ┌─ Card: Pro ──────────────────┐ │
│  │ Status: ● Active                  │ │ Status: ● Active             │ │
│  │ Formation: 3-2-1 (6 players)      │ │ Formation: 4-3-3 (10)        │ │
│  │ Budget: 15   Timer: 15s           │ │ Budget: 50   Timer: 20s      │ │
│  │ Entry: 10★   Fee: 10%             │ │ Entry: 50★   Fee: 8%         │ │
│  │ [Edit]  [Duplicate]  [Disable]    │ │ [Edit]  [Duplicate] [Disable]│ │
│  └───────────────────────────────────┘ └──────────────────────────────┘ │
│                                                                          │
│  ┌─ Card: VIP Night ─────────────────┐                                  │
│  │ Status: ○ Disabled                │                                  │
│  │ ...                               │                                  │
│  └───────────────────────────────────┘                                  │
└──────────────────────────────────────────────────────────────────────────┘
```

**Create / Edit Room Modal (Full Screen or Large Drawer):**

```
┌─ Edit Room: Pro ─────────────────────────────────────────────────────────┐
│  Basic Info          Formation          Auction Rules       Scoring      │
│  ──────────          ─────────          ─────────────       ───────      │
│                                                                          │
│  Name: [Pro_____________]                                                │
│  Active: [✓]                                                             │
│                                                                          │
│  ── Formation ──                                                         │
│  GK: [0]   DEF: [4]   MID: [3]   FWD: [3]     Total: 10                 │
│                                                                          │
│  Position Multipliers:                                                   │
│  DEF [1.0x]  MID [1.0x]  FWD [1.1x]                                      │
│                                                                          │
│  ── Auction ──                                                           │
│  Starting Budget: [50]                                                   │
│  Min Opening Bid: [1]                                                    │
│  Increment: (•) Fixed +1   ( ) Any amount                                │
│  Min Reserve Lock: [✓ ON]                                                │
│                                                                          │
│  Timer: [20] seconds                                                     │
│  Anti-Sniping: [✓]  Window: [5]s   Reset to: [8]s                        │
│  Timeout: (•) Award to highest   ( ) Skip / Unsold                       │
│                                                                          │
│  ── Win Rules ──                                                         │
│  Scoring: (•) Total Sum  ( ) Weighted  ( ) Average                       │
│  Bankruptcy Loss: [✓ ON]                                                 │
│                                                                          │
│  Tie-Breaker Order (drag to reorder):                                    │
│  1. Remaining Budget                                                     │
│  2. Highest Single Player                                                │
│  3. Most Bids Won                                                        │
│  4. Split / Refund                                                       │
│                                                                          │
│                              [Cancel]  [Save Changes]                    │
└──────────────────────────────────────────────────────────────────────────┘
```

---

### 2.3 Live Matches

```
┌─ Matches ────────────────────────────────────────────────────────────────┐
│  [Live] [Finished] [Disputed]          Search: [Match ID / User]         │
│                                                                          │
│  ID      Room    Status          Players          Duration    Actions    │
│  ──────  ──────  ──────────────  ───────────────  ──────────  ─────────  │
│  #A129   Basic   AUCTION_ACTIVE  @user1 vs @u2    04:12       [View]     │
│  #B088   Pro     FINAL_SCORING   @x vs @y         11:45       [View]     │
│  #C031   VIP     FINISHED        @a vs @b         09:02       [Override] │
│                                                                          │
│  Clicking [View] opens detailed match drawer with:                       │
│  - Full team compositions                                                │
│  - Bid history timeline                                                  │
│  - Current state + Force actions (Refund / Finish / Pause)               │
└──────────────────────────────────────────────────────────────────────────┘
```

---

### 2.4 Players Pool Manager

```
┌─ Players ────────────────────────────────────────────────────────────────┐
│  [+ Add Player]  [Bulk Import]  [Bulk Rating Update]  [Export CSV]       │
│                                                                          │
│  Filters: Position [All ▾]  Rating [60-100]  Status [Active ▾]  Club []  │
│                                                                          │
│  ☐  Name              Pos   Rating   Club          Status    Actions     │
│  ──────────────────────────────────────────────────────────────────────  │
│  ☐  Virgil van Dijk   DEF    89      Liverpool     Active    [Edit] [⋮]  │
│  ☐  Mohamed Salah     FWD    91      Liverpool     Active    [Edit] [⋮]  │
│  ☐  ...                                                                  │
│                                                                          │
│  Selected: 3 items   [Exclude from Pool]  [Deactivate]  [Update Rating]  │
└──────────────────────────────────────────────────────────────────────────┘
```

---

### 2.5 Users & Wallet

```
┌─ Users ──────────────────────────────────────────────────────────────────┐
│  Search: [Telegram ID / Username]                                        │
│                                                                          │
│  User          Balance    Wins   Status      Last Active    Actions      │
│  ──────────────────────────────────────────────────────────────────────  │
│  @abebe_12     1,240 ★    28     Active      2 min ago      [View] [⋮]   │
│  @sara_t       0 ★        5      Suspended   1 day ago      [View] [⋮]   │
│                                                                          │
│  User Detail Drawer:                                                     │
│  - Profile + Stats                                                       │
│  - Wallet transactions table                                             │
│  - Match history                                                         │
│  - Manual Credit / Debit form (reason required)                          │
│  - Freeze Wallet / Suspend / Ban buttons                                 │
└──────────────────────────────────────────────────────────────────────────┘
```

---

### 2.6 Economy Settings

```
┌─ Economy ────────────────────────────────────────────────────────────────┐
│  Global Limits                                                           │
│  Min Deposit: [10]     Max Deposit: [5000]                               │
│  Min Withdraw: [50]    Max Withdraw: [2000]                              │
│  Daily Cap Amount: [5000]     Daily Cap Count: [5]                       │
│                                                                          │
│  Auto Approval Threshold: [300] ★                                        │
│  (Above this → Manual Review queue)                                      │
│                                                                          │
│  Platform Fee Default: [10] %                                            │
│                                                                          │
│  Pending Withdrawals (Manual Review)                                     │
│  ID      User       Amount    Requested     [Approve] [Reject]           │
│  #W102   @abebe     850 ★     12 min ago    [✓]       [✗]                │
└──────────────────────────────────────────────────────────────────────────┘
```

---

### 2.7 Fraud & Alerts

```
┌─ Fraud & Risk ───────────────────────────────────────────────────────────┐
│  Open Flags: 7                                                           │
│                                                                          │
│  Type              Users / Match      Severity   Detected     Actions    │
│  ──────────────────────────────────────────────────────────────────────  │
│  Collusion         @a + @b (12x)      High       1h ago       [Review]   │
│  Duplicate Txn     Ref #TX9981        Medium     25m ago      [Review]   │
│  Rate Limit        @spammer           Low        10m ago      [Review]   │
│                                                                          │
│  Review Drawer → Mark Safe / Ban Users / Refund Match / Add Note         │
└──────────────────────────────────────────────────────────────────────────┘
```

---

### 2.8 Kill Switches (Critical Page)

```
┌─ Emergency Controls ─────────────────────────────────────────────────────┐
│                                                                          │
│  ⚠️  These actions are immediate and logged.                             │
│                                                                          │
│  ┌─ Global Switches ──────────────────────────────────────────────────┐  │
│  │  Pause New Matches          [  OFF  ●──── ]     Currently: Running │  │
│  │  Pause Deposits             [  OFF  ●──── ]                        │  │
│  │  Pause Withdrawals          [  OFF  ●──── ]                        │  │
│  │  Full Maintenance Mode      [  OFF  ●──── ]     Big red when ON    │  │
│  └────────────────────────────────────────────────────────────────────┘  │
│                                                                          │
│  Reason (required when turning ON): [________________________]           │
│                                                                          │
│  Recent Kill Switch History                                              │
│  14:15  PAUSE_NEW_MATCHES  activated by @admin_sarah  "High load"        │
│  13:02  FULL_MAINTENANCE   deactivated by @admin_john                    │
└──────────────────────────────────────────────────────────────────────────┘
```

---

### 2.9 Audit Logs

```
┌─ Audit Logs ─────────────────────────────────────────────────────────────┐
│  Filters: Admin [All]  Action [All]  Date Range [Last 7 days]            │
│                                                                          │
│  Time       Admin          Action                  Target        Reason  │
│  ──────────────────────────────────────────────────────────────────────  │
│  14:32      sarah          BAN_USER                @abebe_12     Abuse   │
│  14:28      john           UPDATE_ROOM             Pro           Fee ↓   │
│  14:15      sarah          KILL_SWITCH_ON          NEW_MATCHES   Load    │
│                                                                          │
│  Click row → full JSON diff (oldValue / newValue)                        │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Recommended React Component Structure

```
src/admin/
├── layout/
│   ├── AdminLayout.tsx              // Sidebar + Header + Outlet
│   ├── Sidebar.tsx
│   ├── Header.tsx
│   └── Breadcrumbs.tsx
│
├── pages/
│   ├── DashboardPage.tsx
│   ├── rooms/
│   │   ├── RoomsListPage.tsx
│   │   ├── RoomFormPage.tsx         // Create + Edit
│   │   └── components/
│   │       ├── RoomCard.tsx
│   │       ├── FormationBuilder.tsx
│   │       ├── AuctionRulesForm.tsx
│   │       └── TieBreakerSorter.tsx
│   ├── matches/
│   │   ├── MatchesListPage.tsx
│   │   └── MatchDetailDrawer.tsx
│   ├── players/
│   │   ├── PlayersListPage.tsx
│   │   ├── PlayerFormModal.tsx
│   │   ├── BulkImportModal.tsx
│   │   └── BulkRatingModal.tsx
│   ├── users/
│   │   ├── UsersListPage.tsx
│   │   └── UserDetailDrawer.tsx
│   ├── economy/
│   │   └── EconomySettingsPage.tsx
│   ├── fraud/
│   │   └── FraudFlagsPage.tsx
│   ├── killswitch/
│   │   └── KillSwitchPage.tsx
│   └── audit/
│       └── AuditLogsPage.tsx
│
├── components/                      // Shared
│   ├── StatCard.tsx
│   ├── StatusBadge.tsx
│   ├── ConfirmModal.tsx
│   ├── ReasonInputModal.tsx         // For ban, kill switch, balance adjust
│   ├── DataTable.tsx
│   └── JsonDiffViewer.tsx
│
├── hooks/
│   ├── useRooms.ts
│   ├── useMatches.ts
│   ├── useKillSwitches.ts
│   └── useAuditLogs.ts
│
└── stores/
    └── adminStore.ts                // Zustand
```

---

## 4. Key Reusable Components

| Component              | Purpose                                      |
|------------------------|----------------------------------------------|
| `FormationBuilder`     | Visual + numeric position quota editor       |
| `TieBreakerSorter`     | Drag-and-drop priority list                  |
| `StatCard`             | Dashboard metric cards                       |
| `StatusBadge`          | Active / Disabled / Live / Finished colors   |
| `ReasonInputModal`     | Mandatory reason before destructive actions  |
| `MatchDetailDrawer`    | Full match inspection + force actions        |
| `BulkImportModal`      | CSV/JSON upload with preview + validation    |
| `JsonDiffViewer`       | Show old vs new values in audit logs         |

---

## 5. Design Tokens (Suggested)

- Primary: Deep green / Habesha-inspired (`#0F766E` or similar)
- Danger (Kill switches, Ban): Strong red
- Warning: Amber
- Success: Emerald
- Sidebar width: 260px (collapsed 72px)
- Density: Compact tables (admin needs information density)

---

## 6. Priority Implementation Order (UI)

1. AdminLayout + Sidebar + Auth
2. Kill Switch page (operational safety)
3. Rooms List + Room Form (FormationBuilder)
4. Dashboard
5. Matches List + Detail Drawer
6. Players + Bulk tools
7. Users + Wallet actions
8. Economy + Fraud + Audit

---

ይህ Admin Panel structure ከ Phase 6 (Admin Control System) ጋር ሙሉ በሙሉ የተጣጣመ ነው።  
ቀጥሎ የተወሰኑ components (ለምሳሌ FormationBuilder ወይም KillSwitchPage) በ React ኮድ እንድጽፍልህ ትፈልጋለህ?
