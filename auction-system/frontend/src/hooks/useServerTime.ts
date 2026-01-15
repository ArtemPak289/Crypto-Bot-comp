import { useState, useEffect } from 'react';
import { useDebug } from '../context/DebugContext';

export function useServerTime() {
    const { serverTimeOffset } = useDebug();
    const [now, setNow] = useState(Date.now() + serverTimeOffset);

    // High-frequency update loop for UI timers
    useEffect(() => {
        let frameId: number;
        const update = () => {
            setNow(Date.now() + serverTimeOffset);
            frameId = requestAnimationFrame(update);
        };
        update();
        return () => cancelAnimationFrame(frameId);
    }, [serverTimeOffset]);

    return new Date(now);
}
