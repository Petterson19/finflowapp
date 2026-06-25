/**
 * Serviço de Exportação de Relatórios para PDF (Usando html2pdf.js)
 * Finflow Clean Architecture
 */
class PdfExportService {
    /**
     * Gera e baixa um relatório financeiro profissional em PDF
     * @param {Object} data 
     * @param {Transaction[]} data.transactions - Lista de transações filtradas
     * @param {Budget} data.budget - Instância de orçamento
     * @param {string} [data.chartCategoriesBase64] - Imagem base64 do gráfico de pizza
     * @param {string} [data.chartEvolutionBase64] - Imagem base64 do gráfico de evolução
     */
    async exportReport({ transactions, budget, chartCategoriesBase64, chartEvolutionBase64 }) {
        // 1. Calcula totais
        const income = transactions.filter(t => t.type === 'income').reduce((acc, t) => acc + t.value, 0);
        const expenses = transactions.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.value, 0);
        const balance = income - expenses;

        // 2. Agrupa gastos por categoria
        const categorySpent = {};
        transactions.filter(t => t.type === 'expense').forEach(t => {
            categorySpent[t.category] = (categorySpent[t.category] || 0) + t.value;
        });

        // 3. Constrói container do relatório temporário em HTML
        const reportContainer = document.createElement('div');
        reportContainer.id = 'finflow-print-report';
        reportContainer.style.position = 'absolute';
        reportContainer.style.left = '-9999px';
        reportContainer.style.top = '-9999px';
        reportContainer.style.width = '800px';
        reportContainer.style.fontFamily = "'Plus Jakarta Sans', Arial, sans-serif";
        reportContainer.style.color = '#1f2937';
        reportContainer.style.backgroundColor = '#ffffff';
        reportContainer.style.padding = '40px';

        // 4. Monta o conteúdo HTML
        let categoryRowsHtml = '';
        budget.getCategoryNames().forEach(cat => {
            if (cat === 'Receitas') return;
            const spent = categorySpent[cat] || 0;
            const limit = budget.getLimit(cat);
            if (spent === 0 && limit === 0) return; // Oculta categorias vazias sem limites
            
            const limitText = limit > 0 ? `R$ ${limit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'Sem Limite';
            let pctText = '-';
            let pctClass = '';
            if (limit > 0) {
                const pct = (spent / limit) * 100;
                pctText = `${pct.toFixed(0)}%`;
                if (pct > 100) pctClass = 'color: #dc2626; font-weight: bold;';
                else if (pct > 80) pctClass = 'color: #d97706; font-weight: bold;';
            }

            categoryRowsHtml += `
                <tr style="border-bottom: 1px solid #e5e7eb;">
                    <td style="padding: 10px; font-weight: 500;">${cat}</td>
                    <td style="padding: 10px; text-align: right; color: #dc2626;">R$ ${spent.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td style="padding: 10px; text-align: right; color: #4b5563;">${limitText}</td>
                    <td style="padding: 10px; text-align: right; ${pctClass}">${pctText}</td>
                </tr>
            `;
        });

        let transactionRowsHtml = '';
        // Mostra apenas as últimas 30 transações para não estourar o layout
        const limitedTxs = transactions.slice(0, 40);
        limitedTxs.forEach(t => {
            const valFormatted = t.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
            const valColor = t.type === 'income' ? '#059669' : '#dc2626';
            const prefix = t.type === 'income' ? '+' : '-';
            const dateFormatted = t.date.split('-').reverse().join('/');

            transactionRowsHtml += `
                <tr style="border-bottom: 1px solid #f3f4f6; font-size: 11px;">
                    <td style="padding: 6px 10px; color: #6b7280;">${dateFormatted}</td>
                    <td style="padding: 6px 10px; font-weight: 500;">${t.description}</td>
                    <td style="padding: 6px 10px; color: #4b5563;">${t.category}</td>
                    <td style="padding: 6px 10px; color: #6b7280;">${t.bank}</td>
                    <td style="padding: 6px 10px; text-align: right; color: ${valColor}; font-weight: 600;">
                        ${prefix} R$ ${valFormatted}
                    </td>
                </tr>
            `;
        });

        // HTML base do relatório
        reportContainer.innerHTML = `
            <!-- Header -->
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #3b82f6; padding-bottom: 20px; margin-bottom: 30px;">
                <div>
                    <h1 style="font-size: 26px; font-weight: 800; color: #1e3a8a; margin: 0; font-family: 'Outfit', sans-serif;">FINFLOW</h1>
                    <p style="font-size: 12px; color: #6b7280; margin: 5px 0 0 0;">Relatório Consolidado de Orçamento e Gastos</p>
                </div>
                <div style="text-align: right;">
                    <p style="font-size: 12px; color: #4b5563; margin: 0;"><b>Data de Geração:</b> ${new Date().toLocaleDateString('pt-BR')}</p>
                    <p style="font-size: 11px; color: #9ca3af; margin: 3px 0 0 0;">Total de Transações: ${transactions.length}</p>
                </div>
            </div>

            <!-- KPIs -->
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 35px;">
                <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 15px; background: #f9fafb;">
                    <div style="font-size: 11px; color: #6b7280; text-transform: uppercase; font-weight: 600;">Receitas (+)</div>
                    <div style="font-size: 20px; font-weight: 700; color: #059669; margin-top: 5px;">R$ ${income.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                </div>
                <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 15px; background: #f9fafb;">
                    <div style="font-size: 11px; color: #6b7280; text-transform: uppercase; font-weight: 600;">Despesas (-)</div>
                    <div style="font-size: 20px; font-weight: 700; color: #dc2626; margin-top: 5px;">R$ ${expenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                </div>
                <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 15px; background: #f9fafb; border-left: 4px solid #3b82f6;">
                    <div style="font-size: 11px; color: #6b7280; text-transform: uppercase; font-weight: 600;">Saldo Período</div>
                    <div style="font-size: 20px; font-weight: 700; color: ${balance >= 0 ? '#059669' : '#dc2626'}; margin-top: 5px;">R$ ${balance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                </div>
            </div>

            <!-- Charts Section (if images present) -->
            ${(chartCategoriesBase64 || chartEvolutionBase64) ? `
                <div style="display: flex; gap: 20px; margin-bottom: 35px;">
                    ${chartCategoriesBase64 ? `
                        <div style="flex: 1; border: 1px solid #e5e7eb; border-radius: 8px; padding: 15px; text-align: center;">
                            <h3 style="font-size: 13px; font-weight: 700; color: #374151; margin: 0 0 10px 0;">Distribuição de Despesas</h3>
                            <img src="${chartCategoriesBase64}" style="max-width: 100%; height: 180px; object-fit: contain;">
                        </div>
                    ` : ''}
                    ${chartEvolutionBase64 ? `
                        <div style="flex: 1.2; border: 1px solid #e5e7eb; border-radius: 8px; padding: 15px; text-align: center;">
                            <h3 style="font-size: 13px; font-weight: 700; color: #374151; margin: 0 0 10px 0;">Evolução Diária</h3>
                            <img src="${chartEvolutionBase64}" style="max-width: 100%; height: 180px; object-fit: contain;">
                        </div>
                    ` : ''}
                </div>
            ` : ''}

            <!-- Category Budget Table -->
            <div style="margin-bottom: 35px;">
                <h3 style="font-size: 14px; font-weight: 700; color: #1e3a8a; margin: 0 0 12px 0;">Acompanhamento de Orçamento</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                    <thead>
                        <tr style="background: #f3f4f6; border-bottom: 2px solid #e5e7eb;">
                            <th style="padding: 10px; text-align: left; font-weight: 700;">Categoria</th>
                            <th style="padding: 10px; text-align: right; font-weight: 700;">Gasto Real</th>
                            <th style="padding: 10px; text-align: right; font-weight: 700;">Orçamento Limite</th>
                            <th style="padding: 10px; text-align: right; font-weight: 700;">Consumo (%)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${categoryRowsHtml || '<tr><td colspan="4" style="padding: 10px; text-align: center; color: #6b7280;">Nenhum limite ou gasto cadastrado.</td></tr>'}
                    </tbody>
                </table>
            </div>

            <!-- Page Break -->
            <div class="html2pdf__page-break"></div>

            <!-- Transaction Table (Detailed) -->
            <div>
                <h3 style="font-size: 14px; font-weight: 700; color: #1e3a8a; margin: 0 0 12px 0;">Extrato Detalhado ${transactions.length > 40 ? '(Últimas 40 transações)' : ''}</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
                    <thead>
                        <tr style="background: #f3f4f6; border-bottom: 2px solid #e5e7eb;">
                            <th style="padding: 8px 10px; text-align: left;">Data</th>
                            <th style="padding: 8px 10px; text-align: left;">Descrição</th>
                            <th style="padding: 8px 10px; text-align: left;">Categoria</th>
                            <th style="padding: 8px 10px; text-align: left;">Banco</th>
                            <th style="padding: 8px 10px; text-align: right;">Valor</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${transactionRowsHtml || '<tr><td colspan="5" style="padding: 10px; text-align: center; color: #6b7280;">Nenhuma transação registrada.</td></tr>'}
                    </tbody>
                </table>
            </div>

            <!-- Footer -->
            <div style="margin-top: 40px; padding-top: 15px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 10px; color: #9ca3af;">
                Gerado de forma segura pelo aplicativo Finflow. Nenhuma informação financeira sai do seu navegador.
            </div>
        `;

        document.body.appendChild(reportContainer);

        // 5. Configurações de exportação do html2pdf
        const options = {
            margin: 10,
            filename: `Relatorio_Finflow_${new Date().toISOString().slice(0,10)}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, letterRendering: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };

        // 6. Executa a exportação
        try {
            await window.html2pdf().from(reportContainer).set(options).save();
        } catch (err) {
            console.error('Erro ao gerar relatório PDF', err);
            alert('Não foi possível gerar o PDF. Verifique se o navegador bloqueou pop-ups ou downloads.');
        } finally {
            // Remove o container do DOM
            document.body.removeChild(reportContainer);
        }
    }
}
