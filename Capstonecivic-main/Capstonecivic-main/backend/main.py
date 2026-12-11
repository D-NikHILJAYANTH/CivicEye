from fastapi import FastAPI, WebSocket, UploadFile, File, Query
from fastapi.responses import FileResponse, JSONResponse
from starlette.background import BackgroundTask
from fastapi.middleware.cors import CORSMiddleware
import cv2
import asyncio
import numpy as np
import base64
import logging
import time
import os
import shutil
import tempfile
from backend.core.detection import CivicDetector
from backend.core.satellite_analytics_core import get_real_satellite_heatmap_data
# Setup Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="CivicEye+ AI Engine")

# CORS for React communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["x-severity-high", "x-severity-medium", "x-severity-low", "x-total-issues", "x-primary-issue-type"],
)

# Global Detector Instance
detector = CivicDetector()

@app.get("/")
async def root():
    return {"status": "online", "model": "yolo11n"}

@app.websocket("/ws/live")
async def websocket_endpoint(websocket: WebSocket):
    """
    Main live stream endpoint:
    1. Receives base64 encoded frontend webcam feed.
    2. Runs YOLOv11 detection on every frame.
    3. Counts persons and vehicles.
    4. Streams metrics and annotated frames to frontend.
    """
    await websocket.accept()
    logger.info("Neural link established - Streaming live")

    try:
        while True:
            # We wait to receive a frame from frontend
            data = await websocket.receive_text()
            
            # The data will be base64 data url from frontend: data:image/jpeg;base64,...
            if data.startswith("data:image"):
                base64_data = data.split(",")[1]
            else:
                base64_data = data
                
            frame_bytes = base64.b64decode(base64_data)
            nparr = np.frombuffer(frame_bytes, np.uint8)
            frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if frame is not None:
                results = detector.process(frame, is_live=True)
                
                # Extract metrics
                max_wait = 0
                if results.get("wait_time_alerts"):
                    max_wait = max(alert["wait_time"] for alert in results["wait_time_alerts"])
                
                # Send optimized payload (fix naming gap with frontend's expected 'annotated_frame')
                await websocket.send_json({
                    "annotated_frame": results["annotated_frame"],
                    "head_count": results["head_count"],
                    "vehicle_count": results["vehicle_count"],
                    "max_wait": round(max_wait, 1),
                    "infrastructure_issues": results.get("infrastructure_issues", [])
                })
            else:
                await websocket.send_json({"error": "Invalid frame"})
                
    except Exception as e:
        logger.error(f"WebSocket session ended: {e}")
    finally:
        logger.info("Frontend Stream Disconnected")
        try:
            await websocket.close()
        except:
            pass

@app.post("/analyze/file")
async def analyze_file(file: UploadFile = File(...)):
    """
    Endpoint for asynchronous processing of uploaded images.
    """
    contents = await file.read()
    nparr = np.frombuffer(contents, np.uint8)
    frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    if frame is not None:
        results = detector.process(frame, track=False)
        return results
    return JSONResponse(status_code=400, content={"error": "Invalid image"})

@app.post("/analyze/video")
async def analyze_video(file: UploadFile = File(...)):
    """
    Processes video or image frame-by-frame and returns the processed video with accurate counts.
    """
    import math
    
    # Create temp file
    suffix = os.path.splitext(file.filename)[1]
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = tmp.name

    if file.content_type and file.content_type.startswith("image/"):
        issues_found = {}
        severity_counts = {"High": 0, "Medium": 0, "Low": 0}
        total_head_count = 0
        frame = cv2.imread(tmp_path)
        if frame is not None:
            results = detector.process(frame, track=False)
            best_frame = results.get("annotated_frame")
            total_head_count = results.get("head_count", 0)
            issues = results.get("infrastructure_issues", [])
            for issue in issues:
                issue_class = issue["class"]
                issues_found[issue_class] = issues_found.get(issue_class, 0) + 1
                severity = issue.get("severity", "Medium")
                severity_counts[severity] += 1
                
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
            
        primary_issue = "Issue"
        primary_count = 0
        if issues_found:
            primary_issue = max(issues_found, key=issues_found.get)
            primary_count = issues_found[primary_issue]
        elif total_head_count > 0:
            primary_issue = "Headcount"
            primary_count = total_head_count
        else:
            primary_issue = "Invalid Image - No Objectives"
            primary_count = 0
            
        # Recalculate severity_counts precisely according to the new rules
        severity_counts = {"High": 0, "Medium": 0, "Low": 0}
        
        if primary_issue == "Headcount":
            if primary_count > 5:
                severity_counts["High"] = primary_count
            elif primary_count >= 3:
                severity_counts["Medium"] = primary_count
            else:
                severity_counts["Low"] = primary_count
        else:
            for issue_class, count in issues_found.items():
                if "Pothole" in issue_class:
                    if count > 4:
                        severity_counts["High"] += count
                    elif count >= 2:
                        severity_counts["Medium"] += count
                    else:
                        severity_counts["Low"] += count
                elif "Overflow" in issue_class or "Garbage" in issue_class or "Overcrowded" in issue_class:
                    severity_counts["High"] += count
                else: 
                    # For Dustbins, Manholes, etc. 
                    # The minor bar should not show, so default to Medium
                    severity_counts["Medium"] += count

        return {
            "annotated_frame": best_frame,
            "summary": {
                "primary_issue_type": primary_issue,
                "primary_issue_count": primary_count,
                "issues_detected": issues_found,
                "severity_distribution": severity_counts,
                "report_generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
                "status": "Success",
            }
        }
    else:
        cap = cv2.VideoCapture(tmp_path)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = cap.get(cv2.CAP_PROP_FPS)
        if fps == 0 or fps != fps:
            fps = 30.0
            
        out_path = tmp_path + "_output.webm"
        fourcc = cv2.VideoWriter_fourcc(*'vp80')
        out = cv2.VideoWriter(out_path, fourcc, fps, (width, height))
        known_issues = {} # dict mapping issue_class to list of (cx, cy)
        total_unique_issues = 0
        max_headcount = 0
        
        severity_counts = {"High": 0, "Medium": 0, "Low": 0}

        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break
                
            # Run the full detection pipeline
            results = detector.process(frame)
            
            # Decode the annotated frame back to numpy for video writing
            b64_bytes = base64.b64decode(results["annotated_frame"])
            nparr = np.frombuffer(b64_bytes, np.uint8)
            annotated_frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            current_issues = 0
            
            if results.get("head_count", 0) > max_headcount:
                max_headcount = results["head_count"]
                
            issues = results.get("infrastructure_issues", [])
            for issue in issues:
                issue_class = issue["class"]
                current_issues += 1
                
                x, y, w, h = issue["bbox"]
                cx, cy = x + w/2, y + h/2
                
                if issue_class not in known_issues:
                    known_issues[issue_class] = []
                    
                is_new = True
                for kx, ky in known_issues[issue_class]:
                    if math.hypot(cx - kx, cy - ky) < 150: # distance threshold for same issue
                        is_new = False
                        break
                        
                if is_new:
                    known_issues[issue_class].append((cx, cy))
                    total_unique_issues += 1
            
            # Overlay Stats
            text_line1 = f"Live Issues: {current_issues}"
            # Show Max Crowd only if no non-crowd infrastructure issues are detected
            # and we have evidence it's a crowd video (headcount > 0 or Overcrowded area found)
            if not any(k for k in known_issues if "Overcrowded" not in k):
                if max_headcount > 0 or "Overcrowded" in known_issues:
                    text_line1 += f" | Max Crowd: {max_headcount}"

            cv2.putText(annotated_frame, text_line1, (30, 50), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 255), 3)
            cv2.putText(annotated_frame, f"Total Unique Issues: {total_unique_issues}", (30, 90), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 3)

            out.write(annotated_frame)
            
        cap.release()
        out.release()
        
        def cleanup():
            try:
                if os.path.exists(tmp_path): os.unlink(tmp_path)
                if os.path.exists(out_path): os.unlink(out_path)
            except:
                pass

        # Recalculate severity_counts precisely according to the custom rules for video
        severity_counts = {"High": 0, "Medium": 0, "Low": 0}
        
        if max_headcount > 0:
            if max_headcount > 5:
                severity_counts["High"] += max_headcount
            elif max_headcount >= 3:
                severity_counts["Medium"] += max_headcount
            else:
                severity_counts["Low"] += max_headcount
                
        for issue_class, points in known_issues.items():
            count = len(points)
            if "Pothole" in issue_class:
                if count > 4:
                    severity_counts["High"] += count
                elif count >= 2:
                    severity_counts["Medium"] += count
                else:
                    severity_counts["Low"] += count
            elif "Overflow" in issue_class or "Garbage" in issue_class or "Overcrowded" in issue_class:
                severity_counts["High"] += count
            else: 
                severity_counts["Medium"] += count

        primary_issue_type = "Video Report"
        if known_issues:
            primary_issue_type = max(known_issues, key=lambda k: len(known_issues[k]))
        elif max_headcount > 0:
            primary_issue_type = "Headcount"
            if total_unique_issues == 0:
                total_unique_issues = max_headcount

        headers = {
            "x-severity-high": str(severity_counts["High"]),
            "x-severity-medium": str(severity_counts["Medium"]),
            "x-severity-low": str(severity_counts["Low"]),
            "x-total-issues": str(total_unique_issues),
            "x-primary-issue-type": primary_issue_type
        }

        return FileResponse(
            out_path, 
            media_type="video/webm", 
            filename="processed_potholes.webm", 
            background=BackgroundTask(cleanup),
            headers=headers
        )

@app.get("/api/v1/heatmap-data")
async def get_heatmap_data(lat: float = Query(...), lon: float = Query(...)):
    try:
        data = get_real_satellite_heatmap_data(lat, lon, 5000)
        return JSONResponse(content={"status": "success", "data": data})
    except Exception as e:
        logger.error(f"Heatmap data generation failed: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
