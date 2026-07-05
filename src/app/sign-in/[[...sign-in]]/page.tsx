import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <main className="grid min-h-svh place-items-center bg-background p-6">
      <div className="flex w-full max-w-md flex-col gap-8">
        <div className="text-center">
          <p className="text-2xl font-medium">Hallio</p>
          <p className="text-sm text-muted-foreground">School movement, without hallway paperwork.</p>
        </div>
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" />
      </div>
    </main>
  );
}
