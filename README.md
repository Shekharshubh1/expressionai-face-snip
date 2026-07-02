# ExpressionAI Face Snip

ExpressionAI Face Snip is a privacy-first, on-device Chrome Extension that allows users to crop any facial region from a webpage and instantly analyze facial expressions offline. 

The extension downsamples selection crops to a standardized $48\times48$ viewport, and runs an INT8-quantized Deep Learning classifier locally using WebAssembly.

---

## Key Features
- **100% Offline & Local**: No server-side routing, API keys, or cloud hosting required. Network latency is completely bypassed.
- **Privacy-First Design**: Screen captures, face crops, and biometric predictions are processed strictly inside your local browser memory space. No user data ever leaves the local machine.
- **Glassmorphism Metrics UI**: Features a sleek, floating UI overlay with cyan/teal accents and emotion probability distributions (Angry, Disgust, Fear, Happy, Sad, Surprise, Neutral) with responsive micro-animations.
- **Advanced Preprocessing (Offline CLAHE Equivalent)**: Built-in local luminance-grayscale transformation and global histogram equalization to normalize shadows, brightness, and contrast.

---

## Technical Details
- **Architecture**: Chrome Manifest V3 (using Service Worker + Offscreen document WebAssembly compile sandboxing).
- **Quantized Engine**: Executes a dynamically quantized INT8 ONNX version (~23.4 MB) of a PyTorch face recognition classifier.
- **Inference Runtime**: Powered locally by `onnxruntime-web` compiled to a single-threaded CPU WebAssembly backend.

---

## Local Development Installation (Unpacked)
1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Toggle **Developer mode** (top-right slider) to **ON**.
3. Click the **Load unpacked** button (top-left).
4. Select the `chrome_extension/` directory.

## How to Use
1. Open any webpage that contains a visible face.
2. Click the **ExpressionAI Face Snip** extension icon in the Chrome toolbar.
3. Drag to draw a box around the facial region you want to analyze.
4. Release the mouse to capture the crop and run the offline model.
5. Read the floating results panel to see the dominant emotion and probability breakdown.
6. Close the panel when you are done, then repeat on another face if needed.

---

