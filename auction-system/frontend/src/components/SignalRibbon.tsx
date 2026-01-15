import { Activity, Clock, Database, Wifi, Globe } from 'lucide-react';
import { useDebug } from '../context/DebugContext';
import { useServerTime } from '../hooks/useServerTime';
import { statsApi } from '../api';
import { useState, useEffect } from 'react';
import { format } from 'date-fns';

export function SignalRibbon() {
    const { isDebugMode, lastLatency, serverTimeOffset, syncClock, simulateLag, toggleSimulateLag } = useDebug();
    const serverTime = useServerTime();
    const [stats, setStats] = useState({ totalVolumeCents: 0, activeAuctions: 0 });

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const data = await statsApi.getGlobal();
                setStats(data);
            } catch (e) { console.error(e); }
        };
        fetchStats();
        const interval = setInterval(fetchStats, 5000);
        return () => clearInterval(interval);
    }, []);

    if (!isDebugMode) return null;

    return (
        <div className="bg-slate-900 text-green-400 text-xs font-mono py-1 px-4 flex items-center justify-between border-b border-slate-800 sticky top-0 z-50">
            <div className="flex items-center gap-6">
                <div className="flex items-center gap-2 text-white font-bold" title="Global Volume">
                    <Globe size={12} className="text-blue-400" />
                    <span>VOL: ${(stats.totalVolumeCents / 100).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-2" title="Active Auctions">
                    <Activity size={12} />
                    <span>ACTIVE: {stats.activeAuctions}</span>
                </div>
                <div className="w-px h-3 bg-slate-700 mx-2"></div>

                <div className="flex items-center gap-2" title="Synchronized Server Time">
                    <Clock size={12} />
                    <span>SERVER: {format(serverTime, 'HH:mm:ss.SSS')}</span>
                </div>
                <div className="flex items-center gap-2" title="Clock Drift">
                    <Activity size={12} />
                    <span>DRIFT: {serverTimeOffset > 0 ? '+' : ''}{serverTimeOffset}ms</span>
                </div>
                <div className="flex items-center gap-2" title="API Latency">
                    <Wifi size={12} className={lastLatency > 200 ? 'text-red-500' : 'text-green-400'} />
                    <span>LATENCY: {lastLatency}ms</span>
                </div>
                <div className="flex items-center gap-2 text-blue-400" title="DB Connection">
                    <Database size={12} />
                    <span>SYNC: OK</span>
                </div>
            </div>

            <div className="flex items-center gap-4">
                <button
                    onClick={syncClock}
                    className="hover:text-white transition-colors"
                >
                    [FORCE SYNC]
                </button>
                <button
                    onClick={toggleSimulateLag}
                    className={simulateLag ? "text-red-500 animate-pulse" : "hover:text-white"}
                >
                    [{simulateLag ? 'LAG SIMULATED' : 'SIMULATE LAG'}]
                </button>
            </div>
        </div>
    );
}
