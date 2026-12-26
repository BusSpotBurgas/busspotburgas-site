"use server";

import { getCurrentUser } from "./auth";
import { createSessionClient } from "./supabase/server";

/** „Оправено“ – маха грешката от списъка. Ако се случи пак, се връща сама. */
export async function clearErrorAction(hash: string): Promise<{ ok?: boolean }> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2" || !/^[0-9a-f]{32}$/.test(hash)) return {};
  const { error } = await (await createSessionClient()).rpc("clear_site_error", { p_hash: hash });
  return { ok: !error };
}
