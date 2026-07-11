export function renderDemoPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Seatdrop SMS Demo</title>
  <style>
    :root { color-scheme: light; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    body { margin: 0; background: #f7f7f4; color: #20211f; }
    main { max-width: 1080px; margin: 0 auto; padding: 32px 20px 48px; display: grid; gap: 20px; }
    header { display: flex; justify-content: space-between; gap: 16px; align-items: end; border-bottom: 1px solid #d8d8d0; padding-bottom: 18px; }
    h1 { margin: 0; font-size: 28px; font-weight: 700; }
    p { margin: 6px 0 0; color: #64655f; }
    section { background: #ffffff; border: 1px solid #ddddd6; border-radius: 8px; padding: 18px; }
    form { display: grid; gap: 14px; }
    label { display: grid; gap: 6px; font-size: 13px; font-weight: 650; color: #343530; }
    input, textarea { width: 100%; box-sizing: border-box; border: 1px solid #c9c9c1; border-radius: 6px; padding: 10px 12px; font: inherit; background: #fff; color: #20211f; }
    textarea { min-height: 96px; resize: vertical; }
    button { width: fit-content; border: 0; border-radius: 6px; padding: 10px 14px; background: #126a5a; color: white; font: inherit; font-weight: 700; cursor: pointer; }
    button.secondary { background: #ecece6; color: #20211f; }
    .grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
    pre { margin: 0; white-space: pre-wrap; word-break: break-word; background: #20211f; color: #f5f5ef; padding: 14px; border-radius: 6px; min-height: 220px; overflow: auto; }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; }
    @media (max-width: 760px) { header, .grid { grid-template-columns: 1fr; display: grid; } }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>Seatdrop SMS Demo</h1>
        <p>Simulate an inbound SMS and inspect the parsed order.</p>
      </div>
      <button class="secondary" id="refresh" type="button">Refresh orders</button>
    </header>
    <div class="grid">
      <section>
        <form id="sms-form">
          <label>
            Sender phone
            <input name="from" value="+821012345678" />
          </label>
          <label>
            SMS body
            <textarea name="text">A구역 12열 34번 콜라 두개랑 사모사 1개</textarea>
          </label>
          <label>
            Webhook secret
            <input name="secret" placeholder="Required only when WEBHOOK_SECRET is set" />
          </label>
          <div class="actions">
            <button type="submit">Parse SMS</button>
          </div>
        </form>
      </section>
      <section>
        <pre id="result">Submit a message to see the LLM parsing result.</pre>
      </section>
    </div>
    <section>
      <pre id="orders">No orders loaded.</pre>
    </section>
  </main>
  <script>
    const result = document.querySelector("#result");
    const orders = document.querySelector("#orders");
    const form = document.querySelector("#sms-form");

    async function refreshOrders() {
      const response = await fetch("/api/orders");
      orders.textContent = JSON.stringify(await response.json(), null, 2);
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const secret = String(data.get("secret") || "");
      const response = await fetch("/webhooks/sms", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(secret ? { "x-seatdrop-secret": secret } : {})
        },
        body: JSON.stringify({
          from: String(data.get("from") || ""),
          text: String(data.get("text") || "")
        })
      });
      result.textContent = JSON.stringify(await response.json(), null, 2);
      await refreshOrders();
    });

    document.querySelector("#refresh").addEventListener("click", refreshOrders);
    refreshOrders().catch((error) => {
      orders.textContent = String(error);
    });
  </script>
</body>
</html>`;
}
