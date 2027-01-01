import { deepseek } from "@ai-sdk/deepseek";

// "deepseek-flash" always points to the latest Flash version.
export const model = deepseek(process.env.DEEPSEEK_MODEL || "deepseek-flash");
