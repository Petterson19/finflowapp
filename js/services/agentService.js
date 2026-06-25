/**
 * Serviço do Agente de IA Integrado (Local e API Gemini)
 * Finflow Clean Architecture
 */
class AgentService {
    /**
     * @param {StorageService} storageInstance 
     * @param {Budget} budgetInstance 
     */
    constructor(storageInstance, budgetInstance) {
        this.storage = storageInstance;
        this.budget = budgetInstance;
    }

    /**
     * Processa a mensagem do usuário e retorna uma resposta do agente e possíveis ações a executar no app
     * @param {string} message - Mensagem enviada pelo usuário
     * @param {Transaction[]} currentTransactions - Transações atualmente carregadas
     * @returns {Promise<{answer: string, actions: Object[]}>}
     */
    async processMessage(message, currentTransactions) {
        const apiKey = this.storage.getGeminiApiKey();
        
        if (apiKey) {
            try {
                return await this._processWithGemini(message, currentTransactions, apiKey);
            } catch (err) {
                console.error('Erro na API do Gemini, usando fallback local:', err);
                return this._processLocally(message, currentTransactions, "Erro na API do Gemini. Usando assistente local offline: " + err.message);
            }
        } else {
            return this._processLocally(message, currentTransactions);
        }
    }

    /**
     * Processamento do Agente no modo Local (Offline / Sem chave)
     * @private
     */
    _processLocally(message, transactions, prefixMessage = '') {
        const msgLower = message.toLowerCase().trim();
        let answer = '';
        let actions = [];

        // 1. Comando: Alteração de Categoria (ex: "mude a categoria do uber para transporte")
        // Padrão: "mude/altere a categoria de [transacao] para [categoria]"
        const changeCategoryRegex = /(?:mude|altere|mudar|alterar)\s+a?\s*categoria\s+(?:de|do|da)?\s+(.+?)\s+(?:para|p\/)\s+(.+)/i;
        const changeMatch = msgLower.match(changeCategoryRegex);

        if (changeMatch) {
            const searchTerm = changeMatch[1].trim();
            const targetCategoryRaw = changeMatch[2].trim();
            
            // Encontra a categoria correspondente por aproximação
            const categoryNames = this.budget.getCategoryNames();
            const category = categoryNames.find(c => c.toLowerCase() === targetCategoryRaw) ||
                             categoryNames.find(c => c.toLowerCase().includes(targetCategoryRaw));

            if (!category) {
                answer = `Não consegui encontrar a categoria "${targetCategoryRaw}". As categorias disponíveis são: ${categoryNames.join(', ')}.`;
                return Promise.resolve({ answer, actions });
            }

            // Busca transações correspondentes ao termo
            const matchedTxs = transactions.filter(t => t.description.toLowerCase().includes(searchTerm));

            if (matchedTxs.length === 0) {
                answer = `Não encontrei nenhuma transação recente com a descrição contendo "${searchTerm}".`;
            } else {
                matchedTxs.forEach(t => {
                    actions.push({
                        type: 'UPDATE_CATEGORY',
                        transactionId: t.id,
                        category: category
                    });
                });
                
                // Salva no storage para aprender para as próximas importações
                if (matchedTxs.length === 1) {
                    this.storage.learnCategorizationRule(matchedTxs[0].description, category);
                    answer = `Alterei a categoria de "${matchedTxs[0].description}" para **${category}** e memorizei essa regra para uploads futuros.`;
                } else {
                    answer = `Encontrei ${matchedTxs.length} transações correspondentes a "${searchTerm}". Alterei a categoria de todas para **${category}**.`;
                }
            }
            return Promise.resolve({ answer, actions });
        }

        // 2. Consulta: Qual o maior gasto / despesa?
        if (msgLower.includes('maior gasto') || msgLower.includes('maior despesa') || msgLower.includes('gastei mais')) {
            const expenses = transactions.filter(t => t.type === 'expense');
            if (expenses.length === 0) {
                answer = "Não encontrei nenhuma despesa registrada nos seus dados.";
            } else {
                const maxExpense = expenses.reduce((max, t) => t.value > max.value ? t : max, expenses[0]);
                const dateFormatted = maxExpense.date.split('-').reverse().join('/');
                answer = `Sua maior despesa foi **R$ ${maxExpense.value.toLocaleString('pt-BR', {minimumFractionDigits: 2})}** com "${maxExpense.description}" em ${dateFormatted} (Categoria: ${maxExpense.category}).`;
            }
            return Promise.resolve({ answer, actions });
        }

        // 3. Consulta: Quanto gastei com [categoria/termo]?
        if (msgLower.includes('quanto gastei') || msgLower.includes('gasto com') || msgLower.includes('total de')) {
            // Tenta identificar se o usuário falou uma categoria específica
            const categoryNames = this.budget.getCategoryNames();
            let searchCat = categoryNames.find(c => msgLower.includes(c.toLowerCase()));
            
            let filtered = [];
            let term = '';
            
            if (searchCat) {
                filtered = transactions.filter(t => t.type === 'expense' && t.category === searchCat);
                term = `na categoria **${searchCat}**`;
            } else {
                // Tenta buscar por termo livre (ex: "quanto gastei com uber")
                const matchTerm = msgLower.match(/(?:gastei|gasto|total)\s+(?:com|de|em)?\s+(.+)/i);
                if (matchTerm) {
                    const searchTerm = matchTerm[1].trim().replace(/\?$/, '');
                    filtered = transactions.filter(t => t.type === 'expense' && t.description.toLowerCase().includes(searchTerm));
                    term = `com o termo "${searchTerm}"`;
                }
            }

            if (filtered.length === 0) {
                answer = `Não encontrei nenhuma despesa registrada ${term}.`;
            } else {
                const total = filtered.reduce((sum, t) => sum + t.value, 0);
                answer = `O total gasto ${term} foi de **R$ ${total.toLocaleString('pt-BR', {minimumFractionDigits: 2})}** (${filtered.length} transações).`;
            }
            return Promise.resolve({ answer, actions });
        }

        // 4. Consulta: Saldo ou resumo geral
        if (msgLower.includes('saldo') || msgLower.includes('resumo') || msgLower.includes('geral') || msgLower.includes('olá') || msgLower.includes('oi')) {
            const income = transactions.filter(t => t.type === 'income').reduce((sum, t) => sum + t.value, 0);
            const expenses = transactions.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.value, 0);
            const balance = income - expenses;

            answer = `### Resumo Financeiro Local
* **Total Recebido (Entradas)**: R$ ${income.toLocaleString('pt-BR', {minimumFractionDigits: 2})}
* **Total Pago (Saídas)**: R$ ${expenses.toLocaleString('pt-BR', {minimumFractionDigits: 2})}
* **Saldo Líquido**: R$ ${balance.toLocaleString('pt-BR', {minimumFractionDigits: 2})}

Você pode me pedir para alterar categorias, perguntar sobre o maior gasto ou buscar despesas específicas.`;
            
            if (prefixMessage) {
                answer = `${prefixMessage}\n\n${answer}`;
            }
            return Promise.resolve({ answer, actions });
        }

        // Resposta padrão
        answer = "Olá! Não consegui processar essa pergunta localmente. Você pode me pedir para sumarizar gastos, encontrar seu maior gasto ou alterar a categoria de uma despesa. Para análises mais complexas, cadastre sua chave de API do Gemini nas Configurações.";
        return Promise.resolve({ answer, actions });
    }

    /**
     * Processamento inteligente do Agente usando a API do Gemini
     * @private
     */
    async _processWithGemini(message, transactions, apiKey) {
        // Formata os dados resumidos das transações para enviar no prompt (otimização de tokens)
        const simplifiedTxs = transactions.map(t => ({
            id: t.id,
            date: t.date,
            desc: t.description,
            origDesc: t.originalDescription !== t.description ? t.originalDescription : undefined,
            val: t.value,
            type: t.type,
            cat: t.category,
            bank: t.bank
        }));

        const categories = this.budget.getCategoryNames();
        const limits = this.storage.getBudgetLimits();

        const systemPrompt = `Você é o assistente virtual inteligente do Finflow, um aplicativo web responsivo e premium de finanças pessoais.
Você tem acesso aos dados financeiros do usuário (transações carregadas de extratos bancários, limites mensais de orçamento e categorias válidas).
Sua missão é ajudar o usuário respondendo perguntas analíticas, sugerindo estratégias de economia, resumindo despesas e também realizando alterações de dados sob demanda.

Você pode sugerir duas ações de edição:
1. UPDATE_CATEGORY: Altera a categoria de uma transação.
2. UPDATE_DESCRIPTION: Altera a descrição amigável de uma transação.

Você DEVE responder rigorosamente no seguinte formato JSON:
{
  "answer": "Sua resposta detalhada, amigável e explicativa em markdown. Diga o que você fez ou responda à pergunta com base nos dados fornecidos.",
  "actions": [
    {
      "type": "UPDATE_CATEGORY",
      "transactionId": "id-da-transacao",
      "category": "NomeDaCategoriaExata"
    }
  ]
}

Se a solicitação for apenas de leitura/análise (ex: 'Quanto gastei?', 'Faça uma análise de economia'), responda com a propriedade "answer" contendo a análise e o array "actions" vazio.
Se o usuário pedir para alterar algo (ex: 'Mude a categoria do pix do João para Moradia'), localize a transação correspondente no array, crie o objeto de ação correto com o ID correspondente e explique na resposta que efetuou a alteração. Se houver mais de uma transação aplicável, você pode incluir múltiplas ações.

Regras importantes:
- Use APENAS categorias válidas listadas abaixo.
- Escreva a resposta em Português do Brasil de forma profissional e encorajadora.
- Use tabelas ou marcadores em markdown para organizar dados e números no campo "answer".
- Retorne APENAS o objeto JSON válido, sem cercas de código markdown (como \`\`\`json) e sem explicações externas.

Categorias válidas na aplicação:
${JSON.stringify(categories)}

Limites mensais de orçamento atuais por categoria (R$):
${JSON.stringify(limits)}

Lista de transações atuais do usuário:
${JSON.stringify(simplifiedTxs)}
`;

        const requestBody = {
            contents: [
                {
                    role: "user",
                    parts: [{ text: systemPrompt }]
                },
                {
                    role: "user",
                    parts: [{ text: `Mensagem do usuário: "${message}"` }]
                }
            ],
            generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.2
            }
        };

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const errorDetails = await response.text();
            throw new Error(`Erro HTTP ${response.status}: ${errorDetails}`);
        }

        const resData = await response.json();
        const responseText = resData.candidates[0].content.parts[0].text;
        
        try {
            const parsedResponse = JSON.parse(responseText.trim());
            
            // Valida o formato da resposta do Gemini
            if (parsedResponse && typeof parsedResponse.answer === 'string') {
                const actions = Array.isArray(parsedResponse.actions) ? parsedResponse.actions : [];
                
                // Se o Gemini executou alteração de categoria, aprende a regra
                actions.forEach(action => {
                    if (action.type === 'UPDATE_CATEGORY' && action.transactionId) {
                        const tx = transactions.find(t => t.id === action.transactionId);
                        if (tx) {
                            this.storage.learnCategorizationRule(tx.description, action.category);
                        }
                    }
                });

                return {
                    answer: parsedResponse.answer,
                    actions: actions
                };
            }
            throw new Error('Resposta estruturada inválida vinda do modelo.');
        } catch (parseError) {
            console.warn('Falha ao interpretar JSON do Gemini, retornando texto puro:', responseText);
            return {
                answer: responseText,
                actions: []
            };
        }
    }
}
