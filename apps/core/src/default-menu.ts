import type { MenuItem } from "../../../packages/shared/types.js";

export const DEFAULT_MENU: readonly MenuItem[] = [
  {
    id: "coke_350",
    name: "Coca-Cola 350ml",
    price: 60,
    store_id: "vendor_a",
    aliases: ["콜라", "coke", "코카콜라", "coca-cola"],
  },
  {
    id: "water",
    name: "Water Bottle",
    price: 30,
    store_id: "vendor_a",
    aliases: ["물", "생수", "water", "bottle water"],
  },
  {
    id: "sprite_350",
    name: "Sprite 350ml",
    price: 60,
    store_id: "vendor_a",
    aliases: ["스프라이트", "sprite", "사이다"],
  },
  {
    id: "samosa",
    name: "Samosa",
    price: 40,
    store_id: "vendor_b",
    aliases: ["사모사", "samosa"],
  },
  {
    id: "chicken_biryani",
    name: "Chicken Biryani",
    price: 220,
    store_id: "vendor_b",
    aliases: ["치킨 비리야니", "비리야니", "chicken biryani", "biryani"],
  },
  {
    id: "veg_burger",
    name: "Veg Burger",
    price: 120,
    store_id: "vendor_c",
    aliases: ["버거", "veg burger", "burger"],
  },
  {
    id: "nachos",
    name: "Nachos",
    price: 90,
    store_id: "vendor_c",
    aliases: ["나초", "nacho", "nachos"],
  },
  {
    id: "popcorn_salted",
    name: "Salted Popcorn",
    price: 100,
    store_id: "vendor_c",
    aliases: ["팝콘", "소금 팝콘", "popcorn", "salted popcorn"],
  },
] as const;
