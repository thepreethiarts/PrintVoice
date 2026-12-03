// Dvoice 4.0 Desktop Client Controller
let cpCurrentDocType = null;
let cpCurrentDocId = null;
let cpCurrentDocMeta = null;
let cpCurrentPdfPath = null;
let cpDocPages = null;
let cpCurrentPageIndex = 0;

// Disable native right-click context menu across entire desktop application
document.addEventListener("contextmenu", (e) => {
  e.preventDefault();
});

window.addEventListener("error", (event) => {
  console.error("UI Uncaught Error:", event.error || event.message);
  if (typeof showFloatingToast === "function") {
    showFloatingToast(`UI Notice: ${event.message || event.error}`, "error", "UI Notice");
  }
});
window.addEventListener("unhandledrejection", (event) => {
  console.error("UI Unhandled Rejection:", event.reason);
  if (typeof showFloatingToast === "function") {
    showFloatingToast(`Action Notice: ${event.reason?.message || event.reason}`, "error", "Action Notice");
  }
});

// Global Escape Key Listener for Modals & Dialogs
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const msgModal = document.getElementById("modal-app-msgbox");
    if (msgModal && msgModal.style.display !== "none") {
      if (typeof resolveAppMessageBox === "function") resolveAppMessageBox(false);
      return;
    }
    const openModals = document.querySelectorAll(".modal-backdrop.open, .modal-backdrop.active, .modal-backdrop[style*='display: flex'], .modal-backdrop[style*='display: block'], [id^='modal-'][style*='display: flex'], [id^='modal-'][style*='display: block']");
    openModals.forEach((m) => {
      m.classList.remove("open");
      m.classList.remove("active");
      m.style.display = "none";
      if (m.id === "modal-item-artwork-attach") activeItemArtworkRow = null;
    });
    if (typeof hideArtworkHoverPopover === "function") hideArtworkHoverPopover();
  }
});

// Delivery & Invoice Keyboard Shortcuts (Ctrl+S, Ctrl+N, Ctrl+P, Ctrl+D, Ctrl+A, Ctrl+W)
window.addEventListener("keydown", async (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = String(e.key || "").toLowerCase();
  if (!["s", "n", "p", "d", "a", "w"].includes(k)) return;

  // Never let WebView2 browser defaults trigger Save Page / OS Print / New Window / Bookmark / Close App
  if (["s", "n", "p", "d", "w"].includes(k)) {
    e.preventDefault();
  }

  // If a modal dialog is open, only allow Ctrl+W to close the top modal
  const openModalEl = Array.from(document.querySelectorAll(".modal-backdrop.open, .modal-backdrop.active, .modal-backdrop[style*='display: flex'], .modal-backdrop[style*='display: block']"))
    .find((m) => m.offsetParent !== null || getComputedStyle(m).display !== "none");
  if (openModalEl) {
    if (k === "w") {
      e.preventDefault();
      if (openModalEl.id === "modal-app-msgbox" && typeof resolveAppMessageBox === "function") {
        resolveAppMessageBox(false);
      } else if (typeof closeModal === "function" && openModalEl.id) {
        closeModal(openModalEl.id);
      } else {
        openModalEl.classList.remove("open", "active");
        openModalEl.style.display = "none";
      }
    }
    return;
  }

  const isVisible = (id) => {
    const el = document.getElementById(id);
    return !!(el && el.style.display !== "none" && getComputedStyle(el).display !== "none");
  };

  const delTabActive = document.getElementById("tab-deliveries")?.classList.contains("active");
  const invTabActive = document.getElementById("tab-invoices")?.classList.contains("active");

  if (delTabActive) {
    if (isVisible("view-new-delivery")) {
      if (k === "s") {
        saveNewDelivery(false);
      } else if (k === "n") {
        handleNewDeliveryClick();
      } else if (k === "p") {
        const ok = await saveNewDelivery(true);
        if (ok !== false && window.currentEditingDcId) {
          printDeliveryChallan(window.currentEditingDcId);
        }
      } else if (k === "d") {
        const ok = await saveNewDelivery(true);
        if (ok !== false && window.currentEditingDcId) {
          exportDeliveryPdf(window.currentEditingDcId);
        }
      } else if (k === "a") {
        e.preventDefault();
        const clientSel = document.getElementById("nd-client-select");
        if (!clientSel || !clientSel.value.trim()) {
          showFloatingToast("Please select a Client Name first to activate AI Fast Entry.", "warning", "Client Required");
          clientSel?.focus();
          return;
        }
        const bar = document.getElementById("nd-ai-bar");
        const aiInp = document.getElementById("nd-ai-input");
        const aiAdd = document.getElementById("btn-nd-ai-add");
        if (bar) bar.style.display = "flex";
        if (aiInp) {
          aiInp.disabled = false;
          aiInp.focus();
          aiInp.select();
        }
        if (aiAdd) aiAdd.disabled = false;
      } else if (k === "w") {
        closeNewDeliveryView();
      }
    } else if (isVisible("view-delivery-overview")) {
      if (k === "n") {
        closeDeliveryOverview();
        showNewDeliveryView();
      } else if (k === "p") {
        ovPrintDelivery();
      } else if (k === "d") {
        ovPdfDelivery();
      } else if (k === "w") {
        closeDeliveryOverview();
      }
    } else if (k === "n") {
      showNewDeliveryView();
    }
    return;
  }

  if (invTabActive) {
    if (isVisible("view-new-invoice")) {
      if (k === "s") {
        saveNewInvoice(false);
      } else if (k === "n") {
        handleNewInvoiceClick();
      } else if (k === "p") {
        const ok = await saveNewInvoice(true);
        if (ok !== false && currentEditingInvId) {
          printInvoice(currentEditingInvId);
        }
      } else if (k === "d") {
        const ok = await saveNewInvoice(true);
        if (ok !== false && currentEditingInvId) {
          exportInvoicePdf(currentEditingInvId);
        }
      } else if (k === "a") {
        e.preventDefault();
        const clientSel = document.getElementById("ni-client-select");
        if (!clientSel || !clientSel.value.trim()) {
          showFloatingToast("Please select a Client Name first to activate AI Fast Entry.", "warning", "Client Required");
          clientSel?.focus();
          return;
        }
        niAiBarExpanded = true;
        const bar = document.getElementById("ni-ai-bar");
        const aiInp = document.getElementById("ni-ai-input");
        const aiAdd = document.getElementById("btn-ni-ai-add");
        if (bar) bar.style.display = "flex";
        if (aiInp) {
          aiInp.disabled = false;
          aiInp.focus();
          aiInp.select();
        }
        if (aiAdd) aiAdd.disabled = false;
      } else if (k === "w") {
        closeNewInvoiceView();
      }
    } else if (isVisible("view-invoice-overview")) {
      if (k === "n") {
        closeInvoiceOverview();
        showNewInvoiceView();
      } else if (k === "p") {
        invOvPrintInvoice();
      } else if (k === "d") {
        invOvPdfInvoice();
      } else if (k === "w") {
        closeInvoiceOverview();
      }
    } else if (k === "n") {
      showNewInvoiceView();
    }
  }
});

// Artwork Large Hover Popover Handlers
function showArtworkHoverPopover(e, src, title) {
  const pop = document.getElementById("artwork-hover-popover");
  if (!pop || !src) return;
  const img = document.getElementById("artwork-hover-img");
  const titleEl = document.getElementById("artwork-hover-title");
  if (titleEl) titleEl.textContent = title || "Artwork Preview";

  if (img) {
    if (src.startsWith("data:")) {
      img.src = src;
    } else if (window.__TAURI__) {
      invokeTauri("get_image_base64", { path: src })
        .then(b64 => { if (b64) img.src = b64; else img.src = getAssetUrl(src); })
        .catch(() => { img.src = getAssetUrl(src); });
    } else {
      img.src = getAssetUrl(src);
    }
  }
  pop.style.display = "flex";

  const rect = (e && e.target && e.target.getBoundingClientRect) ? e.target.getBoundingClientRect() : { right: 100, top: 100, left: 50 };
  const popW = 260;
  const popH = 260;
  let left = rect.right + 12;
  let top = rect.top - 20;
  if (left + popW > window.innerWidth) {
    left = rect.left - popW - 12;
  }
  if (top + popH > window.innerHeight) {
    top = window.innerHeight - popH - 12;
  }
  if (top < 10) top = 10;
  pop.style.left = `${Math.max(10, left)}px`;
  pop.style.top = `${Math.max(10, top)}px`;
}
window.showArtworkHoverPopover = showArtworkHoverPopover;

function hideArtworkHoverPopover() {
  const pop = document.getElementById("artwork-hover-popover");
  if (pop) pop.style.display = "none";
}
window.hideArtworkHoverPopover = hideArtworkHoverPopover;

function setupArtworkButton(artBtn, tr, artPath, fnVal) {
  if (!artBtn || !artPath) return;
  tr.dataset.imageSrc = artPath;
  tr.dataset.imageName = fnVal || "Design";
  delete tr.dataset.webpDataUrl;
  const lowArt = String(artPath).toLowerCase();
  if (lowArt.includes("garvi assistant") && lowArt.includes("invoice_images")) {
    tr.dataset.garviStagingPath = artPath;
  }
  artBtn.classList.add("has-art");
  artBtn.title = `Artwork attached: ${fnVal || 'Design'} (Hover to enlarge)`;

  const img = document.createElement("img");
  img.className = "nd-item-art-thumb";
  img.alt = "Artwork";
  artBtn.innerHTML = "";
  artBtn.appendChild(img);

  let currentPreviewUrl = artPath;
  if (artPath.startsWith("data:")) {
    img.src = artPath;
    if (artPath.startsWith("data:image/webp")) {
      tr.dataset.webpDataUrl = artPath;
    }
  } else if (window.__TAURI__) {
    invokeTauri("get_image_base64", { path: artPath })
      .then(b64 => {
        if (b64) {
          currentPreviewUrl = b64;
          img.src = b64;
          if (!lowArt.endsWith(".webp")) {
            convertImageToWebP(b64, (webpDataUrl) => {
              if (webpDataUrl && tr.dataset.imageSrc === artPath) {
                tr.dataset.webpDataUrl = webpDataUrl;
              }
            });
          }
        } else {
          img.src = getAssetUrl(artPath);
        }
      })
      .catch(() => {
        img.src = getAssetUrl(artPath);
      });
  } else {
    img.src = getAssetUrl(artPath);
  }

  artBtn.onmouseenter = (e) => {
    showArtworkHoverPopover(e, currentPreviewUrl || tr.dataset.imageSrc, tr.dataset.imageName);
  };
  artBtn.onmouseleave = () => {
    hideArtworkHoverPopover();
  };
}
window.setupArtworkButton = setupArtworkButton;

function convertImageToWebP(dataUrl, callback, maxDim = 680) {
  if (!dataUrl || typeof dataUrl !== "string") {
    callback(dataUrl);
    return;
  }
  const img = new Image();
  img.onload = function () {
    try {
      let w = img.naturalWidth || img.width || 1;
      let h = img.naturalHeight || img.height || 1;
      if (maxDim > 0 && Math.max(w, h) > maxDim) {
        const scale = maxDim / Math.max(w, h);
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      const webpUrl = canvas.toDataURL("image/webp", 0.92);
      callback(webpUrl);
    } catch (e) {
      callback(dataUrl);
    }
  };
  img.onerror = function () {
    callback(dataUrl);
  };
  img.src = dataUrl;
}
window.convertImageToWebP = convertImageToWebP;

function convertImageToWebPAsync(dataUrl, maxDim = 680) {
  return new Promise((resolve) => {
    convertImageToWebP(dataUrl, resolve, maxDim);
  });
}

async function resolveArtworkPayloadForSave(rowEl) {
  if (!rowEl) return null;
  if (rowEl.dataset.webpDataUrl) return rowEl.dataset.webpDataUrl;
  const src = String(rowEl.dataset.imageSrc || "").trim();
  if (!src) return null;
  const low = src.toLowerCase();
  if (src.startsWith("data:") || low.endsWith(".webp")) {
    return src;
  }
  if (window.__TAURI__) {
    try {
      const b64 = await invokeTauri("get_image_base64", { path: src });
      if (b64) {
        const webpDataUrl = await convertImageToWebPAsync(b64);
        if (webpDataUrl && webpDataUrl.startsWith("data:image/webp")) {
          rowEl.dataset.webpDataUrl = webpDataUrl;
          return webpDataUrl;
        }
      }
    } catch (_) {}
  }
  return src;
}

// ==========================================
// APP CUSTOM MESSAGE BOX (Centered Mockup Spec)
// ==========================================
let _appMsgBoxCallback = null;
let _appMsgBoxResolve = null;

function openMsgBoxDom({
  title = "Preethi Arts",
  message = "",
  confirmText = "OK",
  cancelText = "Cancel",
  showCancel = false,
  confirmVariant = "primary",
}) {
  const modal = document.getElementById("modal-app-msgbox");
  const titleEl = document.getElementById("app-msgbox-title");
  const msgEl = document.getElementById("app-msgbox-message");
  const cancelBtn = document.getElementById("app-msgbox-btn-cancel");
  const okBtn = document.getElementById("app-msgbox-btn-ok");
  if (!modal || !msgEl) return false;

  if (titleEl) titleEl.textContent = title || "Preethi Arts";
  msgEl.textContent = message || "";
  if (cancelBtn) {
    cancelBtn.style.display = showCancel ? "inline-flex" : "none";
    cancelBtn.style.alignItems = "center";
    cancelBtn.style.justifyContent = "center";
    cancelBtn.textContent = cancelText || "Cancel";
  }
  if (okBtn) {
    okBtn.textContent = confirmText || "OK";
    okBtn.classList.toggle("primary", confirmVariant === "primary");
  }
  modal.style.display = "flex";
  modal.classList.add("open");
  if (okBtn) setTimeout(() => okBtn.focus(), 40);
  return true;
}

function resolveAppMessageBox(accepted) {
  const modal = document.getElementById("modal-app-msgbox");
  if (modal) {
    modal.style.display = "none";
    modal.classList.remove("open");
  }
  if (typeof _appMsgBoxResolve === "function") {
    const res = _appMsgBoxResolve;
    _appMsgBoxResolve = null;
    res(!!accepted);
  }
  if (typeof _appMsgBoxCallback === "function") {
    const cb = _appMsgBoxCallback;
    _appMsgBoxCallback = null;
    if (accepted) cb();
  }
}
window.resolveAppMessageBox = resolveAppMessageBox;

function showAppMessageBox(title, message, callback) {
  _appMsgBoxResolve = null;
  _appMsgBoxCallback = callback || null;
  if (!openMsgBoxDom({ title: title || "Preethi Arts", message, confirmText: "OK", showCancel: false, confirmVariant: "primary" })) {
    if (typeof showFloatingToast === "function") showFloatingToast(message, "info", title || "Notice");
    if (callback) callback();
  }
}
window.showAppMessageBox = showAppMessageBox;

function showConfirmMessageBox({
  title = "Are you sure?",
  message = "",
  confirmText = "Delete",
  cancelText = "Cancel",
  confirmVariant = "danger",
} = {}) {
  return new Promise((resolve) => {
    _appMsgBoxCallback = null;
    _appMsgBoxResolve = resolve;
    if (!openMsgBoxDom({ title, message, confirmText, cancelText, showCancel: true, confirmVariant })) {
      _appMsgBoxResolve = null;
      resolve(false);
    }
  });
}
window.showConfirmMessageBox = showConfirmMessageBox;

function closeAppMessageBox() {
  resolveAppMessageBox(false);
}
window.closeAppMessageBox = closeAppMessageBox;

function getAssetUrl(filePath) {
  if (!filePath) return "";
  const s = String(filePath).trim();
  if (s.startsWith("data:") || s.startsWith("http://") || s.startsWith("https://") || s.startsWith("asset:")) {
    return s;
  }
  if (window.__TAURI__) {
    if (window.__TAURI__.core && typeof window.__TAURI__.core.convertFileSrc === "function") {
      return window.__TAURI__.core.convertFileSrc(s);
    }
    if (typeof window.__TAURI__.convertFileSrc === "function") {
      return window.__TAURI__.convertFileSrc(s);
    }
  }
  return s;
}
window.getAssetUrl = getAssetUrl;
window.convertFileSrc = getAssetUrl;

async function handleImgLoadError(imgEl, originalPath) {
  if (!imgEl || !originalPath || imgEl.dataset.fallbackTried === "true") return;
  imgEl.dataset.fallbackTried = "true";
  try {
    if (window.__TAURI__) {
      const b64 = await invokeTauri("get_image_base64", { path: originalPath });
      if (b64) {
        imgEl.src = b64;
        return;
      }
    }
  } catch (err) {
    console.warn("Fallback get_image_base64 failed for:", originalPath, err);
  }
}
window.handleImgLoadError = handleImgLoadError;

function renderCustomPrintReceiptSheet(dataUrl, payment) {
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (!sheet) return;

  const pmt = payment || (typeof currentReceiptPayment !== "undefined" ? currentReceiptPayment : {}) || {};
  const recNo = pmt.receipt_no || "-";
  const clientName = pmt.client_name || "-";
  const src = dataUrl || (document.getElementById("pay-receipt-canvas") ? document.getElementById("pay-receipt-canvas").toDataURL("image/jpeg", 0.95) : "");

  sheet.innerHTML = `
    <div style="width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #ECEEF1; padding: 12px; box-sizing: border-box;">
      <div style="width: 100%; max-width: 600px; background: #FFFFFF; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); overflow: hidden; border: 1px solid #CBD5E1; display: flex; flex-direction: column; align-items: center;">
        <img src="${src}" alt="Payment Receipt #${escapeHtml(String(recNo))}" style="width: 100%; height: auto; display: block; border-radius: 8px;">
      </div>
      <div style="text-align: center; font-size: 10px; color: #64748B; margin-top: 10px; font-family: 'NT-Marley', sans-serif;">
        Receipt #${escapeHtml(String(recNo))} • ${escapeHtml(clientName)} • Invoice Software Developed by Garvi Infotech, Ph: 9791266686
      </div>
    </div>
  `;
  if (typeof cpActiveDocHtml !== "undefined") cpActiveDocHtml = sheet.innerHTML;
  if (typeof initPrintPreviewZoom === "function") initPrintPreviewZoom();
  if (typeof populateCustomPrintPrinters === "function") populateCustomPrintPrinters();
}
window.renderCustomPrintReceiptSheet = renderCustomPrintReceiptSheet;

let cachedFormats = [];
let cachedClients = [];
let cachedClientRates = {};
let currentViewingDc = null;
let currentViewingInv = null;
let currentCompanyProfile = null;
let currentActiveProfileType = "Tax Invoice";

const invokeTauri = async (cmd, args = {}) => {
  if (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) {
    return await window.__TAURI__.core.invoke(cmd, args);
  } else if (window.__TAURI__ && window.__TAURI__.invoke) {
    return await window.__TAURI__.invoke(cmd, args);
  }
  throw new Error("Tauri invoke interface not detected");
};

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
const escapeHTML = escapeHtml;
window.escapeHtml = escapeHtml;
window.escapeHTML = escapeHtml;

function formatINR(val) {
  return "₹ " + Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Global App Time & Calendar Synchronization
let globalTimeOffsetMs = 0; // Difference between set Global App Clock and client system time

function getGlobalAppDate() {
  return new Date(Date.now() + globalTimeOffsetMs);
}

function getTodayYMD() {
  const d = getGlobalAppDate();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseItemDate(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  if (s.includes("-")) {
    const parts = s.split("-");
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      } else if (parts[2].length === 4) {
        // DD-MM-YYYY
        return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
      }
    }
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

// 1. Live Clock (Global Clock of the App)
function updateLiveClock() {
  const now = getGlobalAppDate();
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const year = now.getFullYear();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const str = `${day}-${month}-${year} ${String(hours).padStart(2, "0")}:${minutes}:${seconds} ${ampm}`;
  const el = document.getElementById("header-clock");
  if (el) el.textContent = str;
}
setInterval(updateLiveClock, 1000);
updateLiveClock();

// ==============================================================================
// CUSTOM CALENDAR COMPONENT (Direct 1:1 port of V30 custom_calendar.py)
// ==============================================================================
let calTarget = null; // 'GLOBAL_CLOCK' or HTMLElement (e.g. input)
let calDisplayedYear = 2026;
let calDisplayedMonth = 10; // 0-indexed: 10 = November
let calSelectedDay = 22;
let calSelectedTime = "10:30 AM";

function openGlobalClockCalendar() {
  calTarget = "GLOBAL_CLOCK";
  const title = document.getElementById("cal-modal-title");
  if (title) title.textContent = "Global Clock of the App: Select Date & Time";

  const d = getGlobalAppDate();
  calDisplayedYear = d.getFullYear();
  calDisplayedMonth = d.getMonth();
  calSelectedDay = d.getDate();

  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  calSelectedTime = `${String(h).padStart(2, "0")}:${m} ${ampm}`;

  initCustomCalendarUI();
  openModal("modal-custom-calendar");
}

function openDateInputCalendar(inputEl) {
  calTarget = inputEl;
  const title = document.getElementById("cal-modal-title");
  if (title) title.textContent = "Select Date & Time";

  const val = inputEl ? inputEl.value.trim() : "";
  const parsed = parseItemDate(val);
  const d = parsed || getGlobalAppDate();

  calDisplayedYear = d.getFullYear();
  calDisplayedMonth = d.getMonth();
  calSelectedDay = d.getDate();

  const now = getGlobalAppDate();
  let h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  calSelectedTime = `${String(h).padStart(2, "0")}:${m} ${ampm}`;

  initCustomCalendarUI();
  openModal("modal-custom-calendar");
}

function closeCustomCalendar() {
  const popup = document.getElementById("cal-month-year-popup");
  if (popup) popup.style.display = "none";
  closeModal("modal-custom-calendar");
}

function initCustomCalendarUI() {
  // Populate preset dropdown with 15-min intervals: 12:00 AM to 11:45 PM
  const sel = document.getElementById("cal-time-preset-select");
  if (sel && sel.options.length <= 1) {
    sel.innerHTML = '<option value="">Preset</option>';
    for (let h = 0; h < 24; h++) {
      for (const m of [0, 15, 30, 45]) {
        const ampm = h >= 12 ? "PM" : "AM";
        const h12 = h % 12 || 12;
        const timeStr = `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
        const opt = document.createElement("option");
        opt.value = timeStr;
        opt.textContent = timeStr;
        sel.appendChild(opt);
      }
    }
  }

  const timeInput = document.getElementById("cal-time-input");
  if (timeInput) timeInput.value = calSelectedTime;

  renderCustomCalendar();
}

function renderCustomCalendar() {
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const label = document.getElementById("cal-month-year-label");
  if (label) label.textContent = `${monthNames[calDisplayedMonth]} ${calDisplayedYear}`;

  const popupYear = document.getElementById("cal-popup-year");
  if (popupYear) popupYear.textContent = String(calDisplayedYear);

  // Render popup months grid
  const monthsWrap = document.getElementById("cal-popup-months");
  if (monthsWrap) {
    monthsWrap.innerHTML = "";
    const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    shortMonths.forEach((m, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cal-month-opt-btn ${idx === calDisplayedMonth ? "active" : ""}`;
      btn.textContent = m;
      btn.onclick = () => calSelectMonth(idx);
      monthsWrap.appendChild(btn);
    });
  }

  // 42-day calendar grid (6 rows x 7 cols)
  const grid = document.getElementById("cal-days-grid");
  if (!grid) return;
  grid.innerHTML = "";

  const firstDay = new Date(calDisplayedYear, calDisplayedMonth, 1);
  const daysInMonth = new Date(calDisplayedYear, calDisplayedMonth + 1, 0).getDate();
  const offset = firstDay.getDay(); // 0 is Sunday

  const prevMonthDays = new Date(calDisplayedYear, calDisplayedMonth, 0).getDate();

  // Previous month trailing days
  for (let i = offset - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day-btn other-month";
    btn.textContent = String(dayNum);
    grid.appendChild(btn);
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cal-day-btn ${d === calSelectedDay ? "selected" : ""}`;
    btn.textContent = String(d);
    btn.onclick = () => calSelectDay(d);
    grid.appendChild(btn);
  }

  // Next month leading days to complete 42 cells
  const totalCells = offset + daysInMonth;
  const remaining = (42 - totalCells);
  for (let d = 1; d <= remaining; d++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day-btn other-month";
    btn.textContent = String(d);
    grid.appendChild(btn);
  }
}

function calPrevMonth() {
  calDisplayedMonth--;
  if (calDisplayedMonth < 0) {
    calDisplayedMonth = 11;
    calDisplayedYear--;
  }
  renderCustomCalendar();
}

function calNextMonth() {
  calDisplayedMonth++;
  if (calDisplayedMonth > 11) {
    calDisplayedMonth = 0;
    calDisplayedYear++;
  }
  renderCustomCalendar();
}

function calPrevYear() {
  calDisplayedYear--;
  renderCustomCalendar();
}

function calNextYear() {
  calDisplayedYear++;
  renderCustomCalendar();
}

function calSelectMonth(mIdx) {
  calDisplayedMonth = mIdx;
  const popup = document.getElementById("cal-month-year-popup");
  if (popup) popup.style.display = "none";
  renderCustomCalendar();
}

function toggleCalMonthYearPicker() {
  const popup = document.getElementById("cal-month-year-popup");
  if (!popup) return;
  popup.style.display = (popup.style.display === "none" || !popup.style.display) ? "block" : "none";
}

function calSelectDay(dayNum) {
  calSelectedDay = dayNum;
  renderCustomCalendar();
}

function onCalTimePresetChange(val) {
  if (val) {
    const input = document.getElementById("cal-time-input");
    if (input) input.value = val;
  }
}

function calSetToNow() {
  const now = new Date();
  calDisplayedYear = now.getFullYear();
  calDisplayedMonth = now.getMonth();
  calSelectedDay = now.getDate();

  let h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  const timeStr = `${String(h).padStart(2, "0")}:${m} ${ampm}`;

  const timeInput = document.getElementById("cal-time-input");
  if (timeInput) timeInput.value = timeStr;

  renderCustomCalendar();
}

function confirmCustomCalendarSelection() {
  const timeInput = document.getElementById("cal-time-input");
  const timeStr = (timeInput ? timeInput.value : "").trim() || "10:30 AM";

  // Parse time
  let hours = 10;
  let minutes = 30;
  let seconds = 0;

  const match = timeStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (match) {
    hours = parseInt(match[1], 10);
    minutes = parseInt(match[2], 10);
    seconds = match[3] ? parseInt(match[3], 10) : 0;
    const ampm = (match[4] || "").toUpperCase();
    if (ampm === "PM" && hours < 12) hours += 12;
    if (ampm === "AM" && hours === 12) hours = 0;
  }

  const targetDate = new Date(calDisplayedYear, calDisplayedMonth, calSelectedDay, hours, minutes, seconds);

  const dayStr = String(calSelectedDay).padStart(2, "0");
  const monthStr = String(calDisplayedMonth + 1).padStart(2, "0");
  const formattedDate = `${dayStr}-${monthStr}-${calDisplayedYear}`;

  if (calTarget === "GLOBAL_CLOCK") {
    // Set global time offset relative to client system time
    globalTimeOffsetMs = targetDate.getTime() - Date.now();
    updateLiveClock();

    // Propagate to New Delivery, New Invoice, and Payments date inputs
    const ndDate = document.getElementById("nd-date-input");
    if (ndDate) ndDate.value = formattedDate;
    const niDate = document.getElementById("ni-date-input");
    if (niDate) niDate.value = formattedDate;
    const npDate = document.getElementById("np-date");
    if (npDate) npDate.value = formattedDate;

    // Synchronize Reports month dropdown
    const repMonthSel = document.getElementById("rep-month-select");
    if (repMonthSel) {
      const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const targetOptVal = `${monthNames[calDisplayedMonth]} ${calDisplayedYear}`;
      for (const opt of repMonthSel.options) {
        if (opt.value === targetOptVal || opt.text === targetOptVal) {
          repMonthSel.value = opt.value;
          break;
        }
      }
    }

    // Synchronize GST Financial Year & Quarter
    const fyStart = calDisplayedMonth >= 3 ? calDisplayedYear : calDisplayedYear - 1;
    const fyStr = `${fyStart}-${fyStart + 1}`;
    const gstYearSel = document.getElementById("gst-sel-year");
    if (gstYearSel) {
      for (const opt of gstYearSel.options) {
        if (opt.value === fyStr) {
          gstYearSel.value = fyStr;
          onGstYearChanged();
          break;
        }
      }
    }

    // Reload all views so everything follows the global calendar
    dcCurrentPage = 1;
    loadChallansList();
    loadInvoicesList();
    loadDashboard();
    loadPaymentsList();
    loadMonthlyReportView();
    loadGstInvoicesAndKpis();
    if (typeof loadClientStatement === "function") loadClientStatement();

    showFloatingToast(`Global Clock of the App set to: ${formattedDate} ${timeStr}`, "success", "Global Calendar");
  } else if (calTarget && calTarget.tagName === "INPUT") {
    calTarget.value = formattedDate;
    calTarget.dispatchEvent(new Event("change"));
    showFloatingToast(`Date updated: ${formattedDate}`);
  }

  closeCustomCalendar();
}

// 2. Tab Navigation
function switchTab(tabKey) {
  disableAllAutocomplete();
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabKey);
  });
  document.querySelectorAll(".tab-pane").forEach((pane) => {
    pane.classList.toggle("active", pane.id === `tab-${tabKey}`);
  });

  if (tabKey === "deliveries") {
    const newV = document.getElementById("view-new-delivery");
    const ovV = document.getElementById("view-delivery-overview");
    if (newV && newV.style.display !== "none") {
      closeNewDeliveryView();
    } else if (ovV && ovV.style.display !== "none") {
      closeDeliveryOverview();
    } else {
      loadChallansList();
    }
  }
  if (tabKey === "invoices") {
    const newV = document.getElementById("view-new-invoice");
    const ovV = document.getElementById("view-invoice-overview");
    if (newV && newV.style.display !== "none") {
      closeNewInvoiceView();
    } else if (ovV && ovV.style.display !== "none") {
      closeInvoiceOverview();
    } else {
      loadInvoicesList();
    }
  }
  if (tabKey === "dashboard") {
    loadDashboard();
    if (typeof loadErpDashboardKpis === "function") loadErpDashboardKpis();
  }
  if (tabKey === "clients") {
    closeClientOverview();
    loadClientsList();
  }
  if (["enquiries", "quotations", "orders", "jobcards", "production", "qcdispatch", "inventory", "purchasing", "accounting"].includes(tabKey)) {
    if (typeof loadErpTab === "function") loadErpTab(tabKey);
  }
  if (tabKey === "payments") {
    const newV = document.getElementById("view-new-payment");
    if (newV && newV.style.display !== "none") {
      closeNewPaymentView();
    } else {
      loadPaymentsList();
    }
  }
  if (tabKey === "statements") initStatementsView();
  if (tabKey === "gst") loadGstView();
  if (tabKey === "designs") {
    showPendingDesignsView();
    loadPendingDesignsList();
  }
  if (tabKey === "accounts") loadDesignGalleryView();
  if (tabKey === "price") loadPriceMasterView();
  if (tabKey === "notifications") loadNotificationsView();
  if (tabKey === "report") loadMonthlyReportView();
  if (tabKey === "tools") loadToolsView();
  if (tabKey === "settings") {
    loadSettingsView();
    if (typeof loadDocumentSequencesInSettings === "function") loadDocumentSequencesInSettings();
  }
}

function resetCustomPrintDialogDefaults(defaultPaper = "A4") {
  cpCurrentPageIndex = 0;
  cpCurrentPdfPath = null;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setChk = (id, b) => { const el = document.getElementById(id); if (el) el.checked = b; };

  setVal("print-opt-printer", "system");
  setVal("print-opt-paper", defaultPaper);
  setVal("print-opt-copies", "1");
  setVal("print-opt-orientation", "portrait");

  setChk("print-chk-auto-center", true);
  setChk("print-chk-auto-rotate", true);
  setChk("print-chk-grayscale", false);

  setChk("cp-rb-all-pages", true);
  setChk("cp-rb-custom-pages", false);
  const txtRange = document.getElementById("cp-txt-custom-range");
  if (txtRange) {
    txtRange.value = "1-1";
    txtRange.disabled = true;
    txtRange.style.background = "#F8FAFC";
    txtRange.style.color = "#94A3B8";
  }
  setVal("cp-cb-range-subset", "all");
  setChk("cp-chk-reverse", false);

  const btnSize = document.getElementById("cp-tab-size");
  const btnMulti = document.getElementById("cp-tab-multiple");
  const cSize = document.getElementById("cp-tab-content-size");
  const cMulti = document.getElementById("cp-tab-content-multiple");
  if (btnSize) { btnSize.style.background = "#FFFFFF"; btnSize.style.fontWeight = "700"; btnSize.style.color = "#1E293B"; btnSize.style.boxShadow = "0 1px 3px rgba(0,0,0,0.08)"; }
  if (btnMulti) { btnMulti.style.background = "transparent"; btnMulti.style.fontWeight = "500"; btnMulti.style.color = "#64748B"; btnMulti.style.boxShadow = "none"; }
  if (cSize) cSize.style.display = "grid";
  if (cMulti) cMulti.style.display = "none";

  setChk("cp-rb-fit", true);
  setChk("cp-rb-actual", false);
  setChk("cp-rb-shrink", false);
  setChk("cp-rb-custom-scale", false);
  const spinScale = document.getElementById("cp-spin-scale");
  if (spinScale) {
    spinScale.value = "100";
    spinScale.disabled = true;
  }

  setVal("cp-cb-multi-pages", "2");
  setVal("cp-cb-multi-order", "horizontal");
  setChk("cp-chk-print-border", false);
}
window.resetCustomPrintDialogDefaults = resetCustomPrintDialogDefaults;

// Modal Helpers
function openModal(id) {
  const m = document.getElementById(id);
  if (m) {
    if (id === "modal-custom-print-dialog") {
      m.style.visibility = "hidden";
      m.classList.add("open");
      m.style.display = "flex";
      if (typeof fitCustomPrintSheet === "function") fitCustomPrintSheet();
      m.style.visibility = "visible";
      return;
    }
    m.classList.add("open");
    m.style.display = "flex";
  }
}
function closeModal(id) {
  const m = document.getElementById(id);
  if (m) {
    m.classList.remove("open");
    m.style.display = "none";
  }
  if (id === "modal-item-artwork-attach") {
    activeItemArtworkRow = null;
  }
}

// ==========================================
// 1. DASHBOARD (Fixed Viewport, Native High-DPI Real Canvas Plotted Graphs)
// ==========================================
let currentDashboardData = null;
let dashAnimFrameId = null;
let dashAnimStartTime = 0;
const DASH_ANIM_DURATION = 1600; // ms

function getOrCreateChartTooltip() {
  let el = document.getElementById("global-chart-tooltip");
  if (!el) {
    el = document.createElement("div");
    el.id = "global-chart-tooltip";
    el.className = "dash-canvas-tooltip";
    document.body.appendChild(el);
  }
  return el;
}

function showChartTooltip(x, y, text, bgColor, textColor) {
  const el = getOrCreateChartTooltip();
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  if (bgColor) el.style.background = bgColor;
  if (textColor) el.style.color = textColor;
  el.style.display = "block";
}

function hideChartTooltip() {
  const el = getOrCreateChartTooltip();
  el.style.display = "none";
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function hexToRgba(hex, alpha) {
  let c = (hex || "#3B82F6").replace("#", "");
  if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  const num = parseInt(c, 16);
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function roundTopRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function setupHiDpiCanvas(canvas) {
  if (!canvas) return null;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const parent = canvas.parentElement;

  // Prefer explicit canvas client dimensions or rect; fallback to parent only if canvas has no size
  const cssW = canvas.clientWidth || (rect ? Math.round(rect.width) : 0);
  const cssH = canvas.clientHeight || (rect ? Math.round(rect.height) : 0);
  const w = cssW > 0 ? cssW : (parent && parent.clientWidth > 0 ? parent.clientWidth : (canvas.width || 300));
  const h = cssH > 0 ? cssH : (parent && parent.clientHeight > 0 ? parent.clientHeight : (canvas.height || 150));

  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.resetTransform?.();
  ctx.scale(dpr, dpr);
  return { ctx, w, h };
}

function openClientStatementById(clientId, clientName) {
  let cName = (clientName || "").trim();
  if (!cName && clientId) {
    const cObj = (allLoadedClients || []).find(c => c && Number(c.id) === Number(clientId));
    if (cObj) cName = cObj.client_name || "";
  }
  if (!cName && clientId && currentDashboardData && Array.isArray(currentDashboardData.upcoming_dues)) {
    const dObj = currentDashboardData.upcoming_dues.find(d => d && Number(d.client_id) === Number(clientId));
    if (dObj) cName = dObj.client_name || "";
  }
  if (cName) {
    statementState.clientName = cName;
  }
  const fy = getCurrentFinancialYearRange();
  statementState.fromDate = fy.fromDate;
  statementState.toDate = fy.toDate;
  document.querySelectorAll(".stmt-period-pill").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.period === "FY" || btn.textContent.trim() === "This FY");
  });
  switchTab("statements");
}

async function loadDashboard() {
  if (typeof loadErpDashboardKpis === "function") loadErpDashboardKpis();
  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    let data;
    if (isTauri) {
      const appDate = (typeof getGlobalAppDate === "function") ? getGlobalAppDate() : new Date();
      data = await invokeTauri("get_dashboard_analytics", {
        year: appDate.getFullYear(),
        month: appDate.getMonth() + 1
      });
    } else {
      data = (window.DB_DATA && window.DB_DATA.dashboard_analytics) || {
        welcome_user: "User",
        client_outstanding: 0.0,
        unbilled_amount: 0.0,
        total_outstanding: 0.0,
        unbilled_pct: 0.0,
        outstanding_pct: 0.0,
        outstand_30d_pct_change: 0.0,
        del_pending_count: 0,
        del_pending_val: 0.0,
        inv_pending_count: 0,
        inv_pending_val: 0.0,
        gst_total_amount: 0.0,
        gst_quarter: "Quarter 3",
        gst_days_left: 0,
        gst_invoices_to_file: 0,
        billing_amount: 0.0,
        billing_pct_change: 0.0,
        billing_sparkline: [0],
        billing_dates: ["Today"],
        expenses_amount: 0.0,
        expenses_pct_change: 0.0,
        expenses_sparkline: [0],
        expenses_dates: ["Today"],
        month_labels: [],
        month_sales: [],
        month_income: [],
        upcoming_dues: [],
        sales_target: 0.0,
        sales_achieved: 0.0,
        sales_achieved_pct: 0.0,
        payment_types: [],
        recent_transactions: []
      };
    }

    currentDashboardData = data;

    // Header Welcome
    const welcomeEl = document.getElementById("dash-welcome-text");
    const activeDispName = (typeof currentActiveUser !== "undefined" && currentActiveUser && currentActiveUser.realname)
      ? currentActiveUser.realname
      : (data.welcome_user || "Ravi Kumar");
    if (welcomeEl) welcomeEl.textContent = `Welcome Back, ${activeDispName}`;

    // Outstanding Badge
    const changeEl = document.getElementById("dash-outstand-change");
    if (changeEl) {
      const sign = data.outstand_30d_pct_change >= 0 ? "+" : "";
      changeEl.textContent = `${sign}${data.outstand_30d_pct_change.toFixed(1)}% from last 30 days`;
      if (data.outstand_30d_pct_change < 0) {
        changeEl.className = "dash-outstand-badge text-teal";
      } else {
        changeEl.className = "dash-outstand-badge text-red";
      }
    }

    // Static label/color setup for Pendings & GST (numbers animated in renderDashboardNumbers)
    const delValEl = document.getElementById("dash-pend-del-val");
    if (delValEl) delValEl.style.color = "#16A34A";

    const invValEl = document.getElementById("dash-pend-inv-val");
    if (invValEl) invValEl.style.color = "#16A34A";

    const gstTotEl = document.getElementById("dash-gst-total-val");
    if (gstTotEl) gstTotEl.style.color = "#16A34A";

    const gstQEl = document.getElementById("dash-gst-quarter-lbl");
    if (gstQEl) {
      gstQEl.textContent = data.gst_quarter;
      gstQEl.style.color = "#DC2626";
    }

    const gstDaysEl = document.getElementById("dash-gst-days-left");
    if (gstDaysEl) {
      if (!data.gst_invoices_to_file || data.gst_invoices_to_file <= 0) {
        gstDaysEl.textContent = "—";
        gstDaysEl.style.color = "#94A3B8";
      } else if (data.gst_days_left < 0) {
        gstDaysEl.style.color = "#DC2626";
      } else {
        const totalSpan = Math.max(1, Number(data.gst_total_days || 50));
        const ratio = Math.max(0, Math.min(1, Number(data.gst_days_left) / totalSpan));
        let rCol, gCol, bCol;
        if (ratio >= 0.5) {
          const t = (ratio - 0.5) * 2.0;
          rCol = Math.round(217 + (22 - 217) * t);
          gCol = Math.round(119 + (163 - 119) * t);
          bCol = Math.round(6 + (74 - 6) * t);
        } else {
          const t = ratio * 2.0;
          rCol = Math.round(220 + (217 - 220) * t);
          gCol = Math.round(38 + (119 - 38) * t);
          bCol = Math.round(38 + (6 - 38) * t);
        }
        gstDaysEl.style.color = `rgb(${rCol}, ${gCol}, ${bCol})`;
      }
    }
    const gstInvEl = document.getElementById("dash-gst-inv-to-file");
    if (gstInvEl) gstInvEl.style.color = "#DC2626";

    // Payment Type Legend
    const pmtLegendEl = document.getElementById("dash-pie-legend");
    if (pmtLegendEl) {
      pmtLegendEl.innerHTML = (data.payment_types || []).map(pt => `
        <div class="dash-pie-legend-item">
          <span class="dash-pie-legend-dot" style="background-color: ${pt.color};"></span>
          <span>${escapeHtml(pt.name)} ${Math.round(pt.percentage)}%</span>
        </div>
      `).join("");
    }

    // Billing & Expenses Sparkline % Badges
    const billPctEl = document.getElementById("dash-bill-pct");
    if (billPctEl) {
      const bSign = data.billing_pct_change >= 0 ? "▲ +" : "▼ ";
      billPctEl.textContent = `${bSign}${data.billing_pct_change.toFixed(1)}% vs last month`;
      billPctEl.className = `dash-spark-badge ${data.billing_pct_change >= 0 ? "text-teal" : "text-red"}`;
    }

    const expPctEl = document.getElementById("dash-exp-pct");
    if (expPctEl) {
      const eSign = data.expenses_pct_change >= 0 ? "▲ +" : "▼ ";
      expPctEl.textContent = `${eSign}${data.expenses_pct_change.toFixed(1)}% vs last month`;
      expPctEl.className = `dash-spark-badge ${data.expenses_pct_change <= 0 ? "text-teal" : "text-red"}`;
    }

    // Reset numeric displays to 0 prior to startDashboardAnimation
    renderDashboardNumbers(data, 0);

    // Upcoming Dues
    const duesListEl = document.getElementById("dash-upcoming-dues-list");
    if (duesListEl) {
      if (data.upcoming_dues && data.upcoming_dues.length) {
        duesListEl.innerHTML = data.upcoming_dues.map(d => {
          const daysVal = Number(d.days_overdue || 0);
          const daysHtml = daysVal < 0
            ? `<span class="dash-due-days" style="color:#DC2626;font-weight:700;">${daysVal} Days</span>`
            : (daysVal === 0
              ? `<span class="dash-due-days" style="color:#D97706;font-weight:700;">Due Today</span>`
              : `<span class="dash-due-days">${daysVal} Days</span>`);
          return `
            <div class="dash-due-row">
              <span class="dash-due-client" title="${escapeHtml(d.client_name)}">${escapeHtml(d.client_name)}</span>
              <div class="dash-due-right">
                ${daysHtml}
                <button type="button" class="dash-due-arrow-btn" title="Open Statement (Current FY)"
                  data-client-id="${d.client_id}" data-client-name="${escapeHtml(d.client_name || "")}"
                  onclick="openClientStatementById(this.dataset.clientId, this.dataset.clientName)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="7" y1="17" x2="17" y2="7"></line>
                    <polyline points="7 7 17 7 17 17"></polyline>
                  </svg>
                </button>
              </div>
            </div>
          `;
        }).join("");
      } else {
        duesListEl.innerHTML = `<div style="text-align: center; color: #94A3B8; font-size: 11px; padding: 12px 0;">No upcoming dues</div>`;
      }
    }

    // Recent Transactions
    const txBodyEl = document.getElementById("dash-recent-tx-body");
    if (txBodyEl) {
      if (data.recent_transactions && data.recent_transactions.length) {
        txBodyEl.innerHTML = data.recent_transactions.map(t => {
          let typeClass = "type-neft";
          const upType = (t.tx_type || "").toUpperCase();
          if (upType.includes("GPAY")) typeClass = "type-gpay";
          else if (upType.includes("CASH")) typeClass = "type-cash";
          else if (upType.includes("INV")) typeClass = "type-inv";
          else if (upType.includes("DC")) typeClass = "type-dc";

          const isPayment = !upType.includes("INV") && !upType.includes("DC") && (upType.includes("PAY") || upType.includes("CASH") || upType.includes("GPAY") || upType.includes("NEFT") || upType.includes("RTGS") || upType.includes("CHEQUE") || upType.includes("UPI"));

          let statusClass = "status-received";
          const upStatus = (t.status || "").toLowerCase();
          if (upStatus.includes("doc")) statusClass = "status-documented";
          else if (upStatus.includes("bill") || upStatus.includes("edit")) statusClass = "status-billed";

          const closingBal = Math.max(0, Number(t.client_balance ?? 0));
          const totalBal = Math.max(0.01, Number(t.amount || 0) + closingBal);
          const paidRatio = closingBal <= 0.01 ? 1.0 : Math.min(1.0, Math.max(0.05, Number(t.amount || 0) / totalBal));
          const barPct = Math.round(paidRatio * 100);
          let barColor = "#007AFF";
          if (closingBal <= 0.01) {
            barColor = "#16A34A";
          } else if (paidRatio >= 0.75) {
            barColor = "#0EA5E9";
          } else if (paidRatio >= 0.4) {
            barColor = "#007AFF";
          } else {
            barColor = "#F59E0B";
          }
          const hoverBalText = formatINR(closingBal);

          return `
            <tr>
              <td><span class="dash-pill-type ${typeClass}">${escapeHtml(t.tx_type)}</span></td>
              <td style="color:#64748B; font-weight:600;">${escapeHtml(t.ref_no)}</td>
              <td style="color:#64748B;">${escapeHtml(formatDeliveryDate(t.date))}</td>
              <td style="font-weight:600;">${escapeHtml(t.client_name)}</td>
              <td>
                <div class="dash-recent-progress-wrap">
                  <span class="dash-recent-amt-num">${t.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  ${isPayment ? `
                    <div class="dash-recent-bar" title="${escapeHtml(hoverBalText)}">
                      <div class="dash-recent-bar-fill" style="width: ${barPct}%; background: ${barColor};"></div>
                    </div>
                  ` : ''}
                </div>
              </td>
              <td style="text-align:center;"><span class="dash-pill-status ${statusClass}">${escapeHtml(t.status)}</span></td>
            </tr>
          `;
        }).join("");
      } else {
        txBodyEl.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#94A3B8; padding:16px;">No recent transactions</td></tr>`;
      }
    }

    // Attach interactive hover listeners to canvases
    setupDashboardInteractiveEvents();

    // Start 60 FPS animation loop
    startDashboardAnimation();

  } catch (err) {
    console.error("Dashboard error:", err);
  }
}

function openPendingDeliveriesView() {
  dcActiveFilter = "UNBILLED";
  const btn = document.getElementById("btn-unbilled-filter");
  if (btn) btn.classList.add("active");
  switchTab("deliveries");
  dcCurrentPage = 1;
  loadChallansList();
}

function openPendingInvoicesView() {
  invActiveFilter = "UNPAID";
  const btn = document.getElementById("btn-unpaid-filter");
  if (btn) btn.classList.add("active");
  switchTab("invoices");
  invCurrentPage = 1;
  loadInvoicesList();
}

function openGstDueDatesView() {
  switchTab("gst");
}

async function dashboardDownloadMonthlyReport() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (!isTauri) {
    switchTab("report");
    return;
  }
  const appDate = (typeof getGlobalAppDate === "function") ? getGlobalAppDate() : new Date();
  const yr = appDate.getFullYear();
  const mo = appDate.getMonth() + 1;
  try {
    showFloatingToast("Generating 5-page monthly report PDF...", "info");
    const savedPath = await invokeTauri("export_monthly_report_pdf", { year: yr, month: mo });
    if (savedPath && typeof showPdfExportToast === "function") {
      showPdfExportToast(savedPath, "Monthly Report");
    } else {
      showFloatingToast("Monthly report PDF generated.", "success");
    }
  } catch (err) {
    console.error("Dashboard monthly report export error:", err);
    showFloatingToast("Export error: " + err, "error");
  }
}

function dashboardOpenNewInvoice() {
  switchTab("invoices");
  showNewInvoiceView();
}

function dashboardOpenNewDelivery() {
  switchTab("deliveries");
  showNewDeliveryView();
}

let dashResizeTimeout = null;
window.addEventListener("resize", () => {
  if (currentDashboardData) {
    clearTimeout(dashResizeTimeout);
    dashResizeTimeout = setTimeout(() => {
      renderDashboardCanvases(1.0);
    }, 80);
  }
});

function startDashboardAnimation() {
  if (dashAnimFrameId) cancelAnimationFrame(dashAnimFrameId);
  dashAnimStartTime = performance.now();

  function frame(now) {
    const elapsed = now - dashAnimStartTime;
    const progress = Math.min(1.0, elapsed / DASH_ANIM_DURATION);
    const eased = easeOutCubic(progress);

    renderDashboardCanvases(eased);

    if (progress < 1.0) {
      dashAnimFrameId = requestAnimationFrame(frame);
    } else {
      dashAnimFrameId = null;
      renderDashboardCanvases(1.0);
    }
  }

  dashAnimFrameId = requestAnimationFrame(frame);
}

function renderDashboardNumbers(d, progress) {
  if (!d) return;
  const p = Math.max(0, Math.min(1, Number(progress || 0)));

  const outstandEl = document.getElementById("dash-outstand-amount");
  if (outstandEl) outstandEl.textContent = `Rs.${formatINR((d.total_outstanding || 0) * p).replace("₹ ", "")}`;

  const delCntEl = document.getElementById("dash-pend-del-cnt");
  if (delCntEl) delCntEl.textContent = Math.round((d.del_pending_count || 0) * p);
  const delValEl = document.getElementById("dash-pend-del-val");
  if (delValEl) delValEl.textContent = `Rs.${formatINR((d.del_pending_val || 0) * p).replace("₹ ", "")}`;

  const invCntEl = document.getElementById("dash-pend-inv-cnt");
  if (invCntEl) invCntEl.textContent = Math.round((d.inv_pending_count || 0) * p);
  const invValEl = document.getElementById("dash-pend-inv-val");
  if (invValEl) invValEl.textContent = `Rs.${formatINR((d.inv_pending_val || 0) * p).replace("₹ ", "")}`;

  const gstTotEl = document.getElementById("dash-gst-total-val");
  if (gstTotEl) gstTotEl.textContent = ((d.gst_total_amount || 0) * p).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const gstDaysEl = document.getElementById("dash-gst-days-left");
  if (gstDaysEl && d.gst_invoices_to_file && d.gst_invoices_to_file > 0) {
    const curDays = Math.round((d.gst_days_left || 0) * p);
    gstDaysEl.textContent = d.gst_days_left < 0 ? `${curDays} Days (Overdue)` : `${curDays} Days Left`;
  }
  const gstInvEl = document.getElementById("dash-gst-inv-to-file");
  if (gstInvEl) gstInvEl.textContent = `${Math.round((d.gst_invoices_to_file || 0) * p)} Invoices to File`;

  const targetAmtEl = document.getElementById("dash-target-amount");
  if (targetAmtEl) targetAmtEl.textContent = formatINR((d.sales_target || 0) * p).split(".")[0];
  const salesAmtEl = document.getElementById("dash-sales-amount");
  if (salesAmtEl) salesAmtEl.textContent = formatINR((d.sales_achieved || 0) * p).split(".")[0];

  const billValEl = document.getElementById("dash-bill-val");
  if (billValEl) billValEl.textContent = formatINR((d.billing_amount || 0) * p);
  const expValEl = document.getElementById("dash-exp-val");
  if (expValEl) expValEl.textContent = formatINR((d.expenses_amount || 0) * p);
}

function renderDashboardCanvases(progress) {
  if (!currentDashboardData) return;
  const d = currentDashboardData;

  renderDashboardNumbers(d, progress);

  let target = d.sales_target || 0;
  let achieved = d.sales_achieved || 0;
  let pct = d.sales_achieved_pct || 0;

  drawGaugeCanvas(d.unbilled_amount, d.client_outstanding, d.total_outstanding, d.outstanding_pct, progress);
  drawTargetDonutCanvas(achieved, target, pct, progress);
  drawPaymentPieCanvas(d.payment_types, progress);
  drawSparklineCanvas("dash-bill-spark-canvas", d.billing_sparkline, d.billing_dates, d.billing_amount, "#059669", "#065F46", progress);
  drawSparklineCanvas("dash-exp-spark-canvas", d.expenses_sparkline, d.expenses_dates, d.expenses_amount, "#DC2626", "#991B1B", progress);
  drawDualBarCanvas(d.month_labels, d.month_sales, d.month_income, progress);
}

function drawGaugeCanvas(unbilled, outstanding, total, pct, progress) {
  const canvas = document.getElementById("dash-gauge-canvas");
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const strokeW = 16;
  const r = 84;
  const cy = 105;

  // Background track (upper semicircle: from Math.PI to 2*Math.PI)
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI, false);
  ctx.strokeStyle = "#F1F5F9";
  ctx.lineWidth = strokeW;
  ctx.lineCap = "round";
  ctx.stroke();

  // Active sweeps (strictly normalized to sum so it never sweeps past horizontal baseline)
  const sum = (parseFloat(unbilled) || 0) + (parseFloat(outstanding) || 0);
  const effTotal = sum > 0 ? sum : (parseFloat(total) || 0);
  if (effTotal > 0 && progress > 0) {
    const uFrac = (parseFloat(unbilled) || 0) / effTotal;
    const oFrac = (parseFloat(outstanding) || 0) / effTotal;
    const uRad = uFrac * Math.PI * progress;
    const oRad = oFrac * Math.PI * progress;

    // Unbilled (Mint Green, starts at Math.PI sweeping clockwise)
    if (uRad > 0.005) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, Math.min(2 * Math.PI, Math.PI + uRad), false);
      ctx.strokeStyle = "#00C48C";
      ctx.lineWidth = strokeW;
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // Outstanding (Vibrant Orange, starts after unbilled)
    if (oRad > 0.005) {
      ctx.beginPath();
      const startAngle = Math.min(2 * Math.PI, Math.PI + uRad);
      const endAngle = Math.min(2 * Math.PI, startAngle + oRad);
      ctx.arc(cx, cy, r, startAngle, endAngle, false);
      ctx.strokeStyle = "#FFA500";
      ctx.lineWidth = strokeW;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }

  // Center text (Percentage inside semicircle arch)
  const curPct = effTotal > 0 ? Math.round(pct * progress) : 0;
  ctx.fillStyle = "#051438";
  ctx.font = "bold 32px 'NT-Marley', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${curPct}%`, cx, 66);
}

function drawTargetDonutCanvas(achieved, target, pct, progress) {
  const canvas = document.getElementById("dash-target-canvas");
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  ctx.clearRect(0, 0, w, h);

  const diam = Math.min(w, h) - 18;
  const strokeW = 14;
  const r = (diam - strokeW) / 2;
  const cx = w / 2;
  const cy = h / 2;

  // Full track
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = strokeW;
  ctx.lineCap = "round";
  ctx.stroke();

  // Active sweep
  if (target > 0 && progress > 0) {
    const sweep = (Math.min(1.0, achieved / target) * 2 * Math.PI) * progress;
    if (sweep > 0.005) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + sweep, false);
      ctx.strokeStyle = achieved >= target ? "#7C3AED" : "#007AFF";
      ctx.lineWidth = strokeW;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }

  // Center text
  const curPct = Math.round(pct * progress);
  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 24px 'NT-Marley', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${curPct}%`, cx, cy - 8);

  ctx.fillStyle = "#64748B";
  ctx.font = "bold 9.5px 'NT-Marley', sans-serif";
  ctx.fillText("ACHIEVED", cx, cy + 12);
}

function drawPaymentPieCanvas(slices, progress) {
  const canvas = document.getElementById("dash-pie-canvas");
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  ctx.clearRect(0, 0, w, h);

  const diam = Math.min(w - 10, h - 10);
  const cx = w / 2;
  const cy = h / 2;
  const r = diam / 2;

  if (!slices || !slices.length) return;

  const total = slices.reduce((s, p) => s + (p.amount || 0), 0);
  if (total <= 0) return;

  let currentAngle = -Math.PI / 2;
  const maxSweep = 2 * Math.PI * progress;
  let accumSweep = 0;

  for (const sl of slices) {
    const sliceAngle = (sl.amount / total) * 2 * Math.PI;
    const drawAngle = Math.max(0, Math.min(sliceAngle, maxSweep - accumSweep));

    if (drawAngle > 0.01) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, currentAngle, currentAngle + drawAngle);
      ctx.closePath();
      ctx.fillStyle = sl.color || "#3B82F6";
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Percentage label inside slice
      if (progress >= 0.9 && sl.percentage >= 8) {
        const midAngle = currentAngle + sliceAngle / 2;
        const textR = r * 0.62;
        const tx = cx + textR * Math.cos(midAngle);
        const ty = cy + textR * Math.sin(midAngle);

        ctx.fillStyle = "#FFFFFF";
        ctx.font = `bold 10px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${Math.round(sl.percentage)}%`, tx, ty);
      }
    }

    currentAngle += sliceAngle;
    accumSweep += sliceAngle;
    if (accumSweep >= maxSweep) break;
  }
}

function drawSparklineCanvas(canvasId, yVals, dates, totalVal, lineColor, badgeColor, progress) {
  const canvas = document.getElementById(canvasId);
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  ctx.clearRect(0, 0, w, h);

  const leftM = 36;
  const rightM = 14;
  const topM = 18;
  const botM = 20;

  const plotW = Math.max(10, w - leftM - rightM);
  const plotH = Math.max(10, h - topM - botM);

  const maxData = Math.max(...(yVals || [0]), 0);
  const headroom = maxData > 0 ? maxData * 1.15 : 1000;
  const step = headroom > 20000 ? 4000 : (headroom > 8000 ? 2000 : 1000);
  const yMax = Math.ceil(headroom / step) * step;

  // Y-axis gridlines and labels
  ctx.font = `500 8.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.lineWidth = 1;

  for (let i = 0; i <= 4; i++) {
    const val = (yMax / 4) * i;
    const yPos = topM + plotH - (i / 4) * plotH;

    ctx.beginPath();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "#E2E8F0";
    ctx.moveTo(leftM, yPos);
    ctx.lineTo(leftM + plotW, yPos);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#94A3B8";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const lbl = val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}K` : `${Math.round(val)}`;
    ctx.fillText(lbl, leftM - 5, yPos);
  }

  // Baseline
  ctx.beginPath();
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 1;
  ctx.moveTo(leftM, topM + plotH);
  ctx.lineTo(leftM + plotW, topM + plotH);
  ctx.stroke();

  // X-axis labels
  const nDates = dates ? dates.length : 0;
  if (nDates >= 4) {
    const indices = [0, Math.floor(nDates / 3), Math.floor((2 * nDates) / 3), nDates - 1];
    ctx.font = `500 8.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = "#64748B";

    indices.forEach((idx, i) => {
      const xPos = leftM + (idx / Math.max(1, nDates - 1)) * plotW;
      const dStr = dates[idx];
      if (i === 0) {
        ctx.textAlign = "left";
        ctx.fillText(dStr, leftM, topM + plotH + 12);
      } else if (i === indices.length - 1) {
        ctx.textAlign = "right";
        ctx.fillText(dStr, leftM + plotW, topM + plotH + 12);
      } else {
        ctx.textAlign = "center";
        ctx.fillText(dStr, xPos, topM + plotH + 12);
      }
    });
  }

  if (!yVals || !yVals.length || progress <= 0) return;

  const n = yVals.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const px = leftM + (i / Math.max(1, n - 1)) * plotW;
    const py = topM + plotH - (yVals[i] / yMax) * plotH;
    pts.push({ x: px, y: py, val: yVals[i], date: dates ? dates[i] : "" });
  }

  // Interpolate up to current progress
  const curXLimit = leftM + plotW * progress;
  const visiblePts = [];
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x <= curXLimit) {
      visiblePts.push(pts[i]);
    } else {
      if (visiblePts.length > 0) {
        const prevPt = visiblePts[visiblePts.length - 1];
        const nextPt = pts[i];
        const dx = nextPt.x - prevPt.x;
        if (dx > 0) {
          const frac = (curXLimit - prevPt.x) / dx;
          const interpY = prevPt.y + frac * (nextPt.y - prevPt.y);
          visiblePts.push({ x: curXLimit, y: interpY, val: prevPt.val });
        }
      }
      break;
    }
  }

  if (visiblePts.length >= 2) {
    // Smooth Stepped / Spline curve
    ctx.beginPath();
    ctx.moveTo(visiblePts[0].x, visiblePts[0].y);
    for (let i = 1; i < visiblePts.length; i++) {
      const p0 = visiblePts[i - 1];
      const p1 = visiblePts[i];
      const cx = (p0.x + p1.x) / 2;
      ctx.bezierCurveTo(cx, p0.y, cx, p1.y, p1.x, p1.y);
    }

    // Gradient fill
    ctx.save();
    ctx.lineTo(visiblePts[visiblePts.length - 1].x, topM + plotH);
    ctx.lineTo(visiblePts[0].x, topM + plotH);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, topM, 0, topM + plotH);
    grad.addColorStop(0, hexToRgba(lineColor, 0.22));
    grad.addColorStop(1, hexToRgba(lineColor, 0.0));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Stroke line
    ctx.beginPath();
    ctx.moveTo(visiblePts[0].x, visiblePts[0].y);
    for (let i = 1; i < visiblePts.length; i++) {
      const p0 = visiblePts[i - 1];
      const p1 = visiblePts[i];
      const cx = (p0.x + p1.x) / 2;
      ctx.bezierCurveTo(cx, p0.y, cx, p1.y, p1.x, p1.y);
    }
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  // Markers
  canvas._chartDots = [];
  const q1 = Math.floor(n / 4);
  const q2 = Math.floor(n / 2);
  const q3 = Math.floor((3 * n) / 4);
  const last = n - 1;
  const markerIndices = [q1, q2, q3, last];

  markerIndices.forEach(idx => {
    if (idx < pts.length) {
      const pt = pts[idx];
      if (pt.x <= curXLimit) {
        canvas._chartDots.push(pt);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, 2 * Math.PI);
        if (idx === last) {
          ctx.fillStyle = lineColor;
          ctx.fill();
        } else {
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
          ctx.strokeStyle = lineColor;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      }
    }
  });

  // Badge on last point
  if (progress >= 0.95 && pts.length > 0) {
    const lastPt = pts[pts.length - 1];
    const badgeText = formatINR(totalVal);
    ctx.font = `bold 9px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    const bw = ctx.measureText(badgeText).width + 14;
    const bh = 20;
    const bx = Math.max(leftM, Math.min(leftM + plotW - bw, lastPt.x - bw + 4));
    const by = Math.max(2, lastPt.y - bh - 6);

    ctx.fillStyle = badgeColor;
    roundRect(ctx, bx, by, bw, bh, 4);
    ctx.fill();

    // Small arrow down
    const triX = Math.min(bx + bw - 6, Math.max(bx + 6, lastPt.x));
    ctx.beginPath();
    ctx.moveTo(triX - 3, by + bh);
    ctx.lineTo(triX + 3, by + bh);
    ctx.lineTo(triX, by + bh + 4);
    ctx.closePath();
    ctx.fillStyle = badgeColor;
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, bx + bw / 2, by + bh / 2);
  }
}

function drawDualBarCanvas(months, sales, income, progress) {
  const canvas = document.getElementById("dash-dual-bar-canvas");
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  ctx.clearRect(0, 0, w, h);

  const leftM = 44;
  const rightM = 12;
  const topM = 16;
  const botM = 24;

  const plotW = Math.max(10, w - leftM - rightM);
  const plotH = Math.max(10, h - topM - botM);

  const maxVal = Math.max(...(sales || [0]), ...(income || [0]), 0);
  const yMax = maxVal > 0 ? Math.ceil((maxVal * 1.18) / 1000) * 1000 : 1000;

  // Gridlines & Y-labels
  ctx.font = `500 8.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.lineWidth = 1;

  for (let i = 0; i <= 4; i++) {
    const val = (yMax / 4) * i;
    const yPos = topM + plotH - (i / 4) * plotH;

    ctx.beginPath();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "#E2E8F0";
    ctx.moveTo(leftM, yPos);
    ctx.lineTo(leftM + plotW, yPos);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#64748B";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const lbl = val >= 1000 ? `${Math.round(val / 1000)}K` : `${Math.round(val)}`;
    ctx.fillText(lbl, leftM - 6, yPos);
  }

  // Baseline
  ctx.beginPath();
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 1;
  ctx.moveTo(leftM, topM + plotH);
  ctx.lineTo(leftM + plotW, topM + plotH);
  ctx.stroke();

  const n = months ? months.length : 0;
  if (n === 0) return;

  const slotW = plotW / n;
  const barW = Math.max(3, Math.min(13, slotW * 0.32));

  canvas._barRects = [];

  for (let i = 0; i < n; i++) {
    const cx = leftM + (i + 0.5) * slotW;

    // Month Label
    ctx.fillStyle = "#64748B";
    ctx.font = `500 8.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(months[i], cx, topM + plotH + 14);

    // Staggered Growth Animation (easeOutCubic)
    const delay = i * 0.04;
    const prog = delay < 1.0 ? Math.max(0, Math.min(1, (progress - delay) / (1 - delay))) : 1.0;
    const ease = 1 - Math.pow(1 - prog, 3);

    const sVal = sales && sales[i] ? sales[i] : 0;
    const sH = (sVal / yMax) * plotH * ease;
    if (sH > 0) {
      const sX = cx - barW - 1.5;
      const sY = topM + plotH - sH;
      ctx.fillStyle = "#8B5CF6";
      roundTopRect(ctx, sX, sY, barW, sH, 3);
      ctx.fill();
      canvas._barRects.push({ x: sX, y: sY, w: barW, h: sH, val: sVal, type: "Sale", month: months[i] });
    }

    const incVal = income && income[i] ? income[i] : 0;
    const incH = (incVal / yMax) * plotH * ease;
    if (incH > 0) {
      const incX = cx + 1.5;
      const incY = topM + plotH - incH;
      ctx.fillStyle = "#10B981";
      roundTopRect(ctx, incX, incY, barW, incH, 3);
      ctx.fill();
      canvas._barRects.push({ x: incX, y: incY, w: barW, h: incH, val: incVal, type: "Income", month: months[i] });
    }
  }
}

function setupDashboardInteractiveEvents() {
  const bCanvas = document.getElementById("dash-bill-spark-canvas");
  if (bCanvas && !bCanvas._hasEvents) {
    bCanvas._hasEvents = true;
    bCanvas.addEventListener("mousemove", (e) => handleSparkMouseMove(e, bCanvas, "#065F46"));
    bCanvas.addEventListener("mouseleave", hideChartTooltip);
  }

  const eCanvas = document.getElementById("dash-exp-spark-canvas");
  if (eCanvas && !eCanvas._hasEvents) {
    eCanvas._hasEvents = true;
    eCanvas.addEventListener("mousemove", (e) => handleSparkMouseMove(e, eCanvas, "#991B1B"));
    eCanvas.addEventListener("mouseleave", hideChartTooltip);
  }

  const barCanvas = document.getElementById("dash-dual-bar-canvas");
  if (barCanvas && !barCanvas._hasEvents) {
    barCanvas._hasEvents = true;
    barCanvas.addEventListener("mousemove", handleDualBarMouseMove);
    barCanvas.addEventListener("mouseleave", hideChartTooltip);
  }

  const pieCanvas = document.getElementById("dash-pie-canvas");
  if (pieCanvas && !pieCanvas._hasEvents) {
    pieCanvas._hasEvents = true;
    pieCanvas.addEventListener("mousemove", handlePieMouseMove);
    pieCanvas.addEventListener("mouseleave", hideChartTooltip);
  }
}

function handleSparkMouseMove(e, canvas, badgeColor) {
  if (!canvas._chartDots || !canvas._chartDots.length) return;
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  for (const pt of canvas._chartDots) {
    const dist = Math.hypot(mx - pt.x, my - pt.y);
    if (dist <= 16) {
      showChartTooltip(e.clientX, e.clientY - 12, `${pt.date ? pt.date + ": " : ""}${formatINR(pt.val)}`, badgeColor, "#FFFFFF");
      return;
    }
  }
  hideChartTooltip();
}

function handleDualBarMouseMove(e) {
  const canvas = document.getElementById("dash-dual-bar-canvas");
  if (!canvas || !canvas._barRects) return;
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  for (const b of canvas._barRects) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      showChartTooltip(e.clientX, e.clientY - 12, `${b.month} (${b.type}): ${formatINR(b.val)}`, "#1E293B", "#FFFFFF");
      return;
    }
  }
  hideChartTooltip();
}

function handlePieMouseMove(e) {
  const canvas = document.getElementById("dash-pie-canvas");
  if (!canvas || !currentDashboardData || !currentDashboardData.payment_types) return;
  const rect = canvas.getBoundingClientRect();
  const cx = rect.width / 2;
  const cy = rect.height / 2;
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const dist = Math.hypot(mx - cx, my - cy);
  const r = Math.min(rect.width - 16, rect.height - 16) / 2;

  if (dist <= r && dist >= 5) {
    let angle = Math.atan2(my - cy, mx - cx);
    angle = (angle + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);

    const slices = currentDashboardData.payment_types;
    const total = slices.reduce((s, p) => s + (p.amount || 0), 0);
    let accum = 0;

    for (const sl of slices) {
      const sliceAngle = (sl.amount / total) * 2 * Math.PI;
      if (angle >= accum && angle <= accum + sliceAngle) {
        showChartTooltip(e.clientX, e.clientY - 12, `${sl.name}: ${Math.round(sl.percentage)}% (${formatINR(sl.amount)})`, sl.color, "#FFFFFF");
        return;
      }
      accum += sliceAngle;
    }
  }
  hideChartTooltip();
}

// ==========================================
// ==========================================
// 2. CLIENTS (V3.0 HIGH-DPI RECONSTRUCTION)
// ==========================================
let allLoadedClients = [];
let editingClientId = null;
let currentClientLogoBase64 = null;
let clientOpBalanceType = "Cr";

const INDIAN_STATES = [
  "Tamil Nadu", "Kerala", "Karnataka", "Andhra Pradesh", "Telangana",
  "Puducherry", "Maharashtra", "Gujarat", "Delhi", "Uttar Pradesh",
  "West Bengal", "Rajasthan", "Madhya Pradesh", "Bihar", "Punjab",
  "Haryana", "Odisha", "Assam", "Goa", "Other"
];

async function loadClientsList() {
  try {
    ensurePriceGroupsLoaded();
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      allLoadedClients = await invokeTauri("list_clients_detailed");
    } else {
      allLoadedClients = (window.DB_DATA && window.DB_DATA.clients_detailed) || [];
    }
    renderClientsTable(allLoadedClients);
  } catch (err) {
    console.error("Clients error:", err);
    showFloatingToast(`Error loading clients: ${err}`, "error");
  }
}

function onClientsSearchInput(query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) {
    renderClientsTable(allLoadedClients);
    return;
  }
  const filtered = allLoadedClients.filter(c =>
    (c.client_name || "").toLowerCase().includes(q) ||
    (c.phone || "").toLowerCase().includes(q) ||
    (c.gstn || "").toLowerCase().includes(q)
  );
  renderClientsTable(filtered);
}

function renderClientsTable(clientList) {
  const tbody = document.getElementById("clients-table-body");
  if (!tbody) return;

  if (!clientList || clientList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 28px; color: #94A3B8; font-style: italic;">No clients found matching the search.</td></tr>`;
    return;
  }

  // Separate active clients vs old clients (no activity in 6 months)
  const activeClients = [];
  const oldClients = [];

  clientList.forEach(c => {
    if (c.is_old) {
      oldClients.append ? oldClients.append(c) : oldClients.push(c);
    } else {
      activeClients.push(c);
    }
  });

  let html = "";
  let sno = 1;

  function renderRows(subset) {
    subset.forEach(c => {
      const typeStr = (c.gstn && c.gstn.trim() !== "Non GST" && c.gstn.trim() !== "") ? "GST" : "REG";
      const unbilledNum = typeof c.unbilled === 'number' ? c.unbilled : (typeof c.unbilled_amount === 'number' ? c.unbilled_amount : 0);
      const outNum = typeof c.outstanding === 'number' ? c.outstanding : (typeof c.outstanding_balance === 'number' ? c.outstanding_balance : 0);
      const unbilledVal = unbilledNum.toFixed(2);
      const outVal = outNum.toFixed(2);
      const daysStr = c.days_str || c.days_since_payment || '-';
      const lastPayStr = c.last_payment_formatted || c.last_payment_date || '-';

      html += `
        <tr class="client-data-row" data-client-id="${c.id}" data-client-name="${c.client_name.replace(/"/g, '&quot;')}" onclick="onClientRowClicked(event, '${c.client_name.replace(/'/g, "\\'")}')">
          <td style="text-align: center; color: #64748B;">${sno++}</td>
          <td class="clients-name-cell">${c.client_name}</td>
          <td style="text-align: center;"><span class="clients-badge-type">${typeStr}</span></td>
          <td style="text-align: center; color: #475569;">${lastPayStr}</td>
          <td style="text-align: center; color: #64748B;">${daysStr}</td>
          <td style="text-align: right; font-weight: 500; color: #1E293B;">${unbilledVal}</td>
          <td style="text-align: right; font-weight: 700; color: #1E293B;">${outVal}</td>
          <td style="text-align: center; position: relative;">
            <button type="button" class="clients-action-btn" title="Options" onclick="toggleClientActionMenu(event, ${c.id})">⋮</button>
            <div class="clients-dropdown" id="cli-dropdown-${c.id}">
              <div class="clients-dropdown-item" onclick="event.stopPropagation(); closeAllClientMenus(); openEditClientModal('${c.client_name.replace(/'/g, "\\'")}')">Edit</div>
              <div class="clients-dropdown-item delete" onclick="event.stopPropagation(); closeAllClientMenus(); confirmDeleteClient('${c.client_name.replace(/'/g, "\\'")}')">Delete</div>
            </div>
          </td>
        </tr>
      `;
    });
  }

  renderRows(activeClients);

  if (oldClients.length > 0) {
    html += `
      <tr class="clients-old-subheading">
        <td colspan="8">Old Clients (No Transactions in the last 6 Months)</td>
      </tr>
    `;
    renderRows(oldClients);
  }

  tbody.innerHTML = html;
}

// ==========================================
// CLIENT OVERVIEW V30 PURE SPEC CONTROLLER
// ==========================================
let coCurrentClientName = "";
let coOverviewData = null;
let coQuotationData = null;
let coDesignsAll = [];
let coDesignsFiltered = [];
let coDesignsPage = 1;
const coDesignsPageSize = 24;
let coStatementData = null;
let coRecordData = null;
let coRecordPeriod = "This Year";
let coCalYear = 2026;
let coCalMonth = 11; // 1-based (Nov)
let coActiveDates = [];

function onClientRowClicked(event, clientName) {
  if (event.target.closest(".clients-action-btn") || event.target.closest(".clients-dropdown")) {
    return;
  }
  showClientOverview(clientName);
}

async function showClientOverview(clientName) {
  if (!clientName) return;
  coCurrentClientName = clientName;

  const listView = document.getElementById("view-clients-list");
  const ovView = document.getElementById("view-client-overview");
  if (listView) listView.style.display = "none";
  if (ovView) ovView.style.display = "flex";

  // Reset tab to overview
  switchCoTab("overview");

  if (window.__TAURI__) {
    try {
      const data = await invokeTauri("get_client_overview", { clientName });
      coOverviewData = data;
      renderCoHeader(data.profile);
      renderCoOverviewTab(data);
    } catch (e) {
      console.error("Error loading client overview:", e);
      if (typeof showFloatingToast === "function") {
        showFloatingToast("Failed to load client overview: " + e, "error");
      }
    }
  } else {
    coOverviewData = {
      profile: {
        id: 1,
        client_name: clientName,
        client_type: "Customer",
        is_gst: false,
        gstn: "Non GST",
        contact_person: "-",
        phone: "9566663300",
        email: "-",
        pan: "-",
        price_group_id: 1,
        price_group_name: "Default",
        terms: "30 Days",
        opening_balance: 0.0,
        op_balance_type: "Cr",
        address: "7, PVG Nagar, Valayankadu",
        city: "Tirupur",
        state: "TN (33)",
        pincode: "641603",
        created_at: "2026-11-06"
      },
      outstanding_balance: 7283.0,
      unbilled_amount: 0.0,
      pending_dc_count: 0,
      pending_dc_val: 0.0,
      pending_inv_count: 0,
      pending_inv_val: 0.0,
      recent_transactions: [
        { txn_type: "INV", ref_no: "10515", date: "06-11-2026", client_name: clientName, amount: 3021.0, source: "invoice", status: "Documented" },
        { txn_type: "INV", ref_no: "10514", date: "06-11-2026", client_name: clientName, amount: 2702.0, source: "invoice", status: "Documented" },
        { txn_type: "DEL", ref_no: "51388", date: "03-11-2026", client_name: clientName, amount: 370.0, source: "delivery", status: "Converted" },
        { txn_type: "DEL", ref_no: "51385", date: "02-11-2026", client_name: clientName, amount: 600.0, source: "delivery", status: "Converted" },
        { txn_type: "DEL", ref_no: "51382", date: "29-10-2026", client_name: clientName, amount: 2051.0, source: "delivery", status: "Converted" },
        { txn_type: "DEL", ref_no: "51379", date: "28-10-2026", client_name: clientName, amount: 732.0, source: "delivery", status: "Converted" },
        { txn_type: "DEL", ref_no: "51375", date: "27-10-2026", client_name: clientName, amount: 200.0, source: "delivery", status: "Converted" },
        { txn_type: "DEL", ref_no: "51373", date: "26-10-2026", client_name: clientName, amount: 200.0, source: "delivery", status: "Converted" }
      ],
      net_profit_trend: [
        { month: "2026-06", label: "Jun", value: 1200 },
        { month: "2026-07", label: "Jul", value: 18500 },
        { month: "2026-08", label: "Aug", value: 1100 },
        { month: "2026-09", label: "Sep", value: 8900 },
        { month: "2026-10", label: "Oct", value: 1400 },
        { month: "2026-11", label: "Nov", value: 5723 }
      ],
      payments_trend: [
        { month: "2026-06", label: "Jun", value: 0 },
        { month: "2026-07", label: "Jul", value: 28000 },
        { month: "2026-08", label: "Aug", value: 0 },
        { month: "2026-09", label: "Sep", value: 0 },
        { month: "2026-10", label: "Oct", value: 10000 },
        { month: "2026-11", label: "Nov", value: 0 }
      ],
      sales_trend: [
        { month: "2026-06", label: "Jun", value: 1200 },
        { month: "2026-07", label: "Jul", value: 23500 },
        { month: "2026-08", label: "Aug", value: 1100 },
        { month: "2026-09", label: "Sep", value: 10200 },
        { month: "2026-10", label: "Oct", value: 1400 },
        { month: "2026-11", label: "Nov", value: 5723 }
      ],
      sales_target: 7800.0,
      active_calendar_dates: ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-11-02", "2026-11-03"]
    };
    renderCoHeader(coOverviewData.profile);
    renderCoOverviewTab(coOverviewData);
  }
}

function closeClientOverview() {
  if (coAnimFrameId) {
    cancelAnimationFrame(coAnimFrameId);
    coAnimFrameId = null;
  }
  const listView = document.getElementById("view-clients-list");
  const ovView = document.getElementById("view-client-overview");
  if (ovView) ovView.style.display = "none";
  if (listView) listView.style.display = "block";
  coCurrentClientName = "";
}

function renderCoHeader(profile) {
  if (!profile) return;
  const nameEl = document.getElementById("co-client-name");
  const badgeTypeEl = document.getElementById("co-client-badge-type");
  const gstnEl = document.getElementById("co-client-gstn");
  const logoEl = document.getElementById("co-client-logo");

  if (nameEl) nameEl.textContent = profile.client_name;
  if (badgeTypeEl) {
    badgeTypeEl.textContent = profile.is_gst ? "GST Client" : "Regular Client";
    badgeTypeEl.style.backgroundColor = profile.is_gst ? "#EFF6FF" : "#ECFDF5";
    badgeTypeEl.style.color = profile.is_gst ? "#2563EB" : "#059669";
  }
  if (gstnEl) gstnEl.textContent = "GSTIN: " + (profile.gstn || "Non GST");
  if (logoEl) {
    const initials = (profile.client_name || "C")
      .split(" ")
      .filter(w => w.length > 0)
      .slice(0, 2)
      .map(w => w[0].toUpperCase())
      .join("");
    logoEl.textContent = initials || "CL";
  }
}

function switchCoTab(tabKey) {
  if (coAnimFrameId) {
    cancelAnimationFrame(coAnimFrameId);
    coAnimFrameId = null;
  }
  document.querySelectorAll(".co-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tabKey);
  });
  document.querySelectorAll(".co-tab-pane").forEach(pane => {
    const isAct = pane.id === ("co-tab-pane-" + tabKey);
    pane.classList.toggle("active", isAct);
    pane.style.display = isAct ? "flex" : "none";
  });

  if (!coCurrentClientName) return;

  if (tabKey === "overview") {
    if (coOverviewData) renderCoOverviewTab(coOverviewData);
  } else if (tabKey === "quotation") {
    loadCoQuotationTab();
  } else if (tabKey === "designs") {
    loadCoDesignsTab();
  } else if (tabKey === "statement") {
    loadCoStatementTab();
  } else if (tabKey === "record") {
    loadCoRecordTab(coRecordPeriod);
  } else if (tabKey === "about") {
    loadCoAboutTab();
  }
}

let coAnimFrameId = null;
let coAnimStartTime = 0;
const CO_ANIM_DURATION = 650;

function startCoOverviewAnimations(data) {
  if (coAnimFrameId) cancelAnimationFrame(coAnimFrameId);
  coAnimStartTime = performance.now();

  function frame(now) {
    const elapsed = now - coAnimStartTime;
    const progress = Math.min(1.0, elapsed / CO_ANIM_DURATION);
    const eased = (typeof easeOutCubic === "function") ? easeOutCubic(progress) : progress;

    renderCoCanvases(data, eased);

    if (progress < 1.0) {
      coAnimFrameId = requestAnimationFrame(frame);
    } else {
      coAnimFrameId = null;
      renderCoCanvases(data, 1.0);
    }
  }
  coAnimFrameId = requestAnimationFrame(frame);
}

function renderCoCanvases(data, progress) {
  if (!data) return;
  const outVal = Math.max(0, data.outstanding_balance || 0);
  const unbVal = Math.max(0, data.unbilled_amount || 0);
  drawCoArchGauge("co-arch-gauge-canvas", outVal, unbVal, progress);
  drawCoNetProfitChart("co-chart-netprofit", data.net_profit_trend || [], progress);
  drawCoPaymentsBarChart("co-chart-payments", data.payments_trend || [], progress);
  drawCoSalesTrendChart("co-chart-salestrend", data.sales_trend || [], data.sales_target || 7800, progress);
}

function renderCoOverviewTab(data) {
  if (!data) return;
  const outEl = document.getElementById("co-outstand-amount");
  if (outEl) outEl.textContent = "Rs. " + formatINR(data.outstanding_balance).replace("₹ ", "");

  const pctLabel = document.getElementById("co-gauge-pct-label");
  const outVal = Math.max(0, data.outstanding_balance || 0);
  const unbVal = Math.max(0, data.unbilled_amount || 0);
  const tot = outVal + unbVal;
  const pct = tot > 0 ? Math.round((outVal / tot) * 100) : 100;
  if (pctLabel) pctLabel.textContent = pct + "%";

  const pdcCnt = document.getElementById("co-pending-dc-count");
  const pdcVal = document.getElementById("co-pending-dc-val");
  const pinvCnt = document.getElementById("co-pending-inv-count");
  const pinvVal = document.getElementById("co-pending-inv-val");

  if (pdcCnt) pdcCnt.textContent = data.pending_dc_count || 0;
  if (pdcVal) pdcVal.textContent = "Rs. " + formatINR(data.pending_dc_val || 0).replace("₹ ", "");
  if (pinvCnt) pinvCnt.textContent = data.pending_inv_count || 0;
  if (pinvVal) pinvVal.textContent = "Rs. " + formatINR(data.pending_inv_val || 0).replace("₹ ", "");

  // Recent Transactions Table
  const tbody = document.getElementById("co-recent-txns-body");
  if (tbody) {
    if (!data.recent_transactions || data.recent_transactions.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: #94A3B8;">No recent transactions.</td></tr>';
    } else {
      tbody.innerHTML = data.recent_transactions.map(t => {
        let tagClass = "co-badge-inv";
        if (t.txn_type === "DEL") tagClass = "co-badge-del";
        else if (t.txn_type === "UPI") tagClass = "co-badge-upi";
        else if (t.txn_type === "CASH") tagClass = "co-badge-cash";

        let stClass = "co-status-paid";
        if (t.status === "Documented") stClass = "co-status-doc";
        else if (t.status === "Converted") stClass = "co-status-conv";

        return '<tr>' +
          '<td><span class="co-badge-tag ' + tagClass + '">' + escapeHtml(t.txn_type) + '</span></td>' +
          '<td style="font-weight: 600; color: #1E293B;">' + escapeHtml(t.ref_no) + '</td>' +
          '<td style="color: #64748B;">' + escapeHtml(formatDeliveryDate(t.date)) + '</td>' +
          '<td style="color: #1E293B;">' + escapeHtml(t.client_name) + '</td>' +
          '<td style="text-align: right; font-weight: 700; color: #1E293B;">Rs. ' + formatINR(t.amount).replace("₹ ", "") + '</td>' +
          '<td style="text-align: center;"><span class="co-status-pill ' + stClass + '">' + escapeHtml(t.status) + '</span></td>' +
          '</tr>';
      }).join("");
    }
  }

  // Animate the 4 Canvas Charts smoothly
  setTimeout(() => {
    startCoOverviewAnimations(data);
    coActiveDates = data.active_calendar_dates || [];
    renderCoDailyWorkCalendar(coCalYear, coCalMonth, coActiveDates);
  }, 40);
}

// 1. Arch Gauge Canvas
function drawCoArchGauge(canvasId, outstanding, unbilled, progress) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const hidpi = (typeof setupHiDpiCanvas === "function") ? setupHiDpiCanvas(canvas) : null;
  const ctx = hidpi ? hidpi.ctx : canvas.getContext("2d");
  const w = hidpi ? hidpi.w : canvas.width;
  const h = hidpi ? hidpi.h : canvas.height;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h - 8;
  const r = 66;
  const strokeW = 13;
  const p = (typeof progress === "number") ? progress : 1.0;

  // Background arc
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI, false);
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = strokeW;
  ctx.lineCap = "round";
  ctx.stroke();

  const tot = outstanding + unbilled;
  const outRatio = tot > 0 ? (outstanding / tot) : 1.0;

  // Yellow Foreground arc (Outstanding)
  if (outRatio > 0 && p > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, Math.PI + Math.PI * outRatio * p, false);
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = strokeW;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Teal Arc (Unbilled)
  if (tot > 0 && unbilled > 0 && p > 0) {
    const unbRatio = unbilled / tot;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI + Math.PI * outRatio * p, Math.PI + Math.PI * (outRatio + unbRatio) * p, false);
    ctx.strokeStyle = "#0EA5E9";
    ctx.lineWidth = strokeW;
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

// 2. Net Profit Curve Chart
function drawCoNetProfitChart(canvasId, points, progress) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const hidpi = (typeof setupHiDpiCanvas === "function") ? setupHiDpiCanvas(canvas) : null;
  const ctx = hidpi ? hidpi.ctx : canvas.getContext("2d");
  const w = hidpi ? hidpi.w : canvas.width;
  const h = hidpi ? hidpi.h : canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!points || points.length === 0) return;

  const p = (typeof progress === "number") ? progress : 1.0;
  const padLeft = 28;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 22;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  const maxVal = Math.max(1000, ...points.map(pt => pt.value));
  ctx.fillStyle = "#94A3B8";
  ctx.font = "9px 'NT-Marley', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(Math.round(maxVal / 1000) + "k", padLeft - 4, padTop + 8);
  ctx.fillText("0", padLeft - 4, padTop + plotH);

  // Grid horizontal line
  ctx.beginPath();
  ctx.strokeStyle = "#F1F5F9";
  ctx.lineWidth = 1;
  ctx.moveTo(padLeft, padTop + plotH);
  ctx.lineTo(w - padRight, padTop + plotH);
  ctx.stroke();

  const stepX = plotW / Math.max(1, (points.length - 1));
  const coords = points.map((pt, i) => {
    const x = padLeft + i * stepX;
    const y = padTop + plotH - ((pt.value * p) / maxVal) * plotH;
    return { x, y, label: pt.label };
  });

  // Gradient area under curve
  ctx.beginPath();
  ctx.moveTo(coords[0].x, coords[0].y);
  for (let i = 0; i < coords.length - 1; i++) {
    const cpX = (coords[i].x + coords[i + 1].x) / 2;
    ctx.bezierCurveTo(cpX, coords[i].y, cpX, coords[i + 1].y, coords[i + 1].x, coords[i + 1].y);
  }
  ctx.lineTo(coords[coords.length - 1].x, padTop + plotH);
  ctx.lineTo(coords[0].x, padTop + plotH);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
  grad.addColorStop(0, "rgba(37, 99, 235, 0.25)");
  grad.addColorStop(1, "rgba(37, 99, 235, 0.0)");
  ctx.fillStyle = grad;
  ctx.fill();

  // Draw Curve stroke
  ctx.beginPath();
  ctx.moveTo(coords[0].x, coords[0].y);
  for (let i = 0; i < coords.length - 1; i++) {
    const cpX = (coords[i].x + coords[i + 1].x) / 2;
    ctx.bezierCurveTo(cpX, coords[i].y, cpX, coords[i + 1].y, coords[i + 1].x, coords[i + 1].y);
  }
  ctx.strokeStyle = "#2563EB";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Draw Data Points & Month Labels
  coords.forEach(pt => {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.5, 0, 2 * Math.PI);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#2563EB";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#64748B";
    ctx.font = "10px 'NT-Marley', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pt.label, pt.x, h - 4);
  });

  // Attach Hover Tooltip
  canvas._chartCoords = coords;
  canvas._chartPoints = points;
  if (!canvas._hasHoverListener) {
    canvas._hasHoverListener = true;
    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const pts = canvas._chartPoints;
      const crds = canvas._chartCoords;
      if (!pts || !crds || crds.length === 0) return;
      let closest = null;
      let minD = Infinity;
      crds.forEach((c, idx) => {
        const d = Math.abs(c.x - mouseX);
        if (d < minD) {
          minD = d;
          closest = { pt: pts[idx], coord: c };
        }
      });
      if (closest && minD < 35) {
        showChartTooltip(e.clientX, e.clientY - 14, `${closest.pt.label}: Rs. ${formatINR(closest.pt.value).replace("₹ ", "")}`, "#2563EB", "#FFFFFF");
      } else {
        hideChartTooltip();
      }
    });
    canvas.addEventListener("mouseleave", hideChartTooltip);
  }
}

// 3. Payments Bar Chart
function drawCoPaymentsBarChart(canvasId, points, progress) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const hidpi = (typeof setupHiDpiCanvas === "function") ? setupHiDpiCanvas(canvas) : null;
  const ctx = hidpi ? hidpi.ctx : canvas.getContext("2d");
  const w = hidpi ? hidpi.w : canvas.width;
  const h = hidpi ? hidpi.h : canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!points || points.length === 0) return;

  const p = (typeof progress === "number") ? progress : 1.0;
  const padLeft = 28;
  const padRight = 14;
  const padTop = 22;
  const padBottom = 22;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  const maxVal = Math.max(1000, ...points.map(pt => pt.value));
  ctx.fillStyle = "#94A3B8";
  ctx.font = "9px 'NT-Marley', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(Math.round(maxVal / 1000) + "k", padLeft - 4, padTop + 8);
  ctx.fillText("0", padLeft - 4, padTop + plotH);

  // Grid line
  ctx.beginPath();
  ctx.strokeStyle = "#F1F5F9";
  ctx.lineWidth = 1;
  ctx.moveTo(padLeft, padTop + plotH);
  ctx.lineTo(w - padRight, padTop + plotH);
  ctx.stroke();

  const barW = 16;
  const stepX = plotW / Math.max(1, points.length);

  points.forEach((pt, i) => {
    const cx = padLeft + i * stepX + stepX / 2;
    const barH = ((pt.value * p) / maxVal) * plotH;
    const x = cx - barW / 2;
    const y = padTop + plotH - barH;

    if (pt.value > 0) {
      ctx.fillStyle = (i === 1) ? "#D97706" : "#0D9488";
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, barW, barH, [3, 3, 0, 0]);
      } else {
        ctx.rect(x, y, barW, barH);
      }
      ctx.fill();

      // Bar value label on top
      ctx.fillStyle = "#1E293B";
      ctx.font = "bold 9px 'NT-Marley', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(Math.round(pt.value / 1000) + "k", cx, y - 4);
    }

    ctx.fillStyle = "#64748B";
    ctx.font = "10px 'NT-Marley', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pt.label, cx, h - 4);
  });

  // Attach Hover Tooltip
  canvas._barPoints = points.map((pt, i) => {
    const cx = padLeft + i * stepX + stepX / 2;
    return { pt, cx, barW };
  });
  if (!canvas._hasHoverListener) {
    canvas._hasHoverListener = true;
    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const bars = canvas._barPoints;
      if (!bars) return;
      const found = bars.find(b => Math.abs(b.cx - mouseX) <= b.barW / 2 + 6);
      if (found) {
        showChartTooltip(e.clientX, e.clientY - 14, `${found.pt.label}: Rs. ${formatINR(found.pt.value).replace("₹ ", "")}`, "#D97706", "#FFFFFF");
      } else {
        hideChartTooltip();
      }
    });
    canvas.addEventListener("mouseleave", hideChartTooltip);
  }
}

// 4. Sales Trend Wave Chart
function drawCoSalesTrendChart(canvasId, points, target, progress) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const hidpi = (typeof setupHiDpiCanvas === "function") ? setupHiDpiCanvas(canvas) : null;
  const ctx = hidpi ? hidpi.ctx : canvas.getContext("2d");
  const w = hidpi ? hidpi.w : canvas.width;
  const h = hidpi ? hidpi.h : canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!points || points.length === 0) return;

  const p = (typeof progress === "number") ? progress : 1.0;
  const padLeft = 28;
  const padRight = 36;
  const padTop = 18;
  const padBottom = 22;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  const maxVal = Math.max(1000, ...points.map(pt => pt.value));
  ctx.fillStyle = "#94A3B8";
  ctx.font = "9px 'NT-Marley', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(Math.round(maxVal / 1000) + "k", padLeft - 4, padTop + 8);
  ctx.fillText("0", padLeft - 4, padTop + plotH);

  // Target dashed line
  if (target > 0 && target <= maxVal) {
    const targetY = padTop + plotH - (target / maxVal) * plotH;
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#94A3B8";
    ctx.lineWidth = 1;
    ctx.moveTo(padLeft, targetY);
    ctx.lineTo(w - padRight, targetY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "9px 'NT-Marley', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Target", w - padRight + 4, targetY + 3);
  }

  const stepX = plotW / Math.max(1, (points.length - 1));
  const coords = points.map((pt, i) => {
    const x = padLeft + i * stepX;
    const y = padTop + plotH - ((pt.value * p) / maxVal) * plotH;
    return { x, y, label: pt.label };
  });

  // Gradient area under curve
  ctx.beginPath();
  ctx.moveTo(coords[0].x, coords[0].y);
  for (let i = 0; i < coords.length - 1; i++) {
    const cpX = (coords[i].x + coords[i + 1].x) / 2;
    ctx.bezierCurveTo(cpX, coords[i].y, cpX, coords[i + 1].y, coords[i + 1].x, coords[i + 1].y);
  }
  ctx.lineTo(coords[coords.length - 1].x, padTop + plotH);
  ctx.lineTo(coords[0].x, padTop + plotH);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
  grad.addColorStop(0, "rgba(13, 148, 136, 0.25)");
  grad.addColorStop(1, "rgba(13, 148, 136, 0.0)");
  ctx.fillStyle = grad;
  ctx.fill();

  // Wave stroke
  ctx.beginPath();
  ctx.moveTo(coords[0].x, coords[0].y);
  for (let i = 0; i < coords.length - 1; i++) {
    const cpX = (coords[i].x + coords[i + 1].x) / 2;
    ctx.bezierCurveTo(cpX, coords[i].y, cpX, coords[i + 1].y, coords[i + 1].x, coords[i + 1].y);
  }
  ctx.strokeStyle = "#0D9488";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  coords.forEach(pt => {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.5, 0, 2 * Math.PI);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#0D9488";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#64748B";
    ctx.font = "10px 'NT-Marley', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pt.label, pt.x, h - 4);
  });

  // Attach Hover Tooltip
  canvas._chartCoords = coords;
  canvas._chartPoints = points;
  if (!canvas._hasHoverListener) {
    canvas._hasHoverListener = true;
    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const pts = canvas._chartPoints;
      const crds = canvas._chartCoords;
      if (!pts || !crds || crds.length === 0) return;
      let closest = null;
      let minD = Infinity;
      crds.forEach((c, idx) => {
        const d = Math.abs(c.x - mouseX);
        if (d < minD) {
          minD = d;
          closest = { pt: pts[idx], coord: c };
        }
      });
      if (closest && minD < 35) {
        showChartTooltip(e.clientX, e.clientY - 14, `${closest.pt.label}: Rs. ${formatINR(closest.pt.value).replace("₹ ", "")}`, "#0D9488", "#FFFFFF");
      } else {
        hideChartTooltip();
      }
    });
    canvas.addEventListener("mouseleave", hideChartTooltip);
  }
}

// 5. Daily Work Calendar
const coMonthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function renderCoDailyWorkCalendar(year, month, activeDates) {
  const grid = document.getElementById("co-cal-grid");
  const monthLbl = document.getElementById("co-cal-month-display");
  if (!grid) return;

  if (monthLbl) monthLbl.textContent = coMonthNames[month - 1] + " " + year;

  const dayHeaders = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let html = dayHeaders.map(d => '<div class="co-cal-day-name">' + d + '</div>').join("");

  const firstDay = new Date(year, month - 1, 1).getDay();
  const totalDays = new Date(year, month, 0).getDate();
  const prevMonthTotalDays = new Date(year, month - 1, 0).getDate();

  const isDateActive = (y, m, d) => {
    const ymd = y + "-" + String(m).padStart(2, '0') + "-" + String(d).padStart(2, '0');
    const dmy = String(d).padStart(2, '0') + "-" + String(m).padStart(2, '0') + "-" + y;
    return activeDates.includes(ymd) || activeDates.includes(dmy);
  };

  const todayObj = new Date();
  const curY = todayObj.getFullYear();
  const curM = todayObj.getMonth() + 1;
  const curD = todayObj.getDate();

  // Trailing previous month days
  for (let i = firstDay - 1; i >= 0; i--) {
    const dNum = prevMonthTotalDays - i;
    const prevM = month - 1 === 0 ? 12 : month - 1;
    const prevY = month - 1 === 0 ? year - 1 : year;
    const hasAct = isDateActive(prevY, prevM, dNum);
    const ymd = prevY + "-" + String(prevM).padStart(2, '0') + "-" + String(dNum).padStart(2, '0');
    html += '<div class="co-cal-day-cell other-month ' + (hasAct ? 'has-activity' : '') + '" ' + (hasAct ? 'onclick="coShowDayDeliveries(\'' + ymd + '\')"' : '') + '>' + dNum + '</div>';
  }

  // Current month days
  for (let d = 1; d <= totalDays; d++) {
    const hasAct = isDateActive(year, month, d);
    const isToday = (d === curD && month === curM && year === curY);
    const ymd = year + "-" + String(month).padStart(2, '0') + "-" + String(d).padStart(2, '0');
    html += '<div class="co-cal-day-cell ' + (hasAct ? 'has-activity' : '') + ' ' + (isToday ? 'today-cell' : '') + '" ' + (hasAct ? 'onclick="coShowDayDeliveries(\'' + ymd + '\')" title="View Deliveries on ' + ymd + '"' : '') + '>' + d + '</div>';
  }

  // Leading next month days
  const currentCells = firstDay + totalDays;
  const targetCells = currentCells > 35 ? 42 : 35;
  const nextMonthDays = targetCells - currentCells;
  for (let d = 1; d <= nextMonthDays; d++) {
    const nextM = month === 12 ? 1 : month + 1;
    const nextY = month === 12 ? year + 1 : year;
    const hasAct = isDateActive(nextY, nextM, d);
    const ymd = nextY + "-" + String(nextM).padStart(2, '0') + "-" + String(d).padStart(2, '0');
    html += '<div class="co-cal-day-cell other-month ' + (hasAct ? 'has-activity' : '') + '" ' + (hasAct ? 'onclick="coShowDayDeliveries(\'' + ymd + '\')"' : '') + '>' + d + '</div>';
  }

  grid.innerHTML = html;
}

let dcExactDateFilter = null;

async function coShowDayDeliveries(dateStr) {
  if (!coCurrentClientName || !dateStr) return;
  const dmy = dateStr.split("-").reverse().join("-");
  dcExactDateFilter = dateStr;
  dcActiveFilter = "ALL";
  dcDateFilter = "Everything";
  const unbilledBtn = document.getElementById("btn-unbilled-filter");
  if (unbilledBtn) unbilledBtn.classList.remove("active");
  const filterLbl = document.getElementById("btn-filter-label");
  if (filterLbl) filterLbl.textContent = `Date: ${dmy}`;
  const searchInput = document.getElementById("dc-search-input");
  if (searchInput) {
    searchInput.value = coCurrentClientName;
    dcSearchQuery = coCurrentClientName;
  }
  dcCurrentPage = 1;
  switchTab("deliveries");
}

function coCalPrevMonth() {
  coCalMonth--;
  if (coCalMonth < 1) {
    coCalMonth = 12;
    coCalYear--;
  }
  renderCoDailyWorkCalendar(coCalYear, coCalMonth, coActiveDates);
}

function coCalNextMonth() {
  coCalMonth++;
  if (coCalMonth > 12) {
    coCalMonth = 1;
    coCalYear++;
  }
  renderCoDailyWorkCalendar(coCalYear, coCalMonth, coActiveDates);
}

// -------------------------------------------------------------
// TAB 2: QUOTATION
// -------------------------------------------------------------
async function loadCoQuotationTab() {
  if (!coCurrentClientName) return;
  const tbody = document.getElementById("co-q-table-body");
  const pgEl = document.getElementById("co-q-price-group-name");
  const gstSel = document.getElementById("co-q-gst-select");
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 20px; color: #94A3B8;">Loading quotation...</td></tr>';

  if (window.__TAURI__) {
    try {
      const [qdata, slabs, appSet] = await Promise.all([
        invokeTauri("get_client_quotation", { clientName: coCurrentClientName }),
        invokeTauri("list_tax_slabs").catch(() => []),
        invokeTauri("get_app_settings").catch(() => null),
      ]);
      coQuotationData = qdata;
      if (pgEl) pgEl.textContent = qdata.price_group_name || "Default";
      if (gstSel && Array.isArray(slabs) && slabs.length > 0) {
        const defName = (appSet && appSet.default_gst) || (slabs.find(s => s.is_default === 1)?.name) || slabs[0].name;
        gstSel.innerHTML = slabs.map(s => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`).join("");
        gstSel.value = defName;
      }
      renderCoQuotationTable(qdata.items || []);
    } catch (e) {
      console.error("Quotation load error:", e);
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 20px; color: #EF4444;">Failed to load quotation: ' + e + '</td></tr>';
    }
  } else {
    coQuotationData = {
      client_name: coCurrentClientName,
      price_group_name: "Default",
      items: [
        { sno: 1, format_name: "A3", details: 'Size upto 10" to 15"', rate: 80.0 },
        { sno: 2, format_name: "A4", details: 'Size upto 10"', rate: 50.0 },
        { sno: 3, format_name: "Plotter", details: "Printout per Inch with system charge", rate: 0.5 },
        { sno: 4, format_name: "Positive", details: "Printout per Inch with system charge", rate: 2.0 },
        { sno: 5, format_name: "Minimum", details: "Upto 10x10 Inches", rate: 200.0 },
        { sno: 6, format_name: "Clear Film", details: "Printout per Inch with system charge", rate: 1.0 },
        { sno: 7, format_name: "Sub", details: "Works per color", rate: 150.0 },
        { sno: 8, format_name: "D.Charge", details: "Works per file", rate: 100.0 },
        { sno: 9, format_name: "Digital File", details: "Charges per colour", rate: 0.4 },
        { sno: 10, format_name: "Gloss", details: "Printout per Inch with system charge", rate: 0.75 }
      ]
    };
    if (pgEl) pgEl.textContent = "Default";
    renderCoQuotationTable(coQuotationData.items);
  }
}

function renderCoQuotationTable(items) {
  const tbody = document.getElementById("co-q-table-body");
  if (!tbody) return;
  if (!items || items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 20px; color: #94A3B8;">No formats found.</td></tr>';
    return;
  }
  tbody.innerHTML = items.map(item => (
    '<tr>' +
    '<td style="text-align: center; font-weight: 700; color: #1E293B;">' + item.sno + '</td>' +
    '<td style="font-weight: 700; color: #1E293B;">' + escapeHtml(item.format_name) + '</td>' +
    '<td style="color: #475569;">' + escapeHtml(item.details) + '</td>' +
    '<td style="text-align: right; font-weight: 700; color: #1E293B;">Rs. ' + item.rate.toFixed(2) + '</td>' +
    '</tr>'
  )).join("");
}

function coPrintQuotation() {
  if (!coCurrentClientName) return;
  const gstSel = document.getElementById("co-q-gst-select");
  const gstText = gstSel ? gstSel.value : "0%";
  cpCurrentDocType = "quotation";
  cpCurrentDocId = coCurrentClientName;
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");
  openModal("modal-custom-print-dialog");
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (sheet) {
    sheet.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;font-size:14px;font-family:'NT-Marley',sans-serif;">Loading Quotation Print Preview...</div>`;
  }
  if (window.__TAURI__) {
    invokeTauri("get_quotation_pdf_preview", { clientName: coCurrentClientName, gstText: gstText })
      .then(resStr => {
        const res = typeof resStr === "string" ? JSON.parse(resStr) : resStr;
        if (res && res.success && res.pages && res.pages.length > 0) {
          cpCurrentPdfPath = res.path || null;
          cpDocPages = res.pages;
          cpCurrentPageIndex = 0;
          updateCustomPrintPreview();
          populateCustomPrintPrinters();
        } else {
          renderCustomPrintQuotationHtml(coQuotationData, gstText);
        }
      })
      .catch(e => {
        console.warn("Quotation print preview error:", e);
        renderCustomPrintQuotationHtml(coQuotationData, gstText);
      });
  } else {
    renderCustomPrintQuotationHtml(coQuotationData, gstText);
  }
}

function renderCustomPrintQuotationHtml(qdata, gstText) {
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (!sheet) return;
  const items = (qdata && qdata.items) ? qdata.items : [];
  const clientName = coCurrentClientName || "Client";
  const today = new Date();
  const dStr = String(today.getDate()).padStart(2, '0') + "-" + String(today.getMonth() + 1).padStart(2, '0') + "-" + today.getFullYear();

  const rows = items.map(it => `
    <tr style="height: 26px; border-bottom: 1px solid #000000;">
      <td style="text-align: center; border-right: 1px solid #000000; padding: 4px;">${it.sno}</td>
      <td style="border-right: 1px solid #000000; padding: 4px 8px; font-weight: bold;">${escapeHtml(it.format_name)}</td>
      <td style="border-right: 1px solid #000000; padding: 4px 8px;">${escapeHtml(it.details)}</td>
      <td style="text-align: right; padding: 4px 8px; font-weight: bold;">${it.rate.toFixed(2)}</td>
    </tr>
  `).join("");

  sheet.innerHTML = `
    <div style="width: 100%; max-width: 794px; min-height: 1123px; padding: 36px 40px; box-sizing: border-box; font-family: 'NT-Marley', sans-serif; background: #FFFFFF; color: #000000; display: flex; flex-direction: column;">
      <div style="border: 2px solid #000000; padding: 0; box-sizing: border-box;">
        <!-- Header -->
        <div style="display: grid; grid-template-columns: 200px 1fr 180px; padding: 14px 18px; align-items: center; border-bottom: 2px solid #000000;">
          <div style="font-size: 18px; font-weight: 800; text-transform: uppercase;">VENPA DESIGNERS</div>
          <div style="font-size: 11px; line-height: 1.4; text-align: left;">
            42, ARULJOTHI NAGAR<br>NEAR RTO GROUND, TIRUPUR<br>9791266686<br>thepreethiarts@gmail.com
          </div>
          <div style="text-align: right;">
            <div style="font-size: 20px; font-weight: 800; letter-spacing: 1px;">QUOTATION</div>
            <div style="font-size: 11px; font-weight: bold; margin-top: 4px;">Date: ${dStr}</div>
          </div>
        </div>

        <!-- Client Section -->
        <div style="padding: 12px 18px; border-bottom: 2px solid #000000; display: flex; justify-content: space-between;">
          <div>
            <div style="font-size: 12px; font-weight: bold; color: #475569;">To:</div>
            <div style="font-size: 18px; font-weight: 800; margin-top: 2px;">${escapeHtml(clientName)}</div>
          </div>
        </div>

        <!-- Table -->
        <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
          <thead>
            <tr style="background: #000000; color: #FFFFFF; font-weight: bold; height: 28px;">
              <th style="width: 8%; text-align: center; border-right: 1px solid #FFFFFF;">S.No</th>
              <th style="width: 24%; text-align: left; padding-left: 8px; border-right: 1px solid #FFFFFF;">Format</th>
              <th style="width: 48%; text-align: left; padding-left: 8px; border-right: 1px solid #FFFFFF;">Details</th>
              <th style="width: 20%; text-align: right; padding-right: 8px;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
            <tr style="height: 28px; border-top: 2px solid #000000; background: #F8FAFC; font-weight: bold;">
              <td colspan="3" style="text-align: right; padding-right: 14px; border-right: 1px solid #000000;">Goods and Services Tax</td>
              <td style="text-align: right; padding-right: 8px;">${escapeHtml(gstText || "0%")}</td>
            </tr>
          </tbody>
        </table>

        <!-- Notes and Sign -->
        <div style="padding: 14px 18px; border-top: 2px solid #000000;">
          <div style="font-size: 11px; font-weight: bold;">Note:</div>
          <div style="font-size: 10.5px; color: #334155; margin-top: 4px; line-height: 1.5;">
            1. Design charges will be applied for complex artwork work.<br>
            2. All prices apply to new prints, reprints, or reworks, based on film size.
          </div>
          <div style="text-align: right; margin-top: 36px;">
            <div style="font-size: 12px; font-weight: 800;">For VENPA DESIGNERS</div>
            <div style="font-size: 11px; color: #475569; margin-top: 30px;">Authorized Signatory</div>
          </div>
        </div>
      </div>
    </div>
  `;
  cpDocPages = null;
  populateCustomPrintPrinters();
}

async function coExportQuotationPdf() {
  if (!coCurrentClientName) return;
  const gstSel = document.getElementById("co-q-gst-select");
  const gstText = gstSel ? gstSel.value : "0%";
  if (typeof showFloatingToast === "function") {
    showFloatingToast("Generating Quotation PDF...", "print", "Export PDF");
  }
  if (window.__TAURI__) {
    try {
      const savedPath = await invokeTauri("export_quotation_pdf", { clientName: coCurrentClientName, gstText: gstText });
      if (typeof showPdfExportToast === "function") {
        showPdfExportToast(savedPath, "Quotation");
      }
      return savedPath;
    } catch (err) {
      console.error("Export Quotation PDF error:", err);
      if (typeof showFloatingToast === "function") {
        showFloatingToast("PDF Export failed: " + err, "error");
      }
    }
  }
}

// -------------------------------------------------------------
// TAB 3: DESIGNS
// -------------------------------------------------------------
async function loadCoDesignsTab() {
  if (!coCurrentClientName) return;
  const grid = document.getElementById("co-designs-grid");
  const countBadge = document.getElementById("co-designs-count-badge");
  if (!grid) return;

  grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: #94A3B8;">Loading designs gallery...</div>';

  if (window.__TAURI__) {
    try {
      const items = await invokeTauri("get_client_designs", { clientName: coCurrentClientName });
      coDesignsAll = items || [];
      coDesignsFiltered = [...coDesignsAll];
      coDesignsPage = 1;
      if (countBadge) countBadge.textContent = coDesignsAll.length + " Designs";
      renderCoDesignsPage();
    } catch (e) {
      console.error("Designs load error:", e);
      grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: #EF4444;">Failed to load designs: ' + e + '</div>';
    }
  } else {
    coDesignsAll = [];
    coDesignsFiltered = [];
    if (countBadge) countBadge.textContent = "0 Designs";
    renderCoDesignsPage();
  }
}

function onCoDesignsSearch(query) {
  const q = (query || "").toLowerCase().trim();
  if (!q) {
    coDesignsFiltered = [...coDesignsAll];
  } else {
    coDesignsFiltered = coDesignsAll.filter(d => (d.file_name || "").toLowerCase().includes(q));
  }
  coDesignsPage = 1;
  const countBadge = document.getElementById("co-designs-count-badge");
  if (countBadge) countBadge.textContent = coDesignsFiltered.length + " Designs";
  renderCoDesignsPage();
}

window.handleCoDesignImgError = function (imgEl, rawPath) {
  imgEl.onerror = null;
  if (window.__TAURI__ && rawPath) {
    invokeTauri("get_image_base64", { path: rawPath })
      .then(b64 => { if (b64) imgEl.src = b64; })
      .catch(() => {
        imgEl.src = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 24 24' fill='none' stroke='%23CBD5E1' stroke-width='1.5'><rect width='18' height='18' x='3' y='3' rx='2'/><circle cx='9' cy='9' r='2'/><path d='m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'/></svg>";
      });
  } else {
    imgEl.src = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 24 24' fill='none' stroke='%23CBD5E1' stroke-width='1.5'><rect width='18' height='18' x='3' y='3' rx='2'/><circle cx='9' cy='9' r='2'/><path d='m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'/></svg>";
  }
};

function renderCoDesignsPage() {
  const grid = document.getElementById("co-designs-grid");
  const pageInfo = document.getElementById("co-des-page-info");
  const prevBtn = document.getElementById("co-des-prev-btn");
  const nextBtn = document.getElementById("co-des-next-btn");
  if (!grid) return;

  const totalPages = Math.max(1, Math.ceil(coDesignsFiltered.length / coDesignsPageSize));
  coDesignsPage = Math.max(1, Math.min(coDesignsPage, totalPages));

  if (pageInfo) pageInfo.textContent = "Page " + coDesignsPage + " of " + totalPages;
  if (prevBtn) prevBtn.disabled = (coDesignsPage <= 1);
  if (nextBtn) nextBtn.disabled = (coDesignsPage >= totalPages);

  const startIdx = (coDesignsPage - 1) * coDesignsPageSize;
  const pageItems = coDesignsFiltered.slice(startIdx, startIdx + coDesignsPageSize);

  if (pageItems.length === 0) {
    grid.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 60px; color: #94A3B8; font-style: italic;">No artwork designs found for this client.</div>';
    return;
  }

  const placeholderSvg = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 24 24' fill='none' stroke='%23CBD5E1' stroke-width='1.5'><rect width='18' height='18' x='3' y='3' rx='2'/><circle cx='9' cy='9' r='2'/><path d='m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'/></svg>";

  grid.innerHTML = pageItems.map((item, idx) => {
    const src = item.preview || placeholderSvg;
    return (
      '<div class="co-design-card" title="' + escapeHtml(item.file_name) + '">' +
      '<img class="co-design-thumb" id="co-des-thumb-' + idx + '" src="' + src + '" alt="Design">' +
      '<div class="co-design-title">' + escapeHtml(item.file_name) + '</div>' +
      '</div>'
    );
  }).join("");

  if (window.__TAURI__) {
    pageItems.forEach((item, idx) => {
      if (item.preview) return;
      if (!item.design_image_path) return;
      const imgEl = document.getElementById("co-des-thumb-" + idx);
      if (!imgEl) return;
      invokeTauri("get_image_base64", { path: item.design_image_path })
        .then(b64 => {
          if (b64) {
            item.preview = b64;
            imgEl.src = b64;
          }
        })
        .catch(err => {
          console.warn("Failed to load design thumb:", err);
        });
    });
  }

  if (!grid._hasWheelListener) {
    grid._hasWheelListener = true;
    let lastWheelTime = 0;
    grid.addEventListener("wheel", (e) => {
      const now = Date.now();
      if (now - lastWheelTime < 250) return;
      if (e.deltaY > 15) {
        lastWheelTime = now;
        coDesNextPage();
      } else if (e.deltaY < -15) {
        lastWheelTime = now;
        coDesPrevPage();
      }
    }, { passive: true });
  }
}

function coDesPrevPage() {
  if (coDesignsPage > 1) {
    coDesignsPage--;
    renderCoDesignsPage();
  }
}

function coDesNextPage() {
  const totalPages = Math.ceil(coDesignsFiltered.length / coDesignsPageSize);
  if (coDesignsPage < totalPages) {
    coDesignsPage++;
    renderCoDesignsPage();
  }
}

// -------------------------------------------------------------
// TAB 4: STATEMENT
// -------------------------------------------------------------
async function loadCoStatementTab() {
  if (!coCurrentClientName) return;
  const tbody = document.getElementById("co-stmt-table-body");
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: #94A3B8;">Loading statement ledger...</td></tr>';

  if (window.__TAURI__) {
    try {
      const today = new Date();
      const fyStart = (today.getMonth() + 1 < 4) ? today.getFullYear() - 1 : today.getFullYear();
      const fromDate = fyStart + "-04-01";
      const toDate = (fyStart + 1) + "-03-31";

      const stmt = await invokeTauri("get_client_statement", {
        clientName: coCurrentClientName,
        clientId: null,
        fromDate,
        toDate
      });
      coStatementData = stmt;
      renderCoStatement(stmt);
    } catch (e) {
      console.error("Statement load error:", e);
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: #EF4444;">Failed to load statement: ' + e + '</td></tr>';
    }
  } else {
    coStatementData = {
      opening_balance: 14502.0,
      total_debit: 45283.0,
      total_credit: 52502.0,
      closing_balance: 7283.0,
      entries: [
        { date: "12-04-2026", ref_no: "268", particulars: "Gpay", debit: 0, credit: 10000.0 },
        { date: "29-04-2026", ref_no: "273", particulars: "Gpay", debit: 0, credit: 3400.0 },
        { date: "29-04-2026", ref_no: "50020", particulars: "Film Charge", debit: 0, credit: 1102.0 },
        { date: "06-05-2026", ref_no: "10400", particulars: "Bill", debit: 4739.0, credit: 0 },
        { date: "03-07-2026", ref_no: "10411", particulars: "Bill", debit: 6398.0, credit: 0 }
      ]
    };
    renderCoStatement(coStatementData);
  }
}

function renderCoStatement(stmt) {
  if (!stmt) return;
  const opBal = stmt.opening_balance || 0;
  const txnBal = (stmt.total_debit || 0) - (stmt.total_credit || 0);
  const totBal = stmt.closing_balance || (opBal + txnBal);

  const periodEl = document.getElementById("co-stmt-period-label");
  if (periodEl) {
    const fDate = (stmt && stmt.from_date) ? stmt.from_date.split("-").reverse().join("-") : "01-04-2026";
    const tDate = (stmt && stmt.to_date) ? stmt.to_date.split("-").reverse().join("-") : "31-03-2027";
    periodEl.textContent = `${fDate} to ${tDate}`;
  }

  const opEl = document.getElementById("co-stmt-op-bal");
  const txnEl = document.getElementById("co-stmt-txn-bal");
  const totEl = document.getElementById("co-stmt-tot-bal");

  if (opEl) opEl.textContent = "Rs. " + formatINR(opBal).replace("₹ ", "");
  if (txnEl) txnEl.textContent = "Rs. " + formatINR(txnBal).replace("₹ ", "");
  if (totEl) totEl.textContent = "Rs. " + formatINR(totBal).replace("₹ ", "");

  const footOp = document.getElementById("co-stmt-foot-op");
  const footTxn = document.getElementById("co-stmt-foot-txn");
  const footTot = document.getElementById("co-stmt-foot-tot");

  if (footOp) footOp.textContent = opBal.toFixed(2);
  if (footTxn) footTxn.textContent = (stmt.total_debit || 0).toFixed(2) + "    " + (stmt.total_credit || 0).toFixed(2);
  if (footTot) footTot.textContent = totBal.toFixed(2);

  const tbody = document.getElementById("co-stmt-table-body");
  if (!tbody) return;

  const entries = stmt.entries || [];
  if (entries.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: #94A3B8;">No transactions found in this financial year.</td></tr>';
    return;
  }

  let sno = 1;
  tbody.innerHTML = entries.map(e => (
    '<tr>' +
    '<td style="text-align: center; color: #64748B;">' + (sno++) + '</td>' +
    '<td style="color: #475569;">' + escapeHtml(formatToDDMMYYYY(String(e.date || "").split(" ")[0])) + '</td>' +
    '<td style="font-weight: 600; color: #1E293B;">' + escapeHtml(e.ref_no) + '</td>' +
    '<td style="color: #085be0ff;">' + escapeHtml(e.particulars || "-") + '</td>' +
    '<td style="text-align: right; color: #1E293B; font-weight: 600;">' + (e.debit > 0 ? e.debit.toFixed(2) : "") + '</td>' +
    '<td style="text-align: right; color: #059669; font-weight: 600;">' + (e.credit > 0 ? e.credit.toFixed(2) : "") + '</td>' +
    '</tr>'
  )).join("");
}

function coOpenFullStatement() {
  if (!coCurrentClientName) return;
  switchTab("statements");
  const sel = document.getElementById("stmt-client-select");
  if (sel) {
    sel.value = coCurrentClientName;
    if (typeof loadClientStatement === "function") loadClientStatement();
  }
}

async function coPrintStatement() {
  if (!coCurrentClientName) return;
  cpCurrentDocType = "statement";
  cpCurrentDocId = coCurrentClientName;
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");

  if (!coStatementData) {
    await loadCoStatementTab();
  }
  const today = new Date();
  const fyStart = (today.getMonth() + 1 < 4) ? today.getFullYear() - 1 : today.getFullYear();
  const fromDate = (coStatementData && coStatementData.from_date) || (fyStart + "-04-01");
  const toDate = (coStatementData && coStatementData.to_date) || ((fyStart + 1) + "-03-31");
  cpCurrentDocMeta = { clientName: coCurrentClientName, fromDate, toDate };

  const titleEl = document.getElementById("custom-print-title");
  if (titleEl) titleEl.textContent = "Print Statement - " + coCurrentClientName;

  const sheet = document.getElementById("custom-print-preview-sheet");
  if (sheet) sheet.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;font-family:\'NT-Marley\',sans-serif;">Generating statement preview...</div>';

  openModal("modal-custom-print-dialog");
  populateCustomPrintPrinters();

  if (window.__TAURI__) {
    try {
      const resJson = await invokeTauri("get_statement_pdf_preview", {
        clientName: coCurrentClientName,
        fromDate: fromDate,
        toDate: toDate
      });
      const res = (typeof resJson === "string") ? JSON.parse(resJson) : resJson;
      if (res && res.success && res.pages && res.pages.length > 0) {
        cpCurrentPdfPath = res.path || null;
        cpDocPages = res.pages;
        cpCurrentPageIndex = 0;
        updateCustomPrintPreview();
      } else {
        const err = (res && res.error) ? res.error : "Failed to load statement pages";
        showFloatingToast("Statement preview: " + err, "error");
        if (typeof renderCustomPrintStatementSheet === "function") renderCustomPrintStatementSheet(coStatementData);
      }
    } catch (e) {
      console.warn("Statement preview error:", e);
      showFloatingToast("Statement preview error: " + e, "error");
      if (typeof renderCustomPrintStatementSheet === "function") renderCustomPrintStatementSheet(coStatementData);
    }
  } else {
    if (typeof renderCustomPrintStatementSheet === "function") renderCustomPrintStatementSheet(coStatementData);
  }
}

// -------------------------------------------------------------
// TAB 5: RECORD (CLIENT ANALYTICS)
// -------------------------------------------------------------
async function loadCoRecordTab(period) {
  if (!coCurrentClientName) return;
  coRecordPeriod = period || "This Year";

  document.querySelectorAll(".co-rec-p-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.period === coRecordPeriod);
  });

  if (window.__TAURI__) {
    try {
      const rec = await invokeTauri("get_client_record_analytics", {
        clientName: coCurrentClientName,
        period: coRecordPeriod
      });
      coRecordData = rec;
      renderCoRecord(rec);
    } catch (e) {
      console.error("Record analytics load error:", e);
    }
  } else {
    coRecordData = {
      period: coRecordPeriod,
      total_billed: 45283.0,
      total_collected: 52502.0,
      outstanding_balance: 0.0,
      total_discounts: 0.0,
      total_gst: 0.0,
      total_invoices: 12,
      paid_invoices: 0,
      unpaid_invoices: 12,
      average_invoice_value: 3773.0,
      highest_invoice_val: 8450.0,
      last_invoice_date: "06-11-2026",
      total_payments_received: 52502.0,
      average_payment_days: "-",
      on_time_payment_pct: 0.0,
      pm_upi_pct: 83.0,
      pm_bank_pct: 0.0,
      pm_cash_pct: 17.0,
      pm_cheque_pct: 0.0,
      last_payment_date: "04-10-2026",
      designs_completed: 148,
      total_deliveries: 65,
      total_dc_count: 65,
      pending_deliveries: 65,
      total_items_count: 240,
      average_monthly_billing: 45283.0,
      customer_since: "06-11-2026 (1 months)",
      first_txn_date: "12-04-2026"
    };
    renderCoRecord(coRecordData);
  }
}

function switchCoRecPeriod(period) {
  loadCoRecordTab(period);
}

function renderCoRecord(rec) {
  if (!rec) return;

  const setT = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  // Top 5 KPIs
  setT("co-rec-tot-billed", "₹" + formatINR(rec.total_billed).replace("₹ ", ""));
  setT("co-rec-tot-collected", "₹" + formatINR(rec.total_collected).replace("₹ ", ""));
  setT("co-rec-outstand", "₹" + formatINR(rec.outstanding_balance).replace("₹ ", ""));
  setT("co-rec-discounts", "₹" + formatINR(rec.total_discounts).replace("₹ ", ""));
  setT("co-rec-gst", "₹" + formatINR(rec.total_gst).replace("₹ ", ""));

  // Module 1: Invoicing & Billing
  setT("co-rec-tot-inv", rec.total_invoices || 0);
  setT("co-rec-paid-inv", rec.paid_invoices || 0);
  setT("co-rec-unpaid-inv", rec.unpaid_invoices || 0);
  setT("co-rec-avg-inv", "₹" + formatINR(rec.average_invoice_value || 0).replace("₹ ", ""));
  setT("co-rec-highest-inv", "₹" + formatINR(rec.highest_invoice_val || 0).replace("₹ ", ""));
  setT("co-rec-lowest-inv", "₹" + formatINR(rec.lowest_invoice_val || 0).replace("₹ ", ""));
  setT("co-rec-last-inv-date", rec.last_invoice_date || "-");

  // Module 2: Collections & Payment Behavior
  setT("co-rec-tot-pmt-val", "₹" + formatINR(rec.total_payments_received || 0).replace("₹ ", ""));
  setT("co-rec-highest-pmt", "₹" + formatINR(rec.highest_payment_val || 0).replace("₹ ", ""));
  setT("co-rec-avg-pmt-days", rec.average_payment_days || "-");
  setT("co-rec-ontime-pct", (rec.on_time_payment_pct || 0).toFixed(1) + "%");
  setT("co-rec-last-pay-date", rec.last_payment_date || "-");

  // Payment Methods Bar
  const u = rec.pm_upi_pct || 0;
  const b = rec.pm_bank_pct || 0;
  const c = rec.pm_cash_pct || 0;
  const ch = rec.pm_cheque_pct || 0;

  const bar = document.getElementById("co-rec-pm-bar");
  if (bar) {
    bar.innerHTML = (
      '<div class="co-pm-seg upi" style="width: ' + u + '%;"></div>' +
      '<div class="co-pm-seg bank" style="width: ' + b + '%;"></div>' +
      '<div class="co-pm-seg cash" style="width: ' + c + '%;"></div>' +
      '<div class="co-pm-seg cheque" style="width: ' + ch + '%;"></div>'
    );
  }
  setT("co-pm-leg-upi", "• UPI " + u + "%");
  setT("co-pm-leg-bank", "• Bank " + b + "%");
  setT("co-pm-leg-cash", "• Cash " + c + "%");
  setT("co-pm-leg-cheque", "• Cheque " + ch + "%");

  drawCoDonut("co-rec-donut-canvas", rec.on_time_payment_pct || 0);

  // Module 3: Operational Output & Delivery
  setT("co-rec-des-done", rec.designs_completed || 0);
  setT("co-rec-tot-del", rec.total_dc_count || rec.total_deliveries || 0);
  setT("co-rec-pend-del", rec.pending_deliveries || 0);
  setT("co-rec-tot-items", rec.total_items_count || 0);

  // Module 4: Account Relationship
  setT("co-rec-avg-monthly", "₹" + Math.round(rec.average_monthly_billing || 0).toLocaleString("en-IN"));
  setT("co-rec-since", rec.customer_since || "-");
  setT("co-rec-first-date", rec.first_txn_date || "-");
}

function drawCoDonut(canvasId, pct) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const r = 22;
  const strokeW = 6;

  // Background Ring
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Foreground Arc
  if (pct > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (2 * Math.PI * (pct / 100)), false);
    ctx.strokeStyle = "#0EA5E9";
    ctx.lineWidth = strokeW;
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

function drawCoDonut(canvasId, pct) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const r = 22;
  const strokeW = 6;

  // Background Ring
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Foreground Arc
  if (pct > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (2 * Math.PI * (pct / 100)), false);
    ctx.strokeStyle = "#0EA5E9";
    ctx.lineWidth = strokeW;
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

// -------------------------------------------------------------
// TAB 6: ABOUT
// -------------------------------------------------------------
function loadCoAboutTab() {
  if (!coOverviewData || !coOverviewData.profile) return;
  const p = coOverviewData.profile;

  const setT = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt || "-";
  };

  // Col 1
  setT("co-ab-name", p.client_name);
  setT("co-ab-type", p.client_type || "Customer");
  setT("co-ab-contact", p.contact_person || "-");
  setT("co-ab-since", p.created_at ? p.created_at.split(" ")[0] : "-");

  // Col 2
  setT("co-ab-tax-type", p.is_gst ? "GST" : "Non GST");
  setT("co-ab-gstin", p.gstn || "Non GST");
  setT("co-ab-pan", p.pan || "-");
  setT("co-ab-price-group", p.price_group_name || "Default");
  setT("co-ab-terms", p.terms || "30 Days");
  setT("co-ab-op-bal", "₹" + (p.opening_balance || 0).toFixed(2) + " (" + (p.op_balance_type || 'Cr') + ")");

  // Col 3
  setT("co-ab-phone", p.phone || "-");
  setT("co-ab-email", p.email || "-");
  setT("co-ab-street", p.address || "-");
  setT("co-ab-city-pin", (p.city || '-') + " - " + (p.pincode || '-'));
  setT("co-ab-state", p.state || "TN (33)");
}

// Action helpers
function onEditClientFromOverview() {
  const cName = (coOverviewData && coOverviewData.profile && coOverviewData.profile.client_name) || coCurrentClientName;
  if (!cName) return;
  if (typeof openEditClientModal === "function") {
    openEditClientModal(cName);
  }
}

async function coDownloadStatement() {
  if (!coCurrentClientName) return;
  if (typeof exportStatementPdf === "function") {
    await exportStatementPdf();
  } else if (window.__TAURI__) {
    try {
      const path = await invokeTauri("export_statement_pdf", { clientName: coCurrentClientName });
      if (typeof showFloatingToast === "function") showFloatingToast("Statement exported to " + path, "success");
    } catch (e) {
      if (typeof showFloatingToast === "function") showFloatingToast("Export failed: " + e, "error");
    }
  }
}

function coNewInvoiceForClient() {
  if (!coCurrentClientName) return;
  switchTab("invoices");
  if (typeof showNewInvoiceView === "function") {
    showNewInvoiceView();
    setTimeout(() => {
      const sel = document.getElementById("ni-client-select");
      if (sel) {
        sel.value = coCurrentClientName;
        if (typeof onInvoiceClientSelected === "function") onInvoiceClientSelected(coCurrentClientName);
      }
    }, 100);
  }
}

function coViewPendingDeliveries() {
  dcActiveFilter = "UNBILLED";
  dcExactDateFilter = null;
  dcDateFilter = "Everything";
  const btn = document.getElementById("btn-unbilled-filter");
  if (btn) btn.classList.add("active");
  const filterLbl = document.getElementById("btn-filter-label");
  if (filterLbl) filterLbl.textContent = "Filter -";
  const searchInput = document.getElementById("dc-search-input");
  if (searchInput && coCurrentClientName) {
    searchInput.value = coCurrentClientName;
    dcSearchQuery = coCurrentClientName;
  }
  dcCurrentPage = 1;
  switchTab("deliveries");
}

function coViewPendingInvoices() {
  invActiveFilter = "UNPAID";
  invDateFilter = "Everything";
  const btn = document.getElementById("btn-unpaid-filter");
  if (btn) btn.classList.add("active");
  const searchInput = document.getElementById("inv-search-input");
  if (searchInput && coCurrentClientName) {
    searchInput.value = coCurrentClientName;
    invSearchQuery = coCurrentClientName;
  }
  invCurrentPage = 1;
  switchTab("invoices");
}

function toggleClientActionMenu(event, clientId) {
  event.stopPropagation();
  const dd = document.getElementById(`cli-dropdown-${clientId}`);
  const wasOpen = dd && dd.classList.contains("open");
  closeAllClientMenus();
  if (!wasOpen && dd) {
    dd.classList.add("open");
  }
}

function closeAllClientMenus() {
  document.querySelectorAll(".clients-dropdown").forEach(d => d.classList.remove("open"));
}
document.addEventListener("click", closeAllClientMenus);

async function ensurePriceGroupsLoaded() {
  if (loadedPriceGroups && loadedPriceGroups.length > 0) return loadedPriceGroups;
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      loadedPriceGroups = await invokeTauri("list_price_groups") || [];
    } catch (e) {
      console.error("Failed loading price groups:", e);
      loadedPriceGroups = [];
    }
  } else {
    loadedPriceGroups = (window.DB_DATA && (window.DB_DATA.price_groups || window.DB_DATA.priceGroups)) || [];
  }
  return loadedPriceGroups;
}

function populateClientFormPriceGroups() {
  const sel = document.getElementById("cf-price-group");
  if (!sel) return;
  sel.innerHTML = (loadedPriceGroups || []).map(g =>
    `<option value="${g.id}">${escapeHtml(g.name)}</option>`
  ).join("");
}

function populateClientFormStates() {
  const sel = document.getElementById("cf-state");
  if (!sel) return;
  sel.innerHTML = INDIAN_STATES.map(s =>
    `<option value="${s}" ${s === "Tamil Nadu" ? "selected" : ""}>${s}</option>`
  ).join("");
}

async function openNewClientModal() {
  await ensurePriceGroupsLoaded();
  editingClientId = null;
  currentClientLogoBase64 = null;
  clientOpBalanceType = "Cr";

  document.getElementById("modal-client-title").textContent = "New Client";
  document.getElementById("cf-name").value = "";
  document.getElementById("cf-contact").value = "";
  document.getElementById("cf-email").value = "";
  document.getElementById("cf-phone").value = "";

  document.getElementById("cf-client-type").value = "Customer";
  document.getElementById("cf-tax-type").value = "Non GST";
  document.getElementById("cf-gstn").value = "Non GST";
  document.getElementById("cf-pan").value = "";
  document.getElementById("cf-terms").value = "";
  document.getElementById("cf-op-bal").value = "";
  document.getElementById("cf-op-type-btn").textContent = "Cr";

  document.getElementById("cf-dno").value = "";
  document.getElementById("cf-street").value = "";
  document.getElementById("cf-area").value = "";
  document.getElementById("cf-city").value = "Tirupur";
  document.getElementById("cf-pincode").value = "";

  populateClientFormPriceGroups();
  populateClientFormStates();
  document.getElementById("cf-state").value = "Tamil Nadu";

  clearClientLogo();
  openModal("modal-client-form");
  document.getElementById("cf-name").focus();
}

async function openEditClientModal(clientName) {
  const client = allLoadedClients.find(c => c.client_name === clientName);
  if (!client) return;

  await ensurePriceGroupsLoaded();

  editingClientId = client.id;
  currentClientLogoBase64 = client.logo || null;
  clientOpBalanceType = client.op_balance_type || "Cr";

  document.getElementById("modal-client-title").textContent = "Edit Client";
  document.getElementById("cf-name").value = client.client_name || "";
  document.getElementById("cf-contact").value = client.contact_person || "";
  document.getElementById("cf-email").value = client.email || "";
  document.getElementById("cf-phone").value = client.phone || "";

  document.getElementById("cf-client-type").value = client.client_type || "Customer";
  document.getElementById("cf-tax-type").value = client.tax_type || (client.gstn && client.gstn !== "Non GST" ? "GST" : "Non GST");
  document.getElementById("cf-gstn").value = client.gstn || "Non GST";
  document.getElementById("cf-pan").value = client.pan || "";
  document.getElementById("cf-terms").value = client.terms || "";

  const opBalVal = (client.opening_balance !== undefined && client.opening_balance !== null)
    ? (typeof client.opening_balance === 'number' ? client.opening_balance.toFixed(2) : client.opening_balance)
    : "0.00";
  document.getElementById("cf-op-bal").value = opBalVal;
  document.getElementById("cf-op-type-btn").textContent = clientOpBalanceType;

  document.getElementById("cf-dno").value = client.dno || "";
  document.getElementById("cf-street").value = client.street || "";
  document.getElementById("cf-area").value = client.area || "";
  document.getElementById("cf-city").value = client.city || "Tirupur";
  document.getElementById("cf-pincode").value = client.pincode || "";

  populateClientFormPriceGroups();
  if (client.price_group_id !== undefined && client.price_group_id !== null) {
    document.getElementById("cf-price-group").value = String(client.price_group_id);
  }

  populateClientFormStates();
  if (client.state) {
    document.getElementById("cf-state").value = client.state;
  }

  // Logo preview
  if (client.logo) {
    setClientLogoPreview(client.logo);
  } else {
    clearClientLogo();
  }

  openModal("modal-client-form");
  document.getElementById("cf-name").focus();
}

function onClientTaxTypeChanged(val) {
  const gstnInput = document.getElementById("cf-gstn");
  if (val === "GST") {
    if (gstnInput.value === "Non GST") gstnInput.value = "";
    gstnInput.placeholder = "e.g. 33AAAAA0000A1Z5";
  } else {
    gstnInput.value = "Non GST";
  }
}

function toggleClientCrDr() {
  const btn = document.getElementById("cf-op-type-btn");
  if (clientOpBalanceType === "Cr") {
    clientOpBalanceType = "Dr";
    btn.textContent = "Dr";
  } else {
    clientOpBalanceType = "Cr";
    btn.textContent = "Cr";
  }
}

function onClientLogoSelected(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    currentClientLogoBase64 = e.target.result;
    setClientLogoPreview(currentClientLogoBase64);
  };
  reader.readAsDataURL(file);
}

function setClientLogoPreview(src) {
  const img = document.getElementById("cf-logo-img");
  const placeholder = document.getElementById("cf-logo-placeholder");
  if (!img || !placeholder) return;

  const val = String(src || "").trim();
  if (!val) {
    img.src = "";
    img.style.display = "none";
    placeholder.style.display = "inline";
    return;
  }
  if (val.startsWith("data:") || val.startsWith("http:") || val.startsWith("https:") || val.startsWith("asset:")) {
    img.src = val;
    img.style.display = "block";
    placeholder.style.display = "none";
  } else if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    invokeTauri("get_image_base64", { path: val })
      .then((b64) => {
        img.src = b64 || getAssetUrl(val);
        img.style.display = "block";
        placeholder.style.display = "none";
      })
      .catch(() => {
        img.src = getAssetUrl(val);
        img.style.display = "block";
        placeholder.style.display = "none";
      });
  } else {
    img.src = getAssetUrl(val);
    img.style.display = "block";
    placeholder.style.display = "none";
  }
}

function clearClientLogo() {
  currentClientLogoBase64 = null;
  const img = document.getElementById("cf-logo-img");
  const placeholder = document.getElementById("cf-logo-placeholder");
  if (img && placeholder) {
    img.src = "";
    img.style.display = "none";
    placeholder.style.display = "inline";
  }
  const fileInput = document.getElementById("cf-logo-file");
  if (fileInput) fileInput.value = "";
}

function clearClientForm() {
  openNewClientModal();
}

async function submitSaveClientFull() {
  const name = document.getElementById("cf-name").value.trim();
  if (!name) {
    showFloatingToast("Client Name is required.", "warning", "Client Required");
    document.getElementById("cf-name").focus();
    return;
  }

  const priceGroupVal = parseInt(document.getElementById("cf-price-group").value, 10) || null;
  const opBal = parseFloat(document.getElementById("cf-op-bal").value) || 0.0;

  const input = {
    id: editingClientId || null,
    client_name: name,
    contact_person: document.getElementById("cf-contact").value.trim() || null,
    phone: document.getElementById("cf-phone").value.trim() || null,
    email: document.getElementById("cf-email").value.trim() || null,
    client_type: document.getElementById("cf-client-type").value,
    tax_type: document.getElementById("cf-tax-type").value,
    gstn: document.getElementById("cf-gstn").value.trim() || "Non GST",
    price_group_id: priceGroupVal,
    pan: document.getElementById("cf-pan").value.trim() || null,
    terms: document.getElementById("cf-terms").value.trim() || null,
    opening_balance: opBal,
    op_balance_type: clientOpBalanceType,
    dno: document.getElementById("cf-dno").value.trim() || null,
    street: document.getElementById("cf-street").value.trim() || null,
    area: document.getElementById("cf-area").value.trim() || null,
    city: document.getElementById("cf-city").value.trim() || "Tirupur",
    state: document.getElementById("cf-state").value || "Tamil Nadu",
    pincode: document.getElementById("cf-pincode").value.trim() || null,
    logo: currentClientLogoBase64 || null,
  };

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("save_client_full", { input });
    }
    closeModal("modal-client-form");
    showFloatingToast(`Client '${name}' saved successfully!`);
    loadClientsList();
    if (typeof loadDashboard === "function") loadDashboard();
  } catch (err) {
    console.error("Save client error:", err);
    showFloatingToast(`Failed to save client: ${err}`, "error");
  }
}

async function confirmDeleteClient(clientName) {
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: `Are you sure you want to delete client '${clientName}'? This action cannot be undone.`,
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("delete_client_by_name", { clientName });
    }
    showFloatingToast(`Client '${clientName}' deleted successfully.`, "success", "Success");
    loadClientsList();
    if (typeof loadDashboard === "function") loadDashboard();
  } catch (err) {
    console.error("Delete client error:", err);
    showFloatingToast(`Failed to delete client: ${err}`, "error");
  }
}


// ==========================================
// 3. DELIVERIES (CHALLANS) — V3.0 PURE RUST RECONSTRUCTION
// ==========================================
let dcCurrentPage = 1;
const dcPageSize = 100; // Exact user requirement: 100 entries per page
let dcTotalCount = 1836;
let dcSearchQuery = "";
let dcActiveFilter = "ALL"; // "ALL" or "UNBILLED"
let dcDateFilter = "Everything";
let dcAdvancedFilters = {};
let dcSelectedIds = new Set();
let dcLoadedList = [];
let dcFilteredList = [];
let dcCurrentStartIdx = 0;
let dcLastClickedRowIdx = null;
let dcSearchDebounceTimer = null;

const FALLBACK_DELIVERIES = [
  { id: 1835, dc_no: "5460", date: "2026-11-05", client_name: "Saktidhara Textiles", grand_total: 3276.00, total_film_charges: 60.00, design_status: "Partial", dc_type: "Tax Invoice", status: "Edited" },
  { id: 1834, dc_no: "5459", date: "2026-11-04", client_name: "GV Flock Print", grand_total: 105.00, total_film_charges: 20.00, design_status: "Not Attached", dc_type: "Tax Invoice", status: "Not Billed" },
  { id: 1833, dc_no: "51390", date: "2026-11-04", client_name: "Girija Printing", grand_total: 240.00, total_film_charges: 45.00, design_status: "Not Attached", dc_type: "Regular Invoice", status: "Not Billed" },
  { id: 1832, dc_no: "51389", date: "2026-11-04", client_name: "SMAS Printers", grand_total: 350.00, total_film_charges: 70.00, design_status: "Not Attached", dc_type: "Regular Invoice", status: "Edited" },
  { id: 1830, dc_no: "5458", date: "2026-11-03", client_name: "Saktidhara Textiles", grand_total: 2192.00, total_film_charges: 393.50, design_status: "Not Attached", dc_type: "Tax Invoice", status: "Not Billed" },
  { id: 1829, dc_no: "5457", date: "2026-11-03", client_name: "Saktidhara Textiles", grand_total: 593.00, total_film_charges: 110.00, design_status: "Not Attached", dc_type: "Tax Invoice", status: "Not Billed" },
  { id: 1828, dc_no: "51384", date: "2026-11-03", client_name: "Suji Hari Printing", grand_total: 160.00, total_film_charges: 30.00, design_status: "Not Attached", dc_type: "Regular Invoice", status: "Edited" },
  { id: 1827, dc_no: "51388", date: "2026-11-03", client_name: "Agaram Textiles", grand_total: 370.00, total_film_charges: 70.00, design_status: "Attached", dc_type: "Regular Invoice", status: "Converted" },
  { id: 1826, dc_no: "51387", date: "2026-11-03", client_name: "Sabari Printing", grand_total: 160.00, total_film_charges: 30.00, design_status: "Not Attached", dc_type: "Regular Invoice", status: "Edited" },
  { id: 1825, dc_no: "51386", date: "2026-11-03", client_name: "Suji Hari Printing", grand_total: 574.00, total_film_charges: 109.70, design_status: "Partial", dc_type: "Regular Invoice", status: "Not Billed" },
  { id: 1824, dc_no: "51385", date: "2026-11-02", client_name: "Agaram Textiles", grand_total: 600.00, total_film_charges: 120.00, design_status: "Attached", dc_type: "Regular Invoice", status: "Converted" },
  { id: 1823, dc_no: "51383", date: "2026-10-29", client_name: "SN Tex", grand_total: 2415.00, total_film_charges: 471.03, design_status: "Not Attached", dc_type: "Regular Invoice", status: "Edited" },
  { id: 1822, dc_no: "51382", date: "2026-10-29", client_name: "Agaram Textiles", grand_total: 2051.00, total_film_charges: 403.23, design_status: "Attached", dc_type: "Regular Invoice", status: "Converted" },
  { id: 1821, dc_no: "51381", date: "2026-10-29", client_name: "Girija Printing", grand_total: 450.00, total_film_charges: 90.00, design_status: "Not Attached", dc_type: "Regular Invoice", status: "Not Billed" },
  { id: 1820, dc_no: "5456", date: "2026-10-29", client_name: "Saktidhara Textiles", grand_total: 94.00, total_film_charges: 20.00, design_status: "Not Attached", dc_type: "Tax Invoice", status: "Not Billed" }
];

function formatDeliveryDate(raw) {
  if (!raw) return "";
  const s = String(raw).trim().split(" ")[0];
  if (s.includes("-")) {
    const parts = s.split("-");
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
      } else if (parts[2].length === 4) {
        return `${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[2]}`;
      }
    }
  } else if (s.includes("/")) {
    const parts = s.split("/");
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        return `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[0]}`;
      } else if (parts[2].length === 4) {
        return `${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}-${parts[2]}`;
      }
    }
  }
  return s;
}

function formatAmount(val) {
  const num = parseFloat(val) || 0.0;
  return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function loadChallansList() {
  const s = document.getElementById("dc-search-input") ? document.getElementById("dc-search-input").value.trim() : "";
  dcSearchQuery = s;

  try {
    let list = [];

    // Query SQLite dvoice.db via Tauri first
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      try {
        const dbList = await invokeTauri("list_challans", { search: "", status: "All", limit: 3000 });
        list = Array.isArray(dbList) ? dbList : [];
      } catch (e) {
        console.warn("Tauri list_challans notice:", e);
        list = [];
      }
    } else if (window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
      list = [...window.DB_DATA.deliveries];
    }

    window.dcAllCachedList = [...list];

    // Apply active unbilled filter
    if (dcActiveFilter === "UNBILLED") {
      list = list.filter(item => {
        const st = (item.status || "").toLowerCase();
        return st !== "converted" && st !== "billed" && st !== "cancelled";
      });
    }

    // Apply exact date filter (e.g. from Client Overview Daily Work calendar)
    if (dcExactDateFilter) {
      const targetYmd = dcExactDateFilter;
      const targetDmy = targetYmd.split("-").reverse().join("-");
      list = list.filter(item => {
        const dStr = (item.date || "").trim();
        return dStr === targetYmd || dStr === targetDmy;
      });
    }

    // Apply date period filter (Today, Yesterday, This Week, This Month, etc.) based on Global App Date
    if (dcDateFilter && dcDateFilter !== "Everything") {
      const refDate = getGlobalAppDate();
      const refYear = refDate.getFullYear();
      const refMonth = refDate.getMonth();
      const refDay = refDate.getDate();

      const todayStart = new Date(refYear, refMonth, refDay, 0, 0, 0, 0);
      const todayEnd = new Date(refYear, refMonth, refDay, 23, 59, 59, 999);

      const yestStart = new Date(refYear, refMonth, refDay - 1, 0, 0, 0, 0);
      const yestEnd = new Date(refYear, refMonth, refDay - 1, 23, 59, 59, 999);

      const dayOfWeek = refDate.getDay(); // 0 is Sunday
      const thisWeekStart = new Date(refYear, refMonth, refDay - dayOfWeek, 0, 0, 0, 0);
      const thisWeekEnd = new Date(refYear, refMonth, refDay - dayOfWeek + 6, 23, 59, 59, 999);

      const prevWeekStart = new Date(refYear, refMonth, refDay - dayOfWeek - 7, 0, 0, 0, 0);
      const prevWeekEnd = new Date(refYear, refMonth, refDay - dayOfWeek - 1, 23, 59, 59, 999);

      const thisMonthStart = new Date(refYear, refMonth, 1, 0, 0, 0, 0);
      const thisMonthEnd = new Date(refYear, refMonth + 1, 0, 23, 59, 59, 999);

      const prevMonthStart = new Date(refYear, refMonth - 1, 1, 0, 0, 0, 0);
      const prevMonthEnd = new Date(refYear, refMonth, 0, 23, 59, 59, 999);

      const currentQuarter = Math.floor(refMonth / 3);
      const thisQuarterStart = new Date(refYear, currentQuarter * 3, 1, 0, 0, 0, 0);
      const thisQuarterEnd = new Date(refYear, (currentQuarter + 1) * 3, 0, 23, 59, 59, 999);

      const prevQuarterStart = new Date(refYear, (currentQuarter - 1) * 3, 1, 0, 0, 0, 0);
      const prevQuarterEnd = new Date(refYear, currentQuarter * 3, 0, 23, 59, 59, 999);

      const thisYearStart = new Date(refYear, 0, 1, 0, 0, 0, 0);
      const thisYearEnd = new Date(refYear, 11, 31, 23, 59, 59, 999);

      const prevYearStart = new Date(refYear - 1, 0, 1, 0, 0, 0, 0);
      const prevYearEnd = new Date(refYear - 1, 11, 31, 23, 59, 59, 999);

      list = list.filter(item => {
        const itemDate = parseItemDate(item.date);
        if (!itemDate) return false;

        switch (dcDateFilter) {
          case "Today":
            return itemDate >= todayStart && itemDate <= todayEnd;
          case "Yesterday":
            return itemDate >= yestStart && itemDate <= yestEnd;
          case "This Week":
            return itemDate >= thisWeekStart && itemDate <= thisWeekEnd;
          case "Previous Week":
            return itemDate >= prevWeekStart && itemDate <= prevWeekEnd;
          case "This Month":
            return itemDate >= thisMonthStart && itemDate <= thisMonthEnd;
          case "Previous Month":
            return itemDate >= prevMonthStart && itemDate <= prevMonthEnd;
          case "This Quarter":
            return itemDate >= thisQuarterStart && itemDate <= thisQuarterEnd;
          case "Previous Quarter":
            return itemDate >= prevQuarterStart && itemDate <= prevQuarterEnd;
          case "This Year":
            return itemDate >= thisYearStart && itemDate <= thisYearEnd;
          case "Previous Year":
            return itemDate >= prevYearStart && itemDate <= prevYearEnd;
          default:
            return true;
        }
      });
    }

    // Apply search filter locally
    if (dcSearchQuery) {
      const q = dcSearchQuery.toLowerCase();
      list = list.filter(item =>
        (item.dc_no && String(item.dc_no).toLowerCase().includes(q)) ||
        (item.client_name && item.client_name.toLowerCase().includes(q)) ||
        (item.date && item.date.toLowerCase().includes(q))
      );
    }

    // Apply advanced filters
    if (dcAdvancedFilters) {
      if (dcAdvancedFilters.client_name) {
        list = list.filter(i => (i.client_name || '').toLowerCase() === dcAdvancedFilters.client_name.toLowerCase());
      }
      if (dcAdvancedFilters.dc_no) {
        list = list.filter(i => String(i.dc_no || '').includes(dcAdvancedFilters.dc_no));
      }
      if (dcAdvancedFilters.dc_type) {
        list = list.filter(i => (i.dc_type || '').toLowerCase().includes(dcAdvancedFilters.dc_type.toLowerCase()));
      }
      if (dcAdvancedFilters.design_status) {
        list = list.filter(i => (i.design_status || '').toLowerCase() === dcAdvancedFilters.design_status.toLowerCase());
      }
      if (dcAdvancedFilters.status) {
        list = list.filter(i => (i.status || '').toLowerCase() === dcAdvancedFilters.status.toLowerCase());
      }
      if (dcAdvancedFilters.amount_from) {
        list = list.filter(i => (i.grand_total || 0) >= parseFloat(dcAdvancedFilters.amount_from));
      }
      if (dcAdvancedFilters.amount_to) {
        list = list.filter(i => (i.grand_total || 0) <= parseFloat(dcAdvancedFilters.amount_to));
      }
      if (dcAdvancedFilters.date_from) {
        const fromD = parseItemDate(dcAdvancedFilters.date_from);
        if (fromD) {
          fromD.setHours(0, 0, 0, 0);
          list = list.filter(i => {
            const d = parseItemDate(i.date);
            return d && d >= fromD;
          });
        }
      }
      if (dcAdvancedFilters.date_to) {
        const toD = parseItemDate(dcAdvancedFilters.date_to);
        if (toD) {
          toD.setHours(23, 59, 59, 999);
          list = list.filter(i => {
            const d = parseItemDate(i.date);
            return d && d <= toD;
          });
        }
      }
    }

    dcFilteredList = list;
    dcTotalCount = list.length;

    // Slice for current page (100 per page)
    const totalPages = Math.max(1, Math.ceil(dcTotalCount / dcPageSize));
    if (dcCurrentPage > totalPages) dcCurrentPage = totalPages;
    if (dcCurrentPage < 1) dcCurrentPage = 1;

    const startIdx = (dcCurrentPage - 1) * dcPageSize;
    dcCurrentStartIdx = startIdx;
    dcLoadedList = dcFilteredList.slice(startIdx, startIdx + dcPageSize);
    renderDeliveriesTable(dcLoadedList, startIdx);
  } catch (err) {
    console.warn("Challans load notice:", err);
    dcFilteredList = FALLBACK_DELIVERIES;
    dcTotalCount = FALLBACK_DELIVERIES.length;
    dcCurrentStartIdx = 0;
    dcLoadedList = FALLBACK_DELIVERIES;
    renderDeliveriesTable(dcLoadedList, 0);
  }
}

function renderDeliveriesTable(list, startIdx = dcCurrentStartIdx) {
  const tbody = document.getElementById("challans-table-body");
  if (!tbody) return;

  const selectAllCb = document.getElementById("dc-select-all");
  let allOnPageSelected = list.length > 0;

  tbody.innerHTML = list.map((item, idx) => {
    const sNo = startIdx + idx + 1;
    const isSelected = dcSelectedIds.has(item.id);
    if (!isSelected) allOnPageSelected = false;

    // Design pill badge
    const ds = (item.design_status || "Not Attached").trim();
    let designBadgeClass = "pill-not-attached";
    if (ds.toLowerCase() === "attached") designBadgeClass = "pill-attached";
    else if (ds.toLowerCase() === "partial") designBadgeClass = "pill-partial";

    // Type text
    const isTax = (item.dc_type || "").toUpperCase().includes("TAX");
    const typeClass = isTax ? "type-tax" : "type-regular";
    const typeLabel = isTax ? "Tax Invoice" : "Regular Invoice";

    // Status pill badge
    const st = (item.status || "Not Billed").trim();
    let statusBadgeClass = "pill-not-billed";
    if (st.toLowerCase() === "converted" || st.toLowerCase() === "billed") statusBadgeClass = "pill-converted";
    else if (st.toLowerCase() === "edited") statusBadgeClass = "pill-edited";
    else if (st.toLowerCase() === "reverted") statusBadgeClass = "pill-reverted";

    // Film charge
    const fc = parseFloat(item.total_film_charges || 0.0);
    const fcFormatted = formatAmount(fc);
    const fcClass = fc > 0 ? "film-charge-colored" : "";

    return `
      <tr class="${isSelected ? 'row-selected' : ''}" data-id="${item.id}" data-idx="${idx}" onclick="handleDcRowClick(event, ${item.id}, ${idx})" ondblclick="showDeliveryOverview(${item.id})">
        <td>
          <div class="td-sno-wrap">
            <input type="checkbox" class="app-checkbox dc-row-cb" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation()" onchange="onDcRowChecked(${item.id}, ${idx}, this.checked, event)">
            <span>${sNo}</span>
          </div>
        </td>
        <td class="text-center font-medium">${item.dc_no}</td>
        <td class="text-center">${formatDeliveryDate(item.date)}</td>
        <td class="text-left font-medium">${item.client_name || ''}</td>
        <td class="text-right font-medium">${formatAmount(item.grand_total)}</td>
        <td class="text-right ${fcClass}">${fcFormatted}</td>
        <td class="text-center"><span class="pill-badge ${designBadgeClass}">${ds}</span></td>
        <td class="text-center"><span class="${typeClass}">${typeLabel}</span></td>
        <td class="text-center"><span class="pill-badge ${statusBadgeClass}">${st}</span></td>
        <td class="text-center">
          <div class="actions-cell-wrap" onclick="event.stopPropagation()">
            <button class="action-icon-btn edit" title="Edit Delivery" onclick="loadDeliveryIntoForm(${item.id})">${ICONS.edit}</button>
            <button class="action-icon-btn convert" title="Convert to Invoice" onclick="convertDeliveryToInvoice(${item.id})">${ICONS.convert}</button>
            <button class="action-icon-btn print" title="Print Delivery" onclick="printDeliveryChallan(${item.id})">${ICONS.print}</button>
            <button class="action-icon-btn pdf" title="Export PDF" onclick="exportDeliveryPdf(${item.id})">${ICONS.pdf}</button>
            <button class="action-icon-btn delete" title="Delete Delivery" onclick="deleteDeliveryChallan(${item.id}, '${item.dc_no}')">${ICONS.trash}</button>
            <button class="action-icon-btn preview" title="Delivery Overview" onclick="showDeliveryOverview(${item.id})">${ICONS.eye}</button>
            <button class="action-icon-btn artwork" title="Artwork Designs" onclick="openDesignsForDelivery(${item.id})">${ICONS.image}</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  if (selectAllCb) {
    selectAllCb.checked = allOnPageSelected && list.length > 0;
  }

  updateDeliveriesToolbarAndFooter();
}

function handleDcRowClick(event, id, rowIdx) {
  if (event.target.tagName.toLowerCase() === 'button' || event.target.closest('button')) return;
  const isChecked = dcSelectedIds.has(id);
  onDcRowChecked(id, rowIdx, !isChecked, event);
}

function onDcRowChecked(id, rowIdx, checked, event) {
  if (event && event.shiftKey && dcLastClickedRowIdx !== null) {
    const start = Math.min(dcLastClickedRowIdx, rowIdx);
    const end = Math.max(dcLastClickedRowIdx, rowIdx);
    for (let i = start; i <= end; i++) {
      if (dcLoadedList[i]) {
        if (checked) dcSelectedIds.add(dcLoadedList[i].id);
        else dcSelectedIds.delete(dcLoadedList[i].id);
      }
    }
  } else {
    if (checked) dcSelectedIds.add(id);
    else dcSelectedIds.delete(id);
  }
  dcLastClickedRowIdx = rowIdx;
  renderDeliveriesTable(dcLoadedList);
}

function toggleSelectAllPage(checked) {
  dcLoadedList.forEach(item => {
    if (checked) dcSelectedIds.add(item.id);
    else dcSelectedIds.delete(item.id);
  });
  renderDeliveriesTable(dcLoadedList);
}

function deselectAllDeliveries() {
  dcSelectedIds.clear();
  renderDeliveriesTable(dcLoadedList);
}

function onDcSearchInput(text) {
  clearTimeout(dcSearchDebounceTimer);
  dcSearchDebounceTimer = setTimeout(() => {
    dcCurrentPage = 1;
    loadChallansList();
  }, 300);
}

function toggleUnbilledFilter() {
  const btn = document.getElementById("btn-unbilled-filter");
  if (dcActiveFilter === "ALL") {
    dcActiveFilter = "UNBILLED";
    if (btn) btn.classList.add("active");
  } else {
    dcActiveFilter = "ALL";
    if (btn) btn.classList.remove("active");
  }
  dcCurrentPage = 1;
  loadChallansList();
}

function toggleFilterMenu() {
  const menu = document.getElementById("filter-dropdown-menu");
  if (!menu) return;
  menu.style.display = (menu.style.display === "none" || !menu.style.display) ? "flex" : "none";
}

// Close filter menu when clicking outside
document.addEventListener("click", (e) => {
  const wrap = document.querySelector(".filter-dropdown-wrap");
  const menu = document.getElementById("filter-dropdown-menu");
  if (wrap && menu && !wrap.contains(e.target)) {
    menu.style.display = "none";
  }
});

function selectDateFilter(period) {
  dcExactDateFilter = null;
  dcDateFilter = period;
  const label = document.getElementById("btn-filter-label");
  if (label) label.textContent = period === "Everything" ? "Filter -" : `Filter: ${period}`;

  const menu = document.getElementById("filter-dropdown-menu");
  if (menu) {
    menu.querySelectorAll(".dropdown-item").forEach(item => {
      item.classList.toggle("active", item.textContent.trim() === period);
    });
    menu.style.display = "none";
  }

  dcCurrentPage = 1;
  loadChallansList();
}

function openAdvancedSearchModal() {
  const select = document.getElementById("adv-client-name");
  if (select && select.options.length <= 1) {
    const clients = ["Saktidhara Textiles", "GV Flock Print", "Girija Printing", "SMAS Printers", "Suji Hari Printing", "Agaram Textiles", "Sabari Printing", "SN Tex", "Munnavar Printers"];
    clients.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      select.appendChild(opt);
    });
  }
  openModal("modal-advanced-search");
}

function submitAdvancedSearch() {
  dcAdvancedFilters = {
    client_name: document.getElementById("adv-client-name").value,
    dc_no: document.getElementById("adv-dc-no").value.trim(),
    dc_type: document.getElementById("adv-dc-type").value,
    date_from: document.getElementById("adv-date-from").value,
    date_to: document.getElementById("adv-date-to").value,
    amount_from: document.getElementById("adv-amount-from").value,
    amount_to: document.getElementById("adv-amount-to").value,
    design_status: document.getElementById("adv-design-status").value,
    status: document.getElementById("adv-status").value,
  };
  closeModal("modal-advanced-search");
  dcCurrentPage = 1;
  loadChallansList();
}

function resetAdvancedSearch() {
  document.getElementById("adv-client-name").value = "";
  document.getElementById("adv-dc-no").value = "";
  document.getElementById("adv-dc-type").value = "";
  document.getElementById("adv-date-from").value = "";
  document.getElementById("adv-date-to").value = "";
  document.getElementById("adv-amount-from").value = "";
  document.getElementById("adv-amount-to").value = "";
  document.getElementById("adv-design-status").value = "";
  document.getElementById("adv-status").value = "";
  dcAdvancedFilters = {};
  closeModal("modal-advanced-search");
  dcCurrentPage = 1;
  loadChallansList();
}

function updateDeliveriesToolbarAndFooter() {
  const totalPages = Math.max(1, Math.ceil(dcTotalCount / dcPageSize));

  const pageInfo = document.getElementById("dc-page-info");
  if (pageInfo) {
    pageInfo.textContent = `Page ${dcCurrentPage} of ${totalPages} (Total: ${dcTotalCount})`;
  }

  const footerCount = document.getElementById("dc-footer-selected-count");
  if (footerCount) {
    footerCount.textContent = `${dcSelectedIds.size} of ${dcTotalCount} deliveries selected`;
  }

  const multiBar = document.getElementById("dc-multi-select-bar");
  const multiCount = document.getElementById("dc-selected-count");
  if (multiBar) {
    if (dcSelectedIds.size > 0) {
      multiBar.style.display = "inline-flex";
      if (multiCount) multiCount.textContent = `${dcSelectedIds.size} selected`;
    } else {
      multiBar.style.display = "none";
    }
  }

  renderPaginationButtons(totalPages);
}

function goToDcPage(p) {
  const totalPages = Math.max(1, Math.ceil(dcTotalCount / dcPageSize));
  if (p < 1 || p > totalPages) return;
  dcCurrentPage = p;
  loadChallansList();
}

function renderPaginationButtons(totalPages) {
  const container = document.getElementById("dc-page-numbers");
  const summary = document.getElementById("dc-page-summary");
  const btnPrev = document.getElementById("dc-btn-prev");
  const btnNext = document.getElementById("dc-btn-next");

  if (summary) summary.textContent = `${dcCurrentPage} of ${totalPages}`;
  if (btnPrev) btnPrev.disabled = dcCurrentPage <= 1;
  if (btnNext) btnNext.disabled = dcCurrentPage >= totalPages;

  if (!container) return;

  let pagesToShow = [];
  const maxButtons = 5;
  let startPage = Math.max(1, dcCurrentPage - 2);
  let endPage = Math.min(totalPages, startPage + maxButtons - 1);
  if (endPage - startPage < maxButtons - 1) {
    startPage = Math.max(1, endPage - maxButtons + 1);
  }

  for (let p = startPage; p <= endPage; p++) {
    pagesToShow.push(p);
  }

  container.innerHTML = pagesToShow.map(p => `
    <button class="page-btn ${p === dcCurrentPage ? 'active' : ''}" onclick="goToDcPage(${p})">${p}</button>
  `).join("");
}

function editDelivery(id) {
  loadDeliveryIntoForm(id);
}

async function convertDeliveryToInvoice(id) {
  if (!id) return;
  const foundDc = (typeof dcLoadedList !== "undefined" && dcLoadedList) ? dcLoadedList.find(d => d.id === id) : null;
  if (foundDc && (foundDc.status === "Converted" || foundDc.status === "Invoiced" || foundDc.converted_invoice_no)) {
    const invNo = foundDc.converted_invoice_no || "";
    showAppMessageBox("Preethi Arts", `Warning: Delivery Challan #${foundDc.dc_no} is already converted into an Invoice${invNo ? ' (Invoice #' + invNo + ')' : ''}!\n\nIt cannot be converted again.`);
    return;
  }
  if (window.__TAURI__) {
    try {
      const res = await invokeTauri("convert_deliveries_to_invoices", { dcIds: [id] });
      if (Array.isArray(res) && res.length > 0) {
        showFloatingToast(`Successfully converted into Invoice #${res.join(', #')}!`, "success", "DC Converted");
        loadChallansList();
        switchTab("invoices");
        loadInvoicesList();
        return;
      }
    } catch (err) {
      console.error("Conversion error:", err);
      if (String(err).toLowerCase().includes("already converted") || String(err).toLowerCase().includes("cannot convert")) {
        showAppMessageBox("Preethi Arts", `Warning: This Delivery Challan is already converted into an Invoice!\n\n${err}`);
      } else {
        showAppMessageBox("Preethi Arts", `Cannot convert Delivery Challan:\n\n${err}`);
      }
      return;
    }
  }
}

async function printDeliveryChallan(id) {
  cpCurrentDocType = "delivery";
  cpCurrentDocId = id;
  let dc = null;
  if (window.__TAURI__) {
    try {
      const full = await invokeTauri("get_challan_by_id", { id });
      if (full) dc = { ...full.header, header: full.header, items: full.items };
    } catch (e) {
      console.warn("Tauri get_challan_by_id error:", e);
    }
  }
  if (!dc && typeof dcLoadedList !== "undefined") {
    const head = dcLoadedList.find(i => i.id === id);
    if (head) dc = { ...head, header: head, items: [] };
  }
  if (!dc) {
    showFloatingToast("Delivery Challan details not found", "error");
    return;
  }
  const header = dc.header || dc;
  cpCurrentDocType = "delivery";
  cpCurrentDocId = (header && header.id) ? header.id : id;
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");
  const titleEl = document.getElementById("custom-print-title");
  if (titleEl) titleEl.textContent = "Print";
  const client = (window.DB_DATA && window.DB_DATA.clients)
    ? window.DB_DATA.clients.find(c => c.client_name === header.client_name)
    : null;
  const isTax = (header.dc_type || "").includes("Tax");
  renderCustomPrintDeliverySheet(dc, client, isTax);
  openModal("modal-custom-print-dialog");
}

async function exportDeliveryPdf(id, silent = false) {
  if (!silent) showFloatingToast("Generating Delivery Challan PDF...", "print", "Export PDF");
  if (window.__TAURI__) {
    try {
      const savedPath = await invokeTauri("export_delivery_pdf", { dcId: parseInt(id, 10) });
      if (!silent) showPdfExportToast(savedPath, "Delivery Challan");
      return savedPath;
    } catch (err) {
      console.error("Export Delivery PDF error:", err);
      if (!silent) showFloatingToast("PDF Export failed: " + err, "error");
      return null;
    }
  } else {
    if (!silent) printDeliveryChallan(id);
    return null;
  }
}

async function deleteDeliveryChallan(id, dcNo) {
  const dc = (dcLoadedList || []).find(i => i.id === id);
  if (dc) {
    const isConv = (dc.status && (dc.status.toLowerCase() === "converted" || dc.status.toLowerCase() === "billed")) || (dc.converted_invoice_no && dc.converted_invoice_no.trim());
    if (isConv) {
      const invNo = dc.converted_invoice_no || "the associated invoice";
      const warnMsg = `Delivery Challan #${dcNo} is already converted to Invoice #${invNo}. To delete this delivery, please delete Invoice #${invNo} first.`;
      showFloatingToast(warnMsg, "warning", "Cannot Delete");
      showAppMessageBox("Cannot Delete Delivery", warnMsg);
      return;
    }
  }
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: `Are you sure you want to permanently delete Delivery Challan #${dcNo}? This action cannot be undone.`,
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;
  try {
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      await invokeTauri("delete_challan", { id });
    }
    dcLoadedList = dcLoadedList.filter(i => i.id !== id);
    dcSelectedIds.delete(id);
    if (window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
      window.DB_DATA.deliveries = window.DB_DATA.deliveries.filter(i => i.id !== id);
    }
    renderDeliveriesTable(dcLoadedList);
    showFloatingToast(`Delivery Challan #${dcNo} deleted successfully.`, "success", "Success");
    loadChallansList();
    loadDashboard();
  } catch (err) {
    console.error("Delete delivery error:", err);
    showFloatingToast(`Failed to delete delivery: ${err}`, "error");
  }
}

function openDesignsForDelivery(id) {
  openDesignAttachment("Delivery", id, "deliveries");
}

async function bulkPrintDeliveries() {
  if (!dcSelectedIds || dcSelectedIds.size === 0) {
    showFloatingToast("Please select at least one delivery challan to print.", "warning");
    return;
  }
  const ids = Array.from(dcSelectedIds);
  if (ids.length === 1) {
    printDeliveryChallan(ids[0]);
    return;
  }
  cpCurrentDocType = "delivery";
  cpCurrentDocId = ids;
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");
  const titleEl = document.getElementById("custom-print-title");
  if (titleEl) titleEl.textContent = "Print";

  showFloatingToast(`Preparing ${ids.length} deliveries for print...`, "print", "Bulk Print");
  openModal("modal-custom-print-dialog");

  const sheet = document.getElementById("custom-print-preview-sheet");
  if (sheet) {
    sheet.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;font-size:14px;">Loading Bulk Preview (${ids.length} deliveries)...</div>`;
  }

  if (window.__TAURI__) {
    try {
      const resStr = await invokeTauri("get_bulk_deliveries_pdf_preview", { dcIds: ids });
      const res = typeof resStr === "string" ? JSON.parse(resStr) : resStr;
      if (res && res.success && res.pages && res.pages.length > 0) {
        cpCurrentPdfPath = res.path || null;
        cpDocPages = res.pages;
        cpCurrentPageIndex = 0;
        updateCustomPrintPreview();
        populateCustomPrintPrinters();
        return;
      }
    } catch (e) {
      console.warn("Bulk deliveries preview error:", e);
      showFloatingToast("Failed to generate bulk delivery preview: " + e, "error");
    }
  }
}

async function bulkPdfDeliveries() {
  if (!dcSelectedIds || dcSelectedIds.size === 0) {
    showFloatingToast("Please select at least one delivery challan to export PDF.", "warning");
    return;
  }
  const ids = Array.from(dcSelectedIds);
  if (ids.length === 1) {
    await exportDeliveryPdf(ids[0], false);
    return;
  }
  const total = ids.length;
  let generated = 0;
  let failed = 0;
  for (let i = 0; i < total; i++) {
    showProgressToast(
      "bulk-dc-pdf",
      "Generating Delivery PDFs",
      `Generating Delivery PDF ${i + 1} of ${total}...`,
      i + 1,
      total,
      "pdf"
    );
    const saved = await exportDeliveryPdf(ids[i], true);
    if (saved) generated++;
    else failed++;
  }
  if (failed === 0) {
    finishProgressToast(
      "bulk-dc-pdf",
      "Bulk PDF Export Complete",
      `Generated ${generated} of ${total} Delivery PDFs successfully.`,
      "success"
    );
  } else {
    finishProgressToast(
      "bulk-dc-pdf",
      "Bulk PDF Export Finished",
      `Generated ${generated} of ${total} Delivery PDFs (${failed} failed).`,
      generated > 0 ? "warning" : "error"
    );
  }
}

async function bulkConvertDeliveries() {
  if (!dcSelectedIds || dcSelectedIds.size === 0) {
    showFloatingToast("Please select at least one delivery challan to convert.", "warning");
    return;
  }
  const ids = Array.from(dcSelectedIds);
  const ok = await showConfirmMessageBox({
    title: "Convert Deliveries?",
    message: `Convert ${ids.length} selected deliveries into Invoices?`,
    confirmText: "Convert",
    cancelText: "Cancel",
    confirmVariant: "primary",
  });
  if (!ok) return;
  showFloatingToast(`Converting ${ids.length} deliveries to invoices...`, "info", "Converting");
  if (window.__TAURI__) {
    try {
      const res = await invokeTauri("convert_deliveries_to_invoices", { dcIds: ids });
      if (Array.isArray(res) && res.length > 0) {
        showFloatingToast(`${ids.length} Deliveries converted into ${res.length} Invoice(s): #${res.join(', #')}`, "success", "Converted");
        deselectAllDeliveries();
        loadChallansList();
        switchTab("invoices");
        loadInvoicesList();
        return;
      }
    } catch (err) {
      console.error("Bulk conversion error:", err);
      showFloatingToast("Bulk conversion failed: " + err, "error");
      return;
    }
  }
}

async function bulkDesignDeliveries() {
  if (!dcSelectedIds || dcSelectedIds.size === 0) {
    showFloatingToast("Please select at least one delivery challan to preview designs.", "warning");
    return;
  }
  const items = [];
  const selectedArr = Array.from(dcSelectedIds);
  for (const id of selectedArr) {
    let dcFull = null;
    if (window.__TAURI__) {
      try {
        dcFull = await invokeTauri("get_challan_by_id", { id });
      } catch (e) {
        console.warn("Tauri get_challan_by_id error:", e);
      }
    }
    if (!dcFull && window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
      const head = window.DB_DATA.deliveries.find(i => i.id === id);
      const dcItems = (window.DB_DATA.delivery_items || []).filter(it => it.dc_id === id);
      if (head) dcFull = { header: head, items: dcItems };
    }
    if (dcFull && Array.isArray(dcFull.items)) {
      const dcHead = dcFull.header || dcFull;
      resolveDisplayDesignNames(dcFull.items).forEach(it => {
        if (it.design_image_path && it.design_image_path.trim()) {
          items.push({
            id: it.id,
            ref_no: dcHead.dc_no ? `#${dcHead.dc_no}` : `#${id}`,
            client_name: dcHead.client_name || "",
            file_name: it.effective_file_name || it.file_name || "",
            details: it.details || "",
            color: it.color || 1,
            total_color: it.total_color || it.color || 1,
            design_image_path: it.design_image_path || ""
          });
        }
      });
    }
  }
  if (items.length === 0) {
    showFloatingToast("No artwork designs found in selected deliveries.", "info");
    return;
  }
  openDesign12UpPreview(items);
}

async function bulkDeleteDeliveries() {
  if (!dcSelectedIds || dcSelectedIds.size === 0) {
    showFloatingToast("Please select at least one delivery challan to delete.", "warning");
    return;
  }
  // Check if any selected delivery is converted
  const convertedSelected = [];
  for (const id of dcSelectedIds) {
    const dc = (dcLoadedList || []).find(i => i.id === id);
    if (dc) {
      const isConv = (dc.status && (dc.status.toLowerCase() === "converted" || dc.status.toLowerCase() === "billed")) || (dc.converted_invoice_no && dc.converted_invoice_no.trim());
      if (isConv) {
        convertedSelected.push({ dcNo: dc.dc_no, invNo: dc.converted_invoice_no || "" });
      }
    }
  }
  if (convertedSelected.length > 0) {
    const sample = convertedSelected[0];
    const msg = `Delivery Challan #${sample.dcNo} is already converted to Invoice #${sample.invNo}. To delete this delivery, please delete Invoice #${sample.invNo} first.`;
    showFloatingToast(msg, "warning", "Cannot Delete");
    showAppMessageBox("Cannot Delete Delivery", msg);
    return;
  }
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: `Are you sure you want to permanently delete ${dcSelectedIds.size} selected deliveries? This action cannot be undone.`,
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;
  const ids = Array.from(dcSelectedIds);
  let successCount = 0;
  for (const id of ids) {
    try {
      if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
        await invokeTauri("delete_challan", { id });
      }
      successCount++;
    } catch (e) {
      console.warn("Bulk delete delivery error:", id, e);
    }
  }
  if (window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
    window.DB_DATA.deliveries = window.DB_DATA.deliveries.filter(i => !dcSelectedIds.has(i.id));
  }
  dcSelectedIds.clear();
  deselectAllDeliveries();
  showFloatingToast(`Deleted ${successCount} deliveries successfully.`, "success", "Success");
  loadChallansList();
  loadDashboard();
}

async function handleAppExit() {
  const ok = await showConfirmMessageBox({
    title: "Exit PrintFlow ERP?",
    message: "Are you sure you want to exit Garvi Screen Printing?",
    confirmText: "Exit",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (ok) {
    flushPendingGarviCleanup();
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      try {
        await invokeTauri("exit_app");
        return;
      } catch (_) {}
    }
    window.close();
  }
}

// ==========================================
// DELIVERY OVERVIEW CONTROLLER (V3.0 PURE SPECIFICATION & SCREENSHOT)
// ==========================================
let currentOverviewDcId = null;
let currentOverviewDcData = null;
let currentOverviewClientData = null;
let ovScaleFactor = 0.40;

function getAssetUrl(filePath) {
  if (!filePath) return "";
  const s = String(filePath).trim();
  if (s.startsWith("data:") || s.startsWith("http://") || s.startsWith("https://") || s.startsWith("asset:")) {
    return s;
  }
  if (window.__TAURI__) {
    if (window.__TAURI__.core && typeof window.__TAURI__.core.convertFileSrc === "function") {
      return window.__TAURI__.core.convertFileSrc(s);
    }
    if (typeof window.__TAURI__.convertFileSrc === "function") {
      return window.__TAURI__.convertFileSrc(s);
    }
  }
  return s;
}

async function showDeliveryOverview(id) {
  const listV = document.getElementById("view-deliveries-list");
  const newV = document.getElementById("view-new-delivery");
  const ovV = document.getElementById("view-delivery-overview");

  if (listV) listV.style.display = "none";
  if (newV && newV.style.display !== "none") {
    newV.style.display = "none";
    flushPendingGarviCleanup();
  } else if (newV) {
    newV.style.display = "none";
  }
  if (ovV) ovV.style.display = "flex";

  currentOverviewDcId = id;
  ovScaleFactor = 0.40;

  let dcFull = null;
  if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    try {
      dcFull = await invokeTauri("get_challan_by_id", { id });
    } catch (e) {
      console.warn("Tauri get_challan_by_id notice:", e);
    }
  }

  // Fallback to DB_DATA if not from Tauri
  if (!dcFull && window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
    const d = window.DB_DATA.deliveries.find(x => x.id === id);
    if (d) {
      const items = (window.DB_DATA.delivery_items || []).filter(it => it.dc_id === id);
      dcFull = { header: d, items: items };
    }
  }

  if (!dcFull) {
    showFloatingToast("Delivery Challan not found", "error");
    closeDeliveryOverview();
    return;
  }

  currentOverviewDcData = dcFull;

  // Client Details
  const clientName = dcFull.header.client_name || "";
  let client = (window.DB_DATA && Array.isArray(window.DB_DATA.clients))
    ? window.DB_DATA.clients.find(c => c.client_name === clientName)
    : null;
  currentOverviewClientData = client || {};

  // Populate Overview Card
  const clientTitleEl = document.getElementById("ov-client-name");
  if (clientTitleEl) clientTitleEl.textContent = clientName || "—";

  const gstn = (client && client.gstn && client.gstn.trim()) ? client.gstn : "Non GST";
  const gstnEl = document.getElementById("ov-client-gstn");
  if (gstnEl) gstnEl.textContent = `GSTN : ${gstn}`;

  const dateEl = document.getElementById("ov-val-date");
  if (dateEl) dateEl.textContent = formatDeliveryDate(dcFull.header.date);

  const dcNoEl = document.getElementById("ov-val-dc-no");
  if (dcNoEl) dcNoEl.textContent = dcFull.header.dc_no || "—";

  const assignedEl = document.getElementById("ov-val-assigned");
  if (assignedEl) assignedEl.textContent = "Admin";

  const isTax = (dcFull.header.dc_type || "").toUpperCase().includes("TAX");
  const typeEl = document.getElementById("ov-val-type");
  if (typeEl) typeEl.textContent = isTax ? "Tax Invoice" : "Regular Invoice";

  const statusEl = document.getElementById("ov-val-status");
  if (statusEl) statusEl.textContent = dcFull.header.status || "Not Billed";

  let totalColors = dcFull.header.total_colors;
  if (!totalColors || totalColors === 0) {
    totalColors = (dcFull.items || []).reduce((acc, it) => acc + (parseInt(it.color, 10) || 0), 0);
  }
  const colorsEl = document.getElementById("ov-val-colors");
  if (colorsEl) colorsEl.textContent = totalColors;

  const grandTotal = parseFloat(dcFull.header.grand_total) || 0.0;
  const adjVal = parseFloat(dcFull.header.adjustment) || 0.0;
  const words = dcFull.header.amount_in_words || (grandTotal > 0 ? (numberToIndianWords(grandTotal) + " Rupees Only") : "Zero Rupees Only");

  const wordsEl = document.getElementById("ov-val-words");
  if (wordsEl) wordsEl.textContent = words;

  const adjEl = document.getElementById("ov-val-adj");
  if (adjEl) adjEl.textContent = formatAmount(Math.abs(adjVal));

  const totalEl = document.getElementById("ov-val-total");
  if (totalEl) totalEl.textContent = formatINR(grandTotal);

  const ds = dcFull.header.design_status || ((dcFull.items && dcFull.items.some(i => i.design_image_path)) ? "Attached" : "Not Attached");
  const designsEl = document.getElementById("ov-val-designs");
  if (designsEl) designsEl.textContent = ds;

  const priceGroupEl = document.getElementById("ov-val-price-group");
  if (priceGroupEl) priceGroupEl.textContent = (client && client.price_group_name) || "SDT";

  const templateEl = document.getElementById("ov-val-template");
  if (templateEl) templateEl.textContent = "Standard Template";

  const notes = (dcFull.header.notes || "").trim();
  const notesEl = document.getElementById("ov-notes-content");
  if (notesEl) notesEl.textContent = notes || "None";

  // Convert button state
  const isConv = (dcFull.header.status || "").toLowerCase().includes("converted") || (dcFull.header.status || "").toLowerCase().includes("billed");
  const convBtn = document.getElementById("ov-btn-convert");
  if (convBtn) {
    convBtn.disabled = isConv;
    convBtn.style.opacity = isConv ? "0.5" : "1";
    convBtn.title = isConv ? "Already converted into invoice" : "Convert to Invoice";
  }

  // Set default zoom level to 40% (matching V30 Pure Specification)
  ovScaleFactor = 0.40;
  applyOvZoom();

  // Populate Artwork Design Thumbnails
  populateOverviewThumbnails(dcFull.items);

  // Render Live A5 Preview Sheet
  renderLiveA5Sheet(dcFull, client, isTax);
}

function viewChallan(id) {
  showDeliveryOverview(id);
}

function closeDeliveryOverview() {
  const listV = document.getElementById("view-deliveries-list");
  const ovV = document.getElementById("view-delivery-overview");
  if (ovV) ovV.style.display = "none";
  if (listV) listV.style.display = "flex";
  loadChallansList();
}

function populateOverviewThumbnails(items) {
  const container = document.getElementById("ov-thumb-container");
  const countLabel = document.getElementById("ov-thumb-count");
  if (!container) return;

  const attached = resolveDisplayDesignNames(items).filter(it => it.design_image_path && String(it.design_image_path).trim());
  if (countLabel) {
    countLabel.textContent = `(${attached.length} attached)`;
  }

  if (attached.length === 0) {
    container.innerHTML = `<div style="color: #94A3B8; font-size: 13px; font-style: italic; width: 100%; text-align: center; padding: 20px 0;">No artwork designs attached to this delivery.</div>`;
    return;
  }

  container.innerHTML = attached.map((it, idx) => {
    const rawPath = String(it.design_image_path).trim();
    const assetSrc = getAssetUrl(rawPath);
    const fn = it.effective_file_name || it.file_name || `Item #${it.item_order || 1}`;
    const safeRaw = encodeURIComponent(rawPath);
    return `
      <div class="ov-thumb-item" onclick="openArtworkPreviewModal(decodeURIComponent('${safeRaw}'), '${escapeHtml(fn).replace(/'/g, "\\'")}')" title="${escapeHtml(fn)}">
        <div class="ov-thumb-img-box">
          <img id="ov-thumb-img-${idx}" src="${assetSrc}" alt="${escapeHtml(fn)}" data-raw="${safeRaw}">
        </div>
        <div class="ov-thumb-caption">${escapeHtml(fn)}</div>
      </div>
    `;
  }).join("");

  if (window.__TAURI__) {
    attached.forEach((it, idx) => {
      const rawPath = String(it.design_image_path).trim();
      invokeTauri("get_image_base64", { path: rawPath })
        .then(b64 => {
          const imgEl = document.getElementById(`ov-thumb-img-${idx}`);
          if (imgEl && b64) imgEl.src = b64;
        })
        .catch(() => { });
    });
  }
}

const ovDeliveryPreviewCache = new Map();

async function renderLiveA5Sheet(dcFull, client, isTax) {
  const sheet = document.getElementById("ov-a5-sheet");
  if (!sheet) return;

  const header = dcFull.header;
  const items = dcFull.items || [];
  const dcId = header?.id;

  if (dcId && ovDeliveryPreviewCache.has(dcId)) {
    sheet.innerHTML = `<img src="${ovDeliveryPreviewCache.get(dcId)}" style="width: 100%; height: 100%; object-fit: fill; display: block;" alt="Delivery Preview">`;
    return;
  }

  if (window.__TAURI__ && dcId) {
    sheet.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;font-size:14px;">Loading Delivery preview...</div>`;
    try {
      const resStr = await invokeTauri("get_delivery_pdf_preview", { dcId: parseInt(dcId, 10) });
      const res = typeof resStr === "string" ? JSON.parse(resStr) : resStr;
      if (res && res.success && res.pages && res.pages.length > 0) {
        ovDeliveryPreviewCache.set(dcId, res.pages[0]);
        sheet.innerHTML = `<img src="${res.pages[0]}" style="width: 100%; height: 100%; object-fit: fill; display: block;" alt="Delivery Preview">`;
        return;
      }
    } catch (e) {
      console.warn("Delivery PDF preview error:", e);
    }
  }

  const clientName = header.client_name || "—";
  const dcNo = header.dc_no || "—";
  const docTypeLabel = "Delivery Challan";

  // Date formatted DD-MM-YY (e.g. 05-11-26)
  let a5Date = "";
  if (header.date) {
    const parts = String(header.date).split("-");
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        a5Date = `${parts[2]}-${parts[1]}-${parts[0].slice(-2)}`;
      } else if (parts[2].length === 4) {
        a5Date = `${parts[0]}-${parts[1]}-${parts[2].slice(-2)}`;
      }
    }
  }
  if (!a5Date) a5Date = formatDeliveryDate(header.date);

  const city = (client && client.city) ? client.city : "TIRUPUR";
  const state = (client && client.state) ? client.state : "TN (33)";
  const clientCityState = `${city}, ${state}`;

  let totalCols = header.total_colors;
  if (!totalCols || totalCols === 0) {
    totalCols = items.reduce((acc, it) => acc + (parseInt(it.color, 10) || 0), 0);
  }

  // Generate table rows
  const rowsHtml = items.map(it => `
    <tr>
      <td style="width: 46%; font-weight: 500;">${it.file_name || "—"}</td>
      <td style="width: 18%;">${it.details || "—"}</td>
      <td style="width: 14%;">${it.format_name || "—"}</td>
      <td style="width: 12%; text-align: center;">${it.size_w} X ${it.size_h}</td>
      <td style="width: 10%; text-align: center; font-weight: 600;">${it.color}</td>
    </tr>
  `).join("");

  // Blank filler rows so table neatly extends down to total line
  const fillerCount = Math.max(0, 10 - items.length);
  let fillerHtml = "";
  for (let i = 0; i < fillerCount; i++) {
    fillerHtml += `
      <tr>
        <td style="width: 46%;">&nbsp;</td>
        <td style="width: 18%;">&nbsp;</td>
        <td style="width: 14%;">&nbsp;</td>
        <td style="width: 12%;">&nbsp;</td>
        <td style="width: 10%;">&nbsp;</td>
      </tr>
    `;
  }

  const notes = (header.notes || "").trim();

  sheet.innerHTML = `
    <div class="a5-outer-frame">
      <!-- Top Header Row -->
      <div class="a5-hdr-grid">
        <div class="a5-logo-cell">
          <svg viewBox="0 0 64 64" class="a5-logo-img">
            <rect width="64" height="64" rx="10" fill="#0F172A"/>
            <path d="M16 48L32 16L48 48H38L32 34L26 48H16Z" fill="#5051F9"/>
            <circle cx="32" cy="22" r="5" fill="#38BDF8"/>
          </svg>
          <div class="a5-company-title">GARVI SCREEN PRINTING</div>
        </div>
        <div class="a5-company-cell">
          <div style="font-weight: 700;">42, ARULJOTHI NAGAR</div>
          <div>NEAR RTO GROUND, TIRUPUR</div>
          <div>9791266666</div>
          <div>thepreethiarts@gmail.com</div>
        </div>
        <div class="a5-invoice-type-cell">
          <div class="a5-doc-type-title">${docTypeLabel}</div>
          <div>
            <div class="a5-meta-line"><span>No :</span> <strong style="font-size: 11px;">${dcNo}</strong></div>
            <div class="a5-meta-line"><span>Date :</span> <span>${a5Date}</span></div>
          </div>
        </div>
      </div>

      <!-- Client Details Row -->
      <div class="a5-client-row">
        <div class="a5-client-label">To :</div>
        <div class="a5-client-name">${clientName}</div>
        <div class="a5-client-city">${clientCityState}</div>
      </div>

      <!-- Items Table -->
      <div class="a5-table-wrap">
        <table class="a5-table">
          <thead>
            <tr>
              <th style="width: 46%;">File Name</th>
              <th style="width: 18%;">Details</th>
              <th style="width: 14%;">Format</th>
              <th style="width: 12%; text-align: center;">Size</th>
              <th style="width: 10%; text-align: center;">Col</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            ${fillerHtml}
          </tbody>
        </table>
      </div>

      <!-- Total Row -->
      <div class="a5-total-row">
        <span style="margin-right: 38px;">Total</span>
        <span style="min-width: 28px; text-align: center;">${totalCols}</span>
      </div>

      <!-- Signatures & Notes Footer -->
      <div class="a5-footer-grid">
        <div>
          <div style="font-weight: 600;">Receiver's Signature</div>
          <div class="a5-notes-note">${notes}</div>
        </div>
        <div style="text-align: right;">
          <div style="font-weight: 600;">For GARVI SCREEN PRINTING</div>
        </div>
      </div>

      <!-- Bottom Software Credit Line -->
      <div class="a5-dev-credit">Invoice Software Developed by Garvi Infotech, Ph: 97912 66686</div>
    </div>
  `;
}

function ovZoomIn() {
  ovScaleFactor = Math.min(1.20, Math.round((ovScaleFactor * 1.15) * 100) / 100);
  applyOvZoom();
}

function ovZoomOut() {
  ovScaleFactor = Math.max(0.15, Math.round((ovScaleFactor * 0.85) * 100) / 100);
  applyOvZoom();
}

function ovZoomFit() {
  const viewport = document.getElementById("ov-preview-viewport");
  if (viewport) {
    const vpWidth = (viewport.clientWidth || 560) - 32;
    ovScaleFactor = Math.round(((vpWidth * 0.94) / 1258.6) * 100) / 100;
    applyOvZoom();
  }
}

function applyOvZoom() {
  const sheet = document.getElementById("ov-a5-sheet");
  const label = document.getElementById("ov-zoom-val");
  const w = Math.round(1258.6 * ovScaleFactor);
  const h = Math.round(1785.8 * ovScaleFactor);
  if (sheet) {
    sheet.style.width = `${w}px`;
    sheet.style.height = `${h}px`;
    sheet.style.minWidth = `${w}px`;
    sheet.style.minHeight = `${h}px`;
  }
  if (label) {
    label.textContent = `${Math.round(ovScaleFactor * 100)}%`;
  }
}

function ovEditDelivery() {
  if (!currentOverviewDcId) return;
  const id = currentOverviewDcId;
  closeDeliveryOverview();
  loadDeliveryIntoForm(id);
}

function ovConvertDelivery() {
  if (!currentOverviewDcId || !currentOverviewDcData) return;
  const h = currentOverviewDcData.header;
  const isConv = (h.status || "").toLowerCase().includes("converted") || (h.status || "").toLowerCase().includes("billed") || h.converted_invoice_no;
  if (isConv) {
    const invNo = h.converted_invoice_no || "";
    showAppMessageBox("Preethi Arts", `Warning: Delivery Challan #${h.dc_no} is already converted into an Invoice${invNo ? ' (Invoice #' + invNo + ')' : ''}!\n\nIt cannot be converted again.`);
    return;
  }
  closeDeliveryOverview();
  convertDeliveryToInvoice(currentOverviewDcId);
}

function ovSendDelivery() {
  if (!currentOverviewDcData) return;
  const h = currentOverviewDcData.header;
  showFloatingToast(`Delivery Challan #${h.dc_no} ready to share with ${h.client_name}`);
}

function ovPrintDelivery() {
  if (!currentOverviewDcId) return;
  printDeliveryChallan(currentOverviewDcId);
}

function ovPdfDelivery() {
  if (!currentOverviewDcId) return;
  exportDeliveryPdf(currentOverviewDcId);
}

function ovDesignsDelivery() {
  const dcId = currentOverviewDcId || (currentOverviewDcData && currentOverviewDcData.header && currentOverviewDcData.header.id);
  if (dcId) {
    openDesignAttachment("Delivery", dcId, "delivery_overview");
  } else {
    switchTab("designs");
  }
}

function openArtworkPreviewModal(imagePath, fileName) {
  const img = document.getElementById("art-prev-modal-img");
  const title = document.getElementById("art-prev-modal-title");
  const caption = document.getElementById("art-prev-modal-caption");

  if (title) title.textContent = `Artwork Preview — ${fileName || "Design"}`;
  if (caption) caption.textContent = `${fileName || "Design"}`;

  if (img) {
    if (!imagePath) {
      img.src = "";
    } else if (imagePath.startsWith("data:")) {
      img.src = imagePath;
    } else if (window.__TAURI__) {
      invokeTauri("get_image_base64", { path: imagePath })
        .then(b64 => { if (b64) img.src = b64; else img.src = getAssetUrl(imagePath); })
        .catch(() => { img.src = getAssetUrl(imagePath); });
    } else {
      img.src = getAssetUrl(imagePath);
    }
  }

  openModal("modal-artwork-preview");
}

async function loadDeliveryIntoForm(id) {
  const listV = document.getElementById("view-deliveries-list");
  const newV = document.getElementById("view-new-delivery");
  const ovV = document.getElementById("view-delivery-overview");
  if (listV) listV.style.display = "none";
  if (ovV) ovV.style.display = "none";
  if (newV) newV.style.display = "flex";

  window.currentEditingDcId = id;
  const titleEl = document.getElementById("nd-view-title");
  if (titleEl) titleEl.textContent = "Edit Delivery";

  let dcFull = (currentOverviewDcData && currentOverviewDcData.header.id === id) ? currentOverviewDcData : null;
  if (!dcFull && window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    try {
      dcFull = await invokeTauri("get_challan_by_id", { id });
    } catch (e) {
      console.warn("loadDeliveryIntoForm Tauri error:", e);
    }
  }
  if (!dcFull && window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
    const d = window.DB_DATA.deliveries.find(x => x.id === id);
    if (d) {
      const items = (window.DB_DATA.delivery_items || []).filter(it => it.dc_id === id);
      dcFull = { header: d, items: items };
    }
  }

  if (!dcFull) return;

  const header = dcFull.header;
  const clientSel = document.getElementById("nd-client-select");
  if (clientSel) {
    clientSel.value = header.client_name || "";
    await onNewDeliveryClientChanged(header.client_name || "");
  }

  const dcNoInput = document.getElementById("nd-delno-input");
  if (dcNoInput) dcNoInput.value = header.dc_no || "";

  const dateInput = document.getElementById("nd-date-input");
  if (dateInput) dateInput.value = formatDeliveryDate(header.date);

  const notesInput = document.getElementById("nd-notes");
  if (notesInput) notesInput.value = header.notes || "";

  const discountInput = document.getElementById("nd-discount");
  if (discountInput) discountInput.value = Math.abs(header.adjustment || 0);

  // Clear existing rows and load items
  const tbody = document.getElementById("nd-items-tbody");
  if (tbody) tbody.innerHTML = "";

  if (dcFull.items && dcFull.items.length > 0) {
    dcFull.items.forEach(it => {
      addNewDeliveryItemRow({
        file_name: it.file_name || "",
        details: it.details || "",
        format: it.format_name || "A4",
        size_w: it.size_w !== undefined ? it.size_w : 1.0,
        size_h: it.size_h !== undefined ? it.size_h : 1.0,
        color: it.color || 1,
        rate: it.rate || 0,
        film_charge: it.film_charge || 0,
        amount: it.amount || 0,
        design_image_path: it.design_image_path || ""
      });
    });
  } else {
    addNewDeliveryItemRow();
  }

  recalculateNewDeliverySummary();
  syncEntryItemsLockState("nd");
  showFloatingToast(`Editing Delivery Challan #${header.dc_no}`);
}

// ==========================================
// NEW DELIVERY PAGE CONTROLLER (V3.0 MATCHING SPECIFICATION)
// ==========================================
const PASTEL_PALETTE = [
  ["#EEF2FF", "#4338CA"], // Indigo
  ["#EDE9FE", "#6D28D9"], // Purple
  ["#E0F2FE", "#0284C7"], // Sky
  ["#DCFCE7", "#15803D"], // Green
  ["#FEF3C7", "#D97706"], // Amber
  ["#FCE7F3", "#BE185D"], // Pink
  ["#F3E8FF", "#7E22CE"], // Fuchsia
];

const DETAILS_LIST = [
  "Front", "Back", "Left Chest", "Right Chest", "Pocket", "Left Sleeve", "Right Sleeve",
  "Collar", "All Over (AOP)", "Tag / Neck Label", "Pocket + Back", "Front + Back"
];

const FIXED_SIZE_FORMATS = ["A3", "A4", "Minimum", "D.Charge", "Screen Charge"];
const AREA_BASED_FORMATS = ["Area Print", "Plotter", "Positive", "Clear Film", "Gloss"];

const FORMAT_ALIASES = {
  "A3": ["a3"],
  "A4": ["a4"],
  "Plotter": ["pl", "plotter", "plot", "ploter", "plt", "plotr"],
  "Positive": ["ps", "pos", "positive", "posi", "positiv"],
  "Minimum": ["min", "mini", "minimum", "mi"],
  "Clear Film": ["clear", "cl", "cclear", "clearfilm", "film", "clr", "clear film"],
  "Sub": ["sub"],
  "D.Charge": ["design charge", "d charge", "dcharge", "dch", "d.charge", "dc"],
  "Digital File": ["digital", "digit", "digi", "digital file", "df"],
  "Gloss": ["gl", "gloss"]
};

const DETAILS_ALIASES = {
  "Chest": ["chest", "ch"],
  "Front": ["front", "fr", "fn"],
  "Back": ["back", "bk", "ba"],
  "Aop": ["aop", "all over print", "allover"],
  "Sleeve": ["sleeve", "sl", "slv"],
  "Pocket": ["pocket", "pk", "pkt"],
  "Top": ["top"],
  "Bottom": ["bottom", "btm", "bot"],
  "Resize": ["resize", "rs", "res"],
  "Reprint": ["reprint", "rp"],
  "Rework": ["rework", "rw"],
  "Steps": ["steps", "step", "st"],
  "All sets": ["all sets", "allsets", "sets", "all set"],
  "Sticker": ["sticker", "stk"]
};

function getClientInitials(name) {
  if (!name) return "CL";
  const words = name.replace(/[.-]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

// ==========================================
// ROBUST CLIENT & FORMAT HELPERS
// ==========================================
function getClientNameString(c) {
  if (!c) return "";
  if (typeof c === "string") return c.trim();
  return (c.client_name || c.name || "").trim();
}

function isClientActive6Months(c) {
  if (!c || typeof c !== "object") return true;
  if (typeof c.is_old === "boolean") return !c.is_old;
  const d = parseItemDate(c.last_activity_date || c.created_at);
  if (!d) return true;
  const cutoff = getGlobalAppDate();
  cutoff.setDate(cutoff.getDate() - 180);
  return d >= cutoff;
}

function getAllClientNames() {
  let rawObjs = [];
  if (Array.isArray(allLoadedClients) && allLoadedClients.length > 0) {
    rawObjs = allLoadedClients;
  } else if (window.DB_DATA && Array.isArray(window.DB_DATA.clients_detailed) && window.DB_DATA.clients_detailed.length > 0) {
    rawObjs = window.DB_DATA.clients_detailed;
  } else if (window.DB_DATA && Array.isArray(window.DB_DATA.clients)) {
    rawObjs = window.DB_DATA.clients.map(c => typeof c === "string" ? { client_name: c } : c);
  }

  const clientMap = new Map();
  for (const c of rawObjs) {
    const name = getClientNameString(c);
    if (!name) continue;
    const key = name.toLowerCase();
    const active = isClientActive6Months(c);
    if (!clientMap.has(key)) {
      clientMap.set(key, { name, active });
    } else if (active) {
      clientMap.get(key).active = true;
    }
  }

  return Array.from(clientMap.values())
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    })
    .map(item => item.name);
}

function getClientObject(clientName) {
  if (!clientName) return null;
  const target = String(clientName).trim().toLowerCase();
  if (Array.isArray(allLoadedClients) && allLoadedClients.length > 0) {
    const found = allLoadedClients.find(c => c && (c.client_name || "").trim().toLowerCase() === target);
    if (found) return found;
  }
  if (window.DB_DATA && Array.isArray(window.DB_DATA.clients_detailed)) {
    const found = window.DB_DATA.clients_detailed.find(c => c && (c.client_name || "").trim().toLowerCase() === target);
    if (found) return found;
  }
  if (window.DB_DATA && Array.isArray(window.DB_DATA.clients)) {
    const found = window.DB_DATA.clients.find(c => {
      const name = getClientNameString(c);
      return name.trim().toLowerCase() === target;
    });
    if (found) {
      return typeof found === "string" ? { client_name: found, gstn: "Non GST", is_gst: 0 } : found;
    }
  }
  return null;
}

function isClientTaxPayer(client) {
  if (!client) return false;
  // 1. Explicit boolean or integer is_gst (1 or true)
  if (client.is_gst === 1 || client.is_gst === true || client.is_gst === "1") return true;

  // 2. GSTIN check: must not be empty or 'Non GST' or 'none' or '-', and must have valid length >= 10
  const rawGstn = (client.gstn || "").trim();
  const isNonGstWord = !rawGstn || ["non gst", "nongst", "non-gst", "none", "null", "-", "no", "not applicable"].includes(rawGstn.toLowerCase());
  if (!isNonGstWord && rawGstn.length >= 10) return true;

  // 3. Tax Type check (must NOT be 'non gst' or 'non tax')
  const rawTaxType = (client.tax_type || "").trim().toLowerCase();
  if (rawTaxType === "gst" || rawTaxType === "tax" || rawTaxType === "tax invoice") return true;
  if (rawTaxType.includes("gst") && !rawTaxType.includes("non")) return true;
  if (rawTaxType.includes("tax") && !rawTaxType.includes("non")) return true;

  // 4. Client Type check
  const rawClientType = (client.client_type || "").trim().toLowerCase();
  if (rawClientType.includes("tax") && !rawClientType.includes("non")) return true;
  if (rawClientType.includes("gst") && !rawClientType.includes("non")) return true;

  return false;
}
window.isClientTaxPayer = isClientTaxPayer;

function populateClientDropdown(selectId, selectedValue = "") {
  const sel = document.getElementById(selectId);
  if (!sel) return;

  const uniqueNames = getAllClientNames();
  sel.innerHTML = '<option value="">Select Client...</option>' +
    uniqueNames.map(name => `<option value="${escapeHtml(name)}" ${selectedValue === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join("");

  if (selectedValue) sel.value = selectedValue;
}

function getFormatNameString(f) {
  if (!f) return "";
  return (f.name || f.format_name || "").trim();
}

const DEFAULT_PRODUCT_FORMATS = [
  { id: 1, name: "Manual Print", format_name: "Manual Print", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 2, name: "Auto Print", format_name: "Auto Print", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 3, name: "Plastisol", format_name: "Plastisol", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 4, name: "Water-Based", format_name: "Water-Based", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 5, name: "Discharge", format_name: "Discharge", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 6, name: "Puff Print", format_name: "Puff Print", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 7, name: "Foil / Glitter", format_name: "Foil / Glitter", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 8, name: "High Density", format_name: "High Density", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 9, name: "Screen Charge", format_name: "Screen Charge", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 },
  { id: 10, name: "Area Print", format_name: "Area Print", default_rate: 0.0, minimum_charge: 0.0, film_charge: 0.0 }
];

function getAllProductFormats() {
  if (Array.isArray(window.loadedProductFormats) && window.loadedProductFormats.length > 0) {
    return window.loadedProductFormats;
  }
  if (window.DB_DATA && Array.isArray(window.DB_DATA.formats) && window.DB_DATA.formats.length > 0) {
    return window.DB_DATA.formats;
  }
  return DEFAULT_PRODUCT_FORMATS;
}

function getFormatObject(fmtName) {
  if (!fmtName) return null;
  const target = String(fmtName).trim().toLowerCase();
  const formats = getAllProductFormats();
  return formats.find(f => getFormatNameString(f).trim().toLowerCase() === target) || null;
}

function getFormatOptionsHtml(selectedVal = "") {
  const formats = getAllProductFormats();
  const selLower = (selectedVal || "").trim().toLowerCase();
  return formats.map(f => {
    const fName = getFormatNameString(f);
    if (!fName) return "";
    const isSel = selLower && fName.toLowerCase() === selLower;
    return `<option value="${escapeHtml(fName)}" ${isSel ? 'selected' : ''}>${escapeHtml(fName)}</option>`;
  }).filter(Boolean).join("");
}

async function preloadEssentialData() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      const [fmts, cls, users, activeU, profs] = await Promise.all([
        invokeTauri("list_formats").catch(() => []),
        invokeTauri("list_clients_detailed").catch(() => []),
        invokeTauri("list_users").catch(() => []),
        invokeTauri("get_active_user").catch(() => null),
        invokeTauri("get_company_profiles").catch(() => [])
      ]);
      if (Array.isArray(fmts)) {
        window.loadedProductFormats = fmts.map(f => ({
          ...f,
          name: f.name || f.format_name,
          format_name: f.name || f.format_name
        }));
      }
      if (Array.isArray(cls)) {
        allLoadedClients = cls;
      }
      if (Array.isArray(users)) {
        currentUsersList = users;
      }
      if (Array.isArray(profs) && profs.length) {
        currentCompanyProfilesList = profs;
      }
      currentActiveUser = activeU || (currentUsersList && currentUsersList[0]) || {
        username: "ravikumar",
        realname: "Ravi Kumar",
        role: "Admin",
        email: "-",
        picture: ""
      };
      if (typeof refreshUserProfileUI === "function") refreshUserProfileUI();
      if (typeof refreshTopHeaderBrand === "function") refreshTopHeaderBrand();
    } catch (e) {
      console.warn("Preload error:", e);
    }
    // Refresh client dropdowns if open
    ["nd-client-select", "ni-client-select", "np-client-select"].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.options.length <= 1) {
        populateClientDropdown(id, el.value);
      }
    });
    return;
  }

  // Also normalize DB_DATA if present
  if (window.DB_DATA) {
    if (Array.isArray(window.DB_DATA.formats)) {
      window.DB_DATA.formats.forEach(f => {
        if (!f.name && f.format_name) f.name = f.format_name;
        if (!f.format_name && f.name) f.format_name = f.name;
      });
      if (!window.loadedProductFormats || window.loadedProductFormats.length === 0) {
        window.loadedProductFormats = window.DB_DATA.formats;
      }
    }
    if (Array.isArray(window.DB_DATA.clients_detailed) && (!allLoadedClients || allLoadedClients.length === 0)) {
      allLoadedClients = window.DB_DATA.clients_detailed;
    }
  }

  // Refresh client dropdowns if open
  ["nd-client-select", "ni-client-select", "np-client-select"].forEach(id => {
    const el = document.getElementById(id);
    if (el && el.options.length <= 1) {
      populateClientDropdown(id, el.value);
    }
  });
}

function showNewDeliveryView(editId = null) {
  const listV = document.getElementById("view-deliveries-list");
  const newV = document.getElementById("view-new-delivery");
  const ovV = document.getElementById("view-delivery-overview");
  if (listV) listV.style.display = "none";
  if (ovV) ovV.style.display = "none";
  if (newV) newV.style.display = "flex";

  if (editId) {
    loadDeliveryIntoForm(editId);
  } else {
    window.currentEditingDcId = null;
    initNewDeliveryForm();
  }
}

const pendingGarviCleanupPaths = new Set();

function trackGarviStagingForCleanup(rawPath) {
  const s = String(rawPath || "").trim();
  if (!s) return;
  const low = s.toLowerCase();
  if (low.includes("garvi assistant") && low.includes("invoice_images")) {
    pendingGarviCleanupPaths.add(s);
  }
}

function flushPendingGarviCleanup() {
  if (pendingGarviCleanupPaths.size === 0) return;
  const paths = Array.from(pendingGarviCleanupPaths);
  pendingGarviCleanupPaths.clear();
  if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    invokeTauri("cleanup_garvi_staging_files", { paths }).catch(() => {});
  }
}

function computeJsDesignStatus(rows) {
  let neededCount = 0;
  let neededAttached = 0;
  let totalAttached = 0;
  for (const r of (rows || [])) {
    const hasFn = !!String(r.file_name || "").trim();
    const hasDet = !!String(r.details || "").trim();
    const hasImg = !!String(r.design_image_path || "").trim();
    if (hasImg) totalAttached += 1;
    if (hasFn || hasDet) {
      neededCount += 1;
      if (hasImg) neededAttached += 1;
    }
  }
  if (totalAttached === 0) return "Not Attached";
  if (neededAttached >= neededCount) return "Attached";
  return "Partial";
}

function closeNewDeliveryView() {
  const listV = document.getElementById("view-deliveries-list");
  const newV = document.getElementById("view-new-delivery");
  const ovV = document.getElementById("view-delivery-overview");
  if (newV) newV.style.display = "none";
  if (ovV) ovV.style.display = "none";
  if (listV) listV.style.display = "flex";
  window.currentEditingDcId = null;
  initNewDeliveryForm();
  flushPendingGarviCleanup();
  loadChallansList();
  loadDashboard();
}

async function openNewChallanModal() {
  showNewDeliveryView();
}

function truncateText(str, max = 15) {
  if (!str) return "";
  return str.length > max ? str.substring(0, max) + "…" : str;
}

async function renderRecentClientsQuickSelection() {
  const container = document.getElementById("nd-recent-clients-list");
  if (!container) return;

  let deliveries = Array.isArray(window.dcAllCachedList) && window.dcAllCachedList.length
    ? window.dcAllCachedList
    : ((window.DB_DATA && window.DB_DATA.deliveries) ? window.DB_DATA.deliveries : []);

  if (deliveries.length === 0 && window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    try {
      const dbList = await invokeTauri("list_challans", { search: "", status: "All", limit: 30 });
      if (Array.isArray(dbList) && dbList.length) {
        deliveries = dbList;
        window.dcAllCachedList = dbList;
      }
    } catch (_) {}
  }

  const recentNames = [];
  for (const d of deliveries) {
    const cn = String(d.client_name || "").trim();
    if (cn && !recentNames.includes(cn)) {
      recentNames.push(cn);
      if (recentNames.length >= 7) break;
    }
  }

  // If fewer than 7, fill from clients list
  if (recentNames.length < 7) {
    const allNames = getAllClientNames();
    for (const name of allNames) {
      if (name && !recentNames.includes(name)) {
        recentNames.push(name);
        if (recentNames.length >= 7) break;
      }
    }
  }

  container.innerHTML = recentNames.map((name, idx) => {
    const [bg, col] = PASTEL_PALETTE[idx % PASTEL_PALETTE.length];
    const initials = getClientInitials(name);
    return `
      <div class="recent-client-item" data-client-name="${escapeHtml(name)}" onclick="selectNewDeliveryClient(this.dataset.clientName)" title="${escapeHtml(name)}">
        <div class="recent-client-avatar" style="background-color: ${bg}; color: ${col};">
          ${initials}
        </div>
        <div class="recent-client-name">${escapeHtml(name)}</div>
      </div>
    `;
  }).join("");
}

// ==========================================
// ENTRY LOCKING & ROW COMPLETENESS HELPERS
// ==========================================
function syncEntryItemsLockState(prefix) {
  const sel = document.getElementById(`${prefix}-client-select`);
  const hasClient = !!(sel && String(sel.value || "").trim());
  const card = document.getElementById(`${prefix}-card-items`);
  const tbody = document.getElementById(`${prefix}-items-tbody`);

  if (card) {
    card.classList.toggle("nd-items-locked", !hasClient);
  }
  if (tbody) {
    Array.from(tbody.rows).forEach((row) => {
      const fmtSel = row.querySelector(".nd-cell-fmt");
      const fmtVal = fmtSel ? String(fmtSel.value || "").trim() : "";
      const isFixed = FIXED_SIZE_FORMATS.includes(fmtVal);
      row.querySelectorAll(".nd-cell-fn, .nd-cell-det, .nd-cell-fmt, .nd-cell-col, .btn-item-art, .btn-item-del").forEach((el) => {
        el.disabled = !hasClient;
      });
      const wEl = row.querySelector(".nd-cell-w");
      const hEl = row.querySelector(".nd-cell-h");
      if (wEl) wEl.disabled = !hasClient || isFixed;
      if (hEl) hEl.disabled = !hasClient || isFixed;
    });
  }
}

function findIncompleteItemRow(tbody) {
  if (!tbody) return null;
  const rows = Array.from(tbody.rows || []);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const fnEl = row.querySelector(".nd-cell-fn");
    const detEl = row.querySelector(".nd-cell-det");
    const fmtEl = row.querySelector(".nd-cell-fmt");
    const wEl = row.querySelector(".nd-cell-w");
    const hEl = row.querySelector(".nd-cell-h");
    const colEl = row.querySelector(".nd-cell-col");

    const fn = (fnEl?.value || "").trim();
    const det = (detEl?.value || "").trim();
    const fmt = (fmtEl?.value || "").trim();
    const wRaw = (wEl?.value || "").trim();
    const hRaw = (hEl?.value || "").trim();
    const colRaw = (colEl?.value || "").trim();

    const isCompletelyBlank = !fn && !det && !fmt && !wRaw && !hRaw && !colRaw;
    if (isCompletelyBlank) continue;

    const missingLabels = [];
    let firstMissingEl = null;

    if (!fmt) {
      missingLabels.push("Format");
      if (!firstMissingEl) firstMissingEl = fmtEl;
    }
    const wNum = parseFloat(wRaw);
    if (!wRaw || isNaN(wNum) || wNum <= 0) {
      missingLabels.push("Size (W)");
      if (!firstMissingEl) firstMissingEl = wEl;
    }
    const hNum = parseFloat(hRaw);
    if (!hRaw || isNaN(hNum) || hNum <= 0) {
      missingLabels.push("Size (H)");
      if (!firstMissingEl) firstMissingEl = hEl;
    }
    const colNum = parseInt(colRaw, 10);
    if (!colRaw || isNaN(colNum) || colNum <= 0) {
      missingLabels.push("Colour");
      if (!firstMissingEl) firstMissingEl = colEl;
    }

    if (missingLabels.length > 0) {
      return {
        row,
        rowNum: i + 1,
        missingLabels,
        firstMissingEl
      };
    }
  }
  return null;
}

function warnIncompleteItemRow(incomplete) {
  if (!incomplete) return;
  showAppMessageBox(
    "Incomplete Item Row",
    `Row ${incomplete.rowNum} is incomplete (missing: ${incomplete.missingLabels.join(", ")}).\n\nPlease complete the row or delete the row before adding a new item.`,
    () => {
      if (incomplete.firstMissingEl && !incomplete.firstMissingEl.disabled) {
        setTimeout(() => {
          incomplete.firstMissingEl.focus();
          if (typeof incomplete.firstMissingEl.select === "function") incomplete.firstMissingEl.select();
        }, 20);
      }
    }
  );
}

function initNewDeliveryForm() {
  window.currentEditingDcId = null;
  const titleEl = document.getElementById("nd-view-title");
  if (titleEl) titleEl.textContent = "New Delivery";

  // Populate client dropdown dynamically
  populateClientDropdown("nd-client-select");
  const sel = document.getElementById("nd-client-select");
  if (sel) sel.value = "";

  // Render recent clients avatar pills dynamically
  renderRecentClientsQuickSelection();

  // Reset date to Global App Date formatted DD-MM-YYYY
  const now = getGlobalAppDate();
  const dStr = String(now.getDate()).padStart(2, '0') + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + now.getFullYear();
  const dateInput = document.getElementById("nd-date-input");
  if (dateInput) dateInput.value = dStr;

  // Reset Delivery Number and GSTN
  const delnoInput = document.getElementById("nd-delno-input");
  if (delnoInput) {
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      invokeTauri("get_next_dc_number", { dc_type: "REGULAR" }).then(num => {
        if (num && !window.currentEditingDcId) delnoInput.value = num;
      }).catch(e => console.warn(e));
    } else if (window.DB_DATA) {
      delnoInput.value = window.DB_DATA.next_dc_regular ? String(window.DB_DATA.next_dc_regular) : "51392";
    }
  }
  const gstnInput = document.getElementById("nd-gstn-input");
  if (gstnInput) gstnInput.value = "Non GST";

  // GST Slab dropdown disabled initially
  const gstSlab = document.getElementById("nd-gst-slab");
  if (gstSlab) {
    gstSlab.value = "Non GST";
    gstSlab.disabled = true;
  }

  // Disable AI Fast Entry until client is selected
  const aiInput = document.getElementById("nd-ai-input");
  const aiAddBtn = document.getElementById("btn-nd-ai-add");
  if (aiInput) {
    aiInput.value = "";
    aiInput.disabled = true;
    aiInput.placeholder = "Select a Client Name above to enable item entry...";
  }
  if (aiAddBtn) {
    aiAddBtn.disabled = true;
  }

  // Reset items table to 1 row
  const tbody = document.getElementById("nd-items-tbody");
  if (tbody) {
    tbody.innerHTML = "";
    addNewDeliveryItemRow();
  }

  // Reset notes and discount
  const notesInput = document.getElementById("nd-notes");
  if (notesInput) notesInput.value = "";
  const discInput = document.getElementById("nd-discount");
  if (discInput) discInput.value = "0.00";

  // Reset Delivery Details expansion state to expanded
  ndDetailsCollapsed = false;
  const detBody = document.getElementById("nd-details-body");
  const detBar = document.getElementById("nd-details-collapsed-bar");
  const detTxt = document.getElementById("txt-toggle-nd-details");
  const detBtn = document.getElementById("btn-toggle-nd-details");
  if (detBody) detBody.style.display = "block";
  if (detBar) detBar.style.display = "none";
  if (detTxt) detTxt.textContent = "Shrink Details";
  if (detBtn) {
    const icon = detBtn.querySelector("svg");
    if (icon && icon.style) icon.style.transform = "rotate(0deg)";
  }

  // Reset Summary expansion state to expanded
  ndSummaryCollapsed = false;
  const sumBody = document.getElementById("nd-summary-body");
  const sumBar = document.getElementById("nd-summary-collapsed-bar");
  const sumTxt = document.getElementById("txt-toggle-nd-summary");
  const sumBtn = document.getElementById("btn-toggle-nd-summary");
  if (sumBody) sumBody.style.display = "block";
  if (sumBar) sumBar.style.display = "none";
  if (sumTxt) sumTxt.textContent = "Collapse Summary";
  if (sumBtn) {
    const icon = sumBtn.querySelector("svg");
    if (icon && icon.style) icon.style.transform = "rotate(0deg)";
  }

  recalculateNewDeliverySummary();
  updateCollapsedDetailsLabels();
  syncEntryItemsLockState("nd");
}

async function selectNewDeliveryClient(clientName) {
  const sel = document.getElementById("nd-client-select");
  if (!sel) return;
  const targetName = String(clientName || "").trim();
  if (!targetName) return;
  if (sel.options.length <= 1) {
    populateClientDropdown("nd-client-select", targetName);
  }
  let matched = Array.from(sel.options).find(o => o.value.trim().toLowerCase() === targetName.toLowerCase());
  if (!matched) {
    const opt = document.createElement("option");
    opt.value = targetName;
    opt.textContent = targetName;
    sel.appendChild(opt);
    matched = opt;
  }
  sel.value = matched.value;
  await onNewDeliveryClientChanged(matched.value);
}

async function onNewDeliveryClientChanged(clientName) {
  const client = getClientObject(clientName);
  if (client && client.id) {
    await loadRatesForClient(client.id);
  }

  const isGst = isClientTaxPayer(client);
  const rawGstn = (client && client.gstn || "").trim();
  const isNonGstWord = !rawGstn || ["non gst", "nongst", "non-gst", "none", "null", "-"].includes(rawGstn.toLowerCase());
  const gstn = isGst && rawGstn && !isNonGstWord ? rawGstn : (isGst ? "GST Registered" : "Non GST");

  const gstnInput = document.getElementById("nd-gstn-input");
  if (gstnInput) gstnInput.value = isGst ? gstn : "Non GST";

  const delnoInput = document.getElementById("nd-delno-input");
  if (delnoInput && !window.currentEditingDcId) {
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      try {
        const num = await invokeTauri("get_next_dc_number", { dc_type: isGst ? "TAX" : "REGULAR", dcType: isGst ? "TAX" : "REGULAR" });
        if (num && !window.currentEditingDcId) delnoInput.value = String(num);
      } catch (e) {
        console.warn("Failed to get next DC number:", e);
      }
    } else if (window.DB_DATA) {
      delnoInput.value = isGst ? String(window.DB_DATA.next_dc_gst || "5461") : String(window.DB_DATA.next_dc_regular || "51393");
    }
  }

  // Update collapsed details labels immediately so DC No & GSTN are in sync
  updateCollapsedDetailsLabels();

  // Check any existing items for Garvi artwork matching
  const ndTbody = document.getElementById("nd-items-tbody");
  if (ndTbody) {
    Array.from(ndTbody.rows).forEach(r => checkGarviAutoAttach(r, false));
  }

  const gstSlab = document.getElementById("nd-gst-slab");
  if (gstSlab) {
    gstSlab.disabled = false;
  }

  // Point 3 & 13: Auto-shrink Delivery Details & enable AI Fast Entry when client is chosen
  const aiInput = document.getElementById("nd-ai-input");
  const aiAddBtn = document.getElementById("btn-nd-ai-add");
  const detBody = document.getElementById("nd-details-body");
  const detBar = document.getElementById("nd-details-collapsed-bar");
  const detTxt = document.getElementById("txt-toggle-nd-details");
  const detBtn = document.getElementById("btn-toggle-nd-details");

  if (clientName) {
    // Auto-shrink Delivery Details frame
    ndDetailsCollapsed = true;
    if (detBody) detBody.style.display = "none";
    if (detBar) detBar.style.display = "flex";
    if (detTxt) detTxt.textContent = "Expand Details";
    if (detBtn) {
      const icon = detBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(180deg)";
    }

    // Enable and display AI Fast Entry
    const aiBar = document.getElementById("nd-ai-bar");
    if (aiBar) aiBar.style.display = "flex";
    if (aiInput) {
      aiInput.disabled = false;
      aiInput.placeholder = "Enter short description";
    }
    if (aiAddBtn) {
      aiAddBtn.disabled = false;
    }

    // Point 8: Auto-shrink Billing Summary card to maximize table space
    ndSummaryCollapsed = true;
    const sumBody = document.getElementById("nd-summary-body");
    const sumBar = document.getElementById("nd-summary-collapsed-bar");
    const sumTxt = document.getElementById("txt-toggle-nd-summary");
    const sumBtn = document.getElementById("btn-toggle-nd-summary");
    if (sumBody) sumBody.style.display = "none";
    if (sumBar) sumBar.style.display = "flex";
    if (sumTxt) sumTxt.textContent = "Expand Summary";
    if (sumBtn) {
      const icon = sumBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(180deg)";
    }
  } else {
    // If client cleared, expand details and disable AI Fast Entry
    ndDetailsCollapsed = false;
    if (detBody) detBody.style.display = "block";
    if (detBar) detBar.style.display = "none";
    if (detTxt) detTxt.textContent = "Shrink Details";
    if (detBtn) {
      const icon = detBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(0deg)";
    }

    const aiBar = document.getElementById("nd-ai-bar");
    if (aiBar) aiBar.style.display = "none";
    if (aiInput) {
      aiInput.disabled = true;
      aiInput.placeholder = "Select a Client Name above to enable item entry...";
    }
    if (aiAddBtn) {
      aiAddBtn.disabled = true;
    }
  }

  // Point 4: Re-calculate all item rows with newly selected client's price group rates
  const tbody = document.getElementById("nd-items-tbody");
  if (tbody) {
    Array.from(tbody.rows).forEach(row => {
      const fmtSelect = row.querySelector(".nd-cell-fmt");
      if (fmtSelect && fmtSelect.value) {
        onItemFieldChanged(fmtSelect);
      }
    });
  }
  syncEntryItemsLockState("nd");

  updateCollapsedDetailsLabels();
  recalculateNewDeliverySummary();

  // Auto-focus AI Fast Entry when enabled, otherwise first row File Name
  if (clientName) {
    const aiBar = document.getElementById("nd-ai-bar");
    const aiInput = document.getElementById("nd-ai-input");
    if (aiBar && aiBar.style.display !== "none" && aiInput && !aiInput.disabled) {
      setTimeout(() => aiInput.focus(), 30);
    } else if (tbody && tbody.rows.length > 0) {
      const fnInput = tbody.rows[0].querySelector(".nd-cell-fn");
      if (fnInput) fnInput.focus();
    }
  }
}

// Pricing calculation helper from price group and client format rates
window.activeClientRates = {};

const FALLBACK_FORMAT_RATES = {
  "A3": 80.0,
  "A4": 50.0,
  "PLOTTER": 0.50,
  "MINIMUM": 200.0,
  "POSITIVE": 2.0,
  "D.CHARGE": 100.0,
  "DELIVERY CHARGE": 100.0,
  "CLEAR FILM": 1.0,
  "DIGITAL FILE": 0.40,
  "GLOSS": 0.75,
  "SUB": 150.0
};

async function loadRatesForClient(clientId) {
  if (!clientId) {
    window.activeClientRates = {};
    return;
  }
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      const rates = await invokeTauri("get_client_rates", { clientId });
      window.activeClientRates = {};
      if (Array.isArray(rates)) {
        rates.forEach(r => {
          const key = (r.format_name || "").trim().toUpperCase();
          window.activeClientRates[key] = r;
          if (r.format_id) window.activeClientRates[r.format_id] = r;
        });
      }
    } catch (e) {
      console.warn("loadRatesForClient error:", e);
    }
  }
}

function getRateForFormat(fmtName, clientName) {
  if (!fmtName) return 0;
  const upperFmt = fmtName.trim().toUpperCase();

  // 1. Check active client rates cache
  if (window.activeClientRates && window.activeClientRates[upperFmt]) {
    const cr = window.activeClientRates[upperFmt];
    if (cr && cr.rate !== undefined && cr.rate !== null && cr.rate > 0) {
      return parseFloat(cr.rate);
    }
  }

  // 2. Check format meta from database/window.DB_DATA
  const fmtMeta = getFormatObject(fmtName);
  if (fmtMeta) {
    if (window.activeClientRates && window.activeClientRates[fmtMeta.id]) {
      const cr = window.activeClientRates[fmtMeta.id];
      if (cr && cr.rate > 0) return parseFloat(cr.rate);
    }
    const defRate = parseFloat(fmtMeta.default_rate) || 0;
    if (defRate > 0) return defRate;
  }

  // 3. Fallback standard rates
  if (FALLBACK_FORMAT_RATES[upperFmt] !== undefined) {
    return FALLBACK_FORMAT_RATES[upperFmt];
  }

  for (const [k, v] of Object.entries(FALLBACK_FORMAT_RATES)) {
    if (upperFmt.startsWith(k) || upperFmt.includes(k)) {
      return v;
    }
  }

  return 0;
}

function getMinimumChargeForFormat(fmtName) {
  if (!fmtName) return 0;
  const upperFmt = fmtName.trim().toUpperCase();
  if (window.activeClientRates && window.activeClientRates[upperFmt]) {
    const cr = window.activeClientRates[upperFmt];
    if (cr && cr.minimum_charge > 0) return parseFloat(cr.minimum_charge);
  }
  const fmtMeta = getFormatObject(fmtName);
  if (fmtMeta && fmtMeta.minimum_charge > 0) return parseFloat(fmtMeta.minimum_charge);
  if (upperFmt.includes("MIN")) return 200.0;
  return 0;
}

function getFilmChargeForFormat(fmtName) {
  if (!fmtName) return 0;
  const fmtMeta = getFormatObject(fmtName);
  return fmtMeta ? (parseFloat(fmtMeta.film_charge) || 0) : 0;
}

// Pointer-based drag & drop row reordering (reliable across WebView2 tables with input cells)
let draggedItemRow = null;

function initRowDragAndDrop(tr) {
  tr.removeAttribute("draggable");
  const snoCell = tr.querySelector(".nd-item-sno");
  if (!snoCell) return;
  snoCell.title = "Drag to reorder row";

  snoCell.addEventListener("pointerdown", (startEv) => {
    if (startEv.button !== 0) return;
    const parentTbody = tr.closest("tbody");
    if (!parentTbody || parentTbody.rows.length < 2) return;
    startEv.preventDefault();

    draggedItemRow = tr;
    tr.classList.add("dragging");
    let dropTarget = null;
    let insertBeforeTarget = true;

    const clearMarkers = () => {
      Array.from(parentTbody.rows).forEach((r) => {
        r.classList.remove("drag-over-top", "drag-over-bottom");
      });
    };

    const onMove = (moveEv) => {
      clearMarkers();
      dropTarget = null;
      const rows = Array.from(parentTbody.rows);
      for (const r of rows) {
        if (r === draggedItemRow) continue;
        const rect = r.getBoundingClientRect();
        if (moveEv.clientY >= rect.top - 4 && moveEv.clientY <= rect.bottom + 4) {
          dropTarget = r;
          insertBeforeTarget = moveEv.clientY < rect.top + rect.height / 2;
          r.classList.add(insertBeforeTarget ? "drag-over-top" : "drag-over-bottom");
          break;
        }
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      clearMarkers();
      tr.classList.remove("dragging");

      if (draggedItemRow && dropTarget && dropTarget !== draggedItemRow) {
        if (insertBeforeTarget) {
          parentTbody.insertBefore(draggedItemRow, dropTarget);
        } else {
          parentTbody.insertBefore(draggedItemRow, dropTarget.nextSibling);
        }
        if (parentTbody.id === "ni-items-tbody") {
          reindexNiItemRows();
          recalculateNewInvoiceSummary();
        } else {
          reindexItemRows();
          recalculateNewDeliverySummary();
        }
      }
      draggedItemRow = null;
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  });
}

function reindexItemRows() {
  const tbody = document.getElementById("nd-items-tbody");
  if (!tbody) return;
  Array.from(tbody.rows).forEach((r, idx) => {
    const sno = r.querySelector(".nd-item-sno");
    if (sno) sno.textContent = idx + 1;
  });
  updateRowsRemainingLabel();
}

function resolveEffectiveGarviFileName(rowEl) {
  const ownFn = (rowEl?.querySelector(".nd-cell-fn")?.value || "").trim();
  if (ownFn) return ownFn;
  const tbody = rowEl?.parentElement;
  if (!tbody || !tbody.rows) return "";
  const rows = Array.from(tbody.rows);
  const myIdx = rows.indexOf(rowEl);
  for (let i = myIdx - 1; i >= 0; i--) {
    const prevFn = (rows[i]?.querySelector(".nd-cell-fn")?.value || "").trim();
    if (prevFn) return prevFn;
  }
  return "";
}

async function checkGarviAutoAttach(rowEl, isInvoice = false) {
  if (!rowEl) return;
  const clientSel = document.getElementById(isInvoice ? "ni-client-select" : "nd-client-select");
  const clientName = clientSel ? clientSel.value.trim() : "";
  if (!clientName) return;

  const detInput = rowEl.querySelector(".nd-cell-det");
  const detVal = detInput ? detInput.value.trim() : "";
  const ownFn = (rowEl.querySelector(".nd-cell-fn")?.value || "").trim();
  const effectiveFn = resolveEffectiveGarviFileName(rowEl);

  // Need own file name, OR details when inheriting previous row's file name
  if (!ownFn && !detVal) return;
  if (!effectiveFn) return;

  try {
    const matchedPath = await invokeTauri("find_garvi_design_image", {
      clientName: clientName,
      fileName: effectiveFn,
      details: detVal || null
    });

    if (matchedPath && matchedPath !== rowEl.dataset.imageSrc) {
      rowEl.dataset.imageSrc = matchedPath;
      const lowPath = matchedPath.toLowerCase();
      if (lowPath.includes("garvi assistant") && lowPath.includes("invoice_images")) {
        rowEl.dataset.garviStagingPath = matchedPath;
      }
      const artBtn = rowEl.querySelector(".btn-item-art");
      if (artBtn) {
        setupArtworkButton(artBtn, rowEl, matchedPath, detVal ? `${effectiveFn} ${detVal}` : effectiveFn);
      }
    }
  } catch (e) {
    console.warn("Garvi auto-attach notice:", e);
  }
}

function addNewDeliveryItemRow(data = {}) {
  const tbody = document.getElementById("nd-items-tbody");
  if (!tbody) return;

  if (Object.keys(data).length === 0 && tbody.rows.length > 0) {
    const incomplete = findIncompleteItemRow(tbody);
    if (incomplete) {
      warnIncompleteItemRow(incomplete);
      return;
    }
  }

  if (tbody.rows.length >= 12) {
    showFloatingToast("Maximum 12 rows reached in Delivery Challan.", "warning", "Row Limit");
    return;
  }

  const fnVal = data.fileName !== undefined ? data.fileName : (data.file_name || "");
  const fmtVal = data.format !== undefined ? data.format : (data.format_name || "");
  const detVal = data.details !== undefined ? data.details : "";
  const wVal = data.width !== undefined ? data.width : (data.size_w !== undefined ? data.size_w : "");
  const hVal = data.height !== undefined ? data.height : (data.size_h !== undefined ? data.size_h : "");
  const colVal = data.color !== undefined ? data.color : "";
  const amtVal = data.amount !== undefined ? (typeof data.amount === 'number' ? formatAmount(data.amount) : data.amount) : "";
  const fcVal = data.filmCharge !== undefined ? data.filmCharge : (data.film_charge !== undefined ? (typeof data.film_charge === 'number' ? formatAmount(data.film_charge) : data.film_charge) : "");
  const artPath = data.artPath || data.design_image_path || data.artworkPath || data.imageSrc || "";

  const formatOptions = getFormatOptionsHtml(fmtVal);
  const detailsOptions = DETAILS_LIST.map(d => `<option value="${d}" ${detVal === d ? 'selected' : ''}>${d}</option>`).join("");

  const rowIdx = tbody.rows.length + 1;
  const tr = document.createElement("tr");
  tr.className = "nd-item-row";

  // Plain text inputs for Size W, Size H, and Colour (Point 7)
  tr.innerHTML = `
    <td class="nd-item-sno" style="text-align: center;" title="Drag row to reorder">${rowIdx}</td>
    <td><input type="text" class="nd-item-cell-input nd-cell-fn" placeholder="File Name" value="${fnVal}"></td>
    <td>
      <select class="nd-item-cell-select nd-cell-det">
        <option value="">Select Details</option>
        ${detailsOptions}
      </select>
    </td>
    <td>
      <select class="nd-item-cell-select nd-cell-fmt" onchange="onItemFieldChanged(this)">
        <option value="">Select Format</option>
        ${formatOptions}
      </select>
    </td>
    <td style="text-align: center;"><input type="text" class="nd-item-cell-input nd-cell-w" placeholder="Qty / W" value="${wVal}" oninput="onItemFieldChanged(this)" style="text-align: center;"></td>
    <td style="text-align: center;"><input type="text" class="nd-item-cell-input nd-cell-h" placeholder="Rate / H" value="${hVal}" oninput="onItemFieldChanged(this)" style="text-align: center;"></td>
    <td style="text-align: center;"><input type="text" class="nd-item-cell-input nd-cell-col" placeholder="Col" value="${colVal}" oninput="onItemFieldChanged(this)" style="text-align: center;"></td>
    <td style="text-align: right;"><input type="text" class="nd-item-cell-input nd-cell-amt" readonly style="text-align: right; font-weight: 500;" value="${amtVal}"></td>
    <td style="text-align: right;"><input type="text" class="nd-item-cell-input nd-cell-fc" placeholder="0.00" oninput="onItemFieldChanged(this, false)" style="text-align: right; color: #334155;" value="${fcVal}"></td>
    <td style="text-align: center; cursor: pointer;" onclick="if(event.target===this){const b=this.querySelector('.btn-item-art');if(b)openArtworkModal(b);}">
      <button type="button" class="btn-item-art" title="Click to paste/attach artwork" onclick="openArtworkModal(this)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
      </button>
    </td>
    <td style="text-align: center;">
      <button type="button" class="btn-item-del" title="Delete Row" onclick="deleteDeliveryItemRow(this)">
        <svg viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
      </button>
    </td>
  `;

  if (artPath) {
    const artBtn = tr.querySelector(".btn-item-art");
    if (artBtn) {
      setupArtworkButton(artBtn, tr, artPath, fnVal);
    }
  } else if (fnVal || detVal) {
    checkGarviAutoAttach(tr, false);
  }

  // Garvi Bridge auto image attachment for Delivery
  const fnInputEl = tr.querySelector(".nd-cell-fn");
  const triggerDeliveryGarvi = () => {
    checkGarviAutoAttach(tr, false);
    let next = tr.nextElementSibling;
    while (next) {
      const nextFn = (next.querySelector(".nd-cell-fn")?.value || "").trim();
      if (nextFn) break;
      const nextDet = (next.querySelector(".nd-cell-det")?.value || "").trim();
      if (nextDet) checkGarviAutoAttach(next, false);
      next = next.nextElementSibling;
    }
  };
  if (fnInputEl) {
    let fnDebounce = null;
    fnInputEl.addEventListener("input", () => {
      clearTimeout(fnDebounce);
      fnDebounce = setTimeout(triggerDeliveryGarvi, 300);
    });
    fnInputEl.addEventListener("blur", triggerDeliveryGarvi);
  }
  const detSelectEl = tr.querySelector(".nd-cell-det");
  if (detSelectEl) {
    detSelectEl.addEventListener("change", () => {
      checkGarviAutoAttach(tr, false);
    });
  }

  // Point 6 & Point 2: Pressing Enter or Tab in Color text box adds row IF details (Amount) are filled
  const colInput = tr.querySelector(".nd-cell-col");
  if (colInput) {
    colInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === "Tab") {
        const rows = tbody.rows;
        if (tr === rows[rows.length - 1]) {
          const incomplete = findIncompleteItemRow(tbody);
          if (incomplete) {
            e.preventDefault();
            warnIncompleteItemRow(incomplete);
            return;
          }
          const amtStr = (tr.querySelector(".nd-cell-amt").value || "").replace(/,/g, "").trim();
          const amtVal = parseFloat(amtStr) || 0;
          if (amtVal <= 0) {
            e.preventDefault();
            showAppMessageBox("Incomplete Item Row", "Please complete item details or delete the row before adding the next item.");
            return;
          }
          if (e.key === "Tab") {
            e.preventDefault();
          }
          addNewDeliveryItemRow();
          const newRow = tbody.rows[tbody.rows.length - 1];
          const newFn = newRow.querySelector(".nd-cell-fn");
          if (newFn) newFn.focus();
        }
      }
    });
  }

  // Point 12: Enable Drag and Drop on the row
  initRowDragAndDrop(tr);

  tbody.appendChild(tr);
  updateRowsRemainingLabel();
  syncEntryItemsLockState("nd");

  const amtInput = tr.querySelector(".nd-cell-amt");
  const fcInput = tr.querySelector(".nd-cell-fc");
  if (data.amount !== undefined && data.amount !== null && parseFloat(data.amount) > 0) {
    if (amtInput) amtInput.value = formatAmount(data.amount);
    if (fcInput && fcVal) fcInput.value = fcVal;
  } else if (data.format || data.width) {
    onItemFieldChanged(tr.querySelector(".nd-cell-fmt"), false);
  }
}

function onColorFieldEnter(inputEl) {
  const row = inputEl.closest("tr");
  const tbody = document.getElementById("nd-items-tbody");
  if (row === tbody.rows[tbody.rows.length - 1]) {
    const incomplete = findIncompleteItemRow(tbody);
    if (incomplete) {
      warnIncompleteItemRow(incomplete);
      return;
    }
    const amtStr = (row.querySelector(".nd-cell-amt").value || "").replace(/,/g, "").trim();
    const amtVal = parseFloat(amtStr) || 0;
    if (amtVal <= 0) {
      showAppMessageBox("Incomplete Item Row", "Please complete item details or delete the row before adding the next item.");
      return;
    }
    addNewDeliveryItemRow();
    const newRow = tbody.rows[tbody.rows.length - 1];
    const newFn = newRow.querySelector(".nd-cell-fn");
    if (newFn) newFn.focus();
  }
}

function deleteDeliveryItemRow(btn) {
  const row = btn.closest("tr");
  const tbody = document.getElementById("nd-items-tbody");
  if (!tbody || !row) return;

  if (tbody.rows.length <= 1) {
    const hasVal = ["fn", "det", "fmt", "w", "h", "col"].some(
      (k) => String(row.querySelector(`.nd-cell-${k}`)?.value || "").trim() !== ""
    );
    if (hasVal) {
      tbody.innerHTML = "";
      addNewDeliveryItemRow({ _empty: true });
      recalculateNewDeliverySummary();
      syncEntryItemsLockState("nd");
      return;
    }
    showFloatingToast("At least one row is required in the delivery challan.", "warning", "Minimum Row Required");
    return;
  }

  row.remove();
  reindexItemRows();
  recalculateNewDeliverySummary();
}

function updateRowsRemainingLabel() {
  const tbody = document.getElementById("nd-items-tbody");
  const el = document.getElementById("nd-rows-remaining");
  if (tbody && el) {
    el.textContent = `Rows Remaining: ${12 - tbody.rows.length}`;
  }
}

// Point 4: Precise pricing calculation from group prices & format rates
function onItemFieldChanged(el, shouldFocus = true) {
  if (!el || typeof el.closest !== 'function') return;
  const row = el.closest("tr");
  if (!row) return;

  const fmtSelect = row.querySelector(".nd-cell-fmt");
  const wInput = row.querySelector(".nd-cell-w");
  const hInput = row.querySelector(".nd-cell-h");
  const colInput = row.querySelector(".nd-cell-col");
  const amtInput = row.querySelector(".nd-cell-amt");
  const fcInput = row.querySelector(".nd-cell-fc");

  const fmtName = (fmtSelect.value || "").trim();

  // If fixed format (A3, A4, Minimum, D.Charge), lock width and height to 1
  if (FIXED_SIZE_FORMATS.includes(fmtName)) {
    wInput.value = "1";
    wInput.disabled = true;
    hInput.value = "1";
    hInput.disabled = true;

    // Point 5: When format is A3, A4, Min, jump cursor directly to Colour text box
    if (shouldFocus && el === fmtSelect) {
      setTimeout(() => {
        if (colInput) {
          colInput.focus();
          colInput.select();
        }
      }, 20);
    }
  } else {
    wInput.disabled = false;
    hInput.disabled = false;
    if (shouldFocus && el === fmtSelect) {
      setTimeout(() => {
        if (wInput) {
          wInput.focus();
          wInput.select();
        }
      }, 20);
    }
  }

  if (!fmtName) {
    amtInput.value = "";
    fcInput.value = "";
    recalculateNewDeliverySummary();
    return;
  }

  // Draw rate dynamically based on Client's Price Group
  const clientName = (document.getElementById("nd-client-select") ? (document.getElementById("nd-client-select").value || "") : "").trim();
  const rate = getRateForFormat(fmtName, clientName);
  const minCharge = getMinimumChargeForFormat(fmtName);
  const filmCharge = getFilmChargeForFormat(fmtName);

  const w = parseFloat(wInput.value) || 0;
  const h = parseFloat(hInput.value) || 0;
  const colRaw = colInput.value.trim();
  const col = colRaw ? (parseInt(colRaw, 10) || 1) : 1;
  const multiplier = Math.max(1, col);
  const manualScreenChg = parseFloat((fcInput.value || "").replace(/,/g, "").trim()) || 0;

  let rowAmt = 0;
  let rowFc = manualScreenChg;

  if (FIXED_SIZE_FORMATS.includes(fmtName)) {
    rowAmt = (rate * multiplier) + manualScreenChg;
    if (el === fmtSelect && filmCharge > 0 && !fcInput.value.trim()) {
      rowFc = filmCharge * multiplier;
      fcInput.value = rowFc > 0 ? formatAmount(rowFc) : "";
    }
  } else if (AREA_BASED_FORMATS.includes(fmtName)) {
    if (w > 0 && h > 0) {
      const sqInch = w * h;
      rowAmt = (sqInch * rate * multiplier) + manualScreenChg;
      if (el === fmtSelect && filmCharge > 0 && !fcInput.value.trim()) {
        rowFc = sqInch * filmCharge * multiplier;
        fcInput.value = rowFc > 0 ? formatAmount(rowFc) : "";
      }
    } else {
      rowAmt = (rate * multiplier) + manualScreenChg;
    }
  } else {
    // Screen Printing Per-Piece + Screen Charge calculation:
    // w = Qty (Pcs), h = Piece Rate (or fallback to price-group rate)
    const effectiveRate = h > 0 ? h : rate;
    if (el === fmtSelect && rate > 0 && !hInput.value.trim()) {
      hInput.value = String(rate);
    }
    const qty = w > 0 ? w : 1;
    rowAmt = (qty * effectiveRate) + manualScreenChg;
  }

  if (minCharge > 0 && rowAmt > 0 && rowAmt < minCharge) {
    rowAmt = minCharge;
  }

  amtInput.value = rowAmt > 0 ? formatAmount(rowAmt) : "";
  if (el === fmtSelect && rowFc > 0 && !fcInput.value.trim()) {
    fcInput.value = formatAmount(rowFc);
  }

  recalculateNewDeliverySummary();
}

function recalculateNewDeliverySummary() {
  const tbody = document.getElementById("nd-items-tbody");
  if (!tbody) return;

  let subtotal = 0;
  let totalFc = 0;
  let totalQty = 0;

  Array.from(tbody.rows).forEach(row => {
    const amtStr = (row.querySelector(".nd-cell-amt").value || "").replace(/,/g, "").trim();
    const fcStr = (row.querySelector(".nd-cell-fc").value || "").replace(/,/g, "").trim();
    const colStr = (row.querySelector(".nd-cell-col").value || "").trim();

    if (amtStr) subtotal += parseFloat(amtStr) || 0;
    if (fcStr) totalFc += parseFloat(fcStr) || 0;
    if (colStr) totalQty += parseInt(colStr, 10) || 0;
  });

  document.getElementById("nd-subtotal").textContent = subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  document.getElementById("nd-total-fc").value = totalFc.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  document.getElementById("nd-total-qty").value = String(totalQty);

  const discount = parseFloat(document.getElementById("nd-discount").value) || 0;
  const taxable = Math.max(0, subtotal - discount);

  const gstSlab = document.getElementById("nd-gst-slab").value;
  let gstPct = 0;
  if (gstSlab === "GST5") gstPct = 5.0;
  else if (gstSlab === "GST9") gstPct = 9.0;
  else if (gstSlab === "GST12") gstPct = 12.0;
  else if (gstSlab === "GST18") gstPct = 18.0;

  const halfPct = gstPct / 2.0;
  document.getElementById("nd-cgst-title").textContent = halfPct > 0 ? `CGST (${halfPct.toFixed(1)}%)` : "CGST";
  document.getElementById("nd-sgst-title").textContent = halfPct > 0 ? `SGST (${halfPct.toFixed(1)}%)` : "SGST";

  const cgst = taxable * (halfPct / 100.0);
  const sgst = taxable * (halfPct / 100.0);
  document.getElementById("nd-cgst").textContent = cgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  document.getElementById("nd-sgst").textContent = sgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const rawTotal = taxable + cgst + sgst;
  const roundedTotal = Math.round(rawTotal);
  const roundOff = roundedTotal - rawTotal;

  document.getElementById("nd-round-off").textContent = (roundOff >= 0 ? "+" : "") + roundOff.toFixed(2);
  const formattedTotal = "₹ " + roundedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  document.getElementById("nd-approx-total").textContent = formattedTotal;

  // Rupees in Words
  const words = roundedTotal > 0 ? numberToIndianWords(roundedTotal) : "Zero";
  document.getElementById("nd-words-label").textContent = `Rupees in Words: ${words} Rupees Only`;

  // Update collapsed summary label
  const colQty = document.getElementById("nd-col-qty-label");
  if (colQty) colQty.textContent = `Total Quantity: ${totalQty}`;
  const colTot = document.getElementById("nd-col-tot-label");
  if (colTot) colTot.textContent = `Approx. Total: ${formattedTotal}`;
  const notesVal = (document.getElementById("nd-notes")?.value || "").trim();
  const notesSep = document.getElementById("nd-col-notes-sep");
  const notesItem = document.getElementById("nd-col-notes-item");
  const notesLbl = document.getElementById("nd-col-notes-label");
  if (notesLbl) notesLbl.textContent = notesVal ? `Notes: ${truncateText(notesVal, 38)}` : "Notes: —";
  if (notesSep) notesSep.style.display = notesVal ? "inline" : "none";
  if (notesItem) notesItem.style.display = notesVal ? "flex" : "none";
}

let ndDetailsCollapsed = false;
function toggleNewDeliveryDetails() {
  const clientName = document.getElementById("nd-client-select").value.trim();
  if (!ndDetailsCollapsed && !clientName) {
    showFloatingToast("Please choose a Client Name first before collapsing Delivery Details.", "warning", "Client Required");
    document.getElementById("nd-client-select").focus();
    return;
  }

  ndDetailsCollapsed = !ndDetailsCollapsed;
  const body = document.getElementById("nd-details-body");
  const bar = document.getElementById("nd-details-collapsed-bar");
  const btn = document.getElementById("btn-toggle-nd-details");
  const txt = document.getElementById("txt-toggle-nd-details");

  if (body) body.style.display = ndDetailsCollapsed ? "none" : "block";
  if (bar) bar.style.display = ndDetailsCollapsed ? "flex" : "none";
  if (txt) txt.textContent = ndDetailsCollapsed ? "Expand Details" : "Shrink Details";
  if (btn) {
    const icon = btn.querySelector("svg");
    if (icon) icon.style.transform = ndDetailsCollapsed ? "rotate(180deg)" : "rotate(0deg)";
  }
  updateCollapsedDetailsLabels();
}

function updateCollapsedDetailsLabels() {
  const cSelect = document.getElementById("nd-client-select");
  const cName = (cSelect && cSelect.value ? String(cSelect.value).trim() : "") || "None";
  const dInput = document.getElementById("nd-date-input");
  const cDate = (dInput && dInput.value ? String(dInput.value).trim() : "") || "-";
  const delInput = document.getElementById("nd-delno-input");
  const cDcNo = (delInput && delInput.value ? String(delInput.value).trim() : "") || "-";
  const gInput = document.getElementById("nd-gstn-input");
  const cGstn = (gInput && gInput.value ? String(gInput.value).trim() : "") || "Non GST";

  const cl = document.getElementById("nd-col-client-label");
  if (cl) cl.textContent = `Client: ${cName}`;
  const cd = document.getElementById("nd-col-date-label");
  if (cd) cd.textContent = `Date: ${cDate}`;
  const cn = document.getElementById("nd-col-delno-label");
  if (cn) cn.textContent = `DC No: ${cDcNo}`;
  const cg = document.getElementById("nd-col-gstn-label");
  if (cg) cg.textContent = `GSTN: ${cGstn}`;
}

let ndSummaryCollapsed = false;
function toggleNewDeliverySummary() {
  ndSummaryCollapsed = !ndSummaryCollapsed;
  const body = document.getElementById("nd-summary-body");
  const bar = document.getElementById("nd-summary-collapsed-bar");
  const btn = document.getElementById("btn-toggle-nd-summary");
  const txt = document.getElementById("txt-toggle-nd-summary");

  if (body) body.style.display = ndSummaryCollapsed ? "none" : "block";
  if (bar) bar.style.display = ndSummaryCollapsed ? "flex" : "none";
  if (txt) txt.textContent = ndSummaryCollapsed ? "Expand Summary" : "Collapse Summary";
  if (btn) {
    const icon = btn.querySelector("svg");
    if (icon) icon.style.transform = ndSummaryCollapsed ? "rotate(180deg)" : "rotate(0deg)";
  }
}

function toggleAiFastEntryBar() {
  const clientName = document.getElementById("nd-client-select").value;
  if (!clientName) {
    showFloatingToast("Please select a Client Name first to activate AI Fast Entry.", "warning", "Client Required");
    document.getElementById("nd-client-select").focus();
    return;
  }

  const bar = document.getElementById("nd-ai-bar");
  if (!bar) return;
  const isVis = bar.style.display !== "none";
  bar.style.display = isVis ? "none" : "flex";
  if (!isVis) {
    const input = document.getElementById("nd-ai-input");
    if (input) {
      input.disabled = false;
      input.focus();
    }
  }
}

function getEffectiveFormatAliases() {
  const map = {};
  for (const [fmt, aliases] of Object.entries(FORMAT_ALIASES)) {
    map[fmt] = new Set(aliases.map(a => a.toLowerCase()));
    map[fmt].add(fmt.toLowerCase());
  }
  const allFmts = [
    ...(Array.isArray(window.loadedProductFormats) ? window.loadedProductFormats : []),
    ...(Array.isArray(cachedProductFormats) ? cachedProductFormats : [])
  ];
  for (const f of allFmts) {
    const fname = getFormatNameString(f);
    if (!fname) continue;
    if (!map[fname]) map[fname] = new Set([fname.toLowerCase()]);
    const rawCode = String(f.code || "").trim();
    if (rawCode) {
      rawCode.split(/[,;/]+/).map(s => s.trim().toLowerCase()).filter(Boolean).forEach(alias => {
        map[fname].add(alias);
      });
    }
  }
  const out = {};
  for (const [k, s] of Object.entries(map)) {
    out[k] = Array.from(s);
  }
  return out;
}

function parseAiFastEntryText(rawText) {
  let text = (rawText || "").trim();
  if (!text) return null;

  // Normalize dimensions like 18x36x2, 18*36*2 into space separated
  text = text.replace(/(\d+(?:\.\d+)?)\s*[xX*]\s*(\d+(?:\.\d+)?)(?:\s*[xX*]\s*(\d+(?:\.\d+)?))?/g, (m, p1, p2, p3) => {
    return `${p1} ${p2} ` + (p3 ? p3 : '');
  });
  text = text.replace(/,/g, ' ');
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  // Find format using built-in + custom Prices shortcuts
  const effectiveAliases = getEffectiveFormatAliases();
  let matchedFmt = null;
  let fmtIdx = -1;

  for (let i = 0; i < tokens.length; i++) {
    const tokLower = tokens[i].toLowerCase();
    if (i + 1 < tokens.length) {
      const twoWord = `${tokLower} ${tokens[i + 1].toLowerCase()}`;
      for (const [fmt, aliases] of Object.entries(effectiveAliases)) {
        if (twoWord === fmt.toLowerCase() || aliases.includes(twoWord)) {
          matchedFmt = fmt;
          fmtIdx = i;
          tokens.splice(i, 2, twoWord);
          break;
        }
      }
      if (matchedFmt) break;
    }

    for (const [fmt, aliases] of Object.entries(effectiveAliases)) {
      if (tokLower === fmt.toLowerCase() || aliases.includes(tokLower)) {
        matchedFmt = fmt;
        fmtIdx = i;
        break;
      }
    }
    if (matchedFmt) break;
  }

  if (!matchedFmt) {
    fmtIdx = tokens.length;
  }

  // Numbers following or preceding format
  const afterTokens = tokens.slice(fmtIdx + 1);
  const numbers = [];
  for (const t of afterTokens) {
    if (/^\d+(\.\d+)?$/.test(t)) {
      numbers.push(parseFloat(t));
    }
  }

  let sizeW = null;
  let sizeH = null;
  let color = null;

  if (matchedFmt && FIXED_SIZE_FORMATS.includes(matchedFmt)) {
    sizeW = 1.0;
    sizeH = 1.0;
    color = numbers.length > 0 ? parseInt(numbers[0], 10) : null;
  } else {
    if (numbers.length >= 3) {
      sizeW = numbers[0];
      sizeH = numbers[1];
      color = parseInt(numbers[2], 10);
    } else if (numbers.length === 2) {
      sizeW = numbers[0];
      sizeH = numbers[1];
      color = null;
    } else if (numbers.length === 1) {
      sizeW = numbers[0];
      sizeH = null;
      color = null;
    }
  }

  // Tokens preceding format (Details and File Name)
  const beforeTokens = tokens.slice(0, fmtIdx);
  let matchedDetail = "";
  if (beforeTokens.length > 0) {
    for (let i = beforeTokens.length - 1; i >= 0; i--) {
      const tok = beforeTokens[i].toLowerCase();
      for (const [det, aliases] of Object.entries(DETAILS_ALIASES)) {
        if (tok === det.toLowerCase() || aliases.includes(tok)) {
          matchedDetail = det;
          beforeTokens.splice(i, 1);
          break;
        }
      }
      if (matchedDetail) break;
    }
  }

  const fileName = beforeTokens.join(" ").trim();

  return {
    fileName: fileName,
    details: matchedDetail,
    format: matchedFmt,
    width: sizeW,
    height: sizeH,
    color: color
  };
}

// Point 13: AI Fast Entry must not activate before client selection
function processAiFastEntry() {
  const clientName = document.getElementById("nd-client-select").value.trim();
  if (!clientName) {
    showFloatingToast("Please select a Client Name first to activate AI Fast Entry.", "warning", "Client Required");
    document.getElementById("nd-client-select").focus();
    return;
  }

  const input = document.getElementById("nd-ai-input");
  const raw = (input.value || "").trim();
  if (!raw) return;

  const tbody = document.getElementById("nd-items-tbody");
  const incomplete = findIncompleteItemRow(tbody);
  if (incomplete) {
    warnIncompleteItemRow(incomplete);
    return;
  }

  const parsed = parseAiFastEntryText(raw);
  if (!parsed) {
    showFloatingToast("Could not parse shorthand. Example: 15 design back a3 5", "warning", "Invalid Shorthand");
    return;
  }

  let targetRow = null;
  if (tbody.rows.length === 1) {
    const row = tbody.rows[0];
    const fn = row.querySelector(".nd-cell-fn").value.trim();
    const fmt = row.querySelector(".nd-cell-fmt").value;
    if (!fn && !fmt) targetRow = row;
  }
  if (!targetRow) {
    addNewDeliveryItemRow();
    targetRow = tbody.rows[tbody.rows.length - 1];
  }

  targetRow.querySelector(".nd-cell-fn").value = parsed.fileName || "";
  if (parsed.details) targetRow.querySelector(".nd-cell-det").value = parsed.details;
  if (parsed.format) {
    targetRow.querySelector(".nd-cell-fmt").value = parsed.format;
    onItemFieldChanged(targetRow.querySelector(".nd-cell-fmt"), false);
  }
  if (parsed.width) targetRow.querySelector(".nd-cell-w").value = parsed.width;
  if (parsed.height) targetRow.querySelector(".nd-cell-h").value = parsed.height;
  if (parsed.color) targetRow.querySelector(".nd-cell-col").value = parsed.color;
  onItemFieldChanged(targetRow.querySelector(".nd-cell-col"), false);

  if (parsed.fileName || parsed.details) {
    checkGarviAutoAttach(targetRow, false);
  }

  input.value = "";

  // Check for missing mandatory fields (no auto-fill!)
  const missing = [];
  if (!parsed.format) missing.push("Format");
  if (!parsed.width) missing.push("Size W");
  if (!parsed.height) missing.push("Size H");
  if (!parsed.color) missing.push("Color");

  if (missing.length > 0) {
    showFloatingToast(`AI Entry: Missing ${missing.join(", ")}. Please fill in missing field(s).`, "warning");
    if (!parsed.format) targetRow.querySelector(".nd-cell-fmt")?.focus();
    else if (!parsed.width) targetRow.querySelector(".nd-cell-w")?.focus();
    else if (!parsed.height) targetRow.querySelector(".nd-cell-h")?.focus();
    else if (!parsed.color) targetRow.querySelector(".nd-cell-col")?.focus();
  } else {
    setTimeout(() => { input.focus(); }, 30);
  }
}

// Point 11: Clear all button will clear all the entries... but keep client intact!
async function clearNewDeliveryForm() {
  const ok = await showConfirmMessageBox({
    title: "Clear Delivery Items?",
    message: "Are you sure you want to clear all entered delivery items?",
    confirmText: "Clear Items",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (ok) {
    const tbody = document.getElementById("nd-items-tbody");
    if (tbody) {
      tbody.innerHTML = "";
      addNewDeliveryItemRow();
    }
    const notesInput = document.getElementById("nd-notes");
    if (notesInput) notesInput.value = "";
    const discInput = document.getElementById("nd-discount");
    if (discInput) discInput.value = "0.00";

    recalculateNewDeliverySummary();
    showFloatingToast("Delivery items cleared. Client retained.", "info", "Cleared");

    // Focus first row File Name
    if (tbody && tbody.rows.length > 0) {
      const fn = tbody.rows[0].querySelector(".nd-cell-fn");
      if (fn) fn.focus();
    }
  }
}

// Point 4: When I click New button, 3-option dialog if data entered (Yes=Save, No=Don't Save, Cancel=Continue)
function handleNewDeliveryClick() {
  let hasData = false;
  const tbody = document.getElementById("nd-items-tbody");
  if (tbody) {
    Array.from(tbody.rows).forEach(r => {
      const fn = (r.querySelector(".nd-cell-fn").value || "").trim();
      const fmt = (r.querySelector(".nd-cell-fmt").value || "").trim();
      const amt = (r.querySelector(".nd-cell-amt").value || "").trim();
      if (fn || fmt || amt) hasData = true;
    });
  }

  if (hasData) {
    openModal("modal-unsaved-delivery");
    return;
  }

  initNewDeliveryForm();
  showFloatingToast("Ready for new delivery entry.", "info", "New Delivery");
  const sel = document.getElementById("nd-client-select");
  if (sel) sel.focus();
}

async function confirmSaveAndNewDelivery() {
  closeModal("modal-unsaved-delivery");
  const saved = await saveNewDelivery(true);
  if (saved) {
    initNewDeliveryForm();
    showFloatingToast("Delivery saved. Ready for new delivery entry.", "success", "Saved");
    const sel = document.getElementById("nd-client-select");
    if (sel) sel.focus();
  }
}

function confirmDiscardAndNewDelivery() {
  closeModal("modal-unsaved-delivery");
  initNewDeliveryForm();
  showFloatingToast("Started fresh delivery without saving.", "info", "New Delivery");
  const sel = document.getElementById("nd-client-select");
  if (sel) sel.focus();
}

// Point 10 & User Refinements: Save button saves delivery, stays on same delivery without clearing
async function saveNewDelivery(isSilent = false) {
  const clientName = document.getElementById("nd-client-select").value.trim();
  if (!clientName) {
    showFloatingToast("Please choose a Client Name first.", "warning", "Client Required");
    document.getElementById("nd-client-select").focus();
    return false;
  }

  const dcNo = document.getElementById("nd-delno-input").value.trim();
  const dateVal = document.getElementById("nd-date-input").value.trim();
  const gstnVal = document.getElementById("nd-gstn-input").value.trim();
  const clientObj = getClientObject(clientName);
  const isTax = isClientTaxPayer(clientObj) || (gstnVal && !["non gst", "nongst", "none", "-"].includes(gstnVal.toLowerCase()));

  const tbody = document.getElementById("nd-items-tbody");
  const rows = tbody ? Array.from(tbody.rows) : [];
  if (rows.length === 0) {
    showFloatingToast("At least one item entry is required to save.", "warning");
    addNewDeliveryItemRow();
    return false;
  }

  // Check that there is at least one row with any content
  let hasAnyContent = false;
  for (let idx = 0; idx < rows.length; idx++) {
    const r = rows[idx];
    const fn = (r.querySelector(".nd-cell-fn")?.value || "").trim();
    const fmt = (r.querySelector(".nd-cell-fmt")?.value || "").trim();
    const wRaw = (r.querySelector(".nd-cell-w")?.value || "").trim();
    const hRaw = (r.querySelector(".nd-cell-h")?.value || "").trim();
    const colRaw = (r.querySelector(".nd-cell-col")?.value || "").trim();
    if (fn || fmt || wRaw || hRaw || colRaw) {
      hasAnyContent = true;
      break;
    }
  }

  if (!hasAnyContent) {
    showFloatingToast("At least one item entry is required to save.", "warning");
    const firstFn = rows[0]?.querySelector(".nd-cell-fn") || rows[0]?.querySelector(".nd-cell-fmt");
    if (firstFn) firstFn.focus();
    return false;
  }

  const validRows = [];
  let hasArtwork = false;

  for (let idx = 0; idx < rows.length; idx++) {
    const r = rows[idx];
    const rowNum = idx + 1;
    const fn = (r.querySelector(".nd-cell-fn")?.value || "").trim();
    const fmtEl = r.querySelector(".nd-cell-fmt");
    const fmt = (fmtEl?.value || "").trim();
    const wEl = r.querySelector(".nd-cell-w");
    const wRaw = (wEl?.value || "").trim();
    const hEl = r.querySelector(".nd-cell-h");
    const hRaw = (hEl?.value || "").trim();
    const colEl = r.querySelector(".nd-cell-col");
    const colRaw = (colEl?.value || "").trim();

    const isRowBlank = !fn && !fmt && !wRaw && !hRaw && !colRaw;
    if (isRowBlank) {
      if (rows.length === 1) {
        showFloatingToast("At least one item entry is required to save.", "warning");
        if (fmtEl) fmtEl.focus();
        return false;
      }
      continue; // Skip trailing blank row if other rows exist
    }

    // MANDATORY FIELD 1: Format
    if (!fmt) {
      showFloatingToast(`Row ${rowNum}: Format is required. Please select a format.`, "warning");
      if (fmtEl) fmtEl.focus();
      return false;
    }

    // MANDATORY FIELD 2: Size W
    const wVal = parseFloat(wRaw);
    if (!wRaw || isNaN(wVal) || wVal <= 0) {
      showFloatingToast(`Row ${rowNum}: Size W (Width) is required.`, "warning");
      if (wEl) wEl.focus();
      return false;
    }

    // MANDATORY FIELD 3: Size H
    const hVal = parseFloat(hRaw);
    if (!hRaw || isNaN(hVal) || hVal <= 0) {
      showFloatingToast(`Row ${rowNum}: Size H (Height) is required.`, "warning");
      if (hEl) hEl.focus();
      return false;
    }

    // MANDATORY FIELD 4: Color
    const colVal = parseInt(colRaw, 10);
    if (!colRaw || isNaN(colVal) || colVal <= 0) {
      showFloatingToast(`Row ${rowNum}: Color is required.`, "warning");
      if (colEl) colEl.focus();
      return false;
    }

    const det = (r.querySelector(".nd-cell-det")?.value || "").trim();
    const amtStr = (r.querySelector(".nd-cell-amt")?.value || "").replace(/,/g, "").trim();
    const amt = parseFloat(amtStr) || 0;
    const fcStr = (r.querySelector(".nd-cell-fc")?.value || "").replace(/,/g, "").trim();
    const fc = parseFloat(fcStr) || 0;
    const rate = getRateForFormat(fmt, clientName) || 0;

    if (r.dataset.imageSrc) hasArtwork = true;
    const saveArtPayload = await resolveArtworkPayloadForSave(r);
    const isArea = AREA_BASED_FORMATS.includes(fmt);
    validRows.push({
      id: null,
      dc_id: window.currentEditingDcId || null,
      item_order: validRows.length + 1,
      file_name: fn || null,
      details: det || null,
      format_name: fmt || null,
      size_w: wVal,
      size_h: hVal,
      color: colVal,
      rate: isArea ? rate : hVal,
      film_charge: fc,
      amount: amt,
      design_image_path: saveArtPayload,
      garment_type: "T-Shirt",
      print_method: fmt || "",
      print_position: det || "",
      qty: isArea ? 0 : Math.round(wVal),
      piece_rate: isArea ? 0 : hVal,
      screen_charge: fc
    });
  }

  if (validRows.length === 0) {
    showFloatingToast("At least one item entry is required to save.", "warning");
    return false;
  }

  const approxTotalStr = document.getElementById("nd-approx-total").textContent.replace(/[₹,\s]/g, "");
  const approxTotal = parseFloat(approxTotalStr) || 0;
  const totalFcStr = document.getElementById("nd-total-fc").value.replace(/,/g, "");
  const totalFc = parseFloat(totalFcStr) || 0;
  const discStr = document.getElementById("nd-discount").value.replace(/,/g, "");
  const discountVal = parseFloat(discStr) || 0;
  const notesVal = (document.getElementById("nd-notes").value || "").trim();

  // Convert date to YYYY-MM-DD for consistency
  let isoDate = dateVal;
  if (dateVal.includes("-")) {
    const parts = dateVal.split("-");
    if (parts.length === 3 && parts[0].length === 2) {
      isoDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }

  // Resolve client id
  const resolvedClientId = clientObj ? (clientObj.id || 1) : 1;

  const input = {
    id: window.currentEditingDcId || null,
    dc_no: dcNo,
    dc_type: isTax ? "TAX" : "REGULAR",
    date: isoDate,
    client_id: resolvedClientId,
    client_name: clientName,
    adjustment: -discountVal,
    notes: notesVal || null,
    items: validRows
  };

  let savedId = null;
  const isTauriEnv = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauriEnv) {
    try {
      savedId = await invokeTauri("save_challan", { input });
      if (savedId) {
        window.currentEditingDcId = savedId;
      }
      Array.from(tbody.rows).forEach((r) => {
        trackGarviStagingForCleanup(r.dataset.garviStagingPath || r.dataset.imageSrc);
      });
    } catch (err) {
      console.error("Tauri save_challan error:", err);
      showFloatingToast(`Failed to save delivery: ${err}`, "error", "Save Failed");
      return false;
    }
  }

  const newRecord = {
    id: window.currentEditingDcId || savedId || Date.now(),
    dc_no: dcNo,
    date: isoDate,
    client_name: clientName,
    grand_total: approxTotal,
    total_film_charges: totalFc,
    design_status: computeJsDesignStatus(validRows),
    dc_type: isTax ? "Tax Invoice" : "Regular Invoice",
    status: "Not Billed"
  };

  if (window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
    const existingIdx = window.DB_DATA.deliveries.findIndex(d => String(d.dc_no) === String(dcNo));
    if (existingIdx >= 0) {
      window.DB_DATA.deliveries[existingIdx] = { ...window.DB_DATA.deliveries[existingIdx], ...newRecord };
    } else {
      window.DB_DATA.deliveries.unshift(newRecord);
    }
  }

  // Update dynamic recent clients quick buttons with freshly transacted client
  renderRecentClientsQuickSelection();

  // Point 3: Auto-update deliveries list and dashboard
  loadChallansList();
  loadDashboard();

  if (!isSilent) {
    showFloatingToast(`Delivery ${dcNo} saved successfully.`, "success", "Saved");
  }

  return true;
}

// New Delivery / Invoice row Artwork Thumbnail Dialog (Paste Ctrl+V / Drop / Clear / Optional Browse)
let activeItemArtworkRow = null;

function openArtworkModal(btn) {
  const row = btn ? btn.closest("tr") : null;
  if (!row) return;
  activeItemArtworkRow = row;

  const sno = (row.querySelector(".nd-item-sno")?.textContent || "").trim();
  const fnVal = (row.querySelector(".nd-cell-fn")?.value || "").trim();
  const detVal = (row.querySelector(".nd-cell-det")?.value || "").trim();
  const label = [fnVal, detVal].filter(Boolean).join(" · ");
  const titleEl = document.getElementById("item-art-modal-title");
  if (titleEl) {
    titleEl.textContent = label ? `Artwork — Row ${sno || ""} (${label})` : `Artwork — Row ${sno || ""}`;
  }

  const artSrc = String(row.dataset.webpDataUrl || row.dataset.imageSrc || "").trim();
  renderItemArtworkModalState(artSrc, row.dataset.imageName || label || "Design");
  openModal("modal-item-artwork-attach");

  const zone = document.getElementById("item-art-paste-zone");
  if (zone) {
    setTimeout(() => { zone.focus(); }, 30);
  }
}

function renderItemArtworkModalState(imgSrc, captionName) {
  const zone = document.getElementById("item-art-paste-zone");
  const emptyEl = document.getElementById("item-art-empty-state");
  const imgEl = document.getElementById("item-art-preview-img");
  const statusEl = document.getElementById("item-art-modal-status");
  const clearBtn = document.getElementById("btn-item-art-clear");

  if (!zone || !emptyEl || !imgEl) return;

  if (!imgSrc) {
    imgEl.src = "";
    imgEl.style.display = "none";
    emptyEl.style.display = "flex";
    zone.classList.remove("has-image");
    if (clearBtn) clearBtn.style.display = "none";
    if (statusEl) statusEl.textContent = "Ready — press Ctrl+V to paste image from clipboard";
    return;
  }

  emptyEl.style.display = "none";
  imgEl.style.display = "block";
  zone.classList.add("has-image");
  if (clearBtn) clearBtn.style.display = "inline-flex";
  if (statusEl) statusEl.textContent = `${captionName || "Artwork"} — press Ctrl+V to replace, or Done`;

  if (imgSrc.startsWith("data:")) {
    imgEl.src = imgSrc;
  } else if (window.__TAURI__) {
    invokeTauri("get_image_base64", { path: imgSrc })
      .then((b64) => { imgEl.src = b64 || getAssetUrl(imgSrc); })
      .catch(() => { imgEl.src = getAssetUrl(imgSrc); });
  } else {
    imgEl.src = getAssetUrl(imgSrc);
  }
}

function closeItemArtworkModal() {
  activeItemArtworkRow = null;
  const zone = document.getElementById("item-art-paste-zone");
  if (zone) zone.classList.remove("drag-over");
  closeModal("modal-item-artwork-attach");
}

function triggerItemArtworkBrowse() {
  const inp = document.getElementById("item-art-file-input");
  if (inp) {
    inp.value = "";
    inp.click();
  }
}

function applyItemArtworkToActiveRow(rawDataUrl, labelName = "Pasted Artwork") {
  const row = activeItemArtworkRow;
  if (!row || !rawDataUrl) return;
  convertImageToWebP(rawDataUrl, (webpDataUrl) => {
    row.dataset.imageSrc = webpDataUrl;
    row.dataset.webpDataUrl = webpDataUrl;
    row.dataset.imageName = labelName;
    delete row.dataset.garviStagingPath;

    const btn = row.querySelector(".btn-item-art");
    if (btn) {
      setupArtworkButton(btn, row, webpDataUrl, labelName);
    }
    if (activeItemArtworkRow === row) {
      renderItemArtworkModalState(webpDataUrl, labelName);
    }
  });
}

function clearActiveItemArtwork() {
  const row = activeItemArtworkRow;
  if (!row) return;
  delete row.dataset.imageSrc;
  delete row.dataset.webpDataUrl;
  delete row.dataset.imageName;
  delete row.dataset.garviStagingPath;

  const btn = row.querySelector(".btn-item-art");
  if (btn) {
    btn.classList.remove("has-art");
    btn.title = "Click to paste/attach artwork";
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;
    btn.onmouseenter = null;
    btn.onmouseleave = null;
  }
  hideArtworkHoverPopover();
  renderItemArtworkModalState("", "");
  const zone = document.getElementById("item-art-paste-zone");
  if (zone) zone.focus();
}

function onItemArtworkFileSelected(event) {
  const file = event && event.target && event.target.files && event.target.files[0];
  if (!file || !activeItemArtworkRow) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    applyItemArtworkToActiveRow(evt.target.result, file.name);
  };
  reader.readAsDataURL(file);
}

function onItemArtworkDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  const zone = document.getElementById("item-art-paste-zone");
  if (zone) zone.classList.add("drag-over");
}

function onItemArtworkDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  const zone = document.getElementById("item-art-paste-zone");
  if (zone) zone.classList.remove("drag-over");
}

function onItemArtworkDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  const zone = document.getElementById("item-art-paste-zone");
  if (zone) zone.classList.remove("drag-over");
  const files = e.dataTransfer && e.dataTransfer.files;
  if (files && files[0] && files[0].type.startsWith("image/")) {
    const file = files[0];
    const reader = new FileReader();
    reader.onload = (evt) => {
      applyItemArtworkToActiveRow(evt.target.result, file.name);
    };
    reader.readAsDataURL(file);
  }
}

window.closeItemArtworkModal = closeItemArtworkModal;
window.triggerItemArtworkBrowse = triggerItemArtworkBrowse;
window.clearActiveItemArtwork = clearActiveItemArtwork;
window.onItemArtworkFileSelected = onItemArtworkFileSelected;
window.onItemArtworkDragOver = onItemArtworkDragOver;
window.onItemArtworkDragLeave = onItemArtworkDragLeave;
window.onItemArtworkDrop = onItemArtworkDrop;

function showArtworkHoverPreview(targetEl, imgSrc, titleText) {
  const popover = document.getElementById("artwork-hover-popover");
  const img = document.getElementById("artwork-hover-img");
  const title = document.getElementById("artwork-hover-title");

  if (!popover || !img) return;

  img.src = imgSrc;
  if (title) title.textContent = titleText || "Artwork Preview";

  const rect = targetEl.getBoundingClientRect();
  let top = rect.top - 260;
  if (top < 10) top = rect.bottom + 8;
  let left = rect.left - 100;
  if (left < 10) left = 10;
  if (left + 260 > window.innerWidth) left = window.innerWidth - 270;

  popover.style.top = `${top}px`;
  popover.style.left = `${left}px`;
  popover.style.display = "flex";
}

function hideArtworkHoverPreview() {
  const popover = document.getElementById("artwork-hover-popover");
  if (popover) popover.style.display = "none";
}

function numberToIndianWords(num) {
  if (!num || isNaN(num) || num <= 0) return "Zero";
  num = Math.floor(num);
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function convertLessThanThousand(n) {
    let str = "";
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + " Hundred ";
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + " ";
      n %= 10;
    }
    if (n > 0) {
      str += ones[n] + " ";
    }
    return str.trim();
  }

  let result = "";
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;

  if (crore > 0) result += convertLessThanThousand(crore) + " Crore ";
  if (lakh > 0) result += convertLessThanThousand(lakh) + " Lakh ";
  if (thousand > 0) result += convertLessThanThousand(thousand) + " Thousand ";
  if (num > 0) result += convertLessThanThousand(num);

  return result.trim();
}

function getToastMeta(iconOrType = "success", customTitle = "") {
  let type = "success";
  let title = customTitle || "Success";
  let iconSvg = `<svg viewBox="0 0 24 24" width="22" height="22" fill="#22C55E"><circle cx="12" cy="12" r="10"/><path d="M8.5 12.5l2.5 2.5 5-5.5" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  if (typeof iconOrType === "string") {
    const low = iconOrType.toLowerCase();
    if (low === "warning" || low === "warn") {
      type = "warning";
      iconSvg = `<svg viewBox="0 0 24 24" width="22" height="22" fill="#F59E0B"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16.8" r="1.2" fill="#FFFFFF"/></svg>`;
      if (!customTitle) title = "Warning";
    } else if (low === "error") {
      type = "error";
      iconSvg = `<svg viewBox="0 0 24 24" width="22" height="22" fill="#EF4444"><rect x="3.5" y="3.5" width="17" height="17" rx="4" transform="rotate(45 12 12)"/><line x1="12" y1="8" x2="12" y2="13" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16.5" r="1.2" fill="#FFFFFF"/></svg>`;
      if (!customTitle) title = "Error";
    } else if (low === "delete" || low.includes("trash")) {
      type = "delete";
      iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#DC2626" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;
      if (!customTitle) title = "Deleted";
    } else if (low === "info" || low === "convert") {
      type = "info";
      iconSvg = `<svg viewBox="0 0 24 24" width="22" height="22" fill="#2563EB"><circle cx="12" cy="12" r="10"/><line x1="12" y1="11" x2="12" y2="16.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="7.6" r="1.2" fill="#FFFFFF"/></svg>`;
      if (!customTitle) title = low === "convert" ? "Converting" : "Information";
    } else if (low === "print" || low === "pdf" || low.includes("print")) {
      type = "print";
      iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#544EE3" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>`;
      if (!customTitle) title = low === "pdf" ? "Export PDF" : "Printing";
    } else if (low === "payment" || low.includes("cash") || low.includes("receipt")) {
      type = "payment";
      iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#10B981" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`;
      if (!customTitle) title = "Payment";
    } else if (iconOrType.includes("<svg")) {
      iconSvg = iconOrType;
    }
  }
  return { type, title, iconSvg };
}

function dismissToastEl(toast) {
  if (!toast || !toast.parentNode) return;
  if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
  toast.style.transition = "opacity 0.22s ease, transform 0.22s ease";
  toast.style.opacity = "0";
  toast.style.transform = "translateY(-12px)";
  setTimeout(() => {
    if (toast.parentNode) toast.remove();
  }, 230);
}

function showFloatingToast(msg, iconOrType = "success", customTitle = "", options = {}) {
  const container = document.getElementById("floating-toast-container");
  if (!container) return null;

  const { type, title, iconSvg } = getToastMeta(iconOrType, customTitle);
  const stickyId = options && options.stickyId ? String(options.stickyId) : "";
  let toast = stickyId ? container.querySelector(`[data-toast-id="${stickyId}"]`) : null;
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "floating-toast";
    if (stickyId) toast.dataset.toastId = stickyId;
    container.appendChild(toast);
  }
  if (toast._dismissTimer) {
    clearTimeout(toast._dismissTimer);
    toast._dismissTimer = null;
  }

  const pct = (options && typeof options.progress === "number")
    ? Math.max(0, Math.min(100, options.progress))
    : null;
  const actionLabel = options && options.actionLabel ? String(options.actionLabel) : "";

  toast.innerHTML = `
    <div class="toast-icon-box ${type}">
      ${iconSvg}
    </div>
    <div class="toast-body">
      <div class="toast-title">${escapeHtml(title)}</div>
      <div class="toast-msg">${escapeHtml(msg)}</div>
      ${pct !== null ? `<div class="toast-progress-wrap"><div class="toast-progress-bar" style="width:${pct}%"></div></div>` : ""}
      ${actionLabel ? `<button type="button" class="toast-action-link ${type}">${escapeHtml(actionLabel)}</button>` : ""}
    </div>
    <button type="button" class="toast-close-btn" title="Dismiss">&times;</button>
  `;

  const closeBtn = toast.querySelector(".toast-close-btn");
  if (closeBtn) closeBtn.onclick = () => dismissToastEl(toast);
  if (actionLabel && typeof options.onAction === "function") {
    const actBtn = toast.querySelector(".toast-action-link");
    if (actBtn) {
      actBtn.onclick = () => {
        options.onAction();
        dismissToastEl(toast);
      };
    }
  }

  const autoCloseMs = (options && typeof options.autoCloseMs === "number")
    ? options.autoCloseMs
    : (stickyId ? 0 : 3400);
  if (autoCloseMs > 0) {
    toast._dismissTimer = setTimeout(() => dismissToastEl(toast), autoCloseMs);
  }
  return toast;
}

function showProgressToast(toastId, title, msg, current, total, type = "pdf") {
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  return showFloatingToast(msg, type, title, {
    stickyId: toastId,
    progress: pct,
    autoCloseMs: 0,
  });
}

function finishProgressToast(toastId, title, msg, type = "success", delayMs = 3000) {
  return showFloatingToast(msg, type, title, {
    stickyId: toastId,
    progress: 100,
    autoCloseMs: delayMs,
  });
}

function showPdfExportToast(filePath, docType) {
  const container = document.getElementById("floating-toast-container");
  if (!container) return;
  const fileName = String(filePath || "").split(/[/\\]/).pop();
  const toast = document.createElement("div");
  toast.className = "floating-toast";
  toast.style.width = "410px";
  toast.style.maxWidth = "90vw";
  const escPath = String(filePath || "").replace(/\\/g, "\\\\");
  toast.innerHTML = `
    <div class="toast-icon-box print">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#544EE3" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
    </div>
    <div class="toast-body" style="flex: 1; min-width: 0;">
      <div class="toast-title">${escapeHtml(docType || 'PDF')} Exported</div>
      <div class="toast-msg" style="word-break: break-all; font-size: 11.5px; margin-bottom: 6px;">${escapeHtml(fileName)}</div>
      <div style="display: flex; gap: 8px; margin-top: 2px;">
        <button type="button" class="btn btn-xs btn-primary" onclick="openFileExternal('${escPath}')" style="padding: 3px 10px; font-size: 11px; border-radius: 4px; font-weight: 700; cursor: pointer;">Open PDF</button>
        <button type="button" class="btn btn-xs btn-outline" onclick="openInFileManager('${escPath}')" style="padding: 3px 10px; font-size: 11px; border-radius: 4px; font-weight: 700; cursor: pointer;">Show in Folder</button>
      </div>
    </div>
    <button type="button" class="toast-close-btn" title="Dismiss" onclick="this.closest('.floating-toast').remove()">&times;</button>
  `;
  container.appendChild(toast);
  setTimeout(() => dismissToastEl(toast), 10000);
}

async function openFileExternal(path) {
  if (window.__TAURI__) {
    try {
      await invokeTauri("open_file_external", { path });
    } catch (e) {
      console.error("Open file error:", e);
    }
  }
}

async function openInFileManager(path) {
  if (window.__TAURI__) {
    try {
      await invokeTauri("open_in_file_manager", { path });
    } catch (e) {
      console.error("Open file manager error:", e);
    }
  }
}

// Window global bindings for event handlers
window.showNewDeliveryView = showNewDeliveryView;
window.closeNewDeliveryView = closeNewDeliveryView;
window.openNewChallanModal = openNewChallanModal;
window.toggleNewDeliveryDetails = toggleNewDeliveryDetails;
window.toggleNewDeliverySummary = toggleNewDeliverySummary;
window.toggleAiFastEntryBar = toggleAiFastEntryBar;
window.processAiFastEntry = processAiFastEntry;
window.selectNewDeliveryClient = selectNewDeliveryClient;
window.onNewDeliveryClientChanged = onNewDeliveryClientChanged;
window.addNewDeliveryItemRow = addNewDeliveryItemRow;
window.deleteDeliveryItemRow = deleteDeliveryItemRow;
window.onItemFieldChanged = onItemFieldChanged;
window.onColorFieldEnter = onColorFieldEnter;
window.recalculateNewDeliverySummary = recalculateNewDeliverySummary;
window.clearNewDeliveryForm = clearNewDeliveryForm;
window.handleNewDeliveryClick = handleNewDeliveryClick;
window.confirmSaveAndNewDelivery = confirmSaveAndNewDelivery;
window.confirmDiscardAndNewDelivery = confirmDiscardAndNewDelivery;
window.saveNewDelivery = saveNewDelivery;
window.openArtworkModal = openArtworkModal;
window.showArtworkHoverPreview = showArtworkHoverPreview;
window.hideArtworkHoverPreview = hideArtworkHoverPreview;
window.getRateForFormat = getRateForFormat;
window.getFilmChargeForFormat = getFilmChargeForFormat;
window.initRowDragAndDrop = initRowDragAndDrop;
window.reindexItemRows = reindexItemRows;
window.showFloatingToast = showFloatingToast;
window.numberToIndianWords = numberToIndianWords;
window.parseAiFastEntryText = parseAiFastEntryText;
window.goToDcPage = goToDcPage;
window.loadChallansList = loadChallansList;
window.openGlobalClockCalendar = openGlobalClockCalendar;
window.openDateInputCalendar = openDateInputCalendar;
window.closeCustomCalendar = closeCustomCalendar;
window.calPrevMonth = calPrevMonth;
window.calNextMonth = calNextMonth;
window.calPrevYear = calPrevYear;
window.calNextYear = calNextYear;
window.calSelectMonth = calSelectMonth;
window.calSelectDay = calSelectDay;
window.toggleCalMonthYearPicker = toggleCalMonthYearPicker;
window.onCalTimePresetChange = onCalTimePresetChange;
window.calSetToNow = calSetToNow;
window.confirmCustomCalendarSelection = confirmCustomCalendarSelection;
window.getGlobalAppDate = getGlobalAppDate;
window.parseItemDate = parseItemDate;

async function onDcClientSelected() {
  const clientSel = document.getElementById("dc-form-client");
  const clientId = parseInt(clientSel.value, 10);
  if (!clientId) return;

  try {
    const rates = await invokeTauri("get_client_rates", { clientId });
    cachedClientRates = {};
    rates.forEach((r) => {
      cachedClientRates[r.format_name] = r;
    });

    // Update existing rows
    document.querySelectorAll(".dc-row").forEach((row) => {
      updateDcRowPricing(row);
    });
    recalcDcTotals();
  } catch (err) {
    console.error("Client rates lookup error:", err);
  }
}

function addDcItemRow() {
  const tbody = document.getElementById("dc-items-body");
  const row = document.createElement("tr");
  row.className = "dc-row";

  const formatOptions = cachedFormats.map((f) => `<option value="${f.name}">${f.name}</option>`).join("");

  row.innerHTML = `
    <td><input type="text" class="dc-file" placeholder="Job name" style="width:100%; padding:4px;"></td>
    <td>
      <select class="dc-format" style="width:100%; padding:4px;" onchange="updateDcRowPricing(this.closest('tr'))">
        ${formatOptions}
      </select>
    </td>
    <td><input type="text" class="dc-w" value="18" style="width:65px; padding:4px;" oninput="recalcDcRow(this.closest('tr'))"></td>
    <td><input type="text" class="dc-h" value="22" style="width:65px; padding:4px;" oninput="recalcDcRow(this.closest('tr'))"></td>
    <td><input type="text" class="dc-col" value="1" style="width:55px; padding:4px;" oninput="recalcDcRow(this.closest('tr'))"></td>
    <td><input type="text" class="dc-rate" value="0.50" style="width:75px; padding:4px;" oninput="recalcDcRow(this.closest('tr'))"></td>
    <td><input type="text" class="dc-film" value="0.0" style="width:65px; padding:4px;" oninput="recalcDcRow(this.closest('tr'))"></td>
    <td class="text-right dc-amt" style="font-weight:600;">₹ 0.00</td>
    <td><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove(); recalcDcTotals();">&times;</button></td>
  `;

  tbody.appendChild(row);
  updateDcRowPricing(row);
}

function updateDcRowPricing(row) {
  if (!row) return;
  const fmt = row.querySelector(".dc-format").value;
  const rateInput = row.querySelector(".dc-rate");
  const filmInput = row.querySelector(".dc-film");

  if (cachedClientRates[fmt]) {
    rateInput.value = cachedClientRates[fmt].rate;
    filmInput.value = cachedClientRates[fmt].film_charge;
  } else {
    const fObj = cachedFormats.find((f) => f.name === fmt);
    if (fObj) {
      rateInput.value = fObj.default_rate;
      filmInput.value = fObj.film_charge;
    }
  }
  recalcDcRow(row);
}

function recalcDcRow(row) {
  if (!row) return;
  const w = parseFloat(row.querySelector(".dc-w").value) || 0;
  const h = parseFloat(row.querySelector(".dc-h").value) || 0;
  const col = parseInt(row.querySelector(".dc-col").value, 10) || 1;
  const rate = parseFloat(row.querySelector(".dc-rate").value) || 0;
  const film = parseFloat(row.querySelector(".dc-film").value) || 0;

  const fmt = row.querySelector(".dc-format").value;
  const minCharge = (cachedClientRates[fmt] && cachedClientRates[fmt].minimum_charge) || 0;

  const raw = w * h * col * rate;
  const base = raw > 0 && raw < minCharge ? minCharge : raw;
  const total = Math.round((base + film) * 100) / 100;

  row.querySelector(".dc-amt").textContent = formatINR(total);
  row.dataset.amount = total;
  recalcDcTotals();
}

async function recalcDcTotals() {
  let subtotal = 0;
  let totalColors = 0;
  document.querySelectorAll(".dc-row").forEach((r) => {
    subtotal += parseFloat(r.dataset.amount || 0);
    totalColors += parseInt(r.querySelector(".dc-col") ? r.querySelector(".dc-col").value : 1, 10) || 0;
  });

  const adj = parseFloat(document.getElementById("dc-form-adj").value) || 0;
  const grandTotal = Math.max(0, subtotal + adj);

  document.getElementById("dc-out-colors").textContent = totalColors;
  document.getElementById("dc-out-total").textContent = formatINR(grandTotal);

  try {
    const words = await invokeTauri("amount_to_words", { val: grandTotal });
    document.getElementById("dc-out-words").textContent = words;
  } catch (err) {
    document.getElementById("dc-out-words").textContent = `${grandTotal} Rupees only`;
  }
}

async function submitSaveChallan() {
  const clientSel = document.getElementById("dc-form-client");
  const clientId = parseInt(clientSel.value, 10);
  const clientName = clientSel.options[clientSel.selectedIndex].dataset.name;
  const dcNo = document.getElementById("dc-form-no").value.trim();
  const date = document.getElementById("dc-form-date").value;
  const adj = parseFloat(document.getElementById("dc-form-adj").value) || 0;

  const rows = document.querySelectorAll(".dc-row");
  if (!rows.length) {
    showFloatingToast("Please add at least one line item.", "warning", "Missing Item");
    return;
  }

  const items = [];
  rows.forEach((r, idx) => {
    items.push({
      id: null,
      dc_id: null,
      item_order: idx + 1,
      file_name: r.querySelector(".dc-file").value.trim() || null,
      details: null,
      format_name: r.querySelector(".dc-format").value,
      size_w: parseFloat(r.querySelector(".dc-w").value) || 0,
      size_h: parseFloat(r.querySelector(".dc-h").value) || 0,
      color: parseInt(r.querySelector(".dc-col").value, 10) || 1,
      rate: parseFloat(r.querySelector(".dc-rate").value) || 0,
      film_charge: parseFloat(r.querySelector(".dc-film").value) || 0,
      amount: parseFloat(r.dataset.amount || 0),
    });
  });

  const input = {
    id: null,
    dc_no: dcNo,
    dc_type: "REGULAR",
    date,
    client_id: clientId,
    client_name: clientName,
    adjustment: adj,
    notes: null,
    items,
  };

  try {
    await invokeTauri("save_challan", { input });
    closeModal("modal-new-challan");
    loadChallansList();
    loadDashboard();
    showFloatingToast(`Delivery ${dcNo} saved successfully.`, "success", "Saved");
  } catch (err) {
    showFloatingToast("Error saving DC: " + err, "error");
  }
}

// ==========================================
// 4. INVOICES & NEW INVOICE CONTROLLER
// ==========================================
let invLoadedList = [];
let invAllCachedList = [];
let invFilteredList = [];
let invSelectedIds = new Set();
let invCurrentPage = 1;
const invPageSize = 100;
let invTotalCount = 0;
let invSearchQuery = "";
let invActiveFilter = "ALL"; // "ALL" or "UNPAID"
let invDateFilter = "Everything";
let invAdvancedFilters = null;
let invLastClickedRowIdx = null;
let invSearchTimer = null;

let currentEditingInvId = null;
let niDetailsCollapsed = false;
let niSummaryCollapsed = false;
let niAiBarExpanded = false;
let importedDcIdsForInvoice = new Set();

function onInvoicesSearchInput() {
  clearTimeout(invSearchTimer);
  invSearchTimer = setTimeout(() => {
    invSearchQuery = (document.getElementById("inv-search-input") ? document.getElementById("inv-search-input").value : "").trim();
    invCurrentPage = 1;
    loadInvoicesList();
  }, 250);
}

async function loadInvoicesList() {
  const s = document.getElementById("inv-search-input") ? document.getElementById("inv-search-input").value.trim() : "";
  invSearchQuery = s;

  try {
    let list = [];

    // 1. Fetch from Tauri if available
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      try {
        const dbList = await invokeTauri("list_invoices", { search: "", status: "All", limit: 3000 });
        list = Array.isArray(dbList) ? dbList : [];
      } catch (e) {
        console.warn("Tauri list_invoices notice:", e);
        list = [];
      }
    } else if (window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
      list = [...window.DB_DATA.invoices];
    }

    invAllCachedList = [...list];

    // 2. Unpaid filter
    if (invActiveFilter === "UNPAID") {
      list = list.filter(item => {
        const st = (item.status || "").toLowerCase();
        const bal = parseFloat(item.balance_amount) || 0;
        return st.includes("unpaid") || st.includes("partial") || bal > 0;
      });
    }

    // 3. Period filter using Global App Date
    if (invDateFilter && invDateFilter !== "Everything") {
      const refDate = getGlobalAppDate();
      const refYear = refDate.getFullYear();
      const refMonth = refDate.getMonth();
      const refDay = refDate.getDate();

      const todayStart = new Date(refYear, refMonth, refDay, 0, 0, 0, 0);
      const todayEnd = new Date(refYear, refMonth, refDay, 23, 59, 59, 999);

      const yestStart = new Date(refYear, refMonth, refDay - 1, 0, 0, 0, 0);
      const yestEnd = new Date(refYear, refMonth, refDay - 1, 23, 59, 59, 999);

      const dayOfWeek = refDate.getDay();
      const thisWeekStart = new Date(refYear, refMonth, refDay - dayOfWeek, 0, 0, 0, 0);
      const thisWeekEnd = new Date(refYear, refMonth, refDay - dayOfWeek + 6, 23, 59, 59, 999);

      const prevWeekStart = new Date(refYear, refMonth, refDay - dayOfWeek - 7, 0, 0, 0, 0);
      const prevWeekEnd = new Date(refYear, refMonth, refDay - dayOfWeek - 1, 23, 59, 59, 999);

      const thisMonthStart = new Date(refYear, refMonth, 1, 0, 0, 0, 0);
      const thisMonthEnd = new Date(refYear, refMonth + 1, 0, 23, 59, 59, 999);

      const prevMonthStart = new Date(refYear, refMonth - 1, 1, 0, 0, 0, 0);
      const prevMonthEnd = new Date(refYear, refMonth, 0, 23, 59, 59, 999);

      const currentQuarter = Math.floor(refMonth / 3);
      const thisQuarterStart = new Date(refYear, currentQuarter * 3, 1, 0, 0, 0, 0);
      const thisQuarterEnd = new Date(refYear, (currentQuarter + 1) * 3, 0, 23, 59, 59, 999);

      const prevQuarterStart = new Date(refYear, (currentQuarter - 1) * 3, 1, 0, 0, 0, 0);
      const prevQuarterEnd = new Date(refYear, currentQuarter * 3, 0, 23, 59, 59, 999);

      const thisYearStart = new Date(refYear, 0, 1, 0, 0, 0, 0);
      const thisYearEnd = new Date(refYear, 11, 31, 23, 59, 59, 999);

      const prevYearStart = new Date(refYear - 1, 0, 1, 0, 0, 0, 0);
      const prevYearEnd = new Date(refYear - 1, 11, 31, 23, 59, 59, 999);

      list = list.filter(item => {
        const itemDate = parseItemDate(item.date);
        if (!itemDate) return false;
        switch (invDateFilter) {
          case "Today": return itemDate >= todayStart && itemDate <= todayEnd;
          case "Yesterday": return itemDate >= yestStart && itemDate <= yestEnd;
          case "This Week": return itemDate >= thisWeekStart && itemDate <= thisWeekEnd;
          case "Previous Week": return itemDate >= prevWeekStart && itemDate <= prevWeekEnd;
          case "This Month": return itemDate >= thisMonthStart && itemDate <= thisMonthEnd;
          case "Previous Month": return itemDate >= prevMonthStart && itemDate <= prevMonthEnd;
          case "This Quarter": return itemDate >= thisQuarterStart && itemDate <= thisQuarterEnd;
          case "Previous Quarter": return itemDate >= prevQuarterStart && itemDate <= prevQuarterEnd;
          case "This Year": return itemDate >= thisYearStart && itemDate <= thisYearEnd;
          case "Previous Year": return itemDate >= prevYearStart && itemDate <= prevYearEnd;
          default: return true;
        }
      });
    }

    // 4. Search query
    if (invSearchQuery) {
      const q = invSearchQuery.toLowerCase();
      list = list.filter(item =>
        (item.invoice_no && String(item.invoice_no).toLowerCase().includes(q)) ||
        (item.client_name && item.client_name.toLowerCase().includes(q)) ||
        (item.dc_nos && String(item.dc_nos).toLowerCase().includes(q)) ||
        (item.status && item.status.toLowerCase().includes(q)) ||
        (item.date && item.date.toLowerCase().includes(q))
      );
    }

    // 5. Advanced filters
    if (invAdvancedFilters) {
      if (invAdvancedFilters.client_name) {
        list = list.filter(i => (i.client_name || '').toLowerCase() === invAdvancedFilters.client_name.toLowerCase());
      }
      if (invAdvancedFilters.invoice_no) {
        list = list.filter(i => String(i.invoice_no || '').includes(invAdvancedFilters.invoice_no));
      }
      if (invAdvancedFilters.type) {
        const wantTax = invAdvancedFilters.type.toLowerCase().includes("tax") && !invAdvancedFilters.type.toLowerCase().includes("non");
        list = list.filter(i => {
          const raw = (i.invoice_type || "").toUpperCase();
          const itemIsTax = raw.includes("TAX") && !raw.includes("NON");
          return wantTax ? itemIsTax : !itemIsTax;
        });
      }
      if (invAdvancedFilters.design_status) {
        list = list.filter(i => (i.design_status || '').toLowerCase() === invAdvancedFilters.design_status.toLowerCase());
      }
      if (invAdvancedFilters.status) {
        list = list.filter(i => (i.payment_status || i.status || '').toLowerCase() === invAdvancedFilters.status.toLowerCase());
      }
      if (invAdvancedFilters.amount_from) {
        list = list.filter(i => (i.grand_total || 0) >= parseFloat(invAdvancedFilters.amount_from));
      }
      if (invAdvancedFilters.amount_to) {
        list = list.filter(i => (i.grand_total || 0) <= parseFloat(invAdvancedFilters.amount_to));
      }
      if (invAdvancedFilters.date_from) {
        const fromD = parseItemDate(invAdvancedFilters.date_from);
        if (fromD) {
          fromD.setHours(0, 0, 0, 0);
          list = list.filter(i => {
            const d = parseItemDate(i.date);
            return d && d >= fromD;
          });
        }
      }
      if (invAdvancedFilters.date_to) {
        const toD = parseItemDate(invAdvancedFilters.date_to);
        if (toD) {
          toD.setHours(23, 59, 59, 999);
          list = list.filter(i => {
            const d = parseItemDate(i.date);
            return d && d <= toD;
          });
        }
      }
    }

    invFilteredList = list;
    invTotalCount = list.length;

    const totalPages = Math.max(1, Math.ceil(invTotalCount / invPageSize));
    if (invCurrentPage > totalPages) invCurrentPage = totalPages;
    if (invCurrentPage < 1) invCurrentPage = 1;

    const startIdx = (invCurrentPage - 1) * invPageSize;
    invLoadedList = invFilteredList.slice(startIdx, startIdx + invPageSize);
    renderInvoicesTable(invLoadedList, startIdx);

    // Update Header and Footer info
    const pageInfo = document.getElementById("inv-page-info");
    if (pageInfo) {
      pageInfo.textContent = `Page ${invCurrentPage} of ${totalPages} (Total: ${invTotalCount})`;
    }
    const pageSummary = document.getElementById("inv-page-summary");
    if (pageSummary) {
      pageSummary.textContent = `${invCurrentPage} of ${totalPages}`;
    }
    updateInvBulkActionBar();
    renderInvPagination(totalPages);
  } catch (err) {
    console.warn("Invoices load error:", err);
  }
}

function renderInvoicesTable(list, startIdx = 0) {
  const tbody = document.getElementById("invoices-table-body");
  if (!tbody) return;

  const selectAllCb = document.getElementById("inv-select-all");
  let allOnPageSelected = list.length > 0;

  tbody.innerHTML = list.map((item, idx) => {
    const sNo = startIdx + idx + 1;
    const isSelected = invSelectedIds.has(item.id);
    if (!isSelected) allOnPageSelected = false;

    // Design pill badge
    const ds = (item.design_status || "Not Attached").trim();
    let designBadgeClass = "pill-not-attached";
    if (ds.toLowerCase() === "attached") designBadgeClass = "pill-attached";
    else if (ds.toLowerCase() === "partial") designBadgeClass = "pill-partial";
    else if (ds.toLowerCase() === "no need") designBadgeClass = "pill-none";

    // Type text
    const isTax = (item.invoice_type || "").toUpperCase().includes("TAX");
    const typeClass = isTax ? "type-tax" : "type-regular";
    const typeLabel = isTax ? "Tax Invoice" : "Regular Invoice";

    // Status pill badge
    const st = (item.payment_status || item.status || "Documented").trim();
    let statusBadgeClass = "pill-documented";
    if (st.toLowerCase() === "paid") statusBadgeClass = "pill-paid";
    else if (st.toLowerCase() === "edited" || st.toLowerCase() === "partial") statusBadgeClass = "pill-edited";
    else if (st.toLowerCase() === "unpaid") statusBadgeClass = "pill-unpaid";

    const dateFormatted = formatDeliveryDate(item.date);
    const amtFormatted = formatAmount(item.grand_total);
    const fcVal = parseFloat(item.total_film_charges || 0.0);
    const fcFormatted = formatAmount(fcVal);
    const fcClass = fcVal > 0 ? "film-charge-colored" : "";

    return `
      <tr class="${isSelected ? 'row-selected' : ''}" data-id="${item.id}" data-idx="${idx}" onclick="handleInvRowClick(event, ${item.id}, ${idx})" ondblclick="showInvoiceOverview(${item.id})">
        <td>
          <div class="td-sno-wrap">
            <input type="checkbox" class="app-checkbox inv-row-cb" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation()" onchange="onInvRowChecked(${item.id}, ${idx}, this.checked, event)">
            <span>${sNo}</span>
          </div>
        </td>
        <td class="text-center font-medium">${item.invoice_no || ''}</td>
        <td class="text-center">${dateFormatted}</td>
        <td class="text-left font-medium">${item.client_name || ''}</td>
        <td class="text-right font-medium">${amtFormatted}</td>
        <td class="text-right ${fcClass}">${fcFormatted}</td>
        <td class="text-center"><span class="pill-badge ${designBadgeClass}">${ds}</span></td>
        <td class="text-center"><span class="${typeClass}">${typeLabel}</span></td>
        <td class="text-center"><span class="pill-badge ${statusBadgeClass}">${st}</span></td>
        <td class="text-center">
          <div class="actions-cell-wrap" onclick="event.stopPropagation()">
            <button class="action-icon-btn edit" title="Edit Invoice" onclick="editInvoice(${item.id})">${ICONS.edit}</button>
            <button class="action-icon-btn print" title="Print Invoice" onclick="printInvoice(${item.id})">${ICONS.print}</button>
            <button class="action-icon-btn pdf" title="Export PDF" onclick="exportInvoicePdf(${item.id})">${ICONS.pdf}</button>
            <button class="action-icon-btn delete" title="Delete Invoice" onclick="confirmDeleteInvoice(${item.id}, '${item.invoice_no}')">${ICONS.trash}</button>
            <button class="action-icon-btn artwork" title="Artwork Designs" onclick="openInvoiceDesigns(${item.id})">${ICONS.image}</button>
            <button class="action-icon-btn preview" title="Invoice Overview" onclick="showInvoiceOverview(${item.id})">${ICONS.eye}</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  if (selectAllCb) {
    selectAllCb.checked = allOnPageSelected && list.length > 0;
  }
}

function handleInvRowClick(event, id, rowIdx) {
  if (event.target.closest(".actions-cell-wrap") || event.target.closest("button") || event.target.closest(".app-checkbox")) {
    return;
  }
  const isSelected = invSelectedIds.has(id);
  onInvRowChecked(id, rowIdx, !isSelected, event);
}

function onInvRowChecked(id, rowIdx, isChecked, event) {
  if (event && event.shiftKey && invLastClickedRowIdx !== null) {
    const start = Math.min(invLastClickedRowIdx, rowIdx);
    const end = Math.max(invLastClickedRowIdx, rowIdx);
    for (let i = start; i <= end; i++) {
      if (invLoadedList[i]) {
        if (isChecked) invSelectedIds.add(invLoadedList[i].id);
        else invSelectedIds.delete(invLoadedList[i].id);
      }
    }
  } else {
    if (isChecked) invSelectedIds.add(id);
    else invSelectedIds.delete(id);
  }
  invLastClickedRowIdx = rowIdx;
  renderInvoicesTable(invLoadedList, (invCurrentPage - 1) * invPageSize);
  updateInvBulkActionBar();
}

function onInvoiceRowClick(event, id, rowIdx) {
  handleInvRowClick(event, id, rowIdx);
}

function onInvoiceCheckboxClick(event, id, rowIdx) {
  event.stopPropagation();
  onInvRowChecked(id, rowIdx, event.target.checked, event);
}

function toggleSelectAllInvoicesPage(checked) {
  invLoadedList.forEach(item => {
    if (checked) {
      invSelectedIds.add(item.id);
    } else {
      invSelectedIds.delete(item.id);
    }
  });
  renderInvoicesTable(invLoadedList, (invCurrentPage - 1) * invPageSize);
  updateInvBulkActionBar();
}

function deselectAllInvoices() {
  invSelectedIds.clear();
  renderInvoicesTable(invLoadedList, (invCurrentPage - 1) * invPageSize);
  updateInvBulkActionBar();
}

function updateInvBulkActionBar() {
  const bar = document.getElementById("inv-multi-select-bar");
  const countSpan = document.getElementById("inv-selected-count");
  const footerCount = document.getElementById("inv-footer-selected-count");

  const total = invTotalCount;
  const count = invSelectedIds.size;

  if (footerCount) {
    footerCount.textContent = `${count} of ${total} invoices selected`;
  }

  if (count > 0) {
    if (bar) bar.style.display = "flex";
    if (countSpan) countSpan.textContent = `${count} selected`;
  } else {
    if (bar) bar.style.display = "none";
  }
}

function toggleUnpaidInvoicesFilter() {
  const btn = document.getElementById("btn-unpaid-filter");
  if (invActiveFilter === "UNPAID") {
    invActiveFilter = "ALL";
    if (btn) btn.classList.remove("active");
  } else {
    invActiveFilter = "UNPAID";
    if (btn) btn.classList.add("active");
  }
  invCurrentPage = 1;
  loadInvoicesList();
}

function toggleInvFilterMenu(event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById("inv-filter-dropdown-menu");
  if (!menu) return;
  const isHidden = menu.style.display === "none" || !menu.style.display;
  menu.style.display = isHidden ? "block" : "none";

  if (isHidden) {
    const closeHandler = (e) => {
      if (!e.target.closest(".filter-dropdown-wrap")) {
        menu.style.display = "none";
        document.removeEventListener("click", closeHandler);
      }
    };
    setTimeout(() => document.addEventListener("click", closeHandler), 10);
  }
}

function selectInvDateFilter(name) {
  invDateFilter = name;
  const label = document.getElementById("btn-inv-filter-label");
  if (label) {
    label.textContent = name === "Everything" ? "Filter -" : name;
  }
  const menu = document.getElementById("inv-filter-dropdown-menu");
  if (menu) {
    menu.style.display = "none";
    menu.querySelectorAll(".dropdown-item").forEach(item => {
      item.classList.toggle("active", item.textContent.trim() === name);
    });
  }
  invCurrentPage = 1;
  loadInvoicesList();
}

function goToInvPage(page) {
  const totalPages = Math.max(1, Math.ceil(invTotalCount / invPageSize));
  if (page < 1 || page > totalPages) return;
  invCurrentPage = page;
  loadInvoicesList();
}

function renderInvPagination(totalPages) {
  const container = document.getElementById("inv-page-numbers");
  const summary = document.getElementById("inv-page-summary");
  const prevBtn = document.getElementById("inv-btn-prev");
  const nextBtn = document.getElementById("inv-btn-next");

  if (summary) summary.textContent = `${invCurrentPage} of ${totalPages}`;
  if (prevBtn) prevBtn.disabled = invCurrentPage <= 1;
  if (nextBtn) nextBtn.disabled = invCurrentPage >= totalPages;

  if (!container) return;

  let pagesToShow = [];
  const maxButtons = 5;
  let startPage = Math.max(1, invCurrentPage - 2);
  let endPage = Math.min(totalPages, startPage + maxButtons - 1);
  if (endPage - startPage < maxButtons - 1) {
    startPage = Math.max(1, endPage - maxButtons + 1);
  }

  for (let p = startPage; p <= endPage; p++) {
    pagesToShow.push(p);
  }

  container.innerHTML = pagesToShow.map(p => `
    <button class="page-btn ${p === invCurrentPage ? 'active' : ''}" onclick="goToInvPage(${p})">${p}</button>
  `).join("");
}

// Invoices Advanced Search
async function openInvoiceAdvancedSearchModal() {
  const sel = document.getElementById("adv-inv-client-name");
  if (sel) {
    const currentVal = (invAdvancedFilters && invAdvancedFilters.client_name) || sel.value || "";
    const names = getAllClientNames();
    sel.innerHTML = `<option value="">All Clients</option>` +
      names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");
    sel.value = currentVal;
  }

  let sourceList = Array.isArray(invAllCachedList) && invAllCachedList.length > 0 ? invAllCachedList : [];
  if (!sourceList.length && window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    try {
      const dbList = await invokeTauri("list_invoices", { search: "", status: "All", limit: 3000 });
      if (Array.isArray(dbList)) {
        sourceList = dbList;
        invAllCachedList = dbList;
      }
    } catch (_) {}
  } else if (!sourceList.length && window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
    sourceList = window.DB_DATA.invoices;
  }

  const designSel = document.getElementById("adv-inv-design-status");
  if (designSel) {
    const curDes = (invAdvancedFilters && invAdvancedFilters.design_status) || designSel.value || "";
    const uniqueDesigns = Array.from(new Set(
      sourceList.map(i => (i.design_status || "").trim()).filter(Boolean)
    )).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    designSel.innerHTML = `<option value="">All Designs</option>` +
      uniqueDesigns.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
    designSel.value = uniqueDesigns.includes(curDes) ? curDes : "";
  }

  const statusSel = document.getElementById("adv-inv-status");
  if (statusSel) {
    const curSt = (invAdvancedFilters && invAdvancedFilters.status) || statusSel.value || "";
    const uniqueStatuses = Array.from(new Set(
      sourceList.map(i => (i.payment_status || i.status || "").trim()).filter(Boolean)
    )).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    statusSel.innerHTML = `<option value="">All Statuses</option>` +
      uniqueStatuses.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
    statusSel.value = uniqueStatuses.includes(curSt) ? curSt : "";
  }

  const typeSel = document.getElementById("adv-inv-type");
  if (typeSel) {
    const curType = (invAdvancedFilters && invAdvancedFilters.type) || typeSel.value || "";
    const hasTax = sourceList.some(i => {
      const t = (i.invoice_type || "").toUpperCase();
      return t.includes("TAX") && !t.includes("NON");
    });
    const hasReg = sourceList.some(i => {
      const t = (i.invoice_type || "").toUpperCase();
      return !t.includes("TAX") || t.includes("NON");
    });
    let typeOpts = `<option value="">All Types</option>`;
    if (hasTax || !sourceList.length) typeOpts += `<option value="Tax Invoice">Tax Invoice</option>`;
    if (hasReg || !sourceList.length) typeOpts += `<option value="Regular Invoice">Regular Invoice</option>`;
    typeSel.innerHTML = typeOpts;
    typeSel.value = curType;
  }

  openModal("modal-inv-advanced-search");
}

function submitInvoiceAdvancedSearch() {
  const filters = {
    client_name: document.getElementById("adv-inv-client-name").value,
    invoice_no: document.getElementById("adv-inv-no").value.trim(),
    type: document.getElementById("adv-inv-type").value,
    date_from: document.getElementById("adv-inv-date-from").value.trim(),
    date_to: document.getElementById("adv-inv-date-to").value.trim(),
    amount_from: document.getElementById("adv-inv-amount-from").value.trim(),
    amount_to: document.getElementById("adv-inv-amount-to").value.trim(),
    design_status: document.getElementById("adv-inv-design-status").value,
    status: document.getElementById("adv-inv-status").value
  };
  const hasFilter = Object.values(filters).some(v => Boolean(v));
  invAdvancedFilters = hasFilter ? filters : null;
  const resetBtn = document.getElementById("btn-inv-adv-reset");
  if (resetBtn) resetBtn.style.display = hasFilter ? "inline-flex" : "none";
  closeModal("modal-inv-advanced-search");
  invCurrentPage = 1;
  loadInvoicesList();
}

function resetInvoiceAdvancedSearch() {
  document.getElementById("adv-inv-client-name").value = "";
  document.getElementById("adv-inv-no").value = "";
  document.getElementById("adv-inv-type").value = "";
  document.getElementById("adv-inv-date-from").value = "";
  document.getElementById("adv-inv-date-to").value = "";
  document.getElementById("adv-inv-amount-from").value = "";
  document.getElementById("adv-inv-amount-to").value = "";
  document.getElementById("adv-inv-design-status").value = "";
  document.getElementById("adv-inv-status").value = "";
  invAdvancedFilters = null;
  const resetBtn = document.getElementById("btn-inv-adv-reset");
  if (resetBtn) resetBtn.style.display = "none";
  closeModal("modal-inv-advanced-search");
  invCurrentPage = 1;
  loadInvoicesList();
}

// Bulk Actions
async function bulkPrintInvoices() {
  if (!invSelectedIds || invSelectedIds.size === 0) {
    showFloatingToast("Please select at least one invoice to print.", "warning");
    return;
  }
  const ids = Array.from(invSelectedIds);
  if (ids.length === 1) {
    printInvoice(ids[0]);
    return;
  }
  cpCurrentDocType = "invoice";
  cpCurrentDocId = ids;
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");
  const titleEl = document.getElementById("custom-print-title");
  if (titleEl) titleEl.textContent = "Print";

  showFloatingToast(`Preparing ${ids.length} invoices for print...`, "print", "Bulk Print");
  openModal("modal-custom-print-dialog");

  const sheet = document.getElementById("custom-print-preview-sheet");
  if (sheet) {
    sheet.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;font-size:14px;">Loading Bulk Preview (${ids.length} invoices)...</div>`;
  }

  if (window.__TAURI__) {
    try {
      const resStr = await invokeTauri("get_bulk_invoices_pdf_preview", { invoiceIds: ids });
      const res = typeof resStr === "string" ? JSON.parse(resStr) : resStr;
      if (res && res.success && res.pages && res.pages.length > 0) {
        cpCurrentPdfPath = res.path || null;
        cpDocPages = res.pages;
        cpCurrentPageIndex = 0;
        updateCustomPrintPreview();
        populateCustomPrintPrinters();
        return;
      }
    } catch (e) {
      console.warn("Bulk invoices preview error:", e);
      showFloatingToast("Failed to generate bulk invoice preview: " + e, "error");
    }
  }
}
async function bulkPdfInvoices() {
  if (!invSelectedIds || invSelectedIds.size === 0) {
    showFloatingToast("Please select at least one invoice to export PDF.", "warning");
    return;
  }
  const ids = Array.from(invSelectedIds);
  if (ids.length === 1) {
    await exportInvoicePdf(ids[0], null, false);
    return;
  }
  const total = ids.length;
  let generated = 0;
  let failed = 0;
  for (let i = 0; i < total; i++) {
    showProgressToast(
      "bulk-inv-pdf",
      "Generating Invoice PDFs",
      `Generating Invoice PDF ${i + 1} of ${total}...`,
      i + 1,
      total,
      "pdf"
    );
    const saved = await exportInvoicePdf(ids[i], null, true);
    if (saved) generated++;
    else failed++;
  }
  if (failed === 0) {
    finishProgressToast(
      "bulk-inv-pdf",
      "Bulk PDF Export Complete",
      `Generated ${generated} of ${total} Invoice PDFs successfully.`,
      "success"
    );
  } else {
    finishProgressToast(
      "bulk-inv-pdf",
      "Bulk PDF Export Finished",
      `Generated ${generated} of ${total} Invoice PDFs (${failed} failed).`,
      generated > 0 ? "warning" : "error"
    );
  }
}
async function bulkDesignInvoices() {
  if (!invSelectedIds || invSelectedIds.size === 0) {
    showFloatingToast("Please select at least one invoice to preview designs.", "warning");
    return;
  }

  const items = [];
  const selectedArr = Array.from(invSelectedIds);

  for (const id of selectedArr) {
    let invFull = null;
    if (window.__TAURI__) {
      try {
        invFull = await invokeTauri("get_invoice_by_id", { id });
      } catch (e) {
        console.warn("Tauri get_invoice_by_id error:", e);
      }
    }
    if (!invFull && window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
      const head = window.DB_DATA.invoices.find(i => i.id === id);
      const invItems = (window.DB_DATA.invoice_items || []).filter(it => it.inv_id === id);
      if (head) invFull = { header: head, items: invItems };
    }

    if (invFull && Array.isArray(invFull.items)) {
      const invHead = invFull.header || invFull;
      resolveDisplayDesignNames(invFull.items).forEach(it => {
        if (it.design_image_path && it.design_image_path.trim()) {
          items.push({
            id: it.id,
            ref_no: invHead.invoice_no ? `#${invHead.invoice_no}` : `#${id}`,
            client_name: invHead.client_name || "",
            file_name: it.effective_file_name || it.file_name || "",
            details: it.details || "",
            color: it.color || 1,
            total_color: it.total_color || it.color || 1,
            design_image_path: it.design_image_path || ""
          });
        }
      });
    }
  }

  if (items.length === 0) {
    showFloatingToast("No artwork design items found in selected invoices.", "info");
    return;
  }

  openDesign12UpPreview(items);
}
async function bulkDeleteInvoices() {
  if (!invSelectedIds || invSelectedIds.size === 0) {
    showFloatingToast("Please select at least one invoice to delete.", "warning");
    return;
  }
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: `Are you sure you want to permanently delete ${invSelectedIds.size} selected invoices? This action cannot be undone.`,
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;
  for (const id of invSelectedIds) {
    if (window.__TAURI__) {
      try { await invokeTauri("delete_invoice", { id }); } catch (e) { }
    }
  }
  if (window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
    window.DB_DATA.invoices = window.DB_DATA.invoices.filter(i => !invSelectedIds.has(i.id));
  }
  const deletedCnt = invSelectedIds.size;
  invSelectedIds.clear();
  loadInvoicesList();
  loadDashboard();
  showFloatingToast(`Deleted ${deletedCnt} selected invoices successfully.`, "success", "Success");
}

// Single Actions
function editInvoice(id) {
  showNewInvoiceView(id);
}
function printInvoice(id, templateChoice = null) {
  openInvoicePrintDialog(id, templateChoice);
}
async function exportInvoicePdf(id, templateChoice = null, silent = false) {
  if (!silent) showFloatingToast("Generating Invoice PDF...", "print", "Export PDF");
  if (window.__TAURI__) {
    try {
      const args = { invoiceId: parseInt(id, 10) };
      if (templateChoice) args.templateChoice = templateChoice;
      const savedPath = await invokeTauri("export_invoice_pdf", args);
      if (!silent) showPdfExportToast(savedPath, "Invoice");
      return savedPath;
    } catch (err) {
      console.error("Export Invoice PDF error:", err);
      if (!silent) showFloatingToast("PDF Export failed: " + err, "error");
      return null;
    }
  } else {
    if (!silent) openInvoicePrintDialog(id, templateChoice);
    return null;
  }
}
async function confirmDeleteInvoice(id, invNo) {
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: `Are you sure you want to permanently delete Invoice #${invNo}? This action cannot be undone.`,
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;
  try {
    if (window.__TAURI__) {
      await invokeTauri("delete_invoice", { id });
    }
    if (window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
      window.DB_DATA.invoices = window.DB_DATA.invoices.filter(i => i.id !== id);
    }
    loadInvoicesList();
    loadDashboard();
    showFloatingToast(`Invoice #${invNo} deleted successfully.`, "success", "Success");
  } catch (err) {
    console.error("Delete invoice error:", err);
    showFloatingToast("Error deleting invoice: " + err, "error");
  }
}
function openInvoiceDesigns(id) {
  openDesignAttachment("Invoice", id, "invoices");
}

function openDesignsForInvoice(id) {
  openDesignAttachment("Invoice", id, "invoices");
}

// ==========================================
// NEW & EDIT INVOICE CONTROLLER
// ==========================================
function showNewInvoiceView(editId = null) {
  const listV = document.getElementById("view-invoices-list");
  const formV = document.getElementById("view-new-invoice");
  if (listV) listV.style.display = "none";
  if (formV) formV.style.display = "flex";

  // Populate client select
  populateClientDropdown("ni-client-select");

  // Render recent clients
  renderNiRecentClientsQuickSelection();

  if (editId) {
    currentEditingInvId = editId;
    loadInvoiceIntoForm(editId);
  } else {
    currentEditingInvId = null;
    importedDcIdsForInvoice.clear();
    initNewInvoiceForm();
  }
}

function closeNewInvoiceView() {
  const listV = document.getElementById("view-invoices-list");
  const formV = document.getElementById("view-new-invoice");
  const ovV = document.getElementById("view-invoice-overview");
  if (formV) formV.style.display = "none";
  if (ovV) ovV.style.display = "none";
  if (listV) listV.style.display = "flex";

  currentEditingInvId = null;
  importedDcIdsForInvoice.clear();
  initNewInvoiceForm();
  flushPendingGarviCleanup();
  loadInvoicesList();
  loadDashboard();
}

async function renderNiRecentClientsQuickSelection() {
  const container = document.getElementById("ni-recent-clients-list");
  if (!container) return;

  let invoices = Array.isArray(invAllCachedList) && invAllCachedList.length
    ? invAllCachedList
    : ((window.DB_DATA && window.DB_DATA.invoices) ? window.DB_DATA.invoices : []);
  if (invoices.length === 0 && window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    try {
      const dbList = await invokeTauri("list_invoices", { search: "", status: "All", limit: 30 });
      if (Array.isArray(dbList) && dbList.length) {
        invoices = dbList;
        invAllCachedList = dbList;
      }
    } catch (_) {}
  }

  let deliveries = Array.isArray(window.dcAllCachedList) && window.dcAllCachedList.length
    ? window.dcAllCachedList
    : ((window.DB_DATA && window.DB_DATA.deliveries) ? window.DB_DATA.deliveries : []);
  if (deliveries.length === 0 && window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    try {
      const dcList = await invokeTauri("list_challans", { search: "", status: "All", limit: 30 });
      if (Array.isArray(dcList) && dcList.length) {
        deliveries = dcList;
        window.dcAllCachedList = dcList;
      }
    } catch (_) {}
  }

  const recentNames = [];

  for (const inv of invoices) {
    const cn = String(inv.client_name || "").trim();
    if (cn && !recentNames.includes(cn)) {
      recentNames.push(cn);
      if (recentNames.length >= 7) break;
    }
  }
  if (recentNames.length < 7) {
    for (const d of deliveries) {
      const cn = String(d.client_name || "").trim();
      if (cn && !recentNames.includes(cn)) {
        recentNames.push(cn);
        if (recentNames.length >= 7) break;
      }
    }
  }
  if (recentNames.length < 7) {
    const allNames = getAllClientNames();
    for (const name of allNames) {
      if (name && !recentNames.includes(name)) {
        recentNames.push(name);
        if (recentNames.length >= 7) break;
      }
    }
  }

  container.innerHTML = recentNames.map((name, idx) => {
    const [bg, col] = PASTEL_PALETTE[idx % PASTEL_PALETTE.length];
    const initials = getClientInitials(name);
    return `
      <div class="recent-client-item" data-client-name="${escapeHtml(name)}" onclick="selectNiQuickClient(this.dataset.clientName)" title="${escapeHtml(name)}">
        <div class="recent-client-avatar" style="background-color: ${bg}; color: ${col};">
          ${initials}
        </div>
        <div class="recent-client-name">${escapeHtml(name)}</div>
      </div>
    `;
  }).join("");
}

async function selectNiQuickClient(clientName) {
  const sel = document.getElementById("ni-client-select");
  if (!sel) return;
  const targetName = String(clientName || "").trim();
  if (!targetName) return;
  if (sel.options.length <= 1) {
    populateClientDropdown("ni-client-select", targetName);
  }
  let matched = Array.from(sel.options).find(o => o.value.trim().toLowerCase() === targetName.toLowerCase());
  if (!matched) {
    const opt = document.createElement("option");
    opt.value = targetName;
    opt.textContent = targetName;
    sel.appendChild(opt);
    matched = opt;
  }
  sel.value = matched.value;
  await onNewInvoiceClientChanged(matched.value);
}

function initNewInvoiceForm() {
  currentEditingInvId = null;
  importedDcIdsForInvoice.clear();
  document.getElementById("ni-view-title").textContent = "New Invoice";
  renderNiRecentClientsQuickSelection();

  // Reset date to Global App Date
  const now = getGlobalAppDate();
  const dStr = String(now.getDate()).padStart(2, '0') + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + now.getFullYear();
  const dateInput = document.getElementById("ni-date-input");
  if (dateInput) dateInput.value = dStr;

  const invNoInput = document.getElementById("ni-invno-input");
  if (invNoInput) {
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      invokeTauri("get_next_invoice_number", { inv_type: "REGULAR" }).then(num => {
        if (num && !currentEditingInvId) invNoInput.value = num;
      }).catch(e => console.warn(e));
    } else if (window.DB_DATA) {
      invNoInput.value = window.DB_DATA.next_inv_regular ? String(window.DB_DATA.next_inv_regular) : "10517";
    }
  }
  const gstnInput = document.getElementById("ni-gstn-input");
  if (gstnInput) gstnInput.value = "Non GST";

  populateClientDropdown("ni-client-select");
  const clientSel = document.getElementById("ni-client-select");
  if (clientSel) clientSel.value = "";

  const notesInput = document.getElementById("ni-notes");
  if (notesInput) notesInput.value = "";

  const gstSel = document.getElementById("ni-gst-slab");
  if (gstSel) gstSel.value = "Non GST";

  const discountInput = document.getElementById("ni-discount");
  if (discountInput) discountInput.value = "0.00";

  const btnImport = document.getElementById("btn-ni-import-dc");
  if (btnImport) btnImport.style.display = "none";

  // Expand details initially
  niDetailsCollapsed = false;
  document.getElementById("ni-details-body").style.display = "block";
  document.getElementById("ni-details-collapsed-bar").style.display = "none";
  document.getElementById("txt-toggle-ni-details").textContent = "Shrink Details";
  const detBtn = document.getElementById("btn-toggle-ni-details");
  if (detBtn) {
    const icon = detBtn.querySelector("svg");
    if (icon && icon.style) icon.style.transform = "rotate(0deg)";
  }

  // Reset Summary expansion state
  niSummaryCollapsed = false;
  const sumBody = document.getElementById("ni-summary-body");
  const sumBar = document.getElementById("ni-summary-collapsed-bar");
  const sumTxt = document.getElementById("txt-toggle-ni-summary");
  const sumBtn = document.getElementById("btn-toggle-ni-summary");
  if (sumBody) sumBody.style.display = "block";
  if (sumBar) sumBar.style.display = "none";
  if (sumTxt) sumTxt.textContent = "Collapse Summary";
  if (sumBtn) {
    const icon = sumBtn.querySelector("svg");
    if (icon && icon.style) icon.style.transform = "rotate(0deg)";
  }

  // Hide AI entry initially
  const aiBar = document.getElementById("ni-ai-bar");
  if (aiBar) aiBar.style.display = "none";
  const aiInput = document.getElementById("ni-ai-input");
  const aiAddBtn = document.getElementById("btn-ni-ai-add");
  if (aiInput) {
    aiInput.disabled = true;
    aiInput.placeholder = "Select a Client Name above to enable item entry...";
    aiInput.value = "";
  }
  if (aiAddBtn) aiAddBtn.disabled = true;

  // Clear and initialize with 1 row
  const tbody = document.getElementById("ni-items-tbody");
  if (tbody) {
    tbody.innerHTML = "";
    addNewInvoiceItemRow();
  }
  recalculateNewInvoiceSummary();
  updateNiCollapsedDetailsLabels();
  syncEntryItemsLockState("ni");
}

async function onNewInvoiceClientChanged(clientName) {
  const client = getClientObject(clientName);
  if (client && client.id) {
    await loadRatesForClient(client.id);
  }

  const gstnInput = document.getElementById("ni-gstn-input");
  const invNoInput = document.getElementById("ni-invno-input");
  const gstSel = document.getElementById("ni-gst-slab");

  const isGst = isClientTaxPayer(client);
  const rawGstn = (client && client.gstn || "").trim();
  const isNonGstWord = !rawGstn || ["non gst", "nongst", "none", "null", "-"].includes(rawGstn.toLowerCase());
  if (isGst && rawGstn && !isNonGstWord) {
    if (gstnInput) gstnInput.value = rawGstn;
  } else if (isGst) {
    if (gstnInput) gstnInput.value = "GST Registered";
  } else {
    if (gstnInput) gstnInput.value = "Non GST";
  }
  // No forced default GST slab; user explicitly selects GST slab if applicable
  if (gstSel) {
    gstSel.disabled = false;
  }
  const docKindSel = document.getElementById("ni-doc-kind");
  if (docKindSel && !currentEditingInvId) {
    docKindSel.value = isGst ? "Tax Invoice" : "Regular Invoice";
  }

  if (!currentEditingInvId) {
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      try {
        const nextNo = await invokeTauri("get_next_invoice_number", { inv_type: isGst ? "TAX" : "REGULAR", invType: isGst ? "TAX" : "REGULAR" });
        if (nextNo && invNoInput && !currentEditingInvId) {
          invNoInput.value = String(nextNo);
        }
      } catch (err) {
        console.warn("Failed to get next invoice number:", err);
      }
    } else if (invNoInput && window.DB_DATA) {
      invNoInput.value = isGst
        ? (window.DB_DATA.next_inv_tax ? String(window.DB_DATA.next_inv_tax) : "1634")
        : (window.DB_DATA.next_inv_regular ? String(window.DB_DATA.next_inv_regular) : "10517");
    }
  }

  // Update collapsed details labels immediately so Inv No & GSTN are in sync
  updateNiCollapsedDetailsLabels();

  // Check any existing items for Garvi artwork matching
  const niTbody = document.getElementById("ni-items-tbody");
  if (niTbody) {
    Array.from(niTbody.rows).forEach(r => checkGarviAutoAttach(r, true));
  }

  // Show/Hide Import DC button if client has unbilled DCs
  const btnImport = document.getElementById("btn-ni-import-dc");
  if (btnImport) {
    const unbilledForClient = (window.DB_DATA && Array.isArray(window.DB_DATA.unbilled_dc_items))
      ? window.DB_DATA.unbilled_dc_items.filter(dc => dc.client_name === clientName)
      : [];
    btnImport.style.display = unbilledForClient.length > 0 ? "inline-flex" : "none";
    btnImport.title = `Import from ${unbilledForClient.length} unbilled Delivery Challan(s)`;
  }

  const aiBar = document.getElementById("ni-ai-bar");
  const aiInput = document.getElementById("ni-ai-input");
  const aiAddBtn = document.getElementById("btn-ni-ai-add");
  const detBody = document.getElementById("ni-details-body");
  const detBar = document.getElementById("ni-details-collapsed-bar");
  const detTxt = document.getElementById("txt-toggle-ni-details");
  const detBtn = document.getElementById("btn-toggle-ni-details");

  if (clientName) {
    // Auto shrink details
    niDetailsCollapsed = true;
    if (detBody) detBody.style.display = "none";
    if (detBar) detBar.style.display = "flex";
    if (detTxt) detTxt.textContent = "Expand Details";
    if (detBtn) {
      const icon = detBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(180deg)";
    }

    // Show & Enable AI fast entry bar
    if (aiBar) aiBar.style.display = "flex";
    if (aiInput) {
      aiInput.disabled = false;
      aiInput.placeholder = "Enter short description e.g. '7120_TOPAGAN front a4 1x1 6c 50r'";
    }
    if (aiAddBtn) aiAddBtn.disabled = false;

    // Auto shrink billing summary
    niSummaryCollapsed = true;
    const sumBody = document.getElementById("ni-summary-body");
    const sumBar = document.getElementById("ni-summary-collapsed-bar");
    const sumTxt = document.getElementById("txt-toggle-ni-summary");
    const sumBtn = document.getElementById("btn-toggle-ni-summary");
    if (sumBody) sumBody.style.display = "none";
    if (sumBar) sumBar.style.display = "flex";
    if (sumTxt) sumTxt.textContent = "Expand Summary";
    if (sumBtn) {
      const icon = sumBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(180deg)";
    }
  } else {
    niDetailsCollapsed = false;
    if (detBody) detBody.style.display = "block";
    if (detBar) detBar.style.display = "none";
    if (detTxt) detTxt.textContent = "Shrink Details";
    if (detBtn) {
      const icon = detBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(0deg)";
    }
    if (aiBar) aiBar.style.display = "none";
    if (aiInput) {
      aiInput.disabled = true;
      aiInput.placeholder = "Select a Client Name above to enable item entry...";
    }
    if (aiAddBtn) aiAddBtn.disabled = true;
  }

  // Recalculate item rates with this client's price group
  const tbody = document.getElementById("ni-items-tbody");
  if (tbody) {
    Array.from(tbody.rows).forEach(row => {
      const fmtSelect = row.querySelector(".nd-cell-fmt");
      if (fmtSelect && fmtSelect.value) {
        onNiItemFieldChanged(fmtSelect, false);
      }
    });
  }

  updateNiCollapsedDetailsLabels();
  recalculateNewInvoiceSummary();
  syncEntryItemsLockState("ni");

  if (clientName) {
    const aiBar = document.getElementById("ni-ai-bar");
    const aiInput = document.getElementById("ni-ai-input");
    if (aiBar && aiBar.style.display !== "none" && aiInput && !aiInput.disabled) {
      setTimeout(() => aiInput.focus(), 30);
    } else if (tbody && tbody.rows.length > 0) {
      const fnInput = tbody.rows[0].querySelector(".nd-cell-fn");
      if (fnInput) fnInput.focus();
    }
  }
}

function updateNiCollapsedDetailsLabels() {
  const cSelect = document.getElementById("ni-client-select");
  const clientName = (cSelect && cSelect.value ? String(cSelect.value).trim() : "") || "None";
  const dInput = document.getElementById("ni-date-input");
  const dateVal = (dInput && dInput.value ? String(dInput.value).trim() : "") || "-";
  const invInput = document.getElementById("ni-invno-input");
  const invNo = (invInput && invInput.value ? String(invInput.value).trim() : "") || "-";
  const gInput = document.getElementById("ni-gstn-input");
  const gstn = (gInput && gInput.value ? String(gInput.value).trim() : "") || "Non GST";

  const cLabel = document.getElementById("ni-col-client-label");
  if (cLabel) cLabel.textContent = `Client: ${clientName}`;
  const dLabel = document.getElementById("ni-col-date-label");
  if (dLabel) dLabel.textContent = `Date: ${dateVal}`;
  const nLabel = document.getElementById("ni-col-invno-label");
  if (nLabel) nLabel.textContent = `Inv No: ${invNo}`;
  const gLabel = document.getElementById("ni-col-gstn-label");
  if (gLabel) gLabel.textContent = `GSTN: ${gstn}`;
}

function toggleNewInvoiceDetails() {
  const clientName = (document.getElementById("ni-client-select") ? document.getElementById("ni-client-select").value : "").trim();
  if (!niDetailsCollapsed && !clientName) {
    showFloatingToast("Please choose a Client Name first before collapsing Invoice Details.", "warning", "Client Required");
    document.getElementById("ni-client-select").focus();
    return;
  }

  niDetailsCollapsed = !niDetailsCollapsed;
  const detBody = document.getElementById("ni-details-body");
  const detBar = document.getElementById("ni-details-collapsed-bar");
  const detTxt = document.getElementById("txt-toggle-ni-details");
  const detBtn = document.getElementById("btn-toggle-ni-details");

  if (niDetailsCollapsed) {
    if (detBody) detBody.style.display = "none";
    if (detBar) detBar.style.display = "flex";
    if (detTxt) detTxt.textContent = "Expand Details";
    if (detBtn) {
      const icon = detBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(180deg)";
    }
  } else {
    if (detBody) detBody.style.display = "block";
    if (detBar) detBar.style.display = "none";
    if (detTxt) detTxt.textContent = "Shrink Details";
    if (detBtn) {
      const icon = detBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(0deg)";
    }
  }
  updateNiCollapsedDetailsLabels();
}

function toggleNewInvoiceSummary() {
  niSummaryCollapsed = !niSummaryCollapsed;
  const sumBody = document.getElementById("ni-summary-body");
  const sumBar = document.getElementById("ni-summary-collapsed-bar");
  const sumTxt = document.getElementById("txt-toggle-ni-summary");
  const sumBtn = document.getElementById("btn-toggle-ni-summary");

  if (niSummaryCollapsed) {
    if (sumBody) sumBody.style.display = "none";
    if (sumBar) sumBar.style.display = "flex";
    if (sumTxt) sumTxt.textContent = "Expand Summary";
    if (sumBtn) {
      const icon = sumBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(180deg)";
    }
  } else {
    if (sumBody) sumBody.style.display = "block";
    if (sumBar) sumBar.style.display = "none";
    if (sumTxt) sumTxt.textContent = "Collapse Summary";
    if (sumBtn) {
      const icon = sumBtn.querySelector("svg");
      if (icon) icon.style.transform = "rotate(0deg)";
    }
  }
}

function toggleNiAiFastEntryBar() {
  niAiBarExpanded = !niAiBarExpanded;
  const bar = document.getElementById("ni-ai-bar");
  if (bar) {
    bar.style.display = niAiBarExpanded ? "flex" : "none";
    if (niAiBarExpanded) {
      const input = document.getElementById("ni-ai-input");
      if (input && !input.disabled) {
        input.focus();
      }
    }
  }
}

function processNiAiFastEntry() {
  const clientName = (document.getElementById("ni-client-select")?.value || "").trim();
  if (!clientName) {
    showFloatingToast("Please select a Client Name first to activate AI Fast Entry.", "warning", "Client Required");
    document.getElementById("ni-client-select")?.focus();
    return;
  }

  const input = document.getElementById("ni-ai-input");
  if (!input || !input.value.trim()) return;
  const rawText = input.value.trim();

  const tbody = document.getElementById("ni-items-tbody");
  if (!tbody) return;

  const incomplete = findIncompleteItemRow(tbody);
  if (incomplete) {
    warnIncompleteItemRow(incomplete);
    return;
  }

  const parsed = parseAiFastEntryText(rawText);
  if (!parsed) {
    showFloatingToast("Could not parse fast entry text. Example: 7120_TOPAGAN front a4 1x1 6c 50r", "warning", "Invalid Shorthand");
    return;
  }

  let targetRow = null;
  const rows = tbody.rows;
  if (rows.length > 0) {
    const lastRow = rows[rows.length - 1];
    const fnVal = (lastRow.querySelector(".nd-cell-fn").value || "").trim();
    const fmtVal = (lastRow.querySelector(".nd-cell-fmt").value || "").trim();
    if (!fnVal && !fmtVal) {
      targetRow = lastRow;
    }
  }

  if (!targetRow) {
    addNewInvoiceItemRow();
    targetRow = tbody.rows[tbody.rows.length - 1];
  }

  if (parsed.fileName) targetRow.querySelector(".nd-cell-fn").value = parsed.fileName;
  if (parsed.details) targetRow.querySelector(".nd-cell-det").value = parsed.details;
  if (parsed.format) {
    targetRow.querySelector(".nd-cell-fmt").value = parsed.format;
    onNiItemFieldChanged(targetRow.querySelector(".nd-cell-fmt"), false);
  }
  if (parsed.width) targetRow.querySelector(".nd-cell-w").value = parsed.width;
  if (parsed.height) targetRow.querySelector(".nd-cell-h").value = parsed.height;
  if (parsed.color) targetRow.querySelector(".nd-cell-col").value = parsed.color;

  onNiItemFieldChanged(targetRow.querySelector(".nd-cell-col"), false);

  if (parsed.fileName || parsed.details) {
    checkGarviAutoAttach(targetRow, true);
  }

  input.value = "";

  const missing = [];
  if (!parsed.format) missing.push("Format");
  if (!parsed.width) missing.push("Size W");
  if (!parsed.height) missing.push("Size H");
  if (!parsed.color) missing.push("Color");

  if (missing.length > 0) {
    showFloatingToast(`AI Entry: Missing ${missing.join(", ")}. Please fill in missing field(s).`, "warning");
    if (!parsed.format) targetRow.querySelector(".nd-cell-fmt")?.focus();
    else if (!parsed.width) targetRow.querySelector(".nd-cell-w")?.focus();
    else if (!parsed.height) targetRow.querySelector(".nd-cell-h")?.focus();
    else if (!parsed.color) targetRow.querySelector(".nd-cell-col")?.focus();
  } else {
    setTimeout(() => { input.focus(); }, 20);
  }
}

function addNewInvoiceItemRow(data = {}) {
  const tbody = document.getElementById("ni-items-tbody");
  if (!tbody) return;

  if (Object.keys(data).length === 0 && tbody.rows.length > 0) {
    const incomplete = findIncompleteItemRow(tbody);
    if (incomplete) {
      warnIncompleteItemRow(incomplete);
      return;
    }
  }

  const currentCount = tbody.rows.length;
  if (currentCount >= 20) {
    showFloatingToast("Maximum 20 line items allowed per invoice.", "warning", "Row Limit");
    return;
  }

  const fnVal = data.fileName !== undefined ? data.fileName : (data.file_name || "");
  const fmtVal = data.format !== undefined ? data.format : (data.format_name || "");
  const detVal = data.details !== undefined ? data.details : "";
  const wVal = data.width !== undefined ? data.width : (data.size_w !== undefined ? data.size_w : "");
  const hVal = data.height !== undefined ? data.height : (data.size_h !== undefined ? data.size_h : "");
  const colVal = data.color !== undefined ? data.color : "";
  const amtVal = data.amount !== undefined ? (typeof data.amount === 'number' ? formatAmount(data.amount) : data.amount) : "";
  const fcVal = data.filmCharge !== undefined ? data.filmCharge : (data.film_charge !== undefined ? (typeof data.film_charge === 'number' ? formatAmount(data.film_charge) : data.film_charge) : "");
  const artPath = data.artPath || data.design_image_path || data.artworkPath || data.imageSrc || "";
  const dcNoVal = data.dcNo || data.dc_no || "";

  const formatOptions = getFormatOptionsHtml(fmtVal);
  const detailsOptions = DETAILS_LIST.map(d => `<option value="${d}" ${detVal === d ? 'selected' : ''}>${d}</option>`).join("");

  const rowIdx = currentCount + 1;
  const tr = document.createElement("tr");
  tr.className = "nd-item-row";
  tr.draggable = true;
  if (dcNoVal) tr.dataset.dcNo = dcNoVal;

  tr.innerHTML = `
    <td class="nd-item-sno" style="text-align: center;" title="Drag row to reorder">${rowIdx}</td>
    <td><input type="text" class="nd-item-cell-input nd-cell-fn" placeholder="File Name" value="${fnVal}"></td>
    <td>
      <select class="nd-item-cell-select nd-cell-det">
        <option value="">Select Details</option>
        ${detailsOptions}
      </select>
    </td>
    <td>
      <select class="nd-item-cell-select nd-cell-fmt" onchange="onNiItemFieldChanged(this)">
        <option value="">Select Format</option>
        ${formatOptions}
      </select>
    </td>
    <td style="text-align: center;"><input type="text" class="nd-item-cell-input nd-cell-w" placeholder="Qty / W" value="${wVal}" oninput="onNiItemFieldChanged(this)" style="text-align: center;"></td>
    <td style="text-align: center;"><input type="text" class="nd-item-cell-input nd-cell-h" placeholder="Rate / H" value="${hVal}" oninput="onNiItemFieldChanged(this)" style="text-align: center;"></td>
    <td style="text-align: center;"><input type="text" class="nd-item-cell-input nd-cell-col" placeholder="Col" value="${colVal}" oninput="onNiItemFieldChanged(this)" style="text-align: center;"></td>
    <td style="text-align: right;"><input type="text" class="nd-item-cell-input nd-cell-amt" readonly style="text-align: right; font-weight: 500;" value="${amtVal}"></td>
    <td style="text-align: right;"><input type="text" class="nd-item-cell-input nd-cell-fc" placeholder="0.00" oninput="onNiItemFieldChanged(this, false)" style="text-align: right; color: #334155;" value="${fcVal}"></td>
    <td style="text-align: center; cursor: pointer;" onclick="if(event.target===this){const b=this.querySelector('.btn-item-art');if(b)openArtworkModal(b);}">
      <button type="button" class="btn-item-art" title="Click to paste/attach artwork" onclick="openArtworkModal(this)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
      </button>
    </td>
    <td style="text-align: center;">
      <button type="button" class="btn-item-del" title="Delete Row" onclick="deleteNiItemRow(this)">
        <svg viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
      </button>
    </td>
  `;

  if (artPath) {
    const artBtn = tr.querySelector(".btn-item-art");
    if (artBtn) {
      setupArtworkButton(artBtn, tr, artPath, fnVal);
    }
  } else if (fnVal || detVal) {
    checkGarviAutoAttach(tr, true);
  }

  // Garvi Bridge auto image attachment on typing file name or selecting details (Invoice)
  const fnInputEl = tr.querySelector(".nd-cell-fn");
  const triggerInvoiceGarvi = () => {
    checkGarviAutoAttach(tr, true);
    let next = tr.nextElementSibling;
    while (next) {
      const nextFn = (next.querySelector(".nd-cell-fn")?.value || "").trim();
      if (nextFn) break;
      const nextDet = (next.querySelector(".nd-cell-det")?.value || "").trim();
      if (nextDet) checkGarviAutoAttach(next, true);
      next = next.nextElementSibling;
    }
  };
  if (fnInputEl) {
    let fnDebounce = null;
    fnInputEl.addEventListener("input", () => {
      clearTimeout(fnDebounce);
      fnDebounce = setTimeout(triggerInvoiceGarvi, 300);
    });
    fnInputEl.addEventListener("blur", triggerInvoiceGarvi);
  }
  const detSelectEl = tr.querySelector(".nd-cell-det");
  if (detSelectEl) {
    detSelectEl.addEventListener("change", () => {
      checkGarviAutoAttach(tr, true);
    });
  }

  // Enter or Tab on Color text box adds row IF details (Amount) are filled
  const colInput = tr.querySelector(".nd-cell-col");
  if (colInput) {
    colInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === "Tab") {
        const rows = tbody.rows;
        if (tr === rows[rows.length - 1]) {
          const incomplete = findIncompleteItemRow(tbody);
          if (incomplete) {
            e.preventDefault();
            warnIncompleteItemRow(incomplete);
            return;
          }
          const amtStr = (tr.querySelector(".nd-cell-amt").value || "").replace(/,/g, "").trim();
          const amtVal = parseFloat(amtStr) || 0;
          if (amtVal <= 0) {
            e.preventDefault();
            showAppMessageBox("Incomplete Item Row", "Please complete item details or delete the row before adding the next item.");
            return;
          }
          if (e.key === "Tab") {
            e.preventDefault();
          }
          addNewInvoiceItemRow();
          const newRow = tbody.rows[tbody.rows.length - 1];
          const newFn = newRow.querySelector(".nd-cell-fn");
          if (newFn) newFn.focus();
        }
      }
    });
  }

  initRowDragAndDrop(tr);
  tbody.appendChild(tr);

  const amtInput = tr.querySelector(".nd-cell-amt");
  const fcInput = tr.querySelector(".nd-cell-fc");
  if (data.amount !== undefined && data.amount !== null && parseFloat(data.amount) > 0) {
    if (amtInput) amtInput.value = formatAmount(data.amount);
    if (fcInput && fcVal) fcInput.value = fcVal;
  } else if (data.format || data.width) {
    onNiItemFieldChanged(tr.querySelector(".nd-cell-fmt"), false);
  }

  updateNiRowsRemainingLabel();
  syncEntryItemsLockState("ni");
}

function deleteNiItemRow(btn) {
  const row = btn.closest("tr");
  const tbody = document.getElementById("ni-items-tbody");
  if (!row || !tbody) return;

  if (tbody.rows.length <= 1) {
    const hasVal = ["fn", "det", "fmt", "w", "h", "col"].some(
      (k) => String(row.querySelector(`.nd-cell-${k}`)?.value || "").trim() !== ""
    );
    if (hasVal) {
      tbody.innerHTML = "";
      addNewInvoiceItemRow({ _empty: true });
      recalculateNewInvoiceSummary();
      syncEntryItemsLockState("ni");
      return;
    }
    showFloatingToast("At least one row is required in the invoice.", "warning", "Minimum Row Required");
    return;
  }

  row.remove();
  reindexNiItemRows();
  recalculateNewInvoiceSummary();
}

function reindexNiItemRows() {
  const tbody = document.getElementById("ni-items-tbody");
  if (!tbody) return;
  Array.from(tbody.rows).forEach((r, idx) => {
    const sno = r.querySelector(".nd-item-sno");
    if (sno) sno.textContent = idx + 1;
  });
  updateNiRowsRemainingLabel();
}

function updateNiRowsRemainingLabel() {
  const tbody = document.getElementById("ni-items-tbody");
  const el = document.getElementById("ni-rows-remaining");
  if (tbody && el) {
    el.textContent = `Rows Remaining: ${20 - tbody.rows.length}`;
  }
}

function onNiItemFieldChanged(el, shouldFocus = true) {
  if (!el || typeof el.closest !== 'function') return;
  const row = el.closest("tr");
  if (!row) return;

  const fmtSelect = row.querySelector(".nd-cell-fmt");
  const wInput = row.querySelector(".nd-cell-w");
  const hInput = row.querySelector(".nd-cell-h");
  const colInput = row.querySelector(".nd-cell-col");
  const amtInput = row.querySelector(".nd-cell-amt");
  const fcInput = row.querySelector(".nd-cell-fc");

  const fmtName = (fmtSelect.value || "").trim();

  // If fixed format, lock width and height to 1 and jump to Colour
  if (FIXED_SIZE_FORMATS.includes(fmtName)) {
    wInput.value = "1";
    wInput.disabled = true;
    hInput.value = "1";
    hInput.disabled = true;

    if (shouldFocus && el === fmtSelect) {
      setTimeout(() => {
        if (colInput) {
          colInput.focus();
          colInput.select();
        }
      }, 20);
    }
  } else {
    wInput.disabled = false;
    hInput.disabled = false;
    if (shouldFocus && el === fmtSelect) {
      setTimeout(() => {
        if (wInput) {
          wInput.focus();
          wInput.select();
        }
      }, 20);
    }
  }

  if (!fmtName) {
    amtInput.value = "";
    fcInput.value = "";
    recalculateNewInvoiceSummary();
    return;
  }

  const clientName = (document.getElementById("ni-client-select") ? (document.getElementById("ni-client-select").value || "") : "").trim();
  const rate = getRateForFormat(fmtName, clientName);
  const minCharge = getMinimumChargeForFormat(fmtName);
  const filmCharge = getFilmChargeForFormat(fmtName);

  const w = parseFloat(wInput.value) || 0;
  const h = parseFloat(hInput.value) || 0;
  const colRaw = colInput.value.trim();
  const col = colRaw ? (parseInt(colRaw, 10) || 1) : 1;
  const multiplier = Math.max(1, col);
  const manualScreenChg = parseFloat((fcInput.value || "").replace(/,/g, "").trim()) || 0;

  let rowAmt = 0;
  let rowFc = manualScreenChg;

  if (FIXED_SIZE_FORMATS.includes(fmtName)) {
    rowAmt = (rate * multiplier) + manualScreenChg;
    if (el === fmtSelect && filmCharge > 0 && !fcInput.value.trim()) {
      rowFc = filmCharge * multiplier;
      fcInput.value = rowFc > 0 ? formatAmount(rowFc) : "";
    }
  } else if (AREA_BASED_FORMATS.includes(fmtName)) {
    if (w > 0 && h > 0) {
      const sqInch = w * h;
      rowAmt = (sqInch * rate * multiplier) + manualScreenChg;
      if (el === fmtSelect && filmCharge > 0 && !fcInput.value.trim()) {
        rowFc = sqInch * filmCharge * multiplier;
        fcInput.value = rowFc > 0 ? formatAmount(rowFc) : "";
      }
    } else {
      rowAmt = (rate * multiplier) + manualScreenChg;
    }
  } else {
    const effectiveRate = h > 0 ? h : rate;
    if (el === fmtSelect && rate > 0 && !hInput.value.trim()) {
      hInput.value = String(rate);
    }
    const qty = w > 0 ? w : 1;
    rowAmt = (qty * effectiveRate) + manualScreenChg;
  }

  if (minCharge > 0 && rowAmt > 0 && rowAmt < minCharge) {
    rowAmt = minCharge;
  }

  amtInput.value = rowAmt > 0 ? formatAmount(rowAmt) : "";
  if (el === fmtSelect && rowFc > 0 && !fcInput.value.trim()) {
    fcInput.value = formatAmount(rowFc);
  }

  recalculateNewInvoiceSummary();
}

function recalculateNewInvoiceSummary() {
  const tbody = document.getElementById("ni-items-tbody");
  if (!tbody) return;

  let subtotal = 0;
  let totalFc = 0;
  let totalQty = 0;

  Array.from(tbody.rows).forEach(row => {
    const amtStr = (row.querySelector(".nd-cell-amt").value || "").replace(/,/g, "").trim();
    const fcStr = (row.querySelector(".nd-cell-fc").value || "").replace(/,/g, "").trim();
    const colStr = (row.querySelector(".nd-cell-col").value || "").trim();

    if (amtStr) subtotal += parseFloat(amtStr) || 0;
    if (fcStr) totalFc += parseFloat(fcStr) || 0;
    if (colStr) totalQty += parseInt(colStr, 10) || 0;
  });

  const subtotalEl = document.getElementById("ni-subtotal");
  if (subtotalEl) subtotalEl.textContent = subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fcEl = document.getElementById("ni-total-fc");
  if (fcEl) fcEl.value = totalFc.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const qtyEl = document.getElementById("ni-total-qty");
  if (qtyEl) qtyEl.value = String(totalQty);

  const discountEl = document.getElementById("ni-discount");
  const discount = discountEl ? (parseFloat(discountEl.value) || 0) : 0;
  const taxable = Math.max(0, subtotal - discount);

  const gstSlabEl = document.getElementById("ni-gst-slab");
  const gstSlab = gstSlabEl ? gstSlabEl.value : "Non GST";
  let gstPct = 0;
  if (gstSlab === "GST5") gstPct = 5.0;
  else if (gstSlab === "GST9") gstPct = 9.0;
  else if (gstSlab === "GST12") gstPct = 12.0;
  else if (gstSlab === "GST18") gstPct = 18.0;

  const halfPct = gstPct / 2.0;
  const cgstTitle = document.getElementById("ni-cgst-title");
  if (cgstTitle) cgstTitle.textContent = halfPct > 0 ? `CGST (${halfPct.toFixed(1)}%)` : "CGST";
  const sgstTitle = document.getElementById("ni-sgst-title");
  if (sgstTitle) sgstTitle.textContent = halfPct > 0 ? `SGST (${halfPct.toFixed(1)}%)` : "SGST";

  const cgst = taxable * (halfPct / 100.0);
  const sgst = taxable * (halfPct / 100.0);
  const cgstEl = document.getElementById("ni-cgst");
  if (cgstEl) cgstEl.textContent = cgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sgstEl = document.getElementById("ni-sgst");
  if (sgstEl) sgstEl.textContent = sgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const rawTotal = taxable + cgst + sgst;
  const roundedTotal = Math.round(rawTotal);
  const roundOff = roundedTotal - rawTotal;

  const roundOffEl = document.getElementById("ni-round-off");
  if (roundOffEl) {
    roundOffEl.textContent = (roundOff >= 0 ? "+" : "") + roundOff.toFixed(2);
  }

  const formattedTotal = "₹ " + roundedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const approxTotalEl = document.getElementById("ni-approx-total");
  if (approxTotalEl) {
    approxTotalEl.textContent = formattedTotal;
  }

  // Rupees in Words
  const words = roundedTotal > 0 ? numberToIndianWords(roundedTotal) : "Zero";
  const wordsEl = document.getElementById("ni-words-label");
  if (wordsEl) {
    wordsEl.textContent = `Rupees in Words: ${words} Rupees Only`;
  }

  // Collapsed summary labels
  const colQty = document.getElementById("ni-col-qty-label");
  if (colQty) colQty.textContent = `Total Quantity: ${totalQty}`;
  const colTot = document.getElementById("ni-col-tot-label");
  if (colTot) colTot.textContent = `Approx. Total: ${formattedTotal}`;
  const notesVal = (document.getElementById("ni-notes")?.value || "").trim();
  const notesSep = document.getElementById("ni-col-notes-sep");
  const notesItem = document.getElementById("ni-col-notes-item");
  const notesLbl = document.getElementById("ni-col-notes-label");
  if (notesLbl) notesLbl.textContent = notesVal ? `Notes: ${truncateText(notesVal, 38)}` : "Notes: —";
  if (notesSep) notesSep.style.display = notesVal ? "inline" : "none";
  if (notesItem) notesItem.style.display = notesVal ? "flex" : "none";
}

// Unsaved invoice handler (New button)
function handleNewInvoiceClick() {
  const tbody = document.getElementById("ni-items-tbody");
  const clientName = (document.getElementById("ni-client-select") ? document.getElementById("ni-client-select").value : "").trim();
  let hasContent = !!clientName;
  if (!hasContent && tbody) {
    for (const r of tbody.rows) {
      const fn = (r.querySelector(".nd-cell-fn").value || "").trim();
      const amt = (r.querySelector(".nd-cell-amt").value || "").trim();
      const col = (r.querySelector(".nd-cell-col").value || "").trim();
      if (fn || amt || col) {
        hasContent = true;
        break;
      }
    }
  }

  if (hasContent) {
    openModal("modal-unsaved-invoice");
  } else {
    initNewInvoiceForm();
  }
}

async function confirmSaveAndNewInvoice() {
  closeModal("modal-unsaved-invoice");
  const ok = await saveNewInvoice(true);
  if (ok) {
    initNewInvoiceForm();
  }
}

function confirmDiscardAndNewInvoice() {
  closeModal("modal-unsaved-invoice");
  initNewInvoiceForm();
}

async function clearNewInvoiceForm() {
  const ok = await showConfirmMessageBox({
    title: "Clear Invoice Items?",
    message: "Are you sure you want to clear all entered invoice items?",
    confirmText: "Clear Items",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;
  const tbody = document.getElementById("ni-items-tbody");
  if (tbody) {
    tbody.innerHTML = "";
    addNewInvoiceItemRow();
  }
  const notes = document.getElementById("ni-notes");
  if (notes) notes.value = "";
  recalculateNewInvoiceSummary();
  showFloatingToast("Invoice items cleared.", "info", "Cleared");
}

async function saveNewInvoice(isSilent = false) {
  const clientName = (document.getElementById("ni-client-select") ? (document.getElementById("ni-client-select").value || "") : "").trim();
  if (!clientName) {
    showFloatingToast("Please choose a Client Name first.", "warning", "Client Required");
    document.getElementById("ni-client-select").focus();
    return false;
  }

  const invNo = document.getElementById("ni-invno-input").value.trim();
  const dateVal = document.getElementById("ni-date-input").value.trim();
  const gstnVal = document.getElementById("ni-gstn-input").value.trim();
  const clientObj = getClientObject(clientName);
  const isTax = isClientTaxPayer(clientObj) || (gstnVal && !["non gst", "nongst", "none", "-"].includes(gstnVal.toLowerCase()));

  const tbody = document.getElementById("ni-items-tbody");
  const rows = tbody ? Array.from(tbody.rows) : [];
  if (rows.length === 0) {
    showFloatingToast("At least one item entry is required to save.", "warning");
    addNewInvoiceItemRow();
    return false;
  }

  // Check that there is at least one row with any content
  let hasAnyContent = false;
  for (let idx = 0; idx < rows.length; idx++) {
    const r = rows[idx];
    const fn = (r.querySelector(".nd-cell-fn")?.value || "").trim();
    const fmt = (r.querySelector(".nd-cell-fmt")?.value || "").trim();
    const wRaw = (r.querySelector(".nd-cell-w")?.value || "").trim();
    const hRaw = (r.querySelector(".nd-cell-h")?.value || "").trim();
    const colRaw = (r.querySelector(".nd-cell-col")?.value || "").trim();
    if (fn || fmt || wRaw || hRaw || colRaw) {
      hasAnyContent = true;
      break;
    }
  }

  if (!hasAnyContent) {
    showFloatingToast("At least one item entry is required to save.", "warning");
    const firstFn = rows[0]?.querySelector(".nd-cell-fn") || rows[0]?.querySelector(".nd-cell-fmt");
    if (firstFn) firstFn.focus();
    return false;
  }

  const validRows = [];
  let hasArtwork = false;

  for (let idx = 0; idx < rows.length; idx++) {
    const r = rows[idx];
    const rowNum = idx + 1;
    const fn = (r.querySelector(".nd-cell-fn")?.value || "").trim();
    const fmtEl = r.querySelector(".nd-cell-fmt");
    const fmt = (fmtEl?.value || "").trim();
    const wEl = r.querySelector(".nd-cell-w");
    const wRaw = (wEl?.value || "").trim();
    const hEl = r.querySelector(".nd-cell-h");
    const hRaw = (hEl?.value || "").trim();
    const colEl = r.querySelector(".nd-cell-col");
    const colRaw = (colEl?.value || "").trim();

    const isRowBlank = !fn && !fmt && !wRaw && !hRaw && !colRaw;
    if (isRowBlank) {
      if (rows.length === 1) {
        showFloatingToast("At least one item entry is required to save.", "warning");
        if (fmtEl) fmtEl.focus();
        return false;
      }
      continue;
    }

    // MANDATORY FIELD 1: Format
    if (!fmt) {
      showFloatingToast(`Row ${rowNum}: Format is required. Please select a format.`, "warning");
      if (fmtEl) fmtEl.focus();
      return false;
    }

    // MANDATORY FIELD 2: Size W
    const wVal = parseFloat(wRaw);
    if (!wRaw || isNaN(wVal) || wVal <= 0) {
      showFloatingToast(`Row ${rowNum}: Size W (Width) is required.`, "warning");
      if (wEl) wEl.focus();
      return false;
    }

    // MANDATORY FIELD 3: Size H
    const hVal = parseFloat(hRaw);
    if (!hRaw || isNaN(hVal) || hVal <= 0) {
      showFloatingToast(`Row ${rowNum}: Size H (Height) is required.`, "warning");
      if (hEl) hEl.focus();
      return false;
    }

    // MANDATORY FIELD 4: Color
    const colVal = parseInt(colRaw, 10);
    if (!colRaw || isNaN(colVal) || colVal <= 0) {
      showFloatingToast(`Row ${rowNum}: Color is required.`, "warning");
      if (colEl) colEl.focus();
      return false;
    }

    const det = (r.querySelector(".nd-cell-det")?.value || "").trim();
    const amtStr = (r.querySelector(".nd-cell-amt")?.value || "").replace(/,/g, "").trim();
    const amt = parseFloat(amtStr) || 0;
    const fcStr = (r.querySelector(".nd-cell-fc")?.value || "").replace(/,/g, "").trim();
    const fc = parseFloat(fcStr) || 0;
    const rate = getRateForFormat(fmt, clientName) || 0;

    if (r.dataset.imageSrc) hasArtwork = true;
    const saveArtPayload = await resolveArtworkPayloadForSave(r);
    const isArea = AREA_BASED_FORMATS.includes(fmt);
    validRows.push({
      id: null,
      invoice_id: currentEditingInvId || null,
      item_order: validRows.length + 1,
      dc_no: r.dataset.dcNo || null,
      file_name: fn || null,
      details: det || null,
      format_name: fmt || null,
      size_w: wVal,
      size_h: hVal,
      color: colVal,
      rate: isArea ? rate : hVal,
      film_charge: fc,
      amount: amt,
      design_image_path: saveArtPayload,
      garment_type: "T-Shirt",
      print_method: fmt || "",
      print_position: det || "",
      qty: isArea ? 0 : Math.round(wVal),
      piece_rate: isArea ? 0 : hVal,
      screen_charge: fc
    });
  }

  if (validRows.length === 0) {
    showFloatingToast("At least one item entry is required to save.", "warning");
    return false;
  }

  const approxTotalStr = document.getElementById("ni-approx-total").textContent.replace(/[₹,\s]/g, "");
  const approxTotal = parseFloat(approxTotalStr) || 0;
  const totalFcStr = (document.getElementById("ni-total-fc") ? document.getElementById("ni-total-fc").value : "0").replace(/,/g, "");
  const totalFc = parseFloat(totalFcStr) || 0;
  const notesVal = (document.getElementById("ni-notes") ? document.getElementById("ni-notes").value : "").trim();
  const discStr = (document.getElementById("ni-discount") ? document.getElementById("ni-discount").value : "0").replace(/,/g, "");
  const discountVal = parseFloat(discStr) || 0;
  const gstSlab = document.getElementById("ni-gst-slab") ? document.getElementById("ni-gst-slab").value : "Non GST";
  let gstRate = 0;
  if (gstSlab === "GST5") gstRate = 5.0;
  else if (gstSlab === "GST9") gstRate = 9.0;
  else if (gstSlab === "GST12") gstRate = 12.0;
  else if (gstSlab === "GST18") gstRate = 18.0;

  let isoDate = dateVal;
  if (dateVal.includes("-")) {
    const parts = dateVal.split("-");
    if (parts.length === 3 && parts[0].length === 2) {
      isoDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }

  const resolvedClientId = clientObj ? (clientObj.id || 1) : 1;

  const docKind = document.getElementById("ni-doc-kind")?.value || (gstRate > 0 ? "Tax Invoice" : "Regular Invoice");
  const input = {
    id: currentEditingInvId || null,
    invoice_no: invNo,
    invoice_type: (gstRate > 0 || isTax) ? "TAX" : "REGULAR",
    date: isoDate,
    client_id: resolvedClientId,
    client_name: clientName,
    dc_ids: Array.from(importedDcIdsForInvoice),
    is_gst: gstRate > 0,
    cgst_rate: gstRate / 2,
    sgst_rate: gstRate / 2,
    igst_rate: 0.0,
    adjustment: -discountVal,
    notes: notesVal || null,
    items: validRows,
    doc_kind: docKind
  };

  let savedId = null;
  const isTauriEnv = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauriEnv) {
    try {
      savedId = await invokeTauri("save_invoice", { input });
      if (savedId) {
        currentEditingInvId = savedId;
      }
      Array.from(tbody.rows).forEach((r) => {
        trackGarviStagingForCleanup(r.dataset.garviStagingPath || r.dataset.imageSrc);
      });
    } catch (err) {
      console.error("Tauri save_invoice error:", err);
      showFloatingToast(`Failed to save invoice: ${err}`, "error", "Save Failed");
      return false;
    }
  }

  const newRecord = {
    id: currentEditingInvId || savedId || Date.now(),
    invoice_no: invNo,
    invoice_type: isTax ? "TAX" : "REGULAR",
    date: isoDate,
    client_id: resolvedClientId,
    client_name: clientName,
    grand_total: approxTotal,
    total_film_charges: totalFc,
    design_status: computeJsDesignStatus(validRows),
    status: "Documented",
    balance_amount: approxTotal,
    paid_amount: 0.0,
    notes: notesVal
  };

  if (window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
    const existingIdx = window.DB_DATA.invoices.findIndex(i => String(i.invoice_no) === String(invNo));
    if (existingIdx >= 0) {
      window.DB_DATA.invoices[existingIdx] = { ...window.DB_DATA.invoices[existingIdx], ...newRecord };
    } else {
      window.DB_DATA.invoices.unshift(newRecord);
    }
  }

  renderNiRecentClientsQuickSelection();
  loadInvoicesList();
  loadDashboard();

  if (!isSilent) {
    showFloatingToast(`Invoice ${invNo} saved successfully.`, "success", "Saved");
  }
  return true;
}

// Load invoice into form for editing
async function loadInvoiceIntoForm(id) {
  const listV = document.getElementById("view-invoices-list");
  const formV = document.getElementById("view-new-invoice");
  const ovV = document.getElementById("view-invoice-overview");
  if (listV) listV.style.display = "none";
  if (ovV) ovV.style.display = "none";
  if (formV) formV.style.display = "flex";

  currentEditingInvId = id;
  const titleEl = document.getElementById("ni-view-title");
  if (titleEl) titleEl.textContent = "Edit Invoice";

  let inv = null;
  if (window.__TAURI__) {
    try {
      const invFull = await invokeTauri("get_invoice_by_id", { id });
      if (invFull) {
        inv = { ...invFull.header, items: invFull.items };
      }
    } catch (e) { }
  }
  if (!inv && window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
    inv = window.DB_DATA.invoices.find(i => i.id === id);
  }
  if (!inv) return;

  const clientSel = document.getElementById("ni-client-select");
  if (clientSel) {
    clientSel.value = inv.client_name;
    await onNewInvoiceClientChanged(inv.client_name);
  }

  const invNoInput = document.getElementById("ni-invno-input");
  if (invNoInput) invNoInput.value = inv.invoice_no;

  if (inv.date) {
    const dateInput = document.getElementById("ni-date-input");
    if (dateInput) dateInput.value = formatDeliveryDate(inv.date);
  }
  if (inv.notes) {
    const notesEl = document.getElementById("ni-notes");
    if (notesEl) notesEl.value = inv.notes;
  }
  if (inv.adjustment) {
    const discEl = document.getElementById("ni-discount");
    if (discEl) discEl.value = Math.abs(inv.adjustment);
  }

  const tbody = document.getElementById("ni-items-tbody");
  if (tbody) {
    tbody.innerHTML = "";
    if (inv.items && inv.items.length > 0) {
      inv.items.forEach(it => {
        addNewInvoiceItemRow({
          dcNo: it.dc_no,
          fileName: it.file_name,
          details: it.details,
          format: it.format_name,
          width: it.size_w,
          height: it.size_h,
          color: it.color,
          amount: it.amount ? it.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "",
          filmCharge: it.film_charge ? it.film_charge.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "",
          artPath: it.design_image_path || it.art_path || ""
        });
      });
    } else {
      addNewInvoiceItemRow();
    }
  }
  recalculateNewInvoiceSummary();
  syncEntryItemsLockState("ni");
}

// ==========================================
// DC IMPORT DIALOG CONTROLLER
// ==========================================
let availableUnbilledDcs = [];

async function openImportDcModal() {
  const clientName = (document.getElementById("ni-client-select") ? (document.getElementById("ni-client-select").value || "") : "").trim();
  if (!clientName) {
    showFloatingToast("Please select a Client Name first to import Delivery Challans.", "warning", "Client Required");
    document.getElementById("ni-client-select").focus();
    return;
  }

  document.getElementById("import-dc-modal-title").textContent = `Import Delivery Challans - ${clientName}`;
  document.getElementById("import-dc-client-desc").innerHTML = `Select unbilled Delivery Challans for <b>${clientName}</b> to import into this invoice:`;

  const tbody = document.getElementById("import-dc-tbody");
  const emptyMsg = document.getElementById("import-dc-empty-msg");
  tbody.innerHTML = "";

  const client = (window.DB_DATA && window.DB_DATA.clients)
    ? window.DB_DATA.clients.find(c => c.client_name === clientName)
    : null;
  const clientId = client ? client.id : null;

  availableUnbilledDcs = [];

  // Query from Tauri if available
  if (window.__TAURI__ && clientId) {
    try {
      const dbDcs = await invokeTauri("get_unbilled_challans", { clientId });
      if (dbDcs && Array.isArray(dbDcs)) {
        availableUnbilledDcs = dbDcs;
      }
    } catch (e) {
      console.warn("Tauri get_unbilled_challans notice:", e);
    }
  }

  // Fallback to window.DB_DATA.deliveries
  if (availableUnbilledDcs.length === 0 && window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
    availableUnbilledDcs = window.DB_DATA.deliveries.filter(d => {
      const matchClient = (d.client_name || '').toLowerCase() === clientName.toLowerCase();
      const st = (d.status || '').toLowerCase();
      return matchClient && st !== "converted" && st !== "cancelled";
    });
  }

  if (availableUnbilledDcs.length === 0) {
    emptyMsg.style.display = "block";
  } else {
    emptyMsg.style.display = "none";
    tbody.innerHTML = availableUnbilledDcs.map((dc) => {
      const amtFormatted = (parseFloat(dc.grand_total) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const dtFormatted = formatDeliveryDate(dc.date);
      return `
        <tr>
          <td style="text-align: center;"><input type="checkbox" class="import-dc-cb app-checkbox" value="${dc.id}" data-dcno="${dc.dc_no}" checked></td>
          <td style="text-align: center; font-weight: 500;">${dc.dc_no}</td>
          <td style="text-align: center; color: #64748B;">${dtFormatted}</td>
          <td style="text-align: center;">${dc.total_colors || 1}</td>
          <td style="text-align: right; font-weight: 500;">₹ ${amtFormatted}</td>
        </tr>
      `;
    }).join("");
  }

  const selectAll = document.getElementById("import-dc-select-all");
  if (selectAll) selectAll.checked = true;

  openModal("modal-import-dc");
}

function toggleSelectAllImportDcs(checked) {
  document.querySelectorAll(".import-dc-cb").forEach(cb => {
    cb.checked = checked;
  });
}

async function confirmImportSelectedDcs() {
  const selectedCbs = Array.from(document.querySelectorAll(".import-dc-cb:checked"));
  if (selectedCbs.length === 0) {
    showFloatingToast("Please select at least one Delivery Challan to import.", "warning", "Selection Required");
    return;
  }

  const selectedDcIds = selectedCbs.map(cb => parseInt(cb.value, 10));
  const tbody = document.getElementById("ni-items-tbody");
  if (!tbody) return;

  // Clear initial empty placeholder row if present
  if (tbody.rows.length === 1) {
    const fn = (tbody.rows[0].querySelector(".nd-cell-fn").value || "").trim();
    const fmt = (tbody.rows[0].querySelector(".nd-cell-fmt").value || "").trim();
    if (!fn && !fmt) {
      tbody.innerHTML = "";
    }
  }

  let importedCount = 0;

  for (const dcId of selectedDcIds) {
    importedDcIdsForInvoice.add(dcId);
    let items = [];

    // Try Tauri fetch first
    if (window.__TAURI__) {
      try {
        const fullDc = await invokeTauri("get_challan_by_id", { id: dcId });
        if (fullDc && fullDc.items) {
          items = fullDc.items.map(it => ({
            dc_no: fullDc.header.dc_no,
            file_name: it.file_name,
            details: it.details,
            format_name: it.format_name,
            size_w: it.size_w,
            size_h: it.size_h,
            color: it.color,
            rate: it.rate,
            film_charge: it.film_charge,
            amount: it.amount
          }));
        }
      } catch (e) { }
    }

    // Try fallback from window.DB_DATA.unbilled_dc_items
    if (items.length === 0 && window.DB_DATA && Array.isArray(window.DB_DATA.unbilled_dc_items)) {
      items = window.DB_DATA.unbilled_dc_items.filter(it => it.dc_id === dcId);
    }

    if (items.length > 0) {
      items.forEach(it => {
        addNewInvoiceItemRow({
          fileName: it.file_name,
          details: it.details,
          format: it.format_name,
          width: it.size_w,
          height: it.size_h,
          color: it.color,
          amount: it.amount ? it.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "",
          filmCharge: it.film_charge ? it.film_charge.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ""
        });
        const lastRow = tbody.rows[tbody.rows.length - 1];
        if (lastRow) lastRow.dataset.dcNo = it.dc_no;
        importedCount++;
      });
    } else {
      // Create representative item from DC header if no items found
      const dcMeta = availableUnbilledDcs.find(d => d.id === dcId);
      if (dcMeta) {
        addNewInvoiceItemRow({
          fileName: `DC #${dcMeta.dc_no} Items`,
          details: "All sets",
          format: "A4",
          width: 1,
          height: 1,
          color: dcMeta.total_colors || 1,
          amount: (parseFloat(dcMeta.grand_total) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          filmCharge: (parseFloat(dcMeta.total_film_charges) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        });
        const lastRow = tbody.rows[tbody.rows.length - 1];
        if (lastRow) lastRow.dataset.dcNo = dcMeta.dc_no;
        importedCount++;
      }
    }
  }

  closeModal("modal-import-dc");
  recalculateNewInvoiceSummary();
  showFloatingToast(`Successfully imported items from ${selectedDcIds.length} Delivery Challan(s)!`);
}

function importSingleDcIntoInvoice(dcId) {
  importedDcIdsForInvoice.add(dcId);
  const tbody = document.getElementById("ni-items-tbody");
  if (!tbody) return;

  // Clear if empty row
  if (tbody.rows.length === 1) {
    const fn = (tbody.rows[0].querySelector(".nd-cell-fn").value || "").trim();
    const fmt = (tbody.rows[0].querySelector(".nd-cell-fmt").value || "").trim();
    if (!fn && !fmt) tbody.innerHTML = "";
  }

  let items = [];
  if (window.DB_DATA && Array.isArray(window.DB_DATA.unbilled_dc_items)) {
    items = window.DB_DATA.unbilled_dc_items.filter(it => it.dc_id === dcId);
  }

  if (items.length > 0) {
    items.forEach(it => {
      addNewInvoiceItemRow({
        fileName: it.file_name,
        details: it.details,
        format: it.format_name,
        width: it.size_w,
        height: it.size_h,
        color: it.color,
        amount: it.amount ? it.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "",
        filmCharge: it.film_charge ? it.film_charge.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ""
      });
      const lastRow = tbody.rows[tbody.rows.length - 1];
      if (lastRow) lastRow.dataset.dcNo = it.dc_no;
    });
  } else {
    const dcMeta = (window.DB_DATA && window.DB_DATA.deliveries) ? window.DB_DATA.deliveries.find(d => d.id === dcId) : null;
    if (dcMeta) {
      addNewInvoiceItemRow({
        fileName: `DC #${dcMeta.dc_no} Items`,
        details: "All sets",
        format: "A4",
        width: 1,
        height: 1,
        color: 1,
        amount: (parseFloat(dcMeta.grand_total) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        filmCharge: (parseFloat(dcMeta.total_film_charges) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      });
      const lastRow = tbody.rows[tbody.rows.length - 1];
      if (lastRow) lastRow.dataset.dcNo = dcMeta.dc_no;
    }
  }
  recalculateNewInvoiceSummary();
}

// ==========================================
// INVOICE OVERVIEW CONTROLLER
// ==========================================
let currentOverviewInvId = null;
let currentOverviewInvData = null;
let currentOverviewInvClientData = null;
let invOvScaleFactor = 0.33;
let invOvSelectedTemplate = "Main";

async function showInvoiceOverview(id) {
  const listV = document.getElementById("view-invoices-list");
  const newV = document.getElementById("view-new-invoice");
  const ovV = document.getElementById("view-invoice-overview");

  if (listV) listV.style.display = "none";
  if (newV && newV.style.display !== "none") {
    newV.style.display = "none";
    flushPendingGarviCleanup();
  } else if (newV) {
    newV.style.display = "none";
  }
  if (ovV) ovV.style.display = "flex";

  currentOverviewInvId = id;
  invOvScaleFactor = 0.33;
  applyInvOvZoom();

  let invFull = null;
  if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    try {
      invFull = await invokeTauri("get_invoice_by_id", { id });
    } catch (e) {
      console.warn("Tauri get_invoice_by_id notice:", e);
    }
  }

  // Fallback to DB_DATA if not from Tauri
  if (!invFull && window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
    const inv = window.DB_DATA.invoices.find(x => x.id === id);
    if (inv) {
      invFull = { header: inv, items: [] };
    }
  }

  if (!invFull) {
    showFloatingToast("Invoice not found", "error");
    closeInvoiceOverview();
    return;
  }

  currentOverviewInvData = invFull;

  // Client Details
  const clientName = invFull.header.client_name || "";
  let client = (window.DB_DATA && Array.isArray(window.DB_DATA.clients))
    ? window.DB_DATA.clients.find(c => c.client_name === clientName)
    : null;
  currentOverviewInvClientData = client || {};

  // Populate Overview Card
  const invNo = invFull.header.invoice_no || "—";
  const invNoTitleEl = document.getElementById("inv-ov-no-title");
  if (invNoTitleEl) invNoTitleEl.textContent = `Invoice No : ${invNo}`;

  const clientTitleEl = document.getElementById("inv-ov-client-name");
  if (clientTitleEl) clientTitleEl.textContent = clientName || "—";

  const gstn = (client && client.gstn && client.gstn.trim()) ? client.gstn : "Non GST";
  const gstnEl = document.getElementById("inv-ov-client-gstn");
  if (gstnEl) gstnEl.textContent = `GSTN : ${gstn}`;

  const dateEl = document.getElementById("inv-ov-val-date");
  if (dateEl) dateEl.textContent = formatDeliveryDate(invFull.header.date);

  const invNoEl = document.getElementById("inv-ov-val-no");
  if (invNoEl) invNoEl.textContent = invNo;

  const assignedEl = document.getElementById("inv-ov-val-assigned");
  if (assignedEl) assignedEl.textContent = "Admin";

  const isTax = (invFull.header.invoice_type || "").toUpperCase().includes("TAX") || (gstn && gstn.toLowerCase() !== "non gst");
  const typeEl = document.getElementById("inv-ov-val-type");
  if (typeEl) typeEl.textContent = isTax ? "Tax Invoice" : "Regular Invoice";

  const statusEl = document.getElementById("inv-ov-val-status");
  if (statusEl) statusEl.textContent = invFull.header.status || invFull.header.payment_status || "Documented";

  let totalColors = invFull.header.total_colors;
  if (!totalColors || totalColors === 0) {
    totalColors = (invFull.items || []).reduce((acc, it) => acc + (parseInt(it.color, 10) || 0), 0);
  }
  const colorsEl = document.getElementById("inv-ov-val-colors");
  if (colorsEl) colorsEl.textContent = totalColors;

  const grandTotal = parseFloat(invFull.header.grand_total) || 0.0;
  const adjVal = parseFloat(invFull.header.adjustment) || 0.0;
  const words = invFull.header.amount_in_words || (grandTotal > 0 ? (numberToIndianWords(grandTotal) + " Rupees Only") : "Zero Rupees Only");

  const wordsEl = document.getElementById("inv-ov-val-words");
  if (wordsEl) wordsEl.textContent = words;

  const adjEl = document.getElementById("inv-ov-val-adj");
  if (adjEl) adjEl.textContent = formatAmount(Math.abs(adjVal));

  const totalEl = document.getElementById("inv-ov-val-total");
  if (totalEl) totalEl.textContent = formatINR(grandTotal);

  const ds = invFull.header.design_status || ((invFull.items && invFull.items.some(i => i.design_image_path)) ? "Attached" : "Not Attached");
  const designsEl = document.getElementById("inv-ov-val-designs");
  if (designsEl) designsEl.textContent = ds;

  const priceGroupEl = document.getElementById("inv-ov-val-price-group");
  if (priceGroupEl) priceGroupEl.textContent = (client && client.price_group_name) || "SDT";

  let defaultTpl = (currentAppSettingsData && currentAppSettingsData.template_choice) || "";
  if (!defaultTpl && window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
    try {
      const s = await invokeTauri("get_app_settings");
      if (s && s.template_choice) {
        currentAppSettingsData = s;
        defaultTpl = s.template_choice;
      }
    } catch (_) {}
  }
  invOvSelectedTemplate = (defaultTpl && defaultTpl.toLowerCase() === "content only") ? "Content Only" : "Main";

  const tplSelect = document.getElementById("inv-ov-template-select");
  if (tplSelect) tplSelect.value = invOvSelectedTemplate;

  const templateEl = document.getElementById("inv-ov-val-template");
  if (templateEl) templateEl.textContent = invOvSelectedTemplate === "Content Only" ? "Content Only" : "Main (Standard A4)";

  const notes = (invFull.header.notes || "").trim();
  const notesEl = document.getElementById("inv-ov-notes-content");
  if (notesEl) notesEl.textContent = notes || "None";

  // Populate Artwork Design Thumbnails
  populateInvoiceOverviewThumbnails(invFull.items);

  // Render Live A4 Preview Sheet
  renderLiveA4InvoiceSheet(invFull, client, isTax, invOvSelectedTemplate);

  // Default zoom 33%
  invOvScaleFactor = 0.33;
  applyInvOvZoom();
}

function onInvOvTemplateChanged(val) {
  invOvSelectedTemplate = (val && val.toLowerCase() === "content only") ? "Content Only" : "Main";
  const templateEl = document.getElementById("inv-ov-val-template");
  if (templateEl) templateEl.textContent = invOvSelectedTemplate === "Content Only" ? "Content Only" : "Main (Standard A4)";
  if (currentOverviewInvData) {
    const header = currentOverviewInvData.header || currentOverviewInvData;
    const gstn = (currentOverviewInvClientData && currentOverviewInvClientData.gstn && currentOverviewInvClientData.gstn.trim())
      ? currentOverviewInvClientData.gstn : "Non GST";
    const isTax = (header.invoice_type || "").toUpperCase().includes("TAX") || (gstn && gstn.toLowerCase() !== "non gst");
    renderLiveA4InvoiceSheet(currentOverviewInvData, currentOverviewInvClientData, isTax, invOvSelectedTemplate);
  }
}

function closeInvoiceOverview() {
  const listV = document.getElementById("view-invoices-list");
  const ovV = document.getElementById("view-invoice-overview");
  if (ovV) ovV.style.display = "none";
  if (listV) listV.style.display = "flex";
  loadInvoicesList();
}

function populateInvoiceOverviewThumbnails(items) {
  const container = document.getElementById("inv-ov-thumb-container");
  const countLabel = document.getElementById("inv-ov-thumb-count");
  if (!container) return;

  const attached = resolveDisplayDesignNames(items).filter(it => it.design_image_path && String(it.design_image_path).trim());
  if (countLabel) {
    countLabel.textContent = `(${attached.length} attached)`;
  }

  if (attached.length === 0) {
    container.innerHTML = `<div style="color: #94A3B8; font-size: 13px; font-style: italic; padding: 12px;">No artwork designs attached to this invoice.</div>`;
    return;
  }

  container.innerHTML = attached.map((it, idx) => {
    const rawPath = String(it.design_image_path).trim();
    const assetSrc = getAssetUrl(rawPath);
    const fn = it.effective_file_name || it.file_name || `Item #${it.item_order || 1}`;
    const safeRaw = encodeURIComponent(rawPath);
    return `
      <div class="ov-thumb-item" onclick="openArtworkPreviewModal(decodeURIComponent('${safeRaw}'), '${escapeHtml(fn).replace(/'/g, "\\'")}')" title="${escapeHtml(fn)}">
        <div class="ov-thumb-img-box">
          <img id="inv-ov-thumb-img-${idx}" src="${assetSrc}" alt="${escapeHtml(fn)}" data-raw="${safeRaw}">
        </div>
        <div class="ov-thumb-caption">${escapeHtml(fn)}</div>
      </div>
    `;
  }).join("");

  if (window.__TAURI__) {
    attached.forEach((it, idx) => {
      const rawPath = String(it.design_image_path).trim();
      invokeTauri("get_image_base64", { path: rawPath })
        .then(b64 => {
          const imgEl = document.getElementById(`inv-ov-thumb-img-${idx}`);
          if (imgEl && b64) imgEl.src = b64;
        })
        .catch(() => { });
    });
  }
}

function buildInvoiceDocumentHtml(invFull, client, isTax) {
  const header = invFull.header || invFull;
  const items = invFull.items || [];
  const comp = (window.DB_DATA && window.DB_DATA.profiles && window.DB_DATA.profiles[isTax ? 1 : 0]) || {
    company: isTax ? "PREETHI ARTS" : "VENPA DESIGNERS",
    add1: "42, ARULJOTHI NAGAR",
    add2: "NEAR RTO GROUND",
    city: "TIRUPUR",
    phone_no: "9791266686",
    email: "thepreethiarts@gmail.com",
    gst: "33BCYPR5025B1ZJ",
    bank: "Union Bank of India",
    ac_name: "Preethi Arts",
    ac_no: "049521010000034",
    ifsc: "UBIN0904953",
    upi: "9791266686@upi",
    hsn: "998314"
  };

  const clientAdd1 = client?.address || "";
  const clientCityState = [client?.city, client?.state, client?.pincode ? `(${client.pincode})` : ""].filter(Boolean).join(", ");
  const invDate = formatToDDMMYYYY(header.date);
  const invNo = String(header.invoice_no || "");

  let lastDc = null;
  const rowsHtml = items.map((it, idx) => {
    const rawDc = String(it.dc_no || "").trim();
    const dcDisplay = (rawDc && rawDc !== lastDc) ? rawDc : "";
    if (rawDc) lastDc = rawDc;
    const wVal = it.size_w !== undefined && it.size_w !== null ? it.size_w : "";
    const hVal = it.size_h !== undefined && it.size_h !== null ? it.size_h : "";
    const sizeStr = (wVal || hVal) ? `${wVal} X ${hVal}` : "";
    const rateVal = it.rate ? (parseFloat(it.rate) % 1 === 0 ? parseInt(it.rate, 10) : parseFloat(it.rate).toFixed(2)) : "";
    const amtVal = it.amount ? parseFloat(it.amount).toFixed(2) : "0.00";

    return `
      <tr style="height: 22px;">
        <td style="text-align: center; border-right: 1px solid #000000; padding: 4px 6px;">${escapeHtml(dcDisplay)}</td>
        <td style="text-align: left; border-right: 1px solid #000000; padding: 4px 8px; font-weight: 600;">${escapeHtml(it.file_name || '')}</td>
        <td style="text-align: center; border-right: 1px solid #000000; padding: 4px 6px;">${escapeHtml(it.details || '')}</td>
        <td style="text-align: center; border-right: 1px solid #000000; padding: 4px 6px;">${escapeHtml(it.format_name || '')}</td>
        <td style="text-align: center; border-right: 1px solid #000000; padding: 4px 6px;">${sizeStr}</td>
        <td style="text-align: center; border-right: 1px solid #000000; padding: 4px 6px;">${it.color || ''}</td>
        <td style="text-align: right; border-right: 1px solid #000000; padding: 4px 6px;">${rateVal}</td>
        <td style="text-align: right; padding: 4px 8px; font-weight: 600;">${amtVal}</td>
      </tr>
    `;
  }).join("");

  const subtotal = parseFloat(header.subtotal || header.taxable_amount || 0).toFixed(2);
  const adj = parseFloat(header.adjustment || 0).toFixed(2);
  const cgstAmt = parseFloat(header.cgst_amount || 0).toFixed(2);
  const sgstAmt = parseFloat(header.sgst_amount || 0).toFixed(2);
  const roundOff = parseFloat(header.round_off || 0).toFixed(2);
  const grandTotal = parseFloat(header.grand_total || header.total_amount || 0).toFixed(2);
  const amountWords = header.amount_in_words || (typeof numberToIndianRupeesWords === "function" ? numberToIndianRupeesWords(header.grand_total) : "");

  return `
    <div style="width: 100%; max-width: 794px; min-height: 1123px; padding: 28px 32px; box-sizing: border-box; font-family: 'NT-Marley', sans-serif; background: #FFFFFF; color: #000000; display: flex; flex-direction: column; justify-content: space-between;">
      <div style="border: 1.5px solid #000000; box-sizing: border-box;">
        <!-- Top Header Grid -->
        <div style="display: grid; grid-template-columns: 140px 1fr 200px; padding: 12px 14px; align-items: center;">
          <!-- Logo & Company Name -->
          <div style="text-align: center;">
            ${comp.logo ? `<img src="${getAssetUrl(comp.logo)}" style="max-height: 44px; max-width: 120px; object-fit: contain; margin-bottom: 4px;" alt="Logo" onerror="handleImgLoadError(this, '${escapeHtml(comp.logo)}')">` : ''}
            <div style="font-size: 13px; font-weight: 800; color: #000000; text-transform: uppercase;">${escapeHtml(comp.company)}</div>
          </div>
          <!-- Company Address -->
          <div style="font-size: 11px; line-height: 1.45; padding-left: 16px; border-left: 1px solid #000000;">
            <div>${escapeHtml(comp.add1 || '')}</div>
            <div>${escapeHtml([comp.add2, comp.city].filter(Boolean).join(', '))}</div>
            <div>Ph: ${escapeHtml(comp.phone_no || '')}</div>
            <div>${escapeHtml(comp.email || '')}</div>
          </div>
          <!-- Type, Date, Invoice No, GSTN -->
          <div style="text-align: right; font-size: 11px; line-height: 1.5;">
            <div style="font-size: 18px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px;">${isTax ? 'Tax Invoice' : 'Invoice'}</div>
            <div><strong>Date : </strong>${invDate}</div>
            <div><strong>Invoice No : </strong><span style="font-size: 13px; font-weight: bold;">${escapeHtml(invNo)}</span></div>
            ${isTax && comp.gst ? `<div><strong>GSTN : </strong>${escapeHtml(comp.gst)}</div>` : ''}
          </div>
        </div>

        <!-- Dividing Line -->
        <div style="border-top: 1px solid #000000;"></div>

        <!-- Client Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; padding: 8px 14px; border-bottom: 1px solid #000000;">
          <div>
            <div style="font-size: 10px; font-weight: bold; color: #475569;">To :</div>
            <div style="font-size: 17px; font-weight: 800; margin-top: 2px;">${escapeHtml(header.client_name)}</div>
            ${isTax && client?.gstn && client.gstn !== 'Non GST' ? `<div style="font-size: 11px; font-weight: bold; margin-top: 2px;">GSTN: ${escapeHtml(client.gstn)}</div>` : ''}
          </div>
          <div style="text-align: right; font-size: 11px; line-height: 1.4;">
            <div>${escapeHtml(clientAdd1)}</div>
            <div>${escapeHtml(clientCityState)}</div>
          </div>
        </div>

        <!-- Items Table -->
        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <thead>
            <tr style="background: #000000; color: #FFFFFF; font-weight: bold; font-size: 11px; height: 24px;">
              <th style="width: 5%; text-align: center; border-right: 1px solid #FFFFFF;">DC</th>
              <th style="width: 38%; text-align: left; padding-left: 8px; border-right: 1px solid #FFFFFF;">File Name</th>
              <th style="width: 13%; text-align: center; border-right: 1px solid #FFFFFF;">Details</th>
              <th style="width: 13%; text-align: center; border-right: 1px solid #FFFFFF;">Format</th>
              <th style="width: 11%; text-align: center; border-right: 1px solid #FFFFFF;">Size</th>
              <th style="width: 5%; text-align: center; border-right: 1px solid #FFFFFF;">Col</th>
              <th style="width: 6%; text-align: right; padding-right: 6px; border-right: 1px solid #FFFFFF;">Rate</th>
              <th style="width: 9%; text-align: right; padding-right: 8px;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="8" style="text-align: center; padding: 18px;">No line items</td></tr>`}
          </tbody>
        </table>

        <!-- Spacer filler if items are few -->
        <div style="min-height: 200px; border-top: 1px solid #000000;"></div>

        <!-- Bank Details & Summary Totals -->
        <div style="display: grid; grid-template-columns: 1fr 240px; border-top: 1px solid #000000;">
          <!-- Bank Details -->
          <div style="padding: 10px 14px; font-size: 10.5px; line-height: 1.5; border-right: 1px solid #000000;">
            <div style="font-weight: bold; margin-bottom: 2px;">Bank Details:</div>
            <div><strong>Bank: </strong>${escapeHtml(comp.bank || 'Union Bank of India')}</div>
            <div><strong>Name: </strong>${escapeHtml(comp.ac_name || comp.company)}</div>
            <div><strong>A/c: </strong>${escapeHtml(comp.ac_no || '')}</div>
            <div><strong>IFSC: </strong>${escapeHtml(comp.ifsc || '')}</div>
            <div><strong>UPI: </strong>${escapeHtml(comp.upi || '')}</div>
            ${isTax && comp.hsn ? `<div style="margin-top: 4px;"><strong>HSN/SAC : </strong>${escapeHtml(comp.hsn)}</div>` : ''}
          </div>
          <!-- Totals -->
          <div style="padding: 10px 14px; font-size: 11px; line-height: 1.6;">
            <div style="display: flex; justify-content: space-between;"><span>Sub Total</span><span>${subtotal}</span></div>
            <div style="display: flex; justify-content: space-between;"><span>Adjustments</span><span>${adj}</span></div>
            ${isTax ? `
              <div style="display: flex; justify-content: space-between;"><span>SGST</span><span>${sgstAmt}</span></div>
              <div style="display: flex; justify-content: space-between;"><span>CGST</span><span>${cgstAmt}</span></div>
            ` : ''}
            <div style="display: flex; justify-content: space-between;"><span>Round Off</span><span>${roundOff}</span></div>
            <div style="display: flex; justify-content: space-between; border-top: 1px solid #000000; margin-top: 4px; padding-top: 4px; font-size: 14px; font-weight: 800;">
              <span>Grand Total</span><span>${grandTotal}</span>
            </div>
          </div>
        </div>

        <!-- Notes & Words -->
        <div style="border-top: 1px solid #000000; padding: 8px 14px; font-size: 10.5px;">
          ${header.notes ? `<div style="color: #64748B; margin-bottom: 4px;"><strong>Notes: </strong>${escapeHtml(header.notes)}</div>` : ''}
          <div><strong>Amount in words: </strong>${escapeHtml(amountWords)}</div>
        </div>

        <!-- Signature Row -->
        <div style="display: flex; justify-content: space-between; align-items: flex-end; padding: 24px 14px 10px; font-size: 11px;">
          <div></div>
          <div style="text-align: right;">
            <div style="font-weight: bold; margin-bottom: 24px;">For ${escapeHtml(comp.company)}</div>
            <div style="font-size: 10px; font-weight: bold; border-top: 1px dashed #000000; padding-top: 2px;">Authorized Signature</div>
          </div>
        </div>
      </div>

      <!-- Hardcoded Gray Footer -->
      <div style="text-align: right; font-size: 9.5px; color: #64748B; margin-top: 8px;">
        Invoice Software Developed by Garvi Infotech, Ph: 9791266686
      </div>
    </div>
  `;
}
window.buildInvoiceDocumentHtml = buildInvoiceDocumentHtml;

const ovInvoicePreviewCache = new Map();

async function renderLiveA4InvoiceSheet(invFull, client, isTax, templateChoice = invOvSelectedTemplate) {
  const sheet = document.getElementById("inv-ov-a4-sheet");
  if (!sheet) return;
  const header = invFull?.header || invFull;
  const invId = header?.id;
  const effTpl = templateChoice || invOvSelectedTemplate || "Main";
  const cacheKey = `${invId}:${effTpl}`;

  if (invId && ovInvoicePreviewCache.has(cacheKey)) {
    sheet.innerHTML = `<img src="${ovInvoicePreviewCache.get(cacheKey)}" style="width: 100%; height: 100%; object-fit: fill; display: block;" alt="Invoice Preview">`;
    return;
  }

  if (window.__TAURI__ && invId) {
    sheet.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;font-size:14px;">Loading Invoice preview...</div>`;
    try {
      const resStr = await invokeTauri("get_invoice_pdf_preview", {
        invoiceId: parseInt(invId, 10),
        templateChoice: effTpl
      });
      const res = typeof resStr === "string" ? JSON.parse(resStr) : resStr;
      if (res && res.success && res.pages && res.pages.length > 0) {
        ovInvoicePreviewCache.set(cacheKey, res.pages[0]);
        sheet.innerHTML = `<img src="${res.pages[0]}" style="width: 100%; height: 100%; object-fit: fill; display: block;" alt="Invoice Preview">`;
        return;
      }
    } catch (e) {
      console.warn("Invoice PDF preview error:", e);
    }
  }
  sheet.innerHTML = buildInvoiceDocumentHtml(invFull, client, isTax);
}
window.renderLiveA4InvoiceSheet = renderLiveA4InvoiceSheet;

function invOvZoomIn() {
  invOvScaleFactor = Math.min(1.20, Math.round((invOvScaleFactor * 1.15) * 100) / 100);
  applyInvOvZoom();
}

function invOvZoomOut() {
  invOvScaleFactor = Math.max(0.15, Math.round((invOvScaleFactor * 0.85) * 100) / 100);
  applyInvOvZoom();
}

function invOvZoomFit() {
  const viewport = document.getElementById("inv-ov-preview-viewport");
  if (viewport) {
    const vpWidth = (viewport.clientWidth || 560) - 32;
    invOvScaleFactor = Math.round(((vpWidth * 0.94) / 1785.8) * 100) / 100;
    applyInvOvZoom();
  }
}

function applyInvOvZoom() {
  const sheet = document.getElementById("inv-ov-a4-sheet");
  const label = document.getElementById("inv-ov-zoom-val");
  const w = Math.round(1785.8 * invOvScaleFactor);
  const h = Math.round(2525.6 * invOvScaleFactor);
  if (sheet) {
    sheet.style.width = `${w}px`;
    sheet.style.height = `${h}px`;
    sheet.style.minWidth = `${w}px`;
    sheet.style.minHeight = `${h}px`;
  }
  if (label) {
    label.textContent = `${Math.round(invOvScaleFactor * 100)}%`;
  }
}

function invOvEditInvoice() {
  if (!currentOverviewInvId) return;
  const id = currentOverviewInvId;
  closeInvoiceOverview();
  showNewInvoiceView(id);
}

function invOvSendInvoice() {
  const clientEmail = (currentOverviewInvClientData && currentOverviewInvClientData.email) ? currentOverviewInvClientData.email : "";
  const invNo = (currentOverviewInvData && currentOverviewInvData.header && currentOverviewInvData.header.invoice_no) || "";
  if (clientEmail) {
    showFloatingToast(`Ready to email Invoice #${invNo} to ${clientEmail}.`, "info", "Email Ready");
  } else {
    showFloatingToast(`No email address registered for client '${(currentOverviewInvData && currentOverviewInvData.header && currentOverviewInvData.header.client_name) || "client"}'.`, "warning", "No Email Address");
  }
}

function invOvPrintInvoice() {
  const invId = currentOverviewInvId || (currentOverviewInvData && currentOverviewInvData.header && currentOverviewInvData.header.id);
  if (invId) {
    openInvoicePrintDialog(invId, invOvSelectedTemplate);
  } else {
    window.print();
  }
}

function invOvPdfInvoice() {
  const invId = currentOverviewInvId || (currentOverviewInvData && currentOverviewInvData.header && currentOverviewInvData.header.id);
  if (invId) {
    exportInvoicePdf(invId, invOvSelectedTemplate);
  } else {
    window.print();
  }
}

function invOvDesignsInvoice() {
  const invId = currentOverviewInvId || (currentOverviewInvData && currentOverviewInvData.header && currentOverviewInvData.header.id) || (typeof currentOverviewInvoice !== "undefined" && currentOverviewInvoice && currentOverviewInvoice.id);
  if (invId) {
    openDesignAttachment("Invoice", invId, "invoice_overview");
  } else {
    switchTab("designs");
  }
}

function viewInvoice(id) {
  showInvoiceOverview(id);
}

async function executeCancelInvoice() {
  if (!currentViewingInv) return;
  const ok = await showConfirmMessageBox({
    title: "Cancel Invoice?",
    message: `Are you sure you want to CANCEL Invoice #${currentViewingInv.header.invoice_no}? This will reverse the client balance and unlink associated DCs.`,
    confirmText: "Cancel Invoice",
    cancelText: "Keep",
    confirmVariant: "danger",
  });
  if (!ok) return;
  try {
    if (window.__TAURI__) {
      await invokeTauri("cancel_invoice", { id: currentViewingInv.header.id });
    }
    if (window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
      window.DB_DATA.invoices = window.DB_DATA.invoices.filter(i => i.id !== currentViewingInv.header.id);
    }
    closeModal("modal-view-invoice");
    loadInvoicesList();
    loadDashboard();
    showFloatingToast("Invoice successfully CANCELLED and ledger updated.", "success", "Success");
  } catch (err) {
    showFloatingToast("Error cancelling invoice: " + err, "error");
  }
}

// ==========================================
// 5. PAYMENTS & RECEIPTS
// ==========================================
let currentPaymentPage = 1;
const paymentPageSize = 19;
let totalPaymentPages = 1;
let activePaymentDateRange = "all";
let paymentStartDate = null;
let paymentEndDate = null;
let editingPaymentReceiptNo = null;
let currentEditingPaymentId = null;
let allLoadedPaymentClients = [];
let loadedPaymentTypes = ["Cash", "Cheque", "GPay", "PhonePe", "NEFT", "RTGS", "UPI"];

function showNewPaymentView() {
  editingPaymentReceiptNo = null;
  currentEditingPaymentId = null;
  const titleEl = document.getElementById("payment-entry-title");
  if (titleEl) titleEl.textContent = "New Payment Receipt";
  const listEl = document.getElementById("view-payments-list");
  const newEl = document.getElementById("view-new-payment");
  if (listEl) listEl.style.display = "none";
  if (newEl) newEl.style.display = "block";
  initNewPaymentForm();
}

function closeNewPaymentView() {
  editingPaymentReceiptNo = null;
  currentEditingPaymentId = null;
  const newEl = document.getElementById("view-new-payment");
  const listEl = document.getElementById("view-payments-list");
  if (newEl) newEl.style.display = "none";
  if (listEl) listEl.style.display = "block";
  loadPaymentsList();
}

function setPaymentsDateRange(range) {
  activePaymentDateRange = range;
  document.querySelectorAll(".pay-pill-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.range === range);
  });

  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  if (range === "today") {
    paymentStartDate = fmt(now);
    paymentEndDate = fmt(now);
  } else if (range === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    paymentStartDate = fmt(y);
    paymentEndDate = fmt(y);
  } else if (range === "week") {
    const d = new Date(now);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
    const monday = new Date(d.setDate(diff));
    const sunday = new Date(monday);
    sunday.setDate(sunday.getDate() + 6);
    paymentStartDate = fmt(monday);
    paymentEndDate = fmt(sunday);
  } else if (range === "month") {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    paymentStartDate = fmt(first);
    paymentEndDate = fmt(last);
  } else if (range === "quarter") {
    const q = Math.floor(now.getMonth() / 3);
    const first = new Date(now.getFullYear(), q * 3, 1);
    const last = new Date(now.getFullYear(), q * 3 + 3, 0);
    paymentStartDate = fmt(first);
    paymentEndDate = fmt(last);
  } else if (range === "year") {
    const first = new Date(now.getFullYear(), 0, 1);
    const last = new Date(now.getFullYear(), 11, 31);
    paymentStartDate = fmt(first);
    paymentEndDate = fmt(last);
  } else {
    // all
    paymentStartDate = null;
    paymentEndDate = null;
  }

  currentPaymentPage = 1;
  loadPaymentsList();
}

function onPaymentsSearchInput(val) {
  currentPaymentPage = 1;
  loadPaymentsList();
}

async function loadPaymentsList() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  const s = document.getElementById("pay-search-input") ? document.getElementById("pay-search-input").value.trim() : "";
  const tbody = document.getElementById("payments-table-body");
  if (!tbody) return;

  try {
    let items = [];
    let totalCount = 0;

    if (isTauri) {
      const offset = (currentPaymentPage - 1) * paymentPageSize;
      const res = await invokeTauri("list_payments_filtered", {
        search: s,
        limit: paymentPageSize,
        offset: offset,
        startDate: paymentStartDate,
        endDate: paymentEndDate
      });
      items = (res && res.items) || [];
      totalCount = (res && res.total_count) || 0;
    } else {
      let list = (window.DB_DATA && window.DB_DATA.payments) || [];
      if (s) {
        const q = s.toLowerCase();
        list = list.filter(p =>
          (p.receipt_no && p.receipt_no.toLowerCase().includes(q)) ||
          (p.client_name && p.client_name.toLowerCase().includes(q)) ||
          (p.payment_mode && p.payment_mode.toLowerCase().includes(q)) ||
          (p.reference_no && p.reference_no.toLowerCase().includes(q))
        );
      }
      if (paymentStartDate && paymentEndDate) {
        list = list.filter(p => p.date >= paymentStartDate && p.date <= paymentEndDate);
      }
      totalCount = list.length;
      items = list.slice((currentPaymentPage - 1) * paymentPageSize, currentPaymentPage * paymentPageSize);
    }

    totalPaymentPages = Math.max(1, Math.ceil(totalCount / paymentPageSize));
    renderPaymentsTable(items, (currentPaymentPage - 1) * paymentPageSize);

    // Update pagination UI
    const infoEl = document.getElementById("payments-pagination-info");
    if (infoEl) {
      infoEl.textContent = `Showing page ${currentPaymentPage} of ${totalPaymentPages} (Total: ${totalCount} items)`;
    }
    const btnFirst = document.getElementById("pay-btn-first");
    const btnPrev = document.getElementById("pay-btn-prev");
    const btnNext = document.getElementById("pay-btn-next");
    const btnLast = document.getElementById("pay-btn-last");
    if (btnFirst) btnFirst.disabled = currentPaymentPage <= 1;
    if (btnPrev) btnPrev.disabled = currentPaymentPage <= 1;
    if (btnNext) btnNext.disabled = currentPaymentPage >= totalPaymentPages;
    if (btnLast) btnLast.disabled = currentPaymentPage >= totalPaymentPages;

    const pageNumWrap = document.getElementById("pay-page-numbers");
    if (pageNumWrap) {
      let pageBtnsHtml = "";
      const maxPagesToShow = 5;
      let startP = Math.max(1, currentPaymentPage - 2);
      let endP = Math.min(totalPaymentPages, startP + maxPagesToShow - 1);
      if (endP - startP < maxPagesToShow - 1) {
        startP = Math.max(1, endP - maxPagesToShow + 1);
      }
      for (let p = startP; p <= endP; p++) {
        pageBtnsHtml += `<button type="button" class="page-btn ${p === currentPaymentPage ? 'active' : ''}" onclick="goToSpecificPaymentPage(${p})">${p}</button>`;
      }
      pageNumWrap.innerHTML = pageBtnsHtml;
    }
  } catch (err) {
    console.error("Payments load error:", err);
    tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: #EF4444; padding: 20px;">Error loading payments: ${err}</td></tr>`;
  }
}

function renderPaymentsTable(items, offset) {
  const tbody = document.getElementById("payments-table-body");
  if (!tbody) return;

  if (!items || items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 28px; color: #94A3B8; font-style: italic;">No payment records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map((p, idx) => {
    const sno = offset + idx + 1;
    const parts = (p.date || "").split("-");
    const dateFormatted = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : p.date;
    const amtStr = Number(p.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const refNotes = p.reference_no || p.notes || "-";

    return `
      <tr style="height: 40px;">
        <td style="text-align: center; color: #64748B;">${sno}</td>
        <td style="text-align: center; font-weight: 700; color: #1E293B;">${escapeHtml(p.receipt_no)}</td>
        <td style="text-align: center; color: #334155;">${escapeHtml(dateFormatted)}</td>
        <td style="text-align: left; font-weight: 500; color: #0F172A;">${escapeHtml(p.client_name)}</td>
        <td style="text-align: center; color: #475569;">${escapeHtml(p.payment_mode)}</td>
        <td style="text-align: center; color: #64748B;">${escapeHtml(refNotes)}</td>
        <td style="text-align: right; font-weight: 700; color: #0F172A;">${amtStr}</td>
        <td style="text-align: center;">
          <div style="display: inline-flex; gap: 8px; align-items: center; justify-content: center;">
            <button type="button" class="btn-icon" title="Edit Payment" style="color: #6366F1; cursor: pointer; background: transparent; border: none; padding: 2px;" onclick="editPayment('${p.receipt_no}')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
            <button type="button" class="btn-icon" title="Delete Payment" style="color: #EF4444; cursor: pointer; background: transparent; border: none; padding: 2px;" onclick="confirmDeletePayment('${p.receipt_no}')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
            <button type="button" class="btn-icon" title="View / Print Receipt" style="color: #10B981; cursor: pointer; background: transparent; border: none; padding: 2px;" onclick="printPaymentReceipt('${p.receipt_no}')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function goPaymentPage(action) {
  if (action === "first") currentPaymentPage = 1;
  else if (action === "prev") currentPaymentPage = Math.max(1, currentPaymentPage - 1);
  else if (action === "next") currentPaymentPage = Math.min(totalPaymentPages, currentPaymentPage + 1);
  else if (action === "last") currentPaymentPage = totalPaymentPages;
  loadPaymentsList();
}

function goToSpecificPaymentPage(p) {
  currentPaymentPage = p;
  loadPaymentsList();
}
window.goToSpecificPaymentPage = goToSpecificPaymentPage;

async function initNewPaymentForm() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));

  // Clients dropdown
  const clSel = document.getElementById("np-client-select");
  if (clSel) {
    if (allLoadedClients && allLoadedClients.length > 0) {
      allLoadedPaymentClients = allLoadedClients;
    } else if (isTauri) {
      allLoadedPaymentClients = await invokeTauri("list_clients", { search: "", limit: 1000 }).catch(() => []);
    } else {
      allLoadedPaymentClients = (window.DB_DATA && window.DB_DATA.clients) || [];
    }
    clSel.innerHTML = `<option value="">Select Client...</option>` +
      allLoadedPaymentClients.map(c => `<option value="${escapeHtml(c.client_name)}">${escapeHtml(c.client_name)}</option>`).join("");
  }

  // Payment types
  const modeSel = document.getElementById("np-payment-mode");
  if (modeSel) {
    if (isTauri) {
      loadedPaymentTypes = await invokeTauri("list_payment_types").catch(() => ["Cash", "Cheque", "GPay", "PhonePe", "NEFT", "RTGS", "UPI"]);
    }
    modeSel.innerHTML = loadedPaymentTypes.map(m => `<option value="${m}">${m}</option>`).join("");
    modeSel.value = "Cash";
  }

  // Next receipt no
  if (!editingPaymentReceiptNo) {
    if (isTauri) {
      const nextNo = await invokeTauri("get_next_receipt_number").catch(() => "1");
      document.getElementById("np-receipt-no").value = nextNo;
    } else {
      document.getElementById("np-receipt-no").value = "333";
    }
  }

  document.getElementById("np-date").value = formatToDDMMYYYY(getTodayYMD());
  document.getElementById("np-amount").value = "";
  document.getElementById("np-reference").value = "";
  document.getElementById("np-has-adjustment").checked = false;
  document.getElementById("np-adjustment-fields").style.display = "none";
  document.getElementById("np-adj-amount").value = "";
  document.getElementById("np-adj-reason").value = "";

  resetPaymentInsightsCards();
}

function resetNewPaymentForm() {
  initNewPaymentForm();
}

function resetPaymentInsightsCards() {
  document.getElementById("np-client-avatar").textContent = "?";
  document.getElementById("np-client-name").textContent = "Select Client";
  document.getElementById("np-client-type").textContent = "Regular Client (Non-GST)";
  document.getElementById("np-client-last-payment").textContent = "Last Payment: --";
  document.getElementById("np-ov-outstanding").textContent = "Rs. 0.00";
  document.getElementById("np-ov-outstanding").style.color = "#1E293B";
  document.getElementById("np-ov-unbilled").textContent = "Unbilled: Rs. 0.00";
  drawPaymentGauge("np-gauge-canvas", 0, 0);
  drawPaymentTrend("np-trend-canvas", []);
}

async function onPaymentClientChanged(clientName) {
  if (!clientName) {
    resetPaymentInsightsCards();
    return;
  }

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    let summary = null;
    if (isTauri) {
      summary = await invokeTauri("get_client_payment_summary", { clientName });
    } else {
      // offline fallback
      summary = {
        client_name: clientName,
        is_gst: false,
        gstn: null,
        outstanding: 7283.00,
        unbilled: 0.00,
        last_payment_date: "2026-11-14",
        last_payment_amount: 7000.00,
        monthly_trends: [
          { month_key: "2026-08", month_label: "Aug", amount: 0 },
          { month_key: "2026-09", month_label: "Sep", amount: 0 },
          { month_key: "2026-10", month_label: "Oct", amount: 10000 },
          { month_key: "2026-11", month_label: "Nov", amount: 7000 }
        ]
      };
    }

    if (!summary) return;

    // Avatar initials
    const words = (clientName || "").trim().split(/\s+/);
    const initials = (words[0] ? words[0][0] : "") + (words[1] ? words[1][0] : "");
    document.getElementById("np-client-avatar").textContent = initials.toUpperCase() || "👤";
    document.getElementById("np-client-name").textContent = clientName;

    if (summary.is_gst && summary.gstn) {
      document.getElementById("np-client-type").textContent = `GST Client • ${summary.gstn}`;
    } else {
      document.getElementById("np-client-type").textContent = "Regular Client (Non-GST)";
    }

    if (summary.last_payment_date && summary.last_payment_amount) {
      const parts = summary.last_payment_date.split("-");
      const dmy = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : summary.last_payment_date;
      const amtStr = Number(summary.last_payment_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      document.getElementById("np-client-last-payment").textContent = `Last Payment: ${dmy} (Rs. ${amtStr})`;
    } else {
      document.getElementById("np-client-last-payment").textContent = "Last Payment: None recorded";
    }

    // Outstanding
    const outAmt = summary.outstanding || 0;
    const outStr = Number(outAmt).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const outEl = document.getElementById("np-ov-outstanding");
    outEl.textContent = `Rs. ${outStr}`;
    outEl.style.color = outAmt > 0 ? "#E11D48" : "#1E293B";

    // Unbilled
    const unbAmt = summary.unbilled || 0;
    const unbStr = Number(unbAmt).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    document.getElementById("np-ov-unbilled").textContent = `Unbilled: Rs. ${unbStr}`;

    // Draw Gauge & Trend
    drawPaymentGauge("np-gauge-canvas", outAmt, unbAmt);
    drawPaymentTrend("np-trend-canvas", summary.monthly_trends || []);
  } catch (err) {
    console.error("Error fetching client payment summary:", err);
  }
}

function onPaymentAmountInput(val) {
  // Live calculation if needed
}

function togglePaymentAdjustmentFields(checked) {
  const fields = document.getElementById("np-adjustment-fields");
  if (fields) {
    fields.style.display = checked ? "block" : "none";
  }
}

let pmtGaugeAnimFrame = null;
function drawPaymentGauge(canvasId, outstanding, unbilled) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  const total = (parseFloat(outstanding) || 0) + (parseFloat(unbilled) || 0);
  const targetPct = total > 0 ? Math.round(((parseFloat(outstanding) || 0) / total) * 100) : 0;

  if (pmtGaugeAnimFrame) cancelAnimationFrame(pmtGaugeAnimFrame);

  const startTime = performance.now();
  const duration = 600;

  function frame(now) {
    const elapsed = now - startTime;
    const progress = Math.min(1.0, elapsed / duration);
    const ease = 1 - Math.pow(1 - progress, 3);

    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const strokeW = 16;
    const r = 84;
    const cy = 105;

    // Background track (upper semicircle)
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI, false);
    ctx.strokeStyle = "#F1F5F9";
    ctx.lineWidth = strokeW;
    ctx.lineCap = "butt";
    ctx.stroke();

    // Sweeps
    if (total > 0 && ease > 0) {
      const uFrac = (parseFloat(unbilled) || 0) / total;
      const oFrac = (parseFloat(outstanding) || 0) / total;
      const uRad = uFrac * Math.PI * ease;
      const oRad = oFrac * Math.PI * ease;

      if (uRad > 0.005) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI, Math.min(2 * Math.PI, Math.PI + uRad), false);
        ctx.strokeStyle = "#00C48C";
        ctx.lineWidth = strokeW;
        ctx.lineCap = "butt";
        ctx.stroke();
      }

      if (oRad > 0.005) {
        ctx.beginPath();
        const sA = Math.min(2 * Math.PI, Math.PI + uRad);
        const eA = Math.min(2 * Math.PI, sA + oRad);
        ctx.arc(cx, cy, r, sA, eA, false);
        ctx.strokeStyle = "#FFA500";
        ctx.lineWidth = strokeW;
        ctx.lineCap = "butt";
        ctx.stroke();
      }
    }

    // Center percentage text
    const curPct = Math.round(targetPct * ease);
    ctx.fillStyle = "#051438";
    ctx.font = "bold 32px 'NT-Marley', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${curPct}%`, cx, 66);

    if (progress < 1.0) {
      pmtGaugeAnimFrame = requestAnimationFrame(frame);
    }
  }
  pmtGaugeAnimFrame = requestAnimationFrame(frame);
}

let pmtTrendAnimFrame = null;
function drawPaymentTrend(canvasId, trends) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  if (!trends || trends.length === 0) {
    const monthNames = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
    trends = monthNames.map(m => ({ month_label: m, amount: 0 }));
  }

  if (pmtTrendAnimFrame) cancelAnimationFrame(pmtTrendAnimFrame);

  const startTime = performance.now();
  const duration = 650;

  const paddingLeft = 24;
  const paddingRight = 16;
  const paddingTop = 24;
  const paddingBottom = 26;
  const chartWidth = w - paddingLeft - paddingRight;
  const chartHeight = h - paddingTop - paddingBottom;
  const maxVal = Math.max(1, ...trends.map(t => t.amount || 0));
  const barCount = trends.length;
  const slotWidth = chartWidth / barCount;
  const barWidth = Math.min(24, slotWidth * 0.55);

  function frame(now) {
    const elapsed = now - startTime;
    const progress = Math.min(1.0, elapsed / duration);
    const ease = 1 - Math.pow(1 - progress, 3);

    ctx.clearRect(0, 0, w, h);

    // Baseline
    ctx.beginPath();
    ctx.moveTo(paddingLeft, h - paddingBottom);
    ctx.lineTo(w - paddingRight, h - paddingBottom);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#E2E8F0";
    ctx.stroke();

    trends.forEach((t, i) => {
      const x = paddingLeft + i * slotWidth + (slotWidth - barWidth) / 2;
      const fullH = t.amount > 0 ? (t.amount / maxVal) * chartHeight : 0;
      const barHeight = fullH * ease;
      const y = h - paddingBottom - barHeight;

      if (t.amount > 0 && barHeight > 0) {
        const grad = ctx.createLinearGradient(0, y, 0, h - paddingBottom);
        grad.addColorStop(0, "#6366F1");
        grad.addColorStop(1, "#4F46E5");
        ctx.fillStyle = grad;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barWidth, barHeight, [4, 4, 0, 0]);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, barWidth, barHeight);
        }

        if (ease > 0.6) {
          const label = t.amount >= 1000 ? `${(t.amount / 1000).toFixed(1)}k` : `${Math.round(t.amount)}`;
          ctx.font = "bold 9.5px 'NT-Marley', sans-serif";
          ctx.fillStyle = "#475569";
          ctx.textAlign = "center";
          ctx.fillText(label, x + barWidth / 2, y - 4);
        }
      }

      ctx.font = "10px 'NT-Marley', sans-serif";
      ctx.fillStyle = "#64748B";
      ctx.textAlign = "center";
      ctx.fillText(t.month_label || "", x + barWidth / 2, h - 8);
    });

    if (progress < 1.0) {
      pmtTrendAnimFrame = requestAnimationFrame(frame);
    }
  }
  pmtTrendAnimFrame = requestAnimationFrame(frame);
}

async function savePaymentReceipt() {
  const clientName = document.getElementById("np-client-select").value.trim();
  if (!clientName) {
    showFloatingToast("Please select a Client Name.", "warning", "Client Required");
    document.getElementById("np-client-select").focus();
    return;
  }

  const receiptNo = document.getElementById("np-receipt-no").value.trim();
  if (!receiptNo) {
    showFloatingToast("Receipt number is required.", "warning", "Receipt Required");
    return;
  }

  const rawDateVal = document.getElementById("np-date").value.trim();
  const dateVal = formatToYYYYMMDD(rawDateVal);
  if (!dateVal) {
    showFloatingToast("Please select a valid payment date.", "warning", "Invalid Date");
    return;
  }

  const amtVal = parseFloat(document.getElementById("np-amount").value.trim());
  if (isNaN(amtVal) || amtVal <= 0) {
    showFloatingToast("Please enter a valid received amount.", "warning", "Amount Required");
    document.getElementById("np-amount").focus();
    return;
  }

  const paymentMode = document.getElementById("np-payment-mode").value;
  const refRemarks = document.getElementById("np-reference").value.trim();

  const isAdj = document.getElementById("np-has-adjustment").checked;
  let adjAmt = null;
  let adjReason = null;

  if (isAdj) {
    adjAmt = parseFloat(document.getElementById("np-adj-amount").value.trim());
    adjReason = document.getElementById("np-adj-reason").value.trim();
    if (isNaN(adjAmt) || adjAmt <= 0) {
      showFloatingToast("Please enter a valid adjustment amount.", "warning", "Amount Required");
      document.getElementById("np-adj-amount").focus();
      return;
    }
    if (!adjReason) {
      showFloatingToast("Please enter an adjustment reason/notes.", "warning", "Reason Required");
      document.getElementById("np-adj-reason").focus();
      return;
    }
  }

  const payload = {
    id: currentEditingPaymentId,
    receipt_no: receiptNo,
    client_id: null,
    client_name: clientName,
    date: dateVal,
    payment_mode: paymentMode,
    reference_no: refRemarks || null,
    amount: amtVal,
    notes: refRemarks || null,
    has_adjustment: isAdj,
    adjustment_amount: adjAmt,
    adjustment_reason: adjReason
  };

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    if (isTauri) {
      await invokeTauri("save_payment", { input: payload });
    } else {
      if (!window.DB_DATA.payments) window.DB_DATA.payments = [];
      window.DB_DATA.payments.unshift({
        id: Date.now(),
        receipt_no: receiptNo,
        client_name: clientName,
        date: dateVal,
        payment_mode: paymentMode,
        reference_no: refRemarks,
        amount: amtVal,
        notes: refRemarks
      });
    }

    showFloatingToast(`Payment Receipt #${receiptNo} saved successfully!`);
    closeNewPaymentView();
    // Also refresh clients list so outstanding updates immediately everywhere!
    if (typeof loadClientsList === "function") loadClientsList();
    if (typeof loadDashboard === "function") loadDashboard();
  } catch (err) {
    console.error("Error saving payment:", err);
    showFloatingToast(`Error saving payment: ${err}`, "error");
  }
}

async function editPayment(receiptNo) {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    let p = null;
    if (isTauri) {
      p = await invokeTauri("get_payment_by_receipt", { receiptNo });
    } else {
      p = ((window.DB_DATA && window.DB_DATA.payments) || []).find(r => r.receipt_no === receiptNo);
    }

    if (!p) {
      showFloatingToast(`Payment record #${receiptNo} not found.`, "error");
      return;
    }

    editingPaymentReceiptNo = receiptNo;
    currentEditingPaymentId = p.id;

    const titleEl = document.getElementById("payment-entry-title");
    if (titleEl) titleEl.textContent = `Edit Payment Receipt #${receiptNo}`;
    const listEl = document.getElementById("view-payments-list");
    const newEl = document.getElementById("view-new-payment");
    if (listEl) listEl.style.display = "none";
    if (newEl) newEl.style.display = "block";

    await initNewPaymentForm();

    document.getElementById("np-receipt-no").value = p.receipt_no;
    document.getElementById("np-client-select").value = p.client_name;
    document.getElementById("np-date").value = formatToDDMMYYYY(p.date || "");
    document.getElementById("np-amount").value = p.amount ? p.amount.toString() : "";
    document.getElementById("np-payment-mode").value = p.payment_mode || "Cash";
    document.getElementById("np-reference").value = p.reference_no || p.notes || "";

    if (p.has_adjustment && p.adjustment_amount) {
      document.getElementById("np-has-adjustment").checked = true;
      document.getElementById("np-adjustment-fields").style.display = "block";
      document.getElementById("np-adj-amount").value = p.adjustment_amount.toString();
      document.getElementById("np-adj-reason").value = p.adjustment_reason || "";
    } else {
      document.getElementById("np-has-adjustment").checked = false;
      document.getElementById("np-adjustment-fields").style.display = "none";
    }

    onPaymentClientChanged(p.client_name);
  } catch (err) {
    console.error("Error opening edit payment:", err);
    showFloatingToast(`Error opening payment: ${err}`, "error");
  }
}

async function confirmDeletePayment(receiptNo) {
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: `Are you sure you want to delete Payment Receipt #${receiptNo}? This will revert the client's outstanding balance.`,
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    if (isTauri) {
      await invokeTauri("delete_payment", { receiptNo });
    } else {
      if (window.DB_DATA && window.DB_DATA.payments) {
        window.DB_DATA.payments = window.DB_DATA.payments.filter(p => p.receipt_no !== receiptNo);
      }
    }

    showFloatingToast(`Receipt #${receiptNo} deleted successfully.`, "success", "Success");
    loadPaymentsList();
    if (typeof loadClientsList === "function") loadClientsList();
    if (typeof loadDashboard === "function") loadDashboard();
  } catch (err) {
    console.error("Error deleting payment:", err);
    showFloatingToast(`Error deleting payment: ${err}`, "error");
  }
}

async function printPaymentReceipt(receiptNo) {
  let pmt = null;
  if (window.__TAURI__) {
    try {
      pmt = await invokeTauri("get_payment_by_receipt", { receiptNo: String(receiptNo) });
    } catch (e) {
      console.warn("Tauri get_payment_by_receipt error:", e);
    }
  }
  if (!pmt && window.DB_DATA && Array.isArray(window.DB_DATA.payments)) {
    pmt = window.DB_DATA.payments.find(p => String(p.receipt_no) === String(receiptNo));
  }
  if (!pmt) {
    showFloatingToast(`Payment #${receiptNo} record not found`, "error");
    return;
  }
  currentReceiptPayment = pmt;

  let client = null;
  if (window.__TAURI__ && pmt.client_name) {
    try {
      const summary = await invokeTauri("get_client_payment_summary", { clientName: pmt.client_name });
      if (summary && summary.outstanding !== undefined && summary.outstanding !== null) {
        client = { client_name: pmt.client_name, current_balance: summary.outstanding };
      }
    } catch (e) {
      console.warn("Payment summary fetch notice:", e);
    }
    if (!client && Array.isArray(allLoadedClients)) {
      client = allLoadedClients.find(c => c.client_name === pmt.client_name) || null;
    }
  }
  if (!client && window.DB_DATA && Array.isArray(window.DB_DATA.clients)) {
    client = window.DB_DATA.clients.find(c => c.client_name === pmt.client_name) || null;
  }

  drawPaymentReceiptCanvas(pmt, client);
  openModal("modal-payment-receipt-preview");

  // Auto-generate JPG and save to invoice_pdf/Payment Receipts/
  const canvas = document.getElementById("pay-receipt-canvas");
  if (canvas && window.__TAURI__) {
    try {
      const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
      invokeTauri("save_payment_receipt_image", {
        receiptNo: String(pmt.receipt_no),
        clientName: pmt.client_name || "Client",
        imageData: dataUrl
      }).catch(e => console.warn("Auto-save receipt JPG error:", e));
    } catch (err) {
      console.warn("Auto-save receipt JPG error:", err);
    }
  }
}

// ==========================================
// 6. STATEMENTS (LEDGER - V3.0 RECONSTRUCTION)
// ==========================================
let statementState = {
  clientName: "",
  fromDate: "2026-04-01",
  toDate: "2027-03-31",
  cachedStatement: null
};

function formatToDDMMYYYY(ymdStr) {
  return formatDeliveryDate(ymdStr);
}

function formatToYYYYMMDD(dmyStr) {
  if (!dmyStr) return "";
  const parts = String(dmyStr).trim().split("-");
  if (parts.length === 3) {
    if (parts[2].length === 4) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return dmyStr;
  }
  return dmyStr;
}

function getCurrentFinancialYearRange() {
  const now = new Date();
  const year = now.getFullYear();
  if (now.getMonth() >= 3) {
    return {
      fromDate: `${year}-04-01`,
      toDate: `${year + 1}-03-31`
    };
  } else {
    return {
      fromDate: `${year - 1}-04-01`,
      toDate: `${year}-03-31`
    };
  }
}

async function initStatementsView() {
  populateClientDropdown("stmt-client-select", statementState.clientName);
  const clientSel = document.getElementById("stmt-client-select");

  if (!statementState.clientName) {
    const names = getAllClientNames();
    if (names.includes("Agaram Textiles")) {
      statementState.clientName = "Agaram Textiles";
    } else if (names.length > 0) {
      statementState.clientName = names[0];
    }
    if (clientSel && statementState.clientName) {
      clientSel.value = statementState.clientName;
    }
  } else if (clientSel) {
    clientSel.value = statementState.clientName;
  }

  if (!statementState.fromDate || !statementState.toDate) {
    const fy = getCurrentFinancialYearRange();
    statementState.fromDate = fy.fromDate;
    statementState.toDate = fy.toDate;
  }

  updateStatementDateDisplay();
  await loadClientStatement();
}

function updateStatementDateDisplay() {
  const lbl = document.getElementById("stmt-date-display");
  if (lbl) {
    const fStr = formatToDDMMYYYY(statementState.fromDate);
    const tStr = formatToDDMMYYYY(statementState.toDate);
    lbl.textContent = `${fStr} to ${tStr}`;
  }
}

function onStatementClientChanged() {
  const clientSel = document.getElementById("stmt-client-select");
  if (!clientSel) return;
  statementState.clientName = clientSel.value.trim();
  loadClientStatement();
}

function viewClientLedger(clientIdentifier) {
  switchTab("statements");
  let cName = "";
  if (typeof clientIdentifier === "string") {
    cName = clientIdentifier.trim();
  } else if (typeof clientIdentifier === "number") {
    const cObj = (allLoadedClients || []).find(c => c && c.id === clientIdentifier);
    if (cObj) cName = cObj.client_name;
  } else if (clientIdentifier && typeof clientIdentifier === "object") {
    cName = getClientNameString(clientIdentifier);
  }

  if (cName) {
    statementState.clientName = cName;
  }
  const sel = document.getElementById("stmt-client-select");
  if (sel && cName) {
    sel.value = cName;
  }
  loadClientStatement();
}

async function loadClientStatement() {
  const clientName = statementState.clientName || (document.getElementById("stmt-client-select") ? document.getElementById("stmt-client-select").value.trim() : "");
  if (!clientName) return;

  const fromDate = statementState.fromDate;
  const toDate = statementState.toDate;

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  let stmtData = null;

  try {
    if (isTauri) {
      stmtData = await invokeTauri("get_client_statement", {
        clientName,
        fromDate,
        toDate
      });
    } else {
      const allEntries = (window.DB_DATA && Array.isArray(window.DB_DATA.ledger_entries)) ? window.DB_DATA.ledger_entries : [];
      const clientTarget = clientName.toLowerCase();
      const clientEntries = allEntries.filter(e => (e.client_name || "").toLowerCase() === clientTarget);

      let opDebit = 0.0, opCredit = 0.0;
      let periodEntries = [];
      let trBilled = 0.0, trReceived = 0.0;

      clientEntries.forEach(e => {
        const eDate = (e.date || "").split(" ")[0];
        if (fromDate && eDate < fromDate) {
          opDebit += Number(e.debit || 0.0);
          opCredit += Number(e.credit || 0.0);
        } else if ((!fromDate || eDate >= fromDate) && (!toDate || eDate <= toDate)) {
          periodEntries.push(e);
          trBilled += Number(e.debit || 0.0);
          trReceived += Number(e.credit || 0.0);
        }
      });

      const opDiff = opDebit - opCredit;
      const opDr = opDiff > 0 ? opDiff : 0.0;
      const opCr = opDiff < 0 ? Math.abs(opDiff) : 0.0;

      const totalBalance = (opDr - opCr) + (trBilled - trReceived);
      const clDr = totalBalance > 0 ? totalBalance : 0.0;
      const clCr = totalBalance < 0 ? Math.abs(totalBalance) : 0.0;

      stmtData = {
        client_name: clientName,
        from_date: fromDate,
        to_date: toDate,
        opening_balance: opDiff,
        opening_balance_debit: opDr,
        opening_balance_credit: opCr,
        total_billed: trBilled,
        total_received: trReceived,
        closing_balance: totalBalance,
        closing_balance_debit: clDr,
        closing_balance_credit: clCr,
        entries: periodEntries
      };
    }
  } catch (err) {
    console.error("Statement loading error:", err);
    return;
  }

  statementState.cachedStatement = stmtData;
  renderStatementTableAndSummary(stmtData);
}

function renderStatementTableAndSummary(stmt) {
  const tbody = document.getElementById("stmt-table-body");
  if (!tbody) return;

  if (!stmt || !Array.isArray(stmt.entries) || stmt.entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 28px; color: #94A3B8; font-weight: 500;">No transactions recorded for this period</td></tr>`;
  } else {
    tbody.innerHTML = stmt.entries.map((e, idx) => {
      const dmy = formatToDDMMYYYY(String(e.date || "").split(" ")[0]);
      const refNo = escapeHtml(String(e.ref_no || ""));
      const particulars = escapeHtml(String(e.particulars || ""));
      const billedVal = Number(e.debit || 0);
      const receivedVal = Number(e.credit || 0);

      const billedText = billedVal > 0 ? billedVal.toFixed(2) : "";
      const receivedText = receivedVal > 0 ? receivedVal.toFixed(2) : "";

      return `
        <tr>
          <td class="stmt-col-sno text-center">${idx + 1}</td>
          <td class="stmt-col-date text-center">${dmy}</td>
          <td class="stmt-col-ref text-left">${refNo}</td>
          <td class="stmt-col-part text-left">${particulars}</td>
          <td class="stmt-col-billed text-right">${billedText}</td>
          <td class="stmt-col-received text-right">${receivedText}</td>
        </tr>
      `;
    }).join("");
  }

  // Update Summary Table (aligned beneath Billed and Received columns)
  const opDr = stmt ? Number(stmt.opening_balance_debit || 0) : 0;
  const opCr = stmt ? Number(stmt.opening_balance_credit || 0) : 0;
  const trDr = stmt ? Number(stmt.total_billed || 0) : 0;
  const trCr = stmt ? Number(stmt.total_received || 0) : 0;
  const clDr = stmt ? Number(stmt.closing_balance_debit || 0) : 0;
  const clCr = stmt ? Number(stmt.closing_balance_credit || 0) : 0;

  const elOpDr = document.getElementById("stmt-sum-op-dr");
  const elOpCr = document.getElementById("stmt-sum-op-cr");
  const elTrDr = document.getElementById("stmt-sum-tr-dr");
  const elTrCr = document.getElementById("stmt-sum-tr-cr");
  const elClDr = document.getElementById("stmt-sum-cl-dr");
  const elClCr = document.getElementById("stmt-sum-cl-cr");

  if (elOpDr) elOpDr.textContent = opDr > 0 ? opDr.toFixed(2) : "";
  if (elOpCr) elOpCr.textContent = opCr > 0 ? opCr.toFixed(2) : "";
  if (elTrDr) elTrDr.textContent = trDr > 0 ? trDr.toFixed(2) : "0.00";
  if (elTrCr) elTrCr.textContent = trCr > 0 ? trCr.toFixed(2) : "0.00";
  if (elClDr) elClDr.textContent = clDr > 0 ? clDr.toFixed(2) : "";
  if (elClCr) elClCr.textContent = clCr > 0 ? clCr.toFixed(2) : "";
}

// ----------------------------------------------------
// FILTER PRESETS & DROPDOWN
// ----------------------------------------------------
function toggleStatementFilterMenu(evt) {
  if (evt) evt.stopPropagation();
  const menu = document.getElementById("stmt-filter-menu");
  if (menu) {
    menu.classList.toggle("hidden");
  }
}

document.addEventListener("click", (evt) => {
  const menu = document.getElementById("stmt-filter-menu");
  const btn = document.getElementById("btn-stmt-filter-dropdown");
  if (menu && !menu.classList.contains("hidden")) {
    if (btn && !btn.contains(evt.target) && !menu.contains(evt.target)) {
      menu.classList.add("hidden");
    }
  }
});

function setStatementFilterPreset(preset) {
  const menu = document.getElementById("stmt-filter-menu");
  if (menu) menu.classList.add("hidden");

  const today = new Date();
  const fmtDate = (d) => d.toISOString().split("T")[0];

  if (preset === "3m") {
    const from = new Date(today);
    from.setDate(today.getDate() - 90);
    statementState.fromDate = fmtDate(from);
    statementState.toDate = fmtDate(today);
  } else if (preset === "6m") {
    const from = new Date(today);
    from.setDate(today.getDate() - 180);
    statementState.fromDate = fmtDate(from);
    statementState.toDate = fmtDate(today);
  } else if (preset === "1y") {
    const from = new Date(today);
    from.setDate(today.getDate() - 365);
    statementState.fromDate = fmtDate(from);
    statementState.toDate = fmtDate(today);
  } else if (preset === "cfy") {
    const fy = getCurrentFinancialYearRange();
    statementState.fromDate = fy.fromDate;
    statementState.toDate = fy.toDate;
  } else if (preset === "lfy") {
    const year = today.getFullYear();
    if (today.getMonth() >= 3) {
      statementState.fromDate = `${year - 1}-04-01`;
      statementState.toDate = `${year}-03-31`;
    } else {
      statementState.fromDate = `${year - 2}-04-01`;
      statementState.toDate = `${year - 1}-03-31`;
    }
  } else if (preset === "forever") {
    statementState.fromDate = "2000-01-01";
    statementState.toDate = fmtDate(today);
  }

  updateStatementDateDisplay();
  loadClientStatement();
}

// ----------------------------------------------------
// CHANGE PERIOD MODAL
// ----------------------------------------------------
function openStatementDateRangeModal() {
  const fromInput = document.getElementById("stmt-modal-from-date");
  const toInput = document.getElementById("stmt-modal-to-date");
  if (fromInput) fromInput.value = formatToDDMMYYYY(statementState.fromDate);
  if (toInput) toInput.value = formatToDDMMYYYY(statementState.toDate);
  openModal("modal-stmt-date-range");
}

function applyStatementDateRange() {
  const fromInput = document.getElementById("stmt-modal-from-date");
  const toInput = document.getElementById("stmt-modal-to-date");
  if (fromInput && fromInput.value) statementState.fromDate = formatToYYYYMMDD(fromInput.value.trim());
  if (toInput && toInput.value) statementState.toDate = formatToYYYYMMDD(toInput.value.trim());

  closeModal("modal-stmt-date-range");
  updateStatementDateDisplay();
  loadClientStatement();
}

// ----------------------------------------------------
// PRINT, PDF, & CLOSE ACTIONS
// ----------------------------------------------------
async function printClientStatement() {
  const stmt = statementState.cachedStatement;
  if (!stmt) {
    showFloatingToast("No statement loaded to print.", "warning");
    return;
  }
  const clientName = stmt.client_name;
  const fromDate = statementState.fromDate;
  const toDate = statementState.toDate;

  cpCurrentDocType = "statement";
  cpCurrentDocId = clientName;
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");
  cpCurrentDocMeta = { clientName, fromDate, toDate };

  const titleEl = document.getElementById("custom-print-title");
  if (titleEl) titleEl.textContent = "Print Statement - " + clientName;

  const sheet = document.getElementById("custom-print-preview-sheet");
  if (sheet) sheet.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;font-family:\'NT-Marley\',sans-serif;">Generating statement preview...</div>';

  openModal("modal-custom-print-dialog");
  populateCustomPrintPrinters();

  if (window.__TAURI__) {
    try {
      const resJson = await invokeTauri("get_statement_pdf_preview", {
        clientName: clientName,
        fromDate: fromDate,
        toDate: toDate
      });
      const res = (typeof resJson === "string") ? JSON.parse(resJson) : resJson;
      if (res && res.success && res.pages && res.pages.length > 0) {
        cpCurrentPdfPath = res.path || null;
        cpDocPages = res.pages;
        cpCurrentPageIndex = 0;
        updateCustomPrintPreview();
      } else {
        const err = (res && res.error) ? res.error : "Failed to load statement pages";
        showFloatingToast("Statement preview: " + err, "error");
        if (typeof renderCustomPrintStatementSheet === "function") renderCustomPrintStatementSheet(coStatementData);
      }
    } catch (e) {
      console.warn("Statement preview error:", e);
      showFloatingToast("Statement preview error: " + e, "error");
      if (typeof renderCustomPrintStatementSheet === "function") renderCustomPrintStatementSheet(coStatementData);
    }
  } else {
    if (typeof renderCustomPrintStatementSheet === "function") renderCustomPrintStatementSheet(coStatementData);
  }
}

async function generateStatementPdf() {
  const stmt = statementState.cachedStatement;
  const clientName = stmt?.client_name || cpCurrentDocId || coCurrentClientName || document.getElementById("stmt-client-select")?.value?.trim() || "";
  if (!clientName) {
    showFloatingToast("Please select a client to export statement PDF.", "warning");
    return;
  }
  showFloatingToast(`Generating Statement PDF for ${clientName}...`, "print", "Export PDF");
  if (window.__TAURI__) {
    try {
      const fromDate = (cpCurrentDocMeta && cpCurrentDocMeta.fromDate) || statementState.fromDate || null;
      const toDate = (cpCurrentDocMeta && cpCurrentDocMeta.toDate) || statementState.toDate || null;
      const savedPath = await invokeTauri("export_statement_pdf", { clientName, fromDate, toDate });
      showPdfExportToast(savedPath, "Statement");
      return savedPath;
    } catch (err) {
      console.error("Export Statement PDF error:", err);
      showFloatingToast("Statement PDF Export failed: " + err, "error");
    }
  } else {
    printClientStatement();
  }
}

function closeClientStatement() {
  switchTab("deliveries");
}

// ==========================================
// ==========================================
// 7. GST COMPLIANCE (V3.0 HIGH-DPI RECONSTRUCTION)
// ==========================================
let gstFiltersData = null;
let loadedGstInvoices = [];
let gstSelectedInvoices = new Set();

async function loadGstView() {
  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      gstFiltersData = await invokeTauri("get_gst_filters");
    } else {
      gstFiltersData = {
        years: ["2026-2027", "2025-2026", "2024-2025"],
        quarters_map: {
          "2026-2027": ["Quarter 3", "Quarter 4"],
          "2025-2026": ["Quarter 1", "Quarter 2", "Quarter 3", "Quarter 4"],
          "2024-2025": ["Quarter 4"]
        },
        periods_map: {
          "Quarter 1": ["April, May, June", "April", "May", "June"],
          "Quarter 2": ["July, August, September", "July", "August", "September"],
          "Quarter 3": ["October, November, December", "October", "November", "December"],
          "Quarter 4": ["January, February, March", "January", "February", "March"]
        }
      };
    }

    const yearSel = document.getElementById("gst-sel-year");
    if (yearSel && gstFiltersData.years && gstFiltersData.years.length > 0) {
      yearSel.innerHTML = gstFiltersData.years.map(y => `<option value="${y}">${y}</option>`).join("");
      yearSel.value = gstFiltersData.years[0];
    }

    onGstYearChanged();
  } catch (err) {
    console.error("GST filter error:", err);
  }
}

function onGstYearChanged() {
  const yearSel = document.getElementById("gst-sel-year");
  const quarterSel = document.getElementById("gst-sel-quarter");
  if (!yearSel || !quarterSel || !gstFiltersData) return;

  const curYear = yearSel.value;
  const availQuarters = (gstFiltersData.quarters_map && gstFiltersData.quarters_map[curYear]) || ["Quarter 3"];
  quarterSel.innerHTML = availQuarters.map(q => `<option value="${q}">${q}</option>`).join("");

  if (availQuarters.length > 0) {
    quarterSel.value = availQuarters[availQuarters.length - 1]; // Default to latest quarter
  }

  onGstQuarterChanged();
}

function onGstQuarterChanged() {
  const quarterSel = document.getElementById("gst-sel-quarter");
  const periodSel = document.getElementById("gst-sel-period");
  if (!quarterSel || !periodSel || !gstFiltersData) return;

  const curQuarter = quarterSel.value;
  const availPeriods = (gstFiltersData.periods_map && gstFiltersData.periods_map[curQuarter]) || [];
  periodSel.innerHTML = availPeriods.map(p => `<option value="${p}">${p}</option>`).join("");

  if (availPeriods.length > 0) {
    periodSel.value = availPeriods[0];
  }

  loadGstInvoicesAndKpis();
}

async function loadGstInvoicesAndKpis() {
  const year = document.getElementById("gst-sel-year") ? document.getElementById("gst-sel-year").value : "";
  const quarter = document.getElementById("gst-sel-quarter") ? document.getElementById("gst-sel-quarter").value : "";
  const period = document.getElementById("gst-sel-period") ? document.getElementById("gst-sel-period").value : "";

  gstSelectedInvoices.clear();
  const headerCb = document.getElementById("gst-header-cb");
  if (headerCb) headerCb.checked = false;

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      const [invoices, kpis] = await Promise.all([
        invokeTauri("get_gst_table_data", { year, quarter, period }),
        invokeTauri("get_gst_kpis_data", { year, quarter, period })
      ]);
      loadedGstInvoices = invoices || [];
      renderGstKpis(kpis);
      renderGstTable(loadedGstInvoices);
    } else {
      let allInvs = (window.DB_DATA && window.DB_DATA.gst_table) || [];
      let filtered = allInvs;
      if (year) filtered = filtered.filter(i => !i.year || i.year === year);
      if (quarter) {
        const qNum = parseInt(quarter.replace(/\D/g, ""), 10);
        if (qNum) filtered = filtered.filter(i => !i.quarter || i.quarter === qNum);
      }
      loadedGstInvoices = filtered;
      const cgstSum = filtered.reduce((s, i) => s + (i.cgst || 0), 0);
      const sgstSum = filtered.reduce((s, i) => s + (i.sgst || 0), 0);
      const annualRows = allInvs.filter(i => !i.year || i.year === year);
      const annualSum = annualRows.reduce((s, i) => s + (i.cgst || 0) + (i.sgst || 0), 0);
      renderGstKpis({
        cgst: cgstSum,
        sgst: sgstSum,
        gstr3: cgstSum + sgstSum,
        annual_gstr9: annualSum,
        gstr3_status: "PENDING",
        gstr9_status: "PENDING",
        period_text: `Total calculated for ${period || 'selected period'}`
      });
      renderGstTable(loadedGstInvoices);
    }
  } catch (err) {
    console.error("Error loading GST data:", err);
    showFloatingToast(`Failed to load GST data: ${err}`, "error");
  }
}

function renderGstKpis(kpis) {
  if (!kpis) return;

  const cgstEl = document.getElementById("gst-val-cgst");
  const cgstSub = document.getElementById("gst-sub-cgst");
  const sgstEl = document.getElementById("gst-val-sgst");
  const sgstSub = document.getElementById("gst-sub-sgst");
  const gstr3El = document.getElementById("gst-val-gstr3");
  const gstr3Badge = document.getElementById("gst-badge-gstr3");
  const gstr9El = document.getElementById("gst-val-gstr9");
  const gstr9Badge = document.getElementById("gst-badge-gstr9");

  if (cgstEl) cgstEl.textContent = formatINR(kpis.cgst).replace("₹", "").trim();
  if (cgstSub) cgstSub.textContent = kpis.period_text;
  if (sgstEl) sgstEl.textContent = formatINR(kpis.sgst).replace("₹", "").trim();
  if (sgstSub) sgstSub.textContent = kpis.period_text;
  if (gstr3El) gstr3El.textContent = formatINR(kpis.gstr3).replace("₹", "").trim();
  if (gstr9El) gstr9El.textContent = formatINR(kpis.annual_gstr9).replace("₹", "").trim();

  if (gstr3Badge) {
    gstr3Badge.textContent = kpis.gstr3_status || "PENDING";
    gstr3Badge.className = `gst-kpi-badge ${(kpis.gstr3_status || "").toLowerCase() === "filed" ? "filed" : "pending"}`;
  }

  if (gstr9Badge) {
    gstr9Badge.textContent = kpis.gstr9_status || "PENDING";
    gstr9Badge.className = `gst-kpi-badge ${(kpis.gstr9_status || "").toLowerCase() === "filed" ? "filed" : "pending"}`;
  }
}

function renderGstTable(invoices) {
  const tbody = document.getElementById("gst-table-body");
  if (!tbody) return;

  if (!invoices || invoices.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align: center; padding: 28px; color: #94A3B8; font-style: italic;">No GST invoices found for the selected period.</td></tr>`;
    updateGstSelectionCount();
    return;
  }

  tbody.innerHTML = invoices.map((inv, idx) => {
    const isChecked = gstSelectedInvoices.has(inv.invoice_no);
    const isFiled = (inv.status || "").toLowerCase() === "filed";

    return `
      <tr class="gst-row ${isChecked ? 'row-selected' : ''}" data-inv-no="${inv.invoice_no}" onclick="handleGstRowClick(event, '${inv.invoice_no}')" style="cursor: pointer;">
        <td>
          <div class="td-sno-wrap">
            <input type="checkbox" class="app-checkbox gst-row-cb" ${isChecked ? 'checked' : ''} onclick="event.stopPropagation()" onchange="onGstRowCbToggled('${inv.invoice_no}', this.checked, this.closest('tr'))">
            <span>${idx + 1}</span>
          </div>
        </td>
        <td class="text-center font-mono" style="color: #475569;">${inv.gstn || 'Non GST'}</td>
        <td class="text-left font-medium" style="color: #1E293B;">${inv.client_name}</td>
        <td class="text-center font-semibold" style="color: #1E293B;">${inv.invoice_no}</td>
        <td class="text-center" style="color: #475569;">${inv.date_formatted}</td>
        <td class="text-right font-semibold" style="color: #1E293B;">${Number(inv.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        <td class="text-right font-semibold" style="color: #1E293B;">${Number(inv.taxable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        <td class="text-center" style="color: #475569;">${inv.due_date_formatted}</td>
        <td class="text-center font-semibold" style="color: ${isFiled ? '#16A34A' : '#DC2626'};">${inv.status || 'Not Filed'}</td>
        <td class="text-center">
          <button type="button" class="btn-gst-view-inv" title="View Invoice" onclick="event.stopPropagation(); viewGstInvoice('${inv.invoice_no}')">↗</button>
        </td>
      </tr>
    `;
  }).join("");

  updateGstSelectionCount();
}

function handleGstRowClick(event, invNo) {
  if (event.target.tagName === 'INPUT' || event.target.tagName === 'BUTTON' || event.target.closest('button')) return;
  const cb = event.currentTarget.querySelector('.gst-row-cb');
  if (cb) {
    cb.checked = !cb.checked;
    onGstRowCbToggled(invNo, cb.checked, event.currentTarget);
  }
}

function onGstRowCbToggled(invNo, checked, rowEl) {
  if (checked) {
    gstSelectedInvoices.add(invNo);
    if (rowEl) rowEl.classList.add("row-selected");
  } else {
    gstSelectedInvoices.delete(invNo);
    if (rowEl) rowEl.classList.remove("row-selected");
  }

  const allCbs = document.querySelectorAll(".gst-row-cb");
  const headerCb = document.getElementById("gst-header-cb");
  if (headerCb) {
    headerCb.checked = allCbs.length > 0 && Array.from(allCbs).every(cb => cb.checked);
  }

  updateGstSelectionCount();
}

function toggleSelectAllGstInvoices(checked) {
  const rowCbs = document.querySelectorAll(".gst-row-cb");
  gstSelectedInvoices.clear();

  rowCbs.forEach(cb => {
    cb.checked = checked;
    const row = cb.closest("tr");
    const invNo = row ? row.dataset.invNo : null;
    if (checked && invNo) {
      gstSelectedInvoices.add(invNo);
      if (row) row.classList.add("row-selected");
    } else if (row) {
      row.classList.remove("row-selected");
    }
  });

  updateGstSelectionCount();
}

function updateGstSelectionCount() {
  const countEl = document.getElementById("gst-selected-count");
  if (countEl) {
    countEl.textContent = `${gstSelectedInvoices.size} of ${loadedGstInvoices.length} invoices selected`;
  }
}

async function markSelectedGstInvoicesFiled() {
  if (gstSelectedInvoices.size === 0) {
    showFloatingToast("Please select at least one invoice from the table to file.", "warning", "Selection Required");
    return;
  }

  const invNos = Array.from(gstSelectedInvoices);
  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("set_gst_invoices_filed", { invoiceNos: invNos });
    }
    showFloatingToast(`Successfully marked ${invNos.length} invoice(s) as Filed!`);
    loadGstInvoicesAndKpis();
  } catch (err) {
    console.error("Error setting invoice status:", err);
    showFloatingToast(`Failed to update status: ${err}`, "error");
  }
}

async function toggleGstr9Status() {
  const yearSel = document.getElementById("gst-sel-year");
  const year = yearSel ? yearSel.value : "";
  if (!year) return;

  const badge = document.getElementById("gst-badge-gstr9");
  const isCurrentlyFiled = badge && badge.textContent.trim().toUpperCase() === "FILED";

  const confirmMsg = isCurrentlyFiled
    ? `GSTR-9 for Financial Year ${year} is currently marked as FILED.\nChange status back to PENDING?`
    : `Have you filed GSTR-9 for Financial Year ${year} on the GST Portal?\nClick Confirm to mark GSTR-9 as FILED.`;

  const ok = await showConfirmMessageBox({
    title: "Update GSTR-9 Status?",
    message: confirmMsg,
    confirmText: "Confirm",
    cancelText: "Cancel",
    confirmVariant: "primary",
  });
  if (!ok) return;

  try {
    const newStatus = !isCurrentlyFiled;
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("toggle_gstr9_filed", { year, status: newStatus });
    }
    showFloatingToast(`GSTR-9 status for FY ${year} updated to ${newStatus ? 'FILED' : 'PENDING'}`);
    loadGstInvoicesAndKpis();
  } catch (err) {
    console.error("Error toggling GSTR-9:", err);
    showFloatingToast(`Failed to toggle GSTR-9: ${err}`, "error");
  }
}

async function exportGstCsv() {
  const selectedRows = (gstSelectedInvoices.size > 0)
    ? loadedGstInvoices.filter(i => gstSelectedInvoices.has(i.invoice_no))
    : loadedGstInvoices;

  if (!selectedRows || selectedRows.length === 0) {
    showFloatingToast("No invoices found to export.", "warning", "Nothing to Export");
    return;
  }

  const headers = [
    "GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number",
    "Invoice date", "Invoice Value", "Place Of Supply",
    "Reverse Charge", "Applicable % of Tax Rate", "Invoice Type",
    "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"
  ];

  const csvRows = [headers.join(",")];
  selectedRows.forEach(r => {
    const gstin = (r.gstn || "").trim();
    const cName = `"${(r.client_name || "").replace(/"/g, '""')}"`;
    const invNo = r.invoice_no;
    const dFmt = r.date_formatted;
    const invVal = Number(r.total_amount || 0).toFixed(2);
    const taxVal = Number(r.taxable_amount || 0).toFixed(2);

    let rate = "5";
    const tv = parseFloat(taxVal) || 0;
    const iv = parseFloat(invVal) || 0;
    if (tv > 0) {
      rate = Math.round(((iv - tv) / tv) * 100).toString();
    }

    csvRows.push([
      gstin, cName, invNo, dFmt, invVal,
      "33-Tamil Nadu", "N", "", "Regular B2B", "", rate, taxVal, ""
    ].join(","));
  });

  const filename = `b2b_gst_invoices_${Date.now()}.csv`;
  const csvContent = csvRows.join("\r\n");

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      const savedPath = await invokeTauri("export_text_file", { filename, content: csvContent });
      showFloatingToast(`Saved ${selectedRows.length} invoices to: ${savedPath}`);
      return;
    } catch (e) {
      console.warn("Tauri export_text_file failed, falling back to blob", e);
    }
  }

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showFloatingToast(`Exported ${selectedRows.length} invoices to CSV!`);
}

async function exportGstJson() {
  const selectedRows = (gstSelectedInvoices.size > 0)
    ? loadedGstInvoices.filter(i => gstSelectedInvoices.has(i.invoice_no))
    : loadedGstInvoices;

  if (!selectedRows || selectedRows.length === 0) {
    showFloatingToast("No invoices found to export.", "warning", "Nothing to Export");
    return;
  }

  const yearSel = document.getElementById("gst-sel-year");
  const yearVal = yearSel ? yearSel.value : "2026-2027";
  const periodVal = document.getElementById("gst-sel-period") ? document.getElementById("gst-sel-period").value : "122026";

  // Build B2B format json
  const b2bMap = {};
  selectedRows.forEach(r => {
    const ctin = (r.gstn || "").trim();
    if (!ctin || ctin.toLowerCase() === "non gst") return;

    if (!b2bMap[ctin]) b2bMap[ctin] = [];

    const tv = Number(r.taxable_amount || 0);
    const iv = Number(r.total_amount || 0);
    let rt = 5;
    if (tv > 0) rt = Math.round(((iv - tv) / tv) * 100);

    const halfTax = ((tv * rt) / 200);

    b2bMap[ctin].push({
      inum: r.invoice_no,
      idt: r.date_formatted,
      val: iv,
      pos: "33",
      rchrg: "N",
      inv_typ: "R",
      itms: [
        {
          num: 1,
          itm_det: {
            rt: rt,
            txval: tv,
            camt: Number(halfTax.toFixed(2)),
            samt: Number(halfTax.toFixed(2)),
            csamt: 0
          }
        }
      ]
    });
  });

  const b2bList = Object.keys(b2bMap).map(ctin => ({
    ctin,
    inv: b2bMap[ctin]
  }));

  const jsonPayload = {
    gstin: "33AFJPV2666P1ZN",
    fp: periodVal,
    version: "GST3.2.4",
    hash: "hash",
    b2b: b2bList
  };

  const filename = `returns_${yearVal}_offline.json`;
  const jsonContent = JSON.stringify(jsonPayload, null, 2);

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      const savedPath = await invokeTauri("export_text_file", { filename, content: jsonContent });
      showFloatingToast(`GSTR-1 JSON saved to: ${savedPath}`);
      return;
    } catch (e) {
      console.warn("Tauri export_text_file JSON failed, falling back to blob", e);
    }
  }

  const blob = new Blob([jsonContent], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showFloatingToast(`GSTR-1 Offline JSON generated successfully!`);
}

async function viewGstInvoice(invoiceNo) {
  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      const invs = await invokeTauri("list_invoices", { search: invoiceNo, status: "", limit: 10 });
      const found = (invs || []).find(i => i.invoice_no === invoiceNo);
      if (found && typeof showInvoiceOverview === "function") {
        showInvoiceOverview(found.id);
        return;
      }
    }
    showFloatingToast(`Viewing Invoice #${invoiceNo}`);
  } catch (err) {
    console.error("View invoice error:", err);
  }
}


// ==========================================
// 8. ARTWORK DESIGNS & DESIGN ATTACH (V30 SPECIFICATION)
// ==========================================
let allPendingDesigns = [];
let pendingClientsList = [];
let currentAttachData = null; // { source_type, source_id, ref_no, date, client_name, items: [] }
let currentDesignAttachOrigin = "designs"; // "designs" | "deliveries" | "delivery_overview" | "invoices" | "invoice_overview"
let currentUploadRowIdx = null;
let selectedDesignRowIdx = null;
let isBulkModeActive = false;

function showPendingDesignsView() {
  const pView = document.getElementById("view-designs-pending");
  const aView = document.getElementById("view-designs-attach");
  if (pView) pView.style.display = "block";
  if (aView) aView.style.display = "none";
}

async function loadPendingDesignsList() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    if (isTauri) {
      const [list, clients] = await Promise.all([
        invokeTauri("list_pending_designs", { search: "", clientName: null }),
        invokeTauri("list_pending_clients")
      ]);
      allPendingDesigns = list || [];
      pendingClientsList = clients || [];
    } else {
      allPendingDesigns = (window.DB_DATA && window.DB_DATA.pending_designs) || [];
      const distinctClients = Array.from(new Set(
        allPendingDesigns
          .filter(r => (r.source_type === "Delivery" || !r.source_type) && r.client_name)
          .map(r => r.client_name.trim())
      )).sort();
      pendingClientsList = distinctClients;
    }

    // Populate client filter combobox with ONLY pending delivery clients (matching V30 line 613!)
    const selClient = document.getElementById("designs-client-filter");
    if (selClient) {
      const curVal = selClient.value || "All Clients";
      selClient.innerHTML = `<option value="All Clients">All Clients</option>` +
        pendingClientsList.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
      if (pendingClientsList.includes(curVal)) {
        selClient.value = curVal;
      } else {
        selClient.value = "All Clients";
      }
    }

    renderPendingDesignsTable();
  } catch (err) {
    console.error("Error loading pending designs:", err);
    showFloatingToast(`Error loading designs: ${err}`, "error");
  }
}

function onDesignsSearchInput(val) {
  renderPendingDesignsTable();
}

function onDesignsSearchEnter() {
  const kw = (document.getElementById("designs-search-input") ? document.getElementById("designs-search-input").value : "").trim().toLowerCase();
  if (!kw) return;
  // Jump directly to matching pending item if exact or unique match
  const matched = allPendingDesigns.find(r => (r.ref_no || "").toLowerCase() === kw || (r.ref_no || "").toLowerCase().includes(kw));
  if (matched) {
    openDesignAttachment(matched.source_type, matched.id);
  }
}

function onDesignsClientFilterChanged(val) {
  const openAllBtn = document.getElementById("designs-btn-open-all");
  if (openAllBtn) {
    if (val && val !== "All Clients") {
      openAllBtn.style.display = "inline-flex";
    } else {
      openAllBtn.style.display = "none";
    }
  }
  renderPendingDesignsTable();
}

function renderPendingDesignsTable() {
  const tbody = document.getElementById("designs-pending-table-body");
  const countEl = document.getElementById("designs-pending-count");
  if (!tbody) return;

  const kw = (document.getElementById("designs-search-input") ? document.getElementById("designs-search-input").value : "").trim().toLowerCase();
  const selClient = (document.getElementById("designs-client-filter") ? document.getElementById("designs-client-filter").value : "All Clients").trim();

  let filtered = allPendingDesigns.filter(r => {
    if (selClient && selClient !== "All Clients" && (r.client_name || "").toLowerCase() !== selClient.toLowerCase()) {
      return false;
    }
    if (kw) {
      const refMatch = (r.ref_no || "").toLowerCase().includes(kw);
      const clientMatch = (r.client_name || "").toLowerCase().includes(kw);
      if (!refMatch && !clientMatch) return false;
    }
    return true;
  });

  if (countEl) {
    countEl.textContent = `${filtered.length} pending items found`;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 24px; color: #94A3B8;">No pending artwork designs found</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((r, idx) => {
    const isDc = (r.source_type === "Delivery" || !r.source_type);
    const prefix = isDc ? "DC #" : "INV #";
    const refStr = `${prefix}${r.ref_no || r.dc_no || ''}`;
    const status = (r.design_status || 'Not Attached').trim();
    const isPartial = status === 'Partial';
    const statusColor = isPartial ? "#D97706" : "#E11D48";

    return `
      <tr style="height: 46px;">
        <td style="text-align: center; color: #64748B;">${idx + 1}</td>
        <td style="text-align: center; font-weight: 700; color: #6366F1;">${escapeHtml(refStr)}</td>
        <td style="text-align: center; color: #1E293B;">${escapeHtml(formatDeliveryDate(r.date || ''))}</td>
        <td style="text-align: left; font-weight: 500; color: #0F172A;">${escapeHtml(r.client_name || '')}</td>
        <td style="text-align: center; font-weight: 700; color: ${statusColor};">${escapeHtml(status)}</td>
        <td style="text-align: center;">
          <div style="display: inline-flex; gap: 6px; align-items: center; justify-content: center;">
            <button class="btn btn-sm design-btn-choose" onclick="openDesignAttachment('${r.source_type || 'Delivery'}', ${r.id}, 'designs')">Choose</button>
            <button class="btn btn-sm design-btn-noneed" onclick="markDesignNoNeed('${r.source_type || 'Delivery'}', ${r.id}, '${r.ref_no || r.dc_no || ''}')">No Need</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

async function markDesignNoNeed(sourceType, sourceId, refNo) {
  const ok = await showConfirmMessageBox({
    title: "Mark as Attached?",
    message: `Mark ${sourceType} #${refNo} as 'Attached' without additional artwork?`,
    confirmText: "Confirm",
    cancelText: "Cancel",
    confirmVariant: "primary",
  });
  if (!ok) {
    return;
  }
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    if (isTauri) {
      await invokeTauri("mark_design_no_need", { sourceType, sourceId });
    } else {
      const itm = allPendingDesigns.find(r => r.id === sourceId && (r.source_type === sourceType || (!r.source_type && sourceType === 'Delivery')));
      if (itm) itm.design_status = 'Attached';
    }
    showFloatingToast(`${sourceType} #${refNo} marked as 'No Need'!`);
    loadPendingDesignsList();
  } catch (err) {
    console.error("Error marking design as no need:", err);
    showFloatingToast(`Error: ${err}`, "error");
  }
}

async function openBulkDesignsForSelectedClient() {
  const selClient = (document.getElementById("designs-client-filter") ? document.getElementById("designs-client-filter").value : "").trim();
  if (!selClient || selClient === "All Clients") return;

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    let bulkGroups = [];
    if (isTauri) {
      bulkGroups = await invokeTauri("get_bulk_pending_designs", { clientName: selClient });
    } else {
      const clientDcs = allPendingDesigns.filter(r => (r.source_type === "Delivery" || !r.source_type) && (r.client_name || "").toLowerCase() === selClient.toLowerCase());
      bulkGroups = clientDcs.map(dc => {
        const items = (window.DB_DATA && window.DB_DATA.design_items_map && window.DB_DATA.design_items_map[`Delivery_${dc.id}`]) || [];
        return {
          source_type: "Delivery",
          source_id: dc.id,
          ref_no: dc.ref_no || dc.dc_no,
          date: dc.date,
          client_name: selClient,
          items: items.map(it => ({
            id: it.id,
            item_order: it.item_order || 1,
            file_name: it.file_name || "",
            details: it.details || "",
            color: it.color || 0,
            total_color: it.total_color || null,
            design_image_path: it.design_image_path || "",
            image_preview: it.design_image_path || ""
          }))
        };
      });
    }

    if (!bulkGroups || bulkGroups.length === 0) {
      showFloatingToast(`No pending deliveries found for ${selClient}.`, "info", "No Pending Deliveries");
      return;
    }

    isBulkModeActive = true;
    selectedDesignRowIdx = null;
    currentDesignAttachOrigin = "designs";
    currentAttachData = {
      is_bulk: true,
      client_name: selClient,
      groups: bulkGroups
    };

    const titleEl = document.getElementById("designs-attach-title");
    if (titleEl) {
      titleEl.textContent = `Delivery # BULK | ${selClient} |`;
    }
    const backBtn = document.getElementById("designs-attach-back-btn");
    if (backBtn) {
      backBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: -2px; margin-right: 4px;"><polyline points="15 18 9 12 15 6"></polyline></svg>Back to Pending`;
    }

    renderBulkDesignAttachTable();

    document.getElementById("view-designs-pending").style.display = "none";
    document.getElementById("view-designs-attach").style.display = "block";
  } catch (err) {
    console.error("Bulk pending error:", err);
    showFloatingToast(`Error: ${err}`, "error");
  }
}

async function openDesignAttachment(sourceType, sourceId, origin = "designs") {
  isBulkModeActive = false;
  selectedDesignRowIdx = null;
  currentDesignAttachOrigin = origin;

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    let data = null;
    if (isTauri) {
      data = await invokeTauri("get_design_attachment_data", { sourceType, sourceId });
    } else {
      const key = `${sourceType}_${sourceId}`;
      const items = (window.DB_DATA && window.DB_DATA.design_items_map && window.DB_DATA.design_items_map[key]) || [];
      const parent = allPendingDesigns.find(r => r.id === sourceId && (r.source_type === sourceType || (!r.source_type && sourceType === 'Delivery')));
      data = {
        source_type: sourceType,
        source_id: sourceId,
        ref_no: parent ? (parent.ref_no || parent.dc_no) : String(sourceId),
        date: parent ? parent.date : "",
        client_name: parent ? parent.client_name : "",
        items: items.map(it => ({
          id: it.id,
          item_order: it.item_order || 1,
          file_name: it.file_name || "",
          details: it.details || "",
          color: it.color || 0,
          total_color: it.total_color || null,
          design_image_path: it.design_image_path || "",
          image_preview: it.design_image_path || ""
        }))
      };
    }

    currentAttachData = data;

    const titleEl = document.getElementById("designs-attach-title");
    if (titleEl) {
      titleEl.textContent = `${sourceType} # ${data.ref_no} | ${data.client_name} |`;
    }

    const backBtn = document.getElementById("designs-attach-back-btn");
    if (backBtn) {
      if (origin === "delivery_overview") {
        backBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: -2px; margin-right: 4px;"><polyline points="15 18 9 12 15 6"></polyline></svg>Back to Delivery Overview`;
      } else if (origin === "invoice_overview") {
        backBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: -2px; margin-right: 4px;"><polyline points="15 18 9 12 15 6"></polyline></svg>Back to Invoice Overview`;
      } else if (origin === "deliveries") {
        backBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: -2px; margin-right: 4px;"><polyline points="15 18 9 12 15 6"></polyline></svg>Back to Deliveries`;
      } else if (origin === "invoices") {
        backBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: -2px; margin-right: 4px;"><polyline points="15 18 9 12 15 6"></polyline></svg>Back to Invoices`;
      } else {
        backBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: -2px; margin-right: 4px;"><polyline points="15 18 9 12 15 6"></polyline></svg>Back to Pending`;
      }
    }

    renderDesignAttachTable();

    // Switch straight to attach screen without briefly opening Pending Artworks list
    const pendingV = document.getElementById("view-designs-pending");
    const attachV = document.getElementById("view-designs-attach");
    if (pendingV) pendingV.style.display = "none";
    if (attachV) attachV.style.display = "block";

    disableAllAutocomplete();
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === "designs");
    });
    document.querySelectorAll(".tab-pane").forEach((pane) => {
      pane.classList.toggle("active", pane.id === "tab-designs");
    });
  } catch (err) {
    console.error("Open design error:", err);
    showFloatingToast(`Error: ${err}`, "error");
  }
}

function backFromDesignAttach() {
  selectedDesignRowIdx = null;
  showPendingDesignsView();
  if (currentDesignAttachOrigin === "delivery_overview") {
    const savedId = currentOverviewDcId || (currentAttachData && currentAttachData.source_id);
    document.querySelectorAll(".nav-item").forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === "deliveries"));
    document.querySelectorAll(".tab-pane").forEach((pane) => pane.classList.toggle("active", pane.id === "tab-deliveries"));
    if (savedId && typeof showDeliveryOverview === "function") {
      showDeliveryOverview(savedId);
    }
  } else if (currentDesignAttachOrigin === "invoice_overview") {
    const savedId = currentOverviewInvId || (currentAttachData && currentAttachData.source_id);
    document.querySelectorAll(".nav-item").forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === "invoices"));
    document.querySelectorAll(".tab-pane").forEach((pane) => pane.classList.toggle("active", pane.id === "tab-invoices"));
    if (savedId && typeof showInvoiceOverview === "function") {
      showInvoiceOverview(savedId);
    }
  } else if (currentDesignAttachOrigin === "deliveries") {
    switchTab("deliveries");
  } else if (currentDesignAttachOrigin === "invoices") {
    switchTab("invoices");
  } else {
    loadPendingDesignsList();
  }
}

function renderDesignAttachTable() {
  const tbody = document.getElementById("designs-attach-table-body");
  if (!tbody || !currentAttachData) return;

  const items = currentAttachData.items || [];
  if (items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; padding: 24px; color: #94A3B8;">No items found in this ${currentAttachData.source_type}</td></tr>`;
    return;
  }

  tbody.innerHTML = items.map((it, idx) => {
    const hasImage = !!(it.image_preview || it.design_image_path);
    const imgSrc = it.image_preview || it.design_image_path || "";
    const rowDate = idx === 0 ? formatDeliveryDate(currentAttachData.date || "") : "";

    return `
      <tr class="design-item-row" data-row-idx="${idx}" ondragover="onDesignDragOver(event)" ondrop="onDesignDrop(event, ${idx})">
        <td style="text-align: center; color: #64748B;">${idx + 1}</td>
        <td style="text-align: center; color: #1E293B;">${escapeHtml(rowDate)}</td>
        <td style="font-weight: 700; color: #0F172A;">${escapeHtml(it.file_name || '—')}</td>
        <td style="color: #334155;">${escapeHtml(it.details || '—')}</td>
        <td style="text-align: center; color: #0F172A;">${it.color || ''}</td>
        <td style="text-align: center;">
          <input type="text" class="design-tot-color-input" value="${it.total_color !== null && it.total_color !== undefined ? it.total_color : ''}" oninput="onTotalColorChange(${idx}, this.value)">
        </td>
        <td style="text-align: center; cursor: pointer;" onclick="if(!event.target.closest('.design-preview-container')) selectDesignPreviewRow(${idx})">
          ${hasImage ? `
            <div class="design-preview-container" title="Click to enlarge" onclick="showPopupEnlargeImage('${imgSrc}', '${escapeHtml(it.file_name)}')">
              <img src="${imgSrc}" class="design-preview-img" alt="Artwork" onerror="this.onerror=null; this.parentElement.innerHTML='<span style=\\'font-size:10px; color:#94A3B8;\\'>Image missing</span>';">
            </div>
          ` : `
            <div class="design-dropzone ${selectedDesignRowIdx === idx ? 'selected' : ''}" tabindex="0" onclick="event.stopPropagation(); selectDesignPreviewRow(${idx})" title="Click to select, then press Ctrl+V to paste or drop an image">
              <span>${selectedDesignRowIdx === idx ? 'Selected (Ctrl+V) /<br>Drop Image' : 'Paste (Ctrl+V) /<br>Drop Image'}</span>
            </div>
          `}
        </td>
        <td style="text-align: center;">
          <button type="button" class="design-btn-icon-upload" title="Upload Image" onclick="triggerRowUpload(${idx})">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          </button>
        </td>
        <td style="text-align: center;">
          <button type="button" class="design-btn-icon-clear" title="Clear Image" onclick="clearRowDesignImage(${idx})">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function renderBulkDesignAttachTable() {
  const tbody = document.getElementById("designs-attach-table-body");
  if (!tbody || !currentAttachData || !currentAttachData.groups) return;

  let html = "";
  let globalRowIdx = 0;
  currentAttachData.flatItems = [];

  currentAttachData.groups.forEach((grp) => {
    html += `
      <tr class="design-bulk-subheading-row">
        <td colspan="9" style="background-color: #F1F5F9; font-weight: 700; color: #0F172A; padding: 6px 14px;">
          DELIVERY #${escapeHtml(grp.ref_no)}
        </td>
      </tr>
    `;

    grp.items.forEach((it, localIdx) => {
      const currentIdx = globalRowIdx;
      it.bulkSourceId = grp.source_id;
      it.bulkRefNo = grp.ref_no;
      currentAttachData.flatItems.push(it);

      const hasImage = !!(it.image_preview || it.design_image_path);
      const imgSrc = it.image_preview || it.design_image_path || "";
      const rowDate = localIdx === 0 ? (grp.date || "") : "";

      html += `
        <tr class="design-item-row" data-row-idx="${currentIdx}" ondragover="onDesignDragOver(event)" ondrop="onDesignDrop(event, ${currentIdx})">
          <td style="text-align: center; color: #64748B;">${localIdx + 1}</td>
          <td style="text-align: center; color: #1E293B;">${escapeHtml(rowDate)}</td>
          <td style="font-weight: 700; color: #0F172A;">${escapeHtml(it.file_name || '—')}</td>
          <td style="color: #334155;">${escapeHtml(it.details || '—')}</td>
          <td style="text-align: center; color: #0F172A;">${it.color || ''}</td>
          <td style="text-align: center;">
            <input type="text" class="design-tot-color-input" value="${it.total_color !== null && it.total_color !== undefined ? it.total_color : ''}" oninput="onBulkTotalColorChange(${currentIdx}, this.value)">
          </td>
          <td style="text-align: center; cursor: pointer;" onclick="if(!event.target.closest('.design-preview-container')) selectDesignPreviewRow(${currentIdx})">
            ${hasImage ? `
              <div class="design-preview-container" title="Click to enlarge" onclick="showPopupEnlargeImage('${imgSrc}', '${escapeHtml(it.file_name)}')">
                <img src="${imgSrc}" class="design-preview-img" alt="Artwork" onerror="this.onerror=null; this.parentElement.innerHTML='<span style=\\'font-size:10px; color:#94A3B8;\\'>Image missing</span>';">
              </div>
            ` : `
              <div class="design-dropzone ${selectedDesignRowIdx === currentIdx ? 'selected' : ''}" tabindex="0" onclick="event.stopPropagation(); selectDesignPreviewRow(${currentIdx})" title="Click to select, then press Ctrl+V to paste or drop an image">
                <span>${selectedDesignRowIdx === currentIdx ? 'Selected (Ctrl+V) /<br>Drop Image' : 'Paste (Ctrl+V) /<br>Drop Image'}</span>
              </div>
            `}
          </td>
          <td style="text-align: center;">
            <button type="button" class="design-btn-icon-upload" title="Upload Image" onclick="triggerRowUpload(${currentIdx})">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
            </button>
          </td>
          <td style="text-align: center;">
            <button type="button" class="design-btn-icon-clear" title="Clear Image" onclick="clearRowDesignImage(${currentIdx})">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
            </button>
          </td>
        </tr>
      `;
      globalRowIdx++;
    });
  });

  tbody.innerHTML = html;
}

function onTotalColorChange(idx, val) {
  if (!currentAttachData || !currentAttachData.items || !currentAttachData.items[idx]) return;
  const num = parseInt(val.trim(), 10);
  currentAttachData.items[idx].total_color = isNaN(num) ? null : num;
}

function onBulkTotalColorChange(idx, val) {
  if (!currentAttachData || !currentAttachData.flatItems || !currentAttachData.flatItems[idx]) return;
  const num = parseInt(val.trim(), 10);
  currentAttachData.flatItems[idx].total_color = isNaN(num) ? null : num;
}

function selectDesignPreviewRow(rowIdx) {
  selectedDesignRowIdx = rowIdx;
  const tbody = document.getElementById("designs-attach-table-body");
  if (!tbody) return;
  tbody.querySelectorAll("tr.design-item-row").forEach((tr) => {
    const idx = parseInt(tr.getAttribute("data-row-idx"), 10);
    const isSel = idx === rowIdx;
    tr.classList.toggle("selected", isSel);
    const dz = tr.querySelector(".design-dropzone");
    if (dz) {
      dz.classList.toggle("selected", isSel);
      const span = dz.querySelector("span");
      if (span) {
        span.innerHTML = isSel ? "Selected (Ctrl+V) /<br>Drop Image" : "Paste (Ctrl+V) /<br>Drop Image";
      }
      if (isSel) dz.focus({ preventScroll: true });
    }
  });
}

function triggerRowUpload(rowIdx) {
  currentUploadRowIdx = rowIdx;
  const fileInput = document.getElementById("design-single-file-input");
  if (fileInput) {
    fileInput.value = "";
    fileInput.click();
  }
}

function onDesignSingleFileSelected(event) {
  const file = event.target.files && event.target.files[0];
  if (!file || currentUploadRowIdx === null) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const dataUrl = e.target.result;
    applyImageToRow(currentUploadRowIdx, dataUrl);
  };
  reader.readAsDataURL(file);
}

function clearRowDesignImage(rowIdx) {
  const items = isBulkModeActive ? currentAttachData.flatItems : currentAttachData.items;
  if (!items || !items[rowIdx]) return;
  items[rowIdx].image_preview = "";
  items[rowIdx].image_data = "";
  items[rowIdx].clear_image = true;
  selectedDesignRowIdx = rowIdx;
  if (isBulkModeActive) {
    renderBulkDesignAttachTable();
  } else {
    renderDesignAttachTable();
  }
  selectDesignPreviewRow(rowIdx);
}

function convertToWebP(dataUrl, callback) {
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
    callback(dataUrl);
    return;
  }
  const img = new Image();
  img.onload = function () {
    try {
      let w = img.naturalWidth || img.width || 800;
      let h = img.naturalHeight || img.height || 600;
      const maxDim = 800;
      if (w > maxDim || h > maxDim) {
        if (w >= h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      const cvs = document.createElement("canvas");
      cvs.width = w;
      cvs.height = h;
      const ctx = cvs.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);
      const webpUrl = cvs.toDataURL("image/webp", 0.80);
      callback(webpUrl);
    } catch (e) {
      callback(dataUrl);
    }
  };
  img.onerror = function () {
    callback(dataUrl);
  };
  img.src = dataUrl;
}

function applyImageToRow(rowIdx, dataUrl) {
  const items = isBulkModeActive ? currentAttachData.flatItems : currentAttachData.items;
  if (!items || !items[rowIdx]) return;

  convertToWebP(dataUrl, (webpData) => {
    items[rowIdx].image_preview = webpData;
    items[rowIdx].image_data = webpData;
    items[rowIdx].clear_image = false;

    if (isBulkModeActive) {
      renderBulkDesignAttachTable();
    } else {
      renderDesignAttachTable();
    }
  });
}

function onDesignDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = e.currentTarget.querySelector(".design-dropzone");
  if (dz) dz.classList.add("drag-over");
}

function onDesignDrop(e, rowIdx) {
  e.preventDefault();
  e.stopPropagation();
  const dz = e.currentTarget.querySelector(".design-dropzone");
  if (dz) dz.classList.remove("drag-over");

  const files = e.dataTransfer.files;
  if (files && files.length > 0) {
    const file = files[0];
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = function (evt) {
        applyImageToRow(rowIdx, evt.target.result);
      };
      reader.readAsDataURL(file);
    }
  }
}

function extractClipboardImageBlob(clipboardData) {
  if (!clipboardData) return null;
  const items = clipboardData.items;
  if (items) {
    for (let i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf("image") !== -1) {
        const blob = items[i].getAsFile();
        if (blob) return blob;
      }
    }
  }
  const files = clipboardData.files;
  if (files) {
    for (let i = 0; i < files.length; i++) {
      if (files[i].type && files[i].type.startsWith("image/")) {
        return files[i];
      }
    }
  }
  return null;
}

// Global Ctrl+V listener for Item Artwork Thumbnail modal and Designs Attach selected preview cell
document.addEventListener("paste", function (e) {
  const itemArtModal = document.getElementById("modal-item-artwork-attach");
  if (itemArtModal && itemArtModal.style.display !== "none" && activeItemArtworkRow) {
    const blob = extractClipboardImageBlob(e.clipboardData);
    if (blob) {
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = function (evt) {
        applyItemArtworkToActiveRow(evt.target.result, blob.name || "Pasted Artwork");
      };
      reader.readAsDataURL(blob);
    }
    return;
  }

  const attachView = document.getElementById("view-designs-attach");
  if (!attachView || attachView.style.display === "none") return;

  const blob = extractClipboardImageBlob(e.clipboardData);
  if (!blob) return;

  e.preventDefault();
  const reader = new FileReader();
  reader.onload = function (evt) {
    let targetRow = null;
    if (selectedDesignRowIdx !== null) {
      targetRow = document.querySelector(`#designs-attach-table tr.design-item-row[data-row-idx="${selectedDesignRowIdx}"]`);
    }
    if (!targetRow) {
      targetRow = document.querySelector("#designs-attach-table tr.design-item-row:hover") ||
        document.querySelector("#designs-attach-table tr.design-item-row");
    }
    if (targetRow) {
      const rowIdx = parseInt(targetRow.getAttribute("data-row-idx"), 10);
      if (!isNaN(rowIdx)) {
        applyImageToRow(rowIdx, evt.target.result);
        showFloatingToast("Artwork image pasted successfully!");
      }
    }
  };
  reader.readAsDataURL(blob);
});

// Calculate Colors Logic (replicating legacy designs.py)
function calculateDesignColors() {
  const items = isBulkModeActive ? currentAttachData.flatItems : currentAttachData.items;
  if (!items || items.length === 0) return;

  // Clear total colors first
  items.forEach(it => it.total_color = null);

  let groupStartIdx = -1;
  let currentSum = 0;

  for (let i = 0; i < items.length; i++) {
    const fn = (items[i].file_name || "").trim();
    const dt = (items[i].details || "").trim();
    const colVal = parseInt(items[i].color || 0, 10) || 0;

    if (groupStartIdx === -1 || fn !== "" || dt !== "") {
      if (groupStartIdx !== -1) {
        items[groupStartIdx].total_color = currentSum;
      }
      groupStartIdx = i;
      currentSum = colVal;
    } else {
      currentSum += colVal;
    }
  }

  if (groupStartIdx !== -1) {
    items[groupStartIdx].total_color = currentSum;
  }

  if (isBulkModeActive) {
    renderBulkDesignAttachTable();
  } else {
    renderDesignAttachTable();
  }

  showFloatingToast("Total colors successfully calculated.");
}

// Bulk Upload & Auto-Match Logic (V30 algorithm)
function triggerBulkDesignUpload() {
  const fileInput = document.getElementById("design-bulk-file-input");
  if (fileInput) {
    fileInput.value = "";
    fileInput.click();
  }
}

async function onDesignBulkFilesSelected(event) {
  const files = Array.from(event.target.files || []);
  if (files.length === 0) return;

  const items = isBulkModeActive ? currentAttachData.flatItems : currentAttachData.items;
  if (!items || items.length === 0) return;

  let matchedCount = 0;
  const availableIndices = [];
  for (let i = 0; i < items.length; i++) {
    if (!items[i].image_preview && !items[i].design_image_path) {
      availableIndices.push(i);
    }
  }

  const frontAliases = ['f', 'fr', 'fro', 'frn', 'front', '1'];
  const backAliases = ['b', 'bk', 'bac', 'bck', 'back', '2'];

  for (const file of files) {
    const baseImgName = file.name.replace(/\.[^/.]+$/, "").toLowerCase();
    const imgFlat = baseImgName.replace(/[\W_]+/g, "");
    const imgTokens = baseImgName.match(/[a-z0-9]+/g) || [];

    let bestRowIdx = -1;
    let bestScore = 0;

    for (const rIdx of availableIndices) {
      const it = items[rIdx];
      const rFn = (it.file_name || "").toLowerCase();
      const rDt = (it.details || "").toLowerCase();

      const fnFlat = rFn.replace(/[\W_]+/g, "");
      const dtFlat = rDt.replace(/[\W_]+/g, "");

      let score = 0;
      if (fnFlat && imgFlat.includes(fnFlat)) {
        score += 50;
      } else {
        const fnTokens = rFn.match(/[a-z0-9]+/g) || [];
        if (fnTokens.length > 0) {
          const matched = fnTokens.filter(t => imgTokens.some(it => it.includes(t) || t.includes(it)));
          if (matched.length === fnTokens.length) {
            score += 45;
          }
        }
      }

      if (score > 0 && dtFlat) {
        const isFront = frontAliases.some(k => dtFlat.startsWith(k));
        const isBack = backAliases.some(k => dtFlat.startsWith(k));

        if (imgTokens.includes(dtFlat)) {
          score += 50;
        } else if (isFront && imgTokens.some(t => frontAliases.includes(t))) {
          score += 45;
        } else if (isBack && imgTokens.some(t => backAliases.includes(t))) {
          score += 45;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestRowIdx = rIdx;
      }
    }

    if (bestScore > 0 && bestRowIdx !== -1) {
      // Read file and apply
      const reader = new FileReader();
      const capturedRow = bestRowIdx;
      reader.onload = function (evt) {
        applyImageToRow(capturedRow, evt.target.result);
      };
      reader.readAsDataURL(file);

      matchedCount++;
      const pos = availableIndices.indexOf(bestRowIdx);
      if (pos > -1) availableIndices.splice(pos, 1);
    }
  }

  showFloatingToast(`Bulk Upload: Matched and assigned ${matchedCount} images!`);
}

// Save Current Design Attachment to Database & Disk
async function saveCurrentDesignAttachment() {
  if (!currentAttachData) return;

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));

  try {
    if (isBulkModeActive) {
      // Save each group
      if (isTauri) {
        for (const grp of currentAttachData.groups) {
          const itemsPayload = grp.items.map(it => ({
            id: parseInt(it.id, 10) || 0,
            file_name: String(it.file_name || ""),
            details: String(it.details || ""),
            total_color: (it.total_color !== undefined && it.total_color !== null && String(it.total_color).trim() !== "") ? (parseInt(it.total_color, 10) || null) : null,
            image_data: it.image_data || it.design_image_path || null,
            clear_image: Boolean(it.clear_image)
          }));
          await invokeTauri("save_design_details", {
            input: {
              source_type: "Delivery",
              source_id: parseInt(grp.source_id, 10) || 0,
              ref_no: String(grp.ref_no || ""),
              client_name: String(currentAttachData.client_name || ""),
              items: itemsPayload
            }
          });
        }
      }
    } else {
      const itemsPayload = currentAttachData.items.map(it => ({
        id: parseInt(it.id, 10) || 0,
        file_name: String(it.file_name || ""),
        details: String(it.details || ""),
        total_color: (it.total_color !== undefined && it.total_color !== null && String(it.total_color).trim() !== "") ? (parseInt(it.total_color, 10) || null) : null,
        image_data: it.image_data || it.design_image_path || null,
        clear_image: Boolean(it.clear_image)
      }));

      if (isTauri) {
        await invokeTauri("save_design_details", {
          input: {
            source_type: String(currentAttachData.source_type || "Delivery"),
            source_id: parseInt(currentAttachData.source_id, 10) || 0,
            ref_no: String(currentAttachData.ref_no || ""),
            client_name: String(currentAttachData.client_name || ""),
            items: itemsPayload
          }
        });
      } else {
        // Fallback update in window.DB_DATA
        const key = `${currentAttachData.source_type}_${currentAttachData.source_id}`;
        if (window.DB_DATA && window.DB_DATA.design_items_map) {
          window.DB_DATA.design_items_map[key] = currentAttachData.items;
        }
        const pItem = allPendingDesigns.find(r => r.id === currentAttachData.source_id);
        if (pItem) pItem.design_status = "Attached";
      }
    }

    if (currentAttachData) {
      const sid = currentAttachData.source_id;
      const ref = currentAttachData.ref_no;
      if (typeof allPendingDesigns !== "undefined" && Array.isArray(allPendingDesigns)) {
        allPendingDesigns = allPendingDesigns.filter(d => String(d.id) !== String(sid) && String(d.ref_no) !== String(ref));
      }
      if (window.DB_DATA && Array.isArray(window.DB_DATA.deliveries)) {
        const d = window.DB_DATA.deliveries.find(x => String(x.id) === String(sid) || String(x.dc_no) === String(ref));
        if (d) d.design_status = "Attached";
      }
      if (typeof dcLoadedList !== "undefined" && Array.isArray(dcLoadedList)) {
        const d = dcLoadedList.find(x => String(x.id) === String(sid) || String(x.dc_no) === String(ref));
        if (d) d.design_status = "Attached";
        renderDeliveriesTable(dcLoadedList);
      }
      if (window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
        const inv = window.DB_DATA.invoices.find(x => String(x.id) === String(sid) || String(x.invoice_no) === String(ref));
        if (inv) inv.design_status = "Attached";
      }
      if (typeof invLoadedList !== "undefined" && Array.isArray(invLoadedList)) {
        const inv = invLoadedList.find(x => String(x.id) === String(sid) || String(x.invoice_no) === String(ref));
        if (inv) inv.design_status = "Attached";
        renderInvoicesTable(invLoadedList);
      }
    }

    showFloatingToast("All loaded artwork designs saved successfully.", "success", "Designs Attached");
    backFromDesignAttach();
    loadChallansList();
    loadInvoicesList();
    loadPendingDesignsList();
  } catch (err) {
    console.error("Save design error:", err);
    showFloatingToast(`Failed to save designs: ${err}`, "error");
  }
}

// Modal Enlarge Preview
function showPopupEnlargeImage(src, title) {
  if (!src) return;
  const modal = document.getElementById("modal-design-enlarge-preview");
  const img = document.getElementById("modal-design-preview-img");
  const titleEl = document.getElementById("modal-design-preview-title");
  if (img) img.src = src;
  if (titleEl) titleEl.textContent = title ? `Artwork Proof: ${title}` : "Artwork Proof Preview";
  if (modal) modal.style.display = "flex";
}

function closeDesignEnlargeModal() {
  const modal = document.getElementById("modal-design-enlarge-preview");
  if (modal) modal.style.display = "none";
}

// ==========================================
// 9. DESIGN GALLERY (All Artwork Thumbnails - 9 per row)
// ==========================================
let designGalleryPage = 1;
const DESIGN_GALLERY_PAGE_SIZE = 45; // 5 rows x 9 thumbnails per row
let designGalleryTotalCount = 0;
let designGalleryCurrentItems = [];
let designGalleryRenderToken = 0;
let designGallerySearchTimer = null;

function onDesignGallerySearchInput() {
  if (designGallerySearchTimer) clearTimeout(designGallerySearchTimer);
  designGallerySearchTimer = setTimeout(() => {
    loadDesignGalleryView(1);
  }, 220);
}

function onDesignGalleryFilterChanged() {
  loadDesignGalleryView(1);
}

function designGalleryPrevPage() {
  if (designGalleryPage > 1) {
    loadDesignGalleryView(designGalleryPage - 1);
  }
}

function designGalleryNextPage() {
  const totalPages = Math.max(1, Math.ceil(designGalleryTotalCount / DESIGN_GALLERY_PAGE_SIZE));
  if (designGalleryPage < totalPages) {
    loadDesignGalleryView(designGalleryPage + 1);
  }
}

function openDesignGalleryItem(idx) {
  if (!designGalleryCurrentItems || !designGalleryCurrentItems[idx]) return;
  openGsArtworkDetails(designGalleryCurrentItems[idx]);
}

async function loadDesignGalleryView(targetPage) {
  const grid = document.getElementById("design-gallery-grid");
  if (!grid) return;

  if (typeof targetPage === "number" && targetPage >= 1) {
    designGalleryPage = targetPage;
  }

  const search = (document.getElementById("design-gallery-search")?.value || "").trim();
  const clientFilter = (document.getElementById("design-gallery-client-filter")?.value || "").trim();
  const sourceFilter = (document.getElementById("design-gallery-source-filter")?.value || "").trim();

  grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 60px 0; color: #94A3B8;">Loading design thumbnails...</div>`;

  try {
    let res = { items: [], total_count: 0, page: 1, page_size: DESIGN_GALLERY_PAGE_SIZE, clients: [] };
    if (window.__TAURI__) {
      res = await invokeTauri("list_all_design_gallery", {
        search,
        clientName: clientFilter,
        sourceType: sourceFilter,
        page: designGalleryPage,
        pageSize: DESIGN_GALLERY_PAGE_SIZE
      });
    }

    designGalleryCurrentItems = Array.isArray(res.items) ? res.items : [];
    designGalleryTotalCount = res.total_count || 0;
    designGalleryPage = res.page || 1;

    // Populate client filter dropdown once or preserve selected client
    const clientSel = document.getElementById("design-gallery-client-filter");
    if (clientSel && Array.isArray(res.clients)) {
      const prevVal = clientSel.value;
      const opts = ['<option value="">All Clients</option>'];
      res.clients.forEach(c => {
        opts.push(`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`);
      });
      clientSel.innerHTML = opts.join("");
      clientSel.value = prevVal;
    }

    const countEl = document.getElementById("design-gallery-count");
    if (countEl) countEl.textContent = `${designGalleryTotalCount} Designs`;

    const totalPages = Math.max(1, Math.ceil(designGalleryTotalCount / DESIGN_GALLERY_PAGE_SIZE));
    const pageInfoEl = document.getElementById("design-gallery-page-info");
    if (pageInfoEl) pageInfoEl.textContent = `Page ${designGalleryPage} of ${totalPages}`;

    const prevBtn = document.getElementById("design-gallery-prev");
    const nextBtn = document.getElementById("design-gallery-next");
    if (prevBtn) prevBtn.disabled = designGalleryPage <= 1;
    if (nextBtn) nextBtn.disabled = designGalleryPage >= totalPages;

    renderDesignGalleryGrid(designGalleryCurrentItems);
  } catch (err) {
    console.error("Design gallery load error:", err);
    grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 60px 0; color: #EF4444;">Failed to load designs: ${escapeHtml(String(err))}</div>`;
  }
}

/**
 * Asynchronously resolves and binds thumbnail images in small batches for card grids.
 * @param {Array} items
 * @param {string} imgPrefix
 * @param {string} phPrefix
 * @param {Function} isTokenValid
 * @param {number} batchSize
 */
async function loadDesignThumbnailsBatch(items, imgPrefix, phPrefix, isTokenValid, batchSize = 9) {
  const loadThumb = async (d, idx) => {
    if (!isTokenValid()) return;
    const imgEl = document.getElementById(`${imgPrefix}${idx}`);
    const phEl = document.getElementById(`${phPrefix}${idx}`);
    if (!imgEl || !phEl) return;

    const applySrc = (srcUrl) => {
      if (!isTokenValid()) return;
      imgEl.onerror = () => {
        if (!isTokenValid()) return;
        imgEl.style.display = "none";
        phEl.style.display = "flex";
      };
      imgEl.onload = () => {
        if (!isTokenValid()) return;
        imgEl.style.display = "block";
        phEl.style.display = "none";
      };
      imgEl.src = srcUrl;
    };

    if (d.image_preview) {
      applySrc(d.image_preview);
      return;
    }
    const p = (d.design_image_path || "").trim();
    if (!p) return;

    if (p.startsWith("data:")) {
      applySrc(p);
    } else if (window.__TAURI__) {
      try {
        const b64 = await invokeTauri("get_image_base64", { path: p });
        if (!isTokenValid()) return;
        if (b64) {
          d.image_preview = b64.startsWith("data:") ? b64 : `data:image/jpeg;base64,${b64}`;
          applySrc(d.image_preview);
        } else {
          applySrc(getAssetUrl(p));
        }
      } catch (_) {
        if (isTokenValid()) applySrc(getAssetUrl(p));
      }
    } else {
      applySrc(getAssetUrl(p));
    }
  };

  for (let i = 0; i < items.length; i += batchSize) {
    if (!isTokenValid()) return;
    await Promise.all(
      items.slice(i, i + batchSize).map((d, offset) => loadThumb(d, i + offset))
    );
  }
}

function renderDesignGalleryGrid(items) {
  const grid = document.getElementById("design-gallery-grid");
  if (!grid) return;

  if (!items || !items.length) {
    grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 80px 0; color: #94A3B8; font-size: 14px;">No design thumbnails found.</div>`;
    return;
  }

  grid.innerHTML = items.map((d, idx) => {
    const refLabel = d.invoice_no ? `INV #${escapeHtml(d.invoice_no)}` : (d.dc_no ? `DC #${escapeHtml(d.dc_no)}` : "");
    const imgSrc = d.image_preview || (d.design_image_path && d.design_image_path.startsWith("data:") ? d.design_image_path : "");
    const hasImg = !!imgSrc;
    return `
      <div class="design-gallery-card" onclick="openDesignGalleryItem(${idx})">
        <div class="gs-art-thumb-wrap">
          <img id="dg-art-img-${idx}" class="gs-art-thumb-img" src="${imgSrc}" alt="${escapeHtml(d.file_name)}" style="display:${hasImg ? "block" : "none"};">
          <div id="dg-art-ph-${idx}" style="font-size:11px; color:#94A3B8; display:${hasImg ? "none" : "flex"}; align-items:center; justify-content:center; width:100%; height:100%;">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#CBD5E1" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
          </div>
        </div>
        <div class="gs-art-card-title" title="${escapeHtml(d.file_name)}">${escapeHtml(d.file_name)}</div>
        <div class="gs-art-card-client" title="${escapeHtml(d.client_name)}">${escapeHtml(d.client_name)}</div>
        <div class="gs-art-card-ref">${refLabel}</div>
      </div>
    `;
  }).join("");

  const scrollEl = document.getElementById("design-gallery-scroll");
  if (scrollEl) scrollEl.scrollTop = 0;

  const myToken = ++designGalleryRenderToken;
  loadDesignThumbnailsBatch(items, "dg-art-img-", "dg-art-ph-", () => myToken === designGalleryRenderToken, 9);
}

// ==========================================
// 10. RATE MASTER & PRICING GROUPS CONTROLLER
// ==========================================
let loadedPriceGroups = [];
let selectedPriceGroupId = null;
let selectedPriceGroupName = "";
let currentGroupPrices = [];
let cachedProductFormats = [];
let editingPriceGroupId = null;

async function loadPriceMasterView() {
  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      const [groups, fmts] = await Promise.all([
        invokeTauri("list_price_groups"),
        invokeTauri("list_formats")
      ]);
      loadedPriceGroups = groups || [];
      cachedProductFormats = fmts || [];
    } else {
      loadedPriceGroups = (window.DB_DATA && window.DB_DATA.price_groups) || [
        { id: 1, name: "Default", client_count: 10, format_count: 10 },
        { id: 2, name: "AZ", client_count: 3, format_count: 10 }
      ];
      cachedProductFormats = (window.DB_DATA && window.DB_DATA.formats) || [];
    }

    renderPriceGroupsList(loadedPriceGroups);

    // Default or restore selected group
    if (!selectedPriceGroupId && loadedPriceGroups.length > 0) {
      selectedPriceGroupId = loadedPriceGroups[0].id;
    } else if (selectedPriceGroupId && !loadedPriceGroups.some(g => g.id === selectedPriceGroupId)) {
      selectedPriceGroupId = loadedPriceGroups.length > 0 ? loadedPriceGroups[0].id : null;
    }

    if (selectedPriceGroupId) {
      selectPriceGroup(selectedPriceGroupId);
    }
  } catch (err) {
    console.error("Error loading price master view:", err);
  }
}

let isPriceGroupEditing = false;

function renderPriceGroupsList(groups) {
  const container = document.getElementById("price-groups-list");
  if (!container) return;

  if (!groups || groups.length === 0) {
    container.innerHTML = `<div style="color: #94A3B8; font-size: 13px; font-style: italic; padding: 14px; text-align: center;">No price groups found.</div>`;
    return;
  }

  container.innerHTML = groups.map((g) => {
    const isActive = g.id === selectedPriceGroupId;
    const initial = (g.name || "P").trim().charAt(0).toUpperCase();
    const fmtCnt = g.format_count !== undefined ? g.format_count : 10;
    const cliCnt = g.client_count !== undefined ? g.client_count : 0;

    return `
      <div class="price-group-item ${isActive ? 'active' : ''}" data-group-id="${g.id}" onclick="selectPriceGroup(${g.id})">
        <div class="price-group-avatar">${initial}</div>
        <div class="price-group-info">
          <div class="price-group-name" title="${escapeHtml(g.name)}">${escapeHtml(g.name)}</div>
          <div class="price-group-sub">${fmtCnt} formats · ${cliCnt} clients</div>
        </div>
      </div>
    `;
  }).join("");
}

function onPriceGroupSearchChanged(query) {
  const q = (query || "").trim().toLowerCase();
  const items = document.querySelectorAll(".price-group-item");
  items.forEach(el => {
    const nameEl = el.querySelector(".price-group-name");
    const name = nameEl ? nameEl.textContent.toLowerCase() : "";
    el.style.display = name.includes(q) ? "flex" : "none";
  });
}

function togglePriceGroupMenu(e) {
  if (e) e.stopPropagation();
}

function closeAllPriceGroupMenus() {
  document.querySelectorAll(".price-group-dropdown").forEach(dd => dd.classList.remove("open"));
}
document.addEventListener("click", closeAllPriceGroupMenus);

async function selectPriceGroup(groupId) {
  selectedPriceGroupId = groupId;
  isPriceGroupEditing = false;
  const editBtn = document.getElementById("btn-price-edit-toggle");
  const editLbl = document.getElementById("lbl-price-edit-btn");
  if (editBtn) editBtn.classList.remove("active");
  if (editLbl) editLbl.textContent = "Edit";

  // Update left-side active class
  document.querySelectorAll(".price-group-item").forEach(item => {
    const gid = parseInt(item.dataset.groupId, 10);
    item.classList.toggle("active", gid === groupId);
  });

  const grp = loadedPriceGroups.find(g => g.id === groupId);
  selectedPriceGroupName = grp ? grp.name : "";

  // Update right-side header
  const titleEl = document.getElementById("price-selected-group-title");
  const subEl = document.getElementById("price-selected-group-sub");
  if (titleEl) titleEl.textContent = `${selectedPriceGroupName} Price Group`;
  if (subEl) {
    const fmtCnt = (grp && grp.format_count !== undefined) ? grp.format_count : 10;
    const cliCnt = (grp && grp.client_count !== undefined) ? grp.client_count : 0;
    subEl.textContent = `${cliCnt} clients assigned · ${fmtCnt} formats configured`;
  }

  // Load group prices from Tauri
  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      currentGroupPrices = await invokeTauri("get_group_prices", { priceGroupId: groupId });
    } else {
      currentGroupPrices = (cachedProductFormats || []).map(f => ({
        price_group_id: groupId,
        format_id: f.id,
        format_name: f.name,
        format_details: f.details,
        rate: f.default_rate || 50.0,
        film_charge: f.film_charge || 10.0,
        default_rate: f.default_rate || 50.0
      }));
    }

    renderSellingRatesTable(currentGroupPrices);
    renderCostPricesTable(currentGroupPrices);
  } catch (err) {
    console.error("Error loading group prices:", err);
  }
}

function toggleEditCurrentGroupRates() {
  if (!selectedPriceGroupId) {
    showFloatingToast("Please select a price group first.", "warning");
    return;
  }
  isPriceGroupEditing = !isPriceGroupEditing;
  const editBtn = document.getElementById("btn-price-edit-toggle");
  const editLbl = document.getElementById("lbl-price-edit-btn");
  if (editBtn) editBtn.classList.toggle("active", isPriceGroupEditing);
  if (editLbl) editLbl.textContent = isPriceGroupEditing ? "Done" : "Edit";
  renderSellingRatesTable(currentGroupPrices);
  if (isPriceGroupEditing) {
    showFloatingToast("Selling rates unlocked for editing. Modify rates and hit Save.", "info", "Edit Mode");
  }
}
window.toggleEditCurrentGroupRates = toggleEditCurrentGroupRates;

async function saveCurrentGroupRatesOrCosts() {
  const isCostTab = document.getElementById("price-tab-costs")?.style.display !== "none";
  if (isCostTab) {
    await saveAllCostPrices();
  } else {
    await saveAllSellingRates();
    isPriceGroupEditing = false;
    const editBtn = document.getElementById("btn-price-edit-toggle");
    const editLbl = document.getElementById("lbl-price-edit-btn");
    if (editBtn) editBtn.classList.remove("active");
    if (editLbl) editLbl.textContent = "Edit";
    renderSellingRatesTable(currentGroupPrices);
  }
}
window.saveCurrentGroupRatesOrCosts = saveCurrentGroupRatesOrCosts;

function deleteCurrentSelectedGroup() {
  if (!selectedPriceGroupId) {
    showFloatingToast("Please select a price group to delete.", "warning");
    return;
  }
  confirmDeletePriceGroup(selectedPriceGroupId, selectedPriceGroupName);
}
window.deleteCurrentSelectedGroup = deleteCurrentSelectedGroup;

function calculateProfitMargin(selling, cost) {
  const s = parseFloat(selling) || 0.0;
  const c = parseFloat(cost) || 0.0;
  if (s <= 0.0) return 0.0;
  if (c === 0.0) return 100.0;
  return ((s - c) / s) * 100.0;
}

function renderSellingRatesTable(prices) {
  const tbody = document.getElementById("price-selling-tbody");
  if (!tbody) return;

  if (!prices || prices.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 20px; color: #94A3B8;">No formats configured for this price group.</td></tr>`;
    return;
  }

  const defaultAliases = getEffectiveFormatAliases();
  tbody.innerHTML = prices.map((it, idx) => {
    const selling = parseFloat(it.rate || 0.0);
    const cost = parseFloat(it.film_charge || 0.0);
    const margin = calculateProfitMargin(selling, cost);
    const marginClass = margin > 0 ? "positive" : (margin < 0 ? "negative" : "neutral");
    const editAttr = isPriceGroupEditing ? '' : 'readonly disabled style="background: transparent; border: 1px solid transparent; text-align: right; font-weight: 700; color: #1E293B;"';
    const rawCode = (it.format_code || "").trim();
    const displayShortcuts = rawCode || (defaultAliases[it.format_name] ? defaultAliases[it.format_name].join(", ") : "");
    const shortcutHtml = isPriceGroupEditing
      ? `<input type="text" class="price-inline-shortcut-input" value="${escapeHtml(displayShortcuts)}" data-format-id="${it.format_id}" placeholder="e.g. plt, plot" style="width: 100%; font-size: 12px; padding: 4px 8px; border: 1px solid #CBD5E1; border-radius: 6px;">`
      : `<span style="font-size: 12px; color: #475569; background: #F1F5F9; padding: 2px 8px; border-radius: 999px; display: inline-block; max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(displayShortcuts)}">${escapeHtml(displayShortcuts || "—")}</span>`;

    return `
      <tr data-format-id="${it.format_id}">
        <td style="text-align: center; color: #64748B;">${idx + 1}</td>
        <td style="font-weight: 700; color: #1E293B;">${escapeHtml(it.format_name)}</td>
        <td>${shortcutHtml}</td>
        <td style="color: #64748B;">${escapeHtml(it.format_details || it.format_code || '—')}</td>
        <td style="text-align: right;">
          <input type="text" class="price-inline-input" value="${selling.toFixed(2)}" data-format-id="${it.format_id}" data-cost="${cost}" ${editAttr} oninput="onSellingRateInputChanged(this)">
        </td>
        <td style="text-align: right;">
          <span class="margin-val ${marginClass}">${margin.toFixed(1)}%</span>
        </td>
      </tr>
    `;
  }).join("");
}

function onSellingRateInputChanged(inputEl) {
  const cost = parseFloat(inputEl.dataset.cost || 0.0);
  const selling = parseFloat(inputEl.value || 0.0);
  const row = inputEl.closest("tr");
  if (!row) return;

  const marginEl = row.querySelector(".margin-val");
  if (marginEl) {
    const margin = calculateProfitMargin(selling, cost);
    marginEl.textContent = `${margin.toFixed(1)}%`;
    marginEl.className = `margin-val ${margin > 0 ? 'positive' : (margin < 0 ? 'negative' : 'neutral')}`;
  }
}

function renderCostPricesTable(prices) {
  const tbody = document.getElementById("price-costs-tbody");
  if (!tbody) return;

  if (!prices || prices.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; padding: 20px; color: #94A3B8;">No formats available.</td></tr>`;
    return;
  }

  tbody.innerHTML = prices.map((it, idx) => {
    const cost = parseFloat(it.film_charge || 0.0);
    return `
      <tr data-format-id="${it.format_id}">
        <td style="text-align: center; color: #64748B;">${idx + 1}</td>
        <td style="font-weight: 700; color: #1E293B;">${it.format_name}</td>
        <td style="text-align: right;">
          <input type="text" class="price-inline-cost-input" value="${cost.toFixed(2)}" data-format-id="${it.format_id}">
        </td>
      </tr>
    `;
  }).join("");
}

function switchPriceInnerTab(tab) {
  const btnSelling = document.getElementById("tab-btn-selling-rates");
  const btnCosts = document.getElementById("tab-btn-cost-prices");
  const paneSelling = document.getElementById("price-tab-selling");
  const paneCosts = document.getElementById("price-tab-costs");

  if (tab === "selling") {
    if (btnSelling) btnSelling.classList.add("active");
    if (btnCosts) btnCosts.classList.remove("active");
    if (paneSelling) paneSelling.style.display = "flex";
    if (paneCosts) paneCosts.style.display = "none";
  } else {
    if (btnSelling) btnSelling.classList.remove("active");
    if (btnCosts) btnCosts.classList.add("active");
    if (paneSelling) paneSelling.style.display = "none";
    if (paneCosts) paneCosts.style.display = "flex";
  }
}

async function saveAllSellingRates() {
  if (!selectedPriceGroupId) return;

  const rows = document.querySelectorAll("#price-selling-tbody tr");
  const rates = [];
  const shortcuts = [];
  rows.forEach(r => {
    const fid = parseInt(r.dataset.formatId, 10);
    const inp = r.querySelector(".price-inline-input");
    if (fid && inp) {
      rates.push({
        format_id: fid,
        rate: parseFloat(inp.value) || 0.0,
        minimum_charge: 0.0
      });
    }
    const scInp = r.querySelector(".price-inline-shortcut-input");
    if (fid && scInp) {
      shortcuts.push({
        format_id: fid,
        code: (scInp.value || "").trim()
      });
    }
  });

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("save_group_prices_bulk", {
        priceGroupId: selectedPriceGroupId,
        rates
      });
      if (shortcuts.length > 0) {
        await invokeTauri("save_format_shortcuts", { shortcuts });
        const fmts = await invokeTauri("list_formats").catch(() => null);
        if (Array.isArray(fmts)) {
          window.loadedProductFormats = fmts.map(f => ({ ...f, name: f.name || f.format_name, format_name: f.name || f.format_name }));
        }
      }
    }
    showFloatingToast(`Saved ${rates.length} selling rates & shortcuts for '${selectedPriceGroupName}'!`);
    loadPriceMasterView();
  } catch (err) {
    console.error("Error saving selling rates:", err);
    showFloatingToast(`Error saving rates: ${err}`, "error");
  }
}

async function saveAllCostPrices() {
  const rows = document.querySelectorAll("#price-costs-tbody tr");
  const costs = [];
  rows.forEach(r => {
    const fid = parseInt(r.dataset.formatId, 10);
    const inp = r.querySelector(".price-inline-cost-input");
    if (fid && inp) {
      costs.push({
        format_id: fid,
        cost_price: parseFloat(inp.value) || 0.0
      });
    }
  });

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("save_cost_prices_bulk", { costs });
    }
    showFloatingToast(`Saved all format cost prices successfully!`);
    loadPriceMasterView();
  } catch (err) {
    console.error("Error saving cost prices:", err);
    showFloatingToast(`Error saving cost prices: ${err}`, "error");
  }
}

// ==========================================
// CREATE / EDIT PRICE GROUP MODAL (IMAGE 2)
// ==========================================
async function openCreatePriceGroupModal() {
  editingPriceGroupId = null;
  const titleEl = document.getElementById("modal-price-group-title");
  if (titleEl) titleEl.textContent = "Create New Price Group";

  const nameInput = document.getElementById("mpg-name");
  if (nameInput) nameInput.value = "";

  await populateModalFormatsTable();
  openModal("modal-price-group");
  if (nameInput) nameInput.focus();
}

async function openEditPriceGroupModal(groupId, groupName) {
  editingPriceGroupId = groupId;
  const titleEl = document.getElementById("modal-price-group-title");
  if (titleEl) titleEl.textContent = "Edit Price Group";

  const nameInput = document.getElementById("mpg-name");
  if (nameInput) nameInput.value = groupName;

  await populateModalFormatsTable(groupId);
  openModal("modal-price-group");
  if (nameInput) nameInput.focus();
}

async function populateModalFormatsTable(existingGroupId = null) {
  const tbody = document.getElementById("mpg-formats-tbody");
  if (!tbody) return;

  let existingRatesMap = {};
  if (existingGroupId) {
    try {
      const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
      if (isTauri) {
        const prices = await invokeTauri("get_group_prices", { priceGroupId: existingGroupId });
        (prices || []).forEach(p => {
          existingRatesMap[p.format_id] = p.rate;
        });
      }
    } catch (e) { }
  }

  // Use cachedProductFormats or fetch
  let formats = cachedProductFormats;
  if (!formats || formats.length === 0) {
    try {
      if (window.__TAURI__) formats = await invokeTauri("list_formats");
    } catch (e) { }
  }

  tbody.innerHTML = (formats || []).map((fmt, idx) => {
    const rateVal = existingRatesMap[fmt.id] !== undefined
      ? existingRatesMap[fmt.id]
      : (fmt.default_rate !== undefined ? fmt.default_rate : 0.0);

    return `
      <tr data-format-id="${fmt.id}">
        <td style="text-align: center; color: #64748B;">${idx + 1}</td>
        <td style="font-weight: 700; color: #1E293B;">${fmt.name}</td>
        <td style="color: #64748B;">${fmt.details || fmt.code || '—'}</td>
        <td style="text-align: right;">
          <input type="text" class="price-inline-input mpg-rate-input" value="${Number(rateVal || 0).toFixed(2)}" style="width: 100px;">
        </td>
      </tr>
    `;
  }).join("");
}

async function submitSavePriceGroupWithRates() {
  const nameInput = document.getElementById("mpg-name");
  const name = nameInput ? nameInput.value.trim() : "";
  if (!name) {
    showFloatingToast("Price Group Name is required.", "warning", "Group Name Required");
    if (nameInput) nameInput.focus();
    return;
  }

  const rows = document.querySelectorAll("#mpg-formats-tbody tr");
  const rates = [];
  rows.forEach(r => {
    const fid = parseInt(r.dataset.formatId, 10);
    const inp = r.querySelector(".mpg-rate-input");
    if (fid && inp) {
      rates.push({
        format_id: fid,
        rate: parseFloat(inp.value) || 0.0,
        minimum_charge: 0.0
      });
    }
  });

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      const savedId = await invokeTauri("save_price_group_with_rates", {
        id: editingPriceGroupId || null,
        name,
        rates
      });
      selectedPriceGroupId = savedId;
    }
    closeModal("modal-price-group");
    showFloatingToast(`Price group '${name}' saved successfully!`);
    loadPriceMasterView();
  } catch (err) {
    console.error("Error saving price group with rates:", err);
    showFloatingToast(`Failed to save price group: ${err}`, "error");
  }
}

function duplicateCurrentSelectedGroup() {
  if (!selectedPriceGroupId) return;
  promptDuplicatePriceGroup(selectedPriceGroupId, selectedPriceGroupName);
}

async function promptDuplicatePriceGroup(sourceId, sourceName) {
  const newName = prompt(`Enter a name for the duplicated price group:`, `Copy of ${sourceName}`);
  if (!newName || !newName.trim()) return;

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      const newId = await invokeTauri("duplicate_price_group", {
        sourceId,
        newName: newName.trim()
      });
      selectedPriceGroupId = newId;
    }
    showFloatingToast(`Duplicated group '${newName.trim()}' created successfully!`);
    loadPriceMasterView();
  } catch (err) {
    console.error("Duplicate price group error:", err);
    showFloatingToast(`Failed to duplicate price group: ${err}`, "error");
  }
}

async function confirmDeletePriceGroup(groupId, groupName) {
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: `Are you sure you want to delete Price Group '${groupName}'? This will reset all associated clients to Default.`,
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("delete_price_group", { id: groupId });
    }
    showFloatingToast(`Price group '${groupName}' deleted.`, "success", "Success");
    selectedPriceGroupId = null;
    loadPriceMasterView();
  } catch (err) {
    console.error("Delete price group error:", err);
    showFloatingToast(`Failed to delete price group: ${err}`, "error");
  }
}

// ==========================================
// ADD NEW FORMAT MODAL (WITH COST PRICE)
// ==========================================
function openAddNewFormatModal() {
  document.getElementById("maf-name").value = "";
  const mafCode = document.getElementById("maf-code");
  if (mafCode) mafCode.value = "";
  document.getElementById("maf-details").value = "";
  document.getElementById("maf-rate").value = "";
  document.getElementById("maf-cost").value = "";
  openModal("modal-add-format");
  document.getElementById("maf-name").focus();
}

async function submitAddNewFormat() {
  const name = document.getElementById("maf-name").value.trim();
  if (!name) {
    showFloatingToast("Format Name is required.", "warning", "Format Required");
    document.getElementById("maf-name").focus();
    return;
  }

  const codeVal = (document.getElementById("maf-code")?.value || "").trim() || null;
  const details = document.getElementById("maf-details").value.trim() || null;
  const rateVal = parseFloat(document.getElementById("maf-rate").value) || 0.0;
  const costVal = parseFloat(document.getElementById("maf-cost").value) || 0.0;

  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("create_format_and_seed_groups", {
        name,
        code: codeVal,
        details,
        defaultRate: rateVal,
        costPrice: costVal
      });
      const fmts = await invokeTauri("list_formats").catch(() => null);
      if (Array.isArray(fmts)) {
        window.loadedProductFormats = fmts.map(f => ({ ...f, name: f.name || f.format_name, format_name: f.name || f.format_name }));
      }
    }
    closeModal("modal-add-format");
    showFloatingToast(`Format '${name}' created with cost (₹${costVal}) and seeded to all groups!`);
    loadPriceMasterView();
  } catch (err) {
    console.error("Error creating format:", err);
    showFloatingToast(`Failed to create format: ${err}`, "error");
  }
}

// ==========================================
// 11. NOTIFICATIONS & ALERTS (V30 Matching Spec)
// ==========================================
let allNotifData = [];
let currentNotifTab = "All";

function formatNotifTimestamp(dateStr, timeStr) {
  let fDate = dateStr || "";
  let fTime = timeStr || "";
  if (fDate && fDate.length === 10 && fDate.includes("-")) {
    const parts = fDate.split("-");
    if (parts[0].length === 4) {
      fDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }
  if (fTime && fTime.length >= 14) {
    const hh = parseInt(fTime.substring(8, 10), 10);
    const mm = fTime.substring(10, 12);
    const ampm = hh >= 12 ? "PM" : "AM";
    const h12 = hh % 12 || 12;
    fTime = `${String(h12).padStart(2, "0")}:${mm} ${ampm}`;
  }
  if (fDate && fTime) return `${fDate} • ${fTime}`;
  return fDate || fTime || "";
}

function formatNotifTimeAgo(timeStr) {
  if (!timeStr || String(timeStr).length < 14) return "Recently";
  try {
    const s = String(timeStr);
    const Y = parseInt(s.substring(0, 4), 10);
    const M = parseInt(s.substring(4, 6), 10) - 1;
    const D = parseInt(s.substring(6, 8), 10);
    const h = parseInt(s.substring(8, 10), 10);
    const m = parseInt(s.substring(10, 12), 10);
    const sec = parseInt(s.substring(12, 14), 10);
    const dt = new Date(Y, M, D, h, m, sec);
    const now = new Date();
    const delta = Math.floor((now - dt) / 1000);
    if (delta < 60) return "Just now";
    if (delta < 3600) return `${Math.floor(delta / 60)} min ago`;
    if (delta < 86400) return `${Math.floor(delta / 3600)} hours ago`;
    if (delta < 2592000) return `${Math.floor(delta / 86400)} days ago`;
    return "Recently";
  } catch (e) {
    return "Recently";
  }
}

async function loadNotificationsView() {
  try {
    let list = [];
    if (window.__TAURI__) {
      list = await invokeTauri("list_notifications");
    }
    allNotifData = Array.isArray(list) ? list : [];
    renderNotificationsList();
  } catch (err) {
    console.error("Notifications error:", err);
  }
}

function renderNotificationsList() {
  const container = document.getElementById("notifications-list");
  if (!container) return;

  updateNotifBellBadge(allNotifData.filter(n => !n.is_read).length);

  const counts = { All: 0, Invoices: 0, Payments: 0, Reminders: 0, Report: 0 };

  if (!allNotifData.length) {
    container.innerHTML = `<div id="notif-empty-state" style="text-align:center; padding: 60px 0; color: #94A3B8; font-size: 15px; font-weight: 500;">No notifications yet.</div>`;
    ["all", "invoices", "payments", "reminders", "report"].forEach(c => {
      const el = document.getElementById(`notif-count-${c}`);
      if (el) el.textContent = "0";
    });
    return;
  }

  let rowsHtml = "";
  allNotifData.forEach(n => {
    const iconTypeStr = String(n.icon || "").toLowerCase();
    let cat = "Report";
    let bg = "#EEF2FF";
    let color = "#544EE3";
    let iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#544EE3" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>`;

    if (iconTypeStr === "pay_history" || iconTypeStr.includes("payment")) {
      cat = "Payments";
      bg = "#FFF7ED";
      color = "#EA580C";
      iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#EA580C" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>`;
    } else if (iconTypeStr === "dc_pending" || iconTypeStr.includes("invoice") || iconTypeStr.includes("delivery")) {
      cat = "Invoices";
      bg = "#F3F4F6";
      color = "#4B5563";
      iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#4B5563" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`;
    } else if (iconTypeStr.includes("overdue") || iconTypeStr.includes("dead") || iconTypeStr.includes("gst") || iconTypeStr.includes("reminder") || iconTypeStr.includes("client_overdue")) {
      cat = "Reminders";
      bg = "#F0FDF4";
      color = "#16A34A";
      iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#16A34A" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>`;
    } else {
      cat = "Report";
      bg = "#EEF2FF";
      color = "#544EE3";
      iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#544EE3" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>`;
    }

    counts.All++;
    if (counts[cat] !== undefined) counts[cat]++;

    let rawMsg = String(n.message || "");
    let titleText = rawMsg;
    let bodyText = "";
    if (rawMsg.includes(". ")) {
      const parts = rawMsg.split(". ");
      titleText = parts[0] + ".";
      bodyText = parts.slice(1).join(". ");
    } else if (rawMsg.includes(" - ")) {
      const parts = rawMsg.split(" - ");
      titleText = parts[0].trim();
      bodyText = parts.slice(1).join(" - ").trim();
    }

    const timeAgo = formatNotifTimeAgo(n.time);
    const formattedTs = formatNotifTimestamp(n.date, n.time);
    const unreadCls = n.is_read ? "read" : "";

    rowsHtml += `
      <div class="notif-row" id="notif-row-${n.id}" data-category="${cat}">
        <div class="notif-unread-dot ${unreadCls}"></div>
        <div class="notif-icon-box" style="background-color: ${bg};">
          ${iconSvg}
        </div>
        <div class="notif-text-wrap">
          <div class="notif-title">${escapeHtml(titleText)}</div>
          ${bodyText ? `<div class="notif-body">${escapeHtml(bodyText)}</div>` : ""}
          <div class="notif-time">${escapeHtml(formattedTs)}</div>
        </div>
        <div class="notif-right-actions">
          <span class="notif-pill" style="background-color: ${bg}; color: ${color};">${cat}</span>
          <span class="notif-time-ago">${escapeHtml(timeAgo)}</span>
          ${n.link ? `<button type="button" class="notif-btn-view" onclick="onNotifViewClick('${escapeHtml(n.link)}', '${escapeHtml(n.client_name || "")}', ${n.id})">View</button>` : ""}
          <button type="button" class="notif-btn-dismiss" title="Dismiss" onclick="dismissNotificationUI(${n.id}, this)">✕</button>
        </div>
      </div>
    `;
  });

  rowsHtml += `<div id="notif-empty-state" style="display:none; text-align:center; padding: 60px 0; color: #94A3B8; font-size: 15px; font-weight: 500;">No notifications in this category.</div>`;

  container.innerHTML = rowsHtml;

  // Update tab counters
  const cAll = document.getElementById("notif-count-all");
  const cInv = document.getElementById("notif-count-invoices");
  const cPay = document.getElementById("notif-count-payments");
  const cRem = document.getElementById("notif-count-reminders");
  const cRep = document.getElementById("notif-count-report");
  if (cAll) cAll.textContent = counts.All;
  if (cInv) cInv.textContent = counts.Invoices;
  if (cPay) cPay.textContent = counts.Payments;
  if (cRem) cRem.textContent = counts.Reminders;
  if (cRep) cRep.textContent = counts.Report;

  switchNotifTab(currentNotifTab);
}

function updateNotifCountsFromDOM() {
  const rows = Array.from(document.querySelectorAll(".notif-row"));
  const counts = { All: rows.length, Invoices: 0, Payments: 0, Reminders: 0, Report: 0 };
  rows.forEach(r => {
    const c = r.dataset.category;
    if (counts[c] !== undefined) counts[c]++;
  });
  const cAll = document.getElementById("notif-count-all");
  const cInv = document.getElementById("notif-count-invoices");
  const cPay = document.getElementById("notif-count-payments");
  const cRem = document.getElementById("notif-count-reminders");
  const cRep = document.getElementById("notif-count-report");
  if (cAll) cAll.textContent = counts.All;
  if (cInv) cInv.textContent = counts.Invoices;
  if (cPay) cPay.textContent = counts.Payments;
  if (cRem) cRem.textContent = counts.Reminders;
  if (cRep) cRep.textContent = counts.Report;

  switchNotifTab(currentNotifTab);
}

function switchNotifTab(tabName) {
  currentNotifTab = tabName;
  document.querySelectorAll(".notif-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.notifTab === tabName);
  });
  const rows = document.querySelectorAll(".notif-row");
  let visibleCount = 0;
  rows.forEach(r => {
    const cat = r.dataset.category;
    const show = (tabName === "All" || cat === tabName);
    r.style.display = show ? "flex" : "none";
    if (show) visibleCount++;
  });
  const emptyEl = document.getElementById("notif-empty-state");
  if (emptyEl) {
    emptyEl.style.display = visibleCount === 0 ? "block" : "none";
  }
}

async function dismissNotificationUI(id, btnEl) {
  try {
    if (window.__TAURI__) {
      await invokeTauri("delete_notification", { id }).catch(() => {});
    }
    allNotifData = allNotifData.filter(n => n.id !== id);
    const row = (btnEl && btnEl.closest(".notif-row")) || document.getElementById(`notif-row-${id}`);
    if (row) row.remove();
    updateNotifCountsFromDOM();
    const badge = document.getElementById("notif-count");
    if (badge) badge.textContent = String(allNotifData.length);
  } catch (err) {
    console.error("Dismiss notification error:", err);
  }
}

async function clearAllNotificationsUI() {
  try {
    if (window.__TAURI__) {
      await invokeTauri("clear_all_notifications").catch(() => {});
    }
    allNotifData = [];
    renderNotificationsList();
    const badge = document.getElementById("notif-count");
    if (badge) badge.textContent = "0";
  } catch (err) {
    console.error("Clear notifications error:", err);
  }
}

function updateNotifBellBadge(count) {
  const badge = document.getElementById("notif-count");
  if (!badge) return;
  const n = Math.max(0, Number(count) || 0);
  badge.textContent = String(n);
  badge.style.display = n > 0 ? "inline-flex" : "none";
}

async function runStartupNotifications() {
  if (!window.__TAURI__) return;
  try {
    const res = await invokeTauri("run_startup_notifications");
    if (!res) return;
    updateNotifBellBadge(res.unread_count || 0);
    const alerts = Array.isArray(res.new_alerts) ? res.new_alerts : [];
    alerts.slice(0, 3).forEach((a, idx) => {
      const iconStr = String(a.icon || "").toLowerCase();
      const toastType = (iconStr.includes("dead") || iconStr.includes("overdue")) ? "warning" : "info";
      const titleText = iconStr.includes("gst_dead")
        ? "GST Deadline Passed"
        : iconStr.includes("gst")
          ? "GST Reminder"
          : iconStr.includes("overdue")
            ? "Overdue Reminder"
            : iconStr.includes("pending")
              ? "Pending Deliveries"
              : iconStr.includes("monthly")
                ? "Monthly Summary"
                : iconStr.includes("backup")
                  ? "Backup Notice"
                  : "Notification";
      setTimeout(() => {
        showFloatingToast(a.message, toastType, titleText, {
          actionLabel: "View in Notification Center",
          onAction: () => switchTab("notifications"),
          autoCloseMs: 6500,
        });
      }, idx * 250);
    });
  } catch (err) {
    console.warn("Startup notification check notice:", err);
  }
}

function onNotifViewClick(link, clientName, notifId) {
  if (notifId && window.__TAURI__) {
    invokeTauri("mark_notification_read", { id: notifId }).catch(() => {});
  }
  const l = String(link || "").toLowerCase();
  if (l.includes("client")) {
    switchTab("clients");
    if (clientName && typeof showClientOverview === "function") {
      setTimeout(() => showClientOverview(clientName), 100);
    }
  } else if (l.includes("deliver") || l === "dc") {
    switchTab("deliveries");
  } else if (l.includes("invoice")) {
    switchTab("invoices");
  } else if (l.includes("payment")) {
    switchTab("payments");
  } else if (l.includes("report")) {
    switchTab("report");
  } else if (l.includes("gst")) {
    switchTab("gst");
  } else if (l.includes("setting")) {
    switchTab("settings");
  } else if (link) {
    switchTab(link);
  }
}

// ==========================================
// 12. MONTHLY EXECUTIVE REPORTS (Scrollable, Plotted Daily Canvas, Heatmaps, Comparison Bars)
// ==========================================
let currentReportYear = 2026;
let currentReportMonth = 11;
let currentReportData = null;

async function onReportMonthChanged(val) {
  if (!val) return;
  const parts = val.split("-");
  currentReportYear = parseInt(parts[0], 10);
  currentReportMonth = parseInt(parts[1], 10);
  await loadMonthlyReportView(currentReportYear, currentReportMonth);
}

async function loadMonthlyReportView(targetYear, targetMonth) {
  try {
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));

    // 1. Available Months discovery
    let availableMonths = [];
    if (isTauri) {
      availableMonths = await invokeTauri("list_available_report_months").catch(() => []);
    }
    if (!availableMonths || !availableMonths.length) {
      availableMonths = ["2026-11", "2026-10", "2026-09", "2026-08", "2026-07"];
    }

    if (!targetYear || !targetMonth) {
      const gDate = (typeof getGlobalAppDate === "function") ? getGlobalAppDate() : new Date();
      targetYear = gDate.getFullYear();
      targetMonth = gDate.getMonth() + 1;
      currentReportYear = targetYear;
      currentReportMonth = targetMonth;
    }

    // Populate month dropdown
    const selectEl = document.getElementById("rep-month-select");
    if (selectEl) {
      const curVal = `${targetYear}-${String(targetMonth).padStart(2, "0")}`;
      selectEl.innerHTML = availableMonths.map(m => {
        const parts = m.split("-");
        const yr = parts[0];
        const mNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const mIdx = parseInt(parts[1], 10) - 1;
        const name = `${mNames[mIdx] || parts[1]} - ${yr}`;
        return `<option value="${m}" ${m === curVal ? "selected" : ""}>${name}</option>`;
      }).join("");
    }

    // Fetch report data from native engine
    let rep;
    if (isTauri) {
      rep = await invokeTauri("get_monthly_executive_report", { year: targetYear, month: targetMonth });
    } else {
      rep = (window.DB_DATA && window.DB_DATA.monthly_report) || null;
    }

    if (!rep) return;
    currentReportData = rep;

    // Header Display
    const headerDisplay = document.getElementById("rep-month-header-display");
    if (headerDisplay) headerDisplay.textContent = `${rep.month_name} - ${rep.year}`;

    // Top 5 KPI Summary Cards (pills & vs labels static, values animated)
    const vsLabel = rep.vs_label || "vs Prev";
    const setKpiMeta = (vsId, pillId, pctVal) => {
      const vsEl = document.getElementById(vsId);
      if (vsEl) vsEl.textContent = vsLabel;
      const pillEl = document.getElementById(pillId);
      if (pillEl) {
        const pct = (pctVal !== undefined && pctVal !== null) ? pctVal : 100.0;
        pillEl.textContent = `${pct.toFixed(1)}%`;
        pillEl.className = `rep-kpi-pill ${pct >= 100 ? "pill-green" : "pill-red"}`;
      }
    };
    setKpiMeta("rep-kpi-outstand-vs", "rep-kpi-outstand-pill", rep.total_outstanding_pct);
    setKpiMeta("rep-kpi-pending-vs", "rep-kpi-pending-pill", rep.pending_deliveries_pct);
    setKpiMeta("rep-kpi-gp-vs", "rep-kpi-gp-pill", rep.gross_profit_pct);
    setKpiMeta("rep-kpi-exp-vs", "rep-kpi-exp-pill", rep.total_expenses_pct);
    setKpiMeta("rep-kpi-gst-vs", "rep-kpi-gst-pill", rep.total_gst_pct);

    // Daily Work Title
    const dailyTitle = document.getElementById("rep-daily-chart-title");
    if (dailyTitle) dailyTitle.textContent = `Daily Work - ${rep.month_name} ${rep.year}`;

    // Comparison Bars (distinct color themes per comparison frame)
    const mNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const currMShort = (rep.month_name ? rep.month_name.substring(0, 3) : "Curr").toUpperCase();
    const prevMonthIdx = (rep.month === 1 ? 12 : rep.month - 1) - 1;
    const prevMShort = (mNames[prevMonthIdx] || "Prev").toUpperCase();

    const compThemes = {
      sales: { prevClass: "fill-sales-prev", currClass: "fill-sales-curr", prevColor: "#F97316", currColor: "#2563EB" },
      income: { prevClass: "fill-income-prev", currClass: "fill-income-curr", prevColor: "#14B8A6", currColor: "#059669" },
      expenses: { prevClass: "fill-exp-prev", currClass: "fill-exp-curr", prevColor: "#F59E0B", currColor: "#DC2626" },
      profit: { prevClass: "fill-np-prev", currClass: "fill-np-curr", prevColor: "#EC4899", currColor: "#4F46E5" }
    };

    renderReportCompBar("rep-sales-comp-bars", "rep-sales-comp-legend", prevMShort, currMShort, rep.sales_prev, rep.sales_curr, compThemes.sales);
    renderReportCompBar("rep-income-comp-bars", "rep-income-comp-legend", prevMShort, currMShort, rep.income_prev, rep.income_curr, compThemes.income);

    // 3 Groups of 5 Stat Cards with Sparklines
    renderReportStatGrid("rep-sales-stats-grid", rep.sales_stats, "sales");
    renderReportStatGrid("rep-expenses-stats-grid", rep.expenses_stats, "expenses");
    renderReportStatGrid("rep-profit-stats-grid", rep.profit_stats, "profit");

    // Expenses & Nett Profit Comparison Bars
    renderReportCompBar("rep-exp-comp-bars", "rep-exp-comp-legend", prevMShort, currMShort, rep.expenses_prev, rep.expenses_curr, compThemes.expenses);
    renderReportCompBar("rep-np-comp-bars", "rep-np-comp-legend", prevMShort, currMShort, rep.profit_prev, rep.profit_curr, compThemes.profit);

    // Last 3 Months in Glance (Daily Work, Expenses, Films Worked)
    renderReportGlanceCalendars("rep-dw-glance-months", rep.glance_months, "Work");
    renderReportGlanceCalendars("rep-ex-glance-months", rep.expense_glance_months || rep.glance_months, "Exp");
    renderReportGlanceCalendars("rep-films-glance-months", rep.films_glance_months || [], "Films");

    // Top 10 Clients
    const topClientsSub = document.getElementById("rep-top-clients-sub");
    if (topClientsSub) topClientsSub.textContent = `${rep.month_name} - ${rep.year}`;
    const topClientsListEl = document.getElementById("rep-top-clients-list");
    if (topClientsListEl) {
      if (rep.top_clients && rep.top_clients.length) {
        topClientsListEl.innerHTML = rep.top_clients.map(c => `
          <div class="rep-client-row">
            <div class="rep-client-left">
              <span class="rep-client-rank">${c.rank}</span>
              <span class="rep-client-name">${escapeHtml(c.client_name)}</span>
            </div>
            <span class="rep-client-amt">${formatINR(c.amount)}</span>
          </div>
        `).join("");
      } else {
        topClientsListEl.innerHTML = `<div style="text-align:center; color:#94A3B8; font-size:11px; padding:12px;">No client transactions</div>`;
      }
    }

    // Inactive Days (1:1 V2.5 logic)
    const inactTitleEl = document.getElementById("rep-inact-title");
    const inactDescEl = document.getElementById("rep-inact-desc");
    const inactQuoteEl = document.querySelector(".rep-inact-quote");
    const inactCount = (rep.inactive_count !== undefined && rep.inactive_count !== null) ? rep.inactive_count : (rep.inactive_days ? rep.inactive_days.length : 0);
    if (inactTitleEl) {
      inactTitleEl.textContent = rep.inactive_msg || (inactCount === 0 ? "You have 0 inactive days!" : `You have ${inactCount} inactive days!`);
    }
    if (inactDescEl) {
      const lossVal = (rep.inactive_loss !== undefined && rep.inactive_loss !== null) ? rep.inactive_loss : (inactCount * (rep.sales_curr > 0 ? (rep.sales_curr / 30) : 1500));
      inactDescEl.textContent = `Potential loss: Rs. ${Math.round(lossVal).toLocaleString("en-IN")}. Even small gaps add up over time. Turn downtime into opportunity!`;
    }
    if (inactQuoteEl && rep.inactive_motivation) {
      inactQuoteEl.textContent = rep.inactive_motivation;
    }

    // Payments Breakdown
    const pmtListEl = document.getElementById("rep-pmt-breakdown-list");
    if (pmtListEl) {
      if (rep.payments_breakdown && rep.payments_breakdown.length) {
        pmtListEl.innerHTML = rep.payments_breakdown.map(p => `
          <div class="rep-pmt-item">
            <div class="rep-pmt-item-left">
              <span class="rep-pmt-dot" style="background-color: ${p.color};"></span>
              <span style="font-weight:600; color:#1E293B;">${escapeHtml(p.mode)}</span>
            </div>
            <span style="font-weight:700; color:#0F172A;">${formatINR(p.amount)}</span>
          </div>
        `).join("");
      } else {
        pmtListEl.innerHTML = `<div style="text-align:center; color:#94A3B8; font-size:11px; padding:12px;">No payments recorded</div>`;
      }
    }

    // Trigger smooth open animation (matching Dashboard)
    startReportAnimation(rep);

    if (!window._repResizeBound) {
      window._repResizeBound = true;
      window.addEventListener("resize", () => {
        const repTab = document.getElementById("tab-report");
        if (repTab && repTab.classList.contains("active") && currentReportData) {
          drawReportDailyCanvas(currentReportData.daily_work_days, currentReportData.daily_work_amounts, 1);
          drawAllReportStatSparklines(1);
          drawReportPaymentPie(currentReportData.payments_breakdown, 1);
        }
      });
    }

  } catch (err) {
    console.error("loadMonthlyReportView error:", err);
  }
}

let reportAnimFrameId = null;

function startReportAnimation(rep) {
  if (!rep) return;
  if (reportAnimFrameId) {
    cancelAnimationFrame(reportAnimFrameId);
    reportAnimFrameId = null;
  }

  const startTime = performance.now();
  const duration = 700;
  const setKpiVal = (id, val, ease) => {
    const el = document.getElementById(id);
    if (el) el.textContent = formatINR((Number(val) || 0) * ease);
  };

  function tick(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const ease = easeOutCubic(t);

    setKpiVal("rep-kpi-outstand", rep.total_outstanding, ease);
    setKpiVal("rep-kpi-pending", rep.pending_deliveries, ease);
    setKpiVal("rep-kpi-gp", rep.gross_profit, ease);
    setKpiVal("rep-kpi-exp", rep.total_expenses, ease);
    setKpiVal("rep-kpi-gst", rep.total_gst, ease);

    drawReportDailyCanvas(rep.daily_work_days, rep.daily_work_amounts, ease);
    drawAllReportStatSparklines(ease);
    drawReportPaymentPie(rep.payments_breakdown, ease);

    if (t < 1) {
      reportAnimFrameId = requestAnimationFrame(tick);
    } else {
      reportAnimFrameId = null;
    }
  }
  reportAnimFrameId = requestAnimationFrame(tick);
}

function drawReportDailyCanvas(days, amounts, progress = 1) {
  const canvas = document.getElementById("rep-daily-canvas");
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  ctx.clearRect(0, 0, w, h);

  const leftM = 48;
  const rightM = 14;
  const topM = 18;
  const botM = 24;

  const plotW = Math.max(10, w - leftM - rightM);
  const plotH = Math.max(10, h - topM - botM);

  const maxVal = Math.max(...(amounts || [0]), 0);
  const yMax = maxVal > 0 ? Math.ceil((maxVal * 1.15) / 1000) * 1000 : 5000;

  // Gridlines & Y-labels
  ctx.font = `500 9px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.lineWidth = 1;

  for (let i = 0; i <= 4; i++) {
    const val = (yMax / 4) * i;
    const yPos = topM + plotH - (i / 4) * plotH;

    ctx.beginPath();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "#E2E8F0";
    ctx.moveTo(leftM, yPos);
    ctx.lineTo(leftM + plotW, yPos);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#64748B";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const lbl = val >= 1000 ? `${Math.round(val / 1000)}K` : `${Math.round(val)}`;
    ctx.fillText(lbl, leftM - 6, yPos);
  }

  // Baseline
  ctx.beginPath();
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 1;
  ctx.moveTo(leftM, topM + plotH);
  ctx.lineTo(leftM + plotW, topM + plotH);
  ctx.stroke();

  const totalDays = (days && days.length) ? days.length : (amounts && amounts.length ? amounts.length : 31);
  const slotW = plotW / totalDays;
  const barW = Math.max(4, Math.min(28, slotW * 0.68));

  canvas._dailyBars = [];

  for (let i = 1; i <= totalDays; i++) {
    const cx = leftM + (i - 0.5) * slotW;
    const val = amounts && amounts[i - 1] ? amounts[i - 1] : 0;

    // Day number label on X axis
    ctx.fillStyle = "#64748B";
    ctx.font = `500 8.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = "center";
    if (totalDays <= 31 && (plotW >= 540 || i % 2 !== 0)) {
      ctx.fillText(`${i}`, cx, topM + plotH + 13);
    }

    if (val > 0) {
      const targetH = (val / yMax) * plotH;
      const bH = targetH * progress;
      const bX = cx - barW / 2;
      const bY = topM + plotH - bH;

      ctx.fillStyle = "#3B82F6";
      if (bH > 2) {
        roundTopRect(ctx, bX, bY, barW, bH, Math.min(3, bH / 2));
        ctx.fill();
      }

      canvas._dailyBars.push({ x: bX, y: topM + plotH - targetH, w: barW, h: targetH, day: i, val });
    }
  }

  if (!canvas._hasEvents) {
    canvas._hasEvents = true;
    canvas.addEventListener("mousemove", (e) => {
      if (!canvas._dailyBars) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      for (const b of canvas._dailyBars) {
        if (mx >= b.x - 3 && mx <= b.x + b.w + 3 && my >= b.y - 6 && my <= b.y + b.h + 4) {
          showChartTooltip(e.clientX, e.clientY - 12, `Day ${b.day}: ${formatINR(b.val)}`, "#2563EB", "#FFFFFF");
          return;
        }
      }
      hideChartTooltip();
    });
    canvas.addEventListener("mouseleave", hideChartTooltip);
  }
}

function renderReportCompBar(containerId, legendId, prevLbl, currLbl, prevVal, currVal, theme) {
  const cont = document.getElementById(containerId);
  const leg = document.getElementById(legendId);
  if (!cont) return;

  const t = theme || { prevClass: "fill-red", currClass: "fill-blue", prevColor: "#EF4444", currColor: "#2563EB" };
  const maxVal = Math.max(prevVal, currVal, 1.0);
  const pPct = prevVal > 0 ? Math.max(12, Math.min(100, Math.round((prevVal / maxVal) * 100))) : 0;
  const cPct = currVal > 0 ? Math.max(12, Math.min(100, Math.round((currVal / maxVal) * 100))) : 0;

  if (leg) {
    leg.innerHTML = `<span style="color:${t.prevColor}; font-weight:800;">${escapeHtml(prevLbl)}: ${formatINR(prevVal)}</span>` +
      `<span style="color:#CBD5E1; margin:0 5px;">|</span>` +
      `<span style="color:${t.currColor}; font-weight:800;">${escapeHtml(currLbl)}: ${formatINR(currVal)}</span>`;
  }

  const pFmt = prevVal >= 1000 ? `${(prevVal / 1000).toFixed(1)}K` : `${Math.round(prevVal)}`;
  const cFmt = currVal >= 1000 ? `${(currVal / 1000).toFixed(1)}K` : `${Math.round(currVal)}`;

  cont.innerHTML = `
    <div class="rep-comp-bar-item">
      <span class="rep-comp-bar-lbl" style="color:${t.prevColor};">${escapeHtml(prevLbl)}</span>
      <div class="rep-comp-bar-track">
        <div class="rep-comp-bar-fill ${t.prevClass}" data-target-width="${pPct}%" style="width: 0%;">${prevVal > 0 ? pFmt : "0"}</div>
      </div>
    </div>
    <div class="rep-comp-bar-item">
      <span class="rep-comp-bar-lbl" style="color:${t.currColor};">${escapeHtml(currLbl)}</span>
      <div class="rep-comp-bar-track">
        <div class="rep-comp-bar-fill ${t.currClass}" data-target-width="${cPct}%" style="width: 0%;">${currVal > 0 ? cFmt : "0"}</div>
      </div>
    </div>
  `;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      cont.querySelectorAll(".rep-comp-bar-fill").forEach(el => {
        el.style.width = el.dataset.targetWidth || "0%";
      });
    });
  });
}

function renderReportStatGrid(containerId, items, groupType = "sales") {
  const cont = document.getElementById(containerId);
  if (!cont || !items) return;

  const palettes = {
    sales: ["#0D9488", "#16A34A", "#7C3AED", "#EA580C", "#2563EB"],
    expenses: ["#DC2626", "#2563EB", "#16A34A", "#7C3AED", "#0D9488"],
    profit: ["#2563EB", "#16A34A", "#7C3AED", "#EA580C", "#10B981"]
  };
  const colors = palettes[groupType] || palettes.sales;

  cont.innerHTML = items.map((item, idx) => {
    let lineColor = colors[idx % colors.length];
    const isTrend = String(item.label || "").toLowerCase().startsWith("trend");
    if (isTrend) {
      const valStr = String(item.value || "").trim();
      if (valStr.startsWith("-")) lineColor = "#DC2626";
      else if (valStr.startsWith("+")) lineColor = "#16A34A";
      else {
        const ser = Array.isArray(item.series) ? item.series : [];
        if (ser.length >= 2 && ser[ser.length - 1] < ser[0]) lineColor = "#DC2626";
        else if (ser.length >= 2 && ser[ser.length - 1] > ser[0]) lineColor = "#16A34A";
        else lineColor = "#64748B";
      }
    }
    return `
      <div class="rep-stat-card">
        <div class="rep-stat-card-left">
          <span class="rep-stat-card-title" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
          <span class="rep-stat-card-sub" title="${escapeHtml(item.subtitle || "")}">${escapeHtml(item.subtitle || "")}</span>
          <span class="rep-stat-card-val">${escapeHtml(item.value)}</span>
        </div>
        <div class="rep-stat-spark-wrap">
          <canvas class="rep-stat-spark-canvas" data-stat-group="${escapeHtml(groupType)}" data-stat-idx="${idx}" data-spark-color="${lineColor}"></canvas>
        </div>
      </div>
    `;
  }).join("");

  cont.querySelectorAll(".rep-stat-spark-canvas").forEach((cv, idx) => {
    const item = items[idx] || {};
    cv._sparkSeries = Array.isArray(item.series) ? item.series : [0, 0];
    cv._sparkLabels = Array.isArray(item.series_labels) ? item.series_labels : [];
    cv._sparkColor = cv.dataset.sparkColor || "#2563EB";
  });
}

function drawAllReportStatSparklines(progress = 1) {
  document.querySelectorAll("#tab-report .rep-stat-spark-canvas").forEach(cv => {
    drawStatSparklineCanvas(cv, cv._sparkSeries || [0, 0], cv._sparkLabels || [], cv._sparkColor || "#2563EB", progress);
  });
}

function drawStatSparklineCanvas(canvas, rawSeries, labels, lineColor, progress = 1) {
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;
  ctx.clearRect(0, 0, w, h);

  const series = (Array.isArray(rawSeries) && rawSeries.length >= 2) ? rawSeries.map(Number) : [Number(rawSeries?.[0] || 0), Number(rawSeries?.[0] || 0)];
  const padX = 5;
  const padTop = 7;
  const padBot = 5;
  const plotW = Math.max(8, w - padX * 2);
  const plotH = Math.max(8, h - padTop - padBot);

  const minVal = Math.min(...series);
  const maxVal = Math.max(...series);
  const span = maxVal - minVal;

  const pts = series.map((val, i) => {
    const x = padX + (i / Math.max(1, series.length - 1)) * plotW;
    let normY = 0.5;
    if (span > 1e-6) {
      normY = (val - minVal) / span;
    } else if (maxVal > 0) {
      normY = 0.65;
    }
    const y = padTop + (1 - normY) * plotH;
    return { x, y, val, label: labels[i] || `M${i + 1}` };
  });

  canvas._sparkPts = pts;
  canvas._sparkColor = lineColor;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, padX + plotW * progress + 6, h);
  ctx.clip();

  // Smooth curve path helper
  const traceCurve = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
    } else {
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = Math.max(padTop - 2, Math.min(h - padBot + 2, p1.y + (p2.y - p0.y) / 6));
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = Math.max(padTop - 2, Math.min(h - padBot + 2, p2.y - (p3.y - p1.y) / 6));
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
      }
    }
  };

  // Gradient area under curve
  traceCurve();
  ctx.lineTo(pts[pts.length - 1].x, h);
  ctx.lineTo(pts[0].x, h);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, padTop, 0, h);
  grad.addColorStop(0, hexToRgba(lineColor, 0.24));
  grad.addColorStop(1, hexToRgba(lineColor, 0.01));
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp stroke line
  traceCurve();
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();

  // Highlight last dot once animation finishes (or travels along end)
  const lastPt = pts[pts.length - 1];
  if (progress > 0.92) {
    ctx.beginPath();
    ctx.arc(lastPt.x, lastPt.y, 3.1, 0, Math.PI * 2);
    ctx.fillStyle = lineColor;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (!canvas._sparkEvents) {
    canvas._sparkEvents = true;
    canvas.addEventListener("mousemove", (e) => {
      const curPts = canvas._sparkPts;
      if (!curPts || !curPts.length) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      let nearest = curPts[0];
      let bestDist = Infinity;
      for (const p of curPts) {
        const d = Math.abs(mx - p.x);
        if (d < bestDist) {
          bestDist = d;
          nearest = p;
        }
      }
      showChartTooltip(e.clientX, e.clientY - 12, `${nearest.label}: ${formatINR(nearest.val)}`, canvas._sparkColor || "#1E293B", "#FFFFFF");
    });
    canvas.addEventListener("mouseleave", hideChartTooltip);
  }
}

function renderReportGlanceCalendars(containerId, glanceMonths, type) {
  const cont = document.getElementById(containerId);
  if (!cont || !glanceMonths) return;

  const isFilms = type === "Films";
  const isExp = type === "Exp";
  const themeClass = isFilms ? "tile-theme-films" : (isExp ? "tile-theme-exp" : "tile-theme-work");
  const tipBg = isFilms ? "#4F46E5" : (isExp ? "#DC2626" : "#059669");

  cont.innerHTML = glanceMonths.map(gm => {
    const totalLabel = isFilms ? `${Math.round(gm.total_billed || 0)} Films` : formatINR(gm.total_billed);
    return `
      <div class="rep-glance-month-box ${themeClass}">
        <div class="rep-glance-month-header">
          <span>${escapeHtml(gm.month_name)} ${gm.year}</span>
          <span style="color:#0F172A; font-weight:800;">${escapeHtml(totalLabel)}</span>
        </div>
        <div class="rep-calendar-grid">
          ${gm.days.map(d => {
      const lvl = d.intensity || 0;
      const tipVal = isFilms ? `${Math.round(d.amount || 0)} Films` : formatINR(d.amount || 0);
      const tipText = `${gm.month_name} ${d.day}: ${tipVal}`;
      return `<div class="rep-cal-tile tile-level-${lvl}" data-tip-text="${escapeHtml(tipText)}" data-tip-bg="${tipBg}">${d.day}</div>`;
    }).join("")}
        </div>
      </div>
    `;
  }).join("");

  if (!cont._hasGlanceHover) {
    cont._hasGlanceHover = true;
    cont.addEventListener("mousemove", (e) => {
      const tile = e.target.closest(".rep-cal-tile");
      if (!tile) {
        hideChartTooltip();
        return;
      }
      showChartTooltip(e.clientX, e.clientY - 12, tile.dataset.tipText || "", tile.dataset.tipBg || "#1E293B", "#FFFFFF");
    });
    cont.addEventListener("mouseleave", hideChartTooltip);
  }
}

function drawReportPaymentPie(slices, progress = 1) {
  const canvas = document.getElementById("rep-pmt-pie-canvas");
  const hidpi = setupHiDpiCanvas(canvas);
  if (!hidpi) return;
  const { ctx, w, h } = hidpi;

  ctx.clearRect(0, 0, w, h);

  if (!slices || !slices.length) return;
  const total = slices.reduce((s, p) => s + (p.amount || 0), 0);
  if (total <= 0) return;

  const cx = w / 2;
  const cy = h / 2;
  const maxOuterR = Math.max(36, Math.min(w, h) / 2 - 2);
  const centerHoleR = maxOuterR * 0.19;
  const innerRingInR = centerHoleR + maxOuterR * 0.02;
  const innerRingOutR = innerRingInR + maxOuterR * 0.05;
  const outerBaseInR = innerRingOutR + maxOuterR * 0.03;
  const radialRange = maxOuterR - outerBaseInR;

  // Draw clockwise from 12 o'clock with smallest slices upper-right -> largest slice left (matches piechart.png)
  const ordered = [...slices].sort((a, b) => (a.amount || 0) - (b.amount || 0));
  const maxAmt = Math.max(...ordered.map(s => s.amount || 0), 1);
  const nOrdered = ordered.length;

  canvas._pieWedges = [];
  let currentAngle = -Math.PI / 2;

  for (let idx = 0; idx < nOrdered; idx++) {
    const sl = ordered[idx];
    const ratio = (sl.amount || 0) / total;
    const sliceAngle = ratio * 2 * Math.PI * progress;
    if (sliceAngle > 0.005) {
      const startA = currentAngle;
      const endA = currentAngle + sliceAngle;
      const col = sl.color || "#3D2E7C";

      // More pronounced uneven stepped outer radius (0.36 -> 1.00 of radialRange)
      const valRatio = (sl.amount || 0) / maxAmt;
      const rankRatio = nOrdered > 1 ? (idx / (nOrdered - 1)) : 1;
      const unevenMix = 0.65 * valRatio + 0.35 * rankRatio;
      const scaleFactor = nOrdered === 1 ? 1 : (0.36 + 0.64 * unevenMix);
      const sliceOuterR = outerBaseInR + radialRange * scaleFactor * (0.4 + 0.6 * progress);

      // 1. Outer stepped wedge
      ctx.beginPath();
      ctx.arc(cx, cy, sliceOuterR, startA, endA);
      ctx.arc(cx, cy, outerBaseInR, endA, startA, true);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = nOrdered > 1 ? 2.4 : 0;
      ctx.stroke();

      // 2. Inner thin matching ring band
      ctx.beginPath();
      ctx.arc(cx, cy, innerRingOutR, startA, endA);
      ctx.arc(cx, cy, innerRingInR, endA, startA, true);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = nOrdered > 1 ? 2 : 0;
      ctx.stroke();

      // 3. Percentage label centered inside each visible wedge
      const pctVal = Number(sl.percentage !== undefined ? sl.percentage : (ratio * 100));
      if (progress > 0.85 && sliceAngle >= 0.24 && pctVal >= 4) {
        const midAngle = (startA + endA) / 2;
        const textR = outerBaseInR + (sliceOuterR - outerBaseInR) * 0.56;
        const tx = cx + textR * Math.cos(midAngle);
        const ty = cy + textR * Math.sin(midAngle);
        const lbl = pctVal >= 10 || Math.abs(pctVal - Math.round(pctVal)) < 0.05
          ? `${Math.round(pctVal)}%`
          : `${pctVal.toFixed(1)}%`;

        ctx.fillStyle = "#FFFFFF";
        ctx.font = `700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, tx, ty);
      }

      canvas._pieWedges.push({
        startA,
        endA,
        inR: innerRingInR,
        outR: sliceOuterR,
        mode: sl.mode,
        amount: sl.amount,
        percentage: sl.percentage,
        color: col
      });
    }
    currentAngle += sliceAngle;
  }

  // Soft center disk matching mockup
  ctx.beginPath();
  ctx.arc(cx, cy, centerHoleR, 0, Math.PI * 2);
  ctx.fillStyle = "#F1F5F9";
  ctx.fill();

  if (!canvas._pieEvents) {
    canvas._pieEvents = true;
    canvas.addEventListener("mousemove", (e) => {
      const wedges = canvas._pieWedges;
      if (!wedges || !wedges.length) return;
      const rect = canvas.getBoundingClientRect();
      const dx = e.clientX - rect.left - rect.width / 2;
      const dy = e.clientY - rect.top - rect.height / 2;
      const dist = Math.hypot(dx, dy);
      let angle = Math.atan2(dy, dx);
      if (angle < -Math.PI / 2) angle += Math.PI * 2;

      for (const wg of wedges) {
        if (dist >= wg.inR && dist <= wg.outR && angle >= wg.startA && angle <= wg.endA) {
          showChartTooltip(
            e.clientX,
            e.clientY - 12,
            `${wg.mode}: ${formatINR(wg.amount)} (${Number(wg.percentage || 0).toFixed(1)}%)`,
            wg.color,
            "#FFFFFF"
          );
          return;
        }
      }
      hideChartTooltip();
    });
    canvas.addEventListener("mouseleave", hideChartTooltip);
  }
}

async function exportMonthlyReportPdf() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      showFloatingToast("Generating 5-page monthly report PDF...", "info");
      const savedPath = await invokeTauri("export_monthly_report_pdf", {
        year: currentReportYear,
        month: currentReportMonth
      });
      if (savedPath) {
        showPdfExportToast(savedPath, "Monthly Report");
      } else {
        showFloatingToast("Monthly report PDF generated.", "success");
      }
    } catch (e) {
      console.error("Monthly report export error:", e);
      showFloatingToast("Export error: " + e, "error");
    }
  } else {
    window.print();
  }
}

// ==========================================
// 13. PRODUCTIVITY & INVOICING TOOLS
// ==========================================
let toolsActiveSubTab = "pdf";
let toolsMergerFiles = []; // [{ path, name, modified, pages, size_str }]
let toolsDragSrcIdx = null;

let toolsQuoteInitData = null;
let toolsSavedQuotations = [];
let toolsCurrentQuoteNo = "Q-001";
let toolsQuoteItems = [];
let toolsQuotePreviewPages = [];
let toolsQuoteGrandTotal = 0;

let toolsReminderClients = [];
let toolsReminderFiltered = [];
let toolsSelectedReminderClient = null;
let toolsSelectedReminderDetails = null;

function toolsDefaultMergedFilename() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `Merged_Bills_${stamp}.pdf`;
}

function toolsTodayDmy() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

function switchToolsSubTab(tabKey) {
  toolsActiveSubTab = tabKey;
  document.querySelectorAll(".tools-tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.toolsTab === tabKey);
  });
  document.querySelectorAll(".tools-panel").forEach((pane) => {
    pane.classList.remove("active");
  });
  const active = document.getElementById(`tools-panel-${tabKey}`);
  if (active) active.classList.add("active");

  if (tabKey === "quotation" && !toolsQuoteInitData) {
    toolsLoadQuotationTab();
  } else if (tabKey === "reminder" && toolsReminderClients.length === 0) {
    toolsLoadReminderClients();
  }
}

async function loadToolsView() {
  const nameInput = document.getElementById("tools-merged-filename");
  if (nameInput && !nameInput.value.trim()) {
    nameInput.value = toolsDefaultMergedFilename();
  }
  await Promise.all([
    toolsLoadQuotationTab(),
    toolsLoadReminderClients()
  ]);
}

// --- TAB 1: PDF HUB ---
function toolsRenderMergerTable() {
  const tbody = document.getElementById("tools-pdf-tbody");
  if (!tbody) return;
  if (!toolsMergerFiles.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="tools-empty-cell">Click '+ Add PDFs' to scan system folders or 'Browse Files...' to select PDFs. Drag rows to reorder.</td></tr>`;
    return;
  }
  tbody.innerHTML = toolsMergerFiles.map((f, idx) => `
    <tr draggable="true"
        data-idx="${idx}"
        ondragstart="toolsOnPdfDragStart(event, ${idx})"
        ondragover="toolsOnPdfDragOver(event)"
        ondragleave="toolsOnPdfDragLeave(event)"
        ondrop="toolsOnPdfDrop(event, ${idx})"
        ondragend="toolsOnPdfDragEnd(event)">
      <td style="text-align: center; font-weight: 700; color: #475569;">${idx + 1}</td>
      <td>
        <div class="tools-pdf-name-cell" title="${escapeHtml(f.path)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2" width="16" height="16" style="flex-shrink:0;">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
          </svg>
          <span>${escapeHtml(f.name)}</span>
        </div>
      </td>
      <td style="text-align: center; color: #475569;">${escapeHtml(f.modified || "-")}</td>
      <td style="text-align: center; font-weight: 600;">${f.pages ?? 0}</td>
      <td style="text-align: center; color: #475569;">${escapeHtml(f.size_str || "-")}</td>
      <td style="text-align: center;">
        <button type="button" class="tools-trash-btn" title="Remove PDF" onclick="toolsRemoveMergerFile(${idx})">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
          </svg>
        </button>
      </td>
    </tr>
  `).join("");
}

function toolsOnPdfDragStart(e, idx) {
  toolsDragSrcIdx = idx;
  e.dataTransfer.effectAllowed = "move";
  if (e.currentTarget) e.currentTarget.classList.add("dragging");
}

function toolsOnPdfDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  const tr = e.currentTarget;
  if (tr && !tr.classList.contains("drag-over")) tr.classList.add("drag-over");
}

function toolsOnPdfDragLeave(e) {
  if (e.currentTarget) e.currentTarget.classList.remove("drag-over");
}

function toolsOnPdfDrop(e, targetIdx) {
  e.preventDefault();
  if (e.currentTarget) e.currentTarget.classList.remove("drag-over");
  if (toolsDragSrcIdx === null || toolsDragSrcIdx === targetIdx) return;
  const moved = toolsMergerFiles.splice(toolsDragSrcIdx, 1)[0];
  toolsMergerFiles.splice(targetIdx, 0, moved);
  toolsDragSrcIdx = null;
  toolsRenderMergerTable();
}

function toolsOnPdfDragEnd(e) {
  toolsDragSrcIdx = null;
  document.querySelectorAll("#tools-pdf-tbody tr").forEach((tr) => {
    tr.classList.remove("dragging", "drag-over");
  });
}

function toolsAppendUniquePdfs(filesList) {
  const existing = new Set(toolsMergerFiles.map((f) => f.path.toLowerCase()));
  let added = 0;
  for (const f of filesList) {
    if (f && f.path && !existing.has(f.path.toLowerCase())) {
      toolsMergerFiles.push(f);
      existing.add(f.path.toLowerCase());
      added++;
    }
  }
  toolsRenderMergerTable();
  return added;
}

async function toolsAutoAddSystemPdfs() {
  try {
    showFloatingToast("Scanning PDF folders...", "info");
    const resJson = await invokeTauri("tools_scan_system_pdfs");
    const res = typeof resJson === "string" ? JSON.parse(resJson) : resJson;
    if (res && res.success) {
      const files = res.files || [];
      if (!files.length) {
        showFloatingToast("No generated PDFs found in configured folders.", "warning");
        return;
      }
      const added = toolsAppendUniquePdfs(files);
      showFloatingToast(
        added > 0 ? `Added ${added} PDF(s) to merger queue.` : "All system PDFs are already listed.",
        added > 0 ? "success" : "info"
      );
    }
  } catch (err) {
    showFloatingToast("Failed to scan system PDFs: " + err, "error");
  }
}

async function toolsBrowsePdfFiles() {
  try {
    const selected = await invokeTauri("tools_browse_pdf_files");
    if (!selected || !selected.length) return;
    const resJson = await invokeTauri("tools_inspect_pdfs", { paths: selected });
    const res = typeof resJson === "string" ? JSON.parse(resJson) : resJson;
    if (res && res.success) {
      const added = toolsAppendUniquePdfs(res.files || []);
      if (added > 0) showFloatingToast(`Added ${added} selected PDF(s).`, "success");
    }
  } catch (err) {
    showFloatingToast("Failed to browse PDFs: " + err, "error");
  }
}

function toolsClearMergerFiles() {
  toolsMergerFiles = [];
  const nameInput = document.getElementById("tools-merged-filename");
  if (nameInput) nameInput.value = toolsDefaultMergedFilename();
  toolsRenderMergerTable();
}

function toolsRemoveMergerFile(idx) {
  toolsMergerFiles.splice(idx, 1);
  toolsRenderMergerTable();
}

async function toolsExecutePdfMerge() {
  if (!toolsMergerFiles.length) {
    showFloatingToast("Please add at least one PDF file to merge.", "warning");
    return;
  }
  const nameEl = document.getElementById("tools-merged-filename");
  const outName = (nameEl ? nameEl.value.trim() : "") || toolsDefaultMergedFilename();
  const btn = document.getElementById("tools-btn-merge");
  if (btn) {
    btn.disabled = true;
    btn.querySelector("span").textContent = "Merging...";
  }
  try {
    const paths = toolsMergerFiles.map((f) => f.path);
    const resJson = await invokeTauri("tools_merge_pdfs", { paths, outputName: outName });
    const res = typeof resJson === "string" ? JSON.parse(resJson) : resJson;
    if (res && res.success) {
      if (res.path && typeof showPdfExportToast === "function") {
        showPdfExportToast(res.path, "Merged PDF");
      } else {
        showFloatingToast(`Merged ${res.pages} pages into ${res.name}`, "success");
      }
    }
  } catch (err) {
    showFloatingToast("PDF Merge Error: " + err, "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Merge";
    }
  }
}

// --- TAB 3: QUOTATION ---
async function toolsLoadQuotationTab() {
  try {
    const [initData, savedList] = await Promise.all([
      invokeTauri("tools_get_quotation_init"),
      invokeTauri("tools_list_saved_quotations")
    ]);
    toolsQuoteInitData = initData;
    toolsSavedQuotations = Array.isArray(savedList) ? savedList : [];
    toolsCurrentQuoteNo = initData.next_quotation_no || "Q-001";

    // Tax Mode slabs from DB (with default tax slab)
    const taxSel = document.getElementById("tools-quote-tax");
    if (taxSel) {
      const slabs = Array.isArray(initData.tax_slabs) ? initData.tax_slabs : [];
      const opts = slabs.map((s) => {
        const label = s.total_rate > 0
          ? `${s.name} (${s.total_rate}% - CGST ${s.cgst_rate}% + SGST ${s.sgst_rate}%)`
          : `${s.name} (0%)`;
        return `<option value="${escapeHtml(label)}" data-slab-name="${escapeHtml(s.name)}" data-default="${s.is_default ? '1' : '0'}">${escapeHtml(label)}</option>`;
      });
      opts.push(`<option value="Non-Tax (Regular / 0%)" data-slab-name="NON_TAX">Non-Tax (Regular / 0%)</option>`);
      taxSel.innerHTML = opts.join("");
    }

    // Company dropdown
    const cmpSel = document.getElementById("tools-quote-company");
    if (cmpSel && initData.profiles) {
      cmpSel.innerHTML = initData.profiles
        .map((p) => `<option value="${escapeHtml(p.company)}">${escapeHtml(p.company)}</option>`)
        .join("");
      const preethiIdx = initData.profiles.findIndex((p) => p.company.toUpperCase().includes("PREETHI"));
      if (preethiIdx >= 0) cmpSel.selectedIndex = preethiIdx;
      toolsOnQuoteCompanyChanged(true);
    }

    // Clients datalist (active clients first)
    const dl = document.getElementById("tools-quote-clients-datalist");
    if (dl) {
      const orderedClients = (initData.clients && initData.clients.length) ? initData.clients : getAllClientNames();
      dl.innerHTML = orderedClients.map((c) => `<option value="${escapeHtml(c)}"></option>`).join("");
    }

    // Details dropdown
    const detSel = document.getElementById("tools-quote-details");
    if (detSel && initData.details) {
      detSel.innerHTML = initData.details.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
    }

    // Formats dropdown (include empty placeholder so Format is explicitly chosen & clears on + Add)
    const fmtSel = document.getElementById("tools-quote-format");
    if (fmtSel && initData.formats) {
      fmtSel.innerHTML = `<option value="">-- Select Format --</option>` +
        initData.formats
          .map((f) => `<option value="${escapeHtml(f.name)}" data-rate="${f.default_rate}">${escapeHtml(f.name)}</option>`)
          .join("");
      fmtSel.value = "";
    }

    toolsPopulateSavedQuotationsSelect();
  } catch (err) {
    console.error("Quotation init error:", err);
  }
}

function toolsPopulateSavedQuotationsSelect(selectedQNo = "") {
  const sel = document.getElementById("tools-quote-saved");
  if (!sel) return;
  let html = `<option value="">-- New Quotation --</option>`;
  for (const q of toolsSavedQuotations) {
    html += `<option value="${escapeHtml(q.quotation_no)}">${escapeHtml(q.quotation_no)} - ${escapeHtml(q.client_name)} (${formatINR(q.grand_total)})</option>`;
  }
  sel.innerHTML = html;
  if (selectedQNo) sel.value = selectedQNo;
}

function toolsOnQuoteCompanyChanged(skipRender = false) {
  const cmpSel = document.getElementById("tools-quote-company");
  const taxSel = document.getElementById("tools-quote-tax");
  if (!cmpSel || !taxSel || !toolsQuoteInitData) return;
  const co = cmpSel.value;
  const prof = (toolsQuoteInitData.profiles || []).find((p) => p.company === co);
  const isTaxCo = (prof && prof.profile.toLowerCase().includes("tax") && !prof.profile.toLowerCase().includes("regular")) || co.toUpperCase().includes("PREETHI");

  if (isTaxCo) {
    taxSel.disabled = false;
    const defName = (toolsQuoteInitData.default_gst || "").trim().toLowerCase();
    const opts = Array.from(taxSel.options);
    const matchOpt = opts.find((o) => (o.dataset.slabName || "").trim().toLowerCase() === defName)
      || opts.find((o) => o.dataset.default === "1")
      || opts.find((o) => o.dataset.slabName !== "NON_TAX");
    if (matchOpt) taxSel.value = matchOpt.value;
  } else {
    taxSel.value = "Non-Tax (Regular / 0%)";
    taxSel.disabled = true;
  }
  if (!skipRender && toolsQuoteItems.length > 0) {
    toolsCompileAndRenderQuotationPreview();
  }
}

function toolsOnQuoteFormatChanged() {
  const fmtSel = document.getElementById("tools-quote-format");
  const rateInput = document.getElementById("tools-quote-rate");
  const wInput = document.getElementById("tools-quote-w");
  const hInput = document.getElementById("tools-quote-h");
  const colInput = document.getElementById("tools-quote-col");
  if (!fmtSel) return;
  const fmtName = (fmtSel.value || "").trim().toLowerCase();
  const opt = fmtSel.options[fmtSel.selectedIndex];
  const r = opt ? parseFloat(opt.dataset.rate || "0") : 0;
  if (rateInput && r > 0) rateInput.value = r;

  if (fmtName === "a3" || fmtName === "a4" || fmtName === "min" || fmtName === "minimum") {
    if (wInput) wInput.value = "1";
    if (hInput) hInput.value = "1";
    if (colInput) {
      setTimeout(() => { colInput.focus(); colInput.select(); }, 10);
    }
  }
}

function toolsOnQuoteHeaderChanged() {
  if (toolsQuoteItems.length > 0) {
    toolsCompileAndRenderQuotationPreview();
  }
}

function toolsRenderQuoteItemsMiniList() {
  const box = document.getElementById("tools-quote-items-list");
  if (!box) return;
  if (!toolsQuoteItems.length) {
    box.style.display = "none";
    box.innerHTML = "";
    return;
  }
  box.style.display = "block";
  let sno = 0;
  box.innerHTML = toolsQuoteItems.map((it, i) => {
    const fn = (it.file_name || "").trim();
    const labelHtml = fn
      ? `<strong>${++sno}.</strong> ${escapeHtml(fn)}`
      : `<span style="color:#64748B;font-style:italic;">(No file name)</span>`;
    return `
    <div class="tools-quote-item-chip">
      <span>${labelHtml} <span style="color:#64748B;">(${escapeHtml(it.details)} · ${escapeHtml(it.format_name || "")} · ${it.size_w}×${it.size_h} · ${it.color}c)</span></span>
      <span style="display:inline-flex;align-items:center;gap:8px;font-weight:700;">
        ${formatINR(it.amount)}
        <button type="button" class="tools-trash-btn" style="width:22px;height:22px;" title="Remove item" onclick="toolsRemoveQuoteItem(${i})">×</button>
      </span>
    </div>
  `;
  }).join("");
}

function toolsRemoveQuoteItem(idx) {
  toolsQuoteItems.splice(idx, 1);
  toolsRenderQuoteItemsMiniList();
  toolsCompileAndRenderQuotationPreview();
}

function toolsAddQuoteItem() {
  const clEl = document.getElementById("tools-quote-client");
  const fnEl = document.getElementById("tools-quote-filename");
  const detEl = document.getElementById("tools-quote-details");
  const fmtEl = document.getElementById("tools-quote-format");
  const wEl = document.getElementById("tools-quote-w");
  const hEl = document.getElementById("tools-quote-h");
  const colEl = document.getElementById("tools-quote-col");
  const rateEl = document.getElementById("tools-quote-rate");

  const clientName = (clEl?.value || "").trim();
  const fileName = (fnEl?.value || "").trim();
  const fmtName = (fmtEl?.value || "").trim();
  const wRaw = (wEl?.value || "").trim();
  const hRaw = (hEl?.value || "").trim();
  const colRaw = (colEl?.value || "").trim();
  const rateRaw = (rateEl?.value || "").trim();

  if (!clientName) { showFloatingToast("Please enter Client Name.", "warning"); clEl?.focus(); return; }
  if (!fmtName) { showFloatingToast("Please select Format.", "warning"); fmtEl?.focus(); return; }

  const w = parseFloat(wRaw);
  const h = parseFloat(hRaw);
  const col = parseInt(colRaw, 10);
  const rate = parseFloat(rateRaw);

  if (!wRaw || isNaN(w) || w <= 0) { showFloatingToast("Please enter Width.", "warning"); wEl?.focus(); return; }
  if (!hRaw || isNaN(h) || h <= 0) { showFloatingToast("Please enter Height.", "warning"); hEl?.focus(); return; }
  if (!colRaw || isNaN(col) || col <= 0) { showFloatingToast("Please enter Colors.", "warning"); colEl?.focus(); return; }
  if (!rateRaw || isNaN(rate) || rate < 0) { showFloatingToast("Please enter Rate.", "warning"); rateEl?.focus(); return; }

  // Match V30 formula: fixed rate (>= 10 or size <= 1x1) vs sq-in rate
  const amt = (rate >= 10.0 || (w <= 1.0 && h <= 1.0))
    ? Math.round(col * rate * 100) / 100
    : Math.round(w * h * rate * col * 100) / 100;

  toolsQuoteItems.push({
    file_name: fileName,
    details: detEl?.value || "",
    format_name: fmtName,
    size_w: w,
    size_h: h,
    color: col,
    rate: rate,
    amount: amt
  });

  // Clear all item fields except client name so user can add another entry
  if (fnEl) fnEl.value = "";
  if (fmtEl) fmtEl.value = "";
  if (wEl) wEl.value = "";
  if (hEl) hEl.value = "";
  if (colEl) colEl.value = "";
  if (rateEl) rateEl.value = "";
  if (fnEl) fnEl.focus();

  toolsRenderQuoteItemsMiniList();
  toolsCompileAndRenderQuotationPreview();
}

async function toolsResetQuoteInputs() {
  toolsQuoteItems = [];
  toolsQuotePreviewPages = [];
  toolsQuoteGrandTotal = 0;
  const savedSel = document.getElementById("tools-quote-saved");
  if (savedSel) savedSel.value = "";
  const clEl = document.getElementById("tools-quote-client");
  if (clEl) clEl.value = "";
  const fnEl = document.getElementById("tools-quote-filename");
  if (fnEl) fnEl.value = "";
  const fmtEl = document.getElementById("tools-quote-format");
  if (fmtEl) fmtEl.value = "";
  const wEl = document.getElementById("tools-quote-w");
  if (wEl) wEl.value = "";
  const hEl = document.getElementById("tools-quote-h");
  if (hEl) hEl.value = "";
  const colEl = document.getElementById("tools-quote-col");
  if (colEl) colEl.value = "";
  const rateEl = document.getElementById("tools-quote-rate");
  if (rateEl) rateEl.value = "";
  toolsOnQuoteCompanyChanged(true);
  try {
    toolsCurrentQuoteNo = await invokeTauri("tools_get_next_quotation_no");
  } catch (_) {
    toolsCurrentQuoteNo = "Q-001";
  }
  toolsRenderQuoteItemsMiniList();
  toolsShowEmptyQuotePreview();
}

function toolsShowEmptyQuotePreview() {
  const box = document.getElementById("tools-quote-preview-box");
  const empty = document.getElementById("tools-quote-empty-msg");
  const pagesEl = document.getElementById("tools-quote-preview-pages");
  const statusEl = document.getElementById("tools-quote-status");
  if (box) box.classList.remove("has-preview");
  if (empty) empty.style.display = "block";
  if (pagesEl) {
    pagesEl.style.display = "none";
    pagesEl.innerHTML = "";
  }
  if (statusEl) {
    statusEl.textContent = "Empty";
    statusEl.classList.remove("has-total");
  }
}

function toolsBuildQuotePayload(renderPreview = true, mode = "preview") {
  const d = new Date();
  const isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return {
    quotation_no: toolsCurrentQuoteNo || "Q-001",
    date: isoDate,
    company: document.getElementById("tools-quote-company")?.value || "GARVI SCREEN PRINTING",
    client_name: (document.getElementById("tools-quote-client")?.value || "").trim() || "Valued Client",
    tax_mode: document.getElementById("tools-quote-tax")?.value || "GST 5% (CGST 2.5% + SGST 2.5%)",
    items: toolsQuoteItems,
    render_preview: renderPreview,
    mode
  };
}

async function toolsCompileAndRenderQuotationPreview() {
  if (!toolsQuoteItems.length) {
    toolsShowEmptyQuotePreview();
    return;
  }
  const statusEl = document.getElementById("tools-quote-status");
  if (statusEl) statusEl.textContent = "Rendering...";
  try {
    const payload = toolsBuildQuotePayload(true, "preview");
    const resJson = await invokeTauri("tools_preview_quotation", { payloadJson: JSON.stringify(payload) });
    const res = typeof resJson === "string" ? JSON.parse(resJson) : resJson;
    if (res && res.success) {
      toolsQuotePreviewPages = res.pages || [];
      toolsQuoteGrandTotal = res.grand_total || 0;
      const box = document.getElementById("tools-quote-preview-box");
      const empty = document.getElementById("tools-quote-empty-msg");
      const pagesEl = document.getElementById("tools-quote-preview-pages");
      if (box) box.classList.add("has-preview");
      if (empty) empty.style.display = "none";
      if (pagesEl) {
        pagesEl.style.display = "flex";
        pagesEl.innerHTML = toolsQuotePreviewPages.map((src) => `<img src="${src}" alt="Quotation Preview" />`).join("");
      }
      if (statusEl) {
        statusEl.textContent = `Total: ${formatINR(toolsQuoteGrandTotal)}`;
        statusEl.classList.add("has-total");
      }
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = "Preview Error";
    console.error("Quotation preview error:", err);
  }
}

async function toolsOnSavedQuoteSelected() {
  const qNo = document.getElementById("tools-quote-saved")?.value;
  if (!qNo) {
    await toolsResetQuoteInputs();
    return;
  }
  const q = toolsSavedQuotations.find((item) => item.quotation_no === qNo);
  if (!q) return;

  toolsCurrentQuoteNo = q.quotation_no;
  const cmpSel = document.getElementById("tools-quote-company");
  if (cmpSel && q.company) cmpSel.value = q.company;
  const clEl = document.getElementById("tools-quote-client");
  if (clEl) clEl.value = q.client_name || "";
  const taxSel = document.getElementById("tools-quote-tax");
  if (taxSel && q.tax_mode) taxSel.value = q.tax_mode;

  try {
    toolsQuoteItems = JSON.parse(q.items_json || "[]");
  } catch (_) {
    toolsQuoteItems = [];
  }
  toolsRenderQuoteItemsMiniList();
  await toolsCompileAndRenderQuotationPreview();
}

async function toolsSaveQuotation(silent = false, renderPreview = false) {
  if (!toolsQuoteItems.length) {
    showFloatingToast("No quotation details to save.", "warning");
    return null;
  }
  try {
    const payload = toolsBuildQuotePayload(renderPreview, "save");
    const resJson = await invokeTauri("tools_save_quotation", { payloadJson: JSON.stringify(payload) });
    const res = typeof resJson === "string" ? JSON.parse(resJson) : resJson;
    if (res && res.success) {
      toolsSavedQuotations = await invokeTauri("tools_list_saved_quotations");
      toolsPopulateSavedQuotationsSelect(res.quotation_no);
      if (!silent) {
        showFloatingToast(`Quotation #${res.quotation_no} saved successfully!`, "success");
      }
      return res;
    }
  } catch (err) {
    showFloatingToast("Failed to save quotation: " + err, "error");
  }
  return null;
}

async function toolsExportPdfQuotation() {
  const res = await toolsSaveQuotation(true, false);
  if (res && res.path) {
    if (typeof showPdfExportToast === "function") {
      showPdfExportToast(res.path, "Quotation");
    } else {
      showFloatingToast("Quotation PDF exported!", "success");
    }
  }
}

async function toolsPrintQuotation() {
  if (!toolsQuoteItems.length) {
    showFloatingToast("Add at least one item before printing.", "warning");
    return;
  }
  cpCurrentDocType = "quotation";
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");
  const titleEl = document.getElementById("custom-print-modal-title");
  if (titleEl) titleEl.textContent = `Print Quotation - ${toolsCurrentQuoteNo}`;
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (sheet) {
    sheet.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;">Loading Document...</div>';
  }
  openModal("modal-custom-print-dialog");
  populateCustomPrintPrinters();

  const res = await toolsSaveQuotation(true, true);
  if (res && res.pages && res.pages.length > 0) {
    cpCurrentPdfPath = res.path || null;
    cpDocPages = res.pages;
    cpCurrentPageIndex = 0;
    updateCustomPrintPreview();
  } else {
    showFloatingToast("Unable to render quotation pages for print.", "error");
  }
}

async function toolsDeleteSelectedQuotation() {
  const qNo = document.getElementById("tools-quote-saved")?.value;
  if (!qNo) {
    await toolsResetQuoteInputs();
    return;
  }
  try {
    await invokeTauri("tools_delete_quotation", { quotationNo: qNo });
    showFloatingToast(`Quotation ${qNo} deleted.`, "success");
    toolsSavedQuotations = await invokeTauri("tools_list_saved_quotations");
    toolsPopulateSavedQuotationsSelect("");
    await toolsResetQuoteInputs();
  } catch (err) {
    showFloatingToast("Delete error: " + err, "error");
  }
}

// --- TAB 4: PAYMENT REMINDER & WHATSAPP SLIP ---
async function toolsLoadReminderClients() {
  try {
    const clients = await invokeTauri("tools_list_outstanding_clients");
    toolsReminderClients = Array.isArray(clients) ? clients : [];
    toolsFilterAndRenderReminderClients();
  } catch (err) {
    console.error("Reminder clients load error:", err);
  }
}

function toolsFilterAndRenderReminderClients() {
  const sortMode = document.getElementById("tools-rem-sort")?.value || "high";
  const items = [...toolsReminderClients];
  if (sortMode === "high") {
    items.sort((a, b) => (b.balance || 0) - (a.balance || 0));
  } else if (sortMode === "low") {
    items.sort((a, b) => (a.balance || 0) - (b.balance || 0));
  } else {
    items.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  }
  toolsReminderFiltered = items;

  const listEl = document.getElementById("tools-rem-client-list");
  if (!listEl) return;

  if (!items.length) {
    listEl.innerHTML = `<div style="padding:28px;text-align:center;color:#64748B;">All client accounts are settled (0 outstanding balances).</div>`;
    toolsSelectedReminderClient = null;
    return;
  }

  const selectedId = toolsSelectedReminderClient ? toolsSelectedReminderClient.id : items[0].id;
  listEl.innerHTML = items.map((c, idx) => `
    <div class="tools-rem-client-row ${c.id === selectedId ? "selected" : ""}" onclick="toolsSelectReminderClient(${idx})">
      <div class="tools-rem-row-left">
        <div class="tools-rem-radio"></div>
        <div style="min-width:0;">
          <div class="tools-rem-cname">${escapeHtml(c.name)}</div>
          <div class="tools-rem-cmeta">
            <span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
              </svg>
              ${escapeHtml(c.phone || "-")}
            </span>
            <span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
              </svg>
              Pending Bills
            </span>
          </div>
        </div>
      </div>
      <div class="tools-rem-bal-pill">${formatINR(c.balance)}</div>
    </div>
  `).join("");

  const activeIdx = Math.max(0, items.findIndex((c) => c.id === selectedId));
  toolsSelectReminderClient(activeIdx);
}

async function toolsSelectReminderClient(idx) {
  const c = toolsReminderFiltered[idx];
  if (!c) return;
  toolsSelectedReminderClient = c;

  document.querySelectorAll(".tools-rem-client-row").forEach((el, i) => {
    el.classList.toggle("selected", i === idx);
  });

  const nameEl = document.getElementById("tools-rem-client-name");
  const metaEl = document.getElementById("tools-rem-client-meta");
  const balEl = document.getElementById("tools-rem-total-bal");
  const dueEl = document.getElementById("tools-rem-due-date");
  const lastPayEl = document.getElementById("tools-rem-last-pay");

  if (nameEl) nameEl.textContent = c.name;
  if (metaEl) metaEl.textContent = `${c.phone || "-"}  |  GSTIN: ${c.gst || "Non GST"}`;
  if (balEl) balEl.textContent = formatINR(c.balance);

  try {
    const det = await invokeTauri("tools_get_reminder_client_details", {
      clientId: c.id,
      balance: c.balance,
      isGst: !!c.is_gst,
      gst: c.gst || ""
    });
    toolsSelectedReminderDetails = det;
    if (dueEl) dueEl.textContent = det.oldest_due_date || "None";
    if (lastPayEl) lastPayEl.textContent = det.last_payment_date || "None";
    toolsUpdateReminderMessage(c, det);
  } catch (err) {
    console.error("Reminder details error:", err);
  }
}

function toolsUpdateReminderMessage(c, det) {
  const msgEl = document.getElementById("tools-rem-message");
  if (!msgEl || !c) return;
  const coName = (det && det.co_name) || (c.is_gst ? "PREETHI ARTS" : "VENPA DESIGNERS");
  const coPhone = (det && det.co_phone) || "97912 66686";
  const todayStr = toolsTodayDmy();

  const contactPerson = ((det && det.contact_person) || c.contact_person || "").trim();
  const salutationRaw = ((det && det.salutation) || c.salutation || "").trim();
  const city = ((det && det.city) || c.city || "").trim();

  let greetingHeader = `Dear ${c.name},`;
  if (contactPerson) {
    const sal = salutationRaw
      ? (salutationRaw.endsWith(".") ? salutationRaw : `${salutationRaw}.`)
      : "";
    greetingHeader =
      `Dear ${sal}${contactPerson},\n` +
      `        ${c.name},` +
      (city ? `\n        ${city}.` : "");
  }

  msgEl.value =
    `${greetingHeader}\n\n` +
    `Greetings from ${coName}.\n` +
    `This is a gentle reminder that an outstanding balance of *${formatINR(c.balance)}* is pending on your account as of *${todayStr}*.\n\n` +
    `Kindly arrange to clear the balance at your earliest convenience. Please share the payment reference or transaction screenshot after transfer.\n\n` +
    `Thank you,\n` +
    `${coName}\n` +
    `Contact: ${coPhone}`;
}

async function toolsCopyReminderMessage() {
  const msg = (document.getElementById("tools-rem-message")?.value || "").trim();
  if (!msg) {
    showFloatingToast("No reminder message to copy.", "warning");
    return;
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(msg);
    } else {
      const ta = document.getElementById("tools-rem-message");
      ta.select();
      document.execCommand("copy");
    }
    showFloatingToast("Payment reminder copied to clipboard for WhatsApp!", "success");
  } catch (err) {
    showFloatingToast("Failed to copy message: " + err, "error");
  }
}

async function toolsGenerateReminderPdf() {
  const c = toolsSelectedReminderClient;
  if (!c) {
    showFloatingToast("Please select an outstanding client.", "warning");
    return;
  }
  try {
    const payload = {
      client_name: c.name,
      phone: c.phone || "-",
      gst: c.gst || "Non GST",
      is_gst: !!c.is_gst,
      balance: c.balance || 0
    };
    const resJson = await invokeTauri("tools_generate_reminder_pdf", { payloadJson: JSON.stringify(payload) });
    const res = typeof resJson === "string" ? JSON.parse(resJson) : resJson;
    if (res && res.success) {
      if (res.path && typeof showPdfExportToast === "function") {
        showPdfExportToast(res.path, "Payment Reminder");
      } else {
        showFloatingToast("Payment Reminder PDF generated!", "success");
      }
    }
  } catch (err) {
    showFloatingToast("Failed to generate reminder PDF: " + err, "error");
  }
}

// ==========================================
// 14. SETTINGS & PROFILES (V3.0 HIGH-DPI RECONSTRUCTION)
// ==========================================
let currentActiveSettingsTab = "general";
let currentCompanyProfilesList = [];
let currentAppSettingsData = null;
let currentUsersList = [];
let currentTaxSlabsList = [];
let currentGstDueDatesList = [];
let currentNotificationSettings = null;

function switchSettingsTab(tabKey) {
  currentActiveSettingsTab = tabKey;
  document.querySelectorAll(".settings-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.settingsTab === tabKey);
  });
  document.querySelectorAll(".settings-tab-content").forEach(pane => {
    pane.classList.remove("active");
  });
  const activePane = document.getElementById(`set-pane-${tabKey}`);
  if (activePane) activePane.classList.add("active");
}

function calculateDueDaysLeft(dmyStr) {
  if (!dmyStr) return "0 days left";
  try {
    const parts = dmyStr.trim().split("-");
    if (parts.length === 3) {
      // DD-MM-YYYY
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      const target = new Date(year, month, day);
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      const diffMs = target - now;
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays < 0) return `${Math.abs(diffDays)} days overdue`;
      if (diffDays === 0) return "Due today";
      return `${diffDays} days left`;
    }
  } catch (_) { }
  return "Upcoming";
}

let currentDesignDetailsList = [];
let detectedGarviExePath = null;

async function loadSettingsView() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    if (isTauri) {
      const [profiles, settings, users, slabs, dueDates, notifs, designTypes, garviPath] = await Promise.all([
        invokeTauri("get_company_profiles").catch(() => []),
        invokeTauri("get_app_settings").catch(() => null),
        invokeTauri("list_users").catch(() => []),
        invokeTauri("list_tax_slabs").catch(() => []),
        invokeTauri("list_gst_due_dates").catch(() => []),
        invokeTauri("get_notification_settings").catch(() => null),
        invokeTauri("list_design_job_types").catch(() => []),
        invokeTauri("detect_garvi_assistant").catch(() => null)
      ]);
      currentCompanyProfilesList = Array.isArray(profiles) ? profiles : [];
      currentAppSettingsData = settings;
      currentUsersList = Array.isArray(users) ? users : [];
      currentTaxSlabsList = Array.isArray(slabs) ? slabs : [];
      currentGstDueDatesList = Array.isArray(dueDates) ? dueDates : [];
      currentNotificationSettings = notifs;
      currentDesignDetailsList = Array.isArray(designTypes) ? designTypes : [];
      detectedGarviExePath = garviPath || null;

      // Month-end auto-update for GST due dates (runs once in the final 2 days of month or if dates empty)
      const gNow = getGlobalAppDate();
      const monthEndDay = new Date(gNow.getFullYear(), gNow.getMonth() + 1, 0).getDate();
      const monthKey = `${gNow.getFullYear()}-${String(gNow.getMonth() + 1).padStart(2, "0")}`;
      const hasBlankDue = currentGstDueDatesList.some(d => !String(d.due_date || "").trim());
      if ((gNow.getDate() >= monthEndDay - 1 && localStorage.getItem("gstDueAutoMonth") !== monthKey) || hasBlankDue) {
        try {
          const updatedDates = await invokeTauri("auto_update_gst_due_dates");
          if (Array.isArray(updatedDates) && updatedDates.length) {
            currentGstDueDatesList = updatedDates;
            localStorage.setItem("gstDueAutoMonth", monthKey);
          }
        } catch (_) {}
      }
    } else {
      currentCompanyProfilesList = (window.DB_DATA && window.DB_DATA.profiles) || [];
      currentAppSettingsData = (window.DB_DATA && window.DB_DATA.settings && window.DB_DATA.settings[0]) || {};
      currentUsersList = (window.DB_DATA && window.DB_DATA.login_users) || [];
      currentTaxSlabsList = (window.DB_DATA && window.DB_DATA.tax_slabs) || [];
      currentGstDueDatesList = (window.DB_DATA && window.DB_DATA.gst_due_dates) || [];
      currentDesignDetailsList = ["Chest", "Back", "Sleeve", "Front", "Bottom", "All sets"];
      currentNotificationSettings = {
        in_app: (window.DB_DATA && window.DB_DATA.settings_not_in_app && window.DB_DATA.settings_not_in_app[0]) || {},
        system: (window.DB_DATA && window.DB_DATA.settings_not_sys && window.DB_DATA.settings_not_sys[0]) || {}
      };
    }

    populateGeneralSettingsTab();
    populateCompanyProfileTab();
    populateAccountsTab();
    populateGstSettingsTab();
    populateTemplatesTab();
    populateNotificationsTab();
    populateBackupTab();
  } catch (err) {
    console.error("Error loading settings view:", err);
  }
}

function populateGeneralSettingsTab() {
  if (!currentAppSettingsData) return;
  const s = currentAppSettingsData;

  const chkPdf = document.getElementById("set-gen-pdf-print");
  if (chkPdf) chkPdf.checked = (String(s.pdf_generation || "").toLowerCase() === "yes");

  const chkPending = document.getElementById("set-gen-pending-notify");
  if (chkPending) {
    const pVal = String(s.pending_delivery || "No").trim().toLowerCase();
    chkPending.checked = (pVal === "yes" || pVal === "true" || pVal === "1");
  }

  const selInvName = document.getElementById("set-gen-invoice-name");
  if (selInvName) {
    const rawInvName = String(s.invoice_name || "Invoice").trim().toLowerCase();
    selInvName.value = rawInvName.includes("bill") ? "Bill" : "Invoice";
  }

  const selDesDetails = document.getElementById("set-gen-design-details");
  if (selDesDetails && Array.isArray(currentDesignDetailsList) && currentDesignDetailsList.length > 0) {
    selDesDetails.innerHTML = currentDesignDetailsList
      .map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`)
      .join("");
  }

  const txtDesign = document.getElementById("set-gen-design-path");
  if (txtDesign) txtDesign.value = s.design_path || "";

  const txtPdf = document.getElementById("set-gen-pdf-path");
  if (txtPdf) txtPdf.value = s.pdf_path || "";

  const txtGarvi = document.getElementById("set-gen-garvi-path");
  const chkAutoGarvi = document.getElementById("set-gen-auto-garvi");
  if (txtGarvi) {
    const rawGarvi = (s.folder || "").trim();
    if (rawGarvi && rawGarvi.toLowerCase().includes("garvi") && !rawGarvi.endsWith("My Invoices/") && !rawGarvi.endsWith("My Invoices\\")) {
      txtGarvi.value = rawGarvi;
    } else if (detectedGarviExePath) {
      txtGarvi.value = detectedGarviExePath;
    } else {
      txtGarvi.value = rawGarvi;
    }
    if (chkAutoGarvi) {
      chkAutoGarvi.checked = !!(detectedGarviExePath || (txtGarvi.value && txtGarvi.value.trim().length > 0));
    }
  }

  // Sequences
  const elTaxInv = document.getElementById("set-doc-tax-inv");
  if (elTaxInv) elTaxInv.value = s.tax_invoice_no || 1;

  const elRegInv = document.getElementById("set-doc-reg-inv");
  if (elRegInv) elRegInv.value = s.regular_invoice_no || 1;

  const elTaxDc = document.getElementById("set-doc-tax-dc");
  if (elTaxDc) elTaxDc.value = s.tax_delivery_no || 1;

  const elRegDc = document.getElementById("set-doc-reg-dc");
  if (elRegDc) elRegDc.value = s.regular_delivery_no || 1;

  const elRec = document.getElementById("set-doc-receipt");
  if (elRec) elRec.value = s.payment_receipt_no || 1;

  const elTerms = document.getElementById("set-gen-terms");
  if (elTerms) elTerms.value = s.terms || "1. Goods once sold cannot be returned.\n2. Subject to Tirupur jurisdiction.";
}

function populateCompanyProfileTab() {
  const selProfile = document.getElementById("set-prof-selector");
  const profileType = (selProfile ? selProfile.value : "Tax Invoice").trim();

  let prof = (currentCompanyProfilesList || []).find(p => (p.profile || "").toLowerCase() === profileType.toLowerCase());
  if (!prof && currentCompanyProfilesList.length > 0) {
    prof = currentCompanyProfilesList[0];
  }
  if (!prof) prof = {};

  const elCompany = document.getElementById("set-prof-company");
  if (elCompany) elCompany.value = prof.company || "";

  const elFirst = document.getElementById("set-prof-first-name");
  if (elFirst) elFirst.value = prof.first_name || "";

  const elLast = document.getElementById("set-prof-last-name");
  if (elLast) elLast.value = prof.last_name || "";

  const elEmail = document.getElementById("set-prof-email");
  if (elEmail) elEmail.value = prof.email || "";

  const elPhone = document.getElementById("set-prof-phone");
  if (elPhone) elPhone.value = prof.phone_no || "";

  const elAdd1 = document.getElementById("set-prof-add1");
  if (elAdd1) elAdd1.value = prof.add1 || "";

  const elAdd2 = document.getElementById("set-prof-add2");
  if (elAdd2) elAdd2.value = prof.add2 || "";

  const elCity = document.getElementById("set-prof-city");
  if (elCity) elCity.value = prof.city || "";

  const elState = document.getElementById("set-prof-state");
  if (elState) elState.value = prof.state || "";

  const elBank = document.getElementById("set-prof-bank");
  if (elBank) elBank.value = prof.bank || "";

  const elAcc = document.getElementById("set-prof-acc");
  if (elAcc) elAcc.value = prof.ac_no || "";

  const elAccName = document.getElementById("set-prof-acc-name");
  if (elAccName) elAccName.value = prof.ac_name || "";

  const elIfsc = document.getElementById("set-prof-ifsc");
  if (elIfsc) elIfsc.value = prof.ifsc || "";

  const elUpi = document.getElementById("set-prof-upi");
  if (elUpi) elUpi.value = prof.upi || "";

  const elGst = document.getElementById("set-prof-gst");
  if (elGst) elGst.value = prof.gst || "";

  const elHsn = document.getElementById("set-prof-hsn");
  if (elHsn) elHsn.value = prof.hsn || "";

  // Logo Preview
  const logoImg = document.getElementById("set-prof-logo-img");
  const logoHolder = document.getElementById("set-prof-logo-placeholder");
  if (logoImg && logoHolder) {
    if (prof.logo) {
      logoImg.dataset.savedPath = prof.logo;
      if (prof.logo.startsWith("data:")) {
        logoImg.src = prof.logo;
        logoImg.style.display = "block";
        logoHolder.style.display = "none";
      } else if (window.__TAURI__) {
        invokeTauri("get_image_base64", { path: prof.logo })
          .then(b64 => {
            if (b64) {
              logoImg.src = b64;
              logoImg.style.display = "block";
              logoHolder.style.display = "none";
            }
          })
          .catch(() => {
            logoImg.src = getAssetUrl(prof.logo);
            logoImg.style.display = "block";
            logoHolder.style.display = "none";
          });
      } else {
        logoImg.src = prof.logo;
        logoImg.style.display = "block";
        logoHolder.style.display = "none";
      }
    } else {
      logoImg.dataset.savedPath = "";
      logoImg.style.display = "none";
      logoHolder.style.display = "block";
    }
  }
  if (typeof refreshTopHeaderBrand === "function") refreshTopHeaderBrand();
}

function onCompanyProfileTypeChanged() {
  populateCompanyProfileTab();
}

function uploadCompanyLogo() {
  const inp = document.getElementById("set-prof-logo-input");
  if (inp) inp.click();
}

async function convertImageFileToPngDataUrl(file) {
  const isSvg = (file.type && file.type.includes("svg")) || /\.svg$/i.test(file.name || "");
  let srcUrl = "";
  let shouldRevoke = false;
  let vbW = 0;
  let vbH = 0;

  if (isSvg) {
    let svgText = await file.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");
    const svgEl = doc.documentElement;
    if (svgEl && svgEl.tagName.toLowerCase() === "svg") {
      const vbAttr = svgEl.getAttribute("viewBox");
      if (vbAttr) {
        const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
          vbW = parts[2];
          vbH = parts[3];
        }
      }
      const rawW = parseFloat(svgEl.getAttribute("width") || "0");
      const rawH = parseFloat(svgEl.getAttribute("height") || "0");
      if (!(rawW > 0 && rawH > 0)) {
        const w = vbW > 0 ? vbW : 600;
        const h = vbH > 0 ? vbH : 600;
        svgEl.setAttribute("width", `${w}`);
        svgEl.setAttribute("height", `${h}`);
        svgText = new XMLSerializer().serializeToString(svgEl);
      }
    }
    const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
    srcUrl = URL.createObjectURL(blob);
    shouldRevoke = true;
  } else {
    srcUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => resolve(ev.target.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Failed to decode uploaded image"));
      image.src = srcUrl;
    });

    const natW = img.naturalWidth || img.width || vbW || 600;
    const natH = img.naturalHeight || img.height || vbH || 600;
    // Upscale vector SVGs or tiny logos to crisp 600px max side; cap huge images at 1200px
    const maxSide = Math.max(natW, natH, 1);
    const targetMax = isSvg ? Math.max(600, Math.min(1200, maxSide)) : Math.min(1200, maxSide);
    const scale = targetMax / maxSide;
    const outW = Math.max(1, Math.round(natW * scale));
    const outH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);
    return canvas.toDataURL("image/png");
  } finally {
    if (shouldRevoke && srcUrl) {
      URL.revokeObjectURL(srcUrl);
    }
  }
}

async function onCompanyLogoFileSelected(event) {
  const inputEl = event.target;
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;

  const compName = document.getElementById("set-prof-company")?.value?.trim() || "Company";
  const baseStem = (file.name || "logo").replace(/\.[^/.]+$/, "").trim() || "logo";
  const pngFileName = `${baseStem}.png`;

  try {
    const pngDataUrl = await convertImageFileToPngDataUrl(file);
    const logoImg = document.getElementById("set-prof-logo-img");
    const logoHolder = document.getElementById("set-prof-logo-placeholder");
    if (logoImg && logoHolder) {
      logoImg.src = pngDataUrl;
      logoImg.style.display = "block";
      logoHolder.style.display = "none";
    }
    if (window.__TAURI__) {
      const savedPath = await invokeTauri("save_company_logo", {
        companyName: compName,
        fileName: pngFileName,
        imageData: pngDataUrl
      });
      if (logoImg) logoImg.dataset.savedPath = savedPath;
      showFloatingToast(`Logo converted & saved as PNG: ${savedPath}`, "success", "Logo Saved");
    }
  } catch (err) {
    console.error("Save company logo error:", err);
    showFloatingToast("Failed to process company logo: " + err, "error");
  } finally {
    inputEl.value = "";
  }
}

let currentActiveUser = null;
let modalUserFormPicture = "";

function setAvatarVisual(imgId, svgId, picDataUrl) {
  const imgEl = document.getElementById(imgId);
  const svgEl = document.getElementById(svgId);
  const hasPic = !!(picDataUrl && String(picDataUrl).trim());
  if (imgEl) {
    if (hasPic) {
      imgEl.src = picDataUrl;
      imgEl.style.display = "block";
    } else {
      imgEl.removeAttribute("src");
      imgEl.style.display = "none";
    }
  }
  if (svgEl) {
    svgEl.style.display = hasPic ? "none" : "block";
  }
}

function getEffectiveActiveUser() {
  if (currentActiveUser && currentActiveUser.username) {
    const fresh = (currentUsersList || []).find(u => u.username === currentActiveUser.username);
    if (fresh) {
      currentActiveUser = fresh;
      return fresh;
    }
    return currentActiveUser;
  }
  if (currentUsersList && currentUsersList.length > 0) {
    currentActiveUser = currentUsersList[0];
    return currentActiveUser;
  }
  return { username: "ravikumar", realname: "Ravi Kumar", role: "Admin", email: "-", picture: "" };
}

function refreshUserProfileUI() {
  const u = getEffectiveActiveUser();
  const displayName = u.realname || u.username || "Ravi Kumar";
  const displayRole = u.role || "Admin";
  const pic = u.picture || "";

  const setComp = (currentCompanyProfilesList && currentCompanyProfilesList[0]?.company)
    || document.getElementById("set-prof-company")?.value
    || "GARVI SCREEN PRINTING";

  setAvatarVisual("header-user-avatar-img", "header-user-avatar-svg", pic);
  setAvatarVisual("upm-avatar-img", "upm-avatar-svg", pic);
  setAvatarVisual("set-acc-cur-avatar-img", "set-acc-cur-avatar-svg", pic);

  const upmName = document.getElementById("upm-user-name");
  if (upmName) upmName.textContent = displayName;
  const upmRole = document.getElementById("upm-user-role");
  if (upmRole) upmRole.textContent = displayRole;
  const upmComp = document.getElementById("upm-company-name");
  if (upmComp) upmComp.textContent = setComp;

  const dashWelcome = document.getElementById("dash-welcome-text");
  if (dashWelcome) dashWelcome.textContent = `Welcome Back, ${displayName}`;

  // Show Sign Out button ONLY when more than one user account exists
  const signoutWrap = document.getElementById("upm-signout-wrap");
  if (signoutWrap) {
    signoutWrap.style.display = (currentUsersList && currentUsersList.length > 1) ? "block" : "none";
  }

  const hdrBtn = document.getElementById("header-user-avatar-btn");
  if (hdrBtn) hdrBtn.title = `${displayName} (${displayRole})`;

  if (typeof refreshTopHeaderBrand === "function") refreshTopHeaderBrand();
}

function refreshTopHeaderBrand() {
  const profiles = Array.isArray(currentCompanyProfilesList) ? currentCompanyProfilesList : [];
  const preferred =
    profiles.find((p) => String(p.profile || "").toLowerCase() === "tax invoice" && String(p.company || "").trim()) ||
    profiles.find((p) => String(p.profile || "").toLowerCase() === "regular invoice" && String(p.company || "").trim()) ||
    profiles.find((p) => String(p.company || "").trim()) ||
    profiles[0] ||
    {};

  const inputComp = document.getElementById("set-prof-company")?.value?.trim() || "";
  const brandName = String(preferred.company || inputComp || "Garvi 4.0").trim();
  const brandSub = String(currentAppSettingsData?.invoice_name || "Invoice").trim() || "Invoice";

  const nameEl = document.getElementById("header-brand-name");
  if (nameEl) nameEl.textContent = brandName;

  const subEl = document.getElementById("header-brand-sub");
  if (subEl) subEl.textContent = brandSub;

  const logoEl = document.getElementById("header-brand-logo");
  if (logoEl) {
    logoEl.alt = brandName;
    const rawLogo = String(preferred.logo || "").trim();
    if (!rawLogo) {
      logoEl.src = "garvi_main.svg";
    } else if (rawLogo.startsWith("data:")) {
      logoEl.src = rawLogo;
    } else if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      invokeTauri("get_image_base64", { path: rawLogo })
        .then((b64) => {
          logoEl.src = b64 || "garvi_main.svg";
        })
        .catch(() => {
          logoEl.src = "garvi_main.svg";
        });
    } else {
      logoEl.src = rawLogo;
    }
  }
}
window.refreshTopHeaderBrand = refreshTopHeaderBrand;

function openAboutSplashModal() {
  openModal("modal-about-splash");
}
window.openAboutSplashModal = openAboutSplashModal;

function closeAboutSplashModal() {
  closeModal("modal-about-splash");
}
window.closeAboutSplashModal = closeAboutSplashModal;

function toggleUserProfileMenu(event) {
  if (event) event.stopPropagation();
  const pop = document.getElementById("user-profile-popover");
  if (!pop) return;
  const isOpen = pop.style.display !== "none";
  if (isOpen) {
    pop.style.display = "none";
  } else {
    refreshUserProfileUI();
    pop.style.display = "block";
  }
}

function closeUserProfileMenu() {
  const pop = document.getElementById("user-profile-popover");
  if (pop) pop.style.display = "none";
}

document.addEventListener("click", (e) => {
  const pop = document.getElementById("user-profile-popover");
  if (!pop || pop.style.display === "none") return;
  if (!e.target.closest(".user-menu-anchor")) {
    pop.style.display = "none";
  }
});

function openUserSettingsSection(subTab) {
  closeUserProfileMenu();
  switchTab("settings");
  if (typeof switchSettingsTab === "function") {
    setTimeout(() => switchSettingsTab(subTab), 30);
  }
}

function compressImageFileToAvatar(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject("Failed to read selected image file.");
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject("Invalid image file format.");
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function triggerChangeAccountAvatar() {
  const inp = document.getElementById("set-acc-avatar-input");
  if (inp) inp.click();
}

async function handleAccountAvatarSelected(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  try {
    const dataUrl = await compressImageFileToAvatar(file);
    const active = getEffectiveActiveUser();
    const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
    if (isTauri) {
      await invokeTauri("update_user_picture", { username: active.username, picture: dataUrl });
    }
    active.picture = dataUrl;
    const inList = (currentUsersList || []).find(u => u.username === active.username);
    if (inList) inList.picture = dataUrl;
    currentActiveUser = active;
    refreshUserProfileUI();
    populateAccountsTab();
    showFloatingToast("Profile picture updated!", "success", "Account Updated");
  } catch (err) {
    showFloatingToast("Could not update picture: " + err, "error");
  } finally {
    inputEl.value = "";
  }
}

async function handleModalUserAvatarSelected(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  try {
    const dataUrl = await compressImageFileToAvatar(file);
    modalUserFormPicture = dataUrl;
    setAvatarVisual("user-form-avatar-img", "user-form-avatar-svg", dataUrl);
  } catch (err) {
    showFloatingToast("Could not load picture: " + err, "error");
  } finally {
    inputEl.value = "";
  }
}

function clearModalUserAvatar() {
  modalUserFormPicture = "";
  setAvatarVisual("user-form-avatar-img", "user-form-avatar-svg", "");
}

function openSignOutUserModal() {
  closeUserProfileMenu();
  const quickEl = document.getElementById("login-quick-users");
  const cur = getEffectiveActiveUser();
  if (quickEl) {
    quickEl.innerHTML = (currentUsersList || []).map(u => `
      <button type="button" class="btn btn-outline"
        style="font-size: 12px; padding: 5px 12px; display: inline-flex; align-items: center; gap: 6px; ${u.username === cur.username ? 'border-color: #6366F1; background: #EEF2FF; color: #4338CA;' : ''}"
        onclick="selectQuickLoginUser('${escapeHtml(u.username)}')">
        <span>${escapeHtml(u.realname || u.username)}</span>
        <span style="font-size: 10px; opacity: 0.75;">(${escapeHtml(u.role || 'User')})</span>
      </button>
    `).join("");
  }
  const uInp = document.getElementById("login-modal-username");
  const pInp = document.getElementById("login-modal-password");
  if (uInp) uInp.value = "";
  if (pInp) pInp.value = "";
  openModal("modal-user-login");
  setTimeout(() => uInp?.focus(), 40);
}

function selectQuickLoginUser(username) {
  const uInp = document.getElementById("login-modal-username");
  const pInp = document.getElementById("login-modal-password");
  if (uInp) uInp.value = username;
  if (pInp) {
    pInp.value = "";
    pInp.focus();
  }
}

async function submitUserLogin() {
  const uname = document.getElementById("login-modal-username")?.value.trim() || "";
  const pass = document.getElementById("login-modal-password")?.value || "";
  if (!uname || !pass) {
    showFloatingToast("Please enter username and password.", "warning", "Sign In Required");
    return;
  }
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    let matched = null;
    if (isTauri) {
      matched = await invokeTauri("verify_user_login", { username: uname, password: pass });
    } else {
      matched = (currentUsersList || []).find(u => u.username === uname) || null;
    }
    if (!matched) {
      showFloatingToast("Invalid username or password.", "error", "Sign In Failed");
      return;
    }
    currentActiveUser = matched;
    const users = isTauri ? await invokeTauri("list_users").catch(() => currentUsersList) : currentUsersList;
    if (Array.isArray(users)) currentUsersList = users;
    refreshUserProfileUI();
    populateAccountsTab();
    closeModal("modal-user-login");
    showFloatingToast(`Signed in as ${matched.realname || matched.username}`, "success", "Signed In");
  } catch (err) {
    showFloatingToast("Sign in error: " + err, "error");
  }
}

function populateAccountsTab() {
  const curName = document.getElementById("set-acc-cur-name");
  const curCompany = document.getElementById("set-acc-cur-company");
  const curRole = document.getElementById("set-acc-cur-role");

  const active = getEffectiveActiveUser();
  if (curName) curName.textContent = active.realname || active.username || "Ravi Kumar";
  if (curRole) curRole.textContent = `Role: ${active.role || "Admin"}`;
  setAvatarVisual("set-acc-cur-avatar-img", "set-acc-cur-avatar-svg", active.picture || "");

  const profComp = document.getElementById("set-prof-company")?.value
    || (currentCompanyProfilesList && currentCompanyProfilesList[0]?.company)
    || "GARVI SCREEN PRINTING";
  if (curCompany) curCompany.textContent = profComp;

  refreshUserProfileUI();

  const tbody = document.getElementById("set-users-table-body");
  if (!tbody) return;

  if (!currentUsersList || currentUsersList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="padding: 24px; color: #94A3B8; font-style: italic;">No user accounts found</td></tr>`;
    return;
  }

  tbody.innerHTML = currentUsersList.map((u, idx) => {
    const isActive = (u.status || "Active").toLowerCase() === "active";
    const isCurrent = active && u.username === active.username;
    return `
      <tr>
        <td style="text-align: center; font-weight: 600; color: #64748B;">${idx + 1}</td>
        <td class="font-medium" style="color: #0F172A;">
          <div style="display:flex; align-items:center; gap:8px;">
            ${u.picture ? `<img src="${u.picture}" style="width:24px; height:24px; border-radius:50%; object-fit:cover;">` : ''}
            <span>${escapeHtml(u.realname || u.username)}</span>
            ${isCurrent ? `<span class="badge" style="background:#ECFDF5; color:#059669; font-size:10px; padding:1px 6px; border-radius:4px;">Current</span>` : ''}
          </div>
        </td>
        <td style="color: #475569;">${escapeHtml(u.username)}</td>
        <td style="text-align: center;"><span class="badge" style="background: #EEF2FF; color: #4F46E5; font-weight: 600; font-size: 11px; padding: 2px 8px; border-radius: 4px;">${escapeHtml(u.role || 'Viewer')}</span></td>
        <td style="color: #64748B;">${escapeHtml(u.email || '-')}</td>
        <td style="text-align: center;">
          <span class="badge" style="background: ${isActive ? '#DCFCE7' : '#F1F5F9'}; color: ${isActive ? '#15803D' : '#64748B'}; font-weight: 600; font-size: 11px; padding: 2px 10px; border-radius: 4px;">${escapeHtml(u.status || 'Active')}</span>
        </td>
        <td style="text-align: center;">
          <div style="display: flex; gap: 8px; justify-content: center; align-items: center;">
            <button type="button" class="btn btn-sm btn-outline" style="color: #6366F1; border-color: #C7D2FE; padding: 3px 10px; font-size: 12px; font-weight: 500;" onclick="openEditUserModal('${escapeHtml(u.username)}')">Edit</button>
            <button type="button" class="btn btn-sm btn-outline" style="color: #EF4444; border-color: #FECACA; padding: 3px 10px; font-size: 12px; font-weight: 500;" onclick="deleteUserAccount('${escapeHtml(u.username)}')">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function openAddUserModal() {
  document.getElementById("modal-user-title").textContent = "Add New User";
  document.getElementById("user-form-name").value = "";
  document.getElementById("user-form-username").value = "";
  document.getElementById("user-form-username").readOnly = false;
  document.getElementById("user-form-pass").value = "";
  document.getElementById("user-form-cpass").value = "";
  document.getElementById("user-form-email").value = "";
  document.getElementById("user-form-role").value = "Admin";
  modalUserFormPicture = "";
  setAvatarVisual("user-form-avatar-img", "user-form-avatar-svg", "");
  openModal("modal-add-user");
}

function openEditUserModal(username) {
  const u = (currentUsersList || []).find(usr => usr.username === username);
  if (!u) return;

  document.getElementById("modal-user-title").textContent = `Edit User: ${username}`;
  document.getElementById("user-form-name").value = u.realname || "";
  document.getElementById("user-form-username").value = u.username;
  document.getElementById("user-form-username").readOnly = true;
  document.getElementById("user-form-pass").value = "";
  document.getElementById("user-form-cpass").value = "";
  document.getElementById("user-form-email").value = (u.email && u.email !== "-") ? u.email : "";
  document.getElementById("user-form-role").value = u.role || "Viewer";
  modalUserFormPicture = u.picture || "";
  setAvatarVisual("user-form-avatar-img", "user-form-avatar-svg", modalUserFormPicture);
  openModal("modal-add-user");
}

async function submitSaveUser() {
  const name = document.getElementById("user-form-name").value.trim();
  const username = document.getElementById("user-form-username").value.trim();
  const pass = document.getElementById("user-form-pass").value.trim();
  const cpass = document.getElementById("user-form-cpass").value.trim();
  const email = document.getElementById("user-form-email").value.trim();
  const role = document.getElementById("user-form-role").value;

  if (!username) {
    showFloatingToast("Username is required.", "warning", "Username Required");
    return;
  }
  if (pass && pass !== cpass) {
    showFloatingToast("Passwords do not match.", "warning", "Password Mismatch");
    return;
  }

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      await invokeTauri("save_user", {
        username,
        password: pass || null,
        realname: name || username,
        role,
        email: email || "",
        picture: modalUserFormPicture
      });
      closeModal("modal-add-user");
      showFloatingToast("User saved successfully!", "success", "Saved");
      await loadSettingsView();
      if (typeof refreshTopHeaderBrand === "function") refreshTopHeaderBrand();
      refreshUserProfileUI();
    } catch (err) {
      showFloatingToast("Error saving user: " + err, "error");
    }
  } else {
    // Offline mock
    const existing = currentUsersList.find(u => u.username === username);
    if (existing) {
      existing.realname = name || username;
      existing.role = role;
      existing.email = email || "-";
      existing.picture = modalUserFormPicture;
    } else {
      currentUsersList.push({ username, realname: name || username, role, email: email || "-", picture: modalUserFormPicture, status: "Active" });
    }
    closeModal("modal-add-user");
    showFloatingToast("User saved successfully!", "success", "Saved");
    populateAccountsTab();
  }
}

async function deleteUserAccount(username) {
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: `Are you sure you want to delete user account '${username}'?`,
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      await invokeTauri("delete_user", { username });
      showFloatingToast("User deleted successfully!", "success", "Success");
      loadSettingsView();
    } catch (err) {
      showFloatingToast("Error deleting user: " + err, "error");
    }
  } else {
    currentUsersList = currentUsersList.filter(u => u.username !== username);
    showFloatingToast("User deleted successfully!", "success", "Success");
    populateAccountsTab();
  }
}

function populateGstSettingsTab() {
  const profGst = document.getElementById("set-prof-gst")?.value || "";
  const profComp = document.getElementById("set-prof-company")?.value || "";

  const elGstin = document.getElementById("set-gst-gstn");
  if (elGstin) elGstin.value = profGst;

  const elLegal = document.getElementById("set-gst-legal-name");
  if (elLegal) elLegal.value = profComp;

  // Default Tax Slab Dropdown
  const selDefaultSlab = document.getElementById("set-gst-default-slab-select");
  if (selDefaultSlab && currentTaxSlabsList) {
    const hasDef = currentTaxSlabsList.some(s => s.is_default === 1);
    selDefaultSlab.innerHTML = `<option value="" ${!hasDef ? 'selected' : ''}>No Default (Select Per Invoice)</option>` +
      currentTaxSlabsList.map(s => `
        <option value="${s.name}" ${s.is_default === 1 ? 'selected' : ''}>${s.name}</option>
      `).join("");
  }

  // Tax Slabs List Table
  const tbodySlabs = document.getElementById("set-tax-slabs-tbody");
  if (tbodySlabs && currentTaxSlabsList) {
    tbodySlabs.innerHTML = currentTaxSlabsList.map((s, idx) => `
      <tr>
        <td style="text-align: center;">${idx + 1}</td>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td style="text-align: right;">${s.rate_igst}%</td>
        <td style="text-align: center;">
          <a href="javascript:void(0)" style="color: #EF4444; font-weight: 600; text-decoration: none; font-size: 12px;" onclick="deleteTaxSlabFromSettings(${s.id})">Delete</a>
        </td>
      </tr>
    `).join("");
  }

  // Due Dates List
  const listDue = document.getElementById("set-gst-due-dates-list");
  if (listDue && currentGstDueDatesList) {
    const titlesMap = {
      gstr1_monthly: "GSTR-1 (Monthly)",
      gstr1_qrmp: "GSTR-1 (QRMP / IFF)",
      gstr3b_monthly: "GSTR-3B (Monthly)",
      gstr3b_qrmp_cat1: "GSTR-3B (QRMP Cat 1 - TN)",
      gstr3b_qrmp_cat2: "GSTR-3B (QRMP Cat 2)",
      cmp_08: "CMP-08 (Composition)",
      gstr_9: "GSTR-9 / 9C (Annual)"
    };

    listDue.innerHTML = currentGstDueDatesList.map(d => {
      const label = titlesMap[d.return_name] || d.return_name;
      const leftBadge = calculateDueDaysLeft(d.due_date);
      return `
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
          <label style="font-size: 13px; font-weight: 600; color: #1E293B; width: 175px;">${label}</label>
          <input type="text" class="app-input set-due-date-input" data-return-name="${d.return_name}" value="${d.due_date}" style="flex: 1; height: 32px; font-size: 12.5px;" oninput="updateGstDueDateBadge(this)">
          <span class="badge-due-left" style="min-width: 90px; text-align: center;">${leftBadge}</span>
        </div>
      `;
    }).join("");
  }
}

function updateGstDueDateBadge(inputEl) {
  const container = inputEl.closest("div");
  const badge = container ? container.querySelector(".badge-due-left") : null;
  if (badge) {
    badge.textContent = calculateDueDaysLeft(inputEl.value);
  }
}

async function setDefaultTaxSlabFromSettings() {
  const sel = document.getElementById("set-gst-default-slab-select");
  if (!sel) return;
  const name = sel.value;

  const slab = (currentTaxSlabsList || []).find(s => s.name === name);
  if (!slab) return;

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      await invokeTauri("save_tax_slab", {
        id: slab.id,
        name: slab.name,
        rateCgst: slab.rate_cgst,
        rateSgst: slab.rate_sgst,
        rateIgst: slab.rate_igst,
        isDefault: 1
      });
      showFloatingToast(`Default Tax Slab set to ${name}!`);
      loadSettingsView();
    } catch (err) {
      showFloatingToast("Error setting default slab: " + err);
    }
  } else {
    currentTaxSlabsList.forEach(s => s.is_default = (s.name === name ? 1 : 0));
    showFloatingToast(`Default Tax Slab set to ${name}!`);
    populateGstSettingsTab();
  }
}

async function addNewTaxSlabFromSettings() {
  const nameInput = document.getElementById("set-new-tax-name");
  const rateInput = document.getElementById("set-new-tax-rate");
  if (!nameInput || !rateInput) return;

  const name = nameInput.value.trim();
  const rate = parseFloat(rateInput.value.trim());

  if (!name || isNaN(rate)) {
    showFloatingToast("Please enter valid Tax Name and Rate %.", "warning", "Invalid Tax Slab");
    return;
  }

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      await invokeTauri("save_tax_slab", {
        id: null,
        name,
        rateCgst: rate / 2,
        rateSgst: rate / 2,
        rateIgst: rate,
        isDefault: 0
      });
      nameInput.value = "";
      rateInput.value = "";
      showFloatingToast(`Tax Slab '${name}' added successfully!`, "success", "Saved");
      loadSettingsView();
    } catch (err) {
      showFloatingToast("Error adding slab: " + err, "error");
    }
  } else {
    currentTaxSlabsList.push({
      id: Date.now(),
      name,
      rate_cgst: rate / 2,
      rate_sgst: rate / 2,
      rate_igst: rate,
      is_default: 0
    });
    nameInput.value = "";
    rateInput.value = "";
    showFloatingToast(`Tax Slab '${name}' added successfully!`, "success", "Saved");
    populateGstSettingsTab();
  }
}

async function deleteTaxSlabFromSettings(id) {
  const ok = await showConfirmMessageBox({
    title: "Are you sure?",
    message: "Are you sure you want to delete this tax slab?",
    confirmText: "Delete",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });
  if (!ok) return;
  currentTaxSlabsList = currentTaxSlabsList.filter(s => s.id !== id);
  showFloatingToast("Tax Slab deleted successfully.", "success", "Success");
  populateGstSettingsTab();
}

async function autoUpdateGstDueDates() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      showFloatingToast("Fetching latest GST filing due dates from gst.gov.in...", "info");
      const updated = await invokeTauri("auto_update_gst_due_dates");
      if (Array.isArray(updated) && updated.length > 0) {
        currentGstDueDatesList = updated;
        populateGstSettingsTab();
        showFloatingToast("GST filing due dates updated & saved!", "success");
        return;
      }
    } catch (e) {
      console.warn("auto_update_gst_due_dates error:", e);
      showFloatingToast("Could not reach gst.gov.in; check connection.", "warning");
      return;
    }
  }
  showFloatingToast("GST filing due dates verified & updated to latest portal standards.");
}

function populateTemplatesTab() {
  const choice = (currentAppSettingsData && currentAppSettingsData.template_choice) || "Main";
  selectPrintingTemplate(choice);
}

function selectPrintingTemplate(choice) {
  const isMain = choice === "Main";
  const cardMain = document.getElementById("tpl-card-main");
  const cardContent = document.getElementById("tpl-card-content");
  const chkMain = document.getElementById("tpl-chk-main");
  const chkContent = document.getElementById("tpl-chk-content");

  if (cardMain) cardMain.classList.toggle("active", isMain);
  if (cardContent) cardContent.classList.toggle("active", !isMain);
  if (chkMain) chkMain.checked = isMain;
  if (chkContent) chkContent.checked = !isMain;

  if (currentAppSettingsData) {
    currentAppSettingsData.template_choice = isMain ? "Main" : "Content Only";
  }
}

function populateNotificationsTab() {
  if (!currentNotificationSettings) return;
  const ia = currentNotificationSettings.in_app || {};
  const sys = currentNotificationSettings.system || {};

  const isYes = (raw, def = false) => {
    if (raw === undefined || raw === null || raw === "") return def;
    if (typeof raw === "boolean") return raw;
    const s = String(raw).trim().toLowerCase();
    return s === "yes" || s === "true" || s === "1";
  };

  const setSwitch = (id, rawVal, def = false) => {
    const el = document.getElementById(id);
    if (el) el.checked = isYes(rawVal, def);
  };

  // In-app
  setSwitch("notif-in-remember-overdue", ia.remember_overdue, true);
  setSwitch("notif-in-pending-deliveries", ia.pending_delivery, false);
  setSwitch("notif-in-profile-incomplete", ia.profile_incomplete, false);
  setSwitch("notif-in-gst-reminder", ia.gst_reminder, true);
  setSwitch("notif-in-inv-history", ia.inv_history, true);
  setSwitch("notif-in-pay-history", ia.pay_history, true);
  setSwitch("notif-in-gst-deadlines", ia.gst_deadlines, true);
  setSwitch("notif-in-monthly-summary", ia.monthly_summary, true);
  setSwitch("notif-in-backup-reminder", ia.backup_reminder, true);

  // System
  setSwitch("notif-sys-remember-overdue", sys.remember_overdue, true);
  setSwitch("notif-sys-pending-deliveries", sys.pending_delivery, false);
  setSwitch("notif-sys-gst-reminder", sys.gst_reminder, false);
  setSwitch("notif-sys-gst-deadlines", sys.gst_deadlines, false);
  setSwitch("notif-sys-monthly-summary", sys.monthly_summary, false);
  setSwitch("notif-sys-backup-reminder", sys.backup_reminder, true);
}

function populateBackupTab() {
  if (!currentAppSettingsData) return;
  const s = currentAppSettingsData;

  const chkAuto = document.getElementById("set-backup-auto-toggle");
  if (chkAuto) chkAuto.checked = (s.auto_backup !== "No");

  const locInp = document.getElementById("set-backup-location-input");
  if (locInp) locInp.value = s.backup_location || "";
}

function browseFolder(targetInputId) {
  const el = document.getElementById(targetInputId);
  const promptVal = prompt("Enter Directory Path:", el ? el.value : "");
  if (promptVal !== null && el) {
    el.value = promptVal.trim();
  }
}

async function detectGarviAssistantPath() {
  const el = document.getElementById("set-gen-garvi-path");
  const chk = document.getElementById("set-gen-auto-garvi");
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      const found = await invokeTauri("detect_garvi_assistant");
      if (found) {
        detectedGarviExePath = found;
        if (el) el.value = found;
        if (chk) chk.checked = true;
        showFloatingToast(`Garvi Assistant auto-detected at: ${found}`, "success");
        return;
      }
    } catch (e) {
      console.warn("detect_garvi_assistant error:", e);
    }
  }
  detectedGarviExePath = null;
  if (el) el.value = "";
  if (chk) chk.checked = false;
  showFloatingToast("Garvi Assistant not detected in C: drive. Use Browse to select manually.", "warning");
}

async function addDesignDetailOption() {
  const optName = prompt("Enter New Design Detail Option:");
  const trimmed = (optName || "").trim();
  if (!trimmed) return;
  const sel = document.getElementById("set-gen-design-details");
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    if (isTauri) {
      await invokeTauri("add_design_job_type", { details: trimmed });
    }
    if (!currentDesignDetailsList.includes(trimmed)) {
      currentDesignDetailsList.push(trimmed);
    }
    if (sel) {
      const exists = Array.from(sel.options).some(o => o.value.toLowerCase() === trimmed.toLowerCase());
      if (!exists) {
        const opt = document.createElement("option");
        opt.value = trimmed;
        opt.textContent = trimmed;
        sel.appendChild(opt);
      }
      sel.value = trimmed;
    }
    showFloatingToast(`Added '${trimmed}' to Design Details`, "success");
  } catch (e) {
    showFloatingToast("Failed to add Design Detail: " + e, "error");
  }
}

async function deleteDesignDetailOption() {
  const sel = document.getElementById("set-gen-design-details");
  if (!sel || sel.selectedIndex < 0) return;
  const val = sel.value;
  if (!val) return;
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  try {
    if (isTauri) {
      await invokeTauri("delete_design_job_type", { details: val });
    }
    currentDesignDetailsList = currentDesignDetailsList.filter(d => d !== val);
    sel.remove(sel.selectedIndex);
    showFloatingToast(`Removed '${val}' from Design Details`, "success");
  } catch (e) {
    showFloatingToast("Failed to remove Design Detail: " + e, "error");
  }
}

async function triggerDatabaseBackup() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      showFloatingToast("Creating database backup...", "info", "Database Backup");
      const loc = document.getElementById("set-backup-location-input")?.value?.trim() || null;
      const savedPath = await invokeTauri("backup_database", { customDir: loc });
      showFloatingToast(`Database backup created successfully: ${savedPath}`, "success", "Backup Completed");
      showPdfExportToast(savedPath, "Database Backup");
    } catch (err) {
      console.error("Backup database error:", err);
      showFloatingToast(`Backup failed: ${err}`, "error");
    }
  } else {
    showFloatingToast("Database backup created successfully at D:/My Invoices/dvoice_backup.db");
  }
}

async function triggerDatabaseRestore() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      const selectedPath = await invokeTauri("choose_restore_file_dialog");
      if (!selectedPath) {
        return; // User cancelled dialog
      }
      const ok = await showConfirmMessageBox({
        title: "Restore Database?",
        message: `Are you sure you want to restore from:\n${selectedPath}\n\nCurrent data will be replaced. A safety copy will be created before restoring.`,
        confirmText: "Restore",
        cancelText: "Cancel",
        confirmVariant: "danger",
      });
      if (!ok) {
        return;
      }
      showFloatingToast("Restoring database...", "info", "Database Restore");
      const resMsg = await invokeTauri("restore_database", { sourcePath: selectedPath });
      showFloatingToast(resMsg, "success", "Restore Completed");
      setTimeout(() => {
        window.location.reload();
      }, 700);
    } catch (err) {
      console.error("Restore database error:", err);
      showFloatingToast(`Restore failed: ${err}`, "error");
    }
  } else {
    showFloatingToast("To restore, please select a valid .db backup file.", "info", "Restore");
  }
}

async function triggerDeleteAccountPrompt() {
  const confirmed = await showConfirmMessageBox({
    title: "Reset & Start Fresh?",
    message:
      "Are you sure you want to clear all data and start fresh?\n\n" +
      "This will erase all clients, deliveries, invoices, payments, company profile, and settings.\n" +
      "Product formats, tax slabs, payment modes, and design details will remain intact.",
    confirmText: "Proceed",
    cancelText: "Cancel",
    confirmVariant: "danger",
  });

  if (!confirmed) {
    showFloatingToast("Fresh reset cancelled.", "info");
    return;
  }

  const doubleCheck = prompt("Type 'DELETE' to confirm starting fresh with a clean database:");
  if (doubleCheck !== "DELETE") {
    showFloatingToast("Confirmation code mismatch. Reset cancelled.", "info");
    return;
  }

  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));
  if (isTauri) {
    try {
      showFloatingToast("Resetting database to start fresh...", "info");
      await invokeTauri("reset_all_data_start_fresh");
      showFloatingToast("Database cleared and reset to fresh state successfully!", "success", "Clean Database");
      if (window.DB_DATA) {
        window.DB_DATA.clients = [];
        window.DB_DATA.challans = [];
        window.DB_DATA.invoices = [];
        window.DB_DATA.payments = [];
        window.DB_DATA.statement = [];
        window.DB_DATA.dashboard_analytics = null;
      }
      cachedClients = [];
      allLoadedClients = [];
      currentDashboardData = null;
      statementState = { client: null, fromDate: null, toDate: null, txs: [], opBal: 0, opType: "Cr" };
      setTimeout(() => {
        window.location.reload();
      }, 700);
    } catch (err) {
      console.error("Reset error:", err);
      showFloatingToast(`Reset failed: ${err}`, "error");
    }
  } else {
    showFloatingToast("Database reset in demo mode.");
  }
}

async function saveAllSettings() {
  const isTauri = !!(window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke));

  // 1. Gather Profile
  const selProfType = document.getElementById("set-prof-selector")?.value || "Tax Invoice";
  const logoImg = document.getElementById("set-prof-logo-img");
  const logoSrc = (logoImg && logoImg.dataset.savedPath) ? logoImg.dataset.savedPath : ((logoImg && logoImg.style.display !== "none") ? logoImg.src : "");

  const profileInput = {
    profile: selProfType,
    company: document.getElementById("set-prof-company")?.value.trim() || "",
    pro_name: document.getElementById("set-acc-cur-name")?.textContent.trim() || "Ravi Kumar",
    designation: "Designer",
    first_name: document.getElementById("set-prof-first-name")?.value.trim() || "",
    last_name: document.getElementById("set-prof-last-name")?.value.trim() || "",
    email: document.getElementById("set-prof-email")?.value.trim() || "",
    phone_no: document.getElementById("set-prof-phone")?.value.trim() || "",
    add1: document.getElementById("set-prof-add1")?.value.trim() || "",
    add2: document.getElementById("set-prof-add2")?.value.trim() || "",
    add3: "",
    city: document.getElementById("set-prof-city")?.value.trim() || "",
    state: document.getElementById("set-prof-state")?.value.trim() || "",
    gst: document.getElementById("set-prof-gst")?.value.trim() || "",
    bank: document.getElementById("set-prof-bank")?.value.trim() || "",
    ac_no: document.getElementById("set-prof-acc")?.value.trim() || "",
    ac_name: document.getElementById("set-prof-acc-name")?.value.trim() || "",
    ifsc: document.getElementById("set-prof-ifsc")?.value.trim() || "",
    upi: document.getElementById("set-prof-upi")?.value.trim() || "",
    hsn: document.getElementById("set-prof-hsn")?.value.trim() || "",
    logo: logoSrc
  };

  // 2. Gather App Settings
  const chkPending = document.getElementById("set-gen-pending-notify");
  const pendingType = (chkPending && chkPending.checked) ? "Yes" : "No";
  const chkPdf = document.getElementById("set-gen-pdf-print");
  const chkAutoB = document.getElementById("set-backup-auto-toggle");

  const appSettingsInput = {
    tax_invoice_no: parseInt(document.getElementById("set-doc-tax-inv")?.value, 10) || 1,
    regular_invoice_no: parseInt(document.getElementById("set-doc-reg-inv")?.value, 10) || 1,
    tax_delivery_no: parseInt(document.getElementById("set-doc-tax-dc")?.value, 10) || 1,
    regular_delivery_no: parseInt(document.getElementById("set-doc-reg-dc")?.value, 10) || 1,
    payment_receipt_no: parseInt(document.getElementById("set-doc-receipt")?.value, 10) || 1,
    pdf_generation: (chkPdf && chkPdf.checked) ? "Yes" : "No",
    client_type: "Sale",
    pending_delivery: pendingType,
    invoice_name: document.getElementById("set-gen-invoice-name")?.value || "Invoice",
    design_path: document.getElementById("set-gen-design-path")?.value.trim() || "",
    pdf_path: document.getElementById("set-gen-pdf-path")?.value.trim() || "",
    folder: document.getElementById("set-gen-garvi-path")?.value.trim() || "",
    terms: document.getElementById("set-gen-terms")?.value || "",
    default_gst: document.getElementById("set-gst-default-slab-select")?.value ?? "",
    auto_backup: (chkAutoB && chkAutoB.checked) ? "Yes" : "No",
    backup_location: document.getElementById("set-backup-location-input")?.value.trim() || "",
    template_choice: (document.getElementById("tpl-chk-content")?.checked) ? "Content Only" : "Main"
  };

  // 3. Gather Notifications
  const getSwVal = (id) => (document.getElementById(id)?.checked ? "Yes" : "No");
  const notifInput = {
    in_app: {
      remember_overdue: getSwVal("notif-in-remember-overdue"),
      pending_delivery: getSwVal("notif-in-pending-deliveries"),
      profile_incomplete: getSwVal("notif-in-profile-incomplete"),
      gst_reminder: getSwVal("notif-in-gst-reminder"),
      inv_history: getSwVal("notif-in-inv-history"),
      client_overdue: "No",
      pay_history: getSwVal("notif-in-pay-history"),
      gst_deadlines: getSwVal("notif-in-gst-deadlines"),
      monthly_summary: getSwVal("notif-in-monthly-summary"),
      backup_reminder: getSwVal("notif-in-backup-reminder")
    },
    system: {
      remember_overdue: getSwVal("notif-sys-remember-overdue"),
      pending_delivery: getSwVal("notif-sys-pending-deliveries"),
      gst_reminder: getSwVal("notif-sys-gst-reminder"),
      client_overdue: "No",
      gst_deadlines: getSwVal("notif-sys-gst-deadlines"),
      monthly_summary: getSwVal("notif-sys-monthly-summary"),
      backup_reminder: getSwVal("notif-sys-backup-reminder")
    }
  };

  // 4. Gather Due Dates
  const dueInputs = document.querySelectorAll(".set-due-date-input");
  const dueItems = [];
  dueInputs.forEach(inp => {
    dueItems.push({
      return_name: inp.dataset.returnName,
      due_date: inp.value.trim(),
      last_updated: ""
    });
  });

  if (isTauri) {
    try {
      await Promise.all([
        invokeTauri("save_company_profile", { input: profileInput }),
        invokeTauri("save_app_settings", { input: appSettingsInput }),
        invokeTauri("save_notification_settings", { input: notifInput }),
        dueItems.length ? invokeTauri("save_gst_due_dates", { items: dueItems }) : Promise.resolve(),
        typeof saveDocumentSequencesFromSettings === "function" ? saveDocumentSequencesFromSettings() : Promise.resolve()
      ]);
      currentAppSettingsData = appSettingsInput;
      const pIdx = currentCompanyProfilesList.findIndex(p => p.profile === selProfType);
      if (pIdx >= 0) currentCompanyProfilesList[pIdx] = profileInput;
      else currentCompanyProfilesList.push(profileInput);
      currentNotificationSettings = notifInput;

      await loadSettingsView();
      if (typeof refreshTopHeaderBrand === "function") refreshTopHeaderBrand();
      if (typeof loadNotificationsView === "function") {
        loadNotificationsView().catch(() => {});
      }
      showFloatingToast("Settings saved successfully!", "success");
    } catch (err) {
      showFloatingToast("Error saving settings: " + err, "error");
    }
  } else {
    // Offline update
    currentAppSettingsData = appSettingsInput;
    const pIdx = currentCompanyProfilesList.findIndex(p => p.profile === selProfType);
    if (pIdx >= 0) currentCompanyProfilesList[pIdx] = profileInput;
    else currentCompanyProfilesList.push(profileInput);

    currentNotificationSettings = notifInput;
    populateTemplatesTab();
    populateNotificationsTab();
    showFloatingToast("Settings saved successfully!", "success");
  }
}


// ==========================================
// 15. PRINT ENGINE (INVOICES & DCS)
// ==========================================
async function printCurrentChallan() {
  if (!currentViewingDc) return;
  printDeliveryChallan(currentViewingDc.header.id);
}

async function printCurrentInvoice() {
  if (!currentViewingInv) return;
  printInvoice(currentViewingInv.header.id);
}

async function openPrintStatementModal() {
  const clientSel = document.getElementById("stmt-client-select");
  const clientId = parseInt(clientSel.value, 10);
  if (!clientId) {
    showFloatingToast("Please select a client first.", "warning", "Client Required");
    return;
  }

  const fromDate = document.getElementById("stmt-from-date").value;
  const toDate = document.getElementById("stmt-to-date").value;

  const [stmt, profile] = await Promise.all([
    invokeTauri("get_client_statement", { clientId, fromDate, toDate }),
    invokeTauri("get_company_profile", { profileType: "Tax Invoice" }),
  ]);

  const rows = stmt.entries
    .map(
      (e) => `
    <tr>
      <td style="border:1px solid #CBD5E1; padding:6px;">${formatToDDMMYYYY(e.date)}</td>
      <td style="border:1px solid #CBD5E1; padding:6px; font-weight:700;">${e.txn_type}</td>
      <td style="border:1px solid #CBD5E1; padding:6px;">${e.ref_no}</td>
      <td style="border:1px solid #CBD5E1; padding:6px;">${e.particulars || "—"}</td>
      <td style="border:1px solid #CBD5E1; padding:6px; text-align:right; color:#ef4444;">${e.debit > 0 ? formatINR(e.debit) : "—"}</td>
      <td style="border:1px solid #CBD5E1; padding:6px; text-align:right; color:#10b981;">${e.credit > 0 ? formatINR(e.credit) : "—"}</td>
      <td style="border:1px solid #CBD5E1; padding:6px; text-align:right; font-weight:700;">${formatINR(e.balance_after)}</td>
    </tr>`
    )
    .join("");

  document.getElementById("print-preview-content").innerHTML = `
    <div class="print-page" style="font-family:'Segoe UI',sans-serif; color:#0F172A; line-height:1.4; padding:20px;">
      <div style="border-bottom:2px solid #0F172A; padding-bottom:10px; margin-bottom:12px; display:flex; justify-content:space-between;">
        <div>
          <h1 style="margin:0; font-size:22px; font-weight:800; color:#0F172A;">${profile.company}</h1>
          <div style="font-size:12px; color:#475569;">${profile.add1}, ${profile.city} • Ph: ${profile.phone_no}</div>
        </div>
        <div style="text-align:right;">
          <h2 style="margin:0; font-size:18px; color:#2563EB;">STATEMENT OF ACCOUNT</h2>
          <div style="font-size:12px;">Period: ${fromDate || "Start"} to ${toDate || "Present"}</div>
        </div>
      </div>

      <div style="margin-bottom:16px; background:#F8FAFC; border:1px solid #E2E8F0; padding:10px; border-radius:4px; display:flex; justify-content:space-between;">
        <div>
          <span style="font-size:11px; text-transform:uppercase; color:#64748B; font-weight:700;">Account:</span>
          <div style="font-size:16px; font-weight:700; color:#0F172A;">${stmt.client_name}</div>
        </div>
        <div style="text-align:right; font-size:13px;">
          <div>Opening Balance: <strong>${formatINR(stmt.opening_balance)}</strong></div>
          <div>Total Billed: <strong style="color:#ef4444;">${formatINR(stmt.total_debit)}</strong></div>
          <div>Total Received: <strong style="color:#10b981;">${formatINR(stmt.total_credit)}</strong></div>
          <div style="font-size:15px; font-weight:800; color:#2563EB;">Closing Balance: ${formatINR(stmt.closing_balance)}</div>
        </div>
      </div>

      <table style="width:100%; border-collapse:collapse; font-size:12px; margin-bottom:14px;">
        <thead>
          <tr style="background:#0F172A; color:#fff;">
            <th style="padding:6px; border:1px solid #0F172A;">Date</th>
            <th style="padding:6px; border:1px solid #0F172A;">Type</th>
            <th style="padding:6px; border:1px solid #0F172A;">Ref #</th>
            <th style="padding:6px; border:1px solid #0F172A;">Particulars</th>
            <th style="padding:6px; border:1px solid #0F172A; text-align:right;">Debit (+)</th>
            <th style="padding:6px; border:1px solid #0F172A; text-align:right;">Credit (-)</th>
            <th style="padding:6px; border:1px solid #0F172A; text-align:right;">Running Balance</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
  openModal("modal-print");
}

// ==========================================
// 16. WHATSAPP STATEMENT CARD GENERATOR
// ==========================================
async function openWhatsAppCardModal() {
  const clientSel = document.getElementById("stmt-client-select");
  const clientId = parseInt(clientSel.value, 10);
  if (!clientId) {
    showFloatingToast("Please select a client first.", "warning", "Client Required");
    return;
  }

  const fromDate = document.getElementById("stmt-from-date").value;
  const toDate = document.getElementById("stmt-to-date").value;

  const [stmt, profile] = await Promise.all([
    invokeTauri("get_client_statement", { clientId, fromDate, toDate }),
    invokeTauri("get_company_profile", { profileType: "Tax Invoice" }),
  ]);

  const canvas = document.getElementById("whatsapp-canvas");
  const ctx = canvas.getContext("2d");

  // Render 800px card matching V30 WhatsAppService
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(0, 0, 800, 520);

  // Top header banner
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, 800, 110);

  // Brand Name
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 22px 'Segoe UI', sans-serif";
  ctx.fillText(profile.company || "GARVI SCREEN PRINTING", 30, 42);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "12px 'Segoe UI', sans-serif";
  ctx.fillText(profile.tagline || "Prepress & Offset CTP Plates", 30, 68);
  ctx.fillText(`Ph: ${profile.phone_no} | GSTIN: ${profile.gst}`, 30, 88);

  ctx.fillStyle = "#60A5FA";
  ctx.font = "bold 16px 'Segoe UI', sans-serif";
  ctx.fillText("STATEMENT OF ACCOUNT", 550, 48);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "12px 'Segoe UI', sans-serif";
  ctx.fillText(`Date: ${getTodayYMD()}`, 550, 72);

  // Client Box
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 1;
  ctx.fillRect(30, 130, 740, 65);
  ctx.strokeRect(30, 130, 740, 65);

  ctx.fillStyle = "#64748B";
  ctx.font = "11px 'Segoe UI', sans-serif";
  ctx.fillText("Account / Client Name:", 45, 150);

  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 16px 'Segoe UI', sans-serif";
  ctx.fillText(stmt.client_name, 45, 175);

  // Summary Metrics Banner
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(30, 210, 740, 70);
  ctx.strokeRect(30, 210, 740, 70);

  ctx.fillStyle = "#64748B";
  ctx.font = "11px 'Segoe UI', sans-serif";
  ctx.fillText("Opening Balance", 50, 235);
  ctx.fillText("Total Billed", 230, 235);
  ctx.fillText("Total Received", 410, 235);
  ctx.fillText("Closing Outstanding", 590, 235);

  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 15px 'Segoe UI', sans-serif";
  ctx.fillText(formatINR(stmt.opening_balance), 50, 262);

  ctx.fillStyle = "#EF4444";
  ctx.fillText(formatINR(stmt.total_debit), 230, 262);

  ctx.fillStyle = "#10B981";
  ctx.fillText(formatINR(stmt.total_credit), 410, 262);

  ctx.fillStyle = "#2563EB";
  ctx.font = "bold 17px 'Segoe UI', sans-serif";
  ctx.fillText(formatINR(stmt.closing_balance), 590, 262);

  // Recent transactions table (Last 5)
  ctx.fillStyle = "#1E293B";
  ctx.fillRect(30, 300, 740, 30);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 11px 'Segoe UI', sans-serif";
  ctx.fillText("Date", 45, 320);
  ctx.fillText("Ref #", 150, 320);
  ctx.fillText("Particulars", 270, 320);
  ctx.fillText("Debit (₹)", 520, 320);
  ctx.fillText("Credit (₹)", 640, 320);

  const displayEntries = stmt.entries.slice(-5);
  let curY = 345;
  displayEntries.forEach((e, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? "#FFFFFF" : "#F1F5F9";
    ctx.fillRect(30, curY - 14, 740, 24);

    ctx.fillStyle = "#1E293B";
    ctx.font = "11px 'Segoe UI', sans-serif";
    ctx.fillText(e.date, 45, curY + 2);
    ctx.fillText(e.ref_no, 150, curY + 2);
    ctx.fillText((e.particulars || "").substring(0, 30), 270, curY + 2);

    ctx.fillStyle = "#EF4444";
    ctx.fillText(e.debit > 0 ? formatINR(e.debit) : "—", 520, curY + 2);

    ctx.fillStyle = "#10B981";
    ctx.fillText(e.credit > 0 ? formatINR(e.credit) : "—", 640, curY + 2);
    curY += 25;
  });

  // Footer Note
  ctx.fillStyle = "#64748B";
  ctx.font = "italic 11px 'Segoe UI', sans-serif";
  ctx.fillText(`Generated by PrintFlow ERP • Garvi Screen Printing • ${profile.phone_no || ""}`, 30, 500);

  openModal("modal-whatsapp-card");
}

function downloadWhatsAppCard() {
  const canvas = document.getElementById("whatsapp-canvas");
  const a = document.createElement("a");
  a.download = `Statement_${getTodayYMD()}.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
}

async function copyWhatsAppCardToClipboard() {
  const canvas = document.getElementById("whatsapp-canvas");
  canvas.toBlob(async (blob) => {
    try {
      if (navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        showFloatingToast("Statement card copied to clipboard! Paste (Ctrl+V) into WhatsApp.", "success", "Copied");
      } else {
        downloadWhatsAppCard();
      }
    } catch (err) {
      downloadWhatsAppCard();
    }
  });
}

// ==========================================
// 17. GLOBAL SEARCH
// ==========================================
let gsCurrentResults = null;
let gsCurrentFilter = "ALL";
let gsSearchDebounceTimer = null;
let gsCurrentModalItem = null;
let gsRenderToken = 0;

function onGlobalSearchInputChanged(val) {
  const clearBtn = document.getElementById("global-search-clear-btn");
  if (clearBtn) {
    clearBtn.style.display = (val && val.trim()) ? "flex" : "none";
  }
  clearTimeout(gsSearchDebounceTimer);
  if (!val || !val.trim()) {
    return;
  }
  gsSearchDebounceTimer = setTimeout(() => {
    executeGlobalSearch(val.trim());
  }, 220);
}

function clearGlobalSearchInput() {
  const input = document.getElementById("global-search-input");
  if (input) input.value = "";
  const clearBtn = document.getElementById("global-search-clear-btn");
  if (clearBtn) clearBtn.style.display = "none";
  gsCurrentResults = null;
  const emptyState = document.getElementById("gs-empty-state");
  if (emptyState) {
    emptyState.style.display = "flex";
    emptyState.innerHTML = `
      <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#CBD5E1" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <div style="font-size: 15px; font-weight: 500; color: #94A3B8; margin-top: 12px;">Type in the search box to find anything across the app</div>
    `;
  }
  ["designs", "deliveries", "invoices", "payments", "clients"].forEach(sec => {
    const el = document.getElementById(`gs-sec-${sec}`);
    if (el) el.style.display = "none";
  });
  ["all", "designs", "deliveries", "invoices", "payments", "clients"].forEach(k => {
    const el = document.getElementById(`gs-count-${k}`);
    if (el) el.textContent = "0";
  });
  const subLabel = document.getElementById("gs-subtitle-label");
  if (subLabel) subLabel.textContent = "Type in the search box to find anything across the app";
}

async function executeGlobalSearch(q) {
  if (!q || !q.trim()) return;
  const trimmed = q.trim();
  switchTab("global_search");

  const input = document.getElementById("global-search-input");
  if (input && input.value !== trimmed) input.value = trimmed;
  const clearBtn = document.getElementById("global-search-clear-btn");
  if (clearBtn) clearBtn.style.display = "flex";

  const subLabel = document.getElementById("gs-subtitle-label");
  if (subLabel) subLabel.textContent = `Showing search results for "${trimmed}"`;

  try {
    const res = await invokeTauri("global_search", { query: trimmed });
    gsCurrentResults = res;
    renderGlobalSearchResults(res);
  } catch (err) {
    console.error("Global search error:", err);
    showFloatingToast("Global search error: " + err, "error");
  }
}

function setGsCategoryFilter(cat) {
  gsCurrentFilter = cat || "ALL";
  document.querySelectorAll(".gs-filter-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.cat === gsCurrentFilter);
  });

  if (!gsCurrentResults) return;

  const hasDes = gsCurrentResults.designs && gsCurrentResults.designs.length > 0;
  const hasDel = gsCurrentResults.deliveries && gsCurrentResults.deliveries.length > 0;
  const hasInv = gsCurrentResults.invoices && gsCurrentResults.invoices.length > 0;
  const hasPay = gsCurrentResults.payments && gsCurrentResults.payments.length > 0;
  const hasCli = gsCurrentResults.clients && gsCurrentResults.clients.length > 0;

  const secDes = document.getElementById("gs-sec-designs");
  const secDel = document.getElementById("gs-sec-deliveries");
  const secInv = document.getElementById("gs-sec-invoices");
  const secPay = document.getElementById("gs-sec-payments");
  const secCli = document.getElementById("gs-sec-clients");

  if (secDes) secDes.style.display = ((gsCurrentFilter === "ALL" || gsCurrentFilter === "DESIGNS") && hasDes) ? "block" : "none";
  if (secDel) secDel.style.display = ((gsCurrentFilter === "ALL" || gsCurrentFilter === "DELIVERIES") && hasDel) ? "block" : "none";
  if (secInv) secInv.style.display = ((gsCurrentFilter === "ALL" || gsCurrentFilter === "INVOICES") && hasInv) ? "block" : "none";
  if (secPay) secPay.style.display = ((gsCurrentFilter === "ALL" || gsCurrentFilter === "PAYMENTS") && hasPay) ? "block" : "none";
  if (secCli) secCli.style.display = ((gsCurrentFilter === "ALL" || gsCurrentFilter === "CLIENTS") && hasCli) ? "block" : "none";
}

function renderGlobalSearchResults(res) {
  if (!res) return;

  const desCount = (res.designs || []).length;
  const delCount = (res.deliveries || []).length;
  const invCount = (res.invoices || []).length;
  const payCount = (res.payments || []).length;
  const cliCount = (res.clients || []).length;
  const totalCount = res.total_count || (desCount + delCount + invCount + payCount + cliCount);

  // Update Category counts
  const elAll = document.getElementById("gs-count-all");
  const elDes = document.getElementById("gs-count-designs");
  const elDel = document.getElementById("gs-count-deliveries");
  const elInv = document.getElementById("gs-count-invoices");
  const elPay = document.getElementById("gs-count-payments");
  const elCli = document.getElementById("gs-count-clients");

  if (elAll) elAll.textContent = totalCount;
  if (elDes) elDes.textContent = desCount;
  if (elDel) elDel.textContent = delCount;
  if (elInv) elInv.textContent = invCount;
  if (elPay) elPay.textContent = payCount;
  if (elCli) elCli.textContent = cliCount;

  // Section title badge counts
  const secDesCount = document.getElementById("gs-sec-count-designs");
  const secDelCount = document.getElementById("gs-sec-count-deliveries");
  const secInvCount = document.getElementById("gs-sec-count-invoices");
  const secPayCount = document.getElementById("gs-sec-count-payments");
  const secCliCount = document.getElementById("gs-sec-count-clients");

  if (secDesCount) secDesCount.textContent = desCount;
  if (secDelCount) secDelCount.textContent = delCount;
  if (secInvCount) secInvCount.textContent = invCount;
  if (secPayCount) secPayCount.textContent = payCount;
  if (secCliCount) secCliCount.textContent = cliCount;

  const emptyState = document.getElementById("gs-empty-state");

  if (totalCount === 0) {
    if (emptyState) {
      emptyState.style.display = "flex";
      emptyState.innerHTML = `
        <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#CBD5E1" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <div style="font-size: 15px; font-weight: 500; color: #94A3B8; margin-top: 12px;">No matching results found for "${escapeHtml(res.query || '')}"</div>
      `;
    }
    ["designs", "deliveries", "invoices", "payments", "clients"].forEach(sec => {
      const el = document.getElementById(`gs-sec-${sec}`);
      if (el) el.style.display = "none";
    });
    return;
  }

  if (emptyState) emptyState.style.display = "none";

  // 1. Render Artwork Designs Cards
  const cardsWrap = document.getElementById("gs-designs-cards");
  if (cardsWrap) {
    cardsWrap.innerHTML = (res.designs || []).map((d, idx) => {
      const refLabel = d.invoice_no ? `INV #${escapeHtml(d.invoice_no)}` : (d.dc_no ? `DC #${escapeHtml(d.dc_no)}` : "");
      const imgSrc = d.image_preview || (d.design_image_path && d.design_image_path.startsWith("data:") ? d.design_image_path : "");
      const hasImg = !!imgSrc;
      return `
        <div class="gs-art-card" onclick="openGsArtworkDetailsByIndex(${idx})">
          <div class="gs-art-thumb-wrap">
            <img id="gs-art-img-${idx}" class="gs-art-thumb-img" src="${imgSrc}" alt="${escapeHtml(d.file_name)}" style="display:${hasImg ? 'block' : 'none'};">
            <div id="gs-art-ph-${idx}" style="font-size:11px; color:#94A3B8; display:${hasImg ? 'none' : 'flex'}; align-items:center; justify-content:center; width:100%; height:100%;">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#CBD5E1" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            </div>
          </div>
          <div class="gs-art-card-title" title="${escapeHtml(d.file_name)}">${escapeHtml(d.file_name)}</div>
          <div class="gs-art-card-client" title="${escapeHtml(d.client_name)}">${escapeHtml(d.client_name)}</div>
          <div class="gs-art-card-ref">${refLabel}</div>
        </div>
      `;
    }).join("");

    // Load thumbnail images from design_image_path asynchronously in batches
    const myToken = ++gsRenderToken;
    const designsList = res.designs || [];
    loadDesignThumbnailsBatch(designsList, "gs-art-img-", "gs-art-ph-", () => myToken === gsRenderToken, 6);
  }

  // 2. Render Delivery Challans Rows
  const delTbody = document.getElementById("gs-deliveries-body");
  if (delTbody) {
    delTbody.innerHTML = (res.deliveries || []).map(d => `
      <tr>
        <td style="font-weight: 700; color: #1E293B;">${escapeHtml(d.dc_no)}</td>
        <td style="color: #64748B;">${escapeHtml(formatDeliveryDate(d.date))}</td>
        <td style="font-weight: 600; color: #0F172A;">${escapeHtml(d.client_name)}</td>
        <td style="color: #475569;">${escapeHtml(d.items_summary || "-")}</td>
        <td style="text-align: right; font-weight: 700; color: #0F172A;">${formatINR(d.grand_total)}</td>
        <td style="text-align: center;"><span class="badge ${d.design_status ? 'badge-blue' : 'badge-amber'}">${escapeHtml(d.design_status || 'Attached')}</span></td>
        <td style="text-align: center; color: #64748B;">${escapeHtml(d.converted_invoice_no || "-")}</td>
        <td style="text-align: center;"><button type="button" class="gs-btn-view" onclick="gsViewDelivery(${d.id})">View</button></td>
      </tr>
    `).join("");
  }

  // 3. Render Invoices Rows
  const invTbody = document.getElementById("gs-invoices-body");
  if (invTbody) {
    invTbody.innerHTML = (res.invoices || []).map(i => {
      const isPaid = (i.balance_amount || 0) <= 0;
      return `
        <tr>
          <td style="font-weight: 700; color: #1E293B;">${escapeHtml(i.invoice_no)}</td>
          <td style="color: #64748B;">${escapeHtml(formatDeliveryDate(i.date))}</td>
          <td style="font-weight: 600; color: #0F172A;">${escapeHtml(i.client_name)}</td>
          <td style="color: #64748B;">${escapeHtml(i.dc_nos || "-")}</td>
          <td style="color: #475569;">${escapeHtml(i.items_summary || "-")}</td>
          <td style="text-align: right; font-weight: 700; color: #0F172A;">${formatINR(i.grand_total)}</td>
          <td style="text-align: right; font-weight: 600; color: ${isPaid ? '#10B981' : '#EF4444'};">${formatINR(i.balance_amount)}</td>
          <td style="text-align: center;"><span class="badge ${isPaid ? 'badge-green' : 'badge-purple'}">${escapeHtml(i.status || (isPaid ? 'Settled' : 'Documented'))}</span></td>
          <td style="text-align: center;"><button type="button" class="gs-btn-view" onclick="gsViewInvoice(${i.id})">View</button></td>
        </tr>
      `;
    }).join("");
  }

  // 4. Render Payments Rows
  const payTbody = document.getElementById("gs-payments-body");
  if (payTbody) {
    payTbody.innerHTML = (res.payments || []).map(p => `
      <tr>
        <td style="font-weight: 700; color: #1E293B;">${escapeHtml(p.receipt_no)}</td>
        <td style="color: #64748B;">${escapeHtml(formatDeliveryDate(p.date))}</td>
        <td style="font-weight: 600; color: #0F172A;">${escapeHtml(p.client_name)}</td>
        <td><span class="badge badge-blue">${escapeHtml(p.payment_mode)}</span></td>
        <td style="color: #64748B;">${escapeHtml(p.reference_no || "-")}</td>
        <td style="text-align: right; font-weight: 700; color: #059669;">${formatINR(p.amount)}</td>
        <td style="color: #64748B;">${escapeHtml(p.notes || "-")}</td>
      </tr>
    `).join("");
  }

  // 5. Render Clients Rows
  const cliTbody = document.getElementById("gs-clients-body");
  if (cliTbody) {
    cliTbody.innerHTML = (res.clients || []).map(c => `
      <tr>
        <td style="font-weight: 700; color: #0F172A;">${escapeHtml(c.client_name)}</td>
        <td style="color: #64748B;">${escapeHtml(c.phone || "-")}</td>
        <td style="color: #64748B;">${escapeHtml(c.gstn || "-")}</td>
        <td style="color: #64748B;">${escapeHtml(c.city || "-")}</td>
        <td style="text-align: right; font-weight: 700; color: ${(c.balance || 0) > 0 ? '#EF4444' : '#10B981'};">${formatINR(c.balance)}</td>
        <td style="text-align: center;"><button type="button" class="gs-btn-view" onclick="gsViewClient('${c.client_name.replace(/'/g, "\\'")}')">View</button></td>
      </tr>
    `).join("");
  }

  setGsCategoryFilter(gsCurrentFilter);
}

function openGsArtworkDetailsByIndex(idx) {
  if (!gsCurrentResults || !gsCurrentResults.designs || !gsCurrentResults.designs[idx]) return;
  openGsArtworkDetails(gsCurrentResults.designs[idx]);
}

function openGsArtworkDetails(item) {
  if (!item) return;
  gsCurrentModalItem = item;

  const fnEl = document.getElementById("gs-modal-art-fn");
  const clEl = document.getElementById("gs-modal-art-client");
  const detEl = document.getElementById("gs-modal-art-details");
  const colEl = document.getElementById("gs-modal-art-colors");
  const imgEl = document.getElementById("gs-modal-art-img");

  if (fnEl) fnEl.textContent = item.file_name || "Artwork File";
  if (clEl) clEl.textContent = item.client_name || "-";
  if (detEl) detEl.textContent = item.details || "Standard Artwork";
  const colStr = (item.color || "") + (item.total_color ? ` / ${item.total_color}` : "");
  if (colEl) colEl.textContent = colStr || "-";

  if (imgEl) {
    imgEl.src = "";
    if (item.image_preview) {
      imgEl.src = item.image_preview;
    } else if (item.design_image_path) {
      invokeTauri("get_image_base64", { path: item.design_image_path })
        .then(b64 => {
          if (b64) imgEl.src = b64.startsWith("data:") ? b64 : "data:image/jpeg;base64," + b64;
        })
        .catch(() => { });
    }
  }

  // Delivery Challan Action
  const dcInfoEl = document.getElementById("gs-modal-art-dc-info");
  const dcBtn = document.getElementById("gs-btn-goto-dc");
  if (dcInfoEl && dcBtn) {
    if (item.dc_no) {
      dcInfoEl.textContent = `DC # ${item.dc_no}` + (item.dc_date ? ` (${item.dc_date})` : "");
      dcBtn.style.display = "inline-block";
      dcBtn.onclick = () => {
        closeModal("modal-gs-artwork-details");
        switchTab("deliveries");
        if (typeof showDeliveryOverview === "function") showDeliveryOverview(item.dc_id);
      };
    } else {
      dcInfoEl.textContent = "No Delivery Challan attached";
      dcBtn.style.display = "none";
    }
  }

  // Invoice Action
  const invInfoEl = document.getElementById("gs-modal-art-inv-info");
  const invBtn = document.getElementById("gs-btn-goto-inv");
  if (invInfoEl && invBtn) {
    if (item.invoice_no) {
      invInfoEl.textContent = `Invoice # ${item.invoice_no}` + (item.inv_date ? ` (${item.inv_date})` : "");
      invBtn.style.display = "inline-block";
      invBtn.onclick = () => {
        closeModal("modal-gs-artwork-details");
        switchTab("invoices");
        if (typeof showInvoiceOverview === "function") showInvoiceOverview(item.inv_id || item.invoice_no);
      };
    } else {
      invInfoEl.textContent = "Unbilled (Not yet converted to invoice)";
      invBtn.style.display = "none";
    }
  }

  openModal("modal-gs-artwork-details");
}

function gsOpenExternalArtwork() {
  if (gsCurrentModalItem && gsCurrentModalItem.design_image_path) {
    invokeTauri("open_file_external", { path: gsCurrentModalItem.design_image_path }).catch(err => {
      showFloatingToast("Could not open image viewer: " + err, "error");
    });
  } else {
    showFloatingToast("Artwork file path not found.", "warning");
  }
}

function gsViewDelivery(id) {
  switchTab("deliveries");
  if (typeof showDeliveryOverview === "function") showDeliveryOverview(id);
}

function gsViewInvoice(id) {
  switchTab("invoices");
  if (typeof showInvoiceOverview === "function") showInvoiceOverview(id);
}

function gsViewPayment(id) {
  switchTab("payments");
}

function gsViewClient(clientName) {
  if (typeof openClientOverview === "function") {
    openClientOverview(clientName);
  }
}

// Global Window Bindings for Invoice Controller & Views
window.showNewInvoiceView = showNewInvoiceView;
window.closeNewInvoiceView = closeNewInvoiceView;
window.renderNiRecentClientsQuickSelection = renderNiRecentClientsQuickSelection;
window.selectNiQuickClient = selectNiQuickClient;
window.initNewInvoiceForm = initNewInvoiceForm;
window.onNewInvoiceClientChanged = onNewInvoiceClientChanged;
window.updateNiCollapsedDetailsLabels = updateNiCollapsedDetailsLabels;
window.toggleNewInvoiceDetails = toggleNewInvoiceDetails;
window.toggleNewInvoiceSummary = toggleNewInvoiceSummary;
window.toggleNiAiFastEntryBar = toggleNiAiFastEntryBar;
window.processNiAiFastEntry = processNiAiFastEntry;
window.addNewInvoiceItemRow = addNewInvoiceItemRow;
window.deleteNiItemRow = deleteNiItemRow;
window.reindexNiItemRows = reindexNiItemRows;
window.onNiItemFieldChanged = onNiItemFieldChanged;
window.recalculateNewInvoiceSummary = recalculateNewInvoiceSummary;
window.handleNewInvoiceClick = handleNewInvoiceClick;
window.confirmSaveAndNewInvoice = confirmSaveAndNewInvoice;
window.confirmDiscardAndNewInvoice = confirmDiscardAndNewInvoice;
window.clearNewInvoiceForm = clearNewInvoiceForm;
window.saveNewInvoice = saveNewInvoice;
window.loadInvoiceIntoForm = loadInvoiceIntoForm;
window.openImportDcModal = openImportDcModal;
window.confirmImportSelectedDcs = confirmImportSelectedDcs;
window.importSingleDcIntoInvoice = importSingleDcIntoInvoice;
window.loadInvoicesList = loadInvoicesList;
window.goToInvPage = goToInvPage;
window.editInvoice = editInvoice;
window.printInvoice = printInvoice;
window.exportInvoicePdf = exportInvoicePdf;
window.confirmDeleteInvoice = confirmDeleteInvoice;
window.bulkDeleteInvoices = bulkDeleteInvoices;
window.bulkPrintInvoices = bulkPrintInvoices;
window.bulkPdfInvoices = bulkPdfInvoices;
window.bulkDesignInvoices = bulkDesignInvoices;
window.openInvoiceDesigns = openInvoiceDesigns;
window.openDesignsForInvoice = openDesignsForInvoice;
window.viewInvoice = viewInvoice;
window.openInvoiceAdvancedSearchModal = openInvoiceAdvancedSearchModal;
window.submitInvoiceAdvancedSearch = submitInvoiceAdvancedSearch;
window.applyInvoiceAdvancedSearch = submitInvoiceAdvancedSearch;
window.switchTab = switchTab;

// Price Master exports
window.loadPriceMasterView = loadPriceMasterView;
window.selectPriceGroup = selectPriceGroup;
window.onPriceGroupSearchChanged = onPriceGroupSearchChanged;
window.togglePriceGroupMenu = togglePriceGroupMenu;
window.closeAllPriceGroupMenus = closeAllPriceGroupMenus;
window.switchPriceInnerTab = switchPriceInnerTab;
window.onSellingRateInputChanged = onSellingRateInputChanged;
window.saveAllSellingRates = saveAllSellingRates;
window.saveAllCostPrices = saveAllCostPrices;
window.openCreatePriceGroupModal = openCreatePriceGroupModal;
window.openEditPriceGroupModal = openEditPriceGroupModal;
window.submitSavePriceGroupWithRates = submitSavePriceGroupWithRates;
window.duplicateCurrentSelectedGroup = duplicateCurrentSelectedGroup;
window.promptDuplicatePriceGroup = promptDuplicatePriceGroup;
window.confirmDeletePriceGroup = confirmDeletePriceGroup;
window.openAddNewFormatModal = openAddNewFormatModal;
window.submitAddNewFormat = submitAddNewFormat;

// Invoice Overview exports
window.showInvoiceOverview = showInvoiceOverview;
window.closeInvoiceOverview = closeInvoiceOverview;
window.invOvZoomIn = invOvZoomIn;
window.invOvZoomOut = invOvZoomOut;
window.invOvZoomFit = invOvZoomFit;
window.invOvEditInvoice = invOvEditInvoice;
window.invOvSendInvoice = invOvSendInvoice;
window.invOvPrintInvoice = invOvPrintInvoice;
window.invOvPdfInvoice = invOvPdfInvoice;
window.invOvDesignsInvoice = invOvDesignsInvoice;

// Delivery Overview exports
window.showDeliveryOverview = showDeliveryOverview;
window.viewChallan = viewChallan;
window.closeDeliveryOverview = closeDeliveryOverview;
window.ovZoomIn = ovZoomIn;
window.ovZoomOut = ovZoomOut;
window.ovZoomFit = ovZoomFit;
window.ovEditDelivery = ovEditDelivery;
window.ovConvertDelivery = ovConvertDelivery;
window.ovSendDelivery = ovSendDelivery;
window.ovPrintDelivery = ovPrintDelivery;
window.ovPdfDelivery = ovPdfDelivery;
window.ovDesignsDelivery = ovDesignsDelivery;
window.openArtworkPreviewModal = openArtworkPreviewModal;
window.loadDeliveryIntoForm = loadDeliveryIntoForm;

// Clients exports
window.loadClientsList = loadClientsList;
window.onClientsSearchInput = onClientsSearchInput;
window.onClientRowClicked = onClientRowClicked;
window.toggleClientActionMenu = toggleClientActionMenu;
window.closeAllClientMenus = closeAllClientMenus;
window.openNewClientModal = openNewClientModal;
window.openEditClientModal = openEditClientModal;
window.onClientTaxTypeChanged = onClientTaxTypeChanged;
window.toggleClientCrDr = toggleClientCrDr;
window.onClientLogoSelected = onClientLogoSelected;
window.clearClientLogo = clearClientLogo;
window.clearClientForm = clearClientForm;
window.submitSaveClientFull = submitSaveClientFull;
window.confirmDeleteClient = confirmDeleteClient;

// GST exports
window.loadGstView = loadGstView;
window.onGstYearChanged = onGstYearChanged;
window.onGstQuarterChanged = onGstQuarterChanged;
window.loadGstInvoicesAndKpis = loadGstInvoicesAndKpis;
window.onGstRowCbToggled = onGstRowCbToggled;
window.toggleSelectAllGstInvoices = toggleSelectAllGstInvoices;
window.markSelectedGstInvoicesFiled = markSelectedGstInvoicesFiled;
window.toggleGstr9Status = toggleGstr9Status;
window.exportGstCsv = exportGstCsv;
window.exportGstJson = exportGstJson;
window.viewGstInvoice = viewGstInvoice;

// ARTWORK DESIGNS
window.loadPendingDesignsList = loadPendingDesignsList;
window.onDesignsSearchInput = onDesignsSearchInput;
window.onDesignsSearchEnter = onDesignsSearchEnter;
window.onDesignsClientFilterChanged = onDesignsClientFilterChanged;
window.openBulkDesignsForSelectedClient = openBulkDesignsForSelectedClient;
window.openDesignAttachment = openDesignAttachment;
window.backFromDesignAttach = backFromDesignAttach;
window.selectDesignPreviewRow = selectDesignPreviewRow;
window.triggerRowUpload = triggerRowUpload;
window.onDesignSingleFileSelected = onDesignSingleFileSelected;
window.clearRowDesignImage = clearRowDesignImage;
window.onDesignDragOver = onDesignDragOver;
window.onDesignDrop = onDesignDrop;
window.calculateDesignColors = calculateDesignColors;
window.triggerBulkDesignUpload = triggerBulkDesignUpload;
window.onDesignBulkFilesSelected = onDesignBulkFilesSelected;
window.saveCurrentDesignAttachment = saveCurrentDesignAttachment;
window.markDesignNoNeed = markDesignNoNeed;
window.showPopupEnlargeImage = showPopupEnlargeImage;
window.closeDesignEnlargeModal = closeDesignEnlargeModal;
window.onTotalColorChange = onTotalColorChange;
window.onBulkTotalColorChange = onBulkTotalColorChange;

// STATEMENTS exports
window.initStatementsView = initStatementsView;
window.onStatementClientChanged = onStatementClientChanged;
window.viewClientLedger = viewClientLedger;
window.loadClientStatement = loadClientStatement;
window.toggleStatementFilterMenu = toggleStatementFilterMenu;
window.setStatementFilterPreset = setStatementFilterPreset;
window.openStatementDateRangeModal = openStatementDateRangeModal;
window.applyStatementDateRange = applyStatementDateRange;
window.printClientStatement = printClientStatement;
window.generateStatementPdf = generateStatementPdf;
window.closeClientStatement = closeClientStatement;

// SETTINGS & PROFILES exports
window.switchSettingsTab = switchSettingsTab;
window.loadSettingsView = loadSettingsView;
window.onCompanyProfileTypeChanged = onCompanyProfileTypeChanged;
window.uploadCompanyLogo = uploadCompanyLogo;
window.onCompanyLogoFileSelected = onCompanyLogoFileSelected;
window.openAddUserModal = openAddUserModal;
window.openEditUserModal = openEditUserModal;
window.submitSaveUser = submitSaveUser;
window.deleteUserAccount = deleteUserAccount;
window.setDefaultTaxSlabFromSettings = setDefaultTaxSlabFromSettings;
window.addNewTaxSlabFromSettings = addNewTaxSlabFromSettings;
window.deleteTaxSlabFromSettings = deleteTaxSlabFromSettings;
window.autoUpdateGstDueDates = autoUpdateGstDueDates;
window.selectPrintingTemplate = selectPrintingTemplate;
window.browseFolder = browseFolder;
window.detectGarviAssistantPath = detectGarviAssistantPath;
window.addDesignDetailOption = addDesignDetailOption;
window.deleteDesignDetailOption = deleteDesignDetailOption;
window.triggerDatabaseBackup = triggerDatabaseBackup;
window.triggerDatabaseRestore = triggerDatabaseRestore;
window.triggerDeleteAccountPrompt = triggerDeleteAccountPrompt;
window.saveAllSettings = saveAllSettings;
window.updateGstDueDateBadge = updateGstDueDateBadge;
window.calculateDueDaysLeft = calculateDueDaysLeft;

// DASHBOARD & REPORTS exports
window.loadDashboard = loadDashboard;
window.startDashboardAnimation = startDashboardAnimation;
window.openClientStatementById = openClientStatementById;
window.loadMonthlyReportView = loadMonthlyReportView;
window.onReportMonthChanged = onReportMonthChanged;
window.exportMonthlyReportPdf = exportMonthlyReportPdf;

// ==========================================
// AUTOCOMPLETE & SAVED INFO SUPPRESSOR (Point 2)
// ==========================================
function disableAllAutocomplete() {
  try {
    document.querySelectorAll("input, textarea, select").forEach(el => {
      el.setAttribute("autocomplete", "off");
      el.setAttribute("autocorrect", "off");
      el.setAttribute("autocapitalize", "off");
      el.setAttribute("spellcheck", "false");
      el.setAttribute("data-lpignore", "true");
      el.setAttribute("data-form-type", "other");
      if (el.tagName === "INPUT") el.autocomplete = "off";
    });
    document.querySelectorAll("form").forEach(f => {
      f.setAttribute("autocomplete", "off");
    });
  } catch (e) { }
}

// ==========================================
// STATEMENT QUICK RANGE SELECTOR (Point 4)
// ==========================================
function setStmtQuickRange(preset) {
  document.querySelectorAll(".stmt-range-btn").forEach(btn => btn.classList.remove("active"));
  if (window.event && window.event.target && window.event.target.classList.contains("stmt-range-btn")) {
    window.event.target.classList.add("active");
  }

  const fromInp = document.getElementById("stmt-modal-from-date");
  const toInp = document.getElementById("stmt-modal-to-date");
  if (!fromInp || !toInp) return;

  const now = new Date(Date.now() + (window.globalTimeOffsetMs || 0));
  const curY = now.getFullYear();

  if (preset === "2026-2027") {
    fromInp.value = "01-04-2026";
    toInp.value = "31-03-2027";
  } else if (preset === "2025-2026") {
    fromInp.value = "01-04-2025";
    toInp.value = "31-03-2026";
  } else if (preset === "quarter") {
    const curM = now.getMonth();
    let qStartM = Math.floor(curM / 3) * 3;
    let qEndM = qStartM + 2;
    const qEndDate = new Date(curY, qEndM + 1, 0);
    fromInp.value = `01-${String(qStartM + 1).padStart(2, "0")}-${curY}`;
    toInp.value = `${String(qEndDate.getDate()).padStart(2, "0")}-${String(qEndM + 1).padStart(2, "0")}-${curY}`;
  } else if (preset === "month") {
    const curM = now.getMonth();
    const lastDay = new Date(curY, curM + 1, 0).getDate();
    fromInp.value = `01-${String(curM + 1).padStart(2, "0")}-${curY}`;
    toInp.value = `${String(lastDay).padStart(2, "0")}-${String(curM + 1).padStart(2, "0")}-${curY}`;
  } else if (preset === "all") {
    fromInp.value = "01-04-2020";
    toInp.value = "31-03-2030";
  }
}

// ==========================================
// CUSTOM PRINT DIALOG CONTROLLER (Point 5 & custom_print_dialog.py)
// ==========================================
let currentPrintInvoice = null;

async function openInvoicePrintDialog(id, templateChoice = null) {
  let inv = null;
  if (window.__TAURI__) {
    try {
      const invFull = await invokeTauri("get_invoice_by_id", { id });
      if (invFull) {
        inv = { ...invFull.header, items: invFull.items, header: invFull.header };
      }
    } catch (e) {
      console.warn("Tauri get_invoice_by_id error:", e);
    }
  }
  if (!inv && window.DB_DATA && Array.isArray(window.DB_DATA.invoices)) {
    const head = window.DB_DATA.invoices.find(i => i.id === id);
    if (head) {
      const items = (window.DB_DATA.invoice_items || []).filter(it => it.inv_id === id);
      inv = { header: head, items: items, ...head };
    }
  }
  if (!inv) {
    showFloatingToast("Invoice details not found", "error");
    return;
  }

  currentPrintInvoice = inv;
  const header = inv.header || inv;
  cpCurrentDocType = "invoice";
  cpCurrentDocId = (header && header.id) ? header.id : id;
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");
  const titleEl = document.getElementById("custom-print-title");
  if (titleEl) titleEl.textContent = "Print";

  const client = (window.DB_DATA && window.DB_DATA.clients)
    ? window.DB_DATA.clients.find(c => c.client_name === header.client_name)
    : null;
  const isTax = header.is_gst === 1 || (client && client.is_gst === 1);

  renderCustomPrintSheet(inv, client, isTax, templateChoice);
  openModal("modal-custom-print-dialog");
}

cpDocPages = [];
cpCurrentPageIndex = 0;

function updatePrintPageIndicator() {
  const lbl = document.getElementById("custom-print-page-indicator");
  const total = (cpDocPages && cpDocPages.length > 0) ? cpDocPages.length : 1;
  if (lbl) {
    lbl.textContent = `Page ${cpCurrentPageIndex + 1} of ${total}`;
  }
}

async function renderCustomPrintSheet(invFull, client, isTax, templateChoice = null) {
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (!sheet) return;
  const header = invFull?.header || invFull;
  const invId = header?.id;
  if (window.__TAURI__ && invId) {
    try {
      const args = { invoiceId: parseInt(invId, 10) };
      if (templateChoice) args.templateChoice = templateChoice;
      const resStr = await invokeTauri("get_invoice_pdf_preview", args);
      const res = typeof resStr === "string" ? JSON.parse(resStr) : resStr;
      if (res && res.success && res.pages && res.pages.length > 0) {
        cpCurrentPdfPath = res.path || null;
        cpDocPages = res.pages;
        cpCurrentPageIndex = 0;
        updateCustomPrintPreview();
        populateCustomPrintPrinters();
        return;
      }
    } catch (e) {
      console.warn("Print preview error:", e);
    }
  }
  sheet.innerHTML = buildInvoiceDocumentHtml(invFull, client, isTax);
  cpActiveDocHtml = sheet.innerHTML;
  initPrintPreviewZoom();
  populateCustomPrintPrinters();
}
window.renderCustomPrintSheet = renderCustomPrintSheet;

async function renderCustomPrintDeliverySheet(dcFull, client, isTax) {
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (!sheet) return;

  const header = dcFull.header || dcFull;
  const items = dcFull.items || [];
  const dcId = header?.id;
  if (window.__TAURI__ && dcId) {
    try {
      const resStr = await invokeTauri("get_delivery_pdf_preview", { dcId: parseInt(dcId, 10) });
      const res = typeof resStr === "string" ? JSON.parse(resStr) : resStr;
      if (res && res.success && res.pages && res.pages.length > 0) {
        cpCurrentPdfPath = res.path || null;
        cpDocPages = res.pages;
        cpCurrentPageIndex = 0;
        updateCustomPrintPreview();
        populateCustomPrintPrinters();
        return;
      }
    } catch (e) {
      console.warn("Delivery print preview error:", e);
    }
  }
  const comp = (window.DB_DATA && window.DB_DATA.profiles && window.DB_DATA.profiles[isTax ? 1 : 0]) || {
    company: isTax ? "PREETHI ARTS" : "VENPA DESIGNERS",
    add1: "42, ARULJOTHI NAGAR",
    add2: "NEAR RTO GROUND",
    city: "TIRUPUR",
    phone_no: "9791266686",
    email: "thepreethiarts@gmail.com"
  };

  const clientCityState = [client?.city, client?.state].filter(Boolean).join(", ");
  const dcDate = formatToDDMMYYYY(header.date);
  const dcNo = String(header.dc_no || "");

  let totalColors = 0;
  const rowsHtml = items.map((it, idx) => {
    const colVal = parseInt(it.color || 0, 10);
    totalColors += colVal;
    const wVal = it.size_w !== undefined && it.size_w !== null ? it.size_w : "";
    const hVal = it.size_h !== undefined && it.size_h !== null ? it.size_h : "";
    const sizeStr = (wVal || hVal) ? `${wVal} X ${hVal}` : "";

    return `
      <tr style="height: 22px;">
        <td style="text-align: left; border-right: 1px solid #000000; padding: 4px 8px; font-weight: 600;">${escapeHtml(it.file_name || '')}</td>
        <td style="text-align: center; border-right: 1px solid #000000; padding: 4px 6px;">${escapeHtml(it.details || '')}</td>
        <td style="text-align: center; border-right: 1px solid #000000; padding: 4px 6px;">${escapeHtml(it.format_name || '')}</td>
        <td style="text-align: center; border-right: 1px solid #000000; padding: 4px 6px;">${sizeStr}</td>
        <td style="text-align: right; padding: 4px 8px;">${colVal || ''}</td>
      </tr>
    `;
  }).join("");

  const totalColsVal = header.total_colors || totalColors;

  sheet.innerHTML = `
    <div style="width: 100%; max-width: 560px; min-height: 792px; padding: 20px 24px; box-sizing: border-box; font-family: 'NT-Marley', sans-serif; background: #FFFFFF; color: #000000; display: flex; flex-direction: column; justify-content: space-between;">
      <div style="border: 1.5px solid #000000; box-sizing: border-box;">
        <!-- Top Header Grid -->
        <div style="display: grid; grid-template-columns: 110px 1fr 140px; padding: 10px 12px; align-items: center;">
          <!-- Logo & Company Name -->
          <div style="text-align: center;">
            ${comp.logo ? `<img src="${getAssetUrl(comp.logo)}" style="max-height: 38px; max-width: 90px; object-fit: contain; margin-bottom: 2px;" alt="Logo" onerror="handleImgLoadError(this, '${escapeHtml(comp.logo)}')">` : ''}
            <div style="font-size: 11.5px; font-weight: 800; color: #000000; text-transform: uppercase;">${escapeHtml(comp.company)}</div>
          </div>
          <!-- Company Address -->
          <div style="font-size: 10px; line-height: 1.4; padding-left: 10px; border-left: 1px solid #000000;">
            <div>${escapeHtml(comp.add1 || '')}</div>
            <div>${escapeHtml([comp.add2, comp.city].filter(Boolean).join(', '))}</div>
            <div>Ph: ${escapeHtml(comp.phone_no || '')}</div>
            <div>${escapeHtml(comp.email || '')}</div>
          </div>
          <!-- Type, No, Date -->
          <div style="text-align: right; font-size: 10px; line-height: 1.5;">
            <div style="font-size: 13px; font-weight: 800; text-transform: uppercase; margin-bottom: 2px;">Delivery Challan</div>
            <div><strong>No : </strong><span style="font-size: 12px; font-weight: bold;">${escapeHtml(dcNo)}</span></div>
            <div><strong>Date : </strong>${dcDate}</div>
          </div>
        </div>

        <!-- Dividing Line -->
        <div style="border-top: 1px solid #000000;"></div>

        <!-- Client Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; padding: 6px 12px; border-bottom: 1px solid #000000;">
          <div>
            <div style="font-size: 10px; font-weight: bold; color: #475569;">To :</div>
            <div style="font-size: 15px; font-weight: 800; margin-top: 2px;">${escapeHtml(header.client_name)}</div>
          </div>
          <div style="text-align: right; font-size: 10px; margin-top: 14px;">
            <div>${escapeHtml(clientCityState)}</div>
          </div>
        </div>

        <!-- Items Table -->
        <table style="width: 100%; border-collapse: collapse; font-size: 10.5px;">
          <thead>
            <tr style="background: #000000; color: #FFFFFF; font-weight: bold; font-size: 10.5px; height: 22px;">
              <th style="width: 48%; text-align: left; padding-left: 8px; border-right: 1px solid #FFFFFF;">File Name</th>
              <th style="width: 16%; text-align: center; border-right: 1px solid #FFFFFF;">Details</th>
              <th style="width: 16%; text-align: center; border-right: 1px solid #FFFFFF;">Format</th>
              <th style="width: 12%; text-align: center; border-right: 1px solid #FFFFFF;">Size</th>
              <th style="width: 8%; text-align: right; padding-right: 8px;">Col</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="5" style="text-align: center; padding: 16px;">No line items</td></tr>`}
          </tbody>
        </table>

        <!-- Spacer filler -->
        <div style="min-height: 140px; border-top: 1px solid #000000;"></div>

        <!-- Total Colors -->
        <div style="display: flex; justify-content: flex-end; padding: 6px 12px; border-top: 1px solid #000000; font-size: 11px; font-weight: bold;">
          <span style="margin-right: 18px;">Total</span>
          <span>${totalColsVal}</span>
        </div>

        <!-- Signatures & Notes -->
        <div style="display: flex; justify-content: space-between; align-items: flex-end; padding: 18px 12px 10px; border-top: 1px solid #000000; font-size: 10.5px;">
          <div>
            <div style="font-weight: bold; margin-bottom: 2px;">Receiver's Signature</div>
            ${header.notes ? `<div style="color: #64748B; font-size: 9.5px; margin-top: 4px;">${escapeHtml(header.notes)}</div>` : ''}
          </div>
          <div style="text-align: right;">
            <div style="font-weight: bold;">For ${escapeHtml(comp.company)}</div>
          </div>
        </div>
      </div>

      <!-- Hardcoded Gray Footer -->
      <div style="text-align: right; font-size: 9.5px; color: #64748B; margin-top: 6px;">
        Invoice Software Developed by Garvi Infotech, Ph: 9791266686
      </div>
    </div>
  `;
  cpActiveDocHtml = sheet.innerHTML;
  initPrintPreviewZoom();
  populateCustomPrintPrinters();
}
window.renderCustomPrintDeliverySheet = renderCustomPrintDeliverySheet;

function renderCustomPrintStatementSheet(stmt) {
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (!sheet || !stmt) return;

  const clientName = stmt.client_name;
  const periodText = `${formatToDDMMYYYY(stmt.from_date)} to ${formatToDDMMYYYY(stmt.to_date)}`;
  const opDr = stmt.opening_balance_debit > 0 ? parseFloat(stmt.opening_balance_debit).toFixed(2) : "";
  const opCr = stmt.opening_balance_credit > 0 ? parseFloat(stmt.opening_balance_credit).toFixed(2) : "";
  const trDr = stmt.total_billed > 0 ? parseFloat(stmt.total_billed).toFixed(2) : "0.00";
  const trCr = stmt.total_received > 0 ? parseFloat(stmt.total_received).toFixed(2) : "0.00";
  const clDr = stmt.closing_balance_debit > 0 ? parseFloat(stmt.closing_balance_debit).toFixed(2) : "";
  const clCr = stmt.closing_balance_credit > 0 ? parseFloat(stmt.closing_balance_credit).toFixed(2) : "";

  const comp = (window.DB_DATA && window.DB_DATA.profiles && window.DB_DATA.profiles[0]) || {
    company: "VENPA DESIGNERS",
    logo: ""
  };

  const rowsHtml = (stmt.entries || []).map((e, idx) => `
    <tr style="height: 20px;">
      <td style="text-align: center; border-right: 1px solid #000000; padding: 4px;">${idx + 1}</td>
      <td style="text-align: center; border-right: 1px solid #000000; padding: 4px;">${formatToDDMMYYYY(String(e.date || "").split(" ")[0])}</td>
      <td style="text-align: center; border-right: 1px solid #000000; padding: 4px;">${escapeHtml(e.ref_no || '')}</td>
      <td style="text-align: left; border-right: 1px solid #000000; padding: 4px 8px;">${escapeHtml(e.particulars || '')}</td>
      <td style="text-align: right; border-right: 1px solid #000000; padding: 4px 8px;">${e.billed_amount > 0 ? parseFloat(e.billed_amount).toFixed(2) : ''}</td>
      <td style="text-align: right; padding: 4px 8px;">${e.received_amount > 0 ? parseFloat(e.received_amount).toFixed(2) : ''}</td>
    </tr>
  `).join("");

  sheet.innerHTML = `
    <div style="width: 100%; max-width: 794px; min-height: 1123px; padding: 28px 32px; box-sizing: border-box; font-family: 'NT-Marley', sans-serif; background: #FFFFFF; color: #000000; display: flex; flex-direction: column; justify-content: space-between;">
      <div style="border: 1.5px solid #000000; box-sizing: border-box;">
        <!-- Top Header -->
        <div style="display: grid; grid-template-columns: 140px 1fr 140px; padding: 12px 14px; align-items: center;">
          <div style="text-align: center;">
            ${comp.logo ? `<img src="${getAssetUrl(comp.logo)}" style="max-height: 39px; max-width: 100px; object-fit: contain; margin-bottom: 2px;" alt="Logo" onerror="handleImgLoadError(this, '${escapeHtml(comp.logo)}')">` : ''}
            <div style="font-size: 11px; font-weight: 800; color: #000000; text-transform: uppercase;">${escapeHtml(comp.company)}</div>
          </div>
          <div style="text-align: center;">
            <div style="font-size: 15px; font-weight: bold; margin-bottom: 2px;">Period</div>
            <div style="font-size: 12px; font-weight: bold;">${periodText}</div>
          </div>
          <div style="text-align: right; font-size: 11px;">
            <div style="font-size: 16px; font-weight: 800; text-transform: uppercase;">Statement</div>
            <div style="color: #64748B; margin-top: 2px;">Page 1 of 1</div>
          </div>
        </div>

        <!-- Dividing Line -->
        <div style="border-top: 1px solid #000000;"></div>

        <!-- Client Section -->
        <div style="padding: 8px 14px; border-bottom: 1px solid #000000;">
          <span style="font-size: 11px; font-weight: bold;">To: </span>
          <span style="font-size: 16px; font-weight: 800; margin-left: 6px;">${escapeHtml(clientName)}</span>
        </div>

        <!-- Items Table -->
        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <thead>
            <tr style="background: #000000; color: #FFFFFF; font-weight: bold; font-size: 11px; height: 24px;">
              <th style="width: 6%; text-align: center; border-right: 1px solid #FFFFFF;">S.No</th>
              <th style="width: 14%; text-align: center; border-right: 1px solid #FFFFFF;">Date</th>
              <th style="width: 10%; text-align: center; border-right: 1px solid #FFFFFF;">Ref</th>
              <th style="width: 42%; text-align: left; padding-left: 8px; border-right: 1px solid #FFFFFF;">Particulars</th>
              <th style="width: 14%; text-align: right; padding-right: 8px; border-right: 1px solid #FFFFFF;">Billed</th>
              <th style="width: 14%; text-align: right; padding-right: 8px;">Received</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="6" style="text-align: center; padding: 18px;">No statement entries</td></tr>`}
          </tbody>
        </table>

        <!-- Spacer filler -->
        <div style="min-height: 220px; border-top: 1px solid #000000;"></div>

        <!-- Summary Calculation Box -->
        <div style="border-top: 1px solid #000000; padding: 10px 14px; font-size: 11.5px; line-height: 1.8;">
          <div style="display: grid; grid-template-columns: 1fr 120px 120px; text-align: right;">
            <div style="font-weight: bold;">Old Balance :</div>
            <div style="padding-right: 12px;">${opDr || '0.00'}</div>
            <div style="padding-right: 12px;">${opCr || '0.00'}</div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 120px 120px; text-align: right;">
            <div style="font-weight: bold;">Transactions :</div>
            <div style="padding-right: 12px;">${trDr}</div>
            <div style="padding-right: 12px;">${trCr}</div>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 120px 120px; text-align: right; border-top: 1px solid #000000; margin-top: 4px; padding-top: 4px; font-size: 14px; font-weight: 800;">
            <div>Total Balance :</div>
            <div style="padding-right: 12px;">${clDr || '0.00'}</div>
            <div style="padding-right: 12px;">${clCr || '0.00'}</div>
          </div>
        </div>
      </div>

      <!-- Hardcoded Gray Footer -->
      <div style="text-align: right; font-size: 9.5px; color: #64748B; margin-top: 8px;">
        Invoice Software Developed by Garvi Infotech, Ph: 9791266686
      </div>
    </div>
  `;
  cpActiveDocHtml = sheet.innerHTML;
  initPrintPreviewZoom();
  populateCustomPrintPrinters();
}
window.renderCustomPrintStatementSheet = renderCustomPrintStatementSheet;

function renderCustomPrintReceiptSheet(dataUrl, payment) {
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (!sheet) return;

  const pmt = payment || currentReceiptPayment || {};
  const recNo = pmt.receipt_no || "-";
  const clientName = pmt.client_name || "-";
  const src = dataUrl || (document.getElementById("pay-receipt-canvas") ? document.getElementById("pay-receipt-canvas").toDataURL("image/jpeg", 0.95) : "");

  sheet.innerHTML = `
    <div style="width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #ECEEF1; padding: 12px; box-sizing: border-box;">
      <div style="width: 100%; max-width: 600px; background: #FFFFFF; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); overflow: hidden; border: 1px solid #CBD5E1; display: flex; flex-direction: column; align-items: center;">
        <img src="${src}" alt="Payment Receipt #${escapeHtml(String(recNo))}" style="width: 100%; height: auto; display: block; border-radius: 8px;">
      </div>
      <div style="text-align: center; font-size: 10px; color: #64748B; margin-top: 10px; font-family: 'NT-Marley', sans-serif;">
        Receipt #${escapeHtml(String(recNo))} • ${escapeHtml(clientName)} • Invoice Software Developed by Garvi Infotech, Ph: 9791266686
      </div>
    </div>
  `;
  cpActiveDocHtml = sheet.innerHTML;
  initPrintPreviewZoom();
  populateCustomPrintPrinters();
}
window.renderCustomPrintReceiptSheet = renderCustomPrintReceiptSheet;

function renderCustomPrint12UpSheet(items) {
  const sheet = document.getElementById("custom-print-preview-sheet");
  if (!sheet) return;

  const list = items || design12UpState.items || [];
  const clientName = list[0]?.client_name || "Client";
  const refNo = list[0]?.ref_no || "Proof";

  const cellsHtml = list.slice(0, 12).map((it) => {
    const fn = it.effective_file_name || it.file_name || "Artwork";
    const col = it.total_color || it.color || "-";
    const imgPath = it.design_image_path || "";
    const preview = it.image_preview || (imgPath ? convertFileSrc(imgPath) : "");

    return `
      <div style="border: 0.5px solid #CBD5E1; padding: 6px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; height: 180px; background: #FFFFFF;">
        <div style="font-size: 10px; font-weight: bold; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">FN: ${escapeHtml(fn)}</div>
        <div style="font-size: 9.5px; color: #475569; margin-bottom: 4px;">Col: ${escapeHtml(String(col))}</div>
        <div style="flex: 1; display: flex; align-items: center; justify-content: center; background: #F8FAFC; overflow: hidden; border: 1px solid #E2E8F0; border-radius: 4px;">
          ${preview ? `<img src="${preview}" style="max-width: 100%; max-height: 100%; object-fit: contain;">` : `<span style="font-size: 9.5px; color: #94A3B8;">[ Image Preview ]</span>`}
        </div>
      </div>
    `;
  }).join("");

  sheet.innerHTML = `
    <div style="width: 100%; max-width: 794px; min-height: 1123px; padding: 24px; box-sizing: border-box; font-family: 'NT-Marley', sans-serif; background: #FFFFFF; color: #000000; display: flex; flex-direction: column; justify-content: space-between;">
      <div>
        <div style="border-bottom: 2px solid #000000; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center;">
          <h3 style="margin: 0; font-size: 14px; font-weight: 800; color: #000000;">GARVI SCREEN PRINTING — Design Artwork Proof Sheet • Client: ${escapeHtml(clientName)} • Ref: ${escapeHtml(refNo)}</h3>
          <span style="font-size: 11px; color: #64748B;">Page 1 of 1</span>
        </div>
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;">
          ${cellsHtml}
        </div>
      </div>
      <div style="text-align: right; font-size: 9.5px; color: #64748B; margin-top: 12px;">
        Invoice Software Developed by Garvi Infotech, Ph: 9791266686
      </div>
    </div>
  `;
  cpActiveDocHtml = sheet.innerHTML;
  initPrintPreviewZoom();
  populateCustomPrintPrinters();
}
window.renderCustomPrint12UpSheet = renderCustomPrint12UpSheet;


let cpPreviewZoom = 1.0;
let cpActiveDocHtml = "";

function getFilteredPrintPages() {
  if (!cpDocPages || cpDocPages.length === 0) return [0];
  const mode = document.querySelector('input[name="cp_pages_mode"]:checked')?.value || "all";
  let pages = [];
  if (mode === "custom") {
    const rangeStr = document.getElementById("cp-txt-custom-range")?.value || "";
    const parts = rangeStr.split(",");
    for (const part of parts) {
      if (part.includes("-")) {
        const [start, end] = part.split("-").map(s => parseInt(s.trim(), 10));
        if (!isNaN(start) && !isNaN(end)) {
          for (let p = Math.min(start, end); p <= Math.max(start, end); p++) {
            if (p >= 1 && p <= cpDocPages.length && !pages.includes(p - 1)) {
              pages.push(p - 1);
            }
          }
        }
      } else {
        const p = parseInt(part.trim(), 10);
        if (!isNaN(p) && p >= 1 && p <= cpDocPages.length && !pages.includes(p - 1)) {
          pages.push(p - 1);
        }
      }
    }
    if (pages.length === 0) {
      pages = Array.from({ length: cpDocPages.length }, (_, i) => i);
    }
  } else {
    pages = Array.from({ length: cpDocPages.length }, (_, i) => i);
  }

  const subset = document.getElementById("cp-cb-range-subset")?.value || "all";
  if (subset === "odd") {
    pages = pages.filter(p => (p + 1) % 2 !== 0);
  } else if (subset === "even") {
    pages = pages.filter(p => (p + 1) % 2 === 0);
  }

  if (document.getElementById("cp-chk-reverse")?.checked) {
    pages.reverse();
  }

  return pages.length > 0 ? pages : [0];
}

function updateCustomPrintPreview() {
  const sheet = document.getElementById("custom-print-preview-sheet");
  const vp = document.getElementById("custom-print-preview-viewport");
  const scaler = document.getElementById("custom-print-scaler");
  if (!sheet || !vp) return;

  const paperMap = {
    "A4": { w: 210.0, h: 297.0 },
    "A5": { w: 148.0, h: 210.0 },
    "Letter": { w: 215.9, h: 279.4 },
    "A3": { w: 297.0, h: 420.0 },
    "Legal": { w: 215.9, h: 355.6 }
  };
  const paperSel = document.getElementById("print-opt-paper")?.value || "A4";
  let paperDims = paperMap[paperSel] || { w: 210.0, h: 297.0 };
  let paper_w_mm = paperDims.w;
  let paper_h_mm = paperDims.h;

  const isLandscape = document.getElementById("print-opt-orientation")?.value === "landscape";
  if (isLandscape) {
    const t = paper_w_mm;
    paper_w_mm = paper_h_mm;
    paper_h_mm = t;
  }

  const maxW = Math.max(100, (vp.clientWidth || 460) - 48);
  const maxH = Math.max(100, (vp.clientHeight || 640) - 48);
  const paper_aspect = paper_w_mm / paper_h_mm;

  let sheet_w, sheet_h;
  if ((maxW / maxH) > paper_aspect) {
    sheet_h = maxH;
    sheet_w = sheet_h * paper_aspect;
  } else {
    sheet_w = maxW;
    sheet_h = sheet_w / paper_aspect;
  }
  const px_per_mm = sheet_w / paper_w_mm;

  sheet.style.width = `${Math.round(sheet_w)}px`;
  sheet.style.height = `${Math.round(sheet_h)}px`;
  sheet.style.minWidth = `${Math.round(sheet_w)}px`;
  sheet.style.minHeight = `${Math.round(sheet_h)}px`;
  sheet.style.maxWidth = `${Math.round(sheet_w)}px`;
  sheet.style.maxHeight = `${Math.round(sheet_h)}px`;
  sheet.style.position = "relative";
  sheet.style.background = "#FFFFFF";
  sheet.style.boxShadow = "0 4px 16px rgba(0,0,0,0.12)";
  sheet.style.border = "1px solid #D1D5DB";
  sheet.style.borderRadius = "2px";
  sheet.style.overflow = "hidden";
  sheet.style.boxSizing = "border-box";
  sheet.style.transform = "none";

  if (scaler) {
    scaler.style.width = `${Math.round(sheet_w)}px`;
    scaler.style.height = `${Math.round(sheet_h)}px`;
  }

  const m_px = Math.round(5.0 * px_per_mm);
  const print_w = sheet_w - (2 * m_px);
  const print_h = sheet_h - (2 * m_px);

  const base_pages = getFilteredPrintPages();
  const rangeHint = document.getElementById("cp-lbl-range-hint");
  if (rangeHint) {
    const totalDocs = (cpDocPages && cpDocPages.length > 0) ? cpDocPages.length : 1;
    rangeHint.textContent = `/ ${totalDocs} ⓘ`;
  }

  if (!cpDocPages || cpDocPages.length === 0) {
    sheet.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;color:#64748B;font-size:14px;gap:10px;background:#FFFFFF;">
        <div style="width:28px;height:28px;border:3px solid #E2E8F0;border-top-color:#6366F1;border-radius:50%;animation:spin 0.9s linear infinite;"></div>
        <span style="font-weight:600;color:#475569;">Loading Documents...</span>
      </div>
    `;
    return;
  }

  const isGrayscale = document.getElementById("print-chk-grayscale")?.checked;
  const filterCss = isGrayscale ? "filter: grayscale(100%);" : "";

  const isMultiple = document.getElementById("cp-tab-content-multiple")?.style.display === "flex";

  if (isMultiple) {
    const nPages = parseInt(document.getElementById("cp-cb-multi-pages")?.value || "2", 10);
    const isVert = document.getElementById("cp-cb-multi-order")?.value === "vertical";
    const drawBorder = document.getElementById("cp-chk-print-border")?.checked;
    const copies = Math.max(1, parseInt(document.getElementById("print-opt-copies")?.value || "1", 10));

    const expanded = [];
    for (let p of base_pages) {
      for (let c = 0; c < copies; c++) {
        expanded.push(p);
      }
    }

    const totalSheets = Math.max(1, Math.ceil(expanded.length / nPages));
    cpCurrentPageIndex = Math.max(0, Math.min(cpCurrentPageIndex, totalSheets - 1));
    const sheetIdx = cpCurrentPageIndex;

    const indicator = document.getElementById("custom-print-page-indicator");
    if (indicator) {
      indicator.textContent = `Sheet ${sheetIdx + 1} of ${totalSheets}`;
    }
    const btnPrev = document.getElementById("cp-btn-prev-page");
    const btnNext = document.getElementById("cp-btn-next-page");
    if (btnPrev) btnPrev.disabled = (sheetIdx <= 0);
    if (btnNext) btnNext.disabled = (sheetIdx >= totalSheets - 1);

    let cols = 1, rows = 2, rotatePortrait = false;
    if (nPages === 2) {
      if (!isLandscape) { cols = 1; rows = 2; rotatePortrait = true; }
      else { cols = 2; rows = 1; rotatePortrait = false; }
    } else if (nPages === 4) {
      cols = 2; rows = 2; rotatePortrait = false;
    } else if (nPages === 6) {
      if (!isLandscape) { cols = 2; rows = 3; rotatePortrait = true; }
      else { cols = 3; rows = 2; rotatePortrait = false; }
    } else { // 9
      cols = 3; rows = 3; rotatePortrait = false;
    }

    const cell_w = print_w / cols;
    const cell_h = print_h / rows;

    let cellsHtml = "";
    for (let cellIdx = 0; cellIdx < nPages; cellIdx++) {
      const c = !isVert ? (cellIdx % cols) : Math.floor(cellIdx / rows);
      const r = !isVert ? Math.floor(cellIdx / cols) : (cellIdx % rows);
      const cx = m_px + c * cell_w;
      const cy = m_px + r * cell_h;
      const borderCss = drawBorder ? "border: 1px dashed #94A3B8;" : "";

      const itemIdx = sheetIdx * nPages + cellIdx;
      let cellContent = "";
      if (itemIdx < expanded.length) {
        const docPageIdx = expanded[itemIdx];
        const imgSrc = cpDocPages[docPageIdx] || "";
        const rotStyle = (rotatePortrait && cpCurrentDocType === "delivery") ? "transform: rotate(90deg);" : "";
        cellContent = `<img src="${imgSrc}" style="max-width: 96%; max-height: 96%; object-fit: contain; ${rotStyle} ${filterCss} display: block;" alt="Page ${docPageIdx + 1}">`;
      } else {
        cellContent = `<span style="font-size: 11px; color: #CBD5E1;">Empty</span>`;
      }

      cellsHtml += `
        <div style="position: absolute; left: ${Math.round(cx + 2)}px; top: ${Math.round(cy + 2)}px; width: ${Math.round(cell_w - 4)}px; height: ${Math.round(cell_h - 4)}px; ${borderCss} display: flex; align-items: center; justify-content: center; box-sizing: border-box; overflow: hidden;">
          ${cellContent}
        </div>
      `;
    }
    sheet.innerHTML = cellsHtml;
  } else {
    // SIZE TAB MODE (Fit, Actual Size, Shrink, Custom Scale)
    const totalPages = Math.max(1, base_pages.length);
    cpCurrentPageIndex = Math.max(0, Math.min(cpCurrentPageIndex, totalPages - 1));
    const pageIdx = base_pages[cpCurrentPageIndex];

    const indicator = document.getElementById("custom-print-page-indicator");
    if (indicator) {
      indicator.textContent = `Page ${cpCurrentPageIndex + 1} of ${totalPages}`;
    }
    const btnPrev = document.getElementById("cp-btn-prev-page");
    const btnNext = document.getElementById("cp-btn-next-page");
    if (btnPrev) btnPrev.disabled = (cpCurrentPageIndex <= 0);
    if (btnNext) btnNext.disabled = (cpCurrentPageIndex >= totalPages - 1);

    let doc_w_mm = (cpCurrentDocType === "delivery") ? 148.0 : 210.0;
    let doc_h_mm = (cpCurrentDocType === "delivery") ? 210.0 : 297.0;

    const autoCenter = document.getElementById("print-chk-auto-center")?.checked ?? true;
    const autoRotate = document.getElementById("print-chk-auto-rotate")?.checked ?? true;

    let shouldRotate = false;
    if (autoRotate) {
      const docIsLand = doc_w_mm > doc_h_mm;
      const paperIsLand = paper_w_mm > paper_h_mm;
      if (docIsLand !== paperIsLand) {
        shouldRotate = true;
        const t = doc_w_mm;
        doc_w_mm = doc_h_mm;
        doc_h_mm = t;
      }
    }

    const fit_scale = Math.min(print_w / (doc_w_mm * px_per_mm), print_h / (doc_h_mm * px_per_mm));
    const fit_w = doc_w_mm * px_per_mm * fit_scale;
    const fit_h = doc_h_mm * px_per_mm * fit_scale;

    const isActual = document.getElementById("cp-rb-actual")?.checked;
    const isShrink = document.getElementById("cp-rb-shrink")?.checked;
    const isCustom = document.getElementById("cp-rb-custom-scale")?.checked;

    let target_w = fit_w;
    let target_h = fit_h;

    if (isActual) {
      target_w = doc_w_mm * px_per_mm;
      target_h = doc_h_mm * px_per_mm;
    } else if (isShrink) {
      if ((doc_w_mm * px_per_mm > print_w) || (doc_h_mm * px_per_mm > print_h)) {
        target_w = fit_w;
        target_h = fit_h;
      } else {
        target_w = doc_w_mm * px_per_mm;
        target_h = doc_h_mm * px_per_mm;
      }
    } else if (isCustom) {
      const scalePct = (parseFloat(document.getElementById("cp-spin-scale")?.value || "100") || 100) / 100.0;
      target_w = fit_w * scalePct;
      target_h = fit_h * scalePct;
    }

    let target_x = m_px;
    let target_y = m_px;
    if (autoCenter) {
      target_x = m_px + Math.max(0, (print_w - target_w) / 2);
      target_y = m_px + Math.max(0, (print_h - target_h) / 2);
    }

    const rotCss = shouldRotate ? "transform: rotate(90deg);" : "";
    const imgSrc = (cpDocPages && cpDocPages.length > pageIdx) ? cpDocPages[pageIdx] : "";
    sheet.innerHTML = `
      <div style="position: absolute; left: ${Math.round(target_x)}px; top: ${Math.round(target_y)}px; width: ${Math.round(target_w)}px; height: ${Math.round(target_h)}px; box-shadow: 0 1px 4px rgba(0,0,0,0.12); overflow: hidden; background: #FFFFFF; display: flex; align-items: center; justify-content: center;">
        <img src="${imgSrc}" style="width: 100%; height: 100%; object-fit: fill; ${rotCss} ${filterCss} display: block;" alt="Document Page">
      </div>
    `;
  }
}

function fitCustomPrintSheet() {
  updateCustomPrintPreview();
}

function initPrintPreviewZoom() {
  updateCustomPrintPreview();
}

function onCustomPrintPaperSizeChanged(val) {
  updateCustomPrintPreview();
}

function onCustomPrintOrientationChanged(val) {
  updateCustomPrintPreview();
}

function onCustomPrintCopiesChanged(val) {
  updateCustomPrintPreview();
}

function onCustomPrintGrayscaleChanged(checked) {
  updateCustomPrintPreview();
}

function onCustomPrintPagesMode(mode) {
  const txt = document.getElementById("cp-txt-custom-range");
  if (txt) {
    txt.disabled = (mode !== "custom");
    txt.style.background = (mode === "custom") ? "#FFFFFF" : "#F8FAFC";
    txt.style.color = (mode === "custom") ? "#1E293B" : "#94A3B8";
  }
  updateCustomPrintPreview();
}

function onCustomPrintSetTab(tab) {
  const btnSize = document.getElementById("cp-tab-size");
  const btnMulti = document.getElementById("cp-tab-multiple");
  const cSize = document.getElementById("cp-tab-content-size");
  const cMulti = document.getElementById("cp-tab-content-multiple");

  if (tab === "size") {
    if (btnSize) { btnSize.style.background = "#FFFFFF"; btnSize.style.fontWeight = "700"; btnSize.style.color = "#1E293B"; btnSize.style.boxShadow = "0 1px 3px rgba(0,0,0,0.08)"; }
    if (btnMulti) { btnMulti.style.background = "transparent"; btnMulti.style.fontWeight = "500"; btnMulti.style.color = "#64748B"; btnMulti.style.boxShadow = "none"; }
    if (cSize) cSize.style.display = "grid";
    if (cMulti) cMulti.style.display = "none";
  } else {
    if (btnMulti) { btnMulti.style.background = "#FFFFFF"; btnMulti.style.fontWeight = "700"; btnMulti.style.color = "#1E293B"; btnMulti.style.boxShadow = "0 1px 3px rgba(0,0,0,0.08)"; }
    if (btnSize) { btnSize.style.background = "transparent"; btnSize.style.fontWeight = "500"; btnSize.style.color = "#64748B"; btnSize.style.boxShadow = "none"; }
    if (cSize) cSize.style.display = "none";
    if (cMulti) cMulti.style.display = "flex";
  }
  updateCustomPrintPreview();
}

function onCustomPrintSizingMode(mode) {
  const scaleInput = document.getElementById("cp-spin-scale");
  if (scaleInput) {
    scaleInput.disabled = (mode !== "custom");
  }
  updateCustomPrintPreview();
}

function onCustomPrintScaleChanged(val) {
  updateCustomPrintPreview();
}

function onCustomPrintMultiChanged() {
  updateCustomPrintPreview();
}

function cpNavigatePage(dir) {
  const isMultiple = document.getElementById("cp-tab-content-multiple")?.style.display === "flex";
  const base_pages = getFilteredPrintPages();
  const nPages = parseInt(document.getElementById("cp-cb-multi-pages")?.value || "2", 10);
  const copies = Math.max(1, parseInt(document.getElementById("print-opt-copies")?.value || "1", 10));
  const maxPages = isMultiple ? Math.max(1, Math.ceil((base_pages.length * copies) / nPages)) : Math.max(1, base_pages.length);

  const nextIdx = cpCurrentPageIndex + dir;
  if (nextIdx >= 0 && nextIdx < maxPages) {
    cpCurrentPageIndex = nextIdx;
    updateCustomPrintPreview();
  }
}

async function populateCustomPrintPrinters() {
  const sel = document.getElementById("print-opt-printer");
  if (!sel) return;
  if (window.__TAURI__) {
    try {
      const printers = await invokeTauri("list_system_printers");
      if (Array.isArray(printers) && printers.length > 0) {
        sel.innerHTML = printers.map((p, idx) => `<option value="${escapeHtml(p)}" ${idx === 0 ? "selected" : ""}>${escapeHtml(p)}</option>`).join("") + `<option value="pdf">Save as PDF</option>`;
        return;
      }
    } catch (e) {
      console.warn("Could not list system printers:", e);
    }
  }
  sel.innerHTML = `
    <option value="system" selected>Default System Printer</option>
    <option value="Microsoft Print to PDF">Microsoft Print to PDF</option>
    <option value="pdf">Save as PDF</option>
  `;
}

async function openSelectedPrinterProperties() {
  const sel = document.getElementById("print-opt-printer");
  const pName = sel ? sel.value : "";
  if (!pName || pName === "pdf") {
    if (typeof showFloatingToast === "function") {
      showFloatingToast("Please select a physical system printer to view properties.", "warning");
    }
    return;
  }
  if (window.__TAURI__) {
    try {
      await invokeTauri("open_printer_properties", { printerName: pName });
      if (typeof showFloatingToast === "function") {
        showFloatingToast(`Opening properties for ${pName}...`, "print", "Printer Properties");
      }
    } catch (e) {
      console.error("Open printer properties error:", e);
      if (typeof showFloatingToast === "function") {
        showFloatingToast(`Could not open printer properties: ${e}`, "error");
      }
    }
  } else {
    if (typeof showFloatingToast === "function") {
      showFloatingToast("Printer properties are available in the desktop application.", "info");
    }
  }
}

async function executeCustomPrint() {
  const sel = document.getElementById("print-opt-printer");
  const pName = sel ? sel.value : "system";
  const isGrayscale = !!document.getElementById("print-chk-grayscale")?.checked;

  // If user explicitly chose Save as PDF
  if (pName === "pdf") {
    closeModal("modal-custom-print-dialog");
    if (typeof cpCurrentDocType !== "undefined") {
      if (cpCurrentDocType === "invoice" && cpCurrentDocId) {
        await exportInvoicePdf(Array.isArray(cpCurrentDocId) ? cpCurrentDocId[0] : cpCurrentDocId);
        return;
      } else if (cpCurrentDocType === "delivery" && cpCurrentDocId) {
        await exportDeliveryPdf(Array.isArray(cpCurrentDocId) ? cpCurrentDocId[0] : cpCurrentDocId);
        return;
      } else if (cpCurrentDocType === "statement") {
        await generateStatementPdf();
        return;
      } else if (cpCurrentDocType === "quotation") {
        await coExportQuotationPdf();
        return;
      } else if (cpCurrentDocType === "12up") {
        await exportDesign12UpPdf();
        return;
      }
    }
    return;
  }

  if (window.__TAURI__) {
    const pagesToPrint = (typeof cpDocPages !== "undefined" && Array.isArray(cpDocPages)) ? cpDocPages : [];
    if (!pagesToPrint.length && !cpCurrentPdfPath) {
      showFloatingToast("Document pages are still loading, please wait...", "warning");
      return;
    }

    const sizingMode = document.getElementById("cp-rb-actual")?.checked
      ? "actual"
      : (document.getElementById("cp-rb-shrink")?.checked
        ? "shrink"
        : (document.getElementById("cp-rb-custom-scale")?.checked ? "custom" : "fit"));
    const isMulti = document.getElementById("cp-tab-content-multiple")?.style.display === "flex";
    const payload = {
      printer_name: pName,
      paper_size: document.getElementById("print-opt-paper")?.value || "A4",
      copies: Math.max(1, parseInt(document.getElementById("print-opt-copies")?.value || "1", 10) || 1),
      orientation: document.getElementById("print-opt-orientation")?.value || "portrait",
      grayscale: isGrayscale,
      auto_center: document.getElementById("print-chk-auto-center")?.checked ?? true,
      auto_rotate: document.getElementById("print-chk-auto-rotate")?.checked ?? true,
      sizing_mode: sizingMode,
      custom_scale: parseFloat(document.getElementById("cp-spin-scale")?.value || "100") || 100,
      multi_enabled: isMulti,
      multi_pages: parseInt(document.getElementById("cp-cb-multi-pages")?.value || "2", 10) || 2,
      multi_order: document.getElementById("cp-cb-multi-order")?.value || "horizontal",
      multi_border: !!document.getElementById("cp-chk-print-border")?.checked,
      page_indices: getFilteredPrintPages(),
      pdf_path: cpCurrentPdfPath || "",
      pages_b64: pagesToPrint,
      doc_title: document.getElementById("custom-print-modal-title")?.textContent || "Garvi Screen Printing Document"
    };

    const btn = document.getElementById("cp-btn-execute-print");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Printing...";
    }
    try {
      showFloatingToast("Sending directly to printer...", "print", "Print Job");
      const resJson = await invokeTauri("execute_direct_print", { payloadJson: JSON.stringify(payload) });
      const res = typeof resJson === "string" ? JSON.parse(resJson) : resJson;
      if (res && res.success) {
        closeModal("modal-custom-print-dialog");
        showFloatingToast(`Printed ${res.sheets_printed} sheet(s) on ${res.printer}`, "success", "Printed");
      } else {
        showFloatingToast("Print failed: " + ((res && res.error) || "Unknown error"), "error");
      }
    } catch (err) {
      console.error("Direct print error:", err);
      showFloatingToast("Direct print failed: " + err, "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Print";
      }
    }
  } else {
    showFloatingToast("Preparing document for printing...", "print", "Print Job");
    setTimeout(() => {
      window.print();
    }, 150);
  }
}

// ==========================================
// PAYMENT RECEIPT CANVAS & JPG (Point 8 & V30 payments_view.py)
// ==========================================
let currentReceiptPayment = null;

function drawPaymentReceiptCanvas(payment, client) {
  const canvas = document.getElementById("pay-receipt-canvas");
  if (!canvas) return;
  const dpr = 2; // HiDPI 2x
  const w = 800;
  const h = 600;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";

  const ctx = canvas.getContext("2d");
  ctx.resetTransform?.();
  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = "#F4F7F6";
  ctx.fillRect(0, 0, w, h);

  // Main Card
  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, 30, 30, w - 60, h - 60, 14);
  ctx.fill();

  // Header Banner
  ctx.fillStyle = "#4F46E5";
  roundTopRect(ctx, 30, 30, w - 60, 90, 14);
  ctx.fill();

  // Header Title
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 22px 'NT-Marley', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PAYMENT RECEIPT", w / 2, 75);

  // Company Name & Subtitle
  ctx.fillStyle = "#1E293B";
  ctx.font = "bold 15px 'NT-Marley', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("PREETHI ARTS", 60, 160);

  ctx.fillStyle = "#64748B";
  ctx.font = "500 11px 'NT-Marley', sans-serif";
  ctx.fillText("Official Payment & Acknowledgment Receipt", 60, 185);

  // Divider
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(60, 205);
  ctx.lineTo(w - 60, 205);
  ctx.stroke();

  // Receipt Details Table
  const amt = parseFloat(payment.amount || 0);
  const bal = client ? parseFloat(client.current_balance || client.balance || 0) : 0;
  const details = [
    ["Receipt Number:", `#${payment.receipt_no}`],
    ["Payment Date:", formatDeliveryDate(payment.date)],
    ["Received From:", payment.client_name || "-"],
    ["Payment Mode:", payment.payment_mode || "Cash"],
    ["Amount Received:", `₹ ${amt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
    ["Outstanding Balance:", `₹ ${bal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]
  ];

  let y = 240;
  details.forEach(([lbl, val]) => {
    ctx.fillStyle = "#64748B";
    ctx.font = "500 12.5px 'NT-Marley', sans-serif";
    ctx.fillText(lbl, 60, y);

    if (lbl.includes("Amount")) {
      ctx.fillStyle = "#16A34A";
      ctx.font = "bold 14px 'NT-Marley', sans-serif";
    } else if (lbl.includes("Outstanding")) {
      ctx.fillStyle = "#DC2626";
      ctx.font = "bold 14px 'NT-Marley', sans-serif";
    } else {
      ctx.fillStyle = "#1E293B";
      ctx.font = "bold 13px 'NT-Marley', sans-serif";
    }
    ctx.fillText(val, 260, y);
    y += 36;
  });

  // Footer Box
  ctx.fillStyle = "#F8FAFC";
  roundRect(ctx, 60, 470, w - 120, 60, 8);
  ctx.fill();

  ctx.fillStyle = "#475569";
  ctx.font = "500 10.5px 'NT-Marley', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("This is a computer generated payment receipt. No physical signature required.", w / 2, 500);
}

function downloadPaymentReceiptJpg() {
  const canvas = document.getElementById("pay-receipt-canvas");
  if (!canvas || !currentReceiptPayment) return;

  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  const fn = `Receipt_${currentReceiptPayment.receipt_no}_${(currentReceiptPayment.client_name || "").replace(/\s+/g, '_')}.jpg`;

  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = fn;
  a.click();
  showFloatingToast(`Payment Receipt JPG downloaded!`, "payment", "Receipt Saved");
}

function printPaymentReceiptDirect() {
  const canvas = document.getElementById("pay-receipt-canvas");
  if (!canvas || !currentReceiptPayment) {
    window.print();
    return;
  }
  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  cpCurrentDocType = "receipt";
  resetCustomPrintDialogDefaults("A4");
  cpDocPages = [dataUrl];
  const titleEl = document.getElementById("custom-print-title");
  if (titleEl) titleEl.textContent = "Print";
  renderCustomPrintReceiptSheet(dataUrl, currentReceiptPayment);
  openModal("modal-custom-print-dialog");
}

// ==========================================
// 12-UP DESIGN PREVIEW DIALOG (V30 DesignPreviewDialog)
// ==========================================
let design12UpState = {
  items: [],
  page: 1,
  pageSize: 12
};

function resolveDisplayDesignNames(items) {
  let lastFn = "";
  return (items || []).map((it) => {
    if (!it) return it;
    const rawFn = String(it.file_name || "").trim();
    if (rawFn) lastFn = rawFn;
    const det = String(it.details || "").trim();
    const effectiveFn = rawFn || [lastFn, det].filter(Boolean).join(" ");
    return { ...it, effective_file_name: effectiveFn };
  });
}

function openDesign12UpPreview(items) {
  // Rule 1: Resolve effective FN (inheriting previous FN + details) across all rows, then skip unattached
  const resolvedAll = resolveDisplayDesignNames(items);
  const validItems = resolvedAll
    .filter(it => it && it.design_image_path && String(it.design_image_path).trim())
    .map(it => ({ ...it, file_name: it.effective_file_name || it.file_name || "" }));
  if (validItems.length === 0) {
    showFloatingToast("No artwork design items with attached images found.", "warning");
    return;
  }

  // Rule 2: If a client's images finish in a row, next client starts from next row
  const clientsMap = new Map();
  validItems.forEach(it => {
    const cName = (it.client_name || "General").trim();
    if (!clientsMap.has(cName)) clientsMap.set(cName, []);
    clientsMap.get(cName).push(it);
  });

  const gridItems = [];
  for (const [cName, cItems] of clientsMap.entries()) {
    gridItems.push(...cItems);
    const pad = (3 - (cItems.length % 3)) % 3;
    for (let p = 0; p < pad; p++) {
      gridItems.push(null);
    }
  }

  design12UpState.rawItems = validItems;
  design12UpState.items = gridItems;
  design12UpState.page = 1;
  design12UpState.pageSize = 12;

  renderDesign12UpPage();
  openModal("modal-design-12up-preview");
}

function renderDesign12UpPage() {
  const grid = document.getElementById("design-12up-grid");
  const lblPage = document.getElementById("lbl-design-12up-page");
  const btnPrev = document.getElementById("btn-design-12up-prev");
  const btnNext = document.getElementById("btn-design-12up-next");
  if (!grid) return;

  const total = design12UpState.items.length;
  const totalPages = Math.max(1, Math.ceil(total / design12UpState.pageSize));
  const curPage = Math.min(design12UpState.page, totalPages);
  design12UpState.page = curPage;

  const validCount = design12UpState.rawItems ? design12UpState.rawItems.length : total;
  if (lblPage) lblPage.textContent = `Page ${curPage} of ${totalPages} (${validCount} Designs)`;
  if (btnPrev) btnPrev.disabled = (curPage <= 1);
  if (btnNext) btnNext.disabled = (curPage >= totalPages);

  const startIdx = (curPage - 1) * design12UpState.pageSize;
  const pageItems = design12UpState.items.slice(startIdx, startIdx + design12UpState.pageSize);

  let html = "";
  for (let i = 0; i < design12UpState.pageSize; i++) {
    const it = pageItems[i];
    if (it) {
      const rawPath = it.design_image_path || "";
      const src = rawPath ? getAssetUrl(rawPath) : "";
      const fname = (it.file_name || "Artwork").trim();
      const col = it.color || it.total_color || 1;
      html += `
        <div class="design-12up-slot">
          <div class="design-12up-img-wrap" id="d12up-wrap-${i}" onclick="showPopupEnlargeImage('${src || ''}', '${escapeHtml(fname)}')">
            <img id="d12up-img-${i}" src="${src}" data-raw-path="${escapeHtml(rawPath)}" alt="${escapeHtml(fname)}" onerror="handleImgLoadError(this, this.dataset.rawPath)">
          </div>
          <div class="design-12up-meta">
            <div class="design-12up-fn" title="${escapeHtml(fname)}">FN: ${escapeHtml(fname)}</div>
            <div class="design-12up-col">Color : ${escapeHtml(String(col))}</div>
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="design-12up-slot empty" style="border: 1px dashed transparent; background: transparent;">
          <div class="design-12up-img-wrap" style="background: transparent;"></div>
          <div class="design-12up-meta">
            <div class="design-12up-fn">&nbsp;</div>
            <div class="design-12up-col">&nbsp;</div>
          </div>
        </div>
      `;
    }
  }
  grid.innerHTML = html;

  // Asynchronously resolve image base64 directly from disk for guaranteed rendering
  pageItems.forEach((it, idx) => {
    if (it && it.design_image_path) {
      const p = it.design_image_path.trim();
      if (p.startsWith("data:")) {
        const imgEl = document.getElementById(`d12up-img-${idx}`);
        if (imgEl) imgEl.src = p;
      } else if (window.__TAURI__) {
        invokeTauri("get_image_base64", { path: p })
          .then(b64 => {
            if (b64) {
              const imgEl = document.getElementById(`d12up-img-${idx}`);
              const ext = (p.split('.').pop() || 'webp').toLowerCase();
              const mime = (ext === 'png') ? 'image/png' : ((ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg' : 'image/webp');
              const fullSrc = b64.startsWith("data:") ? b64 : `data:${mime};base64,${b64}`;
              if (imgEl) imgEl.src = fullSrc;
              const wrapEl = document.getElementById(`d12up-wrap-${idx}`);
              const fname = (it.file_name || "Artwork").trim();
              if (wrapEl) wrapEl.onclick = () => showPopupEnlargeImage(fullSrc, fname);
            }
          })
          .catch(() => { });
      }
    }
  });

  // Enable mouse wheel paging over the 12-up preview grid
  if (!grid.dataset.wheelBound) {
    grid.dataset.wheelBound = "true";
    grid.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (e.deltaY > 20) {
        design12UpNextPage();
      } else if (e.deltaY < -20) {
        design12UpPrevPage();
      }
    }, { passive: false });
  }
}

function design12UpPrevPage() {
  if (design12UpState.page > 1) {
    design12UpState.page--;
    renderDesign12UpPage();
  }
}

function design12UpNextPage() {
  const totalPages = Math.ceil(design12UpState.items.length / design12UpState.pageSize);
  if (design12UpState.page < totalPages) {
    design12UpState.page++;
    renderDesign12UpPage();
  }
}

async function printDesign12UpSheet() {
  const rawItems = design12UpState.rawItems || design12UpState.items.filter(Boolean);
  if (!rawItems || rawItems.length === 0) {
    showFloatingToast("No artwork designs to print.", "warning");
    return;
  }
  cpCurrentDocType = "12up";
  cpCurrentDocId = 0;
  cpDocPages = [];
  resetCustomPrintDialogDefaults("A4");

  const titleEl = document.getElementById("custom-print-title");
  if (titleEl) titleEl.textContent = "Print - Design Artwork Proof";

  openModal("modal-custom-print-dialog");
  populateCustomPrintPrinters();

  const sheet = document.getElementById("custom-print-preview-sheet");
  if (sheet) {
    sheet.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#64748B;font-size:14px;font-family:'NT-Marley',sans-serif;">Generating Artwork Proof Preview...</div>`;
  }

  if (window.__TAURI__) {
    try {
      const resStr = await invokeTauri("get_artwork_pdf_preview", {
        sourceType: "items",
        sourceId: 0,
        itemsJson: JSON.stringify(rawItems)
      });
      const res = typeof resStr === "string" ? JSON.parse(resStr) : resStr;
      if (res && res.success && res.pages && res.pages.length > 0) {
        cpCurrentPdfPath = res.path || null;
        cpDocPages = res.pages;
        cpCurrentPageIndex = 0;
        updateCustomPrintPreview();
        return;
      } else {
        const err = (res && res.error) ? res.error : "Failed to load artwork preview pages";
        showFloatingToast(err, "error");
      }
    } catch (e) {
      console.warn("Artwork proof preview error:", e);
      showFloatingToast("Failed to generate artwork preview: " + e, "error");
    }
  }
}

async function exportDesign12UpPdf() {
  const rawItems = design12UpState.rawItems || design12UpState.items.filter(Boolean);
  if (!rawItems || rawItems.length === 0) {
    showFloatingToast("No artwork designs to export.", "warning");
    return;
  }
  showFloatingToast("Generating 12-Up Design Artwork PDF...", "print", "Export PDF");
  if (window.__TAURI__) {
    try {
      const savedPath = await invokeTauri("export_design_artwork_pdf", {
        sourceType: "items",
        sourceId: 0,
        itemsJson: JSON.stringify(rawItems)
      });
      showPdfExportToast(savedPath, "Design Artwork");
      return savedPath;
    } catch (err) {
      console.error("Export Design 12-Up PDF error:", err);
      showFloatingToast("Design Artwork PDF Export failed: " + err, "error");
    }
  } else {
    printDesign12UpSheet();
  }
}

// Window global bindings for newly added features
window.disableAllAutocomplete = disableAllAutocomplete;
window.setStmtQuickRange = setStmtQuickRange;
window.openInvoicePrintDialog = openInvoicePrintDialog;
window.renderCustomPrintSheet = renderCustomPrintSheet;
window.renderCustomPrintDeliverySheet = renderCustomPrintDeliverySheet;
window.renderCustomPrintStatementSheet = renderCustomPrintStatementSheet;
window.renderCustomPrintReceiptSheet = renderCustomPrintReceiptSheet;
window.renderCustomPrint12UpSheet = renderCustomPrint12UpSheet;
window.onCustomPrintPaperSizeChanged = onCustomPrintPaperSizeChanged;
window.onCustomPrintOrientationChanged = onCustomPrintOrientationChanged;
window.onCustomPrintGrayscaleChanged = onCustomPrintGrayscaleChanged;
window.onCustomPrintPagesMode = onCustomPrintPagesMode;
window.onCustomPrintSetTab = onCustomPrintSetTab;
window.onCustomPrintSizingMode = onCustomPrintSizingMode;
window.onCustomPrintScaleChanged = onCustomPrintScaleChanged;
window.cpNavigatePage = cpNavigatePage;
window.executeCustomPrint = executeCustomPrint;
window.drawPaymentReceiptCanvas = drawPaymentReceiptCanvas;
window.downloadPaymentReceiptJpg = downloadPaymentReceiptJpg;
window.printPaymentReceiptDirect = printPaymentReceiptDirect;
window.openDesign12UpPreview = openDesign12UpPreview;
window.renderDesign12UpPage = renderDesign12UpPage;
window.design12UpPrevPage = design12UpPrevPage;
window.design12UpNextPage = design12UpNextPage;
window.printDesign12UpSheet = printDesign12UpSheet;
window.exportDesign12UpPdf = exportDesign12UpPdf;
window.openSelectedPrinterProperties = openSelectedPrinterProperties;
window.populateCustomPrintPrinters = populateCustomPrintPrinters;
window.onCustomPrintCopiesChanged = onCustomPrintCopiesChanged;
window.onCustomPrintMultiChanged = onCustomPrintMultiChanged;
window.formatAppDate = formatDeliveryDate;
window.toggleEditCurrentGroupRates = toggleEditCurrentGroupRates;
window.saveCurrentGroupRatesOrCosts = saveCurrentGroupRatesOrCosts;
window.deleteCurrentSelectedGroup = deleteCurrentSelectedGroup;
window.fitCustomPrintSheet = fitCustomPrintSheet;
window.updateCustomPrintPreview = updateCustomPrintPreview;
window.bulkPrintDeliveries = bulkPrintDeliveries;
window.bulkDesignDeliveries = bulkDesignDeliveries;
window.showArtworkHoverPopover = showArtworkHoverPopover;
window.hideArtworkHoverPopover = hideArtworkHoverPopover;
window.handleImgLoadError = handleImgLoadError;
window.convertFileSrc = getAssetUrl;
window.getAssetUrl = getAssetUrl;

// Client Overview & Notifications Bindings (V30 Matching Spec)
window.showClientOverview = showClientOverview;
window.closeClientOverview = closeClientOverview;
window.switchCoTab = switchCoTab;
window.coCalPrevMonth = coCalPrevMonth;
window.coCalNextMonth = coCalNextMonth;
window.coPrintQuotation = coPrintQuotation;
window.coExportQuotationPdf = coExportQuotationPdf;
window.onCoDesignsSearch = onCoDesignsSearch;
window.coDesPrevPage = coDesPrevPage;
window.coDesNextPage = coDesNextPage;
window.coOpenFullStatement = coOpenFullStatement;
window.coPrintStatement = coPrintStatement;
window.switchCoRecPeriod = switchCoRecPeriod;
window.onEditClientFromOverview = onEditClientFromOverview;
window.coDownloadStatement = coDownloadStatement;
window.coNewInvoiceForClient = coNewInvoiceForClient;
window.coViewPendingDeliveries = coViewPendingDeliveries;
window.coViewPendingInvoices = coViewPendingInvoices;
window.switchNotifTab = switchNotifTab;
window.clearAllNotificationsUI = clearAllNotificationsUI;
window.dismissNotificationUI = dismissNotificationUI;
window.onNotifViewClick = onNotifViewClick;
window.loadNotificationsView = loadNotificationsView;
window.loadDesignGalleryView = loadDesignGalleryView;
window.onDesignGallerySearchInput = onDesignGallerySearchInput;
window.onDesignGalleryFilterChanged = onDesignGalleryFilterChanged;
window.designGalleryPrevPage = designGalleryPrevPage;
window.designGalleryNextPage = designGalleryNextPage;
window.openDesignGalleryItem = openDesignGalleryItem;

// Global Search & Calendar Day Deliveries Bindings
window.onGlobalSearchInputChanged = onGlobalSearchInputChanged;
window.clearGlobalSearchInput = clearGlobalSearchInput;
window.executeGlobalSearch = executeGlobalSearch;
window.setGsCategoryFilter = setGsCategoryFilter;
window.openGsArtworkDetailsByIndex = openGsArtworkDetailsByIndex;
window.openGsArtworkDetails = openGsArtworkDetails;
window.gsOpenExternalArtwork = gsOpenExternalArtwork;
window.gsViewDelivery = gsViewDelivery;
window.gsViewInvoice = gsViewInvoice;
window.gsViewPayment = gsViewPayment;
window.gsViewClient = gsViewClient;
window.coShowDayDeliveries = coShowDayDeliveries;

// Tools Hub Bindings
window.switchToolsSubTab = switchToolsSubTab;
window.loadToolsView = loadToolsView;
window.toolsAutoAddSystemPdfs = toolsAutoAddSystemPdfs;
window.toolsBrowsePdfFiles = toolsBrowsePdfFiles;
window.toolsClearMergerFiles = toolsClearMergerFiles;
window.toolsRemoveMergerFile = toolsRemoveMergerFile;
window.toolsExecutePdfMerge = toolsExecutePdfMerge;
window.toolsOnPdfDragStart = toolsOnPdfDragStart;
window.toolsOnPdfDragOver = toolsOnPdfDragOver;
window.toolsOnPdfDragLeave = toolsOnPdfDragLeave;
window.toolsOnPdfDrop = toolsOnPdfDrop;
window.toolsOnPdfDragEnd = toolsOnPdfDragEnd;
window.toolsOnQuoteCompanyChanged = toolsOnQuoteCompanyChanged;
window.toolsOnQuoteFormatChanged = toolsOnQuoteFormatChanged;
window.toolsOnQuoteHeaderChanged = toolsOnQuoteHeaderChanged;
window.toolsOnSavedQuoteSelected = toolsOnSavedQuoteSelected;
window.toolsAddQuoteItem = toolsAddQuoteItem;
window.toolsRemoveQuoteItem = toolsRemoveQuoteItem;
window.toolsResetQuoteInputs = toolsResetQuoteInputs;
window.toolsSaveQuotation = toolsSaveQuotation;
window.toolsExportPdfQuotation = toolsExportPdfQuotation;
window.toolsPrintQuotation = toolsPrintQuotation;
window.toolsDeleteSelectedQuotation = toolsDeleteSelectedQuotation;
window.toolsFilterAndRenderReminderClients = toolsFilterAndRenderReminderClients;
window.toolsSelectReminderClient = toolsSelectReminderClient;
window.toolsCopyReminderMessage = toolsCopyReminderMessage;
window.toolsGenerateReminderPdf = toolsGenerateReminderPdf;

// INITIALIZATION
document.addEventListener("DOMContentLoaded", () => {
  const bootStart = performance.now();
  disableAllAutocomplete();

  const ovVp = document.getElementById("ov-preview-viewport");
  if (ovVp) {
    ovVp.addEventListener("wheel", (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        if (e.deltaY < 0) ovZoomIn();
        else ovZoomOut();
      }
    }, { passive: false });
  }

  const invVp = document.getElementById("inv-ov-preview-viewport");
  if (invVp) {
    invVp.addEventListener("wheel", (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        if (e.deltaY < 0) invOvZoomIn();
        else invOvZoomOut();
      }
    }, { passive: false });
  }

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.tab === "exit") {
        handleAppExit();
        return;
      }
      if (btn.dataset.tab === "about") {
        openAboutSplashModal();
        return;
      }
      switchTab(btn.dataset.tab);
    });
  });

  // Close About splash modal on Escape key
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const aboutModal = document.getElementById("modal-about-splash");
      if (aboutModal && aboutModal.classList.contains("open")) {
        closeAboutSplashModal();
      }
    }
  });

  // Prompt user to choose Client Name when clicking locked item tables
  [
    { cardId: "nd-card-items", selectId: "nd-client-select" },
    { cardId: "ni-card-items", selectId: "ni-client-select" },
  ].forEach(({ cardId, selectId }) => {
    const card = document.getElementById(cardId);
    if (!card) return;
    card.addEventListener("mousedown", (e) => {
      if (!card.classList.contains("nd-items-locked")) return;
      if (e.target.closest(".nd-items-table-wrap")) {
        e.preventDefault();
        showFloatingToast("Please select a Client Name first before entering item details.", "warning", "Client Required");
        const sel = document.getElementById(selectId);
        if (sel) sel.focus();
      }
    });
  });

  // Keep shrunk summary notes synced while typing
  const ndNotesEl = document.getElementById("nd-notes");
  if (ndNotesEl) ndNotesEl.addEventListener("input", recalculateNewDeliverySummary);
  const niNotesEl = document.getElementById("ni-notes");
  if (niNotesEl) niNotesEl.addEventListener("input", recalculateNewInvoiceSummary);

  const lastTab = sessionStorage.getItem("lastActiveTab") || "dashboard";
  const lastSettingsSubTab = sessionStorage.getItem("lastSettingsSubTab");
  sessionStorage.removeItem("lastActiveTab");
  sessionStorage.removeItem("lastSettingsSubTab");

  const finishBoot = async () => {
    try {
      const tasks = [preloadEssentialData()];
      if (lastTab === "dashboard" && typeof loadDashboard === "function") {
        document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.tab === "dashboard"));
        document.querySelectorAll(".tab-pane").forEach(p => p.classList.toggle("active", p.id === "tab-dashboard"));
        tasks.push(loadDashboard());
      } else {
        switchTab(lastTab);
        if (lastTab === "settings" && lastSettingsSubTab && typeof switchSettingsTab === "function") {
          setTimeout(() => switchSettingsTab(lastSettingsSubTab), 50);
        }
      }
      await Promise.all(tasks);
    } catch (_) {}

    const elapsed = performance.now() - bootStart;
    const minSplashMs = 1100;
    if (elapsed < minSplashMs) {
      await new Promise(r => setTimeout(r, minSplashMs - elapsed));
    }
    if (window.__TAURI__ && (window.__TAURI__.core || window.__TAURI__.invoke)) {
      try {
        await invokeTauri("close_splashscreen");
        setTimeout(() => {
          window.dispatchEvent(new Event("resize"));
          runStartupNotifications();
        }, 70);
      } catch (_) {}
    } else {
      setTimeout(() => runStartupNotifications(), 200);
    }
  };

  finishBoot();
});
