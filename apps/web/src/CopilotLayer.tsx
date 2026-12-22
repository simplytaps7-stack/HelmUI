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
    <CopilotKit runtimeUrl={runtimeUrl} showDevConsole={false} enableInspector={false}>{/* no agent name: the runtime registers only "default"; naming "helm" crashed the app (useAgent not found) */}
      <Bridge />
      <CopilotPopup
        instructions="You are Helm's Copilot assistant. For actions that should appear in the main Helm chat timeline (browser/desktop sessions, generative UI cards, approvals, task runs), call ask_helm or open_browser_session/render_generative_ui so they execute through the same persisted /v1/chat/runs SSE backend path. Do not claim external actions are done without backend approval. Keep responses concise."
        labels={{ title: "Helm Copilot", initial: "Ask me to open browser/desktop, render UI, or work in main chat." }}
      />
    </CopilotKit>
  );
}

