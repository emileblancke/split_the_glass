import { createMemoryHistory } from "@tanstack/react-router"
import { render } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { App } from "@/App"
import { createMockApi } from "@/api/mock/mockApi"
import type { Api } from "@/api/types"

export const EMILE = {
  name: "Emile",
  email: "emile@voorbeeld.test",
  password: "lekker-pintje",
}

export function testApi(): Api {
  return createMockApi({
    storage: localStorage,
    storePhoto: async () => "data:image/jpeg;base64,eA==",
    demoPhoto: () => "data:image/jpeg;base64,ZA==",
    latency: 0,
  })
}

export function renderApp(path: string, api: Api = testApi()) {
  const history = createMemoryHistory({ initialEntries: [path] })
  render(<App api={api} history={history} />)
  return { api, history, user: userEvent.setup() }
}
