import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import dotenv from "dotenv";
import { setupSocket } from "./socket";
import { matchRouter } from "./routes/match";
import { healthRouter } from "./routes/health";
import { walletRouter } from "./routes/wallet";
import { adminRouter } from "./routes/admin";

dotenv.config();

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || "*",
    methods: ["GET", "POST"],
  },
});

app.use(cors({ origin: process.env.FRONTEND_URL || "*" }));
app.use(express.json());

// Routes
app.use("/api/health", healthRouter);
app.use("/api/match", matchRouter);
app.use("/api/wallet", walletRouter);
app.use("/api/admin", adminRouter);

// Socket.IO
setupSocket(io);

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`🚀 Habesha Tender Backend running on port ${PORT}`);
  console.log(`Admin key: ${process.env.ADMIN_PASSWORD || "habesha2026"}`);
});
