const TILE_SIZE = 60;
const GRID_COLS = 12;
const GRID_ROWS = 12;
const TOTAL_LEVELS = 10;
const TOTAL_LIVES = 5;

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const levelDisplay = document.getElementById("levelDisplay");
const livesContainer = document.getElementById("livesContainer");
const statusText = document.getElementById("statusText");
const visitorRing = document.getElementById("visitorRing");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");
const overlayButton = document.getElementById("overlayButton");

// ---- Asset loading ----
function loadImage(path) {
  const img = new Image();
  img.src = path;
  return img;
}

const assets = {
  punchIdle: loadImage("assets/Punch_idle_standing.png"),
  punchWalk: loadImage("assets/Punch_walking_animation.png"),
  punchHit: loadImage("assets/Punch_damaged_animation.png"),
  punchVictory: loadImage("assets/Punch_victory_pose_with_plush_toy.png"),
  enemy: loadImage("assets/Adult_monkeys_walking_enemy.png"),
  rock: loadImage("assets/Rocks_obstacle.png"),
  plush: loadImage("assets/Plush_toy.png"),
};

// ---- Maze layout (shared base) ----
// 1 = wall/cage, 0 = path
const baseGrid = [
  "111111111111",
  "100010001001",
  "101010101001",
  "101000101001",
  "101111101001",
  "100001001001",
  "101101101001",
  "101001001001",
  "101001111101",
  "101000000001",
  "101111111001",
  "111111111111",
].map((row) => row.split("").map((c) => (c === "1" ? 1 : 0)));

// Level configs: start, plush, rocks, enemies (axis, range in tiles)
// We reuse the same grid but increase obstacles and move plush each level.
const levelConfigs = [
  {
    start: { x: 1, y: 9 },
    plush: { x: 10, y: 1 },
    rocks: [{ x: 4, y: 5 }, { x: 6, y: 9 }],
    enemies: [
      { x: 3, y: 2, axis: "v", range: 3 },
      { x: 8, y: 7, axis: "h", range: 3 },
    ],
  },
  {
    start: { x: 1, y: 9 },
    plush: { x: 9, y: 3 },
    rocks: [
      { x: 4, y: 5 },
      { x: 6, y: 9 },
      { x: 3, y: 7 },
    ],
    enemies: [
      { x: 3, y: 2, axis: "v", range: 3 },
      { x: 8, y: 7, axis: "h", range: 3 },
      { x: 5, y: 4, axis: "v", range: 2 },
    ],
  },
  {
    start: { x: 1, y: 9 },
    plush: { x: 9, y: 8 },
    rocks: [
      { x: 4, y: 5 },
      { x: 6, y: 9 },
      { x: 3, y: 7 },
      { x: 8, y: 4 },
    ],
    enemies: [
      { x: 3, y: 2, axis: "v", range: 3 },
      { x: 8, y: 7, axis: "h", range: 3 },
      { x: 5, y: 4, axis: "v", range: 2 },
      { x: 9, y: 5, axis: "v", range: 3 },
    ],
  },
  {
    start: { x: 1, y: 9 },
    plush: { x: 2, y: 2 },
    rocks: [
      { x: 4, y: 5 },
      { x: 6, y: 9 },
      { x: 3, y: 7 },
      { x: 8, y: 4 },
      { x: 9, y: 8 },
    ],
    enemies: [
      { x: 3, y: 2, axis: "v", range: 3 },
      { x: 8, y: 7, axis: "h", range: 3 },
      { x: 5, y: 4, axis: "v", range: 2 },
      { x: 9, y: 5, axis: "v", range: 3 },
      { x: 6, y: 2, axis: "h", range: 4 },
    ],
  },
];

// Add further levels up to 10 by reusing and extending configurations
while (levelConfigs.length < TOTAL_LEVELS) {
  const idx = levelConfigs.length;
  const difficultyBoost = Math.min(idx, 5);
  const base = levelConfigs[levelConfigs.length - 1];
  const plushVariants = [
    { x: 9, y: 1 },
    { x: 9, y: 10 },
    { x: 2, y: 8 },
    { x: 2, y: 3 },
    { x: 10, y: 6 },
  ];
  const plush = plushVariants[idx % plushVariants.length];

  const extraRocks = [];
  const extraEnemies = [];

  if (difficultyBoost >= 1) extraRocks.push({ x: 5, y: 6 });
  if (difficultyBoost >= 2) extraRocks.push({ x: 7, y: 3 });
  if (difficultyBoost >= 3) extraRocks.push({ x: 8, y: 8 });
  if (difficultyBoost >= 4) extraRocks.push({ x: 3, y: 4 });
  if (difficultyBoost >= 5) extraRocks.push({ x: 6, y: 6 });

  if (difficultyBoost >= 1)
    extraEnemies.push({ x: 4, y: 8, axis: "h", range: 3 });
  if (difficultyBoost >= 2)
    extraEnemies.push({ x: 7, y: 3, axis: "v", range: 3 });
  if (difficultyBoost >= 3)
    extraEnemies.push({ x: 9, y: 7, axis: "h", range: 2 });
  if (difficultyBoost >= 4)
    extraEnemies.push({ x: 2, y: 6, axis: "v", range: 3 });
  if (difficultyBoost >= 5)
    extraEnemies.push({ x: 10, y: 4, axis: "h", range: 3 });

  levelConfigs.push({
    start: { ...base.start },
    plush,
    rocks: [...base.rocks, ...extraRocks].slice(0, 5),
    enemies: [...base.enemies, ...extraEnemies].slice(0, 5),
  });
}

// ---- Game state ----
let currentLevelIndex = 0;
let livesRemaining = TOTAL_LIVES;

const player = {
  x: 1,
  y: 9,
  px: 0,
  py: 0,
  isMoving: false,
  moveFrom: { x: 1, y: 9 },
  moveTo: { x: 1, y: 9 },
  moveProgress: 0,
  facing: { x: 1, y: 0 },
  state: "idle", // idle, walk, hit, victory
};

let enemies = [];
let rocks = [];
let plush = { x: 10, y: 1 };

let gameState = "playing"; // playing, victoryPause, gameOver, finishedAll
let invulnerableTimer = 0;
let victoryTimer = 0;
let animationTime = 0;

// ---- Helpers ----
function tileToPixel(x, y) {
  return { px: x * TILE_SIZE, py: y * TILE_SIZE };
}

function isWall(x, y) {
  if (x < 0 || x >= GRID_COLS || y < 0 || y >= GRID_ROWS) return true;
  return baseGrid[y][x] === 1;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function updateHud() {
  levelDisplay.textContent = `${currentLevelIndex + 1} / ${TOTAL_LEVELS}`;
  livesContainer.innerHTML = "";
  for (let i = 0; i < TOTAL_LIVES; i++) {
    const span = document.createElement("span");
    span.className = "life-icon" + (i < livesRemaining ? "" : " lost");
    livesContainer.appendChild(span);
  }
}

function setStatus(text) {
  statusText.textContent = text;
}

// ---- Level management ----
function loadLevel(index) {
  const cfg = levelConfigs[index];
  player.x = cfg.start.x;
  player.y = cfg.start.y;
  const { px, py } = tileToPixel(player.x, player.y);
  player.px = px;
  player.py = py;
  player.moveFrom = { x: player.x, y: player.y };
  player.moveTo = { x: player.x, y: player.y };
  player.moveProgress = 0;
  player.isMoving = false;
  player.state = "idle";

  plush = { ...cfg.plush };
  rocks = cfg.rocks.map((r) => ({ ...r }));

  enemies = cfg.enemies.map((e, i) => ({
    ...e,
    offset: 0,
    dir: 1,
    phase: i * 0.6,
  }));

  gameState = "playing";
  invulnerableTimer = 0;
  victoryTimer = 0;
  visitorRing.classList.remove("visible");

  updateHud();
  setStatus("Reach the plush toy!");
}

function damagePlayer() {
  if (invulnerableTimer > 0 || gameState !== "playing") return;
  livesRemaining = Math.max(0, livesRemaining - 1);
  invulnerableTimer = 1.1;
  player.state = "hit";
  const cfg = levelConfigs[currentLevelIndex];
  player.x = cfg.start.x;
  player.y = cfg.start.y;
  const { px, py } = tileToPixel(player.x, player.y);
  player.px = px;
  player.py = py;
  player.moveFrom = { x: player.x, y: player.y };
  player.moveTo = { x: player.x, y: player.y };
  player.isMoving = false;

  updateHud();
  setStatus("Ouch! Punch got hurt.");

  if (livesRemaining <= 0) {
    gameState = "gameOver";
    setTimeout(() => {
      showOverlay(
        "Game Over",
        "Punch ran out of lives. Do you want to help him try again?"
      );
    }, 400);
  }
}

function reachPlush() {
  if (gameState !== "playing") return;
  gameState = "victoryPause";
  victoryTimer = 2.0;
  player.state = "victory";
  visitorRing.classList.add("visible");
  setStatus("Punch found his orangutan plush!");
}

function advanceLevel() {
  if (currentLevelIndex + 1 >= TOTAL_LEVELS) {
    gameState = "finishedAll";
    showOverlay(
      "All Levels Complete!",
      "Punch reached his plush toy in all 10 enclosures. Amazing job!"
    );
    return;
  }
  currentLevelIndex += 1;
  loadLevel(currentLevelIndex);
}

function resetGame() {
  currentLevelIndex = 0;
  livesRemaining = TOTAL_LIVES;
  hideOverlay();
  loadLevel(currentLevelIndex);
}

// ---- Overlay ----
function showOverlay(title, message) {
  overlayTitle.textContent = title;
  overlayMessage.textContent = message;
  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
}

overlayButton.addEventListener("click", () => {
  resetGame();
});

// ---- Input ----
const keyState = {
  up: false,
  down: false,
  left: false,
  right: false,
};

function handleMoveInput(dx, dy) {
  if (gameState !== "playing") return;
  if (player.isMoving) return;

  const targetX = player.x + dx;
  const targetY = player.y + dy;

  if (isWall(targetX, targetY)) return;

  player.moveFrom = { x: player.x, y: player.y };
  player.moveTo = { x: targetX, y: targetY };
  player.isMoving = true;
  player.moveProgress = 0;
  player.facing = { x: dx, y: dy };
  player.state = "walk";
}

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
    e.preventDefault();
    handleMoveInput(0, -1);
  } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
    e.preventDefault();
    handleMoveInput(0, 1);
  } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
    e.preventDefault();
    handleMoveInput(-1, 0);
  } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
    e.preventDefault();
    handleMoveInput(1, 0);
  }
});

// ---- Update ----
function update(dt) {
  if (gameState === "victoryPause") {
    victoryTimer -= dt;
    if (victoryTimer <= 0) {
      advanceLevel();
    }
  }

  if (gameState !== "playing" && gameState !== "victoryPause") {
    return;
  }

  animationTime += dt;

  if (invulnerableTimer > 0) {
    invulnerableTimer -= dt;
    if (invulnerableTimer <= 0 && player.state === "hit") {
      player.state = "idle";
    }
  }

  // Player movement tween
  if (player.isMoving) {
    const speedTilesPerSecond = 4;
    player.moveProgress += dt * speedTilesPerSecond;
    if (player.moveProgress >= 1) {
      player.moveProgress = 1;
      player.isMoving = false;
      player.x = player.moveTo.x;
      player.y = player.moveTo.y;
      player.moveFrom = { ...player.moveTo };
      if (player.state === "walk") {
        player.state = "idle";
      }
    }
    const t = player.moveProgress;
    const fromPix = tileToPixel(player.moveFrom.x, player.moveFrom.y);
    const toPix = tileToPixel(player.moveTo.x, player.moveTo.y);
    player.px = fromPix.px + (toPix.px - fromPix.px) * t;
    player.py = fromPix.py + (toPix.py - fromPix.py) * t;
  } else {
    const { px, py } = tileToPixel(player.x, player.y);
    player.px = px;
    player.py = py;
  }

  // Enemies move back and forth along axis
  const enemySpeedBase = 2.2 + currentLevelIndex * 0.15;
  enemies.forEach((e) => {
    e.offset += e.dir * enemySpeedBase * dt;
    if (e.offset > e.range) {
      e.offset = e.range;
      e.dir *= -1;
    } else if (e.offset < 0) {
      e.offset = 0;
      e.dir *= -1;
    }
  });

  // Collision detection (only while playing)
  if (gameState === "playing") {
    const playerHitBoxSize = TILE_SIZE * 0.7;
    const phx = player.px + (TILE_SIZE - playerHitBoxSize) / 2;
    const phy = player.py + (TILE_SIZE - playerHitBoxSize) / 2;

    // Rocks
    for (const r of rocks) {
      const { px: rx, py: ry } = tileToPixel(r.x, r.y);
      if (
        rectsOverlap(
          phx,
          phy,
          playerHitBoxSize,
          playerHitBoxSize,
          rx + TILE_SIZE * 0.1,
          ry + TILE_SIZE * 0.1,
          TILE_SIZE * 0.8,
          TILE_SIZE * 0.8
        )
      ) {
        damagePlayer();
        break;
      }
    }

    // Enemies
    for (const e of enemies) {
      let ex = e.x;
      let ey = e.y;
      if (e.axis === "h") {
        ex = e.x + e.offset * e.dir;
      } else {
        ey = e.y + e.offset * e.dir;
      }
      const { px: enx, py: eny } = tileToPixel(ex, ey);
      const enemySize = TILE_SIZE * 0.8;
      if (
        rectsOverlap(
          phx,
          phy,
          playerHitBoxSize,
          playerHitBoxSize,
          enx + (TILE_SIZE - enemySize) / 2,
          eny + (TILE_SIZE - enemySize) / 2,
          enemySize,
          enemySize
        )
      ) {
        damagePlayer();
        break;
      }
    }

    // Plush pickup
    const { px: gpx, py: gpy } = tileToPixel(plush.x, plush.y);
    if (
      rectsOverlap(
        phx,
        phy,
        playerHitBoxSize,
        playerHitBoxSize,
        gpx + TILE_SIZE * 0.15,
        gpy + TILE_SIZE * 0.15,
        TILE_SIZE * 0.7,
        TILE_SIZE * 0.7
      )
    ) {
      reachPlush();
    }
  }
}

// ---- Render ----
function drawGridAndWalls() {
  ctx.save();

  // Ground tiles
  for (let y = 0; y < GRID_ROWS; y++) {
    for (let x = 0; x < GRID_COLS; x++) {
      const { px, py } = tileToPixel(x, y);
      if (baseGrid[y][x] === 1) {
        // Cage walls
        ctx.fillStyle = "#2b1b0b";
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = "#c18b4a";
        ctx.lineWidth = 4;
        ctx.strokeRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 8);

        ctx.strokeStyle = "rgba(235, 222, 193, 0.7)";
        ctx.lineWidth = 2;
        const bars = 3;
        for (let i = 1; i <= bars; i++) {
          const bx = px + (i * TILE_SIZE) / (bars + 1);
          ctx.beginPath();
          ctx.moveTo(bx, py + 6);
          ctx.lineTo(bx, py + TILE_SIZE - 6);
          ctx.stroke();
        }
      } else {
        // Path
        const grassHue = 110 + Math.sin((x + y) * 0.7) * 8;
        ctx.fillStyle = `hsl(${grassHue}, 40%, 24%)`;
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  // Subtle grid lines
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= GRID_COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(x * TILE_SIZE, 0);
    ctx.lineTo(x * TILE_SIZE, GRID_ROWS * TILE_SIZE);
    ctx.stroke();
  }
  for (let y = 0; y <= GRID_ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * TILE_SIZE);
    ctx.lineTo(GRID_COLS * TILE_SIZE, y * TILE_SIZE);
    ctx.stroke();
  }

  ctx.restore();
}

function drawImageWithTilt(img, x, y, size, tiltDeg) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGridAndWalls();

  const tiltAmplitude =
    currentLevelIndex === TOTAL_LEVELS - 1 ? 40 : 25 + currentLevelIndex * 2;

  // Rocks
  rocks.forEach((r) => {
    const { px, py } = tileToPixel(r.x, r.y);
    const size = TILE_SIZE * 0.95;
    if (assets.rock.complete) {
      ctx.drawImage(
        assets.rock,
        px + (TILE_SIZE - size) / 2,
        py + (TILE_SIZE - size) / 2,
        size,
        size
      );
    } else {
      ctx.fillStyle = "#8e7a5a";
      ctx.beginPath();
      ctx.ellipse(
        px + TILE_SIZE / 2,
        py + TILE_SIZE / 2 + 4,
        TILE_SIZE / 2.4,
        TILE_SIZE / 3,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  });

  // Plush (hidden during victory pause to "disappear")
  if (gameState !== "victoryPause" && gameState !== "finishedAll") {
    const { px, py } = tileToPixel(plush.x, plush.y);
    const size = TILE_SIZE * 0.85;
    if (assets.plush.complete) {
      ctx.drawImage(
        assets.plush,
        px + (TILE_SIZE - size) / 2,
        py + (TILE_SIZE - size) / 2,
        size,
        size
      );
    } else {
      ctx.fillStyle = "#c96a3d";
      ctx.fillRect(
        px + TILE_SIZE * 0.2,
        py + TILE_SIZE * 0.2,
        TILE_SIZE * 0.6,
        TILE_SIZE * 0.6
      );
    }
  }

  // Enemies
  enemies.forEach((e) => {
    let ex = e.x;
    let ey = e.y;
    if (e.axis === "h") {
      ex = e.x + e.offset * e.dir;
    } else {
      ey = e.y + e.offset * e.dir;
    }
    const { px, py } = tileToPixel(ex, ey);
    const size = TILE_SIZE * 0.9;
    const angle =
      Math.sin(animationTime * 4 + e.phase) * tiltAmplitude * (e.dir >= 0 ? 1 : -1);

    if (assets.enemy.complete) {
      drawImageWithTilt(assets.enemy, px + (TILE_SIZE - size) / 2, py, size, angle);
    } else {
      ctx.fillStyle = "#5a4b42";
      ctx.beginPath();
      ctx.arc(
        px + TILE_SIZE / 2,
        py + TILE_SIZE / 2,
        TILE_SIZE * 0.35,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  });

  // Player
  let img = assets.punchIdle;
  if (player.state === "walk") img = assets.punchWalk;
  else if (player.state === "hit") img = assets.punchHit;
  else if (player.state === "victory") img = assets.punchVictory;

  const pSize = TILE_SIZE * 0.9;
  let pTilt = 0;
  if (player.state === "walk") {
    pTilt = Math.sin(animationTime * 5) * tiltAmplitude;
  } else if (player.state === "victory") {
    pTilt = Math.sin(animationTime * 3) * (tiltAmplitude * 0.4);
  }

  if (img && img.complete) {
    drawImageWithTilt(
      img,
      player.px + (TILE_SIZE - pSize) / 2,
      player.py + (TILE_SIZE - pSize) / 2,
      pSize,
      pTilt
    );
  } else {
    ctx.fillStyle = "#ffcc66";
    ctx.beginPath();
    ctx.arc(
      player.px + TILE_SIZE / 2,
      player.py + TILE_SIZE / 2,
      TILE_SIZE * 0.3,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

// ---- Main loop ----
let lastTimestamp = 0;
function loop(timestamp) {
  const dt = (timestamp - lastTimestamp) / 1000 || 0;
  lastTimestamp = timestamp;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

// ---- Init ----
loadLevel(currentLevelIndex);
requestAnimationFrame(loop);

