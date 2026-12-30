import { screen } from "@testing-library/react"
import { beforeEach, expect, it } from "vitest"
import { EMILE, renderApp, testApi } from "@/test/renderApp"

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

it("brengt je na het aanmaken van een account naar je groepen", async () => {
  const { user, history } = renderApp("/")
  await user.type(await screen.findByLabelText("Naam"), EMILE.name)
  await user.type(screen.getByLabelText("E-mailadres"), EMILE.email)
  await user.type(screen.getByLabelText("Wachtwoord"), EMILE.password)
  await user.click(screen.getByRole("button", { name: "Account maken" }))
  expect(await screen.findByRole("heading", { name: "Groepen" })).toBeVisible()
  expect(history.location.pathname).toBe("/groepen")
})
it("legt uit dat een wachtwoord te kort is", async () => {
  const { user } = renderApp("/")
  await user.type(await screen.findByLabelText("Naam"), EMILE.name)
  await user.type(screen.getByLabelText("E-mailadres"), EMILE.email)
  await user.type(screen.getByLabelText("Wachtwoord"), "kort")
  await user.click(screen.getByRole("button", { name: "Account maken" }))
  expect(
    await screen.findByText("Kies een wachtwoord van minstens 8 tekens."),
  ).toBeVisible()
})
it("toont waarom inloggen mislukt", async () => {
  const { user } = renderApp("/")
  await user.click(await screen.findByRole("button", { name: "Ik heb al een account" }))
  await user.type(screen.getByLabelText("E-mailadres"), EMILE.email)
  await user.type(screen.getByLabelText("Wachtwoord"), "helemaal-fout")
  await user.click(screen.getByRole("button", { name: "Inloggen" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("klopt niet")
})
it("slaat de startpagina over als je nog ingelogd bent", async () => {
  await testApi().register(EMILE)
  renderApp("/")
  expect(await screen.findByRole("heading", { name: "Groepen" })).toBeVisible()
})
it("stuurt je naar de startpagina als je niet ingelogd bent", async () => {
  const { history } = renderApp("/vrienden")
  expect(await screen.findByRole("button", { name: "Account maken" })).toBeVisible()
  expect(history.location.pathname).toBe("/")
})
