const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config();
const express = require("express");
const Database = require("better-sqlite3");

const VALUES = [
  {
    id: "abhyasa",
    name: "Abhyāsa",
    subtitle: "Practice with purpose",
    description:
      "A contemporary practice loop: set one small goal, repeat deliberately, and reflect on what changed. This is an application inspired by the idea of sustained practice, not a claim about historical esports.",
    prompt: "Choose one skill and give it ten focused minutes.",
    icon: "01",
  },
  {
    id: "yukti",
    name: "Yukti",
    subtitle: "Reasoned strategy",
    description:
      "Make a plan from the information available, adapt when the situation changes, and explain why the next move makes sense.",
    prompt: "Review one decision and name the information you used.",
    icon: "02",
  },
  {
    id: "samatva",
    name: "Samatva",
    subtitle: "Composure under pressure",
    description:
      "Notice a strong reaction, pause, then return attention to the next useful action. Composure is a skill to practise, not a demand to suppress emotion.",
    prompt: "Take one deliberate breath before your next queue or review.",
    icon: "03",
  },
  {
    id: "dharma",
    name: "Dharma",
    subtitle: "Fair and responsible play",
    description:
      "Respect teammates and opponents, play fairly, protect wellbeing, and take responsibility for the effect your choices have on others.",
    prompt: "Name one way you can make a team space more respectful.",
    icon: "04",
  },
];

const QUESTIONS = [
  {
    prompt: "Your team loses the opening round. What is the most useful next step?",
    options: [
      "Repeat the same plan and hope the result changes",
      "Review what happened, then adapt one part of the plan",
      "Blame the newest teammate so everyone knows who made the mistake",
    ],
    answer: 1,
    insight: "Yukti means using reason and adapting to the situation; a focused review turns a setback into information.",
    value: "yukti",
  },
  {
    prompt: "A teammate is tilted after a close loss. How can the captain help?",
    options: [
      "Pause, listen, and agree on one calm next action",
      "Tell them to stop feeling anything",
      "Queue immediately before anyone can think",
    ],
    answer: 0,
    insight: "Samatva is a useful inspiration for steadiness: acknowledge the feeling, then choose a considered next step.",
    value: "samatva",
  },
  {
    prompt: "You want to improve a difficult skill. Which practice is most deliberate?",
    options: [
      "Play for hours without deciding what to work on",
      "Pick one goal, practise it, and reflect on the result",
      "Only practise after a win",
    ],
    answer: 1,
    insight: "Abhyāsa points toward sustained practice. A specific goal and reflection make repetition more meaningful.",
    value: "abhyasa",
  },
  {
    prompt: "An opponent makes a mistake that your team could exploit. What should you do?",
    options: [
      "Use the normal in-game opportunity without harassment or cheating",
      "Send them abusive messages to distract them",
      "Use an exploit that breaks the game's rules",
    ],
    answer: 0,
    insight: "Dharma here means fair, responsible conduct: compete seriously without harassment or rule-breaking.",
    value: "dharma",
  },
  {
    prompt: "Two strategies are available and the match clock is running. How do you choose?",
    options: [
      "Follow the loudest voice automatically",
      "Check the objective, resources, and team readiness, then communicate a clear call",
      "Change the plan repeatedly without telling anyone",
    ],
    answer: 1,
    insight: "Good Yukti combines situational awareness with a clear, coordinated decision.",
    value: "yukti",
  },
];

const ROSTER = [
  { id: "arya", name: "Arya", role: "IGL · Caller", style: "Reads the map, keeps plans clear", stats: { strategy: 96, communication: 94, composure: 78, adaptability: 86, fairPlay: 88 } },
  { id: "kabir", name: "Kabir", role: "Flex · Anchor", style: "Reliable rotations and steady support", stats: { strategy: 80, communication: 82, composure: 93, adaptability: 88, fairPlay: 91 } },
  { id: "meera", name: "Meera", role: "Scout · Entry", style: "Quick reads and confident openings", stats: { strategy: 86, communication: 83, composure: 79, adaptability: 96, fairPlay: 86 } },
  { id: "zoya", name: "Zoya", role: "Support · Utility", style: "Creates space and enables teammates", stats: { strategy: 84, communication: 95, composure: 91, adaptability: 83, fairPlay: 97 } },
  { id: "dev", name: "Dev", role: "Duelist · Closer", style: "High-impact plays and clutch focus", stats: { strategy: 88, communication: 78, composure: 89, adaptability: 90, fairPlay: 85 } },
  { id: "tara", name: "Tara", role: "Analyst · Flex", style: "Finds patterns and adjusts quickly", stats: { strategy: 93, communication: 87, composure: 86, adaptability: 92, fairPlay: 94 } },
];

const STAT_LABELS = {
  strategy: "Strategy",
  communication: "Communication",
  composure: "Composure",
  adaptability: "Adaptability",
  fairPlay: "Fair play",
};

function calculateSquad(selectedIds) {
  const players = selectedIds.map((id) => ROSTER.find((player) => player.id === id));
  const coverage = Object.fromEntries(
    Object.keys(STAT_LABELS).map((stat) => [
      stat,
      Math.max(...players.map((player) => player.stats[stat])),
    ]),
  );
  const score = Math.round(
    (Object.values(coverage).reduce((total, value) => total + value, 0) /
      Object.keys(STAT_LABELS).length) *
      5,
  );
  return {
    players: players.map(({ id, name, role }) => ({ id, name, role })),
    coverage,
    score,
    rating: score >= 460 ? "Balanced contenders" : score >= 430 ? "Strong foundations" : "Room to refine",
  };
}

function createDatabase(databasePath) {
  if (databasePath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
  }
  const db = new Database(databasePath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id TEXT NOT NULL REFERENCES players(id),
      score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 500),
      answers_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE INDEX IF NOT EXISTS matches_player_created ON matches(player_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS squads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id TEXT NOT NULL REFERENCES players(id),
      players_json TEXT NOT NULL,
      score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 500),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE INDEX IF NOT EXISTS squads_player_created ON squads(player_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id TEXT NOT NULL REFERENCES players(id),
      practice_date TEXT NOT NULL,
      value TEXT NOT NULL CHECK (value IN ('abhyasa', 'yukti', 'samatva', 'dharma')),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE(player_id, practice_date, value)
    );
  `);
  return db;
}

function validDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) &&
    new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}

function createApp(options = {}) {
  const databasePath = options.databasePath || process.env.DATABASE_PATH || path.join(__dirname, "data", "ranniti.sqlite");
  const db = createDatabase(databasePath);
  const app = express();
  app.disable("x-powered-by");
  app.locals.db = db;

  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'",
    });
    next();
  });
  app.use(express.json({ limit: "16kb", strict: true }));

  const insertPlayer = db.prepare("INSERT OR IGNORE INTO players (id) VALUES (?)");
  app.use("/api", (req, res, next) => {
    if (req.path === "/health") return next();
    const playerId = req.get("x-player-id");
    if (typeof playerId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(playerId)) {
      return res.status(400).json({ error: "A valid anonymous player ID is required." });
    }
    insertPlayer.run(playerId);
    req.playerId = playerId;
    next();
  });

  app.get("/api/health", (_req, res) => {
    try {
      db.prepare("SELECT 1").get();
      res.json({ status: "ok", database: "connected" });
    } catch {
      res.status(503).json({ status: "error", database: "unavailable" });
    }
  });

  app.get("/api/game", (_req, res) => {
    res.json({
      questions: QUESTIONS.map(({ prompt, options, value }, index) => ({
        id: index + 1,
        prompt,
        options,
        value,
      })),
    });
  });

  app.get("/api/state", (req, res) => {
    if (typeof req.query.date !== "string" || !validDate(req.query.date)) {
      return res.status(400).json({ error: "Provide a state date in YYYY-MM-DD format." });
    }
    const matchStats = db.prepare(
      "SELECT COUNT(*) AS matches, COALESCE(MAX(score), 0) AS bestScore FROM matches WHERE player_id = ?",
    ).get(req.playerId);
    const latestSquad = db.prepare(
      "SELECT id, players_json AS playersJson, score, created_at AS createdAt FROM squads WHERE player_id = ? ORDER BY id DESC LIMIT 1",
    ).get(req.playerId);
    const todayCheckins = db.prepare(
      "SELECT value FROM checkins WHERE player_id = ? AND practice_date = ? ORDER BY value",
    ).all(req.playerId, req.query.date);
    res.json({
      matches: matchStats.matches,
      bestScore: matchStats.bestScore,
      latestSquad: latestSquad ? {
        id: latestSquad.id,
        players: JSON.parse(latestSquad.playersJson),
        score: latestSquad.score,
        createdAt: latestSquad.createdAt,
      } : null,
      todayCheckins: todayCheckins.map((row) => row.value),
    });
  });

  app.get("/api/matches", (req, res) => {
    const rows = db.prepare(
      "SELECT id, score, answers_json AS answersJson, created_at AS createdAt FROM matches WHERE player_id = ? ORDER BY id DESC LIMIT 20",
    ).all(req.playerId);
    res.json({
      matches: rows.map((row) => ({
        id: row.id,
        score: row.score,
        createdAt: row.createdAt,
        rounds: JSON.parse(row.answersJson),
      })),
    });
  });

  app.post("/api/matches", (req, res) => {
    const { answers } = req.body || {};
    if (!Array.isArray(answers) || answers.length !== QUESTIONS.length ||
        answers.some((answer, index) => !Number.isInteger(answer) || answer < 0 || answer >= QUESTIONS[index].options.length)) {
      return res.status(400).json({ error: "Submit one valid option for each of the five rounds." });
    }
    const rounds = QUESTIONS.map((question, index) => ({
      prompt: question.prompt,
      selected: answers[index],
      correct: answers[index] === question.answer,
      insight: question.insight,
      value: question.value,
    }));
    const score = rounds.filter((round) => round.correct).length * 100;
    const result = db.prepare(
      "INSERT INTO matches (player_id, score, answers_json) VALUES (?, ?, ?)",
    ).run(req.playerId, score, JSON.stringify(rounds));
    const bestScore = db.prepare(
      "SELECT MAX(score) AS bestScore FROM matches WHERE player_id = ?",
    ).get(req.playerId).bestScore;
    res.status(201).json({ id: Number(result.lastInsertRowid), score, bestScore, rounds });
  });

  app.get("/api/roster", (_req, res) => {
    res.json({
      roster: ROSTER.map(({ id, name, role, style, stats }) => ({ id, name, role, style, stats })),
      statLabels: STAT_LABELS,
    });
  });

  app.get("/api/squads", (req, res) => {
    const rows = db.prepare(
      "SELECT id, players_json AS playersJson, score, created_at AS createdAt FROM squads WHERE player_id = ? ORDER BY id DESC LIMIT 10",
    ).all(req.playerId);
    res.json({
      squads: rows.map((row) => ({
        id: row.id,
        players: JSON.parse(row.playersJson),
        score: row.score,
        createdAt: row.createdAt,
      })),
    });
  });

  app.post("/api/squads", (req, res) => {
    const selectedIds = req.body && req.body.players;
    if (!Array.isArray(selectedIds) || selectedIds.length !== 5 ||
        new Set(selectedIds).size !== 5 ||
        selectedIds.some((id) => typeof id !== "string" || !ROSTER.some((player) => player.id === id))) {
      return res.status(400).json({ error: "Choose exactly five different players from the roster." });
    }
    const result = calculateSquad(selectedIds);
    const saved = db.prepare(
      "INSERT INTO squads (player_id, players_json, score) VALUES (?, ?, ?)",
    ).run(req.playerId, JSON.stringify(result.players), result.score);
    res.status(201).json({ id: Number(saved.lastInsertRowid), ...result });
  });

  app.get("/api/practice", (req, res) => {
    const date = req.query.date;
    if (typeof date !== "string" || !validDate(date)) {
      return res.status(400).json({ error: "Provide a practice date in YYYY-MM-DD format." });
    }
    const checkins = db.prepare(
      "SELECT value, created_at AS createdAt FROM checkins WHERE player_id = ? AND practice_date = ? ORDER BY value",
    ).all(req.playerId, date);
    res.json({ date, checkins });
  });

  app.post("/api/practice", (req, res) => {
    const { date, value } = req.body || {};
    const latestLocalDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (typeof date !== "string" || !validDate(date) || date > latestLocalDate) {
      return res.status(400).json({ error: "Provide a valid practice date no later than today." });
    }
    if (!VALUES.some((item) => item.id === value)) {
      return res.status(400).json({ error: "Choose one of the four practice values." });
    }
    const result = db.prepare(
      "INSERT OR IGNORE INTO checkins (player_id, practice_date, value) VALUES (?, ?, ?)",
    ).run(req.playerId, date, value);
    const checkins = db.prepare(
      "SELECT value FROM checkins WHERE player_id = ? AND practice_date = ? ORDER BY value",
    ).all(req.playerId, date).map((row) => row.value);
    res.status(result.changes ? 201 : 200).json({ date, checkins });
  });

  app.get("/api/values", (_req, res) => {
    res.json({ values: VALUES });
  });

  app.use("/api", (_req, res) => res.status(404).json({ error: "API route not found." }));
  app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));
  app.use((error, _req, res, _next) => {
    if (error instanceof SyntaxError && "body" in error) {
      return res.status(400).json({ error: "Request body must be valid JSON." });
    }
    if (error.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body is too large." });
    }
    console.error("Request failed:", error.message);
    res.status(500).json({ error: "An unexpected server error occurred." });
  });
  return app;
}

if (require.main === module) {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`Ranniti is listening on port ${port}`);
  });
  const shutdown = () => server.close(() => {
    app.locals.db.close();
    process.exit(0);
  });
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

module.exports = { createApp, calculateSquad, QUESTIONS, ROSTER, VALUES };
