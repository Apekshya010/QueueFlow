import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../api.js";
import { useAuth } from "../auth.js";
import { Field, TextInput } from "../ui/field.js";
import { AccountScreen, PasswordInput } from "./Login.js";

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
      .then((registeredEmail) => {
        navigate(`/check-email?email=${encodeURIComponent(registeredEmail)}`, { replace: true });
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
          Already registered?{" "}
          <Link className="font-medium text-accent hover:text-accent-hover" to="/login">
            Log in
          </Link>
        </>
      }
    >
      <Field label="Name" htmlFor="register-name">
        <TextInput
          id="register-name"
          required
          type="text"
          value={name}
          autoComplete="name"
          className="w-full"
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label="Email" htmlFor="register-email">
        <TextInput
          id="register-email"
          required
          type="email"
          value={email}
          autoComplete="email"
          className="w-full"
          onChange={(event) => setEmail(event.target.value)}
        />
      </Field>
      <Field label="Password" htmlFor="register-password" hint="At least 8 characters.">
        <PasswordInput
          id="register-password"
          value={password}
          autoComplete="new-password"
          onChange={setPassword}
        />
      </Field>
    </AccountScreen>
  );
}
