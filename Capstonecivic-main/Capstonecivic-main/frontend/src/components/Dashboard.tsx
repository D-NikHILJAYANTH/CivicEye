import React, { useState, useEffect, useRef } from 'react';
import {
  Shield,
  Video,
  Upload,
  Monitor,
  Database,
  Satellite,
  ChevronRight,
  CheckCircle,
  Clock,
  Trash2,
  Search,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface DetectionData {
  annotated_frame: string;
  head_count: number;
  vehicle_count: number;
  max_wait: number;
}

const Dashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'live' | 'manual'>('live');
  const [activePage, setActivePage] = useState<'neural' | 'video' | 'risk' | 'satellite'>('neural');
  const [alerts, setAlerts] = useState<{ msg: string, time: string, level: string }[]>([
    { msg: 'Neural engine initialized', time: '14:02:11', level: 'info' },
    { msg: 'Sourcing stream: CCTV_NODE_04', time: '14:02:12', level: 'success' },
  ]);
  const [streamData, setStreamData] = useState<DetectionData | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [reportData, setReportData] = useState<any | null>(null);
  const [analysisImage, setAnalysisImage] = useState<string | null>(null);
  const [analysisVideo, setAnalysisVideo] = useState<string | null>(null);
  // Risk Archives state
  const [archivedReports, setArchivedReports] = useState<any[]>(() => {
    const saved = localStorage.getItem('civic_archived_reports');
    return saved ? JSON.parse(saved) : [];
  });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    localStorage.setItem('civic_archived_reports', JSON.stringify(archivedReports));
  }, [archivedReports]);
  useEffect(() => {
    const savedPage = sessionStorage.getItem('civic_active_page');
    const savedTab = sessionStorage.getItem('civic_active_tab');
    if (savedPage) {
      setActivePage(savedPage as any);
      sessionStorage.removeItem('civic_active_page');
    }
    if (savedTab) {
      setActiveTab(savedTab as any);
      sessionStorage.removeItem('civic_active_tab');
    }
  }, []);

  const showToast = (message: string, type: 'success' | 'info' | 'warning') => {
    setToast({ message, type });
  };

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const handleSendReport = () => {
    if (!reportData) return;

    const highCount = reportData.severity_distribution?.High || 0;
    const mediumCount = reportData.severity_distribution?.Medium || 0;
    const lowCount = reportData.severity_distribution?.Low || 0;

    const hasCriticalOrMajor = highCount > 0 || mediumCount > 0;
    const hasOnlyMinor = lowCount > 0 && highCount === 0 && mediumCount === 0;

    if (hasCriticalOrMajor) {
      const newReport = {
        id: `REP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        title: reportData.primary_issue_type === 'Video Report'
          ? `Video Security Report`
          : `${reportData.primary_issue_type} Detection Report`,
        timestamp: new Date().toLocaleString(),
        primary_issue_type: reportData.primary_issue_type,
        primary_issue_count: reportData.primary_issue_count,
        issues_detected: reportData.issues_detected || {},
        severity_distribution: {
          High: highCount,
          Medium: mediumCount,
          Low: lowCount,
        },
        image: analysisImage ? `data:image/jpeg;base64,${analysisImage}` : null,
        video: analysisVideo || null,
        status: 'pending',
      };

      setArchivedReports(prev => [newReport, ...prev]);
      addAlert(`Report successfully archived with Pending status.`, 'success', new Date().toLocaleTimeString());
      showToast('Report archived with PENDING status!', 'success');
    } else if (hasOnlyMinor) {
      addAlert('not a big problem, can be easily solved', 'info', new Date().toLocaleTimeString());
      showToast('not a big problem, can be easily solved', 'info');
    } else {
      addAlert('No significant issues detected in report', 'info', new Date().toLocaleTimeString());
      showToast('No significant issues detected', 'info');
    }
  };

  const toggleReportStatus = (id: string) => {
    setArchivedReports(prev => prev.map(report => {
      if (report.id === id) {
        const nextStatus = report.status === 'pending' ? 'completed' : 'pending';
        showToast(`Report marked as ${nextStatus.toUpperCase()}`, 'success');
        addAlert(`Report ${id} status updated to ${nextStatus}`, 'success', new Date().toLocaleTimeString());
        return { ...report, status: nextStatus };
      }
      return report;
    }));
  };

  const deleteReport = (id: string) => {
    setArchivedReports(prev => prev.filter(report => report.id !== id));
    showToast('Report deleted from archives', 'warning');
    addAlert(`Report ${id} permanently deleted`, 'warning', new Date().toLocaleTimeString());
  };

  // Define filteredReports for the archives view
  const filteredReports = archivedReports.filter(report => {
    const matchesFilter = filter === 'all' || report.status === filter;
    const matchesSearch = (report.primary_issue_type?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
      (report.title?.toLowerCase() || '').includes(searchQuery.toLowerCase()) ||
      (report.timestamp?.toLowerCase() || '').includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });
  const ws = useRef<WebSocket | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isRecording, setIsRecording] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setReportData(null);
    setAnalysisImage(null);
    setAnalysisVideo(null);
  }, [activePage, activeTab]);

  useEffect(() => {
    let intervalId: any;
    let isActive = true;
    let mediaStream: MediaStream | null = null;
    let isProcessing = false;

    if (activeTab === 'live' && isRecording) {
      ws.current = new WebSocket('ws://localhost:8000/ws/live');
      ws.current.onopen = () => {
        if (!isActive) return;
        setIsConnected(true);
        navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: facingMode
          }
        })
          .then(stream => {
            if (!isActive) {
              stream.getTracks().forEach(track => track.stop());
              return;
            }
            mediaStream = stream;
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
              videoRef.current.onloadedmetadata = () => {
                if (isActive) videoRef.current?.play();
              };
            }

            intervalId = setInterval(() => {
              if (
                videoRef.current &&
                canvasRef.current &&
                ws.current?.readyState === WebSocket.OPEN &&
                !isProcessing
              ) {
                const video = videoRef.current;
                const canvas = canvasRef.current;

                if (video.videoWidth > 0 && video.videoHeight > 0) {
                  // Normalize resolution to 640px width for peak performance
                  const targetWidth = 640;
                  const scaleFactor = targetWidth / video.videoWidth;
                  canvas.width = targetWidth;
                  canvas.height = video.videoHeight * scaleFactor;

                  const ctx = canvas.getContext('2d');
                  if (ctx) {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    const dataURL = canvas.toDataURL('image/jpeg', 0.4); // slightly lower quality for speed
                    isProcessing = true;
                    ws.current.send(dataURL);
                  }
                }
              }
            }, 150); // ~6-7 FPS is optimal for real-time AI overlay
          })
          .catch(err => {
            console.error("Camera access failed", err);
            addAlert("Camera access denied or unavailable", "warning", new Date().toLocaleTimeString());
          });
      };

      ws.current.onmessage = (event) => {
        isProcessing = false; // Release lock when backend responds
        if (!isActive) return;
        const payload = JSON.parse(event.data);
        if (payload.error) return;
        setStreamData({
          annotated_frame: payload.annotated_frame,
          head_count: payload.head_count,
          vehicle_count: payload.vehicle_count,
          max_wait: payload.max_wait
        });
        if (payload.max_wait > 10) {
          const timestamp = new Date().toLocaleTimeString([], { hour12: false });
          addAlert(`Anomaly: Delay ${payload.max_wait}s detected`, 'warning', timestamp);
        }
      };

      ws.current.onclose = () => setIsConnected(false);

      return () => {
        isActive = false;
        clearInterval(intervalId);
        if (mediaStream) {
          mediaStream.getTracks().forEach(track => track.stop());
        }
        if (ws.current) {
          ws.current.close();
          ws.current = null;
        }
      };
    }
  }, [activeTab, isRecording, facingMode]);

  const addAlert = (msg: string, level: string, time: string) => {
    setAlerts(prev => [{ msg, level, time }, ...prev].slice(0, 5));
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (activePage === 'video' && !file.type.startsWith('video/')) {
      addAlert('Only video files are supported in Video Analysis', 'warning', new Date().toLocaleTimeString());
      return;
    }
    if (activePage === 'neural' && !file.type.startsWith('image/')) {
      addAlert('Only image files are supported in Volumetric Upload', 'warning', new Date().toLocaleTimeString());
      return;
    }

    setIsAnalyzing(true);
    setReportData(null);
    setAnalysisImage(null);
    setAnalysisVideo(null);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://localhost:8000/analyze/video', {
        method: 'POST',
        body: formData,
      });

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const data = await response.json();
        if (data.error) {
          addAlert(data.error, 'warning', new Date().toLocaleTimeString());
          showToast(data.error, 'warning');
          return;
        }
        setReportData(data.summary);
        setAnalysisImage(data.annotated_frame);
        addAlert(`Report Generated: ${data.summary.primary_issue_count} ${data.summary.primary_issue_type}`, 'success', new Date().toLocaleTimeString());
      } else {
        const blob = await response.blob();
        const videoUrl = URL.createObjectURL(blob);
        setAnalysisVideo(videoUrl);

        const high = parseInt(response.headers.get("x-severity-high") || "0");
        const medium = parseInt(response.headers.get("x-severity-medium") || "0");
        const low = parseInt(response.headers.get("x-severity-low") || "0");
        const total = parseInt(response.headers.get("x-total-issues") || "0");
        const primaryIssueType = response.headers.get("x-primary-issue-type") || "Video Report";

        setReportData({
          primary_issue_type: primaryIssueType,
          primary_issue_count: total > 0 ? total : "Live Count Overlay",
          issues_detected: {},
          severity_distribution: { High: high, Medium: medium, Low: low },
          report_generated_at: new Date().toLocaleTimeString()
        });
        addAlert('Video Analysis Complete', 'success', new Date().toLocaleTimeString());
      }
    } catch (err: any) {
      if (err.message === 'Failed to fetch') {
        addAlert('Backend server is offline or still booting up. Please wait.', 'warning', new Date().toLocaleTimeString());
        showToast('Backend server is offline or still booting up. Please wait.', 'warning');
      } else {
        addAlert('Analysis failed: ' + err.message, 'warning', new Date().toLocaleTimeString());
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="flex h-screen bg-[#030303] overflow-hidden text-zinc-100">
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* Cinematic Sidebar */}
      <aside className="w-80 glass border-r border-white/5 flex flex-col z-20">
        <div className="p-8">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-4 mb-2"
          >
            <div className="p-2.5 bg-blue-600 rounded-xl glow-blue">
              <Shield size={24} className="text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tighter text-glow">CIVICEYE+</h1>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
                <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Live Terminal</span>
              </div>
            </div>
          </motion.div>
        </div>

        <nav className="flex-1 px-4 space-y-1">
          <NavItem icon={<Monitor size={20} />} label="Neural Dashboard" active={activePage === 'neural'} onClick={() => { setActivePage('neural'); setActiveTab('live'); }} />
          <NavItem icon={<Satellite size={20} />} label="Satellite Logic" active={activePage === 'satellite'} onClick={() => { setActivePage('satellite'); setActiveTab('manual'); }} />
          <NavItem
            icon={<Database size={20} />}
            label="Risk Archives"
            active={activePage === 'risk'}
            onClick={() => setActivePage('risk')}
          />
          <NavItem icon={<Video size={20} />} label="Video Analysis" active={activePage === 'video'} onClick={() => { setActivePage('video'); setActiveTab('manual'); }} />
        </nav>

        <div className="p-6 mt-auto">
          <div className="glass rounded-2xl p-4 bg-blue-500/5">
            <h3 className="text-[10px] font-black uppercase text-zinc-500 mb-4 tracking-widest">Real-time Feed</h3>
            <div className="space-y-3">
              <AnimatePresence>
                {alerts.map((alert, i) => (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={i}
                    className="flex gap-3 items-start"
                  >
                    <div className={`w-1 h-8 rounded-full ${alert.level === 'warning' ? 'bg-orange-500' : 'bg-blue-500/20'}`} />
                    <div>
                      <p className="text-[11px] font-medium leading-tight text-zinc-300">{alert.msg}</p>
                      <span className="text-[9px] font-mono text-zinc-600">{alert.time}</span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Orchestrator */}
      <main className="flex-1 flex flex-col relative">
        {/* Top Header */}
        <header className="h-20 flex items-center justify-between px-10 glass border-b border-white/5 mx-6 mt-6 rounded-3xl z-10">
          <div className="flex gap-10">
            {activePage === 'neural' ? (
              <>
                <TabButton active={activeTab === 'live'} onClick={() => setActiveTab('live')} label="LIVE STREAMS" icon={<Video size={18} />} />
                <TabButton active={activeTab === 'manual'} onClick={() => setActiveTab('manual')} label="IMAGE ANALYSIS" icon={<Upload size={18} />} />
              </>
            ) : activePage === 'video' ? (
              <TabButton active={true} onClick={() => { }} label="VIDEO ANALYSIS UPLOAD" icon={<Video size={18} />} />
            ) : activePage === 'satellite' ? (
              <TabButton active={true} onClick={() => { }} label="SATELLITE LOGIC SYSTEM" icon={<Satellite size={18} />} />
            ) : (
              <TabButton active={true} onClick={() => { }} label="RISK ARCHIVES SYSTEM" icon={<Database size={18} />} />
            )}
          </div>

          <div className="flex items-center gap-6">
            <div className="flex flex-col items-end">
              <span className="text-[10px] font-black label-zinc-500 uppercase">System Integrity</span>
              <span className={`text-xs font-bold ${isConnected ? 'text-blue-400' : 'text-zinc-500'}`}>
                {isConnected ? 'NODE_CONNECTED' : 'DISCONNECTED'}
              </span>
            </div>
            <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-blue-500 glow-blue' : 'bg-zinc-800'}`} />
          </div>
        </header>

        {/* Viewport */}
        <div className="flex-1 p-8 p-10 flex flex-col gap-6 overflow-y-auto">
          {activePage === 'risk' ? (
            <div className="flex flex-col gap-8 w-full max-w-7xl mx-auto">
              {/* Cinematic Statistics Header */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {[
                  { label: 'TOTAL RECORDED', value: archivedReports.length, color: 'text-blue-400', shadow: 'shadow-[0_0_20px_rgba(59,130,246,0.15)]', border: 'border-blue-500/20', icon: <Database size={20} className="text-blue-400" /> },
                  { label: 'PENDING ACTION', value: archivedReports.filter(r => r.status === 'pending').length, color: 'text-orange-400', shadow: 'shadow-[0_0_20px_rgba(249,115,22,0.15)]', border: 'border-orange-500/20', icon: <Clock size={20} className="text-orange-400" /> },
                  { label: 'RESOLVED RISKS', value: archivedReports.filter(r => r.status === 'completed').length, color: 'text-green-400', shadow: 'shadow-[0_0_20px_rgba(34,197,94,0.15)]', border: 'border-green-500/20', icon: <CheckCircle size={20} className="text-green-400" /> },
                  { label: 'CRITICAL HAZARDS', value: archivedReports.filter(r => r.severity_distribution.High > 0).length, color: 'text-red-400', shadow: 'shadow-[0_0_20px_rgba(239,68,68,0.15)]', border: 'border-red-500/20', icon: <AlertTriangle size={20} className="text-red-400" /> },
                ].map((stat, i) => (
                  <div key={i} className={`glass p-6 rounded-[2rem] border ${stat.border} ${stat.shadow} bg-zinc-950/20 flex items-center justify-between group hover:bg-zinc-950/40 transition-all`}>
                    <div>
                      <span className="text-[10px] font-black uppercase text-zinc-500 tracking-wider mb-1 block">{stat.label}</span>
                      <span className={`text-3xl font-black font-mono tracking-tighter ${stat.color}`}>{stat.value}</span>
                    </div>
                    <div className="p-3 bg-white/5 rounded-2xl group-hover:scale-110 transition-transform">
                      {stat.icon}
                    </div>
                  </div>
                ))}
              </div>

              {/* Filtering Controls */}
              <div className="flex flex-col md:flex-row gap-4 justify-between items-center bg-zinc-950/20 p-4 rounded-3xl border border-white/5 glass">
                <div className="flex gap-2 w-full md:w-auto">
                  {(['all', 'pending', 'completed'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`px-6 py-2.5 rounded-2xl text-[10px] font-black tracking-widest uppercase transition-all cursor-pointer ${filter === f
                        ? 'bg-blue-600 text-white glow-blue'
                        : 'bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10'
                        }`}
                    >
                      {f} reports
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-80">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500">
                    <Search size={16} />
                  </span>
                  <input
                    type="text"
                    placeholder="Search by class, title, or date..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full pl-12 pr-6 py-2.5 bg-zinc-950/60 border border-white/10 rounded-2xl text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-blue-500/50 transition-all"
                  />
                </div>
              </div>

              {/* Reports Grid */}
              {filteredReports.length === 0 ? (
                <div className="glass p-16 rounded-[2.5rem] border-white/5 text-center bg-zinc-950/10 flex flex-col items-center justify-center">
                  <div className="w-16 h-16 bg-blue-600/10 rounded-3xl flex items-center justify-center mb-6 border border-blue-500/20">
                    <Database size={28} className="text-blue-500" />
                  </div>
                  <h3 className="text-xl font-bold tracking-tight text-white mb-2">NO RECORDS FOUND</h3>
                  <p className="text-zinc-500 text-xs max-w-md leading-relaxed">
                    {searchQuery || filter !== 'all'
                      ? 'Adjust your filters or query search above to find other archived records.'
                      : 'Critical and Major reports are stored with output images in this secure cloud archive once sent.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {filteredReports.map(report => (
                    <div key={report.id} className="glass rounded-[2rem] border border-white/5 bg-zinc-950/40 overflow-hidden hover:border-white/10 transition-all flex flex-col group">
                      {/* Image Area */}
                      <div className="relative h-48 overflow-hidden bg-zinc-900/60 border-b border-white/5">
                        {report.image ? (
                          <img src={report.image} alt={report.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 bg-zinc-950/80">
                            <Video size={40} className="mb-2 text-blue-500/60 animate-pulse" />
                            <span className="text-[10px] font-mono tracking-widest uppercase">Video Record Asset</span>
                          </div>
                        )}

                        {/* Floating badges on image */}
                        <div className="absolute top-4 left-4 flex gap-2">
                          <span className={`px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase flex items-center gap-1.5 ${report.status === 'pending'
                            ? 'bg-orange-500/15 text-orange-400 border border-orange-500/25 shadow-[0_0_12px_rgba(249,115,22,0.25)]'
                            : 'bg-green-500/15 text-green-400 border border-green-500/25 shadow-[0_0_12px_rgba(34,197,94,0.25)]'
                            }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${report.status === 'pending' ? 'bg-orange-500 animate-pulse' : 'bg-green-500'}`} />
                            {report.status}
                          </span>
                        </div>

                        <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end">
                          <div className="bg-black/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10">
                            <span className="text-[9px] font-mono text-zinc-500 uppercase">Primary Class: </span>
                            <span className="text-[10px] font-black text-blue-400 uppercase tracking-wider">{report.primary_issue_type}</span>
                          </div>
                        </div>
                      </div>

                      {/* Content Area */}
                      <div className="p-6 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start mb-2">
                            <h3 className="font-bold text-sm text-white tracking-tight leading-snug group-hover:text-blue-400 transition-colors">
                              {report.title}
                            </h3>
                            <button
                              onClick={() => deleteReport(report.id)}
                              className="p-1.5 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 transition-all ml-2 cursor-pointer"
                              title="Delete Report"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                          <p className="text-[9px] font-mono text-zinc-500 mb-4">{report.timestamp}</p>

                          {/* Severity distribution meters */}
                          <div className="space-y-2 mb-6 bg-white/2 bg-zinc-900/40 p-3.5 rounded-2xl border border-white/5">
                            <div className="flex justify-between text-[8px] font-black text-zinc-500 uppercase tracking-widest border-b border-white/5 pb-1 mb-2">
                              <span>Severity Profile</span>
                              <span>Detections</span>
                            </div>

                            {/* Critical */}
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                <span className="text-[9px] font-bold text-zinc-400">CRITICAL</span>
                              </div>
                              <span className="font-mono font-bold text-zinc-300 text-[10px]">{report.severity_distribution.High}</span>
                            </div>

                            {/* Major */}
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                                <span className="text-[9px] font-bold text-zinc-400">MAJOR</span>
                              </div>
                              <span className="font-mono font-bold text-zinc-300 text-[10px]">{report.severity_distribution.Medium}</span>
                            </div>

                            {/* Minor */}
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                <span className="text-[9px] font-bold text-zinc-400">MINOR</span>
                              </div>
                              <span className="font-mono font-bold text-zinc-300 text-[10px]">{report.severity_distribution.Low}</span>
                            </div>
                          </div>
                        </div>

                        {/* Toggle Status Button */}
                        <button
                          onClick={() => toggleReportStatus(report.id)}
                          className={`w-full py-3 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 cursor-pointer ${report.status === 'pending'
                            ? 'bg-green-600 hover:bg-green-700 text-white shadow-[0_0_15px_rgba(22,163,74,0.25)]'
                            : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-400'
                            }`}
                        >
                          {report.status === 'pending' ? (
                            <>
                              <CheckCircle size={11} />
                              Resolve & Mark Completed
                            </>
                          ) : (
                            <>
                              <Clock size={11} />
                              Reopen & Mark Pending
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activePage === 'satellite' ? (
            <div className="flex-1 w-full h-full overflow-hidden rounded-[2.5rem] border border-white/5 relative">
              <iframe src="/satellite.html" className="absolute inset-0 w-full h-full border-none" title="Satellite Dashboard"></iframe>
            </div>
          ) : activeTab === 'live' ? (
            <div className="flex flex-col h-full gap-6">
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="relative flex-1 rounded-[2.5rem] overflow-hidden border border-white/5 bg-zinc-950 shadow-2xl group"
              >
                {isRecording && (
                  <video
                    ref={videoRef}
                    playsInline
                    autoPlay
                    muted
                    className={`absolute inset-0 w-full h-full object-cover z-0 transition-opacity duration-500 ${streamData?.annotated_frame ? 'opacity-0' : 'opacity-100'}`}
                  />
                )}

                {streamData?.annotated_frame && isRecording && (
                  <img
                    src={`data:image/jpeg;base64,${streamData.annotated_frame}`}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 z-10"
                    alt="Live Stream"
                  />
                )}

                {!streamData?.annotated_frame && isRecording && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center z-20 bg-black/40 backdrop-blur-sm">
                    <div className="relative mb-6">
                      <div className="w-16 h-16 border-2 border-blue-500/20 rounded-full"></div>
                      <div className="absolute inset-0 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                    <p className="font-mono text-[10px] tracking-[0.5em] text-blue-500 animate-pulse uppercase">Syncing Neural Buffers</p>
                  </div>
                )}

                {!isRecording && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center z-20 bg-zinc-950">
                    <Video size={48} className="text-zinc-600 mb-4" />
                    <p className="font-mono text-[12px] tracking-widest text-zinc-500 uppercase">Camera Integration Stopped</p>
                  </div>
                )}
              </motion.div>

              <div className="flex justify-center gap-4">
                <button
                  onClick={() => {
                    setIsRecording(!isRecording);
                    if (isRecording) setStreamData(null);
                  }}
                  className={`px-8 py-4 rounded-xl font-bold text-sm tracking-widest uppercase transition-all flex items-center gap-3 ${isRecording
                    ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20'
                    : 'bg-blue-600 text-white hover:bg-blue-700 glow-blue'
                    }`}
                >
                  {isRecording ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                      Stop Recording
                    </>
                  ) : (
                    <>
                      <Video size={18} />
                      Start Camera Integration
                    </>
                  )}
                </button>

                {isRecording && (
                  <button
                    onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
                    className="px-6 py-4 rounded-xl font-bold text-sm tracking-widest uppercase transition-all flex items-center gap-3 bg-zinc-900 border border-white/10 text-zinc-300 hover:bg-zinc-800 hover:text-white hover:border-white/20 active:scale-95 duration-200 cursor-pointer shadow-lg"
                  >
                    <RefreshCw size={18} />
                    {facingMode === 'user' ? 'Front Camera' : 'Back Camera'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12">
              {!reportData && !isAnalyzing ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-full flex flex-col items-center justify-center glass border-dashed border-2 border-white/10 rounded-[2.5rem] bg-zinc-900/20 hover:bg-zinc-900/40 transition-all group cursor-pointer"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept={activePage === 'video' ? "video/*" : "image/*"}
                    onChange={handleVideoUpload}
                  />
                  <div className="w-24 h-24 bg-blue-600/10 rounded-3xl flex items-center justify-center mb-8 border border-blue-500/20 group-hover:glow-blue transition-all">
                    <Upload size={40} className="text-blue-500" />
                  </div>
                  <h2 className="text-2xl font-bold mb-4 tracking-tight">UPLOAD FILE</h2>
                  <p className="text-zinc-500 text-sm max-w-sm text-center leading-relaxed">
                    {activePage === 'video' ? 'Drop drone video sequences or CCTV footage for high-resolution volumetric analysis.' : 'Drop architectural scans or images for high-resolution volumetric analysis.'}
                  </p>
                  <button className="mt-8 px-8 py-3 bg-blue-600 rounded-xl font-bold text-sm tracking-widest uppercase hover:bg-blue-700 transition-colors glow-blue">
                    BROWSE VOLUMES
                  </button>
                </div>
              ) : isAnalyzing ? (
                <div className="text-center">
                  <div className="relative mb-8 mx-auto w-24 h-24">
                    <div className="absolute inset-0 border-4 border-blue-500/20 rounded-full"></div>
                    <div className="absolute inset-0 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                  <h3 className="text-xl font-bold animate-pulse uppercase tracking-widest">Processing Volumetric Data</h3>
                  <p className="text-zinc-500 text-sm mt-4">Running YOLOv11 Infrastructure Profiling...</p>
                </div>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-full max-w-2xl flex flex-col gap-6"
                >
                  {analysisImage && (
                    <div className="glass p-2 rounded-[2.5rem] border-white/10 w-full overflow-hidden flex justify-center bg-black/40">
                      <img src={`data:image/jpeg;base64,${analysisImage}`} alt="Analysis Result" className="rounded-[2.2rem] max-h-[400px] object-cover" />
                    </div>
                  )}
                  {analysisVideo && (
                    <div className="glass p-2 rounded-[2.5rem] border-white/10 w-full overflow-hidden flex justify-center bg-black/40">
                      <video src={analysisVideo} controls autoPlay loop className="rounded-[2.2rem] max-h-[400px] object-cover w-full" />
                    </div>
                  )}

                  <div className="glass p-10 rounded-[2.5rem] border-white/10 w-full">
                    <div className="flex items-center justify-between mb-8 pb-8 border-b border-white/5">
                      <div>
                        <h2 className="text-2xl font-black tracking-tight">INFRASTRUCTURE REPORT</h2>
                        <p className="text-zinc-500 text-xs font-mono">{reportData.report_generated_at}</p>
                      </div>
                      <div className="p-3 bg-green-500/10 text-green-500 rounded-2xl">
                        <Shield size={24} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-8 mb-10">
                      {reportData.primary_issue_type.includes('Dustbin') ? (
                        <>
                          <ReportStat label="DUSTBIN OVERFLOW DETECTED" value={reportData.issues_detected?.['Dustbin Overflow'] || 0} />
                          <ReportStat label="DUSTBIN DETECTED" value={(reportData.issues_detected?.['Dustbin'] || 0) + (reportData.issues_detected?.['Dustbin Overflow'] || 0)} />
                        </>
                      ) : reportData.primary_issue_type === 'Headcount' ? (
                        <>
                          <ReportStat label="HEADCOUNT DETECTED" value={reportData.primary_issue_count} />
                          <ReportStat label="FRAMES PROCESSED" value={reportData.frames_processed} />
                        </>
                      ) : (
                        <>
                          <ReportStat label={`${reportData.primary_issue_type.toUpperCase()} DETECTED`} value={reportData.primary_issue_count} />
                          <ReportStat label={`${reportData.primary_issue_type.toUpperCase()}S DETECTED`} value={reportData.primary_issue_count} />
                        </>
                      )}
                    </div>

                    <div className="space-y-4">
                      <h4 className="text-[10px] font-black uppercase text-zinc-500 tracking-widest">Severity Distribution</h4>
                      <SeverityBar label="CRITICAL (HIGH)" value={reportData.severity_distribution.High} total={reportData.primary_issue_count} color="bg-red-500" />
                      <SeverityBar label="MAJOR (MEDIUM)" value={reportData.severity_distribution.Medium} total={reportData.primary_issue_count} color="bg-orange-500" />
                      <SeverityBar label="MINOR (LOW)" value={reportData.severity_distribution.Low} total={reportData.primary_issue_count} color="bg-blue-500" />
                    </div>

                    <div className="mt-10 flex flex-col gap-4">
                      <button
                        onClick={handleSendReport}
                        className="w-full py-4 bg-blue-600 hover:bg-blue-700 rounded-2xl text-xs font-bold uppercase tracking-widest transition-colors glow-blue cursor-pointer"
                      >
                        Send Report
                      </button>
                      <button
                        onClick={() => {
                          setReportData(null);
                          setAnalysisImage(null);
                          setAnalysisVideo(null);
                        }}
                        className="w-full py-4 bg-white/5 hover:bg-white/10 rounded-2xl text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer"
                      >
                        Analyze New Volume
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </div>
          )}

          {/* Cinematic Footer */}
          <footer className="mt-auto pt-8 pb-4 flex flex-col sm:flex-row items-center justify-between border-t border-white/5 text-[11px] text-zinc-500 font-medium uppercase tracking-wider gap-4">
            <div>
              &copy; {new Date().getFullYear()} CivicEye+. All Rights Reserved.
            </div>
            <div className="flex gap-6">
              <a
                href="/terms.html"
                onClick={(e) => {
                  e.preventDefault();
                  sessionStorage.setItem('civic_active_page', activePage);
                  sessionStorage.setItem('civic_active_tab', activeTab);
                  window.location.href = '/terms.html';
                }}
                className="hover:text-blue-400 transition-colors"
              >
                Terms & Conditions
              </a>
              <a
                href="/privacy.html"
                onClick={(e) => {
                  e.preventDefault();
                  sessionStorage.setItem('civic_active_page', activePage);
                  sessionStorage.setItem('civic_active_tab', activeTab);
                  window.location.href = '/privacy.html';
                }}
                className="hover:text-blue-400 transition-colors"
              >
                Privacy Policy
              </a>
            </div>
          </footer>
        </div>
      </main>

      {/* Floating Toast Alert Banner */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20, x: 20 }}
            animate={{ opacity: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, y: -20, x: 20 }}
            className={`fixed top-24 right-8 z-50 flex items-center gap-3 px-6 py-4 rounded-2xl glass shadow-2xl ${toast.type === 'success'
              ? 'border-l-4 border-l-green-500'
              : toast.type === 'info'
                ? 'border-l-4 border-l-blue-500'
                : 'border-l-4 border-l-orange-500'
              }`}
          >
            {toast.type === 'success' && <CheckCircle className="text-green-400" size={20} />}
            {toast.type === 'info' && <Shield className="text-blue-400" size={20} />}
            {toast.type === 'warning' && <AlertTriangle className="text-orange-400" size={20} />}
            <div>
              <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">{toast.type}</p>
              <p className="text-xs font-semibold text-white">{toast.message}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const NavItem = ({ icon, label, active, onClick }: any) => (
  <button onClick={onClick} className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl transition-all ${active ? 'bg-blue-600 text-white glow-blue font-bold shadow-lg' : 'text-zinc-500 hover:text-white hover:bg-white/5'}`}>
    {icon}
    <span className="text-sm">{label}</span>
    {active && <ChevronRight size={14} className="ml-auto opacity-60" />}
  </button>
);

const TabButton = ({ active, onClick, label, icon }: any) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-3 text-xs font-black tracking-widest uppercase transition-all pb-2 border-b-2 ${active ? 'text-blue-500 border-blue-500' : 'text-zinc-500 border-transparent hover:text-zinc-300'}`}
  >
    {icon}
    {label}
  </button>
);

const ReportStat = ({ label, value }: any) => (
  <div>
    <div className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-1">{label}</div>
    <div className="text-4xl font-black font-mono tracking-tighter">{value}</div>
  </div>
)

const SeverityBar = ({ label, value, total, color }: any) => {
  const percentage = total > 0 ? (value / total) * 100 : 0;
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-[10px] font-bold uppercase">
        <span>{label}</span>
        <span className="text-zinc-500">{value} UNITS</span>
      </div>
      <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          className={`h-full ${color}`}
        />
      </div>
    </div>
  )
}

export default Dashboard;
