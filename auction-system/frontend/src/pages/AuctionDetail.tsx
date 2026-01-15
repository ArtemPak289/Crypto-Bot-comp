import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { auctionApi } from '../api';
import { Auction, Bid } from '../types';
import { useDebug } from '../context/DebugContext';
import { useServerTime } from '../hooks/useServerTime';
import { BidFeed } from '../components/BidFeed';
import { ArrowLeft, Clock, ShieldCheck, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { clsx } from 'clsx';
import { CURRENT_USER_ID } from '../config/user';

export function AuctionDetail() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [auction, setAuction] = useState<Auction | null>(null);
    const [bids, setBids] = useState<Bid[]>([]);
    const [amount, setAmount] = useState<string>('');
    const [loading, setLoading] = useState(true);
    const [bidding, setBidding] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const { isDebugMode, simulateLag } = useDebug();
    const serverTime = useServerTime();

    // Polling logic
    const refreshData = useCallback(async () => {
        if (!id) return;
        try {
            const [auctionData, bidsData] = await Promise.all([
                auctionApi.get(id),
                auctionApi.getBids(id)
            ]);
            setAuction(auctionData);
            setBids(bidsData);
        } catch (err: any) {
            console.error(err);
            if (err.response && err.response.status === 404) {
                setAuction(null);
                setError('Auction not found');
            } else {
                setError('Failed to load auction data');
            }
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        refreshData();
        // Only poll if auction is not null (i.e., not a 404)
        if (auction !== null) {
            const interval = setInterval(refreshData, 1000); // 1s polling for high signal
            return () => clearInterval(interval);
        }
        // If auction is null (e.g., after a 404), no interval is set, so nothing to clear.
        return () => { }; // Return an empty cleanup function if no interval is set
    }, [refreshData, auction]); // Add auction to dependencies to react to its change

    if (loading && !auction) return (
        <div className="min-h-[50vh] flex items-center justify-center">
            <div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
        </div>
    );

    if (!auction) return (
        <div className="min-h-[50vh] flex flex-col items-center justify-center text-slate-500 gap-4">
            <ShieldCheck size={48} className="text-slate-300" />
            <p className="text-xl font-semibold">Auction Not Found</p>
            <button onClick={() => navigate('/')} className="text-blue-500 hover:underline">
                Go back home
            </button>
        </div>
    );

    const handlePlaceBid = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!auction || !id) return;

        // Validate
        const cents = Math.round(parseFloat(amount) * 100);
        if (isNaN(cents) || cents <= auction.currentHighestBidCents) {
            setError('Bid must be higher than current price');
            return;
        }

        setBidding(true);
        setError(null);

        // Simulate Network Lag if active
        if (simulateLag) {
            await new Promise(r => setTimeout(r, 2000));
        }

        try {
            // Hardcoded user for demo
            const userId = CURRENT_USER_ID;
            await auctionApi.placeBid(id, userId, cents);
            setAmount('');
            // Optimistic update could go here, but with 1s polling it's fast enough 
            // and safer to wait for server confirmation to prove correctness
            await refreshData();
        } catch (err: any) {
            setError(err.message || 'Failed to place bid');
        } finally {
            setBidding(false);
        }
    };

    if (loading) return <div className="p-10 text-center">Loading...</div>;
    if (!auction) return <div className="p-10 text-center">Auction not found</div>;

    const timeLeft = new Date(auction.endTime).getTime() - serverTime.getTime();
    const isFinished = timeLeft <= 0 || auction.status === 'finished';

    return (
        <div className="space-y-6">
            <button
                onClick={() => navigate('/')}
                className="flex items-center gap-2 text-slate-500 hover:text-slate-800 transition-colors"
            >
                <ArrowLeft size={16} /> Back to Auctions
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Left Column: Image & Info */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="h-64 md:h-80 bg-slate-100 relative">
                            <img
                                src={auction.giftMetadata.imageUrl}
                                className="w-full h-full object-cover"
                                alt={auction.title}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent flex items-end p-6">
                                <div>
                                    <h1 className="text-3xl font-bold text-white mb-2 shadow-sm">{auction.title}</h1>
                                    <p className="text-white/90">{auction.description}</p>
                                </div>
                            </div>
                        </div>

                        {/* Stats Bar */}
                        <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100">
                            <div className="p-4 text-center">
                                <span className="block text-xs uppercase text-slate-500 font-semibold">Total Volume</span>
                                <span className="block text-xl font-bold text-slate-800">
                                    ${((auction.stats?.totalVolumeCents || 0) / 100).toFixed(2)}
                                </span>
                            </div>
                            <div className="p-4 text-center">
                                <span className="block text-xs uppercase text-slate-500 font-semibold">Bids Placed</span>
                                <span className="block text-xl font-bold text-slate-800">
                                    {auction.stats?.totalBids || 0}
                                </span>
                            </div>
                            <div className="p-4 text-center">
                                <span className="block text-xs uppercase text-slate-500 font-semibold">Extensions</span>
                                <span className="block text-xl font-bold text-slate-800">
                                    {auction.extensionCount}
                                </span>
                            </div>
                        </div>

                        {/* Debug Info */}
                        {isDebugMode && (
                            <div className="p-4 bg-slate-50 font-mono text-xs text-slate-500 overflow-x-auto">
                                <p>ID: {auction.auctionId}</p>
                                <p>VER: {auction.version}</p>
                                <p>END: {auction.endTime}</p>
                                <p>STS: {auction.status}</p>
                            </div>
                        )}
                    </div>

                    <BidFeed bids={bids} />
                </div>

                {/* Right Column: Bidding Controls */}
                <div className="space-y-6">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 sticky top-24">
                        <div className="flex justify-between items-center mb-6">
                            <span className="text-sm font-semibold text-slate-500">Current Highest Bid</span>
                            <div className="flex items-center gap-1 text-green-600 bg-green-50 px-2 py-1 rounded">
                                <ShieldCheck size={14} />
                                <span className="text-xs font-bold">Reserve Met</span>
                            </div>
                        </div>

                        <div className="text-4xl font-bold text-slate-900 mb-6">
                            ${(auction.currentHighestBidCents / 100).toFixed(2)}
                        </div>

                        {/* Timer */}
                        <div className={clsx(
                            "p-4 rounded-lg mb-6 flex items-center justify-center gap-3",
                            isFinished ? "bg-slate-100 text-slate-500" :
                                timeLeft < 60000 ? "bg-red-50 text-red-600 animate-pulse border border-red-200" :
                                    "bg-blue-50 text-blue-600"
                        )}>
                            <Clock size={24} />
                            <span className="text-2xl font-mono font-bold">
                                {isFinished ? 'AUCTION ENDED' : format(timeLeft + Date.now() - Date.now(), 'mm:ss')}
                            </span>
                            {!isFinished && <span className="text-sm font-semibold">left</span>}
                        </div>

                        {/* Error */}
                        {error && (
                            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-700">
                                <AlertCircle size={16} />
                                {error}
                            </div>
                        )}

                        {/* Bid Form */}
                        {!isFinished ? (
                            <form onSubmit={handlePlaceBid} className="space-y-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1 ml-1">
                                        PLACE YOUR BID
                                    </label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={amount}
                                            onChange={e => setAmount(e.target.value)}
                                            className="w-full pl-8 pr-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all font-bold text-lg"
                                            placeholder={((auction.currentHighestBidCents + 100) / 100).toFixed(2)}
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={bidding}
                                    className="w-full bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold py-3 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-200"
                                >
                                    {bidding ? 'Processing...' : 'Place Bid'}
                                </button>

                                <p className="text-center text-xs text-slate-400 mt-2">
                                    Funds will be reserved instantly.
                                </p>
                            </form>
                        ) : (
                            <div className="text-center p-4 bg-slate-50 rounded-lg">
                                <p className="font-bold text-slate-700">Winner</p>
                                <p className="text-slate-500 font-mono">{auction.winnerId || 'No Bids'}</p>
                            </div>
                        )}
                    </div>

                    {/* User Balance (Simulated for Demo) */}
                    <div className="bg-slate-900 text-white rounded-xl p-6">
                        <h3 className="font-bold mb-4 opacity-80">Your Wallet</h3>
                        <div className="flex justify-between items-end mb-2">
                            <span className="text-sm opacity-60">Available</span>
                            <span className="font-mono text-xl">$1,250.00</span>
                        </div>
                        <div className="flex justify-between items-end">
                            <span className="text-sm opacity-60">Reserved</span>
                            <span className="font-mono text-orange-400">$200.00</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
