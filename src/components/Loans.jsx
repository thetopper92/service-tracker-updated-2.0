import { useState } from "react";
import Icon from "./Icon";
import Modal from "./Modal";
import Inp from "./Inp";
import { api } from "../api";
import { fmtC, fmtD, todayISO } from "../formatters";

const round = (n) => Math.round(n * 100) / 100;
export const paidOf = (loan) => round((loan.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0));
export const leftOf = (loan) => Math.max(0, round(Number(loan.amount || 0) - paidOf(loan)));

export function loanTotals(loans) {
  const given = round(loans.reduce((s, l) => s + Number(l.amount || 0), 0));
  const left = round(loans.reduce((s, l) => s + leftOf(l), 0));
  return { given, left, paid: round(given - left), open: loans.filter((l) => leftOf(l) > 0).length };
}

// Money lent to employees, and what each one has paid back
export default function Loans({ loans, settings, reload }) {
  const [loanForm, setLoanForm] = useState(null); // {} new, loan = edit
  const [payForm, setPayForm] = useState(null);   // { loan, pay? }
  const [openId, setOpenId] = useState(null);
  const [show, setShow] = useState("open");
  const t = loanTotals(loans);

  const run = async (fn) => { try { await fn(); await reload(); } catch (e) { alert(e.message); } };
  const removeLoan = (l) => {
    if (!confirm(`Delete the loan of ${fmtC(l.amount, settings)} to ${l.employee}? Its repayments are deleted too.`)) return;
    run(() => api.del(`/api/loans/${l.id}`));
  };
  const removePay = (l, p) => {
    if (!confirm(`Delete the repayment of ${fmtC(p.amount, settings)} on ${fmtD(p.date, settings)}?`)) return;
    run(() => api.del(`/api/loans/${l.id}/payments/${p.id}`));
  };

  // total still owed per employee
  const byEmp = {};
  loans.forEach((l) => { const left = leftOf(l); if (left > 0) byEmp[l.employee] = round((byEmp[l.employee] || 0) + left); });
  const emps = Object.entries(byEmp).sort((a, b) => b[1] - a[1]);
  const names = [...new Set(loans.map((l) => l.employee))];
  const list = loans.filter((l) => (show === "all" ? true : show === "open" ? leftOf(l) > 0 : leftOf(l) === 0));

  return (
    <div>
      <div className="kv-grid">
        <div className="kv"><span className="muted small">Still to be paid back</span><b className="owed-text">{fmtC(t.left, settings)}</b><span className="muted small">{t.open} open loan{t.open === 1 ? "" : "s"}</span></div>
        <div className="kv"><span className="muted small">Total loans given</span><b>{fmtC(t.given, settings)}</b></div>
        <div className="kv"><span className="muted small">Paid back so far</span><b className="income">{fmtC(t.paid, settings)}</b></div>
      </div>

      {emps.length > 1 && (
        <ul className="legend loan-emps">
          {emps.map(([name, left]) => <li key={name}><span className="grow">{name}</span><b className="owed-text">{fmtC(left, settings)}</b></li>)}
        </ul>
      )}

      <div className="oil-actions">
        <button className="btn primary" onClick={() => setLoanForm({})}><Icon name="plus" size={16} /> Give a loan</button>
        {loans.length > 0 && (
          <div className="seg small">
            {[["open", "Not paid back"], ["done", "Paid back"], ["all", "All"]].map(([k, l]) => (
              <button key={k} type="button" className={show === k ? "on" : ""} onClick={() => setShow(k)}>{l}</button>
            ))}
          </div>
        )}
      </div>
      <p className="muted small">Loans are tracked here only. They are not counted as income or expenses.</p>

      {loans.length === 0 ? (
        <div className="empty">No employee loans yet. Tap “Give a loan” when you lend money to an employee.</div>
      ) : list.length === 0 ? (
        <div className="empty">{show === "open" ? "Every loan has been paid back." : "No loans here yet."}</div>
      ) : (
        <ul className="loan-list">
          {list.map((l) => {
            const paid = paidOf(l), left = leftOf(l);
            const pct = l.amount > 0 ? Math.min(100, (paid / l.amount) * 100) : 0;
            const isOpen = openId === l.id;
            return (
              <li key={l.id} className="loan">
                <div className="loan-top">
                  <div className="grow" onClick={() => setOpenId(isOpen ? null : l.id)}>
                    <b>{l.employee} {left === 0 ? <span className="pill good">Paid back</span> : <span className="pill owed">{fmtC(left, settings)} left</span>}</b>
                    <span className="muted small">Loan of {fmtC(l.amount, settings)} on {fmtD(l.date, settings)}{l.notes ? ` · ${l.notes}` : ""}</span>
                  </div>
                  <button className="icon-btn" onClick={() => setLoanForm(l)} aria-label="Edit loan"><Icon name="edit" size={17} /></button>
                  <button className="icon-btn danger" onClick={() => removeLoan(l)} aria-label="Delete loan"><Icon name="trash" size={17} /></button>
                </div>
                <div className="progress-bar"><div style={{ width: `${pct}%` }} /></div>
                <div className="loan-meta small">
                  <span>Paid back <b className="income">{fmtC(paid, settings)}</b></span>
                  <span>Left <b className={left > 0 ? "owed-text" : ""}>{fmtC(left, settings)}</b></span>
                  <span className="grow" />
                  {left > 0 && <button className="btn sm sell" onClick={() => setPayForm({ loan: l })}><Icon name="plus" size={15} /> Add repayment</button>}
                  <button className="link" onClick={() => setOpenId(isOpen ? null : l.id)}>{isOpen ? "Hide" : "Show"} repayments ({l.payments.length})</button>
                </div>
                {isOpen && (
                  l.payments.length === 0 ? <div className="muted small loan-none">No repayments yet.</div> : (
                    <ul className="oil-list">
                      {l.payments.map((p) => (
                        <li key={p.id}>
                          <div className="grow">
                            <b className="income">{fmtC(p.amount, settings)}</b>
                            <span className="muted small">{fmtD(p.date, settings)}{p.notes ? ` · ${p.notes}` : ""}</span>
                          </div>
                          <button className="icon-btn" onClick={() => setPayForm({ loan: l, pay: p })} aria-label="Edit repayment"><Icon name="edit" size={17} /></button>
                          <button className="icon-btn danger" onClick={() => removePay(l, p)} aria-label="Delete repayment"><Icon name="trash" size={17} /></button>
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}

      {loanForm && <LoanForm rec={loanForm} names={names} settings={settings} onClose={() => setLoanForm(null)} onDone={async () => { setLoanForm(null); await reload(); }} />}
      {payForm && <PayForm loan={payForm.loan} rec={payForm.pay} settings={settings} onClose={() => setPayForm(null)} onDone={async () => { setPayForm(null); await reload(); }} />}
    </div>
  );
}

function LoanForm({ rec, names, settings, onClose, onDone }) {
  const editing = !!rec.id;
  const [f, setF] = useState({ employee: rec.employee || "", amount: rec.amount ?? "", date: rec.date || todayISO(), notes: rec.notes || "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      const body = { ...f, amount: Number(f.amount) };
      if (editing) await api.put(`/api/loans/${rec.id}`, body); else await api.post("/api/loans", body);
      await onDone();
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={editing ? "Edit loan" : "Give a loan to an employee"} onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <Inp label="Employee name" value={f.employee} onChange={set("employee")} required autoFocus={!editing} list="loan-employees" placeholder="Who took the loan?" />
        <datalist id="loan-employees">{names.map((n) => <option key={n} value={n} />)}</datalist>
        <div className="grid2">
          <Inp label={`Loan amount (${settings.currency})`} type="number" inputMode="decimal" step="0.01" min="0.01" value={f.amount} onChange={set("amount")} required placeholder="0.00" />
          <Inp label="Date given" type="date" value={f.date} onChange={set("date")} required />
        </div>
        <Inp label="Notes (optional)" value={f.notes} onChange={set("notes")} placeholder="Reason, how it will be paid back..." />
        {error && <div className="alert">{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? "Saving..." : editing ? "Save changes" : "Save loan"}</button>
      </form>
    </Modal>
  );
}

function PayForm({ loan, rec, settings, onClose, onDone }) {
  const editing = !!rec?.id;
  const left = round(leftOf(loan) + (editing ? Number(rec.amount) : 0));
  const [f, setF] = useState({ amount: rec?.amount ?? "", date: rec?.date || todayISO(), notes: rec?.notes || "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const amount = Number(f.amount);
    if (amount > left) return setError(`That is more than what is left on this loan (${fmtC(left, settings)}).`);
    setBusy(true);
    try {
      const body = { ...f, amount };
      if (editing) await api.put(`/api/loans/${loan.id}/payments/${rec.id}`, body); else await api.post(`/api/loans/${loan.id}/payments`, body);
      await onDone();
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={`${editing ? "Edit" : "Add"} repayment · ${loan.employee}`} onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <div className="note">Left to pay back on this loan: <b>{fmtC(left, settings)}</b></div>
        <div className="grid2">
          <Inp label={`Amount paid back (${settings.currency})`} type="number" inputMode="decimal" step="0.01" min="0.01" value={f.amount} onChange={set("amount")} required placeholder="0.00" autoFocus={!editing} />
          <Inp label="Date" type="date" value={f.date} onChange={set("date")} required />
        </div>
        {!editing && <button type="button" className="chip" onClick={() => setF({ ...f, amount: left })}>Paid back in full ({fmtC(left, settings)})</button>}
        <Inp label="Notes (optional)" value={f.notes} onChange={set("notes")} placeholder="Cash, deducted from salary..." />
        {error && <div className="alert">{error}</div>}
        <button className="btn primary block" disabled={busy}>{busy ? "Saving..." : editing ? "Save changes" : "Save repayment"}</button>
      </form>
    </Modal>
  );
}
