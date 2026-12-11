import React from 'react';
import { MapPin } from 'lucide-react';

const RiskHeatmap: React.FC = () => {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-2xl font-bold">Urban Risk Heatmap</h3>
                    <p className="text-muted-foreground">Spatial distribution of infrastructure degradation</p>
                </div>
                <div className="flex bg-muted p-1 rounded-lg">
                    <button className="px-3 py-1.5 bg-background rounded-md text-sm font-medium shadow-sm">Potholes</button>
                    <button className="px-3 py-1.5 text-sm font-medium text-muted-foreground">Drainage</button>
                    <button className="px-3 py-1.5 text-sm font-medium text-muted-foreground">Lighting</button>
                </div>
            </div>

            <div className="relative aspect-video glass-panel overflow-hidden">
                {/* Mock Map Background */}
                <div className="absolute inset-0 bg-[#0c0c0e]">
                    <div className="absolute inset-0 opacity-20">
                        {/* Fake Map Grid lines */}
                        <div className="w-full h-full border-2 border-white/5" style={{ backgroundSize: '40px 40px', backgroundImage: 'linear-gradient(to right, #ffffff05 1px, transparent 1px), linear-gradient(to bottom, #ffffff05 1px, transparent 1px)' }}></div>
                    </div>
                    {/* Simulated Heatmap Blobs */}
                    <div className="absolute top-1/4 left-1/3 w-32 h-32 bg-red-500/40 rounded-full blur-3xl animate-pulse"></div>
                    <div className="absolute bottom-1/3 right-1/4 w-48 h-48 bg-orange-500/30 rounded-full blur-3xl"></div>
                    <div className="absolute top-1/2 right-1/2 w-40 h-40 bg-yellow-500/20 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }}></div>
                </div>

                {/* Map Pins */}
                <MapPinMarker top="30%" left="35%" severity="Critical" />
                <MapPinMarker top="55%" left="60%" severity="High" />
                <MapPinMarker top="45%" left="48%" severity="Med" />

                {/* Legend */}
                <div className="absolute bottom-6 left-6 glass-panel p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Risk Index</h4>
                    <div className="space-y-2">
                        <LegendItem color="bg-red-500" label="Critical (Immediate Action)" />
                        <LegendItem color="bg-orange-500" label="High Risk (Scheduled)" />
                        <LegendItem color="bg-yellow-500" label="Moderate (Monitor)" />
                    </div>
                </div>
            </div>
        </div>
    );
};

const MapPinMarker = ({ top, left, severity }: any) => (
    <div className="absolute cursor-pointer group" style={{ top, left }}>
        <MapPin className={`transition-transform group-hover:scale-125 ${
            severity === 'Critical' ? 'text-red-500' : severity === 'High' ? 'text-orange-500' : 'text-yellow-500'
        }`} />
        <div className="invisible group-hover:visible absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 glass-panel text-[10px] whitespace-nowrap z-20">
            <span className="font-bold">{severity} Incident</span><br />
            Reported 14:02 UTC
        </div>
    </div>
);

const LegendItem = ({ color, label }: any) => (
    <div className="flex items-center gap-2">
        <div className={`w-3 h-3 rounded-full ${color}`}></div>
        <span className="text-[10px] font-medium">{label}</span>
    </div>
);

export default RiskHeatmap;
