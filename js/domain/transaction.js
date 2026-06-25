/**
 * Entidade de Transação (Domain Model)
 * Finflow Clean Architecture
 */
class Transaction {
    /**
     * @param {Object} data
     * @param {string} [data.id] - Identificador único
     * @param {string} data.date - Data no formato YYYY-MM-DD
     * @param {string} data.description - Descrição tratada/amigável
     * @param {string} [data.originalDescription] - Descrição bruta do extrato
     * @param {number} data.value - Valor absoluto da transação (positivo)
     * @param {'income'|'expense'} data.type - Tipo de movimentação: 'income' (crédito) ou 'expense' (débito)
     * @param {string} [data.category] - Categoria associada
     * @param {string} [data.bank] - Banco de origem (ex: 'Nubank', 'Itaú')
     */
    constructor({
        id = null,
        date,
        description,
        originalDescription = null,
        value,
        type,
        category = 'Outros',
        bank = 'Manual'
    }) {
        this.id = id || this._generateUUID();
        this.date = date; // YYYY-MM-DD
        this.description = description.trim();
        this.originalDescription = originalDescription ? originalDescription.trim() : this.description;
        this.value = parseFloat(value);
        this.type = type; // 'income' ou 'expense'
        this.category = category || 'Outros';
        this.bank = bank || 'Manual';
    }

    /**
     * Valida se a transação possui todos os dados necessários e corretos
     * @returns {boolean}
     */
    isValid() {
        if (!this.date || !/^\d{4}-\d{2}-\d{2}$/.test(this.date)) return false;
        if (!this.description) return false;
        if (isNaN(this.value) || this.value <= 0) return false;
        if (this.type !== 'income' && this.type !== 'expense') return false;
        return true;
    }

    /**
     * Converte o objeto para um formato JSON simples
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            date: this.date,
            description: this.description,
            originalDescription: this.originalDescription,
            value: this.value,
            type: this.type,
            category: this.category,
            bank: this.bank
        };
    }

    /**
     * Gera um identificador único simples
     * @private
     * @returns {string}
     */
    _generateUUID() {
        return 'tx-' + Math.random().toString(36).substr(2, 9) + '-' + Date.now().toString(36);
    }

    /**
     * Auxiliar para normalizar e converter string de valor para float
     * @param {string} valStr - Ex: "R$ -1.250,50", "35.50", "250,00 D"
     * @returns {number} Valor absoluto positivo
     */
    static parseValueString(valStr) {
        if (!valStr) return 0;
        
        // Remove símbolos monetários, espaços e caracteres indesejados
        let cleanStr = valStr
            .replace(/R\$/g, '')
            .replace(/\s/g, '')
            .replace(/D/g, '')
            .replace(/C/g, '')
            .replace(/\-/g, ''); // Remove sinal negativo
            
        // Caso use pontuação brasileira: 1.250,50
        if (cleanStr.includes('.') && cleanStr.includes(',')) {
            cleanStr = cleanStr.replace(/\./g, '').replace(/,/g, '.');
        } else if (cleanStr.includes(',')) {
            // Caso seja apenas 250,00
            cleanStr = cleanStr.replace(/,/g, '.');
        }
        
        const parsed = parseFloat(cleanStr);
        return isNaN(parsed) ? 0 : parsed;
    }
}
