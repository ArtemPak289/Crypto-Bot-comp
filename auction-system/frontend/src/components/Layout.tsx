import React from 'react';
import { DebugProvider } from '../context/DebugContext';
import { SignalRibbon } from './SignalRibbon';

export function Layout({ children }: { children: React.ReactNode }) {
    return (
        <DebugProvider>
            <div className="min-h-screen bg-slate-50 flex flex-col">
                <SignalRibbon />
                <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-6">
                    {children}
                </main>
            </div>
        </DebugProvider>
    );
}
