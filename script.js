document.addEventListener('DOMContentLoaded', () => {
    const passcodeModal = document.getElementById('passcode-modal');
    const passcodeInput = document.getElementById('passcode-input');
    const submitPasscodeBtn = document.getElementById('submit-passcode');
    const passcodeError = document.getElementById('passcode-error');
    const appContainer = document.getElementById('app-container');

    const userInput = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const messagesArea = document.getElementById('messages-area');
    const themeToggle = document.getElementById('theme-toggle');
    const newChatBtn = document.querySelector('.new-chat-btn');

    let apiKey = sessionStorage.getItem('nvidiaApiKey');
    let messageHistory = [];

    // Theme Toggle
    themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('light-mode');
        document.body.classList.toggle('dark-mode');
        const icon = themeToggle.querySelector('i');
        if (document.body.classList.contains('light-mode')) {
            icon.classList.remove('fa-moon');
            icon.classList.add('fa-sun');
        } else {
            icon.classList.remove('fa-sun');
            icon.classList.add('fa-moon');
        }
    });

    // Passcode Logic
    if (apiKey) {
        passcodeModal.style.display = 'none';
        appContainer.style.display = 'flex';
        userInput.focus();
    } else {
        passcodeInput.focus();
    }

    function handlePasscodeSubmit() {
        const key = passcodeInput.value.trim();
        if (key) {
            apiKey = key;
            sessionStorage.setItem('nvidiaApiKey', key);
            passcodeModal.style.display = 'none';
            appContainer.style.display = 'flex';
            userInput.focus();
        } else {
            passcodeError.style.display = 'block';
        }
    }

    submitPasscodeBtn.addEventListener('click', handlePasscodeSubmit);
    passcodeInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handlePasscodeSubmit();
    });

    // Auto-resize textarea
    userInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
        if (this.value.trim() !== '') {
            sendBtn.removeAttribute('disabled');
        } else {
            sendBtn.setAttribute('disabled', 'true');
        }
    });

    // Handle New Chat
    newChatBtn.addEventListener('click', () => {
        messagesArea.innerHTML = `
            <div class="message assistant">
                <div class="avatar"><img src="https://upload.wikimedia.org/wikipedia/commons/0/04/ChatGPT_logo.svg" alt="ChatGPT"></div>
                <div class="message-content">Hello! How can I help you today?</div>
            </div>
        `;
        messageHistory = [];
        userInput.value = '';
        userInput.style.height = 'auto';
        sendBtn.setAttribute('disabled', 'true');
        userInput.focus();
    });

    // Append Message to UI
    function appendMessage(role, content) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${role}`;

        let avatarHtml = '';
        if (role === 'user') {
            avatarHtml = `<div class="avatar">U</div>`;
        } else {
            avatarHtml = `<div class="avatar"><img src="https://upload.wikimedia.org/wikipedia/commons/0/04/ChatGPT_logo.svg" alt="ChatGPT"></div>`;
        }

        messageDiv.innerHTML = `
            ${avatarHtml}
            <div class="message-content">${escapeHTML(content)}</div>
        `;

        messagesArea.appendChild(messageDiv);
        scrollToBottom();
        return messageDiv;
    }

    function scrollToBottom() {
        messagesArea.scrollTop = messagesArea.scrollHeight;
    }

    function escapeHTML(str) {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // Send Message Logic
    async function sendMessage() {
        const text = userInput.value.trim();
        if (!text) return;

        // Reset input
        userInput.value = '';
        userInput.style.height = 'auto';
        sendBtn.setAttribute('disabled', 'true');

        // Add user message to UI and history
        appendMessage('user', text);
        messageHistory.push({ role: 'user', content: text });

        // Prepare Assistant Message Container
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message assistant';
        messageDiv.innerHTML = `
            <div class="avatar"><img src="https://upload.wikimedia.org/wikipedia/commons/0/04/ChatGPT_logo.svg" alt="ChatGPT"></div>
            <div class="message-wrapper" style="width: 100%; max-width: 800px;">
                <div class="thinking-box" style="display: none;">
                    <div class="thinking-header" onclick="this.nextElementSibling.classList.toggle('open'); this.classList.toggle('open');">
                        <i class="fa-solid fa-chevron-right"></i> Thinking...
                    </div>
                    <div class="thinking-content"></div>
                </div>
                <div class="message-content assistant-content"></div>
            </div>
        `;
        messagesArea.appendChild(messageDiv);
        scrollToBottom();

        const thinkingBox = messageDiv.querySelector('.thinking-box');
        const thinkingContent = messageDiv.querySelector('.thinking-content');
        const assistantContent = messageDiv.querySelector('.assistant-content');

        let fullContent = "";
        let fullReasoning = "";

        try {
            const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Accept': 'application/json',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: "openai/gpt-oss-120b",
                    messages: messageHistory,
                    temperature: 1,
                    top_p: 1,
                    frequency_penalty: 0,
                    presence_penalty: 0,
                    max_tokens: 4096,
                    stream: true,
                    reasoning_effort: "medium"
                })
            });

            if (!response.ok) {
                let errorMsg = `Error: ${response.status} ${response.statusText}`;
                if (response.status === 401) {
                    errorMsg = "Unauthorized: Please check your API Key (Passcode).";
                    sessionStorage.removeItem('nvidiaApiKey'); // Clear invalid key
                }
                assistantContent.textContent = errorMsg;
                return;
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder("utf-8");
            let buffer = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop();

                for (const line of lines) {
                    if (line.startsWith('data: ') && line !== 'data: [DONE]') {
                        try {
                            const data = JSON.parse(line.substring(6));
                            const delta = data.choices[0].delta;

                            if (delta.reasoning_content) {
                                thinkingBox.style.display = 'block';
                                fullReasoning += delta.reasoning_content;
                                thinkingContent.textContent = fullReasoning;
                                scrollToBottom();
                            }

                            if (delta.content !== null && delta.content !== undefined) {
                                fullContent += delta.content;
                                assistantContent.textContent = fullContent;
                                scrollToBottom();
                            }
                        } catch (e) {
                            console.error("Error parsing stream data:", e);
                        }
                    }
                }
            }

            // Save assistant response to history
            messageHistory.push({ role: 'assistant', content: fullContent });

        } catch (error) {
            console.error('Fetch error:', error);
            assistantContent.textContent = "Error: Could not connect to the API.";
        }
    }

    sendBtn.addEventListener('click', sendMessage);
    userInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!sendBtn.disabled) {
                sendMessage();
            }
        }
    });
});
