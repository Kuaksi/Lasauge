import { vi } from "vitest";
// `server-only` throws outside a React Server environment; it's a no-op in unit tests.
vi.mock("server-only", () => ({}));
