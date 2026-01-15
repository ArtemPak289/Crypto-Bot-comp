import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { Bid } from '../types';
import { clsx } from 'clsx';

interface BidFeedProps {
    bids: Bid[];
}

export function BidFeed({ bids }: BidFeedProps) {
    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden h-[400px] flex flex-col">
            <div className="p-4 border-b border-slate-100 bg-slate-50">
                <h3 className="font-bold text-slate-800">Live Bid Feed</h3>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
                <AnimatePresence initial={false}>
                    {bids.map((bid) => (
                        <motion.div
                            key={bid.bidId}
                            initial={{ opacity: 0, x: -20, height: 0 }}
                            animate={{ opacity: 1, x: 0, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2 }}
                            className={clsx(
                                "p-3 rounded-lg border text-sm flex justify-between items-center",
                                bid.isWinning ? "bg-green-50 border-green-200" : "bg-slate-50 border-slate-100"
                            )}
                        >
                            <div className="flex flex-col">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-700">{bid.userId}</span>
                                    {bid.triggeredExtension && (
                                        <span className="px-1.5 py-0.5 bg-red-100 text-red-600 text-[10px] uppercase font-bold rounded">
                                            EXTENDED
                                        </span>
                                    )}
                                    {bid.isWinning && (
                                        <span className="px-1.5 py-0.5 bg-green-100 text-green-600 text-[10px] uppercase font-bold rounded">
                                            LEADER
                                        </span>
                                    )}
                                </div>
                                <span className="text-xs text-slate-400 font-mono">
                                    Seq: #{bid.sequenceNumber || '?'} • {format(new Date(bid.timestamp), 'HH:mm:ss.SSS')}
                                </span>
                            </div>
                            <div className="font-bold text-slate-900">
                                ${(bid.amountCents / 100).toFixed(2)}
                            </div>
                        </motion.div>
                    ))}

                    {bids.length === 0 && (
                        <div className="text-center py-10 text-slate-400 italic">
                            No bids yet. Be the first!
                        </div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
