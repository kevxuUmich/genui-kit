import { config } from "zod";

if (import.meta.env.MODE === "static") config({ jitless: true });
