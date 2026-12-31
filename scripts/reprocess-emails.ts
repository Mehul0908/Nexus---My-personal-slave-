import { loadConfig } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { createLogger, closeLogger } from "../src/utils/logger.js";

const config = loadConfig();
createLogger({ logDir: config.logDir, level: config.logLevel, pretty: false });
const db = openDatabase(config.databasePath);
db.exec("DELETE FROM processed_emails");
console.log("Cleared processed email markers so the next poll can reclassify messages.");
closeDatabase();
closeLogger();
