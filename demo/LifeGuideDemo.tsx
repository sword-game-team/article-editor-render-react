import { ArticleContentRenderer, type ArticleDocument } from '../src'
import article from '../examples/life-guide.json'

export default function LifeGuideDemo() {
  return (
    <main className="demo-shell">
      <header className="demo-hero">
        <a href="/">返回文章 Demo</a>
        <h1>生活指南</h1>
      </header>
      <ArticleContentRenderer document={article as ArticleDocument} strict />
    </main>
  )
}
