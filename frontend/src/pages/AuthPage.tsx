import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Container } from "@/components/ui/Container";
import { TextInput } from "@/components/ui/FormField";

function getErrorMessage(error: unknown): string {
  const responseMessage = (error as { response?: { data?: { error?: string } } })
    .response?.data?.error;
  return responseMessage ?? "We couldn't complete that request. Please try again.";
}

function getSafeReturnPath(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  try {
    const target = new URL(value, window.location.origin);
    if (target.origin !== window.location.origin) return undefined;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return undefined;
  }
}

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const { status, user, login, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (status === "authenticated" && user) {
    return <Navigate to={user.role === "admin" ? "/admin" : "/dashboard"} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const authenticatedUser = isRegister
        ? await register(name, email, password)
        : await login(email, password);
      notify(isRegister ? "Your Velora account is ready." : "Welcome back to Velora.", "success");

      const redirectPath = (location.state as { from?: { pathname?: string } } | null)
        ?.from?.pathname;
      const safeRedirect = getSafeReturnPath(redirectPath);
      navigate(
        safeRedirect ?? (authenticatedUser.role === "admin" ? "/admin" : "/dashboard"),
        { replace: true }
      );
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container className="auth-page">
      <Card className="auth-card">
        <p className="eyebrow">VELORA ACCOUNT</p>
        <h1>{isRegister ? "Create your account" : "Welcome back"}</h1>
        <p className="auth-card__intro">
          {isRegister
            ? "Save your designs and keep every thoughtful detail in one place."
            : "Sign in to continue to your gifting workspace."}
        </p>
        {error && <div className="inline-error" role="alert">{error}</div>}
        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegister && (
            <TextInput
              id="account-name"
              name="name"
              label="Full name"
              autoComplete="name"
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
          <TextInput
            id="account-email"
            name="email"
            label="Work email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <TextInput
            id="account-password"
            name="password"
            label="Password"
            type="password"
            autoComplete={isRegister ? "new-password" : "current-password"}
            minLength={isRegister ? 8 : 1}
            maxLength={72}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            hint={isRegister ? "Use at least 8 characters." : undefined}
          />
          <Button type="submit" fullWidth disabled={submitting}>
            {submitting ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
          </Button>
        </form>
        <p className="auth-card__switch">
          {isRegister ? "Already have an account?" : "New to Velora?"}{" "}
          <Link to={isRegister ? "/login" : "/register"}>
            {isRegister ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </Card>
    </Container>
  );
}
