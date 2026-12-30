const KEY = "pending-invite"

/** Onthoudt een vriendenlink terwijl iemand eerst een account maakt. */
export const pendingInvite = {
  get: () => sessionStorage.getItem(KEY),
  set: (code: string) => sessionStorage.setItem(KEY, code),
  clear: () => sessionStorage.removeItem(KEY),
}
