/* eslint-disable react/prop-types */
import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Empty, Section, Segments, fmtDate } from "dreamspos/kit";
import { useGetOtaAnalyticsQuery } from "../../../slices/otaApiSlice";
import { LoadError, Loading } from "../../settings/parts";

const SERIES = [
  ["downloads", "Lượt tải", "var(--kit-info)"],
  ["success", "Cài thành công", "var(--kit-good)"],
  ["failed", "Cài lỗi", "var(--kit-bad)"],
  ["deployments", "Bản phát hành", "var(--kit-purple)"],
];
const tick = { fontSize: 12, fill: "var(--dp-sub)" };

export default function AnalyticsChart({ platform, days, onDaysChange }) {
  const { data, isLoading, error, isFetching, refetch } = useGetOtaAnalyticsQuery({
    platform,
    days,
  });
  const rows = useMemo(
    () =>
      (data?.dailyStats || [])
        .map((x) => ({
          date: x.date,
          downloads: Number(x.downloads || 0),
          success: Number(x.success || 0),
          failed: Number(x.failed || 0),
          deployments: Number(x.deployments || 0),
        }))
        .sort((a, b) => new Date(a.date) - new Date(b.date)),
    [data]
  );

  return (
    <Section
      title="Tải và cài theo ngày"
      actions={
        <Segments
          label="Khoảng thời gian"
          value={days}
          onChange={onDaysChange}
          options={[7, 14, 30].map((n) => ({ value: n, label: `${n} ngày` }))}
        />
      }
    >
      {isLoading ? (
        <Loading rows={1} height={280} />
      ) : error && !data ? (
        <LoadError title="Chưa tải được số liệu" error={error} onRetry={refetch} busy={isFetching} />
      ) : !rows.length ? (
        <Empty
          icon="bar_chart"
          title="Chưa có số liệu"
          text={`Không có máy nào tải bản cập nhật trong ${days} ngày qua.`}
        />
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={rows} margin={{ left: -18, right: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--dp-line)" />
            <XAxis
              dataKey="date"
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: "var(--dp-line)" }}
              tickFormatter={(v) => fmtDate(v).slice(0, 5)}
            />
            <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: "var(--dp-muted-bg)" }}
              labelFormatter={(v) => fmtDate(v)}
              contentStyle={{
                background: "var(--dp-card)",
                border: "1px solid var(--dp-line)",
                borderRadius: 8,
                color: "var(--dp-text)",
              }}
            />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            {SERIES.map(([key, name, fill]) => (
              <Bar key={key} dataKey={key} name={name} fill={fill} radius={[3, 3, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      )}
    </Section>
  );
}
