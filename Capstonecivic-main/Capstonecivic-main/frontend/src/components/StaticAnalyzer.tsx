import React, { useState } from 'react';
import { Upload, FileVideo, FileImage, Search, CheckCircle2 } from 'lucide-react';

const StaticAnalyzer: React.FC = () => {
    const [dragging, setDragging] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);

    const handleFileUpload = () => {
        setIsAnalyzing(true);
        setTimeout(() => setIsAnalyzing(false), 3000);
    };

    return (
        <div className="space-y-6">
            <div>
                <h3 className="text-2xl font-bold">File Analysis</h3>
                <p className="text-muted-foreground">Upload drone footage or static images for high-precision detection</p>
            </div>

            <div 
                className={`w-full h-80 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center transition-all ${
                    dragging ? 'border-primary bg-primary/5' : 'border-border bg-card'
                }`}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); handleFileUpload(); }}
            >
                {isAnalyzing ? (
                    <div className="flex flex-col items-center gap-4 animate-pulse">
                        <div className="w-16 h-16 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
                        <p className="text-primary font-mono font-bold">ANALYZING FRAME BUFFER...</p>
                    </div>
                ) : (
                    <>
                        <div className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mb-6 text-muted-foreground">
                            <Upload size={32} />
                        </div>
                        <h4 className="text-lg font-semibold mb-2">Drag and drop file here</h4>
                        <p className="text-muted-foreground mb-6 text-sm">Supports MP4, AVI, JPG, PNG (Max 500MB)</p>
                        <button className="bg-primary px-8 py-2.5 rounded-xl font-bold hover:shadow-[0_0_20px_rgba(59,130,246,0.4)] transition-all">
                            Browse Files
                        </button>
                    </>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <AnalyzerCard icon={<FileVideo size={20} />} title="Batch Processing" count="Ready" />
                <AnalyzerCard icon={<FileImage size={20} />} title="Object Extraction" count="Disabled" />
                <AnalyzerCard icon={<Search size={20} />} title="Historical Crossref" count="Active" />
                <AnalyzerCard icon={<CheckCircle2 size={20} />} title="Quality Score" count="98%" />
            </div>
        </div>
    );
};

const AnalyzerCard = ({ icon, title, count }: any) => (
    <div className="glass-panel p-4 flex items-center gap-4 hover:bg-white/10 transition-colors cursor-pointer">
        <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-primary">
            {icon}
        </div>
        <div>
            <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">{title}</div>
            <div className="text-lg font-bold">{count}</div>
        </div>
    </div>
);

export default StaticAnalyzer;
