/**
 * View do Dashboard / Gráficos (Power BI Mockup)
 * Finflow Clean Architecture
 */
class DashboardView {
    constructor(budgetInstance) {
        this.budget = budgetInstance;
        this.chartCategories = null;
        this.chartEvolution = null;
        
        // Elementos do DOM
        this.kpiSection = document.getElementById('kpi-section');
        this.chartSection = document.getElementById('chart-section');
        
        this.kpiIncome = document.getElementById('kpi-income');
        this.kpiIncomeCount = document.getElementById('kpi-income-count');
        this.kpiExpenses = document.getElementById('kpi-expenses');
        this.kpiExpensesCount = document.getElementById('kpi-expenses-count');
        this.kpiBalance = document.getElementById('kpi-balance');
        this.kpiTopCategory = document.getElementById('kpi-top-category');
        this.kpiTopCategoryVal = document.getElementById('kpi-top-category-val');
    }

    /**
     * Atualiza todo o painel visual
     * @param {Transaction[]} transactions 
     */
    updateDashboard(transactions) {
        if (transactions.length === 0) {
            this.kpiSection.classList.add('hidden');
            this.chartSection.classList.add('hidden');
            return;
        }

        this.kpiSection.classList.remove('hidden');
        this.chartSection.classList.remove('hidden');

        // 1. Calcula KPIs
        const incomeTransactions = transactions.filter(t => t.type === 'income');
        const expenseTransactions = transactions.filter(t => t.type === 'expense');

        const totalIncome = incomeTransactions.reduce((sum, t) => sum + t.value, 0);
        const totalExpenses = expenseTransactions.reduce((sum, t) => sum + t.value, 0);
        const balance = totalIncome - totalExpenses;

        // Renderiza KPIs
        this.kpiIncome.textContent = `R$ ${totalIncome.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
        this.kpiIncomeCount.textContent = `${incomeTransactions.length} entrada${incomeTransactions.length !== 1 ? 's' : ''}`;
        
        this.kpiExpenses.textContent = `R$ ${totalExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
        this.kpiExpensesCount.textContent = `${expenseTransactions.length} saída${expenseTransactions.length !== 1 ? 's' : ''}`;
        
        this.kpiBalance.textContent = `R$ ${balance.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
        
        // Altera cor do saldo se for negativo
        if (balance < 0) {
            this.kpiBalance.className = 'kpi-value text-danger';
        } else {
            this.kpiBalance.className = 'kpi-value text-primary';
        }

        // Calcula Categoria Mais Cara
        const categoryTotals = {};
        expenseTransactions.forEach(t => {
            categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.value;
        });

        let topCategory = '-';
        let topCategoryValue = 0;
        
        Object.entries(categoryTotals).forEach(([cat, val]) => {
            if (val > topCategoryValue) {
                topCategory = cat;
                topCategoryValue = val;
            }
        });

        this.kpiTopCategory.textContent = topCategory;
        this.kpiTopCategoryVal.textContent = topCategoryValue > 0 
            ? `R$ ${topCategoryValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` 
            : 'R$ 0,00';

        // 2. Renderiza Gráficos
        this._renderCategoryChart(categoryTotals);
        this._renderEvolutionChart(transactions);
    }

    /**
     * Gráfico de Pizza: Gastos por Categoria
     * @private
     */
    _renderCategoryChart(categoryTotals) {
        const ctx = document.getElementById('chart-categories').getContext('2d');
        
        if (this.chartCategories) {
            this.chartCategories.destroy();
        }

        const labels = Object.keys(categoryTotals);
        const data = Object.values(categoryTotals);
        const colors = labels.map(label => this.budget.getCategoryDetails(label).color);

        // Se não houver despesas
        if (labels.length === 0) {
            labels.push('Sem Despesas');
            data.push(1);
            colors.push('#6b7280');
        }

        // Detecta tema atual para ajustar as cores da legenda
        const isDark = document.body.classList.contains('theme-dark');
        const textColor = isDark ? '#9ca3af' : '#4b5563';

        this.chartCategories = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: colors,
                    borderWidth: isDark ? 2 : 1,
                    borderColor: isDark ? '#0d1321' : '#ffffff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            color: textColor,
                            font: {
                                family: 'Plus Jakarta Sans',
                                size: 11
                            },
                            boxWidth: 12
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: (context) => {
                                const val = context.raw;
                                if (context.label === 'Sem Despesas') return 'Nenhuma despesa registrada';
                                return ` R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
                            }
                        }
                    }
                },
                cutout: '65%'
            }
        });
    }

    /**
     * Gráfico de Linha: Evolução Diária
     * @private
     */
    _renderEvolutionChart(transactions) {
        const ctx = document.getElementById('chart-evolution').getContext('2d');
        
        if (this.chartEvolution) {
            this.chartEvolution.destroy();
        }

        // Agrupa e ordena transações por data cronológica
        const dailyData = {};
        transactions.forEach(t => {
            if (!dailyData[t.date]) {
                dailyData[t.date] = { income: 0, expense: 0 };
            }
            if (t.type === 'income') {
                dailyData[t.date].income += t.value;
            } else {
                dailyData[t.date].expense += t.value;
            }
        });

        // Ordena datas ascendentemente
        const sortedDates = Object.keys(dailyData).sort((a, b) => new Date(a) - new Date(b));
        
        // Calcula saldo acumulado e despesas diárias
        let cumulativeBalance = 0;
        const balanceData = [];
        const expenseData = [];
        const labelsFormatted = [];

        sortedDates.forEach(date => {
            const dayInfo = dailyData[date];
            cumulativeBalance += (dayInfo.income - dayInfo.expense);
            
            balanceData.push(cumulativeBalance);
            expenseData.push(dayInfo.expense);
            
            // Formata data DD/MM
            labelsFormatted.push(date.split('-').reverse().slice(0, 2).join('/'));
        });

        const isDark = document.body.classList.contains('theme-dark');
        const textColor = isDark ? '#9ca3af' : '#4b5563';
        const gridColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';

        this.chartEvolution = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labelsFormatted,
                datasets: [
                    {
                        label: 'Saldo Acumulado (R$)',
                        data: balanceData,
                        borderColor: '#3b82f6',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        fill: true,
                        tension: 0.3,
                        borderWidth: 2
                    },
                    {
                        label: 'Despesas do Dia (R$)',
                        data: expenseData,
                        borderColor: '#ef4444',
                        backgroundColor: 'rgba(239, 68, 68, 0.05)',
                        fill: false,
                        tension: 0.2,
                        borderWidth: 1.5,
                        borderDash: [5, 5]
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'top',
                        labels: {
                            color: textColor,
                            font: {
                                family: 'Plus Jakarta Sans',
                                size: 11
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            color: gridColor
                        },
                        ticks: {
                            color: textColor,
                            font: { size: 10 }
                        }
                    },
                    y: {
                        grid: {
                            color: gridColor
                        },
                        ticks: {
                            color: textColor,
                            font: { size: 10 },
                            callback: (val) => `R$ ${val}`
                        }
                    }
                }
            }
        });
    }

    /**
     * Retorna o gráfico de categorias em base64 (para o PDF)
     * @returns {string|null}
     */
    getCategoriesChartImage() {
        return this.chartCategories ? this.chartCategories.toBase64Image() : null;
    }

    /**
     * Retorna o gráfico de evolução em base64 (para o PDF)
     * @returns {string|null}
     */
    getEvolutionChartImage() {
        return this.chartEvolution ? this.chartEvolution.toBase64Image() : null;
    }
}
