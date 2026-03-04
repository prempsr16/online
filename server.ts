import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import cors from "cors";

interface Student {
  id: string;
  name: string;
  score: number;
  correctCount: number;
  completed: boolean;
  joinedAt: number;
}

interface AppState {
  roomCode: string;
  students: Student[];
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  const PORT = 3000;

  // In-memory state
  let state: AppState = {
    roomCode: "",
    students: []
  };

  app.use(cors());
  app.use(express.json());

  // API Routes
  app.get("/api/state", (req, res) => {
    res.json(state);
  });

  app.post("/api/admin/verify", (req, res) => {
    const { password } = req.body;
    const adminPass = process.env.ADMIN_PASSWORD || "admin123";
    if (password === adminPass) {
      res.json({ success: true });
    } else {
      res.status(401).json({ success: false });
    }
  });

  // Socket.io Logic
  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);
    
    // Send initial state
    socket.emit("state_update", state);

    socket.on("create_room", () => {
      const code = Math.random().toString(36).substring(2, 8).toUpperCase();
      state = { roomCode: code, students: [] };
      io.emit("state_update", state);
    });

    socket.on("reset_system", () => {
      state = { roomCode: "", students: [] };
      io.emit("state_update", state);
    });

    socket.on("join_room", (data: { name: string; code: string }) => {
      if (data.code !== state.roomCode) {
        socket.emit("error", "Invalid Room Code");
        return;
      }
      const newStudent: Student = {
        id: Math.random().toString(36).substring(2, 9),
        name: data.name,
        score: 0,
        correctCount: 0,
        completed: false,
        joinedAt: Date.now()
      };
      state.students.push(newStudent);
      io.emit("state_update", state);
      socket.emit("join_success", newStudent);
    });

    socket.on("submit_quiz", (data: { studentId: string; score: number; correctCount: number }) => {
      state.students = state.students.map(s => 
        s.id === data.studentId 
          ? { ...s, score: data.score, correctCount: data.correctCount, completed: true } 
          : s
      );
      io.emit("state_update", state);
    });

    socket.on("disconnect", () => {
      console.log("Client disconnected:", socket.id);
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
