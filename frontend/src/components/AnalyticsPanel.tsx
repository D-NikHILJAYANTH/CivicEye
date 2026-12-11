import React from 'react';
import { PieChart, Activity, TrendingUp, Download } from 'lucide-react';

const AnalyticsPanel: React.FC = () => {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-2xl font-bold">Predictive Analytics</h3>
                    <p className="text-muted-foreground">Historical trends and degradation profiling</p>
                </div>
                <button className="flex items-center gap-2 px-4 py-2 glass-panel hover:bg-white/10 text-sm font-semibold transition-all">
                    <Download size={16} />
                    Export Report (PDF)
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ChartContainer title="Detection Frequency (Net)" icon={<Activity size={16} />}>
                    <div className="h-64 flex items-end justify-between gap-2 pt-4">
                        {[40, 70, 45, 90, 65, 80, 50, 95, 60, 85].map((h, i) => (
                            <div key={i} className="flex-1 bg-primary/20 hover:bg-primary transition-colors rounded-t-sm relative group" style={{ height: `${h}%` }}>
                                <div className="invisible group-hover:visible absolute -top-8 left-1/2 -translate-x-1/2 bg-popover text-[10px] p-1 rounded border border-border">
                                    {h} inc.
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="flex justify-between mt-4 text-[10px] font-mono text-muted-foreground">
                        <span>MON</span><span>WED</span><span>FRI</span><span>SUN</span>
                    </div>
                </ChartContainer>

                <ChartContainer title="Issue Types Distribution" icon={<PieChart size={16} />}>
                    <div className="h-64 flex flex-col justify-center gap-4">
                        <DistributionBar label="Potholes" percentage={45} color="bg-red-500" />
                        <DistributionBar label="Drainage Overflows" percentage={15} color="bg-blue-500" />
                        <DistributionBar label="Waste Overflow" percentage={25} color="bg-yellow-500" />
                        <DistributionBar label="Illegal Parking" percentage={15} color="bg-purple-500" />
                    </div>
                </ChartContainer>
            </div>

            <div className="glass-panel p-6">
                <div className="flex items-center gap-2 mb-6 text-green-400">
                    <TrendingUp size={20} />
                    <h4 className="font-bold">Maintenance Efficiency Index: +12.4%</h4>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                    Based on the last 30 days of detection data, the average response time for 'Critical' level incidents has decreased by 4 hours. Automated prioritization is currently optimizing 62% of the maintenance workflow.
                </p>
            </div>
        </div>
    );
};

const ChartContainer = ({ title, icon, children }: any) => (
    <div className="glass-panel p-6">
        <div className="flex items-center gap-2 mb-6">
            <div className="p-1.5 bg-primary/20 rounded text-primary">{icon}</div>
            <h4 className="font-semibold text-sm">{title}</h4>
        </div>
        {children}
    </div>
);

const DistributionBar = ({ label, percentage, color }: any) => (
    <div className="space-y-1">
        <div className="flex justify-between text-xs font-medium">
            <span>{label}</span>
            <span className="text-muted-foreground">{percentage}%</span>
        </div>
        <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
            <div className={`h-full ${color}`} style={{ width: `${percentage}%` }}></div>
        </div>
    </div>
);

export default AnalyticsPanel;
