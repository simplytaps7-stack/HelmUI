// @ts-nocheck
import { CopilotKit } from "@copilotkit/react-core";
import { CopilotPopup } from "@copilotkit/react-ui";
import "@copilotkit/react-ui/styles.css";
import { useAgentBridge } from "./copilot";

function Bridge() {
  useAgentBridge();
  return null;
}

/** Loaded lazily by Root once the CopilotKit runtime is reachable. */
export default function CopilotLayer({ runtimeUrl }: { runtimeUrl: string }) {
  return (
    <CopilotKit runtimeUrl={runtimeUrl} showDevConsole={false} enableInspector={false}>
      <Bridge />
      <CopilotPopup
        instructions="You are Helm's Copilot assistant. For data checks use list_checks/run_check; for review work use list_findings/update_finding; for documents use build_document; to explain what Helm did use explain_last_run; for what needs attention use get_alerts. For actions that should appear in the main Helm chat timeline (browser/desktop sessions, generative UI cards, approvals, task runs), call ask_helm or open_browser_session/render_generative_ui so they execute through the same persisted /v1/chat/runs SSE backend path. Do not claim external actions are done without backend approval. Keep responses concise."
        labels={{ title: "Helm Copilot", initial: "Ask me to run a check, review findings, build a report, explain what Helm just did, or work in main chat." }}
      />
    </CopilotKit>
  );
}

