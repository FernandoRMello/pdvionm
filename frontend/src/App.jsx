import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

// Configure Axios to talk to the backend. In production (e.g. on Netlify)
// you should define VITE_API_URL to point at the Render backend URL. When
// VITE_API_URL is absent (development mode) the Vite proxy will route
// relative `/api` requests to localhost. See the Netlify and Render
// deployment notes in the README for more details.
axios.defaults.baseURL = import.meta.env.VITE_API_URL || '';

// Import the intelligent registration component
import IntelligentCompanyRegistration from './IntelligentCompanyRegistration';

/**
 * Main React component containing the navigation and forms for the MVP. Each
 * tab represents a module (products, inventory, accounts payable, etc.).
 * The API is accessed via axios. In a real application you would extract
 * these modules into separate components and handle form validation and
 * error handling robustly. For the MVP we keep things simple.
 */

export default function App() {
  // Control which view is displayed: 'login', 'companyRegistration', 'userRegistration' or 'erp'.
  const [view, setView] = useState('login');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [company, setCompany] = useState(null);
  const [user, setUser] = useState(null);

  // Form state for the login screen (company CNPJ and user email)
  const [loginForm, setLoginForm] = useState({ cnpj: '', email: '' });

  // Card machines fetched from the backend for price calculation
  const [cardMachines, setCardMachines] = useState([]);

  // State for product form. Includes additional fields to calculate sale price
  const [productForm, setProductForm] = useState({
    sku: '',
    name: '',
    price: '',
    stock: '',
    cost: '',
    isFractional: false,
    margin: '',
    cardMachine: ''
  });
  const [products, setProducts] = useState([]);
  // Store product suggestions returned from image recognition
  const [productSuggestion, setProductSuggestion] = useState(null);
  const [salePriceSuggested, setSalePriceSuggested] = useState('');

  // State for accounts payable
  const [apForm, setApForm] = useState({ description: '', dueDate: '', amount: '' });
  const [accountsPayable, setAccountsPayable] = useState([]);

  // State for accounts receivable
  const [accountsReceivable, setAccountsReceivable] = useState([]);
  // Sales list for report
  const [sales, setSales] = useState([]);

  // PDV (Point of Sale) state
  const [saleItems, setSaleItems] = useState([]);
  const [saleInput, setSaleInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [saleCardMachine, setSaleCardMachine] = useState('');
  const [saleTotal, setSaleTotal] = useState('0.00');

  // Supplier and customer lists and forms
  const [suppliers, setSuppliers] = useState([]);
  const [supplierForm, setSupplierForm] = useState({ name: '', cnpj: '', email: '', phone: '' });
  const [customers, setCustomers] = useState([]);
  const [customerForm, setCustomerForm] = useState({ name: '', document: '', email: '', phone: '' });

  // ======== Estoque e Produção ========
  // Movimentos de estoque registrados para a empresa
  const [stockMovements, setStockMovements] = useState([]);
  // Formulário para registrar uma movimentação de estoque
  const [stockForm, setStockForm] = useState({
    type: 'entrada',
    productId: '',
    quantity: '',
    date: new Date().toISOString().substring(0, 10),
    sourceLocation: '',
    destLocation: '',
    document: '',
    notes: ''
  });
  // Lista de centros de recursos e formulário
  const [resourceCenters, setResourceCenters] = useState([]);
  const [resourceCenterForm, setResourceCenterForm] = useState({ name: '', description: '', capacity: '', costRate: '' });
  // Lista de centros de custos e formulário
  const [costCenters, setCostCenters] = useState([]);
  const [costCenterForm, setCostCenterForm] = useState({ name: '', description: '' });
  // Lista de ordens de produção e formulário
  const [productionOrders, setProductionOrders] = useState([]);
  const [productionOrderForm, setProductionOrderForm] = useState({ productId: '', quantity: '', startDate: new Date().toISOString().substring(0, 10), endDate: '', costCenterId: '' });

  // ======== Cadastro & Produção Sub‑Navigation ========
  // Track which sub‑tab is active within the Cadastro module
  const [cadastroTab, setCadastroTab] = useState('produtos');
  // Track which sub‑tab is active within the Produção module
  const [productionTab, setProductionTab] = useState('orders');
  // Production logs (apontamentos) and form state
  const [productionLogs, setProductionLogs] = useState([]);
  const [productionLogForm, setProductionLogForm] = useState({
    productionOrderId: '',
    resourceCenterId: '',
    startTime: '',
    endTime: '',
    quantity: '',
    scrap: '',
    operator: '',
    notes: ''
  });

  // Form state for administrator and user registration during onboarding
  const [userForm, setUserForm] = useState({ name: '', email: '' });

  // List of users for the settings screen and a form for adding new users
  const [usersList, setUsersList] = useState([]);
  const [userSettingsForm, setUserSettingsForm] = useState({ name: '', email: '', role: 'cashier' });

  // Handle login form submission. Calls the backend to validate the
  // provided CNPJ and email. On success, populates the company and
  // user state and enters the ERP view.
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    try {
      const { data } = await axios.post('/api/auth/login', loginForm);
      setCompany(data.company);
      setUser(data.user);
      setView('erp');
    } catch (error) {
      alert('Erro no login. Verifique CNPJ e e‑mail.');
    }
  };

  // Handle submission of new users via the settings screen
  const handleUserSettingsSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = {
        companyId: company.id,
        name: userSettingsForm.name,
        email: userSettingsForm.email,
        role: userSettingsForm.role || 'cashier'
      };
      const { data } = await axios.post('/api/auth/register', payload);
      setUsersList([...usersList, data]);
      setUserSettingsForm({ name: '', email: '', role: 'cashier' });
    } catch (error) {
      alert('Erro ao cadastrar usuário');
    }
  };

  // Logout: clear company/user and return to login screen
  const handleLogout = () => {
    setCompany(null);
    setUser(null);
    setView('login');
    setActiveTab('dashboard');
  };

  // Callback when intelligent company registration completes. Receives
  // the newly created company from the child component and transitions
  // to the user registration view.
  const handleCompanyRegistrationComplete = (data) => {
    setCompany(data);
    setView('userRegistration');
  };

  // Handle user registration submission. Sends the name and email to the
  // backend associated with the current company. On success, stores
  // the user and enters the ERP view.
  const handleUserRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = { companyId: company.id, name: userForm.name, email: userForm.email, role: 'admin' };
      const { data } = await axios.post('/api/auth/register', payload);
      setUser(data);
      setView('erp');
    } catch (error) {
      alert('Erro ao cadastrar usuário');
    }
  };

  // Create a new supplier entry for the current company
  const handleSupplierSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = { companyId: company.id, ...supplierForm };
      const { data } = await axios.post('/api/suppliers', payload);
      setSuppliers([...suppliers, data]);
      setSupplierForm({ name: '', cnpj: '', email: '', phone: '' });
    } catch (error) {
      alert('Erro ao cadastrar fornecedor');
    }
  };

  // Create a new customer entry for the current company
  const handleCustomerSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = { companyId: company.id, ...customerForm };
      const { data } = await axios.post('/api/customers', payload);
      setCustomers([...customers, data]);
      setCustomerForm({ name: '', document: '', email: '', phone: '' });
    } catch (error) {
      alert('Erro ao cadastrar cliente');
    }
  };

  // ========= Estoque e Produção Handlers =========
  // Registrar uma nova movimentação de estoque
  const handleStockSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = {
        companyId: company.id,
        productId: stockForm.productId,
        type: stockForm.type,
        quantity: parseFloat(stockForm.quantity),
        date: stockForm.date,
        sourceLocation: stockForm.sourceLocation || null,
        destLocation: stockForm.destLocation || null,
        document: stockForm.document || null,
        notes: stockForm.notes || null
      };
      const { data } = await axios.post('/api/stock/movements', payload);
      setStockMovements([data, ...stockMovements]);
      // Reset form
      setStockForm({
        ...stockForm,
        productId: '',
        quantity: '',
        sourceLocation: '',
        destLocation: '',
        document: '',
        notes: ''
      });
    } catch (error) {
      alert('Erro ao registrar movimentação de estoque');
    }
  };

  // Cadastrar um novo centro de recursos
  const handleResourceCenterSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = {
        companyId: company.id,
        name: resourceCenterForm.name,
        description: resourceCenterForm.description || null,
        capacity: resourceCenterForm.capacity ? parseFloat(resourceCenterForm.capacity) : null,
        costRate: resourceCenterForm.costRate ? parseFloat(resourceCenterForm.costRate) : null
      };
      const { data } = await axios.post('/api/resource-centers', payload);
      setResourceCenters([...resourceCenters, data]);
      setResourceCenterForm({ name: '', description: '', capacity: '', costRate: '' });
    } catch (error) {
      alert('Erro ao cadastrar centro de recursos');
    }
  };

  // Cadastrar um novo centro de custos
  const handleCostCenterSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = {
        companyId: company.id,
        name: costCenterForm.name,
        description: costCenterForm.description || null
      };
      const { data } = await axios.post('/api/cost-centers', payload);
      setCostCenters([...costCenters, data]);
      setCostCenterForm({ name: '', description: '' });
    } catch (error) {
      alert('Erro ao cadastrar centro de custos');
    }
  };

  // Criar uma nova ordem de produção
  const handleProductionOrderSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = {
        companyId: company.id,
        productId: productionOrderForm.productId,
        quantity: parseFloat(productionOrderForm.quantity),
        startDate: productionOrderForm.startDate,
        endDate: productionOrderForm.endDate || null,
        costCenterId: productionOrderForm.costCenterId || null
      };
      const { data } = await axios.post('/api/production-orders', payload);
      setProductionOrders([...productionOrders, data]);
      setProductionOrderForm({ productId: '', quantity: '', startDate: new Date().toISOString().substring(0, 10), endDate: '', costCenterId: '' });
    } catch (error) {
      alert('Erro ao cadastrar ordem de produção');
    }
  };

  // Registrar um apontamento de produção (production log)
  const handleProductionLogSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = {
        companyId: company.id,
        productionOrderId: productionLogForm.productionOrderId,
        resourceCenterId: productionLogForm.resourceCenterId,
        startTime: productionLogForm.startTime,
        endTime: productionLogForm.endTime || null,
        quantity: productionLogForm.quantity ? parseFloat(productionLogForm.quantity) : null,
        scrap: productionLogForm.scrap ? parseFloat(productionLogForm.scrap) : null,
        operator: productionLogForm.operator || null,
        notes: productionLogForm.notes || null
      };
      const { data } = await axios.post('/api/production-logs', payload);
      setProductionLogs([data, ...productionLogs]);
      setProductionLogForm({ productionOrderId: '', resourceCenterId: '', startTime: '', endTime: '', quantity: '', scrap: '', operator: '', notes: '' });
    } catch (error) {
      alert('Erro ao registrar apontamento de produção');
    }
  };

  // State and refs for camera scanning (QR/barcode)
  const [scanning, setScanning] = useState(false);
  const [scannedCode, setScannedCode] = useState('');
  const videoRef = useRef(null);

  // Filter products based on sale input for the PDV search
  const filteredProducts = saleInput
    ? products.filter(
        (p) =>
          (p.name && p.name.toLowerCase().includes(saleInput.toLowerCase())) ||
          (p.sku && p.sku.toLowerCase().includes(saleInput.toLowerCase()))
      )
    : [];

  // Fetch products when company and tab is selected
  useEffect(() => {
    const fetchData = async () => {
      if (!company) return;
      // === Cadastro & PDV: Carrega produtos e maquininhas ===
      // Precisamos dos produtos quando o PDV ou o cadastro de produtos está ativo.
      if (activeTab === 'pdv' || (activeTab === 'cadastro' && cadastroTab === 'produtos')) {
        try {
          const [prodRes, cmRes] = await Promise.all([
            axios.get('/api/products', { params: { companyId: company.id } }),
            cardMachines.length === 0 ? axios.get('/api/card-machines') : Promise.resolve({ data: cardMachines })
          ]);
          setProducts(prodRes.data);
          if (cardMachines.length === 0) setCardMachines(cmRes.data);
        } catch (error) {
          console.error('Erro ao buscar produtos ou maquininhas', error);
        }
      }
      // When the accounts payable tab is active, load payables
      if (activeTab === 'ap') {
        try {
          const { data } = await axios.get('/api/accounts_payable', { params: { companyId: company.id } });
          setAccountsPayable(data);
        } catch (error) {
          console.error('Erro ao buscar contas a pagar', error);
        }
      }
      // When the accounts receivable tab is active, load receivables
      if (activeTab === 'ar') {
        try {
          const { data } = await axios.get('/api/accounts_receivable', { params: { companyId: company.id } });
          setAccountsReceivable(data);
        } catch (error) {
          console.error('Erro ao buscar contas a receber', error);
        }
      }
      // When the sales tab is active, load sales and receivables (for due dates)
      if (activeTab === 'sales') {
        try {
          const [salesRes, recRes] = await Promise.all([
            axios.get('/api/sales', { params: { companyId: company.id } }),
            axios.get('/api/accounts_receivable', { params: { companyId: company.id } })
          ]);
          setSales(salesRes.data);
          setAccountsReceivable(recRes.data);
        } catch (error) {
          console.error('Erro ao buscar vendas ou contas a receber', error);
        }
      }
      // When the cadastro tab is active, load data for the selected sub‑tab
      if (activeTab === 'cadastro') {
        try {
          if (cadastroTab === 'produtos') {
            const [prodRes, cmRes] = await Promise.all([
              axios.get('/api/products', { params: { companyId: company.id } }),
              cardMachines.length === 0 ? axios.get('/api/card-machines') : Promise.resolve({ data: cardMachines })
            ]);
            setProducts(prodRes.data);
            if (cardMachines.length === 0) setCardMachines(cmRes.data);
          } else if (cadastroTab === 'clientes') {
            const { data } = await axios.get('/api/customers', { params: { companyId: company.id } });
            setCustomers(data);
          } else if (cadastroTab === 'fornecedores') {
            const { data } = await axios.get('/api/suppliers', { params: { companyId: company.id } });
            setSuppliers(data);
          } else if (cadastroTab === 'recursos') {
            const { data } = await axios.get('/api/resource-centers', { params: { companyId: company.id } });
            setResourceCenters(data);
          } else if (cadastroTab === 'custos') {
            const { data } = await axios.get('/api/cost-centers', { params: { companyId: company.id } });
            setCostCenters(data);
          }
        } catch (error) {
          console.error('Erro ao carregar dados de cadastro', error);
        }
      }
      // When the settings tab is active, load users for the company
      if (activeTab === 'settings') {
        try {
          const { data } = await axios.get('/api/users', { params: { companyId: company.id } });
          setUsersList(data);
        } catch (error) {
          console.error('Erro ao buscar usuários', error);
        }
      }

      // When the stock tab is active, load stock movements
      if (activeTab === 'stock') {
        try {
          const { data } = await axios.get('/api/stock/movements', { params: { companyId: company.id } });
          setStockMovements(data);
          // Ensure we have products loaded for the product select
          if (products.length === 0) {
            const { data: prodData } = await axios.get('/api/products', { params: { companyId: company.id } });
            setProducts(prodData);
          }
        } catch (error) {
          console.error('Erro ao buscar movimentações de estoque', error);
        }
      }

      // When the production tab is active, load data according to the sub‑tab
      if (activeTab === 'production') {
        try {
          if (productionTab === 'orders') {
            const [rcRes, ccRes, poRes] = await Promise.all([
              axios.get('/api/resource-centers', { params: { companyId: company.id } }),
              axios.get('/api/cost-centers', { params: { companyId: company.id } }),
              axios.get('/api/production-orders', { params: { companyId: company.id } })
            ]);
            setResourceCenters(rcRes.data);
            setCostCenters(ccRes.data);
            setProductionOrders(poRes.data);
            // Ensure we have products loaded for the production form
            if (products.length === 0) {
              const { data: prodData } = await axios.get('/api/products', { params: { companyId: company.id } });
              setProducts(prodData);
            }
          } else if (productionTab === 'apontamentos') {
            // For apontamentos, load production logs and supporting lists
            const [rcRes, poRes, logRes] = await Promise.all([
              axios.get('/api/resource-centers', { params: { companyId: company.id } }),
              axios.get('/api/production-orders', { params: { companyId: company.id } }),
              axios.get('/api/production-logs', { params: { companyId: company.id } })
            ]);
            setResourceCenters(rcRes.data);
            setProductionOrders(poRes.data);
            setProductionLogs(logRes.data);
            // Ensure we have products loaded (needed for order names)
            if (products.length === 0) {
              const { data: prodData } = await axios.get('/api/products', { params: { companyId: company.id } });
              setProducts(prodData);
            }
          }
        } catch (error) {
          console.error('Erro ao buscar dados de produção', error);
        }
      }
    };
    fetchData();
  }, [activeTab, company]);

  // Recalcula o preço sugerido de venda quando parâmetros mudam
  useEffect(() => {
    // Determina o custo base. Se não houver custo informado, usa o preço de venda informado como referência
    const costVal = parseFloat(productForm.cost || productForm.price);
    if (!costVal || Number.isNaN(costVal)) {
      setSalePriceSuggested('');
      return;
    }
    const marginVal = parseFloat(productForm.margin || 0);
    // Determina a maior taxa ou a taxa da máquina selecionada
    let rate = 0;
    if (productForm.cardMachine) {
      const m = cardMachines.find((cm) => cm.name === productForm.cardMachine);
      rate = m ? m.rate : 0;
    } else if (cardMachines.length > 0) {
      rate = cardMachines.reduce((max, cm) => (cm.rate > max ? cm.rate : max), 0);
    }
    const taxMultiplier = 1 + 0.18 + 0.0165 + 0.076;
    const marginMultiplier = 1 + marginVal / 100;
    const cardMultiplier = 1 + rate;
    const sale = costVal * taxMultiplier * marginMultiplier * cardMultiplier;
    setSalePriceSuggested(sale.toFixed(2));
  }, [productForm.cost, productForm.price, productForm.margin, productForm.cardMachine, cardMachines]);

  // Recalcula o total da venda sempre que os itens mudam
  useEffect(() => {
    const total = saleItems.reduce((sum, item) => {
      const priceUnit = item.sale_price != null ? item.sale_price : (item.price || 0);
      return sum + priceUnit * item.quantity;
    }, 0);
    setSaleTotal(total.toFixed(2));
  }, [saleItems]);

  // Camera scanning effect. When scanning is enabled, access the camera and
  // attempt to detect barcodes/QR codes. On detection, update saleInput and
  // optionally add the product to the sale.
  useEffect(() => {
    let detector;
    let intervalId;
    async function startScanning() {
      try {
        if (!('mediaDevices' in navigator) || !navigator.mediaDevices.getUserMedia) {
          console.warn('getUserMedia não suportado');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if ('BarcodeDetector' in window) {
          detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13', 'ean_8', 'code_39'] });
          intervalId = setInterval(async () => {
            if (!videoRef.current) return;
            try {
              const barcodes = await detector.detect(videoRef.current);
              if (barcodes && barcodes.length > 0) {
                const code = barcodes[0].rawValue;
                setScannedCode(code);
                setSaleInput(code);
                // If product with this SKU exists, add it automatically
                const product = products.find((p) => p.sku === code);
                if (product) addSaleItem(product);
                stopScanning();
              }
            } catch (err) {
              console.warn('Erro ao detectar código', err);
            }
          }, 500);
        }
      } catch (err) {
        console.error('Falha ao acessar câmera', err);
      }
    }
    function stopScanning() {
      setScanning(false);
    }
    if (scanning) {
      startScanning();
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach((track) => track.stop());
        videoRef.current.srcObject = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  const handleProductSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = {
        companyId: company.id,
        sku: productForm.sku,
        name: productForm.name,
        price: parseFloat(productForm.price),
        stock: parseInt(productForm.stock, 10),
        cost: parseFloat(productForm.cost || productForm.price),
        is_fractional: productForm.isFractional,
        margin: parseFloat(productForm.margin || 0),
        card_machine: productForm.cardMachine
      };
      const { data } = await axios.post('/api/products', payload);
      setProducts([...products, data]);
      // Reset form including new fields
      setProductForm({
        sku: '',
        name: '',
        price: '',
        stock: '',
        cost: '',
        isFractional: false,
        margin: '',
        cardMachine: ''
      });
      setSalePriceSuggested('');
      setProductSuggestion(null);
    } catch (error) {
      alert('Erro ao cadastrar produto');
    }
  };

  // Submissão de contas a pagar
  const handleApSubmit = async (e) => {
    e.preventDefault();
    if (!company) return;
    try {
      const payload = {
        companyId: company.id,
        description: apForm.description,
        due_date: apForm.dueDate,
        amount: parseFloat(apForm.amount)
      };
      const { data } = await axios.post('/api/accounts_payable', payload);
      setAccountsPayable([...accountsPayable, data]);
      setApForm({ description: '', dueDate: '', amount: '' });
    } catch (error) {
      alert('Erro ao cadastrar contas a pagar');
    }
  };

  // PDV: add product to sale items
  const addSaleItem = (product) => {
    setSaleItems((items) => {
      const existing = items.find((it) => it.id === product.id);
      if (existing) {
        return items.map((it) => it.id === product.id ? { ...it, quantity: it.quantity + 1 } : it);
      }
      return [...items, { ...product, quantity: 1 }];
    });
    setSaleInput('');
  };

  // Remove product from sale
  const removeSaleItem = (productId) => {
    setSaleItems((items) => items.filter((it) => it.id !== productId));
  };

  // Change quantity of sale item by delta (+1 or -1)
  const changeSaleItemQty = (productId, delta) => {
    setSaleItems((items) => items.map((it) => {
      if (it.id === productId) {
        const newQty = it.quantity + delta;
        return { ...it, quantity: newQty > 1 ? newQty : 1 };
      }
      return it;
    }));
  };

  // Finalize the current sale
  const finalizeSale = async () => {
    if (!company) return;
    if (saleItems.length === 0) {
      alert('Nenhum item na venda');
      return;
    }
    try {
      const payload = {
        companyId: company.id,
        items: saleItems.map((it) => ({ productId: it.id, quantity: it.quantity })),
        paymentMethod,
        cardMachine: paymentMethod === 'card' ? saleCardMachine : null
      };
      const { data } = await axios.post('/api/sales', payload);
      // Atualiza contas a receber se houver
      if (data.receivable) {
        // Refetch receivables
        const { data: rec } = await axios.get('/api/accounts_receivable', { params: { companyId: company.id } });
        setAccountsReceivable(rec);
      }
      // Refetch products to update stock
      const { data: prodData } = await axios.get('/api/products', { params: { companyId: company.id } });
      setProducts(prodData);
      // Reset sale state
      setSaleItems([]);
      setSaleInput('');
      setPaymentMethod('cash');
      setSaleCardMachine('');
      alert('Venda finalizada com sucesso');
    } catch (error) {
      console.error(error);
      alert('Erro ao finalizar venda');
    }
  };

  const resetSale = () => {
    setSaleItems([]);
    setSaleInput('');
    setPaymentMethod('cash');
    setSaleCardMachine('');
  };

  const handleTabClick = (tab) => {
    setActiveTab(tab);
  };

  // Render views based on the current screen (login, company registration,
  // user registration or the ERP). Each view has its own layout. Once the
  // company and user are set, the ERP view is shown with navigation.
  if (view === 'login') {
    return (
      <div className="app">
        <h2>Login</h2>
        <form onSubmit={handleLoginSubmit} className="form">
          <label>
            CNPJ:
            <input
              type="text"
              value={loginForm.cnpj}
              onChange={(e) => setLoginForm({ ...loginForm, cnpj: e.target.value })}
              required
            />
          </label>
          <label>
            E‑mail:
            <input
              type="email"
              value={loginForm.email}
              onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
              required
            />
          </label>
          <button type="submit">Entrar</button>
        </form>
        <p style={{ marginTop: '1rem' }}>
          <button type="button" onClick={() => setView('companyRegistration')}>
            Cadastrar nova empresa
          </button>
        </p>
      </div>
    );
  }
  if (view === 'companyRegistration') {
    return (
      <div className="app">
        <IntelligentCompanyRegistration onComplete={handleCompanyRegistrationComplete} />
      </div>
    );
  }
  if (view === 'userRegistration') {
    return (
      <div className="app">
        <h2>Cadastrar Administrador</h2>
        <p>Empresa: {company?.name}</p>
        <form onSubmit={handleUserRegisterSubmit} className="form">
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
  // Default: ERP view
  return (
    <div className="app">
      {/* Navigation bar */}
      <div className="nav">
        <button
          className={activeTab === 'dashboard' ? 'active' : ''}
          onClick={() => handleTabClick('dashboard')}
        >Dashboard</button>
        <button
          className={activeTab === 'pdv' ? 'active' : ''}
          onClick={() => handleTabClick('pdv')}
        >PDV</button>
        <button
          className={activeTab === 'cadastro' ? 'active' : ''}
          onClick={() => handleTabClick('cadastro')}
        >Cadastros</button>
        <button
          className={activeTab === 'stock' ? 'active' : ''}
          onClick={() => handleTabClick('stock')}
        >Estoque</button>
        <button
          className={activeTab === 'production' ? 'active' : ''}
          onClick={() => handleTabClick('production')}
        >Produção</button>
        {/* Removed individual Customer and Supplier tabs; they are now under Cadastros */}
        <button
          className={activeTab === 'ap' ? 'active' : ''}
          onClick={() => handleTabClick('ap')}
        >Contas a pagar</button>
        <button
          className={activeTab === 'ar' ? 'active' : ''}
          onClick={() => handleTabClick('ar')}
        >Contas a receber</button>
        <button
          className={activeTab === 'sales' ? 'active' : ''}
          onClick={() => handleTabClick('sales')}
        >Relatórios</button>
        <button
          className={activeTab === 'settings' ? 'active' : ''}
          onClick={() => handleTabClick('settings')}
        >Configurações</button>
      </div>
      <div className="content">
        {/* Home dashboard with cards */}
        {activeTab === 'dashboard' && company && user && (
          <div className="dashboard home">
            <div className="topbar">
              <div className="company-info">
                <h3>{company.name}</h3>
                <span>{company.cnpj} / {new Date().toLocaleDateString()}</span>
              </div>
              <div className="user-info">Usuário: {user.name}</div>
            </div>
            <div className="cards-grid">
              <div className="card card-pdv" onClick={() => handleTabClick('pdv')}>
                <div className="icon">🛒</div>
                <div className="label">PDV</div>
              </div>
              <div className="card" onClick={() => { setCadastroTab('clientes'); handleTabClick('cadastro'); }}>
                <div className="icon">👥</div>
                <div className="label">Clientes</div>
              </div>
              <div className="card" onClick={() => { setCadastroTab('fornecedores'); handleTabClick('cadastro'); }}>
                <div className="icon">🏢</div>
                <div className="label">Fornecedores</div>
              </div>
              <div className="card" onClick={() => handleTabClick('sales')}>
                <div className="icon">📊</div>
                <div className="label">Relatórios</div>
              </div>
              <div className="card" onClick={() => handleTabClick('settings')}>
                <div className="icon">⚙️</div>
                <div className="label">Configurações</div>
              </div>
              <div className="card" onClick={() => handleTabClick('stock')}>
                <div className="icon">📦</div>
                <div className="label">Estoque</div>
              </div>
              <div className="card" onClick={() => handleTabClick('production')}>
                <div className="icon">🏭</div>
                <div className="label">Produção</div>
              </div>
            </div>
          </div>
        )}
        {/* PDV module */}
        {activeTab === 'pdv' && (
          <div className="pdv">
            <h2>PDV</h2>
            {/* Camera scanner controls */}
            <div style={{ marginBottom: '1rem' }}>
              {scanning ? (
                <button type="button" onClick={() => setScanning(false)}>
                  Parar Câmera
                </button>
              ) : (
                <button type="button" onClick={() => setScanning(true)}>
                  Ativar Câmera
                </button>
              )}
              {scannedCode && (
                <span style={{ marginLeft: '1rem' }}>Último código: {scannedCode}</span>
              )}
            </div>
            {scanning && (
              <div style={{ marginBottom: '1rem' }}>
                <video ref={videoRef} style={{ maxWidth: '100%', border: '1px solid #ccc' }} />
              </div>
            )}
            <div style={{ position: 'relative', maxWidth: '400px', marginBottom: '1rem' }}>
              <label>
                Buscar produto:
                <input
                  type="text"
                  value={saleInput}
                  onChange={(e) => setSaleInput(e.target.value)}
                  placeholder="Digite nome ou SKU"
                  style={{ width: '100%', padding: '0.5rem' }}
                />
              </label>
              {saleInput && filteredProducts.length > 0 && (
                <ul className="suggestions">
                  {filteredProducts.slice(0, 6).map((prod) => (
                    <li key={prod.id} onClick={() => addSaleItem(prod)}>
                      {prod.sku} - {prod.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Qtd</th>
                  <th>Unitário</th>
                  <th>Total</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {saleItems.length === 0 ? (
                  <tr>
                    <td colSpan="5">Nenhum item</td>
                  </tr>
                ) : (
                  saleItems.map((item) => (
                    <tr key={item.id}>
                      <td>{item.sku} - {item.name}</td>
                      <td>
                        <button type="button" onClick={() => changeSaleItemQty(item.id, -1)}>-</button>
                        <span style={{ margin: '0 0.5rem' }}>{item.quantity}</span>
                        <button type="button" onClick={() => changeSaleItemQty(item.id, 1)}>+</button>
                      </td>
                      <td>{(item.sale_price != null ? item.sale_price : item.price).toFixed(2)}</td>
                      <td>{(((item.sale_price != null ? item.sale_price : item.price) * item.quantity).toFixed(2))}</td>
                      <td>
                        <button type="button" onClick={() => removeSaleItem(item.id)}>Remover</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <div style={{ marginTop: '1rem', fontWeight: 'bold' }}>Total: R$ {saleTotal}</div>
            <div style={{ marginTop: '1rem' }}>
              <label>
                Forma de pagamento:
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  style={{ marginLeft: '0.5rem' }}
                >
                  <option value="cash">Dinheiro</option>
                  <option value="card">Cartão</option>
                  <option value="credit">Crédito</option>
                </select>
              </label>
            </div>
            {paymentMethod === 'card' && (
              <div style={{ marginTop: '0.5rem' }}>
                <label>
                  Máquina:
                  <select
                    value={saleCardMachine}
                    onChange={(e) => setSaleCardMachine(e.target.value)}
                    style={{ marginLeft: '0.5rem' }}
                  >
                    <option value="">Selecione</option>
                    {cardMachines.map((m) => (
                      <option key={m.name} value={m.name}>{`${m.name} (${(m.rate * 100).toFixed(2)}%)`}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <div style={{ marginTop: '1rem' }}>
              <button type="button" onClick={finalizeSale} style={{ marginRight: '0.5rem' }}>Concluir venda</button>
              <button type="button" onClick={resetSale}>Cancelar</button>
            </div>
          </div>
        )}

        {/* Cadastros wrapper with sub‑navigation */}
        {activeTab === 'cadastro' && (
          <div className="cadastro-wrapper">
            <h2>Cadastros</h2>
            <div className="sub-nav">
              <button
                className={cadastroTab === 'produtos' ? 'active' : ''}
                onClick={() => setCadastroTab('produtos')}
              >Produtos</button>
              <button
                className={cadastroTab === 'clientes' ? 'active' : ''}
                onClick={() => setCadastroTab('clientes')}
              >Clientes</button>
              <button
                className={cadastroTab === 'fornecedores' ? 'active' : ''}
                onClick={() => setCadastroTab('fornecedores')}
              >Fornecedores</button>
              <button
                className={cadastroTab === 'recursos' ? 'active' : ''}
                onClick={() => setCadastroTab('recursos')}
              >Recursos</button>
              <button
                className={cadastroTab === 'custos' ? 'active' : ''}
                onClick={() => setCadastroTab('custos')}
              >Centros de Custo</button>
            </div>
          </div>
        )}
        {/* Products module now inside Cadastros */}
        {activeTab === 'cadastro' && cadastroTab === 'produtos' && (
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
                Imagem (opcional):
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    const formData = new FormData();
                    formData.append('image', file);
                    try {
                      const { data } = await axios.post('/api/products/recognize', formData, {
                        headers: { 'Content-Type': 'multipart/form-data' }
                      });
                      if (data.name) {
                        setProductForm((prev) => ({ ...prev, name: data.name }));
                      }
                      setProductSuggestion(data);
                    } catch (error) {
                      console.warn('Erro ao reconhecer imagem', error);
                    }
                  }}
                />
              </label>
              <label>
                Preço de venda (unitário):
                <input
                  type="number"
                  step="0.01"
                  value={productForm.price}
                  onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                  required
                />
              </label>
              <label>
                Preço de custo:
                <input
                  type="number"
                  step="0.01"
                  value={productForm.cost}
                  onChange={(e) => setProductForm({ ...productForm, cost: e.target.value })}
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
              <label>
                Tipo de venda:
                <select
                  value={productForm.isFractional ? 'fractional' : 'whole'}
                  onChange={(e) => setProductForm({ ...productForm, isFractional: e.target.value === 'fractional' })}
                >
                  <option value="whole">Inteiro</option>
                  <option value="fractional">Fracionado</option>
                </select>
              </label>
              <label>
                Margem de lucro (%)
                <input
                  type="number"
                  step="0.01"
                  value={productForm.margin}
                  onChange={(e) => setProductForm({ ...productForm, margin: e.target.value })}
                />
              </label>
              <label>
                Máquina de cartão:
                <select
                  value={productForm.cardMachine}
                  onChange={(e) => setProductForm({ ...productForm, cardMachine: e.target.value })}
                >
                  <option value="">Selecione</option>
                  {cardMachines.map((m) => (
                    <option key={m.name} value={m.name}>{`${m.name} (${(m.rate * 100).toFixed(2)}%)`}</option>
                  ))}
                </select>
              </label>
              {salePriceSuggested && (
                <p>Preço sugerido de venda: <strong>R$ {salePriceSuggested}</strong></p>
              )}
              <button type="submit">Salvar Produto</button>
            </form>
            <h3>Produtos cadastrados</h3>
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Nome</th>
                  <th>Preço venda</th>
                  <th>Preço custo</th>
                  <th>Margem (%)</th>
                  <th>Máquina</th>
                  <th>Preço sugerido</th>
                  <th>Estoque</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>{p.sku}</td>
                    <td>{p.name}</td>
                    <td>{p.price?.toFixed(2)}</td>
                    <td>{p.cost?.toFixed(2) || '-'}</td>
                    <td>{p.margin != null ? p.margin : '-'}</td>
                    <td>{p.card_machine || '-'}</td>
                    <td>{p.sale_price != null ? p.sale_price.toFixed(2) : '-'}</td>
                    <td>{p.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {/* Customers module now inside Cadastros */}
        {activeTab === 'cadastro' && cadastroTab === 'clientes' && (
          <div className="customers">
            <h2>Cadastro de Clientes</h2>
            <form onSubmit={handleCustomerSubmit} className="form">
              <label>
                Nome:
                <input
                  type="text"
                  value={customerForm.name}
                  onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })}
                  required
                />
              </label>
              <label>
                Documento (CPF/CNPJ):
                <input
                  type="text"
                  value={customerForm.document}
                  onChange={(e) => setCustomerForm({ ...customerForm, document: e.target.value })}
                />
              </label>
              <label>
                E‑mail:
                <input
                  type="email"
                  value={customerForm.email}
                  onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })}
                />
              </label>
              <label>
                Telefone:
                <input
                  type="text"
                  value={customerForm.phone}
                  onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                />
              </label>
              <button type="submit">Salvar Cliente</button>
            </form>
            <h3>Clientes cadastrados</h3>
            {customers.length === 0 ? (
              <p>Nenhum cliente cadastrado.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Documento</th>
                    <th>E‑mail</th>
                    <th>Telefone</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{c.document || '-'}</td>
                      <td>{c.email || '-'}</td>
                      <td>{c.phone || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        {/* Suppliers module now inside Cadastros */}
        {activeTab === 'cadastro' && cadastroTab === 'fornecedores' && (
          <div className="suppliers">
            <h2>Cadastro de Fornecedores</h2>
            <form onSubmit={handleSupplierSubmit} className="form">
              <label>
                Nome:
                <input
                  type="text"
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                  required
                />
              </label>
              <label>
                CNPJ:
                <input
                  type="text"
                  value={supplierForm.cnpj}
                  onChange={(e) => setSupplierForm({ ...supplierForm, cnpj: e.target.value })}
                />
              </label>
              <label>
                E‑mail:
                <input
                  type="email"
                  value={supplierForm.email}
                  onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                />
              </label>
              <label>
                Telefone:
                <input
                  type="text"
                  value={supplierForm.phone}
                  onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                />
              </label>
              <button type="submit">Salvar Fornecedor</button>
            </form>
            <h3>Fornecedores cadastrados</h3>
            {suppliers.length === 0 ? (
              <p>Nenhum fornecedor cadastrado.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>CNPJ</th>
                    <th>E‑mail</th>
                    <th>Telefone</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((s) => (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      <td>{s.cnpj || '-'}</td>
                      <td>{s.email || '-'}</td>
                      <td>{s.phone || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Resource Centers module (Cadastros) */}
        {activeTab === 'cadastro' && cadastroTab === 'recursos' && (
          <div className="resource-centers">
            <h2>Cadastro de Centros de Recursos</h2>
            <form onSubmit={handleResourceCenterSubmit} className="form" style={{ maxWidth: '500px' }}>
              <label>
                Nome:
                <input
                  type="text"
                  value={resourceCenterForm.name}
                  onChange={(e) => setResourceCenterForm({ ...resourceCenterForm, name: e.target.value })}
                  required
                />
              </label>
              <label>
                Descrição:
                <input
                  type="text"
                  value={resourceCenterForm.description}
                  onChange={(e) => setResourceCenterForm({ ...resourceCenterForm, description: e.target.value })}
                />
              </label>
              <label>
                Capacidade (h):
                <input
                  type="number"
                  step="0.1"
                  value={resourceCenterForm.capacity}
                  onChange={(e) => setResourceCenterForm({ ...resourceCenterForm, capacity: e.target.value })}
                />
              </label>
              <label>
                Custo/h (R$):
                <input
                  type="number"
                  step="0.01"
                  value={resourceCenterForm.costRate}
                  onChange={(e) => setResourceCenterForm({ ...resourceCenterForm, costRate: e.target.value })}
                />
              </label>
              <button type="submit">Adicionar Centro de Recursos</button>
            </form>
            {resourceCenters.length > 0 && (
              <table style={{ marginTop: '0.5rem' }}>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Nome</th>
                    <th>Descrição</th>
                    <th>Capacidade</th>
                    <th>Custo/h</th>
                  </tr>
                </thead>
                <tbody>
                  {resourceCenters.map((rc) => (
                    <tr key={rc.id}>
                      <td>{rc.id}</td>
                      <td>{rc.name}</td>
                      <td>{rc.description || '-'}</td>
                      <td>{rc.capacity || '-'}</td>
                      <td>{rc.cost_rate || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Cost Centers module (Cadastros) */}
        {activeTab === 'cadastro' && cadastroTab === 'custos' && (
          <div className="cost-centers">
            <h2>Cadastro de Centros de Custos</h2>
            <form onSubmit={handleCostCenterSubmit} className="form" style={{ maxWidth: '500px' }}>
              <label>
                Nome:
                <input
                  type="text"
                  value={costCenterForm.name}
                  onChange={(e) => setCostCenterForm({ ...costCenterForm, name: e.target.value })}
                  required
                />
              </label>
              <label>
                Descrição:
                <input
                  type="text"
                  value={costCenterForm.description}
                  onChange={(e) => setCostCenterForm({ ...costCenterForm, description: e.target.value })}
                />
              </label>
              <button type="submit">Adicionar Centro de Custos</button>
            </form>
            {costCenters.length > 0 && (
              <table style={{ marginTop: '0.5rem' }}>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Nome</th>
                    <th>Descrição</th>
                  </tr>
                </thead>
                <tbody>
                  {costCenters.map((cc) => (
                    <tr key={cc.id}>
                      <td>{cc.id}</td>
                      <td>{cc.name}</td>
                      <td>{cc.description || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        {/* Accounts payable module */}
        {activeTab === 'ap' && (
          <div className="ap">
            <h2>Contas a Pagar</h2>
            <form onSubmit={handleApSubmit} className="form">
              <label>
                Descrição:
                <input
                  type="text"
                  value={apForm.description}
                  onChange={(e) => setApForm({ ...apForm, description: e.target.value })}
                  required
                />
              </label>
              <label>
                Data de vencimento:
                <input
                  type="date"
                  value={apForm.dueDate}
                  onChange={(e) => setApForm({ ...apForm, dueDate: e.target.value })}
                  required
                />
              </label>
              <label>
                Valor (R$):
                <input
                  type="number"
                  step="0.01"
                  value={apForm.amount}
                  onChange={(e) => setApForm({ ...apForm, amount: e.target.value })}
                  required
                />
              </label>
              <button type="submit">Adicionar Conta</button>
            </form>
            <h3>Contas cadastradas</h3>
            {accountsPayable.length === 0 ? (
              <p>Nenhuma conta cadastrada.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Descrição</th>
                    <th>Vencimento</th>
                    <th>Valor</th>
                    <th>ICMS</th>
                    <th>PIS</th>
                    <th>COFINS</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {accountsPayable.map((ap) => (
                    <tr key={ap.id}>
                      <td>{ap.description}</td>
                      <td>{ap.due_date}</td>
                      <td>{ap.amount.toFixed(2)}</td>
                      <td>{ap.tax_icms.toFixed(2)}</td>
                      <td>{ap.tax_pis.toFixed(2)}</td>
                      <td>{ap.tax_cofins.toFixed(2)}</td>
                      <td>{ap.total.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        {/* Accounts receivable module */}
        {activeTab === 'ar' && (
          <div className="ar">
            <h2>Contas a Receber</h2>
            {accountsReceivable.length === 0 ? (
              <p>Nenhuma conta a receber.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Descrição</th>
                    <th>Vencimento</th>
                    <th>Valor</th>
                    <th>Máquina</th>
                    <th>Venda</th>
                  </tr>
                </thead>
                <tbody>
                  {accountsReceivable.map((ar) => (
                    <tr key={ar.id}>
                      <td>{ar.description}</td>
                      <td>{ar.due_date}</td>
                      <td>{ar.amount.toFixed(2)}</td>
                      <td>{ar.card_machine || '-'}</td>
                      <td>{ar.sale_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Stock control module */}
        {activeTab === 'stock' && (
          <div className="stock">
            <h2>Controle de Estoque</h2>
            <form onSubmit={handleStockSubmit} className="form" style={{ maxWidth: '500px' }}>
              <label>
                Tipo:
                <select value={stockForm.type} onChange={(e) => setStockForm({ ...stockForm, type: e.target.value })}>
                  <option value="entrada">Entrada</option>
                  <option value="saida">Saída</option>
                  <option value="transferencia">Transferência</option>
                </select>
              </label>
              <label>
                Produto:
                <select
                  value={stockForm.productId}
                  onChange={(e) => setStockForm({ ...stockForm, productId: e.target.value })}
                  required
                >
                  <option value="">Selecione</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{`${p.sku} - ${p.name}`}</option>
                  ))}
                </select>
              </label>
              <label>
                Quantidade:
                <input
                  type="number"
                  value={stockForm.quantity}
                  onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })}
                  required
                />
              </label>
              <label>
                Data:
                <input
                  type="date"
                  value={stockForm.date}
                  onChange={(e) => setStockForm({ ...stockForm, date: e.target.value })}
                  required
                />
              </label>
              {(stockForm.type === 'saida' || stockForm.type === 'transferencia') && (
                <label>
                  Local origem:
                  <input
                    type="text"
                    value={stockForm.sourceLocation}
                    onChange={(e) => setStockForm({ ...stockForm, sourceLocation: e.target.value })}
                  />
                </label>
              )}
              {(stockForm.type === 'entrada' || stockForm.type === 'transferencia') && (
                <label>
                  Local destino:
                  <input
                    type="text"
                    value={stockForm.destLocation}
                    onChange={(e) => setStockForm({ ...stockForm, destLocation: e.target.value })}
                  />
                </label>
              )}
              <label>
                Documento:
                <input
                  type="text"
                  value={stockForm.document}
                  onChange={(e) => setStockForm({ ...stockForm, document: e.target.value })}
                />
              </label>
              <label>
                Observações:
                <input
                  type="text"
                  value={stockForm.notes}
                  onChange={(e) => setStockForm({ ...stockForm, notes: e.target.value })}
                />
              </label>
              <button type="submit">Registrar movimentação</button>
            </form>
            <h3 style={{ marginTop: '1rem' }}>Movimentações</h3>
            {stockMovements.length === 0 ? (
              <p>Nenhuma movimentação registrada.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Tipo</th>
                    <th>Produto</th>
                    <th>Qtd</th>
                    <th>Data</th>
                    <th>Origem</th>
                    <th>Destino</th>
                    <th>Doc</th>
                    <th>Obs</th>
                  </tr>
                </thead>
                <tbody>
                  {stockMovements.map((m) => (
                    <tr key={m.id}>
                      <td>{m.id}</td>
                      <td>{m.type}</td>
                      <td>{m.product_sku} - {m.product_name}</td>
                      <td>{m.quantity}</td>
                      <td>{m.date}</td>
                      <td>{m.source_location || '-'}</td>
                      <td>{m.dest_location || '-'}</td>
                      <td>{m.document || '-'}</td>
                      <td>{m.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Production module with sub‑navigation for Orders and Apontamentos */}
        {activeTab === 'production' && (
          <div className="production">
            <h2>Produção</h2>
            <div className="sub-nav">
              <button
                className={productionTab === 'orders' ? 'active' : ''}
                onClick={() => setProductionTab('orders')}
              >Ordens de Produção</button>
              <button
                className={productionTab === 'apontamentos' ? 'active' : ''}
                onClick={() => setProductionTab('apontamentos')}
              >Apontamentos</button>
            </div>
            {/* Orders sub‑tab */}
            {productionTab === 'orders' && (
              <div className="production-orders">
                {/* Formulário para criar ordem de produção */}
                <h3>Nova Ordem de Produção</h3>
                <form onSubmit={handleProductionOrderSubmit} className="form" style={{ maxWidth: '500px' }}>
                  <label>
                    Produto:
                    <select
                      value={productionOrderForm.productId}
                      onChange={(e) => setProductionOrderForm({ ...productionOrderForm, productId: e.target.value })}
                      required
                    >
                      <option value="">Selecione</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{`${p.sku} - ${p.name}`}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Quantidade:
                    <input
                      type="number"
                      value={productionOrderForm.quantity}
                      onChange={(e) => setProductionOrderForm({ ...productionOrderForm, quantity: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Data de início:
                    <input
                      type="date"
                      value={productionOrderForm.startDate}
                      onChange={(e) => setProductionOrderForm({ ...productionOrderForm, startDate: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Data de término:
                    <input
                      type="date"
                      value={productionOrderForm.endDate}
                      onChange={(e) => setProductionOrderForm({ ...productionOrderForm, endDate: e.target.value })}
                    />
                  </label>
                  <label>
                    Centro de custo:
                    <select
                      value={productionOrderForm.costCenterId}
                      onChange={(e) => setProductionOrderForm({ ...productionOrderForm, costCenterId: e.target.value })}
                    >
                      <option value="">Nenhum</option>
                      {costCenters.map((cc) => (
                        <option key={cc.id} value={cc.id}>{cc.name}</option>
                      ))}
                    </select>
                  </label>
                    <button type="submit">Criar Ordem de Produção</button>
                </form>
                {/* Listagem de ordens */}
                {productionOrders.length > 0 && (
                  <table style={{ marginTop: '0.5rem' }}>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Produto</th>
                        <th>Qtd</th>
                        <th>Início</th>
                        <th>Término</th>
                        <th>Centro de Custo</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {productionOrders.map((po) => (
                        <tr key={po.id}>
                          <td>{po.id}</td>
                          <td>{po.product_sku} - {po.product_name}</td>
                          <td>{po.quantity}</td>
                          <td>{po.start_date}</td>
                          <td>{po.end_date || '-'}</td>
                          <td>{po.cost_center_name || '-'}</td>
                          <td>{po.status || 'planned'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
            {/* Apontamentos sub‑tab */}
            {productionTab === 'apontamentos' && (
              <div className="production-logs">
                <h3>Registrar Apontamento</h3>
                <form onSubmit={handleProductionLogSubmit} className="form" style={{ maxWidth: '500px' }}>
                  <label>
                    Ordem de produção:
                    <select
                      value={productionLogForm.productionOrderId}
                      onChange={(e) => setProductionLogForm({ ...productionLogForm, productionOrderId: e.target.value })}
                      required
                    >
                      <option value="">Selecione</option>
                      {productionOrders.map((po) => (
                        <option key={po.id} value={po.id}>{`#${po.id} - ${po.product_name}`}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Centro de recursos:
                    <select
                      value={productionLogForm.resourceCenterId}
                      onChange={(e) => setProductionLogForm({ ...productionLogForm, resourceCenterId: e.target.value })}
                      required
                    >
                      <option value="">Selecione</option>
                      {resourceCenters.map((rc) => (
                        <option key={rc.id} value={rc.id}>{rc.name}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Início:
                    <input
                      type="datetime-local"
                      value={productionLogForm.startTime}
                      onChange={(e) => setProductionLogForm({ ...productionLogForm, startTime: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Fim:
                    <input
                      type="datetime-local"
                      value={productionLogForm.endTime}
                      onChange={(e) => setProductionLogForm({ ...productionLogForm, endTime: e.target.value })}
                    />
                  </label>
                  <label>
                    Quantidade produzida:
                    <input
                      type="number"
                      step="0.01"
                      value={productionLogForm.quantity}
                      onChange={(e) => setProductionLogForm({ ...productionLogForm, quantity: e.target.value })}
                    />
                  </label>
                  <label>
                    Sucata/refugo:
                    <input
                      type="number"
                      step="0.01"
                      value={productionLogForm.scrap}
                      onChange={(e) => setProductionLogForm({ ...productionLogForm, scrap: e.target.value })}
                    />
                  </label>
                  <label>
                    Operador:
                    <input
                      type="text"
                      value={productionLogForm.operator}
                      onChange={(e) => setProductionLogForm({ ...productionLogForm, operator: e.target.value })}
                    />
                  </label>
                    <label>
                    Observações:
                    <input
                      type="text"
                      value={productionLogForm.notes}
                      onChange={(e) => setProductionLogForm({ ...productionLogForm, notes: e.target.value })}
                    />
                  </label>
                  <button type="submit">Registrar Apontamento</button>
                </form>
                {/* Listagem de apontamentos */}
                <h3 style={{ marginTop: '1rem' }}>Apontamentos Registrados</h3>
                {productionLogs.length === 0 ? (
                  <p>Nenhum apontamento registrado.</p>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Ordem</th>
                        <th>Centro</th>
                        <th>Início</th>
                        <th>Fim</th>
                        <th>Qtd</th>
                        <th>Sucata</th>
                        <th>Operador</th>
                        <th>Obs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {productionLogs.map((log) => (
                        <tr key={log.id}>
                          <td>{log.id}</td>
                          <td>{log.production_order_id}</td>
                          <td>{log.resource_center_name || '-'}</td>
                          <td>{log.start_time}</td>
                          <td>{log.end_time || '-'}</td>
                          <td>{log.quantity != null ? log.quantity : '-'}</td>
                          <td>{log.scrap != null ? log.scrap : '-'}</td>
                          <td>{log.operator || '-'}</td>
                          <td>{log.notes || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        )}
        {/* Sales report module */}
        {activeTab === 'sales' && (
          <div className="sales-report">
            <h2>Relatório de Vendas</h2>
            {sales.length === 0 ? (
              <p>Nenhuma venda registrada.</p>
            ) : (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Data</th>
                      <th>Forma</th>
                      <th>Máquina</th>
                      <th>Valor</th>
                      <th>Vencimento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sales.map((s) => {
                      const receivable = accountsReceivable.find((ar) => ar.sale_id === s.id);
                      const due = receivable ? receivable.due_date : '-';
                      return (
                        <tr key={s.id}>
                          <td>{s.id}</td>
                          <td>{new Date(s.date).toLocaleString()}</td>
                          <td>{s.payment_method}</td>
                          <td>{s.card_machine || '-'}</td>
                          <td>{s.total.toFixed(2)}</td>
                          <td>{due}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <button type="button" onClick={() => window.print()} style={{ marginTop: '1rem' }}>
                  Imprimir relatório
                </button>
              </>
            )}
          </div>
        )}
        {/* Settings module */}
        {activeTab === 'settings' && (
          <div className="settings">
            <h2>Configurações</h2>
            {/* User management */}
            <h3>Usuários</h3>
            <form onSubmit={handleUserSettingsSubmit} className="form" style={{ maxWidth: '400px' }}>
              <label>
                Nome:
                <input
                  type="text"
                  value={userSettingsForm.name}
                  onChange={(e) => setUserSettingsForm({ ...userSettingsForm, name: e.target.value })}
                  required
                />
              </label>
              <label>
                E‑mail:
                <input
                  type="email"
                  value={userSettingsForm.email}
                  onChange={(e) => setUserSettingsForm({ ...userSettingsForm, email: e.target.value })}
                  required
                />
              </label>
              <label>
                Papel (role):
                <select
                  value={userSettingsForm.role}
                  onChange={(e) => setUserSettingsForm({ ...userSettingsForm, role: e.target.value })}
                >
                  <option value="cashier">Caixa</option>
                  <option value="manager">Gerente</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <button type="submit">Adicionar Usuário</button>
            </form>
            {usersList.length === 0 ? (
              <p>Nenhum usuário cadastrado.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>E‑mail</th>
                    <th>Papel</th>
                  </tr>
                </thead>
                <tbody>
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td>{u.name}</td>
                      <td>{u.email}</td>
                      <td>{u.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ marginTop: '1rem' }}>
              <button
                type="button"
                onClick={handleLogout}
                style={{ background: '#dc3545', color: '#fff', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px' }}
              >
                Sair
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}