import assert from "node:assert/strict";
import type { MenuItem } from "../../../packages/shared/types.js";
import { validateParsedOrder } from "./order-validation.js";

const menu: MenuItem[] = [
  { id: "drink-1", name: "Coca-Cola 350ml", price: 100, store_id: "store-1", aliases: ["coke"] }
];

const parsed = validateParsedOrder(
  {
    customer_phone: "+919876543210",
    seat: { raw: "A 1 1", section: "A", row: "1", seat_no: "1" },
    items: [
      { name: "coca-cola 350ML", quantity: 2, options: null, raw: "coke 2" },
      { name: "Biryani", quantity: 1, options: null, raw: "biryani" }
    ],
    parse_confidence: 0.95,
    needs_clarification: false,
    clarification_reason: null,
    raw_message: "A 1 1 coke 2 biryani"
  },
  menu
);

assert.deepEqual(parsed.items, [
  { name: "Coca-Cola 350ml", quantity: 2, options: null, raw: "coke 2" }
]);
assert.equal(parsed.needs_clarification, true);
assert.equal(parsed.parse_confidence, 0.5);
assert.match(parsed.clarification_reason ?? "", /Biryani/);

console.log("Order validation tests passed");
