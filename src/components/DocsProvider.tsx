"use client";

import type { ReactNode } from "react";
import { RootProvider } from "fumadocs-ui/provider/next";
import { DocsSearchDialog } from "./DocsSearchDialog";

export function DocsProvider({ children }: { children: ReactNode }) {
  return (
    <RootProvider
      theme={{ enabled: false }}
      search={{
        SearchDialog: DocsSearchDialog,
      }}
    >
      {children}
    </RootProvider>
  );
}
