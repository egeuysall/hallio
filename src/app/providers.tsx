"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { TooltipProvider } from "@/components/ui/tooltip";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export function Providers({ children }: { children: React.ReactNode }) {
  const content = convex ? (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      <TooltipProvider>{children}</TooltipProvider>
    </ConvexProviderWithClerk>
  ) : (
    <TooltipProvider>{children}</TooltipProvider>
  );

  return (
    <ClerkProvider
      appearance={{ theme: shadcn }}
      signInFallbackRedirectUrl="/"
      signInUrl="/sign-in"
      signUpFallbackRedirectUrl="/"
      signUpUrl="/sign-up"
    >
      {content}
    </ClerkProvider>
  );
}
