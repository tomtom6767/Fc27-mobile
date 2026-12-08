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
const touchAxes = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
const touchShooting = [false, false];
const touchTackling = [false, false];
const score = [0, 0];
const players = [
  { x: 243, y: 270, vx: 0, vy: 0, color: teams[0].main, dark: teams[0].dark, direction: 1, cooldown: 0, pulse: 0, tackleCooldown: 0, tackleTime: 0, tackleDirX: 1, tackleDirY: 0 },
  { x: 717, y: 270, vx: 0, vy: 0, color: teams[1].main, dark: teams[1].dark, direction: -1, cooldown: 0, pulse: 0, tackleCooldown: 0, tackleTime: 0, tackleDirX: -1, tackleDirY: 0 },
];
const ball = { x: 480, y: 270, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, trail: [] };
const crowd = [];
const sideCrowd = [];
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
for (let i = 0; i < 190; i++) {
  sideCrowd.push({
    x: i % 2 === 0 ? 5 + ((i * 13.7) % 42) : W - 47 + ((i * 17.3) % 42),
    y: 69 + ((i * 29.7) % 398),
    size: .8 + ((i * 5) % 3) * .35,
    hue: [93, 147, 177, 40, 350][i % 5],
    alpha: .12 + (i % 5) * .045,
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
  players[0].tackleCooldown = 0;
  players[0].tackleTime = 0;
  players[1].x = 717;
  players[1].y = 270;
  players[1].vx = 0;
  players[1].vy = 0;
  players[1].tackleCooldown = 0;
  players[1].tackleTime = 0;
  ball.x = W / 2;
  ball.y = H / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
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
  let x = touchAxes[playerIndex].x;
  let y = touchAxes[playerIndex].y;
  if (keys.has(p1 ? "KeyA" : "ArrowLeft")) x--;
  if (keys.has(p1 ? "KeyD" : "ArrowRight")) x++;
  if (keys.has(p1 ? "KeyW" : "ArrowUp")) y--;
  if (keys.has(p1 ? "KeyS" : "ArrowDown")) y++;
  const length = Math.hypot(x, y);
  return length > 1 ? { x: x / length, y: y / length } : { x, y };
}

function shootHeld(playerIndex) {
  return touchShooting[playerIndex] || keys.has(playerIndex === 0 ? "Space" : "Enter");
}

function tackleHeld(playerIndex) {
  return touchTackling[playerIndex] || keys.has(playerIndex === 0 ? "KeyQ" : "ShiftRight");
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
  ball.vz = 150;
  player.cooldown = .35;
  player.pulse = .2;
  playSound("shot");
}

function startTackle(player, axis) {
  let directionX = axis.x;
  let directionY = axis.y;
  if (Math.hypot(directionX, directionY) < .15) {
    const dx = ball.x - player.x;
    const dy = ball.y - player.y;
    const distance = Math.hypot(dx, dy) || 1;
    directionX = dx / distance;
    directionY = dy / distance;
  }
  player.tackleDirX = directionX;
  player.tackleDirY = directionY;
  player.tackleTime = .34;
  player.tackleCooldown = 1.15;
  playSound("tackle");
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
    player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
    player.tackleTime = Math.max(0, player.tackleTime - dt);
    const cpuTackling = isCpu && Math.hypot(ball.x - player.x, ball.y - player.y) < 58;
    if ((isCpu ? cpuTackling : tackleHeld(index)) && player.tackleCooldown <= 0) {
      startTackle(player, axis);
    }
    if (player.tackleTime > 0) {
      player.vx = player.tackleDirX * 400;
      player.vy = player.tackleDirY * 400;
    } else {
      const speed = isCpu ? 218 : 248;
      player.vx = axis.x * speed;
      player.vy = axis.y * speed;
    }
    player.x = Math.max(pitch.left + 20, Math.min(pitch.right - 20, player.x + player.vx * dt));
    player.y = Math.max(pitch.top + 18, Math.min(pitch.bottom - 18, player.y + player.vy * dt));
    player.cooldown = Math.max(0, player.cooldown - dt);
    player.pulse = Math.max(0, player.pulse - dt);
    if (Math.abs(player.vx) > 5) player.direction = player.vx > 0 ? 1 : -1;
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
      if (ball.z < 24) {
        ball.vx += player.vx * dt * 1.4 + dx / distance * (player.tackleTime > 0 ? 230 : 48);
        ball.vy += player.vy * dt * 1.4 + dy / distance * (player.tackleTime > 0 ? 230 : 48);
        if (player.tackleTime > 0) {
          ball.vx += player.tackleDirX * 210;
          ball.vy += player.tackleDirY * 210;
          player.tackleTime = 0;
          player.pulse = .2;
        }
      }
    }
  });

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= 520 * dt;
    ball.z += ball.vz * dt;
    if (ball.z < 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) * .48;
      if (ball.vz < 70) ball.vz = 0;
    }
  }
  ball.vx *= Math.pow(.982, dt * 60);
  ball.vy *= Math.pow(.982, dt * 60);
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * .018;
  if (Math.hypot(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, alpha: Math.min(1, Math.hypot(ball.vx, ball.vy) / 360) });
  if (ball.trail.length > 9) ball.trail.shift();

  if (ball.y < pitch.top + 10) {
    ball.y = pitch.top + 10;
    ball.vy = Math.abs(ball.vy) * .76;
  } else if (ball.y > pitch.bottom - 10) {
    ball.y = pitch.bottom - 10;
    ball.vy = -Math.abs(ball.vy) * .76;
  }

  if (ball.x < pitch.left - 10 && ball.y > goal.top && ball.y < goal.bottom && ball.z < 48) {
    scoreGoal(1);
  } else if (ball.x > pitch.right + 10 && ball.y > goal.top && ball.y < goal.bottom && ball.z < 48) {
    scoreGoal(0);
  } else if (ball.x < pitch.left + 9 && (ball.y < goal.top || ball.y > goal.bottom)) {
    ball.x = pitch.left + 9;
    ball.vx = Math.abs(ball.vx) * .8;
  } else if (ball.x > pitch.right - 9 && (ball.y < goal.top || ball.y > goal.bottom)) {
    ball.x = pitch.right - 9;
    ball.vx = -Math.abs(ball.vx) * .8;
  } else if (ball.x < pitch.left - 10 && ball.y > goal.top && ball.y < goal.bottom) {
    ball.x = pitch.left - 10;
    ball.vx = Math.abs(ball.vx) * .7;
  } else if (ball.x > pitch.right + 10 && ball.y > goal.top && ball.y < goal.bottom) {
    ball.x = pitch.right + 10;
    ball.vx = -Math.abs(ball.vx) * .7;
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
  sky.addColorStop(0, "#07130f");
  sky.addColorStop(.18, "#14291e");
  sky.addColorStop(.5, "#183a29");
  sky.addColorStop(1, "#08170f");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const upperStand = ctx.createLinearGradient(0, 0, 0, 59);
  upperStand.addColorStop(0, "#09130f");
  upperStand.addColorStop(.72, "#1a3022");
  upperStand.addColorStop(1, "#0d1d14");
  ctx.fillStyle = upperStand;
  ctx.fillRect(0, 0, W, 59);
  ctx.fillStyle = "rgba(3, 9, 6, .7)";
  ctx.fillRect(0, 0, 20, H);
  ctx.fillRect(W - 20, 0, 20, H);
  ctx.fillStyle = "rgba(211, 255, 207, .055)";
  [15, 26, 37, 48].forEach((y) => ctx.fillRect(24, y, W - 48, 1));
  ctx.fillStyle = "rgba(130, 180, 140, .12)";
  ctx.fillRect(24, 53, W - 48, 2);

  crowd.forEach((person, i) => {
    const flicker = .76 + Math.sin(time * .0014 + i * 3.2) * .24;
    ctx.fillStyle = `hsla(${person.hue}, 55%, 68%, ${person.alpha * flicker})`;
    ctx.beginPath();
    ctx.arc(person.x, person.y + Math.sin(time * .002 + i) * 1.4, person.size, 0, Math.PI * 2);
    ctx.fill();
  });
  sideCrowd.forEach((person, i) => {
    const flicker = .76 + Math.sin(time * .0017 + i * 2.4) * .24;
    ctx.fillStyle = `hsla(${person.hue}, 55%, 68%, ${person.alpha * flicker})`;
    ctx.beginPath();
    ctx.arc(person.x, person.y + Math.sin(time * .002 + i) * 1.1, person.size, 0, Math.PI * 2);
    ctx.fill();
  });
  lights.forEach((light) => {
    const glow = .42 + Math.sin(time * .001 + light.phase) * .08;
    const gradient = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, 115);
    gradient.addColorStop(0, `rgba(219, 255, 221, ${glow * .3})`);
    gradient.addColorStop(1, "rgba(219, 255, 221, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(light.x - 115, light.y - 35, 230, 120);
    ctx.fillStyle = `rgba(234, 255, 239, ${glow * .8})`;
    ctx.fillRect(light.x - 17, 47, 34, 3);
    ctx.fillStyle = `rgba(213, 255, 220, ${glow * .35})`;
    ctx.fillRect(light.x - 13, 43, 26, 2);
  });

  const edgeShade = ctx.createLinearGradient(0, 0, 0, H);
  edgeShade.addColorStop(0, "rgba(0, 0, 0, .18)");
  edgeShade.addColorStop(.2, "rgba(0, 0, 0, 0)");
  edgeShade.addColorStop(.82, "rgba(0, 0, 0, 0)");
  edgeShade.addColorStop(1, "rgba(0, 0, 0, .2)");
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, W, H);
}

function drawPitch(time) {
  const { left, right, top, bottom } = pitch;
  const boards = ctx.createLinearGradient(0, bottom + 7, 0, bottom + 24);
  boards.addColorStop(0, "#10251a");
  boards.addColorStop(.5, "#243f2b");
  boards.addColorStop(1, "#0b1911");
  ctx.fillStyle = boards;
  ctx.fillRect(left, bottom + 7, right - left, 17);
  ctx.fillStyle = "rgba(213, 255, 120, .72)";
  ctx.font = "700 9px 'DM Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let x = left + 52; x < right; x += 174) {
    ctx.fillText("RIVAL  /  PLAY FAST", x, bottom + 15);
  }

  const field = ctx.createLinearGradient(0, top, 0, bottom);
  field.addColorStop(0, "#19643b");
  field.addColorStop(.48, "#21804a");
  field.addColorStop(1, "#155b35");
  ctx.fillStyle = field;
  ctx.fillRect(left, top, right - left, bottom - top);

  const stripeWidth = (right - left) / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(157, 241, 161, .055)" : "rgba(4, 34, 18, .035)";
    ctx.fillRect(left + i * stripeWidth, top, stripeWidth, bottom - top);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  for (let group = 0; group < 4; group++) {
    ctx.strokeStyle = `rgba(197, 255, 186, ${.018 + group * .008})`;
    ctx.lineWidth = .7;
    ctx.beginPath();
    for (let i = group; i < 340; i += 4) {
      const x = left + 8 + ((i * 97.31) % (right - left - 16));
      const y = top + 8 + ((i * 53.77) % (bottom - top - 16));
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2.5, y - 1.4);
    }
    ctx.stroke();
  }
  for (const light of lights) {
    const glow = .035 + (Math.sin(time * .001 + light.phase) + 1) * .008;
    const beam = ctx.createRadialGradient(light.x, 130, 3, light.x, 255, 235);
    beam.addColorStop(0, `rgba(220, 255, 205, ${glow})`);
    beam.addColorStop(1, "rgba(220, 255, 205, 0)");
    ctx.fillStyle = beam;
    ctx.fillRect(light.x - 240, top, 480, bottom - top);
  }
  ctx.restore();

  const vignette = ctx.createLinearGradient(0, top, 0, bottom);
  vignette.addColorStop(0, "rgba(0, 0, 0, .16)");
  vignette.addColorStop(.5, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, .2)");
  ctx.fillStyle = vignette;
  ctx.fillRect(left, top, right - left, bottom - top);

  ctx.strokeStyle = "rgba(185, 255, 192, .16)";
  ctx.lineWidth = 6;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.strokeStyle = "rgba(232, 255, 226, .72)";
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
  ctx.arc(left + 103, H / 2, 37, -Math.PI * .34, Math.PI * .34);
  ctx.arc(right - 103, H / 2, 37, Math.PI * .66, Math.PI * 1.34);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(left + 103, H / 2, 3, 0, Math.PI * 2);
  ctx.arc(right - 103, H / 2, 3, 0, Math.PI * 2);
  ctx.arc(left, top, 9, 0, Math.PI / 2);
  ctx.arc(right, top, 9, Math.PI / 2, Math.PI);
  ctx.arc(left, bottom, 9, -Math.PI / 2, 0);
  ctx.arc(right, bottom, 9, Math.PI, Math.PI * 1.5);
  ctx.stroke();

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

  const shadow = ctx.createRadialGradient(0, 16, 2, 0, 16, 26);
  shadow.addColorStop(0, "rgba(0, 0, 0, .42)");
  shadow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(1, 16, 26, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  if (player.tackleTime > 0) {
    ctx.rotate(Math.atan2(player.tackleDirY, player.tackleDirX) + Math.PI / 2);
    ctx.scale(1.2, .72);
  } else {
    ctx.rotate(player.direction === 1 ? .08 : -.08);
  }

  const rim = ctx.createRadialGradient(-5, -4, 3, 0, 2, 28);
  rim.addColorStop(0, `${player.color}88`);
  rim.addColorStop(1, `${player.color}00`);
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(0, 1, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#18241c";
  ctx.beginPath();
  ctx.ellipse(-6, 16, 5, 11, -.12, 0, Math.PI * 2);
  ctx.ellipse(7, 16, 5, 11, .12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d9e8d8";
  ctx.beginPath();
  ctx.ellipse(-7, 23, 7, 3.5, -.12, 0, Math.PI * 2);
  ctx.ellipse(8, 23, 7, 3.5, .12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f4d0ad";
  ctx.beginPath();
  ctx.ellipse(-15, 2, 5, 11, -.22, 0, Math.PI * 2);
  ctx.ellipse(15, 2, 5, 11, .22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = player.dark;
  ctx.beginPath();
  ctx.ellipse(0, 3, 17, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  const jersey = ctx.createLinearGradient(-14, -17, 13, 15);
  jersey.addColorStop(0, player.color);
  jersey.addColorStop(1, player.dark);
  ctx.fillStyle = jersey;
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, 13.5, 15.5, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = `${selectedTeams[index].accent}bb`;
  ctx.fillRect(-11, -17, 4, 34);
  ctx.fillRect(7, -17, 4, 34);
  const jerseyShine = ctx.createLinearGradient(-12, -14, 11, 12);
  jerseyShine.addColorStop(0, "rgba(255,255,255,.48)");
  jerseyShine.addColorStop(.28, "rgba(255,255,255,.08)");
  jerseyShine.addColorStop(1, "rgba(0,0,0,.2)");
  ctx.fillStyle = jerseyShine;
  ctx.fillRect(-14, -17, 28, 34);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,.76)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -13, 4, .18, Math.PI - .18);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.96)";
  ctx.font = "800 9px 'DM Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(index === 0 ? "1" : "2", 0, 2);

  const head = ctx.createRadialGradient(-3, -21, 1, 0, -18, 12);
  head.addColorStop(0, "#ffe4c5");
  head.addColorStop(1, "#bd8869");
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.arc(0, -18, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = index === 0 ? "#12252b" : "#33201c";
  ctx.beginPath();
  ctx.arc(0, -21, 9, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.45)";
  ctx.beginPath();
  ctx.ellipse(-4, -22, 3, 1.4, -.4, 0, Math.PI * 2);
  ctx.fill();

  if (player.pulse > 0) {
    ctx.strokeStyle = `rgba(231,255,206,${player.pulse * 3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24 + (0.2 - player.pulse) * 32, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (player.tackleTime > 0) {
    ctx.strokeStyle = `${selectedTeams[index].accent}88`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const angle = time * .012 + i * Math.PI * 2 / 5;
      const distance = 20 + (i % 3) * 5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * distance, Math.sin(angle) * distance);
      ctx.lineTo(Math.cos(angle) * (distance + 5), Math.sin(angle) * (distance + 5));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBall(time) {
  ball.trail.forEach((point, index) => {
    const alpha = (index / ball.trail.length) * point.alpha * .23;
    ctx.fillStyle = `rgba(227, 255, 190, ${alpha})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y - point.z, 4 + index * .35, 0, Math.PI * 2);
    ctx.fill();
  });

  const speed = Math.hypot(ball.vx, ball.vy);
  const screenY = ball.y - ball.z;
  ctx.fillStyle = `rgba(193,255,150,${.1 + Math.min(.2, speed / 1800)})`;
  ctx.beginPath();
  ctx.arc(ball.x, screenY, 17 + Math.min(11, speed / 52), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.4)";
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 8, 11 - Math.min(5, ball.z / 30), 6 - Math.min(3, ball.z / 50), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(ball.x, screenY);
  ctx.rotate(ball.spin + time * .002);
  const leather = ctx.createRadialGradient(-3.2, -4, .5, 1, 2, 12);
  leather.addColorStop(0, "#ffffff");
  leather.addColorStop(.62, "#f5f4e3");
  leather.addColorStop(1, "#a9b5a7");
  ctx.fillStyle = leather;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(22,37,27,.56)";
  ctx.lineWidth = .75;
  ctx.beginPath();
  ctx.arc(0, 0, 8.7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#16251b";
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    const x = Math.cos(angle) * 4.7;
    const y = Math.sin(angle) * 4.7;
    ctx.beginPath();
    for (let point = 0; point < 5; point++) {
      const vertexAngle = point * Math.PI * 2 / 5 - Math.PI / 2;
      const px = x + Math.cos(vertexAngle) * 1.8;
      const py = y + Math.sin(vertexAngle) * 1.8;
      if (point === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,.76)";
  ctx.beginPath();
  ctx.ellipse(-3.2, -4.5, 2.4, 1.2, -.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function render(time) {
  drawStadium(time);
  drawPitch(time);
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
  const frequencies = { kickoff: [210, 390], shot: [115, 58], tackle: [150, 80], goal: [420, 760], whistle: [900, 680] };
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
  touchAxes.forEach((axis) => {
    axis.x = 0;
    axis.y = 0;
  });
  touchShooting.fill(false);
  touchTackling.fill(false);
  document.querySelectorAll(".is-active").forEach((button) => button.classList.remove("is-active"));
  document.querySelectorAll(".joystick-stick").forEach((stick) => {
    stick.style.transform = "translate(0, 0)";
  });
});

document.querySelectorAll(".joystick").forEach((joystick) => {
  const player = Number(joystick.dataset.player);
  const stick = joystick.querySelector(".joystick-stick");
  let pointerId;
  const move = (event) => {
    if (event.pointerId !== pointerId) return;
    const bounds = joystick.getBoundingClientRect();
    const radius = bounds.width * .34;
    const dx = event.clientX - (bounds.left + bounds.width / 2);
    const dy = event.clientY - (bounds.top + bounds.height / 2);
    const distance = Math.hypot(dx, dy);
    const scale = distance > radius ? radius / distance : 1;
    const x = dx * scale;
    const y = dy * scale;
    touchAxes[player].x = Math.abs(x) < radius * .12 ? 0 : x / radius;
    touchAxes[player].y = Math.abs(y) < radius * .12 ? 0 : y / radius;
    stick.style.transform = `translate(${x}px, ${y}px)`;
  };
  const release = (event) => {
    if (event.pointerId !== pointerId) return;
    pointerId = undefined;
    touchAxes[player].x = 0;
    touchAxes[player].y = 0;
    stick.style.transform = "translate(0, 0)";
    joystick.classList.remove("is-active");
  };
  joystick.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    pointerId = event.pointerId;
    joystick.setPointerCapture(pointerId);
    joystick.classList.add("is-active");
    move(event);
  });
  joystick.addEventListener("pointermove", move);
  joystick.addEventListener("pointerup", release);
  joystick.addEventListener("pointercancel", release);
  joystick.addEventListener("lostpointercapture", release);
});

document.querySelectorAll(".shoot-button, .tackle-button").forEach((button) => {
  const player = Number(button.dataset.player);
  const isTackle = button.classList.contains("tackle-button");
  const release = (event) => {
    event.preventDefault();
    if (isTackle) touchTackling[player] = false;
    else touchShooting[player] = false;
    button.classList.remove("is-active");
  };
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    if (isTackle) touchTackling[player] = true;
    else touchShooting[player] = true;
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
