import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

/**
 * Démarre le faux serveur dans le navigateur. Seuls les appels à /api sont
 * interceptés ; les polices, scripts et images passent normalement.
 */
export async function demarrerFauxServeur() {
  const worker = setupWorker(...handlers);
  await worker.start({
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
    onUnhandledFrame: "bypass",
    quiet: true,
  });
}
