# ExpressionAI Face Snip

ExpressionAI Face Snip is a privacy-first, on-device Chrome Extension that allows users to crop any facial region from a webpage and instantly analyze facial expressions offline. 

The extension downsamples selection crops to a standardized $48\times48$ viewport, performs native luma contrast equalization, upscales the region to $160\times160$, and runs an INT8-quantized Deep Learning classifier locally using WebAssembly.

---

## Key Features
- **100% Offline & Local**: No server-side routing, API keys, or cloud hosting required. Network latency is completely bypassed.
- **Privacy-First Design**: Screen captures, face crops, and biometric predictions are processed strictly inside your local browser memory space. No user data ever leaves the local machine.
- **Glassmorphism Metrics UI**: Features a sleek, floating UI overlay displaying emotion probability distributions (Angry, Disgust, Fear, Happy, Sad, Surprise, Neutral) with responsive micro-animations.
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

---

## Chrome Web Store Submission Guide

Follow these steps to submit the extension to the Chrome Web Store:

### Step 1: Package the Extension
Run the packaging script in your terminal to generate the upload bundle:
```bash
python zip_extension.py
```
This automatically compiles the active source code, icons, local WebAssembly files, and quantized weights file into a clean `expressionai_face_snip.zip` file, excluding development/python source directories.

### Step 2: Register a Chrome Developer Account
1. Open the [Chrome Developer Dashboard](https://developer.chrome.com/dashboard).
2. Sign in with a Google account.
3. Pay the one-time registration fee ($5 USD) if required by Google.

### Step 3: Upload the Zip
1. Click **Add new item** in the developer dashboard.
2. Select and upload the generated `expressionai_face_snip.zip` file.

### Step 4: Complete the Store Listing Details
*   **Detailed Description**: Outline that the extension operates fully on-device to respect user privacy.
*   **Icon (128x128)**: Ensure the `icon.png` is placed.
*   **Screenshots**: You must upload at least one 1280x800 or 640x400 screenshot of the extension UI overlay showing predictions.

### Step 5: Privacy Policy & Permissions Disclosure
Since this extension uses sensitive permissions (`activeTab`, `scripting`, `offscreen`), Google requires a simple declaration:
1.  **Single Purpose**: Declare that the extension's sole purpose is "cropping facial regions on web pages and executing local machine learning classification of facial expressions."
2.  **Permission Justifications**:
    *   `activeTab` & `scripting`: Required to inject the selector box marquee overlay onto the webpage context.
    *   `offscreen`: Required to bypass Chrome Service Worker restrictions on dynamic imports, running WebAssembly locally.
3.  **Data Usage**: Check the boxes confirming you do **not** transmit user data to remote servers. Under the description, declare: 
    > *"ExpressionAI Face Snip executes all image processing and neural network calculations 100% locally on-device using WebAssembly inside an offscreen document sandbox. No images, facial coordinates, or prediction results are sent, collected, or shared with any remote servers."*
    *(Because the extension is fully offline, Google's automated review is often accelerated).*
