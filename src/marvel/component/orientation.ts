/**
 * 横向卡牌（主线密谋 / 支线密谋）判定：
 * 核心包卡 id 用下划线（main_scheme / side_scheme），扩展包用连字符（main-scheme / side-scheme），
 * 两种命名都要按「原图侧放、展示时旋转 -90° 转正」处理。
 */
export function isSidewaysScheme(id: string): boolean {
	return /(?:main|side)[-_]scheme/.test(id);
}
