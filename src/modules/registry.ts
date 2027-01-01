import type { AutomationModule } from "./types.js";
import { whatsappModule } from "./whatsapp/index.js";
import { jobsModule } from "./jobs/index.js";
import { productivityModule } from "./productivity/index.js";
import { growthModule } from "./growth/index.js";

export function getFutureModules(): AutomationModule[] {
  return [whatsappModule, jobsModule, productivityModule, growthModule];
}
