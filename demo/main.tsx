import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import LifeGuideDemo from './LifeGuideDemo'
import ResourceQuestionDemo from './ResourceQuestionDemo'
import '../src/styles.css'
import './demo.css'

const root = document.getElementById('app')
if (!root) throw new Error('Demo root element was not found.')
const demo = new URLSearchParams(window.location.search).get('demo')
const page = demo === 'life-guide' ? <LifeGuideDemo />
  : demo === 'resource-question' ? <ResourceQuestionDemo />
  : <App cardDemo={demo === 'app-game-card'} />

createRoot(root).render(
  <StrictMode>
    {page}
  </StrictMode>,
)
