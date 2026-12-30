import "@fontsource-variable/funnel-display"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import { httpApi } from "./api/http"
import "./styles/tokens.css"
import "./styles/base.css"
import "./styles/components.css"
import "./styles/screens.css"

async function loadApi() {
  // Rechtstreeks getest, zodat de demogegevens niet in de echte build belanden.
  if (import.meta.env.VITE_API_MOCK !== "true") return httpApi
  const { createDemoApi } = await import("./api/mock/demo")
  return createDemoApi()
}

const root = document.getElementById("root")
if (!root) throw new Error("#root ontbreekt")

const api = await loadApi()
createRoot(root).render(
  <StrictMode>
    <App api={api} />
  </StrictMode>,
)
