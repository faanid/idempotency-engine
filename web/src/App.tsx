import { useCallback, useEffect, useMemo, useState } from "react";
import { checkApiHealth, createPayment, type ApiResponse, type PaymentPayload } from "./api";

type AttemptKind = "created" | "replayed" | "conflict" | "failed" | "lost";

interface RequestAttempt {
  id: string;
  key: string;
  label: string;
  kind: AttemptKind;
  status: number | null;
  duration: number;
  paymentId: string | null;
  message: string;
  createdAt: string;
}

function createKey(): string {
  return `demo-${crypto.randomUUID()}`;
}

function classify(response: ApiResponse): AttemptKind {
  if (response.status === 409) return "conflict";
  if (response.status >= 200 && response.status < 300) {
    return response.replayed ? "replayed" : "created";
  }
  return "failed";
}

export default function App() {
  const [amount, setAmount] = useState("2500");
  const [currency, setCurrency] = useState("USD");
  const [key, setKey] = useState(createKey);
  const [history, setHistory] = useState<RequestAttempt[]>([]);
  const [apiReady, setApiReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("Choose a scenario to see how the API handles repeated requests.");

  const payload = useMemo<PaymentPayload>(() => ({
    amount: Number(amount),
    currency
  }), [amount, currency]);

  const refreshHealth = useCallback(async () => {
    setApiReady(await checkApiHealth());
  }, []);

  useEffect(() => {
    void refreshHealth();
    const interval = window.setInterval(() => void refreshHealth(), 10000);
    return () => window.clearInterval(interval);
  }, [refreshHealth]);

  const runAttempt = useCallback(async (
    requestKey: string,
    requestPayload: PaymentPayload,
    label: string,
    hideResponse = false
  ): Promise<RequestAttempt> => {
    const startedAt = performance.now();
    const createdAt = new Date().toISOString();

    try {
      const response = await createPayment(requestKey, requestPayload);
      const duration = Math.round(performance.now() - startedAt);

      if (hideResponse) {
        return {
          id: crypto.randomUUID(),
          key: requestKey,
          label,
          kind: "lost",
          status: null,
          duration,
          paymentId: null,
          message: "The server processed the request, but its response was discarded.",
          createdAt
        };
      }

      const body = response.body as { id?: string; error?: { message?: string } } | null;

      return {
        id: crypto.randomUUID(),
        key: requestKey,
        label,
        kind: classify(response),
        status: response.status,
        duration,
        paymentId: body?.id ?? null,
        message: body?.error?.message ?? (response.replayed ? "Stored response replayed." : "Payment request processed."),
        createdAt
      };
    } catch (error) {
      return {
        id: crypto.randomUUID(),
        key: requestKey,
        label,
        kind: "failed",
        status: null,
        duration: Math.round(performance.now() - startedAt),
        paymentId: null,
        message: error instanceof Error ? error.message : "Network request failed.",
        createdAt
      };
    }
  }, []);

  const addAttempts = useCallback((attempts: RequestAttempt[]) => {
    setHistory((current) => [...attempts, ...current].slice(0, 100));
  }, []);

  const runSingle = async () => {
    if (busy) return;
    setBusy(true);
    setNotice("Sending request to the API…");
    const result = await runAttempt(key, payload, "Single request");
    addAttempts([result]);
    setNotice(result.kind === "failed" ? "The request failed. Check the API connection." : "Request completed. Inspect the response and request history.");
    setBusy(false);
  };

  const runDoubleClick = async () => {
    if (busy) return;
    setBusy(true);
    setNotice("Two requests are being sent concurrently with the same key and payload…");
    const results = await Promise.all([
      runAttempt(key, payload, "Concurrent request A"),
      runAttempt(key, payload, "Concurrent request B")
    ]);
    addAttempts(results);
    setNotice("Both requests completed. One should create the payment; the other should replay the stored result.");
    setBusy(false);
  };

  const runRetry = async () => {
    if (busy) return;
    setBusy(true);
    setNotice("Retrying with the exact same idempotency key and payload…");
    const result = await runAttempt(key, payload, "Manual retry");
    addAttempts([result]);
    setNotice(result.kind === "replayed" ? "Replay confirmed: the API returned the original payment." : "Retry completed. Review the response classification.");
    setBusy(false);
  };

  const runLostResponse = async () => {
    if (busy) return;
    setBusy(true);
    setNotice("The API will process the payment, but the simulator will discard the response…");
    const result = await runAttempt(key, payload, "Initial response lost", true);
    addAttempts([result]);
    setNotice("The response was discarded after the server processed the request. Retry with the same key to recover the original result.");
    setBusy(false);
  };

  const runConflict = async () => {
    if (busy) return;
    setBusy(true);
    const changedPayload = { ...payload, amount: payload.amount + 100 };
    setNotice("Sending the original payload, then reusing its key with a different amount…");
    const first = await runAttempt(key, payload, "Original payload");
    const second = await runAttempt(key, changedPayload, "Changed payload");
    addAttempts([second, first]);
    setNotice("The second request should be rejected with 409 Conflict because its payload differs.");
    setBusy(false);
  };

  const runConcurrentBatch = async () => {
    if (busy) return;
    setBusy(true);
    setNotice("Sending 10 concurrent requests with one shared idempotency key…");
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        runAttempt(key, payload, `Concurrent request ${index + 1}`)
      )
    );
    addAttempts(results);
    setNotice("Batch finished. All successful responses should reference one payment ID.");
    setBusy(false);
  };

  const metrics = useMemo(() => ({
    total: history.length,
    created: history.filter((item) => item.kind === "created").length,
    replayed: history.filter((item) => item.kind === "replayed").length,
    conflicts: history.filter((item) => item.kind === "conflict").length
  }), [history]);

  const latestPayment = history.find((item) => item.paymentId)?.paymentId ?? "—";

  const resetScenario = () => {
    setKey(createKey());
    setNotice("A fresh idempotency key is ready. Start a new scenario.");
  };

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Idempotency Engine home">
          <span className="brand-mark">I</span>
          <span><strong>idempotency</strong><small>ENGINE / LAB</small></span>
        </a>
        <div className="side-label">WORKSPACE</div>
        <a className="nav-item active" href="#playground"><span className="nav-icon">⌘</span> Playground</a>
        <a className="nav-item" href="#request-log"><span className="nav-icon">≋</span> Request log</a>
        <div className="side-bottom">
          <div className="side-label">SYSTEM</div>
          <div className="system-card">
            <span className={apiReady ? "status-dot online" : "status-dot offline"} />
            <div><strong>{apiReady ? "API connected" : apiReady === false ? "API unavailable" : "Checking API"}</strong><small>PostgreSQL-backed service</small></div>
          </div>
          <div className="sidebar-footer">LOCAL ENVIRONMENT <span>v0.1.0</span></div>
        </div>
      </aside>

      <section className="main-content" id="playground">
        <header className="topbar">
          <div className="breadcrumbs">Workspace <span>/</span> <strong>Playground</strong></div>
          <div className="topbar-right"><span className="environment-pill"><i /> DEVELOPMENT</span><button className="icon-button" onClick={() => void refreshHealth()} aria-label="Refresh API status">↻</button></div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div>
              <div className="eyebrow">INTERACTIVE API LAB <span>01 / 03</span></div>
              <h1>Idempotency Playground</h1>
              <p>Explore retries, duplicate prevention, and request replay — backed by real PostgreSQL transactions.</p>
            </div>
            <div className="heading-status"><span className={apiReady ? "status-dot online" : "status-dot offline"} />{apiReady ? "All systems operational" : "Waiting for API"}</div>
          </section>

          <section className="metrics-grid" aria-label="Session metrics">
            <Metric label="TOTAL REQUESTS" value={metrics.total} detail="This session" icon="↗" />
            <Metric label="PAYMENTS CREATED" value={metrics.created} detail="Unique operations" icon="＋" />
            <Metric label="REPLAYS" value={metrics.replayed} detail="Duplicate prevented" icon="⟳" />
            <Metric label="CONFLICTS" value={metrics.conflicts} detail="Payload mismatch" icon="!" />
          </section>

          <div className="workspace-grid">
            <section className="panel simulator-panel">
              <div className="panel-heading">
                <div><div className="eyebrow">REQUEST CONFIGURATION</div><h2>Payment simulator</h2></div>
                <span className="method-badge">POST</span>
              </div>

              <div className="endpoint"><span className="method-badge">POST</span><code>/payments</code><span className="endpoint-lock">↗</span></div>

              <label className="field-label" htmlFor="amount">AMOUNT <span>Minor currency units</span></label>
              <div className="input-wrap"><span className="input-prefix">$</span><input id="amount" type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>

              <label className="field-label" htmlFor="currency">CURRENCY</label>
              <select id="currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                <option value="USD">USD — US Dollar</option>
                <option value="EUR">EUR — Euro</option>
                <option value="GBP">GBP — Pound Sterling</option>
              </select>

              <div className="field-label key-label">IDEMPOTENCY KEY <button className="text-button" onClick={resetScenario}>Generate new key ↻</button></div>
              <div className="key-input"><span>⌘</span><input value={key} onChange={(event) => setKey(event.target.value)} aria-label="Idempotency key" /></div>
              <p className="field-hint">Keep the same key to simulate a retry. Generate a new one for a separate operation.</p>

              <div className="divider-line" />
              <div className="section-caption">RUN A SCENARIO</div>
              <div className="scenario-list">
                <ScenarioButton title="Send request" description="Create one payment with this key" icon="↗" onClick={() => void runSingle()} disabled={busy || !apiReady || !Number.isSafeInteger(payload.amount) || payload.amount <= 0 || !key.trim()} primary />
                <ScenarioButton title="Double click" description="Two simultaneous requests, same key" icon="⧉" onClick={() => void runDoubleClick()} disabled={busy || !apiReady} />
                <ScenarioButton title="Retry request" description="Repeat the previous operation" icon="⟳" onClick={() => void runRetry()} disabled={busy || !apiReady} />
                <ScenarioButton title="Lost response" description="Process payment, discard response, retry" icon="⌁" onClick={() => void runLostResponse()} disabled={busy || !apiReady} />
                <ScenarioButton title="Payload mismatch" description="Reuse key with a changed amount" icon="≠" onClick={() => void runConflict()} disabled={busy || !apiReady} />
                <ScenarioButton title="10 concurrent requests" description="Stress-test one key across 10 requests" icon="⋈" onClick={() => void runConcurrentBatch()} disabled={busy || !apiReady} />
              </div>
              <div className="notice" role="status"><span>i</span>{busy ? "Requests in progress…" : notice}</div>
            </section>

            <section className="right-column">
              <section className="panel flow-panel">
                <div className="panel-heading"><div><div className="eyebrow">HOW IT WORKS</div><h2>Request lifecycle</h2></div><span className="live-tag"><i /> LIVE</span></div>
                <div className="flow-steps">
                  <FlowStep number="01" title="Receive request" detail="Read Idempotency-Key + payload" state="done" />
                  <FlowStep number="02" title="Fingerprint payload" detail="Normalize and hash with SHA-256" state="done" />
                  <FlowStep number="03" title="Reserve key in PostgreSQL" detail="Unique constraint coordinates concurrent calls" state="active" />
                  <FlowStep number="04" title="Create or replay" detail="Commit once, return stored response" state="pending" />
                </div>
                <div className="flow-footnote"><span>↳</span> Payment + idempotency record commit atomically.</div>
              </section>

              <section className="panel outcome-panel">
                <div className="panel-heading"><div><div className="eyebrow">SESSION INSIGHT</div><h2>Request outcomes</h2></div></div>
                <div className="outcome-row"><span><i className="legend-dot created" />Created</span><strong>{metrics.created}</strong></div>
                <div className="outcome-row"><span><i className="legend-dot replayed" />Replayed</span><strong>{metrics.replayed}</strong></div>
                <div className="outcome-row"><span><i className="legend-dot conflict" />Conflict</span><strong>{metrics.conflicts}</strong></div>
                <div className="outcome-bar">
                  <span className="bar-created" style={{ width: `${metrics.total ? metrics.created / metrics.total * 100 : 0}%` }} />
                  <span className="bar-replayed" style={{ width: `${metrics.total ? metrics.replayed / metrics.total * 100 : 0}%` }} />
                  <span className="bar-conflict" style={{ width: `${metrics.total ? metrics.conflicts / metrics.total * 100 : 0}%` }} />
                </div>
                <div className="latest-id"><span>LATEST PAYMENT ID</span><code>{latestPayment}</code></div>
              </section>
            </section>
          </div>

          <section className="panel history-panel" id="request-log">
            <div className="panel-heading history-heading"><div><div className="eyebrow">OBSERVABILITY</div><h2>Request history <span className="count-pill">{history.length}</span></h2></div><button className="text-button" onClick={() => setHistory([])} disabled={history.length === 0}>Clear history</button></div>
            {history.length === 0 ? (
              <div className="empty-state"><span>⌁</span><strong>No requests yet</strong><p>Run a scenario to inspect the API responses and idempotency behavior.</p></div>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead><tr><th>REQUEST</th><th>IDEMPOTENCY KEY</th><th>RESULT</th><th>HTTP</th><th>LATENCY</th><th>TIME</th></tr></thead>
                  <tbody>
                    {history.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.label}</strong><small>{item.message}</small></td>
                        <td><code>{item.key.slice(0, 18)}{item.key.length > 18 ? "…" : ""}</code></td>
                        <td><ResultBadge kind={item.kind} /></td>
                        <td><span className="http-code">{item.status ?? "ERR"}</span></td>
                        <td>{item.duration} ms</td>
                        <td>{new Date(item.createdAt).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <footer className="page-footer"><span>BUILT TO EXPLORE RELIABLE REQUEST PROCESSING</span><span>EXPRESS <i /> POSTGRESQL <i /> REACT</span></footer>
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value, detail, icon }: { label: string; value: number; detail: string; icon: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><i>{icon}</i></div><strong>{value.toString().padStart(2, "0")}</strong><small>{detail}</small></article>;
}

function ScenarioButton({ title, description, icon, onClick, disabled, primary = false }: { title: string; description: string; icon: string; onClick: () => void; disabled: boolean; primary?: boolean }) {
  return <button className={primary ? "scenario-button primary" : "scenario-button"} onClick={onClick} disabled={disabled}><span className="scenario-icon">{icon}</span><span className="scenario-copy"><strong>{title}</strong><small>{description}</small></span><span className="scenario-arrow">→</span></button>;
}

function FlowStep({ number, title, detail, state }: { number: string; title: string; detail: string; state: "done" | "active" | "pending" }) {
  return <div className={`flow-step ${state}`}><span className="step-number">{state === "done" ? "✓" : number}</span><div><strong>{title}</strong><small>{detail}</small></div><span className="step-state">{state === "done" ? "DONE" : state === "active" ? "ACTIVE" : "NEXT"}</span></div>;
}

function ResultBadge({ kind }: { kind: AttemptKind }) {
  const labels: Record<AttemptKind, string> = { created: "CREATED", replayed: "REPLAYED", conflict: "CONFLICT", failed: "FAILED", lost: "LOST" };
  return <span className={`result-badge ${kind}`}>{labels[kind]}</span>;
}
