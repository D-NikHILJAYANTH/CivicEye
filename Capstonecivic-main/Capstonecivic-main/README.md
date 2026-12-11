# CivicEye+ 🏙️
### Predictive & Multimodal Urban Infrastructure Monitoring

CivicEye+ is a next-generation smart city solution designed to automate the monitoring of urban infrastructure using advanced AI and Computer Vision.

## 🚀 Technical Stack
- **Backend**: FastAPI (Python 3.10+)
- **Frontend**: React.js, Tailwind CSS, Lucide-react, Framer Motion
- **Vision**: YOLOv11 (Ultralytics), OpenCV, PyTorch (CUDA Enabled)
- **Database**: SQLite/PostgreSQL (Historical risk logs)

## 📁 Project Structure
- `/backend`: FastAPI application and logic.
    - `/api`: WebSocket and REST endpoints.
    - `/core`: GAN enhancement, YOLO inference, and severity scoring.
- `/frontend`: Vite + React dashboard.
- `/models`: Storage for `.pt` weight files.

## 🛠️ Setup Instructions

### Backend
1. Create a virtual environment: `python -m venv venv`
2. Activate it: `.\venv\Scripts\activate`
3. Install dependencies: `pip install -r requirements.txt`
4. Run server: `python backend/main.py`

### Frontend
1. Navigate to `/frontend`: `cd frontend`
2. Install dependencies: `npm install`
3. Run development server: `npm run dev`

## ✨ Key Features
- **Dual-Interface**: Seamless toggle between Live CCTV/Webcam streams and static File Analysis (Video/Image).
- **GAN Enhancement**: Integrated preprocessing layer to remove fog and low-light noise before detection.
- **Multi-Issue Detection**: Potholes, Drainage Overflow, Dustbins, Vehicles, and People.
- **Smart Metrics**: Built-in vehicle wait-time tracking and pedestrian overcrowding detection.
- **Risk Heatmapping**: Spatial visualization of infrastructure health across the city.
