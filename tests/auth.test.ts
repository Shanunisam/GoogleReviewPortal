import { beforeEach, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

const creds = { email: "owner@example.com", password: "s3cret-pass", name: "Owner" };

describe("email + password auth", () => {
  it("signs up then signs in with the same credentials", async () => {
    await auth.api.signUpEmail({ body: creds });
    const res = await auth.api.signInEmail({ body: { email: creds.email, password: creds.password } });
    expect(res.token).toBeTruthy();
    expect(res.user.email).toBe(creds.email);
  });

  it("rejects a wrong password", async () => {
    await auth.api.signUpEmail({ body: creds });
    await expect(
      auth.api.signInEmail({ body: { email: creds.email, password: "wrong-password" } }),
    ).rejects.toThrow();
  });

  it("rejects passwords shorter than 8 characters", async () => {
    await expect(auth.api.signUpEmail({ body: { ...creds, password: "short" } })).rejects.toThrow();
  });

  it("new users are not platform admins", async () => {
    const res = await auth.api.signUpEmail({ body: creds });
    expect((res.user as { isPlatformAdmin?: boolean }).isPlatformAdmin).toBe(false);
  });
});
