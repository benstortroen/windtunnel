type StatusBoxProps = {
    value: string | null;
    ts: string | null;
    stale: boolean; // true when the Pi that reports status has gone quiet
    loading: boolean;
    now: number;
}

const COLORS: Record<string, { text: string; bg: string }> = {
    Running: { text: "text-green-500", bg: "bg-green-500" },
    Standby: { text: "text-secondary", bg: "bg-secondary" },
    Off: { text: "text-primary", bg: "bg-primary" },
};

export default function StatusBox({value, ts, stale, loading, now} : StatusBoxProps) {

    // take the timestamp of the latest status reading and
    // translate it to a legible timer in the format HH:MM:SS
    function formattedTimeAgo(timestamp: string): string {
        const seconds = Math.max(0, Math.floor((now - new Date(timestamp).getTime()) / 1000));
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);

        const hours_str = hours.toString().padStart(2, "0")
        const minutes_str = (minutes % 60).toString().padStart(2, "0")
        const seconds_str = (seconds % 60).toString().padStart(2, "0")

        return `${hours_str}:${minutes_str}:${seconds_str}`
    }

    // never show an old status as if it were live
    const hasData = value !== null && ts !== null && !stale;
    const colors = COLORS[value ?? ""] ?? COLORS.Off;

    return (
        <div>
            <p className="text-2xl text-title"> Wind Tunnel Status</p>
            {hasData ? (
                <p className={`text-4xl font-bold ${colors.text}`}>
                    {value}
                    <span className={`inline-block align-middle text-white text-lg mx-2 ${colors.bg} rounded-md p-1 `}>
                          {formattedTimeAgo(ts)}
                    </span>
                </p>
            ) : (
                <p className="text-4xl font-bold text-title">{loading ? "Loading" : "No data"}</p>
            )}
        </div>
    );
}
