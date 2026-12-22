import Card from "./Card";
import Button from "./Button";
import Gauge from "./Gauge";
import InfoTooltip from "./InfoTooltip";
import {useState} from "react";
import { isStale, timeAgo } from "@/lib/freshness";


type Unit = {
  label: string;
  convert: (value: number) => number;
  decimalPlaces: number;
};

type GaugeCardProps = {
    title: string;
    value: number | null;
    ts: string | null;
    units?: Unit[]; // some metrics do not have units (RPM)
    loading: boolean;
    now: number;
}

export default function GaugeCard({ title, value, ts, units, loading, now}: GaugeCardProps) {
    // calculate value based on selected unit
    const [unitIndex, setUnitIndex] = useState(0);
    const activeUnit = units?.[unitIndex];
    const decimals = activeUnit ? activeUnit.decimalPlaces : 0;

    // never show an old or missing reading as if it were live
    const hasData = value !== null && !isStale(ts, now);
    const displayValue = !hasData ? 0 : activeUnit ? activeUnit.convert(value) : value;

    return (
        <Card className="flex-1 flex items-center flex-col lg:flex-row justify-between">
            <div className="flex flex-col items-center lg:items-start">
                {/* Title and Unit Conversion */}
                <div className="flex flex-row gap-2">
                    {/* Title */}
                    <p className="text-xl sm:text-2xl text-center lg:text-left text-title text-nowrap">{title}</p>
                    {/* Only show units button if units are supplied in props */}
                    {units && activeUnit &&
                        (<Button label={activeUnit.label}
                            onClick={() => setUnitIndex((i) => (i + 1) % units.length)}
                            className="min-w-10 sm:min-w-20 bg-button-unit/90 hover:bg-button-unit border border-button-unit border-2 px-1 "/>
                        )
                    }
                </div>
                {/* Value Display and Info Hover*/}
                {hasData ? (
                    <div className="flex flex-row gap-2">
                        {/* Value */}
                        <p className="text-4xl text-center lg:text-left text-foreground md:text-6xl font-bold">
                            {/* if value is a decimal then truncate it */}
                            {displayValue % 1 == 0 ? displayValue : displayValue.toFixed(decimals)}
                        </p>
                        {/* Info Hover */}
                        <InfoTooltip ts={ts ?? ""}/>
                    </div>
                ) : (
                    <div className="text-center lg:text-left">
                        <p className="text-3xl md:text-4xl text-title font-bold">{loading ? "Loading" : "No data"}</p>
                        {!loading && ts && <p className="text-sm text-title">Last reading {timeAgo(ts, now)}</p>}
                    </div>
                )}
            </div>
            <div className={`pt-4 md:pt-0 ${hasData ? "" : "opacity-30"}`}>
                <Gauge value={displayValue} activeUnit={activeUnit} />
            </div>
        </Card>

    );
}

