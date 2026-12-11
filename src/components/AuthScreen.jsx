import { useState } from "react";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../lib/firebase";
import { setUserProfile } from "../lib/db";
import { C, R, F, FONTS_URL } from "../lib/theme";
import { Wordmark } from "./Logo";

export default function AuthScreen() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setError("");
    setLoading(true);
    try {
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        if (!name.trim()) { setError("Ingresá tu nombre"); setLoading(false); return; }
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await setUserProfile(cred.user.uid, { name: name.trim(), email, createdAt: Date.now() });
      }
    } catch (e) {
      const msgs = {
        "auth/invalid-credential": "Email o contraseña incorrectos",
        "auth/email-already-in-use": "El email ya está registrado",
        "auth/weak-password": "La contraseña debe tener al menos 6 caracteres",
        "auth/invalid-email": "Email inválido",
      };
      setError(msgs[e.code] || e.message);
    }
    setLoading(false);
  }

  return (
    <div style={{
      minHeight: "100vh", background: C.canvas, display: "flex",
      alignItems: "center", justifyContent: "center", padding: "24px",
      fontFamily: F.sans, color: C.ink,
    }}>
      <style>{`
        @import url('${FONTS_URL}');
        input::placeholder { color: ${C.faint}; }
        * { box-sizing: border-box; }
        button { touch-action: manipulation; transition: transform 120ms ease-out; }
        button:active { transform: scale(0.97); }
      `}</style>
      <div style={{ width: "100%", maxWidth: "400px" }}>
        <div style={{ textAlign: "center", marginBottom: "40px" }}>
          <h1 style={{ margin: 0, display: "flex", justifyContent: "center" }}>
            <Wordmark height={56} />
          </h1>
          <div style={{ color: C.muted, fontSize: "15px", marginTop: "16px" }}>
            Sobrecarga progresiva, serie a serie
          </div>
        </div>

        <div style={{ background: C.surface, borderRadius: R.card, padding: "24px" }}>
          <div style={{ display: "flex", marginBottom: "20px", background: C.raised, borderRadius: R.pill, padding: "3px" }}>
            {["login", "register"].map(m => (
              <button key={m} onClick={() => { setMode(m); setError(""); }}
                style={{
                  flex: 1, padding: "0 12px", minHeight: "44px", border: "none", borderRadius: R.pill,
                  background: mode === m ? C.ink : "transparent",
                  color: mode === m ? C.canvas : C.muted,
                  fontFamily: F.sans, fontSize: "15px", fontWeight: mode === m ? 500 : 400,
                  cursor: "pointer",
                }}>
                {m === "login" ? "Ingresar" : "Registrarse"}
              </button>
            ))}
          </div>

          {mode === "register" && (
            <input
              placeholder="Tu nombre"
              value={name}
              onChange={e => setName(e.target.value)}
              style={inputStyle}
            />
          )}
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSubmit()}
            style={inputStyle}
          />
          <input
            type="password"
            placeholder="Contraseña"
            value={password}
            onChange={e => setPassword(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSubmit()}
            style={{ ...inputStyle, marginBottom: "0" }}
          />

          {error && (
            <div style={{ color: C.dangerSoft, fontSize: "14px", marginTop: "12px" }}>
              {error}
            </div>
          )}

          <button
            onClick={handleSubmit}
            disabled={loading}
            style={{
              width: "100%", marginTop: "20px", padding: "0 16px", minHeight: "52px",
              background: loading ? C.raised : C.ink,
              color: loading ? C.faint : C.canvas,
              border: "none", borderRadius: R.pill,
              fontFamily: F.sans, fontSize: "16px", fontWeight: 500,
              cursor: loading ? "not-allowed" : "pointer",
            }}>
            {loading ? "…" : mode === "login" ? "Entrar" : "Crear cuenta"}
          </button>
        </div>
      </div>
    </div>
  );
}

const inputStyle = {
  width: "100%", marginBottom: "12px", padding: "14px 16px",
  background: C.raised, border: "none", borderRadius: R.ctl, minHeight: "52px",
  color: C.ink, fontFamily: F.sans, fontSize: "16px", outline: "none",
  display: "block",
};
