import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const MAX_RECOVERY_ATTEMPTS = 8;
const RETRY_MESSAGE_TYPE = "copilot-payload-recovery";

export default function (pi: ExtensionAPI) {
  let droppedImages = 0;
  let recoveryPending = false;
  let recoveryAttempts = 0;
  let lastPayloadBytes = 0;

  const isCopilot = (ctx: { model?: { provider?: string } }) => ctx.model?.provider === "github-copilot";

  pi.on("before_provider_request", (event, ctx) => {
    if (!isCopilot(ctx)) return;
    try {
      lastPayloadBytes = Buffer.byteLength(JSON.stringify(event.payload), "utf8");
    } catch {
      lastPayloadBytes = 0;
    }
  });

  pi.on("after_provider_response", (event, ctx) => {
    if (!isCopilot(ctx)) return;
    if (event.status === 413) {
      recoveryPending = true;
      return;
    }
    if (event.status >= 200 && event.status < 300) {
      droppedImages = 0;
      recoveryAttempts = 0;
      recoveryPending = false;
    }
  });

  pi.on("context", (event, ctx) => {
    if (!isCopilot(ctx) || droppedImages <= 0) return;

    let remainingToDrop = droppedImages;
    let removed = 0;
    const messages = event.messages.map((message) => {
      if (remainingToDrop <= 0 || !Array.isArray((message as { content?: unknown }).content)) return message;
      const content = (message as { content: unknown[] }).content;
      const nextContent: unknown[] = [];
      for (const part of content) {
        if (remainingToDrop > 0 && part && typeof part === "object" && (part as { type?: string }).type === "image") {
          remainingToDrop--;
          removed++;
          continue;
        }
        nextContent.push(part);
      }
      return nextContent.length === content.length ? message : { ...message, content: nextContent };
    });

    if (removed > 0) {
      ctx.ui.setStatus("copilot-payload", `413 recovery: omitted ${droppedImages} old image${droppedImages === 1 ? "" : "s"}`);
      return { messages };
    }

    // The current transcript contains no more images that can be trimmed.
    droppedImages = 0;
  });

  pi.on("agent_settled", (event, ctx) => {
    if (!recoveryPending || !isCopilot(ctx) || event.aborted) return;
    recoveryPending = false;

    if (recoveryAttempts >= MAX_RECOVERY_ATTEMPTS) {
      ctx.ui.notify("Copilot still rejects the request after removing up to 8 historical images. Start a new session or reduce the attachments.", "warning");
      ctx.ui.setStatus("copilot-payload", undefined);
      droppedImages = 0;
      return;
    }

    // Only retry if there is an image to remove from the next request context.
    const context = ctx.sessionManager.getEntries();
    const hasImages = context.some((entry) => {
      const message = (entry as { message?: { content?: unknown } }).message;
      return Array.isArray(message?.content) && message.content.some((part) => part && typeof part === "object" && (part as { type?: string }).type === "image");
    });
    if (!hasImages) {
      ctx.ui.notify("Copilot returned HTTP 413, but this session has no historical images to remove. Request size: " + (lastPayloadBytes ? `${(lastPayloadBytes / 1024 / 1024).toFixed(2)} MiB` : "unknown"), "warning");
      return;
    }

    droppedImages++;
    recoveryAttempts++;
    const size = lastPayloadBytes ? `${(lastPayloadBytes / 1024 / 1024).toFixed(2)} MiB` : "unknown size";
    pi.sendMessage({
      customType: RETRY_MESSAGE_TYPE,
      content: `The previous GitHub Copilot request was rejected with HTTP 413 (${size}). Retry once with ${droppedImages} oldest image attachment${droppedImages === 1 ? "" : "s"} omitted from the request context. Continue the user's original task; do not ask them to repeat it.`,
      display: false,
    }, { triggerTurn: true, deliverAs: "followUp" });
  });

  pi.on("session_start", () => {
    droppedImages = 0;
    recoveryPending = false;
    recoveryAttempts = 0;
    lastPayloadBytes = 0;
  });
}
