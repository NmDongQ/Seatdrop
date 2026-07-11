export interface SeatPrefill {
  section?: string;
  row?: string;
  seat?: string;
}

function seatText(prefill: SeatPrefill): string {
  const pieces = [
    prefill.section ? `section ${prefill.section}` : "",
    prefill.row ? `row ${prefill.row}` : "",
    prefill.seat ? `seat ${prefill.seat}` : ""
  ].filter(Boolean);
  return pieces.length ? `${pieces.join(", ")} ` : "";
}

export function buildSmsBody(prefill: SeatPrefill): string {
  return `Order: ${seatText(prefill)}Please write menu and quantity.`;
}

export function buildSmsLinks(phone: string, body: string) {
  const encoded = encodeURIComponent(body);
  return {
    ios: `sms:${phone}&body=${encoded}`,
    android: `sms:${phone}?body=${encoded}`,
    generic: `sms:${phone};?&body=${encoded}`
  };
}

export function renderQrLanding(phone: string, prefill: SeatPrefill): string {
  const body = buildSmsBody(prefill);
  const links = buildSmsLinks(phone, body);
  const escapedBody = body.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Seatdrop SMS Order</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 0; padding: 32px; line-height: 1.4; }
      main { max-width: 560px; margin: 0 auto; }
      a { display: block; margin: 12px 0; padding: 14px 16px; border: 1px solid #111; border-radius: 8px; color: #111; text-decoration: none; }
      code { background: #f2f2f2; padding: 2px 4px; border-radius: 4px; }
    </style>
    <script>
      const ua = navigator.userAgent || "";
      const target = /iPad|iPhone|iPod/.test(ua) ? ${JSON.stringify(links.ios)} : ${JSON.stringify(links.android)};
      window.addEventListener("load", () => {
        document.getElementById("auto").href = target;
      });
    </script>
  </head>
  <body>
    <main>
      <h1>Order by SMS</h1>
      <p>Your message will be prefilled. Confirm the menu and send it.</p>
      <p><code>${escapedBody}</code></p>
      <a id="auto" href="${links.generic}">Open SMS app</a>
      <a href="${links.ios}">Open on iPhone</a>
      <a href="${links.android}">Open on Android</a>
    </main>
  </body>
</html>`;
}
