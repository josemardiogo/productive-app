"use client";
import { useState, useRef, useEffect } from "react";
import {
  ComposedChart,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Customized,
  Line,
  Brush,
} from "recharts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

type DayEntry = {
  date: string;
  productive: boolean;
};

type Candle = {
  label: string;
  date: string;
  open: number;
  close: number;
  high: number;
  low: number;
};

type IPeriod = "1D" | "3D" | "1W" | "1M" | "1Y";

export default function CandleProductivity() {
  const [period, setPeriod] = useState<IPeriod>("1D");

  const [yDomain, setYDomain] = useState<[number, number] | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const queryClient = useQueryClient();

  // ========================
  // Query para buscar dados
  // ========================
  const { data: days = [], refetch, isFetching } = useQuery<DayEntry[]>({
    queryKey: ["days"],
    queryFn: async () => {
      const res = await fetch("/api/days");
      if (!res.ok) throw new Error("Erro ao buscar dados");
      return res.json();
    },
  });

  // ========================
  // Mutation para adicionar dia
  // ========================
  const mutation = useMutation({
    mutationFn: async (productive: boolean) => {
      const res = await fetch("/api/days", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productive }),
      });
      if (!res.ok) throw new Error("Erro ao registar dia, talvez já exista");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["days"] });
    },
    onError: () => {
      alert("Erro ao salvar o dia, talvez já exista");
    },
  });

  // ========================
  // Agrupar dados em velas
  // ========================
  function groupData(period: IPeriod): Candle[] {
    if (days.length === 0) return [];

    const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));

    const unitCandles = sorted.reduce((acc, d, i) => {
      const prevClose = i > 0 ? acc[i - 1].close : 0;
      const open = prevClose;
      const close = d.productive ? open + 1 : open - 1;
      acc.push({
        label: d.date,
        date: d.date,
        open,
        close,
        high: Math.max(open, close),
        low: Math.min(open, close),
      });
      return acc;
    }, [] as Candle[]);

    if (period === "1D") return unitCandles;

    let grouped: Candle[] = [];
    if (period === "3D" || period === "1W") {
      const size = period === "3D" ? 3 : 7;
      for (let i = 0; i < unitCandles.length; i += size) {
        const chunk = unitCandles.slice(i, i + size);
        if (chunk.length === 0) continue;

        grouped.push({
          label: `${chunk[0].date.slice(5)}-${chunk[chunk.length - 1].date.slice(5)}`,
          date: chunk[0].date,
          open: chunk[0].open,
          close: chunk[chunk.length - 1].close,
          high: Math.max(...chunk.map((c) => c.high)),
          low: Math.min(...chunk.map((c) => c.low)),
        });
      }
    }

    if (period === "1M") {
      const map = new Map<string, Candle[]>();
      unitCandles.forEach((c) => {
        const month = c.date.slice(0, 7);
        if (!map.has(month)) map.set(month, []);
        map.get(month)!.push(c);
      });

      grouped = Array.from(map.entries()).map(([month, chunk]) => ({
        label: month,
        date: chunk[0].date,
        open: chunk[0].open,
        close: chunk[chunk.length - 1].close,
        high: Math.max(...chunk.map((c) => c.high)),
        low: Math.min(...chunk.map((c) => c.low)),
      }));
    }

    if (period === "1Y") {
      const map = new Map<string, Candle[]>();
      unitCandles.forEach((c) => {
        const year = c.date.slice(0, 4);
        if (!map.has(year)) map.set(year, []);
        map.get(year)!.push(c);
      });

      grouped = Array.from(map.entries()).map(([year, chunk]) => ({
        label: year,
        date: chunk[0].date,
        open: chunk[0].open,
        close: chunk[chunk.length - 1].close,
        high: Math.max(...chunk.map((c) => c.high)),
        low: Math.min(...chunk.map((c) => c.low)),
      }));
    }

    return grouped;
  }

  const candles = groupData(period);

  // ========================
  // Estado para controlar range visível no eixo X
  // ========================
  const [xRange, setXRange] = useState<[number, number] | null>(null);

  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (candles.length === 0) return;

      const step = e.deltaY > 0 ? 1 : -1; // scroll para frente/atrás

      setXRange((prev) => {
        if (!prev) return [0, Math.min(20, candles.length - 1)];
        let [start, end] = prev;

        start += step;
        end += step;

        // manter dentro dos limites
        if (start < 0) {
          start = 0;
          end = Math.min(20, candles.length - 1);
        }
        if (end >= candles.length) {
          end = candles.length - 1;
          start = Math.max(0, end - 20);
        }

        return [start, end];
      });
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [candles]);

  // ========================
  // Renderização
  // ========================
  return (
    <div className="w-full min-h-screen flex flex-col items-center p-4" ref={chartRef}>
      <h1 className="text-3xl font-bold my-6 text-center">
        📊 Rastreador de Produtividade (Candles)
      </h1>

      <div className="flex gap-4 mb-8">
        <button
          onClick={() => mutation.mutate(true)}
          disabled={mutation.isPending}
          className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold shadow-md transition-colors disabled:opacity-50"
        >
          {mutation.isPending ? "..." : "✅ Dia Produtivo"}
        </button>
        <button
          onClick={() => mutation.mutate(false)}
          disabled={mutation.isPending}
          className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 font-semibold shadow-md transition-colors disabled:opacity-50"
        >
          {mutation.isPending ? "..." : "❌ Dia Improdutivo"}
        </button>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold shadow-md transition-colors disabled:opacity-50"
        >
          🔄 {isFetching ? "Recarregando..." : "Recarregar Gráfico"}
        </button>
      </div>

      <div className="flex gap-3 mb-6">
        {["1D", "3D", "1W", "1M", "1Y"].map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p as IPeriod)}
            className={`px-4 py-2 rounded-lg font-semibold shadow-md transition-colors ${period === p
              ? "bg-blue-600 text-white"
              : "bg-white border border-gray-300 text-black"
              }`}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="w-full rounded-lg shadow-lg p-6 select-none">
        <ResponsiveContainer width="100%" height={500}>
          <ComposedChart
            data={candles}
            margin={{ top: 20, right: 30, bottom: 20, left: 30 }}
          >
            {/* <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" /> */}
            {/* <XAxis dataKey="label" type="category" scale="band" tick={{ fontSize: 12 }} /> */}
            <XAxis
              dataKey="label"
              type="category"
              scale="band"
              tick={{ fontSize: 12 }}
              allowDataOverflow
              domain={xRange ?? [0, Math.min(20, candles.length - 1)]}
            />
            <YAxis
              type="number"
              domain={
                yDomain ? yDomain : ["dataMin - 1", "dataMax + 1"]
              }
              allowDecimals={false}
              tick={{ fontSize: 12 }}
            />
            <Tooltip
              contentStyle={{
                color: "black",
                border: "1px solid #e5e7eb",
                borderRadius: "8px",
                boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
              }}
            />

            <Brush dataKey="label" height={30} stroke="#8884d8" travellerWidth={12} />

            <Line dataKey="high" strokeOpacity={0} dot={false} />
            <Line dataKey="low" strokeOpacity={0} dot={false} />

            <Customized
              component={({ xAxisMap, yAxisMap }: any) => {
                const xAxis = xAxisMap[Object.keys(xAxisMap)[0]];
                const yAxis = yAxisMap[Object.keys(yAxisMap)[0]];
                if (!xAxis?.scale || !yAxis?.scale) return null;
                const xScale = xAxis.scale;
                const yScale = yAxis.scale;

                return (
                  <>
                    {candles.map((candle, index) => {
                      const xPos = xScale(candle.label);
                      if (typeof xPos !== "number") return null;
                      const bandwidth =
                        typeof xScale.bandwidth === "function" ? xScale.bandwidth() : 40;
                      const candleWidth = Math.max(6, bandwidth * 0.6);
                      const xCenter = xPos + bandwidth / 2;

                      const yOpen = yScale(candle.open);
                      const yClose = yScale(candle.close);
                      const yHigh = yScale(candle.high);
                      const yLow = yScale(candle.low);

                      const bodyTop = Math.min(yOpen, yClose);
                      const bodyHeight = Math.max(2, Math.abs(yOpen - yClose));

                      let color = "#9ca3af";
                      if (candle.close > candle.open) color = "#16a34a";
                      else if (candle.close < candle.open) color = "#dc2626";

                      return (
                        <g key={`candle-${index}`}>
                          <line
                            x1={xCenter}
                            x2={xCenter}
                            y1={yHigh}
                            y2={yLow}
                            stroke={color}
                            strokeWidth={2}
                          />
                          <rect
                            x={xCenter - candleWidth / 2}
                            y={bodyTop}
                            width={candleWidth}
                            height={bodyHeight}
                            fill={color}
                            stroke={color}
                            rx={2}
                          />
                        </g>
                      );
                    })}
                  </>
                );
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
