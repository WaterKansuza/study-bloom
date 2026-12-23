const DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024;
const UPLOAD_STEP_SIZE = 5;
const FILE_SIZES = ["Bytes", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"];

const formatBytes = (bytes, decimals = 2) => {
  if (!Number(bytes)) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const unit = FILE_SIZES[i] || FILE_SIZES[FILE_SIZES.length - 1];
  return `${Number.parseFloat((bytes / k ** i).toFixed(dm))} ${unit}`;
};

const makeUploadIllustration = () => `
  <div class="file-upload-illustration" aria-hidden="true">
    <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <circle cx="50" cy="50" r="45" stroke="currentColor" stroke-dasharray="4 4" stroke-width="2" fill="none" opacity="0.35" />
      <path d="M30 35H70C75 35 75 40 75 40V65C75 70 70 70 70 70H30C25 70 25 65 25 65V40C25 35 30 35 30 35Z" fill="currentColor" opacity="0.12" stroke="currentColor" stroke-width="2" />
      <path d="M30 35C30 35 35 35 40 35C45 35 45 30 50 30C55 30 55 35 60 35C65 35 70 35 70 35" fill="none" stroke="currentColor" stroke-width="2" />
      <line x1="50" x2="50" y1="44" y2="60" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      <polyline points="42,52 50,45 58,52" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </div>
`;

const makeProgressRing = (progress) => `
  <div class="file-upload-ring" aria-label="Upload progress ${Math.round(progress)}%">
    <div class="file-upload-ring__inner">
      <div class="file-upload-ring__value">${Math.round(progress)}%</div>
    </div>
  </div>
`;

const createErrorMessage = (message) => ({ message, code: "UPLOAD_ERROR" });

const validateAcceptedFileType = (file, acceptedFileTypes) => {
  if (!acceptedFileTypes?.length) return null;

  const normalized = acceptedFileTypes.map((type) => type.toLowerCase());
  const fileName = (file.name || "").toLowerCase();
  const fileType = (file.type || "").toLowerCase();

  const isAccepted = normalized.some((type) => {
    if (type.startsWith(".")) {
      return fileName.endsWith(type);
    }

    if (type.endsWith("/*")) {
      return fileType.startsWith(type.slice(0, -1));
    }

    return fileType.includes(type) || fileName.includes(type);
  });

  return isAccepted
    ? null
    : createErrorMessage(`File type must be ${acceptedFileTypes.join(", ")}`);
};

function createFileUpload({
  onUploadSuccess = () => {},
  onUploadError = () => {},
  acceptedFileTypes = [],
  maxFileSize = DEFAULT_MAX_FILE_SIZE,
  currentFile = null,
  onFileRemove = () => {},
  uploadDelay = 2000,
  validateFile = () => null,
  className = "",
} = {}) {
  const widget = document.createElement("div");
  widget.className = `file-upload-widget ${className}`.trim();

  const style = document.createElement("style");
  style.textContent = `
    .file-upload-widget {
      --file-upload-accent: #2563eb;
      --file-upload-surface: #ffffff;
      --file-upload-border: #dbe4f1;
      --file-upload-text: #0f172a;
      --file-upload-muted: #64748b;
      width: min(100%, 420px);
      margin: 0 auto;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    .file-upload-surface {
      position: relative;
      overflow: hidden;
      background: linear-gradient(180deg, rgba(255,255,255,0.95), rgba(248,250,252,0.98));
      border: 1px solid var(--file-upload-border);
      border-radius: 18px;
      box-shadow: 0 12px 40px rgba(37, 99, 235, 0.08);
      min-height: 250px;
    }

    .file-upload-surface.is-dragging {
      border-color: var(--file-upload-accent);
      box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.12), 0 12px 40px rgba(37, 99, 235, 0.08);
    }

    .file-upload-surface.is-error {
      border-color: #dc2626;
      box-shadow: 0 0 0 4px rgba(220, 38, 38, 0.12);
    }

    .file-upload-zone {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      gap: 14px;
      width: 100%;
      min-height: 250px;
      padding: 30px 18px;
      text-align: center;
      cursor: pointer;
      color: var(--file-upload-text);
      user-select: none;
    }

    .file-upload-illustration {
      width: 78px;
      height: 78px;
      color: var(--file-upload-accent);
      animation: file-upload-float 2s infinite ease-in-out;
    }

    .file-upload-illustration svg {
      width: 100%;
      height: 100%;
    }

    @keyframes file-upload-float {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-4px); }
    }

    .file-upload-title {
      font-size: 1.15rem;
      font-weight: 700;
      margin: 0;
    }

    .file-upload-subtitle {
      margin: 0;
      font-size: 0.78rem;
      color: var(--file-upload-muted);
      max-width: 260px;
      line-height: 1.5;
    }

    .file-upload-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 10px 18px;
      border: 0;
      border-radius: 12px;
      color: var(--file-upload-text);
      background: #eff6ff;
      font-weight: 700;
      cursor: pointer;
      transition: transform 0.15s ease, background 0.15s ease;
    }

    .file-upload-button:hover {
      background: #dbeafe;
      transform: translateY(-1px);
    }

    .file-upload-button:active {
      transform: translateY(0);
    }

    .file-upload-input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
      pointer-events: none;
    }

    .file-upload-progress {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      min-height: 250px;
      padding: 26px 18px;
      text-align: center;
    }

    .file-upload-ring {
      width: 92px;
      height: 92px;
      border-radius: 50%;
      background: conic-gradient(var(--file-upload-accent) 0deg, #bfdbfe 0deg, #e2e8f0 0deg);
      display: grid;
      place-items: center;
      animation: file-upload-spin 2s linear infinite;
    }

    .file-upload-ring__inner {
      width: 74px;
      height: 74px;
      border-radius: 50%;
      background: #fff;
      display: grid;
      place-items: center;
      font-size: 0.85rem;
      font-weight: 700;
      color: var(--file-upload-accent);
    }

    @keyframes file-upload-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    .file-upload-file-name {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 700;
      color: var(--file-upload-text);
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .file-upload-meta {
      margin: 0;
      font-size: 0.8rem;
      color: var(--file-upload-muted);
    }

    .file-upload-cancel {
      border: 0;
      border-radius: 10px;
      background: #f8fafc;
      padding: 9px 16px;
      cursor: pointer;
      font-weight: 700;
    }

    .file-upload-error {
      position: absolute;
      left: 50%;
      bottom: 12px;
      transform: translateX(-50%);
      background: rgba(220, 38, 38, 0.12);
      color: #b91c1c;
      border: 1px solid rgba(220, 38, 38, 0.28);
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 0.8rem;
      text-align: center;
      max-width: calc(100% - 20px);
    }
  `;
  widget.appendChild(style);

  let selectedFile = currentFile ?? null;
  let status = "idle";
  let progress = 0;
  let error = null;
  let uploadInterval = null;

  const surface = document.createElement("div");
  surface.className = "file-upload-surface";

  const zone = document.createElement("div");
  zone.className = "file-upload-zone";
  zone.innerHTML = `
    ${makeUploadIllustration()}
    <h3 class="file-upload-title">Drag and drop or</h3>
    <p class="file-upload-subtitle">${acceptedFileTypes.length ? acceptedFileTypes.join(", ").toUpperCase() : "SVG, PNG, JPG or GIF"}${maxFileSize ? ` up to ${formatBytes(maxFileSize)}` : ""}</p>
    <button class="file-upload-button" type="button">Upload File</button>
    <input id="fileInput" class="file-upload-input" type="file" accept="${acceptedFileTypes.join(",")}" />
  `;

  const input = zone.querySelector(".file-upload-input");
  const progressView = document.createElement("div");
  progressView.className = "file-upload-progress";
  progressView.innerHTML = `
    <div class="file-upload-ring" style="background: conic-gradient(var(--file-upload-accent) ${Math.max(progress, 5)}%, #bfdbfe 0%, #e2e8f0 0%);"></div>
    <p class="file-upload-file-name">${selectedFile?.name || ""}</p>
    <p class="file-upload-meta">${selectedFile ? formatBytes(selectedFile.size || 0) : ""}</p>
    <button class="file-upload-cancel" type="button">Cancel</button>
  `;

  const errorBox = document.createElement("div");
  errorBox.className = "file-upload-error";
  errorBox.hidden = true;

  surface.appendChild(zone);
  surface.appendChild(progressView);
  surface.appendChild(errorBox);
  widget.appendChild(surface);

  const cancelButton = progressView.querySelector(".file-upload-cancel");
  const statusText = zone.querySelector(".file-upload-title");
  const statusInfo = zone.querySelector(".file-upload-subtitle");
  const fileNameLabel = progressView.querySelector(".file-upload-file-name");
  const fileMetaLabel = progressView.querySelector(".file-upload-meta");
  const progressRing = progressView.querySelector(".file-upload-ring");

  const updateUI = () => {
    if (status === "uploading") {
      zone.style.display = "none";
      progressView.style.display = "flex";
      progressRing.style.background = `conic-gradient(var(--file-upload-accent) ${Math.max(progress, 5)}%, #bfdbfe 0%, #e2e8f0 0%)`;
      fileNameLabel.textContent = selectedFile?.name || "";
      fileMetaLabel.textContent = `${formatBytes(selectedFile?.size || 0)} • ${Math.round(progress)}%`;
      surface.classList.remove("is-dragging", "is-error");
      surface.classList.add("is-uploading");
    } else {
      zone.style.display = "flex";
      progressView.style.display = "none";
      surface.classList.remove("is-uploading");
      if (status === "dragging") {
        surface.classList.add("is-dragging");
      } else {
        surface.classList.remove("is-dragging");
      }
      if (status === "error") {
        surface.classList.add("is-error");
      } else {
        surface.classList.remove("is-error");
      }
    }

    if (error) {
      errorBox.hidden = false;
      errorBox.textContent = error.message;
    } else {
      errorBox.hidden = true;
      errorBox.textContent = "";
    }

    statusText.textContent = status === "dragging" ? "Release to upload" : "Drag and drop or";
    statusInfo.textContent = `${acceptedFileTypes.length ? acceptedFileTypes.join(", ").toUpperCase() : "SVG, PNG, JPG or GIF"}${maxFileSize ? ` up to ${formatBytes(maxFileSize)}` : ""}`;
  };

  const clearUploadInterval = () => {
    if (uploadInterval) {
      clearInterval(uploadInterval);
      uploadInterval = null;
    }
  };

  const showError = (nextError) => {
    error = nextError;
    status = "error";
    onUploadError?.(nextError);
    updateUI();
    window.setTimeout(() => {
      error = null;
      status = "idle";
      updateUI();
    }, 3000);
  };

  const handleFileSelect = (nextFile) => {
    if (!nextFile) return;

    const sizeError = nextFile.size > maxFileSize ? createErrorMessage(`File size exceeds ${formatBytes(maxFileSize)}`) : null;
    if (sizeError) {
      showError(sizeError);
      return;
    }

    const typeError = validateAcceptedFileType(nextFile, acceptedFileTypes);
    if (typeError) {
      showError(typeError);
      return;
    }

    const customError = validateFile?.(nextFile) ?? null;
    if (customError) {
      showError(customError);
      return;
    }

    error = null;
    selectedFile = nextFile;
    status = "uploading";
    progress = 0;
    updateUI();

    if (uploadDelay === 0) {
      clearUploadInterval();
      selectedFile = null;
      status = "idle";
      progress = 0;
      onUploadSuccess?.(nextFile);
      updateUI();
      return;
    }

    clearUploadInterval();
    let currentProgress = 0;
    uploadInterval = window.setInterval(() => {
      currentProgress += UPLOAD_STEP_SIZE;
      progress = Math.min(currentProgress, 100);
      updateUI();

      if (progress >= 100) {
        clearUploadInterval();
        selectedFile = null;
        status = "idle";
        progress = 0;
        onUploadSuccess?.(nextFile);
        updateUI();
      }
    }, uploadDelay / (100 / UPLOAD_STEP_SIZE));
  };

  input.addEventListener("change", (event) => {
    const nextFile = event.target.files?.[0] ?? null;
    handleFileSelect(nextFile);
    event.target.value = "";
  });

  zone.addEventListener("click", () => {
    if (status === "uploading") return;
    input.click();
  });

  surface.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (status !== "uploading") {
      status = "dragging";
      updateUI();
    }
  });

  surface.addEventListener("dragleave", (event) => {
    event.preventDefault();
    if (status === "dragging") {
      status = "idle";
      updateUI();
    }
  });

  surface.addEventListener("drop", (event) => {
    event.preventDefault();
    if (status === "uploading") return;
    const droppedFile = event.dataTransfer?.files?.[0] ?? null;
    handleFileSelect(droppedFile);
    status = "idle";
    updateUI();
  });

  cancelButton.addEventListener("click", (event) => {
    event.stopPropagation();
    clearUploadInterval();
    selectedFile = null;
    status = "idle";
    progress = 0;
    onFileRemove?.();
    updateUI();
  });

  updateUI();
  return widget;
}

export { createFileUpload };
export default createFileUpload;
