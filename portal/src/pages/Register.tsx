import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api.js";
import { useAuth } from "../auth.js";
import { AccountScreen, Field } from "./Login.js";

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError("");
    setPending(true);

    register({ name, email, password })
      .then(() => {
        navigate("/", { replace: true });
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not register.");
      })
      .finally(() => {
        setPending(false);
      });
  }

  return (
    <AccountScreen
      title="Register"
      error={error}
      onSubmit={onSubmit}
      pending={pending}
      submitLabel="Create account"
      footer={
        <>
          Already registered? <Link className="text-zinc-900 underline" to="/login">Log in</Link>
        </>
      }
    >
      <Field label="Name" type="text" value={name} onChange={setName} autoComplete="name" />
      <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
      <Field
        label="Password"
        type="password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
      />
    </AccountScreen>
  );
}
