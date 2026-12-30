/** Zonder backend draait de app op demogegevens in de browser. */
export const isDemo = import.meta.env.VITE_API_MOCK === "true"
