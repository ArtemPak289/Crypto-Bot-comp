import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { systemApi } from '../api';

interface DebugState {
    isDebugMode: boolean;
    toggleDebugMode: () => void;
    serverTimeOffset: number; // ms difference (server - client)
    lastLatency: number;
    syncClock: () => Promise<void>;
    simulateLag: boolean;
    toggleSimulateLag: () => void;
}

const DebugContext = createContext<DebugState | undefined>(undefined);

export function DebugProvider({ children }: { children: React.ReactNode }) {
    const [isDebugMode, setIsDebugMode] = useState(true); // Default on for demo
    const [serverTimeOffset, setServerTimeOffset] = useState(0);
    const [lastLatency, setLastLatency] = useState(0);
    const [simulateLag, setSimulateLag] = useState(false);

    const toggleDebugMode = () => setIsDebugMode(prev => !prev);
    const toggleSimulateLag = () => setSimulateLag(prev => !prev);

    const syncClock = useCallback(async () => {
        try {
            const { serverTime, latency } = await systemApi.getTime();
            const clientTime = Date.now();
            // Simple NTP-like calculation: serverTime = clientTime + offset + latency/2
            // offset = serverTime - clientTime - latency/2
            const offset = serverTime.timestamp - clientTime - (latency / 2);

            setServerTimeOffset(Math.round(offset));
            setLastLatency(latency);
        } catch (e) {
            console.error("Clock sync failed", e);
        }
    }, []);

    // Sync every 30s
    useEffect(() => {
        syncClock();
        const interval = setInterval(syncClock, 30000);
        return () => clearInterval(interval);
    }, [syncClock]);

    return (
        <DebugContext.Provider value={{
            isDebugMode,
            toggleDebugMode,
            serverTimeOffset,
            lastLatency,
            syncClock,
            simulateLag,
            toggleSimulateLag
        }}>
            {children}
        </DebugContext.Provider>
    );
}

export function useDebug() {
    const context = useContext(DebugContext);
    if (context === undefined) {
        throw new Error('useDebug must be used within a DebugProvider');
    }
    return context;
}
