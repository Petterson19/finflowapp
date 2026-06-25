/**
 * Controlador Principal / Orquestrador da Aplicação (App Controller)
 * Finflow Clean Architecture
 */
class AppController {
    constructor() {
        // 1. Instancia Serviços (Model/Infra)
        this.storage = new StorageService();
        this.budget = new Budget(this.storage.getBudgetLimits());
        this.pdfParser = new PdfParserService();
        this.pdfExporter = new PdfExportService();
        this.agent = new AgentService(this.storage, this.budget);

        // Estado da Aplicação
        this.transactions = [];

        // 2. Instancia Views (UI)
        this.dashboardView = new DashboardView(this.budget);
        this.tableView = new TableView(this.budget, {
            onEdit: (id) => this.openEditModal(id),
            onDelete: (id) => this.deleteTransaction(id)
        });
        this.chatView = new ChatView({
            onSendMessage: (msg) => this.handleAgentMessage(msg),
            onExecuteActions: (actions) => this.executeAgentActions(actions)
        });

        // Cache de Elementos do DOM do app.js
        this.btnThemeToggle = document.getElementById('btn-theme-toggle');
        this.btnDashboardTheme = document.getElementById('btn-dashboard-theme');
        this.btnGoDashboard = document.querySelectorAll('.btn-go-dashboard');
        this.btnBackLanding = document.getElementById('btn-back-landing');
        
        this.landingSection = document.getElementById('landing-page');
        this.dashboardSection = document.getElementById('dashboard-page');
        
        this.tabMenuItems = document.querySelectorAll('.menu-item');
        this.tabContents = document.querySelectorAll('.tab-content');
        
        this.dropzone = document.getElementById('dropzone');
        this.fileInput = document.getElementById('pdf-file-input');
        this.uploadProgress = document.getElementById('upload-progress');
        this.progressBarFill = this.uploadProgress.querySelector('.progress-bar-fill');
        this.progressStatus = this.uploadProgress.querySelector('.progress-status');
        
        this.btnExportPdf = document.getElementById('btn-export-pdf');
        
        // Modal elements
        this.modal = document.getElementById('transaction-modal');
        this.modalTitle = document.getElementById('modal-title');
        this.modalForm = document.getElementById('transaction-form');
        this.modalTxId = document.getElementById('modal-tx-id');
        this.modalDate = document.getElementById('modal-tx-date');
        this.modalDesc = document.getElementById('modal-tx-description');
        this.modalType = document.getElementById('modal-tx-type');
        this.modalValue = document.getElementById('modal-tx-value');
        this.modalCategory = document.getElementById('modal-tx-category');
        this.btnModalClose = document.getElementById('btn-modal-close');
        this.btnModalCancel = document.getElementById('btn-modal-cancel');
        this.btnAddTransaction = document.getElementById('btn-add-transaction');

        // Settings Elements
        this.apiKeyInput = document.getElementById('gemini-api-key');
        this.btnToggleKeyVisibility = document.getElementById('btn-toggle-key-visibility');
        this.btnSaveSettings = document.getElementById('btn-save-settings');
        this.btnClearSettings = document.getElementById('btn-clear-settings');
        this.btnResetCategories = document.getElementById('btn-reset-categories');
        this.categoriesSettingsList = document.getElementById('categories-settings-list');

        this._initApp();
    }

    /**
     * Inicialização global do App
     * @private
     */
    _initApp() {
        // 1. Carrega Tema Salvo
        const savedTheme = this.storage.getTheme();
        document.body.className = `theme-${savedTheme}`;

        // 2. Carrega Transações Salvas do Storage
        this.transactions = this.storage.getTransactions();

        // 3. Inicializa Elementos de UI
        this.tableView.initCategoryDropdowns();
        this.renderCategorySettings();
        
        // Se já possui transações salvas anteriormente, renderiza direto no painel
        if (this.transactions.length > 0) {
            this.updateAllViews();
            this.btnExportPdf.removeAttribute('disabled');
            this.chatView.setChatContainerVisibility(true);
        }

        // Carrega Chave de API se houver no input
        this.apiKeyInput.value = this.storage.getGeminiApiKey();
        this.chatView.setAgentStatus(!!this.storage.getGeminiApiKey());

        // 4. Configura Event Listeners do App
        this._bindEvents();

        // Inicializa ícones do Lucide
        if (window.lucide) {
            window.lucide.createIcons();
        }
    }

    /**
     * Mapeamento de todos os binds de eventos principais do controlador
     * @private
     */
    _bindEvents() {
        // Navegação Landing <-> Dashboard
        this.btnGoDashboard.forEach(btn => {
            btn.addEventListener('click', () => this.switchView('dashboard'));
        });
        this.btnBackLanding.addEventListener('click', () => this.switchView('landing'));

        // Toggle Tema
        const toggleTheme = () => {
            const currentTheme = document.body.classList.contains('theme-dark') ? 'dark' : 'light';
            const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
            document.body.className = `theme-${nextTheme}`;
            this.storage.saveTheme(nextTheme);
            this.updateAllViews(); // Re-renderiza gráficos para ajustar cores do tema
        };
        this.btnThemeToggle.addEventListener('click', toggleTheme);
        this.btnDashboardTheme.addEventListener('click', toggleTheme);

        // Abas do Dashboard
        this.tabMenuItems.forEach(item => {
            item.addEventListener('click', (e) => {
                const targetTabId = e.currentTarget.getAttribute('data-tab');
                this.switchTab(targetTabId);
            });
        });

        // Upload de PDF (Drag & Drop e Clique)
        this.dropzone.addEventListener('click', () => this.fileInput.click());
        this.fileInput.addEventListener('change', (e) => this.handlePdfUpload(e.target.files[0]));
        
        this.dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.dropzone.classList.add('dragover');
        });
        this.dropzone.addEventListener('dragleave', () => {
            this.dropzone.classList.remove('dragover');
        });
        this.dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            this.dropzone.classList.remove('dragover');
            const file = e.dataTransfer.files[0];
            if (file && file.type === 'application/pdf') {
                this.handlePdfUpload(file);
            } else {
                alert('Por favor, envie apenas arquivos no formato PDF.');
            }
        });

        // Exportação de PDF
        this.btnExportPdf.addEventListener('click', () => this.exportPdfReport());

        // Modais (Add/Edit/Cancel)
        this.btnAddTransaction.addEventListener('click', () => this.openAddModal());
        this.btnModalClose.addEventListener('click', () => this.closeModal());
        this.btnModalCancel.addEventListener('click', () => this.closeModal());
        this.modalForm.addEventListener('submit', (e) => this.handleModalSubmit(e));

        // Settings Actions
        this.btnToggleKeyVisibility.addEventListener('click', () => {
            const type = this.apiKeyInput.type === 'password' ? 'text' : 'password';
            this.apiKeyInput.type = type;
            const eyeIcon = this.btnToggleKeyVisibility.querySelector('i');
            if (window.lucide) {
                // Alterna ícone
                const name = type === 'password' ? 'eye' : 'eye-off';
                eyeIcon.setAttribute('data-lucide', name);
                window.lucide.createIcons();
            }
        });
        
        this.btnSaveSettings.addEventListener('click', () => this.saveSettings());
        this.btnClearSettings.addEventListener('click', () => {
            this.storage.clearGeminiApiKey();
            this.apiKeyInput.value = '';
            this.chatView.setAgentStatus(false);
            alert('Chave de API removida.');
        });
        this.btnResetCategories.addEventListener('click', () => {
            if (confirm('Deseja realmente restaurar os limites de orçamento para zero?')) {
                this.storage.saveBudgetLimits({});
                this.budget = new Budget({});
                this.renderCategorySettings();
                this.tableView.initCategoryDropdowns();
                this.updateAllViews();
            }
        });
    }

    /**
     * Alterna entre Landing Page e Dashboard completo
     */
    switchView(viewName) {
        if (viewName === 'dashboard') {
            this.landingSection.classList.remove('active');
            this.dashboardSection.classList.add('active');
        } else {
            this.dashboardSection.classList.remove('active');
            this.landingSection.classList.add('active');
        }
    }

    /**
     * Alterna entre as abas do dashboard
     */
    switchTab(tabId) {
        this.tabMenuItems.forEach(item => {
            if (item.getAttribute('data-tab') === tabId) {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });

        this.tabContents.forEach(content => {
            if (content.id === tabId) {
                content.classList.add('active');
            } else {
                content.classList.remove('active');
            }
        });
    }

    /**
     * Processa o upload e leitura do PDF do extrato
     */
    async handlePdfUpload(file) {
        if (!file) return;

        // Exibe indicador de progresso
        this.uploadProgress.classList.remove('hidden');
        this.progressBarFill.style.width = '0%';
        this.progressStatus.textContent = 'Carregando arquivo PDF...';

        try {
            const parsedTransactions = await this.pdfParser.parseStatement(
                file,
                (curr, total) => {
                    const pct = Math.round((curr / total) * 100);
                    this.progressBarFill.style.width = `${pct}%`;
                    this.progressStatus.textContent = `Lendo página ${curr} de ${total}...`;
                },
                this.budget,
                this.storage
            );

            if (parsedTransactions.length === 0) {
                throw new Error('Nenhuma transação financeira foi identificada no PDF. Verifique se o documento é de fato um extrato bancário suportado.');
            }

            // Adiciona novas transações ao início
            this.transactions = [...parsedTransactions, ...this.transactions];
            
            // Remove duplicadas exatas baseadas em data, descrição e valor
            this.transactions = this.transactions.filter((tx, index, self) => 
                index === self.findIndex((t) => (
                    t.date === tx.date && t.description === tx.description && t.value === tx.value && t.type === tx.type
                ))
            );

            // Persiste no storage
            this.storage.saveTransactions(this.transactions);

            // Atualiza UI
            this.updateAllViews();
            this.btnExportPdf.removeAttribute('disabled');
            this.chatView.setChatContainerVisibility(true);

            // Abre notificação no chat
            this.chatView.addMessage('system', `Sucesso! Extrato carregado: **${parsedTransactions.length} transações** importadas do banco **${parsedTransactions[0].bank}**.`);
            this.chatView.toggleChat(true);

            alert(`${parsedTransactions.length} transações importadas com sucesso!`);
        } catch (err) {
            console.error(err);
            alert(`Falha ao ler extrato: ${err.message}`);
        } finally {
            this.uploadProgress.classList.add('hidden');
            this.fileInput.value = ''; // Limpa input
        }
    }

    /**
     * Atualiza toda a interface de dados (Tabela, KPIs, Gráficos)
     */
    updateAllViews() {
        this.dashboardView.updateDashboard(this.transactions);
        this.tableView.setTransactions(this.transactions);
    }

    /**
     * Executa a exportação do PDF
     */
    async exportPdfReport() {
        this.btnExportPdf.disabled = true;
        
        const chartCategories = this.dashboardView.getCategoriesChartImage();
        const chartEvolution = this.dashboardView.getEvolutionChartImage();

        try {
            await this.pdfExporter.exportReport({
                transactions: this.transactions,
                budget: this.budget,
                chartCategoriesBase64: chartCategories,
                chartEvolutionBase64: chartEvolution
            });
        } catch (e) {
            console.error(e);
        } finally {
            this.btnExportPdf.disabled = false;
        }
    }

    /* ==========================================================================
       MODAL DE EDIÇÃO / INCLUSÃO DE TRANSAÇÃO
       ========================================================================== */
    openAddModal() {
        this.modalTitle.textContent = 'Nova Transação';
        this.modalTxId.value = '';
        this.modalDate.value = new Date().toISOString().slice(0, 10);
        this.modalDesc.value = '';
        this.modalType.value = 'expense';
        this.modalValue.value = '';
        this.modalCategory.value = 'Outros';

        this.modal.classList.remove('hidden');
    }

    openEditModal(txId) {
        const tx = this.transactions.find(t => t.id === txId);
        if (!tx) return;

        this.modalTitle.textContent = 'Editar Transação';
        this.modalTxId.value = tx.id;
        this.modalDate.value = tx.date;
        this.modalDesc.value = tx.description;
        this.modalType.value = tx.type;
        this.modalValue.value = tx.value;
        this.modalCategory.value = tx.category;

        this.modal.classList.remove('hidden');
    }

    closeModal() {
        this.modal.classList.add('hidden');
    }

    handleModalSubmit(e) {
        e.preventDefault();

        const id = this.modalTxId.value;
        const date = this.modalDate.value;
        const desc = this.modalDesc.value;
        const type = this.modalType.value;
        const val = parseFloat(this.modalValue.value);
        const cat = this.modalCategory.value;

        if (id) {
            // Modo Edição: Atualiza objeto existente
            const index = this.transactions.findIndex(t => t.id === id);
            if (index !== -1) {
                // Guarda descrição anterior antes de atualizar para fins de aprendizado
                const prevDesc = this.transactions[index].description;
                const prevCat = this.transactions[index].category;

                this.transactions[index].date = date;
                this.transactions[index].description = desc;
                this.transactions[index].type = type;
                this.transactions[index].value = val;
                
                // Se mudou a categoria, aprende a regra
                if (prevCat !== cat) {
                    this.storage.learnCategorizationRule(desc, cat);
                }
                this.transactions[index].category = cat;
            }
        } else {
            // Modo Inclusão: Cria nova transação
            const newTx = new Transaction({
                date: date,
                description: desc,
                value: val,
                type: type,
                category: cat,
                bank: 'Manual'
            });

            if (newTx.isValid()) {
                this.transactions.unshift(newTx);
            } else {
                alert('Dados inválidos. Verifique os valores inseridos.');
                return;
            }
        }

        // Ordena novamente por data desc
        this.transactions.sort((a, b) => new Date(b.date) - new Date(a.date));

        // Salva e atualiza
        this.storage.saveTransactions(this.transactions);
        this.updateAllViews();
        this.closeModal();
    }

    deleteTransaction(txId) {
        this.transactions = this.transactions.filter(t => t.id !== txId);
        this.storage.saveTransactions(this.transactions);
        this.updateAllViews();
    }

    /* ==========================================================================
       CONFIGURAÇÃO DE CONFIGURAÇÕES (SETTINGS)
       ========================================================================== */
    saveSettings() {
        const apiKey = this.apiKeyInput.value.trim();
        this.storage.saveGeminiApiKey(apiKey);
        this.chatView.setAgentStatus(!!apiKey);

        // Salva os limites de orçamento das categorias
        const limitInputs = this.categoriesSettingsList.querySelectorAll('.cat-limit-input');
        const limits = {};
        limitInputs.forEach(input => {
            const catName = input.getAttribute('data-category');
            const val = parseFloat(input.value) || 0;
            limits[catName] = val;
            this.budget.setLimit(catName, val);
        });

        this.storage.saveBudgetLimits(limits);
        this.updateAllViews();
        
        alert('Configurações salvas com sucesso!');
    }

    renderCategorySettings() {
        this.categoriesSettingsList.innerHTML = '';
        const categories = this.budget.getCategoryNames();
        const limits = this.storage.getBudgetLimits();

        categories.forEach(cat => {
            if (cat === 'Receitas') return; // Receitas não tem limite de gastos
            
            const row = document.createElement('div');
            row.className = 'category-settings-row';
            
            const catDetails = this.budget.getCategoryDetails(cat);
            const val = limits[cat] || 0;

            row.innerHTML = `
                <div class="cat-info">
                    <span class="cat-dot" style="background: ${catDetails.color};"></span>
                    <span style="font-size: 13px; font-weight: 600;">${cat}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span style="font-size: 12px; color: var(--text-muted);">R$</span>
                    <input type="number" class="form-control form-control-sm cat-limit-input" 
                           data-category="${cat}" value="${val}" step="50" min="0" style="padding: 6px 10px; width: 110px;">
                </div>
            `;

            this.categoriesSettingsList.appendChild(row);
        });
    }

    /* ==========================================================================
       CHAT DO AGENTE INTEGRADO
       ========================================================================== */
    async handleAgentMessage(msgText) {
        // Envia dados para o serviço de inteligência
        return await this.agent.processMessage(msgText, this.transactions);
    }

    /**
     * Executa comandos em lote gerados pelo Agente (Gemini ou Local)
     * @param {Object[]} actions 
     */
    executeAgentActions(actions) {
        let changed = false;

        actions.forEach(action => {
            const tx = this.transactions.find(t => t.id === action.transactionId);
            if (tx) {
                if (action.type === 'UPDATE_CATEGORY' && action.category) {
                    tx.category = action.category;
                    changed = true;
                }
                if (action.type === 'UPDATE_DESCRIPTION' && action.description) {
                    tx.description = action.description;
                    changed = true;
                }
            }
        });

        if (changed) {
            this.storage.saveTransactions(this.transactions);
            this.updateAllViews();
            
            // Adiciona aviso visual temporário na tabela
            actions.forEach(action => {
                const row = document.getElementById(`row-${action.transactionId}`);
                if (row) {
                    row.style.transition = 'background 0.3s';
                    row.style.background = 'rgba(16, 185, 129, 0.2)'; // pisca verde
                    setTimeout(() => {
                        row.style.background = '';
                    }, 1200);
                }
            });
        }
    }
}

// Inicializa a aplicação ao carregar a página
window.addEventListener('DOMContentLoaded', () => {
    window.app = new AppController();
});
