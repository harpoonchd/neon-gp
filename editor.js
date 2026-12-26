const store = window.CharacterStore;
const grid = document.querySelector("#pixel-grid");
const ctx = grid.getContext("2d");
const characterList = document.querySelector("#character-list");
const nameInput = document.querySelector("#character-name");
const colorInput = document.querySelector("#paint-color");
const status = document.querySelector("#save-status");
const gridPosition = document.querySelector("#grid-position");
const undoButton = document.querySelector("#undo-pixels");
const toolButtons = {
  draw: document.querySelector("#tool-draw"),
  erase: document.querySelector("#tool-erase"),
  picker: document.querySelector("#tool-picker"),
  bucket: document.querySelector("#tool-bucket"),
  select: document.querySelector("#tool-select"),
};
const imageFileInput = document.querySelector("#image-file");
const imageViewport = document.querySelector("#image-viewport");
const imageStage = document.querySelector("#image-stage");
const imagePreview = document.querySelector("#image-preview");
const imageSelection = document.querySelector("#image-selection");
const imageResizeHandle = document.querySelector("#image-resize-handle");
const imageStatus = document.querySelector("#image-status");
const importImageButton = document.querySelector("#import-image");
const imageZoom = document.querySelector("#image-zoom");
const imageZoomValue = document.querySelector("#image-zoom-value");
const exactMode = document.querySelector("#exact-mode");
const scaledMode = document.querySelector("#scaled-mode");
const cropInputs = {
  x: document.querySelector("#crop-x"),
  y: document.querySelector("#crop-y"),
  width: document.querySelector("#crop-width"),
  height: document.querySelector("#crop-height"),
};

const CELL_SIZE = grid.width / store.width;
let characters = store.loadCharacters();
let activeCharacter = cloneCharacter(
  characters.find((character) => character.id === store.getSelectedId()) || characters[0],
);
let isNewCharacter = false;
let isDirty = false;
let activeTool = "draw";
let isPainting = false;
let strokeUndoRecorded = false;
let isGridFocused = false;
let selectedX = 0;
let selectedY = 0;
let selection = null;
let selectionDrag = null;
const undoStack = [];
const MAX_UNDO_STEPS = 100;
let imageObjectUrl = null;
let cropDragStart = null;
let cropDragMode = null;
let imageBaseScale = 1;
let selectionMode = "exact";

function cloneCharacter(character) {
  return { ...character, pixels: [...character.pixels] };
}

function renderCharacterList() {
  characterList.replaceChildren();
  characters.forEach((character) => {
    const option = document.createElement("option");
    option.value = character.id;
    option.textContent = character.name;
    characterList.append(option);
  });
  if (isNewCharacter) {
    const option = document.createElement("option");
    option.value = activeCharacter.id;
    option.textContent = `${activeCharacter.name} (new)`;
    characterList.append(option);
  }
  characterList.value = activeCharacter.id;
}

function renderGrid() {
  const visiblePixels =
    selectionDrag && selectionDrag.mode === "move"
      ? moveSelectionPixels(activeCharacter.pixels, selectionDrag.origin, selectionDrag.preview)
      : activeCharacter.pixels;
  ctx.fillStyle = "#20232b";
  ctx.fillRect(0, 0, grid.width, grid.height);
  for (let y = 0; y < store.height; y++) {
    for (let x = 0; x < store.width; x++) {
      const color = visiblePixels[y * store.width + x];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(
          x * CELL_SIZE + 1,
          y * CELL_SIZE + 1,
          CELL_SIZE - 2,
          CELL_SIZE - 2,
        );
      }
    }
  }
  ctx.strokeStyle = "#454a55";
  ctx.lineWidth = 1;
  for (let x = 0; x <= store.width; x++) {
    ctx.beginPath();
    ctx.moveTo(x * CELL_SIZE + 0.5, 0);
    ctx.lineTo(x * CELL_SIZE + 0.5, grid.height);
    ctx.stroke();
  }
  for (let y = 0; y <= store.height; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL_SIZE + 0.5);
    ctx.lineTo(grid.width, y * CELL_SIZE + 0.5);
    ctx.stroke();
  }
  if (isGridFocused) {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.strokeRect(
      selectedX * CELL_SIZE + 2,
      selectedY * CELL_SIZE + 2,
      CELL_SIZE - 4,
      CELL_SIZE - 4,
    );
  }
  if (selection) {
    ctx.strokeStyle = "#ffd54f";
    ctx.lineWidth = 3;
    ctx.strokeRect(
      selection.x * CELL_SIZE + 2,
      selection.y * CELL_SIZE + 2,
      selection.width * CELL_SIZE - 4,
      selection.height * CELL_SIZE - 4,
    );
  }
}

function setDirty() {
  isDirty = true;
  status.textContent = "Unsaved changes";
}

function updateUndoButton() {
  undoButton.disabled = undoStack.length === 0;
}

function resetUndo() {
  undoStack.length = 0;
  updateUndoButton();
}

function recordUndo() {
  undoStack.push([...activeCharacter.pixels]);
  if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
  updateUndoButton();
}

function undoPixels() {
  const previousPixels = undoStack.pop();
  if (!previousPixels) return;
  activeCharacter.pixels = previousPixels;
  setDirty();
  updateUndoButton();
  renderGrid();
}

function loadCharacter(character) {
  activeCharacter = cloneCharacter(character);
  isNewCharacter = false;
  isDirty = false;
  selection = null;
  selectionDrag = null;
  resetUndo();
  nameInput.value = activeCharacter.name;
  store.setSelectedId(activeCharacter.id);
  status.textContent = "Saved";
  renderCharacterList();
  renderGrid();
}

function confirmDiscard() {
  return !isDirty || window.confirm("Discard unsaved changes?");
}

function paint(event) {
  const { x, y } = gridPoint(event);
  if (x < 0 || x >= store.width || y < 0 || y >= store.height) return;

  paintCell(x, y);
}

function gridPoint(event, clampToGrid = false) {
  const bounds = grid.getBoundingClientRect();
  let x = Math.floor(((event.clientX - bounds.left) * grid.width) / bounds.width / CELL_SIZE);
  let y = Math.floor(((event.clientY - bounds.top) * grid.height) / bounds.height / CELL_SIZE);
  if (clampToGrid) {
    x = Math.max(0, Math.min(store.width - 1, x));
    y = Math.max(0, Math.min(store.height - 1, y));
  }
  return { x, y };
}

function paintCell(x, y) {
  selectedX = x;
  selectedY = y;
  gridPosition.textContent = `Selected pixel: row ${y + 1}, column ${x + 1}.`;
  const pixelIndex = y * store.width + x;
  const color = activeTool === "erase" ? null : colorInput.value;
  if (activeCharacter.pixels[pixelIndex] === color) {
    renderGrid();
    return false;
  }
  if (!isPainting || !strokeUndoRecorded) {
    recordUndo();
    if (isPainting) strokeUndoRecorded = true;
  }
  activeCharacter.pixels[pixelIndex] = color;
  setDirty();
  renderGrid();
  return true;
}

function transformPixels(transform) {
  replacePixels(transform(activeCharacter.pixels));
}

function replacePixels(nextPixels) {
  if (nextPixels.every((pixel, index) => pixel === activeCharacter.pixels[index])) return false;
  recordUndo();
  activeCharacter.pixels = nextPixels;
  setDirty();
  renderGrid();
  return true;
}

function setActiveTool(tool) {
  activeTool = tool;
  Object.entries(toolButtons).forEach(([name, button]) => {
    button.setAttribute("aria-pressed", String(name === tool));
  });
  if (tool !== "select") selection = null;
  grid.dataset.tool = tool;
  renderGrid();
}

function pickColor(x, y) {
  const color = activeCharacter.pixels[y * store.width + x];
  if (color) {
    colorInput.value = color;
    gridPosition.textContent = `Picked ${color} from row ${y + 1}, column ${x + 1}.`;
  } else {
    gridPosition.textContent = `That pixel is transparent; paint color unchanged.`;
  }
  setActiveTool("draw");
}

function bucketFill(x, y) {
  const pixels = activeCharacter.pixels;
  const start = y * store.width + x;
  const targetColor = pixels[start];
  const replacementColor = colorInput.value;
  if (targetColor === replacementColor) return;

  const visited = new Uint8Array(pixels.length);
  const pending = [start];
  const region = [];
  visited[start] = 1;
  while (pending.length) {
    const index = pending.pop();
    if (pixels[index] !== targetColor) continue;
    region.push(index);
    const cellX = index % store.width;
    const cellY = Math.floor(index / store.width);
    const neighbors = [];
    if (cellX > 0) neighbors.push(index - 1);
    if (cellX < store.width - 1) neighbors.push(index + 1);
    if (cellY > 0) neighbors.push(index - store.width);
    if (cellY < store.height - 1) neighbors.push(index + store.width);
    neighbors.forEach((neighbor) => {
      if (!visited[neighbor]) {
        visited[neighbor] = 1;
        pending.push(neighbor);
      }
    });
  }
  if (!region.length) return;
  recordUndo();
  region.forEach((index) => {
    pixels[index] = replacementColor;
  });
  setDirty();
  renderGrid();
}

function selectionContains(x, y) {
  return (
    selection &&
    x >= selection.x &&
    y >= selection.y &&
    x < selection.x + selection.width &&
    y < selection.y + selection.height
  );
}

function beginSelectionDrag(x, y, pointerId) {
  grid.setPointerCapture(pointerId);
  if (selectionContains(x, y)) {
    selectionDrag = {
      mode: "move",
      startX: x,
      startY: y,
      origin: { ...selection },
      preview: { ...selection },
    };
  } else {
    selectionDrag = { mode: "create", startX: x, startY: y };
    selection = { x, y, width: 1, height: 1 };
  }
  renderGrid();
}

function updateSelectionDrag(x, y) {
  if (!selectionDrag) return;
  if (selectionDrag.mode === "create") {
    selection = {
      x: Math.min(selectionDrag.startX, x),
      y: Math.min(selectionDrag.startY, y),
      width: Math.abs(x - selectionDrag.startX) + 1,
      height: Math.abs(y - selectionDrag.startY) + 1,
    };
  } else {
    const origin = selectionDrag.origin;
    const deltaX = Math.max(
      -origin.x,
      Math.min(store.width - origin.x - origin.width, x - selectionDrag.startX),
    );
    const deltaY = Math.max(
      -origin.y,
      Math.min(store.height - origin.y - origin.height, y - selectionDrag.startY),
    );
    selectionDrag.preview = {
      ...origin,
      x: origin.x + deltaX,
      y: origin.y + deltaY,
    };
    selection = selectionDrag.preview;
  }
  renderGrid();
}

function moveSelectionPixels(pixels, origin, destination) {
  const movedPixels = [...pixels];
  const selectedPixels = [];
  for (let y = 0; y < origin.height; y++) {
    for (let x = 0; x < origin.width; x++) {
      selectedPixels.push(pixels[(origin.y + y) * store.width + origin.x + x]);
      movedPixels[(origin.y + y) * store.width + origin.x + x] = null;
    }
  }
  for (let y = 0; y < origin.height; y++) {
    for (let x = 0; x < origin.width; x++) {
      const color = selectedPixels[y * origin.width + x];
      if (color) {
        movedPixels[(destination.y + y) * store.width + destination.x + x] = color;
      }
    }
  }
  return movedPixels;
}

function finishSelectionDrag() {
  if (!selectionDrag) return;
  const drag = selectionDrag;
  selectionDrag = null;
  if (drag.mode === "move") {
    const { origin, preview } = drag;
    const deltaX = preview.x - origin.x;
    const deltaY = preview.y - origin.y;
    if (deltaX || deltaY) {
      replacePixels(moveSelectionPixels(activeCharacter.pixels, origin, preview));
    }
  }
  gridPosition.textContent = `Selection: ${selection.width} columns by ${selection.height} rows.`;
  renderGrid();
}

function useToolAt(x, y) {
  if (activeTool === "draw" || activeTool === "erase") {
    paintCell(x, y);
  } else if (activeTool === "picker") {
    pickColor(x, y);
  } else if (activeTool === "bucket") {
    bucketFill(x, y);
  } else if (activeTool === "select") {
    selection = { x, y, width: 1, height: 1 };
    renderGrid();
  }
}

function selectionDimensions() {
  if (!imagePreview.naturalWidth || !imagePreview.naturalHeight) return null;
  if (selectionMode === "exact") {
    return {
      width: Math.min(store.width, imagePreview.naturalWidth),
      height: Math.min(store.height, imagePreview.naturalHeight),
    };
  }

  const maxScale = Math.floor(
    Math.min(imagePreview.naturalWidth / 3, imagePreview.naturalHeight / 5),
  );
  if (maxScale < 1) return null;
  const requestedScale = Math.round((Number(cropInputs.width.value) || store.width) / 3);
  const scale = Math.max(1, Math.min(maxScale, requestedScale));
  return { width: scale * 3, height: scale * 5 };
}

function readCrop() {
  const dimensions = selectionDimensions();
  if (!dimensions) return null;
  const { width, height } = dimensions;
  const x = Math.max(
    0,
    Math.min(imagePreview.naturalWidth - width, Math.floor(Number(cropInputs.x.value) || 0)),
  );
  const y = Math.max(
    0,
    Math.min(imagePreview.naturalHeight - height, Math.floor(Number(cropInputs.y.value) || 0)),
  );
  return { x, y, width, height };
}

function maxScaledUnits() {
  return Math.floor(
    Math.min(imagePreview.naturalWidth / 3, imagePreview.naturalHeight / 5),
  );
}

function configureModeFields() {
  cropInputs.width.readOnly = selectionMode === "exact";
  cropInputs.width.min = selectionMode === "scaled" ? "3" : "1";
  cropInputs.width.step = selectionMode === "scaled" ? "3" : "1";
  cropInputs.height.readOnly = true;
}

function setCrop(x, y) {
  const dimensions = selectionDimensions();
  if (!dimensions) return;
  const { width, height } = dimensions;
  x = Math.max(0, Math.min(imagePreview.naturalWidth - width, Math.floor(x)));
  y = Math.max(0, Math.min(imagePreview.naturalHeight - height, Math.floor(y)));
  cropInputs.x.value = String(x);
  cropInputs.y.value = String(y);
  cropInputs.width.value = String(width);
  cropInputs.height.value = String(height);
  updateCropSelection();
}

function updateCropSelection() {
  const crop = readCrop();
  if (!crop) return;
  const bounds = imagePreview.getBoundingClientRect();
  const scaleX = bounds.width / imagePreview.naturalWidth;
  const scaleY = bounds.height / imagePreview.naturalHeight;
  const left = crop.x * scaleX;
  const top = crop.y * scaleY;
  const width = crop.width * scaleX;
  const height = crop.height * scaleY;
  imageSelection.style.left = `${left}px`;
  imageSelection.style.top = `${top}px`;
  imageSelection.style.width = `${width}px`;
  imageSelection.style.height = `${height}px`;
  imageResizeHandle.hidden = selectionMode !== "scaled";
  imageResizeHandle.style.left = `${left + width - 7}px`;
  imageResizeHandle.style.top = `${top + height - 7}px`;
}

function updatePreviewZoom(keepSelectionVisible = true) {
  if (!imagePreview.naturalWidth || !imagePreview.naturalHeight) return;
  const zoom = Number(imageZoom.value);
  imagePreview.style.width = `${Math.max(1, imagePreview.naturalWidth * imageBaseScale * zoom)}px`;
  imagePreview.style.height = `${Math.max(1, imagePreview.naturalHeight * imageBaseScale * zoom)}px`;
  imageZoomValue.textContent = `${zoom}×`;
  updateCropSelection();

  if (keepSelectionVisible) {
    const crop = readCrop();
    const bounds = imagePreview.getBoundingClientRect();
    const scaleX = bounds.width / imagePreview.naturalWidth;
    const scaleY = bounds.height / imagePreview.naturalHeight;
    imageViewport.scrollLeft = Math.max(
      0,
      (crop.x + crop.width / 2) * scaleX - imageViewport.clientWidth / 2,
    );
    imageViewport.scrollTop = Math.max(
      0,
      (crop.y + crop.height / 2) * scaleY - imageViewport.clientHeight / 2,
    );
  }
}

function normalizeCropFields() {
  const crop = readCrop();
  if (!crop) return;
  setCrop(crop.x, crop.y);
  updatePreviewZoom();
}

function changeSelectionMode() {
  const previous = readCrop();
  selectionMode = scaledMode.checked ? "scaled" : "exact";
  configureModeFields();
  if (!imagePreview.naturalWidth || !imagePreview.naturalHeight) return;

  const maxUnits = maxScaledUnits();
  if (selectionMode === "scaled" && maxUnits < 1) {
    selectionMode = "exact";
    exactMode.checked = true;
    scaledMode.checked = false;
    imageStatus.textContent = "This image is too small for a 12:20 crop. Use actual-pixels mode.";
  }
  configureModeFields();

  if (selectionMode === "scaled") {
    cropInputs.width.value = String(Math.min(store.width, maxUnits * 3));
    cropInputs.width.max = String(maxUnits * 3);
  } else {
    cropInputs.width.max = String(Math.min(store.width, imagePreview.naturalWidth));
  }

  const dimensions = selectionDimensions();
  cropInputs.x.max = String(imagePreview.naturalWidth - dimensions.width);
  cropInputs.y.max = String(imagePreview.naturalHeight - dimensions.height);
  cropInputs.height.max = String(dimensions.height);
  const centerX = previous ? previous.x + previous.width / 2 : imagePreview.naturalWidth / 2;
  const centerY = previous ? previous.y + previous.height / 2 : imagePreview.naturalHeight / 2;
  setCrop(centerX - dimensions.width / 2, centerY - dimensions.height / 2);
  updatePreviewZoom();
  imageStatus.textContent =
    selectionMode === "scaled"
      ? "Scaled mode blends the selected region into the 12 by 20 sprite."
      : "Actual-pixels mode keeps source pixels and pads smaller images with transparency.";
}

function imageSourcePoint(event) {
  const bounds = imagePreview.getBoundingClientRect();
  const pixelX = Math.floor(((event.clientX - bounds.left) * imagePreview.naturalWidth) / bounds.width);
  const pixelY = Math.floor(((event.clientY - bounds.top) * imagePreview.naturalHeight) / bounds.height);
  return {
    x: Math.max(0, Math.min(imagePreview.naturalWidth, pixelX)),
    y: Math.max(0, Math.min(imagePreview.naturalHeight, pixelY)),
  };
}

function imagePoint(event) {
  const dimensions = selectionDimensions();
  if (!dimensions) return { x: 0, y: 0 };
  const { width: cropWidth, height: cropHeight } = dimensions;
  const { x: pixelX, y: pixelY } = imageSourcePoint(event);
  return {
    x: Math.max(0, Math.min(imagePreview.naturalWidth - cropWidth, pixelX - Math.floor(cropWidth / 2))),
    y: Math.max(0, Math.min(imagePreview.naturalHeight - cropHeight, pixelY - Math.floor(cropHeight / 2))),
  };
}

function beginCropDrag(event) {
  if (!imagePreview.naturalWidth || !imagePreview.naturalHeight) return;
  event.preventDefault();
  const crop = readCrop();
  const bounds = imagePreview.getBoundingClientRect();
  const right = bounds.left + ((crop.x + crop.width) * bounds.width) / imagePreview.naturalWidth;
  const bottom = bounds.top + ((crop.y + crop.height) * bounds.height) / imagePreview.naturalHeight;
  const isResize =
    selectionMode === "scaled" &&
    (event.target === imageResizeHandle ||
      (Math.abs(event.clientX - right) <= 14 && Math.abs(event.clientY - bottom) <= 14));
  imageStage.setPointerCapture(event.pointerId);
  if (isResize) {
    cropDragMode = "resize";
    cropDragStart = {
      x: crop.x,
      y: crop.y,
      width: crop.width,
      height: crop.height,
      handleX: crop.x + crop.width,
      handleY: crop.y + crop.height,
      scale: crop.width / 3,
    };
    return;
  }

  cropDragMode = "move";
  cropDragStart = imagePoint(event);
  setCrop(cropDragStart.x, cropDragStart.y);
}

function continueCropDrag(event) {
  if (!cropDragMode || !cropDragStart) return;
  if (cropDragMode === "move") {
    const point = imagePoint(event);
    setCrop(point.x, point.y);
    return;
  }

  const point = imageSourcePoint(event);
  const deltaX = point.x - cropDragStart.handleX;
  const deltaY = point.y - cropDragStart.handleY;
  const horizontalScaleChange = deltaX / 3;
  const verticalScaleChange = deltaY / 5;
  const scaleChange =
    Math.abs(horizontalScaleChange) >= Math.abs(verticalScaleChange)
      ? horizontalScaleChange
      : verticalScaleChange;
  const maximumScale = Math.floor(
    Math.min(
      (imagePreview.naturalWidth - cropDragStart.x) / 3,
      (imagePreview.naturalHeight - cropDragStart.y) / 5,
    ),
  );
  const scale = Math.max(
    1,
    Math.min(maximumScale, cropDragStart.scale + Math.round(scaleChange)),
  );
  cropInputs.width.value = String(scale * 3);
  setCrop(cropDragStart.x, cropDragStart.y);
  imageStatus.textContent = `Scaled selection: ${scale * 3} by ${scale * 5} source pixels; output ${store.width} by ${store.height}.`;
}

function endCropDrag() {
  cropDragMode = null;
  cropDragStart = null;
}

function flipHorizontal(pixels) {
  const flipped = Array(pixels.length);
  for (let y = 0; y < store.height; y++) {
    for (let x = 0; x < store.width; x++) {
      flipped[y * store.width + x] = pixels[y * store.width + store.width - 1 - x];
    }
  }
  return flipped;
}

function flipVertical(pixels) {
  const flipped = Array(pixels.length);
  for (let y = 0; y < store.height; y++) {
    for (let x = 0; x < store.width; x++) {
      flipped[y * store.width + x] = pixels[(store.height - 1 - y) * store.width + x];
    }
  }
  return flipped;
}

function invertColors(pixels) {
  return pixels.map((color) => {
    if (!color) return null;
    const inverted = 0xffffff ^ Number.parseInt(color.slice(1), 16);
    return `#${inverted.toString(16).padStart(6, "0")}`;
  });
}

function importImageRegion() {
  const crop = readCrop();
  if (!crop) return;

  const isScaled = selectionMode === "scaled";
  const destinationWidth = isScaled ? store.width : crop.width;
  const destinationHeight = isScaled ? store.height : crop.height;
  const target = document.createElement("canvas");
  target.width = store.width;
  target.height = store.height;
  const targetContext = target.getContext("2d");
  targetContext.clearRect(0, 0, target.width, target.height);
  targetContext.imageSmoothingEnabled = isScaled;
  if (isScaled) targetContext.imageSmoothingQuality = "high";
  targetContext.drawImage(
    imagePreview,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    Math.floor((store.width - destinationWidth) / 2),
    Math.floor((store.height - destinationHeight) / 2),
    destinationWidth,
    destinationHeight,
  );

  const rgba = targetContext.getImageData(0, 0, target.width, target.height).data;
  const importedPixels = [];
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) {
      importedPixels.push(null);
    } else {
      importedPixels.push(
        `#${[rgba[i], rgba[i + 1], rgba[i + 2]]
          .map((channel) => channel.toString(16).padStart(2, "0"))
          .join("")}`,
      );
    }
  }
  replacePixels(importedPixels);
  const operation = isScaled
    ? `Resampled ${crop.width} by ${crop.height} source pixels to ${store.width} by ${store.height}.`
    : `Imported ${crop.width} by ${crop.height} source pixels.`;
  imageStatus.textContent = `${operation} Save the character to keep the changes.`;
}

function saveCharacter() {
  const name = nameInput.value.trim();
  if (!name) {
    status.textContent = "Enter a name before saving.";
    nameInput.focus();
    return;
  }

  activeCharacter.name = name;
  if (isNewCharacter) {
    characters.push(cloneCharacter(activeCharacter));
    isNewCharacter = false;
  } else {
    const index = characters.findIndex((character) => character.id === activeCharacter.id);
    characters[index] = cloneCharacter(activeCharacter);
  }
  store.saveCharacters(characters);
  store.setSelectedId(activeCharacter.id);
  isDirty = false;
  status.textContent = "Saved";
  renderCharacterList();
}

function deleteCharacter() {
  if (isNewCharacter) {
    if (!confirmDiscard()) return;
    loadCharacter(characters[0]);
    return;
  }
  if (characters.length === 1) {
    status.textContent = "Keep at least one saved character.";
    return;
  }
  if (!window.confirm(`Delete ${activeCharacter.name}?`)) return;

  characters = characters.filter((character) => character.id !== activeCharacter.id);
  store.saveCharacters(characters);
  loadCharacter(characters[0]);
}

characterList.addEventListener("change", () => {
  if (!confirmDiscard()) {
    characterList.value = activeCharacter.id;
    return;
  }
  const character = characters.find((item) => item.id === characterList.value);
  if (character) loadCharacter(character);
});

document.querySelector("#new-character").addEventListener("click", () => {
  if (!confirmDiscard()) return;
  const names = characters.map((character) => character.name);
  activeCharacter = store.makeBlankCharacter(names);
  isNewCharacter = true;
  isDirty = true;
  selection = null;
  selectionDrag = null;
  resetUndo();
  nameInput.value = activeCharacter.name;
  status.textContent = "New character. Save to add it to your library.";
  renderCharacterList();
  renderGrid();
});

document.querySelector("#random-name").addEventListener("click", () => {
  const names = characters
    .filter((character) => character.id !== activeCharacter.id)
    .map((character) => character.name);
  nameInput.value = store.randomName(names);
  activeCharacter.name = nameInput.value;
  setDirty();
  renderCharacterList();
});

nameInput.addEventListener("input", () => {
  activeCharacter.name = nameInput.value;
  setDirty();
});
document.querySelector("#save-character").addEventListener("click", saveCharacter);
document.querySelector("#delete-character").addEventListener("click", deleteCharacter);

document.querySelector("#clear-grid").addEventListener("click", () => {
  replacePixels(Array(store.width * store.height).fill(null));
});

document.querySelector("#flip-x").addEventListener("click", () => {
  transformPixels(flipHorizontal);
});
document.querySelector("#flip-y").addEventListener("click", () => {
  transformPixels(flipVertical);
});
document.querySelector("#invert-colors").addEventListener("click", () => {
  transformPixels(invertColors);
});

Object.entries(toolButtons).forEach(([tool, button]) => {
  button.addEventListener("click", () => setActiveTool(tool));
});

undoButton.addEventListener("click", undoPixels);

grid.addEventListener("pointerdown", (event) => {
  grid.focus();
  const { x, y } = gridPoint(event);
  if (x < 0 || x >= store.width || y < 0 || y >= store.height) return;
  if (activeTool === "select") {
    beginSelectionDrag(x, y, event.pointerId);
  } else if (activeTool === "picker" || activeTool === "bucket") {
    useToolAt(x, y);
  } else {
    isPainting = true;
    strokeUndoRecorded = false;
    grid.setPointerCapture(event.pointerId);
    paintCell(x, y);
  }
});
grid.addEventListener("pointermove", (event) => {
  if (selectionDrag) {
    const point = gridPoint(event, true);
    updateSelectionDrag(point.x, point.y);
  } else if (isPainting) {
    paint(event);
  }
});
grid.addEventListener("pointerup", () => {
  finishSelectionDrag();
  isPainting = false;
  strokeUndoRecorded = false;
});
grid.addEventListener("pointercancel", () => {
  finishSelectionDrag();
  isPainting = false;
  strokeUndoRecorded = false;
});
grid.addEventListener("lostpointercapture", () => {
  finishSelectionDrag();
  isPainting = false;
  strokeUndoRecorded = false;
});
grid.addEventListener("focus", () => {
  isGridFocused = true;
  renderGrid();
});
grid.addEventListener("blur", () => {
  isGridFocused = false;
  renderGrid();
});
grid.addEventListener("keydown", (event) => {
  const movement = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
  }[event.key];
  if (movement) {
    event.preventDefault();
    selectedX = Math.max(0, Math.min(store.width - 1, selectedX + movement[0]));
    selectedY = Math.max(0, Math.min(store.height - 1, selectedY + movement[1]));
    gridPosition.textContent = `Selected pixel: row ${selectedY + 1}, column ${selectedX + 1}.`;
    renderGrid();
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    useToolAt(selectedX, selectedY);
  }
});

document.addEventListener("keydown", (event) => {
  const target = event.target;
  const isTextEntry =
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !isTextEntry) {
    event.preventDefault();
    undoPixels();
  }
});

imageFileInput.addEventListener("change", () => {
  const file = imageFileInput.files[0];
  if (!file) return;
  if (imageObjectUrl) URL.revokeObjectURL(imageObjectUrl);
  cropDragStart = null;
  cropDragMode = null;
  imageViewport.hidden = true;
  imageStage.hidden = true;
  imageZoom.disabled = true;
  importImageButton.disabled = true;
  imageStatus.textContent = "Loading image…";
  imageObjectUrl = URL.createObjectURL(file);
  imagePreview.onload = () => {
    const naturalWidth = imagePreview.naturalWidth;
    const naturalHeight = imagePreview.naturalHeight;
    if (!naturalWidth || !naturalHeight) {
      imageStatus.textContent = "This image has no readable pixels.";
      return;
    }
    imageViewport.hidden = false;
    imageStage.hidden = false;
    const availableWidth = Math.max(1, Math.min(640, (imageViewport.clientWidth || 640) - 24));
    imageBaseScale = Math.min(8, availableWidth / naturalWidth, 400 / naturalHeight);
    imageZoom.value = "1";
    imageZoom.disabled = false;
    const maxUnits = maxScaledUnits();
    scaledMode.disabled = maxUnits < 1;
    if (selectionMode === "scaled" && maxUnits < 1) {
      selectionMode = "exact";
      exactMode.checked = true;
      scaledMode.checked = false;
    }
    configureModeFields();
    const cropWidth =
      selectionMode === "scaled"
        ? Math.min(store.width, maxUnits * 3)
        : Math.min(store.width, naturalWidth);
    cropInputs.width.value = String(cropWidth);
    cropInputs.width.max = String(
      selectionMode === "scaled" ? maxUnits * 3 : Math.min(store.width, naturalWidth),
    );
    const dimensions = selectionDimensions();
    const selectedWidth = dimensions.width;
    const selectedHeight = dimensions.height;
    cropInputs.x.max = String(naturalWidth - selectedWidth);
    cropInputs.y.max = String(naturalHeight - selectedHeight);
    cropInputs.height.max = String(selectedHeight);
    setCrop(
      Math.floor((naturalWidth - selectedWidth) / 2),
      Math.floor((naturalHeight - selectedHeight) / 2),
    );
    updatePreviewZoom();
    importImageButton.disabled = false;
    imageStatus.textContent = `Loaded ${naturalWidth} by ${naturalHeight} pixels. The selection is ${selectedWidth} by ${selectedHeight} source pixels.`;
  };
  imagePreview.onerror = () => {
    imageStatus.textContent = "Could not read this image. Try another image file.";
  };
  imagePreview.src = imageObjectUrl;
});

imageZoom.addEventListener("input", () => updatePreviewZoom());
exactMode.addEventListener("change", () => {
  if (exactMode.checked) changeSelectionMode();
});
scaledMode.addEventListener("change", () => {
  if (scaledMode.checked) changeSelectionMode();
});

Object.values(cropInputs).forEach((input) => {
  input.addEventListener("change", normalizeCropFields);
});

imageStage.addEventListener("pointerdown", (event) => {
  beginCropDrag(event);
});
imageStage.addEventListener("pointermove", (event) => {
  continueCropDrag(event);
});
imageStage.addEventListener("pointerup", () => {
  endCropDrag();
});
imageStage.addEventListener("pointercancel", () => {
  endCropDrag();
});
imageStage.addEventListener("lostpointercapture", () => {
  endCropDrag();
});
importImageButton.addEventListener("click", importImageRegion);

renderCharacterList();
nameInput.value = activeCharacter.name;
grid.dataset.tool = activeTool;
renderGrid();
