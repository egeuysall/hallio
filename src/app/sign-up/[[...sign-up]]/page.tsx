import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <main className="grid min-h-svh place-items-center bg-background p-6">
      <div className="flex w-full max-w-md flex-col gap-8">
        <div className="text-center">
          <p className="text-2xl font-medium">Join Hallio</p>
          <p className="text-sm text-muted-foreground">New accounts start with student access.</p>
        </div>
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
      </div>
    </main>
  );
}
