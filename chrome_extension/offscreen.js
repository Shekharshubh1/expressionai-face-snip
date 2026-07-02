// Offscreen document script for WebAssembly ONNX inference

const consoleLogs = [];
const originalLog = console.log;
const originalError = console.error;

console.log = function(...args) {
    consoleLogs.push("[LOG] " + args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' '));
    originalLog.apply(console, args);
};

console.error = function(...args) {
    consoleLogs.push("[ERROR] " + args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' '));
    originalError.apply(console, args);
};

// Global Fetch Interceptor to capture internal ONNX Runtime URL requests
const originalFetch = window.fetch;
window.fetch = function(input, init) {
    const url = typeof input === 'string' ? input : (input instanceof Request ? input.url : input);
    console.log("[FETCH REQUEST] Target URL:", url);
    return originalFetch.apply(this, arguments);
};

let session = null;

// Caches the local WASM model session in the offscreen page context
async function getSession() {
    if (!session) {
        console.log("getSession: Starting model initialization...");
        // Diagnostic test: Fetch and compile WASM manually to find the exact failure reason
        try {
            console.log("getSession: Running manual WASM compilation check...");
            const diagUrl = chrome.runtime.getURL('ort-wasm.wasm');
            const resp = await fetch(diagUrl);
            if (!resp.ok) {
                throw new Error(`Local fetch failed with HTTP status ${resp.status}`);
            }
            const bytes = await resp.arrayBuffer();
            if (bytes.byteLength === 0) {
                throw new Error(`Local file is empty (0 bytes)`);
            }
            await WebAssembly.compile(bytes);
            console.log("getSession: Manual WASM compilation succeeded!");
        } catch (diagErr) {
            console.error("getSession: Manual WASM compilation failed:", diagErr);
            throw new Error(`WASM Diagnostics failed: ${diagErr.message} (Target: ${chrome.runtime.getURL('ort-wasm.wasm')})`);
        }

        // Enable debugging for verbose console logging
        ort.env.debug = true;
        
        // Force single-threaded, non-SIMD execution to prevent spawning Web Workers
        // and avoid dynamic ES6 imports of threaded JS wrappers.
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.simd = false;
        
        // Restore standard string path directory mapping (with trailing slash)
        ort.env.wasm.wasmPaths = chrome.runtime.getURL('/');
        
        const modelUrl = chrome.runtime.getURL('model.onnx');
        console.log("getSession: Calling InferenceSession.create on modelUrl:", modelUrl);
        session = await ort.InferenceSession.create(modelUrl);
        console.log("getSession: Model session loaded successfully!");
    }
    return session;
}

// Listen for predictions routed from the background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "OFFSCREEN_PREDICT") {
        console.log("onMessage: Received OFFSCREEN_PREDICT request.");
        
        // Timeout safeguard of 5.0 seconds
        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => {
                reject(new Error("Offscreen execution timed out after 5.0 seconds."));
            }, 5000);
        });

        Promise.race([processAndPredict(request), timeoutPromise])
            .then(result => {
                console.log("onMessage: Prediction completed successfully.");
                sendResponse(result);
            })
            .catch(err => {
                console.error("onMessage: Prediction failed:", err);
                sendResponse({ 
                    error: err.message,
                    logs: consoleLogs.slice(-30) // Return the last 30 diagnostic log statements
                });
            });
        return true; // Keep channel open for async response
    }
});

// Load screenshot image, crop it, preprocess it, and run WASM model
async function processAndPredict(request) {
    console.log("processAndPredict: Starting image processing...");
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = async () => {
            console.log("processAndPredict: Image onload triggered. Creating canvases...");
            try {
                const { x, y, w, h, dpi } = request;
                
                // Crop from full tab screenshot
                const cropCanvas = document.createElement('canvas');
                cropCanvas.width = w * dpi;
                cropCanvas.height = h * dpi;
                
                const cropCtx = cropCanvas.getContext('2d');
                cropCtx.drawImage(
                    img,
                    x * dpi, y * dpi, w * dpi, h * dpi, // Source bounds
                    0, 0, w * dpi, h * dpi             // Destination bounds
                );
                console.log(`processAndPredict: Crop canvas drawn (${w*dpi}x${h*dpi})`);
                
                // 1. Downsample crop to 48x48 grayscale canvas
                const canvas48 = document.createElement('canvas');
                canvas48.width = 48;
                canvas48.height = 48;
                const ctx48 = canvas48.getContext('2d');
                ctx48.drawImage(cropCanvas, 0, 0, 48, 48);
                
                const imgData48 = ctx48.getImageData(0, 0, 48, 48);
                const data = imgData48.data;
                console.log("processAndPredict: Running luma grayscale & histogram equalization...");
                
                // 2. Grayscale Conversion + Global Histogram Equalization (CLAHE-equivalent offline logic)
                const gray = new Uint8Array(48 * 48);
                const hist = new Array(256).fill(0);
                for (let i = 0; i < data.length; i += 4) {
                    const val = Math.round(0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2]);
                    gray[i/4] = val;
                    hist[val]++;
                }
                
                // Compute Cumulative Distribution Function (CDF)
                const cdf = new Array(256).fill(0);
                cdf[0] = hist[0];
                for (let i = 1; i < 256; i++) {
                    cdf[i] = cdf[i-1] + hist[i];
                }
                
                // Map equalized pixels
                const total = 48 * 48;
                const cdfMin = cdf.find(v => v > 0) || 0;
                const equalized = new Uint8Array(48 * 48);
                for (let i = 0; i < gray.length; i++) {
                    const v = gray[i];
                    equalized[i] = Math.round(((cdf[v] - cdfMin) / (total - cdfMin)) * 255);
                }
                
                // Overwrite 48x48 canvas with grayscale equalized pixels
                for (let i = 0; i < data.length; i += 4) {
                    const g = equalized[i/4];
                    data[i] = g;     // R
                    data[i+1] = g;   // G
                    data[i+2] = g;   // B
                    data[i+3] = 255; // A
                }
                ctx48.putImageData(imgData48, 0, 0);
                
                // Export base64 of the equalized 48x48 crop to display in modal
                const grayscaleCropBase64 = canvas48.toDataURL('image/jpeg');
                console.log("processAndPredict: Grayscale image complete. Preparing 160x160 upscale...");
                
                // 3. Upscale the 48x48 equalized grayscale image to 160x160 (required by model architecture)
                const canvas160 = document.createElement('canvas');
                canvas160.width = 160;
                canvas160.height = 160;
                const ctx160 = canvas160.getContext('2d');
                ctx160.drawImage(canvas48, 0, 0, 160, 160);
                
                const imgData160 = ctx160.getImageData(0, 0, 160, 160);
                const data160 = imgData160.data;
                
                // 4. Run local WASM Inference
                console.log("processAndPredict: Calling runInference...");
                const inferenceResult = await runInference(data160);
                console.log("processAndPredict: Inference complete!");
                
                resolve({
                    success: true,
                    probabilities: inferenceResult.probabilities,
                    grayscaleCropBase64: grayscaleCropBase64
                });
                
            } catch (err) {
                console.error("processAndPredict: Error in onload:", err);
                reject(err);
            }
        };
        img.onerror = (e) => {
            console.error("processAndPredict: Image load error:", e);
            reject(new Error("Failed to load screenshot image in offscreen sandbox."));
        };
        console.log("processAndPredict: Assigning image src URL...");
        img.src = request.dataUrl;
    });
}

// Run local standardization and inference
async function runInference(data160) {
    console.log("runInference: Fetching session...");
    const activeSession = await getSession();
    
    // Pack 160x160 RGBA pixels into float32 [1, 3, 160, 160] tensor with normalization
    console.log("runInference: Creating Float32Array tensor input...");
    const float32Array = new Float32Array(3 * 160 * 160);
    const channelSize = 160 * 160;
    
    for (let i = 0; i < channelSize; i++) {
        const r = data160[i * 4];
        const g = data160[i * 4 + 1];
        const b = data160[i * 4 + 2];
        
        // Standardize: (val - 127.5) / 128.0
        float32Array[i] = (r - 127.5) / 128.0;               // R
        float32Array[i + channelSize] = (g - 127.5) / 128.0;  // G
        float32Array[i + 2 * channelSize] = (b - 127.5) / 128.0; // B
    }
    
    // Create the input tensor
    const inputTensor = new ort.Tensor('float32', float32Array, [1, 3, 160, 160]);
    
    // Run ONNX inference
    console.log("runInference: Executing activeSession.run...");
    const feeds = { input: inputTensor };
    const results = await activeSession.run(feeds);
    const logits = results.output.data; // Float32Array of length 7
    
    // Apply Softmax function to logits
    const maxLogit = Math.max(...logits);
    const exps = logits.map(v => Math.exp(v - maxLogit));
    const sumExps = exps.reduce((a, b) => a + b, 0);
    const probabilities = Array.from(exps.map(v => v / sumExps));
    
    return { success: true, probabilities: probabilities };
}
