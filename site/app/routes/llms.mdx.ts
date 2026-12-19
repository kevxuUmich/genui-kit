import { docsLlms } from "@/lib/source";
import type { Route } from "./+types/llms.mdx";

export const loader = async ({ params }: Route.LoaderArgs) => (await docsLlms.serve(`/${params["*"]}`)) ?? new Response(null, { status: 404 });
