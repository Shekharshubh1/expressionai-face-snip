document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements - Tabs
    const tabUpload = document.getElementById('tab-upload');
    const tabWebcam = document.getElementById('tab-webcam');
    const contentUpload = document.getElementById('content-upload');
    const contentWebcam = document.getElementById('content-webcam');

    // DOM Elements - Upload
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const browseBtn = document.getElementById('browse-btn');

    // DOM Elements - Webcam
    const webcamStream = document.getElementById('webcam-stream');
    const webcamCanvas = document.getElementById('webcam-canvas');
    const webcamPlaceholder = document.getElementById('webcam-placeholder');
    const webcamControls = document.getElementById('webcam-controls');
    const startWebcamBtn = document.getElementById('start-webcam-btn');
    const stopWebcamBtn = document.getElementById('stop-webcam-btn');
    const captureBtn = document.getElementById('capture-btn');

    // DOM Elements - Preview
    const previewArea = document.getElementById('preview-area');
    const sourcePreview = document.getElementById('source-preview');
    const resetBtn = document.getElementById('reset-btn');

    // DOM Elements - Results
    const resultsPlaceholder = document.getElementById('results-placeholder');
    const resultsLoading = document.getElementById('results-loading');
    const resultsData = document.getElementById('results-data');
    const grayscaleCropImg = document.getElementById('grayscale-crop-img');
    const detectionBadge = document.getElementById('detection-badge');
    const dominantEmoji = document.getElementById('dominant-emoji');
    const dominantName = document.getElementById('dominant-name');
    const dominantConfidence = document.getElementById('dominant-confidence');
    const emotionsList = document.getElementById('emotions-list');

    // Webcam stream state
    let activeStream = null;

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

    // Color mapping for emotions (defined in CSS variables)
    const EMOTION_COLORS = {
        'Angry': 'var(--color-angry)',
        'Disgust': 'var(--color-disgust)',
        'Fear': 'var(--color-fear)',
        'Happy': 'var(--color-happy)',
        'Sad': 'var(--color-sad)',
        'Surprise': 'var(--color-surprise)',
        'Neutral': 'var(--color-neutral)'
    };

    // ----------------------------------------------------
    // Tab Navigation
    // ----------------------------------------------------
    tabUpload.addEventListener('click', () => {
        switchTab('upload');
    });

    tabWebcam.addEventListener('click', () => {
        switchTab('webcam');
    });

    function switchTab(tabType) {
        if (tabType === 'upload') {
            tabUpload.classList.add('active');
            tabWebcam.classList.remove('active');
            
            // Check if there is an active image preview
            const currentSrc = sourcePreview.getAttribute('src');
            if (currentSrc && currentSrc.trim() !== '') {
                contentUpload.classList.remove('active');
                previewArea.classList.add('active');
            } else {
                contentUpload.classList.add('active');
                previewArea.classList.remove('active');
            }
            
            contentWebcam.classList.remove('active');
            stopWebcam();
        } else {
            tabWebcam.classList.add('active');
            tabUpload.classList.remove('active');
            
            contentWebcam.classList.add('active');
            contentUpload.classList.remove('active');
            previewArea.classList.remove('active');
        }
    }

    // ----------------------------------------------------
    // Drag & Drop / File Selection
    // ----------------------------------------------------
    // Trigger file dialog
    browseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
    });

    dropZone.addEventListener('click', () => {
        fileInput.click();
    });

    // File input change
    fileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            handleSelectedFile(e.target.files[0]);
        }
    });

    // Drag-drop events
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.add('dragover');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.remove('dragover');
        }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files && files[0]) {
            handleSelectedFile(files[0]);
        }
    });

    function handleSelectedFile(file) {
        if (!file.type.startsWith('image/')) {
            alert('Please upload an image file.');
            return;
        }

        // Show preview in UI
        const reader = new FileReader();
        reader.onload = (e) => {
            sourcePreview.src = e.target.result;
            // Toggle active classes instead of inline styles
            contentUpload.classList.remove('active');
            previewArea.classList.add('active');
            
            // Trigger API request
            sendImageFile(file);
        };
        reader.readAsDataURL(file);
    }

    // ----------------------------------------------------
    // Webcam Handler
    // ----------------------------------------------------
    startWebcamBtn.addEventListener('click', startWebcam);
    stopWebcamBtn.addEventListener('click', stopWebcam);
    captureBtn.addEventListener('click', captureWebcamImage);

    async function startWebcam() {
        try {
            activeStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false
            });
            webcamStream.srcObject = activeStream;
            
            webcamPlaceholder.style.display = 'none';
            webcamControls.style.display = 'flex';
            webcamStream.style.display = 'block';
        } catch (err) {
            console.error('Error accessing camera:', err);
            alert('Could not access camera. Please verify camera permissions or try uploading a file instead.');
        }
    }

    function stopWebcam() {
        if (activeStream) {
            activeStream.getTracks().forEach(track => track.stop());
            activeStream = null;
        }
        webcamStream.srcObject = null;
        webcamStream.style.display = 'none';
        webcamControls.style.display = 'none';
        webcamPlaceholder.style.display = 'flex';
    }

    function captureWebcamImage() {
        if (!activeStream) return;

        const width = webcamStream.videoWidth;
        const height = webcamStream.videoHeight;
        webcamCanvas.width = width;
        webcamCanvas.height = height;

        const ctx = webcamCanvas.getContext('2d');
        // Mirror the webcam snapshot to match the preview mirror style
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(webcamStream, 0, 0, width, height);

        const dataUrl = webcamCanvas.toDataURL('image/jpeg');
        sourcePreview.src = dataUrl;

        // Visual layout transition
        switchTab('upload'); // Switch view tab to show source preview card

        // Shut down camera
        stopWebcam();

        // Send base64 data to backend
        sendBase64Image(dataUrl);
    }

    // ----------------------------------------------------
    // Reset View
    // ----------------------------------------------------
    resetBtn.addEventListener('click', resetAppStates);

    function resetAppStates() {
        // Reset file inputs
        fileInput.value = '';
        sourcePreview.setAttribute('src', '');
        
        // Toggle input views via classes
        contentUpload.classList.add('active');
        previewArea.classList.remove('active');
        
        // Stop webcam just in case
        stopWebcam();
        
        // Reset results panels
        resultsData.style.display = 'none';
        resultsLoading.style.display = 'none';
        resultsPlaceholder.style.display = 'flex';
    }

    // ----------------------------------------------------
    // Server Communication / API Calls
    // ----------------------------------------------------
    function showLoading() {
        resultsPlaceholder.style.display = 'none';
        resultsData.style.display = 'none';
        resultsLoading.style.display = 'flex';
    }

    function hideLoading() {
        resultsLoading.style.display = 'none';
    }

    // Call for file inputs
    async function sendImageFile(file) {
        showLoading();
        const formData = new FormData();
        formData.append('image', file);

        try {
            const response = await fetch('/predict', {
                method: 'POST',
                body: formData
            });
            const data = await response.json();
            
            if (response.ok) {
                renderResults(data.results);
            } else {
                throw new Error(data.error || 'Server prediction error');
            }
        } catch (err) {
            handleError(err);
        }
    }

    // Call for webcam base64 inputs
    async function sendBase64Image(base64Data) {
        showLoading();

        try {
            const response = await fetch('/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image_base64: base64Data })
            });
            const data = await response.json();

            if (response.ok) {
                renderResults(data.results);
            } else {
                throw new Error(data.error || 'Server prediction error');
            }
        } catch (err) {
            handleError(err);
        }
    }

    function handleError(err) {
        console.error('Error during prediction:', err);
        alert(`Prediction failed: ${err.message}`);
        resetAppStates();
    }

    // ----------------------------------------------------
    // Result Rendering
    // ----------------------------------------------------
    function renderResults(results) {
        hideLoading();
        if (!results || results.length === 0) {
            alert('No face detected and processing fallback failed.');
            resetAppStates();
            return;
        }

        // We take the dominant primary face result (index 0)
        const primaryResult = results[0];
        
        // Display result card container
        resultsData.style.display = 'flex';

        // 1. Show Grayscale Pipeline Preview Crop
        grayscaleCropImg.src = primaryResult.grayscale_crop;

        // 2. Set detection status badge
        if (primaryResult.face_detected) {
            detectionBadge.textContent = 'Face Detected';
            detectionBadge.className = 'badge';
        } else {
            detectionBadge.textContent = 'No Face Detected (Fallback)';
            detectionBadge.className = 'badge no-face';
        }

        // 3. Update Dominant Emotion
        const dominant = primaryResult.dominant;
        const confidenceVal = primaryResult.predictions[dominant];
        
        dominantEmoji.textContent = EMOJI_MAP[dominant] || '😐';
        dominantName.textContent = dominant;
        dominantConfidence.textContent = `Confidence: ${(confidenceVal * 100).toFixed(1)}%`;

        // 4. Fill probability bars list
        emotionsList.innerHTML = '';
        
        // Sort emotions by probability value (descending)
        const sortedEmotions = Object.entries(primaryResult.predictions)
            .sort((a, b) => b[1] - a[1]);

        sortedEmotions.forEach(([emotion, value]) => {
            const percentage = (value * 100).toFixed(1);
            const color = EMOTION_COLORS[emotion] || 'var(--text-secondary)';

            const row = document.createElement('div');
            row.className = 'emotion-row';
            row.innerHTML = `
                <span class="emotion-name">${emotion}</span>
                <div class="emotion-bar-wrapper">
                    <div class="emotion-bar" style="background-color: ${color}; width: 0%;"></div>
                </div>
                <span class="emotion-val">${percentage}%</span>
            `;

            emotionsList.appendChild(row);

            // Animate bar width on next frame
            setTimeout(() => {
                const bar = row.querySelector('.emotion-bar');
                if (bar) bar.style.width = `${percentage}%`;
            }, 50);
        });
    }

    // ----------------------------------------------------
    // Clipboard Paste Handler
    // ----------------------------------------------------
    document.addEventListener('paste', (e) => {
        const items = (e.clipboardData || e.originalEvent.clipboardData).items;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf('image') !== -1) {
                const file = items[i].getAsFile();
                switchTab('upload');
                handleSelectedFile(file);
                break;
            }
        }
    });
});
