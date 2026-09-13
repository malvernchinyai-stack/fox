// Fox Motor Spares — offline data layer (IndexedDB).
// Mirrors the schema of the native app: companySettings, customers, items,
// quotations(+line items), invoices(+line items). Everything here is local
// to the device; nothing is ever sent over the network.

const DB_NAME = "fox-motor-spares";
const DB_VERSION = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains("companySettings")) {
        db.createObjectStore("companySettings", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("customers")) {
        const store = db.createObjectStore("customers", { keyPath: "id", autoIncrement: true });
        store.createIndex("byName", "name", { unique: false });
      }
      if (!db.objectStoreNames.contains("items")) {
        const store = db.createObjectStore("items", { keyPath: "id", autoIncrement: true });
        store.createIndex("byName", "name", { unique: false });
      }
      if (!db.objectStoreNames.contains("quotations")) {
        db.createObjectStore("quotations", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("quotationLineItems")) {
        const store = db.createObjectStore("quotationLineItems", { keyPath: "id", autoIncrement: true });
        store.createIndex("byQuotationId", "quotationId", { unique: false });
      }
      if (!db.objectStoreNames.contains("invoices")) {
        db.createObjectStore("invoices", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("invoiceLineItems")) {
        const store = db.createObjectStore("invoiceLineItems", { keyPath: "id", autoIncrement: true });
        store.createIndex("byInvoiceId", "invoiceId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise = null;
function getDb() {
  if (!dbPromise) dbPromise = openDb();
  return dbPromise;
}

function tx(storeNames, mode) {
  return getDb().then((db) => db.transaction(storeNames, mode));
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getAll(storeName) {
  return tx([storeName], "readonly").then(
    (t) => reqToPromise(t.objectStore(storeName).getAll())
  );
}

function getById(storeName, id) {
  return tx([storeName], "readonly").then(
    (t) => reqToPromise(t.objectStore(storeName).get(id))
  );
}

function put(storeName, value) {
  return tx([storeName], "readwrite").then(
    (t) => reqToPromise(t.objectStore(storeName).put(value))
  );
}

function remove(storeName, id) {
  return tx([storeName], "readwrite").then(
    (t) => reqToPromise(t.objectStore(storeName).delete(id))
  );
}

function getByIndex(storeName, indexName, value) {
  return tx([storeName], "readonly").then((t) =>
    reqToPromise(t.objectStore(storeName).index(indexName).getAll(value))
  );
}

function clearByIndex(storeName, indexName, value) {
  return tx([storeName], "readwrite").then(
    (t) =>
      new Promise((resolve, reject) => {
        const idx = t.objectStore(storeName).index(indexName);
        const cursorReq = idx.openCursor(IDBKeyRange.only(value));
        cursorReq.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            cursor.delete();
            cursor.continue();
          } else {
            resolve();
          }
        };
        cursorReq.onerror = () => reject(cursorReq.error);
      })
  );
}

// ---------------------------------------------------------------------
// Repository — business logic mirroring the native app's FoxRepository.
// ---------------------------------------------------------------------

const DEFAULT_SETTINGS = {
  id: 1,
  companyName: "Fox Motor Spares",
  phone: "0773776238",
  address: "17045 Calton Road, Granite Side, Harare",
  email: "",
  currencySymbol: "US$",
  defaultTaxRatePercent: 0,
  quotationValidityDays: 14,
  invoiceDueDays: 7,
  // Branding / payment details — all optional, shown on PDFs when filled in.
  logoDataUrl: null,
  bankName: "",
  accountName: "",
  accountNumber: "",
  branchName: "",
  terms: ""
};

const Repo = {
  // ---- Company settings ----
  async getSettings() {
    const existing = await getById("companySettings", 1);
    // Merge over the defaults so a settings record saved before a new field
    // (e.g. bankName) existed still comes back with a sensible value for it.
    if (existing) return { ...DEFAULT_SETTINGS, ...existing };
    await put("companySettings", DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  },
  async saveSettings(settings) {
    await put("companySettings", { ...settings, id: 1 });
  },

  // ---- Customers ----
  listCustomers() {
    return getAll("customers").then((rows) => rows.sort((a, b) => a.name.localeCompare(b.name)));
  },
  getCustomer(id) {
    return getById("customers", id);
  },
  async saveCustomer(customer) {
    if (!customer.id) delete customer.id;
    const id = await put("customers", customer);
    return id;
  },
  deleteCustomer(id) {
    return remove("customers", id);
  },
  // Used by the quotation/invoice editors so a client's name can be typed
  // directly instead of requiring a trip to the Customers screen first:
  // matches an existing customer by name (case-insensitive), or creates a
  // bare-bones one on the fly.
  async findOrCreateCustomerByName(name) {
    const trimmed = (name || "").trim();
    if (!trimmed) return null;
    const all = await getAll("customers");
    const match = all.find((c) => (c.name || "").trim().toLowerCase() === trimmed.toLowerCase());
    if (match) return match.id;
    return put("customers", { name: trimmed, phone: "", email: "", address: "", notes: "" });
  },

  // ---- Items / inventory ----
  listItems() {
    return getAll("items").then((rows) => rows.sort((a, b) => a.name.localeCompare(b.name)));
  },
  getItem(id) {
    return getById("items", id);
  },
  async saveItem(item) {
    if (!item.id) delete item.id;
    const id = await put("items", item);
    return id;
  },
  deleteItem(id) {
    return remove("items", id);
  },
  async adjustStock(itemId, deltaQty) {
    const item = await getById("items", itemId);
    if (!item) return;
    item.quantityInStock = (item.quantityInStock || 0) + deltaQty;
    await put("items", item);
  },

  // ---- Quotations ----
  async listQuotations() {
    const quotations = await getAll("quotations");
    quotations.sort((a, b) => b.dateCreated - a.dateCreated);
    const withLines = await Promise.all(
      quotations.map(async (q) => ({ quotation: q, lineItems: await getByIndex("quotationLineItems", "byQuotationId", q.id) }))
    );
    return withLines;
  },
  async getQuotation(id) {
    const quotation = await getById("quotations", id);
    if (!quotation) return null;
    const lineItems = (await getByIndex("quotationLineItems", "byQuotationId", id)).sort((a, b) => a.sortOrder - b.sortOrder);
    return { quotation, lineItems };
  },
  async nextQuoteNumber() {
    const all = await getAll("quotations");
    return "QT-" + String(all.length + 1).padStart(4, "0");
  },
  async saveQuotation(quotation, lineItems) {
    let id = quotation.id;
    if (!id) {
      delete quotation.id;
      id = await put("quotations", quotation);
    } else {
      await put("quotations", quotation);
      await clearByIndex("quotationLineItems", "byQuotationId", id);
    }
    let order = 0;
    for (const line of lineItems) {
      const copy = { ...line, quotationId: id, sortOrder: order++ };
      delete copy.id;
      await put("quotationLineItems", copy);
    }
    return id;
  },
  async deleteQuotation(id) {
    await clearByIndex("quotationLineItems", "byQuotationId", id);
    await remove("quotations", id);
  },
  async convertQuotationToInvoice(quotationId) {
    const withLines = await Repo.getQuotation(quotationId);
    if (!withLines) return null;
    const invoiceNumber = await Repo.nextInvoiceNumber();
    const settings = await Repo.getSettings();
    const dueDate = Date.now() + settings.invoiceDueDays * 24 * 60 * 60 * 1000;

    const invoice = {
      invoiceNumber,
      customerId: withLines.quotation.customerId,
      quotationId,
      dateCreated: Date.now(),
      dueDate,
      status: "UNPAID",
      notes: withLines.quotation.notes,
      taxRatePercent: withLines.quotation.taxRatePercent,
      subtotal: withLines.quotation.subtotal,
      taxAmount: withLines.quotation.taxAmount,
      total: withLines.quotation.total,
      amountPaid: 0
    };
    const invoiceLineItems = withLines.lineItems.map((l) => ({
      itemId: l.itemId || null,
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      lineTotal: l.lineTotal
    }));
    const invoiceId = await Repo.saveInvoice(invoice, invoiceLineItems);

    for (const line of invoiceLineItems) {
      if (line.itemId) await Repo.adjustStock(line.itemId, -line.quantity);
    }

    withLines.quotation.status = "CONVERTED";
    withLines.quotation.convertedInvoiceId = invoiceId;
    await put("quotations", withLines.quotation);

    return invoiceId;
  },

  // ---- Invoices ----
  async listInvoices() {
    const invoices = await getAll("invoices");
    invoices.sort((a, b) => b.dateCreated - a.dateCreated);
    const withLines = await Promise.all(
      invoices.map(async (i) => ({ invoice: i, lineItems: await getByIndex("invoiceLineItems", "byInvoiceId", i.id) }))
    );
    return withLines;
  },
  async getInvoice(id) {
    const invoice = await getById("invoices", id);
    if (!invoice) return null;
    const lineItems = (await getByIndex("invoiceLineItems", "byInvoiceId", id)).sort((a, b) => a.sortOrder - b.sortOrder);
    return { invoice, lineItems };
  },
  async nextInvoiceNumber() {
    const all = await getAll("invoices");
    return "INV-" + String(all.length + 1).padStart(4, "0");
  },
  async saveInvoice(invoice, lineItems) {
    let id = invoice.id;
    if (!id) {
      delete invoice.id;
      if (invoice.dateCreated === undefined) invoice.dateCreated = Date.now();
      id = await put("invoices", invoice);
    } else {
      await put("invoices", invoice);
      await clearByIndex("invoiceLineItems", "byInvoiceId", id);
    }
    let order = 0;
    for (const line of lineItems) {
      const copy = { ...line, invoiceId: id, sortOrder: order++ };
      delete copy.id;
      await put("invoiceLineItems", copy);
    }
    return id;
  },
  async deleteInvoice(id) {
    await clearByIndex("invoiceLineItems", "byInvoiceId", id);
    await remove("invoices", id);
  },
  async recordPayment(invoiceId, amount) {
    const invoice = await getById("invoices", invoiceId);
    if (!invoice || amount <= 0) return;
    const newPaid = Math.min(invoice.amountPaid + amount, invoice.total);
    invoice.amountPaid = newPaid;
    invoice.status = newPaid >= invoice.total ? "PAID" : newPaid > 0 ? "PARTIALLY_PAID" : invoice.status;
    await put("invoices", invoice);
  },
  async updateInvoiceStatus(invoiceId, status) {
    const invoice = await getById("invoices", invoiceId);
    if (!invoice) return;
    invoice.status = status;
    await put("invoices", invoice);
  },
  async updateQuotationStatus(quotationId, status) {
    const quotation = await getById("quotations", quotationId);
    if (!quotation) return;
    quotation.status = status;
    await put("quotations", quotation);
  },

  // ---- Dashboard aggregates ----
  async dashboardStats() {
    const [quotations, invoices, items] = await Promise.all([getAll("quotations"), getAll("invoices"), getAll("items")]);
    const totalOutstanding = invoices
      .filter((i) => i.status !== "CANCELLED")
      .reduce((sum, i) => sum + (i.total - i.amountPaid), 0);
    const unpaidCount = invoices.filter((i) => ["UNPAID", "PARTIALLY_PAID", "OVERDUE"].includes(i.status)).length;
    const lowStockCount = items.filter((it) => it.quantityInStock <= it.lowStockThreshold).length;
    return {
      quotationCount: quotations.length,
      invoiceCount: invoices.length,
      unpaidCount,
      totalOutstanding,
      lowStockCount
    };
  }
};

function computeTotals(lineTotals, taxRatePercent) {
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);
  const taxAmount = subtotal * ((taxRatePercent || 0) / 100);
  return { subtotal, taxAmount, total: subtotal + taxAmount };
}

window.FoxDb = { Repo, computeTotals };
