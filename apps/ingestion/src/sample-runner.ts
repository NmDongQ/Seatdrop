import { CoreClient } from "./core-client.js";
import { getConfig } from "./config.js";
import { OrderParser } from "./llm-parser.js";

const samples = [
  ["+919876543210", "A구역 12열 34번 콜라 두개랑 사모사 1개"],
  ["+919876543211", "sec B row 3 seat 9 coke x2 no ice"],
  ["+919876543212", "सीट C 4 18 samosa 2"],
  ["+919876543213", "D구역 8열 20번 물 하나"],
  ["+919876543214", "row 2 seat 7 nachos pls"],
  ["+919876543215", "A 1 1 biryani 하나"],
  ["+919876543216", "section Z row 10 seat 4 veg burger 2"],
  ["+919876543217", "콜라만 주세요"],
  ["+919876543218", "F구역 5열 6번 coke, samosa, water"],
  ["+919876543219", "sec G row 7 seat 8 나초 3개"]
] as const;

const config = getConfig();
const core = new CoreClient(config.coreUrl, config.queueFile);
const parser = new OrderParser({
  apiKey: config.anthropicApiKey,
  model: config.anthropicModel,
  promptPath: "apps/ingestion/prompts/order-parser-system.md"
});

const menu = await core.fetchMenu();
for (const [phone, text] of samples) {
  const parsed = await parser.parse({ customerPhone: phone, text, menu });
  console.log(JSON.stringify(parsed));
}
