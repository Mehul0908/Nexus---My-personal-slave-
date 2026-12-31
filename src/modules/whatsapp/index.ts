import type { AutomationModule } from "../types.js";
import { getLogger } from "../../utils/logger.js";

export const whatsappModule: AutomationModule = {
  id: "whatsapp",
  name: "WhatsApp",
  enabled: false,
  description:
    "Reserved for official WhatsApp Business/Cloud API integration. Unofficial account automation is intentionally unsupported.",
  async start() {
    getLogger().info("WhatsApp module is disabled until official credentials are configured");
  },
  async stop() {
    return;
  }
};
