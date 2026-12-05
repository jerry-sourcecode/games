/**
 * open-dice-dnd 没有随包发布类型声明，这里按实际用到的 API 补一份最小声明。
 * 需要更多能力时按 readme 继续补。
 */
declare module "open-dice-dnd" {
	export type DiceType =
		| "d4"
		| "d6"
		| "d8"
		| "d10"
		| "d12"
		| "d20"
		| "d100";

	export interface DiceDecal {
		src: string;
		scale?: number;
		offsetX?: number;
		offsetY?: number;
		rotation?: number;
	}

	export interface DiceConfig {
		dice: DiceType;
		/** 预定结果（权威值） */
		rolled?: number;
		diceColor?: number;
		textColor?: string;
		backgroundColor?: string;
		isSecret?: boolean;
		set?: string;
		/** 按面值替换数字为图片 */
		decals?: Record<string, DiceDecal | null>;
	}

	export interface DiceResultItem {
		type: DiceType;
		value: number;
		visible: number;
		target: number;
	}

	export interface DiceResult {
		total: number;
		variances: { type: DiceType; expected: number; visible: number }[];
		results: DiceResultItem[];
		cancelled?: boolean;
	}

	export interface DiceRollerOptions {
		container: HTMLElement;
		width?: number;
		height?: number;
		throwSpeed?: number;
		throwSpin?: number;
		onRollComplete?: (total: number, result: DiceResult) => void;
		onBatchSettled?: (
			batch: DiceConfig[],
			result: DiceResult,
			roller: DiceRoller,
		) => void;
		sounds?: string[];
		soundVolume?: number;
		set?: string | null;
		pixelRatio?: number;
		powerPreference?: "high-performance" | "low-power" | "default";
	}

	export class DiceRoller {
		constructor(options: DiceRollerOptions);
		roll(config: DiceConfig[]): Promise<number>;
		addDice(config: DiceConfig[]): Promise<DiceResult>;
		reset(): Promise<void>;
		getCurrentResults(): DiceResult;
		/** 预加载贴图，避免首掷时「先数字后换图」 */
		preloadDecals?(urls: string[]): Promise<void>;
		isRolling(): boolean;
		setDefaultSet(id: string | null): void;
		setThrowSpeed(speed: number): void;
		setThrowSpin(spin: number): void;
		setSoundVolume(volume: number): void;
		setSoundEnabled(enabled: boolean): void;
		setPixelRatio(ratio?: number): number;
		destroy(): void;
	}

	export const effects: Record<string, (...args: unknown[]) => unknown>;
}
