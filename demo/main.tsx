import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import ResourceQuestionDemo from './ResourceQuestionDemo'
import '../src/styles.css'
import './demo.css'

const root = document.getElementById('app')
if (!root) throw new Error('Demo root element was not found.')

createRoot(root).render(
  <StrictMode>
    {new URLSearchParams(window.location.search).get('demo') === 'resource-question' ? <ResourceQuestionDemo /> : <App />}
  </StrictMode>,
)
