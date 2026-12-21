import { useMemo, useState } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, Cell } from "recharts";
import { MONTHS } from "../data";
import { fmtC, fmtCS, fmtN } from "../formatters";
import ChartBox from "./ChartBox";

const pad = (n) => String(n).padStart(2, "0");
const ymOf = (y, m) => `${y}-${pad(m + 1)}`;           // m is 0-11
const shift = (y, m, by) => { const d = new Date(y, m + by, 1); return [d.getFullYear(), d.getMonth()]; };

// Totals for all transactions whose date is between two "YYYY-MM-DD" (or "YYYY-MM") prefixes, inclusive
function totals(transactions, from, to) {
  const r = { income: 0, expense: 0, owed: 0, count: 0 };
  for (const t of transactions) {
    if (t.date < from || t.date > to) continue;
    r[t.type] += t.amount;
    if (t.type === "income" && t.unpaid) r.owed += t.amount;
    r.count++;
  }
  return { ...r, profit: r.income - r.expense };
}
const monthTotals = (tx, y, m) => totals(tx, `${ymOf(y, m)}-01`, `${ymOf(y, m)}-31`);
const rangeTotals = (tx, y1, m1, y2, m2) => totals(tx, `${ymOf(y1, m1)}-01`, `${ymOf(y2, m2)}-31`);

const ROWS = [["income", "Total income", true], ["expense", "Total expenses", false], ["profit", "Net income (profit)", true]];
const TABS = [["month", "Monthly"], ["half", "6 months"], ["year", "Yearly"]];

export default function Summary({ transactions, settings, dark }) {
  const [tab, setTab] = useState("month");
  return (
    <div>
      <div className="seg tabs-seg">
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === "month" && <Monthly transactions={transactions} settings={settings} />}
      {tab === "half" && <HalfYear transactions={transactions} settings={settings} />}
      {tab === "year" && <Yearly transactions={transactions} settings={settings} dark={dark} />}
    </div>
  );
}

// ---------- this month vs last month vs same month last year ----------
function Monthly({ transactions, settings }) {
  const now = new Date();
  const [back, setBack] = useState(0); // 0 = current month, 1 = one month ago...
  const [y, m] = shift(now.getFullYear(), now.getMonth(), -back);
  const [py, pm] = shift(y, m, -1);
  const cur = useMemo(() => monthTotals(transactions, y, m), [transactions, y, m]);
  const prev = useMemo(() => monthTotals(transactions, py, pm), [transactions, py, pm]);
  const lastYear = useMemo(() => monthTotals(transactions, y - 1, m), [transactions, y, m]);
  const name = `${MONTHS[m]} ${y}`;

  return (
    <>
      <div className="sum-head">
        <button className="icon-btn" onClick={() => setBack(back + 1)} aria-label="Previous month">‹</button>
        <b>{name}{back === 0 ? " (this month, so far)" : ""}</b>
        <button className="icon-btn" disabled={back === 0} onClick={() => setBack(back - 1)} aria-label="Next month">›</button>
      </div>
      <Cards cur={cur} settings={settings} />
      <Compare cur={cur} curName={name} settings={settings}
        others={[[`Last month (${MONTHS[pm]} ${py})`, prev], [`Same month last year (${MONTHS[m]} ${y - 1})`, lastYear]]} />
      {back === 0 && <p className="muted small">{MONTHS[m]} isn't finished yet, so it is being compared with full months.</p>}
    </>
  );
}

// ---------- last 6 months vs the 6 months before vs the same 6 months last year ----------
function HalfYear({ transactions, settings }) {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  const [sy, sm] = shift(y, m, -5);
  const [pey, pem] = shift(y, m, -6);
  const [psy, psm] = shift(y, m, -11);
  const cur = useMemo(() => rangeTotals(transactions, sy, sm, y, m), [transactions, sy, sm, y, m]);
  const prev = useMemo(() => rangeTotals(transactions, psy, psm, pey, pem), [transactions, psy, psm, pey, pem]);
  const lastYear = useMemo(() => rangeTotals(transactions, sy - 1, sm, y - 1, m), [transactions, sy, sm, y, m]);
  const span = (a, b, c, d) => `${MONTHS[b]}${a !== c ? ` ${a}` : ""}–${MONTHS[d]} ${c}`;
  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const [yy, mm] = shift(y, m, -i);
    return { yy, mm, ...monthTotals(transactions, yy, mm), before: monthTotals(transactions, ...shift(yy, mm, -1)) };
  }), [transactions, y, m]);

  return (
    <>
      <div className="sum-head"><b>Last 6 months: {span(sy, sm, y, m)}</b></div>
      <Cards cur={cur} settings={settings} />
      <Compare cur={cur} curName={span(sy, sm, y, m)} settings={settings}
        others={[[`6 months before (${span(psy, psm, pey, pem)})`, prev], [`Same 6 months last year (${span(sy - 1, sm, y - 1, m)})`, lastYear]]} />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Month</th><th>Income</th><th>Expenses</th><th>Net income</th><th>vs month before</th></tr></thead>
          <tbody>
            {months.map((r, i) => (
              <tr key={ymOf(r.yy, r.mm)}>
                <td>{MONTHS[r.mm]} {r.yy}{i === 0 ? <span className="muted small"> (so far)</span> : null}</td>
                <td className="income">{fmtC(r.income, settings)}</td>
                <td className="expense">{fmtC(r.expense, settings)}</td>
                <td><b>{fmtC(r.profit, settings)}</b></td>
                <td><Delta cur={r.profit} prev={r.before.profit} upIsGood /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ---------- this year vs every earlier year we have (up to 10 years back) ----------
function Yearly({ transactions, settings, dark }) {
  const now = new Date();
  const y = now.getFullYear();
  const today = `${y}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const firstYear = useMemo(() => transactions.reduce((a, t) => Math.min(a, Number(t.date.slice(0, 4))), y), [transactions, y]);
  const from = Math.max(firstYear, y - 10);
  const years = useMemo(() => {
    const out = [];
    for (let yy = y; yy >= from; yy--) out.push({ y: yy, name: String(yy), ...totals(transactions, `${yy}-01-01`, `${yy}-12-31`) });
    return out;
  }, [transactions, y, from]);
  const cur = years[0];
  // fair comparison: last year up to the same day
  const lastSame = useMemo(() => totals(transactions, `${y - 1}-01-01`, `${y - 1}${today.slice(4)}`), [transactions, y, today]);
  const lastFull = years[1];
  const past = years.slice(1);
  const sameDay = `1 Jan – ${now.getDate()} ${MONTHS[now.getMonth()]}`;
  const chartData = years.slice().reverse();
  const axis = { fill: dark ? "#94a3b8" : "#64748b", fontSize: 12 };
  const grid = dark ? "#1e293b" : "#e2e8f0";

  return (
    <>
      <div className="sum-head"><b>{y} so far ({sameDay})</b></div>
      <Cards cur={cur} settings={settings} />
      {lastFull ? (
        <Compare cur={cur} curName={`${y} so far`} settings={settings}
          others={[[`${y - 1}, same dates (${sameDay})`, lastSame], [`${y - 1}, whole year`, lastFull]]} />
      ) : <p className="muted small">No earlier year to compare with yet.</p>}

      {past.length > 0 && (
        <>
          <div className="panel-head sum-sub"><h3>Net income year by year</h3><span className="muted small">{years.length} years{from > firstYear ? " (last 10)" : ""}</span></div>
            <ChartBox small wide={years.length > 6}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 22, left: -10, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
                  <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => fmtCS(v, settings)} width={60} />
                  <Tooltip formatter={(v) => fmtC(v, settings)} contentStyle={{ background: dark ? "#0f172a" : "#fff", border: "1px solid " + grid, borderRadius: 12 }} />
                  <Bar dataKey="profit" name="Net income" radius={[6, 6, 0, 0]} maxBarSize={70}>
                    {chartData.map((r) => <Cell key={r.y} fill={r.profit < 0 ? "#E05C5C" : r.y === y ? "#4F8EF7" : "#94a3b8"} />)}
                    <LabelList dataKey="profit" position="top" formatter={(v) => (v ? fmtN(v) : "")} style={{ fill: dark ? "#cbd5e1" : "#334155", fontSize: 12, fontWeight: 700 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
        </>
      )}
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Year</th><th>Income</th><th>Expenses</th><th>Net income</th><th>Net income vs year before</th></tr></thead>
          <tbody>
            {years.map((r, i) => (
              <tr key={r.y}>
                <td><b>{r.y}</b>{i === 0 ? <span className="muted small"> (so far)</span> : null}</td>
                <td className="income">{fmtC(r.income, settings)}</td>
                <td className="expense">{fmtC(r.expense, settings)}</td>
                <td><b>{fmtC(r.profit, settings)}</b></td>
                <td>{years[i + 1] ? <Delta cur={r.profit} prev={years[i + 1].profit} upIsGood /> : <span className="muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {past.length > 0 && <p className="muted small">{y} isn't finished yet, so in this table it is smaller than a full year. Use “same dates” above for a fair comparison.</p>}
    </>
  );
}

// ---------- shared pieces ----------
function Cards({ cur, settings }) {
  const margin = cur.income > 0 ? (cur.profit / cur.income) * 100 : 0;
  return (
    <div className="kv-grid">
      <div className="kv"><span className="muted small">Total income</span><b className="income">{fmtC(cur.income, settings)}</b>{cur.owed > 0 && <span className="muted small">incl. {fmtC(cur.owed, settings)} not received</span>}</div>
      <div className="kv"><span className="muted small">Total expenses</span><b className="expense">{fmtC(cur.expense, settings)}</b></div>
      <div className="kv"><span className="muted small">Net income (profit)</span><b className={cur.profit < 0 ? "expense" : ""}>{fmtC(cur.profit, settings)}</b><span className="muted small">Margin {margin.toFixed(1)}%</span></div>
    </div>
  );
}

function Compare({ cur, curName, others, settings }) {
  return (
    <div className="sum-compare">
      {others.map(([label, o]) => (
        <div key={label} className="sum-block">
          <div className="sum-block-title">Compared with <b>{label}</b></div>
          {ROWS.map(([k, name, upIsGood]) => {
            const d = cur[k] - o[k];
            return (
              <div key={k} className="compare-row sum-row">
                <span className="compare-label">{name}</span>
                <span className="compare-vals">
                  <b>{fmtC(cur[k], settings)}</b>
                  <span className="muted small">was {fmtC(o[k], settings)}</span>
                </span>
                <span className="compare-change">
                  <Delta cur={cur[k]} prev={o[k]} upIsGood={upIsGood} />
                  <span className={`small ${d === 0 ? "muted" : (d > 0) === upIsGood ? "income" : "expense"}`}>{d >= 0 ? "+" : ""}{fmtC(d, settings)}</span>
                </span>
              </div>
            );
          })}
        </div>
      ))}
      <span className="sr-only">{curName}</span>
    </div>
  );
}

function Delta({ cur, prev, upIsGood = true }) {
  if (prev === 0) return <span className="pill">{cur === 0 ? "—" : "New"}</span>;
  const g = ((cur - prev) / Math.abs(prev)) * 100;
  if (Math.abs(g) < 0.05) return <span className="pill">No change</span>;
  const up = g > 0;
  return <span className={`pill ${up === upIsGood ? "good" : "bad"}`}>{up ? "▲" : "▼"} {Math.abs(g).toFixed(1)}%</span>;
}
