# Habesha Tender — Telegram Mini App

1v1 Live Auction Football Team Building Game for Telegram.

## Project Structure

```
habesha-tender/
├── backend/          # Node.js + Express + Socket.IO + Prisma
├── frontend/         # React + Vite + Telegram WebApp
└── docs/             # Full Technical Design Documents
```

---

## Local Development

### Backend
```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your values
npm run dev
```

### Frontend
```bash
cd frontend
npm install
cp .env.example .env
# Set VITE_BACKEND_URL=http://localhost:3001
npm run dev
```

---

## Deploy on Render

### 1. Backend Service

1. Go to [Render Dashboard](https://dashboard.render.com)
2. **New → Web Service**
3. Connect your GitHub repo
4. Settings:
   - **Root Directory**: `backend`
   - **Runtime**: Node
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
5. Add Environment Variables:
   - `DATABASE_URL` → from Render PostgreSQL
   - `REDIS_URL` → from Render Redis / Upstash
   - `FRONTEND_URL` → your frontend URL
   - `TELEGRAM_BOT_TOKEN`
   - `NODE_ENV=production`

### 2. Frontend Static Site

1. **New → Static Site**
2. Settings:
   - **Root Directory**: `frontend`
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
3. Environment Variable:
   - `VITE_BACKEND_URL` = your backend Render URL

### 3. Database & Redis

- Create **PostgreSQL** on Render
- Create **Redis** on Render (or use Upstash free tier)

---

## Telegram Setup

1. Create bot with @BotFather
2. Set Mini App URL to your Frontend Render URL
3. Example: `https://habesha-tender-frontend.onrender.com`

---

## Next Steps

1. Add Prisma schema & migrate
2. Implement full auction logic (from docs)
3. Connect Telebirr / CBE payments
4. Build Admin Panel

See `/docs` folder for complete technical design.
