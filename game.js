"use strict";

const canvas = document.querySelector("#pitch");
const ctx = canvas.getContext("2d");
const overlay = document.querySelector("#match-overlay");
const playButton = document.querySelector("#play-button");
const overlayTitle = document.querySelector("#overlay-title");
const overlayCopy = document.querySelector("#overlay-copy");
const playLabel = document.querySelector("#play-label");
const clockLabel = document.querySelector("#clock");
const goalFlash = document.querySelector("#goal-flash");
const soundToggle = document.querySelector("#sound-toggle");
const soundLabel = document.querySelector("#sound-label");
const installButton = document.querySelector("#install-button");
const touchControls = document.querySelector("#touch-controls");
const teamSelects = [document.querySelector("#team-blue-select"), document.querySelector("#team-red-select")];
const modeButtons = [...document.querySelectorAll(".mode-button")];
const matchModeLabel = document.querySelector("#match-mode-label");
const teamRedRole = document.querySelector("#team-red-role");
const footerRedRole = document.querySelector("#footer-red-role");
const touchRedRole = document.querySelector("#touch-red-role");
const playerTwoKeys = document.querySelector("#player-two-keys");
const teams = [
  { name: "REAL MADRID", short: "MADRID", main: "#eee9d9", dark: "#b79851", accent: "#dfcb78" },
  { name: "BARCELONA", short: "BARCELONA", main: "#a9294c", dark: "#183973", accent: "#e34667" },
  { name: "MAN CITY", short: "MAN CITY", main: "#72c9e8", dark: "#1d5c87", accent: "#55c8ec" },
  { name: "LIVERPOOL", short: "LIVERPOOL", main: "#d93b43", dark: "#7d1422", accent: "#ff524c" },
  { name: "ARSENAL", short: "ARSENAL", main: "#dc3949", dark: "#f0eee3", accent: "#ff5a59" },
  { name: "PSG", short: "PSG", main: "#18345e", dark: "#d64275", accent: "#58a8ff" },
  { name: "BAYERN", short: "BAYERN", main: "#d73547", dark: "#f1e9e4", accent: "#ff525a" },
  { name: "INTER", short: "INTER", main: "#174987", dark: "#121a26", accent: "#4b8aff" },
];
let selectedTeams = [teams[0], teams[1]];
let gameMode = "local";
let installPrompt;

const W = 960;
const H = 540;
const pitch = { left: 54, right: 906, top: 58, bottom: 482 };
const goal = { top: 204, bottom: 336 };
const keys = new Set();
const touchDirections = [new Set(), new Set()];
const touchShooting = [false, false];
const score = [0, 0];
const players = [
  { x: 243, y: 270, vx: 0, vy: 0, color: teams[0].main, dark: teams[0].dark, direction: 1, cooldown: 0, pulse: 0 },
  { x: 717, y: 270, vx: 0, vy: 0, color: teams[1].main, dark: teams[1].dark, direction: -1, cooldown: 0, pulse: 0 },
];
const ball = { x: 480, y: 270, vx: 0, vy: 0, spin: 0, trail: [] };
const crowd = [];
const lights = [];

let running = false;
let timeLeft = 90;
let lastFrame = 0;
let crowdOffset = 0;
let audioContext;
let soundEnabled = true;
let goalTimeout;

for (let i = 0; i < 250; i++) {
  crowd.push({
    x: (i * 83.71) % W,
    y: 12 + ((i * 37.19) % 40),
    size: 1 + ((i * 7) % 3) * .35,
    hue: [93, 147, 177, 40, 350][i % 5],
    alpha: .15 + (i % 5) * .055,
  });
}
for (let i = 0; i < 5; i++) {
  lights.push({ x: 88 + i * 196, y: 49, phase: i * 1.7 });
}

function initializeTeamSelectors() {
  teamSelects.forEach((select, index) => {
    teams.forEach((team, teamIndex) => {
      const option = document.createElement("option");
      option.value = String(teamIndex);
      option.textContent = team.name;
      select.append(option);
    });
    select.value = String(index);
    select.addEventListener("change", updateSelectedTeams);
  });
  updateSelectedTeams();
}

function updateSelectedTeams() {
  selectedTeams = teamSelects.map((select) => teams[Number(select.value)]);
  const ids = [
    "#team-blue-name", "#field-blue-name", "#footer-blue-name", "#touch-blue-name",
    "#team-red-name", "#field-red-name", "#footer-red-name", "#touch-red-name",
  ];
  const names = [selectedTeams[0].name, selectedTeams[1].name];
  ids.forEach((selector, index) => {
    document.querySelector(selector).textContent = names[index < 4 ? 0 : 1];
  });
  players.forEach((player, index) => {
    player.color = selectedTeams[index].main;
    player.dark = selectedTeams[index].dark;
  });
  document.documentElement.style.setProperty("--blue", selectedTeams[0].accent);
  document.documentElement.style.setProperty("--red", selectedTeams[1].accent);
  canvas.setAttribute("aria-label", `${selectedTeams[0].name} versus ${selectedTeams[1].name}`);
}

function setGameMode(mode) {
  gameMode = mode;
  modeButtons.forEach((button) => {
    const selected = button.dataset.mode === mode;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  touchControls.dataset.mode = mode;
  const solo = mode === "solo";
  matchModeLabel.textContent = solo ? "VS CPU" : "2 PLAYER";
  teamRedRole.textContent = solo ? "CPU TEAM · AWAY" : "PLAYER 2 · AWAY";
  footerRedRole.textContent = solo ? "CPU" : "PLAYER 2";
  touchRedRole.textContent = solo ? "CPU" : "P2";
  playerTwoKeys.hidden = solo;
  document.querySelector(".label-red .label-name").textContent = solo ? "CPU" : "PLAYER TWO";
}

function resizeCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * ratio);
  canvas.height = Math.round(H * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function resetPositions() {
  players[0].x = 243;
  players[0].y = 270;
  players[0].vx = 0;
  players[0].vy = 0;
  players[1].x = 717;
  players[1].y = 270;
  players[1].vx = 0;
  players[1].vy = 0;
  ball.x = W / 2;
  ball.y = H / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.trail.length = 0;
}

function startMatch() {
  score[0] = 0;
  score[1] = 0;
  timeLeft = 90;
  updateScore();
  updateClock();
  resetPositions();
  running = true;
  overlay.classList.add("is-hidden");
  playSound("kickoff");
}

function finishMatch() {
  running = false;
  const result = score[0] === score[1] ? "A DEAD HEAT." : `${selectedTeams[score[0] > score[1] ? 0 : 1].short} WINS.`;
  overlayTitle.innerHTML = `${result}<br><span>RUN IT BACK?</span>`;
  overlayCopy.textContent = `FINAL SCORE  ${String(score[0]).padStart(2, "0")} — ${String(score[1]).padStart(2, "0")}`;
  playLabel.textContent = "REMATCH";
  overlay.classList.remove("is-hidden");
  playSound("whistle");
}

function updateScore() {
  document.querySelector("#score-blue").textContent = String(score[0]).padStart(2, "0");
  document.querySelector("#score-red").textContent = String(score[1]).padStart(2, "0");
}

function updateClock() {
  const seconds = Math.max(0, Math.ceil(timeLeft));
  clockLabel.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function axisFor(playerIndex) {
  const p1 = playerIndex === 0;
  let x = 0;
  let y = 0;
  const directions = touchDirections[playerIndex];
  if (directions.has("left") || keys.has(p1 ? "KeyA" : "ArrowLeft")) x--;
  if (directions.has("right") || keys.has(p1 ? "KeyD" : "ArrowRight")) x++;
  if (directions.has("up") || keys.has(p1 ? "KeyW" : "ArrowUp")) y--;
  if (directions.has("down") || keys.has(p1 ? "KeyS" : "ArrowDown")) y++;
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

function shootHeld(playerIndex) {
  return touchShooting[playerIndex] || keys.has(playerIndex === 0 ? "Space" : "Enter");
}

function shoot(player, index) {
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 53 || player.cooldown > 0) return;

  const aimX = player.direction;
  const aimY = Math.max(-.62, Math.min(.62, (ball.y - H / 2) / 270)) * .7;
  const aimLength = Math.hypot(aimX, aimY);
  const pushX = distance > 12 ? dx / distance : aimX / aimLength;
  const pushY = distance > 12 ? dy / distance : aimY / aimLength;
  const targetX = aimX / aimLength;
  const targetY = aimY / aimLength;
  const directionX = pushX * .3 + targetX * .7;
  const directionY = pushY * .3 + targetY * .7;
  const length = Math.hypot(directionX, directionY) || 1;
  ball.vx = (directionX / length) * 620;
  ball.vy = (directionY / length) * 620;
  player.cooldown = .35;
  player.pulse = .2;
  playSound("shot");
}

function update(dt) {
  if (!running) return;
  timeLeft -= dt;
  if (timeLeft <= 0) {
    timeLeft = 0;
    updateClock();
    finishMatch();
    return;
  }
  updateClock();

  players.forEach((player, index) => {
    const isCpu = gameMode === "solo" && index === 1;
    const axis = isCpu ? cpuAxis(player) : axisFor(index);
    const speed = isCpu ? 218 : 248;
    player.vx = axis.x * speed;
    player.vy = axis.y * speed;
    player.x = Math.max(pitch.left + 20, Math.min(pitch.right - 20, player.x + player.vx * dt));
    player.y = Math.max(pitch.top + 18, Math.min(pitch.bottom - 18, player.y + player.vy * dt));
    player.cooldown = Math.max(0, player.cooldown - dt);
    player.pulse = Math.max(0, player.pulse - dt);
    if (isCpu ? Math.hypot(ball.x - player.x, ball.y - player.y) < 49 : shootHeld(index)) shoot(player, index);
  });

  const playerDx = players[1].x - players[0].x;
  const playerDy = players[1].y - players[0].y;
  const playerDistance = Math.hypot(playerDx, playerDy) || 1;
  if (playerDistance < 38) {
    const overlap = (38 - playerDistance) / 2;
    const nx = playerDx / playerDistance;
    const ny = playerDy / playerDistance;
    players[0].x -= nx * overlap;
    players[0].y -= ny * overlap;
    players[1].x += nx * overlap;
    players[1].y += ny * overlap;
  }

  players.forEach((player) => {
    const dx = ball.x - player.x;
    const dy = ball.y - player.y;
    const distance = Math.hypot(dx, dy) || 1;
    if (distance < 32) {
      const overlap = 32 - distance;
      ball.x += dx / distance * overlap;
      ball.y += dy / distance * overlap;
      ball.vx += player.vx * dt * 1.4 + dx / distance * 48;
      ball.vy += player.vy * dt * 1.4 + dy / distance * 48;
    }
  });

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vx *= Math.pow(.982, dt * 60);
  ball.vy *= Math.pow(.982, dt * 60);
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * .018;
  if (Math.hypot(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.trail.push({ x: ball.x, y: ball.y, alpha: Math.min(1, Math.hypot(ball.vx, ball.vy) / 360) });
  if (ball.trail.length > 9) ball.trail.shift();

  if (ball.y < pitch.top + 10) {
    ball.y = pitch.top + 10;
    ball.vy = Math.abs(ball.vy) * .76;
  } else if (ball.y > pitch.bottom - 10) {
    ball.y = pitch.bottom - 10;
    ball.vy = -Math.abs(ball.vy) * .76;
  }

  if (ball.x < pitch.left - 10 && ball.y > goal.top && ball.y < goal.bottom) {
    scoreGoal(1);
  } else if (ball.x > pitch.right + 10 && ball.y > goal.top && ball.y < goal.bottom) {
    scoreGoal(0);
  } else if (ball.x < pitch.left + 9 && (ball.y < goal.top || ball.y > goal.bottom)) {
    ball.x = pitch.left + 9;
    ball.vx = Math.abs(ball.vx) * .8;
  } else if (ball.x > pitch.right - 9 && (ball.y < goal.top || ball.y > goal.bottom)) {
    ball.x = pitch.right - 9;
    ball.vx = -Math.abs(ball.vx) * .8;
  }
}

function cpuAxis(player) {
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 41) return { x: 0, y: 0 };
  return { x: dx / distance, y: dy / distance };
}

function scoreGoal(index) {
  score[index]++;
  updateScore();
  goalFlash.textContent = `${selectedTeams[index].short} SCORES!`;
  goalFlash.classList.remove("show");
  void goalFlash.offsetWidth;
  goalFlash.classList.add("show");
  clearTimeout(goalTimeout);
  goalTimeout = setTimeout(() => goalFlash.classList.remove("show"), 1200);
  playSound("goal");
  resetPositions();
}

function drawStadium(time) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#10231a");
  sky.addColorStop(.17, "#163b2a");
  sky.addColorStop(.5, "#15462f");
  sky.addColorStop(1, "#0b2117");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(4, 13, 9, .75)";
  ctx.fillRect(0, 0, W, 59);
  ctx.fillStyle = "rgba(3, 10, 7, .45)";
  ctx.fillRect(0, 0, 30, H);
  ctx.fillRect(W - 30, 0, 30, H);
  ctx.fillStyle = "rgba(18, 43, 29, .75)";
  ctx.fillRect(30, 20, W - 60, 33);
  ctx.fillStyle = "rgba(151, 214, 172, .13)";
  ctx.fillRect(30, 56, W - 60, 2);

  crowd.forEach((person, i) => {
    const flicker = .82 + Math.sin(time * .0014 + i * 3.2) * .18;
    ctx.fillStyle = `hsla(${person.hue}, 55%, 68%, ${person.alpha * flicker})`;
    ctx.beginPath();
    ctx.arc(person.x, person.y + Math.sin(time * .002 + i) * 1.1, person.size, 0, Math.PI * 2);
    ctx.fill();
  });
  lights.forEach((light) => {
    const glow = .42 + Math.sin(time * .001 + light.phase) * .08;
    const gradient = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, 100);
    gradient.addColorStop(0, `rgba(219, 255, 221, ${glow * .2})`);
    gradient.addColorStop(1, "rgba(219, 255, 221, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(light.x - 100, light.y - 5, 200, 190);
    ctx.fillStyle = `rgba(234, 255, 239, ${glow})`;
    ctx.fillRect(light.x - 12, 45, 24, 2);
  });
}

function drawPitch() {
  const { left, right, top, bottom } = pitch;
  const field = ctx.createLinearGradient(0, top, 0, bottom);
  field.addColorStop(0, "#1c663c");
  field.addColorStop(.5, "#1b7041");
  field.addColorStop(1, "#145b35");
  ctx.fillStyle = field;
  ctx.fillRect(left, top, right - left, bottom - top);

  const stripeWidth = (right - left) / 10;
  for (let i = 0; i < 10; i += 2) {
    ctx.fillStyle = "rgba(157, 241, 161, .055)";
    ctx.fillRect(left + i * stripeWidth, top, stripeWidth, bottom - top);
  }
  const vignette = ctx.createLinearGradient(0, top, 0, bottom);
  vignette.addColorStop(0, "rgba(0, 0, 0, .1)");
  vignette.addColorStop(.5, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, .14)");
  ctx.fillStyle = vignette;
  ctx.fillRect(left, top, right - left, bottom - top);

  ctx.strokeStyle = "rgba(223, 255, 222, .62)";
  ctx.lineWidth = 2;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.beginPath();
  ctx.moveTo(W / 2, top);
  ctx.lineTo(W / 2, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 67, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(235, 255, 225, .8)";
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeRect(left, 159, 104, 222);
  ctx.strokeRect(left, 204, 40, 132);
  ctx.strokeRect(right - 104, 159, 104, 222);
  ctx.strokeRect(right - 40, 204, 40, 132);
  ctx.beginPath();
  ctx.arc(left + 103, H / 2, 3, 0, Math.PI * 2);
  ctx.arc(right - 103, H / 2, 3, 0, Math.PI * 2);
  ctx.fill();

  drawGoal(left - 17, goal.top, 17, goal.bottom - goal.top, false);
  drawGoal(right, goal.top, 17, goal.bottom - goal.top, true);

  ctx.save();
  ctx.globalAlpha = .12;
  ctx.fillStyle = "#d7ffcf";
  ctx.font = "900 19px 'Barlow Condensed', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("R I V A L  ·  5  A  S I D E", W / 2, bottom - 14);
  ctx.restore();
}

function drawGoal(x, y, width, height, rightSide) {
  ctx.fillStyle = "rgba(225, 251, 229, .12)";
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = "rgba(237, 255, 237, .7)";
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, width, height);
  ctx.strokeStyle = "rgba(235, 255, 238, .21)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const yy = y + i * height / 5;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + width, yy);
    ctx.stroke();
  }
  for (let i = 1; i < 3; i++) {
    const xx = x + i * width / 3;
    ctx.beginPath();
    ctx.moveTo(xx, y);
    ctx.lineTo(xx, y + height);
    ctx.stroke();
  }
  const postX = rightSide ? x : x + width;
  ctx.fillStyle = "#f3fff0";
  ctx.beginPath();
  ctx.arc(postX, y, 3, 0, Math.PI * 2);
  ctx.arc(postX, y + height, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(player, index, time) {
  const bob = Math.sin(time * .009 + index * 2) * (Math.hypot(player.vx, player.vy) > 0 ? 1.3 : .5);
  const x = player.x;
  const y = player.y + bob;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "rgba(0, 0, 0, .35)";
  ctx.beginPath();
  ctx.ellipse(1, 14, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(player.direction === 1 ? .08 : -.08);
  ctx.fillStyle = player.dark;
  ctx.beginPath();
  ctx.ellipse(0, 4, 17, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  const jersey = ctx.createLinearGradient(-14, -17, 13, 15);
  jersey.addColorStop(0, player.color);
  jersey.addColorStop(1, player.dark);
  ctx.fillStyle = jersey;
  ctx.beginPath();
  ctx.ellipse(0, 1, 14, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.28)";
  ctx.fillRect(-2, -13, 3, 26);
  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.font = "700 10px 'DM Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(index === 0 ? "1" : "2", 0, 1);

  ctx.fillStyle = "#f4d0ad";
  ctx.beginPath();
  ctx.arc(0, -17, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = index === 0 ? "#12252b" : "#33201c";
  ctx.beginPath();
  ctx.arc(0, -20, 9, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ecead6";
  ctx.beginPath();
  ctx.ellipse(-6, 18, 7, 4, -.16, 0, Math.PI * 2);
  ctx.ellipse(7, 18, 7, 4, .16, 0, Math.PI * 2);
  ctx.fill();

  if (player.pulse > 0) {
    ctx.strokeStyle = `rgba(231,255,206,${player.pulse * 3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24 + (0.2 - player.pulse) * 32, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBall(time) {
  ball.trail.forEach((point, index) => {
    const alpha = (index / ball.trail.length) * point.alpha * .23;
    ctx.fillStyle = `rgba(227, 255, 190, ${alpha})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4 + index * .35, 0, Math.PI * 2);
    ctx.fill();
  });

  const speed = Math.hypot(ball.vx, ball.vy);
  ctx.fillStyle = `rgba(193,255,150,${.08 + Math.min(.16, speed / 2200)})`;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 18 + Math.min(8, speed / 60), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.4)";
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 8, 11, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.spin + time * .002);
  ctx.fillStyle = "#f7f5de";
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#16251b";
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * 5, Math.sin(angle) * 5, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function render(time) {
  drawStadium(time);
  drawPitch();
  drawPlayer(players[0], 0, time);
  drawPlayer(players[1], 1, time);
  drawBall(time);
}

function frame(time) {
  const dt = Math.min((time - lastFrame) / 1000 || 0, .035);
  lastFrame = time;
  crowdOffset += dt;
  update(dt);
  render(time);
  requestAnimationFrame(frame);
}

function playSound(type) {
  if (!soundEnabled) return;
  audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === "suspended") audioContext.resume();
  const now = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const frequencies = { kickoff: [210, 390], shot: [115, 58], goal: [420, 760], whistle: [900, 680] };
  const [startFrequency, endFrequency] = frequencies[type];
  oscillator.type = type === "shot" ? "triangle" : "sine";
  oscillator.frequency.setValueAtTime(startFrequency, now);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + (type === "goal" ? .42 : .12));
  gain.gain.setValueAtTime(type === "goal" ? .13 : .055, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + (type === "goal" ? .48 : .15));
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + (type === "goal" ? .5 : .16));
}

playButton.addEventListener("click", startMatch);
modeButtons.forEach((button) => button.addEventListener("click", () => setGameMode(button.dataset.mode)));
soundToggle.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundLabel.textContent = soundEnabled ? "SOUND ON" : "SOUND OFF";
  soundToggle.setAttribute("aria-label", soundEnabled ? "Turn sound off" : "Turn sound on");
  if (soundEnabled) playSound("kickoff");
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
installButton.addEventListener("click", async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = null;
  installButton.hidden = true;
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
});

document.addEventListener("keydown", (event) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
  keys.add(event.code);
});
document.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => {
  keys.clear();
  touchDirections.forEach((directions) => directions.clear());
  touchShooting.fill(false);
  document.querySelectorAll(".is-active").forEach((button) => button.classList.remove("is-active"));
});

document.querySelectorAll(".dpad-key").forEach((button) => {
  const player = Number(button.closest(".dpad").dataset.player);
  const direction = button.dataset.dir;
  const release = (event) => {
    event.preventDefault();
    touchDirections[player].delete(direction);
    button.classList.remove("is-active");
  };
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touchDirections[player].add(direction);
    button.classList.add("is-active");
  });
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
});

document.querySelectorAll(".shoot-button").forEach((button) => {
  const player = Number(button.dataset.player);
  const release = (event) => {
    event.preventDefault();
    touchShooting[player] = false;
    button.classList.remove("is-active");
  };
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touchShooting[player] = true;
    button.classList.add("is-active");
  });
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
});

window.addEventListener("resize", resizeCanvas);
initializeTeamSelectors();
setGameMode(gameMode);
resizeCanvas();
render(0);
requestAnimationFrame(frame);

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js");
}
