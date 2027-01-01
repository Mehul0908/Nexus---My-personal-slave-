export interface ApprovalCopy {
  title: string;
  description: string;
  actionSummary: string;
  why: string;
  ifApproved: string;
}

function asRecord(payload: unknown): Record<string, unknown> {
  return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function describeApproval(actionType: string, payload: unknown): ApprovalCopy {
  const data = asRecord(payload);
  if (actionType === "send_email") {
    const to = text(data.to) || "the recipient";
    const subject = text(data.subject) || "a drafted reply";
    return {
      title: `Send email to ${to}`,
      description: `NEXUS drafted "${subject}" for ${to}. This mail stays unsent until you approve it.`,
      actionSummary: `Reply draft: ${subject} → ${to}`,
      why: "Sending email leaves your mailbox, so NEXUS never sends it on its own.",
      ifApproved: "NEXUS will try to send this draft. If sending is still blocked in Settings, the draft stays saved and nothing is sent."
    };
  }
  if (actionType === "submit_application") {
    const url = text(data.url) || "the job form";
    return {
      title: "Submit job application",
      description: `A job form is filled and waiting at ${url}. Nothing is submitted until you approve it.`,
      actionSummary: `Application form: ${url}`,
      why: "Submitting an application is an external action, so NEXUS asks you first.",
      ifApproved: "NEXUS will try to submit the form. If job submit is still blocked in Settings, the preview stays saved and nothing is submitted."
    };
  }
  if (actionType === "calendar_create") {
    const title = text(data.title) || "a calendar event";
    return {
      title: `Create calendar event: ${title}`,
      description: `NEXUS wants to add "${title}" to your calendar.`,
      actionSummary: title,
      why: "Calendar changes are saved only after you confirm them.",
      ifApproved: "The event is created locally after approval."
    };
  }
  return {
    title: `Review ${actionType.replace(/_/g, " ")}`,
    description: "This action is blocked until you approve it.",
    actionSummary: actionType,
    why: "NEXUS asks before any action that can change important data or leave this machine.",
    ifApproved: "The action runs only after you approve it."
  };
}

export function isGenericApprovalText(value: string | null | undefined): boolean {
  if (!value) return true;
  return /requires your explicit approval|waiting for your decision|for [0-9a-f-]{8,}/i.test(value);
}
