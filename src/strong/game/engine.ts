/**
 * 骰子的基础运算已下沉到 ../core/dice，这里只做转发，
 * 让老代码继续从 ./engine 引入。
 */
export {
	createPool,
	damageOf,
	rollDice,
	totalDamage,
	countByColor,
	shuffle,
} from "../core/dice";
