import { DurableObject } from "cloudflare:workers";

export const DAILY_LIMITS = { bulletins: 120, characters: 100_000, requests: 200 } as const;
export type Spend = keyof typeof DAILY_LIMITS;

/** One counter for the whole service, so the credits cannot be drained in a day. */
export class DailyBudget extends DurableObject {
	/** Records the spend and returns true, or returns false if it would pass the cap. */
	async spend(kind: Spend, amount: number): Promise<boolean> {
		const day = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10); // IST
		const stored = await this.ctx.storage.get<{ day: string; used: number }>(kind);
		const used = (stored?.day === day ? stored.used : 0) + amount;
		if (used > DAILY_LIMITS[kind]) {
			return false;
		}
		await this.ctx.storage.put(kind, { day, used });
		return true;
	}
}
