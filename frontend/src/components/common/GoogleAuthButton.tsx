import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { authApi } from "@/services/himsApi";
import { extractErrorMessage } from "@/utils/format";

export function GoogleAuthButton({ mode }: { mode: "login" | "register" }) {
  const { loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
  const [clientId, setClientId] = useState<string>(envClientId);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (envClientId) return;
    authApi
      .googleConfig()
      .then((cfg) => {
        if (cfg.enabled && cfg.client_id) {
          setClientId(cfg.client_id);
        }
      })
      .catch(() => {
        // Ignore if backend config check fails; fallback button remains informative
      });
  }, [envClientId]);

  const handleCredential = async (credential?: string) => {
    if (!credential) {
      toast.error("Google did not return a credential token.");
      return;
    }
    setBusy(true);
    try {
      const { user, isNewUser } = await loginWithGoogle(credential);
      toast.success(
        isNewUser
          ? `Account created via Google! Welcome, ${user.full_name} (${user.role})`
          : `Welcome back, ${user.full_name} (${user.role})`
      );
      navigate("/dashboard");
    } catch (err) {
      toast.error(extractErrorMessage(err, "Google authentication failed"));
    } finally {
      setBusy(false);
    }
  };

  if (!clientId) {
    return (
      <button
        type="button"
        onClick={() =>
          toast.info(
            "Google OAuth Client ID is not configured yet. Set GOOGLE_CLIENT_ID on Render and VITE_GOOGLE_CLIENT_ID on Vercel."
          )
        }
        className="flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        <span>{mode === "register" ? "Sign up with Google" : "Sign in with Google"}</span>
      </button>
    );
  }

  return (
    <GoogleOAuthProvider clientId={clientId}>
      <div className={busy ? "pointer-events-none opacity-60" : "flex justify-center"}>
        <GoogleLogin
          onSuccess={(resp) => handleCredential(resp.credential)}
          onError={() => toast.error("Google sign-in popup was cancelled or failed.")}
          text={mode === "register" ? "signup_with" : "continue_with"}
          shape="rectangular"
          theme="outline"
          size="large"
          width="360"
        />
      </div>
    </GoogleOAuthProvider>
  );
}
