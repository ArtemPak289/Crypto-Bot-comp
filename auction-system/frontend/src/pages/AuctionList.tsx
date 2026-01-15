import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { auctionApi } from '../api';
import { Auction } from '../types';
import { AuctionCard } from '../components/AuctionCard';

export function AuctionList() {
    const [auctions, setAuctions] = useState<Auction[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<'all' | 'active' | 'scheduled' | 'finished'>('all');
    const navigate = useNavigate();
    // const { isDebugMode } = useDebug(); // reserved for future logic

    const loadAuctions = async () => {
        try {
            const data = await auctionApi.list(filter === 'all' ? undefined : filter);
            setAuctions(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAuctions();
        const interval = setInterval(loadAuctions, 2000); // Poll every 2s
        return () => clearInterval(interval);
    }, [filter]);

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Live Auctions</h1>
                    <p className="text-slate-500">Real-time digital goods marketplace</p>
                </div>

                {/* Filters */}
                <div className="bg-white p-1 rounded-lg border border-slate-200 flex">
                    {(['all', 'active', 'scheduled', 'finished'] as const).map((f) => (
                        <button
                            key={f}
                            onClick={() => setFilter(f)}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${filter === f
                                ? 'bg-slate-900 text-white shadow-sm'
                                : 'text-slate-600 hover:bg-slate-50'
                                }`}
                        >
                            {f.charAt(0).toUpperCase() + f.slice(1)}
                        </button>
                    ))}
                </div>
            </div>

            {loading && auctions.length === 0 ? (
                <div className="text-center py-20">
                    <div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
                    <p className="text-slate-400">Loading auctions...</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {auctions.map(auction => (
                        <AuctionCard
                            key={auction.auctionId}
                            auction={auction}
                            onClick={(id) => navigate(`/auction/${id}`)}
                        />
                    ))}
                </div>
            )}

            {auctions.length === 0 && !loading && (
                <div className="text-center py-20 bg-white rounded-xl border border-slate-200 border-dashed">
                    <p className="text-slate-400">No auctions found matching this filter.</p>
                </div>
            )}
        </div>
    );
}
