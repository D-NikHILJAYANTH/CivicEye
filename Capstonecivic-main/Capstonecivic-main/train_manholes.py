import os
import shutil
import yaml
import torch
from ultralytics import YOLO

# Clean existing dataset directory if it exists
dataset_dir = 'manhole_dataset'
if os.path.exists(dataset_dir):
    shutil.rmtree(dataset_dir)

os.makedirs('manhole_dataset/images/train', exist_ok=True)
os.makedirs('manhole_dataset/labels/train', exist_ok=True)
os.makedirs('manhole_dataset/images/val', exist_ok=True)
os.makedirs('manhole_dataset/labels/val', exist_ok=True)

# Classes to copy and map
# In Civic-1:
# 0: closed manhole-not overflowing-
# 1: drainage overflow-repair-
# 2: fake manhole
# 3: open drainage-not overflowing-
# 4: open drainage-overflowing-
# 5: open manhole-not overflowing-
# 6: pothole
#
# Map classes 0, 1, 2, 3, 4, 5 -> 1 ('manhole')
# Map class 6 -> 2 ('pothole')
class_map = {
    0: 1,  # closed manhole -> manhole
    1: 1,  # drainage overflow -> manhole
    2: 1,  # fake manhole -> manhole
    3: 1,  # open drainage -> manhole
    4: 1,  # open drainage overflowing -> manhole
    5: 1,  # open manhole -> manhole
    6: 2   # pothole -> pothole
}

manhole_classes = {0, 1, 2, 3, 4, 5}

def process_split(split):
    source_img_dir = f'C:/Civic/Civic-1/{split}/images'
    source_lbl_dir = f'C:/Civic/Civic-1/{split}/labels'
    dest_img_dir = f'manhole_dataset/images/{split if split == "train" else "val"}'
    dest_lbl_dir = f'manhole_dataset/labels/{split if split == "train" else "val"}'
    
    if not os.path.exists(source_lbl_dir):
        return 0
        
    copied_count = 0
    for lbl_file in os.listdir(source_lbl_dir):
        if not lbl_file.endswith('.txt'):
            continue
        # Read labels
        with open(os.path.join(source_lbl_dir, lbl_file), 'r') as f:
            lines = f.readlines()
            
        # Check if it has any manhole/drainage labels
        has_manhole = False
        new_lines = []
        for line in lines:
            parts = line.strip().split()
            if parts:
                cls = int(parts[0])
                if cls in manhole_classes or cls == 6: # Copy images that have manholes or potholes
                    if cls in manhole_classes:
                        has_manhole = True
                    new_cls = class_map[cls]
                    new_lines.append(f"{new_cls} " + " ".join(parts[1:]) + "\n")
                    
        # If it has at least one manhole, save it
        if has_manhole and new_lines:
            img_file = lbl_file.replace('.txt', '.jpg')
            if not os.path.exists(os.path.join(source_img_dir, img_file)):
                img_file = lbl_file.replace('.txt', '.png')
            if os.path.exists(os.path.join(source_img_dir, img_file)):
                shutil.copy(os.path.join(source_img_dir, img_file), os.path.join(dest_img_dir, img_file))
                with open(os.path.join(dest_lbl_dir, lbl_file), 'w') as f:
                    f.writelines(new_lines)
                copied_count += 1
    return copied_count

train_count = process_split('train')
val_count = process_split('valid')

print(f"Prepared dataset: {train_count} train images, {val_count} val images")

data_yaml = {
    'path': 'C:/Civic/manhole_dataset',
    'train': 'images/train',
    'val': 'images/val',
    'nc': 3,
    'names': ['garbage', 'manhole', 'pothole']
}
with open('manhole_dataset/data.yaml', 'w') as f:
    yaml.dump(data_yaml, f)

# Check device dynamically
device = '0' if torch.cuda.is_available() else 'cpu'
print(f"Using device: {device}")

print('Starting training on manhole/pothole images from Civic-1...')
# Load base YOLOv11 model to start fine-tuning
model = YOLO('yolo11n.pt')
model.train(
    data='manhole_dataset/data.yaml', 
    epochs=5, 
    imgsz=640, 
    batch=16, 
    project='runs/detect', 
    name='manhole_finetune',
    device=device
)

# Copy the best weights to models/best.pt
shutil.copy('runs/detect/manhole_finetune/weights/best.pt', 'models/best.pt')
print('Training complete and model deployed!')

# Touch backend/main.py to trigger backend reload
main_py = 'backend/main.py'
if os.path.exists(main_py):
    os.utime(main_py, None)
    print("Touched backend/main.py to trigger server reload.")
