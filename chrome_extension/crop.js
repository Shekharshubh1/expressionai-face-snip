(function() {
    // Prevent duplicate overlays
    if (document.getElementById('expressionai-crop-overlay')) {
        return;
    }

    const EMOTION_CLASSES = ['Angry', 'Disgust', 'Fear', 'Happy', 'Sad', 'Surprise', 'Neutral'];

    // Emoji Mapping
    const EMOJI_MAP = {
        'Angry': '😠',
        'Disgust': '🤢',
        'Fear': '😨',
        'Happy': '😊',
        'Sad': '😢',
        'Surprise': '😲',
        'Neutral': '😐'
    };

    // Color mapping for emotions (modern HSL-tailored tones)
    const EMOTION_COLORS = {
        'Angry': '#f43f5e',      // Electric Rose
        'Disgust': '#84cc16',    // Lime Spark
        'Fear': '#eab308',       // Amber Gold
        'Happy': '#10b981',      // Emerald Mint
        'Sad': '#3b82f6',        // Royal Blue
        'Surprise': '#f97316',   // Mandarin Orange
        'Neutral': '#64748b'     // Slate Lavender
    };

    // 1. Create selection overlay canvas
    const overlay = document.createElement('canvas');
    overlay.id = 'expressionai-crop-overlay';
    document.body.appendChild(overlay);

    const ctx = overlay.getContext('2d');
    
    // Set overlay size to full viewport
    function resizeOverlay() {
        overlay.width = window.innerWidth;
        overlay.height = window.innerHeight;
        drawOverlayBackground();
    }

    let isDrawing = false;
    let startX = 0, startY = 0;
    let currentX = 0, currentY = 0;

    // Fill screen with dark transparent cover
    function drawOverlayBackground() {
        ctx.clearRect(0, 0, overlay.width, overlay.height);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.fillRect(0, 0, overlay.width, overlay.height);
    }

    // Draw marquee box and transparent cutout
    function drawMarquee() {
        drawOverlayBackground();
        
        if (!isDrawing) return;

        const x = Math.min(startX, currentX);
        const y = Math.min(startY, currentY);
        const w = Math.abs(startX - currentX);
        const h = Math.abs(startY - currentY);

        // Clear selection box cutout
        ctx.clearRect(x, y, w, h);

        // Draw neon border around cutout
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(x, y, w, h);
    }

    window.addEventListener('resize', resizeOverlay);
    resizeOverlay();

    // Mouse events
    overlay.addEventListener('mousedown', (e) => {
        isDrawing = true;
        startX = e.clientX;
        startY = e.clientY;
        currentX = e.clientX;
        currentY = e.clientY;
        drawMarquee();
    });

    overlay.addEventListener('mousemove', (e) => {
        if (!isDrawing) return;
        currentX = e.clientX;
        currentY = e.clientY;
        drawMarquee();
    });

    overlay.addEventListener('mouseup', () => {
        if (!isDrawing) return;
        isDrawing = false;

        const x = Math.min(startX, currentX);
        const y = Math.min(startY, currentY);
        const w = Math.abs(startX - currentX);
        const h = Math.abs(startY - currentY);

        // Remove overlay listener and DOM element
        window.removeEventListener('resize', resizeOverlay);
        overlay.remove();

        // Check if selection is too small (accidental clicks)
        if (w < 10 || h < 10) {
            return;
        }

        // Trigger processing
        captureAndCrop(x, y, w, h);
    });

    // Display modal and send coordinates for background parsing
    function captureAndCrop(x, y, w, h) {
        // Show floating results modal with loading state
        const modal = showResultsModal();
        predictExpression(x, y, w, h, modal);
    }

    // Modal creation helper
    function showResultsModal() {
        const existing = document.getElementById('expressionai-results-modal');
        if (existing) {
            existing.remove();
        }

        const modal = document.createElement('div');
        modal.id = 'expressionai-results-modal';
        modal.innerHTML = `
            <div class="eai-header">
                <h3 class="eai-logo">ExpressionAI</h3>
                <button class="eai-close-btn" id="eai-close">&times;</button>
            </div>
            <div class="eai-content-body" id="eai-content">
                <div class="eai-loader-container" id="eai-loader">
                    <div class="eai-spinner"></div>
                    <p class="eai-loader-text">Loading local WASM model...</p>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        setTimeout(() => modal.classList.add('eai-show'), 50);

        modal.querySelector('#eai-close').addEventListener('click', () => {
            modal.classList.remove('eai-show');
            setTimeout(() => modal.remove(), 400);
        });

        return modal;
    }

    // Show error state inside modal
    function showModalError(modal, message) {
        const body = modal.querySelector('#eai-content');
        body.innerHTML = `
            <div class="eai-loader-container">
                <span style="font-size: 2.2rem; color: #ff007f;">⚠️</span>
                <p class="eai-loader-text" style="color: #ff007f; font-weight: bold;">Error</p>
                <p class="eai-loader-text" style="font-size: 0.85rem;">${message}</p>
            </div>
        `;
    }

    // Send prediction message with crop coordinates to background service worker
    async function predictExpression(x, y, w, h, modal) {
        modal.querySelector('.eai-loader-text').textContent = "Running offline WASM inference...";

        chrome.runtime.sendMessage({
            action: "PREDICT",
            x: x,
            y: y,
            w: w,
            h: h,
            dpi: window.devicePixelRatio || 1
        }, (response) => {
            if (!response) {
                console.error("No response from background script.");
                showModalError(modal, "WASM inference failed: Internal background service worker did not respond.");
                return;
            }

            if (response.error) {
                console.error("Background inference error:", response.error);
                let message = `WASM inference failed: ${response.error}`;
                if (response.logs && response.logs.length > 0) {
                    message += `<br><br><div style="text-align: left; background: rgba(0,0,0,0.6); padding: 10px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.1); font-family: monospace; font-size: 0.75rem; max-height: 160px; overflow-y: auto; color: #e2e8f0; line-height: 1.4; white-space: pre-wrap;"><strong>Inference logs:</strong>\n${response.logs.map(log => log.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")).join('\n')}</div>`;
                }
                showModalError(modal, message);
                return;
            }

            if (response.success && response.probabilities && response.grayscaleCropBase64) {
                renderModalResults(modal, response.grayscaleCropBase64, response.probabilities);
            }
        });
    }

    // Render prediction results inside injected modal
    function renderModalResults(modal, grayscaleCropBase64, probabilities) {
        const body = modal.querySelector('#eai-content');
        
        body.innerHTML = `
            <!-- Pipeline Preview Crop -->
            <div class="eai-pipeline-section">
                <div class="eai-crop-preview-wrapper">
                    <img id="eai-crop-img" src="${grayscaleCropBase64}" alt="Face crop">
                </div>
                <div class="eai-pipeline-details">
                    <span class="eai-badge">WASM Offline Mode</span>
                    <p class="eai-pipeline-text">Processed fully on-device in 48x48 grayscale format.</p>
                </div>
            </div>

            <!-- Dominant Emotion Box -->
            <div class="eai-dominant-panel">
                <div class="eai-emoji" id="eai-emoji">😐</div>
                <div class="eai-dominant-text">
                    <span class="eai-dominant-label">Primary Emotion</span>
                    <h3 class="eai-dominant-name" id="eai-dominant-name">Neutral</h3>
                    <span class="eai-dominant-confidence" id="eai-dominant-confidence">Confidence: 0.0%</span>
                </div>
            </div>

            <!-- Probabilities Bars List -->
            <div class="eai-bars-container">
                <span class="eai-bars-label">Metrics Distribution</span>
                <div class="eai-bars-list" id="eai-bars-list"></div>
            </div>
        `;

        // Calculate dominant emotion
        let dominantIdx = 0;
        let maxVal = -1;
        for (let i = 0; i < probabilities.length; i++) {
            if (probabilities[i] > maxVal) {
                maxVal = probabilities[i];
                dominantIdx = i;
            }
        }
        
        const dominant = EMOTION_CLASSES[dominantIdx];
        const confidence = probabilities[dominantIdx];

        modal.querySelector('#eai-emoji').textContent = EMOJI_MAP[dominant] || '😐';
        modal.querySelector('#eai-dominant-name').textContent = dominant;
        modal.querySelector('#eai-dominant-confidence').textContent = `Confidence: ${(confidence * 100).toFixed(1)}%`;

        // Render bars
        const barsList = modal.querySelector('#eai-bars-list');
        
        const sorted = EMOTION_CLASSES.map((emotion, idx) => ({
            emotion: emotion,
            val: probabilities[idx]
        })).sort((a, b) => b.val - a.val);

        sorted.forEach(({ emotion, val }) => {
            const percentage = (val * 100).toFixed(1);
            const color = EMOTION_COLORS[emotion] || '#a0aec0';

            const row = document.createElement('div');
            row.className = 'eai-row';
            row.innerHTML = `
                <span class="eai-emotion-name">${emotion}</span>
                <div class="eai-bar-wrapper">
                    <div class="eai-bar" style="background-color: ${color}; width: 0%;"></div>
                </div>
                <span class="eai-val">${percentage}%</span>
            `;

            barsList.appendChild(row);

            // Animate bar width
            setTimeout(() => {
                const bar = row.querySelector('.eai-bar');
                if (bar) bar.style.width = `${percentage}%`;
            }, 50);
        });
    }
})();
