import React, { useState, useEffect } from 'react';
import axios from 'axios';

/**
 * Main React component containing the navigation and forms for the MVP. Each
 * tab represents a module (products, inventory, accounts payable, etc.).
 * The API is accessed via axios. In a real application you would extract
 * these modules into separate components and handle form validation and
 * error handling robustly. For the MVP we keep things simple.
 */

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [company, setCompany] = useState(null);
  const [user, setUser] = useState(null);

  // State for product form
  const [productForm, setProductForm] = useState({
    sku: '',
    name: '',
    price: '',
    stock: ''
  });
  const [products, setProducts] = useState([]);

  // Fetch products when company and tab is selected
  useEffect(() => {
    const fetchProducts = async () => {
      if (company) {
        const { data } = await axios.get('/api/products', {
          params: { companyId: company.id }
        });
        setProducts(data);
      }
    };
    if (activeTab === 'products' && company) {
      fetchProducts();
    }
  }, [activeTab, company]);

  const handleProductSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const { data } = await axios.post('/api/products', {
        companyId: company.id,
        ...productForm,
        price: parseFloat(productForm.price),
        stock: parseInt(productForm.stock, 10)
      });
      setProducts([...products, data]);
      setProductForm({ sku: '', name: '', price: '', stock: '' });
    } catch (error) {
      alert('Erro ao cadastrar produto');
    }
  };

  const handleTabClick = (tab) => {
    setActiveTab(tab);
  };

  // Company registration form state
  const [companyForm, setCompanyForm] = useState({ name: '', cnpj: '', email: '' });
  const [userForm, setUserForm] = useState({ name: '', email: '' });
  const [step, setStep] = useState(1);

  const registerCompany = async (e) => {
    e.preventDefault();
    try {
      const { data } = await axios.post('/api/company', companyForm);
      setCompany(data);
      setStep(2);
    } catch (error) {
      alert('Erro ao cadastrar empresa');
    }
  };

  const registerUser = async (e) => {
    e.preventDefault();
    try {
      const { data } = await axios.post('/api/auth/register', {
        companyId: company.id,
        ...userForm
      });
      setUser(data);
      setStep(3);
    } catch (error) {
      alert('Erro ao cadastrar usuário');
    }
  };

  // Render the onboarding if we don't have a company yet
  if (!company) {
    return (
      <div className="container">
        <h1>Cadastro da Empresa</h1>
        <form onSubmit={registerCompany} className="form">
          <label>
            CNPJ:
            <input
              type="text"
              value={companyForm.cnpj}
              onChange={(e) => setCompanyForm({ ...companyForm, cnpj: e.target.value })}
              required
            />
          </label>
          <label>
            Nome da empresa:
            <input
              type="text"
              value={companyForm.name}
              onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
              required
            />
          </label>
          <label>
            E‑mail de contato:
            <input
              type="email"
              value={companyForm.email}
              onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
              required
            />
          </label>
          <button type="submit">Cadastrar Empresa</button>
        </form>
      </div>
    );
  }

  // Render the user registration step
  if (company && !user) {
    return (
      <div className="container">
        <h1>Cadastro do Usuário Administrador</h1>
        <form onSubmit={registerUser} className="form">
          <label>
            Nome:
            <input
              type="text"
              value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
              required
            />
          </label>
          <label>
            E‑mail:
            <input
              type="email"
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              required
            />
          </label>
          <button type="submit">Cadastrar Usuário</button>
        </form>
      </div>
    );
  }

  // Dashboard with navigation
  return (
    <div className="app">
      <h1>PDV Multiplataforma</h1>
      <nav className="nav">
        <button onClick={() => handleTabClick('dashboard')}>Início</button>
        <button onClick={() => handleTabClick('products')}>Produtos</button>
        <button onClick={() => handleTabClick('inventory')}>Movimentação/Estoque</button>
        <button onClick={() => handleTabClick('ap')}>Contas a Pagar</button>
        <button onClick={() => handleTabClick('ar')}>Contas a Receber</button>
        <button onClick={() => handleTabClick('suppliers')}>Fornecedores</button>
        <button onClick={() => handleTabClick('customers')}>Clientes</button>
      </nav>
      <div className="content">
        {activeTab === 'dashboard' && (
          <div className="dashboard">
            <h2>Bem‑vindo, {user?.name}</h2>
            <p>Escolha uma aba acima para começar a usar o sistema.</p>
            <button className="pdvButton">Iniciar PDV</button>
          </div>
        )}
        {activeTab === 'products' && (
          <div className="products">
            <h2>Cadastro de Produtos</h2>
            <form onSubmit={handleProductSubmit} className="form">
              <label>
                SKU:
                <input
                  type="text"
                  value={productForm.sku}
                  onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                  required
                />
              </label>
              <label>
                Nome:
                <input
                  type="text"
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  required
                />
              </label>
              <label>
                Preço:
                <input
                  type="number"
                  step="0.01"
                  value={productForm.price}
                  onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                  required
                />
              </label>
              <label>
                Estoque:
                <input
                  type="number"
                  value={productForm.stock}
                  onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                  required
                />
              </label>
              <button type="submit">Salvar Produto</button>
            </form>
            <h3>Produtos cadastrados</h3>
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Nome</th>
                  <th>Preço</th>
                  <th>Estoque</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>{p.sku}</td>
                    <td>{p.name}</td>
                    <td>{p.price?.toFixed(2)}</td>
                    <td>{p.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {activeTab === 'inventory' && (
          <div>
            <h2>Movimentação & Estoque</h2>
            <p>Esta área será implementada posteriormente.</p>
          </div>
        )}
        {activeTab === 'ap' && (
          <div>
            <h2>Contas a Pagar</h2>
            <p>Esta área será implementada posteriormente.</p>
          </div>
        )}
        {activeTab === 'ar' && (
          <div>
            <h2>Contas a Receber</h2>
            <p>Esta área será implementada posteriormente.</p>
          </div>
        )}
        {activeTab === 'suppliers' && (
          <div>
            <h2>Cadastro de Fornecedores</h2>
            <p>Esta área será implementada posteriormente.</p>
          </div>
        )}
        {activeTab === 'customers' && (
          <div>
            <h2>Cadastro de Clientes</h2>
            <p>Esta área será implementada posteriormente.</p>
          </div>
        )}
      </div>
    </div>
  );
}