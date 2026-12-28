import { DurableObject } from "cloudflare:workers";

/**
 * A full day at these limits costs roughly ₹190 in Sarvam credits, if talks end at three minutes
 * and phone calls at two.
 */
export const DAILY_LIMITS = {
	bulletins: 60,
	characters: 42_000,
	requests: 10,
	recordings: 20,
	photos: 10,
	clonedCharacters: 4000,
	talks: 4,
	todos: 10,
	/** Replies and calendar entries, one message at a time. */
	actions: 100,
	/** Lines from "Try to fool Tara". One Prism question each, the cheapest call there is. */
	checks: 100,
	/** Calls from Cowork. Each one also counts as a bulletin or a to-do list. */
	connector: 8,
	/** Real phone calls to a person. Few, because each one rings somebody. */
	calls: 5,
} as const;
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
