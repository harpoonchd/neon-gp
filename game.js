const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const speedSlider = document.querySelector("#speed");
const speedValue = document.querySelector("#speed-value");
const gravitySlider = document.querySelector("#gravity");
const gravityValue = document.querySelector("#gravity-value");
const jumpSlider = document.querySelector("#jump");
const jumpValue = document.querySelector("#jump-value");
const frictionSlider = document.querySelector("#friction");
const frictionValue = document.querySelector("#friction-value");
const horizontalLandmarkToggle = document.querySelector("#show-horizontal-landmarks");
const verticalLandmarkToggle = document.querySelector("#show-vertical-landmarks");
const characterSelect = document.querySelector("#character-select");
const store = window.CharacterStore;
const characters = store.loadCharacters();
let hero =
  characters.find((character) => character.id === store.getSelectedId()) || characters[0];
const heroPixelSize = 2;
const heroWidth = store.width * heroPixelSize;
const heroHeight = store.height * heroPixelSize;

const groundY = canvas.height - 40;
let speed = Number(speedSlider.value);
let gravity = Number(gravitySlider.value);
let jumpSpeed = Number(jumpSlider.value);
let friction = Number(frictionSlider.value);
const landmarkSpacing = 500;
const verticalLandmarkSpacing = 50;
const cloudSpacing = 320;
const landmarkColors = ["#9b3324", "#1d4e89", "#385e1e", "#5b3474"];

characters.forEach((character) => {
  const option = document.createElement("option");
  option.value = character.id;
  option.textContent = character.name;
  characterSelect.append(option);
});
characterSelect.value = hero.id;
store.setSelectedId(hero.id);

const player = {
  x: 40,
  y: groundY - heroHeight,
  velocityX: 0,
  velocityY: 0,
  grounded: true,
};
const keys = new Set();
let cameraX = 0;
let previousTime = 0;

speedSlider.addEventListener("input", () => {
  speed = Number(speedSlider.value);
  speedValue.textContent = `${speed} px/s`;
});
gravitySlider.addEventListener("input", () => {
  gravity = Number(gravitySlider.value);
  gravityValue.textContent = `${gravity} px/s²`;
});
jumpSlider.addEventListener("input", () => {
  jumpSpeed = Number(jumpSlider.value);
  jumpValue.textContent = `${jumpSpeed} px/s`;
});
frictionSlider.addEventListener("input", () => {
  friction = Number(frictionSlider.value);
  frictionValue.textContent = `${friction} px/s²`;
});
horizontalLandmarkToggle.addEventListener("change", draw);
verticalLandmarkToggle.addEventListener("change", draw);

function draw() {
  ctx.fillStyle = "#87c9e6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const firstCloud = Math.floor((cameraX * 0.5) / cloudSpacing);
  const lastCloud = Math.ceil((cameraX * 0.5 + canvas.width) / cloudSpacing);
  ctx.fillStyle = "#edf6f8";
  for (let index = firstCloud; index <= lastCloud; index++) {
    const x = Math.round(index * cloudSpacing + 40 - cameraX * 0.5);
    const y = 58 + Math.abs(index % 3) * 38;
    ctx.fillRect(x + 8, y + 8, 52, 14);
    ctx.fillRect(x + 20, y, 30, 16);
    ctx.fillRect(x + 42, y + 5, 26, 17);
  }

  const firstLandmark = Math.floor(cameraX / landmarkSpacing);
  const lastLandmark = Math.ceil((cameraX + canvas.width) / landmarkSpacing);
  if (horizontalLandmarkToggle.checked) {
    ctx.font = "16px monospace";
    ctx.textBaseline = "top";
    for (let index = firstLandmark; index <= lastLandmark; index++) {
      const position = index * landmarkSpacing;
      const x = Math.round(position - cameraX);
      ctx.fillStyle = landmarkColors[index % landmarkColors.length];
      ctx.fillText(`${position}px`, x + 4, 16);
      ctx.fillRect(x, 38, 1, 12);
    }
  }
  if (verticalLandmarkToggle.checked) {
    ctx.font = "16px monospace";
    const lastVerticalLandmark = Math.floor((canvas.height - 1) / verticalLandmarkSpacing);
    ctx.textBaseline = "bottom";
    for (let index = 0; index <= lastVerticalLandmark; index++) {
      const measurement = index * verticalLandmarkSpacing;
      const position = canvas.height - 1 - measurement;
      ctx.fillStyle = landmarkColors[index % landmarkColors.length];
      ctx.fillRect(0, position, 10, 1);
      ctx.fillText(`${measurement}px`, 14, position - 2);
    }
    ctx.textBaseline = "top";
  }

  ctx.fillStyle = "#4a505c";
  ctx.fillRect(0, groundY, canvas.width, canvas.height - groundY);

  for (let y = 0; y < store.height; y++) {
    for (let x = 0; x < store.width; x++) {
      const color = hero.pixels[y * store.width + x];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(
          player.x - cameraX + x * heroPixelSize,
          player.y + y * heroPixelSize,
          heroPixelSize,
          heroPixelSize,
        );
      }
    }
  }
}

function update(time) {
  const delta = Math.min((time - previousTime) / 1000, 0.03);
  previousTime = time;

  const direction =
    Number(keys.has("ArrowRight") || keys.has("d")) -
    Number(keys.has("ArrowLeft") || keys.has("a"));
  if (direction) {
    player.velocityX = direction * speed;
  } else {
    player.velocityX = Math.sign(player.velocityX) *
      Math.max(0, Math.abs(player.velocityX) - friction * delta);
  }
  player.x = Math.max(cameraX, player.x + player.velocityX * delta);
  if (player.x === cameraX && player.velocityX < 0) player.velocityX = 0;

  player.velocityY += gravity * delta;
  player.y += player.velocityY * delta;
  if (player.y + heroHeight >= groundY) {
    player.y = groundY - heroHeight;
    player.velocityY = 0;
    player.grounded = true;
  }

  cameraX = Math.max(cameraX, player.x - canvas.width / 2);
  draw();
  requestAnimationFrame(update);
}

window.addEventListener("keydown", (event) => {
  if (event.target?.matches?.("input, select, button, textarea, a, summary")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (["ArrowLeft", "ArrowRight", " "].includes(event.key)) {
    event.preventDefault();
  }
  keys.add(key);

  if (event.key === " " && !event.repeat && player.grounded) {
    player.velocityY = -jumpSpeed;
    player.grounded = false;
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
});

window.addEventListener("blur", () => keys.clear());
characterSelect.addEventListener("change", () => {
  hero = characters.find((character) => character.id === characterSelect.value) || characters[0];
  store.setSelectedId(hero.id);
  draw();
});
requestAnimationFrame((time) => {
  previousTime = time;
  update(time);
});
