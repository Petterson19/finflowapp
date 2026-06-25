/**
 * Regras de Orçamento e Categorização (Domain Model / Business Rules)
 * Finflow Clean Architecture
 */

// Categorias padrão com cores associadas (HEX) e palavras-chave para classificação automática
const DEFAULT_CATEGORIES = {
    'Alimentação': { color: '#ef4444', icon: 'utensils', keywords: ['ifood', 'mercado', 'restaurante', 'padaria', 'pao de acucar', 'carrefour', 'extra', 'mcdonald', 'burger king', 'supermercado', 'hortifruti', 'adega', 'assai', 'atacadao', 'zona sul'] },
    'Transporte': { color: '#3b82f6', icon: 'car', keywords: ['uber', '99taxis', '99app', 'cabify', 'combustivel', 'posto', 'shell', 'petrobras', 'ipiranga', 'metro', 'subway', 'pedagio', 'semparar', 'veloe', 'estacionamento'] },
    'Moradia': { color: '#10b981', icon: 'home', keywords: ['aluguel', 'condominio', 'luz', 'energia', 'enel', 'light', 'agua', 'sabesp', 'gas', 'copasa', 'sanepar', 'eletropaulo', 'internet', 'net', 'claro', 'vivo', 'fibra'] },
    'Lazer & Viagem': { color: '#f59e0b', icon: 'palmtree', keywords: ['netflix', 'spotify', 'cinema', 'ingresso', 'hotel', 'decolar', 'airbnb', 'passagem', 'show', 'teatro', 'bar', 'choperia', 'pub', 'clube', 'steam', 'playstation', 'xbox'] },
    'Saúde': { color: '#06b6d4', icon: 'heart-pulse', keywords: ['farmacia', 'droga', 'drogasil', 'pague menos', 'sao paulo', 'raia', 'medico', 'consulta', 'hospital', 'exame', 'laboratorio', 'odonto', 'dentista', 'unimed', 'bradesco saude'] },
    'Educação': { color: '#8b5cf6', icon: 'graduation-cap', keywords: ['escola', 'faculdade', 'curso', 'udemy', 'coursera', 'livro', 'livraria', 'mensalidade', 'idiomas', 'ingles'] },
    'Compras': { color: '#ec4899', icon: 'shopping-bag', keywords: ['amazon', 'mercado livre', 'shopee', 'aliexpress', 'shein', 'magalu', 'magazine', 'casas bahia', 'loja', 'vestuario', 'roupa', 'calcado', 'renner', 'riachuelo', 'c&a', 'zara'] },
    'Investimentos': { color: '#10b981', icon: 'wallet', keywords: ['tesouro', 'xp', 'rico', 'nu invest', 'clear', 'investimento', 'fundo', 'acoes', 'b3'] },
    'Receitas': { color: '#22c55e', icon: 'arrow-down-circle', keywords: ['salario', 'pix recebido', 'transferência recebida', 'ted recebido', 'rendimento', 'reembolso', 'dividendos', 'proventos'] },
    'Outros': { color: '#6b7280', icon: 'help-circle', keywords: [] }
};

class Budget {
    /**
     * @param {Object} [limits] - Limites personalizados por categoria
     */
    constructor(limits = {}) {
        this.categories = { ...DEFAULT_CATEGORIES };
        this.limits = {}; // Categoria -> Limite de gastos mensal (R$)
        
        // Inicializa limites padrão (0 = sem limite)
        Object.keys(this.categories).forEach(cat => {
            this.limits[cat] = limits[cat] || 0;
        });
    }

    /**
     * Retorna a lista de categorias disponíveis
     * @returns {string[]}
     */
    getCategoryNames() {
        return Object.keys(this.categories);
    }

    /**
     * Retorna os detalhes de uma categoria específica
     * @param {string} name 
     * @returns {Object} {color, icon}
     */
    getCategoryDetails(name) {
        return this.categories[name] || this.categories['Outros'];
    }

    /**
     * Define o limite de orçamento para uma categoria
     * @param {string} category 
     * @param {number} amount 
     */
    setLimit(category, amount) {
        if (this.limits.hasOwnProperty(category)) {
            this.limits[category] = Math.max(0, parseFloat(amount) || 0);
        }
    }

    /**
     * Retorna o limite de uma categoria
     * @param {string} category 
     * @returns {number}
     */
    getLimit(category) {
        return this.limits[category] || 0;
    }

    /**
     * Sugere uma categoria automaticamente com base na descrição da transação
     * @param {string} description 
     * @param {'income'|'expense'} type
     * @returns {string} Categoria sugerida
     */
    suggestCategory(description, type) {
        if (!description) return 'Outros';
        
        const descLower = description.toLowerCase();
        
        // Se for uma receita óbvia
        if (type === 'income') {
            // Verifica se bate com termos de receita primeiro
            const hasIncomeKeyword = this.categories['Receitas'].keywords.some(kw => descLower.includes(kw));
            if (hasIncomeKeyword) return 'Receitas';
        }

        // Tenta encontrar palavras-chave
        for (const [catName, catData] of Object.entries(this.categories)) {
            if (catName === 'Receitas' && type === 'expense') continue; // Não categoriza despesa como Receita
            
            const matched = catData.keywords.some(keyword => descLower.includes(keyword));
            if (matched) {
                return catName;
            }
        }
        
        // Fallbacks baseados em tipo
        if (type === 'income') return 'Receitas';
        
        return 'Outros';
    }
}
