/**
 * View do Chat do Agente de IA
 * Finflow Clean Architecture
 */
class ChatView {
    /**
     * @param {Object} callbacks
     * @param {Function} callbacks.onSendMessage - Callback executado quando o usuário envia mensagem: (messageText) => Promise<{answer, actions}>
     * @param {Function} callbacks.onExecuteActions - Callback executado quando o agente retorna comandos a serem aplicados: (actions) => void
     */
    constructor(callbacks) {
        this.callbacks = callbacks;

        // Elementos do DOM
        this.chatContainer = document.getElementById('ai-chat-container');
        this.btnToggleChat = document.getElementById('btn-toggle-chat');
        this.chatWindow = document.getElementById('chat-window');
        this.btnCloseChat = document.getElementById('btn-close-chat');
        this.chatMessagesBox = document.getElementById('chat-messages-box');
        this.chatInput = document.getElementById('chat-input');
        this.btnSendMessage = document.getElementById('btn-send-message');
        this.agentStatusLabel = document.getElementById('agent-status-label');
        this.chatBadge = this.btnToggleChat.querySelector('.chat-badge');

        this._initListeners();
    }

    /**
     * Configura listeners de eventos da UI do Chat
     * @private
     */
    _initListeners() {
        // Abre/Fecha Chat
        this.btnToggleChat.addEventListener('click', () => this.toggleChat());
        this.btnCloseChat.addEventListener('click', () => this.toggleChat(false));

        // Envia Mensagem
        this.btnSendMessage.addEventListener('click', () => this._handleUserSend());
        this.chatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this._handleUserSend();
            }
        });

        // Configura quick prompts dinâmicos
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('quick-prompt-btn')) {
                const promptText = e.target.textContent;
                this.chatInput.value = promptText;
                this._handleUserSend();
            }
        });
    }

    /**
     * Alterna a visibilidade da janela de chat
     * @param {boolean} [force] - Força estado aberto/fechado
     */
    toggleChat(force) {
        const isHidden = this.chatWindow.classList.contains('hidden');
        const show = force !== undefined ? force : isHidden;

        if (show) {
            this.chatWindow.classList.remove('hidden');
            this.chatInput.focus();
            this.chatBadge.classList.add('hidden'); // Oculta aviso de notificação
        } else {
            this.chatWindow.classList.add('hidden');
        }
    }

    /**
     * Atualiza a label que indica se o agente está local ou online com Gemini
     * @param {boolean} isOnline 
     */
    setAgentStatus(isOnline) {
        if (isOnline) {
            this.agentStatusLabel.textContent = 'Agente Gemini (Online)';
            this.agentStatusLabel.style.color = '#3b82f6';
        } else {
            this.agentStatusLabel.textContent = 'Agente Local (Offline)';
            this.agentStatusLabel.style.color = ''; // padrão
        }
    }

    /**
     * Exibe ou oculta o contêiner flutuante do chat completo
     * @param {boolean} visible 
     */
    setChatContainerVisibility(visible) {
        if (visible) {
            this.chatContainer.classList.remove('hidden');
        } else {
            this.chatContainer.classList.add('hidden');
        }
    }

    /**
     * Adiciona uma mensagem na caixa de conversa
     * @param {string} sender - 'user' | 'agent' | 'system'
     * @param {string} text - Mensagem em formato markdown simples
     */
    addMessage(sender, text) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${sender}-msg`;
        
        // Conversão básica de markdown para HTML para formatar tabelas e negritos do LLM
        msgDiv.innerHTML = this._parseMarkdown(text);
        
        this.chatMessagesBox.appendChild(msgDiv);
        this._scrollToBottom();

        // Se o chat estiver fechado, pisca a notificação no botão
        if (this.chatWindow.classList.contains('hidden') && sender === 'agent') {
            this.chatBadge.classList.remove('hidden');
        }
    }

    /**
     * Mostra indicador de digitação ("Pensando...")
     * @returns {HTMLElement} - Referência para poder remover depois
     */
    showTypingIndicator() {
        const indicator = document.createElement('div');
        indicator.className = 'message agent-msg typing-indicator-msg';
        indicator.innerHTML = `
            <div style="display: flex; gap: 4px; align-items: center; justify-content: center; padding: 4px 8px;">
                <span class="typing-dot" style="width:6px;height:6px;background:var(--text-muted);border-radius:50%;animation:typingBounce 1.4s infinite both;"></span>
                <span class="typing-dot" style="width:6px;height:6px;background:var(--text-muted);border-radius:50%;animation:typingBounce 1.4s infinite both 0.2s;"></span>
                <span class="typing-dot" style="width:6px;height:6px;background:var(--text-muted);border-radius:50%;animation:typingBounce 1.4s infinite both 0.4s;"></span>
            </div>
            <style>
                @keyframes typingBounce {
                    0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
                    40% { transform: scale(1.2); opacity: 1; }
                }
            </style>
        `;
        this.chatMessagesBox.appendChild(indicator);
        this._scrollToBottom();
        return indicator;
    }

    /**
     * Envio de mensagem pelo input do usuário
     * @private
     */
    async _handleUserSend() {
        const text = this.chatInput.value.trim();
        if (!text) return;

        this.chatInput.value = '';
        this.addMessage('user', text);

        // Desabilita input e botão durante a chamada
        this.chatInput.disabled = true;
        this.btnSendMessage.disabled = true;

        const typingIndicator = this.showTypingIndicator();

        try {
            // Executa callback e aguarda resposta do serviço de agente
            const result = await this.callbacks.onSendMessage(text);
            
            // Remove o indicador de digitação
            if (typingIndicator && typingIndicator.parentNode) {
                typingIndicator.parentNode.removeChild(typingIndicator);
            }

            // Exibe resposta
            this.addMessage('agent', result.answer);

            // Se o agente retornou ações físicas de edição de transações, executa-as
            if (result.actions && result.actions.length > 0) {
                this.callbacks.onExecuteActions(result.actions);
            }
        } catch (err) {
            if (typingIndicator && typingIndicator.parentNode) {
                typingIndicator.parentNode.removeChild(typingIndicator);
            }
            this.addMessage('agent', 'Ocorreu um erro ao processar sua pergunta: ' + err.message);
        } finally {
            this.chatInput.disabled = false;
            this.btnSendMessage.disabled = false;
            this.chatInput.focus();
        }
    }

    /**
     * Rola a caixa de mensagens para o final
     * @private
     */
    _scrollToBottom() {
        this.chatMessagesBox.scrollTop = this.chatMessagesBox.scrollHeight;
    }

    /**
     * Interpretador markdown ultra simples para renderização direta do chat
     * @private
     */
    _parseMarkdown(text) {
        if (!text) return '';
        
        let html = text
            // Substitui quebras de linha por br
            .replace(/\n/g, '<br>')
            // Negrito (**texto**)
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            // Itálico (*texto*)
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            // Cógigo inline (`código`)
            .replace(/`(.*?)`/g, '<code>$1</code>');

        // Formatação básica de listas de marcadores (* item ou - item)
        html = html.replace(/<br>\*\s(.*?)/g, '<br>&bull; $1');
        html = html.replace(/<br>\-\s(.*?)/g, '<br>&bull; $1');

        return html;
    }
}
