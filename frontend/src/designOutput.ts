import type { Profile } from "./domain";
// Native output options apply only to editable design tasks, never Monkey C.
export function designOutputParameters(p: Profile, schema?: unknown) {
  const mode = p.designOutput || "auto",
    host = new URL(p.url).hostname;
  const supported = p.modelParameters?.[p.model];
  if (mode === "compat") return {};
  if (mode === "schema") {
    if (!schema) return { response_format: { type: "json_object" } };
    // The public design schema has optional fields/conditional constraints. Do
    // not mislabel it as OpenAI's restricted all-required strict schema.
    return {
      response_format: {
        type: "json_schema",
        json_schema: { name: "gfc_design", strict: false, schema },
      },
      ...(host === "openrouter.ai"
        ? { provider: { require_parameters: true } }
        : {}),
    };
  }
  if (
    mode === "json" ||
    (host === "api.deepseek.com" &&
      /^(?:deepseek-(?:chat|reasoner|flash|v4-pro))$/.test(p.model)) ||
    supported?.includes("response_format")
  )
    return { response_format: { type: "json_object" } };
  return {};
}
