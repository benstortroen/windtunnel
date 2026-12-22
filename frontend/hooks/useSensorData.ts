"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";

// null means there is no reading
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

const NO_DATA: SensorData = {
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

type SensorState = SensorData & {
  loading: boolean; // true until the first request finishes
  now: number;      // current time, ticks every second so old readings are noticed
};

export function useSensorData(): SensorState {
  const [data, setData] = useState<SensorData>(NO_DATA);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  // tick separately from the requests, so readings still age when the server is down
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  // determine which table prefix to use based on url
  const pathname = usePathname();
  const prefix = pathname.includes("/open-return")
      ? "open"
      : "closed";

  // refresh sensor data: fetch immediately, then 1 second after each response
  // arrives, so a slow server never causes requests to pile up
  useEffect(() => {
    let stopped = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();

    const poll = async () => {
      try {
        const res = await fetch(`/api/sensors?prefix=${prefix}`, { signal: controller.signal });
        if (res.ok) {
          const json: SensorData = await res.json();
          if (!stopped) setData(json);
        }
      } catch (err) {
        if (!stopped) console.error("Failed to fetch sensor data", err);
      }
      if (!stopped) setLoading(false);
      if (!stopped) timeout = setTimeout(poll, 1000);
    };

    poll();

    return () => {
      stopped = true;
      controller.abort();
      if (timeout) clearTimeout(timeout);
    };
  }, [prefix]);

  return { ...data, loading, now };
}
