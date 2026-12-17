import type { Account } from "../../core";
import type { Bindings, Ctx } from "../bindings";
import { logFailure } from "../errors";

export async function accountOf(bindings: Bindings, action: string, ctx: Ctx): Promise<Account | null> {
  if (!bindings.account) return null;
  try {
    return await bindings.account(action, ctx);
  } catch (error) {
    if (error instanceof Response) throw error;
    logFailure(`the account binding for ${action}`, error);
    return null;
  }
}
