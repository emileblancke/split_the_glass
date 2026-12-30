import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import { type RouterHistory, RouterProvider } from "@tanstack/react-router"
import { useState } from "react"
import { ApiContext, keys } from "./api/queries"
import { type Api, ApiError } from "./api/types"
import { createAppRouter } from "./router"

function createClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      // De cookie is verlopen: terug naar de startpagina.
      onError: (error) => {
        if (error instanceof ApiError && error.status === 401)
          client.setQueryData(keys.me, null)
      },
    }),
    mutationCache: new MutationCache({
      // Alles kan veranderd zijn. Alleen wat op het scherm staat, wordt meteen opgehaald.
      onSuccess: () => {
        client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== "me" })
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 5_000,
        retry: (count, error) =>
          count < 2 &&
          !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  })
  return client
}

export function App({ api, history }: { api: Api; history?: RouterHistory }) {
  const [client] = useState(createClient)
  const [router] = useState(() => createAppRouter(history))
  return (
    <ApiContext value={api}>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ApiContext>
  )
}
