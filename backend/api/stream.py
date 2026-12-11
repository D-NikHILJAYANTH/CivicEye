from fastapi import APIRouter, WebSocket
import cv2
import asyncio
import logging
import time
from backend.core.detection import CivicDetector

router = APIRouter()
logger = logging.getLogger(__name__)

# Initialize single instance of the detector
detector = CivicDetector()

@router.websocket("/ws/live")
async def webcam_stream(websocket: WebSocket):
    await websocket.accept()
    
    # Initialize webcam
    cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)
    if not cap.isOpened():
        logger.error("Webcam initialization failed")
        await websocket.send_json({"error": "Hardware busy or not found"})
        await websocket.close()
        return

    logger.info("CCTV Stream Session Started")
    
    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break
                
            # Process frame through the CivicDetector
            # (Detector handles GAN enhancement internally or we could add it back if needed)
            results = detector.process(frame)
            
            # Calculate max_wait from wait_time_alerts
            max_wait = 0
            if results["wait_time_alerts"]:
                max_wait = max(alert["wait_time"] for alert in results["wait_time_alerts"])
            
            # Send optimized payload to frontend
            await websocket.send_json({
                "frame": results["annotated_frame"],
                "head_count": results["head_count"],
                "vehicle_count": results["vehicle_count"],
                "max_wait": round(max_wait, 1)
            })
            
            # Throttle to maintain system stability (~20 FPS)
            await asyncio.sleep(0.05)
            
    except Exception as e:
        logger.error(f"Stream interrupted: {e}")
    finally:
        logger.info("Releasing system camera...")
        cap.release()
        try:
            await websocket.close()
        except:
            pass
