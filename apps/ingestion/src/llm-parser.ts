import { readFile } from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import type { MenuItem, ParsedOrderPayload } from "../../../packages/shared/types.js";
import { fallbackParseOrder } from "./fallback-parser.js";
import { extractJsonObject, validateParsedOrder } from "./order-validation.js";

export interface ParseOrderInput {
  customerPhone: string;
  text: string;
  menu: MenuItem[];
}

export interface ParserOptions {
  apiKey?: string;
  model: string;
  promptPath: string;
}

function buildUserPrompt(input: ParseOrderInput): string {
  return JSON.stringify(
    {
      customer_phone: input.customerPhone,
      raw_message: input.text,
      menu_catalog: input.menu
    },
    null,
    2
  );
}

function textFromAnthropicContent(content: Anthropic.Messages.Message["content"]): string {
  return content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("")
    .trim();
}

export class OrderParser {
  private readonly client?: Anthropic;

  constructor(private readonly options: ParserOptions) {
    if (options.apiKey) {
      this.client = new Anthropic({ apiKey: options.apiKey });
    }
  }

  async parse(input: ParseOrderInput): Promise<ParsedOrderPayload> {
    if (!this.client) {
      return fallbackParseOrder(input.customerPhone, input.text, input.menu);
    }

    const system = await readFile(this.options.promptPath, "utf8");
    let lastError: Error | undefined;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await this.client.messages.create({
          model: this.options.model,
          max_tokens: 900,
          temperature: 0,
          system,
          messages: [
            {
              role: "user",
              content: buildUserPrompt(input)
            }
          ]
        });
        const parsed = extractJsonObject(textFromAnthropicContent(response.content));
        return validateParsedOrder(parsed, input.menu);
      } catch (error) {
        lastError = error as Error;
      }
    }

    const fallback = fallbackParseOrder(input.customerPhone, input.text, input.menu);
    return {
      ...fallback,
      parse_confidence: Math.min(fallback.parse_confidence, 0.25),
      needs_clarification: true,
      clarification_reason: `Claude parsing failed; fallback parser used. ${lastError?.message ?? ""}`.trim()
    };
  }
}
