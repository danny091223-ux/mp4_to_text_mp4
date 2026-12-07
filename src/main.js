const fileInput = document.querySelector("#video-file");
const dropZone = document.querySelector("#drop-zone");
const fileDetails = document.querySelector("#file-details");
const fileName = document.querySelector("#file-name");
const fileMeta = document.querySelector("#file-meta");
const removeFileButton = document.querySelector("#remove-file");
const paletteInput = document.querySelector("#text-palette");
const charCount = document.querySelector("#char-count");
const fontSizeInput = document.querySelector("#font-size");
const fontSizeValue = document.querySelector("#font-size-value");
const generateButton = document.querySelector("#generate-button");
const generateLabel = document.querySelector("#generate-label");
const sourcePreview = document.querySelector("#source-preview");
const previewStatus = document.querySelector("#preview-status");
const progressStage = document.querySelector("#progress-stage");
const progressIndicator = document.querySelector("#progress-indicator");
const progressBar = document.querySelector("#progress-bar");
const progressPercent = document.querySelector("#progress-percent");
const progressTitle = document.querySelector("#progress-title");
const progressCaption = document.querySelector("#progress-caption");
const resultInfo = document.querySelector("#result-info");
const downloadButton = document.querySelector("#download-button");
const canvas = document.querySelector("#render-canvas");
const context = canvas.getContext("2d", { alpha: false });
const sampleCanvas = document.createElement("canvas");
const sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });

const styleSettings = {
  ascii: { palette: " .:-=+*#%@", background: "#111318" },
  hangul: { palette: " 가나다라마바사아자차카타파하", background: "#191512" },
  terminal: { palette: " .,:;irsXA253hMHGS#9B&@", background: "#08120c" },
  symbols: { palette: " ·∙○◉●◒◍◌", background: "#110e19" },
};

const maxTextCells = 10_000;
let selectedFile = null;
let sourceUrl = null;
let outputUrl = null;
let recorder = null;
let animationFrame = null;
let isRendering = false;
let stopRequested = false;
let renderFailed = false;

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return "길이 확인 중";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function updateGenerateButton() {
  generateButton.disabled = isRendering || !selectedFile || paletteInput.value.trim().length < 2;
  paletteInput.disabled = isRendering;
  fontSizeInput.disabled = isRendering;
  document.querySelectorAll(".example-chip, .style-card").forEach((control) => {
    control.disabled = isRendering;
  });
}

function setStatus(label, state = "") {
  previewStatus.className = `status-pill${state ? ` is-${state}` : ""}`;
  previewStatus.lastChild.textContent = ` ${label}`;
}

function releaseUrl(url) {
  if (url) URL.revokeObjectURL(url);
}

function resetOutput() {
  if (outputUrl) {
    releaseUrl(outputUrl);
    outputUrl = null;
  }
  sourcePreview.muted = false;
  resultInfo.hidden = true;
  progressBar.style.width = "0%";
  progressBar.parentElement.setAttribute("aria-valuenow", "0");
  if (selectedFile) {
    progressStage.className = "progress-stage is-ready";
    progressIndicator.textContent = "✦";
    progressTitle.textContent = "변환 준비 완료";
    progressCaption.textContent = "문자 스타일을 정하고 영상 만들기를 눌러주세요.";
    progressPercent.textContent = "0%";
    setStatus("영상 준비됨");
  } else {
    progressStage.className = "progress-stage is-idle";
    progressIndicator.textContent = "✦";
    progressTitle.textContent = "변환 진행 대기 중";
    progressCaption.textContent = "영상을 선택하면 진행 상황이 여기에 표시돼요.";
    progressPercent.textContent = "대기";
    setStatus("대기 중");
  }
}

function clearFile() {
  if (isRendering) return;
  selectedFile = null;
  fileInput.value = "";
  fileDetails.hidden = true;
  dropZone.classList.remove("has-file");
  dropZone.querySelector(".drop-icon").hidden = false;
  dropZone.querySelector(".drop-copy").hidden = false;
  sourcePreview.pause();
  sourcePreview.removeAttribute("src");
  sourcePreview.load();
  releaseUrl(sourceUrl);
  sourceUrl = null;
  resetOutput();
  updateGenerateButton();
}

function loadFile(file) {
  if (isRendering) return;
  const isMp4 = file.type === "video/mp4" || file.name.toLowerCase().endsWith(".mp4");
  if (!isMp4) {
    window.alert("MP4 형식의 영상 파일을 선택해주세요.");
    return;
  }

  selectedFile = file;
  releaseUrl(sourceUrl);
  sourceUrl = URL.createObjectURL(file);
  sourcePreview.src = sourceUrl;
  sourcePreview.load();

  fileName.textContent = file.name;
  fileMeta.textContent = `${formatBytes(file.size)} · 영상 길이 확인 중`;
  fileDetails.hidden = false;
  dropZone.classList.add("has-file");
  dropZone.querySelector(".drop-icon").hidden = true;
  dropZone.querySelector(".drop-copy").hidden = true;
  resetOutput();
  updateGenerateButton();
}

sourcePreview.addEventListener("loadedmetadata", () => {
  if (!selectedFile) return;
  fileMeta.textContent = `${formatBytes(selectedFile.size)} · ${formatDuration(sourcePreview.duration)}`;
});

sourcePreview.addEventListener("error", () => {
  if (!selectedFile) return;
  window.alert("영상을 열 수 없어요. 손상되지 않은 MP4 파일인지 확인해주세요.");
  clearFile();
});

fileInput.addEventListener("change", () => {
  const [file] = fileInput.files;
  if (file) loadFile(file);
});

dropZone.addEventListener("click", (event) => {
  if (event.target.closest("#remove-file") || selectedFile) return;
  fileInput.click();
});

dropZone.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && !selectedFile) {
    event.preventDefault();
    fileInput.click();
  }
});

removeFileButton.addEventListener("click", (event) => {
  event.stopPropagation();
  clearFile();
});

for (const eventName of ["dragenter", "dragover"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    if (!isRendering) dropZone.classList.add("is-dragging");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
  });
}

dropZone.addEventListener("drop", (event) => {
  const [file] = event.dataTransfer.files;
  if (file) loadFile(file);
});

paletteInput.addEventListener("input", () => {
  charCount.textContent = `${Array.from(paletteInput.value).length} / 48자`;
  if (outputUrl) resetOutput();
  updateGenerateButton();
});

document.querySelectorAll(".example-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    paletteInput.value = chip.dataset.palette;
    paletteInput.dispatchEvent(new Event("input", { bubbles: true }));
  });
});

document.querySelectorAll(".style-card").forEach((card) => {
  card.addEventListener("click", () => {
    document.querySelectorAll(".style-card").forEach((item) => {
      const selected = item === card;
      item.classList.toggle("is-selected", selected);
      item.setAttribute("aria-pressed", String(selected));
    });
    const style = styleSettings[card.dataset.style];
    paletteInput.value = style.palette;
    paletteInput.dispatchEvent(new Event("input", { bubbles: true }));
    if (outputUrl) resetOutput();
  });
});

fontSizeInput.addEventListener("input", () => {
  fontSizeValue.textContent = `${fontSizeInput.value}px`;
  if (outputUrl) resetOutput();
});

function selectedStyle() {
  return document.querySelector(".style-card.is-selected").dataset.style;
}

function measureGlyphAspect(palette) {
  context.font = "16px monospace";
  const visibleGlyphs = palette.filter((character) => !/\s/.test(character));
  if (!visibleGlyphs.length) return 0.6;
  const averageWidth = visibleGlyphs.reduce((sum, character) => sum + context.measureText(character).width, 0) / visibleGlyphs.length;
  return Math.min(1.2, Math.max(0.3, averageWidth / 16));
}

function getTextGrid(width, videoWidth, videoHeight, palette) {
  if (width <= 0 || videoWidth <= 0 || videoHeight <= 0) {
    throw new RangeError("Video dimensions must be positive.");
  }
  const glyphAspect = measureGlyphAspect(palette);
  const requestedFontSize = Number(fontSizeInput.value);
  const sourceAspect = videoWidth / videoHeight;
  let columns = Math.min(320, Math.max(24, Math.round(width / (requestedFontSize * glyphAspect))));
  let rows = Math.max(12, Math.round((columns * glyphAspect) / sourceAspect));

  if (columns * rows > maxTextCells) {
    const reduction = Math.sqrt(maxTextCells / (columns * rows));
    columns = Math.max(24, Math.floor(columns * reduction));
    rows = Math.max(12, Math.round((columns * glyphAspect) / sourceAspect));
  }

  return { columns, rows, glyphAspect };
}

let lastRenderTimestamp = 0;

function stopRecording() {
  if (stopRequested || recorder?.state !== "recording") return;
  stopRequested = true;
  recorder.stop();
}

function scheduleFrame() {
  animationFrame = requestAnimationFrame((timestamp) => {
    try {
      drawFrame(timestamp);
    } catch (error) {
      console.error("Text frame render failed:", error);
      setRenderError("프레임 변환 중 오류가 생겼어요. 글자 크기를 줄여 다시 시도해주세요.");
    }
  });
}

function drawFrame(timestamp = performance.now()) {
  if (!isRendering) return;
  if (!sourcePreview.videoWidth || !sourcePreview.videoHeight) {
    throw new RangeError("The uploaded video has no usable frame dimensions.");
  }
  if (timestamp - lastRenderTimestamp < 1000 / 15) {
    scheduleFrame();
    return;
  }
  lastRenderTimestamp = timestamp;

  const style = styleSettings[selectedStyle()];
  const width = canvas.width;
  const height = canvas.height;
  const palette = Array.from(paletteInput.value.replace(/[\r\n\t]/g, ""));
  const { columns, rows } = getTextGrid(width, sourcePreview.videoWidth, sourcePreview.videoHeight, palette);
  const cellWidth = width / columns;
  const cellHeight = height / rows;
  const fontSize = Math.ceil(cellHeight);

  if (sampleCanvas.width !== columns) sampleCanvas.width = columns;
  if (sampleCanvas.height !== rows) sampleCanvas.height = rows;
  sampleContext.drawImage(sourcePreview, 0, 0, columns, rows);
  const pixels = sampleContext.getImageData(0, 0, columns, rows).data;

  context.fillStyle = style.background;
  context.fillRect(0, 0, width, height);
  context.font = `${fontSize}px monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (let row = 0; row < rows; row += 1) {
    let runText = "";
    let runColor = "";
    let runStartColumn = 0;
    const textY = (row + 0.5) * cellHeight;
    const flushTextRun = (endColumn) => {
      if (!runText) return;
      const runWidth = (endColumn - runStartColumn) * cellWidth;
      context.fillStyle = `rgb(${runColor})`;
      context.fillText(runText, runStartColumn * cellWidth + runWidth / 2, textY, runWidth);
      runText = "";
    };

    for (let column = 0; column < columns; column += 1) {
      const pixel = (row * columns + column) * 4;
      const red = pixels[pixel];
      const green = pixels[pixel + 1];
      const blue = pixels[pixel + 2];
      const brightness = (red * 0.2126 + green * 0.7152 + blue * 0.0722) / 255;
      const glyphIndex = Math.min(palette.length - 1, Math.floor(brightness * palette.length));
      const glyph = palette[glyphIndex];
      if (!glyph.trim()) {
        flushTextRun(column);
        runColor = "";
        continue;
      }

      const brightnessBoost = brightness < 0.45 ? 0.45 / Math.max(brightness, 0.12) : 1;
      const color = [red, green, blue]
        .map((channel) => Math.min(255, Math.round(Math.min(255, channel * brightnessBoost) / 85) * 85))
        .join(",");
      if (color !== runColor) {
        flushTextRun(column);
        runColor = color;
        runStartColumn = column;
      }
      runText += glyph;
    }
    flushTextRun(columns);
  }

  const percentage = Math.min(99, Math.floor((sourcePreview.currentTime / sourcePreview.duration) * 100));
  progressBar.style.width = `${percentage}%`;
  progressBar.parentElement.setAttribute("aria-valuenow", String(percentage));
  progressPercent.textContent = `${percentage}%`;
  progressCaption.textContent = `프레임을 문자로 변환하고 있어요 · ${percentage}%`;
  if (Number.isFinite(sourcePreview.duration) && sourcePreview.currentTime >= sourcePreview.duration) {
    stopRecording();
  }
  scheduleFrame();
}

function setRenderError(message) {
  renderFailed = true;
  stopRequested = true;
  if (animationFrame) cancelAnimationFrame(animationFrame);
  sourcePreview.pause();
  const recorderIsActive = recorder && recorder.state !== "inactive";
  isRendering = Boolean(recorderIsActive);
  if (recorderIsActive) recorder.stop();
  progressStage.className = "progress-stage is-error";
  progressIndicator.textContent = "!";
  progressTitle.textContent = "변환 실패";
  progressCaption.textContent = message;
  setStatus("생성 실패");
  generateLabel.textContent = "다시 시도하기";
  updateGenerateButton();
}

async function generateVideo() {
  if (!selectedFile || paletteInput.value.trim().length < 2 || isRendering) return;
  if (!("MediaRecorder" in window) || !canvas.captureStream) {
    window.alert("현재 브라우저는 영상 내보내기를 지원하지 않아요. 최신 Chrome 또는 Edge를 이용해주세요.");
    return;
  }

  if (sourcePreview.readyState < HTMLMediaElement.HAVE_METADATA) {
    await new Promise((resolve, reject) => {
      sourcePreview.addEventListener("loadedmetadata", resolve, { once: true });
      sourcePreview.addEventListener("error", reject, { once: true });
    }).catch(() => {
      window.alert("영상 정보를 읽지 못했어요. 다른 MP4 파일을 선택해주세요.");
    });
    if (sourcePreview.readyState < HTMLMediaElement.HAVE_METADATA) return;
  }
  if (!Number.isFinite(sourcePreview.duration) || sourcePreview.duration <= 0) {
    window.alert("영상 길이를 확인할 수 없어요. 다른 MP4 파일을 선택해주세요.");
    return;
  }
  if (!sourcePreview.videoWidth || !sourcePreview.videoHeight) {
    window.alert("영상 크기 정보를 읽지 못했어요. 다른 MP4 파일을 선택해주세요.");
    return;
  }

  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(sourcePreview.videoWidth, sourcePreview.videoHeight));
  canvas.width = Math.max(2, Math.floor((sourcePreview.videoWidth * scale) / 2) * 2);
  canvas.height = Math.max(2, Math.floor((sourcePreview.videoHeight * scale) / 2) * 2);
  const palette = Array.from(paletteInput.value.replace(/[\r\n\t]/g, ""));
  const initialGrid = getTextGrid(canvas.width, sourcePreview.videoWidth, sourcePreview.videoHeight, palette);
  sampleCanvas.width = initialGrid.columns;
  sampleCanvas.height = initialGrid.rows;

  const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
    .find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) {
    window.alert("이 브라우저에서 사용할 수 있는 WebM 인코더를 찾을 수 없어요.");
    return;
  }

  resetOutput();
  isRendering = true;
  updateGenerateButton();
  generateLabel.textContent = "영상을 만드는 중...";
  progressStage.className = "progress-stage is-working";
  progressIndicator.textContent = "";
  progressTitle.textContent = "프레임을 문자로 바꾸는 중...";
  progressCaption.textContent = "각 프레임을 색상 문자로 변환하고 있어요.";
  resultInfo.hidden = true;
  setStatus("만드는 중", "working");
  sourcePreview.pause();
  sourcePreview.currentTime = 0;
  sourcePreview.muted = false;
  stopRequested = false;
  renderFailed = false;
  lastRenderTimestamp = 0;

  const canvasStream = canvas.captureStream(15);
  const recordedChunks = [];
  let sourceStream = null;
  const handleSourceEnded = () => stopRecording();
  try {
    const captureSource = sourcePreview.captureStream || sourcePreview.mozCaptureStream;
    if (captureSource) {
      sourceStream = captureSource.call(sourcePreview);
      sourceStream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
    }

    recorder = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: 4_000_000 });
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) recordedChunks.push(event.data);
    });
    recorder.addEventListener("error", () => {
      setRenderError("영상 처리 중 문제가 생겼어요. 다시 시도해주세요.");
    }, { once: true });
    recorder.addEventListener("stop", () => {
      stopRequested = true;
      canvasStream.getTracks().forEach((track) => track.stop());
      sourceStream?.getTracks().forEach((track) => track.stop());
      if (renderFailed) {
        isRendering = false;
        generateLabel.textContent = "다시 시도하기";
        updateGenerateButton();
        return;
      }
      if (!recordedChunks.length) {
        setRenderError("결과 영상을 만들지 못했어요. 다시 시도해주세요.");
        return;
      }

      outputUrl = URL.createObjectURL(new Blob(recordedChunks, { type: mimeType }));
      progressStage.className = "progress-stage is-complete";
      progressIndicator.textContent = "✓";
      progressTitle.textContent = "변환 완료";
      progressCaption.textContent = "영상 전체를 텍스트 애니메이션으로 변환했어요.";
      resultInfo.hidden = false;
      progressBar.style.width = "100%";
      progressBar.parentElement.setAttribute("aria-valuenow", "100");
      progressPercent.textContent = "100%";
      downloadButton.href = outputUrl;
      downloadButton.download = `${selectedFile.name.replace(/\.mp4$/i, "")}-text-art.webm`;
      isRendering = false;
      generateLabel.textContent = "다시 만들기";
      setStatus("완성", "done");
      updateGenerateButton();
    }, { once: true });

    sourcePreview.addEventListener("ended", handleSourceEnded, { once: true });
    recorder.start(250);
    await sourcePreview.play();
    scheduleFrame();
  } catch (error) {
    console.error("Video render failed:", error);
    sourcePreview.removeEventListener("ended", handleSourceEnded);
    canvasStream.getTracks().forEach((track) => track.stop());
    sourceStream?.getTracks().forEach((track) => track.stop());
    setRenderError("영상 재생을 시작할 수 없어요. 파일을 확인한 뒤 다시 시도해주세요.");
  }
}

generateButton.addEventListener("click", generateVideo);

window.addEventListener("beforeunload", () => {
  releaseUrl(sourceUrl);
  releaseUrl(outputUrl);
});

updateGenerateButton();
