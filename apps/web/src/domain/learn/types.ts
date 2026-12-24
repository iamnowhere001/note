/** 学习模块（「学习 · 九讲」）的类型定义：内容、图示、练习与体检都由这些结构驱动，纯数据可单测。 */

export type ChapterId = 'what' | 'choose' | 'how';

export interface LearnChapter {
  id: ChapterId;
  /** 卷一 / 卷二 / 卷三 */
  ordinal: string;
  /** 什么是学习 / 学习什么 / 如何高效学习 */
  name: string;
  /** 这一卷要回答的问题 */
  question: string;
  blurb: string;
}

export interface LearnFigureItem {
  label: string;
  text: string;
}

export interface LearnFigureLayer extends LearnFigureItem {
  /** 1–3：图示里阶梯宽度与强调层级 */
  weight: 1 | 2 | 3;
}

export interface LearnFigureSide {
  title: string;
  items: string[];
}

export type LearnFigure =
  | { kind: 'steps'; title: string; caption?: string; items: LearnFigureItem[] }
  | { kind: 'layers'; title: string; caption?: string; items: LearnFigureLayer[] }
  | { kind: 'pair'; title: string; caption?: string; left: LearnFigureSide; right: LearnFigureSide }
  | { kind: 'triad'; title: string; caption?: string; items: LearnFigureItem[] };

export interface LearnSection {
  heading: string;
  paragraphs: string[];
}

export interface LearnPractice {
  title: string;
  minutes: number;
  steps: string[];
  /** 读完这一讲，写笔记时的引导问题 */
  prompt: string;
}

export interface LearnLesson {
  id: string;
  chapter: ChapterId;
  title: string;
  subtitle: string;
  /** 核心命题：一讲只留一句 */
  thesis: string;
  minutes: number;
  concepts: string[];
  sections: LearnSection[];
  quote?: { text: string; note: string };
  figure: LearnFigure;
  takeaways: string[];
  /** 工具的反身：这一讲与「工具塑造我们」的关系 */
  toolNote: string;
  practice: LearnPractice;
  /** 与用户笔记做桥接匹配的关键词 */
  bridgeKeywords: string[];
}
