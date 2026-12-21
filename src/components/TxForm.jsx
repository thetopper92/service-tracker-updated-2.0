import { useState } from "react";
import Modal from "./Modal";
import Inp from "./Inp";
import { fmtC, todayISO } from "../formatters";

const round = (n) => Math.round(n * 100) / 100;

export default function TxForm({ tx, defaultType = "income", categories, settings, onSave, onClose }) {
  const editing = !!tx?.id;
  const [type, setType] = useState(tx?.type || defaultType);
  const catsFor = (t) => categories.filter((c) => c.type === t).map((c) => c.name);
  const [f, setF] = useState({
    amount: tx?.amount ?? "",
    category: tx?.category || catsFor(tx?.type || defaultType)[0] || "",
    date: tx?.date || todayISO(),
    description: tx?.description || "",
  });
  // How the income was paid: "paid" = all given to me, "split" = part given / part not, "unpaid" = nothing given yet
  const [pay, setPay] = useState(tx?.unpaid ? "unpaid" : "paid");
  const [given, setGiven] = useState("");
  const unpaid = pay === "unpaid";
  const split = type === "income" && pay === "split";
  const total = Number(f.amount) || 0;
  const givenNum = Number(given) || 0;
  const notGiven = round(total - givenNum);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const switchType = (t) => {
    setType(t);
    const list = catsFor(t);
    if (!list.includes(f.category)) setF({ ...f, category: list[0] || "" });
  };

  const options = catsFor(type);
  if (f.category && !options.includes(f.category)) options.unshift(f.category);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!f.category) return setError("Add a category for this type first (More tab).");
    if (split && !(givenNum > 0 && givenNum < total)) {
      return setError("For a split payment, the amount given to you must be more than 0 and less than the total.");
    }
    setBusy(true);
    try {
      if (split) {
        // Saved as two entries: the part given to me, and the part still owed (shown under "Money owed to me")
        const note = `split payment of ${fmtC(total, settings)}`;
        const desc = f.description ? `${f.description} (${note})` : `Part of a ${note}`;
        await onSave({ ...f, type, amount: round(givenNum), unpaid: false, description: desc }, tx?.id);
        await onSave({ ...f, type, amount: notGiven, unpaid: true, description: desc });
      } else {
        await onSave({ ...f, type, amount: Number(f.amount), unpaid: type === "income" && unpaid }, tx?.id);
      }
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const accent = type === "income" ? "var(--green)" : "var(--red)";
  return (
    <Modal title={`${editing ? "Edit" : "Add"} ${type === "income" ? "Income" : "Expense"}`} onClose={onClose} accent={accent}>
      <form onSubmit={submit} className="stack">
        <div className="seg">
          <button type="button" className={type === "income" ? "on income" : ""} onClick={() => switchType("income")}>Income</button>
          <button type="button" className={type === "expense" ? "on expense" : ""} onClick={() => switchType("expense")}>Expense</button>
        </div>
        <label className="field">
          <span className="field-label">{split ? "Total amount" : "Amount"}</span>
          <div className="amount-wrap">
            <span>{settings.currency}</span>
            <input className="input amount" type="number" inputMode="decimal" step="0.01" min="0.01" value={f.amount} onChange={set("amount")} required placeholder="0.00" autoFocus={!editing} />
          </div>
        </label>
        <div className="grid2">
          <Inp label="Category" value={f.category} onChange={set("category")} options={options.length ? options : [""]} />
          <Inp label="Date" type="date" value={f.date} onChange={set("date")} required />
        </div>
        {type === "income" && (
          <div className="field">
            <span className="field-label">Payment</span>
            <div className="seg pay-seg">
              <button type="button" className={pay === "paid" ? "on" : ""} onClick={() => setPay("paid")}>All given to me</button>
              <button type="button" className={pay === "split" ? "on" : ""} onClick={() => setPay("split")}>Split payment</button>
              <button type="button" className={pay === "unpaid" ? "on" : ""} onClick={() => setPay("unpaid")}>Not given yet</button>
            </div>
            {pay === "split" && (
              <div className="split-box">
                <div className="grid2">
                  <label className="field">
                    <span className="field-label">Given to me ({settings.currency})</span>
                    <input className="input" type="number" inputMode="decimal" step="0.01" min="0.01" value={given}
                      onChange={(e) => setGiven(e.target.value)} placeholder="0.00" required aria-label="Amount given to me" />
                  </label>
                  <label className="field">
                    <span className="field-label">Not given to me ({settings.currency})</span>
                    <input className="input" type="number" inputMode="decimal" step="0.01" min="0.01" value={given === "" || !total ? "" : notGiven}
                      onChange={(e) => setGiven(e.target.value === "" ? "" : String(round(total - Number(e.target.value))))} placeholder="0.00" aria-label="Amount not given to me" />
                  </label>
                </div>
                <small className="muted">
                  {total > 0 && givenNum > 0 && givenNum < total
                    ? <>Total {fmtC(total, settings)} = <b className="income">{fmtC(givenNum, settings)} given to me</b> + <b className="owed-text">{fmtC(notGiven, settings)} not given</b>. The part not given is tracked under “Money owed to me”.</>
                    : "Enter the total above, then how much was given to you. The rest is tracked under “Money owed to me” until you mark it received."}
                </small>
              </div>
            )}
            {pay === "unpaid" && <small className="muted">Still counted as sales. Tracked under “Money owed to me” until you mark it received.</small>}
          </div>
        )}
        <Inp label="Description" type="textarea" value={f.description} onChange={set("description")} placeholder="What was this for? (optional)" />
        {error && <div className="alert">{error}</div>}
        <button className="btn block" style={{ background: accent, color: "#fff" }} disabled={busy}>
          {busy ? "Saving..." : editing ? "Save changes" : "Save transaction"}
        </button>
      </form>
    </Modal>
  );
}
