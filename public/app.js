const STORAGE_KEY = "ranniti-player-id";
const playerId = getPlayerId();
const today = localDate();
const requestHeaders = { "Content-Type": "application/json", "X-Player-Id": playerId };
let game = [];
let roster = [];
let values = [];
let selectedPlayers = [];
let quizIndex = 0;
let quizAnswers = [];
let quizComplete = false;
let toastTimer;

function getPlayerId() {
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...requestHeaders, ...(options.headers || {}) },
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The server returned an unreadable response.");
  }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function renderQuiz() {
  const container = document.querySelector("#quiz-content");
  const count = document.querySelector("#round-count");
  if (quizComplete) {
    count.textContent = "MATCH COMPLETE";
    return;
  }
  const question = game[quizIndex];
  if (!question) return;
  count.innerHTML = `ROUND ${String(quizIndex + 1).padStart(2, "0")} <i>/ 05</i>`;
  container.innerHTML = `
    <div class="quiz-question">
      <p class="eyebrow">ROUND ${String(quizIndex + 1).padStart(2, "0")} / ${escapeHtml(question.value.toUpperCase())}</p>
      <h3>${escapeHtml(question.prompt)}</h3>
    </div>
    <div>
      <div class="quiz-options" role="group" aria-label="Choose your answer">
        ${question.options.map((option, index) => `
          <button type="button" class="quiz-option ${quizAnswers[quizIndex] === index ? "selected" : ""}" data-option="${index}" aria-pressed="${quizAnswers[quizIndex] === index}">
            <span class="option-letter">${String.fromCharCode(65 + index)}</span>${escapeHtml(option)}
          </button>`).join("")}
      </div>
      <div class="quiz-action-row">
        <span class="quiz-hint">${quizAnswers[quizIndex] === undefined ? "Choose the call you would make." : "Call locked in."}</span>
        <button type="button" class="button button-primary" id="quiz-next" ${quizAnswers[quizIndex] === undefined ? "disabled" : ""}>${quizIndex === game.length - 1 ? "Lock in match" : "Next round"} <span aria-hidden="true">→</span></button>
      </div>
    </div>`;
  container.querySelectorAll(".quiz-option").forEach((button) => {
    button.addEventListener("click", () => {
      quizAnswers[quizIndex] = Number(button.dataset.option);
      renderQuiz();
      container.querySelector(".quiz-option.selected")?.focus();
    });
  });
  container.querySelector("#quiz-next").addEventListener("click", nextRound);
}

async function nextRound() {
  if (quizAnswers[quizIndex] === undefined) return;
  if (quizIndex < game.length - 1) {
    quizIndex += 1;
    renderQuiz();
    document.querySelector("#quiz-content .quiz-option")?.focus();
    return;
  }
  const button = document.querySelector("#quiz-next");
  button.disabled = true;
  try {
    const result = await api("/api/matches", {
      method: "POST",
      body: JSON.stringify({ answers: quizAnswers }),
    });
    quizComplete = true;
    renderQuizResult(result);
    await refreshProgress();
    await refreshHistory();
    showToast(`Match saved — ${result.score} points. Good reflection, captain.`);
  } catch (error) {
    button.disabled = false;
    showToast(error.message);
  }
}

function renderQuizResult(result) {
  const container = document.querySelector("#quiz-content");
  document.querySelector("#round-count").textContent = "MATCH COMPLETE";
  container.innerHTML = `
    <div class="quiz-result">
      <p class="eyebrow">MATCH REVIEW / PROGRESS SAVED</p>
      <div class="result-score">${result.score}<small> / 500 · BEST ${result.bestScore}</small></div>
      <div class="result-rounds">${result.rounds.map((round, index) => `
        <div class="result-round ${round.correct ? "" : "incorrect"}">
          <strong>${round.correct ? "✓" : "↗"} ROUND ${String(index + 1).padStart(2, "0")} · ${round.correct ? "STRONG CALL" : "ROOM TO REFLECT"}</strong>
          <p>${escapeHtml(round.insight)}</p>
        </div>`).join("")}</div>
      <div class="quiz-action-row"><span class="quiz-hint">The score was checked and saved by the Ranniti server.</span><button type="button" class="button button-primary" id="play-again">Run it back <span aria-hidden="true">↻</span></button></div>
    </div>`;
  container.querySelector("#play-again").addEventListener("click", () => {
    quizIndex = 0;
    quizAnswers = [];
    quizComplete = false;
    renderQuiz();
  });
}

function renderRoster() {
  const container = document.querySelector("#roster-grid");
  container.innerHTML = roster.map((player) => `
    <button class="player-card ${selectedPlayers.includes(player.id) ? "selected" : ""}" type="button" data-player="${escapeHtml(player.id)}" aria-pressed="${selectedPlayers.includes(player.id)}">
      <span class="pick-state">${selectedPlayers.includes(player.id) ? "DRAFTED ✓" : "PICK +"}</span>
      <span class="player-initial">${escapeHtml(player.name[0])}</span>
      <span class="player-name">${escapeHtml(player.name)}</span>
      <span class="player-role">${escapeHtml(player.role)}</span>
      <span class="player-style">${escapeHtml(player.style)}</span>
    </button>`).join("");
  container.querySelectorAll(".player-card").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.player;
      if (selectedPlayers.includes(id)) {
        selectedPlayers = selectedPlayers.filter((playerId) => playerId !== id);
      } else if (selectedPlayers.length < 5) {
        selectedPlayers.push(id);
      } else {
        showToast("Your active lineup is five. Remove a player to make a new pick.");
        return;
      }
      renderRoster();
      renderPicks();
    });
  });
}

function renderPicks() {
  document.querySelector("#draft-counter").innerHTML = `${String(selectedPlayers.length).padStart(2, "0")} <i>/ 05</i>`;
  document.querySelector("#squad-result").innerHTML = "";
  document.querySelector("#draft-picks").innerHTML = selectedPlayers.length
    ? selectedPlayers.map((id, index) => {
      const player = roster.find((item) => item.id === id);
      return `<div class="pick-row"><span>${String(index + 1).padStart(2, "0")} &nbsp; ${escapeHtml(player.name)}</span><span>${escapeHtml(player.role)}</span></div>`;
    }).join("")
    : '<p class="empty-picks">Your lineup will appear here.<br>Choose five players to begin.</p>';
  const scoreButton = document.querySelector("#score-squad");
  scoreButton.innerHTML = 'Score my squad <span aria-hidden="true">→</span>';
  scoreButton.disabled = selectedPlayers.length !== 5;
}

async function scoreSquad() {
  const button = document.querySelector("#score-squad");
  button.disabled = true;
  try {
    const result = await api("/api/squads", {
      method: "POST",
      body: JSON.stringify({ players: selectedPlayers }),
    });
    document.querySelector("#squad-result").innerHTML = `
      <div class="squad-score"><strong>${result.score}<small> / 500</small></strong><span>${escapeHtml(result.rating)}</span></div>
      <div class="coverage-bars">${Object.entries(result.coverage).map(([key, score]) => `
        <div class="coverage-row"><span>${escapeHtml(key === "fairPlay" ? "Fair play" : key[0].toUpperCase() + key.slice(1))}</span>
          <span class="coverage-track"><span class="coverage-fill" data-level="${Math.round(score / 10) * 10}"></span></span><b>${score}</b></div>`).join("")}</div>`;
    button.innerHTML = 'Draft saved <span aria-hidden="true">✓</span>';
    document.querySelector("#squad-rating").textContent = result.rating;
    await refreshHistory();
    showToast("Squad draft saved. Your coverage is calculated server-side.");
  } catch (error) {
    showToast(error.message);
    button.disabled = false;
  }
}

function renderPractice() {
  const complete = new Set(window.todayCheckins || []);
  document.querySelector("#practice-progress").textContent = `${complete.size} / ${values.length}`;
  document.querySelector("#practice-grid").innerHTML = values.map((value) => `
    <article class="practice-card">
      <span class="practice-number">${escapeHtml(value.icon)}</span>
      <h3>${escapeHtml(value.name)}</h3>
      <span class="practice-subtitle">${escapeHtml(value.subtitle)}</span>
      <p class="practice-prompt">${escapeHtml(value.prompt)}</p>
      <button type="button" class="checkin-button ${complete.has(value.id) ? "done" : ""}" data-value="${escapeHtml(value.id)}" ${complete.has(value.id) ? "disabled" : ""}>
        ${complete.has(value.id) ? "✓  PRACTISED TODAY" : "MARK TODAY'S PRACTICE  →"}
      </button>
    </article>`).join("");
  document.querySelectorAll(".checkin-button:not(:disabled)").forEach((button) => {
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const result = await api("/api/practice", {
          method: "POST",
          body: JSON.stringify({ date: today, value: button.dataset.value }),
        });
        window.todayCheckins = result.checkins;
        renderPractice();
        await refreshProgress();
        showToast("Practice check-in saved for today.");
      } catch (error) {
        button.disabled = false;
        showToast(error.message);
      }
    });
  });
}

function renderValues() {
  document.querySelector("#values-grid").innerHTML = values.map((value) => `
    <article class="value-card">
      <span class="value-index">${escapeHtml(value.icon)} / 04</span>
      <h3>${escapeHtml(value.name)}</h3>
      <span class="practice-subtitle">${escapeHtml(value.subtitle)}</span>
      <details>
        <summary>OPEN FIELD NOTE +</summary>
        <p>${escapeHtml(value.description)}</p>
      </details>
    </article>`).join("");
}

async function refreshProgress() {
  const state = await api(`/api/state?date=${encodeURIComponent(today)}`);
  document.querySelector("#matches-count").textContent = state.matches;
  document.querySelector("#best-score").textContent = state.bestScore;
  if (state.latestSquad) document.querySelector("#squad-rating").textContent = state.latestSquad.score >= 460 ? "Balanced contenders" : state.latestSquad.score >= 430 ? "Strong foundations" : "Room to refine";
  window.todayCheckins = state.todayCheckins;
  renderPractice();
}

async function refreshHistory() {
  const [matchData, squadData] = await Promise.all([api("/api/matches"), api("/api/squads")]);
  document.querySelector("#match-history").innerHTML = matchData.matches.length
    ? matchData.matches.slice(0, 6).map((match) => `
      <div class="history-item"><span>Match · ${new Date(match.createdAt).toLocaleDateString()}</span><strong>${match.score} / 500</strong></div>`).join("")
    : '<p class="history-empty">Your first match is waiting in the arena.</p>';
  document.querySelector("#draft-history").innerHTML = squadData.squads.length
    ? squadData.squads.slice(0, 6).map((squad) => `
      <div class="history-item"><span>Squad · ${squad.players.map((player) => escapeHtml(player.name)).join(", ")}</span><strong>${squad.score} / 500</strong></div>`).join("")
    : '<p class="history-empty">Draft your first five-player squad above.</p>';
}

async function start() {
  document.querySelector("#practice-date").textContent = `TODAY'S PRACTICE · ${new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }).toUpperCase()}`;
  try {
    const [gameData, rosterData, valueData] = await Promise.all([
      api("/api/game"),
      api("/api/roster"),
      api("/api/values"),
    ]);
    game = gameData.questions;
    roster = rosterData.roster;
    values = valueData.values;
    renderQuiz();
    renderRoster();
    renderPicks();
    renderValues();
    document.querySelector("#score-squad").addEventListener("click", scoreSquad);
    await refreshProgress();
    await refreshHistory();
  } catch (error) {
    showToast(error.message);
    document.querySelectorAll(".loading-state").forEach((node) => {
      node.textContent = "Ranniti could not connect to its backend. Check the server and refresh.";
    });
    for (const selector of ["#match-history", "#draft-history"]) {
      const history = document.querySelector(selector);
      if (history.textContent.includes("Loading")) history.textContent = "History could not be loaded. Check the server and refresh.";
    }
  }
}

start();
