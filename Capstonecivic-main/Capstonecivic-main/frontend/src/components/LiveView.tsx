import React, { useState, useEffect, useRef } from 'react';
import { Camera, Zap, AlertTriangle, Users, Car, Upload, Activity, RefreshCw } from 'lucide-react';

const LiveView: React.FC = () => {
    const [isStreaming, setIsStreaming] = useState(false);
    const [ganActive, setGanActive] = useState(true);
    const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');

    // Stream data states
    const [frameSrc, setFrameSrc] = useState<string | null>(null);
    const [headCount, setHeadCount] = useState<number>(0);
    const [vehicleCount, setVehicleCount] = useState<number>(0);
    const [maxWait, setMaxWait] = useState<number>(0);
    const [issueCount, setIssueCount] = useState<number>(0);
    const [recentAlerts, setRecentAlerts] = useState<any[]>([]);
    const [webcamError, setWebcamError] = useState<string | null>(null);
    const [videoFile, setVideoFile] = useState<File | null>(null);

    const wsRef = useRef<WebSocket | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const requestRef = useRef<number | null>(null);
    const captureTimeoutRef = useRef<any | null>(null);

    const captureFrame = () => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
        if (!isStreaming) return;

        const video = videoRef.current;
        if (!video || video.paused || video.ended) {
            captureTimeoutRef.current = setTimeout(() => {
                requestRef.current = requestAnimationFrame(captureFrame);
            }, 100);
            return;
        }

        const canvas = canvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
                if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
                    canvas.width = video.videoWidth || 640;
                    canvas.height = video.videoHeight || 480;
                }
                if (canvas.width > 0 && canvas.height > 0) {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
                    wsRef.current.send(dataUrl);
                }
            }
        }

        captureTimeoutRef.current = setTimeout(() => {
            requestRef.current = requestAnimationFrame(captureFrame);
        }, 150); // Target ~6-7 FPS to avoid overload
    };

    const startCapture = async () => {
        if (videoFile) {
            if (videoRef.current) {
                const url = URL.createObjectURL(videoFile);
                videoRef.current.src = url;
                videoRef.current.loop = true;
                videoRef.current.muted = true;
                try {
                    await videoRef.current.play();
                } catch (e) {
                    console.error("Video play error:", e);
                }
            }
        } else {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        width: 640,
                        height: 480,
                        facingMode: facingMode
                    }
                });
                streamRef.current = stream;
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    await videoRef.current.play();
                }
            } catch (err) {
                setWebcamError("Failed to access webcam.");
                return;
            }
        }
        requestRef.current = requestAnimationFrame(captureFrame);
    };

    const stopCapture = () => {
        if (requestRef.current) cancelAnimationFrame(requestRef.current);
        if (captureTimeoutRef.current) clearTimeout(captureTimeoutRef.current);

        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.pause();
            if (!videoFile) videoRef.current.srcObject = null;
        }
    };

    useEffect(() => {
        if (isStreaming) {
            const ws = new WebSocket('ws://localhost:8000/ws/live');
            wsRef.current = ws;

            ws.onopen = () => {
                console.log('Connected to CCTV stream');
                setWebcamError(null);
                startCapture();
            };

            ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.error) {
                        setWebcamError(data.error);
                        setIsStreaming(false);
                        return;
                    }

                    if (data.annotated_frame) {
                        setFrameSrc(`data:image/jpeg;base64,${data.annotated_frame}`);
                    }
                    if (data.head_count !== undefined) setHeadCount(data.head_count);
                    if (data.vehicle_count !== undefined) setVehicleCount(data.vehicle_count);
                    if (data.max_wait !== undefined) setMaxWait(data.max_wait);

                    if (data.infrastructure_issues) {
                        setIssueCount(data.infrastructure_issues.length);
                        if (data.infrastructure_issues.length > 0) {
                            const newAlerts = data.infrastructure_issues.map((i: any) => ({
                                type: i.class,
                                location: "Live Stream",
                                time: new Date().toLocaleTimeString(),
                                severity: i.severity
                            }));
                            setRecentAlerts(prev => {
                                // Prevent overwhelming the list with duplicates
                                const all = [...newAlerts, ...prev];
                                const unique = all.filter((v, i, a) => a.findIndex(t => (t.type === v.type && t.time === v.time)) === i);
                                return unique.slice(0, 5);
                            });
                        }
                    } else {
                        setIssueCount(0);
                    }
                } catch (err) {
                    console.error("Error parsing message", err);
                }
            };

            ws.onerror = (error) => {
                console.error('WebSocket Error:', error);
                setWebcamError('Connection failed.');
                setIsStreaming(false);
            };

            ws.onclose = () => {
                console.log('Stream stopped');
                stopCapture();
            };
        } else {
            if (wsRef.current) {
                wsRef.current.close();
                wsRef.current = null;
            }
            stopCapture();
            setFrameSrc(null);
            setHeadCount(0);
            setVehicleCount(0);
            setMaxWait(0);
            setIssueCount(0);
        }

        return () => {
            if (wsRef.current) {
                wsRef.current.close();
                wsRef.current = null;
            }
            stopCapture();
        };
    }, [isStreaming, videoFile, facingMode]);

    const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setVideoFile(e.target.files[0]);
            setIsStreaming(false);
            setRecentAlerts([]);
        }
    };

    return (
        <div className="space-y-6">
            {/* Hidden video and canvas for capturing */}
            <video ref={videoRef} className="hidden" playsInline />
            <canvas ref={canvasRef} className="hidden" />

            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                    <h3 className="text-2xl font-bold">Live Monitoring</h3>
                    <p className="text-muted-foreground">Real-time CCTV & Video infrastructure analysis</p>
                </div>
                <div className="flex flex-wrap gap-3">
                    <label className="flex items-center gap-2 px-4 py-2 rounded-lg border bg-muted border-border text-muted-foreground cursor-pointer hover:bg-white/5 transition-all">
                        <Upload size={18} />
                        {videoFile ? videoFile.name.substring(0, 15) + "..." : "Upload Video"}
                        <input type="file" accept="video/*" className="hidden" onChange={handleVideoUpload} />
                    </label>
                    {videoFile && (
                        <button
                            onClick={() => { setVideoFile(null); setIsStreaming(false); }}
                            className="px-4 py-2 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-all text-sm"
                        >
                            Clear
                        </button>
                    )}
                    <button
                        onClick={() => setGanActive(!ganActive)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-all ${ganActive ? 'bg-primary/10 border-primary text-primary' : 'bg-muted border-border text-muted-foreground'
                            }`}
                    >
                        <Zap size={18} />
                        GAN Decrossing {ganActive ? 'ON' : 'OFF'}
                    </button>
                    {!videoFile && isStreaming && (
                        <button
                            onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg border bg-muted border-border text-muted-foreground hover:bg-white/5 transition-all cursor-pointer"
                        >
                            <RefreshCw size={18} />
                            {facingMode === 'user' ? 'Front Cam' : 'Back Cam'}
                        </button>
                    )}
                    <button
                        onClick={() => setIsStreaming(!isStreaming)}
                        className={`px-6 py-2 rounded-lg font-semibold transition-all ${isStreaming ? 'bg-red-500 hover:bg-red-600' : 'bg-primary hover:bg-primary/90 shadow-[0_4px_12px_rgba(59,130,246,0.3)]'
                            }`}
                    >
                        {isStreaming ? 'Stop Feed' : 'Start Feed'}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Video Feed */}
                <div className="lg:col-span-2 relative aspect-video glass-panel overflow-hidden group">
                    {!isStreaming ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground">
                            <Camera size={64} className="mb-4 opacity-20" />
                            <p className="text-sm">{videoFile ? "Video loaded. Click 'Start Feed' to analyze." : "Connect to CCTV or Upload Video to begin"}</p>
                            {webcamError && (
                                <p className="text-red-500 text-sm mt-4 font-bold">{webcamError}</p>
                            )}
                        </div>
                    ) : (
                        <div className="absolute inset-0 bg-black flex items-center justify-center">
                            {frameSrc ? (
                                <img src={frameSrc} alt="Live Stream" className="w-full h-full object-contain" />
                            ) : (
                                <div className="text-white/50 text-xs font-mono italic">
                                    [ CONNECTING... ]
                                </div>
                            )}

                            {/* Information Overlays */}
                            {!frameSrc && (
                                <div className="absolute top-10 left-10 p-2 border border-red-500 bg-red-500/10 text-red-500 text-[10px] font-bold rounded">
                                    WAITING FOR VIDEO FEED
                                </div>
                            )}
                        </div>
                    )}

                    {/* Status Overlays */}
                    <div className="absolute top-4 right-4 flex gap-2">
                        <span className="px-2 py-1 bg-black/60 backdrop-blur-md rounded text-[10px] font-bold border border-white/10 uppercase">
                            LIVE {videoFile && "(FILE)"}
                        </span>
                        {isStreaming && !webcamError && (
                            <span className="px-2 py-1 bg-green-500/20 backdrop-blur-md rounded text-[10px] font-bold border border-green-500/50 text-green-400 uppercase">
                                Stable Connection
                            </span>
                        )}
                        {webcamError && (
                            <span className="px-2 py-1 bg-red-500/20 backdrop-blur-md rounded text-[10px] font-bold border border-red-500/50 text-red-400 uppercase">
                                Error
                            </span>
                        )}
                    </div>
                </div>

                {/* Real-time Side Panel */}
                <div className="space-y-4">
                    <StatsCard
                        title="Live Infrastructure Issues"
                        value={isStreaming ? issueCount.toString() : "-"}
                        icon={<Activity size={20} className="text-red-400" />}
                        subtitle={issueCount > 0 ? "Potholes/Hazards Detected" : "No Critical Issues"}
                    />
                    <div className="grid grid-cols-2 gap-4">
                        <StatsCard
                            title="People Count"
                            value={isStreaming ? headCount.toString() : "-"}
                            icon={<Users size={20} className="text-blue-400" />}
                            subtitle={headCount > 50 ? "Overcrowd" : "Normal"}
                        />
                        <StatsCard
                            title="Vehicle Traffic"
                            value={isStreaming ? vehicleCount.toString() : "-"}
                            icon={<Car size={20} className="text-purple-400" />}
                            subtitle={`Max Wait: ${isStreaming ? maxWait.toFixed(1) : "-"}s`}
                        />
                    </div>
                    <div className="glass-panel p-4 space-y-4">
                        <h4 className="font-semibold text-sm flex items-center justify-between">
                            Recent Alerts
                            <AlertTriangle size={14} className={recentAlerts.length > 0 ? "text-yellow-500" : "text-muted-foreground"} />
                        </h4>
                        <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2 custom-scrollbar">
                            {recentAlerts.length > 0 ? recentAlerts.map((alert, idx) => (
                                <AlertItem key={idx} time={alert.time} type={alert.type} location={alert.location} severity={alert.severity} />
                            )) : (
                                <div className="text-xs text-muted-foreground text-center py-4">No recent alerts</div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const StatsCard = ({ title, value, icon, subtitle }: any) => (
    <div className="glass-panel p-4">
        <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">{title}</span>
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center">
                {icon}
            </div>
        </div>
        <div className="text-2xl font-bold">{value}</div>
        <div className="text-[10px] text-muted-foreground mt-1 truncate">{subtitle}</div>
    </div>
);

const AlertItem = ({ time, type, location, severity }: any) => (
    <div className="flex items-center justify-between bg-white/5 p-2 rounded-lg text-xs">
        <div className="flex flex-col">
            <span className="font-semibold">{type} Detected</span>
            <span className="text-[10px] text-muted-foreground">{location}</span>
        </div>
        <div className="flex flex-col items-end">
            <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${severity === 'High' ? 'bg-red-500/20 text-red-400' : 'bg-yellow-500/20 text-yellow-400'
                }`}>{severity}</span>
            <span className="text-[10px] text-muted-foreground mt-1">{time}</span>
        </div>
    </div>
);

export default LiveView;
