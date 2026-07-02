import os
import io
import base64
import numpy as np
import torch
import torch.nn.functional as F
import cv2
from PIL import Image
from flask import Flask, request, jsonify, render_template
from facenet_pytorch import InceptionResnetV1, fixed_image_standardization

app = Flask(__name__)

# Define the FER2013 emotion classes in order
EMOTION_CLASSES = ['Angry', 'Disgust', 'Fear', 'Happy', 'Sad', 'Surprise', 'Neutral']

# Initialize and load the model
print("Loading expression recognition model...")
model = InceptionResnetV1(classify=True, num_classes=7)
model_path = os.path.join(os.path.dirname(__file__), 'best_face_vggface2_finetuned.pth')

try:
    state_dict = torch.load(model_path, map_location='cpu')
    model.load_state_dict(state_dict)
    model.eval()
    print("Model loaded successfully!")
except Exception as e:
    print(f"Error loading model from {model_path}: {e}")
    model = None

# Initialize face detector
face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')

@app.after_request
def after_request(response):
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS')
    return response

@app.route('/')
def index():
    return render_template('index.html')

def process_face_and_predict(face_img):
    """
    Takes an OpenCV BGR image (cropped face), converts it to grayscale,
    applies CLAHE (contrast enhancement), resizes to 48x48,
    converts to 3-channel RGB, resizes to 160x160 (required by InceptionResnetV1),
    standardizes, and runs prediction.
    """
    # 1. Convert to grayscale
    gray_crop = cv2.cvtColor(face_img, cv2.COLOR_BGR2GRAY)
    
    # 2. Apply CLAHE (Contrast Limited Adaptive Histogram Equalization)
    # This normalizes illumination, shadows, and enhances contrast around facial expression lines
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    gray_crop = clahe.apply(gray_crop)
    
    # 3. Resize to 48x48 (matching the FER2013 dataset features)
    gray_48 = cv2.resize(gray_crop, (48, 48), interpolation=cv2.INTER_AREA)
    
    # 4. Convert back to RGB (3-channels) so it matches model's input architecture
    rgb_gray_48 = cv2.cvtColor(gray_48, cv2.COLOR_GRAY2RGB)
    
    # 5. Resize to 160x160 (standard input resolution for InceptionResnetV1)
    resized = cv2.resize(rgb_gray_48, (160, 160), interpolation=cv2.INTER_LINEAR)
    
    # 6. Convert to float tensor and standardize
    # HWC -> CHW, float32, normalized/standardized
    tensor_img = torch.tensor(resized, dtype=torch.float32).permute(2, 0, 1)
    standardized = fixed_image_standardization(tensor_img)
    
    # Add batch dimension
    input_tensor = standardized.unsqueeze(0)
    
    # 7. Model Inference
    if model is None:
        raise ValueError("Model is not loaded.")
        
    with torch.no_grad():
        logits = model(input_tensor)
        probabilities = F.softmax(logits, dim=1).squeeze(0).numpy()
        
    # 8. Encode the 48x48 processed grayscale crop to base64 for display
    # (Returning the 48x48 crop directly so the user can verify the exact FER2013 format!)
    _, buffer = cv2.imencode('.jpg', gray_48)
    base64_crop = base64.b64encode(buffer).decode('utf-8')
    
    return probabilities, base64_crop

@app.route('/predict', methods=['POST', 'OPTIONS'])
def predict():
    if request.method == 'OPTIONS':
        return jsonify({'status': 'ok'}), 200
        
    if model is None:
        return jsonify({'error': 'Model is not loaded on the server.'}), 500
        
    if 'image' not in request.files and 'image_base64' not in request.json:
        return jsonify({'error': 'No image data provided.'}), 400

    # Load image from file upload or base64 data
    try:
        if 'image' in request.files:
            file = request.files['image']
            image_bytes = file.read()
            nparr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        else:
            # Base64 string from webcam
            b64_data = request.json['image_base64']
            if ',' in b64_data:
                b64_data = b64_data.split(',')[1]
            image_bytes = base64.b64decode(b64_data)
            nparr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
        if img is None:
            return jsonify({'error': 'Failed to decode image.'}), 400
    except Exception as e:
        return jsonify({'error': f'Failed to process image: {str(e)}'}), 400

    # Detect faces
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    faces = face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(40, 40))
    
    results = []
    
    if len(faces) > 0:
        # Process each detected face
        # Sort faces by size (largest first)
        faces = sorted(faces, key=lambda f: f[2] * f[3], reverse=True)
        
        for (x, y, w, h) in faces[:3]:  # Limit to top 3 faces to keep it fast
            # Add padding margin to make the face crop more balanced (like FER2013)
            # 15% padding on each side captures context like jawline and forehead
            pad_h = int(h * 0.15)
            pad_w = int(w * 0.15)
            
            y_start = max(0, y - pad_h)
            y_end = min(img.shape[0], y + h + pad_h)
            x_start = max(0, x - pad_w)
            x_end = min(img.shape[1], x + w + pad_w)
            
            face_crop = img[y_start:y_end, x_start:x_end]
            try:
                probs, base64_crop = process_face_and_predict(face_crop)
                
                # Make class predictions dictionary
                predictions = {EMOTION_CLASSES[i]: float(probs[i]) for i in range(len(EMOTION_CLASSES))}
                dominant_emotion = EMOTION_CLASSES[np.argmax(probs)]
                
                results.append({
                    'box': [int(x), int(y), int(w), int(h)],
                    'face_detected': True,
                    'predictions': predictions,
                    'dominant': dominant_emotion,
                    'grayscale_crop': f"data:image/jpeg;base64,{base64_crop}"
                })
            except Exception as e:
                print(f"Error predicting on face crop: {e}")
                continue
    else:
        # No faces detected, run on the whole image as a fallback
        try:
            probs, base64_crop = process_face_and_predict(img)
            predictions = {EMOTION_CLASSES[i]: float(probs[i]) for i in range(len(EMOTION_CLASSES))}
            dominant_emotion = EMOTION_CLASSES[np.argmax(probs)]
            
            results.append({
                'box': [0, 0, int(img.shape[1]), int(img.shape[0])],
                'face_detected': False,
                'predictions': predictions,
                'dominant': dominant_emotion,
                'grayscale_crop': f"data:image/jpeg;base64,{base64_crop}"
            })
        except Exception as e:
            return jsonify({'error': f'Prediction on full image failed: {str(e)}'}), 500

    return jsonify({'results': results})

if __name__ == '__main__':
    # Default Flask port is 5000
    app.run(host='0.0.0.0', port=5000, debug=True)
