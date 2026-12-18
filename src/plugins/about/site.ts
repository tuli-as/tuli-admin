import { definePluginSite } from "../define-site";

export default definePluginSite({
  id: "about",
  links: {
    option: { label: "Om oss", href: "/om-oss", order: 2 },
    footer: { href: "/om-oss", label: "Om oss", order: 2 },
  },
});
