import { clerkClient, clerkMiddleware, getAuth } from '@clerk/express';
import type { Request } from 'express';
import { env } from '../../config/env.js';
import { db } from '../../db/store.js';
import type { User } from '../../db/types.js';
import { newId } from '../../lib/crypto.js';
import { seedWorkspace } from '../workspace/seed.js';

const PK = /^pk_(test|live)_[A-Za-z0-9+/=_-]+$/;
const SK = /^sk_(test|live)_[A-Za-z0-9+/=_-]+$/;

/** Problems with the Clerk keys, in words a person can act on. Empty when they look right. */
export function clerkKeyProblems(): string[] {
  const { publishableKey: pk, secretKey: sk } = env.clerk;
  if (!pk && !sk) return [];
  const out: string[] = [];
  if (!pk) out.push('CLERK_PUBLISHABLE_KEY is empty.');
  else if (pk.startsWith('sk_')) out.push('CLERK_PUBLISHABLE_KEY holds the secret key (sk_...). It needs the publishable key (pk_...).');
  else if (!PK.test(pk)) out.push(`CLERK_PUBLISHABLE_KEY should start with pk_test_ or pk_live_ (it starts with "${pk.slice(0, 8)}...").`);
  if (!sk) out.push('CLERK_SECRET_KEY is empty.');
  else if (sk.startsWith('pk_')) out.push('CLERK_SECRET_KEY holds the publishable key (pk_...). It needs the secret key (sk_...).');
  else if (!SK.test(sk)) out.push('CLERK_SECRET_KEY should start with sk_test_ or sk_live_.');
  return out;
}

const problems = clerkKeyProblems();
if (problems.length) {
  console.error(`[sevai] Clerk login is OFF because its keys look wrong:\n  - ${problems.join('\n  - ')}`);
}

export const clerkEnabled = () => Boolean(env.clerk.secretKey && env.clerk.publishableKey) && problems.length === 0;

/** Reads Clerk's session token (Authorization: Bearer ... or the __session cookie). */
export const clerkAuth = () => clerkMiddleware({ secretKey: env.clerk.secretKey, publishableKey: env.clerk.publishableKey });

const linking = new Map<string, Promise<User | null>>();

/**
 * Map the signed-in Clerk user to sevAi's own user record, creating it (and the
 * sample workspace) the first time. An existing account with the same email is linked.
 */
export async function userFromClerk(req: Request): Promise<User | null> {
  const { userId } = getAuth(req);
  if (!userId) return null;
  const known = db.data.users.find((u) => u.clerkId === userId);
  if (known) return known;

  // One lookup per Clerk user even when several requests arrive at once.
  if (!linking.has(userId)) {
    linking.set(
      userId,
      (async () => {
        const cu = await clerkClient.users.getUser(userId);
        const email = (cu.emailAddresses.find((e) => e.id === cu.primaryEmailAddressId) ?? cu.emailAddresses[0])?.emailAddress?.toLowerCase() ?? `${userId}@clerk.local`;
        let user = db.data.users.find((u) => u.email === email);
        if (user) user.clerkId = userId;
        else {
          user = {
            id: newId('usr'),
            clerkId: userId,
            email,
            name: cu.firstName || cu.username || email.split('@')[0],
            createdAt: new Date().toISOString(),
          };
          db.data.users.push(user);
          seedWorkspace(user);
        }
        db.save();
        return user;
      })().finally(() => setTimeout(() => linking.delete(userId), 1000)),
    );
  }
  return linking.get(userId)!;
}
