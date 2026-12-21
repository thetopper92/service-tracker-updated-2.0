import { useMemo, useState } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, LineChart, Line, LabelList } from "recharts";
import YearPicker, { yearsOf, monthly } from "./YearPicker";
import { Empty } from "./Dashboard";
import Payback from "./Payback";
import { MONTHS } from "../data";
import { fmtC, fmtCS, fmtD, fmtN, todayISO } from "../formatters";
import Icon from "./Icon";
import ChartBox, { Glance, BarNumber } from "./ChartBox";

export default function Graphs({ transactions, categories, assets, settings, dark }) {
  const years = yearsOf(transactions);
  const [year, setYear] = useState(new Date().getFullYear());
  const data = useMemo(() => monthly(transactions, year).map((r) => ({ ...r, name: MONTHS[r.m] })), [transactions, year]);
  const yearTx = transactions.filter((t) => Number(t.date.slice(0, 4)) === year);

  const byCat = (type) => {
    const m = {};
    yearTx.filter((t) => t.type === type).forEach((t) => { m[t.category] = (m[t.category] || 0) + t.amount; });
    return Object.entries(m).map(([name, value]) => ({
      name, value, color: categories.find((c) => c.type === type && c.name === name)?.color || "#94a3b8",
    })).sort((a, b) => b.value - a.value);
  };
  const totInc = data.reduce((a, r) => a + r.income, 0);
  const totExp = data.reduce((a, r) => a + r.expense, 0);
  const incCats = byCat("income");
  const expCats = byCat("expense");

  const axis = { fill: dark ? "#94a3b8" : "#64748b", fontSize: 12 };
  const grid = dark ? "#1e293b" : "#e2e8f0";
  const tip = {
    contentStyle: { background: dark ? "#0f172a" : "#fff", border: "1px solid " + grid, borderRadius: 12 },
    formatter: (v) => fmtC(v, settings),
  };

  return (
    <div className="page">
      <div className="page-head">
        <h2>Graphs</h2>
        <YearPicker year={year} setYear={setYear} years={years} />
      </div>

      <Payback transactions={transactions} assets={assets} settings={settings} dark={dark} />

      <div className="panel">
        <div className="panel-head"><h3>Income vs expenses · {year}</h3></div>
        <Glance>
          In {year} you earned <b className="income">{fmtC(totInc, settings)}</b> and spent <b className="expense">{fmtC(totExp, settings)}</b>.{" "}
          {totInc - totExp >= 0 ? "Profit" : "Loss"}: <b className={totInc - totExp >= 0 ? "" : "expense"}>{fmtC(Math.abs(totInc - totExp), settings)}</b>.
          <span className="muted small"> Green bar = money in, red bar = money out.</span>
        </Glance>
        <ChartBox>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 16, left: -10, right: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
              <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => fmtCS(v, settings)} width={60} />
              <Tooltip {...tip} cursor={{ fill: dark ? "#1e293b55" : "#e2e8f055" }} />
              <Legend />
              <Bar dataKey="income" name="Income (money in)" fill="#34C97B" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="income" content={(p) => <BarNumber {...p} dark={dark} />} />
              </Bar>
              <Bar dataKey="expense" name="Expenses (money out)" fill="#E05C5C" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="expense" content={(p) => <BarNumber {...p} dark={dark} />} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>

      <YearCompare transactions={transactions} year={year} settings={settings} axis={axis} grid={grid} tip={tip} dark={dark} />

      <OwedPanel transactions={transactions} year={year} settings={settings} axis={axis} grid={grid} tip={tip} dark={dark} />

      <NetProfit transactions={transactions} year={year} data={data} settings={settings} axis={axis} grid={grid} tip={tip} dark={dark} />

      <div className="grid-2col">
        <PiePanel title="Income by category" data={incCats} tip={tip} settings={settings} />
        <PiePanel title="Expenses by category" data={expCats} tip={tip} settings={settings} />
      </div>
    </div>
  );
}

function PiePanel({ title, data, tip, settings }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="panel">
      <div className="panel-head"><h3>{title}</h3></div>
      {data.length === 0 ? <Empty text="No data for this year." /> : (
        <>
          <Glance>Biggest: <b>{data[0].name}</b> — {fmtC(data[0].value, settings)} ({((data[0].value / total) * 100).toFixed(0)}% of the total).</Glance>
          <ChartBox small>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius="50%" outerRadius="85%" paddingAngle={2}>
                  {data.map((d) => <Cell key={d.name} fill={d.color} />)}
                </Pie>
                <Tooltip {...tip} />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>
          <ul className="legend">
            {data.map((d) => (
              <li key={d.name}>
                <span className="dot" style={{ background: d.color }} />
                <span className="grow">{d.name}</span>
                <b>{fmtC(d.value, settings)}</b>
                <span className="muted small">{((d.value / total) * 100).toFixed(0)}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function OwedPanel({ transactions, year, settings, axis, grid, tip, dark }) {
  const allOwed = transactions.filter((t) => t.type === "income" && t.unpaid);
  const totalOwed = allOwed.reduce((s, t) => s + t.amount, 0);
  const rows = MONTHS.map((name) => ({ name, received: 0, owed: 0 }));
  transactions.forEach((t) => {
    if (t.type !== "income" || Number(t.date.slice(0, 4)) !== year) return;
    rows[Number(t.date.slice(5, 7)) - 1][t.unpaid ? "owed" : "received"] += t.amount;
  });
  const yearOwed = rows.reduce((s, r) => s + r.owed, 0);
  const yearRec = rows.reduce((s, r) => s + r.received, 0);

  return (
    <div className="panel">
      <div className="panel-head"><h3>Sales received vs not given to me · {year}</h3></div>
      <Glance>
        {yearOwed > 0
          ? <>Of your {year} sales, <b className="income">{fmtC(yearRec, settings)}</b> was given to you and <b className="owed-text">{fmtC(yearOwed, settings)}</b> is still not given.</>
          : <>All of your {year} sales (<b className="income">{fmtC(yearRec, settings)}</b>) have been given to you.</>}
        <span className="muted small"> Green = received, yellow = not given yet.</span>
      </Glance>
      <div className="kv-grid">
        <div className="kv"><span className="muted small">Not received (all time)</span><b className="owed-text">{fmtC(totalOwed, settings)}</b><span className="muted small">{allOwed.length} payment{allOwed.length === 1 ? "" : "s"}</span></div>
        <div className="kv"><span className="muted small">Received in {year}</span><b className="income">{fmtC(yearRec, settings)}</b></div>
        <div className="kv"><span className="muted small">Not received from {year}</span><b className="owed-text">{fmtC(yearOwed, settings)}</b></div>
      </div>
      <ChartBox>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 16, left: -10, right: 4 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
            <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
            <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => fmtCS(v, settings)} width={60} />
            <Tooltip {...tip} cursor={{ fill: dark ? "#1e293b55" : "#e2e8f055" }} />
            <Legend />
            <Bar dataKey="received" name="Received" stackId="s" fill="#34C97B">
              <LabelList dataKey="received" content={(p) => <BarNumber {...p} dark={dark} />} />
            </Bar>
            <Bar dataKey="owed" name="Not given to me" stackId="s" fill="#F7B731" radius={[4, 4, 0, 0]}>
              <LabelList dataKey="owed" content={(p) => (Math.abs(p.height) >= 40 ? <BarNumber {...p} dark={dark} /> : null)} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartBox>
    </div>
  );
}

// This year vs last year, month by month (same month side by side, with the real numbers on the bars)
const CMP_METRICS = [["income", "Income", "#34C97B"], ["expense", "Expenses", "#E05C5C"], ["profit", "Profit", "#4F8EF7"]];
function YearCompare({ transactions, year, settings, axis, grid, tip, dark }) {
  const [metric, setMetric] = useState("income");
  const [, metricName, color] = CMP_METRICS.find(([k]) => k === metric);
  const cur = useMemo(() => monthly(transactions, year), [transactions, year]);
  const prev = useMemo(() => monthly(transactions, year - 1), [transactions, year]);
  const now = new Date();
  // months that have already started (all 12 for past years)
  const upTo = year < now.getFullYear() ? 12 : year > now.getFullYear() ? 0 : now.getMonth() + 1;
  const rows = MONTHS.map((name, m) => ({ name, m, last: prev[m][metric], now: m < upTo ? cur[m][metric] : null }));
  const upIsGood = metric !== "expense";

  const shown = rows.filter((r) => r.m < upTo);
  const totNow = shown.reduce((s, r) => s + r.now, 0);
  const totLast = shown.reduce((s, r) => s + r.last, 0);
  const span = upTo >= 12 ? "the whole year" : upTo === 1 ? "Jan" : `Jan–${MONTHS[upTo - 1]}`;
  const diff = totNow - totLast;
  const pctTxt = totLast === 0 ? null : `${Math.abs((diff / Math.abs(totLast)) * 100).toFixed(1)}%`;
  return (
    <div className="panel">
      <div className="panel-head">
        <h3>{year} vs {year - 1} — same month</h3>
        <div className="seg small">
          {CMP_METRICS.map(([k, l]) => <button key={k} className={metric === k ? "on" : ""} onClick={() => setMetric(k)}>{l}</button>)}
        </div>
      </div>
      {upTo === 0 ? <Empty text={`${year} hasn't started yet.`} /> : (
        <>
          <p className="easy-line">
            {metricName} for {span}: <b>{fmtC(totNow, settings)}</b> in {year} vs <b>{fmtC(totLast, settings)}</b> in {year - 1}.{" "}
            {diff === 0 ? "No change." : (
              <b className={(diff > 0) === upIsGood ? "income" : "expense"}>
                {diff > 0 ? "▲ Up" : "▼ Down"} {fmtC(Math.abs(diff), settings)}{pctTxt ? ` (${pctTxt})` : ""}
              </b>
            )}
          </p>
          <ChartBox wide>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} margin={{ top: 18, left: -10, right: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
                  <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => fmtCS(v, settings)} width={60} />
                  <Tooltip {...tip} cursor={{ fill: dark ? "#1e293b55" : "#e2e8f055" }} />
                  <Legend />
                  <Bar dataKey="last" name={`${year - 1} (last year)`} fill="#94a3b8" radius={[4, 4, 0, 0]}>
                    <LabelList dataKey="last" content={(p) => <BarNumber {...p} dark={dark} />} />
                  </Bar>
                  <Bar dataKey="now" name={`${year} (this year)`} fill={color} radius={[4, 4, 0, 0]}>
                    <LabelList dataKey="now" content={(p) => <BarNumber {...p} dark={dark} />} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
          </ChartBox>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Month</th><th>{year - 1}</th><th>{year}</th><th>Difference</th><th>%</th></tr></thead>
              <tbody>
                {shown.slice().reverse().map((r) => {
                  const d = r.now - r.last;
                  const good = (d >= 0) === upIsGood;
                  return (
                    <tr key={r.m}>
                      <td>{r.name}{year === now.getFullYear() && r.m === now.getMonth() ? <span className="muted small"> (so far)</span> : null}</td>
                      <td>{fmtC(r.last, settings)}</td>
                      <td><b>{fmtC(r.now, settings)}</b></td>
                      <td className={d === 0 ? "muted" : good ? "income" : "expense"}>{d > 0 ? "+" : ""}{fmtC(d, settings)}</td>
                      <td>{r.last === 0 ? <span className="pill">{r.now === 0 ? "—" : "New"}</span>
                        : d === 0 ? <span className="pill">No change</span>
                        : <span className={`pill ${good ? "good" : "bad"}`}>{d > 0 ? "▲" : "▼"} {Math.abs((d / Math.abs(r.last)) * 100).toFixed(1)}%</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// Net profit: by month for the chosen year, or for any dates picked from the calendar
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function NetProfit({ transactions, year, data, settings, axis, grid, tip, dark }) {
  const [custom, setCustom] = useState(false);
  const now = new Date();
  const [from, setFrom] = useState(isoOf(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(todayISO());
  const [lo, hi] = from && to && from > to ? [to, from] : [from, to];
  const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return isoOf(d); };
  const presets = [
    ["This month", () => { setFrom(isoOf(new Date(now.getFullYear(), now.getMonth(), 1))); setTo(todayISO()); }],
    ["Last 30 days", () => { setFrom(daysAgo(29)); setTo(todayISO()); }],
    ["Last 3 months", () => { setFrom(isoOf(new Date(now.getFullYear(), now.getMonth() - 2, 1))); setTo(todayISO()); }],
    ["Last 12 months", () => { setFrom(isoOf(new Date(now.getFullYear(), now.getMonth() - 11, 1))); setTo(todayISO()); }],
    ["All time", () => { setFrom(""); setTo(""); }],
  ];

  const range = useMemo(() => {
    if (!custom) return null;
    const list = transactions.filter((t) => (!lo || t.date >= lo) && (!hi || t.date <= hi));
    const first = lo || list.reduce((m, t) => (t.date < m ? t.date : m), hi || todayISO());
    const last = hi || list.reduce((m, t) => (t.date > m ? t.date : m), first);
    const days = Math.round((Date.parse(last) - Date.parse(first)) / 86400000) + 1;
    const byDay = days <= 45;
    const keyOf = (date) => (byDay ? date : date.slice(0, 7));
    const map = new Map();
    // every day / month in the range gets a point, even when nothing happened
    if (byDay) {
      for (let d = new Date(first + "T00:00:00"); isoOf(d) <= last; d.setDate(d.getDate() + 1)) map.set(isoOf(d), 0);
    } else {
      for (let d = new Date(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1, 1); isoOf(d).slice(0, 7) <= last.slice(0, 7); d.setMonth(d.getMonth() + 1)) map.set(isoOf(d).slice(0, 7), 0);
    }
    let income = 0, expense = 0;
    list.forEach((t) => {
      const v = t.type === "income" ? t.amount : -t.amount;
      if (t.type === "income") income += t.amount; else expense += t.amount;
      map.set(keyOf(t.date), (map.get(keyOf(t.date)) || 0) + v);
    });
    const manyYears = first.slice(0, 4) !== last.slice(0, 4);
    const rows = [...map.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([k, profit]) => ({
      name: byDay ? `${Number(k.slice(8))} ${MONTHS[Number(k.slice(5, 7)) - 1]}` : `${MONTHS[Number(k.slice(5, 7)) - 1]}${manyYears ? ` ${k.slice(2, 4)}` : ""}`,
      profit,
    }));
    return { rows, income, expense, profit: income - expense, count: list.length, byDay, first, last };
  }, [custom, transactions, lo, hi]);

  const rows = range ? range.rows : data;
  const active = rows.filter((r) => r.profit !== 0);
  const best = active.length ? active.reduce((a, b) => (b.profit > a.profit ? b : a)) : null;
  const worst = active.length > 1 ? active.reduce((a, b) => (b.profit < a.profit ? b : a)) : null;
  const totalProfit = rows.reduce((a, r) => a + r.profit, 0);
  const unit = range?.byDay ? "day" : "month";
  return (
    <div className="panel">
      <div className="panel-head">
        <h3>{range ? `Net profit by ${range.byDay ? "day" : "month"}` : `Net profit by month · ${year}`}</h3>
        <div className="seg small">
          <button className={!custom ? "on" : ""} onClick={() => setCustom(false)}>Year {year}</button>
          <button className={custom ? "on" : ""} onClick={() => setCustom(true)}><Icon name="calendar" size={14} /> Pick dates</button>
        </div>
      </div>
      {custom && (
        <div className="date-range in-panel">
          <div className="date-range-row">
            <label className="field">
              <span className="field-label">From</span>
              <input className="input" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="Net profit from date" />
            </label>
            <label className="field">
              <span className="field-label">To</span>
              <input className="input" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="Net profit to date" />
            </label>
          </div>
          <div className="chip-row">
            {presets.map(([l, f]) => <button key={l} type="button" className="chip" onClick={f}>{l}</button>)}
          </div>
          <p className="easy-line">
            Net profit {range.count ? <>from {fmtD(range.first, settings)} to {fmtD(range.last, settings)}</> : "for these dates"}:{" "}
            <b className={range.profit < 0 ? "expense" : "income"}>{fmtC(range.profit, settings)}</b>
            <span className="muted small"> · income {fmtC(range.income, settings)} − expenses {fmtC(range.expense, settings)} · {range.count} transaction{range.count === 1 ? "" : "s"}</span>
          </p>
        </div>
      )}
      {!custom && (
        <Glance>
          Profit in {year}: <b className={totalProfit < 0 ? "expense" : "income"}>{fmtC(totalProfit, settings)}</b>.
        </Glance>
      )}
      {best && (
        <Glance>
          Best {unit}: <b>{best.name}</b> ({fmtC(best.profit, settings)}).{worst && worst !== best ? <> Weakest {unit}: <b>{worst.name}</b> ({fmtC(worst.profit, settings)}).</> : null}
          <span className="muted small"> Blue bar = profit, red bar = loss.</span>
        </Glance>
      )}
      <ChartBox>
        <ResponsiveContainer width="100%" height="100%">
          {rows.length <= 16 ? (
            <BarChart data={rows} margin={{ top: 16, left: -10, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
              <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
              <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => fmtCS(v, settings)} width={60} />
              <Tooltip {...tip} cursor={{ fill: dark ? "#1e293b55" : "#e2e8f055" }} />
              <Bar dataKey="profit" name="Profit" radius={[4, 4, 0, 0]}>
                {rows.map((r) => <Cell key={r.name} fill={r.profit < 0 ? "#E05C5C" : "#4F8EF7"} />)}
                <LabelList dataKey="profit" content={(p) => <BarNumber {...p} dark={dark} />} />
              </Bar>
            </BarChart>
          ) : (
            <LineChart data={rows} margin={{ left: -10, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
              <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} minTickGap={12} />
              <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => fmtCS(v, settings)} width={60} />
              <Tooltip {...tip} />
              <Line type="monotone" dataKey="profit" name="Profit" stroke="#4F8EF7" strokeWidth={3} dot={rows.length > 40 ? false : { r: 3 }} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </ChartBox>
    </div>
  );
}
