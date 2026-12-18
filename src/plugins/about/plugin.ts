import { definePlugin } from "../define";

export default definePlugin({
  id: "about",
  label: "Om oss-siden",
  description: "Om oss-siden (Ryan 2026-11-29). På med mindre den er slått av (false), fordi alle bedrifter har hatt den fra før. Av: /om-oss svarer 404 og lenkene dit forsvinner.",
  optOut: true,
  routes: ["/om-oss"],
});
