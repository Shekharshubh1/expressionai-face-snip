import zipfile
import os

def zip_extension():
    extension_dir = "chrome_extension"
    zip_name = "expressionai_face_snip.zip"
    
    if not os.path.exists(extension_dir):
        print(f"Error: Directory '{extension_dir}' not found.")
        return
        
    print(f"Packaging {extension_dir} -> {zip_name}...")
    
    with zipfile.ZipFile(zip_name, 'w', zipfile.ZIP_DEFLATED) as zip_file:
        for root, dirs, files in os.walk(extension_dir):
            for file in files:
                # Exclude any temporary, OS-specific, or test files
                if file.startswith('.') or file == "verify_wasm.html":
                    continue
                
                file_path = os.path.join(root, file)
                # Compute relative path inside the zip archive
                arc_name = os.path.relpath(file_path, extension_dir)
                zip_file.write(file_path, arc_name)
                print(f"  Added: {arc_name}")
                
    print(f"\nSuccess! Created clean store bundle at: {os.path.abspath(zip_name)}")

if __name__ == "__main__":
    zip_extension()
