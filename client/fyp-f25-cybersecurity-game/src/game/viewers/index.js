import EmailViewer from "./EmailViewer";
import WebPageViewer from "./WebPageViewer";
import SiemViewer from "./SiemViewer";
import AccessViewer from "./AccessViewer";

// Mission `kind` -> component that renders an item's `view`.
export const VIEWERS = {
  email: EmailViewer,
  webpage: WebPageViewer,
  siem: SiemViewer,
  access: AccessViewer,
};

// Plain-text description of what the player is looking at, for the AI assistant.
// It never includes the answer — only what is visible on screen.
export const describeItem = (kind, view) => {
  if (!view) return "";
  switch (kind) {
    case "email":
      return [`From: ${view.fromName} <${view.from}>`, `Subject: ${view.subject}`, `Body: ${view.body}`].join("\n");
    case "webpage":
      return [`Bank: ${view.bankName}`, `URL: ${view.url}`, `Connection: ${view.sslText}`, `Asks for: ${view.fields.join(", ")}`, view.notice ? `Notice: ${view.notice}` : ""].filter(Boolean).join("\n");
    case "siem":
      return [`${view.type} (${view.severity}) at ${view.time}`, `Source ${view.source}, user ${view.user}`, view.summary, view.detail].join("\n");
    case "access":
      return [`${view.requester}, ${view.role}`, `Wants: ${view.record} for ${view.patient}`, `Reason: ${view.reason}`, `From ${view.source}, auth: ${view.auth}`].join("\n");
    default:
      return "";
  }
};
