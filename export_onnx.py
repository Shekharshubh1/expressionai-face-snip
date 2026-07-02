import os
import torch
from facenet_pytorch import InceptionResnetV1
from onnxruntime.quantization import quantize_dynamic, QuantType

def export_and_quantize():
    model_path = 'best_face_vggface2_finetuned.pth'
    onnx_path = 'model_temp.onnx'
    quant_path = os.path.join('chrome_extension', 'model.onnx')
    
    # 1. Load PyTorch model
    print("Loading PyTorch model...")
    model = InceptionResnetV1(classify=True, num_classes=7)
    model.load_state_dict(torch.load(model_path, map_location='cpu'))
    model.eval()
    
    # 2. Export to ONNX
    print("Exporting to ONNX...")
    dummy_input = torch.randn(1, 3, 160, 160)
    torch.onnx.export(
        model,
        dummy_input,
        onnx_path,
        input_names=['input'],
        output_names=['output'],
        dynamic_axes={'input': {0: 'batch_size'}, 'output': {0: 'batch_size'}},
        opset_version=11
    )
    print(f"Exported float32 model to {onnx_path}")
    
    # 3. Quantize dynamically (int8)
    print("Quantizing model to int8...")
    os.makedirs('chrome_extension', exist_ok=True)
    quantize_dynamic(
        model_input=onnx_path,
        model_output=quant_path,
        weight_type=QuantType.QUInt8
    )
    print(f"Successfully quantized model to {quant_path}")
    
    # Clean up temp file
    if os.path.exists(onnx_path):
        os.remove(onnx_path)
    
if __name__ == '__main__':
    export_and_quantize()
