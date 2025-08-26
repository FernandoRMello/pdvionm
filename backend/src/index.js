import express from 'express';
import cors from 'cors';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

/**
 * Simple Express server for the PDV MVP. This server exposes a handful of
 * endpoints required by the front‑end prototype. It uses SQLite to persist
 * data locally. In a production setting this would be replaced by a
 * PostgreSQL database running on Supabase or a Render instance. For the
 * purposes of this MVP the schema and logic are intentionally minimal.
 */

const app = express();
const PORT = process.env.PORT || 4000;
app.use(cors());
app.use(express.json());

// Open a SQLite database. If the file does not exist it will be created.
let db;
(async () => {
  db = await open({
    filename: './data/dev.sqlite',
    driver: sqlite3.Database
  });
  // Create base tables if they don't exist
  await db.exec(`CREATE TABLE IF NOT EXISTS company (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    cnpj TEXT,
    email TEXT
  );`);
  await db.exec(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER,
    name TEXT,
    email TEXT,
    role TEXT,
    confirmed INTEGER DEFAULT 0,
    FOREIGN KEY(company_id) REFERENCES company(id)
  );`);
  await db.exec(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER,
    sku TEXT,
    name TEXT,
    price REAL,
    stock INTEGER DEFAULT 0,
    FOREIGN KEY(company_id) REFERENCES company(id)
  );`);
  await db.exec(`CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER,
    name TEXT,
    cnpj TEXT,
    email TEXT,
    phone TEXT,
    FOREIGN KEY(company_id) REFERENCES company(id)
  );`);
  await db.exec(`CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER,
    name TEXT,
    document TEXT,
    email TEXT,
    phone TEXT,
    FOREIGN KEY(company_id) REFERENCES company(id)
  );`);
})();

// Company registration
app.post('/api/company', async (req, res) => {
  const { name, cnpj, email } = req.body;
  try {
    const result = await db.run(
      'INSERT INTO company (name, cnpj, email) VALUES (?, ?, ?)',
      name,
      cnpj,
      email
    );
    res.json({ id: result.lastID, name, cnpj, email });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create company' });
  }
});

// Get company by CNPJ (auto‑complete simulation)
app.get('/api/cnpj/:cnpj', async (req, res) => {
  const { cnpj } = req.params;
  // In the real application this would query a public API. We simulate a result.
  res.json({
    cnpj,
    name: 'Empresa Exemplo',
    address: 'Rua Exemplo, 123',
    city: 'Ribeirão Preto',
    state: 'SP',
    cnae: '47.11-3-01'
  });
});

// User registration (administrator). In the MVP we simply store the user
// and mark confirmed = 0. In a real implementation you would send an
// email with a verification token. That logic is omitted here.
app.post('/api/auth/register', async (req, res) => {
  const { companyId, name, email } = req.body;
  try {
    const result = await db.run(
      'INSERT INTO users (company_id, name, email, role) VALUES (?, ?, ?, ?)',
      companyId,
      name,
      email,
      'admin'
    );
    res.json({ id: result.lastID, companyId, name, email, role: 'admin' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// Mock email verification endpoint
app.get('/api/auth/verify', async (req, res) => {
  const { token } = req.query;
  // Normally you would verify the token and update the user. For now we always succeed.
  res.json({ message: 'Email confirmed', token });
});

// CRUD for products
app.get('/api/products', async (req, res) => {
  const { companyId } = req.query;
  try {
    const products = await db.all(
      'SELECT * FROM products WHERE company_id = ? ORDER BY name',
      companyId
    );
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: 'Failed to list products' });
  }
});

app.post('/api/products', async (req, res) => {
  const { companyId, sku, name, price, stock } = req.body;
  try {
    const result = await db.run(
      'INSERT INTO products (company_id, sku, name, price, stock) VALUES (?, ?, ?, ?, ?)',
      companyId,
      sku,
      name,
      price,
      stock
    );
    res.json({ id: result.lastID, companyId, sku, name, price, stock });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create product' });
  }
});

app.put('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  const { sku, name, price, stock } = req.body;
  try {
    await db.run(
      'UPDATE products SET sku = ?, name = ?, price = ?, stock = ? WHERE id = ?',
      sku,
      name,
      price,
      stock,
      id
    );
    res.json({ id, sku, name, price, stock });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update product' });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.run('DELETE FROM products WHERE id = ?', id);
    res.json({ id });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

// Suppliers CRUD
app.get('/api/suppliers', async (req, res) => {
  const { companyId } = req.query;
  try {
    const suppliers = await db.all(
      'SELECT * FROM suppliers WHERE company_id = ? ORDER BY name',
      companyId
    );
    res.json(suppliers);
  } catch (error) {
    res.status(500).json({ error: 'Failed to list suppliers' });
  }
});

app.post('/api/suppliers', async (req, res) => {
  const { companyId, name, cnpj, email, phone } = req.body;
  try {
    const result = await db.run(
      'INSERT INTO suppliers (company_id, name, cnpj, email, phone) VALUES (?, ?, ?, ?, ?)',
      companyId,
      name,
      cnpj,
      email,
      phone
    );
    res.json({ id: result.lastID, companyId, name, cnpj, email, phone });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create supplier' });
  }
});

// Customers CRUD
app.get('/api/customers', async (req, res) => {
  const { companyId } = req.query;
  try {
    const customers = await db.all(
      'SELECT * FROM customers WHERE company_id = ? ORDER BY name',
      companyId
    );
    res.json(customers);
  } catch (error) {
    res.status(500).json({ error: 'Failed to list customers' });
  }
});

app.post('/api/customers', async (req, res) => {
  const { companyId, name, document, email, phone } = req.body;
  try {
    const result = await db.run(
      'INSERT INTO customers (company_id, name, document, email, phone) VALUES (?, ?, ?, ?, ?)',
      companyId,
      name,
      document,
      email,
      phone
    );
    res.json({ id: result.lastID, companyId, name, document, email, phone });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create customer' });
  }
});

app.put('/api/customers/:id', async (req, res) => {
  const { id } = req.params;
  const { name, document, email, phone } = req.body;
  try {
    await db.run(
      'UPDATE customers SET name = ?, document = ?, email = ?, phone = ? WHERE id = ?',
      name,
      document,
      email,
      phone,
      id
    );
    res.json({ id, name, document, email, phone });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update customer' });
  }
});

app.delete('/api/customers/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.run('DELETE FROM customers WHERE id = ?', id);
    res.json({ id });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete customer' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`PDV backend listening on port ${PORT}`);
});