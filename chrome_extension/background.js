// Background service worker script

// Helper function to create the offscreen document if it doesn't exist
async function createOffscreen() {
    if (await chrome.offscreen.hasDocument()) {
        return;
    }
    await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['DOM_PARSER'],
        justification: 'Execute ONNX Runtime Web WASM inference without service worker dynamic import restrictions.'
    });
}

// Background Actions listener
chrome.action.onClicked.addListener((tab) => {
  // Inject the visual crop CSS
  chrome.scripting.insertCSS({
    target: { tabId: tab.id },
    files: ["crop.css"]
  }).catch(err => console.error("Error inserting CSS:", err));

  // Inject the crop content script
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["crop.js"]
  }).catch(err => console.error("Error executing script:", err));
});

// Robust helper to route predictions to offscreen sandbox with retry checks
async function sendPredictToOffscreen(dataUrl, request, sendResponse) {
    try {
        await createOffscreen();
    } catch (err) {
        console.error("Failed to create offscreen document:", err);
        sendResponse({ error: `Offscreen creation failed: ${err.message}` });
        return;
    }
    
    const trySend = (retriesLeft) => {
        chrome.runtime.sendMessage({
            action: "OFFSCREEN_PREDICT",
            dataUrl: dataUrl,
            x: request.x,
            y: request.y,
            w: request.w,
            h: request.h,
            dpi: request.dpi
        }, (response) => {
            const err = chrome.runtime.lastError;
            if (err && err.message.includes("Could not establish connection")) {
                if (retriesLeft > 0) {
                    console.log("Offscreen not ready yet, retrying in 100ms...");
                    setTimeout(() => trySend(retriesLeft - 1), 100);
                } else {
                    sendResponse({ error: `Connection to offscreen timed out: ${err.message}` });
                }
            } else if (err) {
                sendResponse({ error: err.message });
            } else {
                sendResponse(response);
            }
        });
    };
    
    // Start retrying for up to 1.5 seconds while page scripts boot
    trySend(15);
}

// Listener for crop coordinates and screenshot capture
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "PREDICT") {
        // Natively capture the tab screenshot inside background scope
        chrome.tabs.captureVisibleTab(null, { format: "jpeg", quality: 90 }, (dataUrl) => {
            if (chrome.runtime.lastError) {
                console.error("Capture visible tab failed:", chrome.runtime.lastError.message);
                sendResponse({ error: `Screen capture failed: ${chrome.runtime.lastError.message}` });
                return;
            }
            // Delegate image loading, cropping, and model execution to the offscreen sandbox
            sendPredictToOffscreen(dataUrl, request, sendResponse);
        });
        return true; // Keep channel open for async response
    }
});
