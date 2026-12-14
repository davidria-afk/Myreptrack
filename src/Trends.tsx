import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Ruler, Trophy } from "lucide-react";
export default function Trends({
  body,
  t,
}: {
  body: boolean;
  t: (nl: string, en: string) => string;
}) {
  const values = body
    ? [82, 81, 81.5, 80, 79.5, 79]
    : [55, 57.5, 57.5, 60, 62.5, 65];
  const days = body
    ? ["07", "08", "09", "10", "11", "12"]
    : ["01/12", "06/12", "11/12", "16/12", "21/12", "26/12"];
  return (
    <>
      <h2>
        {body
          ? t("Gewicht · 6 maanden", "Weight · 6 months")
          : "Bench press · " + t("afgelopen maand", "last month")}
      </h2>
      <section className="panel p-4">
        <b>{values.at(-1)} kg</b>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart
            data={values.map((kg, i) => ({ kg, date: days[i] }))}
            margin={{ top: 20, right: 20, left: 0 }}
          >
            <CartesianGrid
              stroke="currentColor"
              opacity={0.12}
              vertical={false}
            />
            <XAxis dataKey="date" fontSize={11} stroke="currentColor" />
            <YAxis
              width={35}
              domain={["dataMin - 1", "dataMax + 1"]}
              fontSize={11}
              stroke="currentColor"
            />
            <Tooltip contentStyle={{ background: "var(--panel)" }} />
            <Area
              dataKey="kg"
              stroke="var(--green)"
              strokeWidth={3}
              fill="var(--green)"
              dot={{ r: 4 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
        <details>
          <summary>{t("Meetpunten", "Data points")}</summary>
          {days.map((day, i) => (
            <p key={day}>
              {day} · {values[i]} kg
            </p>
          ))}
        </details>
      </section>
      <h2>
        {body
          ? t("Metingen", "Measurements")
          : t("Persoonlijk record", "Personal best")}
      </h2>
      <div className="panel row">
        {body ? <Ruler /> : <Trophy />}
        {body
          ? t("Taille · 86 cm", "Waist · 86 cm")
          : "Bench press · 65 kg × 10"}
      </div>
    </>
  );
}
