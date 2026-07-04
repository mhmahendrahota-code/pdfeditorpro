/**
 * ================================================================
 * PDF Editor Pro v3 â€” app.js
 * ================================================================
 * Advanced Features:
 *   Â· 8 drawing tools: select, text (click-to-place), highlight,
 *     pen (freehand), rectangle, ellipse, line, image stamp
 *   Â· Interactive overlay canvas for real-time preview
 *   Â· Coordinate conversion: canvas pixels â†” PDF points
 *   Â· Page thumbnail strip with per-page rotate / delete
 *   Â· Rotate page CW / CCW
 *   Â· Delete page
 *   Â· Undo / Redo (20-state history)
 *   Â· Zoom: +/âˆ’, fit-width, Ctrl+scroll
 *   Â· Keyboard shortcuts for all tools
 *   Â· Live status bar: tool name, page, cursor PDF coordinates
 *   Â· Context-aware toolbar options shown/hidden per tool
 * ================================================================
 */

/* â”€â”€ PDF.js worker â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
// Force pdf.js to run in fake worker mode to prevent structured-cloning TypedArray corruption in Electron file:// protocol
pdfjsLib.GlobalWorkerOptions.workerSrc = '';
/* ================================================================
   SECTION 1 â€” DOM REFERENCES
================================================================ */
const pdfUploadInput = document.getElementById('pdf-upload');
const imgUploadInput = document.getElementById('img-upload');
const dropZone = document.getElementById('drop-zone');
const canvasWrapper = document.getElementById('canvas-wrapper');
const pdfCanvas = document.getElementById('pdf-canvas');
const textLayerDiv = document.getElementById('text-layer');
const overlayCanvas = document.getElementById('overlay-canvas');
const floatingTextBox = document.getElementById('floating-text-box');
const canvasArea = document.getElementById('canvas-area');
const fileNameDisplay = document.getElementById('file-name-display');
const pageInfoDisplay = document.getElementById('page-info');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingText = document.getElementById('loading-text');
const toastContainer = document.getElementById('toast-container');

// Welcome Dashboard DOM References
const dbUploadCard = document.getElementById('db-upload-card');
const dbBtnOcr = document.getElementById('db-btn-ocr');
const dbBtnConvert = document.getElementById('db-btn-convert');
const dbBtnMerge = document.getElementById('db-btn-merge');
const dbBtnBlank = document.getElementById('db-btn-blank');
const dbOcrUpload = document.getElementById('db-ocr-upload');

// Text Search DOM References
const btnSearchToggle = document.getElementById('btn-search-toggle');
const searchWidget = document.getElementById('search-widget');
const searchInput = document.getElementById('search-input');
const searchResultsCount = document.getElementById('search-results-count');
const btnSearchPrev = document.getElementById('btn-search-prev');
const btnSearchNext = document.getElementById('btn-search-next');
const btnSearchClose = document.getElementById('btn-search-close');

// Sidebar Toggle & Floating Navigation Widget DOM References
const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
const floatingWidgetNav = document.getElementById('floating-widget-nav');
const floatPrev = document.getElementById('float-prev');
const floatNext = document.getElementById('float-next');
const floatPageInput = document.getElementById('float-page-input');
const floatPageTotal = document.getElementById('float-page-total');
const floatZoomOut = document.getElementById('float-zoom-out');
const floatZoomIn = document.getElementById('float-zoom-in');
const floatZoomLabel = document.getElementById('float-zoom-label');
const floatFitWidth = document.getElementById('float-fit-width');
const floatInvert = document.getElementById('float-invert');


// Floating Edit Toolbar DOM References
const flEditToolbar = document.getElementById('floating-edit-toolbar');
const flTextColor = document.getElementById('fl-text-color');
const flFontDec = document.getElementById('fl-font-dec');
const flFontVal = document.getElementById('fl-font-val');
const flFontInc = document.getElementById('fl-font-inc');
const flTextDelete = document.getElementById('fl-text-delete');
const flTextSave = document.getElementById('fl-text-save');

// Floating Selection Area Toolbar DOM References
const selectionFloatBar = document.getElementById('selection-float-bar');
const btnSelectionApply = document.getElementById('btn-selection-apply');
const btnSelectionCancel = document.getElementById('btn-selection-cancel');

// === Floating Edit Toolbar Handlers ===
if (flEditToolbar) {
  // Prevent toolbar click from blurring the active text element
  flEditToolbar.addEventListener('mousedown', e => {
    e.preventDefault();
  });

  // Text color change
  flTextColor.addEventListener('input', () => {
    if (state.activeEditingTextItem) {
      state.activeEditingTextItem.style.color = flTextColor.value;
      state.activeEditingTextItem.style.setProperty('--edit-color', flTextColor.value);
      state.activeEditingTextItem.dataset.pdfColor = flTextColor.value;
      toptColor.value = flTextColor.value; // Sync with topbar
    }
  });

  // Font size adjustments
  const adjustFont = delta => {
    if (!state.activeEditingTextItem) return;
    const currentSize = parseInt(state.activeEditingTextItem.dataset.pdfH || toptFontsize.value, 10) || 18;
    const newSize = Math.max(6, currentSize + delta);
    state.activeEditingTextItem.dataset.pdfH = newSize;
    state.activeEditingTextItem.style.fontSize = `${newSize * state.zoom}px`;
    state.activeEditingTextItem.style.height = `${newSize * state.zoom}px`;
    flFontVal.textContent = newSize;
    toptFontsize.value = newSize; // Sync with topbar
  };
  flFontInc.addEventListener('click', () => adjustFont(1));
  flFontDec.addEventListener('click', () => adjustFont(-1));

  // Delete text block
  flTextDelete.addEventListener('click', () => {
    if (state.activeEditingTextItem) {
      state.activeEditingTextItem.remove();
      state.activeEditingTextItem = null;
      flEditToolbar.style.display = 'none';
    }
  });

  // Save (finalize) editing
  flTextSave.addEventListener('click', () => {
    if (state.activeEditingTextItem) {
      // Trigger blur/finish
      state.activeEditingTextItem.blur();
    }
    state.activeEditingTextItem = null;
    flEditToolbar.style.display = 'none';
  });
}

// === Floating Selection Area Toolbar Handlers ===
if (selectionFloatBar) {
  selectionFloatBar.addEventListener('mousedown', e => {
    e.preventDefault();
    e.stopPropagation();
  });
  if (btnSelectionApply) {
    btnSelectionApply.addEventListener('click', applyAreaSelection);
  }
  if (btnSelectionCancel) {
    btnSelectionCancel.addEventListener('click', cancelAreaSelection);
  }
}


// Topbar
const btnOpenTopbar = document.getElementById('btn-open-topbar');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnDownload = document.getElementById('btn-download');
const btnPrint = document.getElementById('btn-print');
const btnHome = document.getElementById('btn-home');

// Sidebar â€” Files tab
const btnOpenSidebar = document.getElementById('btn-open-sidebar');
const btnClosePdf = document.getElementById('btn-close-pdf');
const sbUndo = document.getElementById('sb-undo');
const sbRedo = document.getElementById('sb-redo');
const btnLoadImage = document.getElementById('btn-load-image');
const imgPreview = document.getElementById('img-preview');
const imgHint = document.getElementById('img-hint');
const imgSectionLabel = document.getElementById('img-section-label');
const imgToolPanel = document.getElementById('img-tool-panel');
const btnRotateCW = document.getElementById('btn-rotate-cw');
const btnRotateCCW = document.getElementById('btn-rotate-ccw');
const btnDeletePage = document.getElementById('btn-delete-page');
const sbDownload = document.getElementById('sb-download');
const sbPrint = document.getElementById('sb-print');
const pageInput = document.getElementById('page-input');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const zoomLabel = document.getElementById('zoom-label');
const btnFitWidth = document.getElementById('btn-fit-width');

// Drop zone
const btnOpenDrop = document.getElementById('btn-open-drop');

// Status bar
const statTool = document.getElementById('stat-tool');
const statPage = document.getElementById('stat-page');
const statCursor = document.getElementById('stat-cursor');

// Toolbar tool options
const toptColor = document.getElementById('topt-color');
const toptStroke = document.getElementById('topt-stroke');
const toptFontsize = document.getElementById('topt-fontsize');
const toptOpacity = document.getElementById('topt-opacity');
const toptOpacityVal = document.getElementById('topt-opacity-val');
const toptFill = document.getElementById('topt-fill');
const toptImgscale = document.getElementById('topt-imgscale');

// Tool option wrappers
const toptColorWrap = document.getElementById('topt-color-wrap');
const toptStrokeWrap = document.getElementById('topt-stroke-wrap');
const toptFontsizeWrap = document.getElementById('topt-fontsize-wrap');
const toptOpacityWrap = document.getElementById('topt-opacity-wrap');
const toptFillWrap = document.getElementById('topt-fill-wrap');
const toptImgscaleWrap = document.getElementById('topt-imgscale-wrap');

// Sejda Specific Elements
const btnMergePdf = document.getElementById('btn-merge-pdf');
const pdfMergeUpload = document.getElementById('pdf-merge-upload');
const btnApplyWatermark = document.getElementById('btn-apply-watermark');
const btnApplyPgnumbers = document.getElementById('btn-apply-pgnumbers');

// OCR Elements
const btnOcrPage = document.getElementById('btn-ocr-page');
const btnOcrDoc = document.getElementById('btn-ocr-doc');
const ocrLangSelect = document.getElementById('ocr-lang');
const ocrProgressContainer = document.getElementById('ocr-progress-container');
const ocrProgressLabel = document.getElementById('ocr-progress-label');
const ocrProgressPct = document.getElementById('ocr-progress-pct');
const ocrProgressBar = document.getElementById('ocr-progress-bar');

// Convert & Create Elements
const btnCreateBlank = document.getElementById('btn-create-blank');
const btnConvertImage = document.getElementById('btn-convert-image');
const convertImgUpload = document.getElementById('convert-img-upload');
const btnExportPageImg = document.getElementById('btn-export-page-img');

// Sanitization Elements
const btnSanitizeDoc = document.getElementById('btn-sanitize-doc');


/* ================================================================
   SECTION 2 â€” APPLICATION STATE
 ================================================================ */
const state = {
  pdfLibDoc: null,
  pdfJsDoc: null,
  embeddedFont: null,   // cached Helvetica font per document

  currentPage: 1,
  totalPages: 0,
  zoom: 1.2,
  rendering: false,
  pendingRenderPage: null,

  /** Intrinsic PDF page size in points (updated on each page render) */
  currentPageSize: { width: 595, height: 842 },

  fileName: 'document.pdf',
  isLoaded: false,

  /** Active drawing tool */
  activeTool: 'select',

  /** Image stamp: pending image data */
  pendingImage: null,  // { bytes: ArrayBuffer, type: 'png'|'jpg', naturalW, naturalH }

  /** Sejda signature and link states */
  pendingSignature: null, // { bytes: ArrayBuffer, naturalW, naturalH }
  pendingLinkCoords: null, // { sx, sy, ex, ey }
  activeEditingTextItem: null, // currently focused text item for editing
  embeddedDevanagariFont: null, // custom Hindi font
  searchQuery: '',
  searchResults: [],
  currentMatchIndex: -1,
  cachedPageTexts: null,

  moveAreaSelection: null, // { sx, sy, sw, sh, imgBytes, imgElement }
  moveAreaDrag: null,      // { dragging, startX, startY, currentX, currentY, elemStartX, elemStartY }
};

/* ================================================================
   SECTION 3 â€” HISTORY (Undo / Redo)
================================================================ */
const MAX_HISTORY = 20;
const history = { undoStack: [], redoStack: [] };

async function pushToUndo() {
  const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
  history.undoStack.push(bytes);
  if (history.undoStack.length > MAX_HISTORY) history.undoStack.shift();
  history.redoStack = [];
  updateHistoryButtons();
}

async function performUndo() {
  if (!history.undoStack.length) return;
  setLoading(true, 'Undoingâ€¦');
  try {
    const current = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    history.redoStack.push(current);
    await loadPdfFromBytes(history.undoStack.pop(), false);
    updateHistoryButtons();
    showToast('Undo', 'info', 1800);
  } catch (e) { showToast('Undo failed.', 'error'); }
  finally { setLoading(false); }
}

async function performRedo() {
  if (!history.redoStack.length) return;
  setLoading(true, 'Redoingâ€¦');
  try {
    const current = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    history.undoStack.push(current);
    await loadPdfFromBytes(history.redoStack.pop(), false);
    updateHistoryButtons();
    showToast('Redo', 'info', 1800);
  } catch (e) { showToast('Redo failed.', 'error'); }
  finally { setLoading(false); }
}

/* ================================================================
   SECTION 4 â€” UTILITIES
================================================================ */
function setLoading(v, msg = 'Processingâ€¦') {
  loadingText.textContent = msg;
  loadingOverlay.classList.toggle('visible', v);
}

function showToast(message, type = 'info', duration = 3200) {
  const icons = { success: 'âœ…', error: 'âŒ', info: 'â„¹ï¸', warning: 'âš ï¸' };
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const ico = document.createElement('span'); ico.className = 'toast-icon'; ico.textContent = icons[type] ?? 'â„¹ï¸';
  const msg = document.createElement('span'); msg.textContent = message;
  t.append(ico, msg);
  toastContainer.appendChild(t);
  setTimeout(() => {
    t.classList.add('removing');
    t.addEventListener('animationend', () => t.remove(), { once: true });
  }, duration);
}

function hexToRgb(hex) {
  return PDFLib.rgb(
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255
  );
}

function isValidPdf(file) {
  return file && (file.type === 'application/pdf' || file.type === '') && file.name.toLowerCase().endsWith('.pdf');
}

function updateZoomLabel() {
  zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
  if (floatZoomLabel) floatZoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
}

function updateHistoryButtons() {
  const noUndo = !history.undoStack.length;
  const noRedo = !history.redoStack.length;
  btnUndo.disabled = sbUndo.disabled = noUndo;
  btnRedo.disabled = sbRedo.disabled = noRedo;
}

function updateButtonStates() {
  const off = !state.isLoaded;
  [btnDownload, btnPrint, btnClosePdf, sbDownload, sbPrint,
    btnZoomIn, btnZoomOut, btnFitWidth, btnPrev, btnNext,
    pageInput, btnRotateCW, btnRotateCCW, btnDeletePage,
    btnMergePdf, btnApplyWatermark, btnApplyPgnumbers, btnOcrPage, btnOcrDoc,
    btnExportPageImg, btnSearchToggle, btnSanitizeDoc,
  ].forEach(el => { if (el) el.disabled = off; });

  if (btnHome) {
    btnHome.style.display = state.isLoaded ? 'inline-flex' : 'none';
  }
}

/* ================================================================
   SECTION 5 â€” COORDINATE CONVERSION
================================================================ */

/**
 * Convert canvas pixel coordinates (from overlay-canvas events)
 * to PDF point coordinates.
 * PDF origin = bottom-left, Y increases upward.
 * Canvas origin = top-left, Y increases downward.
 */
function canvasToPdf(cx, cy) {
  return {
    x: cx / state.zoom,
    y: state.currentPageSize.height - (cy / state.zoom),
  };
}

/* ================================================================
   SECTION 6 â€” TOOL OPTIONS (toolbar context UI)
================================================================ */

/** Map: tool â†’ which option groups to show */
const TOOL_OPTIONS_MAP = {
  select: [],
  'move-area': [],
  pan: [],
  text: ['color', 'fontsize'],
  highlight: ['color', 'opacity'],
  pen: ['color', 'stroke', 'opacity'],
  rectangle: ['color', 'stroke', 'opacity', 'fill'],
  ellipse: ['color', 'stroke', 'opacity', 'fill'],
  line: ['color', 'stroke', 'opacity'],
  image: ['opacity', 'imgscale'],
  whiteout: [],
  redact: [],
  link: [],
  'form-text': [],
  'form-checkbox': [],
  'form-dropdown': [],
  'signature-stamp': ['opacity', 'imgscale'],
  'edit-text': ['color', 'fontsize'],
};

const TOOL_CURSORS = {
  select: 'default',
  'move-area': 'crosshair',
  pan: 'grab',
  text: 'text',
  highlight: 'crosshair',
  pen: 'crosshair',
  rectangle: 'crosshair',
  ellipse: 'crosshair',
  line: 'crosshair',
  image: 'cell',
  whiteout: 'crosshair',
  redact: 'crosshair',
  link: 'crosshair',
  'form-text': 'cell',
  'form-checkbox': 'cell',
  'form-dropdown': 'cell',
  'signature-stamp': 'cell',
};

const TOOL_NAMES = {
  select: 'Select', 'move-area': 'Select & Move Area', pan: 'Hand / Pan', text: 'Text', highlight: 'Highlight',
  pen: 'Pen / Draw', rectangle: 'Rectangle', ellipse: 'Ellipse',
  line: 'Line', image: 'Image Stamp',
  whiteout: 'Whiteout', redact: 'Redact', link: 'Hyperlink',
  'form-text': 'Form Text Field', 'form-checkbox': 'Form Checkbox', 'form-dropdown': 'Form Dropdown',
  'signature-stamp': 'Signature Stamp',
};

function updateToolOptions(tool) {
  const show = TOOL_OPTIONS_MAP[tool] ?? [];
  toptColorWrap.style.display = show.includes('color') ? 'flex' : 'none';
  toptStrokeWrap.style.display = show.includes('stroke') ? 'flex' : 'none';
  toptFontsizeWrap.style.display = show.includes('fontsize') ? 'flex' : 'none';
  toptOpacityWrap.style.display = show.includes('opacity') ? 'flex' : 'none';
  toptFillWrap.style.display = show.includes('fill') ? 'flex' : 'none';
  toptImgscaleWrap.style.display = show.includes('imgscale') ? 'flex' : 'none';

  // Image tool panel in sidebar
  const isImg = tool === 'image';
  imgSectionLabel.style.display = imgToolPanel.style.display = isImg ? '' : 'none';
}

/** Activate a tool: update button states, cursor, status bar. */
function setTool(tool) {
  if (tool !== 'select' && tool !== 'move-area') {
    if (state.moveAreaSelection) {
      applyAreaSelection();
    }
  }
  state.activeTool = tool;

  // Update toolbar buttons
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });

  // Cursor
  overlayCanvas.style.cursor = TOOL_CURSORS[tool] ?? 'default';

  // Toggle class for panning cursor support
  const container = document.getElementById('canvas-container');
  if (container) {
    container.classList.toggle('tool-pan-active', tool === 'pan');
  }

  // Status bar
  statTool.textContent = TOOL_NAMES[tool] ?? tool;

  // Show/hide toolbar options
  updateToolOptions(tool);

  // Cancel any floating text box
  cancelFloatingText();

  if (textLayerDiv) {
    textLayerDiv.className = '';
    textLayerDiv.classList.add(`tool-${tool}`);
    textLayerDiv.classList.toggle('editing-active', tool === 'edit-text' || tool === 'select');
  }

  if (flEditToolbar) {
    flEditToolbar.style.display = 'none';
  }
}

/* ================================================================
   SECTION 7 â€” PDF RENDERING (PDF.js)
================================================================ */

async function renderPage(pageNumber) {
  if (!state.pdfJsDoc) return;
  cancelAreaSelection();

  if (state.rendering) {
    state.pendingRenderPage = pageNumber;
    return;
  }
  state.rendering = true;
  state.pendingRenderPage = null;

  try {
    const page = await state.pdfJsDoc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: state.zoom });

    // Update intrinsic page size (scale=1) for coordinate conversion
    const vpNatural = page.getViewport({ scale: 1 });
    state.currentPageSize = { width: vpNatural.width, height: vpNatural.height };

    // Resize both canvases to match
    pdfCanvas.width = overlayCanvas.width = viewport.width;
    pdfCanvas.height = overlayCanvas.height = viewport.height;

    await page.render({ canvasContext: pdfCanvas.getContext('2d'), viewport }).promise;

    // Clear overlay after render
    overlayCanvas.getContext('2d').clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

    // Render interactive text layer
    await renderTextLayer(page);

    state.currentPage = pageNumber;
    pageInfoDisplay.textContent = `Page ${state.currentPage} / ${state.totalPages}`;
    pageInput.value = state.currentPage;
    statPage.textContent = `Page ${state.currentPage} / ${state.totalPages}`;

    if (floatPageInput) floatPageInput.value = state.currentPage;
    if (floatPageTotal) floatPageTotal.textContent = `/ ${state.totalPages}`;

    btnPrev.disabled = state.currentPage <= 1;
    btnNext.disabled = state.currentPage >= state.totalPages;

    // Highlight active thumbnail
    document.querySelectorAll('.thumb-item').forEach(el => {
      el.classList.toggle('active-thumb', parseInt(el.dataset.page) === state.currentPage);
    });

  } catch (err) {
    console.error('[renderPage]', err);
    showToast('Failed to render page.', 'error');
  } finally {
    state.rendering = false;
    if (state.pendingRenderPage !== null) {
      const next = state.pendingRenderPage;
      state.pendingRenderPage = null;
      await renderPage(next);
    }
  }
}

/* ── Node.js fs (available via nodeIntegration) ── */
const _fs      = require('fs');
const _os      = require('os');
const _path    = require('path');
const _fontkit = require('@pdf-lib/fontkit');
const Tesseract = require('./libs/tesseract.min.js');
const _TEMP_PDF = _path.join(_os.tmpdir(), 'pdfeditor_preview.pdf');

function saveHiddenRegionsToKeywords(pdfDoc, regions) {
  if (!pdfDoc) return;
  const existingKeywordsStr = pdfDoc.getKeywords() || '';
  const existingKeywords = existingKeywordsStr ? existingKeywordsStr.split(/[,\s]+/).filter(k => k && !k.startsWith('hiddenregions_')) : [];
  const jsonStr = JSON.stringify(regions);
  const base64Str = btoa(unescape(encodeURIComponent(jsonStr)));
  const newKeywords = [...existingKeywords, `hiddenregions_${base64Str}`];
  pdfDoc.setKeywords(newKeywords);
}

function loadHiddenRegionsFromKeywords(pdfDoc) {
  if (!pdfDoc) return [];
  const keywordsStr = pdfDoc.getKeywords() || '';
  const keywords = keywordsStr ? keywordsStr.split(/[,\s]+/) : [];
  const metaKeyword = keywords.find(k => k.startsWith('hiddenregions_'));
  if (metaKeyword) {
    try {
      const base64Str = metaKeyword.substring('hiddenregions_'.length);
      const jsonStr = decodeURIComponent(escape(atob(base64Str)));
      return JSON.parse(jsonStr);
    } catch (e) {
      console.error('Error parsing hidden regions from PDF keywords:', e);
    }
  }
  return [];
}

function isTextItemHidden(tx, ty, itemWidth, fontHeight, pageNum, itemText) {
  if (!state.hiddenTextRegions) return false;
  return state.hiddenTextRegions.some(region => {
    if (region.page !== pageNum) return false;
    if (region.text !== undefined && itemText.trim() !== region.text.trim()) return false;

    const centerX = tx + itemWidth / 2;
    const centerY = ty + fontHeight / 2;

    const isInside = (
      centerX >= (region.x - 1) &&
      centerX <= (region.x + region.width + 1) &&
      centerY >= (region.y - 1) &&
      centerY <= (region.y + region.height + 1)
    );
    return isInside;
  });
}

function cancelAreaSelection() {
  state.moveAreaSelection = null;
  state.moveAreaDrag = null;
  clearOverlay();
  if (selectionFloatBar) selectionFloatBar.style.display = 'none';
}

async function applyAreaSelection() {
  if (!state.moveAreaSelection) return;
  const { sx, sy, sw, sh, imgBytes } = state.moveAreaSelection;
  const dx = state.moveAreaSelection.dx || 0;
  const dy = state.moveAreaSelection.dy || 0;
  
  cancelAreaSelection();
  
  if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
    await commitAreaMove(sx, sy, sw, sh, dx, dy, imgBytes);
  }
}

function positionSelectionFloatBar() {
  if (!selectionFloatBar || !state.moveAreaSelection) return;
  const { sx, sy, sw, sh } = state.moveAreaSelection;
  let dx = state.moveAreaSelection.dx || 0;
  let dy = state.moveAreaSelection.dy || 0;
  
  if (state.moveAreaDrag && state.moveAreaDrag.dragging) {
    dx += state.moveAreaDrag.currentX - state.moveAreaDrag.startX;
    dy += state.moveAreaDrag.currentY - state.moveAreaDrag.startY;
  }
  
  const destX = sx + dx;
  const destY = sy + dy;
  const topPos = destY - 40;
  const leftPos = destX;
  
  selectionFloatBar.style.left = `${Math.max(0, leftPos)}px`;
  selectionFloatBar.style.top = `${Math.max(0, topPos)}px`;
  selectionFloatBar.style.display = 'flex';
}

function findObjectBoundingBox(canvas, clickX, clickY) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  
  const startX = Math.round(clickX);
  const startY = Math.round(clickY);
  
  if (startX < 0 || startX >= width || startY < 0 || startY >= height) return null;
  
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  
  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];
  const bgA = data[3];
  
  function isBackground(x, y) {
    const idx = (y * width + x) * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a === 0 || bgA === 0) return a === 0;
    return Math.abs(r - bgR) < 8 && Math.abs(g - bgG) < 8 && Math.abs(b - bgB) < 8;
  }
  
  let foundStart = false;
  let sx = startX;
  let sy = startY;
  
  if (isBackground(sx, sy)) {
    const maxRadius = 15;
    for (let r = 1; r <= maxRadius; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy of [-r, r]) {
          const px = sx + dx;
          const py = sy + dy;
          if (px >= 0 && px < width && py >= 0 && py < height && !isBackground(px, py)) {
            sx = px;
            sy = py;
            foundStart = true;
            break;
          }
        }
        if (foundStart) break;
      }
      if (foundStart) break;
      for (let dy = -r + 1; dy < r; dy++) {
        for (let dx of [-r, r]) {
          const px = sx + dx;
          const py = sy + dy;
          if (px >= 0 && px < width && py >= 0 && py < height && !isBackground(px, py)) {
            sx = px;
            sy = py;
            foundStart = true;
            break;
          }
        }
        if (foundStart) break;
      }
      if (foundStart) break;
    }
  } else {
    foundStart = true;
  }
  
  if (!foundStart) return null;
  
  const visited = new Uint8Array(width * height);
  const queue = [];
  let qHead = 0;
  
  queue.push(sx, sy);
  visited[sy * width + sx] = 1;
  
  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  
  const maxPixels = 100000;
  let pixelCount = 0;
  
  while (qHead < queue.length && pixelCount < maxPixels) {
    const cx = queue[qHead++];
    const cy = queue[qHead++];
    pixelCount++;
    
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
    
    const neighbors = [
      cx - 1, cy,
      cx + 1, cy,
      cx, cy - 1,
      cx, cy + 1
    ];
    
    for (let i = 0; i < neighbors.length; i += 2) {
      const nx = neighbors[i];
      const ny = neighbors[i + 1];
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const idx = ny * width + nx;
        if (!visited[idx]) {
          visited[idx] = 1;
          if (!isBackground(nx, ny)) {
            queue.push(nx, ny);
          }
        }
      }
    }
  }
  
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  
  if (w > 5 && h > 5 && w < width * 0.95 && h < height * 0.95) {
    return { x: minX, y: minY, width: w, height: h };
  }
  
  return null;
}

/**
 * Loads a PDF from raw bytes into both pdf-lib (for editing) and pdf.js (for
 * rendering). Before loading into pdf.js, we create a FRESH PDF document by
 * copying all pages — this forces a full rewrite with no incremental updates
 * and no compressed cross-reference streams, so pdf.js can parse it cleanly.
 */
async function loadPdfFromBytes(bytes, resetPage = true) {
  try {
    state.cachedPageTexts = null;
    // ── 1. Load into pdf-lib for editing ──────────────────────────────────
    state.pdfLibDoc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
    state.pdfLibDoc.registerFontkit(_fontkit);
    state.embeddedFont = null;
    state.hiddenTextRegions = loadHiddenRegionsFromKeywords(state.pdfLibDoc) || [];

    // ── 2. Create a FRESH PDF (full rewrite, no incremental update) ────────
    //   This removes all compressed cross-reference streams from the original
    //   PDF so pdf.js can parse the text layer without FormatErrors.
    const freshDoc = await PDFLib.PDFDocument.create();
    freshDoc.registerFontkit(_fontkit);
    const pageIndices = state.pdfLibDoc.getPageIndices();
    const copiedPages = await freshDoc.copyPages(state.pdfLibDoc, pageIndices);
    copiedPages.forEach(p => freshDoc.addPage(p));
    const freshBytes = await freshDoc.save({ useObjectStreams: false });

    // ── 3. Write fresh bytes to temp file so pdf.js loads via file:// ──────
    //   Avoids ArrayBuffer structured-clone corruption in Electron's renderer.
    _fs.writeFileSync(_TEMP_PDF, Buffer.from(freshBytes));
    const fileUrl = 'file:///' + _TEMP_PDF.replace(/\\/g, '/') + '?t=' + Date.now();

    if (state.pdfJsDoc) {
      state.pdfJsDoc.destroy();
      state.pdfJsDoc = null;
    }
    state.pdfJsDoc   = await pdfjsLib.getDocument(fileUrl).promise;
    state.totalPages = state.pdfJsDoc.numPages;
    state.isLoaded   = true;

    pageInput.max = state.totalPages;
    updateButtonStates();
    updateHistoryButtons();

    if (floatingWidgetNav) {
      floatingWidgetNav.style.display = 'flex';
      floatPageInput.max = state.totalPages;
      floatPageTotal.textContent = `/ ${state.totalPages}`;
    }

    await renderPage(resetPage ? 1 : Math.min(state.currentPage, state.totalPages));

    // Rebuild thumbnail strip asynchronously
    buildThumbnails();

    // Welcome Dashboard post-load hooks
    if (state.pendingMergeAfterLoad) {
      state.pendingMergeAfterLoad = false;
      setTimeout(() => {
        showToast('First PDF loaded. Choose the second PDF to merge...', 'info');
        if (pdfMergeUpload) pdfMergeUpload.click();
      }, 600);
    } else if (state.pendingOcrAfterLoad) {
      state.pendingOcrAfterLoad = false;
      setTimeout(() => {
        const ocrCollapsible = document.getElementById('ocr-details-sidebar');
        if (ocrCollapsible) {
          ocrCollapsible.classList.add('open');
          ocrCollapsible.scrollIntoView({ behavior: 'smooth' });
          ocrCollapsible.classList.add('flash-highlight');
          setTimeout(() => ocrCollapsible.classList.remove('flash-highlight'), 3000);
        }
        showToast('PDF loaded. Select OCR language and click "OCR Current Page" or "OCR Entire Document" in the sidebar.', 'info');
      }, 600);
    } else if (state.pendingOcrImageAfterLoad) {
      state.pendingOcrImageAfterLoad = false;
      setTimeout(() => {
        const ocrCollapsible = document.getElementById('ocr-details-sidebar');
        if (ocrCollapsible) {
          ocrCollapsible.classList.add('open');
          ocrCollapsible.scrollIntoView({ behavior: 'smooth' });
          ocrCollapsible.classList.add('flash-highlight');
          setTimeout(() => ocrCollapsible.classList.remove('flash-highlight'), 3000);
        }
        showToast('Image loaded. Running OCR text recognition...', 'info');
        if (btnOcrPage) btnOcrPage.click();
      }, 600);
    }

  } catch (err) {
    console.error('[loadPdfFromBytes]', err);
    showToast('Could not parse PDF.', 'error');
    closePdf(false);
  }
}


/* ================================================================
   SECTION 8 â€” THUMBNAILS
================================================================ */
const THUMB_SCALE = 0.14;

async function buildThumbnails() {
  const container = document.getElementById('page-thumbs');
  container.innerHTML = '';

  for (let i = 1; i <= state.totalPages; i++) {
    const item = document.createElement('div');
    item.className = 'thumb-item';
    item.dataset.page = i;
    if (i === state.currentPage) item.classList.add('active-thumb');

    // Drag and drop events for reordering
    item.draggable = true;
    item.addEventListener('dragstart', e => {
      item.classList.add('dragging');
      e.dataTransfer.setData('text/plain', i);
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      document.querySelectorAll('.thumb-item').forEach(el => el.classList.remove('drag-over'));
    });
    item.addEventListener('dragover', e => {
      e.preventDefault();
      item.classList.add('drag-over');
    });
    item.addEventListener('dragleave', () => {
      item.classList.remove('drag-over');
    });
    item.addEventListener('drop', async e => {
      e.preventDefault();
      item.classList.remove('drag-over');
      const fromPage = parseInt(e.dataTransfer.getData('text/plain'), 10);
      const toPage = parseInt(item.dataset.page, 10);
      if (fromPage !== toPage) {
        await reorderPages(fromPage, toPage);
      }
    });

    const canvas = document.createElement('canvas');
    canvas.className = 'thumb-canvas';

    const footer = document.createElement('div');
    footer.className = 'thumb-footer';

    const numSpan = document.createElement('span');
    numSpan.className = 'thumb-num';
    numSpan.textContent = i;

    const actions = document.createElement('div');
    actions.className = 'thumb-actions';
    actions.innerHTML = `
      <button class="thumb-btn" data-action="rotate-cw"  data-page="${i}" title="Rotate CW" aria-label="Rotate page ${i} CW">â†»</button>
      <button class="thumb-btn del" data-action="delete" data-page="${i}" title="Delete page" aria-label="Delete page ${i}">âœ•</button>
    `;

    footer.append(numSpan, actions);
    item.append(canvas, footer);
    container.appendChild(item);

    // Navigate on item click
    item.addEventListener('click', e => {
      if (e.target.closest('.thumb-btn')) return;
      goToPage(parseInt(item.dataset.page));
    });

    // Action buttons
    actions.querySelectorAll('.thumb-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        const pg = parseInt(btn.dataset.page);
        if (btn.dataset.action === 'rotate-cw') await rotatePage(pg, 90);
        if (btn.dataset.action === 'delete') await deletePage(pg);
      });
    });

    // Render thumbnail (non-blocking via microtask chaining)
    renderThumbnail(i, canvas);
  }
}

async function reorderPages(fromPage, toPage) {
  setLoading(true, 'Reordering pagesâ€¦');
  try {
    await pushToUndo();
    const fromIdx = fromPage - 1;
    const toIdx = toPage - 1;

    const indices = Array.from({ length: state.totalPages }, (_, idx) => idx);
    const [removed] = indices.splice(fromIdx, 1);
    indices.splice(toIdx, 0, removed);

    const newDoc = await PDFLib.PDFDocument.create();
    const pages = await newDoc.copyPages(state.pdfLibDoc, indices);
    pages.forEach(p => newDoc.addPage(p));

    const bytes = new Uint8Array(await newDoc.save({ useObjectStreams: false }));
    state.currentPage = toPage;
    await loadPdfFromBytes(bytes, false);
    showToast('Page reordered successfully!', 'success');
  } catch (err) {
    console.error('[reorderPages]', err);
    showToast('Failed to reorder pages.', 'error');
  } finally {
    setLoading(false);
  }
}

async function renderThumbnail(pageNum, canvasEl) {
  try {
    const page = await state.pdfJsDoc.getPage(pageNum);
    const vp = page.getViewport({ scale: THUMB_SCALE });
    canvasEl.width = vp.width;
    canvasEl.height = vp.height;
    await page.render({ canvasContext: canvasEl.getContext('2d'), viewport: vp }).promise;
  } catch (err) {
    console.warn(`[thumb ${pageNum}]`, err);
  }
}

/* ================================================================
   SECTION 9 â€” FILE OPERATIONS
================================================================ */
async function handleFileSelected(file) {
  if (!isValidPdf(file)) { showToast('Please select a valid .pdf file.', 'error'); return; }
  setLoading(true, 'Loading PDF…');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    state.fileName = file.name;
    fileNameDisplay.textContent = file.name;
    fileNameDisplay.classList.add('loaded');

    history.undoStack = [];
    history.redoStack = [];

    dropZone.style.display = 'none';
    canvasWrapper.style.display = 'block';
    pdfCanvas.style.display = 'block';
    overlayCanvas.style.display = 'block';

    await loadPdfFromBytes(bytes, true);
    showToast(`"${file.name}" loaded.`, 'success');
  } catch (err) {
    showToast('Failed to read file.', 'error');
    closePdf(false);
  }
  finally { setLoading(false); pdfUploadInput.value = ''; }
}

function closePdf(showToastMessage = true) {
  if (state.pdfJsDoc) state.pdfJsDoc.destroy();
  Object.assign(state, {
    pdfLibDoc: null, pdfJsDoc: null, embeddedFont: null,
    currentPage: 1, totalPages: 0, isLoaded: false,
    fileName: 'document.pdf', pendingImage: null,
    pendingMergeAfterLoad: false, pendingOcrAfterLoad: false, pendingOcrImageAfterLoad: false,
    searchQuery: '', searchResults: [], currentMatchIndex: -1, cachedPageTexts: null,
  });
  if (searchWidget) searchWidget.style.display = 'none';
  if (searchInput) searchInput.value = '';
  history.undoStack = [];
  history.redoStack = [];

  fileNameDisplay.textContent = 'No file loaded';
  fileNameDisplay.classList.remove('loaded');
  pageInfoDisplay.textContent = '—';
  pageInput.value = 1;
  statPage.textContent = '—';

  if (floatingWidgetNav) floatingWidgetNav.style.display = 'none';

  pdfCanvas.width = pdfCanvas.height = 0;
  overlayCanvas.width = overlayCanvas.height = 0;
  pdfCanvas.style.display = overlayCanvas.style.display = 'none';
  canvasWrapper.style.display = 'none';
  dropZone.style.display = 'flex';

  document.getElementById('page-thumbs').innerHTML =
    '<p style="font-size:11px;color:var(--text-muted);text-align:center;padding:20px 0;">Open a PDF to see page thumbnails.</p>';

  cancelFloatingText();
  updateButtonStates();
  updateHistoryButtons();
  if (showToastMessage) showToast('PDF closed.', 'info');
}

// File input wiring
pdfUploadInput.addEventListener('change', e => { const f = e.target.files?.[0]; if (f) handleFileSelected(f); });
btnOpenTopbar.addEventListener('click', () => pdfUploadInput.click());
btnOpenSidebar.addEventListener('click', () => pdfUploadInput.click());
btnOpenDrop.addEventListener('click', () => pdfUploadInput.click());
btnClosePdf.addEventListener('click', () => closePdf());
if (btnHome) {
  btnHome.addEventListener('click', () => closePdf());
}

// Welcome Dashboard Event Wiring
if (dbUploadCard) {
  dbUploadCard.addEventListener('click', () => pdfUploadInput.click());
  dbUploadCard.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pdfUploadInput.click();
    }
  });
}

if (dbBtnBlank) {
  dbBtnBlank.addEventListener('click', () => {
    if (btnCreateBlank) btnCreateBlank.click();
  });
  dbBtnBlank.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (btnCreateBlank) btnCreateBlank.click();
    }
  });
}

if (dbBtnConvert) {
  dbBtnConvert.addEventListener('click', () => {
    if (btnConvertImage) btnConvertImage.click();
  });
  dbBtnConvert.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (btnConvertImage) btnConvertImage.click();
    }
  });
}

if (dbBtnMerge) {
  dbBtnMerge.addEventListener('click', () => {
    state.pendingMergeAfterLoad = true;
    pdfUploadInput.click();
  });
  dbBtnMerge.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      state.pendingMergeAfterLoad = true;
      pdfUploadInput.click();
    }
  });
}

if (dbBtnOcr) {
  dbBtnOcr.addEventListener('click', () => {
    if (dbOcrUpload) dbOcrUpload.click();
  });
  dbBtnOcr.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (dbOcrUpload) dbOcrUpload.click();
    }
  });
}

if (dbOcrUpload) {
  dbOcrUpload.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Check file type
    const isPDF = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage = ['image/png', 'image/jpeg', 'image/webp'].includes(file.type);
    
    if (!isPDF && !isImage) {
      showToast('Please select a valid PDF file or image (PNG/JPG/WebP).', 'error');
      dbOcrUpload.value = '';
      return;
    }
    
    if (isPDF) {
      state.pendingOcrAfterLoad = true;
      handleFileSelected(file);
      dbOcrUpload.value = '';
    } else {
      // It's an image
      setLoading(true, 'Converting image to PDF for OCR...');
      try {
        state.pendingOcrImageAfterLoad = true;
        const savedBytes = await convertImageFileToPdfBytes(file);
        
        state.fileName = file.name.replace(/\.[^/.]+$/, "") + '.pdf';
        fileNameDisplay.textContent = state.fileName;
        fileNameDisplay.classList.add('loaded');

        history.undoStack = [];
        history.redoStack = [];

        dropZone.style.display = 'none';
        canvasWrapper.style.display = 'block';
        pdfCanvas.style.display = 'block';
        overlayCanvas.style.display = 'block';

        await loadPdfFromBytes(savedBytes, true);
        showToast('Image converted to PDF successfully! Running OCR...', 'success');
      } catch (err) {
        console.error('[DashboardImageOCR]', err);
        showToast('Failed to convert image for OCR.', 'error');
        state.pendingOcrImageAfterLoad = false;
      } finally {
        setLoading(false);
        dbOcrUpload.value = '';
      }
    }
  });
}

// Collapsible Sidebar handler
function toggleSidebar() {
  const app = document.getElementById('app');
  if (app) {
    const isCollapsed = app.classList.toggle('sidebar-collapsed');
    showToast(isCollapsed ? 'Sidebar hidden' : 'Sidebar shown', 'info', 1000);
  }
}
if (btnToggleSidebar) {
  btnToggleSidebar.addEventListener('click', toggleSidebar);
}

// Sidebar Accordion Collapsible toggling
document.querySelectorAll('.sb-details-summary').forEach(summary => {
  summary.addEventListener('click', () => {
    const parent = summary.parentElement;
    if (parent) parent.classList.toggle('open');
  });
});

// Drag and drop
function handleDrop(e) {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const f = e.dataTransfer.files?.[0];
  if (f) handleFileSelected(f);
}
dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', handleDrop);
canvasArea.addEventListener('dragover', e => e.preventDefault());
canvasArea.addEventListener('drop', handleDrop);

/* ================================================================
   SECTION 10 â€” PAGE OPERATIONS (Rotate / Delete)
================================================================ */
async function rotatePage(pageNum, degrees) {
  if (!state.isLoaded) return;
  setLoading(true, `Rotating page ${pageNum}â€¦`);
  try {
    await pushToUndo();
    const page = state.pdfLibDoc.getPages()[pageNum - 1];
    page.setRotation(PDFLib.degrees((page.getRotation().angle + degrees + 360) % 360));
    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    await loadPdfFromBytes(bytes, false);
    showToast(`Page ${pageNum} rotated ${degrees > 0 ? 'CW' : 'CCW'}.`, 'success');
  } catch (err) { showToast('Rotate failed.', 'error'); }
  finally { setLoading(false); }
}

async function deletePage(pageNum) {
  if (!state.isLoaded || state.totalPages <= 1) {
    showToast('Cannot delete the only page.', 'warning'); return;
  }
  setLoading(true, `Deleting page ${pageNum}â€¦`);
  try {
    await pushToUndo();
    state.pdfLibDoc.removePage(pageNum - 1);
    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    state.currentPage = Math.min(state.currentPage, state.totalPages - 1);
    await loadPdfFromBytes(bytes, false);
    showToast(`Page ${pageNum} deleted. Press Ctrl+Z to undo.`, 'warning');
  } catch (err) { showToast('Delete failed.', 'error'); }
  finally { setLoading(false); }
}

btnRotateCW.addEventListener('click', () => rotatePage(state.currentPage, 90));
btnRotateCCW.addEventListener('click', () => rotatePage(state.currentPage, -90));
btnDeletePage.addEventListener('click', () => deletePage(state.currentPage));

async function sanitizeDocument() {
  if (!state.isLoaded) return;
  const removeMetadata = document.getElementById('chk-san-metadata')?.checked;
  const removeLinks = document.getElementById('chk-san-links')?.checked;
  const flattenForms = document.getElementById('chk-san-forms')?.checked;

  if (!removeMetadata && !removeLinks && !flattenForms) {
    showToast('Please select at least one sanitization option.', 'warning');
    return;
  }

  setLoading(true, 'Sanitizing document…');
  try {
    await pushToUndo();

    if (removeMetadata) {
      state.pdfLibDoc.setTitle('');
      state.pdfLibDoc.setAuthor('');
      state.pdfLibDoc.setSubject('');
      state.pdfLibDoc.setCreator('');
      state.pdfLibDoc.setProducer('');
      state.pdfLibDoc.setCreationDate(new Date());
      state.pdfLibDoc.setModificationDate(new Date());

      const catalog = state.pdfLibDoc.catalog;
      if (catalog.has(PDFLib.PDFName.of('Metadata'))) {
        catalog.delete(PDFLib.PDFName.of('Metadata'));
      }
    }

    if (removeLinks) {
      const pages = state.pdfLibDoc.getPages();
      pages.forEach((page) => {
        if (page.node.has(PDFLib.PDFName.of('Annots'))) {
          page.node.delete(PDFLib.PDFName.of('Annots'));
        }
      });
    }

    if (flattenForms) {
      const form = state.pdfLibDoc.getForm();
      form.updateFieldAppearances();
      form.flatten();
    }

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    await loadPdfFromBytes(bytes, false);
    showToast('Document sanitized successfully!', 'success');
  } catch (err) {
    console.error('[sanitizeDocument]', err);
    showToast('Sanitization failed.', 'error');
  } finally {
    setLoading(false);
  }
}

if (btnSanitizeDoc) {
  btnSanitizeDoc.addEventListener('click', sanitizeDocument);
}

/* ================================================================
   SECTION 11 â€” DOWNLOAD & PRINT
================================================================ */
async function downloadPdf() {
  if (!state.isLoaded) return;
  setLoading(true, 'Preparing downloadâ€¦');
  try {
    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = Object.assign(document.createElement('a'), {
      href: url, download: state.fileName.replace(/\.pdf$/i, '') + '_edited.pdf'
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    showToast('Download started!', 'success');
  } catch (err) { showToast('Download failed.', 'error'); }
  finally { setLoading(false); }
}

async function printPdf() {
  if (!state.isLoaded) return;
  setLoading(true, 'Preparing printâ€¦');
  try {
    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const f = Object.assign(document.createElement('iframe'), {
      style: 'position:fixed;inset:0;width:0;height:0;border:none;opacity:0;'
    });
    document.body.appendChild(f);
    f.src = url;
    f.addEventListener('load', () => {
      try { f.contentWindow.print(); } catch (_) { window.open(url, '_blank'); }
      setTimeout(() => { f.remove(); URL.revokeObjectURL(url); }, 12000);
    }, { once: true });
    showToast('Print dialog opened.', 'info');
  } catch (err) { showToast('Print failed.', 'error'); }
  finally { setLoading(false); }
}

btnDownload.addEventListener('click', downloadPdf);
sbDownload.addEventListener('click', downloadPdf);
btnPrint.addEventListener('click', printPdf);
sbPrint.addEventListener('click', printPdf);

/* ================================================================
   SECTION 12 â€” IMAGE TOOL (load image)
================================================================ */
btnLoadImage.addEventListener('click', () => imgUploadInput.click());

imgUploadInput.addEventListener('change', async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    showToast('Use PNG, JPG, or WebP.', 'error'); return;
  }
  const bytes = await file.arrayBuffer();
  const type = file.type.includes('png') ? 'png' : 'jpg';

  // Get natural dimensions using an Image element
  const blobUrl = URL.createObjectURL(new Blob([bytes], { type: file.type }));
  const img = new Image();
  img.src = blobUrl;
  await new Promise(res => { img.onload = res; img.onerror = res; });
  URL.revokeObjectURL(blobUrl);

  state.pendingImage = { bytes, type, naturalW: img.naturalWidth, naturalH: img.naturalHeight };

  imgPreview.src = `data:${file.type};base64,${bufferToBase64(bytes)}`;
  imgPreview.style.display = 'block';
  imgHint.textContent = `"${file.name}" loaded. Click canvas to stamp.`;
  imgUploadInput.value = '';
  showToast('Image loaded â€” click canvas to place it.', 'success');
});

function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

/* ================================================================
   SECTION 13 â€” DRAWING TOOLS (overlay canvas interaction)
================================================================ */
const overlayCtx = overlayCanvas.getContext('2d');

const draw = {
  active: false,
  startX: 0, startY: 0,
  currentX: 0, currentY: 0,
  path: [],           // for pen tool: array of {x, y}
  isPanning: false,
  panStart: { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 }
};

/* â”€â”€ Helper: get tool config values from inputs â”€â”€ */
function getToolConfig() {
  return {
    color: toptColor.value || '#7c6df3',
    stroke: parseInt(toptStroke.value, 10) || 2,
    fontSize: parseInt(toptFontsize.value, 10) || 18,
    opacity: (parseInt(toptOpacity.value, 10) || 100) / 100,
    fill: toptFill.checked,
    imgScale: (parseInt(toptImgscale.value, 10) || 25) / 100,
  };
}

/* â”€â”€ Preview helpers (overlay canvas) â”€â”€ */
function clearOverlay() {
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
}

function styleOverlay(cfg) {
  const hex = cfg.color;
  const [r, g, b] = [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  overlayCtx.globalAlpha = cfg.opacity;
  overlayCtx.strokeStyle = `rgb(${r},${g},${b})`;
  overlayCtx.fillStyle = `rgba(${r},${g},${b},0.35)`;
  overlayCtx.lineWidth = cfg.stroke;
  overlayCtx.lineCap = 'round';
  overlayCtx.lineJoin = 'round';
}

function drawRectPreview(sx, sy, ex, ey, cfg) {
  clearOverlay();
  styleOverlay(cfg);
  const w = ex - sx, h = ey - sy;
  if (cfg.fill) overlayCtx.fillRect(sx, sy, w, h);
  overlayCtx.strokeRect(sx, sy, w, h);
}

function drawEllipsePreview(sx, sy, ex, ey, cfg) {
  clearOverlay();
  styleOverlay(cfg);
  const cx = (sx + ex) / 2, cy = (sy + ey) / 2;
  const rx = Math.abs(ex - sx) / 2, ry = Math.abs(ey - sy) / 2;
  overlayCtx.beginPath();
  overlayCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  if (cfg.fill) overlayCtx.fill();
  overlayCtx.stroke();
}

function drawLinePreview(sx, sy, ex, ey, cfg) {
  clearOverlay();
  styleOverlay(cfg);
  overlayCtx.beginPath();
  overlayCtx.moveTo(sx, sy);
  overlayCtx.lineTo(ex, ey);
  overlayCtx.stroke();
}

function drawHighlightPreview(sx, sy, ex, ey, cfg) {
  clearOverlay();
  overlayCtx.globalAlpha = 0.38;
  const hex = cfg.color;
  overlayCtx.fillStyle = hex;
  overlayCtx.fillRect(sx, sy, ex - sx, ey - sy);
}

/* ── Mouse events ── */
// Decouple status bar coordinate tracking to canvasWrapper so it works when overlayCanvas has pointer-events: none
canvasWrapper.addEventListener('mousemove', e => {
  if (!state.isLoaded) return;
  const rect = canvasWrapper.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
    const pdfCoord = canvasToPdf(x, y);
    statCursor.textContent = `X: ${pdfCoord.x.toFixed(1)}pt  Y: ${pdfCoord.y.toFixed(1)}pt`;
  }
});

canvasWrapper.addEventListener('mouseleave', () => {
  statCursor.textContent = 'X: — Y: —';
});

overlayCanvas.addEventListener('mousedown', e => {
  if (!state.isLoaded) return;
  const { offsetX: x, offsetY: y } = e;

  if (state.activeTool === 'pan') {
    draw.isPanning = true;
    overlayCanvas.style.cursor = 'grabbing';
    draw.panStart = {
      x: e.clientX,
      y: e.clientY,
      scrollLeft: canvasArea.scrollLeft,
      scrollTop: canvasArea.scrollTop
    };
    return;
  }

  if (state.activeTool === 'select' || state.activeTool === 'move-area') {
    if (state.moveAreaSelection) {
      const { sx, sy, sw, sh } = state.moveAreaSelection;
      const dx = state.moveAreaSelection.dx || 0;
      const dy = state.moveAreaSelection.dy || 0;
      const destX = sx + dx;
      const destY = sy + dy;
      if (x >= destX && x <= destX + sw && y >= destY && y <= destY + sh) {
        state.moveAreaDrag = {
          dragging: true,
          startX: x,
          startY: y,
          currentX: x,
          currentY: y,
          elemStartX: sx,
          elemStartY: sy
        };
        overlayCanvas.style.cursor = 'grabbing';
        return;
      } else {
        cancelAreaSelection();
      }
    }

    const objBox = findObjectBoundingBox(pdfCanvas, x, y);
    if (objBox) {
      setLoading(true, 'Selecting component...');
      setTimeout(async () => {
        try {
          const { imgBytes, imgElement } = await capturePageRegion(objBox.x, objBox.y, objBox.width, objBox.height);
          state.moveAreaSelection = {
            sx: objBox.x,
            sy: objBox.y,
            sw: objBox.width,
            sh: objBox.height,
            imgBytes,
            imgElement,
            dx: 0,
            dy: 0
          };
          drawMoveAreaPreview();
          positionSelectionFloatBar();
        } catch (err) {
          console.error('[MagicSelectError]', err);
          showToast('Failed to select clicked component.', 'error');
          cancelAreaSelection();
        } finally {
          setLoading(false);
        }
      }, 50);
      return;
    }

    draw.active = true;
    draw.startX = x; draw.startY = y;
    draw.currentX = x; draw.currentY = y;
    return;
  }

  if (state.activeTool === 'text') {
    handleTextToolClick(x, y);
    return;
  }

  if (state.activeTool === 'image') {
    handleImageStamp(x, y);
    return;
  }

  if (state.activeTool === 'signature-stamp') {
    handleSignatureStamp(x, y);
    return;
  }

  if (['form-text', 'form-checkbox', 'form-dropdown'].includes(state.activeTool)) {
    handleFormFieldClick(x, y);
    return;
  }

  draw.active = true;
  draw.startX = x; draw.startY = y;
  draw.currentX = x; draw.currentY = y;
  draw.path = [{ x, y }];
});

overlayCanvas.addEventListener('mousemove', e => {
  const { offsetX: x, offsetY: y } = e;

  if (draw.isPanning) {
    const dx = e.clientX - draw.panStart.x;
    const dy = e.clientY - draw.panStart.y;
    canvasArea.scrollLeft = draw.panStart.scrollLeft - dx;
    canvasArea.scrollTop = draw.panStart.scrollTop - dy;
    return;
  }

  if (state.activeTool === 'select' || state.activeTool === 'move-area') {
    if (state.moveAreaDrag && state.moveAreaDrag.dragging) {
      state.moveAreaDrag.currentX = x;
      state.moveAreaDrag.currentY = y;
      drawMoveAreaPreview();
      positionSelectionFloatBar();
      return;
    }
    if (draw.active) {
      draw.currentX = x;
      draw.currentY = y;
      drawSelectionBoxPreview(draw.startX, draw.startY, x, y);
      return;
    }

    // Hover cursor styling when inside selection box
    if (state.moveAreaSelection) {
      const { sx, sy, sw, sh } = state.moveAreaSelection;
      const dx = state.moveAreaSelection.dx || 0;
      const dy = state.moveAreaSelection.dy || 0;
      const destX = sx + dx;
      const destY = sy + dy;
      if (x >= destX && x <= destX + sw && y >= destY && y <= destY + sh) {
        overlayCanvas.style.cursor = 'move';
      } else {
        overlayCanvas.style.cursor = 'crosshair';
      }
    }
    return;
  }

  if (!draw.active) return;
  draw.currentX = x; draw.currentY = y;

  const cfg = getToolConfig();

  switch (state.activeTool) {
    case 'highlight':
      drawHighlightPreview(draw.startX, draw.startY, x, y, cfg); break;
    case 'pen':
      styleOverlay(cfg);
      overlayCtx.beginPath();
      overlayCtx.moveTo(draw.path[draw.path.length - 1].x, draw.path[draw.path.length - 1].y);
      overlayCtx.lineTo(x, y);
      overlayCtx.stroke();
      draw.path.push({ x, y });
      break;
    case 'rectangle':
      drawRectPreview(draw.startX, draw.startY, x, y, cfg); break;
    case 'ellipse':
      drawEllipsePreview(draw.startX, draw.startY, x, y, cfg); break;
    case 'line':
      drawLinePreview(draw.startX, draw.startY, x, y, cfg); break;
    case 'whiteout':
      drawRectPreview(draw.startX, draw.startY, x, y, { color: '#ffffff', stroke: 1, opacity: 1, fill: true }); break;
    case 'redact':
      drawRectPreview(draw.startX, draw.startY, x, y, { color: '#000000', stroke: 1, opacity: 1, fill: true }); break;
    case 'link':
      drawRectPreview(draw.startX, draw.startY, x, y, { color: '#7c6df3', stroke: 1, opacity: 0.5, fill: false }); break;
  }
});

overlayCanvas.addEventListener('mouseup', async e => {
  if (draw.isPanning) {
    draw.isPanning = false;
    overlayCanvas.style.cursor = 'grab';
    return;
  }

  if (state.activeTool === 'select' || state.activeTool === 'move-area') {
    if (state.moveAreaDrag && state.moveAreaDrag.dragging) {
      state.moveAreaDrag.dragging = false;
      overlayCanvas.style.cursor = 'move';

      const dx = state.moveAreaDrag.currentX - state.moveAreaDrag.startX;
      const dy = state.moveAreaDrag.currentY - state.moveAreaDrag.startY;

      state.moveAreaSelection.dx = (state.moveAreaSelection.dx || 0) + dx;
      state.moveAreaSelection.dy = (state.moveAreaSelection.dy || 0) + dy;
      state.moveAreaDrag = null;

      drawMoveAreaPreview();
      positionSelectionFloatBar();
      return;
    }

    if (draw.active) {
      draw.active = false;
      draw.currentX = e.offsetX;
      draw.currentY = e.offsetY;

      const sx = Math.min(draw.startX, draw.currentX);
      const sy = Math.min(draw.startY, draw.currentY);
      const sw = Math.abs(draw.currentX - draw.startX);
      const sh = Math.abs(draw.currentY - draw.startY);

      if (sw < 5 || sh < 5) {
        cancelAreaSelection();
        return;
      }

      setLoading(true, 'Capturing selection...');
      try {
        const { imgBytes, imgElement } = await capturePageRegion(sx, sy, sw, sh);
        state.moveAreaSelection = { sx, sy, sw, sh, imgBytes, imgElement, dx: 0, dy: 0 };
        drawMoveAreaPreview();
        positionSelectionFloatBar();
      } catch (err) {
        console.error('[CaptureRegionError]', err);
        showToast('Failed to capture selection.', 'error');
        cancelAreaSelection();
      } finally {
        setLoading(false);
      }
      return;
    }
  }

  if (!draw.active) return;
  draw.active = false;
  draw.currentX = e.offsetX;
  draw.currentY = e.offsetY;

  const tool = state.activeTool;
  if (tool === 'select' || tool === 'pan' || tool === 'text' || tool === 'image' || tool === 'signature-stamp' || ['form-text', 'form-checkbox', 'form-dropdown'].includes(tool)) return;

  const cfg = getToolConfig();

  // Minimum drag threshold (avoid accidental single-pixel commits)
  const dx = Math.abs(draw.currentX - draw.startX);
  const dy = Math.abs(draw.currentY - draw.startY);
  if (dx < 3 && dy < 3 && tool !== 'pen') { clearOverlay(); return; }

  if (tool === 'link') {
    showLinkPrompt(draw.startX, draw.startY, draw.currentX, draw.currentY);
    return;
  }

  await commitDrawing(tool, cfg);
});

overlayCanvas.addEventListener('mouseleave', () => {
  if (draw.isPanning) {
    draw.isPanning = false;
    overlayCanvas.style.cursor = 'grab';
  }
});

/* â”€â”€ Commit drawing to PDF â”€â”€ */
async function commitDrawing(tool, cfg) {
  setLoading(true, 'Applyingâ€¦');
  try {
    await pushToUndo();
    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];
    const color = hexToRgb(cfg.color);

    const start = canvasToPdf(draw.startX, draw.startY);
    const end = canvasToPdf(draw.currentX, draw.currentY);

    switch (tool) {
      case 'highlight': {
        const x = Math.min(start.x, end.x);
        const y = Math.min(start.y, end.y);
        const w = Math.abs(end.x - start.x);
        const h = Math.abs(end.y - start.y);
        page.drawRectangle({ x, y, width: w, height: h, color, opacity: 0.38, borderWidth: 0 });
        break;
      }
      case 'pen': {
        // Convert all path points and draw line segments
        for (let i = 1; i < draw.path.length; i++) {
          const p1 = canvasToPdf(draw.path[i - 1].x, draw.path[i - 1].y);
          const p2 = canvasToPdf(draw.path[i].x, draw.path[i].y);
          page.drawLine({
            start: { x: p1.x, y: p1.y }, end: { x: p2.x, y: p2.y },
            thickness: cfg.stroke, color, opacity: cfg.opacity
          });
        }
        break;
      }
      case 'rectangle': {
        const x = Math.min(start.x, end.x);
        const y = Math.min(start.y, end.y);
        const w = Math.abs(end.x - start.x);
        const h = Math.abs(end.y - start.y);
        page.drawRectangle({
          x, y, width: w, height: h,
          color: cfg.fill ? color : undefined,
          borderColor: color,
          borderWidth: cfg.stroke,
          opacity: cfg.opacity,
        });
        break;
      }
      case 'ellipse': {
        const cx = (start.x + end.x) / 2;
        const cy = (start.y + end.y) / 2;
        const rx = Math.abs(end.x - start.x) / 2;
        const ry = Math.abs(end.y - start.y) / 2;
        page.drawEllipse({
          x: cx, y: cy, xScale: rx, yScale: ry,
          color: cfg.fill ? color : undefined,
          borderColor: color,
          borderWidth: cfg.stroke,
          opacity: cfg.opacity,
        });
        break;
      }
      case 'line': {
        page.drawLine({
          start: { x: start.x, y: start.y },
          end: { x: end.x, y: end.y },
          thickness: cfg.stroke, color, opacity: cfg.opacity,
        });
        break;
      }
      case 'whiteout':
      case 'redact': {
        const pageNum = state.currentPage;
        const page = await state.pdfJsDoc.getPage(pageNum);
        const scale = 2.5; // High quality 2.5x scale rasterization
        const viewport = page.getViewport({ scale: scale });

        const offscreenCanvas = document.createElement('canvas');
        offscreenCanvas.width = viewport.width;
        offscreenCanvas.height = viewport.height;
        const offCtx = offscreenCanvas.getContext('2d');

        // Render current PDF page content to the off-screen canvas
        await page.render({ canvasContext: offCtx, viewport: viewport }).promise;

        // Overlay the redact/whiteout box directly onto the canvas pixels
        const scaleFactor = scale / state.zoom;
        const ox = Math.min(draw.startX, draw.currentX) * scaleFactor;
        const oy = Math.min(draw.startY, draw.currentY) * scaleFactor;
        const ow = Math.abs(draw.currentX - draw.startX) * scaleFactor;
        const oh = Math.abs(draw.currentY - draw.startY) * scaleFactor;

        offCtx.fillStyle = tool === 'whiteout' ? '#ffffff' : '#000000';
        offCtx.fillRect(ox, oy, ow, oh);

        // Convert the canvas to flat PNG bytes
        const imgDataUrl = offscreenCanvas.toDataURL('image/png');
        const response = await fetch(imgDataUrl);
        const imgBytes = new Uint8Array(await response.arrayBuffer());

        // Embed PNG and insert replacement page in pdf-lib
        const embeddedImg = await state.pdfLibDoc.embedPng(imgBytes);
        const vpScale1 = page.getViewport({ scale: 1 });
        const vpWidth = vpScale1.width;
        const vpHeight = vpScale1.height;

        const newPage = state.pdfLibDoc.insertPage(pageNum - 1, [vpWidth, vpHeight]);
        newPage.drawImage(embeddedImg, { x: 0, y: 0, width: vpWidth, height: vpHeight });
        state.pdfLibDoc.removePage(pageNum);
        break;
      }
    }

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    await loadPdfFromBytes(bytes, false);

  } catch (err) {
    console.error('[commitDrawing]', err);
    showToast('Failed to apply drawing.', 'error');
  } finally {
    setLoading(false);
    clearOverlay();
    draw.path = [];
  }
}

/* ================================================================
   SECTION 14 â€” TEXT TOOL (click-to-place)
================================================================ */
let textClickPos = { canvasX: 0, canvasY: 0 };

function handleTextToolClick(cx, cy) {
  const cfg = getToolConfig();

  textClickPos = { canvasX: cx, canvasY: cy };

  // Position and style the floating input
  floatingTextBox.style.left = `${cx}px`;
  floatingTextBox.style.top = `${cy}px`;
  floatingTextBox.style.fontSize = `${cfg.fontSize * state.zoom}px`;
  floatingTextBox.style.color = cfg.color;
  floatingTextBox.style.display = 'block';
  floatingTextBox.value = '';
  floatingTextBox.focus();
  // Show floating edit toolbar near text box
  flEditToolbar.style.left = `${cx + 10}px`;
  flEditToolbar.style.top = `${cy + 10}px`;
  flEditToolbar.style.display = 'flex';
}

async function getDevanagariFont() {
  if (!state.embeddedDevanagariFont) {
    const fontPath = _path.join(__dirname, 'libs/fonts/NotoSansDevanagari-Regular.ttf');
    const fontBytes = _fs.readFileSync(fontPath);
    state.embeddedDevanagariFont = await state.pdfLibDoc.embedFont(new Uint8Array(fontBytes));
  }
  return state.embeddedDevanagariFont;
}

async function commitText() {
  const text = floatingTextBox.value.trim();
  cancelFloatingText();
  if (!text || !state.isLoaded) return;

  const cfg = getToolConfig();
  // Determine if text contains Hindi characters
  const containsHindi = /[\u0900-\u097F]/.test(text);
  setLoading(true, 'Adding textâ€¦');
  try {
    await pushToUndo();
    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];
    const { width } = page.getSize();

    if (containsHindi) {
      var font = await getDevanagariFont();
    } else {
      if (!state.embeddedFont) {
        state.embeddedFont = await state.pdfLibDoc.embedFont(PDFLib.StandardFonts.Helvetica);
      }
      var font = state.embeddedFont;
    }
    const pdfPos = canvasToPdf(textClickPos.canvasX, textClickPos.canvasY);

    // Clamp to page bounds
    const pdfX = Math.max(0, Math.min(pdfPos.x, width));
    const pdfY = Math.max(0, pdfPos.y);

    page.drawText(text, {
      x: pdfX, y: pdfY,
      size: cfg.fontSize, font,
      color: hexToRgb(cfg.color),
    });

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    await loadPdfFromBytes(bytes, false);
    showToast('Text added âœ¨', 'success', 1800);
  } catch (err) {
    console.error('[commitText]', err);
    showToast('Failed to add text.', 'error');
  } finally {
    setLoading(false);
  }
}

function cancelFloatingText() {
  floatingTextBox.style.display = 'none';
  floatingTextBox.value = '';
}

floatingTextBox.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); commitText(); }
  if (e.key === 'Escape') cancelFloatingText();
});

// Click outside float box â†’ commit
document.addEventListener('mousedown', e => {
  if (floatingTextBox.style.display !== 'none' && !floatingTextBox.contains(e.target)) {
    commitText();
  }
});

/* ================================================================
   SECTION 15 â€” IMAGE STAMP TOOL
================================================================ */
async function handleImageStamp(cx, cy) {
  if (!state.pendingImage) {
    showToast('Load an image first (Files â†’ Image Stamp).', 'warning');
    return;
  }

  const cfg = getToolConfig();
  setLoading(true, 'Stamping imageâ€¦');
  try {
    await pushToUndo();
    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];

    const { bytes, type, naturalW, naturalH } = state.pendingImage;
    let embeddedImg;
    if (type === 'png') embeddedImg = await state.pdfLibDoc.embedPng(bytes);
    else embeddedImg = await state.pdfLibDoc.embedJpg(bytes);

    // Scale the image
    const scaledW = naturalW * cfg.imgScale;
    const scaledH = naturalH * cfg.imgScale;

    // Convert click position to PDF coords, center image on click
    const pdfPos = canvasToPdf(cx, cy);
    const x = pdfPos.x - scaledW / 2;
    const y = pdfPos.y - scaledH / 2;

    page.drawImage(embeddedImg, { x, y, width: scaledW, height: scaledH, opacity: cfg.opacity });

    const bytes2 = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    await loadPdfFromBytes(bytes2, false);
    showToast('Image stamped!', 'success');
  } catch (err) {
    console.error('[imageStamp]', err);
    showToast('Failed to stamp image.', 'error');
  } finally {
    setLoading(false);
  }
}

/* ================================================================
   SECTION 16 â€” ZOOM CONTROLS
================================================================ */
const ZOOM_STEP = 0.15, ZOOM_MIN = 0.3, ZOOM_MAX = 4.0;

btnZoomIn.addEventListener('click', async () => {
  if (!state.isLoaded) return;
  state.zoom = Math.min(state.zoom + ZOOM_STEP, ZOOM_MAX);
  updateZoomLabel(); await renderPage(state.currentPage);
});
btnZoomOut.addEventListener('click', async () => {
  if (!state.isLoaded) return;
  state.zoom = Math.max(state.zoom - ZOOM_STEP, ZOOM_MIN);
  updateZoomLabel(); await renderPage(state.currentPage);
});

btnFitWidth.addEventListener('click', async () => {
  if (!state.isLoaded) return;
  const page = await state.pdfJsDoc.getPage(state.currentPage);
  const vp1 = page.getViewport({ scale: 1 });
  state.zoom = Math.min(Math.max((canvasArea.clientWidth - 48) / vp1.width, ZOOM_MIN), ZOOM_MAX);
  updateZoomLabel(); await renderPage(state.currentPage);
});

canvasArea.addEventListener('wheel', async e => {
  if (!state.isLoaded || !e.ctrlKey) return;
  e.preventDefault();
  state.zoom = e.deltaY < 0
    ? Math.min(state.zoom + ZOOM_STEP, ZOOM_MAX)
    : Math.max(state.zoom - ZOOM_STEP, ZOOM_MIN);
  updateZoomLabel(); await renderPage(state.currentPage);
}, { passive: false });

/* ================================================================
   SECTION 17 â€” PAGE NAVIGATION
================================================================ */
async function goToPage(n) {
  let p = parseInt(n, 10);
  if (isNaN(p) || p < 1) p = 1;
  if (p > state.totalPages) p = state.totalPages;
  if (p === state.currentPage) return;
  await renderPage(p);
}

btnPrev.addEventListener('click', () => goToPage(state.currentPage - 1));
btnNext.addEventListener('click', () => goToPage(state.currentPage + 1));
pageInput.addEventListener('keydown', e => { if (e.key === 'Enter') goToPage(pageInput.value); });
pageInput.addEventListener('blur', () => goToPage(pageInput.value));

/* ================================================================
   SECTION 18 â€” SIDEBAR TABS
================================================================ */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active'); btn.setAttribute('aria-selected', 'true');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

/* ================================================================
   SECTION 19 â€” TOOLBAR TOOL BUTTONS
================================================================ */
document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => setTool(btn.dataset.tool));
});

/* ================================================================
   SECTION 20 â€” TOOL OPTIONS LIVE UPDATES
================================================================ */
toptOpacity.addEventListener('input', () => {
  toptOpacityVal.textContent = `${toptOpacity.value}%`;
});

toptColor.addEventListener('input', () => {
  if (state.activeEditingTextItem) {
    state.activeEditingTextItem.style.color = toptColor.value;
    state.activeEditingTextItem.style.setProperty('--edit-color', toptColor.value);
    state.activeEditingTextItem.dataset.pdfColor = toptColor.value;
    if (flTextColor) flTextColor.value = toptColor.value; // Sync with floating toolbar
  }
});

toptFontsize.addEventListener('input', () => {
  if (state.activeEditingTextItem) {
    const newSize = parseInt(toptFontsize.value, 10) || 18;
    state.activeEditingTextItem.style.fontSize = `${newSize * state.zoom}px`;
    state.activeEditingTextItem.style.height = `${newSize * state.zoom}px`;
    state.activeEditingTextItem.dataset.pdfH = newSize;
    if (flFontVal) flFontVal.textContent = newSize; // Sync with floating toolbar
  }
});

/* ================================================================
   SECTION 21 â€” KEYBOARD SHORTCUTS
================================================================ */
let spacePressed = false;
let previousTool = 'select';

document.addEventListener('keydown', async e => {
  // Always handle Ctrl+Z / Ctrl+Y
  if (e.ctrlKey && e.key === 'z') { e.preventDefault(); await performUndo(); return; }
  if (e.ctrlKey && (e.key === 'y' || (e.shiftKey && e.key === 'z'))) {
    e.preventDefault(); await performRedo(); return;
  }

  // Ctrl+B sidebar toggle
  if (e.ctrlKey && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    toggleSidebar();
    return;
  }

  // Ctrl+F search toggle
  if (e.ctrlKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    if (!btnSearchToggle.disabled) {
      btnSearchToggle.click();
    }
    return;
  }

  const inInput = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA';

  // Spacebar temporary pan tool
  if (e.key === ' ' && !inInput && !spacePressed) {
    e.preventDefault();
    spacePressed = true;
    previousTool = state.activeTool;
    setTool('pan');
    return;
  }

  // Tool shortcuts (only when not typing)
  if (!inInput) {
    const toolMap = {
      v: 'select', t: 'text', h: 'highlight', p: 'pen',
      r: 'rectangle', e: 'ellipse', l: 'line', i: 'image',
      w: 'whiteout', d: 'redact', k: 'link', x: 'edit-text',
      m: 'move-area'
    };
    if (toolMap[e.key.toLowerCase()]) { setTool(toolMap[e.key.toLowerCase()]); return; }

    if (e.key.toLowerCase() === 's') {
      signatureModal.style.display = 'flex';
      resetSignatureCanvas();
      return;
    }

    if (e.key === 'Enter') {
      if (state.moveAreaSelection) {
        e.preventDefault();
        await applyAreaSelection();
        return;
      }
    }

    if (e.key === 'Escape') {
      cancelFloatingText();
      cancelAreaSelection();
      setTool('select');
      return;
    }

    switch (e.key) {
      case 'ArrowRight': case 'PageDown':
        if (state.currentPage < state.totalPages) await renderPage(state.currentPage + 1); break;
      case 'ArrowLeft': case 'PageUp':
        if (state.currentPage > 1) await renderPage(state.currentPage - 1); break;
      case '+': case '=':
        if (state.isLoaded) { state.zoom = Math.min(state.zoom + ZOOM_STEP, ZOOM_MAX); updateZoomLabel(); await renderPage(state.currentPage); } break;
      case '-':
        if (state.isLoaded) { state.zoom = Math.max(state.zoom - ZOOM_STEP, ZOOM_MIN); updateZoomLabel(); await renderPage(state.currentPage); } break;
    }
  }
});

document.addEventListener('keyup', e => {
  if (e.key === ' ' && spacePressed) {
    spacePressed = false;
    setTool(previousTool);
  }
});

// History sidebar buttons
btnUndo.addEventListener('click', performUndo);
btnRedo.addEventListener('click', performRedo);
sbUndo.addEventListener('click', performUndo);
sbRedo.addEventListener('click', performRedo);

/* ================================================================
   SECTION 22 â€” SEJDA ADVANCED FUNCTIONALITY HELPERS
================================================================ */

// â”€â”€ 1. Hyperlink Annotation â”€â”€
const linkPromptOverlay = document.getElementById('link-prompt-overlay');
const linkUrlInput = document.getElementById('link-url-input');
const btnLinkCancel = document.getElementById('btn-link-cancel');
const btnLinkSave = document.getElementById('btn-link-save');

function showLinkPrompt(sx, sy, ex, ey) {
  state.pendingLinkCoords = { sx, sy, ex, ey };
  linkPromptOverlay.style.display = 'flex';
  linkUrlInput.focus();
}

function closeLinkPrompt() {
  linkPromptOverlay.style.display = 'none';
  state.pendingLinkCoords = null;
  clearOverlay();
}

async function commitLink() {
  const url = linkUrlInput.value.trim();
  if (!url || !state.pendingLinkCoords || !state.isLoaded) {
    closeLinkPrompt();
    return;
  }

  setLoading(true, 'Adding link...');
  try {
    await pushToUndo();
    const { sx, sy, ex, ey } = state.pendingLinkCoords;
    const start = canvasToPdf(sx, sy);
    const end = canvasToPdf(ex, ey);

    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);

    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];

    const linkAnnotation = state.pdfLibDoc.context.register(
      state.pdfLibDoc.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [x, y, x + w, y + h],
        Border: [0, 0, 0],
        A: {
          Type: 'Action',
          S: 'URI',
          URI: PDFLib.PDFString.of(url)
        }
      })
    );

    let annots = page.node.get(PDFLib.PDFName.of('Annots'));
    if (!annots) {
      annots = state.pdfLibDoc.context.newArray();
      page.node.set(PDFLib.PDFName.of('Annots'), annots);
    }
    annots.push(linkAnnotation);

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    await loadPdfFromBytes(bytes, false);
    showToast('Hyperlink added successfully!', 'success');
  } catch (err) {
    console.error('[commitLink]', err);
    showToast('Failed to create hyperlink.', 'error');
  } finally {
    setLoading(false);
    closeLinkPrompt();
    setTool('select');
  }
}

btnLinkCancel.addEventListener('click', closeLinkPrompt);
btnLinkSave.addEventListener('click', commitLink);
linkUrlInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') commitLink();
  if (e.key === 'Escape') closeLinkPrompt();
});

// â”€â”€ 2. Interactive Form Fields â”€â”€
async function handleFormFieldClick(cx, cy) {
  const tool = state.activeTool;
  if (!state.isLoaded) return;

  setLoading(true, 'Creating form field...');
  try {
    await pushToUndo();
    const pdfPos = canvasToPdf(cx, cy);
    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];
    const form = state.pdfLibDoc.getForm();

    const id = `${tool}_${Date.now()}`;

    if (tool === 'form-text') {
      const textField = form.createTextField(id);
      textField.setText('');
      textField.addToPage(page, {
        x: pdfPos.x,
        y: pdfPos.y - 10,
        width: 120,
        height: 20
      });
    } else if (tool === 'form-checkbox') {
      const checkbox = form.createCheckBox(id);
      checkbox.addToPage(page, {
        x: pdfPos.x - 9,
        y: pdfPos.y - 9,
        width: 18,
        height: 18
      });
    } else if (tool === 'form-dropdown') {
      const dropdown = form.createDropdown(id);
      dropdown.setOptions(['Select Option', 'Yes', 'No', 'N/A']);
      dropdown.addToPage(page, {
        x: pdfPos.x,
        y: pdfPos.y - 10,
        width: 100,
        height: 20
      });
    }

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    await loadPdfFromBytes(bytes, false);
    showToast('Interactive Form Field added! âœ¨', 'success');
  } catch (err) {
    console.error('[formField]', err);
    showToast('Failed to add form field.', 'error');
  } finally {
    setLoading(false);
    setTool('select');
  }
}

// â”€â”€ 3. Interactive Signature Tool â”€â”€
const signatureModal = document.getElementById('signature-modal');
const btnSigClose = document.getElementById('btn-sig-close');
const sigCanvas = document.getElementById('sig-canvas');
const btnSigDrawClear = document.getElementById('btn-sig-draw-clear');
const sigTypeInput = document.getElementById('sig-type-input');
const sigImageUpload = document.getElementById('sig-image-upload');
const btnSigUploadSelect = document.getElementById('btn-sig-upload-select');
const sigUploadPreview = document.getElementById('sig-upload-preview');
const btnSigAdd = document.getElementById('btn-sig-add');

let activeSigTab = 'draw';
let activeSigFont = 'Pacifico';
const sigCtx = sigCanvas.getContext('2d');
let drawingSig = false;

sigCtx.strokeStyle = '#000000';
sigCtx.lineWidth = 3;
sigCtx.lineCap = 'round';

let selectedSigColor = '#000000';
let sigLastPoint = null;
let sigMidPoint = null;

// Ink Color Picker listener wiring
document.querySelectorAll('.sig-color-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sig-color-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedSigColor = btn.dataset.color;
    sigCtx.strokeStyle = selectedSigColor;
  });
});

sigCanvas.addEventListener('mousedown', e => {
  drawingSig = true;
  const rect = sigCanvas.getBoundingClientRect();
  sigLastPoint = { x: e.clientX - rect.left, y: e.clientY - rect.top };

  sigCtx.strokeStyle = selectedSigColor;
  sigCtx.beginPath();
  sigCtx.arc(sigLastPoint.x, sigLastPoint.y, sigCtx.lineWidth / 2, 0, Math.PI * 2);
  sigCtx.fillStyle = sigCtx.strokeStyle;
  sigCtx.fill();
});

sigCanvas.addEventListener('mousemove', e => {
  if (!drawingSig) return;
  const rect = sigCanvas.getBoundingClientRect();
  const currentPoint = { x: e.clientX - rect.left, y: e.clientY - rect.top };

  const midX = (sigLastPoint.x + currentPoint.x) / 2;
  const midY = (sigLastPoint.y + currentPoint.y) / 2;
  const currentMidPoint = { x: midX, y: midY };

  sigCtx.strokeStyle = selectedSigColor;
  if (sigMidPoint) {
    sigCtx.beginPath();
    sigCtx.moveTo(sigMidPoint.x, sigMidPoint.y);
    sigCtx.quadraticCurveTo(sigLastPoint.x, sigLastPoint.y, currentMidPoint.x, currentMidPoint.y);
    sigCtx.stroke();
  } else {
    sigCtx.beginPath();
    sigCtx.moveTo(sigLastPoint.x, sigLastPoint.y);
    sigCtx.lineTo(currentMidPoint.x, currentMidPoint.y);
    sigCtx.stroke();
  }

  sigLastPoint = currentPoint;
  sigMidPoint = currentMidPoint;
});

sigCanvas.addEventListener('mouseup', () => {
  drawingSig = false;
  sigLastPoint = null;
  sigMidPoint = null;
});
sigCanvas.addEventListener('mouseleave', () => {
  drawingSig = false;
  sigLastPoint = null;
  sigMidPoint = null;
});

sigCanvas.addEventListener('touchstart', e => {
  e.preventDefault();
  drawingSig = true;
  const rect = sigCanvas.getBoundingClientRect();
  const touch = e.touches[0];
  sigLastPoint = { x: touch.clientX - rect.left, y: touch.clientY - rect.top };

  sigCtx.strokeStyle = selectedSigColor;
  sigCtx.beginPath();
  sigCtx.arc(sigLastPoint.x, sigLastPoint.y, sigCtx.lineWidth / 2, 0, Math.PI * 2);
  sigCtx.fillStyle = sigCtx.strokeStyle;
  sigCtx.fill();
});

sigCanvas.addEventListener('touchmove', e => {
  e.preventDefault();
  if (!drawingSig) return;
  const rect = sigCanvas.getBoundingClientRect();
  const touch = e.touches[0];
  const currentPoint = { x: touch.clientX - rect.left, y: touch.clientY - rect.top };

  const midX = (sigLastPoint.x + currentPoint.x) / 2;
  const midY = (sigLastPoint.y + currentPoint.y) / 2;
  const currentMidPoint = { x: midX, y: midY };

  sigCtx.strokeStyle = selectedSigColor;
  if (sigMidPoint) {
    sigCtx.beginPath();
    sigCtx.moveTo(sigMidPoint.x, sigMidPoint.y);
    sigCtx.quadraticCurveTo(sigLastPoint.x, sigLastPoint.y, currentMidPoint.x, currentMidPoint.y);
    sigCtx.stroke();
  } else {
    sigCtx.beginPath();
    sigCtx.moveTo(sigLastPoint.x, sigLastPoint.y);
    sigCtx.lineTo(currentMidPoint.x, currentMidPoint.y);
    sigCtx.stroke();
  }

  sigLastPoint = currentPoint;
  sigMidPoint = currentMidPoint;
});

sigCanvas.addEventListener('touchend', () => {
  drawingSig = false;
  sigLastPoint = null;
  sigMidPoint = null;
});

btnSigDrawClear.addEventListener('click', resetSignatureCanvas);

function resetSignatureCanvas() {
  sigCtx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
  sigCtx.strokeStyle = selectedSigColor;
}

btnSigClose.addEventListener('click', () => {
  signatureModal.style.display = 'none';
  setTool('select');
});

document.querySelectorAll('.sig-tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sig-tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
    document.querySelectorAll('.sig-tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    activeSigTab = btn.dataset.sigTab;
    document.getElementById(`sig-panel-${activeSigTab}`).classList.add('active');
  });
});

document.querySelectorAll('.sig-font-option').forEach(opt => {
  opt.addEventListener('click', () => {
    document.querySelectorAll('.sig-font-option').forEach(o => o.classList.remove('active'));
    opt.classList.add('active');
    activeSigFont = opt.dataset.font;
  });
});

sigTypeInput.addEventListener('input', () => {
  const val = sigTypeInput.value || 'Name';
  document.querySelectorAll('.sig-font-option').forEach(opt => {
    opt.textContent = val;
  });
});

btnSigUploadSelect.addEventListener('click', () => sigImageUpload.click());
sigImageUpload.addEventListener('change', async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    sigUploadPreview.src = reader.result;
    sigUploadPreview.style.display = 'block';
  };
  reader.readAsDataURL(file);
});

btnSigAdd.addEventListener('click', async () => {
  let imgBase64 = '';

  if (activeSigTab === 'draw') {
    const blank = document.createElement('canvas');
    blank.width = sigCanvas.width;
    blank.height = sigCanvas.height;
    if (sigCanvas.toDataURL() === blank.toDataURL()) {
      showToast('Please draw a signature first.', 'warning');
      return;
    }
    imgBase64 = sigCanvas.toDataURL('image/png');
  } else if (activeSigTab === 'type') {
    const text = sigTypeInput.value.trim();
    if (!text) {
      showToast('Please type a signature.', 'warning');
      return;
    }

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 460;
    tempCanvas.height = 200;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.clearRect(0, 0, tempCanvas.width, tempCanvas.height);

    tempCtx.fillStyle = selectedSigColor;
    tempCtx.textAlign = 'center';
    tempCtx.textBaseline = 'middle';

    if (activeSigFont === 'Pacifico') {
      tempCtx.font = '42px Pacifico';
    } else if (activeSigFont === 'Caveat') {
      tempCtx.font = '54px Caveat';
    } else if (activeSigFont === 'Sacramento') {
      tempCtx.font = '54px Sacramento';
    } else if (activeSigFont === 'Alex Brush') {
      tempCtx.font = '54px "Alex Brush"';
    } else {
      tempCtx.font = '54px Caveat';
    }

    tempCtx.fillText(text, tempCanvas.width / 2, tempCanvas.height / 2);
    imgBase64 = tempCanvas.toDataURL('image/png');
  } else if (activeSigTab === 'upload') {
    if (!sigUploadPreview.src) {
      showToast('Please select a signature image.', 'warning');
      return;
    }
    imgBase64 = sigUploadPreview.src;
  }

  const base64Data = imgBase64.split(',')[1];
  const binaryStr = atob(base64Data);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }

  state.pendingSignature = {
    bytes: bytes.buffer,
    naturalW: 240,
    naturalH: 100
  };

  signatureModal.style.display = 'none';
  setTool('signature-stamp');
  showToast('Signature loaded. Click on PDF page to place it.', 'info');
});

async function handleSignatureStamp(cx, cy) {
  if (!state.pendingSignature) {
    showToast('Signature not created.', 'warning');
    return;
  }

  const cfg = getToolConfig();
  setLoading(true, 'Stamping signatureâ€¦');
  try {
    await pushToUndo();
    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];

    const { bytes, naturalW, naturalH } = state.pendingSignature;
    const embeddedImg = await state.pdfLibDoc.embedPng(bytes);

    const scaledW = naturalW * cfg.imgScale;
    const scaledH = naturalH * cfg.imgScale;

    const pdfPos = canvasToPdf(cx, cy);
    const x = pdfPos.x - scaledW / 2;
    const y = pdfPos.y - scaledH / 2;

    page.drawImage(embeddedImg, {
      x, y,
      width: scaledW,
      height: scaledH,
      opacity: cfg.opacity
    });

    const bytes2 = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    await loadPdfFromBytes(bytes2, false);
    showToast('Signature stamped! âœï¸', 'success');
  } catch (err) {
    console.error('[signatureStamp]', err);
    showToast('Failed to stamp signature.', 'error');
  } finally {
    setLoading(false);
    setTool('select');
  }
}

// â”€â”€ 4. Watermarks & Page Numbers â”€â”€
const watermarkText = document.getElementById('watermark-text');
const watermarkSize = document.getElementById('watermark-size');
const watermarkColor = document.getElementById('watermark-color');
const watermarkOpacity = document.getElementById('watermark-opacity');

const pgnumPos = document.getElementById('pgnum-pos');
const pgnumSize = document.getElementById('pgnum-size');
const pgnumColor = document.getElementById('pgnum-color');

btnApplyWatermark.addEventListener('click', async () => {
  const text = watermarkText.value.trim() || 'CONFIDENTIAL';
  const size = parseInt(watermarkSize.value, 10) || 48;
  const color = hexToRgb(watermarkColor.value);
  const opacity = (parseInt(watermarkOpacity.value, 10) || 20) / 100;

  if (!state.isLoaded) return;
  setLoading(true, 'Applying watermarkâ€¦');
  try {
    await pushToUndo();
    const pages = state.pdfLibDoc.getPages();
    const font = await state.pdfLibDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);

    for (const page of pages) {
      const { width, height } = page.getSize();
      page.drawText(text, {
        x: width / 2 - (text.length * size * 0.3),
        y: height / 2,
        size,
        font,
        color,
        opacity,
        rotate: PDFLib.degrees(45)
      });
    }

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    await loadPdfFromBytes(bytes, false);
    showToast('Watermark applied to all pages!', 'success');
  } catch (err) {
    console.error('[watermark]', err);
    showToast('Failed to apply watermark.', 'error');
  } finally {
    setLoading(false);
  }
});

btnApplyPgnumbers.addEventListener('click', async () => {
  const pos = pgnumPos.value;
  const size = parseInt(pgnumSize.value, 10) || 12;
  const color = hexToRgb(pgnumColor.value);

  if (!state.isLoaded) return;
  setLoading(true, 'Applying page numbersâ€¦');
  try {
    await pushToUndo();
    const pages = state.pdfLibDoc.getPages();
    const font = await state.pdfLibDoc.embedFont(PDFLib.StandardFonts.Helvetica);

    let index = 1;
    for (const page of pages) {
      const { width, height } = page.getSize();
      const text = `Page ${index} of ${pages.length}`;

      let x = 30;
      let y = 30;

      if (pos.includes('top')) {
        y = height - 30;
      }

      if (pos.includes('center')) {
        x = width / 2 - (text.length * size * 0.25);
      } else if (pos.includes('right')) {
        x = width - 110;
      }

      page.drawText(text, {
        x, y,
        size,
        font,
        color
      });
      index++;
    }

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    await loadPdfFromBytes(bytes, false);
    showToast('Page numbers applied successfully!', 'success');
  } catch (err) {
    console.error('[pageNumbers]', err);
    showToast('Failed to apply page numbers.', 'error');
  } finally {
    setLoading(false);
  }
});

// â”€â”€ 5. Merge PDF â”€â”€
btnMergePdf.addEventListener('click', () => {
  pdfMergeUpload.click();
});

pdfMergeUpload.addEventListener('change', async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!isValidPdf(file)) {
    showToast('Please select a valid PDF file.', 'error');
    return;
  }

  setLoading(true, 'Merging PDFsâ€¦');
  try {
    await pushToUndo();
    const otherBytes = new Uint8Array(await file.arrayBuffer());
    const otherDoc = await PDFLib.PDFDocument.load(otherBytes, { ignoreEncryption: true });

    const copiedPages = await state.pdfLibDoc.copyPages(otherDoc, otherDoc.getPageIndices());
    copiedPages.forEach(page => {
      state.pdfLibDoc.addPage(page);
    });

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    await loadPdfFromBytes(bytes, false);
    showToast(`Merged pages from "${file.name}"!`, 'success');
  } catch (err) {
    console.error('[merge]', err);
    showToast('Failed to merge PDF files.', 'error');
  } finally {
    setLoading(false);
    pdfMergeUpload.value = '';
  }
});

// â”€â”€ 6. Edit Existing Text â”€â”€
async function renderTextLayer(page) {
  if (!textLayerDiv) return;
  textLayerDiv.innerHTML = '';

  try {
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: state.zoom });

    textLayerDiv.style.width = `${viewport.width}px`;
    textLayerDiv.style.height = `${viewport.height}px`;

    textContent.items.forEach((item, idx) => {
      if (!item.str.trim()) return;

      const tx = item.transform[4];
      const ty = item.transform[5];
      const fontHeight = item.transform[3];

      if (isTextItemHidden(tx, ty, item.width, fontHeight, state.currentPage, item.str)) {
        return;
      }

      const canvasPos = pdfToCanvas(tx, ty);

      const div = document.createElement('div');
      div.className = 'text-item';
      div.textContent = item.str;
      div.style.left = `${canvasPos.x}px`;
      div.style.top = `${canvasPos.y - (fontHeight * state.zoom)}px`;
      div.style.fontSize = `${fontHeight * state.zoom}px`;
      div.style.width = `${item.width * state.zoom}px`;
      div.style.height = `${fontHeight * state.zoom}px`;

      div.dataset.pdfX = tx;
      div.dataset.pdfY = ty;
      div.dataset.pdfW = item.width;
      div.dataset.pdfH = fontHeight;
      div.dataset.originalText = item.str;
      div.dataset.itemIndex = idx;

      div.addEventListener('click', e => {
        if (state.activeTool !== 'edit-text') return;
        e.stopPropagation();
        startEditingTextItem(div);
      });

      setupTextItemDrag(div); // Wire up Select Mode drag & drop

      textLayerDiv.appendChild(div);
    });
  } catch (err) {
    console.error('[renderTextLayer]', err);
  } finally {
    renderSearchHighlights();
  }
}

// ── MOVE ELEMENT & MOVE AREA HELPERS ──
function setupTextItemDrag(div) {
  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;
  let dragThreshold = 3; // pixels
  let hasMoved = false;

  div.addEventListener('mousedown', e => {
    if (state.activeTool !== 'select') return;
    if (div.getAttribute('contenteditable') === 'true') return;

    e.preventDefault();
    e.stopPropagation();

    isDragging = true;
    hasMoved = false;
    startX = e.clientX;
    startY = e.clientY;
    startLeft = parseFloat(div.style.left) || 0;
    startTop = parseFloat(div.style.top) || 0;

    div.classList.add('moving');

    const canvasOverlay = document.getElementById('overlay-canvas');
    if (canvasOverlay) canvasOverlay.style.pointerEvents = 'none';

    const onMouseMove = ev => {
      if (!isDragging) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (!hasMoved && (Math.abs(dx) > dragThreshold || Math.abs(dy) > dragThreshold)) {
        hasMoved = true;
      }

      if (hasMoved) {
        div.style.left = `${startLeft + dx}px`;
        div.style.top = `${startTop + dy}px`;
      }
    };

    const onMouseUp = async ev => {
      if (!isDragging) return;
      isDragging = false;
      div.classList.remove('moving');
      if (canvasOverlay) canvasOverlay.style.pointerEvents = '';

      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);

      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (hasMoved && (Math.abs(dx) > dragThreshold || Math.abs(dy) > dragThreshold)) {
        const finalLeft = startLeft + dx;
        const finalTop = startTop + dy;
        const fontHeight = parseFloat(div.dataset.pdfH) || 12;

        const finalCanvasX = finalLeft;
        const finalCanvasY = finalTop + (fontHeight * state.zoom);

        const pdfCoords = canvasToPdf(finalCanvasX, finalCanvasY);

        await commitTextMove(div, pdfCoords.x, pdfCoords.y);
      } else {
        div.style.left = `${startLeft}px`;
        div.style.top = `${startTop}px`;
      }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  });
}

async function commitTextMove(div, newX, newY) {
  setLoading(true, 'Moving text...');
  try {
    await pushToUndo();

    const origX = parseFloat(div.dataset.pdfX);
    const origY = parseFloat(div.dataset.pdfY);
    const origW = parseFloat(div.dataset.pdfW);
    const origH = parseFloat(div.dataset.pdfH);
    const text = div.dataset.originalText;

    if (isNaN(origX) || isNaN(origY) || isNaN(origW) || isNaN(origH)) {
      throw new Error('NaN value detected in original text coordinates.');
    }

    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];

    const containsHindi = /[\u0900-\u097F]/.test(text);
    let font;
    if (containsHindi) {
      font = await getDevanagariFont();
    } else {
      if (!state.embeddedFont) {
        state.embeddedFont = await state.pdfLibDoc.embedFont(PDFLib.StandardFonts.Helvetica);
      }
      font = state.embeddedFont;
    }

    const fontSize = origH;
    const lines = wrapText(text, origW, font, fontSize);
    const lineSpacing = fontSize * 1.25;

    const rectHeight = origH + (lines.length - 1) * lineSpacing + 3.5;
    const rectY = origY - (lines.length - 1) * lineSpacing - 2;

    page.drawRectangle({
      x: origX - 1,
      y: rectY,
      width: origW + 2.5,
      height: rectHeight,
      color: PDFLib.rgb(1, 1, 1),
      borderWidth: 0
    });

    state.hiddenTextRegions = state.hiddenTextRegions || [];
    state.hiddenTextRegions.push({
      page: state.currentPage,
      x: origX - 1,
      y: rectY,
      width: origW + 2.5,
      height: rectHeight,
      text: text
    });
    saveHiddenRegionsToKeywords(state.pdfLibDoc, state.hiddenTextRegions);

    const finalColor = div.dataset.pdfColor || '#000000';
    const parsedColor = hexToRgb(finalColor);

    lines.forEach((line, index) => {
      const lineY = newY - index * lineSpacing;
      page.drawText(line, {
        x: newX,
        y: lineY,
        size: fontSize,
        font: font,
        color: parsedColor,
      });
    });

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    await loadPdfFromBytes(bytes, false);
    showToast('Text moved successfully! ✨', 'success');
  } catch (err) {
    console.error('[commitTextMove]', err);
    showToast('Failed to move text.', 'error');
  } finally {
    setLoading(false);
  }
}

async function capturePageRegion(sx, sy, sw, sh) {
  const ocrScale = 2.5;
  const page = await state.pdfJsDoc.getPage(state.currentPage);
  const viewport = page.getViewport({ scale: ocrScale });

  const offscreenCanvas = document.createElement('canvas');
  offscreenCanvas.width = viewport.width;
  offscreenCanvas.height = viewport.height;
  const offCtx = offscreenCanvas.getContext('2d');

  await page.render({ canvasContext: offCtx, viewport: viewport }).promise;

  const scaleFactor = ocrScale / state.zoom;
  const cropX = sx * scaleFactor;
  const cropY = sy * scaleFactor;
  const cropW = sw * scaleFactor;
  const cropH = sh * scaleFactor;

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cropCtx = cropCanvas.getContext('2d');
  cropCtx.drawImage(offscreenCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  const imgDataUrl = cropCanvas.toDataURL('image/png');
  const response = await fetch(imgDataUrl);
  const imgBytes = new Uint8Array(await response.arrayBuffer());

  const imgElement = new Image();
  imgElement.src = imgDataUrl;
  await new Promise(resolve => {
    imgElement.onload = resolve;
  });

  return { imgBytes, imgElement };
}

function drawSelectionBoxPreview(sx, sy, ex, ey, isFinal = false) {
  clearOverlay();
  const x = Math.min(sx, ex);
  const y = Math.min(sy, ey);
  const w = Math.abs(ex - sx);
  const h = Math.abs(ey - sy);

  overlayCtx.fillStyle = 'rgba(130, 91, 246, 0.08)';
  overlayCtx.fillRect(x, y, w, h);

  overlayCtx.strokeStyle = isFinal ? 'var(--accent)' : 'var(--text-secondary)';
  overlayCtx.lineWidth = isFinal ? 1.5 : 1;
  overlayCtx.setLineDash(isFinal ? [6, 3] : [4, 4]);
  overlayCtx.strokeRect(x, y, w, h);
  overlayCtx.setLineDash([]);
}

function drawMoveAreaPreview() {
  if (!state.moveAreaSelection) return;
  const { sx, sy, sw, sh, imgElement } = state.moveAreaSelection;
  
  let dx = state.moveAreaSelection.dx || 0;
  let dy = state.moveAreaSelection.dy || 0;
  
  if (state.moveAreaDrag && state.moveAreaDrag.dragging) {
    const dragDx = state.moveAreaDrag.currentX - state.moveAreaDrag.startX;
    const dragDy = state.moveAreaDrag.currentY - state.moveAreaDrag.startY;
    dx += dragDx;
    dy += dragDy;
  }

  clearOverlay();

  overlayCtx.fillStyle = '#ffffff';
  overlayCtx.fillRect(sx, sy, sw, sh);

  overlayCtx.strokeStyle = 'rgba(130, 91, 246, 0.4)';
  overlayCtx.lineWidth = 1;
  overlayCtx.setLineDash([4, 4]);
  overlayCtx.strokeRect(sx, sy, sw, sh);

  const destX = sx + dx;
  const destY = sy + dy;
  overlayCtx.drawImage(imgElement, destX, destY, sw, sh);

  overlayCtx.strokeStyle = 'var(--accent)';
  overlayCtx.lineWidth = 1.5;
  overlayCtx.setLineDash([6, 3]);
  overlayCtx.strokeRect(destX, destY, sw, sh);
  overlayCtx.setLineDash([]);
}

async function commitAreaMove(sx, sy, sw, sh, dx, dy, imgBytes) {
  setLoading(true, 'Moving area...');
  try {
    await pushToUndo();

    const origStart = canvasToPdf(sx, sy);
    const origEnd = canvasToPdf(sx + sw, sy + sh);

    const origPdfX = Math.min(origStart.x, origEnd.x);
    const origPdfY = Math.min(origStart.y, origEnd.y);
    const origPdfW = Math.abs(origEnd.x - origStart.x);
    const origPdfH = Math.abs(origEnd.y - origStart.y);

    const destStart = canvasToPdf(sx + dx, sy + dy);
    const destEnd = canvasToPdf(sx + dx + sw, sy + dy + sh);

    const destPdfX = Math.min(destStart.x, destEnd.x);
    const destPdfY = Math.min(destStart.y, destEnd.y);
    const destPdfW = Math.abs(destEnd.x - destStart.x);
    const destPdfH = Math.abs(destEnd.y - destStart.y);

    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];

    page.drawRectangle({
      x: origPdfX,
      y: origPdfY,
      width: origPdfW,
      height: origPdfH,
      color: PDFLib.rgb(1, 1, 1),
      borderWidth: 0
    });

    state.hiddenTextRegions = state.hiddenTextRegions || [];
    state.hiddenTextRegions.push({
      page: state.currentPage,
      x: origPdfX,
      y: origPdfY,
      width: origPdfW,
      height: origPdfH
    });
    saveHiddenRegionsToKeywords(state.pdfLibDoc, state.hiddenTextRegions);

    const embeddedImg = await state.pdfLibDoc.embedPng(imgBytes);

    page.drawImage(embeddedImg, {
      x: destPdfX,
      y: destPdfY,
      width: destPdfW,
      height: destPdfH
    });

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    await loadPdfFromBytes(bytes, false);
    showToast('Area moved successfully! 📐', 'success');
  } catch (err) {
    console.error('[commitAreaMove]', err);
    showToast('Failed to move area.', 'error');
  } finally {
    setLoading(false);
  }
}

function startEditingTextItem(div) {
  if (div.getAttribute('contenteditable') === 'true') return;

  state.activeEditingTextItem = div;

  // 1. Get current color (fallback to black)
  const currentColor = div.dataset.pdfColor || '#000000';

  // 2. Sync toolbar colors to the current text color
  toptColor.value = currentColor;
  if (flTextColor) flTextColor.value = currentColor;

  // Apply focused edit styling
  div.style.setProperty('--edit-color', currentColor);
  div.style.color = currentColor;
  div.style.backgroundColor = '#ffffff'; // Cover the canvas text underneath
  div.style.whiteSpace = 'pre-wrap';
  div.style.wordBreak = 'break-word';

  // 3. Keep original size / reflect it on toolbar
  const currentSize = parseFloat(div.dataset.pdfH) || 12;
  toptFontsize.value = Math.round(currentSize);
  if (flFontVal) flFontVal.textContent = Math.round(currentSize);

  div.style.fontSize = `${currentSize * state.zoom}px`;
  div.style.minHeight = `${currentSize * state.zoom}px`;
  div.style.height = 'auto';
  div.dataset.pdfH = currentSize;

  div.setAttribute('contenteditable', 'true');
  div.focus();

  const range = document.createRange();
  range.selectNodeContents(div);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);

  // Position and show the floating edit toolbar near the text item
  if (flEditToolbar) {
    const rect = div.getBoundingClientRect();
    const wrapperRect = canvasWrapper.getBoundingClientRect();
    const leftPos = rect.left - wrapperRect.left + canvasWrapper.scrollLeft;
    const topPos = rect.top - wrapperRect.top + canvasWrapper.scrollTop - 40; // 40px above the text item

    flEditToolbar.style.left = `${Math.max(0, leftPos)}px`;
    flEditToolbar.style.top = `${Math.max(0, topPos)}px`;
    flEditToolbar.style.display = 'flex';
  }

  const handleFinish = async () => {
    div.removeAttribute('contenteditable');

    // Hide the floating edit toolbar
    if (flEditToolbar) flEditToolbar.style.display = 'none';

    state.activeEditingTextItem = null;

    // Reset temporary styles
    div.style.color = '';
    div.style.backgroundColor = '';
    div.style.whiteSpace = '';
    div.style.wordBreak = '';
    div.style.minHeight = '';
    div.style.height = `${parseFloat(div.dataset.pdfH) * state.zoom}px`;

    const originalText = div.dataset.originalText;
    const newText = div.innerText.trim();
    console.log('[handleFinish] originalText:', originalText, 'newText:', newText);

    if (newText && newText !== originalText) {
      await commitTextEdit(div, newText);
    } else {
      console.log('[handleFinish] Text unchanged or empty. originalText restored.');
      div.textContent = originalText;
    }
  };

  div.addEventListener('blur', handleFinish, { once: true });
  div.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      div.blur();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      div.textContent = div.dataset.originalText;
      div.blur();
    }
  });
}

/**
 * Wraps text into lines that fit within a maximum width.
 * Uses font.widthOfTextAtSize to accurately measure text width.
 */
function wrapText(text, maxWidth, font, fontSize) {
  const paragraphs = text.split('\n');
  const lines = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      if (!word) continue;
      const testLine = currentLine ? currentLine + ' ' + word : word;
      const testWidth = font.widthOfTextAtSize(testLine, fontSize);

      if (testWidth > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines.length > 0 ? lines : [''];
}

async function commitTextEdit(div, newText) {
  setLoading(true, 'Updating textâ€¦');
  try {
    await pushToUndo();

    const x = parseFloat(div.dataset.pdfX);
    const y = parseFloat(div.dataset.pdfY);
    const w = parseFloat(div.dataset.pdfW);
    const h = parseFloat(div.dataset.pdfH);
    console.log('[commitTextEdit] params - x:', x, 'y:', y, 'w:', w, 'h:', h, 'newText:', newText);
    if (isNaN(x) || isNaN(y) || isNaN(w) || isNaN(h)) {
      throw new Error(`NaN value detected in text coordinates: x=${x}, y=${y}, w=${w}, h=${h}`);
    }

    const pages = state.pdfLibDoc.getPages();
    const page = pages[state.currentPage - 1];

    // Determine font depending on whether Hindi characters are present
    const containsHindi = /[\u0900-\u097F]/.test(newText);
    let font;

    if (containsHindi) {
      font = await getDevanagariFont();
    } else {
      if (!state.embeddedFont) {
        state.embeddedFont = await state.pdfLibDoc.embedFont(PDFLib.StandardFonts.Helvetica);
      }
      font = state.embeddedFont;
    }

    // Wrap the text to the width of the box
    const fontSize = h;
    const lines = wrapText(newText, w, font, fontSize);
    const lineSpacing = fontSize * 1.25;

    // Whiteout the region covering the old text and any new wrapped lines
    const rectHeight = h + (lines.length - 1) * lineSpacing + 3.5;
    const rectY = y - (lines.length - 1) * lineSpacing - 2;

    page.drawRectangle({
      x: x - 1,
      y: rectY,
      width: w + 2.5,
      height: rectHeight,
      color: PDFLib.rgb(1, 1, 1),
      borderWidth: 0
    });

    state.hiddenTextRegions = state.hiddenTextRegions || [];
    state.hiddenTextRegions.push({
      page: state.currentPage,
      x: x - 1,
      y: rectY,
      width: w + 2.5,
      height: rectHeight,
      text: div.dataset.originalText
    });
    saveHiddenRegionsToKeywords(state.pdfLibDoc, state.hiddenTextRegions);

    // Retrieve color from div dataset (preserve or match attributes)
    const finalColor = div.dataset.pdfColor || '#000000';
    const parsedColor = hexToRgb(finalColor);

    // Draw each line sequentially downwards in PDF space (decreasing Y)
    lines.forEach((line, index) => {
      const lineY = y - index * lineSpacing;
      page.drawText(line, {
        x: x,
        y: lineY,
        size: fontSize,
        font: font,
        color: parsedColor,
      });
    });

    const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
    state.embeddedFont = null;
    await loadPdfFromBytes(bytes, false);
    showToast('Text updated successfully! âœ¨', 'success');
  } catch (err) {
    console.error('[commitTextEdit]', err);
    showToast('Failed to update text.', 'error');
  } finally {
    setLoading(false);
  }
}

/* ================================================================
   SECTION 22.1 — OCR (Scan to Text)
 ================================================================ */
let tesseractWorker = null;

async function initTesseractWorker(lang) {
  if (tesseractWorker) {
    if (tesseractWorker.lang === lang) {
      return tesseractWorker;
    }
    await tesseractWorker.terminate();
    tesseractWorker = null;
  }

  ocrProgressContainer.style.display = 'block';
  ocrProgressLabel.textContent = 'Initializing OCR Engine...';
  ocrProgressPct.textContent = '0%';
  ocrProgressBar.style.width = '0%';

  const worker = await Tesseract.createWorker(lang, 1, {
    logger: m => {
      if (m.status === 'recognizing text') {
        const progress = Math.round(m.progress * 100);
        if (state.ocrCurrentPage && state.ocrTotalPages) {
          const p = state.ocrCurrentPage;
          const total = state.ocrTotalPages;
          const overall = Math.round(((p - 1) / total) * 100 + (progress / total));
          ocrProgressLabel.textContent = `Page ${p} of ${total}: Recognizing (${progress}%)...`;
          ocrProgressPct.textContent = `${overall}%`;
          ocrProgressBar.style.width = `${overall}%`;
        } else {
          ocrProgressLabel.textContent = 'Recognizing text...';
          ocrProgressPct.textContent = `${progress}%`;
          ocrProgressBar.style.width = `${progress}%`;
        }
      } else {
        if (state.ocrCurrentPage && state.ocrTotalPages) {
          ocrProgressLabel.textContent = `Page ${state.ocrCurrentPage} of ${state.ocrTotalPages}: ${m.status}...`;
        } else {
          ocrProgressLabel.textContent = m.status;
        }
      }
    }
  });

  worker.lang = lang;
  tesseractWorker = worker;
  return worker;
}

if (btnOcrPage) {
  btnOcrPage.addEventListener('click', async () => {
    if (!state.isLoaded || !state.pdfJsDoc) return;

    setLoading(true, 'Running OCR...');
    ocrProgressContainer.style.display = 'block';

    try {
      const lang = ocrLangSelect.value;
      const worker = await initTesseractWorker(lang);

      const pageNum = state.currentPage;
      const page = await state.pdfJsDoc.getPage(pageNum);

      // Render at higher scale (2.0) for increased OCR accuracy
      const ocrScale = 2.0;
      const viewport = page.getViewport({ scale: ocrScale });

      const offscreenCanvas = document.createElement('canvas');
      offscreenCanvas.width = viewport.width;
      offscreenCanvas.height = viewport.height;
      const offscreenCtx = offscreenCanvas.getContext('2d');

      ocrProgressLabel.textContent = 'Rendering page to image...';
      await page.render({ canvasContext: offscreenCtx, viewport }).promise;

      ocrProgressLabel.textContent = 'Analyzing image...';
      const canvasDataUrl = offscreenCanvas.toDataURL('image/jpeg', 0.85);

      ocrProgressLabel.textContent = 'Running recognition...';
      const { data } = await worker.recognize(canvasDataUrl);

      if (!data.words || data.words.length === 0) {
        showToast('No text detected on this page.', 'warning');
        return;
      }

      ocrProgressLabel.textContent = 'Overlaying text onto PDF...';
      await pushToUndo();

      const pdfLibPages = state.pdfLibDoc.getPages();
      const pdfPage = pdfLibPages[pageNum - 1];
      const { width: pdfPageWidth, height: pdfPageHeight } = pdfPage.getSize();

      // Determine font depending on whether Hindi/Devanagari is used
      let font;
      const containsHindi = lang.includes('hin');

      if (containsHindi) {
        font = await getDevanagariFont();
      } else {
        if (!state.embeddedFont) {
          state.embeddedFont = await state.pdfLibDoc.embedFont(PDFLib.StandardFonts.Helvetica);
        }
        font = state.embeddedFont;
      }

      // Add words to PDF invisibly (sandwich style)
      for (const word of data.words) {
        const text = word.text.trim();
        if (!text) continue;

        const bbox = word.bbox;
        const w = (bbox.x1 - bbox.x0) / ocrScale;
        const h = (bbox.y1 - bbox.y0) / ocrScale;

        const pdfX = bbox.x0 / ocrScale;
        // Text baseline corresponds to y1 on canvas
        const pdfY = pdfPageHeight - (bbox.y1 / ocrScale);

        // drawText at mapped coordinates
        pdfPage.drawText(text, {
          x: pdfX,
          y: pdfY,
          size: Math.max(4, h * 0.85),
          font: font,
          color: PDFLib.rgb(0, 0, 0),
          opacity: 0.001
        });
      }

      const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
      state.embeddedFont = null;
      await loadPdfFromBytes(bytes, false);
      
      state.cachedPageTexts = null;
      if (state.searchQuery) performSearch(state.searchQuery);

      showToast('OCR complete! Scanned page is now searchable and editable.', 'success');
    } catch (err) {
      console.error('[OCR Error]', err);
      showToast('OCR failed. Check console for details.', 'error');
    } finally {
      setLoading(false);
      ocrProgressContainer.style.display = 'none';
    }
  });
}

if (btnOcrDoc) {
  btnOcrDoc.addEventListener('click', async () => {
    if (!state.isLoaded || !state.pdfJsDoc) return;

    setLoading(true, 'Running document OCR...');
    ocrProgressContainer.style.display = 'block';

    try {
      const lang = ocrLangSelect.value;
      const worker = await initTesseractWorker(lang);
      const totalPages = state.totalPages;

      await pushToUndo();

      let font;
      const containsHindi = lang.includes('hin');

      if (containsHindi) {
        font = await getDevanagariFont();
      } else {
        if (!state.embeddedFont) {
          state.embeddedFont = await state.pdfLibDoc.embedFont(PDFLib.StandardFonts.Helvetica);
        }
        font = state.embeddedFont;
      }

      const pdfLibPages = state.pdfLibDoc.getPages();

      for (let p = 1; p <= totalPages; p++) {
        state.ocrCurrentPage = p;
        state.ocrTotalPages = totalPages;

        ocrProgressLabel.textContent = `Page ${p} of ${totalPages}: Rendering page...`;
        ocrProgressPct.textContent = `${Math.round(((p - 1) / totalPages) * 100)}%`;
        ocrProgressBar.style.width = `${Math.round(((p - 1) / totalPages) * 100)}%`;

        const page = await state.pdfJsDoc.getPage(p);

        const ocrScale = 2.0;
        const viewport = page.getViewport({ scale: ocrScale });

        const offscreenCanvas = document.createElement('canvas');
        offscreenCanvas.width = viewport.width;
        offscreenCanvas.height = viewport.height;
        const offscreenCtx = offscreenCanvas.getContext('2d');

        await page.render({ canvasContext: offscreenCtx, viewport }).promise;

        ocrProgressLabel.textContent = `Page ${p} of ${totalPages}: Analyzing image...`;
        const canvasDataUrl = offscreenCanvas.toDataURL('image/jpeg', 0.85);

        const { data } = await worker.recognize(canvasDataUrl);

        if (data.words && data.words.length > 0) {
          const pdfPage = pdfLibPages[p - 1];
          const { width: pdfPageWidth, height: pdfPageHeight } = pdfPage.getSize();

          for (const word of data.words) {
            const text = word.text.trim();
            if (!text) continue;

            const bbox = word.bbox;
            const w = (bbox.x1 - bbox.x0) / ocrScale;
            const h = (bbox.y1 - bbox.y0) / ocrScale;

            const pdfX = bbox.x0 / ocrScale;
            const pdfY = pdfPageHeight - (bbox.y1 / ocrScale);

            pdfPage.drawText(text, {
              x: pdfX,
              y: pdfY,
              size: Math.max(4, h * 0.85),
              font: font,
              color: PDFLib.rgb(0, 0, 0),
              opacity: 0.001
            });
          }
        }
      }

      delete state.ocrCurrentPage;
      delete state.ocrTotalPages;

      ocrProgressLabel.textContent = 'Saving document...';
      const bytes = new Uint8Array(await state.pdfLibDoc.save({ useObjectStreams: false }));
      state.embeddedFont = null;
      await loadPdfFromBytes(bytes, false);
      
      state.cachedPageTexts = null;
      if (state.searchQuery) performSearch(state.searchQuery);

      showToast('Document OCR complete! All pages are now searchable.', 'success');
    } catch (err) {
      console.error('[Document OCR Error]', err);
      showToast('Document OCR failed. Check console.', 'error');
    } finally {
      setLoading(false);
      ocrProgressContainer.style.display = 'none';
    }
  });
}

/* ================================================================
   SECTION 22.2 — CONVERT & CREATE
 ================================================================ */
if (btnCreateBlank) {
  btnCreateBlank.addEventListener('click', async () => {
    setLoading(true, 'Creating blank PDF...');
    try {
      const newDoc = await PDFLib.PDFDocument.create();
      newDoc.registerFontkit(_fontkit);
      newDoc.addPage([595, 842]); // A4 Size

      const bytes = new Uint8Array(await newDoc.save({ useObjectStreams: false }));
      state.fileName = 'untitled.pdf';
      fileNameDisplay.textContent = 'untitled.pdf';
      fileNameDisplay.classList.add('loaded');

      history.undoStack = [];
      history.redoStack = [];

      dropZone.style.display = 'none';
      canvasWrapper.style.display = 'block';
      pdfCanvas.style.display = 'block';
      overlayCanvas.style.display = 'block';

      await loadPdfFromBytes(bytes, true);
      showToast('Blank A4 PDF created! 📄', 'success');
    } catch (err) {
      console.error('[CreateBlankError]', err);
      showToast('Failed to create blank PDF.', 'error');
    } finally {
      setLoading(false);
    }
  });
}

async function convertImageFileToPdfBytes(file) {
  const bytes = await file.arrayBuffer();
  const newDoc = await PDFLib.PDFDocument.create();
  newDoc.registerFontkit(_fontkit);

  const blobUrl = URL.createObjectURL(new Blob([bytes], { type: file.type }));
  const img = new Image();
  img.src = blobUrl;
  await new Promise(res => { img.onload = res; img.onerror = res; });
  URL.revokeObjectURL(blobUrl);

  const w = img.naturalWidth || 595;
  const h = img.naturalHeight || 842;

  const page = newDoc.addPage([w, h]);

  let embeddedImg;
  if (file.type.includes('png')) {
    embeddedImg = await newDoc.embedPng(bytes);
  } else if (file.type.includes('webp')) {
    // Draw WebP onto an offscreen canvas and export as PNG to embed in PDF
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = w;
    tempCanvas.height = h;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.drawImage(img, 0, 0);
    const pngDataUrl = tempCanvas.toDataURL('image/png');
    const base64Data = pngDataUrl.split(',')[1];
    const binaryStr = atob(base64Data);
    const pngBytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      pngBytes[i] = binaryStr.charCodeAt(i);
    }
    embeddedImg = await newDoc.embedPng(pngBytes.buffer);
  } else {
    embeddedImg = await newDoc.embedJpg(bytes);
  }

  page.drawImage(embeddedImg, { x: 0, y: 0, width: w, height: h });
  return new Uint8Array(await newDoc.save({ useObjectStreams: false }));
}

if (btnConvertImage) {
  btnConvertImage.addEventListener('click', () => {
    convertImgUpload.click();
  });
}

if (convertImgUpload) {
  convertImgUpload.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Please select a PNG, JPG, or WebP image.', 'error');
      return;
    }

    setLoading(true, 'Converting image to PDF...');
    try {
      const savedBytes = await convertImageFileToPdfBytes(file);
      state.fileName = file.name.replace(/\.[^/.]+$/, "") + '.pdf';
      fileNameDisplay.textContent = state.fileName;
      fileNameDisplay.classList.add('loaded');

      history.undoStack = [];
      history.redoStack = [];

      dropZone.style.display = 'none';
      canvasWrapper.style.display = 'block';
      pdfCanvas.style.display = 'block';
      overlayCanvas.style.display = 'block';

      await loadPdfFromBytes(savedBytes, true);
      showToast('Image converted to PDF! 🖼️', 'success');
    } catch (err) {
      console.error('[ConvertImageError]', err);
      showToast('Failed to convert image.', 'error');
    } finally {
      setLoading(false);
      convertImgUpload.value = '';
    }
  });
}

if (btnExportPageImg) {
  btnExportPageImg.addEventListener('click', () => {
    if (!state.isLoaded || !pdfCanvas) return;

    setLoading(true, 'Exporting page as PNG...');
    try {
      const pngDataUrl = pdfCanvas.toDataURL('image/png');
      const a = Object.assign(document.createElement('a'), {
        href: pngDataUrl,
        download: state.fileName.replace(/\.pdf$/i, '') + `_page_${state.currentPage}.png`
      });
      a.click();
      showToast('Page exported as PNG! 📸', 'success');
    } catch (err) {
      console.error('[ExportImageError]', err);
      showToast('Failed to export page as image.', 'error');
    } finally {
      setLoading(false);
    }
  });
}

function pdfToCanvas(pdfX, pdfY) {
  return {
    x: pdfX * state.zoom,
    y: (state.currentPageSize.height - pdfY) * state.zoom,
  };
}

/* ================================================================
   SECTION 22.3 — TEXT SEARCH
 ================================================================ */
async function cacheAllPageTexts() {
  if (state.cachedPageTexts) return;
  state.cachedPageTexts = [];
  for (let p = 1; p <= state.totalPages; p++) {
    const page = await state.pdfJsDoc.getPage(p);
    const textContent = await page.getTextContent();
    state.cachedPageTexts.push(textContent.items.map((item, idx) => ({
      str: item.str,
      itemIndex: idx,
      transform: item.transform,
      width: item.width
    })));
  }
}

async function performSearch(query) {
  state.searchQuery = query;
  state.searchResults = [];
  state.currentMatchIndex = -1;

  if (!query) {
    searchResultsCount.textContent = '0 of 0';
    if (btnSearchPrev) btnSearchPrev.disabled = true;
    if (btnSearchNext) btnSearchNext.disabled = true;
    clearSearchHighlights();
    return;
  }

  setLoading(true, 'Searching document...');
  try {
    await cacheAllPageTexts();
  } catch (err) {
    console.error('[Search Cache Error]', err);
    showToast('Failed to read document text for search.', 'error');
    setLoading(false);
    return;
  }
  setLoading(false);

  const lowerQuery = query.toLowerCase();
  for (let p = 1; p <= state.totalPages; p++) {
    const items = state.cachedPageTexts[p - 1];
    items.forEach(item => {
      const lowerStr = item.str.toLowerCase();
      let startIndex = 0;
      while (true) {
        const idx = lowerStr.indexOf(lowerQuery, startIndex);
        if (idx === -1) break;
        state.searchResults.push({
          pageNum: p,
          itemIndex: item.itemIndex,
          str: item.str,
          matchIndex: idx,
          tx: item.transform[4],
          ty: item.transform[5],
          fontHeight: item.transform[3],
          width: item.width
        });
        startIndex = idx + lowerQuery.length;
      }
    });
  }

  const count = state.searchResults.length;
  if (count > 0) {
    state.currentMatchIndex = 0;
    searchResultsCount.textContent = `1 of ${count}`;
    if (btnSearchPrev) btnSearchPrev.disabled = false;
    if (btnSearchNext) btnSearchNext.disabled = false;
    await jumpToMatch(state.currentMatchIndex);
  } else {
    searchResultsCount.textContent = '0 of 0';
    if (btnSearchPrev) btnSearchPrev.disabled = true;
    if (btnSearchNext) btnSearchNext.disabled = true;
    clearSearchHighlights();
  }
}

async function jumpToMatch(index) {
  if (index < 0 || index >= state.searchResults.length) return;
  state.currentMatchIndex = index;
  const match = state.searchResults[index];

  if (state.currentPage !== match.pageNum) {
    await renderPage(match.pageNum);
  } else {
    renderSearchHighlights();
  }

  searchResultsCount.textContent = `${index + 1} of ${state.searchResults.length}`;
  
  // Direct scroll call
  scrollMatchIntoView(match);
}

function scrollMatchIntoView(match) {
  if (!textLayerDiv) return;
  const activeHl = textLayerDiv.querySelector('.search-match-highlight.active');
  if (activeHl) {
    activeHl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }
}

function renderSearchHighlights() {
  clearSearchHighlights();

  if (!state.searchQuery || state.searchResults.length === 0 || !textLayerDiv) return;

  const currentPageMatches = state.searchResults.filter(
    m => m.pageNum === state.currentPage
  );

  currentPageMatches.forEach(match => {
    const overallIndex = state.searchResults.indexOf(match);
    const isActive = overallIndex === state.currentMatchIndex;

    const canvasPos = pdfToCanvas(match.tx, match.ty);
    const fontSz = match.fontHeight * state.zoom;
    const itemWidth = match.width * state.zoom;

    const ratioStart = match.matchIndex / match.str.length;
    const ratioLen = state.searchQuery.length / match.str.length;

    const matchX = canvasPos.x + itemWidth * ratioStart;
    const matchW = itemWidth * ratioLen;
    const matchY = canvasPos.y - fontSz;
    const matchH = fontSz;

    const hl = document.createElement('div');
    hl.className = 'search-match-highlight';
    if (isActive) {
      hl.classList.add('active');
    }
    hl.style.left = `${matchX}px`;
    hl.style.top = `${matchY}px`;
    hl.style.width = `${matchW}px`;
    hl.style.height = `${matchH}px`;

    textLayerDiv.appendChild(hl);
  });
}

function clearSearchHighlights() {
  if (textLayerDiv) {
    const existing = textLayerDiv.querySelectorAll('.search-match-highlight');
    existing.forEach(el => el.remove());
  }
}

async function showNextMatch() {
  if (state.searchResults.length === 0) return;
  const nextIndex = (state.currentMatchIndex + 1) % state.searchResults.length;
  await jumpToMatch(nextIndex);
}

async function showPrevMatch() {
  if (state.searchResults.length === 0) return;
  const prevIndex = (state.currentMatchIndex - 1 + state.searchResults.length) % state.searchResults.length;
  await jumpToMatch(prevIndex);
}

function wireSearchEvents() {
  if (!btnSearchToggle) return;

  btnSearchToggle.addEventListener('click', () => {
    if (searchWidget.style.display === 'none') {
      searchWidget.style.display = 'flex';
      searchInput.focus();
      if (searchInput.value.trim()) {
        performSearch(searchInput.value.trim());
      }
    } else {
      searchWidget.style.display = 'none';
      searchInput.value = '';
      performSearch('');
    }
  });

  btnSearchClose.addEventListener('click', () => {
    searchWidget.style.display = 'none';
    searchInput.value = '';
    performSearch('');
  });

  searchInput.addEventListener('input', () => {
    performSearch(searchInput.value.trim());
  });

  searchInput.addEventListener('keydown', async e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) {
        await showPrevMatch();
      } else {
        await showNextMatch();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      btnSearchClose.click();
    }
  });

  if (btnSearchNext) btnSearchNext.addEventListener('click', showNextMatch);
  if (btnSearchPrev) btnSearchPrev.addEventListener('click', showPrevMatch);
}

function wireFloatingWidget() {
  if (!floatingWidgetNav) return;

  floatPrev.addEventListener('click', () => goToPage(state.currentPage - 1));
  floatNext.addEventListener('click', () => goToPage(state.currentPage + 1));

  floatPageInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') goToPage(floatPageInput.value);
  });
  floatPageInput.addEventListener('blur', () => goToPage(floatPageInput.value));

  floatZoomOut.addEventListener('click', async () => {
    if (!state.isLoaded) return;
    state.zoom = Math.max(state.zoom - ZOOM_STEP, ZOOM_MIN);
    updateZoomLabel(); await renderPage(state.currentPage);
  });

  floatZoomIn.addEventListener('click', async () => {
    if (!state.isLoaded) return;
    state.zoom = Math.min(state.zoom + ZOOM_STEP, ZOOM_MAX);
    updateZoomLabel(); await renderPage(state.currentPage);
  });

  floatFitWidth.addEventListener('click', async () => {
    if (!state.isLoaded) return;
    const page = await state.pdfJsDoc.getPage(state.currentPage);
    const vp1 = page.getViewport({ scale: 1 });
    state.zoom = Math.min(Math.max((canvasArea.clientWidth - 48) / vp1.width, ZOOM_MIN), ZOOM_MAX);
    updateZoomLabel(); await renderPage(state.currentPage);
  });

  floatInvert.addEventListener('click', () => {
    const wrapper = document.getElementById('canvas-wrapper');
    if (wrapper) {
      const isInverted = wrapper.classList.toggle('dark-mode-invert');
      floatInvert.innerHTML = isInverted ? '<i class="bi bi-sun"></i>' : '<i class="bi bi-moon-stars"></i>';
      floatInvert.title = isInverted ? 'Toggle Day Mode' : 'Toggle Night Mode (Smart Invert)';
      showToast(isInverted ? 'Night Mode activated' : 'Day Mode activated', 'info', 1500);
    }
  });
}

/* ================================================================
   SECTION 23 â€” INITIALISATION
================================================================ */
(function init() {
  // Overwrite toolbtn click to handle Sign button explicitly
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.replaceWith(btn.cloneNode(true)); // remove previous listener
  });

  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.id === 'btn-sign') {
        signatureModal.style.display = 'flex';
        resetSignatureCanvas();
        return;
      }
      setTool(btn.dataset.tool);
    });
  });

  updateButtonStates();
  updateHistoryButtons();
  updateZoomLabel();
  wireFloatingWidget();
  wireSearchEvents();
  setTool('select');
  console.log('[PDF Editor Pro v4] Ready âœ”');
})();

