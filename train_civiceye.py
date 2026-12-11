# pyrefly: ignore [missing-import]
from ultralytics import YOLO
import os
import shutil
import logging

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def train_model():
    # 1. Load the base YOLOv11n weights
    logger.info("Initializing YOLOv11n model...")
    model = YOLO("yolo11n.pt")

    # 2. Find the dataset directory and data.yaml
    # Roboflow usually downloads to a folder like 'Pothole-Filling-1'
    dataset_path = None
    for root, dirs, files in os.walk("."):
        if "data.yaml" in files:
            dataset_path = os.path.join(root, "data.yaml")
            logger.info(f"Found dataset configuration at: {dataset_path}")
            break
    
    if not dataset_path:
        logger.error("Could not find data.yaml. Please ensure setup_data.py has been run successfully.")
        return

    # 3. Start Training with specified hyperparameters
    logger.info("Starting training pipeline...")
    results = model.train(
        data=dataset_path,
        epochs=50,
        imgsz=640,
        batch=16,
        augment=True,
        mosaic=1.0,
        name="civiceye_v1"
    )

    # 4. Copy the best weights to the models directory
    # Training results are usually in runs/detect/civiceye_v1/weights/best.pt
    best_weights_src = os.path.join("runs", "detect", "civiceye_v1", "weights", "best.pt")
    models_dir = "models"
    os.makedirs(models_dir, exist_ok=True)
    best_weights_dst = os.path.join(models_dir, "best.pt")

    if os.path.exists(best_weights_src):
        shutil.copy(best_weights_src, best_weights_dst)
        logger.info(f"Training complete. Best model saved to: {best_weights_dst}")
    else:
        logger.error(f"Could not find best.pt at {best_weights_src}")

if __name__ == "__main__":
    train_model()
