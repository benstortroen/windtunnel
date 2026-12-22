// Helpers for deciding whether a sensor reading is recent enough to show

// Sensors report at least every 5 seconds, so 30 seconds of silence means something is wrong
const STALE_AFTER_MS = 30 * 1000;

export function isStale(timestamp: string | null, now: number): boolean {
    if (!timestamp) return true;
    return now - new Date(timestamp).getTime() > STALE_AFTER_MS;
}

// readable age of a timestamp, such as "5m ago"
export function timeAgo(timestamp: string, now: number): string {
    const seconds = Math.max(0, Math.floor((now - new Date(timestamp).getTime()) / 1000));
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (seconds < 60) return `${seconds}s ago`;
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
}
