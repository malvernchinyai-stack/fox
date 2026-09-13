// Fox Motor Spares — app shell, router and screens (vanilla JS, no build step).
(function () {
  const { Repo, computeTotals } = window.FoxDb;

  // ------------------------------------------------------------------
  // Utilities
  // ------------------------------------------------------------------
  function esc(value) {
    return String(value === undefined || value === null ? "" : value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }
  let CURRENCY = "US$";
  function money(amount, symbol) {
    const sym = symbol || CURRENCY;
    const n = Number(amount) || 0;
    const sign = n < 0 ? "-" : "";
    return `${sign}${sym}${Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
  }
  function fmtDate(ms) {
    if (!ms) return "-";
    const d = new Date(ms);
    return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  }
  function fmtQty(q) {
    const n = Number(q) || 0;
    return Number.isInteger(n) ? String(n) : String(n);
  }
  function uid() { return Date.now() + Math.random(); }

  const app = document.getElementById("app");
  const topbarTitle = document.getElementById("topbar-title");
  const topbarActions = document.getElementById("topbar-actions");
  const backBtn = document.getElementById("back-btn");
  const topbarLogo = document.getElementById("topbar-logo");

  function setTopbar({ title, showBack, showLogo, actionsHtml }) {
    topbarTitle.textContent = title || "Fox Motor Spares";
    backBtn.hidden = !showBack;
    topbarLogo.style.display = showLogo === false ? "none" : "";
    topbarActions.innerHTML = actionsHtml || "";
  }
  backBtn.addEventListener("click", () => history.back());

  // Applies a custom uploaded logo (Settings) to the in-app header, falling
  // back to the bundled brand logo. loadSettings() is a drop-in replacement
  // for Repo.getSettings() that also keeps the header logo in sync.
  function applyLogo(settings) {
    topbarLogo.src = settings.logoDataUrl || "images/logo.png";
  }
  async function loadSettings() {
    const settings = await Repo.getSettings();
    applyLogo(settings);
    return settings;
  }

  // ------------------------------------------------------------------
  // Client-name typeahead — lets a quotation/invoice be started by typing a
  // client's name directly, without a separate trip to the Customers screen
  // first. Matches existing customers as you type; an unmatched name is
  // created automatically when the document is saved.
  // ------------------------------------------------------------------
  function customerPickerHtml(id, currentName) {
    return `
      <div class="field field-relative">
        <label>Client Name *</label>
        <input id="${id}" autocomplete="off" placeholder="Type a client's name…" value="${esc(currentName || "")}" />
        <div class="dropdown-list" id="${id}-list" hidden></div>
      </div>
    `;
  }
  function wireCustomerPicker(inputId, customers, state, onChange) {
    const input = document.getElementById(inputId);
    const list = document.getElementById(inputId + "-list");
    function showMatches() {
      const q = input.value.trim().toLowerCase();
      const matches = q ? customers.filter((c) => c.name.toLowerCase().includes(q)) : customers;
      if (!matches.length) { list.hidden = true; return; }
      list.innerHTML = matches.slice(0, 8).map((c) => `
        <div class="dd-item" data-id="${c.id}">${esc(c.name)}${c.phone ? ` <span style="color:var(--fox-silver);font-size:12px">· ${esc(c.phone)}</span>` : ""}</div>
      `).join("");
      list.hidden = false;
    }
    input.addEventListener("input", () => {
      state.customerId = null;
      state.customerName = input.value;
      showMatches();
      onChange();
    });
    input.addEventListener("focus", showMatches);
    input.addEventListener("blur", () => { setTimeout(() => { list.hidden = true; }, 150); });
    list.addEventListener("mousedown", (e) => {
      const item = e.target.closest(".dd-item");
      if (!item) return;
      const id = Number(item.getAttribute("data-id"));
      const c = customers.find((x) => x.id === id);
      if (c) {
        state.customerId = c.id;
        state.customerName = c.name;
        input.value = c.name;
        list.hidden = true;
        onChange();
      }
    });
  }

  function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { toast.hidden = true; }, 2200);
  }

  function confirmDialog(title, message) {
    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      backdrop.innerHTML = `
        <div class="modal">
          <h3>${esc(title)}</h3>
          <p>${esc(message)}</p>
          <div class="modal-actions">
            <button class="btn btn-secondary" data-act="cancel">Cancel</button>
            <button class="btn btn-danger" data-act="ok">Delete</button>
          </div>
        </div>`;
      document.body.appendChild(backdrop);
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) { backdrop.remove(); resolve(false); }
        const act = e.target.getAttribute("data-act");
        if (act === "ok") { backdrop.remove(); resolve(true); }
        if (act === "cancel") { backdrop.remove(); resolve(false); }
      });
    });
  }

  function paymentDialog(maxAmount) {
    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "modal-backdrop";
      backdrop.innerHTML = `
        <div class="modal">
          <h3>Record Payment</h3>
          <div class="field">
            <label>Amount (balance due: ${money(maxAmount)})</label>
            <input type="number" step="0.01" min="0" id="pay-amount" autofocus />
          </div>
          <div class="modal-actions">
            <button class="btn btn-secondary" data-act="cancel">Cancel</button>
            <button class="btn" data-act="ok">Save</button>
          </div>
        </div>`;
      document.body.appendChild(backdrop);
      backdrop.addEventListener("click", (e) => {
        const act = e.target.getAttribute("data-act");
        if (act === "ok") {
          const val = parseFloat(document.getElementById("pay-amount").value);
          backdrop.remove();
          resolve(isNaN(val) ? null : val);
        } else if (act === "cancel" || e.target === backdrop) {
          backdrop.remove();
          resolve(null);
        }
      });
    });
  }

  // ------------------------------------------------------------------
  // Router
  // ------------------------------------------------------------------
  const routes = [];
  function route(pattern, handler) {
    const keys = [];
    const regex = new RegExp(
      "^" + pattern.replace(/:[^/]+/g, (m) => { keys.push(m.slice(1)); return "([^/]+)"; }) + "$"
    );
    routes.push({ regex, keys, handler });
  }

  async function resolveRoute() {
    let hash = location.hash.replace(/^#/, "") || "/";
    if (hash === "") hash = "/";
    for (const r of routes) {
      const match = hash.match(r.regex);
      if (match) {
        const params = {};
        r.keys.forEach((k, i) => { params[k] = match[i + 1]; });
        app.scrollTop = 0;
        window.scrollTo(0, 0);
        try {
          await r.handler(params);
        } catch (err) {
          console.error(err);
          app.innerHTML = `<div class="empty-state">Something went wrong loading this screen.<br><small>${esc(err.message || err)}</small></div>`;
        }
        return;
      }
    }
    navigate("/");
  }
  function navigate(path) { location.hash = "#" + path; }
  window.addEventListener("hashchange", resolveRoute);

  // ------------------------------------------------------------------
  // Dashboard
  // ------------------------------------------------------------------
  route("/", async () => {
    setTopbar({ title: "Fox Motor Spares", showBack: false, showLogo: true,
      actionsHtml: `<button class="icon-btn" id="settings-btn" aria-label="Settings">⚙️</button>` });

    const [settings, stats] = await Promise.all([loadSettings(), Repo.dashboardStats()]);
    CURRENCY = settings.currencySymbol;

    app.innerHTML = `
      <h2 class="brand-title">${esc(settings.companyName)}</h2>
      <p class="brand-sub">${esc(settings.address)}</p>

      <div class="stat-grid">
        <div class="stat-card"><div class="stat-value" style="color:var(--fox-orange)">${money(stats.totalOutstanding, settings.currencySymbol)}</div><div class="stat-label">Outstanding</div></div>
        <div class="stat-card"><div class="stat-value" style="color:var(--fox-warning)">${stats.unpaidCount}</div><div class="stat-label">Unpaid Invoices</div></div>
        <div class="stat-card"><div class="stat-value" style="color:var(--fox-silver)">${stats.quotationCount}</div><div class="stat-label">Quotations</div></div>
        <div class="stat-card"><div class="stat-value" style="color:${stats.lowStockCount > 0 ? "var(--fox-error)" : "var(--fox-success)"}">${stats.lowStockCount}</div><div class="stat-label">Low Stock Items</div></div>
      </div>

      <div class="section-title">Quick Actions</div>
      <div class="action-grid">
        <button class="action-card" id="qa-quote">📝 New Quotation</button>
        <button class="action-card" id="qa-invoice">🧾 New Invoice</button>
      </div>

      <div class="section-title">Manage</div>
      <div class="menu-list">
        <button class="menu-row" data-nav="/quotations"><span class="dot">📝</span> Quotations</button>
        <button class="menu-row" data-nav="/invoices"><span class="dot">🧾</span> Invoices</button>
        <button class="menu-row" data-nav="/customers"><span class="dot">👥</span> Customers</button>
        <button class="menu-row" data-nav="/items"><span class="dot">📦</span> Inventory</button>
      </div>

      <p class="footer-note">Fox Motor Spares runs fully offline — all data stays on this device.</p>
    `;
    document.getElementById("settings-btn").addEventListener("click", () => navigate("/settings"));
    document.getElementById("qa-quote").addEventListener("click", () => navigate("/quotations/new"));
    document.getElementById("qa-invoice").addEventListener("click", () => navigate("/invoices/new"));
    app.querySelectorAll("[data-nav]").forEach((el) => el.addEventListener("click", () => navigate(el.getAttribute("data-nav"))));
  });

  // ------------------------------------------------------------------
  // Customers
  // ------------------------------------------------------------------
  route("/customers", async () => {
    setTopbar({ title: "Customers", showBack: true, showLogo: false });
    const customers = await Repo.listCustomers();
    renderListScreen({
      items: customers,
      emptyMsg: "No customers yet.",
      emptyAction: "Add Customer",
      onEmptyAction: () => navigate("/customers/new"),
      rowHtml: (c) => `
        <div class="title">${esc(c.name)}</div>
        ${c.phone ? `<div class="subtitle">${esc(c.phone)}</div>` : ""}
      `,
      onRowClick: (c) => navigate(`/customers/${c.id}`)
    });
    addFab(() => navigate("/customers/new"));
  });

  route("/customers/:id", async ({ id }) => {
    const customerId = Number(id) || 0;
    const existing = customerId ? await Repo.getCustomer(customerId) : null;
    setTopbar({ title: customerId ? "Edit Customer" : "New Customer", showBack: true, showLogo: false });

    let draft = existing ? { ...existing } : { name: "", phone: "", email: "", address: "", notes: "" };

    function renderForm() {
      app.innerHTML = `
        <div class="field"><label>Name *</label><input id="f-name" value="${esc(draft.name)}" /></div>
        <div class="field"><label>Phone</label><input id="f-phone" value="${esc(draft.phone)}" /></div>
        <div class="field"><label>Email</label><input id="f-email" value="${esc(draft.email)}" /></div>
        <div class="field"><label>Address</label><input id="f-address" value="${esc(draft.address)}" /></div>
        <div class="field"><label>Notes</label><textarea id="f-notes" rows="3">${esc(draft.notes)}</textarea></div>
        <button class="btn btn-block" id="save-btn" ${draft.name.trim() ? "" : "disabled"}>Save Customer</button>
        ${customerId ? `<button class="btn btn-block btn-danger" id="del-btn" style="margin-top:10px">Delete Customer</button>` : ""}
      `;
      ["name", "phone", "email", "address", "notes"].forEach((f) => {
        document.getElementById("f-" + f).addEventListener("input", (e) => {
          draft[f] = e.target.value;
          document.getElementById("save-btn").disabled = !draft.name.trim();
        });
      });
      document.getElementById("save-btn").addEventListener("click", async () => {
        if (!draft.name.trim()) return;
        await Repo.saveCustomer(draft);
        showToast("Customer saved");
        navigate("/customers");
      });
      const delBtn = document.getElementById("del-btn");
      if (delBtn) {
        delBtn.addEventListener("click", async () => {
          if (await confirmDialog("Delete Customer?", "This cannot be undone.")) {
            await Repo.deleteCustomer(customerId);
            navigate("/customers");
          }
        });
      }
    }
    renderForm();
  });

  // ------------------------------------------------------------------
  // Items / inventory
  // ------------------------------------------------------------------
  const CATEGORIES = ["ENGINE", "GEARBOX", "SPARE_PART", "ACCESSORY", "OTHER"];

  route("/items", async () => {
    setTopbar({ title: "Inventory", showBack: true, showLogo: false });
    const items = await Repo.listItems();
    renderListScreen({
      items,
      emptyMsg: "No items yet.",
      emptyAction: "Add Item",
      onEmptyAction: () => navigate("/items/new"),
      rowHtml: (it) => `
        <div>
          <div class="title">${esc(it.name)}</div>
          <div class="subtitle">${esc(it.category.replace("_", " "))}</div>
        </div>
        <div class="end-col">
          <div class="amount">${money(it.unitPrice)}</div>
          <span class="chip" style="background:${it.quantityInStock <= it.lowStockThreshold ? "#C6282822" : "#2E7D3222"};color:${it.quantityInStock <= it.lowStockThreshold ? "var(--fox-error)" : "var(--fox-success)"}">Stock: ${it.quantityInStock}</span>
        </div>
      `,
      splitRow: true,
      onRowClick: (it) => navigate(`/items/${it.id}`)
    });
    addFab(() => navigate("/items/new"));
  });

  route("/items/:id", async ({ id }) => {
    const itemId = Number(id) || 0;
    const existing = itemId ? await Repo.getItem(itemId) : null;
    setTopbar({ title: itemId ? "Edit Item" : "New Item", showBack: true, showLogo: false });

    let draft = existing ? { ...existing } : {
      name: "", category: "SPARE_PART", partNumber: "", unit: "each",
      unitPrice: 0, quantityInStock: 0, lowStockThreshold: 2, notes: ""
    };

    function renderForm() {
      app.innerHTML = `
        <div class="field"><label>Item Name *</label><input id="f-name" placeholder="e.g. Toyota 2TR Engine" value="${esc(draft.name)}" /></div>
        <div class="field"><label>Category</label>
          <select id="f-category">
            ${CATEGORIES.map((c) => `<option value="${c}" ${c === draft.category ? "selected" : ""}>${c.replace("_", " ")}</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>Part Number</label><input id="f-partNumber" value="${esc(draft.partNumber)}" /></div>
        <div class="field-row">
          <div class="field"><label>Unit Price</label><input type="number" step="0.01" id="f-unitPrice" value="${draft.unitPrice || ""}" /></div>
          <div class="field"><label>Stock Qty</label><input type="number" id="f-quantityInStock" value="${draft.quantityInStock || ""}" /></div>
        </div>
        <div class="field"><label>Unit (each, set, litre…)</label><input id="f-unit" value="${esc(draft.unit)}" /></div>
        <div class="field"><label>Low Stock Alert Threshold</label><input type="number" id="f-lowStockThreshold" value="${draft.lowStockThreshold || ""}" /></div>
        <div class="field"><label>Notes</label><textarea id="f-notes" rows="3">${esc(draft.notes)}</textarea></div>
        <button class="btn btn-block" id="save-btn" ${draft.name.trim() ? "" : "disabled"}>Save Item</button>
        ${itemId ? `<button class="btn btn-block btn-danger" id="del-btn" style="margin-top:10px">Delete Item</button>` : ""}
      `;
      document.getElementById("f-name").addEventListener("input", (e) => {
        draft.name = e.target.value;
        document.getElementById("save-btn").disabled = !draft.name.trim();
      });
      document.getElementById("f-category").addEventListener("change", (e) => { draft.category = e.target.value; });
      document.getElementById("f-partNumber").addEventListener("input", (e) => { draft.partNumber = e.target.value; });
      document.getElementById("f-unitPrice").addEventListener("input", (e) => { draft.unitPrice = parseFloat(e.target.value) || 0; });
      document.getElementById("f-quantityInStock").addEventListener("input", (e) => { draft.quantityInStock = parseInt(e.target.value) || 0; });
      document.getElementById("f-unit").addEventListener("input", (e) => { draft.unit = e.target.value; });
      document.getElementById("f-lowStockThreshold").addEventListener("input", (e) => { draft.lowStockThreshold = parseInt(e.target.value) || 0; });
      document.getElementById("f-notes").addEventListener("input", (e) => { draft.notes = e.target.value; });
      document.getElementById("save-btn").addEventListener("click", async () => {
        if (!draft.name.trim()) return;
        await Repo.saveItem(draft);
        showToast("Item saved");
        navigate("/items");
      });
      const delBtn = document.getElementById("del-btn");
      if (delBtn) {
        delBtn.addEventListener("click", async () => {
          if (await confirmDialog("Delete Item?", "This cannot be undone.")) {
            await Repo.deleteItem(itemId);
            navigate("/items");
          }
        });
      }
    }
    renderForm();
  });

  // ------------------------------------------------------------------
  // Shared list-screen renderer
  // ------------------------------------------------------------------
  function renderListScreen({ items, emptyMsg, emptyAction, onEmptyAction, rowHtml, onRowClick, splitRow }) {
    if (!items.length) {
      app.innerHTML = `<div class="empty-state">${esc(emptyMsg)}<br><button class="btn" id="empty-action">${esc(emptyAction)}</button></div>`;
      document.getElementById("empty-action").addEventListener("click", onEmptyAction);
      return;
    }
    app.innerHTML = `<div class="card" style="padding:0 16px">${items.map((it, i) => `
      <div class="list-row" data-idx="${i}" style="${splitRow ? "" : ""}">${rowHtml(it)}</div>
    `).join("")}</div>`;
    app.querySelectorAll(".list-row").forEach((el) => {
      el.addEventListener("click", () => onRowClick(items[Number(el.getAttribute("data-idx"))]));
    });
  }

  function addFab(onClick) {
    const fab = document.createElement("button");
    fab.className = "fab";
    fab.textContent = "+";
    fab.addEventListener("click", onClick);
    app.appendChild(fab);
  }

  // ------------------------------------------------------------------
  // Quotations
  // ------------------------------------------------------------------
  const QUOTE_STATUS_COLOR = { DRAFT: "var(--fox-silver)", SENT: "var(--fox-orange)", ACCEPTED: "var(--fox-success)", REJECTED: "var(--fox-error)", CONVERTED: "var(--fox-success)" };
  const INVOICE_STATUS_COLOR = { UNPAID: "var(--fox-warning)", PARTIALLY_PAID: "var(--fox-orange)", PAID: "var(--fox-success)", OVERDUE: "var(--fox-error)", CANCELLED: "var(--fox-silver)" };

  route("/quotations", async () => {
    setTopbar({ title: "Quotations", showBack: true, showLogo: false });
    const [rows, customers] = await Promise.all([Repo.listQuotations(), Repo.listCustomers()]);
    const nameById = Object.fromEntries(customers.map((c) => [c.id, c.name]));
    renderListScreen({
      items: rows,
      emptyMsg: "No quotations yet.",
      emptyAction: "New Quotation",
      onEmptyAction: () => navigate("/quotations/new"),
      rowHtml: (r) => `
        <div>
          <div class="title">${esc(r.quotation.quoteNumber)}</div>
          <div class="subtitle">${esc(nameById[r.quotation.customerId] || "Unknown Customer")}</div>
          <div class="subtitle">${fmtDate(r.quotation.dateCreated)}</div>
        </div>
        <div class="end-col">
          <div class="amount">${money(r.quotation.total)}</div>
          <span class="chip" style="background:${QUOTE_STATUS_COLOR[r.quotation.status]}22;color:${QUOTE_STATUS_COLOR[r.quotation.status]}">${r.quotation.status}</span>
        </div>
      `,
      onRowClick: (r) => navigate(`/quotations/${r.quotation.id}`)
    });
    addFab(() => navigate("/quotations/new"));
  });

  function lineItemEditorHtml(line, idx, inventoryItems) {
    return `
    <div class="line-item-card" data-line="${idx}">
      <div class="line-item-header">
        <div class="field">
          <label>Description</label>
          <input class="li-desc" value="${esc(line.description)}" />
        </div>
        <select class="li-pick" style="width:120px;height:44px;margin-top:18px;border-radius:10px;border:1.5px solid var(--border)">
          <option value="">From inventory…</option>
          ${inventoryItems.map((it) => `<option value="${it.id}">${esc(it.name)} · ${money(it.unitPrice)}</option>`).join("")}
        </select>
        <button class="icon-btn li-remove" style="margin-top:14px" aria-label="Remove">🗑️</button>
      </div>
      <div class="field-row">
        <div class="field"><label>Qty</label><input type="number" step="0.01" class="li-qty" value="${line.quantity || ""}" /></div>
        <div class="field"><label>Unit Price</label><input type="number" step="0.01" class="li-price" value="${line.unitPrice || ""}" /></div>
      </div>
      <div class="line-total">Line Total: ${money((line.quantity || 0) * (line.unitPrice || 0))}</div>
    </div>`;
  }

  function wireLineItemEditor(container, lines, inventoryItems, onChange) {
    container.querySelectorAll(".line-item-card").forEach((card) => {
      const idx = Number(card.getAttribute("data-line"));
      card.querySelector(".li-desc").addEventListener("input", (e) => { lines[idx].description = e.target.value; lines[idx].itemId = null; });
      card.querySelector(".li-qty").addEventListener("input", (e) => {
        lines[idx].quantity = parseFloat(e.target.value) || 0;
        card.querySelector(".line-total").textContent = "Line Total: " + money(lines[idx].quantity * (lines[idx].unitPrice || 0));
        onChange();
      });
      card.querySelector(".li-price").addEventListener("input", (e) => {
        lines[idx].unitPrice = parseFloat(e.target.value) || 0;
        card.querySelector(".line-total").textContent = "Line Total: " + money((lines[idx].quantity || 0) * lines[idx].unitPrice);
        onChange();
      });
      card.querySelector(".li-pick").addEventListener("change", (e) => {
        const item = inventoryItems.find((it) => String(it.id) === e.target.value);
        if (item) {
          lines[idx].description = item.name;
          lines[idx].unitPrice = item.unitPrice;
          lines[idx].itemId = item.id;
          card.querySelector(".li-desc").value = item.name;
          card.querySelector(".li-price").value = item.unitPrice;
          card.querySelector(".line-total").textContent = "Line Total: " + money((lines[idx].quantity || 0) * item.unitPrice);
          onChange();
        }
      });
      card.querySelector(".li-remove").addEventListener("click", () => {
        lines.splice(idx, 1);
        onChange(true);
      });
    });
  }

  route("/quotations/new", (p) => quotationEditScreen(0));
  route("/quotations/:id/edit", ({ id }) => quotationEditScreen(Number(id)));

  async function quotationEditScreen(quotationId) {
    setTopbar({ title: quotationId ? "Edit Quotation" : "New Quotation", showBack: true, showLogo: false });
    const [customers, inventoryItems, settings] = await Promise.all([Repo.listCustomers(), Repo.listItems(), loadSettings()]);
    CURRENCY = settings.currencySymbol;

    let quoteNumber, taxRatePercent = settings.defaultTaxRatePercent || 0, notes = "";
    let lines = [{ description: "", quantity: 1, unitPrice: 0, itemId: null }];
    const custState = { customerId: null, customerName: "" };

    if (quotationId) {
      const existing = await Repo.getQuotation(quotationId);
      if (existing) {
        quoteNumber = existing.quotation.quoteNumber;
        custState.customerId = existing.quotation.customerId;
        taxRatePercent = existing.quotation.taxRatePercent;
        notes = existing.quotation.notes;
        lines = existing.lineItems.length ? existing.lineItems.map((l) => ({ ...l })) : lines;
        const cust = await Repo.getCustomer(custState.customerId);
        custState.customerName = cust ? cust.name : "";
      }
    } else {
      quoteNumber = await Repo.nextQuoteNumber();
    }

    function totals() {
      return computeTotals(lines.map((l) => (l.quantity || 0) * (l.unitPrice || 0)), taxRatePercent);
    }

    function renderTotals() {
      const t = totals();
      document.getElementById("totals-box").innerHTML = `
        <div class="totals-row"><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
        ${taxRatePercent > 0 ? `<div class="totals-row"><span>Tax</span><span>${money(t.taxAmount)}</span></div>` : ""}
        <div class="totals-row emphasize"><span>Total</span><span>${money(t.total)}</span></div>
      `;
      document.getElementById("save-btn").disabled = !(custState.customerName.trim() && lines.some((l) => l.description.trim()));
    }

    function renderLines() {
      const box = document.getElementById("lines-box");
      box.innerHTML = lines.map((l, i) => lineItemEditorHtml(l, i, inventoryItems)).join("");
      wireLineItemEditor(box, lines, inventoryItems, (structural) => {
        if (structural) renderLines();
        renderTotals();
      });
    }

    app.innerHTML = `
      <p style="color:var(--fox-orange);font-weight:700">Quote #${esc(quoteNumber || "")}</p>
      ${customerPickerHtml("f-customer", custState.customerName)}

      <div class="section-title">Line Items</div>
      <div id="lines-box"></div>
      <button class="btn btn-outline btn-block" id="add-line-btn">+ Add Line</button>

      <div class="field" style="margin-top:16px"><label>Tax Rate (%)</label><input type="number" step="0.1" id="f-tax" value="${taxRatePercent || ""}" /></div>
      <div class="field"><label>Notes</label><textarea id="f-notes" rows="3">${esc(notes)}</textarea></div>

      <div class="card totals-card" id="totals-box"></div>

      <button class="btn btn-block" id="save-btn" style="margin-top:16px">Save Quotation</button>
    `;
    renderLines();
    renderTotals();
    wireCustomerPicker("f-customer", customers, custState, renderTotals);

    document.getElementById("f-tax").addEventListener("input", (e) => { taxRatePercent = parseFloat(e.target.value) || 0; renderTotals(); });
    document.getElementById("f-notes").addEventListener("input", (e) => { notes = e.target.value; });
    document.getElementById("add-line-btn").addEventListener("click", () => {
      lines.push({ description: "", quantity: 1, unitPrice: 0, itemId: null });
      renderLines();
      renderTotals();
    });
    document.getElementById("save-btn").addEventListener("click", async () => {
      const validLines = lines.filter((l) => l.description.trim() && l.quantity > 0)
        .map((l) => ({ ...l, lineTotal: l.quantity * l.unitPrice }));
      const clientName = custState.customerName.trim();
      if (!clientName || !validLines.length) return;
      // A picked existing customer keeps its id; a freshly-typed name is
      // matched to an existing customer or created on the fly.
      const customerId = custState.customerId || await Repo.findOrCreateCustomerByName(clientName);
      const t = computeTotals(validLines.map((l) => l.quantity * l.unitPrice), taxRatePercent);
      const quotation = {
        id: quotationId || undefined,
        quoteNumber,
        customerId,
        dateCreated: quotationId ? undefined : Date.now(),
        validUntil: Date.now() + (settings.quotationValidityDays || 14) * 86400000,
        status: "DRAFT",
        notes,
        taxRatePercent,
        subtotal: t.subtotal,
        taxAmount: t.taxAmount,
        total: t.total
      };
      if (quotationId) {
        const existing = await Repo.getQuotation(quotationId);
        quotation.dateCreated = existing.quotation.dateCreated;
        quotation.status = existing.quotation.status;
        quotation.convertedInvoiceId = existing.quotation.convertedInvoiceId;
      }
      const id = await Repo.saveQuotation(quotation, validLines);
      showToast("Quotation saved");
      navigate(`/quotations/${id}`);
    });
  }

  route("/quotations/:id", async ({ id }) => {
    const quotationId = Number(id);
    const [existing, settings] = await Promise.all([Repo.getQuotation(quotationId), loadSettings()]);
    if (!existing) return navigate("/quotations");
    const customer = await Repo.getCustomer(existing.quotation.customerId);
    CURRENCY = settings.currencySymbol;

    setTopbar({
      title: existing.quotation.quoteNumber, showBack: true, showLogo: false,
      actionsHtml: `
        <button class="icon-btn" id="share-btn" aria-label="Share PDF">📄</button>
        <button class="icon-btn" id="edit-btn" aria-label="Edit">✏️</button>
        <button class="icon-btn" id="del-btn" aria-label="Delete">🗑️</button>
      `
    });

    const q = existing.quotation;
    app.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <h2>${esc(customer ? customer.name : "Unknown Customer")}</h2>
          <p style="color:var(--fox-silver)">${fmtDate(q.dateCreated)}</p>
        </div>
        <span class="chip" style="background:${QUOTE_STATUS_COLOR[q.status]}22;color:${QUOTE_STATUS_COLOR[q.status]}">${q.status}</span>
      </div>

      <div class="section-title">Items</div>
      <div class="card">
        ${existing.lineItems.map((l) => `
          <div class="totals-row" style="align-items:flex-start">
            <div>
              <div>${esc(l.description)}</div>
              <div style="color:var(--fox-silver);font-size:13px">${fmtQty(l.quantity)} × ${money(l.unitPrice)}</div>
            </div>
            <div>${money(l.lineTotal)}</div>
          </div>
        `).join("<hr style='border:none;border-top:1px solid var(--border);margin:8px 0'>")}
      </div>

      <div class="card totals-card" style="margin-top:12px">
        <div class="totals-row"><span>Subtotal</span><span>${money(q.subtotal)}</span></div>
        ${q.taxRatePercent > 0 ? `<div class="totals-row"><span>Tax (${q.taxRatePercent}%)</span><span>${money(q.taxAmount)}</span></div>` : ""}
        <div class="totals-row emphasize"><span>Total</span><span>${money(q.total)}</span></div>
      </div>

      ${q.notes ? `<div class="section-title">Notes</div><p>${esc(q.notes)}</p>` : ""}

      <div class="section-title">Status</div>
      <div class="pill-select" id="status-pills">
        ${Object.keys(QUOTE_STATUS_COLOR).map((s) => `<button class="${s === q.status ? "active" : ""}" data-status="${s}">${s}</button>`).join("")}
      </div>

      ${q.status !== "CONVERTED" ? `<button class="btn btn-block" id="convert-btn">Convert to Invoice</button>` : `<p style="color:var(--fox-success)">This quotation has been converted to an invoice.</p>`}
    `;

    document.getElementById("edit-btn").addEventListener("click", () => navigate(`/quotations/${quotationId}/edit`));
    document.getElementById("del-btn").addEventListener("click", async () => {
      if (await confirmDialog("Delete Quotation?", "This cannot be undone.")) {
        await Repo.deleteQuotation(quotationId);
        navigate("/quotations");
      }
    });
    document.getElementById("share-btn").addEventListener("click", async () => {
      await window.FoxPdf.generateQuotationPdf(settings, customer, existing);
    });
    document.querySelectorAll("#status-pills button").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await Repo.updateQuotationStatus(quotationId, btn.getAttribute("data-status"));
        resolveRoute();
      });
    });
    const convertBtn = document.getElementById("convert-btn");
    if (convertBtn) {
      convertBtn.addEventListener("click", async () => {
        const invoiceId = await Repo.convertQuotationToInvoice(quotationId);
        showToast("Converted to invoice");
        navigate(`/invoices/${invoiceId}`);
      });
    }
  });

  // ------------------------------------------------------------------
  // Invoices
  // ------------------------------------------------------------------
  route("/invoices", async () => {
    setTopbar({ title: "Invoices", showBack: true, showLogo: false });
    const [rows, customers] = await Promise.all([Repo.listInvoices(), Repo.listCustomers()]);
    const nameById = Object.fromEntries(customers.map((c) => [c.id, c.name]));
    renderListScreen({
      items: rows,
      emptyMsg: "No invoices yet.",
      emptyAction: "New Invoice",
      onEmptyAction: () => navigate("/invoices/new"),
      rowHtml: (r) => `
        <div>
          <div class="title">${esc(r.invoice.invoiceNumber)}</div>
          <div class="subtitle">${esc(nameById[r.invoice.customerId] || "Unknown Customer")}</div>
          <div class="subtitle">${fmtDate(r.invoice.dateCreated)}</div>
        </div>
        <div class="end-col">
          <div class="amount">${money(r.invoice.total)}</div>
          <span class="chip" style="background:${INVOICE_STATUS_COLOR[r.invoice.status]}22;color:${INVOICE_STATUS_COLOR[r.invoice.status]}">${r.invoice.status.replace("_", " ")}</span>
        </div>
      `,
      onRowClick: (r) => navigate(`/invoices/${r.invoice.id}`)
    });
    addFab(() => navigate("/invoices/new"));
  });

  route("/invoices/new", () => invoiceEditScreen(0));
  route("/invoices/:id/edit", ({ id }) => invoiceEditScreen(Number(id)));

  async function invoiceEditScreen(invoiceId) {
    setTopbar({ title: invoiceId ? "Edit Invoice" : "New Invoice", showBack: true, showLogo: false });
    const [customers, inventoryItems, settings] = await Promise.all([Repo.listCustomers(), Repo.listItems(), loadSettings()]);
    CURRENCY = settings.currencySymbol;

    let invoiceNumber, taxRatePercent = settings.defaultTaxRatePercent || 0, notes = "";
    let existingStatus = "UNPAID", existingAmountPaid = 0;
    let lines = [{ description: "", quantity: 1, unitPrice: 0, itemId: null }];
    const custState = { customerId: null, customerName: "" };

    if (invoiceId) {
      const existing = await Repo.getInvoice(invoiceId);
      if (existing) {
        invoiceNumber = existing.invoice.invoiceNumber;
        custState.customerId = existing.invoice.customerId;
        taxRatePercent = existing.invoice.taxRatePercent;
        notes = existing.invoice.notes;
        existingStatus = existing.invoice.status;
        existingAmountPaid = existing.invoice.amountPaid;
        lines = existing.lineItems.length ? existing.lineItems.map((l) => ({ ...l })) : lines;
        const cust = await Repo.getCustomer(custState.customerId);
        custState.customerName = cust ? cust.name : "";
      }
    } else {
      invoiceNumber = await Repo.nextInvoiceNumber();
    }

    function totals() {
      return computeTotals(lines.map((l) => (l.quantity || 0) * (l.unitPrice || 0)), taxRatePercent);
    }
    function renderTotals() {
      const t = totals();
      document.getElementById("totals-box").innerHTML = `
        <div class="totals-row"><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
        ${taxRatePercent > 0 ? `<div class="totals-row"><span>Tax</span><span>${money(t.taxAmount)}</span></div>` : ""}
        <div class="totals-row emphasize"><span>Total</span><span>${money(t.total)}</span></div>
      `;
      document.getElementById("save-btn").disabled = !(custState.customerName.trim() && lines.some((l) => l.description.trim()));
    }
    function renderLines() {
      const box = document.getElementById("lines-box");
      box.innerHTML = lines.map((l, i) => lineItemEditorHtml(l, i, inventoryItems)).join("");
      wireLineItemEditor(box, lines, inventoryItems, (structural) => {
        if (structural) renderLines();
        renderTotals();
      });
    }

    app.innerHTML = `
      <p style="color:var(--fox-orange);font-weight:700">Invoice #${esc(invoiceNumber || "")}</p>
      ${customerPickerHtml("f-customer", custState.customerName)}

      <div class="section-title">Line Items</div>
      <div id="lines-box"></div>
      <button class="btn btn-outline btn-block" id="add-line-btn">+ Add Line</button>

      <div class="field" style="margin-top:16px"><label>Tax Rate (%)</label><input type="number" step="0.1" id="f-tax" value="${taxRatePercent || ""}" /></div>
      <div class="field"><label>Notes</label><textarea id="f-notes" rows="3">${esc(notes)}</textarea></div>

      <div class="card totals-card" id="totals-box"></div>

      <button class="btn btn-block" id="save-btn" style="margin-top:16px">Save Invoice</button>
    `;
    renderLines();
    renderTotals();
    wireCustomerPicker("f-customer", customers, custState, renderTotals);

    document.getElementById("f-tax").addEventListener("input", (e) => { taxRatePercent = parseFloat(e.target.value) || 0; renderTotals(); });
    document.getElementById("f-notes").addEventListener("input", (e) => { notes = e.target.value; });
    document.getElementById("add-line-btn").addEventListener("click", () => {
      lines.push({ description: "", quantity: 1, unitPrice: 0, itemId: null });
      renderLines();
      renderTotals();
    });
    document.getElementById("save-btn").addEventListener("click", async () => {
      const validLines = lines.filter((l) => l.description.trim() && l.quantity > 0)
        .map((l) => ({ ...l, lineTotal: l.quantity * l.unitPrice }));
      const clientName = custState.customerName.trim();
      if (!clientName || !validLines.length) return;
      const customerId = custState.customerId || await Repo.findOrCreateCustomerByName(clientName);
      const t = computeTotals(validLines.map((l) => l.quantity * l.unitPrice), taxRatePercent);
      const invoice = {
        id: invoiceId || undefined,
        invoiceNumber,
        customerId,
        dateCreated: invoiceId ? undefined : Date.now(),
        dueDate: Date.now() + (settings.invoiceDueDays || 7) * 86400000,
        status: existingStatus,
        notes,
        taxRatePercent,
        subtotal: t.subtotal,
        taxAmount: t.taxAmount,
        total: t.total,
        amountPaid: existingAmountPaid
      };
      if (invoiceId) {
        const existing = await Repo.getInvoice(invoiceId);
        invoice.dateCreated = existing.invoice.dateCreated;
        invoice.dueDate = existing.invoice.dueDate;
        invoice.quotationId = existing.invoice.quotationId;
      }
      const id = await Repo.saveInvoice(invoice, validLines);
      showToast("Invoice saved");
      navigate(`/invoices/${id}`);
    });
  }

  route("/invoices/:id", async ({ id }) => {
    const invoiceId = Number(id);
    const [existing, settings] = await Promise.all([Repo.getInvoice(invoiceId), loadSettings()]);
    if (!existing) return navigate("/invoices");
    const customer = await Repo.getCustomer(existing.invoice.customerId);
    CURRENCY = settings.currencySymbol;

    setTopbar({
      title: existing.invoice.invoiceNumber, showBack: true, showLogo: false,
      actionsHtml: `
        <button class="icon-btn" id="share-btn" aria-label="Share PDF">📄</button>
        <button class="icon-btn" id="edit-btn" aria-label="Edit">✏️</button>
        <button class="icon-btn" id="del-btn" aria-label="Delete">🗑️</button>
      `
    });

    const inv = existing.invoice;
    const balanceDue = inv.total - inv.amountPaid;

    app.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <h2>${esc(customer ? customer.name : "Unknown Customer")}</h2>
          <p style="color:var(--fox-silver)">${fmtDate(inv.dateCreated)}</p>
          <p style="color:var(--fox-silver)">Due ${fmtDate(inv.dueDate)}</p>
        </div>
        <span class="chip" style="background:${INVOICE_STATUS_COLOR[inv.status]}22;color:${INVOICE_STATUS_COLOR[inv.status]}">${inv.status.replace("_", " ")}</span>
      </div>

      <div class="section-title">Items</div>
      <div class="card">
        ${existing.lineItems.map((l) => `
          <div class="totals-row" style="align-items:flex-start">
            <div>
              <div>${esc(l.description)}</div>
              <div style="color:var(--fox-silver);font-size:13px">${fmtQty(l.quantity)} × ${money(l.unitPrice)}</div>
            </div>
            <div>${money(l.lineTotal)}</div>
          </div>
        `).join("<hr style='border:none;border-top:1px solid var(--border);margin:8px 0'>")}
      </div>

      <div class="card totals-card" style="margin-top:12px">
        <div class="totals-row"><span>Subtotal</span><span>${money(inv.subtotal)}</span></div>
        ${inv.taxRatePercent > 0 ? `<div class="totals-row"><span>Tax (${inv.taxRatePercent}%)</span><span>${money(inv.taxAmount)}</span></div>` : ""}
        <div class="totals-row emphasize"><span>Total</span><span>${money(inv.total)}</span></div>
        <div class="totals-row"><span>Amount Paid</span><span>${money(inv.amountPaid)}</span></div>
        <div class="totals-row emphasize"><span>Balance Due</span><span>${money(balanceDue)}</span></div>
      </div>

      ${inv.notes ? `<div class="section-title">Notes</div><p>${esc(inv.notes)}</p>` : ""}

      <div class="section-title">Status</div>
      <div class="pill-select" id="status-pills">
        ${Object.keys(INVOICE_STATUS_COLOR).map((s) => `<button class="${s === inv.status ? "active" : ""}" data-status="${s}">${s.replace("_", " ")}</button>`).join("")}
      </div>

      ${balanceDue > 0 ? `<button class="btn btn-block" id="pay-btn">Record Payment</button>` : `<p style="color:var(--fox-success)">Invoice fully paid.</p>`}
    `;

    document.getElementById("edit-btn").addEventListener("click", () => navigate(`/invoices/${invoiceId}/edit`));
    document.getElementById("del-btn").addEventListener("click", async () => {
      if (await confirmDialog("Delete Invoice?", "This cannot be undone.")) {
        await Repo.deleteInvoice(invoiceId);
        navigate("/invoices");
      }
    });
    document.getElementById("share-btn").addEventListener("click", async () => {
      await window.FoxPdf.generateInvoicePdf(settings, customer, existing);
    });
    document.querySelectorAll("#status-pills button").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await Repo.updateInvoiceStatus(invoiceId, btn.getAttribute("data-status"));
        resolveRoute();
      });
    });
    const payBtn = document.getElementById("pay-btn");
    if (payBtn) {
      payBtn.addEventListener("click", async () => {
        const amount = await paymentDialog(balanceDue);
        if (amount && amount > 0) {
          await Repo.recordPayment(invoiceId, amount);
          resolveRoute();
        }
      });
    }
  });

  // ------------------------------------------------------------------
  // Settings
  // ------------------------------------------------------------------
  route("/settings", async () => {
    setTopbar({ title: "Company Settings", showBack: true, showLogo: false });
    let draft = await loadSettings();

    function renderForm() {
      app.innerHTML = `
        <div style="text-align:center;margin-bottom:6px">
          <img id="logo-preview" src="${draft.logoDataUrl || "images/logo.png"}" style="height:56px;max-width:240px;object-fit:contain" />
        </div>
        <div class="field">
          <label>Logo</label>
          <input type="file" id="f-logo" accept="image/png,image/jpeg,image/webp" />
          ${draft.logoDataUrl ? `<button class="btn btn-secondary btn-small" id="logo-remove" style="margin-top:8px">Remove custom logo</button>` : ""}
        </div>

        <div class="section-title">Company Profile</div>
        <div class="field"><label>Company Name</label><input id="f-companyName" value="${esc(draft.companyName)}" /></div>
        <div class="field"><label>Phone</label><input id="f-phone" value="${esc(draft.phone)}" /></div>
        <div class="field"><label>Email</label><input id="f-email" value="${esc(draft.email)}" /></div>
        <div class="field"><label>Address</label><input id="f-address" value="${esc(draft.address)}" /></div>
        <div class="field"><label>Currency Symbol</label><input id="f-currencySymbol" value="${esc(draft.currencySymbol)}" /></div>
        <div class="field"><label>Default Tax Rate (%)</label><input type="number" step="0.1" id="f-defaultTaxRatePercent" value="${draft.defaultTaxRatePercent || ""}" /></div>
        <div class="field-row">
          <div class="field"><label>Quote Valid (days)</label><input type="number" id="f-quotationValidityDays" value="${draft.quotationValidityDays || ""}" /></div>
          <div class="field"><label>Invoice Due (days)</label><input type="number" id="f-invoiceDueDays" value="${draft.invoiceDueDays || ""}" /></div>
        </div>

        <div class="section-title">Bank / Payment Details</div>
        <p style="color:var(--fox-silver);font-size:13px;margin-bottom:10px">Shown on quotation and invoice PDFs when filled in — leave blank to hide.</p>
        <div class="field"><label>Bank Name</label><input id="f-bankName" value="${esc(draft.bankName)}" /></div>
        <div class="field"><label>Account Name</label><input id="f-accountName" value="${esc(draft.accountName)}" /></div>
        <div class="field-row">
          <div class="field"><label>Account Number</label><input id="f-accountNumber" value="${esc(draft.accountNumber)}" /></div>
          <div class="field"><label>Branch</label><input id="f-branchName" value="${esc(draft.branchName)}" /></div>
        </div>

        <div class="section-title">Terms & Conditions</div>
        <div class="field">
          <label>Shown at the bottom of every quotation/invoice PDF</label>
          <textarea id="f-terms" rows="3" placeholder="e.g. 30-day warranty on parts. Payment due on collection unless otherwise agreed.">${esc(draft.terms)}</textarea>
        </div>

        <button class="btn btn-block" id="save-btn" style="margin-top:8px">Save Settings</button>
        <p class="footer-note">Fox Motor Spares runs fully offline — all data stays on this device.</p>
      `;

      const textFields = [
        "companyName", "phone", "email", "address", "currencySymbol",
        "bankName", "accountName", "accountNumber", "branchName", "terms"
      ];
      textFields.forEach((f) => document.getElementById("f-" + f).addEventListener("input", (e) => { draft[f] = e.target.value; }));
      document.getElementById("f-defaultTaxRatePercent").addEventListener("input", (e) => { draft.defaultTaxRatePercent = parseFloat(e.target.value) || 0; });
      document.getElementById("f-quotationValidityDays").addEventListener("input", (e) => { draft.quotationValidityDays = parseInt(e.target.value) || 0; });
      document.getElementById("f-invoiceDueDays").addEventListener("input", (e) => { draft.invoiceDueDays = parseInt(e.target.value) || 0; });

      document.getElementById("f-logo").addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          draft.logoDataUrl = reader.result;
          renderForm();
        };
        reader.readAsDataURL(file);
      });
      const logoRemoveBtn = document.getElementById("logo-remove");
      if (logoRemoveBtn) {
        logoRemoveBtn.addEventListener("click", () => {
          draft.logoDataUrl = null;
          renderForm();
        });
      }

      document.getElementById("save-btn").addEventListener("click", async () => {
        await Repo.saveSettings(draft);
        applyLogo(draft);
        showToast("Settings saved");
      });
    }
    renderForm();
  });

  // ------------------------------------------------------------------
  // Service worker + install prompt
  // ------------------------------------------------------------------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("service-worker.js").catch((err) => console.warn("SW registration failed", err));
    });
  }

  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    document.getElementById("install-banner").hidden = false;
  });
  document.getElementById("install-btn").addEventListener("click", async () => {
    document.getElementById("install-banner").hidden = true;
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
    }
  });
  document.getElementById("install-dismiss").addEventListener("click", () => {
    document.getElementById("install-banner").hidden = true;
  });
  window.addEventListener("appinstalled", () => {
    document.getElementById("install-banner").hidden = true;
  });

  // ------------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------------
  resolveRoute();
})();
