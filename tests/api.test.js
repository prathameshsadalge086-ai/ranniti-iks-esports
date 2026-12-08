const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createApp } = require("../server");

const playerId = "a41e4781-92ea-4b6c-99ea-b5c45b64e5f3";
const otherPlayerId = "bcf4a739-1ce6-4c12-8f91-a9c194fefc12";
const today = new Date().toISOString().slice(0, 10);
let tempDir;
let app;
let server;
let baseUrl;

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ranniti-test-"));
  app = createApp({ databasePath: path.join(tempDir, "test.sqlite") });
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  app.locals.db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

async function request(pathname, { id = playerId, method = "GET", body } = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      ...(id ? { "X-Player-Id": id } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}

test("API validates anonymous players, calculates results, and persists private progress", async () => {
  const health = await request("/api/health", { id: null });
  assert.equal(health.status, 200);
  assert.equal(health.data.database, "connected");

  const missingId = await request("/api/matches", { id: null });
  assert.equal(missingId.status, 400);

  const invalidMatch = await request("/api/matches", {
    method: "POST",
    body: { answers: [1, 0] },
  });
  assert.equal(invalidMatch.status, 400);

  const match = await request("/api/matches", {
    method: "POST",
    body: { answers: [1, 0, 1, 0, 1], score: 0 },
  });
  assert.equal(match.status, 201);
  assert.equal(match.data.score, 500);
  assert.equal(match.data.bestScore, 500);
  assert.equal(match.data.rounds.length, 5);

  const anotherPlayerHistory = await request("/api/matches", { id: otherPlayerId });
  assert.deepEqual(anotherPlayerHistory.data.matches, []);

  const invalidSquad = await request("/api/squads", {
    method: "POST",
    body: { players: ["arya", "arya", "kabir", "meera", "zoya"] },
  });
  assert.equal(invalidSquad.status, 400);

  const squad = await request("/api/squads", {
    method: "POST",
    body: { players: ["arya", "kabir", "meera", "zoya", "dev"], score: 0 },
  });
  assert.equal(squad.status, 201);
  assert.equal(squad.data.players.length, 5);
  assert.ok(squad.data.score > 0);
  assert.equal(Object.keys(squad.data.coverage).length, 5);

  const checkin = await request("/api/practice", {
    method: "POST",
    body: { date: today, value: "abhyasa" },
  });
  assert.equal(checkin.status, 201);
  const duplicate = await request("/api/practice", {
    method: "POST",
    body: { date: today, value: "abhyasa" },
  });
  assert.equal(duplicate.status, 200);
  assert.deepEqual(duplicate.data.checkins, ["abhyasa"]);

  const invalidDate = await request("/api/practice", {
    method: "POST",
    body: { date: "2999-01-01", value: "yukti" },
  });
  assert.equal(invalidDate.status, 400);

  const state = await request(`/api/state?date=${today}`);
  assert.equal(state.data.matches, 1);
  assert.equal(state.data.bestScore, 500);
  assert.deepEqual(state.data.todayCheckins, ["abhyasa"]);
  assert.equal(state.data.latestSquad.players.length, 5);

  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  app.locals.db.close();
  app = createApp({ databasePath: path.join(tempDir, "test.sqlite") });
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const persistedMatches = await request("/api/matches");
  assert.equal(persistedMatches.data.matches.length, 1);
  assert.equal(persistedMatches.data.matches[0].score, 500);
});
