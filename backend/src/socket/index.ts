import { Server, Socket } from "socket.io";

export function setupSocket(io: Server) {
  io.on("connection", (socket: Socket) => {
    console.log(`User connected: ${socket.id}`);

    // Join a match room
    socket.on("match:join", (data: { matchId: string; userId: string }) => {
      const { matchId, userId } = data;
      socket.join(`match:${matchId}`);
      socket.data.userId = userId;
      socket.data.matchId = matchId;

      console.log(`User ${userId} joined match ${matchId}`);

      // Notify others
      socket.to(`match:${matchId}`).emit("match:joined", {
        userId,
        matchId,
      });
    });

    // Place a bid
    socket.on("bid:place", async (data: { amount: number }) => {
      const matchId = socket.data.matchId;
      const userId = socket.data.userId;

      if (!matchId || !userId) {
        socket.emit("error", { code: "NOT_IN_MATCH", message: "Not in a match" });
        return;
      }

      // TODO: Call Lua script / Redis atomic bid logic here
      console.log(`Bid from ${userId}: ${data.amount}`);

      // Broadcast to room
      io.to(`match:${matchId}`).emit("bid:updated", {
        amount: data.amount,
        bidderId: userId,
        timerEndsAt: Date.now() + 15000,
      });
    });

    // Agree to current bid
    socket.on("bid:agree", () => {
      const matchId = socket.data.matchId;
      const userId = socket.data.userId;

      if (!matchId || !userId) return;

      // TODO: Implement sellPlayer logic
      io.to(`match:${matchId}`).emit("player:sold", {
        message: "Player sold (implement logic)",
      });
    });

    socket.on("disconnect", () => {
      console.log(`User disconnected: ${socket.id}`);
      // TODO: Handle disconnect grace period
    });
  });
}
