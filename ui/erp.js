// PrintFlow ERP UI Controller (Garvi Screen Printing - All 7 Phases)
(function () {
  const esc = (s) => (typeof escapeHtml === "function" ? escapeHtml(String(s ?? "")) : String(s ?? "").replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));
  const fmtMoney = (n) => "₹ " + (Number(n || 0)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const todayIso = () => {
    const d = typeof getGlobalAppDate === "function" ? getGlobalAppDate() : new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const toast = (msg, type = "info") => {
    if (typeof showFloatingToast === "function") showFloatingToast(msg, type);
    else alert(msg);
  };
  const invoke = async (cmd, args = {}) => {
    if (typeof invokeTauri === "function") return invokeTauri(cmd, args);
    if (window.__TAURI__?.core?.invoke) return window.__TAURI__.core.invoke(cmd, args);
    throw new Error("Tauri backend unavailable");
  };

  let erpState = {
    subtabs: {
      production: "board",
      qcdispatch: "qc",
      inventory: "items",
      purchasing: "suppliers",
      accounting: "expenses",
    },
    editingQuoteItems: [],
    editingQuoteId: null,
    editingOrderItems: [],
    editingOrderId: null,
    editingPoItems: [],
  };

  function badge(txt, color = "#4F46E5", bg = "#EEF2FF") {
    return `<span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700;color:${color};background:${bg};">${esc(txt)}</span>`;
  }

  function clientOptionsHtml(selected = "") {
    const names = typeof getAllClientNames === "function" ? getAllClientNames() : [];
    return `<option value="">Select Client...</option>` + names.map(n => `<option value="${esc(n)}" ${n === selected ? "selected" : ""}>${esc(n)}</option>`).join("");
  }

  // ==========================================
  // DASHBOARD KPIs & SETTINGS SEQUENCES
  // ==========================================
  window.loadErpDashboardKpis = async function () {
    try {
      const s = await invoke("get_erp_dashboard_summary");
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setTxt("erp-kpi-enq", s.open_enquiries);
      setTxt("erp-kpi-qtn", s.pending_quotations);
      setTxt("erp-kpi-ord", s.active_orders);
      setTxt("erp-kpi-jc", s.active_job_cards);
      setTxt("erp-kpi-prod", `${s.today_printed_qty} pcs`);
      setTxt("erp-kpi-stock", s.low_stock_count);
    } catch (_) {}
  };

  window.loadDocumentSequencesInSettings = async function () {
    const grid = document.getElementById("set-doc-sequences-grid");
    if (!grid) return;
    try {
      const seqs = await invoke("list_document_sequences");
      grid.innerHTML = `
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="text-align:left;color:#475569;border-bottom:1px solid #CBD5E1;">
              <th style="padding:4px 6px;">Document</th>
              <th style="padding:4px 6px;width:90px;">Prefix</th>
              <th style="padding:4px 6px;width:65px;">Digits</th>
              <th style="padding:4px 6px;width:80px;">Next #</th>
              <th style="padding:4px 6px;">Preview</th>
            </tr>
          </thead>
          <tbody>
            ${seqs.map(s => {
              const preview = `${s.prefix}${String(s.next_number).padStart(s.padding, "0")}${s.suffix || ""}`;
              return `
                <tr class="erp-seq-row" data-key="${esc(s.doc_key)}" data-label="${esc(s.label)}" data-suffix="${esc(s.suffix || "")}" style="border-bottom:1px solid #E2E8F0;">
                  <td style="padding:5px 6px;font-weight:600;color:#1E293B;">${esc(s.label)}</td>
                  <td style="padding:4px;"><input type="text" class="app-input erp-seq-prefix" value="${esc(s.prefix)}" style="width:100%;padding:3px 6px;font-size:12px;"></td>
                  <td style="padding:4px;"><input type="number" min="1" max="8" class="app-input erp-seq-pad" value="${s.padding}" style="width:100%;padding:3px 6px;font-size:12px;"></td>
                  <td style="padding:4px;"><input type="number" min="1" class="app-input erp-seq-next" value="${s.next_number}" style="width:100%;padding:3px 6px;font-size:12px;"></td>
                  <td style="padding:4px 6px;font-family:monospace;color:#4F46E5;font-weight:700;">${esc(preview)}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      `;
    } catch (e) {
      grid.innerHTML = `<div style="color:#DC2626;font-size:12px;">Failed to load sequences: ${esc(e)}</div>`;
    }
  };

  window.saveDocumentSequencesFromSettings = async function () {
    const rows = document.querySelectorAll("#set-doc-sequences-grid .erp-seq-row");
    if (!rows.length) return;
    const seqs = Array.from(rows).map(r => ({
      doc_key: r.dataset.key,
      label: r.dataset.label,
      prefix: r.querySelector(".erp-seq-prefix")?.value ?? "",
      padding: parseInt(r.querySelector(".erp-seq-pad")?.value, 10) || 4,
      next_number: parseInt(r.querySelector(".erp-seq-next")?.value, 10) || 1,
      suffix: r.dataset.suffix || "",
    }));
    await invoke("save_document_sequences_bulk", { seqs });
  };

  // ==========================================
  // ROUTER
  // ==========================================
  window.loadErpTab = async function (tabKey) {
    if (tabKey === "enquiries") return renderEnquiries();
    if (tabKey === "quotations") return renderQuotations();
    if (tabKey === "orders") return renderOrders();
    if (tabKey === "jobcards") return renderJobCards();
    if (tabKey === "production") return renderProduction();
    if (tabKey === "qcdispatch") return renderQcDispatch();
    if (tabKey === "inventory") return renderInventory();
    if (tabKey === "purchasing") return renderPurchasing();
    if (tabKey === "accounting") return renderAccounting();
  };

  // ==========================================
  // PHASE 2: ENQUIRIES
  // ==========================================
  async function renderEnquiries(search = "", status = "All") {
    const root = document.getElementById("erp-enquiries-root");
    if (!root) return;
    const list = await invoke("list_enquiries", { search, status }).catch(() => []);
    root.innerHTML = `
      <div class="deliveries-header">
        <div><h1 class="page-title">Enquiries</h1><p class="page-subtitle">Capture garment printing leads, artwork requirements &amp; convert to quotations</p></div>
        <button class="btn-new-delivery" onclick="erpOpenEnquiryForm()">+ New Enquiry</button>
      </div>
      <div id="erp-enquiry-form-box" style="display:none;background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:16px;margin-bottom:16px;"></div>
      <div class="deliveries-card">
        <div class="deliveries-table-container">
          <table class="deliveries-table">
            <thead>
              <tr>
                <th>Enquiry #</th><th>Date</th><th>Client</th><th>Product / Garment</th>
                <th>Source</th><th style="text-align:center;">Qty</th><th style="text-align:center;">Colours</th>
                <th>Method</th><th>Status</th><th style="text-align:center;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${list.length ? list.map(e => `
                <tr>
                  <td><strong>${esc(e.enquiry_no)}</strong></td>
                  <td>${esc(e.date)}</td>
                  <td>${esc(e.client_name)}</td>
                  <td>${esc(e.product_name)} <span style="color:#64748B;font-size:11px;">(${esc(e.garment_type)})</span></td>
                  <td>${esc(e.garment_source)}</td>
                  <td style="text-align:center;">${e.quantity}</td>
                  <td style="text-align:center;">${e.colors_count}</td>
                  <td>${esc(e.preferred_method)}</td>
                  <td>${badge(e.status)}</td>
                  <td style="text-align:center;white-space:nowrap;">
                    <button class="btn btn-outline" style="padding:3px 8px;font-size:11px;" onclick="erpConvertEnquiryToQuote(${e.id})">→ Quote</button>
                    <button class="btn btn-outline" style="padding:3px 8px;font-size:11px;color:#DC2626;" onclick="erpDeleteEnquiry(${e.id})">Del</button>
                  </td>
                </tr>
              `).join("") : `<tr><td colspan="10" style="text-align:center;padding:24px;color:#64748B;">No enquiries yet. Click "+ New Enquiry" to add one.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    window._erpEnquiriesCache = list;
  }

  window.erpOpenEnquiryForm = function () {
    const box = document.getElementById("erp-enquiry-form-box");
    if (!box) return;
    box.style.display = "block";
    box.innerHTML = `
      <h3 style="margin:0 0 12px 0;font-size:15px;">New Screen Printing Enquiry</h3>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;">
        <div><label style="font-size:12px;font-weight:600;">Client *</label><select id="enq-client" class="app-input" style="width:100%;">${clientOptionsHtml()}</select></div>
        <div><label style="font-size:12px;font-weight:600;">Date</label><input type="date" id="enq-date" class="app-input" value="${todayIso()}" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Product / Design *</label><input type="text" id="enq-prod" class="app-input" placeholder="e.g. Polo T-Shirt Print" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Garment Type</label><input type="text" id="enq-gtype" class="app-input" value="T-Shirt" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Garment Source</label><select id="enq-gsource" class="app-input" style="width:100%;"><option>Customer-Supplied</option><option>Business-Owned</option></select></div>
        <div><label style="font-size:12px;font-weight:600;">Quantity (Pcs)</label><input type="number" id="enq-qty" class="app-input" value="100" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Colours</label><input type="number" id="enq-cols" class="app-input" value="1" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Print Method</label><select id="enq-method" class="app-input" style="width:100%;"><option>Manual Screen Print</option><option>Automatic Screen Print</option><option>Plastisol Print</option><option>Water-Based Print</option><option>Discharge Print</option><option>Puff / High Density</option><option>Foil / Glitter</option></select></div>
        <div><label style="font-size:12px;font-weight:600;">Positions</label><input type="text" id="enq-pos" class="app-input" placeholder="Front + Back" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Target Delivery</label><input type="date" id="enq-del" class="app-input" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Status</label><select id="enq-status" class="app-input" style="width:100%;"><option>New</option><option>In Discussion</option><option>Quotation Prepared</option><option>Lost</option></select></div>
        <div><label style="font-size:12px;font-weight:600;">Notes</label><input type="text" id="enq-notes" class="app-input" style="width:100%;"></div>
      </div>
      <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn btn-outline" onclick="document.getElementById('erp-enquiry-form-box').style.display='none'">Cancel</button>
        <button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveEnquiry()">Save Enquiry</button>
      </div>
    `;
  };

  window.erpSaveEnquiry = async function () {
    const client_name = document.getElementById("enq-client")?.value.trim();
    const product_name = document.getElementById("enq-prod")?.value.trim();
    if (!client_name || !product_name) return toast("Client and Product/Design are required.", "warning");
    await invoke("save_enquiry", {
      input: {
        id: null, enquiry_no: null,
        date: document.getElementById("enq-date").value || todayIso(),
        client_id: null, client_name, product_name,
        garment_type: document.getElementById("enq-gtype").value || "T-Shirt",
        garment_source: document.getElementById("enq-gsource").value,
        quantity: parseInt(document.getElementById("enq-qty").value, 10) || 0,
        colors_count: parseInt(document.getElementById("enq-cols").value, 10) || 1,
        positions: document.getElementById("enq-pos").value || "",
        preferred_method: document.getElementById("enq-method").value,
        delivery_date: document.getElementById("enq-del").value || "",
        artwork_ref: "", status: document.getElementById("enq-status").value,
        notes: document.getElementById("enq-notes").value || "",
        converted_quotation_no: ""
      }
    });
    toast("Enquiry saved!", "success");
    renderEnquiries();
  };

  window.erpDeleteEnquiry = async function (id) {
    await invoke("delete_enquiry", { id });
    toast("Enquiry deleted.", "info");
    renderEnquiries();
  };

  window.erpConvertEnquiryToQuote = async function (enqId) {
    const enq = (window._erpEnquiriesCache || []).find(x => x.id === enqId);
    if (!enq) return;
    erpState.editingQuoteId = null;
    erpState.editingQuoteItems = [{
      product_name: enq.product_name,
      fabric: "Cotton", gsm: 180, garment_color: "", size_breakdown: "S-XXL",
      quantity: enq.quantity || 100, printing_method: enq.preferred_method,
      print_position: enq.positions || "Front", print_width: 0, print_height: 0,
      colors_count: enq.colors_count || 1, screens_count: 0,
      piece_rate: 0, color_rate: 0, screen_rate: 0, setup_charge: 0,
      special_ink_charge: 0, artwork_charge: 0, curing_packing_charge: 0, line_total: 0
    }];
    erpState._prefillQuoteClient = enq.client_name;
    erpState._prefillQuoteEnq = enq.enquiry_no;
    switchTab("quotations");
    setTimeout(() => erpOpenQuoteForm(), 80);
  };

  // ==========================================
  // PHASE 2: QUOTATIONS (SCREEN PRINTING)
  // ==========================================
  async function renderQuotations() {
    const root = document.getElementById("erp-quotations-root");
    if (!root) return;
    const list = await invoke("list_erp_quotations", { search: "", status: "All" }).catch(() => []);
    root.innerHTML = `
      <div class="deliveries-header">
        <div><h1 class="page-title">Screen Printing Quotations</h1><p class="page-subtitle">Per-piece, per-colour, screen &amp; setup pricing with revisions and Sales Order conversion</p></div>
        <button class="btn-new-delivery" onclick="erpOpenQuoteForm()">+ New Quotation</button>
      </div>
      <div id="erp-quote-form-box" style="display:none;background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:16px;margin-bottom:16px;"></div>
      <div class="deliveries-card">
        <div class="deliveries-table-container">
          <table class="deliveries-table">
            <thead>
              <tr><th>Quote #</th><th>Rev</th><th>Date</th><th>Client</th><th>GST</th><th style="text-align:right;">Grand Total</th><th>Status</th><th>Order</th><th style="text-align:center;">Actions</th></tr>
            </thead>
            <tbody>
              ${list.length ? list.map(q => `
                <tr>
                  <td><strong>${esc(q.quotation_no)}</strong></td>
                  <td>v${q.revision_no}</td>
                  <td>${esc(q.date)}</td>
                  <td>${esc(q.client_name)}</td>
                  <td>${esc(q.gst_slab)}</td>
                  <td style="text-align:right;font-weight:700;">${fmtMoney(q.grand_total)}</td>
                  <td>${badge(q.status)}</td>
                  <td>${esc(q.converted_order_no || "-")}</td>
                  <td style="text-align:center;white-space:nowrap;">
                    ${!q.converted_order_no ? `<button class="btn btn-outline" style="padding:3px 8px;font-size:11px;" onclick="erpConvertQuoteToOrder(${q.id})">→ Sales Order</button>` : ""}
                    <button class="btn btn-outline" style="padding:3px 8px;font-size:11px;color:#DC2626;" onclick="erpDeleteQuote(${q.id})">Del</button>
                  </td>
                </tr>
              `).join("") : `<tr><td colspan="9" style="text-align:center;padding:24px;color:#64748B;">No quotations yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.erpOpenQuoteForm = function () {
    const box = document.getElementById("erp-quote-form-box");
    if (!box) return;
    box.style.display = "block";
    if (!erpState.editingQuoteItems.length) {
      erpState.editingQuoteItems = [{
        product_name: "Round Neck T-Shirt", fabric: "Cotton", gsm: 180, garment_color: "White",
        size_breakdown: "S:20,M:30,L:30,XL:20", quantity: 100, printing_method: "Manual Screen Print",
        print_position: "Front", print_width: 0, print_height: 0, colors_count: 1, screens_count: 0,
        piece_rate: 0, color_rate: 0, screen_rate: 0, setup_charge: 0, special_ink_charge: 0,
        artwork_charge: 0, curing_packing_charge: 0, line_total: 0
      }];
    }
    const selClient = erpState._prefillQuoteClient || "";
    const enqNo = erpState._prefillQuoteEnq || "";
    box.innerHTML = `
      <h3 style="margin:0 0 12px 0;font-size:15px;">Create Screen Printing Quotation</h3>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px;">
        <div><label style="font-size:12px;font-weight:600;">Client *</label><select id="qtn-client" class="app-input" style="width:100%;">${clientOptionsHtml(selClient)}</select></div>
        <div><label style="font-size:12px;font-weight:600;">Date</label><input type="date" id="qtn-date" class="app-input" value="${todayIso()}" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Delivery Date</label><input type="date" id="qtn-del" class="app-input" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">GST Slab (Optional)</label><select id="qtn-gst" class="app-input" style="width:100%;" onchange="erpRecalcQuote()"><option value="Non GST">Non GST (0%)</option><option value="GST5">GST 5%</option><option value="GST12">GST 12%</option><option value="GST18">GST 18%</option></select></div>
      </div>
      <div style="overflow-x:auto;border:1px solid #E2E8F0;border-radius:8px;margin-bottom:12px;">
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead style="background:#F8FAFC;">
            <tr>
              <th style="padding:6px;">Product / Garment</th><th>Method</th><th>Position</th>
              <th style="width:70px;">Qty</th><th style="width:55px;">Cols</th><th style="width:80px;">Piece ₹</th>
              <th style="width:75px;">Col ₹</th><th style="width:65px;">Screens</th><th style="width:80px;">Screen ₹</th>
              <th style="width:80px;">Setup/Ink ₹</th><th style="width:95px;text-align:right;padding-right:8px;">Line Total</th>
            </tr>
          </thead>
          <tbody id="qtn-items-tbody"></tbody>
        </table>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;gap:8px;align-items:center;">
          <button class="btn btn-outline" onclick="erpAddQuoteItem()">+ Add Line</button>
          <span style="font-size:12px;color:#64748B;">Enquiry Ref: <strong>${esc(enqNo || "-")}</strong></span>
          <input type="hidden" id="qtn-enq" value="${esc(enqNo)}">
        </div>
        <div style="display:flex;gap:14px;align-items:center;">
          <span style="font-size:13px;">Discount ₹ <input type="number" id="qtn-disc" value="0" style="width:80px;" class="app-input" oninput="erpRecalcQuote()"></span>
          <span style="font-size:15px;font-weight:700;color:#4F46E5;" id="qtn-grand-lbl">Grand Total: ₹ 0.00</span>
          <button class="btn btn-outline" onclick="document.getElementById('erp-quote-form-box').style.display='none'">Cancel</button>
          <button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveQuote()">Save Quotation</button>
        </div>
      </div>
    `;
    erpRenderQuoteItems();
  };

  window.erpAddQuoteItem = function () {
    erpState.editingQuoteItems.push({
      product_name: "", fabric: "Cotton", gsm: 180, garment_color: "", size_breakdown: "",
      quantity: 100, printing_method: "Manual Screen Print", print_position: "Front",
      print_width: 0, print_height: 0, colors_count: 1, screens_count: 0,
      piece_rate: 0, color_rate: 0, screen_rate: 0, setup_charge: 0,
      special_ink_charge: 0, artwork_charge: 0, curing_packing_charge: 0, line_total: 0
    });
    erpRenderQuoteItems();
  };

  function erpRenderQuoteItems() {
    const tb = document.getElementById("qtn-items-tbody");
    if (!tb) return;
    tb.innerHTML = erpState.editingQuoteItems.map((it, i) => `
      <tr style="border-top:1px solid #E2E8F0;">
        <td style="padding:4px;"><input class="app-input" value="${esc(it.product_name)}" onchange="erpUpdateQuoteItem(${i},'product_name',this.value)" style="width:100%;padding:4px;"></td>
        <td style="padding:4px;"><input class="app-input" value="${esc(it.printing_method)}" onchange="erpUpdateQuoteItem(${i},'printing_method',this.value)" style="width:120px;padding:4px;"></td>
        <td style="padding:4px;"><input class="app-input" value="${esc(it.print_position)}" onchange="erpUpdateQuoteItem(${i},'print_position',this.value)" style="width:80px;padding:4px;"></td>
        <td style="padding:4px;"><input type="number" class="app-input" value="${it.quantity}" oninput="erpUpdateQuoteItem(${i},'quantity',this.value)" style="width:100%;padding:4px;"></td>
        <td style="padding:4px;"><input type="number" class="app-input" value="${it.colors_count}" oninput="erpUpdateQuoteItem(${i},'colors_count',this.value)" style="width:100%;padding:4px;"></td>
        <td style="padding:4px;"><input type="number" step="0.01" class="app-input" value="${it.piece_rate}" oninput="erpUpdateQuoteItem(${i},'piece_rate',this.value)" style="width:100%;padding:4px;"></td>
        <td style="padding:4px;"><input type="number" step="0.01" class="app-input" value="${it.color_rate}" oninput="erpUpdateQuoteItem(${i},'color_rate',this.value)" style="width:100%;padding:4px;"></td>
        <td style="padding:4px;"><input type="number" class="app-input" value="${it.screens_count}" oninput="erpUpdateQuoteItem(${i},'screens_count',this.value)" style="width:100%;padding:4px;"></td>
        <td style="padding:4px;"><input type="number" step="0.01" class="app-input" value="${it.screen_rate}" oninput="erpUpdateQuoteItem(${i},'screen_rate',this.value)" style="width:100%;padding:4px;"></td>
        <td style="padding:4px;"><input type="number" step="0.01" class="app-input" value="${it.setup_charge}" oninput="erpUpdateQuoteItem(${i},'setup_charge',this.value)" style="width:100%;padding:4px;"></td>
        <td style="padding:4px 8px;text-align:right;font-weight:700;" id="qtn-line-tot-${i}">${(it.line_total || 0).toFixed(2)}</td>
      </tr>
    `).join("");
    erpRecalcQuote();
  }

  window.erpUpdateQuoteItem = function (idx, field, val) {
    const it = erpState.editingQuoteItems[idx];
    if (!it) return;
    if (["product_name", "printing_method", "print_position"].includes(field)) it[field] = val;
    else it[field] = parseFloat(val) || 0;
    it.line_total = (it.quantity * it.piece_rate) + (it.quantity * it.colors_count * it.color_rate) + (it.screens_count * it.screen_rate) + it.setup_charge + it.special_ink_charge;
    const cell = document.getElementById(`qtn-line-tot-${idx}`);
    if (cell) cell.textContent = it.line_total.toFixed(2);
    erpRecalcQuote();
  };

  window.erpRecalcQuote = function () {
    const sub = erpState.editingQuoteItems.reduce((s, it) => s + (it.line_total || 0), 0);
    const disc = parseFloat(document.getElementById("qtn-disc")?.value) || 0;
    const gst = document.getElementById("qtn-gst")?.value || "Non GST";
    const pct = gst === "GST5" ? 5 : gst === "GST12" ? 12 : gst === "GST18" ? 18 : 0;
    const taxable = Math.max(0, sub - disc);
    const grand = Math.round(taxable * (1 + pct / 100));
    const lbl = document.getElementById("qtn-grand-lbl");
    if (lbl) lbl.textContent = `Grand Total: ${fmtMoney(grand)}`;
  };

  window.erpSaveQuote = async function () {
    const client_name = document.getElementById("qtn-client")?.value.trim();
    if (!client_name) return toast("Please select a client.", "warning");
    const gst = document.getElementById("qtn-gst")?.value || "Non GST";
    const pct = gst === "GST5" ? 5 : gst === "GST12" ? 12 : gst === "GST18" ? 18 : 0;
    const disc = parseFloat(document.getElementById("qtn-disc")?.value) || 0;
    await invoke("save_erp_quotation", {
      input: {
        header: {
          id: erpState.editingQuoteId, quotation_no: null, revision_no: 1,
          date: document.getElementById("qtn-date").value || todayIso(),
          validity_date: "", delivery_date: document.getElementById("qtn-del").value || "",
          reference_no: "", client_id: null, client_name,
          enquiry_no: document.getElementById("qtn-enq")?.value || "",
          gst_slab: gst, cgst_rate: pct / 2, sgst_rate: pct / 2, igst_rate: 0,
          subtotal: 0, discount: disc, taxable_value: 0, cgst_amount: 0, sgst_amount: 0, igst_amount: 0,
          round_off: 0, grand_total: 0, amount_in_words: "", terms: "", notes: "", status: "Draft", converted_order_no: ""
        },
        items: erpState.editingQuoteItems.map((it, i) => ({ ...it, item_order: i + 1 })),
        revision_reason: null
      }
    });
    erpState.editingQuoteItems = [];
    erpState._prefillQuoteClient = "";
    erpState._prefillQuoteEnq = "";
    toast("Quotation saved!", "success");
    renderQuotations();
  };

  window.erpConvertQuoteToOrder = async function (quotationId) {
    const ordType = "Customer-Supplied Garments";
    const orderNo = await invoke("convert_quotation_to_order", { quotationId, orderType: ordType });
    toast(`Converted to Sales Order ${orderNo}!`, "success");
    renderQuotations();
  };

  window.erpDeleteQuote = async function (id) {
    await invoke("delete_erp_quotation", { id });
    renderQuotations();
  };

  // ==========================================
  // PHASE 2: SALES ORDERS & CUSTOMER MATERIAL
  // ==========================================
  async function renderOrders() {
    const root = document.getElementById("erp-orders-root");
    if (!root) return;
    const [orders, receipts] = await Promise.all([
      invoke("list_sales_orders", { search: "", status: "All" }).catch(() => []),
      invoke("list_customer_material_receipts", { orderNo: null }).catch(() => [])
    ]);
    root.innerHTML = `
      <div class="deliveries-header">
        <div><h1 class="page-title">Sales Orders &amp; Customer Garments</h1><p class="page-subtitle">Manage printing job-work, garment supply + print, customer-supplied material &amp; job cards</p></div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-outline" onclick="erpOpenMaterialReceiptForm()">+ Receive Customer Garments</button>
          <button class="btn-new-delivery" onclick="erpOpenOrderForm()">+ New Sales Order</button>
        </div>
      </div>
      <div id="erp-order-form-box" style="display:none;background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:16px;margin-bottom:16px;"></div>
      <div class="deliveries-card" style="margin-bottom:16px;">
        <div class="deliveries-table-container">
          <table class="deliveries-table">
            <thead><tr><th>Order #</th><th>Date</th><th>Client</th><th>Order Type</th><th style="text-align:center;">Order Qty</th><th style="text-align:center;">Cust. Recd</th><th style="text-align:right;">Total</th><th>Status</th><th style="text-align:center;">Actions</th></tr></thead>
            <tbody>
              ${orders.length ? orders.map(o => `
                <tr>
                  <td><strong>${esc(o.order_no)}</strong> ${o.specs_locked ? badge("Locked", "#B45309", "#FEF3C7") : ""}</td>
                  <td>${esc(o.date)}</td>
                  <td>${esc(o.client_name)}</td>
                  <td>${esc(o.order_type)}</td>
                  <td style="text-align:center;">${o.total_qty}</td>
                  <td style="text-align:center;">${o.garment_received_qty}</td>
                  <td style="text-align:right;font-weight:700;">${fmtMoney(o.grand_total)}</td>
                  <td>${badge(o.status)}</td>
                  <td style="text-align:center;white-space:nowrap;">
                    <button class="btn btn-outline" style="padding:3px 8px;font-size:11px;" onclick="erpCreateJobCardFromOrder(${o.id})">→ Job Card</button>
                    <button class="btn btn-outline" style="padding:3px 8px;font-size:11px;color:#DC2626;" onclick="erpDeleteOrder(${o.id})">Del</button>
                  </td>
                </tr>
              `).join("") : `<tr><td colspan="9" style="text-align:center;padding:20px;color:#64748B;">No sales orders yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
      <div class="deliveries-card">
        <div style="padding:12px 16px;border-bottom:1px solid #E2E8F0;font-weight:700;font-size:14px;">Customer-Supplied Garment Receipts (Non-Inventory)</div>
        <div class="deliveries-table-container">
          <table class="deliveries-table">
            <thead><tr><th>Receipt #</th><th>Date</th><th>Order #</th><th>Client</th><th>Garment</th><th>Sizes</th><th style="text-align:center;">Received</th><th style="text-align:center;">Damaged</th><th style="text-align:center;">Accepted</th></tr></thead>
            <tbody>
              ${receipts.length ? receipts.map(r => `
                <tr>
                  <td><strong>${esc(r.receipt_no)}</strong></td><td>${esc(r.date)}</td><td>${esc(r.order_no)}</td><td>${esc(r.client_name)}</td>
                  <td>${esc(r.garment_desc)} (${esc(r.color)})</td><td>${esc(r.size_breakdown)}</td>
                  <td style="text-align:center;">${r.received_qty}</td><td style="text-align:center;">${r.damaged_qty}</td><td style="text-align:center;font-weight:700;color:#059669;">${r.accepted_qty}</td>
                </tr>
              `).join("") : `<tr><td colspan="9" style="text-align:center;padding:16px;color:#64748B;">No customer garment receipts recorded.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    window._erpOrdersCache = orders;
  }

  window.erpOpenOrderForm = function () {
    const box = document.getElementById("erp-order-form-box");
    if (!box) return;
    box.style.display = "block";
    box.innerHTML = `
      <h3 style="margin:0 0 12px 0;font-size:15px;">New Sales Order</h3>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;">
        <div><label style="font-size:12px;font-weight:600;">Client *</label><select id="so-client" class="app-input" style="width:100%;">${clientOptionsHtml()}</select></div>
        <div><label style="font-size:12px;font-weight:600;">Date</label><input type="date" id="so-date" class="app-input" value="${todayIso()}" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Order Type</label><select id="so-type" class="app-input" style="width:100%;"><option>Customer-Supplied Garments</option><option>Printing Job-Work</option><option>Garment Supply + Printing</option></select></div>
        <div><label style="font-size:12px;font-weight:600;">Delivery Date</label><input type="date" id="so-del" class="app-input" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Garment / Product *</label><input id="so-prod" class="app-input" placeholder="e.g. Cotton Round Neck" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Quantity (Pcs)</label><input type="number" id="so-qty" class="app-input" value="100" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Print Method</label><select id="so-method" class="app-input" style="width:100%;"><option>Manual Screen Print</option><option>Automatic Screen Print</option><option>Plastisol Print</option><option>Water-Based Print</option></select></div>
        <div><label style="font-size:12px;font-weight:600;">Piece Rate ₹</label><input type="number" step="0.01" id="so-rate" class="app-input" value="0" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Colours</label><input type="number" id="so-cols" class="app-input" value="1" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Positions</label><input id="so-pos" class="app-input" value="Front" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Size Breakdown</label><input id="so-sizes" class="app-input" placeholder="S:20,M:30,L:30,XL:20" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Notes</label><input id="so-notes" class="app-input" style="width:100%;"></div>
      </div>
      <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn btn-outline" onclick="document.getElementById('erp-order-form-box').style.display='none'">Cancel</button>
        <button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveOrder()">Save Order</button>
      </div>
    `;
  };

  window.erpSaveOrder = async function () {
    const client_name = document.getElementById("so-client")?.value.trim();
    const product_name = document.getElementById("so-prod")?.value.trim();
    if (!client_name || !product_name) return toast("Client and Product are required.", "warning");
    const qty = parseInt(document.getElementById("so-qty").value, 10) || 0;
    const rate = parseFloat(document.getElementById("so-rate").value) || 0;
    const line_total = qty * rate;
    await invoke("save_sales_order", {
      input: {
        header: {
          id: null, order_no: null, date: document.getElementById("so-date").value || todayIso(),
          delivery_date: document.getElementById("so-del").value || "",
          client_id: null, client_name, quotation_no: "",
          order_type: document.getElementById("so-type").value,
          status: "Confirmed", priority: "Normal", total_qty: qty, garment_received_qty: 0,
          subtotal: line_total, discount: 0, gst_slab: "Non GST", tax_amount: 0, grand_total: line_total,
          notes: document.getElementById("so-notes").value || "", specs_locked: 0
        },
        items: [{
          id: null, order_id: null, item_order: 1, product_name, fabric: "Cotton", gsm: 180,
          garment_color: "", size_breakdown: document.getElementById("so-sizes").value || "",
          quantity: qty, printing_method: document.getElementById("so-method").value,
          print_position: document.getElementById("so-pos").value || "Front",
          print_width: 0, print_height: 0, colors_count: parseInt(document.getElementById("so-cols").value, 10) || 1,
          screens_count: 0, piece_rate: rate, color_rate: 0, screen_rate: 0, setup_charge: 0,
          special_ink_charge: 0, line_total
        }]
      }
    });
    toast("Sales Order created!", "success");
    renderOrders();
  };

  window.erpOpenMaterialReceiptForm = function () {
    const box = document.getElementById("erp-order-form-box");
    if (!box) return;
    box.style.display = "block";
    const orderOpts = (window._erpOrdersCache || []).map(o => `<option value="${esc(o.order_no)}" data-client="${esc(o.client_name)}">${esc(o.order_no)} - ${esc(o.client_name)}</option>`).join("");
    box.innerHTML = `
      <h3 style="margin:0 0 12px 0;font-size:15px;">Receive Customer-Supplied Garments</h3>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;">
        <div><label style="font-size:12px;font-weight:600;">Receipt # *</label><input id="cmr-no" class="app-input" value="CMR-${Date.now().toString().slice(-4)}" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Sales Order *</label><select id="cmr-order" class="app-input" style="width:100%;">${orderOpts}</select></div>
        <div><label style="font-size:12px;font-weight:600;">Garment Desc *</label><input id="cmr-desc" class="app-input" value="Round Neck T-Shirt" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Color</label><input id="cmr-col" class="app-input" placeholder="Black" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Size Breakdown</label><input id="cmr-size" class="app-input" placeholder="S:20,M:30,L:50" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Received Qty</label><input type="number" id="cmr-recd" class="app-input" value="100" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Damaged Qty</label><input type="number" id="cmr-dmg" class="app-input" value="0" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Remarks</label><input id="cmr-rem" class="app-input" style="width:100%;"></div>
      </div>
      <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn btn-outline" onclick="document.getElementById('erp-order-form-box').style.display='none'">Cancel</button>
        <button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveMaterialReceipt()">Save Receipt</button>
      </div>
    `;
  };

  window.erpSaveMaterialReceipt = async function () {
    const sel = document.getElementById("cmr-order");
    const order_no = sel?.value || "";
    const client_name = sel?.selectedOptions[0]?.dataset?.client || "";
    if (!order_no) return toast("Select a Sales Order.", "warning");
    const recd = parseInt(document.getElementById("cmr-recd").value, 10) || 0;
    const dmg = parseInt(document.getElementById("cmr-dmg").value, 10) || 0;
    await invoke("save_customer_material_receipt", {
      input: {
        id: null, receipt_no: document.getElementById("cmr-no").value, date: todayIso(),
        order_id: null, order_no, client_id: null, client_name,
        garment_desc: document.getElementById("cmr-desc").value,
        color: document.getElementById("cmr-col").value,
        size_breakdown: document.getElementById("cmr-size").value,
        received_qty: recd, damaged_qty: dmg, accepted_qty: Math.max(0, recd - dmg),
        remarks: document.getElementById("cmr-rem").value
      }
    });
    toast("Customer garment receipt recorded!", "success");
    renderOrders();
  };

  window.erpCreateJobCardFromOrder = async function (orderId) {
    const full = await invoke("get_sales_order", { id: orderId });
    if (!full) return;
    const first = full.items[0] || {};
    await invoke("save_job_card", {
      input: {
        id: null, job_no: null, order_id: full.header.id, order_no: full.header.order_no,
        client_id: full.header.client_id, client_name: full.header.client_name,
        product_name: first.product_name || "Screen Print Job",
        garment_source: full.header.order_type, total_qty: full.header.total_qty,
        size_breakdown: first.size_breakdown || "", printing_method: first.printing_method || "Manual Screen Print",
        machine_id: null, machine_name: "", artwork_id: null, artwork_version: 1,
        mesh_count: "120T", ink_type: "Plastisol", print_positions: first.print_position || "Front",
        color_sequence: "", squeegee_hardness: "70 Shore", curing_instructions: "160C / 90s",
        registration_notes: "", priority: full.header.priority || "Normal",
        due_date: full.header.delivery_date || "", stage: "Pending Setup",
        issued_qty: full.header.garment_received_qty || full.header.total_qty,
        printed_qty: 0, rejected_qty: 0, rework_qty: 0, accepted_qty: 0
      }
    });
    toast("Job Card created and Order specs locked!", "success");
    switchTab("jobcards");
  };

  window.erpDeleteOrder = async function (id) {
    await invoke("delete_sales_order", { id });
    renderOrders();
  };

  // ==========================================
  // PHASE 3: JOB CARDS
  // ==========================================
  async function renderJobCards() {
    const root = document.getElementById("erp-jobcards-root");
    if (!root) return;
    const cards = await invoke("list_job_cards", { search: "", stage: "All" }).catch(() => []);
    const stages = ["Pending Setup", "Screen Prep", "Ready", "Printing", "Curing", "QC", "Completed"];
    root.innerHTML = `
      <div class="deliveries-header">
        <div><h1 class="page-title">Job Cards</h1><p class="page-subtitle">Mesh count, ink type, colour sequence, squeegee, curing &amp; quantity reconciliation</p></div>
        <button class="btn-new-delivery" onclick="erpOpenJobCardForm()">+ New Job Card</button>
      </div>
      <div id="erp-jc-form-box" style="display:none;background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:16px;margin-bottom:16px;"></div>
      <div class="deliveries-card">
        <div class="deliveries-table-container">
          <table class="deliveries-table">
            <thead><tr><th>Job #</th><th>Order #</th><th>Client</th><th>Product</th><th>Method / Mesh / Ink</th><th style="text-align:center;">Target</th><th style="text-align:center;">Printed / Acc / Rej</th><th>Stage</th></tr></thead>
            <tbody>
              ${cards.length ? cards.map(c => `
                <tr>
                  <td><strong>${esc(c.job_no)}</strong></td>
                  <td>${esc(c.order_no || "-")}</td>
                  <td>${esc(c.client_name)}</td>
                  <td>${esc(c.product_name)} <span style="font-size:11px;color:#64748B;">(${esc(c.print_positions)})</span></td>
                  <td>${esc(c.printing_method)} • ${esc(c.mesh_count)} • ${esc(c.ink_type)}</td>
                  <td style="text-align:center;">${c.total_qty}</td>
                  <td style="text-align:center;">${c.printed_qty} / <span style="color:#059669;font-weight:700;">${c.accepted_qty}</span> / <span style="color:#DC2626;">${c.rejected_qty}</span></td>
                  <td>
                    <select class="app-input" style="padding:3px 6px;font-size:11.5px;" onchange="erpChangeJobStage(${c.id}, this.value)">
                      ${stages.map(s => `<option ${s === c.stage ? "selected" : ""}>${s}</option>`).join("")}
                    </select>
                  </td>
                </tr>
              `).join("") : `<tr><td colspan="8" style="text-align:center;padding:24px;color:#64748B;">No job cards yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.erpChangeJobStage = async function (id, stage) {
    await invoke("update_job_card_stage", { id, stage });
    toast(`Job card moved to ${stage}`, "info");
  };

  window.erpOpenJobCardForm = function () {
    const box = document.getElementById("erp-jc-form-box");
    if (!box) return;
    box.style.display = "block";
    box.innerHTML = `
      <h3 style="margin:0 0 12px 0;font-size:15px;">Create Job Card</h3>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;">
        <div><label style="font-size:12px;font-weight:600;">Client *</label><select id="jc-client" class="app-input" style="width:100%;">${clientOptionsHtml()}</select></div>
        <div><label style="font-size:12px;font-weight:600;">Product *</label><input id="jc-prod" class="app-input" value="T-Shirt" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Total Qty</label><input type="number" id="jc-qty" class="app-input" value="100" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Method</label><select id="jc-method" class="app-input" style="width:100%;"><option>Manual Screen Print</option><option>Automatic Screen Print</option></select></div>
        <div><label style="font-size:12px;font-weight:600;">Mesh Count</label><input id="jc-mesh" class="app-input" value="120T" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Ink Type</label><input id="jc-ink" class="app-input" value="Plastisol" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Colour Sequence</label><input id="jc-cseq" class="app-input" placeholder="White Base -> Red -> Black" style="width:100%;"></div>
        <div><label style="font-size:12px;font-weight:600;">Squeegee / Curing</label><input id="jc-cur" class="app-input" value="70 Shore / 160C 90s" style="width:100%;"></div>
      </div>
      <div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn btn-outline" onclick="document.getElementById('erp-jc-form-box').style.display='none'">Cancel</button>
        <button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveJobCard()">Save Job Card</button>
      </div>
    `;
  };

  window.erpSaveJobCard = async function () {
    const client_name = document.getElementById("jc-client")?.value.trim();
    const product_name = document.getElementById("jc-prod")?.value.trim();
    if (!client_name || !product_name) return toast("Client and Product are required.", "warning");
    const qty = parseInt(document.getElementById("jc-qty").value, 10) || 0;
    await invoke("save_job_card", {
      input: {
        id: null, job_no: null, order_id: null, order_no: "", client_id: null, client_name, product_name,
        garment_source: "Customer-Supplied", total_qty: qty, size_breakdown: "",
        printing_method: document.getElementById("jc-method").value,
        machine_id: null, machine_name: "", artwork_id: null, artwork_version: 1,
        mesh_count: document.getElementById("jc-mesh").value, ink_type: document.getElementById("jc-ink").value,
        print_positions: "Front", color_sequence: document.getElementById("jc-cseq").value,
        squeegee_hardness: "70 Shore", curing_instructions: document.getElementById("jc-cur").value,
        registration_notes: "", priority: "Normal", due_date: "", stage: "Pending Setup",
        issued_qty: qty, printed_qty: 0, rejected_qty: 0, rework_qty: 0, accepted_qty: 0
      }
    });
    toast("Job Card created!", "success");
    renderJobCards();
  };

  // ==========================================
  // PHASE 3: PRODUCTION BOARD, SESSIONS, SCREENS & MACHINES
  // ==========================================
  async function renderProduction() {
    const root = document.getElementById("erp-production-root");
    if (!root) return;
    const sub = erpState.subtabs.production;
    const [cards, sessions, screens, machines] = await Promise.all([
      invoke("list_job_cards", { search: "", stage: "All" }).catch(() => []),
      invoke("list_production_sessions", { jobCardId: null }).catch(() => []),
      invoke("list_screens").catch(() => []),
      invoke("list_machines").catch(() => [])
    ]);

    const tabsBar = `
      <div class="settings-tabs-bar" style="margin-bottom:16px;">
        <button class="settings-tab-btn ${sub === "board" ? "active" : ""}" onclick="erpSwitchSubtab('production','board')">Production Board</button>
        <button class="settings-tab-btn ${sub === "sessions" ? "active" : ""}" onclick="erpSwitchSubtab('production','sessions')">Daily Sessions (${sessions.length})</button>
        <button class="settings-tab-btn ${sub === "screens" ? "active" : ""}" onclick="erpSwitchSubtab('production','screens')">Screen Register (${screens.length})</button>
        <button class="settings-tab-btn ${sub === "machines" ? "active" : ""}" onclick="erpSwitchSubtab('production','machines')">Machine Register (${machines.length})</button>
      </div>
    `;

    let body = "";
    if (sub === "board") {
      const stages = ["Pending Setup", "Screen Prep", "Ready", "Printing", "Curing", "QC", "Completed"];
      body = `
        <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:10px;overflow-x:auto;">
          ${stages.map(st => {
            const items = cards.filter(c => c.stage === st);
            return `
              <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:10px;min-height:320px;">
                <div style="font-size:12px;font-weight:700;color:#1E293B;margin-bottom:8px;">${esc(st)} (${items.length})</div>
                ${items.map(c => `
                  <div style="background:#FFF;border:1px solid #CBD5E1;border-radius:6px;padding:8px;margin-bottom:8px;font-size:11.5px;">
                    <div style="font-weight:700;color:#4F46E5;">${esc(c.job_no)}</div>
                    <div style="font-weight:600;color:#0F172A;">${esc(c.client_name)}</div>
                    <div style="color:#64748B;">${esc(c.product_name)} • ${c.total_qty} pcs</div>
                    <div style="color:#059669;font-size:10.5px;">Acc: ${c.accepted_qty} | Rej: ${c.rejected_qty}</div>
                  </div>
                `).join("")}
              </div>
            `;
          }).join("")}
        </div>
      `;
    } else if (sub === "sessions") {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Log Daily Production Session (Manual / Automatic)</h4>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;">
            <select id="ps-jc" class="app-input">${cards.map(c => `<option value="${c.id}" data-no="${esc(c.job_no)}" data-ord="${esc(c.order_no)}">${esc(c.job_no)} (${esc(c.client_name)})</option>`).join("")}</select>
            <select id="ps-mode" class="app-input"><option>Manual</option><option>Automatic</option></select>
            <input id="ps-op" class="app-input" placeholder="Operator / Station">
            <input type="number" id="ps-printed" class="app-input" placeholder="Printed Qty" value="0">
            <input type="number" id="ps-rej" class="app-input" placeholder="Rejected Qty" value="0">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;">
            <button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveProductionSession()">Record Session</button>
          </div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Date</th><th>Job #</th><th>Mode</th><th>Operator</th><th style="text-align:center;">Printed</th><th style="text-align:center;">Rejected</th><th style="text-align:center;">Accepted</th></tr></thead>
          <tbody>
            ${sessions.map(s => `<tr><td>${esc(s.session_date)}</td><td><strong>${esc(s.job_no)}</strong></td><td>${esc(s.mode)}</td><td>${esc(s.operator_name)}</td><td style="text-align:center;">${s.printed_qty}</td><td style="text-align:center;color:#DC2626;">${s.rejected_qty}</td><td style="text-align:center;color:#059669;font-weight:700;">${s.accepted_qty}</td></tr>`).join("") || `<tr><td colspan="7" style="text-align:center;padding:16px;color:#64748B;">No production sessions logged.</td></tr>`}
          </tbody>
        </table></div></div>
      `;
    } else if (sub === "screens") {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Add Screen to Register</h4>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;">
            <input id="scr-code" class="app-input" placeholder="Screen Code (e.g. SCR-01)">
            <input id="scr-mesh" class="app-input" value="120T" placeholder="Mesh Count">
            <input id="scr-frame" class="app-input" value='20x24"' placeholder="Frame Size">
            <input id="scr-loc" class="app-input" placeholder="Rack / Storage">
            <select id="scr-status" class="app-input"><option>Reusable</option><option>In Use</option><option>Damaged</option><option>Discarded</option></select>
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveScreen()">Add Screen</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Screen Code</th><th>Mesh</th><th>Frame</th><th>Location</th><th>Status</th><th>Reuses</th></tr></thead>
          <tbody>${screens.map(s => `<tr><td><strong>${esc(s.screen_code)}</strong></td><td>${esc(s.mesh_count)}</td><td>${esc(s.frame_size)}</td><td>${esc(s.storage_location)}</td><td>${badge(s.status)}</td><td>${s.reuse_count}</td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;padding:16px;color:#64748B;">No screens registered.</td></tr>`}</tbody>
        </table></div></div>
      `;
    } else {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Add Printing Machine</h4>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;">
            <input id="mac-code" class="app-input" placeholder="Code (MCH-01)">
            <input id="mac-name" class="app-input" placeholder="Machine Name">
            <select id="mac-type" class="app-input"><option>Manual</option><option>Automatic</option></select>
            <input type="number" id="mac-st" class="app-input" value="6" placeholder="Stations">
            <input type="number" id="mac-cap" class="app-input" value="250" placeholder="Cap/hr">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveMachine()">Add Machine</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Code</th><th>Machine Name</th><th>Type</th><th>Stations</th><th>Cap/Hr</th><th>Status</th></tr></thead>
          <tbody>${machines.map(m => `<tr><td><strong>${esc(m.machine_code)}</strong></td><td>${esc(m.machine_name)}</td><td>${esc(m.machine_type)}</td><td>${m.stations}</td><td>${m.capacity_per_hr}</td><td>${badge(m.status, "#059669", "#ECFDF5")}</td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;padding:16px;color:#64748B;">No machines registered.</td></tr>`}</tbody>
        </table></div></div>
      `;
    }

    root.innerHTML = `
      <div class="deliveries-header"><div><h1 class="page-title">Production Floor</h1><p class="page-subtitle">Kanban stage board, daily manual/automatic shifts, reusable screens &amp; machines</p></div></div>
      ${tabsBar}${body}
    `;
  }

  window.erpSaveProductionSession = async function () {
    const sel = document.getElementById("ps-jc");
    const jid = parseInt(sel?.value, 10);
    if (!jid) return toast("Create a Job Card first.", "warning");
    const opt = sel.selectedOptions[0];
    const printed = parseInt(document.getElementById("ps-printed").value, 10) || 0;
    const rej = parseInt(document.getElementById("ps-rej").value, 10) || 0;
    await invoke("save_production_session", {
      input: {
        id: null, session_date: todayIso(), shift: "Day", job_card_id: jid,
        job_no: opt.dataset.no, order_no: opt.dataset.ord || "", machine_id: null, machine_name: "",
        operator_name: document.getElementById("ps-op").value || "Operator",
        mode: document.getElementById("ps-mode").value, setup_mins: 0, run_mins: 0, downtime_mins: 0,
        downtime_reason: "", target_qty: printed, printed_qty: printed, rejected_qty: rej,
        reprint_qty: 0, accepted_qty: Math.max(0, printed - rej), remarks: ""
      }
    });
    toast("Production session recorded!", "success");
    renderProduction();
  };

  window.erpSaveScreen = async function () {
    const code = document.getElementById("scr-code")?.value.trim();
    if (!code) return toast("Screen Code is required.", "warning");
    await invoke("save_screen", {
      input: {
        id: null, screen_code: code, mesh_count: document.getElementById("scr-mesh").value || "120T",
        frame_size: document.getElementById("scr-frame").value || "", emulsion: "", artwork_id: null,
        artwork_title: "", prep_date: todayIso(), condition: "Good",
        storage_location: document.getElementById("scr-loc").value || "",
        status: document.getElementById("scr-status").value, reuse_count: 0, notes: ""
      }
    });
    toast("Screen saved!", "success");
    renderProduction();
  };

  window.erpSaveMachine = async function () {
    const code = document.getElementById("mac-code")?.value.trim();
    const name = document.getElementById("mac-name")?.value.trim();
    if (!code || !name) return toast("Code and Machine Name are required.", "warning");
    await invoke("save_machine", {
      input: {
        id: null, machine_code: code, machine_name: name, manufacturer: "",
        machine_type: document.getElementById("mac-type").value,
        stations: parseInt(document.getElementById("mac-st").value, 10) || 4,
        max_colors: 6, max_area: '16x20"', capacity_per_hr: parseInt(document.getElementById("mac-cap").value, 10) || 150,
        install_date: "", status: "Active", downtime_hours: 0, notes: ""
      }
    });
    toast("Machine saved!", "success");
    renderProduction();
  };

  // ==========================================
  // PHASE 5: QC, PACKING & DISPATCH
  // ==========================================
  async function renderQcDispatch() {
    const root = document.getElementById("erp-qcdispatch-root");
    if (!root) return;
    const sub = erpState.subtabs.qcdispatch;
    const [qcs, packs, dispatches] = await Promise.all([
      invoke("list_qc_inspections").catch(() => []),
      invoke("list_packing_records").catch(() => []),
      invoke("list_dispatches").catch(() => [])
    ]);
    const tabsBar = `
      <div class="settings-tabs-bar" style="margin-bottom:16px;">
        <button class="settings-tab-btn ${sub === "qc" ? "active" : ""}" onclick="erpSwitchSubtab('qcdispatch','qc')">Quality Control (${qcs.length})</button>
        <button class="settings-tab-btn ${sub === "packing" ? "active" : ""}" onclick="erpSwitchSubtab('qcdispatch','packing')">Packing (${packs.length})</button>
        <button class="settings-tab-btn ${sub === "dispatch" ? "active" : ""}" onclick="erpSwitchSubtab('qcdispatch','dispatch')">Dispatch (${dispatches.length})</button>
      </div>
    `;
    let body = "";
    if (sub === "qc") {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Record QC Inspection</h4>
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;">
            <select id="qc-client" class="app-input">${clientOptionsHtml()}</select>
            <input id="qc-job" class="app-input" placeholder="Job # (e.g. JC-0001)">
            <input type="number" id="qc-insp" class="app-input" placeholder="Inspected" value="100">
            <input type="number" id="qc-pass" class="app-input" placeholder="Passed" value="98">
            <input type="number" id="qc-rej" class="app-input" placeholder="Rejected" value="2">
            <select id="qc-out" class="app-input"><option>Passed</option><option>Rework Required</option><option>Failed</option><option>Rejected</option></select>
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveQc()">Save QC</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>QC #</th><th>Date</th><th>Job #</th><th>Client</th><th style="text-align:center;">Inspected</th><th style="text-align:center;">Passed</th><th style="text-align:center;">Rejected</th><th>Outcome</th></tr></thead>
          <tbody>${qcs.map(q => `<tr><td><strong>${esc(q.qc_no)}</strong></td><td>${esc(q.date)}</td><td>${esc(q.job_no)}</td><td>${esc(q.client_name)}</td><td style="text-align:center;">${q.inspected_qty}</td><td style="text-align:center;color:#059669;font-weight:700;">${q.passed_qty}</td><td style="text-align:center;color:#DC2626;">${q.rejected_qty}</td><td>${badge(q.outcome)}</td></tr>`).join("") || `<tr><td colspan="8" style="text-align:center;padding:16px;color:#64748B;">No QC inspections yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    } else if (sub === "packing") {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Record Packing</h4>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;">
            <select id="pk-client" class="app-input">${clientOptionsHtml()}</select>
            <input id="pk-ord" class="app-input" placeholder="Order #">
            <input type="number" id="pk-pkgs" class="app-input" placeholder="Boxes/Bundles" value="1">
            <input type="number" id="pk-qty" class="app-input" placeholder="Packed Qty" value="100">
            <input id="pk-sizes" class="app-input" placeholder="Sizes (S-XXL)">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSavePacking()">Save Packing</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Pack #</th><th>Date</th><th>Order #</th><th>Client</th><th>Packages</th><th>Packed Qty</th><th>Sizes</th></tr></thead>
          <tbody>${packs.map(p => `<tr><td><strong>${esc(p.pack_no)}</strong></td><td>${esc(p.date)}</td><td>${esc(p.order_no)}</td><td>${esc(p.client_name)}</td><td>${p.package_count}</td><td>${p.packed_qty}</td><td>${esc(p.size_breakdown)}</td></tr>`).join("") || `<tr><td colspan="7" style="text-align:center;padding:16px;color:#64748B;">No packing records yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    } else {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Record Dispatch</h4>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;">
            <select id="dp-client" class="app-input">${clientOptionsHtml()}</select>
            <input id="dp-ord" class="app-input" placeholder="Order #">
            <input id="dp-dc" class="app-input" placeholder="DC # (e.g. DC-0001)">
            <input type="number" id="dp-qty" class="app-input" placeholder="Dispatched Qty" value="100">
            <input id="dp-trans" class="app-input" placeholder="Transporter / Vehicle">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveDispatch()">Save Dispatch</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Dispatch #</th><th>Date</th><th>Order #</th><th>DC #</th><th>Client</th><th>Qty</th><th>Transporter</th><th>Status</th></tr></thead>
          <tbody>${dispatches.map(d => `<tr><td><strong>${esc(d.dispatch_no)}</strong></td><td>${esc(d.date)}</td><td>${esc(d.order_no)}</td><td>${esc(d.dc_no)}</td><td>${esc(d.client_name)}</td><td>${d.dispatched_qty}</td><td>${esc(d.transporter)}</td><td>${badge(d.status, "#059669", "#ECFDF5")}</td></tr>`).join("") || `<tr><td colspan="8" style="text-align:center;padding:16px;color:#64748B;">No dispatches recorded yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    }
    root.innerHTML = `<div class="deliveries-header"><div><h1 class="page-title">Quality Control, Packing &amp; Dispatch</h1><p class="page-subtitle">Track inspection outcomes, package contents &amp; partial/full dispatches</p></div></div>${tabsBar}${body}`;
  }

  window.erpSaveQc = async function () {
    const client_name = document.getElementById("qc-client")?.value.trim();
    if (!client_name) return toast("Select a client.", "warning");
    await invoke("save_qc_inspection", {
      input: {
        id: null, qc_no: null, date: todayIso(), job_card_id: null,
        job_no: document.getElementById("qc-job").value || "", order_no: "", client_name,
        inspector: "QC", inspected_qty: parseInt(document.getElementById("qc-insp").value, 10) || 0,
        passed_qty: parseInt(document.getElementById("qc-pass").value, 10) || 0,
        failed_qty: 0, rework_qty: 0, rejected_qty: parseInt(document.getElementById("qc-rej").value, 10) || 0,
        checklist_json: "{}", outcome: document.getElementById("qc-out").value, remarks: ""
      }
    });
    toast("QC inspection saved!", "success");
    renderQcDispatch();
  };

  window.erpSavePacking = async function () {
    const client_name = document.getElementById("pk-client")?.value.trim();
    if (!client_name) return toast("Select a client.", "warning");
    await invoke("save_packing_record", {
      input: {
        id: null, pack_no: null, date: todayIso(), order_no: document.getElementById("pk-ord").value || "",
        job_no: "", client_name, package_count: parseInt(document.getElementById("pk-pkgs").value, 10) || 1,
        packed_qty: parseInt(document.getElementById("pk-qty").value, 10) || 0,
        size_breakdown: document.getElementById("pk-sizes").value || "", notes: ""
      }
    });
    toast("Packing recorded!", "success");
    renderQcDispatch();
  };

  window.erpSaveDispatch = async function () {
    const client_name = document.getElementById("dp-client")?.value.trim();
    if (!client_name) return toast("Select a client.", "warning");
    await invoke("save_dispatch", {
      input: {
        id: null, dispatch_no: null, date: todayIso(), order_no: document.getElementById("dp-ord").value || "",
        client_id: null, client_name, dc_no: document.getElementById("dp-dc").value || "", pack_no: "",
        dispatched_qty: parseInt(document.getElementById("dp-qty").value, 10) || 0,
        transporter: document.getElementById("dp-trans").value || "", vehicle_no: "", tracking_no: "",
        delivery_address: "", status: "Dispatched", notes: ""
      }
    });
    toast("Dispatch saved!", "success");
    renderQcDispatch();
  };

  // ==========================================
  // PHASE 4: INVENTORY & STOCK LEDGER
  // ==========================================
  async function renderInventory() {
    const root = document.getElementById("erp-inventory-root");
    if (!root) return;
    const sub = erpState.subtabs.inventory;
    const [items, moves] = await Promise.all([
      invoke("list_inventory_items", { search: "", category: "All" }).catch(() => []),
      invoke("list_stock_movements", { itemId: null }).catch(() => [])
    ]);
    const tabsBar = `
      <div class="settings-tabs-bar" style="margin-bottom:16px;">
        <button class="settings-tab-btn ${sub === "items" ? "active" : ""}" onclick="erpSwitchSubtab('inventory','items')">Stock Master (${items.length})</button>
        <button class="settings-tab-btn ${sub === "movements" ? "active" : ""}" onclick="erpSwitchSubtab('inventory','movements')">Stock Movements Ledger (${moves.length})</button>
      </div>
    `;
    let body = "";
    if (sub === "items") {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Add Garment / Consumable Item</h4>
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;">
            <input id="inv-name" class="app-input" placeholder="Item Name *">
            <select id="inv-cat" class="app-input"><option>Ink</option><option>Garment</option><option>Emulsion</option><option>Sensitizer</option><option>Film</option><option>Mesh</option><option>Frame</option><option>Squeegee</option><option>Chemical</option><option>Packaging</option></select>
            <input id="inv-unit" class="app-input" value="Kg" placeholder="Unit (Pcs/Kg/Ltr)">
            <input type="number" step="0.01" id="inv-stock" class="app-input" placeholder="Opening Stock" value="0">
            <input type="number" step="0.01" id="inv-reord" class="app-input" placeholder="Reorder Level" value="5">
            <input type="number" step="0.01" id="inv-cost" class="app-input" placeholder="Unit Cost ₹" value="0">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveInventoryItem()">Add Item</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>SKU</th><th>Item Name</th><th>Category</th><th>Unit</th><th style="text-align:right;">Stock</th><th style="text-align:right;">Reorder</th><th style="text-align:right;">Unit Cost</th><th>Quick Move</th></tr></thead>
          <tbody>${items.map(it => {
            const low = it.reorder_level > 0 && it.current_stock <= it.reorder_level;
            return `<tr>
              <td><strong>${esc(it.sku)}</strong></td><td>${esc(it.name)}</td><td>${esc(it.category)}</td><td>${esc(it.unit)}</td>
              <td style="text-align:right;font-weight:700;color:${low ? "#DC2626" : "#0F172A"};">${it.current_stock} ${low ? badge("Low", "#DC2626", "#FEF2F2") : ""}</td>
              <td style="text-align:right;">${it.reorder_level}</td>
              <td style="text-align:right;">${fmtMoney(it.unit_cost)}</td>
              <td>
                <button class="btn btn-outline" style="padding:2px 7px;font-size:11px;" onclick="erpQuickStockMove(${it.id},'Receipt')">+ In</button>
                <button class="btn btn-outline" style="padding:2px 7px;font-size:11px;" onclick="erpQuickStockMove(${it.id},'Issue')">- Issue</button>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="8" style="text-align:center;padding:16px;color:#64748B;">No inventory items yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    } else {
      body = `
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Date</th><th>Item</th><th>Type</th><th style="text-align:right;">Qty Delta</th><th style="text-align:right;">Balance After</th><th>Ref</th><th>Notes</th></tr></thead>
          <tbody>${moves.map(m => `<tr><td>${esc(m.movement_date)}</td><td><strong>${esc(m.item_name)}</strong></td><td>${badge(m.movement_type)}</td><td style="text-align:right;font-weight:700;color:${m.qty_delta >= 0 ? "#059669" : "#DC2626"};">${m.qty_delta >= 0 ? "+" : ""}${m.qty_delta}</td><td style="text-align:right;">${m.balance_after}</td><td>${esc(m.ref_no)}</td><td>${esc(m.notes)}</td></tr>`).join("") || `<tr><td colspan="7" style="text-align:center;padding:16px;color:#64748B;">No stock movements yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    }
    root.innerHTML = `<div class="deliveries-header"><div><h1 class="page-title">Inventory &amp; Stock Ledger</h1><p class="page-subtitle">Garments &amp; screen printing consumables tracked strictly via stock movements</p></div></div>${tabsBar}${body}`;
  }

  window.erpSaveInventoryItem = async function () {
    const name = document.getElementById("inv-name")?.value.trim();
    if (!name) return toast("Item name is required.", "warning");
    await invoke("save_inventory_item", {
      input: {
        id: null, sku: "", name, category: document.getElementById("inv-cat").value,
        brand: "", fabric: "", gsm: 0, color: "", size: "", unit: document.getElementById("inv-unit").value || "Pcs",
        current_stock: parseFloat(document.getElementById("inv-stock").value) || 0,
        reorder_level: parseFloat(document.getElementById("inv-reord").value) || 0,
        unit_cost: parseFloat(document.getElementById("inv-cost").value) || 0,
        location: "Main Store", is_active: 1
      }
    });
    toast("Inventory item added!", "success");
    renderInventory();
  };

  window.erpQuickStockMove = async function (itemId, movementType) {
    const qtyStr = prompt(`Enter quantity for ${movementType}:`, "1");
    if (!qtyStr) return;
    const qty = parseFloat(qtyStr);
    if (isNaN(qty) || qty <= 0) return;
    await invoke("record_stock_movement", {
      input: {
        id: null, item_id: itemId, item_name: "", movement_type: movementType,
        qty_delta: qty, balance_after: 0, unit_cost: 0, ref_type: "Manual",
        ref_no: "MANUAL", notes: `Quick ${movementType}`, movement_date: todayIso()
      }
    });
    toast(`Stock ${movementType} recorded!`, "success");
    renderInventory();
  };

  // ==========================================
  // PHASE 4: PURCHASING & SUPPLIERS
  // ==========================================
  async function renderPurchasing() {
    const root = document.getElementById("erp-purchasing-root");
    if (!root) return;
    const sub = erpState.subtabs.purchasing;
    const [sups, pos, bills] = await Promise.all([
      invoke("list_suppliers").catch(() => []),
      invoke("list_purchase_orders").catch(() => []),
      invoke("list_purchase_bills").catch(() => [])
    ]);
    const tabsBar = `
      <div class="settings-tabs-bar" style="margin-bottom:16px;">
        <button class="settings-tab-btn ${sub === "suppliers" ? "active" : ""}" onclick="erpSwitchSubtab('purchasing','suppliers')">Suppliers (${sups.length})</button>
        <button class="settings-tab-btn ${sub === "pos" ? "active" : ""}" onclick="erpSwitchSubtab('purchasing','pos')">Purchase Orders (${pos.length})</button>
        <button class="settings-tab-btn ${sub === "bills" ? "active" : ""}" onclick="erpSwitchSubtab('purchasing','bills')">Purchase Bills (${bills.length})</button>
      </div>
    `;
    let body = "";
    if (sub === "suppliers") {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Add Supplier</h4>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">
            <input id="sup-name" class="app-input" placeholder="Supplier Name *">
            <input id="sup-phone" class="app-input" placeholder="Phone">
            <input id="sup-gst" class="app-input" placeholder="GSTIN">
            <input id="sup-city" class="app-input" placeholder="City">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveSupplier()">Save Supplier</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Code</th><th>Supplier Name</th><th>Phone</th><th>GSTIN</th><th>City</th><th style="text-align:right;">Balance Payable</th></tr></thead>
          <tbody>${sups.map(s => `<tr><td><strong>${esc(s.supplier_code)}</strong></td><td>${esc(s.name)}</td><td>${esc(s.phone)}</td><td>${esc(s.gstin)}</td><td>${esc(s.city)}</td><td style="text-align:right;font-weight:700;">${fmtMoney(s.current_balance)}</td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;padding:16px;color:#64748B;">No suppliers yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    } else if (sub === "pos") {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Create Purchase Order</h4>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;">
            <select id="po-sup" class="app-input">${sups.map(s => `<option value="${s.id}" data-name="${esc(s.name)}">${esc(s.name)}</option>`).join("")}</select>
            <input id="po-item" class="app-input" placeholder="Item / Material *">
            <input type="number" step="0.01" id="po-qty" class="app-input" placeholder="Qty" value="10">
            <input type="number" step="0.01" id="po-rate" class="app-input" placeholder="Rate ₹" value="0">
            <input type="number" step="0.01" id="po-gst" class="app-input" placeholder="GST %" value="0">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSavePo()">Create PO</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>PO #</th><th>Date</th><th>Supplier</th><th style="text-align:right;">Grand Total</th><th>Status</th></tr></thead>
          <tbody>${pos.map(p => `<tr><td><strong>${esc(p.po_no)}</strong></td><td>${esc(p.date)}</td><td>${esc(p.supplier_name)}</td><td style="text-align:right;font-weight:700;">${fmtMoney(p.grand_total)}</td><td>${badge(p.status)}</td></tr>`).join("") || `<tr><td colspan="5" style="text-align:center;padding:16px;color:#64748B;">No purchase orders yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    } else {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Record Purchase Bill</h4>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">
            <select id="pb-sup" class="app-input">${sups.map(s => `<option value="${s.id}" data-name="${esc(s.name)}">${esc(s.name)}</option>`).join("")}</select>
            <input type="number" step="0.01" id="pb-taxable" class="app-input" placeholder="Taxable Amount ₹" value="0">
            <input type="number" step="0.01" id="pb-gst" class="app-input" placeholder="GST Amount ₹" value="0">
            <input id="pb-notes" class="app-input" placeholder="Notes / Bill Ref">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveBill()">Save Purchase Bill</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Bill #</th><th>Date</th><th>Supplier</th><th style="text-align:right;">Total</th><th style="text-align:right;">Balance</th><th>Status</th></tr></thead>
          <tbody>${bills.map(b => `<tr><td><strong>${esc(b.bill_no)}</strong></td><td>${esc(b.date)}</td><td>${esc(b.supplier_name)}</td><td style="text-align:right;">${fmtMoney(b.grand_total)}</td><td style="text-align:right;font-weight:700;">${fmtMoney(b.balance_amount)}</td><td>${badge(b.status)}</td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;padding:16px;color:#64748B;">No purchase bills yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    }
    root.innerHTML = `<div class="deliveries-header"><div><h1 class="page-title">Purchasing &amp; Suppliers</h1><p class="page-subtitle">Manage suppliers, purchase orders, goods receipts &amp; payables</p></div></div>${tabsBar}${body}`;
  }

  window.erpSaveSupplier = async function () {
    const name = document.getElementById("sup-name")?.value.trim();
    if (!name) return toast("Supplier Name is required.", "warning");
    await invoke("save_supplier", {
      input: {
        id: null, supplier_code: null, name, contact_person: "",
        phone: document.getElementById("sup-phone").value || "", email: "",
        gstin: document.getElementById("sup-gst").value || "", address: "",
        city: document.getElementById("sup-city").value || "", state: "Tamil Nadu",
        opening_balance: 0, current_balance: 0, notes: ""
      }
    });
    toast("Supplier saved!", "success");
    renderPurchasing();
  };

  window.erpSavePo = async function () {
    const sel = document.getElementById("po-sup");
    const supId = parseInt(sel?.value, 10);
    const supName = sel?.selectedOptions[0]?.dataset?.name || "";
    const itemName = document.getElementById("po-item")?.value.trim();
    if (!supName || !itemName) return toast("Supplier and Item are required.", "warning");
    const qty = parseFloat(document.getElementById("po-qty").value) || 0;
    const rate = parseFloat(document.getElementById("po-rate").value) || 0;
    const gst = parseFloat(document.getElementById("po-gst").value) || 0;
    await invoke("save_purchase_order", {
      input: {
        header: {
          id: null, po_no: null, date: todayIso(), expected_date: "",
          supplier_id: supId || null, supplier_name: supName, status: "Ordered",
          subtotal: qty * rate, gst_amount: 0, grand_total: 0, notes: ""
        },
        items: [{
          id: null, po_id: null, inventory_item_id: null, item_name: itemName, unit: "Pcs",
          ordered_qty: qty, received_qty: 0, unit_rate: rate, gst_rate: gst, line_total: qty * rate
        }]
      }
    });
    toast("Purchase Order created!", "success");
    renderPurchasing();
  };

  window.erpSaveBill = async function () {
    const sel = document.getElementById("pb-sup");
    const supId = parseInt(sel?.value, 10);
    const supName = sel?.selectedOptions[0]?.dataset?.name || "";
    if (!supName) return toast("Add a supplier first.", "warning");
    const tax = parseFloat(document.getElementById("pb-taxable").value) || 0;
    const gst = parseFloat(document.getElementById("pb-gst").value) || 0;
    await invoke("save_purchase_bill", {
      input: {
        id: null, bill_no: null, date: todayIso(), supplier_id: supId || null, supplier_name: supName,
        po_no: "", grn_no: "", taxable_amount: tax, gst_amount: gst, grand_total: tax + gst,
        paid_amount: 0, balance_amount: tax + gst, status: "Unpaid",
        notes: document.getElementById("pb-notes").value || ""
      }
    });
    toast("Purchase Bill recorded & posted to accounts!", "success");
    renderPurchasing();
  };

  // ==========================================
  // PHASE 6: ACCOUNTING, EXPENSES & JOB COSTING
  // ==========================================
  async function renderAccounting() {
    const root = document.getElementById("erp-accounting-root");
    if (!root) return;
    const sub = erpState.subtabs.accounting;
    const [expenses, journals, stmts, costs] = await Promise.all([
      invoke("list_expenses", { search: "" }).catch(() => []),
      invoke("list_journal_entries").catch(() => []),
      invoke("get_financial_statements").catch(() => ({ trial_balance: [], total_income: 0, total_expense: 0, net_profit: 0, total_assets: 0, total_liabilities: 0, total_equity: 0 })),
      invoke("list_job_cost_sheets").catch(() => [])
    ]);
    const tabsBar = `
      <div class="settings-tabs-bar" style="margin-bottom:16px;">
        <button class="settings-tab-btn ${sub === "expenses" ? "active" : ""}" onclick="erpSwitchSubtab('accounting','expenses')">Expenses (${expenses.length})</button>
        <button class="settings-tab-btn ${sub === "journal" ? "active" : ""}" onclick="erpSwitchSubtab('accounting','journal')">Double-Entry Journal (${journals.length})</button>
        <button class="settings-tab-btn ${sub === "statements" ? "active" : ""}" onclick="erpSwitchSubtab('accounting','statements')">P&amp;L &amp; Trial Balance</button>
        <button class="settings-tab-btn ${sub === "costing" ? "active" : ""}" onclick="erpSwitchSubtab('accounting','costing')">Job Costing (${costs.length})</button>
      </div>
    `;
    let body = "";
    if (sub === "expenses") {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Record Business / Production Expense</h4>
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;">
            <select id="exp-cat" class="app-input"><option>Labour</option><option>Electricity</option><option>Rent</option><option>Maintenance</option><option>Transport</option><option>Consumables</option><option>Administration</option></select>
            <input id="exp-vendor" class="app-input" placeholder="Vendor / Payee">
            <select id="exp-mode" class="app-input"><option>Cash</option><option>Bank</option><option>UPI</option></select>
            <input type="number" step="0.01" id="exp-amt" class="app-input" placeholder="Amount ₹" value="0">
            <input id="exp-job" class="app-input" placeholder="Job # (Optional)">
            <input id="exp-notes" class="app-input" placeholder="Notes">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveExpense()">Save Expense</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Voucher #</th><th>Date</th><th>Category</th><th>Vendor</th><th>Mode</th><th>Job #</th><th style="text-align:right;">Total</th></tr></thead>
          <tbody>${expenses.map(e => `<tr><td><strong>${esc(e.expense_no)}</strong></td><td>${esc(e.date)}</td><td>${badge(e.category)}</td><td>${esc(e.vendor)}</td><td>${esc(e.payment_mode)}</td><td>${esc(e.job_no || "-")}</td><td style="text-align:right;font-weight:700;">${fmtMoney(e.total_amount)}</td></tr>`).join("") || `<tr><td colspan="7" style="text-align:center;padding:16px;color:#64748B;">No expenses recorded yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    } else if (sub === "journal") {
      body = `
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Entry #</th><th>Date</th><th>Ref Type</th><th>Ref #</th><th>Narration</th><th style="text-align:right;">Debit</th><th style="text-align:right;">Credit</th></tr></thead>
          <tbody>${journals.map(j => `<tr><td><strong>${esc(j.entry_no)}</strong></td><td>${esc(j.date)}</td><td>${badge(j.ref_type)}</td><td>${esc(j.ref_no)}</td><td>${esc(j.narration)}</td><td style="text-align:right;">${fmtMoney(j.total_debit)}</td><td style="text-align:right;">${fmtMoney(j.total_credit)}</td></tr>`).join("") || `<tr><td colspan="7" style="text-align:center;padding:16px;color:#64748B;">Journal entries are auto-posted on Invoices, Payments, Expenses &amp; Bills.</td></tr>`}</tbody>
        </table></div></div>
      `;
    } else if (sub === "statements") {
      body = `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px;">
          <div class="dash-card" style="padding:14px;"><div style="font-size:12px;color:#64748B;">Total Income</div><div style="font-size:20px;font-weight:700;color:#059669;">${fmtMoney(stmts.total_income)}</div></div>
          <div class="dash-card" style="padding:14px;"><div style="font-size:12px;color:#64748B;">Total Expenses</div><div style="font-size:20px;font-weight:700;color:#DC2626;">${fmtMoney(stmts.total_expense)}</div></div>
          <div class="dash-card" style="padding:14px;"><div style="font-size:12px;color:#64748B;">Net Profit</div><div style="font-size:20px;font-weight:700;color:#4F46E5;">${fmtMoney(stmts.net_profit)}</div></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Code</th><th>Account Name</th><th>Type</th><th style="text-align:right;">Debit</th><th style="text-align:right;">Credit</th><th style="text-align:right;">Net</th></tr></thead>
          <tbody>${stmts.trial_balance.map(r => `<tr><td>${esc(r.code)}</td><td><strong>${esc(r.name)}</strong></td><td>${badge(r.account_type)}</td><td style="text-align:right;">${fmtMoney(r.total_debit)}</td><td style="text-align:right;">${fmtMoney(r.total_credit)}</td><td style="text-align:right;font-weight:700;">${fmtMoney(r.net_balance)}</td></tr>`).join("")}</tbody>
        </table></div></div>
      `;
    } else {
      body = `
        <div style="background:#FFF;border:1px solid #E2E8F0;border-radius:10px;padding:14px;margin-bottom:14px;">
          <h4 style="margin:0 0 10px 0;">Save Job Cost Sheet</h4>
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;">
            <input id="jcst-job" class="app-input" placeholder="Job # *">
            <input type="number" step="0.01" id="jcst-mat" class="app-input" placeholder="Ink/Material ₹" value="0">
            <input type="number" step="0.01" id="jcst-scr" class="app-input" placeholder="Screens ₹" value="0">
            <input type="number" step="0.01" id="jcst-lab" class="app-input" placeholder="Labour/OH ₹" value="0">
            <input type="number" step="0.01" id="jcst-rev" class="app-input" placeholder="Revenue ₹" value="0">
            <input type="number" id="jcst-qty" class="app-input" placeholder="Accepted Pcs" value="100">
          </div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;"><button class="btn btn-primary" style="background:#544EE3;border:none;" onclick="erpSaveJobCost()">Calculate &amp; Save</button></div>
        </div>
        <div class="deliveries-card"><div class="deliveries-table-container"><table class="deliveries-table">
          <thead><tr><th>Job #</th><th style="text-align:right;">Actual Cost</th><th style="text-align:right;">Revenue</th><th style="text-align:right;">Gross Profit</th><th style="text-align:right;">Margin %</th><th style="text-align:right;">Cost / Good Pc</th></tr></thead>
          <tbody>${costs.map(c => `<tr><td><strong>${esc(c.job_no)}</strong></td><td style="text-align:right;">${fmtMoney(c.total_actual_cost)}</td><td style="text-align:right;">${fmtMoney(c.revenue)}</td><td style="text-align:right;font-weight:700;color:${c.gross_profit >= 0 ? "#059669" : "#DC2626"};">${fmtMoney(c.gross_profit)}</td><td style="text-align:right;">${c.margin_pct}%</td><td style="text-align:right;">${fmtMoney(c.cost_per_piece)}</td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;padding:16px;color:#64748B;">No job cost sheets yet.</td></tr>`}</tbody>
        </table></div></div>
      `;
    }
    root.innerHTML = `<div class="deliveries-header"><div><h1 class="page-title">Accounting &amp; Job Costing</h1><p class="page-subtitle">Double-entry general ledger, expenses, P&amp;L, trial balance &amp; per-piece job profitability</p></div></div>${tabsBar}${body}`;
  }

  window.erpSaveExpense = async function () {
    const amt = parseFloat(document.getElementById("exp-amt").value) || 0;
    if (amt <= 0) return toast("Enter a valid expense amount.", "warning");
    await invoke("save_expense", {
      input: {
        id: null, expense_no: null, date: todayIso(),
        category: document.getElementById("exp-cat").value,
        vendor: document.getElementById("exp-vendor").value || "",
        payment_mode: document.getElementById("exp-mode").value,
        amount: amt, gst_amount: 0, total_amount: amt,
        job_no: document.getElementById("exp-job").value || "",
        notes: document.getElementById("exp-notes").value || ""
      }
    });
    toast("Expense recorded & posted to double-entry journal!", "success");
    renderAccounting();
  };

  window.erpSaveJobCost = async function () {
    const job_no = document.getElementById("jcst-job")?.value.trim();
    if (!job_no) return toast("Job # is required.", "warning");
    await invoke("save_job_cost_sheet", {
      input: {
        id: null, job_no, order_no: "", client_name: "", estimated_cost: 0, garment_cost: 0,
        ink_cost: parseFloat(document.getElementById("jcst-mat").value) || 0,
        screen_cost: parseFloat(document.getElementById("jcst-scr").value) || 0,
        artwork_cost: 0, labour_cost: parseFloat(document.getElementById("jcst-lab").value) || 0,
        machine_cost: 0, curing_packaging_cost: 0, overhead_cost: 0, total_actual_cost: 0,
        revenue: parseFloat(document.getElementById("jcst-rev").value) || 0,
        gross_profit: 0, margin_pct: 0, accepted_qty: parseInt(document.getElementById("jcst-qty").value, 10) || 0,
        cost_per_piece: 0, notes: ""
      }
    });
    toast("Job Cost Sheet calculated & saved!", "success");
    renderAccounting();
  };

  window.erpSwitchSubtab = function (section, sub) {
    erpState.subtabs[section] = sub;
    loadErpTab(section);
  };
})();
