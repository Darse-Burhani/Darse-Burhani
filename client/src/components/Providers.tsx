"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { SessionProvider } from "next-auth/react";
import { Toaster } from "@/components/ui/toast";
import { FatimiThemeProvider } from "@/context/FatimiThemeContext";
import { PortalAccessProvider } from "@/context/PortalAccessContext";
import { SecurityGuardLayout } from "@/components/security/SecurityGuardLayout";
import { AppUpdatePrompt } from "@/components/AppUpdatePrompt";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <FatimiThemeProvider>
          <PortalAccessProvider>
            <SecurityGuardLayout idleTimeoutMinutes={15}>
              {children}
              <AppUpdatePrompt />
              <Toaster />
            </SecurityGuardLayout>
          </PortalAccessProvider>
        </FatimiThemeProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
