export interface GameFact {
  label: string
  value: string
}

export interface GameAuthorLink {
  label: string
  value: string
  href: string
}

export interface GameAuthor {
  name: string
  role?: string
  /** 作者自述，纯文本，换行会保留 */
  bio?: string
  links?: GameAuthorLink[]
}

/** 随游戏提供的中文规则书 PDF */
export interface GameRulePdf {
  id: string
  label: string
  /** 按需加载 PDF 字节的 base64 内容（避免直接请求 .pdf 触发下载插件） */
  load: () => Promise<string>
}

/** 玩法说明里的分页（分组 / 扩展包 / 章节） */
export interface GameplaySection {
  id: string
  label: string
  /** Markdown 文本；带 children 的分组可省略，作为分组默认页时展示 */
  markdown?: string
  /** 二级分组的子 Tab；存在时该分页先作为一级分组渲染，组内再切子 Tab */
  children?: GameplaySection[]
}

export interface GameDetail {
  /** 游戏名称 */
  name: string
  /** 一句话简介 */
  tagline: string
  cover: string
  /** 分类，如「谜题」 */
  category: string
  /** 单局时长 */
  duration: string
  /** 支持人数 */
  players: string
  /** 适合年龄 */
  age: string
  /** 版本号 */
  version: string
  tags?: string[]
  /** 状态胶囊，如「开发中」「已上线」 */
  status?: string
  /** 6 位十六进制主题色，驱动高光与强调色 */
  accent?: string
  /** 封面卡片底色 */
  gradient?: string
  /** 玩法说明，Markdown 文本 */
  gameplay: string
  /** 玩法说明分页；有值时「游戏玩法」内再显示一层子 Tab */
  gameplaySections?: GameplaySection[]
  /** 中文规则书 PDF；有值时玩法说明改为直接渲染 PDF */
  rulePdfs?: GameRulePdf[]
  /** 原作者信息 */
  author?: GameAuthor
  /** 可选行动按钮；带 `to` 时点击跳转站内路由，否则由父组件监听 `start` */
  cta?: { label: string; to?: string }
}
