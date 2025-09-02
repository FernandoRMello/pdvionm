import React, { useState } from 'react';
import axios from 'axios';
import './intelligent-registration.css';

/**
 * IntelligentCompanyRegistration
 *
 * This component implements a multi‑step company registration flow that leverages
 * AI to enhance the company data and provide configuration suggestions based on
 * the CNPJ, business size and CNAE. It integrates with the stub endpoints
 * defined on the Express backend (see /api/ai/analyze-company and
 * /api/company/register-intelligent).
 *
 * Steps:
 * 1. Collect CNPJ and basic info or optionally upload a business document.
 * 2. Display the enhanced data returned from the AI service along with
 *    configuration suggestions. The user can accept or reject individual
 *    suggestions.
 * 3. Submit the registration. On success, the provided onComplete callback
 *    is invoked with the newly created company record.
 */
export default function IntelligentCompanyRegistration({ onComplete }) {
  const [step, setStep] = useState(1);
  const [companyData, setCompanyData] = useState({
    cnpj: '',
    name: '',
    tradingName: '',
    email: '',
    phone: '',
    address: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
    zipCode: '',
    cnae: '',
    businessSize: '',
    businessCategory: ''
  });
  const [documentFile, setDocumentFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [selectedSuggestions, setSelectedSuggestions] = useState([]);
  const [error, setError] = useState(null);

  // Handle CNPJ change and update company data
  const handleChange = (e) => {
    const { name, value } = e.target;
    setCompanyData((prev) => ({ ...prev, [name]: value }));
  };

  // Call the AI service to analyze the entered company data
  const handleAnalyzeCompany = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Primeiro faça lookup do CNPJ para preencher os dados básicos
      let prefilled = { ...companyData };
      if (companyData.cnpj) {
        try {
          const { data: lookup } = await axios.get(`/api/cnpj/${companyData.cnpj}`);
          prefilled = { ...prefilled, ...lookup };
        } catch (lookupErr) {
          console.warn('Falha ao buscar dados do CNPJ', lookupErr);
        }
      }
      // Chama a análise de IA com os dados preenchidos
      const { data } = await axios.post('/api/ai/analyze-company', prefilled);
      // enhancedData pode conter businessSize e outras infos
      setCompanyData((prev) => ({ ...prev, ...prefilled, ...data.enhancedData }));
      setAiSuggestions(data.suggestions || []);
      setSelectedSuggestions(data.suggestions || []);
      setStep(2);
    } catch (err) {
      console.error(err);
      setError('Falha ao analisar dados da empresa.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle document upload and call the AI document processing endpoint
  const handleProcessDocument = async () => {
    if (!documentFile) return;
    setIsLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('image', documentFile);
      const { data } = await axios.post('/api/ai/process-business-document', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      // Populate extracted data and suggestions
      setCompanyData((prev) => ({ ...prev, ...data.extractedData }));
      setAiSuggestions(data.suggestions || []);
      setSelectedSuggestions(data.suggestions || []);
      setStep(2);
    } catch (err) {
      console.error(err);
      setError('Falha ao processar documento.');
    } finally {
      setIsLoading(false);
    }
  };

  // Submit the final registration with selected suggestions
  const handleRegisterCompany = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const payload = {
        ...companyData,
        aiSuggestions: selectedSuggestions,
        aiConfidence: 0.8
      };
      const { data } = await axios.post('/api/company/register-intelligent', payload);
      setStep(3);
      // Inform parent about the created company (id and data)
      if (onComplete) onComplete(data);
    } catch (err) {
      console.error(err);
      setError('Erro ao registrar empresa.');
    } finally {
      setIsLoading(false);
    }
  };

  // Toggle suggestion selection
  const toggleSuggestion = (sugg) => {
    setSelectedSuggestions((prev) => {
      const exists = prev.find((item) => item.id === sugg.id);
      if (exists) {
        return prev.filter((item) => item.id !== sugg.id);
      }
      return [...prev, sugg];
    });
  };

  return (
    <div className="intelligent-registration">
      {step === 1 && (
        <div className="step">
          <h2>Cadastro Inteligente da Empresa</h2>
          <p>Informe o CNPJ e dados básicos ou faça upload de um documento fiscal para
            preenchimento automático. A IA irá sugerir configurações ideais para o seu
            negócio.</p>
          <div className="form-group">
            <label>
              CNPJ:
              <input type="text" name="cnpj" value={companyData.cnpj} onChange={handleChange} />
            </label>
            <label>
              Razão social:
              <input type="text" name="name" value={companyData.name} onChange={handleChange} />
            </label>
            <label>
              Nome fantasia:
              <input type="text" name="tradingName" value={companyData.tradingName} onChange={handleChange} />
            </label>
            <label>
              E‑mail:
              <input type="email" name="email" value={companyData.email} onChange={handleChange} />
            </label>
            <label>
              Telefone:
              <input type="text" name="phone" value={companyData.phone} onChange={handleChange} />
            </label>
            <label>
              Documento fiscal (opcional):
              <input type="file" accept="image/*,application/pdf" onChange={(e) => setDocumentFile(e.target.files[0])} />
            </label>
          </div>
          {error && <div className="error">{error}</div>}
          <div className="actions">
            <button type="button" onClick={handleAnalyzeCompany} disabled={isLoading}>Analisar Dados</button>
            {documentFile && (
              <button type="button" onClick={handleProcessDocument} disabled={isLoading}>Processar Documento</button>
            )}
            {/* Botão para prosseguir sem IA */}
            <button type="button" onClick={() => { setStep(2); setAiSuggestions([]); setSelectedSuggestions([]); }} disabled={isLoading}>
              Continuar
            </button>
          </div>
          {isLoading && <div className="loader">Analisando…</div>}
        </div>
      )}
      {step === 2 && (
        <div className="step">
          <h2>Revise e confirme os dados</h2>
          <div className="form-group">
            <label>
              CNPJ:
              <input type="text" name="cnpj" value={companyData.cnpj} onChange={handleChange} />
            </label>
            <label>
              Razão social:
              <input type="text" name="name" value={companyData.name} onChange={handleChange} />
            </label>
            <label>
              Nome fantasia:
              <input type="text" name="tradingName" value={companyData.tradingName} onChange={handleChange} />
            </label>
            <label>
              E‑mail:
              <input type="email" name="email" value={companyData.email} onChange={handleChange} />
            </label>
            <label>
              CNAE:
              <input type="text" name="cnae" value={companyData.cnae} onChange={handleChange} />
            </label>
            <label>
              Porte:
              <input type="text" name="businessSize" value={companyData.businessSize} onChange={handleChange} />
            </label>
            <label>
              Endereço:
              <input type="text" name="address" value={companyData.address} onChange={handleChange} />
            </label>
            <label>
              Cidade:
              <input type="text" name="city" value={companyData.city} onChange={handleChange} />
            </label>
            <label>
              Estado:
              <input type="text" name="state" value={companyData.state} onChange={handleChange} />
            </label>
          </div>
          {aiSuggestions && aiSuggestions.length > 0 && (
            <div className="suggestions">
              <h3>Sugestões da IA</h3>
              <ul>
                {aiSuggestions.map((sugg) => (
                  <li key={sugg.id} className={selectedSuggestions.find((s) => s.id === sugg.id) ? 'selected' : ''} onClick={() => toggleSuggestion(sugg)}>
                    <strong>{sugg.title}</strong>: {sugg.description}
                  </li>
                ))}
              </ul>
              <p>Clique em cada item para aceitar ou rejeitar.</p>
            </div>
          )}
          {error && <div className="error">{error}</div>}
          <div className="actions">
            <button type="button" onClick={() => setStep(1)}>Voltar</button>
            <button type="button" onClick={handleRegisterCompany} disabled={isLoading}>Registrar Empresa</button>
          </div>
          {isLoading && <div className="loader">Registrando…</div>}
        </div>
      )}
      {step === 3 && (
        <div className="step">
          <h2>Cadastro concluído</h2>
          <p>Empresa registrada com sucesso!</p>
          <button type="button" onClick={() => setStep(1)}>Cadastrar outra</button>
        </div>
      )}
    </div>
  );
}