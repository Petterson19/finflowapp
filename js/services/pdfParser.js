/**
 * Serviço de Leitura e Parseamento de PDF (Client-Side com PDF.js)
 * Finflow Clean Architecture
 */
class PdfParserService {
    /**
     * Inicializa o PDF.js
     */
    constructor() {
        // Define o worker do PDF.js via CDN correspondente à versão carregada
        if (window.pdfjsLib) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';
        }
    }

    /**
     * Processa o arquivo PDF e retorna uma lista de Transações
     * @param {File} file - Arquivo de extrato enviado pelo usuário
     * @param {Function} [onProgress] - Callback para reportar progresso: (páginaAtual, totalPáginas)
     * @param {Budget} budgetInstance - Instância da entidade Budget para auto-categorização
     * @param {StorageService} storageInstance - Para verificar regras de aprendizado
     * @returns {Promise<Transaction[]>}
     */
    async parseStatement(file, onProgress, budgetInstance, storageInstance) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            
            reader.onload = async (e) => {
                try {
                    const arrayBuffer = e.target.result;
                    const lines = await this._extractTextLines(arrayBuffer, onProgress);
                    
                    if (lines.length === 0) {
                        throw new Error('Nenhum texto pôde ser extraído do PDF.');
                    }
                    
                    const bank = this._detectBank(lines);
                    const year = this._detectYear(lines);
                    const transactions = this._parseLinesToTransactions(lines, bank, year, budgetInstance, storageInstance);
                    
                    resolve(transactions);
                } catch (err) {
                    reject(err);
                }
            };
            
            reader.onerror = () => reject(new Error('Erro ao ler o arquivo físico.'));
            reader.readAsArrayBuffer(file);
        });
    }

    /**
     * Extrai linhas de texto ordenadas visualmente de cada página do PDF
     * @private
     */
    async _extractTextLines(arrayBuffer, onProgress) {
        const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const totalPages = pdf.numPages;
        const allLines = [];
        
        for (let i = 1; i <= totalPages; i++) {
            if (onProgress) onProgress(i, totalPages);
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const items = textContent.items;
            
            // Agrupa itens em linhas com base em coordenadas Y próximas
            const lineGroups = {};
            items.forEach(item => {
                if (!item.str.trim()) return;
                const y = Math.round(item.transform[5]);
                // Agrupa se estiver na mesma linha horizontal (+/- 5px de tolerância)
                let foundY = Object.keys(lineGroups).find(key => Math.abs(Number(key) - y) < 6);
                if (!foundY) {
                    foundY = y;
                    lineGroups[foundY] = [];
                }
                lineGroups[foundY].push(item);
            });
            
            // Ordena as linhas do topo para a base (Y decrescente)
            const sortedYKeys = Object.keys(lineGroups).sort((a, b) => Number(b) - Number(a));
            
            sortedYKeys.forEach(yKey => {
                const lineItems = lineGroups[yKey];
                // Ordena itens da linha da esquerda para a direita (X crescente)
                lineItems.sort((a, b) => a.transform[4] - b.transform[4]);
                const lineText = lineItems.map(item => item.str).join(' ');
                if (lineText.trim()) {
                    allLines.push(lineText.trim());
                }
            });
        }
        
        return allLines;
    }

    /**
     * Detecta qual banco emitiu o extrato com base no conteúdo textual
     * @private
     */
    _detectBank(lines) {
        const textSample = lines.slice(0, 30).join(' ').toUpperCase();
        
        if (textSample.includes('NUBANK') || textSample.includes('NU PAGAMENTOS')) return 'Nubank';
        if (textSample.includes('ITAÚ') || textSample.includes('ITAU') || textSample.includes('ITAUCARD')) return 'Itaú';
        
        // Use exact pattern check for other banks
        if (textSample.includes('BRADESCO')) return 'Bradesco';
        if (textSample.includes('SANTANDER')) return 'Santander';
        if (textSample.includes('BANCO INTER') || textSample.includes('INTER MEDIUM') || textSample.includes('INTER CONTA')) return 'Inter';
        if (textSample.includes('C6 BANK') || textSample.includes('C6 CONTA')) return 'C6 Bank';
        if (textSample.includes('PICPAY')) return 'PicPay';
        if (textSample.includes('MERCADO PAGO') || textSample.includes('MERCADOPAGO')) return 'Mercado Pago';
        
        return 'Genérico';
    }

    /**
     * Tenta identificar o ano do extrato bancário
     * @private
     */
    _detectYear(lines) {
        // Procura por anos de 4 dígitos comuns perto do topo (entre 2020 e 2030)
        const textSample = lines.slice(0, 15).join(' ');
        const matches = textSample.match(/\b(202\d)\b/g);
        if (matches && matches.length > 0) {
            return parseInt(matches[0]);
        }
        return new Date().getFullYear(); // Fallback para ano atual
    }

    /**
     * Faz o parse das linhas de texto em transações estruturadas
     * @private
     */
    _parseLinesToTransactions(lines, bank, defaultYear, budgetInstance, storageInstance) {
        const transactions = [];
        
        // Detecta se o documento é uma fatura de cartão de crédito
        const textSample = lines.slice(0, 45).join(' ').toUpperCase();
        const isCreditCard = (textSample.includes('FATURA') || textSample.includes('CARTÃO DE CRÉDITO') || textSample.includes('LIMITECARD') || textSample.includes('CARTAO DE CREDITO') || textSample.includes('CREDIT CARD')) && 
                             !textSample.includes('EXTRATO CONTA') && !textSample.includes('CONTA CORRENTE') && !textSample.includes('SALDO EM CONTA');

        // Meses em português para extratos sem ano (ex: Nubank "25 MAI")
        const monthsPt = {
            'JAN': '01', 'FEV': '02', 'MAR': '03', 'ABR': '04', 'MAI': '05', 'JUN': '06',
            'JUL': '07', 'AGO': '08', 'SET': '09', 'OUT': '10', 'NOV': '11', 'DEZ': '12'
        };

        lines.forEach(line => {
            // Ignora linhas curtas ou cabeçalhos óbvios
            if (line.length < 10) return;
            if (line.includes('Extrato Mensal') || line.includes('Saldo Anterior') || line.includes('Saldo em Conta')) return;

            let parsedDate = null;
            let description = '';
            let value = 0;
            let type = 'expense'; // Despesa por padrão

            // Regex 1: Formato DD/MM/AAAA ou DD/MM/AA (Ex: Itaú, Santander, C6, Inter, Bradesco, PicPay)
            const dateRegex1 = /\b(\d{2})\/(\d{2})\/(\d{2,4})\b/;
            // Regex 2: Formato Nubank ou similar (Ex: "25 MAI" ou "25 DEZ")
            const dateRegex2 = /\b(\d{2})\s(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\b/i;
            // Regex 3: Formato DD/MM sem ano (Ex: "25/05")
            const dateRegex3 = /\b(\d{2})\/(\d{2})\b/;

            let dateMatch = line.match(dateRegex1);
            
            if (dateMatch) {
                const day = dateMatch[1];
                const month = dateMatch[2];
                let year = dateMatch[3];
                if (year.length === 2) year = '20' + year; // Corrige YY para YYYY
                parsedDate = `${year}-${month}-${day}`;
            } else {
                dateMatch = line.match(dateRegex2);
                if (dateMatch) {
                    const day = dateMatch[1];
                    const monthAbbr = dateMatch[2].toUpperCase();
                    const month = monthsPt[monthAbbr];
                    parsedDate = `${defaultYear}-${month}-${day}`;
                } else {
                    dateMatch = line.match(dateRegex3);
                    if (dateMatch) {
                        const day = dateMatch[1];
                        const month = dateMatch[2];
                        parsedDate = `${defaultYear}-${month}-${day}`;
                    }
                }
            }

            // Se conseguimos identificar a data na linha, tentamos extrair descrição e valor
            if (parsedDate) {
                // Regex para pegar valor financeiro em reais brasileiro: R$ 1.250,50 ou -120.40 ou 4.000,00 D
                // Identifica valores como R$ 10,00, R$ -10,00, -R$ 10,00, -10,00, 10,00-, 10,00 D, 10,00 C
                const valueRegex = /(?:R\$?\s*[-\+]?|[-\+]\s*R\$?\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})(?:\s*([DC\-\+]))?/i;
                const valueMatch = line.match(valueRegex);

                if (valueMatch) {
                    const rawValueStr = valueMatch[0];
                    const numberStr = valueMatch[1];
                    const indicator = valueMatch[2] ? valueMatch[2].toUpperCase() : '';

                    value = Transaction.parseValueString(numberStr);

                    if (value > 0) {
                        // Limpa a linha para sobrar a descrição
                        description = line
                            .replace(dateMatch[0], '')
                            .replace(rawValueStr, '')
                            .trim();

                        // Trata alguns ruídos de pontuação/conectores comuns no início/fim da descrição
                        description = description.replace(/^[\s\-\:\.\,]+|[\s\-\:\.\,]+$/g, '').trim();

                        // Se a descrição sobrou vazia, pula
                        if (!description) return;

                        // Determina se é Entrada (Crédito) ou Saída (Débito)
                        const lineUpper = line.toUpperCase();
                        
                        if (isCreditCard) {
                            // Em faturas de cartão de crédito:
                            // Valores com sinal negativo explícito, indicador C ou que contêm estorno/pagamento são créditos (entradas)
                            const isRefund = lineUpper.includes('PAGAMENTO RECEBIDO') || lineUpper.includes('PAGAMENTO DE FATURA') || lineUpper.includes('ESTORNO') || lineUpper.includes('CREDITO DE CONFIANÇA') || lineUpper.includes('CRÉDITO DE CONFIANÇA');
                            if (indicator === 'C' || rawValueStr.includes('+') || rawValueStr.includes('-') || isRefund) {
                                type = 'income';
                            } else {
                                type = 'expense';
                            }
                        } else {
                            // Em extratos de conta corrente (default):
                            // Se tiver sinal de menos explícito (-) ou indicador D, é débito (despesa)
                            if (indicator === 'D' || rawValueStr.includes('-')) {
                                type = 'expense';
                            } else if (indicator === 'C' || rawValueStr.includes('+')) {
                                // Se tiver sinal de mais (+) ou indicador C, é crédito (entrada)
                                type = 'income';
                            } else {
                                // Se for extrato de conta e não tiver sinal negativo explícito, é crédito (entrada)
                                type = 'income';
                            }
                        }

                        // Ignora transações de saldo inicial/final
                        if (description.toUpperCase().includes('SALDO') || description.toUpperCase().includes('S F D')) {
                            return;
                        }

                        // Categorização Inteligente
                        // 1. Tenta recuperar regra aprendida do storage
                        let category = storageInstance ? storageInstance.getLearnedCategory(description) : null;
                        
                        // 2. Se não aprendeu, usa as heurísticas padrão da entidade Budget
                        if (!category) {
                            category = budgetInstance.suggestCategory(description, type);
                        }

                        // Adiciona transação na lista
                        transactions.push(new Transaction({
                            date: parsedDate,
                            description: description,
                            originalDescription: line,
                            value: value,
                            type: type,
                            category: category,
                            bank: bank
                        }));
                    }
                }
            }
        });

        // Ordena transações por data (mais recentes primeiro)
        return transactions.sort((a, b) => new Date(b.date) - new Date(a.date));
    }
}
