import { docsLlms } from "@/lib/source";

export const loader = async () => (await docsLlms.serve("/llms-full.txt")) ?? new Response(null, { status: 404 });
