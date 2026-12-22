import pool from "@/lib/db";

// null means there is no reading (query failed or table is empty)
interface SensorData {
  rpm: number | null;
  rpm_ts: string | null;
  airSpeed: number | null;
  airSpeed_ts: string | null;
  temp: number | null;
  temp_ts: string | null;
  pressure: number | null;
  pressure_ts: string | null;
  status: string | null;
  status_ts: string | null;
}

// latest-reading query for each sensor table
const QUERIES = {
    rpm: "SELECT rpm AS value, timestamp FROM {prefix}_tachometer ORDER BY timestamp DESC LIMIT 1",
    airSpeed: "SELECT air_speed AS value, timestamp FROM {prefix}_pitot_static ORDER BY timestamp DESC LIMIT 1",
    temp: "SELECT temp_celsius AS value, timestamp FROM {prefix}_thermometer ORDER BY timestamp DESC LIMIT 1",
    pressure: "SELECT pressure_hpa AS value, timestamp FROM {prefix}_barometer ORDER BY timestamp DESC LIMIT 1",
    status: "SELECT status AS value, timestamp FROM {prefix}_status ORDER BY timestamp DESC LIMIT 1",
} as const;

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const prefix = searchParams.get("prefix") ?? "closed";

    // reject invalid prefixes (prefix is part of the table name)
    if (prefix !== "open" && prefix !== "closed") {
        return Response.json({ error: "Invalid prefix" }, { status: 400 });
    }

    // a sensor whose query fails stays null, so the page can say "No data"
    // instead of showing a zero that looks like a real reading
    const data: SensorData = {
        rpm: null,
        rpm_ts: null,
        airSpeed: null,
        airSpeed_ts: null,
        temp: null,
        temp_ts: null,
        pressure: null,
        pressure_ts: null,
        status: null,
        status_ts: null,
    };

    // run all queries in parallel
    const keys = Object.keys(QUERIES) as (keyof typeof QUERIES)[];
    const results = await Promise.allSettled(
        keys.map((key) => pool.query(QUERIES[key].replace("{prefix}", prefix)))
    );

    results.forEach((result, i) => {
        const key = keys[i];
        const row = result.status === "fulfilled" ? result.value.rows[0] : undefined;
        if (!row) {
            console.error(`Failed to fetch latest ${key}:`,
                result.status === "rejected" ? result.reason : "no rows");
            return;
        }
        (data[key] as SensorData[typeof key]) = row.value;
        data[`${key}_ts`] = row.timestamp;
    });

    return Response.json(data);
}
