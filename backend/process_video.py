import cv2
import sys
import os
import argparse
from core.detection import CivicDetector

def main():
    parser = argparse.ArgumentParser(description="Process video and detect infrastructure issues.")
    parser.add_argument("--input", type=str, required=True, help="Path to input video")
    parser.add_argument("--output", type=str, default="output.mp4", help="Path to save the output video")
    parser.add_argument("--show", action="store_true", help="Display the video while processing")
    args = parser.parse_args()

    if not os.path.exists(args.input):
        print(f"Error: Input video '{args.input}' not found.")
        return

    print("Loading AI Model...")
    detector = CivicDetector()
    
    cap = cv2.VideoCapture(args.input)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS)

    # Setup Video Writer
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    out = cv2.VideoWriter(args.output, fourcc, fps, (width, height))

    print(f"Processing video: {args.input}")
    print(f"Resolution: {width}x{height} at {fps} FPS")

    frame_count = 0
    total_potholes = 0
    total_issues = 0

    # To track cumulative unique issues we would need ID tracking.
    # We will show the live count on the frame, and cumulative count if we track IDs.
    
    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            break
            
        frame_count += 1
        
        # Process frame
        # process() returns an annotated base64 frame, but it modifies the frame inside or we can run model.predict directly.
        # Wait, CivicDetector.process() returns a base64 string. We need the raw frame.
        # Let's run model directly to get bounding boxes and draw them.
        
        results = detector.model.track(frame, imgsz=640, persist=True, verbose=False)
        result = results[0]
        
        annotated_frame = frame.copy()
        current_potholes = 0
        
        if result.boxes:
            classes = result.boxes.cls.cpu().numpy().astype(int)
            boxes = result.boxes.xywh.cpu().numpy()
            confidences = result.boxes.conf.cpu().numpy()
            
            for cls_idx, box, conf in zip(classes, boxes, confidences):
                raw_label = detector.model.names.get(cls_idx, "other")
                label = raw_label.lower()
                
                # Check if it's an issue like pothole
                is_standard = label in ["person", "car", "motorcycle", "bus", "truck", "vehicle"]
                if not is_standard and label != "other":
                    current_potholes += 1
                    total_issues += 1 # Rough cumulative count (not unique)
                    
                    # Draw
                    x_c, y_c, w, h = box
                    x = int(x_c - w/2)
                    y = int(y_c - h/2)
                    w = int(w)
                    h = int(h)
                    
                    cv2.rectangle(annotated_frame, (x, y), (x+w, y+h), (0, 0, 255), 3)
                    
                    label_text = f"{raw_label.title()} {conf:.2f}"
                    (text_w, text_h), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, 0.7, 2)
                    cv2.rectangle(annotated_frame, (x, y - text_h - 10), (x + text_w, y), (0, 0, 255), -1)
                    cv2.putText(annotated_frame, label_text, (x, y - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        
        # Overlay Live Counts
        overlay_text = f"Live Potholes: {current_potholes}"
        cv2.putText(annotated_frame, overlay_text, (30, 50), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 255), 3)

        out.write(annotated_frame)
        
        if args.show:
            cv2.imshow("Infrastructure Detection", annotated_frame)
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break

    cap.release()
    out.release()
    if args.show:
        cv2.destroyAllWindows()
        
    print(f"\nProcessing complete! Saved to {args.output}")
    print(f"Frames processed: {frame_count}")

if __name__ == "__main__":
    main()
