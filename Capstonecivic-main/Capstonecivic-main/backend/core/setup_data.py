#!/usr/bin/env python3
import os
import logging
from roboflow import Roboflow

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def download_data():
    """
    Downloads urban infrastructure dataset (Potholes, Drainage, etc.) from Roboflow.
    """
    # Initialize Roboflow
    # The user should provide their API key here or set it in environment variables
    api_key = os.getenv("ROBOFLOW_API_KEY", "JcS4JcK6zOYFq7c6R8l9")
    
    if api_key == "JcS4JcK6zOYFq7c6R8l9":
        logger.info("Using provided Roboflow API key.")
    
    try:
        rf = Roboflow(api_key=api_key)
        
        # Access the workspace and project
        # Using the actual project found in the account: 'Civic'
        workspace = rf.workspace("akhils-workspace-gr1yo")
        project = workspace.project("civic-ptkrm")
        
        logger.info(f"Downloading dataset: {project.name}...")
        
        # Download the dataset in YOLOv8 format (compatible with YOLOv11)
        dataset = project.version(1).download("yolov8")
        
        # Move the dataset to a more permanent location if needed
        # For now, it will be in the project root under the dataset name
        logger.info(f"Dataset downloaded to: {dataset.location}")
        
    except Exception as e:
        logger.error(f"Failed to download dataset: {e}")

if __name__ == "__main__":
    # Ensure the models directory exists
    os.makedirs("models", exist_ok=True)
    download_data()
