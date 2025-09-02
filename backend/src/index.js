import express from 'express';
import cors from 'cors';

// Import the Firestore client from our Firebase initializer. The
// initializeApp call and credential setup are handled in this module.
import db from './firebase.js';

// Predefined list of card machines and their rates. In a real
// application this data would come from a configuration or database. The
// rate represents the fee percentage charged by the acquirer for
// credit/debit transactions. We pick the highest rate when calculating
// suggested sale prices.
const cardMachines = [
  { name: 'Cielo', rate: 0.03 },
  { name: 'Stone', rate: 0.029 },
  { name: 'PagSeguro', rate: 0.034 }
];

// ---------- AI Helper Functions (stubs) ----------
// These functions generate simple suggestions based on CNAE and company size.
// In a real implementation you might call an external AI service. The
// suggestions below are provided to mirror behaviour of the previous MVP.
function generateCNAESuggestions(cnae) {
  const suggestions = [];
  if (!cnae) return suggestions;
  const normalized = cnae.replace(/\D/g, '');
  if (normalized.startsWith('4711')) {
    suggestions.push({
      title: 'Configuração para Varejo',
      description: 'Ative controle de estoque detalhado e PDV com múltiplas formas de pagamento.'
    });
  }
  if (normalized.startsWith('5611')) {
    suggestions.push({
      title: 'Configuração para Restaurante',
      description: 'Inclua módulo de mesas, comandas e integração com cozinha.'
    });
  }
  // Generic suggestion
  suggestions.push({
    title: 'Soluções para Pequenos Negócios',
    description: 'Comece com o plano básico e ative apenas os módulos essenciais.'
  });
  return suggestions;
}

function generateSizeBasedSuggestions(size) {
  const suggestions = [];
  if (size === 'micro' || size === 'pequeno' || size === 'Pequeno') {
    suggestions.push({
      title: 'Solução Simples',
      description: 'Use apenas os módulos de PDV, estoque e financeiro para agilizar a operação.'
    });
  } else {
    suggestions.push({
      title: 'Solução Completa',
      description: 'Ative todos os módulos de produção e relatórios avançados.'
    });
  }
  return suggestions;
}

const app = express();
const PORT = process.env.PORT || 4000;
app.use(cors());
app.use(express.json());

/**
 * Normalize a CNPJ string by removing any non‑digit characters. This
 * helper ensures that CNPJs are stored and queried in a consistent
 * numeric format across the database.
 */
function normalizeCnpj(cnpj) {
  return (cnpj || '').replace(/\D/g, '');
}

/**
 * ======== Company Registration ========
 */
// Create a new company record. Data is stored in the `companies`
// collection. Firestore automatically assigns a unique ID. We store
// normalized CNPJ so it can be queried reliably. Additional fields
// (address, city, state, cnae) may be provided by the client.
app.post('/api/company', async (req, res) => {
  const { name, cnpj, email, address = null, city = null, state = null, cnae = null } = req.body;
  if (!name || !cnpj) return res.status(400).json({ error: 'Name and CNPJ are required' });
  try {
    const normalized = normalizeCnpj(cnpj);
    const docRef = await db.collection('companies').add({
      name,
      cnpj: normalized,
      email: email || null,
      address,
      city,
      state,
      cnae
    });
    res.json({ id: docRef.id, name, cnpj: normalized, email, address, city, state, cnae });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create company' });
  }
});

// Get company by CNPJ to auto‑populate the registration form. We first
// look up the company in Firestore; if not found and the
// ENABLE_CNPJ_LOOKUP environment variable is set, we call the
// BrasilAPI service. Otherwise we return a mock payload. This keeps
// parity with the SQLite version but eliminates the need for local
// database lookups.
app.get('/api/cnpj/:cnpj', async (req, res) => {
  const { cnpj } = req.params;
  const normalized = normalizeCnpj(cnpj);
  try {
    const snapshot = await db
      .collection('companies')
      .where('cnpj', '==', normalized)
      .limit(1)
      .get();
    if (!snapshot.empty) {
      const doc = snapshot.docs[0];
      const data = doc.data();
      res.json({
        name: data.name,
        cnpj: data.cnpj,
        email: data.email || '',
        address: data.address || '',
        city: data.city || '',
        state: data.state || '',
        cnae: data.cnae || ''
      });
      return;
    }
  } catch (err) {
    console.error('Error fetching company by CNPJ', err);
  }
  // If configured, attempt an external lookup from BrasilAPI
  if (process.env.ENABLE_CNPJ_LOOKUP === 'true') {
    try {
      const url = `https://brasilapi.com.br/api/cnpj/v1/${normalized}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('CNPJ lookup failed');
      const data = await response.json();
      res.json({
        name: data.razao_social,
        cnpj: normalized,
        email: '',
        address: `${data.logradouro}, ${data.numero || ''}`,
        city: data.municipio,
        state: data.uf,
        cnae: data.cnae_fiscal
      });
      return;
    } catch (err) {
      console.error('Error fetching CNPJ from BrasilAPI', err);
    }
  }
  // Fallback: return a mock company to simulate the auto‑complete
  res.json({
    name: 'Empresa Exemplo',
    cnpj: normalized,
    email: '',
    address: 'Rua Exemplo, 123',
    city: 'Ribeirão Preto',
    state: 'SP',
    cnae: '47.11-3-01'
  });
});

// Intelligent company registration that records AI analysis details. We
// create the company first, then write a document to the
// `company_ai_analysis` collection containing the AI metadata.
app.post('/api/company/register-intelligent', async (req, res) => {
  const {
    name,
    cnpj,
    email,
    address = null,
    city = null,
    state = null,
    cnae = null,
    extractedData = null,
    appliedSuggestions = null,
    confidenceLevel = null
  } = req.body;
  if (!name || !cnpj) return res.status(400).json({ error: 'Name and CNPJ are required' });
  try {
    const normalized = normalizeCnpj(cnpj);
    const companyRef = await db.collection('companies').add({
      name,
      cnpj: normalized,
      email: email || null,
      address,
      city,
      state,
      cnae
    });
    const companyId = companyRef.id;
    await db.collection('company_ai_analysis').add({
      companyId,
      analysisDate: new Date().toISOString(),
      extractedData: extractedData || {},
      appliedSuggestions: appliedSuggestions || {},
      confidenceLevel: confidenceLevel != null ? parseFloat(confidenceLevel) : null
    });
    res.json({ id: companyId, name, cnpj: normalized, email, address, city, state, cnae });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create company via intelligent registration' });
  }
});

/**
 * ======== AI Integration (Stubbed) ========
 * These endpoints simulate intelligent assistance for company and product
 * registration. They do not call any external AI service but provide
 * suggestions based on CNAE and company size. If you wish to integrate
 * an actual AI service, replace the logic inside these handlers.
 */

// Analyze company data and generate suggestions
app.post('/api/ai/analyze-company', async (req, res) => {
  const { cnpj, email, name, address, city, state, cnae, porte } = req.body;
  // Generate suggestions based on CNAE and company size
  const suggestions = [
    ...generateCNAESuggestions(cnae),
    ...generateSizeBasedSuggestions(porte || 'pequeno')
  ];
  // Echo back the data to allow the front‑end to prefill fields
  res.json({
    cnpj: normalizeCnpj(cnpj || ''),
    email: email || '',
    name: name || '',
    address: address || '',
    city: city || '',
    state: state || '',
    cnae: cnae || '',
    porte: porte || 'pequeno',
    suggestions
  });
});

// Process a business document (e.g. a PDF or image) and extract data
// This stub simply returns a static example; replace with OCR logic if needed.
app.post('/api/ai/process-business-document', async (req, res) => {
  // In a real implementation you would parse the uploaded file. Here we
  // return a hardcoded example to keep the API compatible with the front‑end.
  const extractedData = {
    name: 'Empresa Exemplo',
    cnpj: '54815134000190',
    address: 'Rua Exemplo, 123',
    city: 'Ribeirão Preto',
    state: 'SP',
    cnae: '47.11-3-01',
    porte: 'Pequeno'
  };
  const suggestions = [
    ...generateCNAESuggestions(extractedData.cnae),
    ...generateSizeBasedSuggestions(extractedData.porte)
  ];
  res.json({ extractedData, suggestions });
});

// Recognize product from image (stubbed). Returns a dummy suggestion.
app.post('/api/products/recognize', async (req, res) => {
  // The front‑end expects a response with a name and category suggestion
  res.json({
    name: 'Produto Desconhecido',
    category: 'Indefinida'
  });
});

/**
 * ======== Authentication ========
 */
// Register a new user linked to a company. Users are stored in the
// `users` collection. The `companyId` must reference an existing
// company document. The `confirmed` field is stored as a boolean.
app.post('/api/auth/register', async (req, res) => {
  const { companyId, name, email, role } = req.body;
  if (!companyId || !name || !email) return res.status(400).json({ error: 'Missing required fields' });
  try {
    // Ensure the company exists
    const companyRef = await db.collection('companies').doc(companyId).get();
    if (!companyRef.exists) return res.status(404).json({ error: 'Company not found' });
    const userRef = await db.collection('users').add({
      companyId,
      name,
      email,
      role: role || 'cashier',
      confirmed: true
    });
    res.json({ id: userRef.id, companyId, name, email, role: role || 'cashier' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// User login by CNPJ and email. We look up the company by normalized
// CNPJ and then search for the user within that company. If both are
// found, we return their details. Otherwise, appropriate 404 errors
// are returned.
app.post('/api/auth/login', async (req, res) => {
  const { cnpj, email } = req.body;
  if (!cnpj || !email) return res.status(400).json({ error: 'Missing login fields' });
  try {
    const normalized = normalizeCnpj(cnpj);
    const companySnapshot = await db
      .collection('companies')
      .where('cnpj', '==', normalized)
      .limit(1)
      .get();
    if (companySnapshot.empty) return res.status(404).json({ error: 'Company not found' });
    const companyDoc = companySnapshot.docs[0];
    const company = { id: companyDoc.id, ...companyDoc.data() };
    const userSnapshot = await db
      .collection('users')
      .where('companyId', '==', company.id)
      .where('email', '==', email)
      .limit(1)
      .get();
    if (userSnapshot.empty) return res.status(404).json({ error: 'User not found' });
    const userDoc = userSnapshot.docs[0];
    const user = { id: userDoc.id, ...userDoc.data() };
    res.json({ company, user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to login' });
  }
});

// List all users for a company. Returns an array of user objects.
app.get('/api/users', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db.collection('users').where('companyId', '==', companyId).get();
    const users = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

/**
 * ======== Products ========
 */
// List products for a company
app.get('/api/products', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db.collection('products').where('companyId', '==', companyId).get();
    const products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(products);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// Create a product
app.post('/api/products', async (req, res) => {
  const {
    companyId,
    sku,
    name,
    price,
    stock,
    cost,
    is_fractional,
    margin,
    card_machine
  } = req.body;
  if (!companyId || !sku || !name) return res.status(400).json({ error: 'Missing required fields' });
  try {
    const docRef = await db.collection('products').add({
      companyId,
      sku,
      name,
      price: price != null ? parseFloat(price) : null,
      stock: stock != null ? parseFloat(stock) : 0,
      cost: cost != null ? parseFloat(cost) : null,
      isFractional: !!is_fractional,
      margin: margin != null ? parseFloat(margin) : null,
      cardMachine: card_machine || null
    });
    res.json({ id: docRef.id, companyId, sku, name, price, stock, cost, is_fractional, margin, card_machine });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

// Update a product
app.put('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  const {
    sku,
    name,
    price,
    stock,
    cost,
    is_fractional,
    margin,
    card_machine
  } = req.body;
  try {
    await db.collection('products').doc(id).update({
      sku,
      name,
      price: price != null ? parseFloat(price) : null,
      stock: stock != null ? parseFloat(stock) : null,
      cost: cost != null ? parseFloat(cost) : null,
      isFractional: !!is_fractional,
      margin: margin != null ? parseFloat(margin) : null,
      cardMachine: card_machine || null
    });
    res.json({ id, sku, name, price, stock, cost, is_fractional, margin, card_machine });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

// Delete a product
app.delete('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.collection('products').doc(id).delete();
    res.json({ id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

/**
 * ======== Suppliers ========
 */
// List suppliers
app.get('/api/suppliers', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db.collection('suppliers').where('companyId', '==', companyId).get();
    const suppliers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(suppliers);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch suppliers' });
  }
});

// Create supplier
app.post('/api/suppliers', async (req, res) => {
  const { companyId, name, cnpj, email, phone } = req.body;
  if (!companyId || !name) return res.status(400).json({ error: 'Missing required fields' });
  try {
    const docRef = await db.collection('suppliers').add({
      companyId,
      name,
      cnpj: cnpj ? normalizeCnpj(cnpj) : null,
      email: email || null,
      phone: phone || null
    });
    res.json({ id: docRef.id, companyId, name, cnpj, email, phone });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create supplier' });
  }
});

/**
 * ======== Customers ========
 */
// List customers
app.get('/api/customers', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db.collection('customers').where('companyId', '==', companyId).get();
    const customers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(customers);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
});

// Create customer
app.post('/api/customers', async (req, res) => {
  const { companyId, name, document, email, phone } = req.body;
  if (!companyId || !name) return res.status(400).json({ error: 'Missing required fields' });
  try {
    const docRef = await db.collection('customers').add({
      companyId,
      name,
      document: document || null,
      email: email || null,
      phone: phone || null
    });
    res.json({ id: docRef.id, companyId, name, document, email, phone });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create customer' });
  }
});

/**
 * ======== Accounts Payable ========
 */
// List accounts payable
app.get('/api/accounts_payable', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db.collection('accounts_payable').where('companyId', '==', companyId).get();
    const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(items);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch accounts payable' });
  }
});

// Create account payable. Calculates ICMS, PIS and COFINS taxes based on
// the provided amount. Stores both the original amount and the total.
app.post('/api/accounts_payable', async (req, res) => {
  const { companyId, description, due_date, amount } = req.body;
  if (!companyId || !description || !due_date || amount == null)
    return res.status(400).json({ error: 'Missing required fields' });
  const val = parseFloat(amount);
  const taxICMS = val * 0.18;
  const taxPIS = val * 0.0165;
  const taxCOFINS = val * 0.076;
  const total = val + taxICMS + taxPIS + taxCOFINS;
  try {
    const docRef = await db.collection('accounts_payable').add({
      companyId,
      description,
      dueDate: due_date,
      amount: val,
      taxICMS,
      taxPIS,
      taxCOFINS,
      total
    });
    res.json({ id: docRef.id, companyId, description, due_date, amount: val, taxICMS, taxPIS, taxCOFINS, total });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create account payable' });
  }
});

/**
 * ======== Sales ========
 */
// Create a sale. Records the sale document, writes sale items as a
// subcollection under the sale, updates product stock and creates an
// account receivable if the payment method is card or credit. The
// total is computed based on the sum of quantity * unit price for each
// item. Firestore does not support multi‑document transactions across
// many collections in the same way as relational databases; we
// sequentially perform the writes here. In production you may wish to
// wrap these operations in a Firestore transaction.
app.post('/api/sales', async (req, res) => {
  const { companyId, items, paymentMethod, cardMachine } = req.body;
  if (!companyId || !items || items.length === 0 || !paymentMethod) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  try {
    let total = 0;
    // Precompute total and fetch product prices
    const productCache = {};
    for (const item of items) {
      const prodId = item.productId;
      if (!productCache[prodId]) {
        const prodDoc = await db.collection('products').doc(prodId).get();
        if (!prodDoc.exists) {
          return res.status(404).json({ error: `Product ${prodId} not found` });
        }
        productCache[prodId] = prodDoc.data();
      }
      const prod = productCache[prodId];
      const unitPrice = prod.price || 0;
      total += unitPrice * parseFloat(item.quantity);
    }
    // Create sale document
    const saleRef = await db.collection('sales').add({
      companyId,
      date: new Date(),
      paymentMethod,
      cardMachine: paymentMethod === 'card' ? cardMachine : null,
      total
    });
    const saleId = saleRef.id;
    // Write sale items and update product stock
    for (const item of items) {
      const prod = productCache[item.productId];
      const unitPrice = prod.price || 0;
      const qty = parseFloat(item.quantity);
      // Save item in subcollection
      await db.collection('sales').doc(saleId).collection('items').add({
        productId: item.productId,
        quantity: qty,
        unitPrice
      });
      // Update product stock
      const newStock = (prod.stock || 0) - qty;
      await db.collection('products').doc(item.productId).update({ stock: newStock });
    }
    // Create receivable if paid by card or credit
    if (paymentMethod === 'card' || paymentMethod === 'credit') {
      const due = new Date();
      due.setDate(due.getDate() + 30);
      await db.collection('accounts_receivable').add({
        companyId,
        saleId,
        description: 'Venda realizada',
        dueDate: due.toISOString().substring(0, 10),
        amount: total,
        cardMachine: paymentMethod === 'card' ? cardMachine : null
      });
    }
    res.json({ id: saleId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create sale' });
  }
});

// List sales for a company, optionally filtered by start and end dates.
// Since Firestore stores dates as Date objects, we can query by
// comparing the timestamp. We assume startDate and endDate are ISO
// formatted strings (yyyy-mm-dd) and convert them to Date objects.
app.get('/api/sales', async (req, res) => {
  const { companyId, startDate, endDate } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    let query = db.collection('sales').where('companyId', '==', companyId);
    if (startDate) {
      const start = new Date(startDate);
      query = query.where('date', '>=', start);
    }
    if (endDate) {
      const end = new Date(endDate);
      query = query.where('date', '<=', end);
    }
    query = query.orderBy('date', 'desc');
    const snapshot = await query.get();
    const sales = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        companyId: data.companyId,
        date: data.date instanceof Date ? data.date.toISOString() : data.date,
        paymentMethod: data.paymentMethod,
        cardMachine: data.cardMachine,
        total: data.total
      };
    });
    res.json(sales);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch sales' });
  }
});

// List accounts receivable for a company
app.get('/api/accounts_receivable', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db.collection('accounts_receivable').where('companyId', '==', companyId).get();
    const receivables = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(receivables);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch accounts receivable' });
  }
});

// Get card machines list
app.get('/api/card-machines', (req, res) => {
  res.json(cardMachines);
});

/**
 * ======== Stock Control ========
 */
// List stock movements
app.get('/api/stock/movements', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db
      .collection('stock_movements')
      .where('companyId', '==', companyId)
      .orderBy('date', 'desc')
      .get();
    const movements = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(movements);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch stock movements' });
  }
});

// Create stock movement and update product stock accordingly
app.post('/api/stock/movements', async (req, res) => {
  const {
    companyId,
    productId,
    type,
    quantity,
    date,
    sourceLocation,
    destLocation,
    document,
    notes
  } = req.body;
  if (!companyId || !productId || !type || quantity == null || !date) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  try {
    const qty = parseFloat(quantity);
    const prodRef = db.collection('products').doc(productId);
    const prodDoc = await prodRef.get();
    if (!prodDoc.exists) return res.status(404).json({ error: 'Product not found' });
    const prodData = prodDoc.data();
    // Create movement record
    const movementRef = await db.collection('stock_movements').add({
      companyId,
      productId,
      type,
      quantity: qty,
      date,
      sourceLocation: sourceLocation || null,
      destLocation: destLocation || null,
      document: document || null,
      notes: notes || null
    });
    // Update stock: entries increment, exits decrement
    let newStock = prodData.stock || 0;
    if (type === 'entrada') {
      newStock += qty;
    } else if (type === 'saida') {
      newStock -= qty;
    }
    await prodRef.update({ stock: newStock });
    res.json({
      id: movementRef.id,
      companyId,
      productId,
      type,
      quantity: qty,
      date,
      sourceLocation,
      destLocation,
      document,
      notes
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create stock movement' });
  }
});

/**
 * ======== Production ========
 */
// List resource centers
app.get('/api/resource-centers', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db.collection('resource_centers').where('companyId', '==', companyId).get();
    const resources = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(resources);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch resource centers' });
  }
});

// Create resource center
app.post('/api/resource-centers', async (req, res) => {
  const { companyId, name, description, capacity, costRate } = req.body;
  if (!companyId || !name) return res.status(400).json({ error: 'Missing required fields' });
  try {
    const docRef = await db.collection('resource_centers').add({
      companyId,
      name,
      description: description || null,
      capacity: capacity != null ? parseFloat(capacity) : null,
      costRate: costRate != null ? parseFloat(costRate) : null
    });
    res.json({ id: docRef.id, companyId, name, description, capacity: capacity != null ? parseFloat(capacity) : null, costRate: costRate != null ? parseFloat(costRate) : null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create resource center' });
  }
});

// List cost centers
app.get('/api/cost-centers', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db.collection('cost_centers').where('companyId', '==', companyId).get();
    const costs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(costs);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch cost centers' });
  }
});

// Create cost center
app.post('/api/cost-centers', async (req, res) => {
  const { companyId, name, description } = req.body;
  if (!companyId || !name) return res.status(400).json({ error: 'Missing required fields' });
  try {
    const docRef = await db.collection('cost_centers').add({
      companyId,
      name,
      description: description || null
    });
    res.json({ id: docRef.id, companyId, name, description });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create cost center' });
  }
});

// List production orders
app.get('/api/production-orders', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db
      .collection('production_orders')
      .where('companyId', '==', companyId)
      .orderBy('startDate', 'desc')
      .get();
    const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(orders);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch production orders' });
  }
});

// Create production order
app.post('/api/production-orders', async (req, res) => {
  const { companyId, productId, quantity, startDate, endDate, costCenterId } = req.body;
  if (!companyId || !productId || !quantity || !startDate) return res.status(400).json({ error: 'Missing required fields' });
  try {
    const docRef = await db.collection('production_orders').add({
      companyId,
      productId,
      quantity: parseFloat(quantity),
      startDate,
      endDate: endDate || null,
      costCenterId: costCenterId || null,
      status: 'planned'
    });
    res.json({ id: docRef.id, companyId, productId, quantity: parseFloat(quantity), startDate, endDate: endDate || null, costCenterId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create production order' });
  }
});

/**
 * ======== Production Logs (Apontamentos) ========
 */
// List production logs. Since Firestore does not support joins, the log
// documents include duplicate fields such as productName and
// resourceCenterName to facilitate reporting. Logs are ordered by
// startTime descending.
app.get('/api/production-logs', async (req, res) => {
  const { companyId } = req.query;
  if (!companyId) return res.status(400).json({ error: 'companyId is required' });
  try {
    const snapshot = await db
      .collection('production_logs')
      .where('companyId', '==', companyId)
      .orderBy('startTime', 'desc')
      .get();
    const logs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(logs);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch production logs' });
  }
});

// Create a production log (apontamento). We enrich the log with
// product and resource centre names to avoid the need for joins on
// retrieval. The front‑end must provide startTime, endTime,
// quantity, scrap, operator and notes. At minimum, startTime is
// required.
app.post('/api/production-logs', async (req, res) => {
  const {
    companyId,
    productionOrderId,
    resourceCenterId,
    startTime,
    endTime,
    quantity,
    scrap,
    operator,
    notes
  } = req.body;
  if (!companyId || !productionOrderId || !resourceCenterId || !startTime) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  try {
    // Fetch product and resource centre names for denormalization
    const orderDoc = await db.collection('production_orders').doc(productionOrderId).get();
    if (!orderDoc.exists) return res.status(404).json({ error: 'Production order not found' });
    const order = orderDoc.data();
    const productDoc = await db.collection('products').doc(order.productId).get();
    const productName = productDoc.exists ? productDoc.data().name : null;
    const productSku = productDoc.exists ? productDoc.data().sku : null;
    const resourceDoc = await db.collection('resource_centers').doc(resourceCenterId).get();
    const resourceName = resourceDoc.exists ? resourceDoc.data().name : null;
    const logData = {
      companyId,
      productionOrderId,
      resourceCenterId,
      startTime,
      endTime: endTime || null,
      quantity: quantity != null ? parseFloat(quantity) : null,
      scrap: scrap != null ? parseFloat(scrap) : null,
      operator: operator || null,
      notes: notes || null,
      productName,
      productSku,
      resourceCenterName: resourceName
    };
    const docRef = await db.collection('production_logs').add(logData);
    res.json({ id: docRef.id, ...logData });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create production log' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`PDV backend listening on port ${PORT}`);
});