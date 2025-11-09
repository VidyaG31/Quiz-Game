const express = require("express");
const http = require("http");
const socketIo = require("socket.io");
const cors = require("cors");
const mysql = require("mysql2/promise");

const app = express();
const server = http.createServer(app);
app.use(cors());
app.use(express.json());

const io = socketIo(server, {
  cors: { origin: "http://localhost:5173", methods: ["GET", "POST"] },
});

const PORT = 5000;
const db = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "Vidya@2005",
  database: "quizclash",
});

const rooms = {};

io.on("connection", (socket) => {
  console.log("🟢 User connected:", socket.id);

  socket.on("joinRoom", async (room, name) => {
    if (!room || !name) return;

    socket.join(room);

    if (!rooms[room]) {
      rooms[room] = {
        players: [],
        questions: await getRandomQuestions(10),
        currentQuestionIndex: 0,
        correctAnswer: null,
        questionStartTime: null,
        questionTimeout: null,
        gameStarted: false,
      };
    }

    const game = rooms[room];
    if (!game.players.find(p => p.id === socket.id)) {
      game.players.push({ id: socket.id, name, score: 0, answered: false });
    }

    io.to(room).emit("message", `${name} joined`);

    // If the game already started, send current question with remaining time
    if (game.gameStarted && game.questionStartTime) {
      const current = game.questions[game.currentQuestionIndex];
      const elapsed = (Date.now() - game.questionStartTime) / 1000;
      const remaining = Math.max(0, 10 - elapsed);

      socket.emit("newQuestion", {
        question: current.question,
        answers: [current.option1, current.option2, current.option3, current.option4],
        timer: remaining,
      });
    } else if (!game.gameStarted) {
      game.gameStarted = true;
      setTimeout(() => askNewQuestion(room), 3000);
    }
  });

  socket.on("submitAnswer", (room, answerIndex) => {
  const game = rooms[room];
  if (!game) return;

  const player = game.players.find(p => p.id === socket.id);
  if (!player || player.answered) return;

  player.answered = true;

  const isCorrect = answerIndex === game.correctAnswer;
  const timeTaken = (Date.now() - game.questionStartTime) / 1000;
  const timeBonus = Math.max(0, 10 - timeTaken);

  // ✅ Update score only for this player
  if (isCorrect) {
    player.score += 10 + Math.floor(timeBonus);
  } else {
    player.score = Math.max(0, player.score - 5);
  }

  // ✅ Send result ONLY to the player who answered
  socket.emit("answerResult", {
    playerName: player.name,
    isCorrect,
    correctAnswer: game.correctAnswer,
    scores: game.players,
  });

  // ✅ (Optional) send score updates to all players without revealing answers
  io.to(room).emit("updateScores", game.players.map(p => ({
    name: p.name,
    score: p.score
  })));

  // ✅ Check if all players have answered
  const allAnswered = game.players.every(p => p.answered);

  if (allAnswered) {
    setTimeout(() => {
      game.currentQuestionIndex++;
      game.players.forEach(p => p.answered = false);

      if (game.currentQuestionIndex >= game.questions.length) {
        const winner = getWinner(game.players);
        io.to(room).emit("gameOver", {
          winner: winner.name,
          leaderboard: [...game.players].sort((a, b) => b.score - a.score),
        });
        delete rooms[room];
      } else {
        askNewQuestion(room);
      }
    }, 3000);
  }
});

  socket.on("disconnect", () => {
    console.log("🔴 User disconnected:", socket.id);
    for (const room in rooms) {
      const game = rooms[room];
      game.players = game.players.filter(p => p.id !== socket.id);
      if (game.players.length === 0) {
        clearTimeout(game.questionTimeout);
        delete rooms[room];
      }
    }
  });
});

async function getRandomQuestions(limit) {
  const [rows] = await db.query(`SELECT * FROM questions ORDER BY RAND() LIMIT ?`, [limit]);
  return rows;
}

function askNewQuestion(room) {
  const game = rooms[room];
  if (!game) return;

  const q = game.questions[game.currentQuestionIndex];
  if (!q) return;

  game.correctAnswer = q.correct_option - 1;
  game.questionStartTime = Date.now();

  io.to(room).emit("newQuestion", {
    question: q.question,
    answers: [q.option1, q.option2, q.option3, q.option4],
    timer: 10,
  });

  clearTimeout(game.questionTimeout);
  game.questionTimeout = setTimeout(() => {
    io.to(room).emit("answerResult", {
      playerName: "Time's up!",
      isCorrect: false,
      correctAnswer: game.correctAnswer,
      scores: game.players,
    });

    game.currentQuestionIndex++;
    game.players.forEach(p => p.answered = false);

    if (game.currentQuestionIndex >= game.questions.length) {
      const winner = [...game.players].sort((a, b) => b.score - a.score)[0];
      io.to(room).emit("gameOver", {
        winner: winner.name,
        leaderboard: game.players.sort((a, b) => b.score - a.score),
      });
      delete rooms[room];
    } else {
      setTimeout(() => askNewQuestion(room), 3000);
    }
  }, 10000);
}

// ✅ Utility: Find player with highest score
function getWinner(players) {
  if (!players || players.length === 0) return null;
  return players.reduce((max, player) =>
    player.score > max.score ? player : max
  );
}

server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
