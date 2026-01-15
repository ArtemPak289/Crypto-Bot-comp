import { Timer, ArrowUp, Gavel } from 'lucide-react';
import { Auction } from '../types';
import { useServerTime } from '../hooks/useServerTime';
import { clsx } from 'clsx';

interface AuctionCardProps {
    auction: Auction;
    onClick: (id: string) => void;
}

export function AuctionCard({ auction, onClick }: AuctionCardProps) {
    const now = useServerTime();
    const endTime = new Date(auction.endTime);
    const timeLeft = endTime.getTime() - now.getTime();
    const isEndingSoon = timeLeft > 0 && timeLeft < 60000; // Under 1 minute
    // const isExtended = auction.stats?.totalBids ? auction.stats?.totalBids > 10 : false; // Heuristic for now

    const formatTimeLeft = (ms: number) => {
        if (ms <= 0) return 'Finished';
        const s = Math.floor((ms / 1000) % 60);
        const m = Math.floor((ms / 1000 / 60) % 60);
        const h = Math.floor((ms / 1000 / 3600));
        return `${h}h ${m}m ${s}s`;
    };

    return (
        <div
            onClick={() => onClick(auction.auctionId)}
            className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md transition-all cursor-pointer group"
        >
            <div className="h-48 bg-slate-100 relative overflow-hidden">
                <img
                    src={auction.giftMetadata.imageUrl}
                    alt={auction.title}
                    className="w-full h-full object-cover transition-transform group-hover:scale-105"
                />
                <div className="absolute top-2 right-2 flex gap-2">
                    <span className={clsx(
                        "px-2 py-1 rounded-full text-xs font-bold uppercase",
                        auction.status === 'active' ? "bg-green-100 text-green-700" :
                            auction.status === 'scheduled' ? "bg-blue-100 text-blue-700" :
                                "bg-slate-100 text-slate-700"
                    )}>
                        {auction.status}
                    </span>
                </div>
            </div>

            <div className="p-4">
                <h3 className="font-bold text-lg text-slate-900 mb-1">{auction.title}</h3>
                <p className="text-sm text-slate-500 mb-4 line-clamp-2">{auction.description}</p>

                <div className="space-y-3">
                    <div className="flex justify-between items-end">
                        <div>
                            <p className="text-xs text-slate-500 uppercase font-semibold mb-1">Current Bid</p>
                            <p className="text-2xl font-bold text-slate-900">
                                ${(auction.currentHighestBidCents / 100).toFixed(2)}
                            </p>
                        </div>
                        <div className="text-right">
                            {auction.status === 'active' && (
                                <div className={clsx(
                                    "flex items-center gap-1 font-mono font-bold",
                                    isEndingSoon ? "text-red-500 animate-pulse" : "text-slate-700"
                                )}>
                                    <Timer size={16} />
                                    <span>{formatTimeLeft(timeLeft)}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex justify-between text-xs text-slate-500">
                        <div className="flex items-center gap-1" title="Total Bids">
                            <Gavel size={14} />
                            <span>{auction.stats?.totalBids || 0} bids</span>
                        </div>
                        {/* Show extension count if > 0 */}
                        {auction.version > 0 && (
                            <div className="flex items-center gap-1 text-orange-500" title="Anti-Sniping Extensions">
                                <ArrowUp size={14} />
                                <span>{auction.version} Ext.</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* progress bar for ending soon */}
            {isEndingSoon && auction.status === 'active' && (
                <div className="h-1 bg-slate-100 w-full">
                    <div
                        className="h-full bg-red-500 transition-all duration-1000 ease-linear"
                        style={{ width: `${Math.min(100, (timeLeft / 60000) * 100)}%` }}
                    />
                </div>
            )}
        </div>
    );
}
