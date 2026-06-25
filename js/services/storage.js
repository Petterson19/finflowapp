/**
 * Serviço de Persistência Local (localStorage)
 * Finflow Clean Architecture
 */
class StorageService {
    constructor() {
        this.KEYS = {
            TRANSACTIONS: 'finflow_transactions',
            GEMINI_API_KEY: 'finflow_gemini_api_key',
            BUDGET_LIMITS: 'finflow_budget_limits',
            CUSTOM_CATEGORIZATION_RULES: 'finflow_custom_rules',
            THEME: 'finflow_theme'
        };
    }

    /**
     * Salva a lista de transações
     * @param {Transaction[]} transactions 
     */
    saveTransactions(transactions) {
        try {
            const data = transactions.map(tx => tx.toJSON());
            localStorage.setItem(this.KEYS.TRANSACTIONS, JSON.stringify(data));
        } catch (e) {
            console.error('Erro ao salvar transações no localStorage', e);
        }
    }

    /**
     * Recupera a lista de transações
     * @returns {Transaction[]}
     */
    getTransactions() {
        try {
            const data = localStorage.getItem(this.KEYS.TRANSACTIONS);
            if (!data) return [];
            
            const parsed = JSON.parse(data);
            return parsed.map(item => new Transaction(item));
        } catch (e) {
            console.error('Erro ao recuperar transações do localStorage', e);
            return [];
        }
    }

    /**
     * Salva a chave de API do Gemini
     * @param {string} key 
     */
    saveGeminiApiKey(key) {
        localStorage.setItem(this.KEYS.GEMINI_API_KEY, key.trim());
    }

    /**
     * Recupera a chave de API do Gemini
     * @returns {string}
     */
    getGeminiApiKey() {
        return localStorage.getItem(this.KEYS.GEMINI_API_KEY) || '';
    }

    /**
     * Limpa a chave do Gemini do storage
     */
    clearGeminiApiKey() {
        localStorage.removeItem(this.KEYS.GEMINI_API_KEY);
    }

    /**
     * Salva os limites de orçamento por categoria
     * @param {Object} limits - Objeto { Categoria: Valor }
     */
    saveBudgetLimits(limits) {
        localStorage.setItem(this.KEYS.BUDGET_LIMITS, JSON.stringify(limits));
    }

    /**
     * Recupera os limites de orçamento
     * @returns {Object}
     */
    getBudgetLimits() {
        try {
            const data = localStorage.getItem(this.KEYS.BUDGET_LIMITS);
            return data ? JSON.parse(data) : {};
        } catch (e) {
            console.error('Erro ao recuperar limites de orçamento', e);
            return {};
        }
    }

    /**
     * Salva regras customizadas de categorização criadas pelo aprendizado do usuário
     * Ex: { "supermercado bh": "Alimentação" }
     * @param {Object} rules 
     */
    saveCustomCategorizationRules(rules) {
        localStorage.setItem(this.KEYS.CUSTOM_CATEGORIZATION_RULES, JSON.stringify(rules));
    }

    /**
     * Recupera as regras customizadas de categorização
     * @returns {Object}
     */
    getCustomCategorizationRules() {
        try {
            const data = localStorage.getItem(this.KEYS.CUSTOM_CATEGORIZATION_RULES);
            return data ? JSON.parse(data) : {};
        } catch (e) {
            return {};
        }
    }

    /**
     * Adiciona uma nova regra customizada com base na edição do usuário
     * @param {string} description 
     * @param {string} category 
     */
    learnCategorizationRule(description, category) {
        if (!description || !category) return;
        const rules = this.getCustomCategorizationRules();
        rules[description.toLowerCase().trim()] = category;
        this.saveCustomCategorizationRules(rules);
    }

    /**
     * Tenta encontrar uma categoria aprendida anteriormente para a descrição fornecida
     * @param {string} description 
     * @returns {string|null} Categoria ou null se não encontrar
     */
    getLearnedCategory(description) {
        if (!description) return null;
        const rules = this.getCustomCategorizationRules();
        const descLower = description.toLowerCase().trim();
        return rules[descLower] || null;
    }

    /**
     * Salva a preferência de tema
     * @param {'dark'|'light'} theme 
     */
    saveTheme(theme) {
        localStorage.setItem(this.KEYS.THEME, theme);
    }

    /**
     * Recupera o tema salvo
     * @returns {'dark'|'light'}
     */
    getTheme() {
        return localStorage.getItem(this.KEYS.THEME) || 'dark';
    }

    /**
     * Apaga todos os dados financeiros do usuário
     */
    clearAllData() {
        localStorage.removeItem(this.KEYS.TRANSACTIONS);
        localStorage.removeItem(this.KEYS.BUDGET_LIMITS);
        localStorage.removeItem(this.KEYS.CUSTOM_CATEGORIZATION_RULES);
    }
}
