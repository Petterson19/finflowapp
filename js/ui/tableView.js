/**
 * View da Tabela de Transações (Edição, Filtro, Paginação e Busca)
 * Finflow Clean Architecture
 */
class TableView {
    /**
     * @param {Budget} budgetInstance 
     * @param {Object} callbacks
     * @param {Function} callbacks.onEdit - Callback ao editar transação: (txId) => void
     * @param {Function} callbacks.onDelete - Callback ao excluir transação: (txId) => void
     */
    constructor(budgetInstance, callbacks) {
        this.budget = budgetInstance;
        this.callbacks = callbacks;

        // Elementos do DOM
        this.tableBody = document.getElementById('transactions-list');
        this.searchInput = document.getElementById('search-transactions');
        this.filterType = document.getElementById('filter-type');
        this.filterCategory = document.getElementById('filter-category');
        
        // Cache local de transações completas
        this.transactions = [];
        
        // Inicializa listeners de filtro
        this.searchInput.addEventListener('input', () => this.applyFilters());
        this.filterType.addEventListener('change', () => this.applyFilters());
        this.filterCategory.addEventListener('change', () => this.applyFilters());
    }

    /**
     * Inicializa os dropdowns de categoria baseando-se no Budget
     */
    initCategoryDropdowns() {
        const categories = this.budget.getCategoryNames();
        
        // 1. Dropdown do filtro da tabela
        this.filterCategory.innerHTML = '<option value="all">Todas as Categorias</option>';
        categories.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat;
            option.textContent = cat;
            this.filterCategory.appendChild(option);
        });

        // 2. Dropdown do modal de edição
        const modalCatSelect = document.getElementById('modal-tx-category');
        if (modalCatSelect) {
            modalCatSelect.innerHTML = '';
            categories.forEach(cat => {
                const option = document.createElement('option');
                option.value = cat;
                option.textContent = cat;
                modalCatSelect.appendChild(option);
            });
        }
    }

    /**
     * Define a lista de transações a serem exibidas e renderiza
     * @param {Transaction[]} transactions 
     */
    setTransactions(transactions) {
        this.transactions = transactions;
        this.applyFilters();
    }

    /**
     * Aplica os filtros ativos (busca por texto, tipo e categoria) e renderiza
     */
    applyFilters() {
        const query = this.searchInput.value.toLowerCase().trim();
        const type = this.filterType.value;
        const category = this.filterCategory.value;

        const filtered = this.transactions.filter(t => {
            // Filtro de Texto (busca na descrição ou categoria)
            const matchesText = t.description.toLowerCase().includes(query) || 
                                t.category.toLowerCase().includes(query);
            
            // Filtro de Tipo
            const matchesType = type === 'all' || t.type === type;
            
            // Filtro de Categoria
            const matchesCategory = category === 'all' || t.category === category;

            return matchesText && matchesType && matchesCategory;
        });

        this.render(filtered);
    }

    /**
     * Renderiza fisicamente as transações na tabela
     * @param {Transaction[]} txList 
     */
    render(txList) {
        this.tableBody.innerHTML = '';

        if (txList.length === 0) {
            this.tableBody.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center text-muted py-5">
                        Nenhuma transação corresponde aos filtros selecionados.
                    </td>
                </tr>
            `;
            return;
        }

        txList.forEach(t => {
            const tr = document.createElement('tr');
            tr.id = `row-${t.id}`;

            const dateFormatted = t.date.split('-').reverse().join('/');
            const valFormatted = t.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
            
            const catDetails = this.budget.getCategoryDetails(t.category);
            
            // Estilo do badge de categoria
            const badgeStyle = `background: ${catDetails.color}15; color: ${catDetails.color}; border-color: ${catDetails.color}30;`;

            // Coluna do valor (verde para receita, vermelho para despesa)
            const valClass = t.type === 'income' ? 'text-success font-weight-bold' : 'text-danger';
            const valPrefix = t.type === 'income' ? '+' : '-';

            tr.innerHTML = `
                <td style="font-size: 13px; color: var(--text-secondary);">${dateFormatted}</td>
                <td>
                    <div style="font-weight: 500; color: var(--text-primary);">${t.description}</div>
                    <div style="font-size: 10px; color: var(--text-muted);">${t.bank}</div>
                </td>
                <td>
                    <span class="badge-category" style="${badgeStyle}">
                        ${t.category}
                    </span>
                </td>
                <td class="text-right ${valClass}">
                    ${valPrefix} R$ ${valFormatted}
                </td>
                <td class="text-center">
                    <div class="action-buttons">
                        <button class="btn-action btn-edit" title="Editar" data-id="${t.id}">
                            <i data-lucide="pencil" style="width: 14px; height: 14px;"></i>
                        </button>
                        <button class="btn-action btn-delete" title="Excluir" data-id="${t.id}">
                            <i data-lucide="trash-2" style="width: 14px; height: 14px;"></i>
                        </button>
                    </div>
                </td>
            `;

            // Adiciona listeners para os botões de ação
            tr.querySelector('.btn-edit').addEventListener('click', (e) => {
                const txId = e.currentTarget.getAttribute('data-id');
                this.callbacks.onEdit(txId);
            });

            tr.querySelector('.btn-delete').addEventListener('click', (e) => {
                const txId = e.currentTarget.getAttribute('data-id');
                if (confirm('Deseja realmente excluir esta transação?')) {
                    this.callbacks.onDelete(txId);
                }
            });

            this.tableBody.appendChild(tr);
        });

        // Executa o Lucide Icons para instanciar os ícones renderizados dinamicamente
        if (window.lucide) {
            window.lucide.createIcons();
        }
    }
}
