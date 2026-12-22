import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { DocsThemeToggle } from "@/components/DocsThemeToggle";

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: "OpenClip Docs",
      url: "/docs/getting-started",
    },
    githubUrl: "https://github.com/ganeshmshetty/openclip",
    links: [
      { text: "Home", url: "/" },
      { text: "Extensions", url: "/extensions" },
      { text: "Changelog", url: "/changelog" },
    ],
    slots: {
      themeSwitch: DocsThemeToggle,
    },
  };
}
