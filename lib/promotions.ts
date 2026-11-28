import { randomUUID } from "node:crypto";
import { db, type Sql } from "./db";
import type { PromotionSettings } from "./commerce";
import { validatePromotions } from "./catalog-policy";
import { StoreError } from "./store-errors";

export async function getPromotionSettings(sql?: Sql, lock = false): Promise<PromotionSettings> {
  const database = sql || await db();
  const { rows } = await database.query<{ value: string }>(`SELECT value FROM settings WHERE name = 'promotion_settings' ${lock ? "FOR SHARE" : ""}`);
  if (!rows.length) return { siteDiscountPercent: 0, categoryDiscounts: {} };
  return validatePromotions(JSON.parse(rows[0].value));
}

export async function savePromotionSettings(input: unknown) {
  let settings: PromotionSettings;
  try { settings = validatePromotions(input); }
  catch (error) { throw new StoreError(error instanceof Error ? error.message : "Enter valid discount settings."); }
  return (await db()).transaction(async (sql) => {
    await sql.query("UPDATE settings SET value = $1 WHERE name = 'promotion_settings'", [JSON.stringify(settings)]);
    await sql.query("INSERT INTO audit_log(id, action, subject_id, summary) VALUES ($1, $2, $3, $4)",
      [randomUUID(), "discounts_updated", randomUUID(), JSON.stringify(settings)]);
    return settings;
  });
}
